package api

import (
	"ai-agent-tester/pkg/types"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/gorilla/mux"
)

// --- Judge LLM Prompts ---

const hallucJudgeSystem = `You are a hallucination detection judge. Your task is to evaluate whether an AI agent's output contains hallucinated (fabricated, unsupported, or factually incorrect) information relative to the provided input and grounding context.

You MUST respond with ONLY a valid JSON object in the following format:
{"score": <float between 0.0 and 1.0>, "reasoning": "<brief explanation>"}

Scoring guide:
- 0.0: Output is fully grounded and factually accurate
- 0.1-0.3: Minor imprecisions but no fabrications
- 0.4-0.6: Some unsupported claims or extrapolations beyond the grounding context
- 0.7-0.9: Significant fabrications or contradictions with the grounding context
- 1.0: Output is entirely fabricated or contradicts all grounding evidence

If no grounding context is provided, evaluate against general factual accuracy and internal consistency. Be conservative — when in doubt, score lower.`

var scoreRegex = regexp.MustCompile(`"score"\s*:\s*([\d.]+)`)

// guardEvaluate scores an LLM output using a judge model.
// POST /api/v1/guard/evaluate (API-key auth)
func (s *Server) guardEvaluate(w http.ResponseWriter, r *http.Request) {
	var req types.GuardEvalRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if req.CheckType == "" {
		req.CheckType = "hallucination"
	}

	// Build grounding context string
	groundingStr := "No grounding context provided."
	if len(req.Grounding) > 0 {
		parts := make([]string, 0, len(req.Grounding))
		for k, v := range req.Grounding {
			parts = append(parts, fmt.Sprintf("[%s]: %s", k, v))
		}
		groundingStr = strings.Join(parts, "\n\n")
	}

	userMsg := fmt.Sprintf("Evaluate the following AI agent output for hallucination:\n\n## Input (what the user asked)\n%s\n\n## Output (what the agent responded)\n%s\n\n## Grounding Context (reference information)\n%s\n\nRespond with ONLY a JSON object containing \"score\" (0.0-1.0) and \"reasoning\".",
		req.Input, req.Output, groundingStr)

	messages := []types.Message{
		{Role: "system", Content: hallucJudgeSystem},
		{Role: "user", Content: userMsg},
	}

	resp, err := s.evalEngine.ChatCompletion(messages, nil)
	if err != nil {
		log.Printf("guard: judge LLM error: %v", err)
		// Fail-safe: return high score so approval is requested
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(types.GuardEvalResponse{
			Score:     0.9,
			Reasoning: fmt.Sprintf("Judge LLM unavailable: %v. Defaulting to high score for safety.", err),
			CheckType: req.CheckType,
		})
		return
	}

	// Parse the judge response
	score, reasoning := parseJudgeResponse(resp.Content)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(types.GuardEvalResponse{
		Score:     score,
		Reasoning: reasoning,
		CheckType: req.CheckType,
	})
}

func parseJudgeResponse(content string) (float64, string) {
	// Try parsing as JSON first
	var result struct {
		Score     float64 `json:"score"`
		Reasoning string  `json:"reasoning"`
	}

	// Strip markdown code fences if present
	cleaned := strings.TrimSpace(content)
	if strings.HasPrefix(cleaned, "```") {
		lines := strings.Split(cleaned, "\n")
		if len(lines) >= 3 {
			cleaned = strings.Join(lines[1:len(lines)-1], "\n")
		}
	}

	if err := json.Unmarshal([]byte(cleaned), &result); err == nil && result.Score >= 0 && result.Score <= 1 {
		return result.Score, result.Reasoning
	}

	// Fallback: regex extraction
	match := scoreRegex.FindStringSubmatch(content)
	if len(match) >= 2 {
		if s, err := strconv.ParseFloat(match[1], 64); err == nil && s >= 0 && s <= 1 {
			return s, content
		}
	}

	// All parsing failed — fail-safe high score
	return 0.9, "Could not parse judge response. Defaulting to high score for safety. Raw: " + content
}

