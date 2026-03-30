"""Run eval datasets against the local Python .testing agent using TheForge SDK."""

import json
import os
import sys

# Add local SDK to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "ai-agent-tester", "sdk", "python"))

from theforge import EvalDataset, call_agent_http, run_eval_dataset


def main() -> None:
    agent_url = os.environ.get("AGENT_URL", "http://localhost:3001")

    def agent_fn(inputs: dict):
        return call_agent_http(
            agent_url=agent_url,
            inputs=inputs,
            endpoint="/chat",
            method="POST",
            message_field="message",
            response_text_field="text",
            timeout=120,
        )

    dataset = EvalDataset(
        name="python-testing-agent-eval",
        description="SDK eval run against .testing Python agent",
        test_cases=[
            {
                "name": "math",
                "inputs": {"message": "What is 5*6?", "context": {"session_id": "py-sdk-eval-1"}},
                "expectations": {"output": "30"},
            },
            {
                "name": "time",
                "inputs": {"message": "What is the current time in America/New_York? Keep it brief.", "context": {"session_id": "py-sdk-eval-2"}},
                "expectations": {"output": "America/New_York"},
            },
            {
                "name": "structured-output",
                "inputs": {
                    "message": 'Return exactly this JSON and nothing else: {"status":"ok","source":"python-agent"}',
                    "context": {"session_id": "py-sdk-eval-3"},
                },
                "expectations": {"output": {"status": "ok", "source": "python-agent"}},
            },
        ],
    )

    report = run_eval_dataset(
        dataset=dataset,
        agent_fn=agent_fn,
        scorers=["precision_recall_f1", "cosine_similarity", "contains", "json_structural_match"],
        thresholds={
            "precision_recall_f1": 0.35,
            "cosine_similarity": 0.25,
            "contains": 1.0,
            "json_structural_match": 0.6,
        },
    )

    print(json.dumps(report, ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()

