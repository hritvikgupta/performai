# AI Agent Tester

A testing platform for AI agents. Tests functional correctness, tool usage, reasoning quality, and error handling.

## What It Tests

1. **Task Completion** - Does the agent do what the user asked?
2. **Tool Selection** - Does it pick the right tools with correct parameters?
3. **Reasoning Quality** - Does it show logical thinking?
4. **Error Handling** - How does it handle failures?
5. **Efficiency** - Does it take reasonable steps?

## Quick Start

```bash
# Run the server
export OPENROUTER_API_KEY="your-key-here"
go run cmd/main.go

# Or with flags
go run cmd/main.go -port 8080 -openrouter-key "your-key"
```

## SDK Release

This repo ships two SDK packages:

- Node.js: `@forgeagent/sdk` from `sdk/node`
- Python: `theforge` from `sdk/python`

Local release (reads `NPM_TOKEN` and `PYPI_TOKEN` from `ai-agent-tester/.env`):

```bash
# Build checks only (no publish)
make release-sdks-dry-run

# Publish both SDKs
make release-sdks
```

GitHub Actions release is available at `.github/workflows/release-sdks.yml` and expects repository secrets:

- `NPM_TOKEN`
- `PYPI_TOKEN`

## API Usage

### Run a Test

```bash
curl -X POST http://localhost:8080/api/v1/runs \
  -H "Content-Type: application/json" \
  -d '{
    "scenario_id": "flight-booking",
    "agent_url": "https://your-agent.com/api"
  }'
```

### Get Test Results

```bash
curl http://localhost:8080/api/v1/runs/{test-id}
```

### Evaluate with LLM

```bash
curl -X POST http://localhost:8080/api/v1/runs/{test-id}/evaluate
```

## How It Works

1. **You provide**: Your agent's HTTP endpoint
2. **Platform does**:
   - Sends test messages to your agent
   - Intercepts and simulates tool calls
   - Injects failures and edge cases
   - Records everything
3. **Evaluation**: Uses OpenRouter (Claude/GPT) to score performance

## Architecture

```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│  Your Agent │────▶│  Simulator   │────▶│  Evaluator  │
│  (HTTP API) │     │  (Intercepts │     │  (OpenRouter│
│             │◀────│   Tools)     │◀────│   LLM)      │
└─────────────┘     └──────────────┘     └─────────────┘
                            │
                            ▼
                    ┌──────────────┐
                    │   Storage    │
                    │  (Results)   │
                    └──────────────┘
```

## Requirements

- Go 1.21+
- OpenRouter API key (for LLM evaluation)
- Your agent must expose HTTP endpoint that accepts JSON

## Configuration

Your agent must accept:
```json
{
  "message": "user input",
  "context": {}
}
```

And return:
```json
{
  "text": "response text",
  "tool_calls": [
    {
      "tool": "tool_name",
      "parameters": {}
    }
  ]
}
```
