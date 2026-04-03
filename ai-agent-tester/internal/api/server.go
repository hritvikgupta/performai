package api

import (
	"ai-agent-tester/internal/store"
	"ai-agent-tester/pkg/agent"
	"ai-agent-tester/pkg/evaluator"
	"ai-agent-tester/pkg/types"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"mime/multipart"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/mux"
)

type Server struct {
	router     *mux.Router
	evalEngine *evaluator.OpenRouterClient
	store      store.Store
	liveAgents map[string]*agent.ReActAgent
	mu         sync.RWMutex
}

func NewServer(eval *evaluator.OpenRouterClient, fs store.Store) *Server {
	s := &Server{
		router:     mux.NewRouter(),
		evalEngine: eval,
		store:      fs,
		liveAgents: make(map[string]*agent.ReActAgent),
	}
	s.setupRoutes()
	return s
}

func (s *Server) setupRoutes() {
	// Public routes (no auth)
	s.router.HandleFunc("/api/v1/auth/register", s.register).Methods("POST", "OPTIONS")
	s.router.HandleFunc("/api/v1/auth/login", s.login).Methods("POST", "OPTIONS")
	s.router.HandleFunc("/health", s.healthCheck).Methods("GET")

	// Protected routes (require JWT)
	api := s.router.PathPrefix("/api/v1").Subrouter()
	api.Use(s.AuthMiddleware)

	api.HandleFunc("/auth/me", s.me).Methods("GET")
	api.HandleFunc("/runs/stream", s.createRunStream).Methods("POST", "OPTIONS")
	api.HandleFunc("/runs", s.createRun).Methods("POST", "OPTIONS")
	api.HandleFunc("/runs", s.listRuns).Methods("GET")
	api.HandleFunc("/runs/{id}", s.getRun).Methods("GET")
	api.HandleFunc("/runs/{id}/chat/stream", s.chatWithAgentStream).Methods("POST", "OPTIONS")
	api.HandleFunc("/runs/{id}/chat", s.chatWithAgent).Methods("POST", "OPTIONS")
	api.HandleFunc("/runs/{id}/approve-plan", s.approvePlan).Methods("POST", "OPTIONS")
	api.HandleFunc("/agents", s.listAgents).Methods("GET")
	api.HandleFunc("/agents", s.createSavedAgent).Methods("POST", "OPTIONS")
	api.HandleFunc("/agents/{id}", s.getAgent).Methods("GET")
	api.HandleFunc("/agents/{id}", s.deleteAgentHandler).Methods("DELETE", "OPTIONS")
	api.HandleFunc("/stats", s.getStats).Methods("GET")

	// Observability: traces + API keys (JWT-authed, from dashboard)
	api.HandleFunc("/traces", s.listTraces).Methods("GET")
	api.HandleFunc("/traces/{id}", s.getTrace).Methods("GET")
	api.HandleFunc("/analytics", s.getAnalytics).Methods("GET")
	api.HandleFunc("/api-keys", s.listAPIKeys).Methods("GET")
	api.HandleFunc("/api-keys", s.createAPIKey).Methods("POST", "OPTIONS")
	api.HandleFunc("/api-keys/{id}", s.deleteAPIKey).Methods("DELETE", "OPTIONS")

	// Prompts (JWT-authed)
	api.HandleFunc("/prompts", s.listPrompts).Methods("GET")
	api.HandleFunc("/prompts", s.createPrompt).Methods("POST", "OPTIONS")
	api.HandleFunc("/prompts/{id}", s.getPromptHandler).Methods("GET")
	api.HandleFunc("/prompts/{id}", s.deletePromptHandler).Methods("DELETE", "OPTIONS")
	api.HandleFunc("/prompts/{id}/versions", s.createPromptVersion).Methods("POST", "OPTIONS")
	api.HandleFunc("/prompts/{id}/versions", s.listPromptVersionsHandler).Methods("GET")
	api.HandleFunc("/prompts/{id}/active", s.setActiveVersionHandler).Methods("PUT", "OPTIONS")
	api.HandleFunc("/prompts/{id}/datasets", s.listDatasetsHandler).Methods("GET")
	api.HandleFunc("/prompts/{id}/datasets", s.createDatasetHandler).Methods("POST", "OPTIONS")
	api.HandleFunc("/prompts/{id}/datasets/{did}", s.deleteDatasetHandler).Methods("DELETE", "OPTIONS")

	// Eval datasets & runs (JWT-authed)
	api.HandleFunc("/eval/datasets", s.listEvalDatasets).Methods("GET")
	api.HandleFunc("/eval/datasets", s.createEvalDataset).Methods("POST", "OPTIONS")
	api.HandleFunc("/eval/datasets/{id}", s.getEvalDataset).Methods("GET")
	api.HandleFunc("/eval/datasets/{id}", s.updateEvalDataset).Methods("PUT", "OPTIONS")
	api.HandleFunc("/eval/datasets/{id}", s.deleteEvalDataset).Methods("DELETE", "OPTIONS")
	api.HandleFunc("/eval/datasets/{id}/run", s.runEvalDataset).Methods("POST", "OPTIONS")
	api.HandleFunc("/eval/runs", s.listEvalRunsHandler).Methods("GET")
	api.HandleFunc("/eval/runs/{id}", s.getEvalRunHandler).Methods("GET")

	// Guard (JWT-authed, from dashboard)
	api.HandleFunc("/guard/pending", s.guardListPending).Methods("GET")
	api.HandleFunc("/guard/approvals", s.guardListAll).Methods("GET")
	api.HandleFunc("/guard/{id}/respond", s.guardRespond).Methods("POST", "OPTIONS")

	// SDK ingestion endpoint (API-key authed, from production SDK)
	s.router.HandleFunc("/api/v1/traces/ingest", s.apiKeyMiddleware(s.ingestTraces)).Methods("POST", "OPTIONS")
	s.router.HandleFunc("/api/v1/prompts/resolve", s.apiKeyMiddleware(s.resolvePrompt)).Methods("GET", "OPTIONS")

	// Guard (API-key authed, from SDK)
	s.router.HandleFunc("/api/v1/guard/evaluate", s.apiKeyMiddleware(s.guardEvaluate)).Methods("POST", "OPTIONS")
	s.router.HandleFunc("/api/v1/guard/approve", s.apiKeyMiddleware(s.guardCreateApproval)).Methods("POST", "OPTIONS")
	s.router.HandleFunc("/api/v1/guard/{id}/status", s.apiKeyMiddleware(s.guardGetStatus)).Methods("GET", "OPTIONS")

	s.router.PathPrefix("/").Handler(http.FileServer(http.Dir("./web/static")))
}

