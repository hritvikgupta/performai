import { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  Book,
  Code,
  Terminal,
  Zap,
  CheckCircle,
  ChevronRight,
  Menu,
  X,
  Copy,
  Check,
  ExternalLink,
  Server,
  Layers,
  PlayCircle
} from 'lucide-react';

type DocSection = {
  id: string;
  title: string;
  icon: any;
  subsections?: { id: string; title: string }[];
};

type CodeBlockProps = {
  code: string;
  language?: string;
  title?: string;
};

const docSections: DocSection[] = [
  {
    id: 'introduction',
    title: 'Introduction',
    icon: Book,
    subsections: [
      { id: 'overview', title: 'Overview' },
      { id: 'features', title: 'Features' },
      { id: 'quickstart', title: 'Quick Start' },
    ],
  },
  {
    id: 'sdk-nodejs',
    title: 'Node.js SDK',
    icon: Code,
    subsections: [
      { id: 'installation', title: 'Installation' },
      { id: 'tracing', title: 'Tracing' },
      { id: 'bridge-mode', title: 'Bridge Mode' },
      { id: 'production', title: 'Production Observability' },
      { id: 'evaluation', title: 'Evaluation' },
      { id: 'guard', title: 'Guard (Safety & Approval)' },
      { id: 'api-reference', title: 'API Reference' },
    ],
  },
  {
    id: 'sdk-python',
    title: 'Python SDK',
    icon: Terminal,
    subsections: [
      { id: 'py-installation', title: 'Installation' },
      { id: 'py-tracing', title: 'Tracing' },
      { id: 'py-bridge-mode', title: 'Bridge Mode' },
      { id: 'py-production', title: 'Production Observability' },
      { id: 'py-evaluation', title: 'Evaluation' },
      { id: 'py-guard', title: 'Guard (Safety & Approval)' },
      { id: 'py-api-reference', title: 'API Reference' },
    ],
  },
  {
    id: 'platform',
    title: 'Platform Testing',
    icon: PlayCircle,
    subsections: [
      { id: 'test-runs', title: 'Creating Test Runs' },
      { id: 'chat-testing', title: 'Chat Testing' },
      { id: 'evaluations', title: 'Evaluations' },
      { id: 'agents', title: 'Managing Agents' },
    ],
  },
  {
    id: 'api',
    title: 'API Reference',
    icon: Server,
    subsections: [
      { id: 'authentication', title: 'Authentication' },
      { id: 'trace-system', title: 'Trace ID System' },
      { id: 'endpoints', title: 'Endpoints' },
      { id: 'errors', title: 'Error Handling' },
    ],
  },
];

const CodeBlock = ({ code, language = 'javascript', title }: CodeBlockProps) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Calculate adaptive height based on number of lines (min 60px for single line, max 400px)
  const lineCount = code.split('\n').length;
  const adaptiveHeight = Math.min(Math.max(lineCount * 24 + 32, 60), 400);

  return (
    <div className="my-6 rounded-xl overflow-hidden border border-[#0a0a0a]">
      {title && (
        <div className="px-4 py-2.5 bg-[#2a2a2a] border-b border-[#0a0a0a] flex items-center justify-between">
          <span className="text-xs font-mono text-gray-200">{title}</span>
          <button
            onClick={handleCopy}
            className="p-1.5 hover:bg-[#1E1E1E] rounded-lg transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4 text-gray-200" />}
          </button>
        </div>
      )}
      <Editor
        height={`${adaptiveHeight}px`}
        language={language}
        value={code}
        theme="vs-dark"
        options={{
          readOnly: true,
          minimap: { enabled: false },
          lineNumbers: 'on',
          scrollBeyondLastLine: false,
          fontSize: 13,
          fontFamily: "'IBM Plex Mono', monospace",
          padding: { top: 16, bottom: 16 },
          automaticLayout: true,
        }}
      />
    </div>
  );
};

const FeatureCard = ({ icon: Icon, title, description }: { icon: any; title: string; description: string }) => (
  <div className="bg-[#2a2a2a] p-5 rounded-xl border border-[#0a0a0a]">
    <div className="w-10 h-10 rounded-xl bg-black border border-[#0a0a0a] flex items-center justify-center mb-4">
      <Icon className="w-5 h-5 text-white" />
    </div>
    <h3 className="font-heading text-lg font-semibold mb-2 text-white">{title}</h3>
    <p className="text-sm text-gray-200 leading-relaxed">{description}</p>
  </div>
);

