---
published: true
title: Configuring Tools
description: Built-in tools, MCP servers, OpenAPI services, and remote tools (Python and Go via samtoolsdk) — what they are, where they run, and how to declare them on an agent.
sidebar_position: 630
type: reference
tags: [product:agent-mesh]
---

# Configuring Tools

A tool is a discrete capability that an agent can call. Tools are the unit through which an agent reaches data, side effects, and external systems. Every agent in Solace Agent Mesh is a thin large language model (LLM) loop plus a list of tools; everything interesting an agent does, it does by calling one.

Tools come in four wire-level kinds, declared on the agent's `tools:` list under the `tool_type` field. The four kinds correspond to four ways a tool can be implemented:

| `tool_type`     | What it is                                      | Where it runs |
| --------------- | ----------------------------------------------- | ------------- |
| `builtin`       | A capability built into the runtime, or a remote tool dispatched to the Secure Tool Runtime | Agent-Workflow Executor (in-process) or Secure Tool Runtime |
| `builtin-group` | A named group of built-in tools enabled as one declaration | Agent-Workflow Executor (in-process) |
| `mcp`           | A tool served by an external Model Context Protocol (MCP) server | MCP server, contacted from the Agent-Workflow Executor |
| `openapi`       | A tool generated from an OpenAPI specification | Agent-Workflow Executor issues HTTP calls |

