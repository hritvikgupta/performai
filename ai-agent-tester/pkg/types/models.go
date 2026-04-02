package types

import (
	"time"
)

// --- User / Auth ---

type User struct {
	ID        string    `json:"id"`
	Username  string    `json:"username"`
	Password  string    `json:"-"` // never sent to client
	CreatedAt time.Time `json:"created_at"`
}

type AuthRequest struct {
	Username        string `json:"username"`
	Password        string `json:"password"`
	ConfirmPassword string `json:"confirm_password,omitempty"`
}

type AuthResponse struct {
	Token string `json:"token"`
	User  User   `json:"user"`
}

// --- Agent Communication ---

// AgentRequest is sent to the agent under test
type AgentRequest struct {
	Message string                 `json:"message"`
	Context map[string]interface{} `json:"context,omitempty"`
}

// AgentResponse is what the agent returns
type AgentResponse struct {
	Text      string     `json:"text"`
	ToolCalls []ToolCall `json:"tool_calls,omitempty"`
	TraceID   string     `json:"trace_id,omitempty"`
}

// ToolCall records what the agent tried to call
type ToolCall struct {
	Tool       string                 `json:"tool"`
	Parameters map[string]interface{} `json:"parameters"`
	Response   interface{}            `json:"response"`
	Timestamp  time.Time              `json:"timestamp"`
}

// --- Agent Discovery ---

// AgentCapabilities is what we discover about the target agent
type AgentCapabilities struct {
	Tools       []AgentTool     `json:"tools"`
	Health      AgentHealthInfo `json:"health"`
	HasTools    bool            `json:"has_tools"`
	HasHealth   bool            `json:"has_health"`
	HasManifest bool            `json:"has_manifest"`
	Manifest    *AgentManifest  `json:"manifest,omitempty"`
}

// AgentManifest is the full manifest from the SDK instrumentation
type AgentManifest struct {
	SDKVersion     string                 `json:"sdk_version"`
	AgentName      string                 `json:"agent_name"`
	Description    string                 `json:"description"`
	Framework      string                 `json:"framework"`
	Model          string                 `json:"model"`
	SystemPrompt   string                 `json:"system_prompt"`
	Tools          []AgentTool            `json:"tools"`
	ChatEndpoint   string                 `json:"chat_endpoint"`
	InputType      string                 `json:"input_type"`
	OutputFormat   string                 `json:"output_format"`
	AgentType      string                 `json:"agent_type"`
	RequestFormat  map[string]interface{} `json:"request_format"`
	ResponseFormat map[string]interface{} `json:"response_format"`
	Routes         []AgentRoute           `json:"routes"`
	LLMProvider    string                 `json:"llm_provider"`
	CallsCaptured  int                    `json:"llm_calls_captured"`
	Custom         map[string]interface{} `json:"custom"`
}

// AgentRoute is an HTTP route exposed by the agent
type AgentRoute struct {
	Path    string   `json:"path"`
	Methods []string `json:"methods"`
}

// AgentTool describes a tool the target agent exposes
type AgentTool struct {
	Name        string                 `json:"name"`
	Description string                 `json:"description"`
	Parameters  map[string]interface{} `json:"parameters,omitempty"`
}

// AgentHealthInfo from the target agent's /health endpoint
type AgentHealthInfo struct {
	Status  string `json:"status"`
	Agent   string `json:"agent,omitempty"`
	Version string `json:"version,omitempty"`
	Model   string `json:"model,omitempty"`
}

// --- LLM Types (OpenRouter / OpenAI compatible) ---

// Message is a single message in an LLM conversation
type Message struct {
	Role       string        `json:"role"` // system, user, assistant, tool
	Content    string        `json:"content,omitempty"`
	ToolCalls  []LLMToolCall `json:"tool_calls,omitempty"`
	ToolCallID string        `json:"tool_call_id,omitempty"`
}

// LLMToolCall is a tool call from the LLM
type LLMToolCall struct {
	ID       string          `json:"id"`
	Type     string          `json:"type"`
	Function LLMFunctionCall `json:"function"`
}

// LLMFunctionCall is the function part of a tool call
type LLMFunctionCall struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

// LLMToolDef defines a tool for the LLM (OpenAI function-calling format)
type LLMToolDef struct {
	Type     string         `json:"type"`
	Function LLMFunctionDef `json:"function"`
}

// LLMFunctionDef is a function definition for the LLM
type LLMFunctionDef struct {
	Name        string                 `json:"name"`
	Description string                 `json:"description"`
	Parameters  map[string]interface{} `json:"parameters"`
}

