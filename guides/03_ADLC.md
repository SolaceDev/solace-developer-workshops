# The Agent Development Lifecycle (ADLC)

Most enterprises are building and experimenting with AI agents. Running them reliably at scale is a different discipline. The Agent Development Lifecycle (ADLC) is a structured, repeatable path for taking an agent from its first build to continuous improvement in production.

---

## Table of Contents

- [Why do we need an ADLC](#why-do-we-need-an-adlc)
- [The five stages of the ADLC](#the-five-stages-of-the-adlc)
  - [Build](#1-build)
  - [Test](#2-test)
  - [Deploy](#3-deploy)
  - [Observe](#4-observe)
  - [Improve](#5-improve)
- [Resources](#resources)

---

## Why do we need an ADLC

Most organizations deploy agents without the processes production systems need, and it shows:

- Gartner forecasts that more than 40% of agentic AI projects will be canceled by the end of 2027.
- MIT's 2025 study found that 95% of enterprise GenAI pilots produced no measurable return, because the organizations lacked the integration and operational structure to reach production.

The software industry has adapted its lifecycle each time a new kind of software needed it:

- **SDLC** (early 1980s): deterministic, rule-based software
- **API Development Lifecycle** (~2013): integration-first software, with versioned contracts and schema governance
- **ADLC** (2025/2026): AI agents, which are non-deterministic

<div align="center">
  <img src="./img/adlc_evolution.svg" alt="Why the industry needed a new development lifecycle" width="50%" style="box-shadow: 0 4px 8px rgb(0,200,130); border-radius: 8px;">
</div>

The same input to an agent can produce different outputs, so an agent can pass every unit test and still give a user a wrong answer. Agents also act on their own, which raises new questions of access, oversight, and accountability. The ADLC adapts each SDLC stage to how agents are built, evaluated, and governed.

---

## The five stages of the ADLC

<div align="center">
  <img src="./img/adlc_new.png" alt="The five stages of the ADLC" width="50%" style="box-shadow: 0 4px 8px rgb(0,200,130); border-radius: 8px;">
</div>

| Stage | Name | What it addresses |
|---|---|---|
| 1 | **Build** | Define what the agent does, give it the tools and access it needs, and design how it works with other agents |
| 2 | **Test** | Validate that the agent performs correctly and consistently through structured evaluation |
| 3 | **Deploy** | Promote the agent to production in a repeatable, governed way, and decide how it is triggered |
| 4 | **Observe** | Maintain human oversight and monitor agent behavior in production |
| 5 | **Improve** | Close the feedback loop so the agent gets measurably better over time |

The stages form a loop, not a line. Every production signal feeds the next build.

---

### 1. Build

Start by defining the agent's role: its responsibilities, its scope of authority, and how success is measured. An agent with a vague role duplicates work, oversteps its boundaries, or stalls.

Building an agent covers three concerns:

- **Role definition:** a system prompt that sets the agent's role, skills, behavior, and guardrails (explicit limits on what it can do).
- **Access:** connections to the data and systems it needs, such as SQL databases, APIs, MCP servers, and A2A agents. Give it only what it needs: too many tools make an agent unpredictable.
- **Teamwork:** how the agent works with other agents in the mesh:
  - **Deterministic workflows:** a fixed sequence of steps, for repeatable, event-triggered automation.
  - **Dynamic orchestration:** an orchestrator agent plans at runtime, for conversational use cases.

**Agent Mesh capabilities:** Quick Build and the Agent Builder for no-code authoring, plain YAML, or AI-assisted authoring with coding assistants such as Claude Code or Codex, the `agent` and `skill` resources, built-in and custom toolsets, connectors (SQL, MCP, OpenAPI, knowledge base), A2A proxies for external agents, peer delegation between agents, and workflows.

---

### 2. Test

Validate an agent before it reaches production. Evaluations (evals) check that it gives correct answers consistently, stays within its boundaries, and causes no side effects:

- **Offline evals** run the agent against a test suite of expected outputs and tool calls before deployment.
- **LLM as a judge** has a language model score responses against criteria where exact matching isn't possible.

Run evals regularly, not just once, to catch changes in performance.

**Agent Mesh capabilities:** evaluation datasets, LLM-judge evaluators, and experiments that bind a dataset to an agent and run with `sam eval run`. The task visualizer shows each step of an agent's execution for debugging.

---

### 3. Deploy

Promote the configuration you built and tested unchanged from one environment to the next, such as local to staging to production. Deployment also decides:

- **Triggers:** a chat message, an event, an API call, an email, or another agent over A2A.
- **Access control:** RBAC, SSO, and delegated access, where the agent acts with a specific user's permissions instead of a generic service account.

**Agent Mesh capabilities:** declarative configuration with `sam config plan` and `sam config apply`, secrets kept out of files as `${VAR}` placeholders, entrypoints (web UI, event mesh, Slack, Teams, MCP), and RBAC roles and SSO.

---

### 4. Observe

Match the level of human oversight to each task's stakes:

- **Monitoring:** dashboards, telemetry, and anomaly detection for low-stakes tasks.
- **Human-in-the-loop (HITL):** approval checkpoints before high-stakes actions, such as issuing a purchase order.
- **Escalation:** the agent hands off to a human when confidence is low or risk is high.

As an agent proves itself, HITL thresholds can be relaxed.

**Agent Mesh capabilities:** the task visualizer, operational logs and OpenTelemetry metrics that can be shipped to existing platforms such as Datadog or Grafana, `traceID` correlation across components, per-task event logs, and human-in-the-loop approval on any tool call.

---

### 5. Improve

Deployment starts a feedback loop that makes the agent better over time:

1. Capture the agent's executions, decisions, and tool calls.
1. Run **online evals**, where an LLM judge checks live results against the agent's purpose, to catch drift.
1. Collect **human feedback**, such as thumbs up or down.
1. Update the system prompt, skills, and tools, then build, test, and deploy again.

**Agent Mesh capabilities:** comparing eval runs over time, user feedback collection in the web UI, Slack, and Teams (published to the event mesh or retrieved through the API), and the telemetry and visualizer from the earlier stages.

---

## Resources

- [Building Three Generations of an Agentic AI Platform](https://solace.com/blog/what-building-three-generations-of-an-agentic-ai-platform-taught-us/)
- [Principles of Agentic Design](https://solace.com/lp/principles-agentic-design)

---
Section complete! Close this file and return to the Workshop Tracker to continue.