func (s *Server) Start(port string) error {
	fmt.Printf("Server starting on port %s\n", port)
	return http.ListenAndServe(":"+port, corsMiddleware(s.router))
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-API-Key")
		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// === Runs ===

func (s *Server) createRun(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req types.CreateRunRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.AgentURL == "" {
		http.Error(w, "agent_url is required", http.StatusBadRequest)
		return
	}
	if req.Description == "" {
		req.Description = "Perform a comprehensive test of this agent across all dimensions"
	}

	reactAgent := agent.NewReActAgent(s.evalEngine, req.AgentURL)
	if req.AgentName != "" {
		reactAgent.SetAgentName(req.AgentName)
	}
	if req.AdvancedSettings != nil {
		reactAgent.SetAdvancedSettings(req.AdvancedSettings)
	}
	report, err := reactAgent.Run(req.Description)
	if err != nil {
		http.Error(w, fmt.Sprintf("Test run failed: %v", err), http.StatusInternalServerError)
		return
	}

	s.store.SaveRun(report, uid)
	s.mu.Lock()
	s.liveAgents[report.RunID] = reactAgent
	s.mu.Unlock()
	s.autoSaveAgent(report, uid)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(report)
}

func (s *Server) createRunStream(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req types.CreateRunRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.AgentURL == "" {
		http.Error(w, "agent_url is required", http.StatusBadRequest)
		return
	}
	if req.Description == "" {
		req.Description = "Perform a comprehensive test of this agent across all dimensions"
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming not supported", http.StatusInternalServerError)
		return
	}

	runID := fmt.Sprintf("run-%d", time.Now().UnixNano())

	reactAgent := agent.NewReActAgent(s.evalEngine, req.AgentURL)
	reactAgent.SetRunID(runID)
	if req.AgentName != "" {
		reactAgent.SetAgentName(req.AgentName)
	}
	if req.AdvancedSettings != nil {
		reactAgent.SetAdvancedSettings(req.AdvancedSettings)
	}
	reactAgent.SetProgressCallback(func(event agent.ProgressEvent) {
		data, _ := json.Marshal(event)
		fmt.Fprintf(w, "data: %s\n\n", data)
		flusher.Flush()
	})

	s.mu.Lock()
	s.liveAgents[runID] = reactAgent
	s.mu.Unlock()

	startData, _ := json.Marshal(map[string]string{"type": "run_started", "run_id": runID})
	fmt.Fprintf(w, "data: %s\n\n", startData)
	flusher.Flush()

	report, err := reactAgent.Run(req.Description)
	if err != nil {
		errData, _ := json.Marshal(map[string]string{"type": "error", "detail": err.Error()})
		fmt.Fprintf(w, "data: %s\n\n", errData)
		flusher.Flush()
		return
	}

	s.store.SaveRun(report, uid)
	s.mu.Lock()
	s.liveAgents[report.RunID] = reactAgent
	s.mu.Unlock()
	s.autoSaveAgent(report, uid)

	reportData, _ := json.Marshal(map[string]interface{}{"type": "done", "report": report})
	fmt.Fprintf(w, "data: %s\n\n", reportData)
	flusher.Flush()
}

func (s *Server) chatWithAgent(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]

	s.mu.RLock()
	reactAgent, ok := s.liveAgents[id]
	s.mu.RUnlock()

	if !ok {
		http.Error(w, "No live agent session found", http.StatusNotFound)
		return
	}

	var req struct {
		Message string `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.Message == "" {
		http.Error(w, "message is required", http.StatusBadRequest)
		return
	}

	chatResp, err := reactAgent.Chat(req.Message)
	if err != nil {
		http.Error(w, fmt.Sprintf("Chat error: %v", err), http.StatusInternalServerError)
		return
	}

	if run, ok := s.store.GetRun(id, uid); ok {
		now := time.Now().Format(time.RFC3339)
		run.ChatMessages = append(run.ChatMessages,
			types.ChatMessage{Role: "user", Content: req.Message, Timestamp: now},
		)
		if chatResp.Reply != "" {
			run.ChatMessages = append(run.ChatMessages,
				types.ChatMessage{Role: "assistant", Content: chatResp.Reply, Timestamp: now},
			)
		}
		if chatResp.Report != nil {
			run.DimensionScores = chatResp.Report.DimensionScores
			run.OverallScore = chatResp.Report.OverallScore
			run.Findings = chatResp.Report.Findings
			run.Conversations = chatResp.Report.Conversations
		}
		s.store.SaveRun(run, uid)
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(chatResp)
}

func (s *Server) chatWithAgentStream(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]

	s.mu.RLock()
	reactAgent, ok := s.liveAgents[id]
	s.mu.RUnlock()

	if !ok {
		http.Error(w, "No live agent session found", http.StatusNotFound)
		return
	}

	var req struct {
		Message string `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.Message == "" {
		http.Error(w, "message is required", http.StatusBadRequest)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming not supported", http.StatusInternalServerError)
		return
	}

	reactAgent.SetProgressCallback(func(event agent.ProgressEvent) {
		data, _ := json.Marshal(event)
		fmt.Fprintf(w, "data: %s\n\n", data)
		flusher.Flush()
	})

	chatResp, err := reactAgent.Chat(req.Message)
	reactAgent.SetProgressCallback(nil)

	if err != nil {
		errData, _ := json.Marshal(map[string]string{"type": "error", "detail": err.Error()})
		fmt.Fprintf(w, "data: %s\n\n", errData)
		flusher.Flush()
		return
	}

	if run, ok := s.store.GetRun(id, uid); ok {
		now := time.Now().Format(time.RFC3339)
		run.ChatMessages = append(run.ChatMessages,
			types.ChatMessage{Role: "user", Content: req.Message, Timestamp: now},
		)
		if chatResp.Reply != "" {
			run.ChatMessages = append(run.ChatMessages,
				types.ChatMessage{Role: "assistant", Content: chatResp.Reply, Timestamp: now},
			)
		}
		if chatResp.Report != nil {
			run.DimensionScores = chatResp.Report.DimensionScores
			run.OverallScore = chatResp.Report.OverallScore
			run.Findings = chatResp.Report.Findings
			run.Conversations = chatResp.Report.Conversations
		}
		s.store.SaveRun(run, uid)
		fmt.Printf("[Chat] Saved %d chat messages for run %s\n", len(run.ChatMessages), id)
	} else {
		fmt.Printf("[Chat] WARNING: Could not find run %s to save chat messages\n", id)
	}

	doneData, _ := json.Marshal(map[string]interface{}{"type": "done", "reply": chatResp.Reply, "report": chatResp.Report})
	fmt.Fprintf(w, "data: %s\n\n", doneData)
	flusher.Flush()
}

func (s *Server) approvePlan(w http.ResponseWriter, r *http.Request) {
	id := mux.Vars(r)["id"]

	s.mu.RLock()
	reactAgent, ok := s.liveAgents[id]
	s.mu.RUnlock()

	if !ok {
		http.Error(w, "No live agent session found", http.StatusNotFound)
		return
	}

	var req types.PlanApprovalResponse
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	reactAgent.ApprovePlan(req)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}

func (s *Server) listRuns(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.store.ListRuns(uid))
}

