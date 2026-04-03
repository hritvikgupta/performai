package store

import (
	"ai-agent-tester/pkg/types"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sync"
)

// FileStore persists data to JSON files on disk (single-user, no auth)
type FileStore struct {
	dir            string
	runs           map[string]*types.TestReport
	agents         map[string]*types.SavedAgent
	users          map[string]*fileUser
	traces         map[string]*types.Trace
	apiKeys        map[string]*types.APIKey // keyed by key hash
	guardApprovals map[string]*types.GuardApproval
	mu             sync.RWMutex
}

type fileUser struct {
	User           types.User `json:"user"`
	HashedPassword string     `json:"hashed_password"`
}

// NewFileStore creates a file-backed store in the given directory
func NewFileStore(dir string) (*FileStore, error) {
	if err := os.MkdirAll(dir, 0755); err != nil {
		return nil, fmt.Errorf("create store dir: %w", err)
	}

	fs := &FileStore{
		dir:            dir,
		runs:           make(map[string]*types.TestReport),
		agents:         make(map[string]*types.SavedAgent),
		users:          make(map[string]*fileUser),
		traces:         make(map[string]*types.Trace),
		apiKeys:        make(map[string]*types.APIKey),
		guardApprovals: make(map[string]*types.GuardApproval),
	}

	fs.loadRuns()
	fs.loadAgents()
	fs.loadUsers()
	fs.loadTraces()
	fs.loadAPIKeys()
	fs.loadGuardApprovals()

	return fs, nil
}

// --- Users ---

func (fs *FileStore) CreateUser(user *types.User, hashedPassword string) error {
	fs.mu.Lock()
	defer fs.mu.Unlock()

	for _, u := range fs.users {
		if u.User.Username == user.Username {
			return errors.New("username already exists")
		}
	}

	fu := &fileUser{User: *user, HashedPassword: hashedPassword}
	fs.users[user.ID] = fu
	fs.writeJSON(filepath.Join(fs.dir, "users", user.ID+".json"), fu)
	return nil
}

func (fs *FileStore) GetUserByUsername(username string) (*types.User, string, error) {
	fs.mu.RLock()
	defer fs.mu.RUnlock()

	for _, u := range fs.users {
		if u.User.Username == username {
			return &u.User, u.HashedPassword, nil
		}
	}
	return nil, "", errors.New("user not found")
}

func (fs *FileStore) GetUserByID(id string) (*types.User, error) {
	fs.mu.RLock()
	defer fs.mu.RUnlock()

	if u, ok := fs.users[id]; ok {
		return &u.User, nil
	}
	return nil, errors.New("user not found")
}

// --- Runs (userID ignored for file store) ---

func (fs *FileStore) SaveRun(report *types.TestReport, _ string) {
	fs.mu.Lock()
	defer fs.mu.Unlock()

	fs.runs[report.RunID] = report
	fs.writeJSON(filepath.Join(fs.dir, "runs", report.RunID+".json"), report)
}

func (fs *FileStore) GetRun(id string, _ string) (*types.TestReport, bool) {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	r, ok := fs.runs[id]
	return r, ok
}

func (fs *FileStore) ListRuns(_ string) []*types.TestReport {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	runs := make([]*types.TestReport, 0, len(fs.runs))
	for _, r := range fs.runs {
		runs = append(runs, r)
	}
	return runs
}

// --- Agents (userID ignored for file store) ---

func (fs *FileStore) SaveAgent(agent *types.SavedAgent, _ string) {
	fs.mu.Lock()
	defer fs.mu.Unlock()

	fs.agents[agent.ID] = agent
	fs.writeJSON(filepath.Join(fs.dir, "agents", agent.ID+".json"), agent)
}

func (fs *FileStore) GetAgent(id string, _ string) (*types.SavedAgent, bool) {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	a, ok := fs.agents[id]
	return a, ok
}

func (fs *FileStore) ListAgents(_ string) []*types.SavedAgent {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	agents := make([]*types.SavedAgent, 0, len(fs.agents))
	for _, a := range fs.agents {
		agents = append(agents, a)
	}
	return agents
}

func (fs *FileStore) DeleteAgent(id string, _ string) {
	fs.mu.Lock()
	defer fs.mu.Unlock()
	delete(fs.agents, id)
	os.Remove(filepath.Join(fs.dir, "agents", id+".json"))
}