Note that `builtin` is a dispatch mechanism, not a guarantee the tool ships with the runtime. Custom remote tools you author in Python or Go also declare `tool_type: builtin` — the runtime decides in-process versus Secure Tool Runtime by whether the `tool_name` is in the in-process registry. See [Remote Tools: Python](#remote-tools-python).

This page covers all four. The configuration-or-code choice (declare a tool in YAML, or write it in Go) applies to the `builtin` row, and tools are the one artifact type where that code path exists on the customer surface. For the framing, see [Extending Agent Mesh: Configuration or Code](../concepts/configured-vs-built.md).

:::note
This page describes the `tools:` list in the agent configuration files that the Agent-Workflow Executor reads. If you define the agent as declarative config (`kind: agent` with a `spec:` block) and apply it with `sam config apply`, do not add a `tools:` list. The `agent` kind has no `tools:` field and takes a `toolsets:` list of toolset IDs instead, and the Platform service expands each toolset into the `tools:` entries this page describes when it deploys the agent. For the `toolsets:` field, see [Creating Agents with the CLI](./agents/cli.md). For what a toolset is, see [Toolsets](../concepts/toolsets.md).
:::

## Where Each Tool Runs

The Agent-Workflow Executor holds the agent's LLM loop. Tools that run there run in-process: when the LLM calls one, the agent invokes a Go function directly and the result comes back without leaving the process. The trade-off is that in-process code has full access to the agent's memory and is not sandboxed.

The Secure Tool Runtime is a separate workload that runs alongside the Agent-Workflow Executor to execute tool work that is unsafe to run in-process. Tools routed there communicate over the event broker: the Agent-Workflow Executor publishes an invocation message, a Secure Tool Runtime worker picks it up, executes the tool in isolation, and returns the result over the event broker. The trade-off is the event broker hop, the sandbox cost, and the language boundary. The benefit is process isolation, language flexibility (Python or Go), and resource caps.

The split is not negotiable per agent. It is determined by the tool kind. Built-in tools shipped inside the runtime always run in-process. Remote tools (Python scripts and Go binaries built with `pkg/samtoolsdk`) always run in the Secure Tool Runtime. MCP tools always run in their external MCP server, with the agent acting as the MCP client. OpenAPI tools always run in-process as HTTP clients calling the target service.

## Tool Scopes and Authorization

Built-in tools require no scopes: access to the agent (`agent:<name>:invoke`) implies access to every tool configured on it, so role setup never enumerates per-tool grants. This includes `schedule_task`: the scheduled invocation re-authorizes against the creator's invoke scopes when it fires. The deliberate exceptions are `notify_user` (`notify:*:send`) and the Datadog tools `datadog_query_logs`, `datadog_get_errors`, and `correlate_task_with_logs` (`tool:datadog_logs:invoke`). These capabilities have externalized side effects or use server-side credentials, so they stay individually grantable.

Custom tools (Secure Tool Runtime packages, MCP, OpenAPI, connectors) can declare a list of role-based access control (RBAC) scopes the caller must hold before the tool is invokable. For a tool declared directly on the agent's `tools:` list, name the scopes on the tool entry:

```yaml
tools:
  - tool_type: mcp
    tool_name: query_database
    required_scopes:
      - "connector:database:invoke"
```

Tools that come from an uploaded toolset or a connector are different. The Platform service expands them onto the agent's `tools:` list at deploy time, so there is no entry for you to edit. Gate toolset tools on the toolset's configuration instead. For more information, see [Restricting Who Can Run a Tool](./toolsets.md#restricting-who-can-run-a-tool).

Scope strings follow the standard `<category>:<resource>:<verb>` grammar — see [RBAC Reference](../reference/rbac-reference.md).

When a user message reaches the agent, the agent compares the user's scopes (resolved from the JSON Web Token (JWT) minted by the entrypoint) against each tool's `required_scopes` before exposing the tool to the LLM and again before dispatching the call. A tool with no `required_scopes` is callable by any authenticated user.

## Embed Resolution in Tool Arguments

Tool arguments are not opaque to the runtime. They pass through an embed-resolution pass before the tool sees them. An embed is a `«type:params»` token that gets substituted with content drawn from elsewhere. The most common embed types reference artifacts:

```text
«artifact_content:report.md»          # full text content of an artifact
«artifact_meta:report.md»             # metadata only (size, version, type)
«artifact_content:report.md >>> apply_to_template:summary.liquid»
                                       # pipe the artifact through a Liquid template
```

By default, the runtime resolves embed tokens in every tool argument before calling the tool. A tool can prevent this for specific arguments by declaring them as raw-string parameters via `RawStringArgs()`. SQL queries, regex patterns, and similar content that must arrive at the tool unchanged are common examples. The runtime skips embed resolution for any argument on that list.

The resolver enforces a recursion-depth cap and ignores unknown embed types (they pass through verbatim), so the syntax is safe to use in user-facing strings without worrying about reflection or remote fetches. The runtime also supports inline Liquid templates between triple-guillemet markers (`«««template_liquid: ... »»»`) when the tool's argument value needs more than a single artifact substitution.

## Built-In Tools

Built-in tools are Go implementations shipped inside the runtime, listed in the agent's tool list with `tool_type: builtin` and a `tool_name:` identifying which built-in to expose.

The built-ins span several families covering artifact management, data analysis, web requests, handling of images and audio, time, file conversion, human-in-the-loop interaction, and research. For the complete list with parameters, returns, and per-tool behavior, see [Built-In Tools](../reference/built-in-tools.md).

To enable one built-in, list it by name:

```yaml
# configs/agents/research_agent.yaml
...
agents:
  - name: research_agent
    model: anthropic/claude-sonnet-4-5
    tools:
      - tool_type: builtin
        tool_name: web_request
      - tool_type: builtin
        tool_name: get_current_time
      - tool_type: builtin
        tool_name: ask_user_question
...
```

### Built-In Groups

When several built-ins are commonly enabled together, the runtime exposes a named group. A `builtin-group` entry enables every tool in the group with one declaration. The shipped groups cover artifact management, data analysis, image, web, research, time, file conversion, document conversion, diagram generation, media (FFmpeg / ImageMagick), code execution, and human-in-the-loop interaction. For each group's slug and members, see [Built-In Tools](../reference/built-in-tools.md).

```yaml
# configs/agents/file_agent.yaml
...
agents:
  - name: file_agent
    tools:
      - tool_type: builtin-group
        group_name: artifact_management
      - tool_type: builtin-group
        group_name: data_analysis
...
```

Agent Mesh adds the built-in `artifact_management` and `data_analysis` tool groups to every agent, so the agent can read the files that its tools save and the files that users upload. To exclude a group from an agent, set `auto_inject_artifact_tools` (for `artifact_management`) or `auto_inject_data_analysis_tools` (for `data_analysis`) to `false` in the agent configuration. An agent that saves files, reads files, or creates charts from files requires the `artifact_management` group, so if you set `auto_inject_artifact_tools` to `false`, list the group in the agent's `tools`.

## MCP Tools

MCP tools are served by an external MCP server. The agent's configuration declares the toolset (the connection parameters, the auth scheme, and which tools to expose) and the runtime takes care of negotiating with the server, listing tools, and routing calls.

### Connection Transports

MCP supports three transports, selected by `connection_params.type`:

- `stdio`: spawn the MCP server as a subprocess and speak over its stdin/stdout. Used when the server is a local binary.
- `sse`: connect to a remote MCP server over Server-Sent Events.
- `streamable-http`: connect to a remote MCP server using the streamable-HTTP transport (the modern remote transport).

A minimal stdio entry:

```yaml
# configs/agents/filesystem_agent.yaml
...
tools:
  - tool_type: mcp
    connection_params:
      type: stdio
      command: "/usr/local/bin/mcp-filesystem-server"
      args: ["--root", "/srv/data"]
    tool_name_prefix: "fs"
...
```

A remote MCP server with bearer-token auth and TLS verification:

```yaml
- tool_type: mcp
  connection_params:
    type: streamable-http
    url: "https://mcp.example.com/v1"
    ssl_config:
      verify: true
      ca_bundle: "/etc/ssl/example-ca.pem"
  auth:
    type: bearer
    credential:
      token: "${MCP_BEARER_TOKEN}"
  allow_list:
    - "get_record"
    - "search_records"
  tool_name_prefix: "records"
```

A remote MCP server with OAuth2 (authorization code, per-user tokens):

```yaml
- tool_type: mcp
  connection_params:
    type: streamable-http
    url: "https://mcp.example.com/v1"
  auth:
    type: oauth2
    credential:
      client_id: "${MCP_OAUTH_CLIENT_ID}"
      client_secret: "${MCP_OAUTH_CLIENT_SECRET}"
    scheme:
      authorization_url: "https://idp.example.com/oauth2/authorize"
      token_url: "https://idp.example.com/oauth2/token"
      scopes: ["mcp:read", "mcp:write"]
  tool_name_prefix: "ex"
```

### Auth Options

`auth.type` accepts:

- `none` (or omit `auth:` entirely): no auth header.
- `bearer`: static `Authorization: Bearer <token>` from `credential.token`.
- `basic`: HTTP Basic from `credential.username` and `credential.password`.
- `headers`: arbitrary static headers from a `headers:` map. This is also how API-key-in-header auth is supplied. Declare the key under `connection_params.headers` rather than expecting a dedicated `apikey` auth type.
- `oauth2`: OAuth2 with per-user tokens. Credentials live under `credential:` (`client_id`, `client_secret`); the endpoints and scopes live under `scheme:` (`authorization_url`, `token_url`, `scopes`). MCP supports the authorization-code flow only — declare both `authorization_url` and `token_url`.

For more information about authenticating to MCP servers that AWS hosts, see [AWS Signature Version 4](#aws-signature-version-4).

For mutual TLS, set `ssl_config.client_cert` and `ssl_config.client_key` together. Setting only one is a parse-time error.

A static API key in a header:

```yaml
- tool_type: mcp
  connection_params:
    type: streamable-http
    url: "https://mcp.example.com/v1"
    headers:
      X-API-Key: "${MCP_API_KEY}"
```

### AWS Signature Version 4

Some MCP servers that Amazon Web Services (AWS) hosts, such as AWS Context, accept requests signed with AWS Signature Version 4 (SigV4). To sign every request, set `type: aws_sigv4` under `connection_params.auth`, set `service` to the signing name of the AWS service, and set `region` to its AWS Region. Unlike the other auth schemes on this page, `aws_sigv4` goes under `connection_params`; Agent Mesh rejects it in the top-level `auth` block. To connect an agent to AWS Context without writing this YAML, assign it an AWS Context connector, which can also let each user sign in with AWS instead of signing with one shared identity. Most AWS Context tools also take an agent context ID. With a `tool_type: mcp` entry, the LLM must supply that ID on each call; the connector sends it for you. For more information, see [AWS Context Connectors (Experimental)](./connectors/mcp/aws-context.md).

The following example connects an agent to AWS Context in the `us-east-1` Region:

```yaml
# agent tools
- tool_type: mcp
  connection_params:
    type: streamable-http
    url: "https://context-mcp.us-east-1.api.aws/mcp"
    auth:
      type: aws_sigv4
      service: context-mcp
      region: us-east-1
  allow_list:
    - "context___SearchAgentContext"
    - "context___TraverseAgentContext"
    - "context___AgenticRetrieve"
```

AWS Context is also available in `us-west-2` and `eu-west-1`. To use another Region, change it in both `url` and `region`.

By default, the agent signs with the workload identity of the environment it runs in: IAM Roles for Service Accounts (IRSA) when present, otherwise Amazon EKS Pod Identity, otherwise the Amazon EC2 instance profile. The agent doesn't use an Amazon ECS task role. On Amazon ECS, set an access key, optionally with `role_arn`. The agent doesn't sign with the `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` environment variables, because a deployment often sets them for object storage. The agent also ignores the shared AWS credentials file and named profiles. On a host that has none of these identities, such as a laptop or an on-premises server, set a static access key. To change which credentials the agent signs with, set these optional keys under `connection_params.auth`:

- `aws_access_key_id` and `aws_secret_access_key` — The agent signs with this long-term access key instead of the workload identity. Agent Mesh doesn't support temporary keys that need a session token. Set both keys or neither, and supply the values through environment-variable placeholders such as `"${AWS_CONTEXT_ACCESS_KEY_ID}"`.
- `role_arn` — The agent uses its base credentials (the static access key, or the workload identity) to assume this AWS Identity and Access Management (IAM) role, and signs with the role's temporary credentials. The agent renews the role credentials five minutes before they expire.
- `external_id` — The agent sends this external ID when it assumes the role, as the role's trust policy requires. Set it only together with `role_arn`.
- `session_name` — AWS CloudTrail records this name for the assumed-role session. Set it only together with `role_arn`. The default is `solace-agent-mesh-mcp`.

Grant the IAM identity that signs the requests permission for the action behind each tool that the agent calls. For example, the `context___SearchAgentContext` tool requires the `context:SearchAgentContext` action. Agent Mesh also rejects an `aws_sigv4` configuration that has any top-level `auth` block, or an `Authorization` entry in `connection_params.headers`, because SigV4 sets the `Authorization` header itself.

### Filtering and Naming

The toolset can ship dozens of tools. To narrow what the agent sees:

- `allow_list: [tool_name, ...]`: expose only these.
- `deny_list: [tool_name, ...]`: expose everything except these.
- `tool_name: <single>`: expose exactly one tool.
- `tool_name_prefix: <prefix>`: prepend a prefix to every exposed tool's name.

`allow_list`, `deny_list`, and `tool_name` are mutually exclusive. Combining any two is a parse-time error. `tool_name_prefix` composes freely with the other three.

LLM providers restrict tool names to `[a-zA-Z0-9_-]`, so the runtime sanitizes the prefix-plus-name before exposure. The prefix is what tells the LLM and the human reading the agent's call log which MCP toolset a tool came from.

You can declare more than one `tool_type: mcp` entry for the same MCP server, each with its own `tool_name`, `allow_list`, `deny_list`, and `tool_name_prefix`. Separate entries let you expose different subsets of one server under different prefixes. Entries for the same server share one connection when their connection settings match: the transport, URL, command, arguments, environment, headers, `sse_read_timeout`, `max_response_bytes`, `terminate_on_close`, `ssl_config`, the `auth` block, `connection_params.auth`, and whether the tool list comes from a manifest. An entry whose settings differ opens its own connection.

```yaml
# agent tools
tools:
  - tool_type: mcp
    connection_params:
      type: streamable-http
      url: "https://mcp.example.com/v1"
    allow_list:
      - "get_record"
      - "search_records"
    tool_name_prefix: "read"
  - tool_type: mcp
    connection_params:
      type: streamable-http
      url: "https://mcp.example.com/v1"
    tool_name: "delete_record"
    tool_name_prefix: "admin"
```

:::warning
Entries for the same server that set the same `auth` type share one stored credential unless each sets its own `credential_key`. If such an entry's `auth` block differs from an earlier one, Agent Mesh doesn't register that entry's tools, shows its registration as failed, and writes a message to the agent log that names the differing settings but never their values. To avoid this failure, set a distinct `credential_key` on each entry.
:::

If the filter on an entry matches none of the server's tools, the agent log records a warning that lists the server's tool names. Use that list to correct the `allow_list`, `deny_list`, or `tool_name` value.

### MCP Hardening

Consider these points before deploying MCP tools in production:

- Prefer `ca_bundle` to disabling verification. Setting `ssl_config.verify: false` is permitted for development but is not appropriate for production traffic.
- Use `allow_list` to limit attack surface. An MCP server's tool descriptions are attacker-controlled text from the agent's perspective. Prompt injection through a malicious tool description is a real consideration on third-party servers.
- Per-user OAuth tokens are scoped by `(agent, user, credential_key)`. Set `credential_key` explicitly when two MCP servers on the same agent might otherwise share storage.

## OpenAPI Tools

OpenAPI tools turn an OpenAPI specification into a set of tools the agent can call. Each operation in the spec becomes a tool; the tool name comes from the spec's `operationId`. The runtime issues HTTP calls directly. There is no separate process; the tool runs in-process.

A minimal example:

```yaml
# configs/agents/petstore_agent.yaml
...
tools:
  - tool_type: openapi
    specification_url: "https://petstore3.swagger.io/api/v3/openapi.json"
    base_url: "https://petstore3.swagger.io/api/v3"
    auth:
      type: apikey
      name: "X-API-Key"
      value: "${PETSTORE_API_KEY}"
      in: "header"
    allow_list:
      - "getPetById"
      - "findPetsByStatus"
...
```

### Spec Sources

Provide exactly one of:

- `specification_url: <url>`: fetch the spec at startup.
- `specification_file: <path>`: read a local file.
- `specification: <inline yaml or json>`: inline the spec into the agent config.

`specification_format: json|yaml` is an optional hint for inline specs when the format cannot be inferred.

### Auth Options

`auth.type` accepts `none`, `bearer`, `apikey`, `basic`, `oauth2`, and `serviceaccount`. The OAuth2 variants:

- `oauth2` with `authorization_url` set: authorization-code flow with per-user tokens that refresh on expiry. Used when each user authenticates against the API in their own right.
- `oauth2` with only `token_url` set: client-credentials flow with one shared token per agent. Used for machine-to-machine APIs.
- `serviceaccount`: Google Service Account flow. The `service_account_json` field carries the raw JSON of a service account key, which the runtime exchanges for a bearer token via a signed JWT.

Set `use_pkce: true` to opt the authorization-code flow into Proof Key for Code Exchange (PKCE) when the identity provider (IdP) requires it. For an OpenAPI tool that you configure in YAML, the default is off. OpenAPI connectors send PKCE by default, and you can disable it for each connector. For more information, see [OAuth2/OIDC Authentication](./connectors/openapi/index.md#oauth2oidc-authentication).

Set `disable_consent_prompt: true` to stop the runtime from adding `prompt=consent` to the authorization URL. Use it for Microsoft Entra ID, which otherwise asks each user for their own consent even when an administrator has already granted it. Leave it unset for Google. For more information about Entra setup, see [Secure User-Delegated Tool Access](../administering/secure-user-delegated-access.md).

### Response Size and Filtering

The runtime limits the HTTP response body to 10 MiB by default, so a misbehaving API cannot exhaust agent memory. When a successful response exceeds the limit, the tool returns an error and the agent receives none of the body, rather than a shortened version of it. When the response also carries an HTTP error status, the runtime reports that status instead, together with as much of the body as the limit allowed, because the status is the more useful diagnosis. In both cases the runtime logs a warning naming the limit.

Set `max_response_size: <bytes>` to raise or lower the limit for one toolset. The value is a whole number of bytes, greater than zero and no larger than 50 MiB, because the runtime holds the body in memory while it reads it. Leave the key out, or set it to an empty value, to take the default. No value switches the limit off.

Any other value is a configuration error. The toolset fails to load and the runtime logs the failure, but the agent still starts, without the tools that toolset would have provided. Registration is deliberately resilient per toolset, so one bad entry does not stop the rest.

:::warning
Check this setting when you upgrade. Earlier releases parsed `max_response_size` and then ignored it, so values that are now errors used to load and run at the 10 MiB default: `0`, anything above 50 MiB, a size with units such as `10MB`, and non-numeric values. A configuration carrying one of those loses that toolset's tools after the upgrade, and the agent reports no failure of its own, so the symptom is a tool the model can no longer call.
:::

`allow_list` and `deny_list` work the same as MCP. Entries are `operationId` values from the spec.

## Remote Tools: Python

A remote tool is a tool authored in Python or Go that runs inside the Secure Tool Runtime rather than in-process. Remote tools appear on the agent's `tools:` list as `tool_type: builtin` with a `tool_name:` that matches an entry in the tool manifest. The runtime's dispatcher routes there when the name isn't in the in-process built-in registry.

Python tools use the [`sam-tool-sdk`](https://pypi.org/project/sam-tool-sdk/) package, which provides the base classes and the CLI runner. Two patterns cover the common cases.

### A Simple Function-Style Tool

For a single tool exposed by one binary, define a function, annotate its parameters with types, and wrap it with `tool_cli`:

```python
# tools/weather/weather.py
from sam_tool_sdk import SandboxToolContextFacade, ToolResult, tool_cli


def get_forecast(city: str, ctx: SandboxToolContextFacade) -> ToolResult:
    """Return the current forecast for a city.

    Args:
        city: City to look up the forecast for.
    """
    ctx.send_status(f"looking up forecast for {city}")
    return ToolResult.ok(f"Forecast for {city}", data={"forecast": f"Sunny in {city}, 22 C."})


cli = tool_cli(get_forecast)


if __name__ == "__main__":
    cli()
```

The software development kit (SDK) reflects the function's type annotations into the JSON Schema the LLM sees. The docstring's first line becomes the tool's description and is **required** — the SDK rejects a tool with no docstring, because strict model providers such as Amazon Bedrock refuse a tool advertised with an empty description. The `Args:` section of the docstring supplies human-readable descriptions for each parameter. Annotating one parameter as `SandboxToolContextFacade` gives the handler access to `send_status`, `load_artifact`, and `call_llm`; the SDK injects the context at runtime and excludes it from the schema.

### A Multi-Tool Provider

When several related tools share configuration, helpers, or state, expose them from one executable using `DynamicToolProvider`. Subclass the provider, override the abstract `create_tools()` method, and register each tool after the class body with `@<Provider>.register_tool`:

```python
# tools/weather/weather_tools.py
from sam_tool_sdk import DynamicToolProvider, ToolResult, provider_cli


class WeatherTools(DynamicToolProvider):
    """A provider that exposes related weather tools."""

    def create_tools(self, tool_config=None):
        return []


@WeatherTools.register_tool
async def get_forecast(self, city: str) -> dict:
    """Return the current forecast for a city.

    Args:
        city: City to look up the forecast for.
    """
    return ToolResult.ok(
        message=f"Forecast for {city}",
        data={"forecast": f"Sunny in {city}, 22 C."},
    ).model_dump()


@WeatherTools.register_tool
async def get_alerts(self, region: str) -> dict:
    """Return active weather alerts for a region.

    Args:
        region: Region code to check for alerts.
    """
    return ToolResult.ok(
        message=f"Alerts for {region}",
        data={"alerts": []},
    ).model_dump()


cli = provider_cli(WeatherTools)


if __name__ == "__main__":
    cli()
```

The decorator must be applied after the class body, because the class name has to be bound before its classmethod can decorate the function. The `create_tools()` override is required because it is an `@abstractmethod` on the base provider class; return an empty list when all tools are declared via the decorator. `provider_cli(WeatherTools)` (the class itself, no parentheses) routes each invocation to the right tool based on the `tool_name` in the runner_args file.

### Manifest Entry

Each Python tool requires an entry in the tool manifest:

```yaml
# tools/weather/manifest.yaml
version: 1
tools:
  get_forecast:
    executable: weather
    tool_dir: weather
    timeout_seconds: 30
```

The Secure Tool Runtime probes `<tool_dir>/<executable>` first and `<tool_dir>/python/bin/<executable>` second. The convention is to `pip install --target python/` so the entry-point lands in `python/bin/`.

### Operator-Supplied Tool Configuration

A tool can take operator-supplied configuration through `tool_config:` on the agent's entry:

```yaml
# configs/agents/greeter_agent.yaml
tools:
  - tool_type: builtin
    tool_name: get_greeting
    tool_config:
      greeting_prefix: "Bonjour"
```

The runtime delivers `tool_config` to the tool process as part of the invocation envelope. The Python tool reads it from `self.tool_config`. This is how you wire credentials, endpoint URLs, and per-deployment behavior into a remote tool without rebuilding it.

## Remote Tools: Packaged SQL Tool

The runtime ships a remote tool that connects an agent to a persistent SQL database: Postgres, MySQL, SQLite (on-disk file), MS SQL Server, or Oracle. The binary ships with the Secure Tool Runtime image, which loads it from the configured toolsets directory. Use this tool when the agent needs to query a real database the operator runs. Use the in-process `query_data_with_sql` built-in (listed under [Built-In Tools](#built-in-tools)) when the agent queries a small in-memory copy assembled from artifacts within the conversation.

The tool is a remote tool but operators do not author it. They wire it into an agent by name and supply a connection string.

### Wiring

A single agent can attach multiple copies of the tool, one per database, by giving each a distinct outer `tool_name:`. The dispatcher routes by `_str_binary:` inside `tool_config`, so all copies share the same underlying binary while exposing different names and schemas to the LLM.

```yaml
# configs/agents/analytics_agent.yaml
...
tools:
  - tool_type: builtin
    tool_name: query_orders_db
    tool_config:
      _str_binary: execute_sql_query
      tool_name: query_orders_db
      tool_description: "Query the orders database. Tables: customers, products, orders."
      connection_string: "${ORDERS_DB_URL}"
      auto_detect_schema: true
...
```

The outer `tool_name:` is what appears on the agent's tool list. The inner `tool_config.tool_name` is echoed back to the runtime so the schema-discovery pass can override the tool's LLM-facing name and description; keep the two values identical.

### `tool_config` Keys

| Key | Type | Default | Required | Description |
|---|---|---|---|---|
| `_str_binary` | string | — | yes | Names the Secure Tool Runtime binary to dispatch this entry to. Always `execute_sql_query` for this tool. |
| `tool_name` | string | — | yes | The LLM-facing tool name. Match the outer `tool_name:` on the agent's entry. |
| `tool_description` | string | — | no | Prose the LLM reads when deciding whether to call the tool. Best practice: list the tables and what the database is for. |
| `connection_string` | string | — | yes | The database URL. Treated as a secret. Supply via `${ENV_VAR}` rather than embedding credentials in the file. |
| `auto_detect_schema` | bool | `true` | no | When true, the runtime opens the database at startup, samples each table, and appends the schema YAML to `tool_description` so the LLM sees the column layout. |
| `schema_summary_override` | string | — | no | Hand-written schema summary used in place of introspection. Only consulted when `auto_detect_schema: false`. |
| `max_enum_cardinality` | int | `100` | no | Columns with at most this many distinct values appear as enums in the schema description. |
| `schema_sample_size` | int | `100` | no | Number of rows sampled per table during schema introspection. |

The `connection_string` URL scheme decides the database driver. The five schemes the runtime accepts:

- `postgres://user:pass@host:port/dbname` (or `postgresql://...`).
- `mysql://user:pass@host:port/dbname`.
- `sqlite:////absolute/path/to/file.db`: note the four slashes (three for the URL scheme, one for the absolute path). Use `sqlite:///:memory:` for an ephemeral in-process database.
- `sqlserver://user:pass@host:port?database=dbname` (or `mssql://...`).
- `oracle://user:pass@host:port/service_name`.

SQLAlchemy-style driver suffixes (`postgresql+psycopg2://`, `mysql+pymysql://`) are accepted and the `+driver` portion is ignored. This makes Agent Mesh YAML drop-in compatible with connection strings copied from Python codebases.

### Schema Introspection

When `auto_detect_schema: true`, the runtime opens the database during agent startup, samples each table up to `schema_sample_size` rows, and appends a YAML schema description to the `tool_description` the LLM sees. The description includes column names, types, foreign-key relations, and enum-like columns. With introspection off (or when the database is unreachable at startup) the LLM has to guess at column names. If the database is reachable but you do not want startup-time queries, set `auto_detect_schema: false` and supply a hand-written `schema_summary_override`.

A connection failure at startup does not block the agent. The runtime registers the tool with a warning prefix in its description so the LLM reads the database as currently unreachable. The next invocation retries the connection.

## Remote Tools: Go via `samtoolsdk`

Go remote tools are single-binary tools built against `samtoolsdk`. You do not install the SDK yourself: `sam toolset init <name> --lang go` scaffolds the toolset directory with a sample `main.go`, a `go.mod`, a `manifest.yaml`, and the SDK vendored under `_sdk/samtoolsdk/`. The Secure Tool Runtime dispatches Go tools the same way it dispatches Python tools; the difference is that the executable is a compiled Go binary and the parameter type is a Go struct rather than a JSON Schema.

A complete Go tool:

```go
// main.go
package main

import (
    "context"

    sdk "github.com/SolaceDev/solace-agent-mesh-go/pkg/samtoolsdk"
)

type GreetParams struct {
    Name        string  `json:"name" desc:"The person to greet"`
    Punctuation *string `json:"punctuation" desc:"Trailing punctuation (optional)"`
}

func greet(ctx context.Context, p GreetParams, tc *sdk.ToolContext) (*sdk.Result, error) {
    tc.SendStatus("Greeting " + p.Name + "...")
    punctuation := "!"
    if p.Punctuation != nil {
        punctuation = *p.Punctuation
    }
    return sdk.OK("Hello, " + p.Name + punctuation), nil
}

func main() {
    sdk.Run(sdk.NewTool("greet", "Greet a person.", greet))
}
```

The `NewTool` call binds the tool name, the human-readable description, and the handler. The handler receives a context, a typed parameter struct, and a `*sdk.ToolContext` for status updates, artifact I/O, and LLM callbacks. Parameters are required by default. To make one optional, use a pointer type and check it for `nil`. The handler returns a `*sdk.Result` produced by `sdk.OK(...)`, `sdk.Error(...)`, `sdk.Partial(...)`, `sdk.Pending(...)`, or `sdk.AuthRequired(...)`.

### Schema Discovery

The Secure Tool Runtime runs each Go tool binary with the `--schema` flag at startup. The binary emits the tool's JSON Schema, including the parameter types derived from the Go struct's `json:` tags and `desc:` field annotations. It caches the result and publishes it to the Agent-Workflow Executor as part of the per-tool init message, so the agent sees the same schema the binary advertises. Use `schema_refresh_seconds:` on the manifest entry to override the default refresh interval (after rebuilding a tool, for example).

### Manifest Entry

```yaml
# manifest.yaml
version: 1
tools:
  greet:
    executable: greet
    tool_dir: greet
    timeout_seconds: 10
```

Drop the compiled binary at `<tool_dir>/<executable>` and the Secure Tool Runtime picks it up.

### Dual-Target Builds

The host runs the Secure Tool Runtime in one of three modes: `direct` (the binary runs natively, no isolation), `bwrap` (the binary runs natively inside Linux user namespaces with `prlimit` resource caps), or `prlimit-only` (resource caps but no namespacing). The `bwrap` and `prlimit-only` modes still target the host architecture; deploying a Go tool to a Linux-based Kubernetes cluster from a macOS workstation needs a Linux binary regardless.

For a tool you run on the local Secure Tool Runtime, a plain `go build` to the tool directory is enough. It picks the binary up at the path the manifest declares.

For a tool you ship to a deployed Secure Tool Runtime (the Platform service), use `sam config apply` and let the CLI cross-compile for the target. It queries the Platform service for the deployed architecture and produces a matching binary automatically. Set `SAM_TOOL_TARGET_OS` and `SAM_TOOL_TARGET_ARCH` to override the target when the platform is unreachable. A fleet running mixed architectures fails fast at apply time rather than picking one silently.

### Tool Options

`samtoolsdk` provides several `WithX` options to enrich a tool declaration:

```go
sdk.NewTool("upload",
    "Upload a file to the configured bucket.",
    handler,
    sdk.WithTimeout(60),
    sdk.WithInstructions("Use only when the user explicitly asks to upload."),
    sdk.WithConfigSchema(sdk.ConfigSchemaField{
        Key:      "bucket_name",
        Type:     "string",
        Required: true,
    }),
)
```

- `WithTimeout(n)`: per-tool timeout in seconds.
- `WithInstructions(s)`: long-form LLM guidance attached to the tool.
- `WithConfigSchema(...)`: declare the shape of operator-supplied `tool_config:` so the platform UI can render a form for it.
- `WithAuth(...)`: declare an auth requirement (OAuth flow) the runtime drives before invoking the tool. See [Delegated OAuth in a Custom Tool](#delegated-oauth-in-a-custom-tool).

### Delegated OAuth in a Custom Tool

`WithAuth` takes an `AuthSchemaConfig` that declares the protocol shape of the remote system's OAuth: the auth type (`oauth2`, `basic`, or `bearer`), the authorization URL, the token URL, the scopes, and the token endpoint authentication method. It does not carry a client ID or secret, because those differ per deployment.

```go
sdk.NewTool("query_dataset",
    "Run a query against a Power BI dataset as the signed-in user.",
    handler,
    sdk.WithAuth(sdk.AuthSchemaConfig{
        Type: "oauth2",
        Scheme: &sdk.AuthSchemaOAuth{
            AuthorizationURL:        "https://login.microsoftonline.com/<tenant-id>/oauth2/v2.0/authorize",
            TokenURL:                "https://login.microsoftonline.com/<tenant-id>/oauth2/v2.0/token",
            Scopes:                  []string{"https://analysis.windows.net/powerbi/api/Dataset.Read.All", "offline_access"},
            TokenEndpointAuthMethod: "client_secret_post",
        },
    }),
)
```

Inside the handler, call `tc.GetAuthToken()` for the signed-in user's access token, or send `tc.AuthorizationHeader()` as the `Authorization` header of the outgoing request. When the token is empty, return `sdk.AuthRequired(...)` so the runtime starts the authorization prompt.

A Python tool class declares the same shape by returning a dictionary from its `auth_config` property. In the tool, `ctx.get_auth_token()` returns the token, and `ToolResult.auth_required()` triggers the prompt when it is empty.

The deployer supplies the client ID and, for confidential clients such as Microsoft Entra ID, the client secret in the toolset's `auth` configuration. For that setup, see [Secure User-Delegated Tool Access](../administering/secure-user-delegated-access.md).

## Choosing the Model for a Remote Tool

A Python or Go remote tool can call a model itself, through the Secure Tool Runtime: `ctx.call_llm(...)` in Python and `tc.CallLLM(...)` in Go. The tool needs no API key of its own. These calls do not use the agent's model. For each call, the Secure Tool Runtime takes the model alias from the first of these sources that sets one:

1. The `_model_alias` key in the tool's `tool_config`.
2. The `tool_model_alias` key under `app_config` in the Secure Tool Runtime configuration, which you can set with the `STR_TOOL_MODEL_ALIAS` environment variable.
3. `general`, the deployment's default model alias.

If the Platform service cannot resolve the alias that `_model_alias` or `tool_model_alias` names, the Secure Tool Runtime fails the tool's model call and does not use a different model. The default is the only exception. If the tool sets no `_model_alias`, `tool_model_alias` is unset or `general`, and the Platform service cannot resolve `general`, the Secure Tool Runtime uses the `model` settings in its own configuration.

Set `_model_alias` to the alias of one of the deployment's chat model configurations. Every remote tool accepts the key, including a tool that declares no configuration of its own. The key has no effect on a tool that never calls a model. For more information about model configurations, see [Configuring Models](./models/index.md).

The following example sets the model on a tool entry in an agent configuration file:

```yaml
# agent configuration
tools:
  - tool_type: builtin
    tool_name: weather__forecast
    tool_config:
      _model_alias: "fast"
```

The following example sets the model for a tool that a skill bundles, as described in [Skill-Bundled Tools](#skill-bundled-tools). Put the setting in the skill's `tool_config`, under the tool's name without the skill prefix. For example, use `summarize` for the `reporting__summarize` tool:

```yaml
# agent configuration
skills:
  - name: reporting
    tool_config:
      summarize:
        _model_alias: "fast"
```

You can also set the model in a toolset or skill configuration. Every agent that uses the toolset or skill inherits the setting. To use a different model for one agent, override the setting in that agent's toolset or skill settings. Set a toolset's value with `sam config apply` or the Platform service API, and a skill's value with the Platform service API.

In declarative configuration, set the model in the toolset's `spec.config`. A top-level `_model_alias` applies to every tool in the toolset. A `_model_alias` under a tool's name applies to that tool only and takes precedence over the top-level value. The following example sets `fast` for every tool in the `reporting_tools` toolset and `large` for its `summarize` tool:

```yaml
# reporting_tools.yaml
kind: toolset
name: reporting_tools
spec:
  config:
    _model_alias: fast
    summarize:
      _model_alias: large
```

To override the model for one agent, set `_model_alias` under the tool's name in the agent's `toolsetConfigs` or `skillConfigs` entry. An empty value, `""`, clears the toolset's model for that agent's tool, so the Secure Tool Runtime uses `tool_model_alias` or `general` instead. Declarative configuration has no skill-level configuration, so set the model for a skill-bundled tool in each agent's `skillConfigs` entry. The following example overrides the model for one toolset tool and one skill-bundled tool:

```yaml
# report_writer.yaml
kind: agent
name: report_writer
spec:
  toolsets:
    - reporting_tools
  skillRefs:
    - charting
  toolsetConfigs:
    - toolsetName: reporting_tools
      configValues:
        summarize:
          _model_alias: fast
  skillConfigs:
    - skillName: charting
      configValues:
        render:
          _model_alias: fast
```

When you save one of these settings, the Platform service rejects the alias if no model configuration has that alias, if the model is not yet configured, or if the model is a decision model. A tool requires a chat model. Agent Mesh does not validate an alias in an agent configuration file that you write by hand. If that alias is unknown, the tool's model call fails.

While a toolset, skill, or agent names a model in `_model_alias`, the Platform service does not let you rename that model. When a toolset or agent in your manifest names a model that `sam config apply --prune` would delete, `sam config plan` prints a warning that names the toolset or agent, and `sam config apply --prune` fails. When you delete the model in the Agent Mesh UI, the **Delete Model** dialog lists the agents whose tools use the model, and deleting the model undeploys the ones that are deployed.

## The Tool Sandbox Model

Every remote tool (Python or Go) runs inside the Secure Tool Runtime sandbox. The sandbox model has two operator knobs.

### Modes

`sandbox.mode` in the Secure Tool Runtime configuration selects how sandboxed tools are isolated:

| Mode            | Isolation                                                                 | When to use |
| --------------- | ------------------------------------------------------------------------- | ----------- |
| `direct`        | None. Tools run as ordinary subprocesses with the Secure Tool Runtime's UID and environment. | Local development only. |
| `prlimit-only`  | `prlimit` resource caps (CPU, file size, open files, processes, stack), but no namespacing. | Hosts where `bubblewrap` is unavailable but resource caps are still wanted. |
| `bwrap`         | Linux user namespaces via `bubblewrap`, plus `prlimit` resource caps.     | Production deployments on Linux. |

Do not use `direct` in production. It does not isolate the tool from the host, and any credentials in the Secure Tool Runtime's environment are visible to the tool. Use `bwrap` on Linux for full isolation, falling back to `prlimit-only` if `bubblewrap` is not installed.

### Profiles

Within `bwrap` and `prlimit-only` modes, each tool runs under a named profile. The shipped profiles:

- `standard`: host filesystem mounted read-only; network unrestricted. The default.
- `restrictive`: no network access (the network namespace is unshared).
- `permissive`: relaxed filesystem and network isolation for tools that legitimately need broader host access.

Pick `restrictive` for tools that do not need network access: image transforms, PDF extraction, local file conversion. Pick `permissive` only for tools that document a need for it.

Set the profile per tool in the tool manifest:

```yaml
# manifest.yaml
version: 1
tools:
  image_resize:
    executable: image_resize
    tool_dir: image_resize
    sandbox_profile: restrictive
    timeout_seconds: 30
```

### Resource Caps

`resource_limits:` on a manifest entry overrides the profile defaults:

```yaml
tools:
  heavy_pdf:
    executable: heavy_pdf
    tool_dir: heavy_pdf
    timeout_seconds: 120
    resource_limits:
      max_cpu_seconds: 60
      max_file_size_mb: 100
      max_open_files: 256
      max_processes: 32
      max_stack_size_mb: 64
```

The container layer (Kubernetes) intentionally enforces memory limits rather than `prlimit --as`, because address-space limits on Go binaries collide with the runtime's heap reservation.

### Timeouts

`timeout_seconds:` is the wall-clock budget for a single tool invocation. The Secure Tool Runtime cancels the tool process if it overruns. The default is 300 seconds; lower it for tools that finish quickly, or raise it for tools that legitimately need longer to finish (large file conversions, long-running searches, multi-step workflows).

### Scratch Space

Each tool invocation gets its own working directory, and the Secure Tool Runtime deletes it when the invocation ends. The tool starts in that directory. `TMPDIR`, `TMP`, and `TEMP` point at a `tmp` directory inside it, so temporary files the tool creates through the standard temporary-file functions go with it. In `bwrap` mode, `HOME` also points at a directory inside the working directory. In `direct` and `prlimit-only` modes, `HOME` is the Secure Tool Runtime's own home directory.

Do not rely on the working directory or its `tmp` directory to carry data between invocations.

## Skill-Bundled Tools

When a tool is part of a skill, it does not appear on the agent's `tools:` list directly. The agent declares the skill under `skills:`, and the runtime registers the tool automatically with the prefixed name `<skill>__<tool>`. For the bundle layout, the `SKILL.md` manifest, and the lazy-loading behavior that makes skill-bundled tools work, see [Creating Skills](./skills.md).

The tools inside a skill are themselves Python or Go remote tools. The authoring patterns on this page apply unchanged. What differs is the loading mechanism and the namespacing.

### Toolsets vs Skills

Toolsets and skills are separate constructs, not synonyms. Both can bundle remote tools that run in the Secure Tool Runtime. They differ in how they are delivered to the runtime and when the runtime loads them:

|  | Toolset | Skill |
| --- | --- | --- |
| What it is | Platform-uploaded zip of remote tools | `SKILL.md` bundle: instructions + optional `references/`, `assets/`, `tools/` |
| When it loads | Always-on, expanded into the agent's tool list at deploy time | On demand, when the LLM calls `load_skill` |
| Carries tools? | Always | Optional |

A skill can ship tools or be instruction-only. An instruction-only skill is just `SKILL.md` plus optional `references/` and `assets/` — no `tools/` directory and no `tools/manifest.yaml`. Add a `tools/manifest.yaml` and the skill also carries sandboxed remote tools named `<skill>__<tool>`.

## Next Steps

- To wire a tool into an agent and shape the LLM loop around it, see [Creating Agents](./agents/index.md).
- To bundle reusable tools with the instructions that drive their use, see [Creating Toolsets](./toolsets.md).
- For the framing of when to configure a tool in YAML versus build one in Go, see [Extending Agent Mesh: Configuration or Code](../concepts/configured-vs-built.md).