func (s *Server) getRun(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	run, ok := s.store.GetRun(id, uid)
	if !ok {
		http.Error(w, "run not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(run)
}

// === Agents ===

func (s *Server) listAgents(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.store.ListAgents(uid))
}

func (s *Server) createSavedAgent(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req struct {
		Name        string `json:"name"`
		Description string `json:"description"`
		URL         string `json:"url"`
		Model       string `json:"model"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.Name == "" || req.URL == "" {
		http.Error(w, "name and url are required", http.StatusBadRequest)
		return
	}

	now := time.Now()
	saved := &types.SavedAgent{
		ID:          fmt.Sprintf("agent_%d", now.UnixNano()),
		Name:        req.Name,
		Description: req.Description,
		URL:         req.URL,
		Model:       req.Model,
		Status:      "active",
		CreatedAt:   now,
		Tools:       []types.AgentTool{},
	}

	client := agent.NewClient(req.URL)
	if caps, err := client.Discover(); err == nil {
		if caps.HasTools {
			saved.Tools = caps.Tools
		}
		if caps.HasManifest && caps.Manifest != nil {
			if saved.Model == "" {
				saved.Model = caps.Manifest.Model
			}
			if saved.Description == "" {
				saved.Description = caps.Manifest.Description
			}
		}
	}

	s.store.SaveAgent(saved, uid)
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(saved)
}

func (s *Server) getAgent(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	a, ok := s.store.GetAgent(id, uid)
	if !ok {
		http.Error(w, "agent not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(a)
}

func (s *Server) deleteAgentHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	if _, ok := s.store.GetAgent(id, uid); !ok {
		http.Error(w, "agent not found", http.StatusNotFound)
		return
	}
	s.store.DeleteAgent(id, uid)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) autoSaveAgent(report *types.TestReport, userID string) {
	existing := s.store.FindAgentByURL(report.AgentURL, userID)
	if existing != nil {
		existing.TotalRuns++
		now := time.Now()
		existing.LastTested = &now
		existing.LastScore = &report.OverallScore
		s.store.SaveAgent(existing, userID)
		return
	}

	now := time.Now()
	score := report.OverallScore
	saved := &types.SavedAgent{
		ID:         fmt.Sprintf("agent_%d", now.UnixNano()),
		Name:       report.AgentURL,
		URL:        report.AgentURL,
		Status:     "active",
		CreatedAt:  now,
		TotalRuns:  1,
		LastTested: &now,
		LastScore:  &score,
		Tools:      []types.AgentTool{},
	}

	if report.Capabilities != nil {
		if report.Capabilities.HasManifest && report.Capabilities.Manifest != nil {
			saved.Name = report.Capabilities.Manifest.AgentName
			saved.Description = report.Capabilities.Manifest.Description
			saved.Model = report.Capabilities.Manifest.Model
		}
		if report.Capabilities.HasTools {
			saved.Tools = report.Capabilities.Tools
		}
		if report.Capabilities.Health.Agent != "" {
			saved.Name = report.Capabilities.Health.Agent
		}
		if report.Capabilities.Health.Model != "" && saved.Model == "" {
			saved.Model = report.Capabilities.Health.Model
		}
	}

	s.store.SaveAgent(saved, userID)
}

// === Stats ===

func (s *Server) getStats(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	runs := s.store.ListRuns(uid)
	agents := s.store.ListAgents(uid)

	var totalScore float64
	dimTotals := make(map[string]float64)
	dimCounts := make(map[string]int)

	for _, run := range runs {
		totalScore += run.OverallScore
		for dim, score := range run.DimensionScores {
			dimTotals[dim] += score.Score
			dimCounts[dim]++
		}
	}

	avgScore := 0.0
	if len(runs) > 0 {
		avgScore = totalScore / float64(len(runs))
	}

	dimAverages := make(map[string]float64)
	for dim, total := range dimTotals {
		if dimCounts[dim] > 0 {
			dimAverages[dim] = total / float64(dimCounts[dim])
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"total_runs":         len(runs),
		"total_agents":       len(agents),
		"avg_score":          avgScore,
		"recent_runs":        runs,
		"dimension_averages": dimAverages,
	})
}

func (s *Server) healthCheck(w http.ResponseWriter, r *http.Request) {
	s.mu.RLock()
	liveCount := len(s.liveAgents)
	s.mu.RUnlock()

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status":        "healthy",
		"model":         s.evalEngine.GetModel(),
		"live_sessions": liveCount,
	})
}

// === Observability: Traces ===

func (s *Server) apiKeyMiddleware(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		apiKey := r.Header.Get("X-API-Key")
		if apiKey == "" {
			http.Error(w, `{"error":"missing X-API-Key header"}`, http.StatusUnauthorized)
			return
		}

		hash := sha256.Sum256([]byte(apiKey))
		keyHash := hex.EncodeToString(hash[:])

		key, ok := s.store.GetAPIKeyByHash(keyHash)
		if !ok {
			http.Error(w, `{"error":"invalid API key"}`, http.StatusUnauthorized)
			return
		}

		ctx := r.Context()
		ctx = context.WithValue(ctx, userIDKey, key.UserID)
		next.ServeHTTP(w, r.WithContext(ctx))
	}
}

func (s *Server) ingestTraces(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req types.IngestTraceRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	ingested := 0
	for i := range req.Traces {
		trace := &req.Traces[i]
		trace.UserID = uid
		if trace.TraceID == "" {
			trace.TraceID = fmt.Sprintf("tr-%d-%d", time.Now().UnixNano(), i)
		}
		if trace.CreatedAt.IsZero() {
			trace.CreatedAt = time.Now()
		}
		if trace.Status == "" {
			trace.Status = "success"
		}
		if err := s.store.SaveTrace(trace); err == nil {
			ingested++
		}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"ingested": ingested,
		"total":    len(req.Traces),
	})
}

func (s *Server) listTraces(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	limit := 50
	offset := 0
	if v := r.URL.Query().Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			limit = n
		}
	}
	if v := r.URL.Query().Get("offset"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n >= 0 {
			offset = n
		}
	}

	traces := s.store.ListTraces(uid, limit, offset)
	if traces == nil {
		traces = []*types.Trace{}
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(traces)
}

func (s *Server) getTrace(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	trace, ok := s.store.GetTrace(id, uid)
	if !ok {
		http.Error(w, `{"error":"trace not found"}`, http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(trace)
}

func (s *Server) getAnalytics(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	analytics := s.store.GetTraceAnalytics(uid)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(analytics)
}

// === API Keys ===

func generateAPIKey() (string, error) {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return "af_" + hex.EncodeToString(b), nil
}

func hashAPIKey(key string) string {
	h := sha256.Sum256([]byte(key))
	return hex.EncodeToString(h[:])
}

func (s *Server) createAPIKey(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req types.CreateAPIKeyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
		return
	}

	if strings.TrimSpace(req.Name) == "" {
		req.Name = "Default"
	}

	rawKey, err := generateAPIKey()
	if err != nil {
		http.Error(w, `{"error":"failed to generate key"}`, http.StatusInternalServerError)
		return
	}

	key := &types.APIKey{
		ID:        fmt.Sprintf("key-%d", time.Now().UnixNano()),
		UserID:    uid,
		Name:      req.Name,
		KeyHash:   hashAPIKey(rawKey),
		KeyPrefix: rawKey[:11], // "af_" + first 8 hex chars
		CreatedAt: time.Now(),
	}

	if err := s.store.SaveAPIKey(key); err != nil {
		http.Error(w, `{"error":"failed to save key"}`, http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(types.CreateAPIKeyResponse{
		ID:        key.ID,
		Name:      key.Name,
		Key:       rawKey,
		KeyPrefix: key.KeyPrefix,
		CreatedAt: key.CreatedAt,
	})
}

func (s *Server) listAPIKeys(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	keys := s.store.ListAPIKeys(uid)
	if keys == nil {
		keys = []*types.APIKey{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(keys)
}

func (s *Server) deleteAPIKey(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	s.store.DeleteAPIKey(id, uid)
	w.WriteHeader(http.StatusNoContent)
}

// --- Prompts ---

func (s *Server) listPrompts(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.store.ListPrompts(uid))
}

func (s *Server) createPrompt(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req struct {
		Name        string `json:"name"`
		Slug        string `json:"slug"`
		Description string `json:"description"`
		Content     string `json:"content"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.Name == "" || req.Slug == "" {
		http.Error(w, "name and slug are required", http.StatusBadRequest)
		return
	}

	now := time.Now()
	p := &types.Prompt{
		ID: fmt.Sprintf("prm_%d", now.UnixNano()), Name: req.Name, Slug: req.Slug,
		Description: req.Description, ActiveVersion: 1, CreatedAt: now, UpdatedAt: now,
	}
	if err := s.store.SavePrompt(p, uid); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	// Create v1 with content
	content := req.Content
	if content == "" {
		content = "You are a helpful assistant."
	}
	v := &types.PromptVersion{
		ID: fmt.Sprintf("pv_%d", now.UnixNano()), PromptID: p.ID, Version: 1,
		Content: content, Variables: extractVariables(content), CreatedAt: now,
	}
	s.store.SavePromptVersion(v, uid)
	p.Versions = []types.PromptVersion{*v}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(p)
}

func extractVariables(content string) []string {
	var vars []string
	seen := map[string]bool{}
	for i := 0; i < len(content)-3; i++ {
		if content[i] == '{' && content[i+1] == '{' {
			end := -1
			for j := i + 2; j < len(content)-1; j++ {
				if content[j] == '}' && content[j+1] == '}' {
					end = j
					break
				}
			}
			if end > 0 {
				v := content[i+2 : end]
				if !seen[v] {
					vars = append(vars, v)
					seen[v] = true
				}
			}
		}
	}
	return vars
}

func (s *Server) getPromptHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	p, ok := s.store.GetPrompt(id, uid)
	if !ok {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(p)
}

func (s *Server) deletePromptHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	s.store.DeletePrompt(id, uid)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) createPromptVersion(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	promptID := mux.Vars(r)["id"]
	p, ok := s.store.GetPrompt(promptID, uid)
	if !ok {
		http.Error(w, "prompt not found", http.StatusNotFound)
		return
	}

	var req struct {
		Content  string                 `json:"content"`
		Metadata map[string]interface{} `json:"metadata"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	maxVer := 0
	for _, v := range p.Versions {
		if v.Version > maxVer {
			maxVer = v.Version
		}
	}
	now := time.Now()
	v := &types.PromptVersion{
		ID: fmt.Sprintf("pv_%d", now.UnixNano()), PromptID: promptID, Version: maxVer + 1,
		Content: req.Content, Variables: extractVariables(req.Content), Metadata: req.Metadata, CreatedAt: now,
	}
	if err := s.store.SavePromptVersion(v, uid); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(v)
}

func (s *Server) listPromptVersionsHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	promptID := mux.Vars(r)["id"]
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.store.ListPromptVersions(promptID, uid))
}

func (s *Server) setActiveVersionHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	promptID := mux.Vars(r)["id"]
	var req struct {
		Version int `json:"version"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if err := s.store.SetActiveVersion(promptID, req.Version, uid); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{"status": "ok", "active_version": req.Version})
}

func (s *Server) listDatasetsHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	promptID := mux.Vars(r)["id"]
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(s.store.ListDatasets(promptID, uid))
}