func (fs *FileStore) FindAgentByURL(url string, _ string) *types.SavedAgent {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	for _, a := range fs.agents {
		if a.URL == url {
			return a
		}
	}
	return nil
}

// --- Internal ---

func (fs *FileStore) writeJSON(path string, v interface{}) {
	os.MkdirAll(filepath.Dir(path), 0755)
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return
	}
	os.WriteFile(path, data, 0644)
}

func (fs *FileStore) loadRuns() {
	dir := filepath.Join(fs.dir, "runs")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".json" {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var r types.TestReport
		if json.Unmarshal(data, &r) == nil && r.RunID != "" {
			fs.runs[r.RunID] = &r
		}
	}
}

func (fs *FileStore) loadAgents() {
	dir := filepath.Join(fs.dir, "agents")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".json" {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var a types.SavedAgent
		if json.Unmarshal(data, &a) == nil && a.ID != "" {
			fs.agents[a.ID] = &a
		}
	}
}

// --- Traces ---

func (fs *FileStore) SaveTrace(trace *types.Trace) error {
	fs.mu.Lock()
	defer fs.mu.Unlock()
	fs.traces[trace.TraceID] = trace
	fs.writeJSON(filepath.Join(fs.dir, "traces", trace.TraceID+".json"), trace)
	return nil
}

func (fs *FileStore) GetTrace(id string, _ string) (*types.Trace, bool) {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	t, ok := fs.traces[id]
	return t, ok
}

func (fs *FileStore) ListTraces(_ string, limit int, offset int) []*types.Trace {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	all := make([]*types.Trace, 0, len(fs.traces))
	for _, t := range fs.traces {
		all = append(all, t)
	}
	// Sort by created_at descending
	for i := 0; i < len(all); i++ {
		for j := i + 1; j < len(all); j++ {
			if all[j].CreatedAt.After(all[i].CreatedAt) {
				all[i], all[j] = all[j], all[i]
			}
		}
	}
	if offset >= len(all) {
		return nil
	}
	end := offset + limit
	if end > len(all) {
		end = len(all)
	}
	return all[offset:end]
}

func (fs *FileStore) GetTraceAnalytics(_ string) *types.TraceAnalytics {
	fs.mu.RLock()
	defer fs.mu.RUnlock()

	analytics := &types.TraceAnalytics{}
	if len(fs.traces) == 0 {
		return analytics
	}

	var totalLatency int64
	var totalTokens int64
	var totalCost float64
	var errorCount int

	for _, t := range fs.traces {
		analytics.TotalTraces++
		totalLatency += t.LatencyMs
		totalTokens += int64(t.TokensIn + t.TokensOut)
		totalCost += t.Cost
		if t.Status == "error" {
			errorCount++
		}
	}

	analytics.AvgLatencyMs = float64(totalLatency) / float64(analytics.TotalTraces)
	analytics.TotalTokens = totalTokens
	analytics.TotalCost = totalCost
	if analytics.TotalTraces > 0 {
		analytics.ErrorRate = float64(errorCount) / float64(analytics.TotalTraces)
	}

	return analytics
}

// --- API Keys ---

func (fs *FileStore) SaveAPIKey(key *types.APIKey) error {
	fs.mu.Lock()
	defer fs.mu.Unlock()
	fs.apiKeys[key.KeyHash] = key
	fs.writeJSON(filepath.Join(fs.dir, "apikeys", key.ID+".json"), key)
	return nil
}

func (fs *FileStore) GetAPIKeyByHash(keyHash string) (*types.APIKey, bool) {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	k, ok := fs.apiKeys[keyHash]
	return k, ok
}

func (fs *FileStore) ListAPIKeys(userID string) []*types.APIKey {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	keys := make([]*types.APIKey, 0)
	for _, k := range fs.apiKeys {
		if k.UserID == userID {
			keys = append(keys, k)
		}
	}
	return keys
}

func (fs *FileStore) DeleteAPIKey(id string, _ string) {
	fs.mu.Lock()
	defer fs.mu.Unlock()
	for hash, k := range fs.apiKeys {
		if k.ID == id {
			delete(fs.apiKeys, hash)
			os.Remove(filepath.Join(fs.dir, "apikeys", id+".json"))
			return
		}
	}
}

