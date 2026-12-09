---
published: true
title: Monitoring Your Agent Mesh
description: Operational logs, OpenTelemetry metrics, Experimental trace spans, traceID correlation, and health endpoints, and how to ship them to your aggregator.
sidebar_position: 850
type: reference
tags: [product:agent-mesh]
---

# Monitoring Your Agent Mesh

To operate a running Solace Agent Mesh deployment, you watch four streams: operational logs (structured output covering startup, request handling, event broker activity, and errors), metrics (OpenTelemetry histograms and counters for entrypoint latency, large language model (LLM) duration, token usage, and tool execution), trace spans (an Experimental feature that exports one trace per request), and `traceID` correlation, which lets you follow a single user task across the Entrypoint Executor, the Agent-Workflow Executor, the Secure Tool Runtime, and tool boundaries.

Agent Mesh runs the OpenTelemetry SDK in-process and exposes a Prometheus `/metrics` endpoint plus optional OpenTelemetry Protocol (OTLP) exporters for shipping metrics and logs to an external aggregator (OpenTelemetry Collector, Datadog, New Relic, Grafana Cloud, and similar). It does **not** run a metrics backend, a long-term log store, or a distributed-tracing collector — those are aggregator concerns. It can also export trace spans to any OTLP backend as an Experimental feature. For more information, see [Tracing (Experimental)](#tracing-experimental). The audit channel — the closed, security-relevant log stream — has its own page; see [Managing Audit and Compliance](./audit-and-compliance.md).

Deploy-time wiring (scrape configs, health probes, and log collectors) lives in [Monitoring Your Deployment](../installing/monitor.md). This page covers what to read on the dashboards once those pipes are in place.

## Operational Logs

Agent Mesh writes structured logs to stderr by default. The shape is controlled by the optional `log:` block read from the **root** of each component's runtime config — it is process-level, not per-agent. The same keys are read by the `sam` CLI, the Entrypoint Executor, Agent-Workflow Executor, and Secure Tool Runtime, and the Platform service. On a Platform or Solace Cloud deployment, agents are deployed into a shared Agent-Workflow Executor, so the `log:` block governing them lives on that process's config, not on any individual agent file. Point `LOGGING_CONFIG_PATH` at a standalone file (below) to apply one policy across every component.

```yaml
# logging.yaml - point LOGGING_CONFIG_PATH at this; applies to every component
log:
  format: json
  stdout_log_level: INFO
  log_file_level: INFO
  log_file: /var/log/sam/agent.log
  max_size_mb: 50
  max_backups: 10
  max_age_days: 30
  compress: true
```

Recognized keys and their defaults:

| Key | Default | Notes |
|---|---|---|
| `format` | `json` | `text` for human-readable local dev, `json` for any aggregator. Case-insensitive. |
| `stdout_log_level` | `INFO` | Stderr threshold: `DEBUG` / `INFO` / `WARNING` / `WARN` / `ERROR` / `CRITICAL`. An omitted or unrecognized value resolves to `INFO`. |
| `log_file_level` | `INFO` | File threshold (only used when `log_file` is set). An omitted or unrecognized value resolves to `INFO`. |
| `log_file` | unset (stderr only) | Absolute path. When set, records fan out to stderr *and* the file. |
| `max_size_mb` | `0` (no rotation) | Rotation trigger in MiB. `0` grows the file unbounded with a startup warning. |
| `max_backups` | `10` | Backups to keep. Explicit `0` = unlimited (audit/compliance). |
| `max_age_days` | `0` (forever) | Maximum age of rotated backups, in days. |
| `compress` | `false` | Gzip rotated backups. |

If a level is spelled in a way the runtime doesn't recognize, it falls back to `INFO` and prints a warning to stderr at startup.

Every value supports `${VAR, default}` environment substitution, so you can drive any of these keys from the environment without editing YAML — for example `stdout_log_level: ${SAM_STDOUT_LOG_LEVEL, INFO}`. Any such `SAM_LOG_*` names are a naming convention you choose, not built-in overrides. The one setting with a hardcoded override is `format`: the `LOG_FORMAT` environment variable wins even when the YAML sets `format:` explicitly.

Set `LOGGING_CONFIG_PATH` to point at a standalone YAML file when you want one logging policy across every component — its `log:` block fully replaces the per-app block. The file shape matches the `log:` block above: a single top-level `log:` key followed by the same fields. The runtime prints a `logging configured from LOGGING_CONFIG_PATH` line to stderr at startup so an operator can confirm the active file even when `stdout_log_level` is `WARNING` or higher.

Raise a threshold to `DEBUG` only while you are actively debugging, and prefer stderr over the file when you do. The `DEBUG` level adds per-message diagnostics, including the tail end of what a tool writes to stderr. When `log_file_level` is `DEBUG`, the runtime writes those diagnostics to disk and keeps them for as long as your rotation settings allow.

Log attribute *values* pass through a defense-in-depth redaction pass before they reach any handler: keys matching `password`, `client_secret`, `api_key`, `token`, or `credential` (with an optional `_` prefix) emit `[REDACTED]` in place of the value. Treat this as a safety net, not a substitute for not logging the secret in the first place — keys outside the pattern (`url`, DSN-style fields) still pass through verbatim. See [Managing Secrets](./secrets-management.md) for the redaction contract in full.

## Metrics

The runtime exposes a Prometheus `/metrics` endpoint backed by the OpenTelemetry Go SDK. Metrics are off by default — zero overhead, no endpoint. Enable them on any component by adding the `management_server.observability` block:

```yaml
# Entrypoint Executor config
...
management_server:
  port: 9090            # /health, /ready, and /metrics all listen here
  observability:
    enabled: true
    metric_prefix: sam
    path: /metrics
...
```

`metric_prefix` defaults to `sam` and `path` defaults to `/metrics`; both fields are optional.

`/metrics` is served by each workload's **dedicated management server — the same listener as the `/health` and `/ready` probes**, not the entrypoint's request-path port. `management_server.port` (a sibling of `observability:`, not nested under it) sets that listener; an explicit `--health-addr` flag overrides it, and with neither set each binary falls back to its default: the Entrypoint Executor `:9090`, the Agent-Workflow Executor `:8090`, the Secure Tool Runtime `:8090` (a single `:8090` in single-process mode — see [Health Endpoints](#health-endpoints) below). Point your scrape job at that management port, **not** the API listener.

### Built-In Instruments

Every metric name is prefixed (`sam.` by default) and follows OpenTelemetry semantic-convention naming; durations are reported in seconds.

| Metric | Kind | Where it fires | Notable labels |
|---|---|---|---|
| `sam.operation.duration` | histogram | Agent task and tool execution | `type=agent\|tool`, `component.name`, `operation.name`, `error.type` |
| `sam.gen_ai.client.operation.duration` | histogram | LLM client calls, and decision model calls made by workflow decision nodes and decision-model evaluators | `gen_ai.request.model`, `error.type` |
| `sam.gen_ai.client.operation.ttft.duration` | histogram | Time-to-first-token for streaming LLM responses | `gen_ai.request.model` |
| `sam.gen_ai.tokens.used` | counter | Token accounting for LLM and decision model calls, split by `gen_ai.token.type` into `input` (prompt tokens neither read from nor written to the prompt cache), `cache_read`, `cache_write`, and `output`. The four types don't overlap, so you can add them together to get the total prompt and output tokens. Decision model calls report only `input` and `output`. | `gen_ai.request.model`, `gen_ai.token.type`, `component.name` |
| `sam.gen_ai.cost.total` | counter | Estimated LLM cost per model | `gen_ai.request.model` |
| `sam.entrypoint.duration` | histogram | HTTP request duration on the entrypoint | `entrypoint.name`, `operation.name`, `error.type` |
| `sam.entrypoint.ttfb.duration` | histogram | HTTP time-to-first-byte for streaming entrypoint endpoints | `entrypoint.name`, `operation.name` |
| `sam.entrypoint.requests` | counter | HTTP request count | `entrypoint.name`, `route.template`, `http.method`, `error.type` |
| `sam.outbound.request.duration` | histogram | Outbound calls (artifact backends, peer-routing proxy, Teams/Slack APIs) | `service.peer.name`, `operation.name`, `error.type` |

`input` excludes cached prompt tokens; previous releases counted them in `input`. Dashboards that chart `input` alone show lower values when the prompt cache is in use. In Activity Monitor reports, input tokens include cached tokens: the cached-token figure (cache reads and cache writes combined) is a portion of the input figure, not an addition to it. For more information, see [Chatting with the Activity Monitor (Experimental)](../using-agent-mesh/activity-monitor.md).

Histogram bucket boundaries are configurable per-metric under `management_server.observability.distribution_metrics`. The defaults are tuned for typical latency ranges — for example, `sam.entrypoint.duration` buckets at `[0.01, 0.05, 0.1, 0.25, 0.5, 1.0, 2.5, 5.0, 10.0, 30.0, 60.0]` seconds and `sam.gen_ai.client.operation.duration` at `[0.5, 1.0, 2.0, 5.0, 10.0, 20.0, 30.0, 60.0, 120.0]`. Override the buckets, or drop labels to control cardinality, without removing the metric:

```yaml
# Entrypoint Executor config
...
management_server:
  observability:
    enabled: true
    distribution_metrics:
      entrypoint.duration:
        buckets: [0.05, 0.1, 0.5, 1.0, 5.0]
      operation.duration:
        exclude_labels: ["*"]    # turns this metric off without removing the YAML
...
```

Distributed-tracing spans are available as an Experimental feature. For more information, see [Tracing (Experimental)](#tracing-experimental). Correlation by `traceID` (next section) works with or without them.

## Tracing (Experimental)

:::warning Experimental Feature
This feature is under active development. Configuration schemas and behavior may change in future releases. Do not use in production without validating against the current release notes.
:::

:::note Changes from the Previous Release
This release changes trace spans in these ways:

- The agent span is now named `invoke_agent <name>` instead of `agent <name>`. Update dashboards, queries, and saved LangSmith filters that match the old name.
- Spans carry the `langsmith.span.kind` and `langsmith.metadata.*` attributes only when LangSmith attributes are on. By default, they are on only when a trace exporter sends to a LangSmith host. To keep them when you send traces to LangSmith through an OpenTelemetry Collector, set `langsmith_attributes: true`. For more information, see [Controlling LangSmith Attributes](#controlling-langsmith-attributes).
- By default, backends other than LangSmith receive the conversation ID, user ID, agent name, and task IDs in the `gen_ai.conversation.id`, `user.id`, `gen_ai.agent.name`, `sam.task_id`, and `sam.trace_id` attributes instead of the `langsmith.metadata.*` attributes. Update dashboards and queries that read `langsmith.metadata.*`.
:::

Agent Mesh can export OpenTelemetry trace spans over OTLP/HTTP or OTLP/gRPC to one or more backends. To export trace spans, you must set two options: the `otel_tracing` feature flag and `traces: true` on an exporter. Set `SAM_FEATURE_OTEL_TRACING=true` on every Agent Mesh process that exports spans. With the flag off, Agent Mesh installs no trace provider and logs one warning at startup if any exporter sets `traces: true`.

A request produces one trace that follows it across the event broker. The following table lists the spans.

| Span | Starts | Ends |
|---|---|---|
| `sam.request <gateway id>` | The Entrypoint submits the task | The final response arrives, or the task fails or times out. The span ends early with `sam.request.forgotten=true` when another Entrypoint Executor replica takes over the task, when the Entrypoint drops the task record, or when the Entrypoint Executor stops before the task finishes. |
| `invoke_agent <name>` | An agent starts work on the task (`<name>` is the agent's display name, or its name when it has no display name) | The agent answers, fails, or stops. The span carries `sam.turn.paused=true` when the agent pauses for a peer, a tool, or a person; `sam.turn.cancelled=true` when the task is canceled; and `sam.turn.handed_off=true` when the agent stops at shutdown and another replica continues the task. A redelivered task that the agent drops ends immediately with `sam.turn.dropped_redelivery=true`. |
| `chat <model>` | Each LLM call | The response is complete. The span carries the model and the token counts. When a streaming call is canceled before it completes, the span carries `sam.llm.cancelled=true`. When a call that does not stream is canceled, the span gets an error status with `error.type=canceled`. |
| `execute_tool <name>` | Each tool call, including delegation to a peer agent (`<name>` is `unknown_tool` when the LLM calls a tool that the agent does not have and `capture_content` is `false`) | The tool returns, or, for a peer agent, the peer's reply arrives. A tool that waits for OAuth sign-in ends with `sam.tool.pending_auth=true`, and the call that runs after sign-in gets its own `execute_tool` span in the same trace. |
| `execute_tool save_artifact` | An agent saves an artifact it wrote in its response | The save completes. When `capture_content` is `true`, the span carries `sam.artifact.filename`, and the `input.value` and `output.value` attributes hold the filename, the MIME type, the saved version, and the save status. Agent Mesh marks the span as an error when the save fails, with `error.type=artifact_save_failed`. |

A delegation to a peer agent continues the same trace: the peer's `invoke_agent <name>` span is a child of the `execute_tool` span, and its own LLM calls sit beneath it. An agent that waits for a peer or tool ends its first `invoke_agent` span with `sam.turn.paused=true`. When the reply arrives it starts a second `invoke_agent` span with `sam.turn.resumed=true` under the same parent, so in a trace viewer the two turns are siblings.

The trace ID equals the task's `traceID` with the dashes removed, so you can use one value to find both the trace in your backend and the matching log entries.

Span names and the `gen_ai.*` attributes follow the OpenTelemetry semantic conventions for generative AI, so backends such as LangSmith, Datadog, Grafana Tempo, and Jaeger can group and display the spans without Agent Mesh-specific setup. For more information, see [Span Attribute Reference](#span-attribute-reference).

### Span Attribute Reference

The following table lists the attributes that Agent Mesh sets on trace spans.

| Attribute | Spans | Value |
|---|---|---|
| `gen_ai.operation.name` | `chat`, `execute_tool`, `invoke_agent` | The operation: `chat`, `execute_tool`, or `invoke_agent`. |
| `gen_ai.provider.name` | `chat` | The LLM provider. Agent Mesh uses the OpenTelemetry name when one exists, such as `openai`, `anthropic`, `aws.bedrock`, `azure.ai.openai`, `gcp.vertex_ai`, `gcp.gemini`, `mistral_ai`, or `x_ai`. For other supported providers, it uses the provider name in lowercase, such as `ollama` or `cerebras`. Agent Mesh treats a model with a provider prefix that it does not recognize as OpenAI-compatible and reports `openai`. |
| `gen_ai.request.model` | `chat` | The model that Agent Mesh requested. |
| `gen_ai.response.model`, `gen_ai.response.finish_reasons` | `chat` | The model that answered and the reason the response ended. |
| `gen_ai.usage.input_tokens`, `gen_ai.usage.output_tokens`, `gen_ai.usage.total_tokens` | `chat` | Token counts. |
| `gen_ai.usage.cache_read.input_tokens`, `gen_ai.usage.cache_write.input_tokens`, `gen_ai.usage.cache_creation.input_tokens` | `chat` | Cache token counts. The `cache_write` and `cache_creation` attributes both report cache-write tokens. |
| `gen_ai.input.messages`, `gen_ai.output.messages` | `chat` | The conversation. Set only when `capture_content` is `true`. |
| `gen_ai.agent.name` | `invoke_agent`, `chat`, `execute_tool` | The agent's display name, or its name when it has no display name. On `chat` and `execute_tool` spans, the value names the agent whose turn includes the call. |
| `gen_ai.agent.id` | `invoke_agent` | The agent's ID for an agent that you create in Agent Mesh, or its configured name for an agent that you define in YAML. |
| `gen_ai.agent.version` | `invoke_agent` | The agent's `version` setting. When the setting is empty, the value is `1.0.0`, the version that the agent card shows. |
| `gen_ai.conversation.id` | All | The context ID of the conversation in the Agent-to-Agent (A2A) protocol. When a request has no context ID, some spans use the session ID instead. For more information about which spans use the session ID, see [Tracing Limitations](#tracing-limitations). |
| `gen_ai.tool.name` | `execute_tool` | The tool name. When `capture_content` is `false`, the value is `unknown_tool` for a call to a tool that the agent does not have. |
| `gen_ai.tool.call.id` | `execute_tool` | The ID of the tool call. Not set on `execute_tool save_artifact` spans. |
| `gen_ai.tool.type` | `execute_tool` | The tool type: `function` for built-in tools and remote tools that run in the Secure Tool Runtime, and `extension` for Model Context Protocol (MCP) tools, OpenAPI tools, peer agents, and Workflows. Not set for a call to a tool that the agent does not have. |
| `sam.tool.kind` | `execute_tool` | How Agent Mesh runs the tool: `builtin` for a tool that runs in the Agent-Workflow Executor, `function` for a tool that runs in the Secure Tool Runtime (including Agent Mesh built-in tools that run there), and `mcp`, `openapi`, `peer_agent`, or `workflow` for the other tool types. Not set for a call to a tool that the agent does not have. |
| `sam.tool.category` | `execute_tool` | Where the tool comes from: `builtin` for an Agent Mesh built-in tool, `connector` for a connector tool, `custom` for a custom tool (including MCP and OpenAPI tools), and `skill` for a tool that a skill provides. Not set for peer agents, Workflows, or a call to a tool that the agent does not have. |
| `sam.agent_name` | `invoke_agent`, `chat` | The agent's configured name, not its display name. For an agent that you create in Agent Mesh, the value on `invoke_agent` spans is `agent_` followed by the agent's ID, with underscores in place of the hyphens. The `chat` spans of such an agent do not carry the attribute. |
| `sam.task_id`, `sam.trace_id` | All | The task ID and the task's `traceID`. |
| `user.id` | All | The caller's user ID, in the form that `user_id_mode` selects. For more information, see [Controlling the User ID](#controlling-the-user-id). |
| `sam.workflow.id`, `sam.workflow.node_id` | `invoke_agent` | When a Workflow node runs the agent, the Workflow's ID (or its name for a Workflow that you define in YAML) and the node ID. |
| `sam.turn.paused`, `sam.turn.resumed`, `sam.turn.cancelled`, `sam.turn.handed_off`, `sam.turn.dropped_redelivery` | `invoke_agent` | Set to `true` when the turn starts or ends as the span table describes. |
| `sam.tool.pending_auth` | `execute_tool` | Set to `true` when the tool waits for OAuth sign-in. |
| `sam.llm.cancelled` | `chat` | Set to `true` when a streaming call is canceled. |
| `sam.request.forgotten` | `sam.request` | Set to `true` when the span ends early, as the span table describes. |
| `sam.artifact.filename` | `execute_tool save_artifact` | The artifact filename. Set only when `capture_content` is `true`. |
| `input.value`, `output.value` | `sam.request`, `invoke_agent`, `execute_tool` | The request text, the answer, tool arguments, and tool results. Set only when `capture_content` is `true`. |
| `error.type` | Any span with an error status | A short error category. The paragraph that follows this table lists the categories. |
| `langsmith.span.kind` | All | The span kind: `llm` on `chat` spans, `tool` on `execute_tool` spans, and `chain` on all other spans. Set only when LangSmith attributes are on. |
| `langsmith.metadata.thread_id`, `langsmith.metadata.user_id`, `langsmith.metadata.agent_name`, `langsmith.metadata.task_id`, `langsmith.metadata.sam_trace_id` | All | The same values as `gen_ai.conversation.id`, `user.id`, `gen_ai.agent.name`, `sam.task_id`, and `sam.trace_id`. Set only when LangSmith attributes are on. The `sam.request` span has no `agent_name`. For more information about `user_id`, see [Controlling the User ID](#controlling-the-user-id). |

The `error.type` attribute holds a short error category on every span that has an error status. Tool and LLM spans use categories such as `validation_error`, `timeout`, or `rate_limited`. A tool span uses the error code that the tool returns, such as `AUTH_REQUIRED` or `RATE_LIMITED`, when the code is one that Agent Mesh defines. When a remote tool's process fails, for example because the Secure Tool Runtime stops it at its time limit, or because it crashes or exceeds its memory limit, the tool span uses `TOOL_FAILED`. When a remote tool call fails for another reason, the tool span uses the error code that the Secure Tool Runtime or the agent reports, such as `VOLUME_LOCKED`. When the agent stops waiting for the tool's answer, the tool span uses `SANDBOX_TIMEOUT`. When a failed tool call has no error code, the tool span uses `validation_error` if the arguments failed validation, or `tool_error` otherwise. When `capture_content` is `false`, a tool span uses `validation_error` or `tool_error` in place of any error code that Agent Mesh does not define. The `invoke_agent` spans use `task_error` or `task_failed`, or the numeric error code of the failed response. The `sam.request` spans use `rpc_error`, `task_failed`, `task_rejected`, or the numeric error code. The `execute_tool save_artifact` spans use `artifact_save_failed`.

### Controlling LangSmith Attributes

LangSmith reads the `langsmith.span.kind` and `langsmith.metadata.*` attributes to show each request as one nested trace and to group traces into conversation threads. Other backends ignore them. The `langsmith_attributes` setting on an exporter entry controls whether Agent Mesh adds them. The following table describes each value.

| Value | LangSmith attributes |
|---|---|
| `auto` (default) | On when the OTLP endpoint of any exporter entry that sets `traces: true` uses the host `smith.langchain.com` or one of its subdomains, such as `api.smith.langchain.com` or `eu.api.smith.langchain.com`. Off otherwise. |
| `true` | Always on. Use `true` when LangSmith receives the traces through an OpenTelemetry Collector or when you run LangSmith on your own host. |
| `false` | Always off. Spans carry only the `gen_ai.*`, `sam.*`, and other attributes in the reference table. |

Like `sample_ratio`, the setting applies to every span that an Agent Mesh process exports, so every entry that sets `traces: true` must use the same value. Each process resolves `auto` from its own exporter entries, so set the same explicit value, `true` or `false`, on every Agent Mesh process that exports spans. Otherwise, only some spans of a trace can carry the LangSmith attributes, for example when the Entrypoint Executor exports to an OpenTelemetry Collector and the Agent-Workflow Executor exports to LangSmith. When LangSmith attributes are on, every trace exporter receives them, including an exporter whose OTLP endpoint is not a LangSmith host. For more information, see [Sending Traces to Multiple Backends](#sending-traces-to-multiple-backends). The `gen_ai.conversation.id`, `user.id`, `gen_ai.agent.name`, `sam.task_id`, and `sam.trace_id` attributes carry the same values as the matching `langsmith.metadata.*` attributes, so backends other than LangSmith can still group spans by conversation, user, agent, and task when LangSmith attributes are off. When tracing is active, the `OTLP tracing enabled` startup log line reports in its `langSmithAttributes` field whether the LangSmith attributes are on.

### Shipping Traces to LangSmith

```yaml
# component runtime config
management_server:
  exporters:
    - type: otlp
      endpoint: https://api.smith.langchain.com/otel
      protocol: http
      headers:
        x-api-key: ${LANGSMITH_API_KEY}
        Langsmith-Project: ${LANGSMITH_PROJECT}
      traces: true
      metrics: false
      logs: false
      capture_content: true
```

LangSmith workspaces that use agent-based routing need the `Langsmith-Agent-Id` and `Langsmith-Agent-Environment` headers instead of `Langsmith-Project`, and LangSmith rejects requests that send both with HTTP 400. If the LangSmith setup page shows `LANGSMITH_AGENT_ID` and `LANGSMITH_AGENT_ENVIRONMENT`, your workspace uses agent-based routing:

```yaml
# component runtime config
management_server:
  exporters:
    - type: otlp
      endpoint: https://api.smith.langchain.com/otel
      protocol: http
      headers:
        x-api-key: ${LANGSMITH_API_KEY}
        Langsmith-Agent-Id: ${LANGSMITH_AGENT_ID}
        Langsmith-Agent-Environment: ${LANGSMITH_AGENT_ENVIRONMENT}
      traces: true
```

Use a current LangSmith API key, one that starts with `lsv2_`. The LangSmith OpenTelemetry endpoint can reject older keys that start with `ls__` with HTTP 403. The OpenTelemetry SDK reports a rejected export as `traces export: failed to send to ...` with the HTTP status. The SDK writes this message to stderr as plain text, not as a structured log record, so you cannot find it by searching log fields such as `level` or `component`.

When the runtime loads several configuration files, as the embedded `sam run --embedded` command does, a top-level `management_server` block in a later file replaces the one in an earlier file instead of merging with it. Put the tracing exporter in every file that defines `management_server`. When tracing is active, Agent Mesh logs `OTLP tracing enabled` at startup, with the OTLP endpoints of the trace exporters in the `endpoints` field and the sample ratio in the `sampleRatio` field.

:::warning
Embedded mode reads the last configuration file, but when the Entrypoint Executor and the Agent-Workflow Executor run as separate processes, they read the top-level settings from the first `--config` file. If you put the exporter only in a later file, those executors export no traces and log no error.
:::

The `capture_content` setting is `false` by default. When it is `true`, Agent Mesh attaches prompts, completions, tool arguments, and tool results to spans and truncates each value to `content_max_bytes` (default 32,768 bytes). It records span error messages as the span status description, truncated to the same limit, and also records errors from LLM calls, tool dispatch, and agent turns as exception events. It attaches the request text and the final answer to the `sam.request` span, and the artifact filename to `execute_tool save_artifact` spans. When `user_id_mode` is `raw`, the default, Agent Mesh also sets the `user.id` span attribute to the caller identity that the Entrypoint resolves, which is usually an email address. When LangSmith attributes are on, it sets the `langsmith.metadata.user_id` attribute to the same value. When `capture_content` is `false`, Agent Mesh attaches none of this content. A span with an error status then has only its `error.type` value as the status description, and records no exception message. Agent Mesh also replaces values that come from the LLM or a tool. It records a call to a tool that the agent does not have as `unknown_tool` instead of the name that the LLM requested, and it replaces a tool error code that Agent Mesh does not define with `validation_error` or `tool_error`. For a call to a tool that the agent does not have, Agent Mesh always sets the `component.name` label of the `sam.operation.duration` metric to `unknown_tool`, whatever the `capture_content` setting and even when tracing is off.

:::warning
Turn on `capture_content` only where your data policy allows sending prompts, tool data, error messages, artifact filenames, and caller identities to the tracing backend. When `capture_content` is `false`, Agent Mesh exports no error text, no artifact filename, no tool name that the LLM requested but the agent does not have, and no tool error code that Agent Mesh does not define. It exports the `error.type` category on every span that has an error status.
:::

When `capture_content` is `true`, LLM spans record the conversation in `gen_ai.input.messages` and `gen_ai.output.messages`, and system messages appear in the input messages. Agent Mesh caps the input messages at 256 kibibytes (262,144 bytes) or four times `content_max_bytes`, whichever is larger. When the conversation exceeds the cap, Agent Mesh replaces the oldest non-system messages with a marker, such as `[12 earlier messages omitted]`. It always keeps the system messages and the newest message, and trims the newest message if it alone exceeds the cap.

### Sending Traces to Multiple Backends

Every exporter entry that sets `traces: true` receives every span, so you can send the same traces to more than one backend, such as LangSmith and an OpenTelemetry Collector. Tracing works with both `protocol: http` and `protocol: grpc`. A trace exporter uses the `headers`, `insecure`, `certificate_file`, and `compression` settings in the same way as a metrics exporter that uses the same protocol. A gRPC exporter sends plaintext only when its entry sets `insecure: true` and the endpoint does not start with `https://`, so set `insecure: true` to reach a Collector that listens without TLS. For more information about the TLS settings, see [Outbound: OTLP Exporters](./tls.md#outbound-otlp-exporters) in Configuring TLS.

Agent Mesh sends each span to a destination once. Entries that set the same `protocol`, `endpoint`, and `headers`, connect with the same choice of TLS or plaintext, and, when they use TLS, set the same `certificate_file` count as one destination. For gRPC, Agent Mesh compares endpoints without an `http://` or `https://` prefix. For example, an exporter entry that appears both in the top-level `management_server` block and in the `management_server` block of an application's `app_config` exports each span once.

The following example sends traces to LangSmith over HTTP and to an OpenTelemetry Collector over gRPC:

```yaml
# component runtime config
management_server:
  exporters:
    - type: otlp
      endpoint: https://api.smith.langchain.com/otel
      protocol: http
      headers:
        x-api-key: ${LANGSMITH_API_KEY}
        Langsmith-Project: ${LANGSMITH_PROJECT}
      traces: true
      sample_ratio: 0.25
    - type: otlp
      endpoint: otel-collector.observability.svc:4317
      protocol: grpc
      certificate_file: /etc/sam/tls/collector-ca.pem
      traces: true
      sample_ratio: 0.25
```

:::warning
The `capture_content`, `content_max_bytes`, `user_id_mode`, `user_id_salt`, `sample_ratio`, and `langsmith_attributes` settings apply to every span that an Agent Mesh process exports, not to a single exporter. Every entry that sets `traces: true` must use the same values for these settings, so you cannot send prompts to one backend and withhold them from another. The `user_id_salt` setting must match only when `user_id_mode` is `hashed`.
:::

When the `otel_tracing` feature flag is on and two entries that set `traces: true` use different values for one of these settings, Agent Mesh reports an error that names the setting and the OTLP endpoints of the two entries, and does not start. The error message never includes the salt. With the flag on, if Agent Mesh cannot create one of the trace exporters, for example because it cannot read the `certificate_file`, it shuts down the trace exporters that it already created and does not start.

When the `otel_tracing` feature flag is on, any invalid setting on an exporter entry that sets `traces`, including a `traces` value that is not `true` or `false`, stops startup instead of Agent Mesh skipping the entry. Agent Mesh still skips an entry that sets `traces: false` or omits `traces` and has an invalid setting, and logs an error. If the only invalid settings on such an entry are trace settings (`capture_content`, `content_max_bytes`, `user_id_mode`, `user_id_salt`, `sample_ratio`, or `langsmith_attributes`), Agent Mesh logs a warning and keeps the entry, which still exports metrics and logs. With the feature flag off, Agent Mesh also keeps an entry that sets `traces: true` and has only invalid trace settings, so that its metrics and logs still export, and logs an error.

### Fanning Out Traces Through an OpenTelemetry Collector

You can also send traces from Agent Mesh to one OpenTelemetry Collector and let the Collector forward them to each backend. Agent Mesh then needs only one exporter entry that sets `traces: true`, and you add or change backends in the Collector configuration without changing the configuration of each Agent Mesh process.

The following Collector configuration receives OTLP on the standard ports and sends every trace to LangSmith and to a second OTLP backend:

```yaml
# otel-collector-config.yaml
receivers:
  otlp:
    protocols:
      grpc:
        endpoint: 0.0.0.0:4317
      http:
        endpoint: 0.0.0.0:4318

exporters:
  otlp_http/langsmith:
    endpoint: https://api.smith.langchain.com/otel
    headers:
      x-api-key: ${env:LANGSMITH_API_KEY}
      Langsmith-Project: ${env:LANGSMITH_PROJECT}
  otlp_http/backend:
    endpoint: https://otlp.example.com

service:
  pipelines:
    traces:
      receivers: [otlp]
      exporters: [otlp_http/langsmith, otlp_http/backend]
```

Older Collector releases name this exporter `otlphttp`, and newer releases still accept `otlphttp` as a deprecated alias. Point one Agent Mesh exporter entry at the Collector, for example `endpoint: http://otel-collector.observability.svc:4318` with `protocol: http` and `traces: true`. Because the OTLP endpoint of that entry is the Collector and not a LangSmith host, the default `auto` setting leaves the LangSmith attributes off. To keep them, also set `langsmith_attributes: true` on that entry. For more information, see [Controlling LangSmith Attributes](#controlling-langsmith-attributes).

### Sampling Traces

By default, Agent Mesh exports every trace. To export only a share of traces, set `sample_ratio` to a number from `0` to `1` on every exporter entry that sets `traces: true`. For example, `0.25` exports about one trace in four, `0` exports no traces, and `1` exports every trace. When the `otel_tracing` feature flag is on, a value outside that range, or a value that is not a number, stops startup.

Agent Mesh decides whether to sample a trace when a span starts without a parent, such as the `sam.request` span, and bases the decision on the trace ID alone. A span that has a parent follows its parent's decision, even when the parent is in another Agent Mesh process. When every process uses the same ratio, Agent Mesh exports either the whole trace or none of it.

:::warning
Use the same `sample_ratio` on every Agent Mesh process that exports spans. A process uses its own ratio for each span that it starts without a parent, such as an `invoke_agent` span for a task that arrives with no parent span. When processes use different ratios, they can make different decisions for spans of the same trace, so your backend can receive incomplete traces, and Agent Mesh reports no error.
:::

### Controlling the User ID

The `user_id_mode` setting controls how the `user.id` and `langsmith.metadata.user_id` attributes appear on spans. The setting is independent of `capture_content` except in `raw` mode, the default. Both attributes hold the same value, and Agent Mesh sets `langsmith.metadata.user_id` only when LangSmith attributes are on. The following table describes each mode.

| Mode | `user.id` value |
|---|---|
| `raw` (default) | The caller identity. Agent Mesh sets it only when `capture_content` is `true`. |
| `hashed` | The text `h1:` followed by 64 lowercase hexadecimal characters. The characters are the SHA-256 keyed-hash message authentication code (HMAC) of the text `sam.otel.user_id`, a null byte (hexadecimal `00`), and the caller identity, joined with no separator and keyed with `user_id_salt`. Agent Mesh sends it whether `capture_content` is `true` or `false`. |
| `omit` | No value. Agent Mesh never sets either attribute. |

Use `hashed` to keep per-user analysis in your tracing backend without exporting the identity. Spans of the same user then share one value. The `hashed` mode requires `user_id_salt` to be at least 16 bytes long. If the `otel_tracing` feature flag is on and the salt is missing or shorter than 16 bytes, Agent Mesh reports an error that identifies `user_id_salt` and does not start. Every exporter that sets `traces: true` must use the same `user_id_mode` and, in `hashed` mode, the same `user_id_salt`. For more information, see [Sending Traces to Multiple Backends](#sending-traces-to-multiple-backends). Set the salt with an environment variable reference such as `${TRACE_USER_ID_SALT}` so that the secret stays out of your configuration files, and use the same salt on every Agent Mesh process that exports spans. The hash stays stable only while the salt is unchanged. When you change the salt, every user gets a new value and you cannot correlate older spans with newer ones.

To find the spans of one user, compute the same value and search your tracing backend for it. The following example computes the value in a Bash shell with OpenSSL, with `TRACE_USER_ID_SALT` set to your salt. Replace `alice@example.com` with the caller identity:

```bash
printf 'sam.otel.user_id\0%s' 'alice@example.com' | openssl dgst -sha256 -hmac "$TRACE_USER_ID_SALT" -r | sed -e 's/ .*//' -e 's/^/h1:/'
```

The following example turns on hashed user IDs for the LangSmith exporter:

```yaml
# component runtime config
management_server:
  exporters:
    - type: otlp
      endpoint: https://api.smith.langchain.com/otel
      protocol: http
      headers:
        x-api-key: ${LANGSMITH_API_KEY}
        Langsmith-Project: ${LANGSMITH_PROJECT}
      traces: true
      user_id_mode: hashed
      user_id_salt: ${TRACE_USER_ID_SALT}
```

### Tracing Limitations

Consider the following limitations when you use tracing:

- Agent Mesh does not create spans for Workflow runs, Workflow nodes, human-in-the-loop waits, or the Secure Tool Runtime and Model Context Protocol (MCP) calls that a tool makes.
- If a replica crashes, the spans it had open are lost, so a turn that resumes on another replica appears without its earlier sibling.
- A peer call that never gets a reply leaves its span open.
- If the Entrypoint Executor crashes while a task is running, the request span is never exported and the backend can drop the rest of that trace.
- A request that waits for OAuth sign-in keeps its request span open until the agent answers or the Entrypoint Executor stops.
- When the Entrypoint Executor runs more than one replica, the active replica answers a request that a standby replica submitted. The standby ends the `sam.request` span with `sam.request.forgotten=true` when it drops its task record. The standby drops the record within about a minute of the answer, so the span runs longer than the request did. It also has no final status and no `output.value`, but the trace keeps its root span.
- The `gen_ai.conversation.id` and `langsmith.metadata.thread_id` attributes hold the A2A context ID. When a request has no context ID, the `sam.request` span and the first `invoke_agent` span have neither attribute. In that case, resumed `invoke_agent` spans, the `execute_tool` span that runs after OAuth sign-in, and `chat` spans use the session ID instead.
- Agent Mesh decides whether to sample a trace when the trace starts, so `sample_ratio` cannot select traces by their outcome, such as only failed or slow requests.

## Trace ID Correlation

Every user task carries an immutable UUIDv7 `traceID` minted by the Entrypoint Executor the moment the task is submitted. The same value is forwarded at every subsequent hop — event broker user-properties, agent task loop, peer-agent delegation, Secure Tool Runtime dispatch, and tool context — so one identifier spans the entire causal chain. Built-in tools see the same `traceID` on the tool context they receive.

```mermaid
sequenceDiagram
  participant User
  participant Entrypoint
  participant Broker as Event Broker
  participant AgentRuntime as Agent-Workflow Executor
  participant ToolRuntime as Secure Tool Runtime
  participant Tool

  User->>Entrypoint: HTTP request
  Note over Entrypoint: mint traceID (UUIDv7),<br/>log with traceID
  Entrypoint->>Broker: publish (Agent-to-Agent user-properties carry traceID)
  Broker->>AgentRuntime: deliver, traceID intact
  Note over AgentRuntime: log with traceID
  AgentRuntime->>ToolRuntime: tool invocation (traceID forwarded)
  Note over ToolRuntime: log with traceID
  ToolRuntime->>Tool: spawn subprocess (traceID on tool context)
  Note over Tool: log with traceID
  Tool-->>ToolRuntime: result
  ToolRuntime-->>AgentRuntime: response (traceID echoed)
  AgentRuntime-->>Broker: status + response (traceID forwarded)
  Broker-->>Entrypoint: Server-Sent Events (SSE) event log
  Entrypoint-->>User: SSE stream
```

The log field name is `traceID` (camelCase), emitted by the Entrypoint Executor, Agent-Workflow Executor, and Secure Tool Runtime and by the tool layer at every meaningful hop. Logs default to JSON, where the field appears as `"traceID":"<uuid>"`. A single grep surfaces the full causal chain of a task:

```bash
grep '"traceID":"01972c40-d3c8-7c8b-a6c7-3f8c1f0c8f63"' /var/log/sam/*.log
```

In Datadog Logs the equivalent query is `@traceID:01972c40-d3c8-7c8b-a6c7-3f8c1f0c8f63` (or whichever attribute key your JSON log pipeline produces). The point of the immutable `traceID` is that one search across the Entrypoint Executor, Agent-Workflow Executor, and Secure Tool Runtime — and the tools themselves — returns a complete trail without joining identifiers.

What `traceID` is **not**:

- **Not** itself a span. With tracing enabled, the `traceID` is also the OpenTelemetry trace ID of the task's spans, and a log record that Agent Mesh writes with a span's context carries that span's IDs. The `traceID` field remains the operational correlation key. For more information, see [Correlating Logs with Trace Spans](#correlating-logs-with-trace-spans).
- **Not** in the audit-channel schema. Audit records carry `taskID` and `sessionID` for correlation; the `traceID` field appears on operational logs only. With tracing enabled, some audit records carry `trace_id` and `span_id`, where `trace_id` is the `traceID` value without hyphens. For more information about the closed audit schema, see [Managing Audit and Compliance](./audit-and-compliance.md).
- **Not** re-minted on republish. The same UUID survives every hop until the task completes.

If you build alerts that need cross-process correlation, alert on the operational stream and pivot to `traceID` for the drill-down query.

### Correlating Logs with Trace Spans

When tracing is enabled, Agent Mesh adds `trace_id` and `span_id` fields to the log records that it writes with a span's context. Many records about an agent turn, a tool call, or an LLM call carry these fields, including the `LLM call failed` record. JSON output carries them as `"trace_id"` and `"span_id"` keys, and text output carries them as `trace_id=` and `span_id=` pairs. For a task, the `trace_id` value is the task's `traceID` written as 32 lowercase hexadecimal characters without hyphens, so the `traceID` value `01972c40-d3c8-7c8b-a6c7-3f8c1f0c8f63` appears as `01972c40d3c87c8ba6c73f8c1f0c8f63`. An OTLP exporter that sets `logs: true` sends the same IDs in the trace ID and span ID fields of each exported log record, not as attributes.

Not every record of a task carries these fields. Records that Agent Mesh writes without a span's context have neither field, even while a span is active. These records include records written before a task's first span starts and most Entrypoint Executor records. Use `traceID` to find every record of a task, and use `trace_id` to move between a log record and its span in the tracing backend. If you sample traces, a log record can carry the `trace_id` of a trace that Agent Mesh did not export. For more information, see [Sampling Traces](#sampling-traces).

The following example shows a LogQL query in Grafana Loki that returns the JSON log records of one trace. Replace `{service_name="sam"}` with the stream selector of your log pipeline:

```text
{service_name="sam"} | json | trace_id="01972c40d3c87c8ba6c73f8c1f0c8f63"
```

To open the trace in Grafana Tempo from a log record, add a derived field to the Loki data source in Grafana. For JSON output, set its regular expression to `"trace_id":"(\w+)"`, set its query to `${__value.raw}`, and link it to your Tempo data source.

## Health Endpoints

Two kinds of health endpoint serve different needs:

- **Entrypoint proxy `/health`** — the entrypoint's request-path listener (typically `:8800`) responds to `GET /health` with `200 OK` and a plain-text `ok` body, unconditionally, as long as the listener is up. Use this for cheap external liveness checks (load-balancer health probes, smoke tests).
- **Dedicated health server `/health` and `/ready`** — every workload runs an independent health server on its own port that returns a component-aware JSON envelope suitable for a liveness/readiness probe:

  ```bash
  curl -fsS http://localhost:8090/health
  ```

  ```json
  {"status":"healthy"}
  ```

  A failed check returns `{"status":"unhealthy","error":"component <name> unhealthy: <cause>"}` with status `503 Service Unavailable`. `GET /ready` returns a `ready` boolean alongside a `checks` map (runtime phase and event broker state) — for example `{"ready":true,"checks":{"phase":"running","broker":"connected"}}` — and returns `503` until the runtime reaches the running phase with a live event broker.

The `/health` envelope carries only those two values, but the Agent-Workflow Executor classifies its agents and workflows into three outcomes before it answers. It answers `200 OK` with `{"status":"healthy"}` when every instance is serving, or when none is configured. It answers `503` when no configured instance is serving at all, so a genuinely dead workload is still restarted. In between, when some instances stopped serving and at least one still serves, it answers `200 OK` with `{"status":"healthy"}` again. That third outcome is deliberate: it stops a single failed agent from crash-looping a pod that is still serving its other agents.

:::warning
`{"status":"healthy"}` from the Agent-Workflow Executor does not mean every agent is serving. One agent that never came up, or that stopped serving, leaves both the body and the HTTP status unchanged, so no liveness or readiness probe detects it. `/ready` does not help either: it reports the lifecycle phase and the event broker connection, never per-agent health.
:::

Three signals detect that case, and none of them is the probe:

- **The log.** Each instance that fails to come up writes an `ERROR` record with the message `instance failed to initialize; it will not serve` or `instance failed to start; it will not serve`, carrying `name` and `kind` fields. The `instances started` record carries `started`, `attempted`, and `configured` counts; `started` lower than `attempted` is always a failure, and `started` lower than `configured` means either a failure or a deliberately disabled instance.
- **The agent list.** An agent that never starts never publishes an agent card, so it never appears in `GET /api/v1/agentCards` on the entrypoint. An agent that stops serving later is removed from that list 2 to 3 minutes after its last heartbeat: the entry expires 120 seconds after the last heartbeat, and the check that removes it runs every 60 seconds. An agent that is in your configuration but absent from the list, on a workload still answering `200 OK`, is the case this callout describes.
- **The metrics.** `sam.component.count` carries one series per running agent, tagged `type=agent` and `name=<agent>`. An isolated agent drops its series, while `sam.instance.up` for that workload (tagged `component_type=AWE`) keeps reporting `1`. Alert on the missing `name` series rather than on the probe.

A split deployment gives each workload its own management port. The binary defaults are the Entrypoint Executor `:9090`, the Agent-Workflow Executor `:8090`, and the Secure Tool Runtime `:8090`. The Agent-Workflow Executor and Secure Tool Runtime share the same `:8090` default, so when you co-locate them give one an explicit `--health-addr` (or `management_server.port`) to avoid a bind collision. In single-process mode a single `:8090` health server speaks for every component. Point probes at the per-workload management port rather than the request-path listener — a `503` there names the component that is sick, which the request-path `ok` body never does.

## Shipping to Your Aggregator

Whatever metrics or log aggregator you run, the bridge is one of three patterns: Prometheus scrape, OTLP push (metrics, logs, traces, or any combination), or a stderr-capturing log driver.

### Prometheus Scrape

Enable `management_server.observability` (above) and point a scrape job at the workload's **management port** — the same port as its health probes (`:9090` for the Entrypoint Executor), not the request-path listener. Histograms appear under their full prefixed names — `sam_operation_duration_seconds`, `sam_entrypoint_duration_seconds`, and so on (the Prometheus exporter renames dots to underscores and appends the unit suffix).

```yaml
# prometheus.yaml
scrape_configs:
  - job_name: sam-entrypoint
    metrics_path: /metrics
    static_configs:
      - targets:
          - sam-entrypoint.example.internal:9090
```

### OTLP Push

The `management_server.exporters` key is a list that sits as a sibling to `observability` (not nested under it). Each entry defines one OTLP target and turns on `metrics`, `logs`, `traces`, or any combination. Log exporters work even when `observability.enabled: false`; the two surfaces are independent.

```yaml
# component runtime config
...
management_server:
  observability:
    enabled: true
    metric_prefix: sam

  exporters:
    - type: otlp
      endpoint: http://otel-collector.observability.svc:4318
      protocol: http
      compression: gzip
      metrics: true
      logs: true
      log_level: INFO
      timeout: 10
...
```

Per-entry schema:

| Field | Required | Default | Notes |
|---|---|---|---|
| `type` | yes | — | Only `otlp` is accepted today. |
| `endpoint` | yes | — | Auto-suffixed with `/v1/metrics`, `/v1/logs`, or `/v1/traces` (HTTP) when the path is missing. |
| `protocol` | yes | — | `http` or `grpc`. |
| `metrics` | no | `false` | Opt-in. |
| `logs` | no | `false` | Opt-in. Independent of `observability.enabled`. |
| `traces` | no | `false` | Opt-in. Sends trace spans when the `otel_tracing` feature flag is on. Experimental. Every exporter that sets `traces: true` receives every span, over HTTP or gRPC. For more information, see [Sending Traces to Multiple Backends](#sending-traces-to-multiple-backends). |
| `capture_content` | no | `false` | Attach prompts, completions, tool arguments and results, error messages, artifact filenames, and, in the default `user_id_mode`, the caller's user ID to spans. Must be the same on every exporter that sets `traces: true`. |
| `content_max_bytes` | no | `32768` | Per-value cap on captured content, including error messages. It applies only when `capture_content` is `true`. With the `otel_tracing` feature flag on, an invalid value on an exporter that sets `traces` stops startup. Must be the same on every exporter that sets `traces: true`. |
| `user_id_mode` | no | `raw` | `raw`, `hashed`, or `omit`. Selects how Agent Mesh sets the `user.id` and `langsmith.metadata.user_id` span attributes. For more information, see [Controlling the User ID](#controlling-the-user-id). Must be the same on every exporter that sets `traces: true`. |
| `user_id_salt` | when `user_id_mode` is `hashed` | none | Secret of at least 16 bytes that keys the user ID hash. Use `${VAR}` to keep it out of configuration files. Agent Mesh never logs it. When `user_id_mode` is `hashed`, it must be the same on every exporter that sets `traces: true`. |
| `sample_ratio` | no | `1` | Share of traces to export, from `0` (none) to `1` (all). Must be the same on every exporter that sets `traces: true`. Use the same value on every Agent Mesh process that exports spans. For more information, see [Sampling Traces](#sampling-traces). |
| `langsmith_attributes` | no | `auto` | One of `auto`, `true`, or `false`. Selects whether spans carry the `langsmith.span.kind` and `langsmith.metadata.*` attributes. The `auto` value turns them on when the OTLP endpoint of a trace exporter is on a LangSmith host. Must be the same on every exporter that sets `traces: true`. For more information, see [Controlling LangSmith Attributes](#controlling-langsmith-attributes). |
| `log_level` | no | `INFO` | One of `DEBUG`, `INFO`, `WARNING`, `ERROR`, `CRITICAL`. Per-exporter. |
| `headers` | no | none | Map of string → string. Use `${VAR}` for secrets. |
| `timeout` | no | `10` | Seconds. |
| `compression` | no | `none` | `none` or `gzip`. The YAML parser accepts `deflate` but both the HTTP and gRPC OTLP exporters reject it — `deflate` falls back to `none` with a warning. Use `gzip` when you want compression. |
| `insecure` | no | `false` | gRPC only. When `true`, the exporter sends plaintext to an `http://` or bare `host:port` endpoint. An `https://` endpoint always uses TLS. Mutually exclusive with `certificate_file`. |
| `certificate_file` | no | unset | Certificate authority (CA) bundle in privacy enhanced mail (PEM) format that verifies the OTLP endpoint's certificate, for `protocol: http` with an `https://` endpoint and for `protocol: grpc` over TLS. |

Metrics export on a 60-second cadence; logs batch through the standard OTel SDK log processor. When the endpoint host matches `datadoghq.com` or `datadoghq.eu`, the exporter automatically switches counters and histograms to delta temporality (matching Datadog's cloud-intake contract). You can add multiple entries, and each entry can send to a different backend or filter to a different level. For more information about how `insecure`, `certificate_file`, and the scheme of the endpoint URL determine whether an exporter uses TLS, see [Outbound: OTLP Exporters](./tls.md#outbound-otlp-exporters) in Configuring TLS.

### Datadog

```yaml
# component runtime config
...
management_server:
  observability:
    enabled: true

  exporters:
    - type: otlp
      endpoint: https://api.datadoghq.com
      protocol: http
      headers:
        DD-API-KEY: ${DD_API_KEY}
      metrics: true
      logs: false
      compression: gzip
...
```

Set `log.format: json` on every component so the Datadog Agent's log collector parses structured records and the `traceID` field becomes queryable as `@traceID`. The OTLP exporter handles metrics; logs typically flow via the Datadog Agent reading container stdout/stderr (no second OTLP entry needed).

### Bare Stderr-Shipping

If you do not run an OTel collector and your aggregator only ingests JSON logs, set `log.format: json` on every component and let your platform's log collector (Fluent Bit, Vector, or journald) read stdout/stderr. You lose the metrics pipeline but keep the full `traceID`-correlated operational log stream.

## What Next?

You have logs flowing, metrics scraped, and `traceID` queries answering "what happened to this task?". When those signals flag a failure, the per-scenario playbook for event broker, agent, persistence, and tool-execution failures is in [Troubleshooting a Running Deployment](./scenario-troubleshooting.md).