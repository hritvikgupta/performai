# @forgeagent/sdk

**The Forge Node.js SDK** — Complete observability for AI agents

[![npm version](https://img.shields.io/npm/v/@forgeagent/sdk.svg)](https://www.npmjs.com/package/@forgeagent/sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-Included-blue)](https://www.typescriptlang.org/)

## Overview

The Forge Node.js SDK provides comprehensive observability for AI agent applications. It includes:

- **Tracing** — Automatic and manual LLM call tracking
- **Guard** — Human-in-the-loop safety approvals
- **Evaluation** — Automated testing and scoring
- **Production Middleware** — Express, Fastify, Koa integration

## Installation

```bash
npm install @forgeagent/sdk
```

## Quick Start

### 1. Configure Observability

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

console.log(`Overall Score: ${report.overall_score}`);
console.log(`Passed: ${report.passed}/${report.total}`);
```

## Features

### 🔍 Tracing

Automatic LLM call capture with manual tracing options:

```javascript
const { trace, SpanType, startSpan } = require('@forgeagent/sdk');

// Automatic LLM capture (no code changes needed)
// Just import the SDK at your app entry point

// Manual tracing
const myTool = trace(
  async (input) => {
    return await performAction(input);
  },
  {
    name: 'my_tool',
    spanType: SpanType.TOOL
  }
);

// Manual spans
const span = await startSpan('process_request', SpanType.CHAIN);
try {
  const result = await someWork();
  span.end({ output: result });
} catch (error) {
  span.end({ error: error.message });
  throw error;
}
```

### 🛡️ Guard System

Human-in-the-loop safety checks:

```javascript
const { guard, GuardBlockedError, GuardRejectedError } = require('@forgeagent/sdk');

// Block toxic content
@guard({ check: 'toxicity', threshold: 0.7, action: 'block' })
async function generateResponse(input) {
  return await llm.generate(input);
}

// Require approval for medical advice
const medicalAdvice = guard(async function(symptoms) {
  return await medicalLLM(symptoms);
}, {
  check: 'hallucination',
  threshold: 0.5,
  action: 'approve',
  timeout: 300  // 5 minutes
});

// Handle exceptions
try {
  await medicalAdvice("headache");
} catch (error) {
  if (error instanceof GuardBlockedError) {
    console.error('Blocked:', error.reasoning);
  } else if (error instanceof GuardRejectedError) {
    console.error('Rejected:', error.feedback);
  }
}
```

### 📊 Evaluation

Built-in scorers and custom evaluation:

```javascript
const { runEvalDataset, scoreExactMatch, scoreCosineSimilarity } = require('@forgeagent/sdk');

// Custom scorer
const customScorer = async (output, expected) => {
  const score = calculateScore(output, expected);
  return {
    score,
    reason: score > 0.7 ? 'Good response' : 'Needs improvement'
  };
};

const report = await runEvalDataset(dataset, {
  agentFn: myAgentFunction,
  scorers: [customScorer, scoreCosineSimilarity],
  thresholds: { customScorer: 0.7 },
  verbose: true
});
```

## API Reference

### Core Functions

```javascript
// Tracing
trace(fn, options)           // Decorator for function tracing
startSpan(name, type)        // Create manual span
withSpan(name, fn, options)  // Run function inside span
getActiveSpan()              // Get current active span

// Configuration
configure(options)           // Configure bridge mode
observe(options)             // Production middleware

// Evaluation
runEvalDataset(dataset, config)  // Run evaluation dataset
callAgentHttp(url, inputs)       // HTTP client for agents

// Guard
guard(fn, options)           // Wrap function with safety checks
```

### Span Types

```javascript
const { SpanType } = require('@forgeagent/sdk');

SpanType.LLM        // LLM API calls
SpanType.TOOL       // Tool/function calls
SpanType.RETRIEVER  // RAG retrieval
SpanType.CHAIN      // Multi-step workflows
SpanType.AGENT      // Agent execution
SpanType.EMBEDDING  // Embedding generation
SpanType.CUSTOM     // Custom spans
```

### Guard Options

```javascript
guard(fn, {
  check: 'hallucination',     // Check type
  threshold: 0.5,             // Score threshold (0-1)
  action: 'approve',          // 'approve' | 'block' | 'log'
  timeout: 300,               // Seconds to wait for approval
  grounding: ['contextDoc'],  // Reference parameters
  pollInterval: 2.0          // Polling interval in seconds
});
```

## Framework Integration

### Express

```javascript
const express = require('express');
const { observe } = require('@forgeagent/sdk');

const app = express();

observe({
  name: "Express Agent",
  app,
  platformUrl: "http://localhost:8080",
  apiKey: "af_xxx",
  chatEndpoint: "/chat"
});
```

### Fastify

```javascript
const fastify = require('fastify')();
const { observe } = require('@forgeagent/sdk');

observe({
  name: "Fastify Agent",
  app: fastify,
  platformUrl: "http://localhost:8080",
  apiKey: "af_xxx"
});
```

### Koa

```javascript
const Koa = require('koa');
const { observe } = require('@forgeagent/sdk');

const app = new Koa();

observe({
  name: "Koa Agent",
  app,
  platformUrl: "http://localhost:8080",
  apiKey: "af_xxx"
});
```

## Bridge Mode

Test existing agents without code changes:

```javascript
const { configure } = require('@forgeagent/sdk');

configure({
  name: "Web Research Agent",
  description: "An agent that searches the web",
  url: "http://localhost:3000",
  chat: {
    endpoint: "/chat",
    messageField: "message",
    responseTextField: "text"
  },
  bridgePort: 4000,
  tools: [
    { name: "search", description: "Search the web" }
  ]
});

console.log("Bridge mode started on http://localhost:4000");
```

## TypeScript Support

Full TypeScript definitions included:

```typescript
import { trace, SpanType, guard, GuardBlockedError } from '@forgeagent/sdk';

const myTool = trace(
  async (input: string): Promise<string> => {
    return await performAction(input);
  },
  {
    name: 'my_tool',
    spanType: SpanType.TOOL
  }
);
```

## Error Handling

```javascript
const { GuardError, GuardBlockedError, GuardRejectedError, GuardTimeoutError } = require('@forgeagent/sdk');

try {
  await guardedFunction(input);
} catch (error) {
  if (error instanceof GuardBlockedError) {
    console.error('Blocked:', {
      checkType: error.checkType,
      score: error.score,
      threshold: error.threshold,
      reasoning: error.reasoning
    });
  } else if (error instanceof GuardRejectedError) {
    console.error('Rejected:', error.feedback);
  } else if (error instanceof GuardTimeoutError) {
    console.error('Timeout after:', error.timeoutSec, 'seconds');
  } else if (error instanceof GuardError) {
    console.error('Guard error:', error.message);
  } else {
    throw error;
  }
}
```

## Best Practices

1. **Start with logging** — Use `action: 'log'` to understand scoring before enforcing
2. **Use grounding** — Provide context to reduce false positives
3. **Set appropriate timeouts** — 5-15 minutes typical for human review
4. **Monitor approvals** — Review history to identify patterns
5. **Combine checks** — Use multiple guard checks for critical applications

## Development

```bash
# Install dependencies
npm install

# Run tests
npm test

# Build for release
npm run build

# Dry run release
npm run release:dry-run
```

## License

MIT License - see [LICENSE](LICENSE) for details.

## Support

- **Documentation**: [The Forge Docs](https://theforge.dev/docs)
- **Issues**: [GitHub Issues](https://github.com/performai/theforge/issues)
- **Discussions**: [GitHub Discussions](https://github.com/performai/theforge/discussions)
