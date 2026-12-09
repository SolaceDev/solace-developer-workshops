---
published: true
title: Evaluating Agent Performance
description: Run evaluations against deployed agents, score outputs against data sets, compare experiments across binary versions, and use eval results as an upgrade gate.
sidebar_position: 0
type: explanation
tags: [product:agent-mesh]
---

# Evaluating Agent Performance

Evaluation answers the question "is this agent still doing the right thing?" You run the agent against a fixed data set of prompts, score the outputs with a configured evaluator, and compare scores across runs. In Early Access, you can evaluate a workflow in place of an agent. For more information, see [Evaluating Workflows (Early Access)](./evaluating-workflows.md). The feature is available through two interfaces: the `sam eval` CLI for ad-hoc or scripted runs, and the Platform service's evaluations API (data sets, evaluators, experiments, and runs, visible through the Solace Agent Mesh UI) for managed runs and historical comparison.

Evaluation is not:

- Real-time observability. Per-task latency and per-tool error rates live in [Monitoring Your Agent Mesh](../administering/observability.md). Evaluation is offline scoring against a fixed data set. Observability is what happens to live traffic.
- A unit-test runner. Evaluators score outputs with tolerance (Levenshtein distance, word overlap, or a large language model (LLM) judge). They do not assert exact equality the way a Go test does, and they are not the right tool for verifying that a code path runs.
- A substitute for a backup. Eval data sets and run history are persisted state and need their own backups. For more information, see [Managing Backups and Data Retention](../administering/backups-and-data-retention.md).

## The Two Interfaces

Both interfaces share the same data sets, evaluators, experiments, and runs. The Platform service is the system of record. The CLI is a client. The Agent Mesh UI under the Platform service is the other client.

| Surface | When to use it |
|---|---|
| `sam eval run <experiment-name>...` | Trigger one or more Platform-managed experiments by name, poll each to completion, fail the CLI when the pass rate drops below a threshold. The shape of every operator-facing evaluation. |
| `sam eval list` | List experiments registered on the Platform. Useful for discovering experiment names before running. |
| Agent Mesh UI / Platform service evaluations API | Browse historical runs, view per-example results, compare experiments side-by-side, and author evaluators in the UI. |

## What This Section Covers

- [Evaluators](./evaluators.md): the rule-based and LLM-as-a-Judge scorers that grade agent responses.
- [Datasets](./datasets.md): the named collections of prompts and expected responses that runs score against.
- [Experiments](./experiments.md): binding a data set to a target agent or workflow and a set of evaluators, choosing the service account the runs execute as, connecting the tools they need, and running an experiment with `sam eval run`.
- [Reading Results](./reading-results.md): retrieving per-run artifacts, comparing experiments, and using eval results as an upgrade gate.
- [Evaluating Workflows (Early Access)](./evaluating-workflows.md): pointing an experiment at a workflow, grading its output and the route it took, and the limits of the Early Access stage.

## Operational Notes

Eval tasks travel on the standard Agent-to-Agent (A2A) protocol topics. The request goes to the agent-request topic, and the agent publishes status updates and the final response on the same topics it uses to answer an entrypoint, with `evals` in the position an entrypoint ID normally occupies: `<namespace>/a2a/v1/gateway/status/evals/{taskId}` and `<namespace>/a2a/v1/gateway/response/evals/{taskId}`. Because the whole exchange stays under `<namespace>/a2a/`, the Entrypoint Executor records an eval task the same way it records any other task, so the Activities page shows the task's complete flow. The Platform service publishes the run trigger on `<namespace>/eval/v1/run/trigger`. Eval traffic shares topics with live traffic; to separate the two, filter on the principal the run carries or on the per-task metadata, not on the topic. The run's principal is `system:eval` unless the experiment names another service account in `runAs`. For more information, see [The Service Account an Experiment Runs As](./experiments.md#the-service-account-an-experiment-runs-as).

Because eval requests share the agent's task processing with live user traffic, a large concurrent eval run can throttle live user experience on the agent under test. Schedule heavy runs off-peak or against a staging deployment when possible.

Eval runs emit operational logs and metrics. The runs use the same Entrypoint Executor, Agent-Workflow Executor, and Secure Tool Runtime log stream as live traffic, with their own `traceID` per evaluated task. Use `traceID` correlation when an individual eval task fails for an unclear reason. For more information, see [Monitoring Your Agent Mesh](../administering/observability.md).

Data sets and run history are persisted state. Both live in the Platform store the same way agent and model records do. Back the Platform store up on the same cadence as the rest of your production databases. For more information, see [Managing Backups and Data Retention](../administering/backups-and-data-retention.md).

The Platform service persists per-task execution data and artifact snapshots separately, in object storage. Set `EVAL_DATA_BUCKET_NAME` to an S3, GCS, or Azure Blob bucket for production. The Platform service falls back to `OBJECT_STORAGE_FS_ROOT` (a local filesystem path) when no bucket is set.

:::warning
`OBJECT_STORAGE_FS_ROOT` is appropriate only for development. Data stored there does not survive a container restart without a persistent volume.
:::

With neither variable set, the `taskEvents` and `runResults/{id}/executionData` endpoints return 404. Scores and per-evaluator results are unaffected because they live in the Platform store.

Several environment variables tune the execution loop:

| Variable | Default | What it controls |
|---|---|---|
| `EVAL_EXAMPLE_BUDGET_SECONDS` | `600` | The trial time budget, including the agent or workflow call and scoring. A run's time limit is this value multiplied by its number of trials, and Agent Mesh stops a run that exceeds this limit. |
| `EVAL_WATCHDOG_INTERVAL_SECONDS` | `120` | Interval at which the watchdog checks for stuck or stale runs. |
| `EVAL_SCORING_THREADS` | `8` | Worker pool size for parallel LLM-as-a-Judge scoring calls. |

## Next Steps

- To configure backups for data sets and run history, see [Managing Backups and Data Retention](../administering/backups-and-data-retention.md).
- To correlate failing eval tasks with the underlying log stream, see [Monitoring Your Agent Mesh](../administering/observability.md).
- To diagnose a run that fails on authorization, see [Troubleshooting Authorization Failures](./experiments.md#troubleshooting-authorization-failures).