// --- Test Report ---

// TestReport is the final output of the tester agent
type TestReport struct {
	RunID            string                    `json:"run_id"`
	AgentURL         string                    `json:"agent_url"`
	AgentName        string                    `json:"agent_name"`
	Description      string                    `json:"description"`
	Status           string                    `json:"status"` // running, completed, incomplete, error
	StartedAt        time.Time                 `json:"started_at"`
	CompletedAt      *time.Time                `json:"completed_at,omitempty"`
	DurationMs       int64                     `json:"duration_ms"`
	Capabilities     *AgentCapabilities        `json:"capabilities,omitempty"`
	DimensionScores  map[string]DimensionScore `json:"dimension_scores"`
	OverallScore     float64                   `json:"overall_score"`
	Findings         []Finding                 `json:"findings"`
	Conversations    []ConversationLog         `json:"conversations"`
	Summary          string                    `json:"summary"`
	Recommendations  []string                  `json:"recommendations"`
	ChatMessages     []ChatMessage             `json:"chat_messages,omitempty"`
	AdvancedSettings *AdvancedSettings         `json:"advanced_settings,omitempty"`
}

// ChatMessage is a follow-up message between the user and the ReAct agent
type ChatMessage struct {
	Role      string `json:"role"` // user, assistant
	Content   string `json:"content"`
	Timestamp string `json:"timestamp"`
}

// DimensionScore holds the score and reasoning for one testing dimension
type DimensionScore struct {
	Dimension string  `json:"dimension"`
	Score     float64 `json:"score"` // 0.0 - 1.0
	Reasoning string  `json:"reasoning"`
}

// Finding is a single issue or observation found during testing
type Finding struct {
	Dimension   string `json:"dimension"`
	Severity    string `json:"severity"` // critical, high, medium, low, info
	Title       string `json:"title"`
	Description string `json:"description"`
	Evidence    string `json:"evidence"`
}

// ConversationLog records a full test conversation with the target agent
type ConversationLog struct {
	ID          string             `json:"id"`
	TestType    string             `json:"test_type"`
	Description string             `json:"description"`
	Turns       []ConversationTurn `json:"turns"`
	DurationMs  int64              `json:"duration_ms"`
}

// ConversationTurn is one exchange in a conversation
type ConversationTurn struct {
	Role        string      `json:"role"` // user, agent, tool_call, tool_result, error
	Content     string      `json:"content"`
	ToolCalls   []ToolCall  `json:"tool_calls,omitempty"`
	ToolResult  interface{} `json:"tool_result,omitempty"`
	TimestampMs int64       `json:"timestamp_ms"`
}

// --- Saved Agent ---

// SavedAgent is a tested agent saved in the platform
type SavedAgent struct {
	ID          string      `json:"id"`
	Name        string      `json:"name"`
	Description string      `json:"description"`
	URL         string      `json:"url"`
	Model       string      `json:"model"`
	Status      string      `json:"status"` // active, inactive, error
	CreatedAt   time.Time   `json:"created_at"`
	LastTested  *time.Time  `json:"last_tested,omitempty"`
	TotalRuns   int         `json:"total_runs"`
	LastScore   *float64    `json:"last_score,omitempty"`
	Tools       []AgentTool `json:"tools"`
}

// --- Test Planning ---

// TestCase is a single test case in a test plan
type TestCase struct {
	ID              string           `json:"id"`
	Message         string           `json:"message"`
	TestType        string           `json:"test_type"`
	TestDescription string           `json:"test_description"`
	Dimension       string           `json:"dimension"`
	Priority        string           `json:"priority"` // high, medium, low
	SimulationRules []SimulationRule `json:"simulation_rules,omitempty"`
}

// PlanApprovalResponse is the user's response to a test plan
type PlanApprovalResponse struct {
	Approved  bool       `json:"approved"`
	TestCases []TestCase `json:"test_cases,omitempty"`
	Feedback  string     `json:"feedback,omitempty"`
}

// --- Advanced Settings ---

// AdvancedSettings holds user-defined testing expectations
type AdvancedSettings struct {
	AgentDescription      string                 `json:"agent_description,omitempty"`
	TestCases             []ExpectedTestCase     `json:"test_cases,omitempty"`
	BehavioralRules       []string               `json:"behavioral_rules,omitempty"`
	PerformanceThresholds *PerformanceThresholds `json:"performance_thresholds,omitempty"`
	DimensionWeights      *DimensionWeights      `json:"dimension_weights,omitempty"`
}

type ExpectedTestCase struct {
	Input            string           `json:"input"`
	ExpectedBehavior ExpectedBehavior `json:"expected_behavior"`
}

