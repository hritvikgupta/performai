package store

import "ai-agent-tester/pkg/types"

// Store is the interface for all persistence backends (file, postgres, etc.)
type Store interface {
	// Users
	CreateUser(user *types.User, hashedPassword string) error
	GetUserByUsername(username string) (*types.User, string, error) // returns user, hashed password, error
	GetUserByID(id string) (*types.User, error)

	// Runs (user-scoped)
	SaveRun(report *types.TestReport, userID string)
	GetRun(id string, userID string) (*types.TestReport, bool)
	ListRuns(userID string) []*types.TestReport

	// Agents (user-scoped)
	SaveAgent(agent *types.SavedAgent, userID string)
	GetAgent(id string, userID string) (*types.SavedAgent, bool)
	ListAgents(userID string) []*types.SavedAgent
	DeleteAgent(id string, userID string)
	FindAgentByURL(url string, userID string) *types.SavedAgent

	// Traces (user-scoped, for production observability)
	SaveTrace(trace *types.Trace) error
	GetTrace(id string, userID string) (*types.Trace, bool)
	ListTraces(userID string, limit int, offset int) []*types.Trace
	GetTraceAnalytics(userID string) *types.TraceAnalytics

	// API Keys (user-scoped, for SDK auth)
	SaveAPIKey(key *types.APIKey) error
	GetAPIKeyByHash(keyHash string) (*types.APIKey, bool)
	ListAPIKeys(userID string) []*types.APIKey
	DeleteAPIKey(id string, userID string)

	// Prompts (user-scoped)
	SavePrompt(p *types.Prompt, userID string) error
	GetPrompt(id string, userID string) (*types.Prompt, bool)
	GetPromptBySlug(slug string, userID string) (*types.Prompt, bool)
	ListPrompts(userID string) []*types.Prompt
	DeletePrompt(id string, userID string)
	SavePromptVersion(v *types.PromptVersion, userID string) error
	ListPromptVersions(promptID string, userID string) []*types.PromptVersion
	SetActiveVersion(promptID string, version int, userID string) error
	SaveDataset(d *types.PromptDataset, userID string) error
	ListDatasets(promptID string, userID string) []*types.PromptDataset
	DeleteDataset(id string, userID string)

	// Eval Datasets (user-scoped)
	SaveEvalDataset(d *types.EvalDataset, userID string) error
	GetEvalDataset(id string, userID string) (*types.EvalDataset, bool)
	ListEvalDatasets(userID string) []*types.EvalDataset
	DeleteEvalDataset(id string, userID string)

	// Eval Runs (user-scoped)
	SaveEvalRun(r *types.EvalRun, userID string) error
	GetEvalRun(id string, userID string) (*types.EvalRun, bool)
	ListEvalRuns(userID string) []*types.EvalRun
	ListEvalRunsByDataset(datasetID string, userID string) []*types.EvalRun

	// Guard Approvals (user-scoped)
	SaveGuardApproval(a *types.GuardApproval) error
	GetGuardApproval(id string, userID string) (*types.GuardApproval, bool)
	ListGuardApprovals(userID string, status string) []*types.GuardApproval
}
