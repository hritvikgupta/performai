"""
Bridge mode — wraps the existing Python agent for testing with The Forge.

Usage:
  1. Start your agent: python agent.py
  2. Run: python test_config.py
  3. Point The Forge at http://localhost:4000
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "ai-agent-tester", "sdk", "python"))

from theforge import configure

configure(
    name="Web Research Agent (Python)",
    description="A web research agent that searches, scrapes, and summarizes web content.",
    url="http://localhost:3001",
    chat={
        "endpoint": "/chat",
        "message_field": "message",
        "context_field": "context",
        "response_text_field": "text",
        "tool_calls_field": "tool_calls",
    },
    bridge_port=4000,
)