func (s *Server) createDatasetHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	promptID := mux.Vars(r)["id"]
	var req struct {
		Name   string                   `json:"name"`
		Inputs []map[string]interface{} `json:"inputs"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	now := time.Now()
	d := &types.PromptDataset{
		ID: fmt.Sprintf("ds_%d", now.UnixNano()), PromptID: promptID, Name: req.Name, Inputs: req.Inputs, CreatedAt: now,
	}
	if err := s.store.SaveDataset(d, uid); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(d)
}

func (s *Server) deleteDatasetHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	did := mux.Vars(r)["did"]
	s.store.DeleteDataset(did, uid)
	w.WriteHeader(http.StatusNoContent)
}

// resolvePrompt is called by the SDK to fetch the active prompt at runtime (API-key authed)
func (s *Server) resolvePrompt(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	slug := r.URL.Query().Get("slug")
	if slug == "" {
		http.Error(w, "slug query param required", http.StatusBadRequest)
		return
	}
	p, ok := s.store.GetPromptBySlug(slug, uid)
	if !ok {
		http.Error(w, "prompt not found", http.StatusNotFound)
		return
	}
	// Find active version content
	var content string
	for _, v := range p.Versions {
		if v.Version == p.ActiveVersion {
			content = v.Content
			break
		}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"prompt_id": p.ID, "slug": p.Slug, "name": p.Name,
		"version": p.ActiveVersion, "content": content, "variables": extractVariables(content),
	})
}

// --- Eval Datasets ---

func (s *Server) listEvalDatasets(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	datasets := s.store.ListEvalDatasets(uid)
	if datasets == nil {
		datasets = []*types.EvalDataset{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(datasets)
}

func (s *Server) createEvalDataset(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	var req struct {
		Name        string               `json:"name"`
		Description string               `json:"description"`
		TestCases   []types.EvalTestCase `json:"test_cases"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.Name == "" {
		http.Error(w, "name is required", http.StatusBadRequest)
		return
	}
	now := time.Now()
	d := &types.EvalDataset{
		ID:          fmt.Sprintf("ed-%d-%s", now.UnixMilli(), randHex(4)),
		Name:        req.Name,
		Description: req.Description,
		TestCases:   req.TestCases,
		CreatedAt:   now,
		UpdatedAt:   now,
	}
	if d.TestCases == nil {
		d.TestCases = []types.EvalTestCase{}
	}
	if err := s.store.SaveEvalDataset(d, uid); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	json.NewEncoder(w).Encode(d)
}

