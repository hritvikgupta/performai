package types

import "time"

// --- Observability: Traces & Spans ---

// Trace represents a single request/response cycle captured in production
type Trace struct {
	TraceID   string                 `json:"trace_id"`
	AgentID   string                 `json:"agent_id,omitempty"`
	AgentName string                 `json:"agent_name"`
	UserID    string                 `json:"user_id"`
	SessionID string                 `json:"session_id,omitempty"`
	Input     string                 `json:"input"`
	Output    string                 `json:"output"`
	LatencyMs int64                  `json:"latency_ms"`
	TokensIn  int                    `json:"tokens_in"`
	TokensOut int                    `json:"tokens_out"`
	Cost      float64                `json:"cost"`
	Status    string                 `json:"status"` // success, error
	Error     string                 `json:"error,omitempty"`
	Spans     []Span                 `json:"spans"`
	Metadata  map[string]interface{} `json:"metadata,omitempty"`
	Tags      []string               `json:"tags,omitempty"`
	CreatedAt time.Time              `json:"created_at"`
}

// Span represents a sub-operation within a trace (LLM call, tool call, retrieval, etc.)
type Span struct {
	SpanID    string                 `json:"span_id"`
	TraceID   string                 `json:"trace_id"`
	ParentID  string                 `json:"parent_id,omitempty"`
	Type      string                 `json:"type"` // llm, tool, retrieval, custom
	Name      string                 `json:"name"`
	Input     string                 `json:"input"`
	Output    string                 `json:"output"`
	LatencyMs int64                  `json:"latency_ms"`
	TokensIn  int                    `json:"tokens_in,omitempty"`
	TokensOut int                    `json:"tokens_out,omitempty"`
	Model     string                 `json:"model,omitempty"`
	Status    string                 `json:"status"` // success, error
	Error     string                 `json:"error,omitempty"`
	Metadata  map[string]interface{} `json:"metadata,omitempty"`
	StartedAt time.Time              `json:"started_at"`
	EndedAt   time.Time              `json:"ended_at"`
}

// TraceAnalytics holds aggregated metrics for the observability dashboard
type TraceAnalytics struct {
	TotalTraces  int              `json:"total_traces"`
	AvgLatencyMs float64          `json:"avg_latency_ms"`
	P95LatencyMs float64          `json:"p95_latency_ms"`
	ErrorRate    float64          `json:"error_rate"`
	TotalTokens  int64            `json:"total_tokens"`
	TotalCost    float64          `json:"total_cost"`
	TracesOverTime []TimeseriesPoint `json:"traces_over_time"`
	LatencyOverTime []TimeseriesPoint `json:"latency_over_time"`
	ErrorsOverTime  []TimeseriesPoint `json:"errors_over_time"`
	CostOverTime    []TimeseriesPoint `json:"cost_over_time"`
	TopAgents       []AgentUsage      `json:"top_agents"`
}

// TimeseriesPoint is a single data point in a time series
type TimeseriesPoint struct {
	Timestamp string  `json:"timestamp"`
	Value     float64 `json:"value"`
}

// AgentUsage tracks per-agent usage stats
type AgentUsage struct {
	AgentName  string  `json:"agent_name"`
	TraceCount int     `json:"trace_count"`
	AvgLatency float64 `json:"avg_latency"`
	ErrorRate  float64 `json:"error_rate"`
	TotalCost  float64 `json:"total_cost"`
}

// --- API Keys for SDK auth ---

// APIKey allows the SDK to authenticate with the platform from production
type APIKey struct {
	ID        string    `json:"id"`
	UserID    string    `json:"user_id"`
	Name      string    `json:"name"`
	KeyHash   string    `json:"-"`
	KeyPrefix string    `json:"key_prefix"` // first 8 chars for display
	CreatedAt time.Time `json:"created_at"`
}

// CreateAPIKeyRequest is the request to create a new API key
type CreateAPIKeyRequest struct {
	Name string `json:"name"`
}

// CreateAPIKeyResponse returns the full key only once on creation
type CreateAPIKeyResponse struct {
	ID        string    `json:"id"`
	Name      string    `json:"name"`
	Key       string    `json:"key"` // full key, shown only once
	KeyPrefix string    `json:"key_prefix"`
	CreatedAt time.Time `json:"created_at"`
}

// IngestTraceRequest is what the SDK sends to log a trace
type IngestTraceRequest struct {
	Traces []Trace `json:"traces"`
}
