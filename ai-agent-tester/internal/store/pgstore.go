package store

import (
	"ai-agent-tester/pkg/types"
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

// PgStore persists data to a PostgreSQL database (e.g. Neon)
type PgStore struct {
	db *sql.DB
}

// NewPgStore connects to Postgres and creates tables if needed
func NewPgStore(databaseURL string) (*PgStore, error) {
	db, err := sql.Open("pgx", databaseURL)
	if err != nil {
		return nil, fmt.Errorf("connect to postgres: %w", err)
	}

	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := db.PingContext(ctx); err != nil {
		return nil, fmt.Errorf("ping postgres: %w", err)
	}

	ps := &PgStore{db: db}
	if err := ps.migrate(ctx); err != nil {
		return nil, fmt.Errorf("run migrations: %w", err)
	}

	return ps, nil
}

func (ps *PgStore) migrate(ctx context.Context) error {
	queries := []string{
		`CREATE TABLE IF NOT EXISTS users (
			id TEXT PRIMARY KEY,
			username TEXT UNIQUE NOT NULL,
			password_hash TEXT NOT NULL,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS runs (
			run_id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL DEFAULT '',
			agent_url TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'running',
			started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			completed_at TIMESTAMPTZ,
			duration_ms BIGINT NOT NULL DEFAULT 0,
			overall_score DOUBLE PRECISION NOT NULL DEFAULT 0,
			summary TEXT NOT NULL DEFAULT '',
			data JSONB NOT NULL DEFAULT '{}'
		)`,
		`CREATE TABLE IF NOT EXISTS agents (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL DEFAULT '',
			name TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			url TEXT NOT NULL,
			model TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'unknown',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			last_tested TIMESTAMPTZ,
			total_runs INTEGER NOT NULL DEFAULT 0,
			last_score DOUBLE PRECISION,
			tools JSONB NOT NULL DEFAULT '[]'
		)`,
		`CREATE TABLE IF NOT EXISTS traces (
			trace_id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL DEFAULT '',
			agent_name TEXT NOT NULL DEFAULT '',
			session_id TEXT NOT NULL DEFAULT '',
			input TEXT NOT NULL DEFAULT '',
			output TEXT NOT NULL DEFAULT '',
			latency_ms BIGINT NOT NULL DEFAULT 0,
			tokens_in INTEGER NOT NULL DEFAULT 0,
			tokens_out INTEGER NOT NULL DEFAULT 0,
			cost DOUBLE PRECISION NOT NULL DEFAULT 0,
			status TEXT NOT NULL DEFAULT 'success',
			error TEXT NOT NULL DEFAULT '',
			data JSONB NOT NULL DEFAULT '{}',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS api_keys (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			name TEXT NOT NULL DEFAULT '',
			key_hash TEXT UNIQUE NOT NULL,
			key_prefix TEXT NOT NULL DEFAULT '',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS prompts (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			name TEXT NOT NULL,
			slug TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			active_version INTEGER NOT NULL DEFAULT 1,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS prompt_versions (
			id TEXT PRIMARY KEY,
			prompt_id TEXT NOT NULL,
			user_id TEXT NOT NULL,
			version INTEGER NOT NULL,
			content TEXT NOT NULL,
			variables JSONB NOT NULL DEFAULT '[]',
			metadata JSONB NOT NULL DEFAULT '{}',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS prompt_datasets (
			id TEXT PRIMARY KEY,
			prompt_id TEXT NOT NULL,
			user_id TEXT NOT NULL,
			name TEXT NOT NULL,
			inputs JSONB NOT NULL DEFAULT '[]',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS eval_datasets (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			name TEXT NOT NULL,
			description TEXT NOT NULL DEFAULT '',
			test_cases JSONB NOT NULL DEFAULT '[]',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`,
		`CREATE TABLE IF NOT EXISTS eval_runs (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			dataset_id TEXT NOT NULL,
			agent_url TEXT NOT NULL,
			agent_name TEXT NOT NULL DEFAULT '',
			status TEXT NOT NULL DEFAULT 'running',
			results JSONB NOT NULL DEFAULT '[]',
			scorers JSONB NOT NULL DEFAULT '[]',
			summary JSONB NOT NULL DEFAULT '{}',
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			completed_at TIMESTAMPTZ
		)`,
		`CREATE TABLE IF NOT EXISTS guard_approvals (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			agent_name TEXT NOT NULL DEFAULT '',
			function_name TEXT NOT NULL DEFAULT '',
			check_type TEXT NOT NULL DEFAULT 'hallucination',
			score DOUBLE PRECISION NOT NULL DEFAULT 0,
			threshold DOUBLE PRECISION NOT NULL DEFAULT 0,
			reasoning TEXT NOT NULL DEFAULT '',
			input TEXT NOT NULL DEFAULT '',
			output TEXT NOT NULL DEFAULT '',
			grounding JSONB NOT NULL DEFAULT '{}',
			status TEXT NOT NULL DEFAULT 'pending',
			edited_output TEXT NOT NULL DEFAULT '',
			feedback TEXT NOT NULL DEFAULT '',
			timeout_sec INTEGER NOT NULL DEFAULT 300,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			resolved_at TIMESTAMPTZ
		)`,
	}

	for _, q := range queries {
		if _, err := ps.db.ExecContext(ctx, q); err != nil {
			return fmt.Errorf("migration: %w", err)
		}
	}

	// Add user_id column if tables already existed without it (must run before indexes)
	alter := []string{
		`ALTER TABLE runs ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE agents ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT ''`,
	}
	for _, q := range alter {
		ps.db.ExecContext(ctx, q) // ignore errors if column exists
	}

	// Create indexes (after columns are guaranteed to exist)
	indexes := []string{
		`CREATE INDEX IF NOT EXISTS idx_runs_started_at ON runs(started_at DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_runs_agent_url ON runs(agent_url)`,
		`CREATE INDEX IF NOT EXISTS idx_runs_user_id ON runs(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_agents_url ON agents(url)`,
		`CREATE INDEX IF NOT EXISTS idx_agents_user_id ON agents(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_traces_user_id ON traces(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_traces_created_at ON traces(created_at DESC)`,
		`CREATE INDEX IF NOT EXISTS idx_traces_agent_name ON traces(agent_name)`,
		`CREATE INDEX IF NOT EXISTS idx_traces_session_id ON traces(session_id)`,
		`CREATE INDEX IF NOT EXISTS idx_api_keys_key_hash ON api_keys(key_hash)`,
		`CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON api_keys(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_prompts_user_id ON prompts(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_prompts_slug ON prompts(slug)`,
		`CREATE INDEX IF NOT EXISTS idx_prompt_versions_prompt_id ON prompt_versions(prompt_id)`,
		`CREATE INDEX IF NOT EXISTS idx_prompt_datasets_prompt_id ON prompt_datasets(prompt_id)`,
		`CREATE INDEX IF NOT EXISTS idx_eval_datasets_user_id ON eval_datasets(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_eval_runs_user_id ON eval_runs(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_eval_runs_dataset_id ON eval_runs(dataset_id)`,
		`CREATE INDEX IF NOT EXISTS idx_guard_approvals_user_id ON guard_approvals(user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_guard_approvals_status ON guard_approvals(status)`,
		`CREATE INDEX IF NOT EXISTS idx_guard_approvals_created_at ON guard_approvals(created_at DESC)`,
	}
	for _, q := range indexes {
		ps.db.ExecContext(ctx, q)
	}

	return nil
}

// --- Users ---

func (ps *PgStore) CreateUser(user *types.User, hashedPassword string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := ps.db.ExecContext(ctx, `
		INSERT INTO users (id, username, password_hash, created_at)
		VALUES ($1, $2, $3, $4)
	`, user.ID, user.Username, hashedPassword, user.CreatedAt)

	if err != nil {
		return fmt.Errorf("create user: %w", err)
	}
	return nil
}

func (ps *PgStore) GetUserByUsername(username string) (*types.User, string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var user types.User
	var hash string
	err := ps.db.QueryRowContext(ctx, `
		SELECT id, username, password_hash, created_at FROM users WHERE username = $1
	`, username).Scan(&user.ID, &user.Username, &hash, &user.CreatedAt)

	if err != nil {
		return nil, "", fmt.Errorf("user not found")
	}
	return &user, hash, nil
}

func (ps *PgStore) GetUserByID(id string) (*types.User, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var user types.User
	var hash string
	err := ps.db.QueryRowContext(ctx, `
		SELECT id, username, password_hash, created_at FROM users WHERE id = $1
	`, id).Scan(&user.ID, &user.Username, &hash, &user.CreatedAt)

	if err != nil {
		return nil, fmt.Errorf("user not found")
	}
	return &user, nil
}

// --- Runs (user-scoped) ---

func (ps *PgStore) SaveRun(report *types.TestReport, userID string) {
	data, err := json.Marshal(report)
	if err != nil {
		log.Printf("pgstore: marshal run: %v", err)
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	_, err = ps.db.ExecContext(ctx, `
		INSERT INTO runs (run_id, user_id, agent_url, description, status, started_at, completed_at, duration_ms, overall_score, summary, data)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
		ON CONFLICT (run_id) DO UPDATE SET
			status = EXCLUDED.status,
			completed_at = EXCLUDED.completed_at,
			duration_ms = EXCLUDED.duration_ms,
			overall_score = EXCLUDED.overall_score,
			summary = EXCLUDED.summary,
			data = EXCLUDED.data
	`, report.RunID, userID, report.AgentURL, report.Description, report.Status,
		report.StartedAt, report.CompletedAt, report.DurationMs, report.OverallScore,
		report.Summary, data)

	if err != nil {
		log.Printf("pgstore: save run %s: %v", report.RunID, err)
	}
}

func (ps *PgStore) GetRun(id string, userID string) (*types.TestReport, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var data []byte
	err := ps.db.QueryRowContext(ctx, `SELECT data FROM runs WHERE run_id = $1 AND user_id = $2`, id, userID).Scan(&data)
	if err != nil {
		return nil, false
	}

	var report types.TestReport
	if json.Unmarshal(data, &report) != nil {
		return nil, false
	}
	return &report, true
}

func (ps *PgStore) ListRuns(userID string) []*types.TestReport {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	rows, err := ps.db.QueryContext(ctx, `SELECT data FROM runs WHERE user_id = $1 ORDER BY started_at DESC`, userID)
	if err != nil {
		log.Printf("pgstore: list runs: %v", err)
		return nil
	}
	defer rows.Close()

	var runs []*types.TestReport
	for rows.Next() {
		var data []byte
		if rows.Scan(&data) != nil {
			continue
		}
		var r types.TestReport
		if json.Unmarshal(data, &r) == nil {
			runs = append(runs, &r)
		}
	}
	return runs
}

// --- Agents (user-scoped) ---

func (ps *PgStore) SaveAgent(agent *types.SavedAgent, userID string) {
	tools, _ := json.Marshal(agent.Tools)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := ps.db.ExecContext(ctx, `
		INSERT INTO agents (id, user_id, name, description, url, model, status, created_at, last_tested, total_runs, last_score, tools)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
		ON CONFLICT (id) DO UPDATE SET
			name = EXCLUDED.name,
			description = EXCLUDED.description,
			url = EXCLUDED.url,
			model = EXCLUDED.model,
			status = EXCLUDED.status,
			last_tested = EXCLUDED.last_tested,
			total_runs = EXCLUDED.total_runs,
			last_score = EXCLUDED.last_score,
			tools = EXCLUDED.tools
	`, agent.ID, userID, agent.Name, agent.Description, agent.URL, agent.Model,
		agent.Status, agent.CreatedAt, agent.LastTested, agent.TotalRuns, agent.LastScore, tools)

	if err != nil {
		log.Printf("pgstore: save agent %s: %v", agent.ID, err)
	}
}

func (ps *PgStore) GetAgent(id string, userID string) (*types.SavedAgent, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var a types.SavedAgent
	var lastTested sql.NullTime
	var lastScore sql.NullFloat64
	var toolsJSON []byte

	err := ps.db.QueryRowContext(ctx, `
		SELECT id, name, description, url, model, status, created_at, last_tested, total_runs, last_score, tools
		FROM agents WHERE id = $1 AND user_id = $2
	`, id, userID).Scan(&a.ID, &a.Name, &a.Description, &a.URL, &a.Model,
		&a.Status, &a.CreatedAt, &lastTested, &a.TotalRuns, &lastScore, &toolsJSON)

	if err != nil {
		return nil, false
	}

	if lastTested.Valid {
		t := lastTested.Time
		a.LastTested = &t
	}
	if lastScore.Valid {
		s := lastScore.Float64
		a.LastScore = &s
	}
	json.Unmarshal(toolsJSON, &a.Tools)

	return &a, true
}

func (ps *PgStore) ListAgents(userID string) []*types.SavedAgent {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	rows, err := ps.db.QueryContext(ctx, `
		SELECT id, name, description, url, model, status, created_at, last_tested, total_runs, last_score, tools
		FROM agents WHERE user_id = $1 ORDER BY created_at DESC
	`, userID)
	if err != nil {
		log.Printf("pgstore: list agents: %v", err)
		return nil
	}
	defer rows.Close()

	var agents []*types.SavedAgent
	for rows.Next() {
		var a types.SavedAgent
		var lastTested sql.NullTime
		var lastScore sql.NullFloat64
		var toolsJSON []byte

		if rows.Scan(&a.ID, &a.Name, &a.Description, &a.URL, &a.Model,
			&a.Status, &a.CreatedAt, &lastTested, &a.TotalRuns, &lastScore, &toolsJSON) != nil {
			continue
		}

		if lastTested.Valid {
			t := lastTested.Time
			a.LastTested = &t
		}
		if lastScore.Valid {
			s := lastScore.Float64
			a.LastScore = &s
		}
		json.Unmarshal(toolsJSON, &a.Tools)
		agents = append(agents, &a)
	}
	return agents
}

func (ps *PgStore) DeleteAgent(id string, userID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	ps.db.ExecContext(ctx, `DELETE FROM agents WHERE id = $1 AND user_id = $2`, id, userID)
}

func (ps *PgStore) FindAgentByURL(url string, userID string) *types.SavedAgent {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var a types.SavedAgent
	var lastTested sql.NullTime
	var lastScore sql.NullFloat64
	var toolsJSON []byte

	err := ps.db.QueryRowContext(ctx, `
		SELECT id, name, description, url, model, status, created_at, last_tested, total_runs, last_score, tools
		FROM agents WHERE url = $1 AND user_id = $2 LIMIT 1
	`, url, userID).Scan(&a.ID, &a.Name, &a.Description, &a.URL, &a.Model,
		&a.Status, &a.CreatedAt, &lastTested, &a.TotalRuns, &lastScore, &toolsJSON)

	if err != nil {
		return nil
	}

	if lastTested.Valid {
		t := lastTested.Time
		a.LastTested = &t
	}
	if lastScore.Valid {
		s := lastScore.Float64
		a.LastScore = &s
	}
	json.Unmarshal(toolsJSON, &a.Tools)

	return &a
}

// --- Traces (user-scoped) ---

func (ps *PgStore) SaveTrace(trace *types.Trace) error {
	data, err := json.Marshal(trace)
	if err != nil {
		return fmt.Errorf("marshal trace: %w", err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	_, err = ps.db.ExecContext(ctx, `
		INSERT INTO traces (trace_id, user_id, agent_name, session_id, input, output, latency_ms, tokens_in, tokens_out, cost, status, error, data, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
		ON CONFLICT (trace_id) DO NOTHING
	`, trace.TraceID, trace.UserID, trace.AgentName, trace.SessionID,
		trace.Input, trace.Output, trace.LatencyMs, trace.TokensIn, trace.TokensOut,
		trace.Cost, trace.Status, trace.Error, data, trace.CreatedAt)

	if err != nil {
		log.Printf("pgstore: save trace %s: %v", trace.TraceID, err)
		return err
	}
	return nil
}

func (ps *PgStore) GetTrace(id string, userID string) (*types.Trace, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var data []byte
	err := ps.db.QueryRowContext(ctx, `SELECT data FROM traces WHERE trace_id = $1 AND user_id = $2`, id, userID).Scan(&data)
	if err != nil {
		return nil, false
	}

	var trace types.Trace
	if json.Unmarshal(data, &trace) != nil {
		return nil, false
	}
	return &trace, true
}

func (ps *PgStore) ListTraces(userID string, limit int, offset int) []*types.Trace {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if limit <= 0 {
		limit = 50
	}

	rows, err := ps.db.QueryContext(ctx, `SELECT data FROM traces WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`, userID, limit, offset)
	if err != nil {
		log.Printf("pgstore: list traces: %v", err)
		return nil
	}
	defer rows.Close()

	var traces []*types.Trace
	for rows.Next() {
		var data []byte
		if rows.Scan(&data) != nil {
			continue
		}
		var t types.Trace
		if json.Unmarshal(data, &t) == nil {
			traces = append(traces, &t)
		}
	}
	return traces
}

func (ps *PgStore) GetTraceAnalytics(userID string) *types.TraceAnalytics {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	analytics := &types.TraceAnalytics{}

	// Aggregates
	err := ps.db.QueryRowContext(ctx, `
		SELECT
			COUNT(*),
			COALESCE(AVG(latency_ms), 0),
			COALESCE(PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY latency_ms), 0),
			COALESCE(SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END)::float / NULLIF(COUNT(*), 0), 0),
			COALESCE(SUM(tokens_in + tokens_out), 0),
			COALESCE(SUM(cost), 0)
		FROM traces WHERE user_id = $1
	`, userID).Scan(&analytics.TotalTraces, &analytics.AvgLatencyMs, &analytics.P95LatencyMs,
		&analytics.ErrorRate, &analytics.TotalTokens, &analytics.TotalCost)
	if err != nil {
		log.Printf("pgstore: trace analytics aggregates: %v", err)
		return analytics
	}

	// Traces over time (last 24h, hourly buckets)
	rows, err := ps.db.QueryContext(ctx, `
		SELECT date_trunc('hour', created_at) AS bucket, COUNT(*)
		FROM traces WHERE user_id = $1 AND created_at > NOW() - INTERVAL '24 hours'
		GROUP BY bucket ORDER BY bucket
	`, userID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var ts time.Time
			var val float64
			if rows.Scan(&ts, &val) == nil {
				analytics.TracesOverTime = append(analytics.TracesOverTime, types.TimeseriesPoint{
					Timestamp: ts.Format(time.RFC3339),
					Value:     val,
				})
			}
		}
	}

	// Top agents
	agentRows, err := ps.db.QueryContext(ctx, `
		SELECT agent_name, COUNT(*), AVG(latency_ms),
			SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END)::float / NULLIF(COUNT(*), 0),
			SUM(cost)
		FROM traces WHERE user_id = $1
		GROUP BY agent_name ORDER BY COUNT(*) DESC LIMIT 10
	`, userID)
	if err == nil {
		defer agentRows.Close()
		for agentRows.Next() {
			var a types.AgentUsage
			if agentRows.Scan(&a.AgentName, &a.TraceCount, &a.AvgLatency, &a.ErrorRate, &a.TotalCost) == nil {
				analytics.TopAgents = append(analytics.TopAgents, a)
			}
		}
	}

	return analytics
}

// --- API Keys ---

func (ps *PgStore) SaveAPIKey(key *types.APIKey) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := ps.db.ExecContext(ctx, `
		INSERT INTO api_keys (id, user_id, name, key_hash, key_prefix, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, key.ID, key.UserID, key.Name, key.KeyHash, key.KeyPrefix, key.CreatedAt)

	if err != nil {
		return fmt.Errorf("save api key: %w", err)
	}
	return nil
}

func (ps *PgStore) GetAPIKeyByHash(keyHash string) (*types.APIKey, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var k types.APIKey
	err := ps.db.QueryRowContext(ctx, `
		SELECT id, user_id, name, key_hash, key_prefix, created_at FROM api_keys WHERE key_hash = $1
	`, keyHash).Scan(&k.ID, &k.UserID, &k.Name, &k.KeyHash, &k.KeyPrefix, &k.CreatedAt)
	if err != nil {
		return nil, false
	}
	return &k, true
}

func (ps *PgStore) ListAPIKeys(userID string) []*types.APIKey {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	rows, err := ps.db.QueryContext(ctx, `
		SELECT id, user_id, name, key_hash, key_prefix, created_at FROM api_keys WHERE user_id = $1 ORDER BY created_at DESC
	`, userID)
	if err != nil {
		return nil
	}
	defer rows.Close()

	var keys []*types.APIKey
	for rows.Next() {
		var k types.APIKey
		if rows.Scan(&k.ID, &k.UserID, &k.Name, &k.KeyHash, &k.KeyPrefix, &k.CreatedAt) == nil {
			keys = append(keys, &k)
		}
	}
	return keys
}

func (ps *PgStore) DeleteAPIKey(id string, userID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	ps.db.ExecContext(ctx, `DELETE FROM api_keys WHERE id = $1 AND user_id = $2`, id, userID)
}

// --- Prompts ---

func (ps *PgStore) SavePrompt(p *types.Prompt, userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, err := ps.db.ExecContext(ctx, `
		INSERT INTO prompts (id, user_id, name, slug, description, active_version, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (id) DO UPDATE SET name=$3, slug=$4, description=$5, active_version=$6, updated_at=$8
	`, p.ID, userID, p.Name, p.Slug, p.Description, p.ActiveVersion, p.CreatedAt, p.UpdatedAt)
	return err
}

func (ps *PgStore) GetPrompt(id string, userID string) (*types.Prompt, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var p types.Prompt
	err := ps.db.QueryRowContext(ctx, `SELECT id, user_id, name, slug, description, active_version, created_at, updated_at FROM prompts WHERE id=$1 AND user_id=$2`, id, userID).
		Scan(&p.ID, &p.UserID, &p.Name, &p.Slug, &p.Description, &p.ActiveVersion, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		return nil, false
	}
	for _, v := range ps.ListPromptVersions(id, userID) {
		p.Versions = append(p.Versions, *v)
	}
	return &p, true
}

func (ps *PgStore) GetPromptBySlug(slug string, userID string) (*types.Prompt, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var p types.Prompt
	err := ps.db.QueryRowContext(ctx, `SELECT id, user_id, name, slug, description, active_version, created_at, updated_at FROM prompts WHERE slug=$1 AND user_id=$2`, slug, userID).
		Scan(&p.ID, &p.UserID, &p.Name, &p.Slug, &p.Description, &p.ActiveVersion, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		return nil, false
	}
	for _, v := range ps.ListPromptVersions(p.ID, userID) {
		p.Versions = append(p.Versions, *v)
	}
	return &p, true
}

func (ps *PgStore) ListPrompts(userID string) []*types.Prompt {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	rows, err := ps.db.QueryContext(ctx, `SELECT id, name, slug, description, active_version, created_at, updated_at FROM prompts WHERE user_id=$1 ORDER BY updated_at DESC`, userID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []*types.Prompt
	for rows.Next() {
		var p types.Prompt
		if err := rows.Scan(&p.ID, &p.Name, &p.Slug, &p.Description, &p.ActiveVersion, &p.CreatedAt, &p.UpdatedAt); err == nil {
			p.UserID = userID
			out = append(out, &p)
		}
	}
	return out
}

func (ps *PgStore) DeletePrompt(id string, userID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	ps.db.ExecContext(ctx, `DELETE FROM prompt_datasets WHERE prompt_id=$1 AND user_id=$2`, id, userID)
	ps.db.ExecContext(ctx, `DELETE FROM prompt_versions WHERE prompt_id=$1 AND user_id=$2`, id, userID)
	ps.db.ExecContext(ctx, `DELETE FROM prompts WHERE id=$1 AND user_id=$2`, id, userID)
}

func (ps *PgStore) SavePromptVersion(v *types.PromptVersion, userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	varsJSON, _ := json.Marshal(v.Variables)
	metaJSON, _ := json.Marshal(v.Metadata)
	_, err := ps.db.ExecContext(ctx, `
		INSERT INTO prompt_versions (id, prompt_id, user_id, version, content, variables, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
	`, v.ID, v.PromptID, userID, v.Version, v.Content, string(varsJSON), string(metaJSON), v.CreatedAt)
	return err
}

func (ps *PgStore) ListPromptVersions(promptID string, userID string) []*types.PromptVersion {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	rows, err := ps.db.QueryContext(ctx, `SELECT id, prompt_id, version, content, variables, metadata, created_at FROM prompt_versions WHERE prompt_id=$1 AND user_id=$2 ORDER BY version DESC`, promptID, userID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []*types.PromptVersion
	for rows.Next() {
		var v types.PromptVersion
		var varsJSON, metaJSON string
		if err := rows.Scan(&v.ID, &v.PromptID, &v.Version, &v.Content, &varsJSON, &metaJSON, &v.CreatedAt); err == nil {
			json.Unmarshal([]byte(varsJSON), &v.Variables)
			json.Unmarshal([]byte(metaJSON), &v.Metadata)
			out = append(out, &v)
		}
	}
	return out
}

func (ps *PgStore) SetActiveVersion(promptID string, version int, userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	_, err := ps.db.ExecContext(ctx, `UPDATE prompts SET active_version=$1, updated_at=NOW() WHERE id=$2 AND user_id=$3`, version, promptID, userID)
	return err
}

func (ps *PgStore) SaveDataset(d *types.PromptDataset, userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	inputsJSON, _ := json.Marshal(d.Inputs)
	_, err := ps.db.ExecContext(ctx, `
		INSERT INTO prompt_datasets (id, prompt_id, user_id, name, inputs, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`, d.ID, d.PromptID, userID, d.Name, string(inputsJSON), d.CreatedAt)
	return err
}

func (ps *PgStore) ListDatasets(promptID string, userID string) []*types.PromptDataset {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	rows, err := ps.db.QueryContext(ctx, `SELECT id, prompt_id, name, inputs, created_at FROM prompt_datasets WHERE prompt_id=$1 AND user_id=$2 ORDER BY created_at DESC`, promptID, userID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []*types.PromptDataset
	for rows.Next() {
		var d types.PromptDataset
		var inputsJSON string
		if err := rows.Scan(&d.ID, &d.PromptID, &d.Name, &inputsJSON, &d.CreatedAt); err == nil {
			json.Unmarshal([]byte(inputsJSON), &d.Inputs)
			out = append(out, &d)
		}
	}
	return out
}

func (ps *PgStore) DeleteDataset(id string, userID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	ps.db.ExecContext(ctx, `DELETE FROM prompt_datasets WHERE id=$1 AND user_id=$2`, id, userID)
}

// --- Eval Datasets ---

func (ps *PgStore) SaveEvalDataset(d *types.EvalDataset, userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	tcJSON, _ := json.Marshal(d.TestCases)
	_, err := ps.db.ExecContext(ctx,
		`INSERT INTO eval_datasets (id, user_id, name, description, test_cases, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7)
		 ON CONFLICT (id) DO UPDATE SET name=$3, description=$4, test_cases=$5, updated_at=$7`,
		d.ID, userID, d.Name, d.Description, string(tcJSON), d.CreatedAt, d.UpdatedAt)
	return err
}

func (ps *PgStore) GetEvalDataset(id string, userID string) (*types.EvalDataset, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var d types.EvalDataset
	var tcJSON string
	err := ps.db.QueryRowContext(ctx,
		`SELECT id, user_id, name, description, test_cases, created_at, updated_at FROM eval_datasets WHERE id=$1 AND user_id=$2`,
		id, userID).Scan(&d.ID, &d.UserID, &d.Name, &d.Description, &tcJSON, &d.CreatedAt, &d.UpdatedAt)
	if err != nil {
		return nil, false
	}
	json.Unmarshal([]byte(tcJSON), &d.TestCases)
	return &d, true
}

func (ps *PgStore) ListEvalDatasets(userID string) []*types.EvalDataset {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	rows, err := ps.db.QueryContext(ctx,
		`SELECT id, name, description, test_cases, created_at, updated_at FROM eval_datasets WHERE user_id=$1 ORDER BY updated_at DESC`, userID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []*types.EvalDataset
	for rows.Next() {
		var d types.EvalDataset
		var tcJSON string
		if err := rows.Scan(&d.ID, &d.Name, &d.Description, &tcJSON, &d.CreatedAt, &d.UpdatedAt); err == nil {
			json.Unmarshal([]byte(tcJSON), &d.TestCases)
			out = append(out, &d)
		}
	}
	return out
}

func (ps *PgStore) DeleteEvalDataset(id string, userID string) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	// Delete associated runs first
	ps.db.ExecContext(ctx, `DELETE FROM eval_runs WHERE dataset_id=$1 AND user_id=$2`, id, userID)
	ps.db.ExecContext(ctx, `DELETE FROM eval_datasets WHERE id=$1 AND user_id=$2`, id, userID)
}

// --- Eval Runs ---

func (ps *PgStore) SaveEvalRun(r *types.EvalRun, userID string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	resultsJSON, _ := json.Marshal(r.Results)
	scorersJSON, _ := json.Marshal(r.Scorers)
	summaryJSON, _ := json.Marshal(r.Summary)
	_, err := ps.db.ExecContext(ctx,
		`INSERT INTO eval_runs (id, user_id, dataset_id, agent_url, agent_name, status, results, scorers, summary, created_at, completed_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
		 ON CONFLICT (id) DO UPDATE SET status=$6, results=$7, scorers=$8, summary=$9, completed_at=$11`,
		r.ID, userID, r.DatasetID, r.AgentURL, r.AgentName, r.Status, string(resultsJSON), string(scorersJSON), string(summaryJSON), r.CreatedAt, r.CompletedAt)
	return err
}

func (ps *PgStore) GetEvalRun(id string, userID string) (*types.EvalRun, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var r types.EvalRun
	var resultsJSON, scorersJSON, summaryJSON string
	err := ps.db.QueryRowContext(ctx,
		`SELECT id, user_id, dataset_id, agent_url, agent_name, status, results, scorers, summary, created_at, completed_at FROM eval_runs WHERE id=$1 AND user_id=$2`,
		id, userID).Scan(&r.ID, &r.UserID, &r.DatasetID, &r.AgentURL, &r.AgentName, &r.Status, &resultsJSON, &scorersJSON, &summaryJSON, &r.CreatedAt, &r.CompletedAt)
	if err != nil {
		return nil, false
	}
	json.Unmarshal([]byte(resultsJSON), &r.Results)
	json.Unmarshal([]byte(scorersJSON), &r.Scorers)
	json.Unmarshal([]byte(summaryJSON), &r.Summary)
	return &r, true
}

func (ps *PgStore) ListEvalRuns(userID string) []*types.EvalRun {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	rows, err := ps.db.QueryContext(ctx,
		`SELECT id, dataset_id, agent_url, agent_name, status, results, scorers, summary, created_at, completed_at FROM eval_runs WHERE user_id=$1 ORDER BY created_at DESC`, userID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []*types.EvalRun
	for rows.Next() {
		var r types.EvalRun
		var resultsJSON, scorersJSON, summaryJSON string
		if err := rows.Scan(&r.ID, &r.DatasetID, &r.AgentURL, &r.AgentName, &r.Status, &resultsJSON, &scorersJSON, &summaryJSON, &r.CreatedAt, &r.CompletedAt); err == nil {
			json.Unmarshal([]byte(resultsJSON), &r.Results)
			json.Unmarshal([]byte(scorersJSON), &r.Scorers)
			json.Unmarshal([]byte(summaryJSON), &r.Summary)
			out = append(out, &r)
		}
	}
	return out
}

func (ps *PgStore) ListEvalRunsByDataset(datasetID string, userID string) []*types.EvalRun {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	rows, err := ps.db.QueryContext(ctx,
		`SELECT id, dataset_id, agent_url, agent_name, status, results, scorers, summary, created_at, completed_at FROM eval_runs WHERE dataset_id=$1 AND user_id=$2 ORDER BY created_at DESC`, datasetID, userID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var out []*types.EvalRun
	for rows.Next() {
		var r types.EvalRun
		var resultsJSON, scorersJSON, summaryJSON string
		if err := rows.Scan(&r.ID, &r.DatasetID, &r.AgentURL, &r.AgentName, &r.Status, &resultsJSON, &scorersJSON, &summaryJSON, &r.CreatedAt, &r.CompletedAt); err == nil {
			json.Unmarshal([]byte(resultsJSON), &r.Results)
			json.Unmarshal([]byte(scorersJSON), &r.Scorers)
			json.Unmarshal([]byte(summaryJSON), &r.Summary)
			out = append(out, &r)
		}
	}
	return out
}

// --- Guard Approvals ---

func (ps *PgStore) SaveGuardApproval(a *types.GuardApproval) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	groundingJSON, _ := json.Marshal(a.Grounding)
	_, err := ps.db.ExecContext(ctx, `
		INSERT INTO guard_approvals (id, user_id, agent_name, function_name, check_type, score, threshold, reasoning, input, output, grounding, status, edited_output, feedback, timeout_sec, created_at, resolved_at)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
		ON CONFLICT (id) DO UPDATE SET
			status = EXCLUDED.status,
			edited_output = EXCLUDED.edited_output,
			feedback = EXCLUDED.feedback,
			resolved_at = EXCLUDED.resolved_at
	`, a.ID, a.UserID, a.AgentName, a.FunctionName, a.CheckType,
		a.Score, a.Threshold, a.Reasoning, a.Input, a.Output,
		string(groundingJSON), a.Status, a.EditedOutput, a.Feedback,
		a.TimeoutSec, a.CreatedAt, a.ResolvedAt)
	if err != nil {
		log.Printf("pgstore: save guard approval %s: %v", a.ID, err)
		return err
	}
	return nil
}

func (ps *PgStore) GetGuardApproval(id string, userID string) (*types.GuardApproval, bool) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var a types.GuardApproval
	var groundingJSON string
	var resolvedAt sql.NullTime
	err := ps.db.QueryRowContext(ctx, `
		SELECT id, user_id, agent_name, function_name, check_type, score, threshold, reasoning, input, output, grounding, status, edited_output, feedback, timeout_sec, created_at, resolved_at
		FROM guard_approvals WHERE id = $1 AND user_id = $2
	`, id, userID).Scan(&a.ID, &a.UserID, &a.AgentName, &a.FunctionName, &a.CheckType,
		&a.Score, &a.Threshold, &a.Reasoning, &a.Input, &a.Output,
		&groundingJSON, &a.Status, &a.EditedOutput, &a.Feedback,
		&a.TimeoutSec, &a.CreatedAt, &resolvedAt)
	if err != nil {
		return nil, false
	}
	json.Unmarshal([]byte(groundingJSON), &a.Grounding)
	if resolvedAt.Valid {
		t := resolvedAt.Time
		a.ResolvedAt = &t
	}
	return &a, true
}

func (ps *PgStore) ListGuardApprovals(userID string, status string) []*types.GuardApproval {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var rows *sql.Rows
	var err error
	if status != "" {
		rows, err = ps.db.QueryContext(ctx, `
			SELECT id, user_id, agent_name, function_name, check_type, score, threshold, reasoning, input, output, grounding, status, edited_output, feedback, timeout_sec, created_at, resolved_at
			FROM guard_approvals WHERE user_id = $1 AND status = $2 ORDER BY created_at DESC
		`, userID, status)
	} else {
		rows, err = ps.db.QueryContext(ctx, `
			SELECT id, user_id, agent_name, function_name, check_type, score, threshold, reasoning, input, output, grounding, status, edited_output, feedback, timeout_sec, created_at, resolved_at
			FROM guard_approvals WHERE user_id = $1 ORDER BY created_at DESC
		`, userID)
	}
	if err != nil {
		log.Printf("pgstore: list guard approvals: %v", err)
		return nil
	}
	defer rows.Close()

	var out []*types.GuardApproval
	for rows.Next() {
		var a types.GuardApproval
		var groundingJSON string
		var resolvedAt sql.NullTime
		if err := rows.Scan(&a.ID, &a.UserID, &a.AgentName, &a.FunctionName, &a.CheckType,
			&a.Score, &a.Threshold, &a.Reasoning, &a.Input, &a.Output,
			&groundingJSON, &a.Status, &a.EditedOutput, &a.Feedback,
			&a.TimeoutSec, &a.CreatedAt, &resolvedAt); err == nil {
			json.Unmarshal([]byte(groundingJSON), &a.Grounding)
			if resolvedAt.Valid {
				t := resolvedAt.Time
				a.ResolvedAt = &t
			}
			out = append(out, &a)
		}
	}
	return out
}