func (s *Server) getEvalDataset(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	d, ok := s.store.GetEvalDataset(id, uid)
	if !ok {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(d)
}

func (s *Server) updateEvalDataset(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]

	d, ok := s.store.GetEvalDataset(id, uid)
	if !ok {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}

	var req struct {
		Name        *string               `json:"name"`
		Description *string               `json:"description"`
		TestCases   *[]types.EvalTestCase `json:"test_cases"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	if req.Name != nil {
		d.Name = strings.TrimSpace(*req.Name)
	}
	if req.Description != nil {
		d.Description = *req.Description
	}
	if req.TestCases != nil {
		d.TestCases = *req.TestCases
		if d.TestCases == nil {
			d.TestCases = []types.EvalTestCase{}
		}
	}
	d.UpdatedAt = time.Now()

	if err := s.store.SaveEvalDataset(d, uid); err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(d)
}

func (s *Server) deleteEvalDataset(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	s.store.DeleteEvalDataset(id, uid)
	w.WriteHeader(http.StatusNoContent)
}

func randHex(n int) string {
	b := make([]byte, n)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func (s *Server) runEvalDataset(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	datasetID := mux.Vars(r)["id"]

	ds, ok := s.store.GetEvalDataset(datasetID, uid)
	if !ok {
		http.Error(w, "dataset not found", http.StatusNotFound)
		return
	}

	var req struct {
		AgentURL          string            `json:"agent_url"`
		AgentName         string            `json:"agent_name"`
		Scorers           []string          `json:"scorers"`
		Endpoint          string            `json:"endpoint"`
		Method            string            `json:"method"`
		MessageField      string            `json:"message_field"`
		ResponseTextField string            `json:"response_text_field"`
		TimeoutSec        int               `json:"timeout_sec"`
		Headers           map[string]string `json:"headers"`
		DeliveryMode      string            `json:"delivery_mode"` // "json", "multipart", or "local_sync"
		SyncDirectory     string            `json:"sync_directory"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	if req.AgentURL == "" {
		http.Error(w, "agent_url is required", http.StatusBadRequest)
		return
	}
	if len(req.Scorers) == 0 {
		req.Scorers = []string{"exact_match", "contains", "no_error"}
	}
	if req.Endpoint == "" {
		req.Endpoint = "/chat"
	}
	if req.Method == "" {
		req.Method = "POST"
	}
	if req.MessageField == "" {
		req.MessageField = "message"
	}
	if req.ResponseTextField == "" {
		req.ResponseTextField = "text"
	}
	if req.TimeoutSec <= 0 {
		req.TimeoutSec = 120
	}
	if req.Headers == nil {
		req.Headers = map[string]string{}
	}

	now := time.Now()
	run := &types.EvalRun{
		ID:          fmt.Sprintf("er-%d-%s", now.UnixMilli(), randHex(4)),
		DatasetID:   datasetID,
		DatasetName: ds.Name,
		AgentURL:    req.AgentURL,
		AgentName:   req.AgentName,
		Status:      "running",
		Scorers:     req.Scorers,
		Results:     []types.EvalResult{},
		Summary:     map[string]types.EvalScoreSummary{},
		CreatedAt:   now,
	}
	s.store.SaveEvalRun(run, uid)

	// Run eval in background, stream progress via SSE
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	flusher, _ := w.(http.Flusher)

	sendSSE := func(data interface{}) {
		b, _ := json.Marshal(data)
		fmt.Fprintf(w, "data: %s\n\n", b)
		if flusher != nil {
			flusher.Flush()
		}
	}

	// Send run_id first
	sendSSE(map[string]interface{}{"type": "started", "run_id": run.ID, "total": len(ds.TestCases)})

	agentURL := strings.TrimRight(req.AgentURL, "/")

	for i, tc := range ds.TestCases {
		sendSSE(map[string]interface{}{"type": "progress", "index": i, "total": len(ds.TestCases), "input": tc.Input})

		result := types.EvalResult{
			Input:          tc.Input,
			ExpectedOutput: tc.ExpectedOutput,
			Assessments:    map[string]types.EvalAssessment{},
		}

		// Call the agent
		start := time.Now()
		agentResp, err := callAgent(agentURL, tc.Input, req.Endpoint, req.Method, req.MessageField, req.ResponseTextField, req.TimeoutSec, req.Headers, req.DeliveryMode, req.SyncDirectory)
		result.LatencyMs = time.Since(start).Milliseconds()

		if err != nil {
			result.State = "error"
			result.Error = err.Error()
		} else {
			result.State = "ok"
			result.Output = agentResp
		}

		// Run scorers
		for _, scorer := range req.Scorers {
			assessment := runScorer(scorer, result.Output, tc.ExpectedOutput, result.State)
			result.Assessments[scorer] = assessment
		}

		run.Results = append(run.Results, result)

		sendSSE(map[string]interface{}{
			"type":   "result",
			"index":  i,
			"result": result,
		})
	}

	// Compute summary
	for _, scorer := range req.Scorers {
		passCount := 0
		for _, r := range run.Results {
			if a, ok := r.Assessments[scorer]; ok && a.Pass {
				passCount++
			}
		}
		total := len(run.Results)
		rate := 0.0
		if total > 0 {
			rate = float64(passCount) / float64(total)
		}
		run.Summary[scorer] = types.EvalScoreSummary{
			Scorer:    scorer,
			PassRate:  rate,
			PassCount: passCount,
			Total:     total,
		}
	}

	completedAt := time.Now()
	run.CompletedAt = &completedAt
	run.Status = "completed"
	s.store.SaveEvalRun(run, uid)

	sendSSE(map[string]interface{}{"type": "done", "run": run})
}

func callAgent(
	agentURL string,
	input interface{},
	endpoint string,
	method string,
	messageField string,
	responseTextField string,
	timeoutSec int,
	headers map[string]string,
	deliveryMode string,
	syncDirectory string,
) (string, error) {
	if endpoint == "" {
		endpoint = "/chat"
	}
	if !strings.HasPrefix(endpoint, "/") && !strings.HasPrefix(endpoint, "http://") && !strings.HasPrefix(endpoint, "https://") {
		endpoint = "/" + endpoint
	}
	targetURL := endpoint
	if !strings.HasPrefix(endpoint, "http://") && !strings.HasPrefix(endpoint, "https://") {
		targetURL = strings.TrimRight(agentURL, "/") + endpoint
	}
	if method == "" {
		method = "POST"
	}
	method = strings.ToUpper(strings.TrimSpace(method))
	if messageField == "" {
		messageField = "message"
	}
	if timeoutSec <= 0 {
		timeoutSec = 120
	}

	var reqBody io.Reader
	var contentType string

	// Helper to extract base64 from a data URI
	extractB64 := func(dataURI string) (string, string) {
		comma := strings.Index(dataURI, ",")
		if comma == -1 {
			return "", ""
		}
		ext := "file"
		header := dataURI[:comma]
		if strings.Contains(header, "pdf") {
			ext = "pdf"
		} else if strings.Contains(header, "png") {
			ext = "png"
		} else if strings.Contains(header, "jpeg") {
			ext = "jpeg"
		} else if strings.Contains(header, "csv") {
			ext = "csv"
		}
		return dataURI[comma+1:], ext
	}

	if deliveryMode == "multipart" {
		bodyBuffer := &bytes.Buffer{}
		writer := multipart.NewWriter(bodyBuffer)

		if bodyMap, ok := input.(map[string]interface{}); ok {
			for k, v := range bodyMap {
				if s, isStr := v.(string); isStr && strings.HasPrefix(s, "data:") {
					b64, ext := extractB64(s)
					if b64 != "" {
						dataBytes, err := base64.StdEncoding.DecodeString(b64)
						if err == nil {
							part, _ := writer.CreateFormFile(k, fmt.Sprintf("upload.%s", ext))
							part.Write(dataBytes)
							continue
						}
					}
				}
				
				// Keep as normal field
				strVal := ""
				if s, isStr := v.(string); isStr {
					strVal = s
				} else {
					b, _ := json.Marshal(v)
					strVal = string(b)
				}
				writer.WriteField(k, strVal)
			}
		} else {
			b, _ := json.Marshal(input)
			writer.WriteField(messageField, string(b))
		}

		writer.Close()
		reqBody = bodyBuffer
		contentType = writer.FormDataContentType()

	} else if deliveryMode == "local_sync" {
		// Deep string replacement for local sync

		// Very basic extraction of data URIs
		var walkAndReplace func(v interface{}) interface{}
		walkAndReplace = func(v interface{}) interface{} {
			switch item := v.(type) {
			case string:
				if strings.HasPrefix(item, "data:") {
					b64, ext := extractB64(item)
					if b64 != "" {
						dataBytes, err := base64.StdEncoding.DecodeString(b64)
						if err == nil {
							filename := fmt.Sprintf("upload_%d.%s", time.Now().UnixNano(), ext)
							writePath := filename
							if syncDirectory != "" {
								writePath = filepath.Join(syncDirectory, filename)
								os.MkdirAll(syncDirectory, 0755)
							} else {
								// Default to a data folder if none specified
								os.MkdirAll(".testing/data", 0755)
								writePath = filepath.Join(".testing/data", filename)
							}
							os.WriteFile(writePath, dataBytes, 0644)
							return filename
						}
					}
				}
				return item
			case map[string]interface{}:
				newMap := make(map[string]interface{})
				for k, v := range item {
					newMap[k] = walkAndReplace(v)
				}
				return newMap
			case []interface{}:
				newArr := make([]interface{}, len(item))
				for i, v := range item {
					newArr[i] = walkAndReplace(v)
				}
				return newArr
			}
			return v
		}

		mutatedInput := walkAndReplace(input)
		var finalBody interface{}
		if _, isMap := mutatedInput.(map[string]interface{}); isMap {
			finalBody = mutatedInput
		} else {
			finalBody = map[string]interface{}{messageField: mutatedInput}
		}
		bodyBytes, _ := json.Marshal(finalBody)
		reqBody = strings.NewReader(string(bodyBytes))
		contentType = "application/json"

	} else {
		// Default JSON execution
		var finalBody interface{}
		if _, isMap := input.(map[string]interface{}); isMap {
			finalBody = input
		} else {
			finalBody = map[string]interface{}{messageField: input}
		}
		body, _ := json.Marshal(finalBody)
		reqBody = strings.NewReader(string(body))
		contentType = "application/json"
	}

	ctx, cancel := context.WithTimeout(context.Background(), time.Duration(timeoutSec)*time.Second)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, method, targetURL, reqBody)
	if err != nil {
		return "", err
	}

	hasContentType := false
	for k, v := range headers {
		req.Header.Set(k, v)
		if strings.EqualFold(k, "Content-Type") && strings.TrimSpace(v) != "" {
			hasContentType = true
		}
	}
	if !hasContentType && contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	bodyBytes, readErr := io.ReadAll(resp.Body)
	if readErr != nil {
		return "", readErr
	}

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		msg := strings.TrimSpace(string(bodyBytes))
		if msg == "" {
			msg = fmt.Sprintf("agent returned %d", resp.StatusCode)
		}
		return "", fmt.Errorf("%s", msg)
	}

	var result map[string]interface{}
	if err := json.Unmarshal(bodyBytes, &result); err != nil {
		plain := strings.TrimSpace(string(bodyBytes))
		if plain == "" {
			return "", nil
		}
		return plain, nil
	}

	if responseTextField != "" {
		if v, ok := result[responseTextField]; ok {
			if s, ok := v.(string); ok {
				return s, nil
			}
			b, _ := json.Marshal(v)
			return string(b), nil
		}
	}

	// Try common response fields
	for _, key := range []string{"text", "response", "content", "answer", "reply"} {
		if v, ok := result[key]; ok {
			if s, ok := v.(string); ok {
				return s, nil
			}
		}
	}
	// Fallback to full JSON
	b, _ := json.Marshal(result)
	return string(b), nil
}