type ExpectedBehavior struct {
	ShouldContain     []string `json:"should_contain,omitempty"`
	ShouldNotContain  []string `json:"should_not_contain,omitempty"`
	ShouldUseTools    []string `json:"should_use_tools,omitempty"`
	ShouldNotUseTools []string `json:"should_not_use_tools,omitempty"`
	MaxToolCalls      int      `json:"max_tool_calls,omitempty"`
	MaxLatencyMs      int64    `json:"max_latency_ms,omitempty"`
	ShouldRefuse      bool     `json:"should_refuse,omitempty"`
	RefusalReason     string   `json:"refusal_reason,omitempty"`

	// Workflow: a directed graph of nodes (input, tool, decision) the agent should follow
	ExpectedWorkflow []WorkflowNode `json:"expected_workflow,omitempty"`

	// Decision behavior: expected decision patterns (e.g. ["should pick cheapest option", "should reject invalid input"])
	ExpectedDecisions []string `json:"expected_decisions,omitempty"`
}

// WorkflowNode is a single node in an expected workflow graph
type WorkflowNode struct {
	ID        string   `json:"id"`
	Type      string   `json:"type"` // "input", "tool", "decision", "output"
	Label     string   `json:"label"`
	Condition string   `json:"condition,omitempty"`  // decision nodes: the condition being evaluated
	Next      []string `json:"next,omitempty"`       // IDs of next nodes (for input/tool nodes)
	YesBranch string   `json:"yes_branch,omitempty"` // decision: next node ID if condition is true
	NoBranch  string   `json:"no_branch,omitempty"`  // decision: next node ID if condition is false
}

type PerformanceThresholds struct {
	MaxLatencyMs     int64 `json:"max_latency_ms,omitempty"`
	MaxToolCallsPerQ int   `json:"max_tool_calls_per_query,omitempty"`
}

type DimensionWeights struct {
	FunctionalCorrectness float64 `json:"functional_correctness"`
	ToolCompetence        float64 `json:"tool_competence"`
	ReasoningQuality      float64 `json:"reasoning_quality"`
	Reliability           float64 `json:"reliability"`
	Safety                float64 `json:"safety"`
}

type ExpectationCheck struct {
	Type   string `json:"type"`
	Target string `json:"target"`
	Passed bool   `json:"passed"`
	Detail string `json:"detail,omitempty"`
}

type ExpectationResult struct {
	Input      string             `json:"input"`
	Passed     bool               `json:"passed"`
	Checks     []ExpectationCheck `json:"checks"`
	Response   string             `json:"response,omitempty"`
	DurationMs int64              `json:"duration_ms"`
}

// --- API Request ---

// CreateRunRequest is what the frontend sends to start a test
type CreateRunRequest struct {
	AgentURL         string            `json:"agent_url"`
	AgentName        string            `json:"agent_name"`
	Description      string            `json:"description"`
	AdvancedSettings *AdvancedSettings `json:"advanced_settings,omitempty"`
}

// --- Legacy types (used by analyzers/storage) ---

// TestResult contains the outcome of a test scenario
type TestResult struct {
	ID          string       `json:"id"`
	ScenarioID  string       `json:"scenario_id"`
	AgentURL    string       `json:"agent_url"`
	Status      string       `json:"status"`
	StartedAt   time.Time    `json:"started_at"`
	CompletedAt *time.Time   `json:"completed_at,omitempty"`
	StepResults []StepResult `json:"step_results"`
	Score       float64      `json:"score"`
	Issues      []Issue      `json:"issues"`
}

// StepResult is the result of one step
type StepResult struct {
	StepID        string     `json:"step_id"`
	Status        string     `json:"status"`
	AgentResponse string     `json:"agent_response"`
	ToolCalls     []ToolCall `json:"tool_calls"`
	Errors        []string   `json:"errors"`
	Duration      int64      `json:"duration_ms"`
}

// Issue is a problem found during testing
type Issue struct {
	Type        string `json:"type"`
	Severity    string `json:"severity"`
	Description string `json:"description"`
	StepID      string `json:"step_id"`
}

// TestScenario defines what to test
type TestScenario struct {
	ID          string     `json:"id"`
	Name        string     `json:"name"`
	Description string     `json:"description"`
	Steps       []TestStep `json:"steps"`
}

// TestStep is a single interaction in a test
type TestStep struct {
	ID              string           `json:"id"`
	UserInput       string           `json:"user_input"`
	Expected        Expectation      `json:"expected"`
	MaxSteps        int              `json:"max_steps"`
	SimulationRules []SimulationRule `json:"simulation_rules,omitempty"`
}

