/**
 * Bridge mode — wraps the existing agent for testing with The Forge.
 *
 * Usage:
 *   1. Start your agent: node agent.js
 *   2. Run: node test.config.js
 *   3. Point The Forge at http://localhost:4000
 */

const { configure } = require("../ai-agent-tester/sdk/node/index.js");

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
  inputType: "text",
  outputFormat: "text",
  agentType: "researcher"
});