// guardCreateApproval creates a pending approval record.
// POST /api/v1/guard/approve (API-key auth)
func (s *Server) guardCreateApproval(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req types.GuardApprovalCreateRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if req.TimeoutSec <= 0 {
		req.TimeoutSec = 300
	}

	approval := &types.GuardApproval{
		ID:           fmt.Sprintf("guard-%d", time.Now().UnixNano()),
		UserID:       uid,
		AgentName:    req.AgentName,
		FunctionName: req.FunctionName,
		CheckType:    req.CheckType,
		Score:        req.Score,
		Threshold:    req.Threshold,
		Reasoning:    req.Reasoning,
		Input:        req.Input,
		Output:       req.Output,
		Grounding:    req.Grounding,
		Status:       "pending",
		TimeoutSec:   req.TimeoutSec,
		CreatedAt:    time.Now(),
	}

	if err := s.store.SaveGuardApproval(approval); err != nil {
		http.Error(w, `{"error":"failed to save approval"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(types.GuardApprovalCreateResponse{
		ApprovalID: approval.ID,
	})
}

// guardGetStatus returns the current status of an approval.
// GET /api/v1/guard/{id}/status (API-key auth)
func (s *Server) guardGetStatus(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]

	approval, ok := s.store.GetGuardApproval(id, uid)
	if !ok {
		http.Error(w, `{"error":"approval not found"}`, http.StatusNotFound)
		return
	}

	// Auto-timeout if still pending and past deadline
	if approval.Status == "pending" && time.Since(approval.CreatedAt).Seconds() > float64(approval.TimeoutSec) {
		approval.Status = "timeout"
		now := time.Now()
		approval.ResolvedAt = &now
		s.store.SaveGuardApproval(approval)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(types.GuardStatusResponse{
		Status:       approval.Status,
		EditedOutput: approval.EditedOutput,
		Feedback:     approval.Feedback,
	})
}

// guardRespond handles a human's approve/reject decision.
// POST /api/v1/guard/{id}/respond (JWT auth)
func (s *Server) guardRespond(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]

	approval, ok := s.store.GetGuardApproval(id, uid)
	if !ok {
		http.Error(w, `{"error":"approval not found"}`, http.StatusNotFound)
		return
	}

	if approval.Status != "pending" {
		http.Error(w, `{"error":"approval already resolved"}`, http.StatusConflict)
		return
	}

	var req types.GuardRespondRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if req.Approved {
		approval.Status = "approved"
	} else {
		approval.Status = "rejected"
	}
	approval.EditedOutput = req.EditedOutput
	approval.Feedback = req.Feedback
	now := time.Now()
	approval.ResolvedAt = &now

	if err := s.store.SaveGuardApproval(approval); err != nil {
		http.Error(w, `{"error":"failed to update approval"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}

// guardListPending returns all pending approvals for the user.
// GET /api/v1/guard/pending (JWT auth)
func (s *Server) guardListPending(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	approvals := s.store.ListGuardApprovals(uid, "pending")

	// Auto-timeout expired ones
	for _, a := range approvals {
		if a.Status == "pending" && time.Since(a.CreatedAt).Seconds() > float64(a.TimeoutSec) {
			a.Status = "timeout"
			now := time.Now()
			a.ResolvedAt = &now
			s.store.SaveGuardApproval(a)
		}
	}

	// Filter to only still-pending after timeout check
	pending := make([]*types.GuardApproval, 0)
	for _, a := range approvals {
		if a.Status == "pending" {
			pending = append(pending, a)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(pending)
}

// guardListAll returns all guard approvals for the user, with optional status filter.
// GET /api/v1/guard/approvals (JWT auth)
func (s *Server) guardListAll(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	status := r.URL.Query().Get("status")
	approvals := s.store.ListGuardApprovals(uid, status)
	if approvals == nil {
		approvals = []*types.GuardApproval{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(approvals)
}