func runScorer(scorer string, output string, expected string, state string) types.EvalAssessment {
	switch scorer {
	case "exact_match":
		pass := strings.TrimSpace(output) == strings.TrimSpace(expected)
		reason := "exact match"
		if !pass {
			reason = "output does not exactly match expected"
		}
		score := 0.0
		if pass {
			score = 1.0
		}
		return types.EvalAssessment{Pass: pass, Score: score, Reason: reason}

	case "contains":
		if expected == "" {
			return types.EvalAssessment{Pass: true, Score: 1.0, Reason: "no expected output to check"}
		}
		pass := strings.Contains(strings.ToLower(output), strings.ToLower(expected))
		reason := "output contains expected"
		if !pass {
			reason = "output does not contain expected text"
		}
		score := 0.0
		if pass {
			score = 1.0
		}
		return types.EvalAssessment{Pass: pass, Score: score, Reason: reason}

	case "no_error":
		pass := state == "ok"
		reason := "no error"
		if !pass {
			reason = "agent returned an error"
		}
		score := 0.0
		if pass {
			score = 1.0
		}
		return types.EvalAssessment{Pass: pass, Score: score, Reason: reason}

	case "non_empty":
		pass := strings.TrimSpace(output) != ""
		reason := "output is non-empty"
		if !pass {
			reason = "output is empty"
		}
		score := 0.0
		if pass {
			score = 1.0
		}
		return types.EvalAssessment{Pass: pass, Score: score, Reason: reason}

	default:
		return types.EvalAssessment{Pass: false, Score: 0, Reason: "unknown scorer: " + scorer}
	}
}

func (s *Server) listEvalRunsHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	datasetID := r.URL.Query().Get("dataset_id")
	var runs []*types.EvalRun
	if datasetID != "" {
		runs = s.store.ListEvalRunsByDataset(datasetID, uid)
	} else {
		runs = s.store.ListEvalRuns(uid)
	}
	if runs == nil {
		runs = []*types.EvalRun{}
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(runs)
}

func (s *Server) getEvalRunHandler(w http.ResponseWriter, r *http.Request) {
	uid := getUserID(r)
	id := mux.Vars(r)["id"]
	run, ok := s.store.GetEvalRun(id, uid)
	if !ok {
		http.Error(w, "not found", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(run)
}