func (fs *FileStore) loadTraces() {
	dir := filepath.Join(fs.dir, "traces")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".json" {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var t types.Trace
		if json.Unmarshal(data, &t) == nil && t.TraceID != "" {
			fs.traces[t.TraceID] = &t
		}
	}
}

func (fs *FileStore) loadAPIKeys() {
	dir := filepath.Join(fs.dir, "apikeys")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".json" {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var k types.APIKey
		if json.Unmarshal(data, &k) == nil && k.ID != "" {
			fs.apiKeys[k.KeyHash] = &k
		}
	}
}

// --- Prompts (not supported in FileStore, use PgStore) ---

func (fs *FileStore) SavePrompt(p *types.Prompt, userID string) error              { return nil }
func (fs *FileStore) GetPrompt(id string, userID string) (*types.Prompt, bool)      { return nil, false }
func (fs *FileStore) GetPromptBySlug(slug string, userID string) (*types.Prompt, bool) { return nil, false }
func (fs *FileStore) ListPrompts(userID string) []*types.Prompt                     { return nil }
func (fs *FileStore) DeletePrompt(id string, userID string)                         {}
func (fs *FileStore) SavePromptVersion(v *types.PromptVersion, userID string) error { return nil }
func (fs *FileStore) ListPromptVersions(promptID string, userID string) []*types.PromptVersion { return nil }
func (fs *FileStore) SetActiveVersion(promptID string, version int, userID string) error { return nil }
func (fs *FileStore) SaveDataset(d *types.PromptDataset, userID string) error       { return nil }
func (fs *FileStore) ListDatasets(promptID string, userID string) []*types.PromptDataset { return nil }
func (fs *FileStore) DeleteDataset(id string, userID string)                        {}

// --- Eval (not supported in FileStore, use PgStore) ---

func (fs *FileStore) SaveEvalDataset(d *types.EvalDataset, userID string) error         { return nil }
func (fs *FileStore) GetEvalDataset(id string, userID string) (*types.EvalDataset, bool) { return nil, false }
func (fs *FileStore) ListEvalDatasets(userID string) []*types.EvalDataset                { return nil }
func (fs *FileStore) DeleteEvalDataset(id string, userID string)                         {}
func (fs *FileStore) SaveEvalRun(r *types.EvalRun, userID string) error                  { return nil }
func (fs *FileStore) GetEvalRun(id string, userID string) (*types.EvalRun, bool)         { return nil, false }
func (fs *FileStore) ListEvalRuns(userID string) []*types.EvalRun                        { return nil }
func (fs *FileStore) ListEvalRunsByDataset(datasetID string, userID string) []*types.EvalRun { return nil }

// --- Guard Approvals ---

func (fs *FileStore) SaveGuardApproval(a *types.GuardApproval) error {
	fs.mu.Lock()
	defer fs.mu.Unlock()
	fs.guardApprovals[a.ID] = a
	fs.writeJSON(filepath.Join(fs.dir, "guard_approvals", a.ID+".json"), a)
	return nil
}

func (fs *FileStore) GetGuardApproval(id string, _ string) (*types.GuardApproval, bool) {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	a, ok := fs.guardApprovals[id]
	return a, ok
}

func (fs *FileStore) ListGuardApprovals(_ string, status string) []*types.GuardApproval {
	fs.mu.RLock()
	defer fs.mu.RUnlock()
	out := make([]*types.GuardApproval, 0)
	for _, a := range fs.guardApprovals {
		if status == "" || a.Status == status {
			out = append(out, a)
		}
	}
	return out
}

func (fs *FileStore) loadGuardApprovals() {
	dir := filepath.Join(fs.dir, "guard_approvals")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".json" {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var a types.GuardApproval
		if json.Unmarshal(data, &a) == nil && a.ID != "" {
			fs.guardApprovals[a.ID] = &a
		}
	}
}

func (fs *FileStore) loadUsers() {
	dir := filepath.Join(fs.dir, "users")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return
	}
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != ".json" {
			continue
		}
		data, err := os.ReadFile(filepath.Join(dir, e.Name()))
		if err != nil {
			continue
		}
		var u fileUser
		if json.Unmarshal(data, &u) == nil && u.User.ID != "" {
			fs.users[u.User.ID] = &u
		}
	}
}
