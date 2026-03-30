Problem:
Your input schema is too simple for your evaluator

Example mismatch

Your evaluator detects:

autonomy issues
unnecessary clarification
workflow inefficiency

BUT your test case only says:

"should contain X"

➡️ That’s a mismatch.

What’s missing:

You need fields like:

Expected workflow steps
Expected autonomy level
Expected tool sequence
Expected decision behavior

No agent configuration layer (still missing)

From screen:

Only Agent URL + description

Missing:

tools definition
tool schemas
environment config
memory / RAG setup
auth / API configs

Right now:
👉 AgentForge assumes agent is fully external

But serious eval platforms allow:

configuring the agent inside
or at least describing capabilities structurally
No dataset / batch testing UI

Even though you run many scenarios internally:

Missing:

upload test dataset (JSON/CSV)
run 50–100 cases at once
filter failures
rerun failed only

Right now feels:
👉 manually curated tests

Not:
👉 scalable evaluation system

Upgrade test case structure

Add:

expected behavior
expected workflow
autonomy level
tool sequence
2. Add run comparison
compare runs side by side
show score delta + reason
3. Add evaluation config
weights
strictness
custom rules