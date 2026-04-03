# The Forge 🚀

**The complete platform for testing, evaluating, and monitoring AI agents**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js SDK](https://img.shields.io/npm/v/@forgeagent/sdk.svg)](https://www.npmjs.com/package/@forgeagent/sdk)
[![Python SDK](https://img.shields.io/pypi/v/theforge.svg)](https://pypi.org/project/theforge/)
[![Go](https://img.shields.io/badge/Go-1.21+-blue.svg)](https://golang.org/)
[![GitHub Issues](https://img.shields.io/github/issues/performai/theforge.svg)](https://github.com/performai/theforge/issues)
[![Contributions Welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

The Forge is an open-source platform that helps developers build reliable AI agents through automated testing, human-in-the-loop safety guards, and production observability.

![The Forge Platform](https://via.placeholder.com/1200x400.png?text=The+Forge+Platform+Screenshot)

## ✨ Features

### 🧪 Automated Agent Testing
- **AI-Generated Test Plans** - Autonomous tester analyzes your agent and generates comprehensive test cases
- **5-Dimensional Evaluation** - Tests functional correctness, tool usage, reasoning, error handling, and efficiency
- **Interactive Chat Testing** - Manual testing with real-time trace visualization
- **Custom Evaluation Datasets** - Create and run predefined test scenarios

### 🛡️ Safety & Guardrails
- **Automated Safety Checks** - Detect hallucinations, toxicity, PII leakage, and custom violations
- **Human-in-the-Loop Approvals** - Route flagged outputs for human review before reaching users
- **Configurable Actions** - Log warnings, block outputs, or require approval based on risk level
- **Grounding Context** - Provide reference documents to improve judgment accuracy

### 📊 Production Observability
- **Distributed Tracing** - Track LLM calls, tool executions, and agent workflows
- **Framework Integration** - Express, FastAPI, Flask, Django, Koa support
- **Trace Analytics** - Understand latency, token usage, and error patterns
- **Non-Blocking Middleware** - Batched async trace shipping with retry logic

### 🔧 Developer Experience
- **Bridge Mode** - Test existing agents without code changes
- **Multi-Language SDKs** - Node.js and Python with identical APIs
- **TypeScript Support** - Full type definitions out of the box
- **Minimal Dependencies** - Lightweight SDKs with no bloat

## 📦 Installation

### Node.js SDK
```bash
npm install @forgeagent/sdk
```

### Python SDK
```bash
pip install theforge
```

### Self-Hosted Platform
```bash
# Clone the repository
git clone https://github.com/performai/theforge.git
cd theforge/ai-agent-tester

# Run the platform
go run cmd/main.go -port 8080
```

## 🚀 Quick Start

### 1. Instrument Your Agent (Node.js)

```javascript
const { observe } = require('@forgeagent/sdk');
const express = require('express');

const app = express();

// Add observability middleware
observe({
  name: "Customer Support Agent",
  app,
  platformUrl: "http://localhost:8080",
  apiKey: "af_xxx"
});

app.post('/chat', async (req, res) => {
  const response = await handleUserMessage(req.body.message);
  res.json({ text: response });
});

app.listen(3000);
```

### 2. Add Safety Guards

```javascript
const { guard } = require('@forgeagent/sdk');

// Wrap critical functions with human-in-the-loop approval
const generateResponse = guard(async function(query, context) {
  return await llm.generate(query, context);
}, {
  check: 'hallucination',
  threshold: 0.5,
  action: 'approve',  // Wait for human review
  grounding: ['context']
});
```

### 3. Run Evaluations

```javascript
const { runEvalDataset } = require('@forgeagent/sdk');

const report = await runEvalDataset({
  name: "Support Quality",
  test_cases: [
    {
      name: "refund-request",
      inputs: { message: "I want a refund" },
      expectations: { output_contains: "refund policy" }
    }
  ]
}, {
  agentFn: async (inputs) => callAgentHttp("http://localhost:3000", inputs),
  scorers: ["precision_recall_f1", "cosine_similarity"]
});

console.log(`Score: ${report.overall_score}`);
```

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    The Forge Platform                        │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Testing    │  │    Guard     │  │ Observability│      │
│  │   Engine     │  │    System    │  │   Platform   │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
│         │                 │                 │               │
│         └─────────────────┴─────────────────┘               │
│                           │                                 │
│                  ┌────────▼────────┐                        │
│                  │   SDK Layer     │                        │
│                  │  (Node/Python)  │                        │
│                  └────────┬────────┘                        │
└───────────────────────────┼─────────────────────────────────┘
                            │
         ┌──────────────────┼──────────────────┐
         │                  │                  │
   ┌─────▼─────┐    ┌──────▼──────┐   ┌──────▼──────┐
   │   Your    │    │   Your      │   │  Production │
   │   Agent   │    │   Agent     │   │   Traffic   │
   │ (Node.js) │    │  (Python)   │   │             │
   └───────────┘    └─────────────┘   └─────────────┘
```

## 📚 Documentation

- **[Getting Started](./ai-agent-tester/README.md)** - Platform overview and quickstart
- **[Node.js SDK Guide](./ai-agent-tester/sdk/node/README.md)** - Complete Node.js API reference
- **[Python SDK Guide](./ai-agent-tester/sdk/python/README.md)** - Complete Python API reference
- **[Development Guide](./DEVELOPMENT.md)** - Local setup and contribution instructions
- **[Contributing Guide](./CONTRIBUTING.md)** - How to contribute to The Forge

## 🎯 Use Cases

| Use Case | Feature | Action |
|----------|---------|--------|
| **Customer Support** | Guard + Evaluation | Block hallucinated policies, test response quality |
| **Healthcare Assistant** | Guard + Tracing | Human approval for medical advice, audit trails |
| **Legal Research** | Guard + Grounding | Verify citations against source documents |
| **Financial Advisor** | Evaluation + Tracing | Test compliance, monitor token costs |
| **Educational Tutor** | Evaluation | Assess answer accuracy across subjects |

## 🛠️ Tech Stack

- **Backend**: Go 1.21+ with modular architecture
- **Frontend**: React 18 + TypeScript + Vite
- **Node.js SDK**: Vanilla JS with TypeScript definitions
- **Python SDK**: Python 3.9+ with async support
- **Storage**: SQLite (default) / PostgreSQL (production)
- **LLM Integration**: OpenRouter API (supports Claude, GPT, etc.)

## 🤝 Contributing

We welcome contributions! Here's how you can help:

1. **Report Bugs** - Open an issue with `[BUG]` prefix
2. **Request Features** - Open an issue with `[FEATURE]` prefix
3. **Submit PRs** - Follow our [Contributing Guide](CONTRIBUTING.md)
4. **Improve Docs** - Fix typos, add examples, clarify sections

### Development Setup

```bash
# Clone the repository
git clone https://github.com/performai/theforge.git
cd theforge

# Install dependencies (Backend)
cd ai-agent-tester
go mod download

# Install dependencies (Frontend)
cd ../frontend/app
npm install

# Run backend
cd ../../ai-agent-tester
go run cmd/main.go

# Run frontend (new terminal)
cd frontend/app
npm run dev
```

See [DEVELOPMENT.md](./DEVELOPMENT.md) for detailed setup instructions.

## 📄 License

The Forge is released under the [MIT License](LICENSE).

```
Copyright (c) 2024 The Forge Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
```

## 🙏 Acknowledgments

- Built with inspiration from [OpenTelemetry](https://opentelemetry.io/) for tracing
- Guard system design influenced by [HumanLoop](https://humanloop.com/)
- Test evaluation approach inspired by [LangChain Evaluators](https://python.langchain.com/docs/guides/evaluation/)

## 📬 Contact

- **GitHub Issues**: [Report bugs or request features](https://github.com/performai/theforge/issues)
- **Discussions**: [Community discussions](https://github.com/performai/theforge/discussions)
- **Twitter**: [@performai](https://twitter.com/performai) (example)

---

<div align="center">
  <strong>Built with ❤️ for the AI agent community</strong>
  <br>
  <sub>🚀 Ship reliable AI agents with The Forge</sub>
</div>