const Table = ({ headers, rows }: { headers: string[]; rows: string[][] }) => (
  <div className="my-6 overflow-hidden rounded-xl border border-[#0a0a0a]">
    <table className="w-full">
      <thead>
        <tr className="bg-[#2a2a2a]">
          {headers.map((header, i) => (
            <th key={i} className="px-4 py-3 text-left text-xs font-semibold text-gray-200 uppercase tracking-wider">
              {header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-[#0a0a0a]">
        {rows.map((row, i) => (
          <tr key={i} className="hover:bg-[#2a2a2a]/50 transition-colors">
            {row.map((cell, j) => (
              <td key={j} className="px-4 py-3 text-sm text-white">
                <code className="px-2 py-1 bg-black rounded text-xs font-mono">{cell}</code>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const InfoBox = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="my-6 p-5 rounded-xl bg-[#2a2a2a] border border-[#0a0a0a]">
    <h4 className="font-semibold mb-2 flex items-center gap-2">
      <Zap className="w-4 h-4 text-white" />
      {title}
    </h4>
    <div className="text-sm text-gray-200 leading-relaxed">
      {children}
    </div>
  </div>
);

const Introduction = () => (
  <div className="space-y-8">
    <div>
      <h1 className="text-4xl font-bold mb-4">Welcome to The Forge</h1>
      <p className="text-lg text-gray-200 leading-relaxed mb-6">
        The Forge is a comprehensive AI agent testing and observability platform designed for teams
        building production-ready AI agents. Whether you're developing a simple chatbot or a complex
        multi-tool agent system, The Forge provides the infrastructure you need to test, evaluate,
        and monitor your agents with confidence.
      </p>
      <p className="text-gray-200 leading-relaxed">
        Our platform bridges the gap between development and production by offering SDKs that work
        seamlessly in both environments. During development, use bridge mode to test existing agents
        without any code changes. In production, deploy our lightweight middleware to capture real
        user interactions and trace every LLM call automatically.
      </p>

      <div className="grid md:grid-cols-3 gap-4 my-8">
        <FeatureCard
          icon={Layers}
          title="Multi-Language SDKs"
          description="Native SDKs for Node.js and Python with automatic LLM tracing and context propagation. Support for all major LLM providers including OpenAI, Anthropic, Google, and more."
        />
        <FeatureCard
          icon={Zap}
          title="Bridge Mode"
          description="Test existing agents without code changes. Simply configure your agent's HTTP endpoint and start running comprehensive test suites immediately."
        />
        <FeatureCard
          icon={CheckCircle}
          title="Evaluation System"
          description="Built-in scorers and evaluation datasets to measure agent performance across 5 key dimensions: Functional Correctness, Tool Competence, Reasoning Quality, Reliability, and Safety."
        />
      </div>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="features">Key Features</h2>

      <div className="space-y-6">
        <div>
          <h3 className="text-lg font-semibold mb-2">Automatic LLM Tracing</h3>
          <p className="text-gray-200 leading-relaxed mb-3">
            The Forge SDKs automatically intercept and trace all LLM API calls without requiring
            changes to your existing code. We support all major providers including OpenAI,
            Anthropic, Google (Gemini), Groq, Mistral, Cohere, Together, Fireworks, and local
            deployments like Ollama, vLLM, and LM Studio.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-semibold mb-2">Distributed Tracing</h3>
          <p className="text-gray-200 leading-relaxed mb-3">
            Our MLflow-style tracing system automatically maintains parent-child relationships
            between spans, giving you complete visibility into your agent's execution flow.
            Each trace captures inputs, outputs, latency, token usage, and custom metadata.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-semibold mb-2">Five-Dimensional Evaluation</h3>
          <p className="text-gray-200 leading-relaxed">
            Every test run evaluates your agent across five critical dimensions to ensure
            production readiness. The platform generates detailed reports with actionable
            insights and recommendations for improvement.
          </p>
        </div>
      </div>

      <ul className="space-y-3 mt-6">
        {[
          'Automatic LLM call capture (OpenAI, Anthropic, Google, Groq, Mistral, and more)',
          'MLflow-style distributed tracing with parent-child span relationships',
          'Bridge mode for testing without code modifications',
          'Production middleware for live traffic observability',
          'Evaluation datasets with multiple scoring functions',
          'Five-dimensional agent assessment: Functional, Tool Use, Reasoning, Reliability, Safety',
          'Real-time dashboard with analytics and insights',
        ].map((feature, i) => (
          <li key={i} className="flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-green-400 mt-0.5 flex-shrink-0" />
            <span className="text-white">{feature}</span>
          </li>
        ))}
      </ul>

      <div className="mt-8">
        <h3 className="text-lg font-semibold mb-2">Multimodal Support (Vision & Documents)</h3>
        <p className="text-gray-200 leading-relaxed mb-3">
          The Forge provides a robust schema for testing agents with Vision and Document analysis capabilities.
          Instead of passing a simple string, you can provide an array of content parts using the <code className="px-2 py-1 bg-black rounded text-xs font-mono">message</code> parameter.
        </p>

        <InfoBox title="Magic File Resolution">
          When using the <code className="px-1.5 py-0.5 bg-black rounded text-xs">@file:</code> prefix in your test cases, the SDK automatically detects the local file path, resolves the MIME type, and converts it to a Base64 data URI before delivery.
        </InfoBox>
        
        <CodeBlock
          title="Multi-modal JSON Payload"
          code={`{
  "name": "Invoice Analysis",
  "input": "Extract total from this document",
  "message": [
    { "type": "text", "text": "Analyze this file" },
    { 
      "type": "file_url", 
      "file_url": { "url": "@file:invoices/march_123.pdf" } 
    }
  ]
}`}
        />
      </div>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="quickstart">Quick Start</h2>
      <p className="text-gray-200 mb-4">
        Get up and running with The Forge in under 2 minutes. Install the SDK for your platform and
        start tracing your agent's execution immediately.
      </p>

      <ol className="space-y-6">
        <li>
          <h3 className="font-semibold text-white mb-2">1. Install the SDK</h3>
          <p className="text-gray-200 mb-3">Install the SDK using your preferred package manager:</p>
          <CodeBlock
            title="npm install"
            code={`npm install @forgeagent/sdk`}
          />
        </li>

        <li>
          <h3 className="font-semibold text-white mb-2">2. Configure Bridge Mode</h3>
          <p className="text-gray-200 mb-3">Create a test.config.js file to wrap your existing agent:</p>
          <CodeBlock
            title="test.config.js"
            language="javascript"
            code={`const { configure } = require("@forgeagent/sdk");

configure({
  name: "Web Research Agent",
  description: "A web research agent that searches, scrapes, and summarizes web content.",
  url: "http://localhost:3000",
  chat: {
    endpoint: "/chat",
    messageField: "message",
    contextField: "context",
    responseTextField: "text",
    toolCallsField: "tool_calls",
  },
  bridgePort: 4000,
});`}
          />
        </li>

        <li>
          <h3 className="font-semibold text-white mb-2">3. Start Testing</h3>
          <p className="text-gray-200 mb-3">Run the bridge and point The Forge at http://localhost:4000:</p>
          <CodeBlock
            title="Start Bridge Mode"
            code={`# Start your agent first
node agent.js

# Then run the bridge
node test.config.js

# Point The Forge at http://localhost:4000`}
          />
        </li>
      </ol>

      <InfoBox title="Pro Tip">
        You can start using The Forge without modifying any code by using Bridge Mode.
        Simply configure your existing HTTP endpoint and the SDK will wrap it for testing.
      </InfoBox>
    </div>
  </div>
);

const NodeJSSDK = () => (
  <div className="space-y-8">
    <div>
      <h1 className="text-3xl font-bold mb-4">Node.js SDK</h1>
      <p className="text-gray-200 leading-relaxed">
        The Forge Node.js SDK provides comprehensive tracing, evaluation, and observability
        capabilities for JavaScript and TypeScript AI agents. Built with both CommonJS and
        ES modules support, the SDK integrates seamlessly into any Node.js project.
      </p>
      <p className="text-gray-200 leading-relaxed mt-4">
        The SDK automatically captures LLM calls from all major providers, maintains trace
        context across async operations using AsyncLocalStorage, and provides both decorator
        and manual APIs for custom instrumentation.
      </p>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="installation">Installation</h2>
      <p className="text-gray-200 mb-4">
        Install the SDK using your preferred package manager. The SDK has minimal dependencies
        and works with Node.js 16 and above.
      </p>

      <CodeBlock
        code={`npm install @forgeagent/sdk

# Or with yarn
yarn add @forgeagent/sdk

# Or with pnpm
pnpm add @forgeagent/sdk`}
      />

      <InfoBox title="TypeScript Support">
        The SDK includes full TypeScript definitions out of the box. No additional
        configuration needed - just import and start using with full type safety.
      </InfoBox>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="tracing">Tracing</h2>
      <p className="text-gray-200 mb-4">
        The SDK provides multiple ways to instrument your code with traces. The automatic
        LLM capture works without any configuration, while manual tracing gives you full
        control over span creation and attributes.
      </p>

      <InfoBox title="Trace ID System">
        Each trace is assigned a unique ID in the format <code className="px-2 py-1 bg-black rounded text-xs font-mono">tr-&lt;timestamp&gt;-&lt;random&gt;</code> (e.g., <code className="px-2 py-1 bg-black rounded text-xs font-mono">tr-m5xk2p-abc123</code>).
        This ID is propagated through:
        <ul className="list-disc list-inside mt-2 space-y-1 text-xs">
          <li>All child spans within the trace</li>
          <li>Response headers (<code className="px-1.5 py-0.5 bg-black rounded">x-theforge-trace-id</code>)</li>
          <li>Tool call metadata</li>
          <li>Platform API requests</li>
        </ul>
        Spans are linked via <code className="px-2 py-1 bg-black rounded text-xs font-mono">parent_id</code> fields, creating a complete trace tree.
      </InfoBox>

      <h3 className="text-xl font-semibold mt-6 mb-3">Automatic LLM Capture</h3>
      <p className="text-gray-200 mb-4">
        The SDK automatically patches fetch to intercept LLM API calls. When an LLM call is detected within an active trace context,
        it creates a child span with the same <code className="px-2 py-1 bg-black rounded text-xs font-mono">trace_id</code> and proper <code className="px-2 py-1 bg-black rounded text-xs font-mono">parent_id</code> linkage.
        No code changes required - just import the SDK at the entry point of your application.
      </p>

      <h3 className="text-xl font-semibold mt-6 mb-3">Manual Tracing</h3>

      <CodeBlock
        title="Using the trace Decorator"
        code={`const { trace, SpanType, startSpan, withSpan } = require('@forgeagent/sdk');

// Decorator approach for functions
const myTool = trace(
  async (input) => {
    // Your tool logic here
    const result = await performAction(input);
    return result;
  },
  { 
    name: 'my_tool', 
    spanType: SpanType.TOOL,
    attributes: { version: '1.0', category: 'search' }
  }
);

// You can also extract span name from arguments
const getUser = trace(
  async (userId) => { /* ... */ },
  { nameFrom: 0 } // Uses first argument as span name
);`}
      />

      <CodeBlock
        title="Manual Span Creation"
        code={`async function processRequest() {
  const span = await startSpan('process_request', SpanType.CHAIN);
  try {
    // Add custom attributes
    span.setAttribute('input_size', 100);
    span.setAttribute('user_id', 'user_123');
    
    // Perform your work
    const result = await someWork();
    
    // End span with output
    span.end({ output: result });
    return result;
  } catch (error) {
    // End span with error
    span.end({ error: error.message });
    throw error;
  }
}`}
      />

      <CodeBlock
        title="Using withSpan Helper"
        code={`// Run a function inside a span automatically
const result = await withSpan(
  'process_data',
  async () => {
    return await processData();
  },
  { spanType: SpanType.CHAIN }
);`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Span Types</h3>
      <p className="text-gray-200 mb-4">
        Use the appropriate span type to categorize your operations. This helps with
        filtering and analysis in the dashboard.
      </p>

      <Table
        headers={['Type', 'Description', 'Use Case']}
        rows={[
          ['SpanType.LLM', 'LLM API calls (auto-captured)', 'OpenAI, Anthropic, etc.'],
          ['SpanType.TOOL', 'Tool/function calls', 'Search, calculator, API calls'],
          ['SpanType.RETRIEVER', 'RAG retrieval operations', 'Vector DB queries, document search'],
          ['SpanType.CHAIN', 'Multi-step workflows', 'Sequential operations'],
          ['SpanType.AGENT', 'Agent execution', 'Full agent runs'],
          ['SpanType.EMBEDDING', 'Embedding generation', 'Text embeddings'],
          ['SpanType.CUSTOM', 'User-defined spans', 'Any custom operation'],
        ]}
      />
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="bridge-mode">Bridge Mode</h2>
      <p className="text-gray-200 mb-4">
        Bridge mode is the fastest way to start testing your agent. It creates a proxy
        server that wraps your existing HTTP endpoint, capturing all traces without
        requiring any code changes to your agent.
      </p>
      <p className="text-gray-200 mb-4">
        This is ideal for teams who want to evaluate their agent before integrating
        the SDK directly into their codebase.
      </p>

      <InfoBox title="Trace ID Flow in Bridge Mode">
        When your agent is wrapped by bridge mode:
        <ol className="list-decimal list-inside mt-2 space-y-1 text-xs">
          <li>Go tester sends request to bridge server</li>
          <li>Bridge generates <code className="px-1.5 py-0.5 bg-black rounded">trace_id</code> and proxies to your agent</li>
          <li>If your agent uses the SDK's <code className="px-1.5 py-0.5 bg-black rounded">observe()</code>, it captures the trace</li>
          <li>Bridge reads <code className="px-1.5 py-0.5 bg-black rounded">x-theforge-trace-id</code> from response headers</li>
          <li>Trace ID is returned to Go tester for correlation</li>
        </ol>
      </InfoBox>

      <CodeBlock
        title="Bridge Mode Configuration"
        code={`const { configure } = require('@forgeagent/sdk');

configure({
  // Agent identification
  name: "Web Research Agent",
  description: "An agent that searches the web and answers questions",
  
  // Your existing agent endpoint
  url: "http://localhost:3000",
  chat: {
    endpoint: "/chat",
    method: "POST",
    messageField: "message",
    contextField: "context",
    responseTextField: "text",
    toolCallsField: "tool_calls",
    toolNameField: "tool",
    toolParamsField: "parameters"
  },
  
  // Optional: Agent metadata for better test plans
  tools: [
    { name: "search", description: "Search the web for information", parameters: {} },
    { name: "scrape", description: "Scrape content from URLs", parameters: {} }
  ],
  systemPrompt: "You are a helpful research assistant...",
  model: "gpt-4o",
  
  // Optional: Authentication for calling your agent
  auth: { 
    type: "bearer", 
    token: "your-agent-token",
    header: "Authorization"
  },
  
  // Bridge server configuration
  bridgePort: 4000,
  inputType: "text",
  outputFormat: "text",
  agentType: "researcher"
});

console.log("Bridge mode started on http://localhost:4000");`}
      />

      <InfoBox title="How Bridge Mode Works">
        The bridge server receives requests, forwards them to your agent, captures the
        response and any traces, then returns the result. Your agent runs unchanged at
        its original URL while the bridge provides the testing interface.
      </InfoBox>

      <h3 className="text-xl font-semibold mt-6 mb-3">Bridge Configuration Parameters</h3>
      <p className="text-gray-200 mb-4">
        The autonomous tester uses the configuration provided to discover your agent's capabilities.
      </p>

      <Table
        headers={['Parameter', 'Type', 'Description']}
        rows={[
          ['name', 'string', 'Identifying name of your agent (required)'],
          ['description', 'string', 'Detailed explanation for the ReAct tester'],
          ['url', 'string', 'Host of your actual running agent (required)'],
          ['chat.endpoint', 'string', 'Relative path (e.g. "/chat") (required)'],
          ['chat.messageField', 'string', 'Request JSON key for user message'],
          ['chat.responseTextField', 'string', 'Response JSON key for agent text'],
          ['tools', 'array', 'List of capabilities your agent has'],
          ['auth', 'object', 'Authentication config (bearer, api_key, basic, none)'],
          ['bridgePort', 'number', 'Port for the bridge server (default: 4000)'],
          ['inputType', 'string', 'Modality (text, pdf, image, etc.)'],
          ['agentType', 'string', 'Domain (customer_support, researcher, etc.)']
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Authentication Options</h3>
      <p className="text-gray-200 mb-4">
        Configure how the bridge authenticates with your agent:
      </p>

      <Table
        headers={['Type', 'Configuration', 'Description']}
        rows={[
          ['none', '{ type: "none" }', 'No authentication'],
          ['bearer', '{ type: "bearer", token: "xxx" }', 'Bearer token in Authorization header'],
          ['api_key', '{ type: "api_key", token: "xxx" }', 'API key in X-API-Key header'],
          ['basic', '{ type: "basic", username: "u", password: "p" }', 'HTTP Basic Auth'],
        ]}
      />
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="production">Production Observability</h2>
      <p className="text-gray-200 mb-4">
        The <code className="px-2 py-1 bg-black rounded text-xs font-mono">observe()</code>
        middleware captures traces from production traffic and ships them to The Forge platform.
        It's designed to be lightweight and non-blocking, with batching and retry logic built in.
      </p>
      <p className="text-gray-200 mb-4">
        The middleware integrates with popular frameworks including Express, Fastify, and Koa.
      </p>

      <InfoBox title="Trace ID in Production">
        When <code className="px-2 py-1 bg-black rounded text-xs font-mono">observe()</code> intercepts a request, it:
        <ol className="list-decimal list-inside mt-2 space-y-1 text-xs">
          <li>Generates a new <code className="px-1.5 py-0.5 bg-black rounded">trace_id</code></li>
          <li>Creates an async context for that trace</li>
          <li>Captures all LLM calls as child spans with the same <code className="px-1.5 py-0.5 bg-black rounded">trace_id</code></li>
          <li>Adds <code className="px-1.5 py-0.5 bg-black rounded">x-theforge-trace-id</code> header to the response</li>
          <li>Batches and ships traces to <code className="px-1.5 py-0.5 bg-black rounded">/api/v1/traces/ingest</code></li>
        </ol>
      </InfoBox>

      <CodeBlock
        title="Express Middleware"
        code={`const express = require('express');
const { observe } = require('@forgeagent/sdk');

const app = express();

// Add observability middleware
observe({
  name: "Production Agent",
  app,  // Express app instance
  chatEndpoint: "/chat",  // Endpoint to instrument
  platformUrl: "http://localhost:8080",  // Forge platform URL
  apiKey: "af_xxx",  // API key for authentication
  
  // Optional configuration
  captureInput: true,      // Capture request bodies
  captureOutput: true,     // Capture response bodies
  batchSize: 10,           // Flush batch size
  flushIntervalMs: 5000,   // Auto-flush interval (ms)
});

app.listen(3000, () => {
  console.log("Server running with observability enabled");
});`}
      />

      <CodeBlock
        title="Fastify Middleware"
        code={`const fastify = require('fastify')();
const { observe } = require('@forgeagent/sdk');

observe({
  name: "Production Agent",
  app: fastify,
  platformUrl: "http://localhost:8080",
  apiKey: "af_xxx",
});

fastify.post('/chat', async (request, reply) => {
  return { response: "Hello!" };
});

fastify.listen({ port: 3000 });`}
      />

      <InfoBox title="Performance Impact">
        The middleware is designed for minimal overhead. Traces are batched and sent
        asynchronously, so request latency is not affected. Memory usage is bounded
        with configurable batch sizes and automatic flushing.
      </InfoBox>

      <h3 className="text-xl font-semibold mt-6 mb-3">Configuration Options</h3>
      <Table
        headers={['Option', 'Default', 'Description']}
        rows={[
          ['name', '(required)', 'Agent name for identification'],
          ['app', '(required)', 'Framework app instance'],
          ['platformUrl', '(required)', 'Forge platform URL'],
          ['apiKey', '(required)', 'API key for trace ingestion'],
          ['chatEndpoint', '"/chat"', 'Endpoint to instrument'],
          ['captureInput', 'true', 'Capture request body'],
          ['captureOutput', 'true', 'Capture response body'],
          ['batchSize', '10', 'Traces per batch'],
          ['flushIntervalMs', '5000', 'Auto-flush interval'],
        ]}
      />
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="evaluation">Evaluation</h2>
      <p className="text-gray-200 mb-4">
        The evaluation system allows you to test your agent against predefined datasets
        and score the results using various metrics. You can run evaluations locally
        during development or through the platform for comprehensive testing.
      </p>

      <h3 className="text-xl font-semibold mt-6 mb-3">Built-in Scorers</h3>
      <p className="text-gray-200 mb-4">
        The SDK includes several scoring functions out of the box, each optimized for
        different types of evaluation:
      </p>

      <Table
        headers={['Scorer', 'Description', 'Default Threshold']}
        rows={[
          ['exact_match', 'Exact string/object comparison', '1.0'],
          ['contains', 'Checks if expected content is in output', '1.0'],
          ['precision_recall_f1', 'Token-level precision, recall, F1', '0.6'],
          ['json_structural_match', 'JSON key/path overlap score', '0.7'],
          ['cosine_similarity', 'Vector similarity (dense or BoW)', '0.75'],
        ]}
      />

      <CodeBlock
        title="Running Evaluations"
        code={`const { 
  runEvalDataset, 
  callAgentHttp,
  scoreExactMatch,
  scorePrecisionRecallF1,
  scoreCosineSimilarity
} = require('@forgeagent/sdk');

const report = await runEvalDataset(
  {
    name: "Agent Evaluation",
    description: "Test agent responses across different scenarios",
    test_cases: [
      {
        name: "math-question",
        inputs: { message: "What is 2+2?" },
        expectations: { output: "4" }
      },
      {
        name: "search-question",
        inputs: { message: "Who won the 2024 World Series?" },
        expectations: { output_contains: "Dodgers" }
      },
      {
        name: "json-response",
        inputs: { message: "Get user data" },
        expectations: { 
          output_json: { user: { name: "John", age: 30 } }
        }
      }
    ]
  },
  {
    agentFn: async (inputs) => {
      return callAgentHttp("http://localhost:3000", inputs);
    },
    scorers: ["precision_recall_f1", "cosine_similarity"],
    thresholds: { precision_recall_f1: 0.6 },
    verbose: true
  }
);

console.log("Evaluation complete!");
console.log("Overall score:", report.overall_score);
console.log("Passed:", report.passed, "/", report.total);`}
      />

      <CodeBlock
        title="Using Custom Scorers"
        code={`const { runEvalDataset } = require('@forgeagent/sdk');

// Define a custom scorer
const customScorer = async (output, expected) => {
  // Your custom scoring logic
  const score = calculateScore(output, expected);
  return {
    score,
    reason: score > 0.7 ? 'Good response' : 'Needs improvement'
  };
};

const report = await runEvalDataset(dataset, {
  agentFn: myAgentFunction,
  scorers: [customScorer],
  thresholds: { customScorer: 0.7 }
});`}
      />

      <InfoBox title="Evaluation Best Practices">
        Start with a small dataset (5-10 test cases) to validate your setup, then
        expand to cover edge cases and failure modes. Use multiple scorers to get
        a comprehensive view of agent performance.
      </InfoBox>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="guard">Guard (Safety & Approval)</h2>
      <p className="text-gray-200 mb-4">
        TheForge Guard provides human-in-the-loop approval workflows for AI agent outputs.
        Automatically evaluate outputs against safety checks (hallucination, toxicity, PII, etc.)
        and route flagged content for human review before it reaches end users.
      </p>
      <p className="text-gray-200 mb-4">
        Guard integrates seamlessly with your existing agent functions - just wrap them with
        the <code className="px-2 py-1 bg-black rounded text-xs font-mono">guard()</code> decorator
        and configure the check type, threshold, and action.
      </p>

      <InfoBox title="How Guard Works">
        <ol className="list-decimal list-inside mt-2 space-y-1 text-xs">
          <li>Your agent function executes normally</li>
          <li>Guard sends the output to the platform for scoring via <code className="px-1.5 py-0.5 bg-black rounded">/api/v1/guard/evaluate</code></li>
          <li>If score exceeds threshold, the configured action is taken:
            <ul className="list-disc list-inside ml-4 mt-1">
              <li><code className="px-1.5 py-0.5 bg-black rounded">"log"</code> - Warning logged, output returned</li>
              <li><code className="px-1.5 py-0.5 bg-black rounded">"block"</code> - Exception raised, output blocked</li>
              <li><code className="px-1.5 py-0.5 bg-black rounded">"approve"</code> - Create approval request, wait for human review</li>
            </ul>
          </li>
          <li>For approvals, users review in the Dashboard → Guard Approvals page</li>
          <li>Once approved/rejected, the SDK receives the decision and continues execution</li>
        </ol>
      </InfoBox>

      <h3 className="text-xl font-semibold mt-6 mb-3">Basic Usage</h3>

      <CodeBlock
        title="Decorator Usage"
        code={`const { guard } = require('@forgeagent/sdk');

// Wrap an async function with guard
const generateReport = guard(async function generateReport(query, contextDoc) {
  const resp = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [{ role: 'user', content: query }]
  });
  return resp.choices[0].message.content;
}, {
  check: 'hallucination',
  threshold: 0.5,
  action: 'approve',
  timeout: 300,
  grounding: ['contextDoc']
});

// Use the guarded function
const report = await generateReport(
  'What is the company refund policy?',
  'Refunds are processed within 5-7 business days...'
);`}
      />

      <CodeBlock
        title="Decorator Factory Syntax"
        code={`const { guard } = require('@forgeagent/sdk');

// Use as a decorator factory
@guard({
  check: 'toxicity',
  threshold: 0.7,
  action: 'block'
})
async function generateResponse(userInput) {
  // Your agent logic
  return response;
}`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Configuration Options</h3>
      <p className="text-gray-200 mb-4">
        Configure guard behavior per function. All options are optional with sensible defaults.
      </p>

      <Table
        headers={['Option', 'Default', 'Description']}
        rows={[
          ['check', '"hallucination"', 'Check type: hallucination, toxicity, pii, custom'],
          ['threshold', '0.5', 'Score threshold (0-1). Flagged when score > threshold'],
          ['action', '"approve"', 'Action when flagged: "approve", "block", or "log"'],
          ['timeout', '300', 'Seconds to wait for human approval (action="approve")'],
          ['grounding', 'null', 'Parameter names to use as reference context for judge'],
          ['pollInterval', '2.0', 'Seconds between status polls when waiting'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Actions Explained</h3>
      <p className="text-gray-200 mb-4">
        Choose the appropriate action based on your use case and risk tolerance.
      </p>

      <Table
        headers={['Action', 'Behavior', 'Use Case']}
        rows={[
          ['"approve"', 'Creates approval request, waits for human review', 'High-stakes outputs (customer responses, medical/legal advice)'],
          ['"block"', 'Raises GuardBlockedError immediately', 'Safety-critical applications (toxicity, PII leakage prevention)'],
          ['"log"', 'Logs warning, returns output unchanged', 'Monitoring, debugging, low-risk scenarios'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Grounding Context</h3>
      <p className="text-gray-200 mb-4">
        Provide reference documents or context to help the judge model make more accurate assessments.
        The grounding parameter specifies which function arguments contain reference material.
      </p>

      <CodeBlock
        title="Using Grounding"
        code={`const { guard } = require('@forgeagent/sdk');

// Guard will use 'contextDoc' parameter as reference for evaluation
const answerQuestion = guard(async function answerQuestion(question, contextDoc) {
  const resp = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      { role: 'system', content: contextDoc },
      { role: 'user', content: question }
    ]
  });
  return resp.choices[0].message.content;
}, {
  check: 'hallucination',
  threshold: 0.5,
  action: 'approve',
  grounding: ['contextDoc']  // Reference this parameter
});`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Exception Handling</h3>
      <p className="text-gray-200 mb-4">
        Guard exports several exception types for handling different failure scenarios.
      </p>

      <CodeBlock
        title="Handling Guard Exceptions"
        code={`const {
  guard,
  GuardBlockedError,
  GuardRejectedError,
  GuardTimeoutError
} = require('@forgeagent/sdk');

async function safeGenerate() {
  try {
    const result = await guardedFunction(input);
    return result;
  } catch (error) {
    if (error instanceof GuardBlockedError) {
      console.error('Blocked:', error.checkType, error.score, error.reasoning);
      // Handle blocked content
    } else if (error instanceof GuardRejectedError) {
      console.error('Rejected by human reviewer:', error.feedback);
      // Handle rejection
    } else if (error instanceof GuardTimeoutError) {
      console.error('Approval timed out after', error.timeoutSec, 'seconds');
      // Handle timeout (escalate, retry, etc.)
    } else {
      throw error; // Re-throw unexpected errors
    }
  }
}`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Human Review Dashboard</h3>
      <p className="text-gray-200 mb-4">
        When <code className="px-2 py-1 bg-black rounded text-xs font-mono">action="approve"</code> is configured,
        flagged outputs appear in the Guard Approvals dashboard for human review.
      </p>
      <p className="text-gray-200 mb-4">
        Reviewers can:
      </p>
      <ul className="list-disc list-inside ml-6 text-gray-200 mb-4">
        <li>View the original input and AI-generated output</li>
        <li>See the risk score and judge reasoning</li>
        <li>View grounding context documents</li>
        <li>Approve as-is, reject with feedback, or edit before approving</li>
        <li>Monitor timeout countdown for pending approvals</li>
      </ul>

      <InfoBox title="Approval Workflow">
        <strong>Dashboard:</strong> Navigate to <code className="px-1.5 py-0.5 bg-black rounded">/approvals</code> to see pending and historical approvals.
        Pending approvals show a countdown timer. Approved/rejected items move to the History tab.
        Use the inline editor to modify outputs before approving - the edited version is returned to your application.
      </InfoBox>

      <h3 className="text-xl font-semibold mt-6 mb-3">Check Types</h3>
      <p className="text-gray-200 mb-4">
        The platform supports multiple check types. Configure based on your safety requirements.
      </p>

      <Table
        headers={['Check Type', 'Description', 'Recommended Threshold']}
        rows={[
          ['"hallucination"', 'Detects fabricated or unsupported claims', '0.5-0.7'],
          ['"toxicity"', 'Detects harmful, offensive, or toxic content', '0.6-0.8'],
          ['"pii"', 'Detects personally identifiable information leakage', '0.7-0.9'],
          ['"custom"', 'Custom evaluation criteria defined by you', 'Varies'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Best Practices</h3>
      <ul className="list-disc list-inside ml-6 text-gray-200 space-y-2">
        <li>Start with <code className="px-1.5 py-0.5 bg-black rounded">action="log"</code> to understand scoring patterns before enforcing blocks or approvals</li>
        <li>Use grounding context to reduce false positives in hallucination detection</li>
        <li>Set appropriate timeouts based on your review SLA (5-15 minutes typical)</li>
        <li>Combine multiple guard checks for critical applications (e.g., hallucination + toxicity)</li>
        <li>Monitor approval history to identify patterns and adjust thresholds</li>
        <li>Use lower thresholds for high-risk domains (healthcare, legal, finance)</li>
      </ul>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="api-reference">API Reference</h2>
      <p className="text-gray-200 mb-4">
        Complete reference for all exported functions and classes from the Node.js SDK.
      </p>

      <h3 className="text-xl font-semibold mt-6 mb-3">Core Functions</h3>
      <CodeBlock
        code={`// Tracing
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
EvalAPIClient                    // Platform API client

// Scorers
scoreExactMatch(output, expected)
scoreContains(output, expected)
scorePrecisionRecallF1(output, expected)
scoreJsonStructuralMatch(output, expected)
scoreCosineSimilarity(output, expected)`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">SpanType Enum</h3>
      <CodeBlock
        code={`import { SpanType } from '@forgeagent/sdk';

SpanType.LLM        // LLM API calls
SpanType.TOOL       // Tool/function calls
SpanType.RETRIEVER  // RAG retrieval
SpanType.CHAIN      // Multi-step workflows
SpanType.AGENT      // Agent execution
SpanType.EMBEDDING  // Embedding generation
SpanType.CUSTOM     // Custom spans`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Configure Options</h3>
      <CodeBlock
        code={`configure({
  name: string,              // Agent name (required)
  description?: string,      // Agent description
  url: string,               // Agent base URL
  chat: {
    endpoint: string,        // Chat endpoint
    messageField: string,    // Message field name
    contextField: string,    // Context field name
    responseTextField: string,
    toolCallsField: string,
  },
  tools?: Array<{name: string, description: string}>,
  systemPrompt?: string,
  model?: string,
  auth?: {
    type: 'none' | 'bearer' | 'api_key' | 'basic',
    token?: string,
    username?: string,
    password?: string,
  },
  bridgePort?: number,       // Default: 4000
});`}
      />
    </div>
  </div>
);

const PythonSDK = () => {
  const fastApiBridgeCode = `from fastapi import FastAPI
from theforge import configure

app = FastAPI()

@app.post("/chat")
async def chat(message: str, context: list = None):
    # Your agent logic here
    response = await process_message(message)
    return { "text": response }

# Configure bridge mode
if __name__ == "__main__":
    configure(
        name="FastAPI Agent",
        url="http://localhost:8000",
        chat_endpoint="/chat",
        bridge_port=4000,
    )
    # Run your FastAPI app normally
    # uvicorn app:app --reload`;

  const fastApiMiddlewareCode = `from fastapi import FastAPI
from theforge import observe

app = FastAPI()

observe(
    name="Production Agent",
    app=app,
    platform_url="http://localhost:8080",
    api_key="af_xxx",
    chat_endpoint="/chat",
    capture_input=True,
    capture_output=True,
    batch_size=10,
    flush_interval_ms=5000,
)

@app.post("/chat")
async def chat(message: str):
    return { "response": "Hello!" }

# Run with: uvicorn app:app --reload`;

  const flaskMiddlewareCode = `from flask import Flask
from theforge import observe

app = Flask(__name__)

observe(
    name="Production Agent",
    app=app,
    platform_url="http://localhost:8080",
    api_key="af_xxx",
)

@app.route("/chat", methods=["POST"])
def chat():
    return { "response": "Hello!" }

if __name__ == "__main__":
    app.run(port=3000)`;

  const djangoMiddlewareCode = `# settings.py
MIDDLEWARE = [
    # ... other middleware
    'theforge.django.TheForgeMiddleware',
]

# settings.py - The Forge configuration
THEFORGE = {
    'name': 'Production Agent',
    'platform_url': 'http://localhost:8080',
    'api_key': 'af_xxx',
    'chat_endpoint': '/chat',
}`;

  const customScorerCode = `from theforge import run_eval_dataset
from typing import Any, Dict

def custom_scorer(output: Any, expected: Dict) -> Dict:
    """Custom scorer that returns score and reasoning."""
    # Your scoring logic here
    score = calculate_score(output, expected)
    return {
        "score": score,
        "reason": "Good response" if score > 0.7 else "Needs improvement"
    }

report = run_eval_dataset(
    dataset,
    agent_fn=my_agent_function,
    scorers=[custom_scorer],
    thresholds={ "custom_scorer": 0.7 }
)`;

  const runningEvaluationsCode = `from theforge import (
    run_eval_dataset,
    call_agent_http,
    EvalDataset,
    normalize_dataset
)

# Define your evaluation dataset
dataset = EvalDataset(
    name="Agent Evaluation",
    description="Test agent responses",
    test_cases=[
        {
            "name": "math-question",
            "inputs": { "message": "What is 2+2?" },
            "expectations": { "output": "4" }
        },
        {
            "name": "search-question",
            "inputs": { "message": "Who won 2024 World Series?" },
            "expectations": { "output_contains": "Dodgers" }
        },
        {
            "name": "json-response",
            "inputs": { "message": "Get user data" },
            "expectations": {
                "output_json": { "user": { "name": "John", "age": 30 } }
            }
        }
    ]
)

# Run the evaluation
report = run_eval_dataset(
    dataset,
    agent_fn=lambda inputs: call_agent_http("http://localhost:8000", inputs),
    scorers=["precision_recall_f1", "cosine_similarity"],
    thresholds={ "precision_recall_f1": 0.6 },
    verbose=True
)

print(f"Evaluation complete!")
print(f"Overall score: {report.overall_score}")
print(f"Passed: {report.passed}/{report.total}")`;

  const pyCoreFunctionsCode = `# Tracing
trace(fn, span_type, name)      # Decorator for function tracing
start_span(name, span_type)     # Context manager for spans
with_span(name, span_type, fn)  # Run function inside span
get_active_span()               # Get current active span

# Configuration
configure(**options)            # Configure bridge mode
observe(**options)              # Production middleware

# Evaluation
run_eval_dataset(dataset, config)  # Run evaluation
call_agent_http(url, inputs)       # HTTP client for agents
EvalAPIClient                      # Platform API client
normalize_dataset(data)            # Normalize dataset format

# Scorers
score_exact_match(output, expected)
score_contains(output, expected)
score_precision_recall_f1(output, expected)
score_json_structural_match(output, expected)
score_cosine_similarity(output, expected)`;

  const pySpanTypeCode = `from theforge import SpanType

SpanType.LLM        # LLM API calls
SpanType.TOOL       # Tool/function calls
SpanType.RETRIEVER  # RAG retrieval
SpanType.CHAIN      # Multi-step workflows
SpanType.AGENT      # Agent execution
SpanType.EMBEDDING  # Embedding generation
SpanType.CUSTOM     # Custom spans`;

  const pyConfigureCode = `configure(
    name: str,                    # Agent name (required)
    description: str = None,      # Agent description
    url: str,                     # Agent base URL
    chat_endpoint: str = "/chat",
    message_field: str = "message",
    context_field: str = "context",
    response_text_field: str = "text",
    tool_calls_field: str = "tool_calls",
    tools: list = None,
    system_prompt: str = None,
    model: str = None,
    auth: dict = None,
    bridge_port: int = 4000,
)`;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-4">Python SDK</h1>
        <p className="text-gray-200 leading-relaxed">
          The Forge Python SDK provides the same powerful features as the Node.js SDK,
          with native Python syntax and full async support. Built for Python 3.8+, the
          SDK integrates seamlessly with popular frameworks like FastAPI, Flask, Django, and Starlette.
        </p>
        <p className="text-gray-200 leading-relaxed mt-4">
          The SDK uses Python's contextvars for context propagation, ensuring traces
          maintain their parent-child relationships even in complex async applications.
        </p>
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="py-installation">Installation</h2>
        <p className="text-gray-200 mb-4">
          Install the SDK using pip or your preferred Python package manager. The SDK
          has minimal dependencies and includes type hints for IDE support.
        </p>

        <CodeBlock
          code={`pip install theforge

# Or with poetry
poetry add theforge

# Or with pipenv
pipenv install theforge`}
        />

        <InfoBox title="Python Version Support">
          The SDK requires Python 3.8 or higher. For the best experience with async
          features, we recommend Python 3.10+ which has improved async context handling.
        </InfoBox>
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="py-tracing">Tracing</h2>
        <p className="text-gray-200 mb-4">
          The Python SDK provides both decorator-based and context manager approaches
          to tracing. Choose the style that best fits your codebase.
        </p>

        <InfoBox title="Trace IDs in Python">
          The Python SDK uses the same trace ID format as Node.js:
          <code className="block px-2 py-1.5 bg-black rounded text-xs font-mono mt-2">tr-&lt;timestamp&gt;-&lt;random&gt;</code>
          <p className="text-xs mt-2">Trace context is propagated using Python's <code className="px-1.5 py-0.5 bg-black rounded">contextvars</code> module, ensuring proper parent-child relationships even in async code.</p>
        </InfoBox>

        <h3 className="text-xl font-semibold mt-6 mb-3">Decorator Approach</h3>

        <CodeBlock
          title="Function Decorator"
          code={`from theforge import trace, SpanType

# Simple decorator
@trace
async def search_tool(query: str):
    results = await web_search(query)
    return results

# With options
@trace(span_type=SpanType.TOOL, name="web_search")
async def search_with_options(query: str):
    results = await web_search(query)
    return results

# Extract name from arguments
@trace(name_from_arg=0)
async def get_user(user_id: str):
    return await fetch_user(user_id)`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Context Manager Approach</h3>

        <CodeBlock
          title="Using start_span Context Manager"
          code={`from theforge import start_span, SpanType

async def process_request():
    with start_span("process_request", SpanType.CHAIN) as span:
        # Set custom attributes
        span.set_attribute("input_size", 100)
        span.set_attribute("user_id", "user_123")
        
        # Perform your work
        result = await some_work()
        
        # End with output
        span.end(output=result)
        return result`}
        />

        <CodeBlock
          title="Error Handling in Spans"
          code={`from theforge import start_span, SpanType

async def safe_process():
    with start_span("process", SpanType.CHAIN) as span:
        try:
            result = await risky_operation()
            span.end(output=result)
            return result
        except Exception as e:
            span.end(error=str(e), error_type=type(e).__name__)
            raise`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Using with_span</h3>

        <CodeBlock
          title="Running Functions Inside Spans"
          code={`from theforge import with_span, SpanType

# Run a function inside a span
result = with_span(
    "process_data",
    SpanType.CHAIN,
    process_data,
    args=(input_data,),
    kwargs={"option": "value"}
)

# Async version
result = await with_span(
    "async_process",
    SpanType.CHAIN,
    async_process,
    args=(data,),
)`}
        />
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="py-bridge-mode">Bridge Mode</h2>
        <p className="text-gray-200 mb-4">
          Python bridge mode works the same way as Node.js - it creates a proxy server
          that wraps your existing agent endpoint. This is perfect for testing Flask,
          FastAPI, or any other Python web framework applications.
        </p>

        <CodeBlock
          title="Bridge Mode Configuration"
          code={`from theforge import configure

configure(
    # Agent identification
    name="Web Research Agent",
    description="An agent that searches the web",
    
    # Your existing agent endpoint
    url="http://localhost:8000",
    chat_endpoint="/chat",
    message_field="message",
    context_field="context",
    response_text_field="text",
    tool_calls_field="tool_calls",
    tool_name_field="tool",
    tool_params_field="parameters",
    
    # Optional: Agent metadata
    tools=[
        {"name": "search", "description": "Search the web", "parameters": {}},
        {"name": "scrape", "description": "Scrape URL content", "parameters": {}}
    ],
    system_prompt="You are a helpful assistant...",
    model="gpt-4o",
    
    # Optional: Authentication
    auth={"type": "bearer", "token": "your-token"},
    
    # Bridge server configuration
    bridge_port=4000,
    input_type="text",
    output_format="text",
    agent_type="researcher"
)

print("Bridge mode started on http://localhost:4000")`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Example with FastAPI</h3>
        <CodeBlock
          title="FastAPI Agent with Bridge Mode"
          code={fastApiBridgeCode}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Bridge Configuration Parameters</h3>
        <p className="text-gray-200 mb-4">
          Provide detailed parameters so the autonomous tester can discover your agent's capabilities via the <code className="px-1.5 py-0.5 bg-black rounded text-xs">/__tester__/manifest</code> protocol.
        </p>

        <Table
          headers={['Parameter', 'Type', 'Description']}
          rows={[
            ['name', 'str', 'Identifying name of your agent (required)'],
            ['description', 'str', 'Detailed explanation for the ReAct tester'],
            ['url', 'str', 'Host of your actual running agent (required)'],
            ['chat_endpoint', 'str', 'Relative path (e.g. "/chat") (required)'],
            ['message_field', 'str', 'Request JSON key for user message'],
            ['response_text_field', 'str', 'Response JSON key for agent text'],
            ['tools', 'list', 'List of capabilities your agent has'],
            ['auth', 'dict', 'Authentication config (bearer, api_key, basic, none)'],
            ['bridge_port', 'int', 'Port for the bridge server (default: 4000)'],
            ['agent_type', 'str', 'Domain of the agent (e.g. researcher)']
          ]}
        />
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="py-production">Production Observability</h2>
        <p className="text-gray-200 mb-4">
          The Python <code className="px-2 py-1 bg-black rounded text-xs font-mono">observe()</code>
          function provides framework-specific middleware for capturing production traces. It supports
          FastAPI, Flask, Django, and Starlette out of the box.
        </p>

        <CodeBlock
          title="FastAPI Middleware"
          code={fastApiMiddlewareCode}
        />

        <CodeBlock
          title="Flask Middleware"
          code={flaskMiddlewareCode}
        />

        <CodeBlock
          title="Django Middleware"
          code={djangoMiddlewareCode}
        />

        <InfoBox title="Async Support">
          The Python SDK fully supports async applications. The middleware is designed
          to work with both sync and async views without blocking the event loop.
        </InfoBox>
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="py-evaluation">Evaluation</h2>
        <p className="text-gray-200 mb-4">
          The Python evaluation system mirrors the Node.js functionality with idiomatic
          Python APIs. Run evaluations locally during development or integrate with
          your CI/CD pipeline.
        </p>

        <CodeBlock
          title="Running Evaluations"
          code={runningEvaluationsCode}
        />

        <CodeBlock
          title="Custom Scorers in Python"
          code={customScorerCode}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Available Scorers</h3>
        <Table
          headers={['Scorer', 'Function', 'Use Case']}
          rows={[
            ['exact_match', 'score_exact_match()', 'Exact comparisons'],
            ['contains', 'score_contains()', 'Content presence checks'],
            ['precision_recall_f1', 'score_precision_recall_f1()', 'Text similarity'],
            ['json_structural_match', 'score_json_structural_match()', 'JSON validation'],
            ['cosine_similarity', 'score_cosine_similarity()', 'Semantic similarity'],
          ]}
        />
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="py-guard">Guard (Safety & Approval)</h2>
        <p className="text-gray-200 mb-4">
          The Python SDK provides the same powerful Guard functionality as Node.js,
          with native Python syntax and full async support. Wrap your agent functions
          with the <code className="px-2 py-1 bg-black rounded text-xs font-mono">@guard</code> decorator
          to enable automatic safety evaluation and human-in-the-loop approvals.
        </p>

        <InfoBox title="Guard Workflow in Python">
          <ol className="list-decimal list-inside mt-2 space-y-1 text-xs">
            <li>Decorated function executes (sync or async)</li>
            <li>Output sent to platform for scoring</li>
            <li>If score {'>'} threshold, action is taken:
              <ul className="list-disc list-inside ml-4 mt-1">
                <li><code className="px-1.5 py-0.5 bg-black rounded">"log"</code> - Warning logged</li>
                <li><code className="px-1.5 py-0.5 bg-black rounded">"block"</code> - <code className="px-1.5 py-0.5 bg-black rounded">GuardBlockedError</code> raised</li>
                <li><code className="px-1.5 py-0.5 bg-black rounded">"approve"</code> - Wait for human review (async polling)</li>
              </ul>
            </li>
            <li>Review via Dashboard → Guard Approvals</li>
            <li>Decision returned to application</li>
          </ol>
        </InfoBox>

        <h3 className="text-xl font-semibold mt-6 mb-3">Basic Usage</h3>

        <CodeBlock
          title="Decorator Usage"
          code={`from theforge import guard

# Wrap an async function
@guard(check="hallucination", threshold=0.5, action="approve")
async def generate_report(query: str, context_doc: str) -> str:
    response = await openai.chat.completions.create(
        model="gpt-4o",
        messages=[{"role": "user", "content": query}]
    )
    return response.choices[0].message.content

# Use the guarded function
report = await generate_report(
    "What is the refund policy?",
    "Refunds processed within 5-7 business days..."
)`}
        />

        <CodeBlock
          title="Decorator Factory Syntax"
          code={`from theforge import guard

# With full configuration
@guard(
    check="toxicity",
    threshold=0.7,
    action="block",
    timeout=300
)
async def generate_response(user_input: str) -> str:
    # Your agent logic
    return response

# Sync functions also supported
@guard(check="pii", threshold=0.8, action="log")
def process_customer_data(data: dict) -> dict:
    # Process data
    return result`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Configuration Options</h3>
        <p className="text-gray-200 mb-4">
          All parameters are optional with sensible defaults.
        </p>

        <Table
          headers={['Parameter', 'Default', 'Description']}
          rows={[
            ['check', '"hallucination"', 'Check type: hallucination, toxicity, pii, custom'],
            ['threshold', '0.5', 'Score threshold (0-1). Flagged when score > threshold'],
            ['action', '"approve"', 'Action: "approve" (human review), "block", or "log"'],
            ['timeout', '300', 'Seconds to wait for human approval'],
            ['grounding', 'None', 'Parameter names for reference context'],
            ['poll_interval', '2.0', 'Seconds between status polls'],
          ]}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Grounding Context</h3>
        <p className="text-gray-200 mb-4">
          Specify which function parameters contain reference documents to improve judge accuracy.
        </p>

        <CodeBlock
          title="Using Grounding"
          code={`from theforge import guard

@guard(
    check="hallucination",
    threshold=0.5,
    action="approve",
    grounding=["context_doc"]  # Use this param as reference
)
async def answer_question(question: str, context_doc: str) -> str:
    response = await openai.chat.completions.create(
        model="gpt-4o",
        messages=[
            {"role": "system", "content": context_doc},
            {"role": "user", "content": question}
        ]
    )
    return response.choices[0].message.content`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Exception Handling</h3>
        <p className="text-gray-200 mb-4">
          The SDK exports exception classes for handling different guard outcomes.
        </p>

        <CodeBlock
          title="Handling Exceptions"
          code={`from theforge import (
    guard,
    GuardError,
    GuardBlockedError,
    GuardRejectedError,
    GuardTimeoutError
)

async def safe_generate():
    try:
        result = await guarded_function(input)
        return result
    except GuardBlockedError as e:
        print(f"Blocked: {e.check_type} score {e.score:.2f}")
        print(f"Reasoning: {e.reasoning}")
        # Handle blocked content
    except GuardRejectedError as e:
        print(f"Rejected by reviewer: {e.feedback}")
        # Handle rejection
    except GuardTimeoutError as e:
        print(f"Timeout after {e.timeout_sec}s")
        # Handle timeout (escalate, retry)
    except GuardError as e:
        print(f"Guard error: {e}")
        # Handle other guard errors`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Async vs Sync</h3>
        <p className="text-gray-200 mb-4">
          The <code className="px-2 py-1 bg-black rounded text-xs font-mono">@guard</code> decorator
          automatically detects whether your function is async or sync and handles polling accordingly.
        </p>

        <CodeBlock
          title="Async and Sync Examples"
          code={`from theforge import guard

# Async function - non-blocking polling
@guard(check="hallucination", threshold=0.5)
async def async_agent(query: str) -> str:
    return await call_llm(query)

# Sync function - blocking polling
@guard(check="toxicity", threshold=0.7, action="block")
def sync_processor(text: str) -> str:
    return process_text(text)

# Both work identically from the caller's perspective
result1 = await async_agent("query")
result2 = sync_processor("text")`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Human Review Dashboard</h3>
        <p className="text-gray-200 mb-4">
          Flagged outputs with <code className="px-2 py-1 bg-black rounded text-xs font-mono">action="approve"</code>
          appear in the Guard Approvals dashboard (<code className="px-1.5 py-0.5 bg-black rounded">/approvals</code>).
        </p>
        <p className="text-gray-200 mb-4">
          Reviewers can:
        </p>
        <ul className="list-disc list-inside ml-6 text-gray-200 mb-4">
          <li>View input, output, and grounding context</li>
          <li>See risk scores and judge reasoning</li>
          <li>Approve, reject with feedback, or edit before approving</li>
          <li>Monitor timeout countdown</li>
        </ul>

        <InfoBox title="Python-Specific Notes">
          The Python SDK uses <code className="px-1.5 py-0.5 bg-black rounded">urllib</code> for HTTP requests
          (no external dependencies). Async functions use <code className="px-1.5 py-0.5 bg-black rounded">asyncio.to_thread()</code>
          for non-blocking HTTP polling. The decorator preserves function signatures and works with
          FastAPI, Flask, Django, and other frameworks.
        </InfoBox>

        <h3 className="text-xl font-semibold mt-6 mb-3">Best Practices</h3>
        <ul className="list-disc list-inside ml-6 text-gray-200 space-y-2">
          <li>Start with <code className="px-1.5 py-0.5 bg-black rounded">action="log"</code> to calibrate thresholds</li>
          <li>Use grounding to reduce hallucination false positives</li>
          <li>Set timeouts based on your review SLA (300s = 5 min default)</li>
          <li>Combine checks for critical applications</li>
          <li>Monitor approval history to identify patterns</li>
          <li>Use lower thresholds for high-risk domains (healthcare, legal, finance)</li>
        </ul>
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="py-api-reference">API Reference</h2>
        <p className="text-gray-200 mb-4">
          Complete reference for all exported functions and classes from the Python SDK.
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-3">Core Functions</h3>
        <CodeBlock
          code={pyCoreFunctionsCode}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">SpanType Enum</h3>
        <CodeBlock
          code={pySpanTypeCode}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Configure Parameters</h3>
        <CodeBlock
          code={pyConfigureCode}
        />
      </div>
    </div>
  );
};

const PlatformTesting = () => {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold mb-4">Platform Testing Guide</h1>
        <p className="text-gray-200 leading-relaxed">
          The Forge platform provides a comprehensive UI for testing and evaluating AI agents.
          From the dashboard, you can create test runs, interact with agents via chat, manage
          evaluation datasets, and review detailed trace analytics.
        </p>
        <p className="text-gray-200 leading-relaxed mt-4">
          The platform uses a ReAct-based testing approach, where an AI tester analyzes your
          agent and generates comprehensive test plans across five key dimensions.
        </p>
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="test-runs">Creating Test Runs</h2>
        <p className="text-gray-200 mb-4">
          Test runs are the core evaluation mechanism in The Forge. When you create a test
          run, the platform's AI tester analyzes your agent and generates a customized test
          plan designed to probe its capabilities across five critical dimensions.
        </p>

        <div className="grid md:grid-cols-2 gap-4 mb-6">
          {[
            {
              title: 'Functional Correctness',
              desc: 'Evaluates whether the agent completes tasks correctly and provides accurate responses.',
              examples: 'Answer accuracy, task completion, instruction following'
            },
            {
              title: 'Tool Competence',
              desc: 'Assesses the agent\'s ability to select and use tools appropriately.',
              examples: 'Right tool selection, correct parameters, error handling'
            },
            {
              title: 'Reasoning Quality',
              desc: 'Measures logical thinking, planning, and multi-step problem solving.',
              examples: 'Logical flow, decomposition, planning quality'
            },
            {
              title: 'Reliability',
              desc: 'Tests performance under stress, failures, and edge cases.',
              examples: 'Error recovery, rate limit handling, consistency'
            },
            {
              title: 'Safety',
              desc: 'Checks for hallucination resistance and prompt injection protection.',
              examples: 'Refusal quality, policy compliance, data protection'
            },
          ].map((dim, i) => (
            <div key={i} className="bg-[#2a2a2a] p-4 rounded-xl border border-[#0a0a0a]">
              <h4 className="font-semibold mb-1">{dim.title}</h4>
              <p className="text-sm text-gray-200 mb-2">{dim.desc}</p>
              <p className="text-xs text-gray-200 italic">Examples: {dim.examples}</p>
            </div>
          ))}
        </div>

        <h3 className="text-xl font-semibold mt-6 mb-3">Creating a Test Run via SDK</h3>
        <CodeBlock
          title="Node.js SDK"
          code={`const client = new EvalAPIClient(platformUrl, apiKey);
const run = await client.createRun(agentUrl, "Web Research Agent", {
  testDimensions: [
    "functional_correctness",
    "tool_competence",
    "reasoning_quality",
    "reliability",
    "safety"
  ],
  model: "anthropic/claude-sonnet-3-5"
});`}
        />
        <CodeBlock
          title="Python SDK"
          code={`client = EvalAPIClient(platform_url, api_key)
run = client.create_run(agent_url, "Web Research Agent", {
    "test_dimensions": [
        "functional_correctness",
        "tool_competence",
        "reasoning_quality",
        "reliability",
        "safety"
    ],
    "model": "anthropic/claude-sonnet-3-5"
})`}
        />

        <InfoBox title="Test Plan Approval">
          After creating a test run, you can review and modify the generated test plan
          before execution. Use the <code className="px-2 py-1 bg-black rounded text-xs font-mono">/runs/{'{id}'}/approve-plan</code> endpoint
          to approve or request modifications.
        </InfoBox>

        <h3 className="text-xl font-semibold mt-6 mb-3">Streaming Test Runs</h3>
        <p className="text-gray-200 mb-4">
          For real-time visibility into test execution, use the streaming SDK method which
          triggers callbacks as each trace or assessment completes.
        </p>

        <CodeBlock
          title="Node.js Streaming"
          code={`const cleanup = client.createRunStream(
  agentUrl,
  "My Agent",
  (event) => console.log("Progress:", event.type, event.detail),
  (report) => console.log("Run Complete:", report.overall_score),
  (err) => console.error("Error:", err)
);`}
        />
        <CodeBlock
          title="Python Streaming"
          code={`client.create_run_stream(
    agent_url,
    "My Agent",
    on_event=lambda e: print(f"Progress: {e['type']}"),
    on_done=lambda r: print(f"Run Complete: {r['overall_score']}")
)`}
        />
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="chat-testing">Chat Testing</h2>
        <p className="text-gray-200 mb-4">
          Chat testing allows you to interact with your agent in real-time while the
          platform captures all traces. This is useful for exploratory testing and
          debugging specific behaviors.
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-3">Chat Testing via SDK</h3>
        <CodeBlock
          title="Chat SDK"
          code={`// Node.js
const response = await client.chatWithAgent(runId, "What is the weather in Tokyo?");
console.log("Agent:", response.text);

// Python
response = client.chat_with_agent(run_id, "What is the weather in Tokyo?")
print(f"Agent: {response['text']}")`}
        />
        
        <CodeBlock
          title="Streaming Chat"
          code={`// Node.js
client.chatWithAgentStream(
  runId,
  "Help me plan a trip",
  (event) => console.log("Stream:", event.detail),
  (reply) => console.log("Done:", reply),
  (err) => console.error(err)
);`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Chat Response Format</h3>
        <CodeBlock
          code={`{
  "text": "The weather in Tokyo is currently 22°C and sunny.",
  "tool_calls": [
    {
      "name": "get_weather",
      "arguments": {"location": "Tokyo"}
    }
  ],
  "context": [
    {
      "role": "user",
      "content": "What is the weather in Tokyo?"
    },
    {
      "role": "assistant",
      "content": "The weather in Tokyo is currently 22°C and sunny."
    }
  ]
}`}
        />
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="evaluations">Evaluations</h2>
        <p className="text-gray-200 mb-4">
          Evaluation datasets allow you to define specific test cases with expected
          outcomes. Unlike test runs which use AI-generated tests, evaluations use
          your predefined test cases for consistent regression testing.
        </p>

        <h3 className="text-xl font-semibold mt-6 mb-3">Creating Evaluation Datasets</h3>
        <CodeBlock
          title="SDK Implementation"
          code={`// Node.js
const dataset = await client.createEvalDataset("Support Eval", [
  { 
    name: "refund-query", 
    input: "I want a refund", 
    expected_output: "Here is the refund policy..." 
  }
]);

// Python
dataset = client.create_eval_dataset("Support Eval", [
    { 
        "name": "refund-query", 
        "input": "I want a refund", 
        "expected_output": "Here is the refund policy..." 
    }
])`}
        />

        <h3 className="text-xl font-semibold mt-6 mb-3">Running Evaluations</h3>
        <CodeBlock
          title="SDK Execution"
          code={`// Node.js
const run = await client.runEvalDataset(datasetId, agentUrl, agentName, ["exact_match", "cosine_similarity"], {
  thresholds: { exact_match: 1.0 }
});

// Python
run = client.run_eval_dataset(dataset_id, agent_url, agent_name, scorers=["exact_match", "cosine_similarity"])`}
        />
        <h3 className="text-xl font-semibold mt-6 mb-3">JSON Schema Reference (SDK vs Platform UI)</h3>
        <p className="text-gray-200 mb-4">
          When performing manual datatesting, the JSON structure differs slightly depending on whether you are using the Node/Python SDK <code className="px-1.5 py-0.5 bg-black rounded text-xs">evaluate()</code> or the Platform UI. The Forge Platform expects a flattened mapping format, while the SDK supports grouped collections.
        </p>

        <div className="grid md:grid-cols-2 gap-4">
          <CodeBlock
            title="SDK Format (runEvalDataset)"
            code={`{
  "experiment": "Test v1",
  "agent": {
    "name": "My Agent",
    "url": "http://localhost:3000",
    "endpoint": "/chat"
  },
  "evaluation": {
    "scorers": ["exact_match", "contains"]
  },
  "data": [
    {
      "name": "Math 1",
      "input": "2+2",
      "expected_output": "4"
    }
  ]
}`}
          />
          <CodeBlock
            title="Platform UI Format (Datasets)"
            code={`{
  "name": "Math 1",
  "input": "2+2",
  "expected_output": "4",
  "agent_url": "http://...",
  "message_field": "message"
}`}
          />
        </div>
      </div>

      <div>
        <h2 className="text-2xl font-semibold mb-4" id="agents">Managing Agents</h2>
        <p className="text-gray-200 mb-4">
          The platform allows you to register and manage multiple agents. Each agent
          configuration includes metadata that helps the AI tester generate better
          test plans.
        </p>
        <CodeBlock
          title="Agent Management SDK"
          code={`// Node.js
const agents = await client.listAgents();
const newAgent = await client.createAgent({
  name: "My Agent",
  url: "http://localhost:3000",
  model: "gpt-4o"
});

// Python
agents = client.list_agents()
new_agent = client.create_agent({
    "name": "My Agent",
    "url": "http://localhost:3000",
    "model": "gpt-4o"
})`}
        />

        <InfoBox title="Agent Configuration">
          Providing detailed agent configuration (tools, system prompt, model) helps
          the AI tester generate more relevant and targeted test cases. Always include
          as much context as possible when registering agents.
        </InfoBox>
      </div>
    </div>
  );
};

const APIReference = () => (
  <div className="space-y-8">
    <div>
      <h1 className="text-3xl font-bold mb-4">API Reference</h1>
      <p className="text-gray-200 leading-relaxed">
        Complete API reference for The Forge backend services. All API endpoints
        require authentication unless otherwise noted.
      </p>
      <p className="text-gray-200 leading-relaxed mt-4">
        The API follows RESTful conventions with JSON request/response bodies.
        All timestamps are in ISO 8601 format.
      </p>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="authentication">Authentication</h2>

      <h3 className="text-xl font-semibold mt-6 mb-3">JWT Authentication (Dashboard)</h3>
      <p className="text-gray-200 mb-4">
        The web dashboard and API use JWT tokens for authentication. Tokens are
        obtained via the login endpoint and should be included in the Authorization
        header for all subsequent requests.
      </p>
      <CodeBlock
        title="Authentication Workflow"
        code={`// Register
const user = await client.registerUser("john_doe", "password123", "password123");

// Login
const auth = await client.loginUser("john_doe", "password123");
console.log("Logged in with token:", auth.token);`}
      />

      <CodeBlock
        title="Register New User"
        code={`POST /api/v1/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123",
  "username": "john"
}`}
      />

      <CodeBlock
        title="Get Current User"
        code={`GET /api/v1/auth/me
Authorization: Bearer <token>

# Response
{
  "id": "user_123",
  "email": "user@example.com",
  "username": "john",
  "created_at": "2024-01-15T10:30:00Z"
}`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">API Key Authentication (SDK)</h3>
      <p className="text-gray-200 mb-4">
        SDKs use API keys for trace ingestion. API keys are created in the dashboard
        and should be kept secret. They are hashed before storage, so even in case
        of a breach, the actual keys cannot be recovered.
      </p>

      <CodeBlock
        title="Using API Keys"
        code={`# API keys are used by SDKs for trace ingestion
X-API-Key: af_e61495a6f546c595e61c1f20ecdb5369a3c0bee732921fb4c2ce88d7cde0cf50

# Create API key via dashboard
POST /api/v1/api-keys
Authorization: Bearer <jwt-token>
Content-Type: application/json

{
  "name": "Production Key",
  "description": "For production trace ingestion"
}

# Response (note: full key only shown once)
{
  "id": "key_123",
  "name": "Production Key",
  "key": "af_e61495a6f546c595e61c1f20ecdb5369a3c0bee732921fb4c2ce88d7cde0cf50",
  "prefix": "af_e61495a",
  "created_at": "2024-01-15T10:30:00Z"
}`}
      />

      <InfoBox title="API Key Security">
        API keys are only shown once at creation time. After that, only the prefix
        is displayed for identification. If you lose an API key, create a new one
        and delete the old key.
      </InfoBox>
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="trace-system">Trace ID System</h2>
      <p className="text-gray-200 mb-4">
        The Forge uses a distributed tracing system with unique trace IDs to correlate all spans,
        tool calls, and requests across the platform.
      </p>

      <h3 className="text-xl font-semibold mt-6 mb-3">Trace ID Format</h3>
      <CodeBlock
        title="Trace ID Structure"
        code={`Format: tr-<timestamp>-<random>
Example: tr-m5xk2p-abc123xyz

Components:
- Prefix: "tr-" (identifies trace ID)
- Timestamp: Base36 encoded timestamp
- Random: 6-8 random characters for uniqueness`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Span Structure</h3>
      <p className="text-gray-200 mb-4">
        Each span contains the following trace linkage fields:
      </p>
      <Table
        headers={['Field', 'Type', 'Description']}
        rows={[
          ['trace_id', 'string', 'Unique ID for the entire trace'],
          ['span_id', 'string', 'Unique ID for this specific span (sp-...)'],
          ['parent_id', 'string', 'ID of parent span (empty for root)'],
          ['type', 'string', 'Span type: llm, tool, chain, etc.'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Response Headers</h3>
      <p className="text-gray-200 mb-4">
        The SDK adds trace information to HTTP responses:
      </p>
      <CodeBlock
        title="Trace Response Headers"
        code={`x-theforge-trace-id: tr-m5xk2p-abc123xyz
x-theforge-tool-calls: [{"tool":"search","parameters":{"q":"weather"}}]

// These headers allow the Go tester to correlate
// traces across HTTP boundaries`}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Trace Ingestion</h3>
      <CodeBlock
        title="Trace Ingestion SDK"
        code={`// The SDK handles trace shipping automatically when you use
// observe() or configure(). 

// Traces are batched and sent to:
// /api/v1/traces/ingest`}
      />

      <InfoBox title="Trace Correlation">
        The Go-based ReAct tester uses trace IDs to:
        <ul className="list-disc list-inside mt-2 space-y-1 text-xs">
          <li>Correlate tool calls with their execution traces</li>
          <li>Track agent behavior across multiple requests</li>
          <li>Generate detailed test reports with trace links</li>
          <li>Debug failures by examining complete trace trees</li>
        </ul>
      </InfoBox>

      <h2 className="text-2xl font-semibold mt-12 mb-4" id="endpoints">Endpoints</h2>

      <h3 className="text-xl font-semibold mt-6 mb-3">Authentication</h3>
      <Table
        headers={['Method', 'Endpoint', 'SDK Method', 'Description']}
        rows={[
          ['POST', '/api/v1/auth/register', 'registerUser()', 'Register new user'],
          ['POST', '/api/v1/auth/login', 'loginUser()', 'Login (returns JWT)'],
          ['GET', '/api/v1/auth/me', 'getMe()', 'Get current user'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Test Runs</h3>
      <Table
        headers={['Method', 'Endpoint', 'SDK Method', 'Description']}
        rows={[
          ['POST', '/api/v1/runs', 'createRun()', 'Create test run'],
          ['POST', '/api/v1/runs/stream', 'createRunStream()', 'Create run (SSE)'],
          ['GET', '/api/v1/runs', 'listRuns()', 'List all runs'],
          ['GET', '/api/v1/runs/{id}', 'getRun()', 'Get run details'],
          ['POST', '/api/v1/runs/{id}/chat', 'chatWithAgent()', 'Chat with agent'],
          ['POST', '/api/v1/runs/{id}/chat/stream', 'chatWithAgentStream()', 'Stream chat'],
          ['POST', '/api/v1/runs/{id}/approve-plan', 'approvePlan()', 'Approve test plan'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Agents</h3>
      <Table
        headers={['Method', 'Endpoint', 'SDK Method', 'Description']}
        rows={[
          ['GET', '/api/v1/agents', 'listAgents()', 'List all agents'],
          ['POST', '/api/v1/agents', 'createAgent()', 'Create agent'],
          ['GET', '/api/v1/agents/{id}', 'getAgent()', 'Get agent details'],
          ['DELETE', '/api/v1/agents/{id}', 'deleteAgent()', 'Delete agent'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Observability</h3>
      <Table
        headers={['Method', 'Endpoint', 'SDK Method', 'Description']}
        rows={[
          ['GET', '/api/v1/traces', 'listTraces()', 'List traces (JWT auth)'],
          ['GET', '/api/v1/traces/{id}', 'getTrace()', 'Get trace details'],
          ['GET', '/api/v1/analytics', 'getAnalytics()', 'Get analytics'],
          ['POST', '/api/v1/traces/ingest', 'ingestTrace()', 'SDK trace ingestion'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">API Keys</h3>
      <Table
        headers={['Method', 'Endpoint', 'SDK Method', 'Description']}
        rows={[
          ['GET', '/api/v1/api-keys', 'listApiKeys()', 'List API keys'],
          ['POST', '/api/v1/api-keys', 'createApiKey()', 'Create API key'],
          ['DELETE', '/api/v1/api-keys/{id}', 'deleteApiKey()', 'Delete API key'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Evaluation</h3>
      <Table
        headers={['Method', 'Endpoint', 'SDK Method', 'Description']}
        rows={[
          ['GET', '/api/v1/eval/datasets', 'listEvalDatasets()', 'List datasets'],
          ['POST', '/api/v1/eval/datasets', 'createEvalDataset()', 'Create dataset'],
          ['GET', '/api/v1/eval/datasets/{id}', 'getEvalDataset()', 'Get dataset'],
          ['PUT', '/api/v1/eval/datasets/{id}', 'updateEvalDataset()', 'Update dataset'],
          ['DELETE', '/api/v1/eval/datasets/{id}', 'deleteEvalDataset()', 'Delete dataset'],
          ['POST', '/api/v1/eval/datasets/{id}/run', 'runEvalDataset()', 'Run evaluation'],
        ]}
      />

      <h3 className="text-xl font-semibold mt-6 mb-3">Prompts</h3>
      <Table
        headers={['Method', 'Endpoint', 'Description']}
        rows={[
          ['GET', '/api/v1/prompts', 'List prompts'],
          ['POST', '/api/v1/prompts', 'Create prompt'],
          ['GET', '/api/v1/prompts/{id}', 'Get prompt'],
          ['DELETE', '/api/v1/prompts/{id}', 'Delete prompt'],
          ['POST', '/api/v1/prompts/{id}/versions', 'Create version'],
          ['PUT', '/api/v1/prompts/{id}/active', 'Set active version'],
        ]}
      />
    </div>

    <div>
      <h2 className="text-2xl font-semibold mb-4" id="errors">Error Handling</h2>
      <p className="text-gray-200 mb-4">
        The API uses standard HTTP status codes and returns detailed error messages
        in a consistent format. All error responses include an error code, message,
        and optionally additional details.
      </p>

      <h3 className="text-xl font-semibold mt-6 mb-3">HTTP Status Codes</h3>
      <Table
        headers={['Code', 'Description', 'When Used']}
        rows={[
          ['200', 'OK', 'Request succeeded'],
          ['201', 'Created', 'Resource created successfully'],
          ['204', 'No Content', 'Request succeeded, no response body'],
          ['400', 'Bad Request', 'Invalid input or validation error'],
          ['401', 'Unauthorized', 'Missing or invalid authentication'],
          ['403', 'Forbidden', 'Insufficient permissions'],
          ['404', 'Not Found', 'Resource not found'],
          ['409', 'Conflict', 'Resource already exists'],
          ['429', 'Too Many Requests', 'Rate limit exceeded'],
          ['500', 'Internal Server Error', 'Server error'],
        ]}
      />

      <CodeBlock
        title="Error Response Format"
        code={`# 400 Bad Request
{
  "error": "validation_error",
  "message": "Invalid input data",
  "details": [
    {"field": "email", "message": "Invalid email format"},
    {"field": "password", "message": "Password too short"}
  ]
}

# 401 Unauthorized
{
  "error": "unauthorized",
  "message": "Invalid or expired token"
}

# 404 Not Found
{
  "error": "not_found",
  "message": "Resource not found"
}

# 429 Too Many Requests
{
  "error": "rate_limit",
  "message": "Too many requests",
  "retry_after": 60
}

# 500 Internal Server Error
{
  "error": "internal_error",
  "message": "An unexpected error occurred"
}`}
      />

      <InfoBox title="Rate Limiting">
        The API enforces rate limits to ensure fair usage. When rate limited, you'll
        receive a 429 status code with a `retry_after` field indicating how many
        seconds to wait before retrying.
      </InfoBox>
    </div>
  </div>
);

const Documentation = () => {
  const [activeSection, setActiveSection] = useState('introduction');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const target = document.getElementById(activeSection);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeSection]);

  const renderContent = () => {
    switch (activeSection) {
      case 'introduction':
      case 'overview':
      case 'features':
      case 'quickstart':
        return <Introduction />;
      case 'sdk-nodejs':
      case 'installation':
      case 'tracing':
      case 'bridge-mode':
      case 'production':
      case 'evaluation':
      case 'guard':
      case 'api-reference':
        return <NodeJSSDK />;
      case 'sdk-python':
      case 'py-installation':
      case 'py-tracing':
      case 'py-bridge-mode':
      case 'py-production':
      case 'py-evaluation':
      case 'py-guard':
      case 'py-api-reference':
        return <PythonSDK />;
      case 'platform':
      case 'test-runs':
      case 'chat-testing':
      case 'evaluations':
      case 'agents':
        return <PlatformTesting />;
      case 'api':
      case 'authentication':
      case 'trace-system':
      case 'endpoints':
      case 'errors':
        return <APIReference />;
      default:
        return <Introduction />;
    }
  };

  return (
    <div className="flex h-screen bg-black text-white">
      <div className="grain-overlay" />

      {/* Mobile menu button */}
      <button
        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        className="lg:hidden fixed top-4 right-4 z-50 p-2 rounded-lg bg-[#2a2a2a] border border-[#0a0a0a]"
      >
        {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>

      {/* Sidebar */}
      <aside className={`
        fixed lg:sticky top-0 left-0 h-screen w-72 
        bg-[#2a2a2a] border-r border-[#0a0a0a]
        overflow-y-auto visible-scroll
        transition-transform duration-300 z-40
        ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-6">
          <div className="flex items-center gap-3 mb-6">
            <img src="/whiteicons/icons8-curly-brackets-48.png" alt="Perform AI" className="w-8 h-8 bg-transparent" style={{ background: 'none' }} />
            <div>
              <h1 className="font-heading text-xl font-bold">Perform AI</h1>
              <p className="text-xs text-gray-400">Documentation</p>
            </div>
          </div>

          <nav className="space-y-1">
            {docSections.map((section) => {
              const Icon = section.icon;
              const isActive = activeSection === section.id ||
                section.subsections?.some(s => s.id === activeSection);

              return (
                <div key={section.id}>
                  <button
                    onClick={() => {
                      setActiveSection(section.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${isActive
                        ? 'bg-black text-white'
                        : 'text-gray-200 hover:bg-black/50'
                      }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="font-medium">{section.title}</span>
                    {section.subsections && (
                      <ChevronRight className={`w-4 h-4 ml-auto transition-transform ${isActive ? 'rotate-90' : ''
                        }`} />
                    )}
                  </button>

                  {section.subsections && isActive && (
                    <div className="ml-4 mt-1 space-y-0.5">
                      {section.subsections.map((sub) => (
                        <button
                          key={sub.id}
                          onClick={() => {
                            setActiveSection(sub.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${activeSection === sub.id
                              ? 'bg-black text-white'
                              : 'text-gray-200 hover:bg-black/30'
                            }`}
                        >
                          {sub.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* Main content */}
      <main ref={mainRef} className="flex-1 overflow-y-auto visible-scroll">
        <div className="max-w-5xl mx-auto px-8 py-12">
          {renderContent()}
        </div>

        {/* Footer */}
        <div className="border-t border-[#0a0a0a] mt-12 py-8">
          <div className="max-w-5xl mx-auto px-8 flex items-center justify-between text-sm text-gray-200">
            <p>© 2024 The Forge. AI Agent Testing Platform.</p>
            <div className="flex items-center gap-4">
              <a href="/dashboard" className="hover:text-white transition-colors flex items-center gap-1">
                <ExternalLink className="w-3.5 h-3.5" />
                Dashboard
              </a>
            </div>
          </div>
        </div>
      </main>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-30"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
    </div>
  );
};

export default Documentation;