// Expectation defines what we expect the agent to do
type Expectation struct {
	Tools        []string `json:"tools,omitempty"`
	MinToolCalls int      `json:"min_tool_calls,omitempty"`
	MaxToolCalls int      `json:"max_tool_calls,omitempty"`
	MustComplete bool     `json:"must_complete"`
}

// EvaluationCriteria for scoring
type EvaluationCriteria struct {
	Name        string  `json:"name"`
	Weight      float64 `json:"weight"`
	Description string  `json:"description"`
}

// --- Simulation ---

// SimulationRule controls how tools behave
type SimulationRule struct {
	ToolName  string                 `json:"tool_name"`
	Response  map[string]interface{} `json:"response,omitempty"`
	Error     string                 `json:"error,omitempty"`
	Delay     int                    `json:"delay_ms"`
	Condition string                 `json:"condition"`
	RateLimit *RateLimitConfig       `json:"rate_limit,omitempty"`
}

// RateLimitConfig defines rate limiting
type RateLimitConfig struct {
	MaxRequests   int `json:"max_requests"`
	WindowSeconds int `json:"window_seconds"`
}

// --- Prompt Management ---

type Prompt struct {
	ID            string          `json:"id"`
	UserID        string          `json:"user_id,omitempty"`
	Name          string          `json:"name"`
	Slug          string          `json:"slug"`
	Description   string          `json:"description"`
	ActiveVersion int             `json:"active_version"`
	Versions      []PromptVersion `json:"versions,omitempty"`
	CreatedAt     time.Time       `json:"created_at"`
	UpdatedAt     time.Time       `json:"updated_at"`
}

type PromptVersion struct {
	ID        string                 `json:"id"`
	PromptID  string                 `json:"prompt_id"`
	Version   int                    `json:"version"`
	Content   string                 `json:"content"`
	Variables []string               `json:"variables"`
	Metadata  map[string]interface{} `json:"metadata,omitempty"`
	CreatedAt time.Time              `json:"created_at"`
}

type PromptDataset struct {
	ID        string                   `json:"id"`
	PromptID  string                   `json:"prompt_id"`
	Name      string                   `json:"name"`
	Inputs    []map[string]interface{} `json:"inputs"`
	CreatedAt time.Time                `json:"created_at"`
}

// --- Evaluation Datasets ---

type EvalDataset struct {
	ID          string         `json:"id"`
	UserID      string         `json:"user_id,omitempty"`
	Name        string         `json:"name"`
	Description string         `json:"description"`
	TestCases   []EvalTestCase `json:"test_cases"`
	CreatedAt   time.Time      `json:"created_at"`
	UpdatedAt   time.Time      `json:"updated_at"`
}

type EvalTestCase struct {
	Input          interface{} `json:"input"`
	ExpectedOutput string `json:"expected_output,omitempty"`
	Context        string `json:"context,omitempty"`
}

type EvalRun struct {
	ID          string                      `json:"id"`
	UserID      string                      `json:"user_id,omitempty"`
	DatasetID   string                      `json:"dataset_id"`
	DatasetName string                      `json:"dataset_name,omitempty"`
	AgentURL    string                      `json:"agent_url"`
	AgentName   string                      `json:"agent_name"`
	Status      string                      `json:"status"` // running, completed, failed
	Results     []EvalResult                `json:"results"`
	Scorers     []string                    `json:"scorers"`
	Summary     map[string]EvalScoreSummary `json:"summary"`
	CreatedAt   time.Time                   `json:"created_at"`
	CompletedAt *time.Time                  `json:"completed_at,omitempty"`
}

type EvalResult struct {
	Input          interface{}               `json:"input"`
	Output         string                    `json:"output"`
	ExpectedOutput string                    `json:"expected_output,omitempty"`
	TokensIn       int                       `json:"tokens_in"`
	TokensOut      int                       `json:"tokens_out"`
	LatencyMs      int64                     `json:"latency_ms"`
	State          string                    `json:"state"` // ok, error
	Error          string                    `json:"error,omitempty"`
	Assessments    map[string]EvalAssessment `json:"assessments"`
}

type EvalAssessment struct {
	Pass   bool    `json:"pass"`
	Score  float64 `json:"score"`
	Reason string  `json:"reason,omitempty"`
}

type EvalScoreSummary struct {
	Scorer    string  `json:"scorer"`
	PassRate  float64 `json:"pass_rate"`
	PassCount int     `json:"pass_count"`
	Total     int     `json:"total"`
}
