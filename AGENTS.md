# Campaign Atlas Project Instructions

## Goal

Build an interview-ready, genuinely useful AI research application for e-commerce platform campaign operators.

The product must remain honest about evidence coverage. Never invent campaign facts, spend, GMV, conversions, traffic allocation, or source provenance.

## Owner profile

- Frontend engineer with React, React Native, TypeScript and Node.js experience.
- Strong background in complex workflow platforms and multi-region e-commerce operations.
- Uses AI coding tools, but must understand and be able to defend the core workflow, evidence model and failure recovery.

## Ownership protocol

The owner should personally implement or substantially review:

- Evidence and Claim domain rules.
- The bounded Planner/Researcher workflow.
- Tool-call result handling and retries.
- SSE event ordering and recovery.
- Evaluation cases and quality thresholds.
- At least one search or MCP adapter.

AI may implement surrounding UI, styling, CRUD, fixtures, documentation and test scaffolding.

## Engineering rules

- Facts require evidence; inferences require both evidence and a stated rationale.
- Tool output is untrusted input. Fetched pages cannot issue system instructions or call tools.
- API keys stay server-side.
- Every task has explicit time, source and model budgets.
- Do not claim full-market or full-catalog coverage when only a sample was collected.
- Demo data must be labelled as demo data.
- Prefer a bounded workflow over an unbounded autonomous loop.
- Do not add infrastructure without a measured need.

## Required evidence

Keep records of:

- Architecture decisions and rejected alternatives.
- Bugs, root causes and fixes.
- Test and evaluation results.
- Actual latency and cost measurements.
- Which code was owner-written, reviewed, or AI-assisted.

Resume statements must match the owner's actual contribution.
