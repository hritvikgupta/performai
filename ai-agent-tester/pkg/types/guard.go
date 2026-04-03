package types

import "time"

// --- Guard Evaluation ---

type GuardEvalRequest struct {
	Input        string            `json:"input"`
	Output       string            `json:"output"`
	Grounding    map[string]string `json:"grounding,omitempty"`
	CheckType    string            `json:"check_type"`
	AgentName    string            `json:"agent_name,omitempty"`
	FunctionName string            `json:"function_name,omitempty"`
}

type GuardEvalResponse struct {
	Score     float64 `json:"score"`
	Reasoning string  `json:"reasoning"`
	CheckType string  `json:"check_type"`
}

// --- Guard Approval ---

type GuardApproval struct {
	ID           string            `json:"id"`
	UserID       string            `json:"user_id"`
	AgentName    string            `json:"agent_name"`
	FunctionName string            `json:"function_name"`
	CheckType    string            `json:"check_type"`
	Score        float64           `json:"score"`
	Threshold    float64           `json:"threshold"`
	Reasoning    string            `json:"reasoning"`
	Input        string            `json:"input"`
	Output       string            `json:"output"`
	Grounding    map[string]string `json:"grounding,omitempty"`
	Status       string            `json:"status"` // pending, approved, rejected, timeout
	EditedOutput string            `json:"edited_output,omitempty"`
	Feedback     string            `json:"feedback,omitempty"`
	TimeoutSec   int               `json:"timeout_sec"`
	CreatedAt    time.Time         `json:"created_at"`
	ResolvedAt   *time.Time        `json:"resolved_at,omitempty"`
}

type GuardApprovalCreateRequest struct {
	AgentName    string            `json:"agent_name"`
	FunctionName string            `json:"function_name"`
	CheckType    string            `json:"check_type"`
	Score        float64           `json:"score"`
	Threshold    float64           `json:"threshold"`
	Reasoning    string            `json:"reasoning"`
	Input        string            `json:"input"`
	Output       string            `json:"output"`
	Grounding    map[string]string `json:"grounding,omitempty"`
	TimeoutSec   int               `json:"timeout_sec"`
}

type GuardApprovalCreateResponse struct {
	ApprovalID string `json:"approval_id"`
}

type GuardStatusResponse struct {
	Status       string `json:"status"`
	EditedOutput string `json:"edited_output,omitempty"`
	Feedback     string `json:"feedback,omitempty"`
}

type GuardRespondRequest struct {
	Approved     bool   `json:"approved"`
	EditedOutput string `json:"edited_output,omitempty"`
	Feedback     string `json:"feedback,omitempty"`
}
