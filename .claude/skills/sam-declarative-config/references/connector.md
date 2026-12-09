# Kind: `connector`

Manifest path: `resources.connectors`

A connector is a credentialled binding to an external system
(databases, MCP servers, message brokers). The `type` and `subtype`
fields together select the connector schema; the `values` field
carries the per-type configuration (often including secret-shaped
fields, which `sam config pull` rewrites as `${VAR}` placeholders).
Unlike skills, connectors are referenced from agents by name only —
there is no per-agent override of connector values.

Workflow `type: tool` nodes also reference connectors by name: the
node's `connector:` field names the connector, and `tool:` selects
one of a multi-tool connector's tools by un-suffixed base name
(optional when the connector produces exactly one). The platform
resolves the reference to a concrete `tool_name` at deploy time, and
connector edits or renames auto-redeploy bound workflows. See the
workflow kind reference for the node shape.

A connector subtype carries a maturity stage. The `mongodb` subtype of
`document_db` is in the Beta stage, and `web_search` (both subtypes) is in
the Early Access stage. The `dynamodb` subtype, `graph_db`, `search` and the
`aws_context` subtype of `mcp` are Experimental, and the generated field reference below tags them
`*(experimental)*`. It leaves Beta and Early Access subtypes untagged, so an
untagged subtype is not necessarily generally available.

A `web_search` connector (`tavily` or `exa`) gives each agent it is bound
to one cited web search tool, named `web_search_` plus the last eight hex
digits of the connector id. It is not the `search` type, which queries the
user's own Elasticsearch or OpenSearch. Keep `api_key` as a `${VAR}`
placeholder and leave `api_base` at the provider default unless the user
names a private mirror or proxy. A `tool_name` override must match
`web_search_[a-z0-9_]+` and be at most 64 characters, or the save is
refused. The save runs one test search with the key: a key the provider
rejects fails the apply for that connector, and any other outcome (a rate,
plan or credit limit, another HTTP status, or the platform not reaching
the provider) saves with a warning, because the platform's network path is
not the agents'. Workflow `type: tool` nodes are not offered this
connector's tool; use an agent node.

### Human-in-the-loop (HIL) on MCP tools

MCP connectors expose many tools from one binding, so HIL is authored
as a sub-map keyed by the tool name the MCP server advertises:

```yaml
spec:
  type: mcp
  subtype: remote
  values:
    server_url: "https://mcp.atlassian.com/v1/mcp"
    hil:
      tools:
        deleteJiraIssue:
          require_approval: true
          approval_message: "About to delete {{.issueKey}}. Confirm?"
          timeout: "30m"
        transitionJiraIssue:
          require_approval: true
        atlassian_rest_request:
          require_approval_when:
            - arg: method
              in: [POST, PUT, PATCH, DELETE]
          approval_message: "{{.method}} {{.path}}"
```

The keys must match the **registered** tool name — the name Agent Mesh
ends up using, not the raw string the server advertises. Two transformations
apply: any character outside `[A-Za-z0-9_]` becomes `_`, and when the
entry sets `tool_name_prefix:` the prefix is **included**. An advertised
`rest-request` under `tool_name_prefix: atlassian` is therefore keyed
`atlassian_rest_request`. For OAuth-gated MCP servers shipping a static
`manifest:`, start from the `name:` field on each manifest entry and
apply the same two transformations. A key that matches no registered
tool parses cleanly and gates nothing, so the approval never fires.

`require_approval_when:` gates conditionally on the LLM-supplied arg
values rather than all-or-nothing. Useful for MCP tools that expose
multiple HTTP verbs (writes vs reads) under one tool name. A call is
gated when `require_approval` is true OR any rule matches; operators are
`eq`, `in`, `not_in`, `exists`, `not_exists`, `gt`, `lt`, `gte`, `lte`,
and `arg:` accepts dotted paths into nested maps. Missing args and type
mismatches fail open. See *Conditional gating* in
`references/design/agent-design.md` for the full operator semantics.

HIL is **not MCP-specific**. Every connector type that produces tools
takes the same `hil:` block under `values`, and the feature works on
every tool type, including `builtin` and `sam_remote`, where each YAML
entry registers one tool and `hil:` sits directly on the entry. For the
full feature reference (fields, `{{.argName}}` template syntax, design
guidance), see `references/design/agent-design.md` →
*Human-in-the-Loop (HIL)*.

### HIL on the other connector types

A non-MCP connector authors `values.hil` with the same shape as the MCP
example above: `tools:` keyed by the tool's **role**, each entry taking
`require_approval`, `approval_message`, `show_args`, `timeout` and
`require_approval_when`. Fields written beside `tools:` act as defaults
for every tool the connector provides, and a `tools:` entry overrides
them. The key is the role, not the generated `<role>_<suffix>` tool name
and not a custom `tool_name`:

| Connector type | Keys under `hil.tools` |
|----------------|------------------------|
| `slack` | `slack_send_message`, `slack_update` |
| `sql` | `sql_query` |
| `knowledge_base` | `query_bedrock_kb` |
| `document_db` | `mongo_query` or `dynamodb_query` |
| `graph_db` | `neo4j_query` or `neptune_query` |
| `search` | `elasticsearch_query` or `opensearch_query` |
| `web_search` | `web_search` |
| `event_mesh` | each operation's `tool_name`, `event_mesh_request` when it sets none |
| `api` | the snake_case operation tool name (`deleteUser` is `delete_user`); a raw operationId is refused |

An unknown key you write is refused at save (except `mcp`, which is
checked when the agent starts, and an `api` connector whose spec the
platform cannot read, covered below). For the role-keyed types and
`event_mesh`, a stored key the save didn't change that no longer names a tool
is removed with a warning. For `api`, only a spec upload that drops the
operation removes its gate (with a warning); a stored key the spec at
`specification_url` lacks is kept and warned about. An approval field set to
`null` (including `require_approval_when` and `tools`) is refused too.
On update, leaving `hil` out keeps the stored gate and writing it
replaces the whole block. To remove every gate, write `hil: {}` (or
`hil: null`).

`sam config apply` checks the `hil` keys in your manifest before it
changes anything, wherever the manifest settles which tools the connector
provides: the roles of a type with fixed ones, an `event_mesh` connector's
operations, and, for `api`, the operations in your `specification_file`. A
key that names a tool the connector will not provide fails the plan with
the key and the names that are valid. Nothing is checked at plan time for
`mcp`, for an `api` connector that uses `specification_url`, or for a
spec that cannot be parsed (an external `$ref`, for example). The save
still refuses a key you wrote that names no operation in the spec at
`specification_url`, so for `mcp` and an unreadable spec check those names
yourself. For an `api` connector, an apply that creates or updates the
connector prints a warning saying its keys could not be checked when the
platform could read no spec; an apply that leaves the connector unchanged
prints none.

For `api` connectors:

- Deselecting a gated operation from the tool selection keeps its gate.
- Uploading a spec that drops a gated operation removes that gate and
  warns, and `sam config apply` prints the warning. If your manifest
  still gates the dropped operation, the plan fails instead, because the
  `specification_file` is the spec the keys are checked against; change
  `hil` in the same edit as the spec.
- For an `api` connector that uses `specification_url`, the platform reads
  the spec at that URL when you save and refuses a key you write that names
  no operation in it.
- When it cannot read a spec (the URL is not reachable from the platform, or
  the spec cannot be parsed, such as one with an external `$ref`), the save
  warns instead. A key that names no operation then stops every agent bound
  to the connector from starting, or leaves the gate unapplied when an agent
  selects operations with an `allow_list`.

For `event_mesh`, renaming or removing a gated operation removes its gate
and warns, unless the same save writes a different `hil` block. If your
manifest still gates the old operation name, `sam config apply` fails the
plan, so change `hil` in the same edit as the rename.

A connector's gate applies to **every agent that uses the connector**;
there is no per-agent override. Workflow `type: tool` nodes that bind the
connector run the tool without asking, so route a tool that needs
approval through an agent node.

### Mutual TLS on MCP connectors

An MCP server behind mutual TLS or a private CA takes an `ssl_config`
map under `values`, with the keys `ca_bundle`, `client_cert`,
`client_key` and `server_name`:

```yaml
kind: connector
name: internal-mcp
spec:
  type: mcp
  subtype: remote
  values:
    server_url: "https://mcp.internal.example.com/mcp"
    ssl_config:
      ca_bundle: /etc/sam/mcp-tls/ca.pem
      client_cert: /etc/sam/mcp-tls/client.crt
      client_key: /etc/sam/mcp-tls/client.key
      server_name: mcp.internal.example.com
```

Set `client_cert` and `client_key` together or not at all. The three
file fields are paths to PEM files, not PEM content, and the key must be
unencrypted. Each path must be absolute and clean (no `..`, `.` or
repeated slash) and lie inside the directory the operator sets in
`SAM_MCP_CONNECTOR_TLS_DIR` on the Platform service. Without that
variable the Platform service refuses a connector that names a file, and
the message names the variable. The same files must be mounted at the
same paths where the agent runs. With the Helm chart, the operator sets
`samDeployment.mcpConnectorTLS` (`enabled`, `secretName`), which mounts one
Secret of PEM files at `/etc/sam/mcp-tls` on both pods and sets the
variable. `server_name` names no file and needs no directory. `verify` is refused: only the operator turns certificate
checks off, with `SAM_MCP_CONNECTOR_TLS_VERIFY=false`. The connector form
in the UI has no TLS fields, so author and change `ssl_config` only
declaratively or through the API.

On update, leaving `ssl_config` out keeps the stored block (a save in
the UI keeps it too), and writing it replaces the whole block, so taking
it out of the file does not remove it. To remove it, write
`ssl_config: {}` (or `ssl_config: null`). A stored block that fails the
checks above, such as one saved by an older release or one whose
directory the operator has since changed, stays stored but is left out
of the agent's configuration, and the Platform service logs a warning
each time it builds that configuration.

When `sam config apply` saves an MCP connector that has no `manifest`,
the Platform service connects to the server to list its tools. If that
fails (no client certificate, a CA it does not trust, a private address
it may not reach), the connector is still saved, without tools, and
apply prints a `warning:` under the connector's row with the reason.
Fix the cause and apply again with a change to the connector, such as
its description: applying the same files again does not retry the
discovery.

### OpenAPI spec files (`api`/`openapi`)

An `api`/`openapi` connector's tool surface comes from an OpenAPI spec,
supplied one of two ways (mutually exclusive):

- `specification_url` — an external URL the deployed agent fetches live
  at startup. Requires the cluster to have egress to that URL.
- `specification_file` — a local spec file vendored in the repo that
  `sam config apply` uploads as the connector's resource. The agent
  loads it from in-cluster object storage, so it works in deployments
  with no external egress. The path resolves relative to the connector's
  YAML file; the convention is a `connectors/<name>.openapi.(yaml|json)`
  sidecar:

```yaml
kind: connector
name: figma
spec:
  type: api
  subtype: openapi
  values:
    specification_file: figma.openapi.yaml
    base_url: "https://api.figma.com"
    allow_list: "getFile, getComments"
```

Uploads are hash-diffed: an unchanged spec file is a no-op (no
re-upload, no agent redeploy); a changed file redeploys the agents and
workflows bound to the connector, and shows in `sam config
plan` as `update (spec <old> → <new>)`. `sam config pull` round-trips a
spec that was uploaded through the UI wizard by writing the sidecar
file and referencing it via `specification_file`.


## Wrapper schema

Authoring fields for the "connector" resource.

| Field | Type | Required | Validation | Description |
|---|---|---|---|---|
| `name` | `string` | yes | len 3–255 | (no description) |
| `description` | `string` | yes | len 10–1000 | (no description) |
| `type` | `string` | yes | max 50 | (no description) |
| `subtype` | `string` | yes | max 50 | (no description) |
| `values` | `object` |  |  | (no description) |

## Per-(type, subtype) detail

Each connector type carries one or more subtypes. Find the `## type:` matching the `type:` field your connector uses, then drill into the right `### subtype:`.

## type: api

### subtype: openapi

**OpenAPI**

Connect to REST APIs via OpenAPI specification

**Usage guidance**

Use the OpenAPI connector when the user wants to connect an agent to a
REST API that has an OpenAPI (Swagger) specification. The spec URL points
to the API's OpenAPI JSON or YAML definition. The connector will parse
the spec and expose the API's endpoints as tools.

If the user provides the spec URL, you can use the parse_openapi_spec tool
to detect what authentication the API requires. This helps you set the
correct auth_type and fill in what you can. The tool also lists the API's
operations and their parameters; a workflow tool node on this connector
needs an allow_list or an uploaded spec, and a connector created from
only a spec URL needs the operationId of each operation in its allow_list.

Authentication options:
- none: Public API, no auth needed
- apikey: API key sent in a header or query parameter
- http: HTTP auth (basic username/password or bearer token)
- oauth: OAuth2 flow

Always use <<__SAM_REQUIRED__>> for secret fields since these should
never appear in artifacts.

> ⚠ All agents using this connector will have the same API access. Ensure the API has minimal necessary permissions.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `file_s3_key` | `string (secret)` |  |  | secret | (no description) |
| `specification_file` | `string` |  |  |  | Declarative-config only: path to a local OpenAPI spec file that `sam config apply` uploads as the connector resource. Mutually exclusive with specification_url. |
| `specification_url` | `string` |  |  |  | URL to your OpenAPI specification (leave empty if uploading file) |
| `base_url` | `string` | yes |  | len 11–2048; matches regex | Base URL for the API server |
| `auth_type` | `select` | yes | `none` | one of: none, apikey, http, oauth | (no description) |
| `auth_apikey_location` | `select` | yes, when `auth_type`=`apikey` | `header` | one of: header, query | Where to send the API key with each request. |
| `auth_http_scheme` | `select` | yes, when `auth_type`=`http` | `basic` | one of: basic, bearer | HTTP Authorization header scheme. |
| `auth_apikey_name` | `string` | yes, when `auth_type`=`apikey` |  | len 1–200; matches regex | Name of the header or query parameter |
| `auth_http_basic_username` | `string` | yes, when `auth_http_scheme`=`basic` and `auth_type`=`http` |  | len 1–320 | Username for Basic Authentication |
| `auth_http_bearer_token` | `password (secret)` | yes, when `auth_http_scheme`=`bearer` and `auth_type`=`http` |  | len 10–8192; secret | The bearer token (JWT, OAuth2 access token, API token, etc.). Leave placeholder to keep existing value. After saving, this will no longer be displayed. |
| `auth_oauth_authorization_url` | `string` | yes, when `auth_type`=`oauth` |  | len 11–2048; matches regex | The OAuth authorization endpoint where users grant permission |
| `auth_apikey_value` | `password (secret)` | yes, when `auth_type`=`apikey` |  | len 8–2048; secret | The actual API key value. Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `auth_http_basic_password` | `password (secret)` | yes, when `auth_http_scheme`=`basic` and `auth_type`=`http` |  | len 4–1024; secret | Password for Basic Authentication. Leave placeholder to keep existing value. After saving, this will no longer be displayed. |
| `auth_oauth_token_url` | `string` | yes, when `auth_type`=`oauth` |  | len 11–2048; matches regex | The OAuth token endpoint where codes are exchanged for access tokens |
| `auth_oauth_refresh_url` | `string` |  |  | len 11–2048; matches regex | The OAuth refresh endpoint. If not specified, will use the token URL. |
| `auth_oauth_client_id` | `string` | yes, when `auth_type`=`oauth` |  | len 1–512 | The OAuth client ID for your application |
| `auth_oauth_client_secret` | `password (secret)` |  |  | len 4–1024; secret | The OAuth client secret. Leave empty for PKCE-only flows. Leave placeholder to keep existing value. After saving, this will no longer be displayed. |
| `auth_oauth_scopes` | `string` |  |  | max len 2048 | Space-separated OAuth scopes for API access (e.g., `openid email read:api`) |
| `auth_oauth_token_endpoint_auth_method` | `select` |  | `client_secret_basic` | one of: client_secret_basic, client_secret_post, none | How to authenticate at the token endpoint |
| `auth_oauth_pkce` | `select` |  | `enabled` | one of: enabled, disabled | Sends a PKCE (S256) challenge with each sign-in. Disable only for a provider that rejects PKCE, such as Atlassian Cloud. Cannot be disabled when Token Endpoint Auth Method is None. |
| `custom_headers` | `key_value` |  |  |  | Optional HTTP headers sent with every request (e.g. X-Tenant-ID, routing headers) |
| `allow_list` | `text` |  |  |  | Only include these operations. Enter comma-separated operation IDs. Leave empty to allow all operations. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by the snake_case operation tool name (`delete_user`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_api_openapi
description: "Example api/openapi connector. Replace with a real description (10+ chars)."
spec:
  type: api
  subtype: openapi
  values:
    # optional: file_s3_key: ${EXAMPLE_API_OPENAPI_FILE_S3_KEY}  # secret — provide via env var
    # optional: specification_file: "..."
    # optional: specification_url: "http://localhost:8002/openapi.json or upload file"
    base_url: "xxxxxxxxxxx"
    auth_type: "none"
    # optional: custom_headers: null  # value of type key_value
    # optional: allow_list: null  # value of type text
    # optional: hil: null  # value of type hil
```

## type: document_db

### subtype: dynamodb *(experimental)*

**DynamoDB**

Connect to an Amazon DynamoDB table

**Usage guidance**

Use the DynamoDB connector when the user wants an agent to query an
Amazon DynamoDB table. Each connector targets a single table.
Authentication supports either AWS Access Keys or IAM Role Chaining
(only available when Agent Mesh is deployed on AWS). For Role Chaining,
provide the role ARN to assume.

Always use <<__SAM_REQUIRED__>> for the access key, secret key, and
external ID fields since these are AWS credentials that should never
appear in artifacts.

> ⚠ Agents using this connector run queries with the configured AWS credentials. Use a least-privilege IAM role or user scoped to specific tables. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the AWS IAM level.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `region` | `string` | yes | `us-east-1` | len 1–50; matches regex | AWS region where the DynamoDB table lives. |
| `table_name` | `string` | yes |  | len 3–255; matches regex | DynamoDB table this connector will query. |
| `auth_type` | `select` | yes | `access_key` | one of: access_key, iam | How the connector authenticates with AWS. |
| `aws_access_key_id` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 16–128; secret | (no description) |
| `aws_secret_access_key` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 30–255; secret | (no description) |
| `role_arn` | `string` | yes, when `auth_type`=`iam` |  | len 20–2048; matches regex | ARN of the IAM role with permissions to query the DynamoDB table. |
| `session_name` | `string` |  |  | len 2–64 | Session name for auditing the assumed role in AWS CloudTrail logs. Defaults to 'solace-document-db-session'. |
| `external_id` | `password (secret)` |  |  | len 2–1224; secret | Optional security token for cross-account access. Required if configured in the IAM role's trust policy. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`dynamodb_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_document_db_dynamodb
description: "Example document_db/dynamodb connector. Replace with a real description (10+ chars)."
spec:
  type: document_db
  subtype: dynamodb
  values:
    region: "us-east-1"
    table_name: "xxx"
    auth_type: "access_key"
    aws_access_key_id: ${EXAMPLE_DOCUMENT_DB_DYNAMODB_AWS_ACCESS_KEY_ID}  # secret — provide via env var
    aws_secret_access_key: ${EXAMPLE_DOCUMENT_DB_DYNAMODB_AWS_SECRET_ACCESS_KEY}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

### subtype: mongodb

**MongoDB**

Connect to a MongoDB database

**Usage guidance**

Use the MongoDB connector when the user wants to query or interact with
a MongoDB database via aggregation pipelines. The connector exposes one
collection per connector—create separate connectors for additional
collections. The user provides the host, optional credentials, a database
name, and a collection name. Choose the mongodb+srv scheme for DNS
seedlist clusters (e.g. MongoDB Atlas), which ignores the port. For the
builder, use <<__SAM_REQUIRED__>> for the password.

> ⚠ All agents using this connector will have the same database access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the database level. For security, use credentials with minimal necessary permissions (e.g., read-only, scoped to a single database/collection).

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `scheme` | `select` |  | `mongodb` | one of: mongodb, mongodb+srv | Connection protocol scheme. |
| `hostname` | `string` | yes |  | len 1–255; matches regex | MongoDB host or cluster address (without scheme or port). |
| `port` | `number` |  | `27017` | range 1–65535 | Ignored for the mongodb+srv scheme. Defaults to 27017. |
| `username` | `string` |  |  | max len 255 | Optional. Leave blank for unauthenticated access. |
| `password` | `password (secret)` |  |  | secret | Leave the placeholder to keep the existing value. After saving, this value is no longer displayed. |
| `database` | `string` |  |  | max len 255; matches regex | Authentication database and default database. Often required when a username is set (e.g. admin). |
| `collection` | `string` | yes |  | len 1–255; matches regex | MongoDB collection this connector will query. |
| `options` | `string` |  |  | max len 2048; matches regex | Optional URI query options, without the leading '?'. Examples: retryWrites=true, authSource=admin, tls=true. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`mongo_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_document_db_mongodb
description: "Example document_db/mongodb connector. Replace with a real description (10+ chars)."
spec:
  type: document_db
  subtype: mongodb
  values:
    # optional: scheme: "mongodb"
    hostname: "cluster0.abcd.mongodb.net"
    # optional: port: 27017
    # optional: username: "..."
    # optional: password: ${EXAMPLE_DOCUMENT_DB_MONGODB_PASSWORD}  # secret — provide via env var
    # optional: database: "..."
    collection: "x"
    # optional: options: "retryWrites=true&w=majority"
    # optional: hil: null  # value of type hil
```

## type: event_mesh

### subtype: solace

**Solace Event Mesh**

Connect agents to event-driven services through a Solace event broker

**Usage guidance**

Use the Event Mesh connector when agents need to interact with backend
microservices through Solace's event mesh. Supports Request-Reply and
Publish-Subscribe messaging patterns.

Each operation uses a standard JSON Schema object for its agent-facing
inputs. Its topic address can include {property_name} dynamic levels.
Add x-solace-payload-path to map a property into a nested payload and
x-solace-context-expression to source a value from runtime context.

Example input schema:
{"type":"object","properties":{"order_id":{"type":"string","description":"Order ID","x-solace-payload-path":"order.id"}},"required":["order_id"]}

When importing from Event Portal, treat the event's payload schema as a
starting point rather than the final tool input:
- Remove broker-generated envelope fields such as eventId and eventTimestamp.
- Add properties used only by the topic address, such as store_id or
  warehouse_id, and leave their payload path empty (topic-only).
- Set a payload path for every property that belongs in the message body.
- Review required fields, descriptions, enums, and defaults for agent use.
- Remove fields the agent should not provide, or source them from runtime
  context with x-solace-context-expression.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `broker_url` | `string` | yes |  | len 1–512 | Secured SMF URI (Public Endpoint) |
| `broker_vpn` | `string` | yes |  | len 1–128 | (no description) |
| `broker_username` | `string` | yes |  | len 1–128 | (no description) |
| `broker_password` | `password (secret)` | yes |  | len 1–1024; secret | (no description) |
| `operations` | `operations` | yes |  |  | One or more agent tools that share this event broker connection. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by each operation's `tool_name` (`event_mesh_request` by default). `{}` removes them. |

**Inner schema for `operations` (`operations`)**:

One or more agent tools that share this event broker connection. Each operation maps a tool's JSON Schema inputs onto a Solace topic and message payload.

Each entry is an object with:

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `tool_name` | `string` | yes |  |  | Agent-facing tool name. Lowercase, digits, underscores; must start with a letter. |
| `tool_description` | `string` | yes |  |  | What the tool does and when the agent should call it (min 10 chars). |
| `topic` | `string` | yes |  |  | Solace topic to publish to. Use {property_name} for dynamic levels sourced from input_schema. |
| `wait_for_response` | `bool` | yes |  |  | true for Request-Reply (await a correlated reply); false for fire-and-forget Publish-Subscribe. |
| `payload_format` | `string` | yes |  |  | One of: json, yaml, text. |
| `input_schema` | `object` | yes |  |  | JSON Schema object. Add x-solace-payload-path to map a property into the payload; x-solace-context-expression to source it from runtime context. |
| `qos` | `number` |  |  |  | 0 (direct) or 1 (guaranteed). Defaults to 1. |
| `request_expiry_ms` | `number` |  |  |  | [advanced] Reply timeout for Request-Reply, 1000-300000. Ignored when wait_for_response is false. |
| `reply_mode` | `string` |  |  |  | [advanced] Request-Reply only: temp_queue or p2p_inbox. |


#### Example

```yaml
kind: connector
name: example_event_mesh_solace
description: "Example event_mesh/solace connector. Replace with a real description (10+ chars)."
spec:
  type: event_mesh
  subtype: solace
  values:
    broker_url: "tcps://broker.example.com:55443"
    broker_vpn: "x"
    broker_username: "x"
    broker_password: ${EXAMPLE_EVENT_MESH_SOLACE_BROKER_PASSWORD}  # secret — provide via env var
    operations:
      - tool_name: create_replenishment_command
        tool_description: "Create a replenishment command for a store SKU. Use when stock is critically low or a stockout is predicted."
        topic: "retail/ca/store/{store_id}/replenishment/command/requested/v1"
        wait_for_response: false
        payload_format: json
        qos: 1
        input_schema:
          type: object
          required: [store_id, sourceSystem, sku, quantity, priority]
          properties:
            store_id:
              type: string
              description: Store identifier (dynamic topic level, not part of the payload)
            sourceSystem:
              type: string
              description: System or process that originated this event
              x-solace-payload-path: sourceSystem
            sku:
              type: string
              description: Product SKU to replenish
              x-solace-payload-path: sku
            quantity:
              type: integer
              minimum: 1
              description: Requested replenishment quantity
              x-solace-payload-path: quantity
            priority:
              type: string
              enum: [HIGH, MEDIUM, LOW]
              description: Urgency level
              x-solace-payload-path: priority
            freeText:
              type: string
              description: Additional context for the fulfillment team
              x-solace-payload-path: freeText
            correlationId:
              type: string
              description: Links related events across the same operational cycle
              x-solace-payload-path: correlationId
      - tool_name: get_store_inventory
        tool_description: "Look up the current on-hand inventory for a SKU at a store before deciding whether replenishment is needed."
        topic: "retail/ca/store/{store_id}/inventory/query/request/v1"
        wait_for_response: true
        request_expiry_ms: 30000
        reply_mode: temp_queue
        qos: 1
        payload_format: json
        input_schema:
          type: object
          required: [store_id, sku]
          properties:
            store_id:
              type: string
              description: Store identifier (dynamic topic level, not part of the payload)
            sku:
              type: string
              description: Product SKU to query
              x-solace-payload-path: sku
    # optional: hil: null  # value of type hil
```

## type: graph_db

### subtype: neo4j *(experimental)*

**Neo4j**

Connect to a Neo4j graph database

**Usage guidance**

Use the Neo4j connector when the user wants an agent to query a Neo4j
graph database with Cypher. The user provides the host, a scheme
(bolt / bolt+s / neo4j / neo4j+s), username, password, and optionally a
database name (defaults to "neo4j"). For the builder, use
<<__SAM_REQUIRED__>> for the password.

> ⚠ All agents using this connector will have the same database access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the database level. For security, use credentials with minimal necessary permissions.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `scheme` | `select` |  | `neo4j` | one of: neo4j, neo4j+s, bolt, bolt+s | Connection protocol and encryption mode. |
| `hostname` | `string` | yes |  | len 1–255; matches regex | Neo4j host or IP address (without scheme or port). |
| `port` | `number` |  | `7687` | range 1–65535 | Bolt port. Defaults to 7687. |
| `username` | `string` | yes |  | len 1–255 | (no description) |
| `password` | `password (secret)` | yes |  | secret | Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `database` | `string` |  | `neo4j` | max len 255; matches regex | Defaults to 'neo4j' when not specified. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`neo4j_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_graph_db_neo4j
description: "Example graph_db/neo4j connector. Replace with a real description (10+ chars)."
spec:
  type: graph_db
  subtype: neo4j
  values:
    # optional: scheme: "neo4j"
    hostname: "my-neo4j.example.com"
    # optional: port: 7687
    username: "x"
    password: ${EXAMPLE_GRAPH_DB_NEO4J_PASSWORD}  # secret — provide via env var
    # optional: database: "neo4j"
    # optional: hil: null  # value of type hil
```

### subtype: neptune *(experimental)*

**Amazon Neptune**

Connect to an Amazon Neptune graph database

**Usage guidance**

Use the Neptune connector when the user wants an agent to query an
Amazon Neptune graph database with openCypher. Provide the cluster
endpoint (typically ending in .neptune.amazonaws.com), AWS region,
and either AWS Access Keys or an IAM Role to assume.

Always use <<__SAM_REQUIRED__>> for the access key, secret key, and
external ID fields since these are AWS credentials that should never
appear in artifacts.

> ⚠ Agents using this connector run queries with the configured AWS credentials. Use a least-privilege IAM role or user scoped to specific clusters.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `scheme` | `select` |  | `bolt+s` | one of: bolt+s, neo4j+s, bolt, neo4j | Connection protocol and encryption mode. |
| `hostname` | `string` | yes |  | len 1–255; matches regex | Neptune cluster endpoint host (without scheme or port). Neptune authenticates via the AWS credentials configured below. |
| `port` | `number` |  | `8182` | range 1–65535 | Neptune port. Defaults to 8182. |
| `database` | `string` |  |  | max len 255; matches regex | Optional. Most Neptune clusters do not require a database name. |
| `region` | `string` | yes | `us-east-1` | len 1–50; matches regex | (no description) |
| `auth_type` | `select` | yes | `access_key` | one of: access_key, iam | How the connector authenticates with AWS. |
| `aws_access_key_id` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 16–128; secret | (no description) |
| `aws_secret_access_key` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 30–255; secret | (no description) |
| `role_arn` | `string` | yes, when `auth_type`=`iam` |  | len 20–2048; matches regex | ARN of the IAM role with permissions to query the Neptune cluster. |
| `session_name` | `string` |  |  | len 2–64 | Session name for auditing the assumed role in AWS CloudTrail logs. Defaults to 'solace-neptune-session'. |
| `external_id` | `password (secret)` |  |  | len 2–1224; secret | Optional security token for cross-account access. Required if configured in the IAM role's trust policy. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`neptune_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_graph_db_neptune
description: "Example graph_db/neptune connector. Replace with a real description (10+ chars)."
spec:
  type: graph_db
  subtype: neptune
  values:
    # optional: scheme: "bolt+s"
    hostname: "my-cluster.cluster-abc.us-east-1.neptune.amazonaws.com"
    # optional: port: 8182
    # optional: database: "..."
    region: "us-east-1"
    auth_type: "access_key"
    aws_access_key_id: ${EXAMPLE_GRAPH_DB_NEPTUNE_AWS_ACCESS_KEY_ID}  # secret — provide via env var
    aws_secret_access_key: ${EXAMPLE_GRAPH_DB_NEPTUNE_AWS_SECRET_ACCESS_KEY}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

## type: knowledge_base

### subtype: bedrock

**Amazon Bedrock**

Connect to Amazon Bedrock Knowledge Base for RAG retrieval

**Usage guidance**

Use the Bedrock Knowledge Base connector when the user wants to give an
agent access to a knowledge base for retrieval-augmented generation (RAG).
The user needs an existing Amazon Bedrock Knowledge Base with its ID and
AWS credentials. The knowledge base ID is a unique identifier from the
AWS Bedrock console. The region defaults to us-east-1 if not specified.

Always use <<__SAM_REQUIRED__>> for the aws_access_key_id and aws_secret_access_key fields
since these are AWS credentials that should never appear in artifacts.

> ⚠ All agents using this connector will have access to the same Knowledge Base. Access control must be configured at the AWS IAM level. For AWS IAM Role authentication, ensure Agent Mesh is deployed on AWS.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `kb_id` | `string` | yes |  | len 1–100 | (no description) |
| `region` | `string` | yes | `us-east-1` | len 1–50; matches regex | (no description) |
| `auth_type` | `select` | yes | `access_key` | one of: iam, access_key | How the connector authenticates with AWS. |
| `aws_access_key_id` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 16–128; secret | (no description) |
| `aws_secret_access_key` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 30–255; secret | (no description) |
| `aws_account_id` | `string` | yes, when `auth_type`=`iam` |  | len 1–20; matches regex | The AWS Account ID where the Bedrock Knowledge Base is located. Required for IAM role assumption. |
| `role_name` | `string` | yes, when `auth_type`=`iam` |  | len 1–64 | Name of the IAM role with permissions to access the Bedrock Knowledge Base (e.g., 'BedrockKBAccessRole') |
| `session_name` | `string` |  |  | len 2–64 | Session name for auditing the assumed role in AWS CloudTrail logs. Defaults to 'solace-kb-session'. |
| `external_id` | `password (secret)` |  |  | len 2–1224; secret | Optional security token for cross-account access. Required if configured in the IAM role's trust policy. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`query_bedrock_kb`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_knowledge_base_bedrock
description: "Example knowledge_base/bedrock connector. Replace with a real description (10+ chars)."
spec:
  type: knowledge_base
  subtype: bedrock
  values:
    kb_id: "ABC123XYZ"
    region: "us-east-1"
    auth_type: "access_key"
    aws_access_key_id: ${EXAMPLE_KNOWLEDGE_BASE_BEDROCK_AWS_ACCESS_KEY_ID}  # secret — provide via env var
    aws_secret_access_key: ${EXAMPLE_KNOWLEDGE_BASE_BEDROCK_AWS_SECRET_ACCESS_KEY}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

## type: mcp

### subtype: aws_context *(experimental)*

**AWS Context**

Connect agents to an agent context in AWS Context.

**Usage guidance**

Use the AWS Context connector when the user wants agents to answer from
shared business knowledge in AWS Context: a context graph that AWS builds
over Amazon Aurora, DynamoDB, Athena, Redshift and S3 Tables. The user
needs an existing agent context (its ID starts with ac-), the AWS Region
it lives in, and AWS credentials with IAM permission for the AWS Context
actions the agent calls, such as context:SearchAgentContext and
context:AgenticRetrieve.

The connector fills in the server URL and AWS Signature Version 4 signing,
and sends the agent context ID on every tool call, so the agent never has
to know it. The platform does not list the tools when the connector is
saved; each agent lists them when it starts. With an empty allow list,
agents get only the read tools: context___SearchAgentContext,
context___TraverseAgentContext, context___AgenticRetrieve and
context___GetAgentContext. To allow tools that change the agent context,
such as context___CreateChangeSet or context___PutTrace, list every tool
the agents need.

Set auth_type to aws_sign_in when each user should reach AWS Context with
their own AWS permissions: each user signs in with AWS the first time an
agent calls a tool, and agents can use only the read tools. Otherwise
default to the workload identity when Agent Mesh runs on AWS. Always use
<<__SAM_REQUIRED__>> for aws_access_key_id, aws_secret_access_key and
external_id, since these are AWS credentials that should never appear in
artifacts.

> ⚠ Unless you choose Sign in with AWS (each user) under AWS credentials, every agent bound to this connector reads the agent context with the same AWS identity. Control access with IAM and AWS Context's own permissions.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `region` | `select` | yes | `us-east-1` | one of: us-east-1, us-west-2, eu-west-1 | (no description) |
| `agent_context_id` | `string` | yes |  | len 4–128; matches regex | Example: ac-0123456789abcdef0123456789abcdef |
| `auth_type` | `select` | yes |  | one of: workload_identity, access_key, aws_sign_in | (no description) |
| `aws_access_key_id` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 16–128; secret | (no description) |
| `aws_secret_access_key` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 30–255; secret | (no description) |
| `role_arn` | `string` |  |  | len 20–2048; matches regex | Doesn't apply when users sign in with AWS. Example: arn:aws:iam::123456789012:role/AgentMeshContextReader |
| `external_id` | `password (secret)` |  |  | len 2–1224; secret | Applies only when a role ARN is set. |
| `session_name` | `string` |  |  | len 2–64 | Applies only when a role ARN is set. Default: solace-agent-mesh-mcp |
| `allow_list` | `text` |  |  |  | Enter comma-separated tool names. Leave empty to allow the read tools only. Example: context___SearchAgentContext, context___AgenticRetrieve |
| `hil` | `hil` |  |  |  | Optional per-tool approval gating. Map of tool names to HIL config under a top-level `tools:` key. Each entry supports require_approval (bool), approval_message, show_args (bool), and timeout (duration string e.g. "30m"). |

#### Example

```yaml
kind: connector
name: example_mcp_aws_context
description: "Example mcp/aws_context connector. Replace with a real description (10+ chars)."
spec:
  type: mcp
  subtype: aws_context
  values:
    region: "us-east-1"
    agent_context_id: "ac-0123456789abcdef0123456789abcdef"
    auth_type: "workload_identity"
    # optional: role_arn: "arn:aws:iam::123456789012:role/AgentMeshContextReader"
    # optional: external_id: ${EXAMPLE_MCP_AWS_CONTEXT_EXTERNAL_ID}  # secret — provide via env var
    # optional: session_name: "solace-agent-mesh-mcp"
    # optional: allow_list: null  # value of type text
    # optional: hil: null  # value of type hil
```

### subtype: remote

**Remote MCP**

Connect to remote MCP servers via SSE or Streamable HTTP

**Usage guidance**

Use the MCP connector when the user wants to connect to a remote tool server
implementing the Model Context Protocol (MCP). MCP servers expose tools that
agents can call over HTTP. The user needs to provide the server URL and choose
a connection type (streamable-http or SSE). Authentication is optional and
depends on the server.

If the user provides credentials (or none are needed), you can use the
discover_mcp_tools tool to list available tools before saving. If credentials
are required but not yet provided, skip discovery — the UI will handle it
after the user fills in the <<__SAM_REQUIRED__>> placeholders.

Common MCP servers include Stripe, GitHub, Slack, and custom enterprise
tool servers. Ask the user what the MCP server provides to help write a
good connector description.

> ⚠ Remote MCP servers must be accessible and trusted. Ensure proper network security and validate the MCP server's identity before connecting.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `server_url` | `string` | yes |  | len 11–2048; matches regex | The Remote MCP Server URL (e.g., https://mcp.example.com/mcp) |
| `connection_type` | `select` | yes | `streamable-http` | one of: streamable-http, sse | Protocol for connecting to the MCP server. |
| `auth_type` | `select` | yes | `none` | one of: none, apikey, http, oauth | (no description) |
| `auth_apikey_location` | `select` | yes, when `auth_type`=`apikey` | `header` | one of: header, query | Where to send the API key with each request. |
| `auth_http_scheme` | `select` | yes, when `auth_type`=`http` | `basic` | one of: basic, bearer | HTTP Authorization header scheme. |
| `auth_oauth_mode` | `select` | yes, when `auth_type`=`oauth` | `discovery` | one of: discovery, manual | How to configure the OAuth endpoints. |
| `auth_apikey_name` | `string` | yes, when `auth_type`=`apikey` |  | len 1–200; matches regex | Name of the header or query parameter |
| `auth_http_basic_username` | `string` | yes, when `auth_http_scheme`=`basic` and `auth_type`=`http` |  | len 1–320 | Username for Basic Authentication |
| `auth_http_bearer_token` | `password (secret)` | yes, when `auth_http_scheme`=`bearer` and `auth_type`=`http` |  | len 10–8192; secret | The bearer token (JWT, OAuth2 access token, API token, etc.). Leave placeholder to keep existing value. After saving, this will no longer be displayed. |
| `auth_oauth_authorization_url` | `string` | yes, when `auth_oauth_mode`=`manual` and `auth_type`=`oauth` |  | len 11–2048; matches regex | The OAuth authorization endpoint where users grant permission |
| `auth_apikey_value` | `password (secret)` | yes, when `auth_type`=`apikey` |  | len 8–2048; secret | The actual API key value. Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `auth_http_basic_password` | `password (secret)` | yes, when `auth_http_scheme`=`basic` and `auth_type`=`http` |  | len 4–1024; secret | Password for Basic Authentication. Leave placeholder to keep existing value. After saving, this will no longer be displayed. |
| `auth_oauth_token_url` | `string` | yes, when `auth_oauth_mode`=`manual` and `auth_type`=`oauth` |  | len 11–2048; matches regex | The OAuth token endpoint where codes are exchanged for access tokens |
| `auth_oauth_refresh_url` | `string` |  |  | len 11–2048; matches regex | The OAuth refresh endpoint. If not specified, will use the token URL. |
| `auth_oauth_client_id` | `string` | yes, when `auth_oauth_mode`=`manual` and `auth_type`=`oauth` |  | len 1–512 | The OAuth client ID for your application |
| `auth_oauth_client_secret` | `password (secret)` |  |  | len 4–1024; secret | The OAuth client secret. Leave empty for PKCE-only flows. Leave placeholder to keep existing value. After saving, this will no longer be displayed. |
| `auth_oauth_scopes` | `string` |  |  | max len 2048 | Space-separated OAuth scopes for API access (e.g., `openid email read:api`) |
| `auth_oauth_token_endpoint_auth_method` | `select` |  | `client_secret_basic` | one of: client_secret_basic, client_secret_post, none | How to authenticate at the token endpoint |
| `custom_headers` | `key_value` |  |  |  | Optional custom HTTP headers sent with every MCP request (e.g., routing headers, tenant IDs) |
| `tool_name` | `string` |  |  |  | Expose exactly this one MCP tool. Mutually exclusive with allow_list and deny_list. |
| `tool_name_prefix` | `string` |  |  |  | Prepended to every exposed tool name (lets the agent disambiguate tools when multiple MCP servers are bound). |
| `allow_list` | `text` |  |  |  | Comma-separated MCP tool names to expose. Mutually exclusive with tool_name and deny_list. |
| `deny_list` | `text` |  |  |  | Comma-separated MCP tool names to hide from the agent. Mutually exclusive with tool_name and allow_list. |
| `manifest` | `textarea` |  |  |  | Optional full override of the tool definitions: a list of entries with name, description, an optional inputSchema and an optional outputSchema. An outputSchema declares what the tool returns; its top-level properties are the fields a workflow addresses as {{node.output.mcp_structured_content.<field>}}, and a reference they do not name is reported as unverified. When set, the connector skips live discovery and registers exactly these tools, so it cannot be combined with Single Tool Name, Allow List or Deny List. An update that leaves it out asks the server for its tools again (an OAuth connector is never asked) and, when the server lists them, stores that list in its place, so send it with every update to keep it. To narrow the tools instead, use selected_tools, the Allow List or the Deny List. |
| `hil` | `hil` |  |  |  | Optional per-tool approval gating. Map of tool names to HIL config under a top-level `tools:` key. Each entry supports require_approval (bool), approval_message (Go text/template string — use `{{.argName}}` to interpolate LLM-supplied args, e.g. `Update Jira issue {{.issueIdOrKey}}?`), show_args (bool), and timeout (duration string e.g. "30m"). When require_approval is true the agent pauses on tool invocation and surfaces approval_message in the UI before proceeding. |

#### Example

```yaml
kind: connector
name: example_mcp_remote
description: "Example mcp/remote connector. Replace with a real description (10+ chars)."
spec:
  type: mcp
  subtype: remote
  values:
    server_url: "https://example.com/mcp"
    connection_type: "streamable-http"
    auth_type: "none"
    # optional: custom_headers: null  # value of type key_value
    # optional: tool_name: "..."
    # optional: tool_name_prefix: "..."
    # optional: allow_list: null  # value of type text
    # optional: deny_list: null  # value of type text
    # optional: manifest: "..."
    # optional: hil: null  # value of type hil
```

## type: search

### subtype: elasticsearch *(experimental)*

**Elasticsearch**

Connect to an Elasticsearch cluster

**Usage guidance**

Use the Elasticsearch connector when the user wants an agent to query
an Elasticsearch cluster (or a self-hosted OpenSearch cluster that
exposes the Elasticsearch-compatible API) with the Query DSL.
Connect via either a host (with optional port) or an Elastic Cloud ID
(Cloud ID). Authentication is via an API key for secured clusters;
leave it blank for a local or unsecured cluster (e.g. one started with
security disabled).

When an API key is supplied, use <<__SAM_REQUIRED__>> for it.

> ⚠ All agents using this connector will have the same cluster access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the cluster level. For security, use API keys with minimal necessary permissions. Self-hosted OpenSearch clusters that expose the Elasticsearch-compatible API can also be reached through this connector.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `scheme` | `select` |  | `https` | one of: https, http | Connection scheme. Ignored when a Cloud ID is provided. |
| `hostname` | `string` |  |  | max len 255; matches regex | Elasticsearch host (without scheme). Provide either this or a Cloud ID. |
| `port` | `number` |  | `9200` | range 1–65535 | Elasticsearch port. Defaults to 9200. |
| `cloud_id` | `string` |  |  | max len 2048 | Elastic Cloud deployment ID. Provide either this or a Host. |
| `api_key` | `password (secret)` |  |  | len 10–4096; secret | Elasticsearch API key (Base64-encoded id:api_key) for secured clusters. Leave blank for a local/unsecured cluster or when using a username and password. Leave the placeholder to keep an existing value. |
| `username` | `string` |  |  | max len 255 | Basic-auth username (e.g. 'elastic'). Use this with a password as an alternative to an API key. Leave blank for an API key or an unsecured cluster. |
| `password` | `password (secret)` |  |  | len 1–1024; secret | Basic-auth password, paired with the username. Leave the placeholder to keep an existing value. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`elasticsearch_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_search_elasticsearch
description: "Example search/elasticsearch connector. Replace with a real description (10+ chars)."
spec:
  type: search
  subtype: elasticsearch
  values:
    # optional: scheme: "https"
    # optional: hostname: "elastic.example.com"
    # optional: port: 9200
    # optional: cloud_id: "my-deployment:dXMtZWFzdC0xLmF3cy5jbG91ZC5lcy5pbyQ..."
    # optional: api_key: ${EXAMPLE_SEARCH_ELASTICSEARCH_API_KEY}  # secret — provide via env var
    # optional: username: "..."
    # optional: password: ${EXAMPLE_SEARCH_ELASTICSEARCH_PASSWORD}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

### subtype: opensearch *(experimental)*

**Amazon OpenSearch**

Connect to an Amazon-managed OpenSearch domain or Serverless collection

**Usage guidance**

Use the OpenSearch connector when the user wants an agent to query
an Amazon-managed OpenSearch domain or OpenSearch Serverless
collection. Provide the cluster URL (typically ending in
.es.amazonaws.com or .aoss.amazonaws.com), AWS region, and either
AWS Access Keys or an IAM Role to assume. For self-hosted OpenSearch
that exposes the Elasticsearch-compatible API, use the Elasticsearch
connector instead.

Always use <<__SAM_REQUIRED__>> for the access key, secret key, and
external ID fields since these are AWS credentials that should never
appear in artifacts.

> ⚠ Agents using this connector run queries with the configured AWS credentials. Use a least-privilege IAM role or user scoped to specific domains/collections. For self-hosted OpenSearch with the Elasticsearch-compatible API, use the Elasticsearch connector instead.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `scheme` | `select` |  | `https` | one of: https, http | Connection scheme. |
| `hostname` | `string` | yes |  | len 1–255; matches regex | OpenSearch domain or serverless collection host (without scheme). |
| `port` | `number` |  |  | range 1–65535 | Optional. Managed OpenSearch listens on 443 (leave blank). Set only for a non-standard port. |
| `region` | `string` | yes | `us-east-1` | len 1–50; matches regex | AWS region used for SigV4 request signing. |
| `auth_type` | `select` | yes | `access_key` | one of: access_key, iam | How the connector authenticates with AWS. |
| `aws_access_key_id` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 16–128; secret | (no description) |
| `aws_secret_access_key` | `password (secret)` | yes, when `auth_type`=`access_key` |  | len 30–255; secret | (no description) |
| `role_arn` | `string` | yes, when `auth_type`=`iam` |  | len 20–2048; matches regex | ARN of the IAM role with permissions to query the OpenSearch cluster. |
| `session_name` | `string` |  |  | len 2–64 | Session name for auditing the assumed role in AWS CloudTrail logs. |
| `external_id` | `password (secret)` |  |  | len 2–1224; secret | Optional security token for cross-account access. Required if configured in the IAM role's trust policy. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`opensearch_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_search_opensearch
description: "Example search/opensearch connector. Replace with a real description (10+ chars)."
spec:
  type: search
  subtype: opensearch
  values:
    # optional: scheme: "https"
    hostname: "my-domain.us-east-1.es.amazonaws.com"
    # optional: port: 1
    region: "us-east-1"
    auth_type: "access_key"
    aws_access_key_id: ${EXAMPLE_SEARCH_OPENSEARCH_AWS_ACCESS_KEY_ID}  # secret — provide via env var
    aws_secret_access_key: ${EXAMPLE_SEARCH_OPENSEARCH_AWS_SECRET_ACCESS_KEY}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

## type: slack

### subtype: bot

**Slack**

Send messages to Slack channels

**Usage guidance**

Use the Slack connector when the user wants an agent to send messages
to Slack channels. The connector provides a slack_send_message tool.
The user needs to provide a Slack Bot Token (xoxb-...).
Use <<__SAM_REQUIRED__>> for the bot token if not mentioned in the
conversation.

> ⚠ All agents using this connector can send messages to any channel the bot has access to. Ensure the bot's channel access is appropriately scoped in Slack's app settings.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `slack_bot_token` | `password (secret)` | yes |  | len 10–255; matches regex; secret | Slack Bot User OAuth Token. Recommended scopes: chat:write, files:write, users:read, users:read.email |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`slack_send_message`, `slack_update`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_slack_bot
description: "Example slack/bot connector. Replace with a real description (10+ chars)."
spec:
  type: slack
  subtype: bot
  values:
    slack_bot_token: ${EXAMPLE_SLACK_BOT_SLACK_BOT_TOKEN}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

## type: sql

### subtype: mariadb

**MariaDB**

Connect to MariaDB database

**Usage guidance**

Use the MariaDB connector when the user wants to query or interact with
a MariaDB database. Same field requirements as MySQL (default port 3306).

> ⚠ All agents using this connector will have the same database access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the database level. For security, use credentials with minimal necessary permissions (e.g., read-only, limited to specific schemas).

**Connection template**: `mysql://$USERNAME:$PASSWORD@$HOSTNAME:$PORT/$DATABASE`

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `database` | `string` | yes |  | len 1–255; matches regex | Name of the MariaDB database to connect to |
| `hostname` | `string` | yes |  | len 1–255; matches regex | Database hostname or IP address |
| `port` | `number` |  | `3306` | range 1–65535 | If no value is provided, the default port number (3306) will be used. |
| `username` | `string` | yes |  | len 1–255 | (no description) |
| `password` | `password (secret)` | yes |  | secret | Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`sql_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_sql_mariadb
description: "Example sql/mariadb connector. Replace with a real description (10+ chars)."
spec:
  type: sql
  subtype: mariadb
  values:
    database: "x"
    hostname: "x"
    # optional: port: 3306
    username: "x"
    password: ${EXAMPLE_SQL_MARIADB_PASSWORD}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

### subtype: mssql

**Microsoft SQL Server**

Connect to Microsoft SQL Server database

**Usage guidance**

Use the MSSQL connector when the user wants to query or interact with
a Microsoft SQL Server database. The connector provides a SQL tool that
the agent can use to run read and write queries. The user needs to
provide the host, port, database name, username, and password. Default
port is 1433. Encryption is enabled by default. Use
<<__SAM_REQUIRED__>> for password and any other values not mentioned in
the conversation.

> ⚠ All agents using this connector will have the same database access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the database level. For security, use credentials with minimal necessary permissions (e.g., read-only, limited to specific schemas).

**Connection template**: `sqlserver://$USERNAME:$PASSWORD@$HOSTNAME:$PORT?database=$DATABASE`

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `database` | `string` | yes |  | len 1–255; matches regex | Name of the SQL Server database to connect to |
| `hostname` | `string` | yes |  | len 1–255; matches regex | Database hostname or IP address |
| `port` | `number` |  | `1433` | range 1–65535 | If no value is provided, the default port number (1433) will be used. |
| `username` | `string` | yes |  | len 1–255 | (no description) |
| `password` | `password (secret)` | yes |  | secret | Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `encrypt` | `select` |  | `yes` | one of: yes, no, strict | TLS encryption for data in transit. |
| `trust_server_certificate` | `select` |  | `no` | one of: no, yes | Whether to validate the server's TLS certificate. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`sql_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_sql_mssql
description: "Example sql/mssql connector. Replace with a real description (10+ chars)."
spec:
  type: sql
  subtype: mssql
  values:
    database: "x"
    hostname: "x"
    # optional: port: 1433
    username: "x"
    password: ${EXAMPLE_SQL_MSSQL_PASSWORD}  # secret — provide via env var
    # optional: encrypt: "yes"
    # optional: trust_server_certificate: "no"
    # optional: hil: null  # value of type hil
```

### subtype: mysql

**MySQL**

Connect to MySQL database

**Usage guidance**

Use the MySQL connector when the user wants to query or interact with
a MySQL database. Same field requirements as PostgreSQL but with default
port 3306.

> ⚠ All agents using this connector will have the same database access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the database level. For security, use credentials with minimal necessary permissions (e.g., read-only, limited to specific schemas).

**Connection template**: `mysql://$USERNAME:$PASSWORD@$HOSTNAME:$PORT/$DATABASE`

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `database` | `string` | yes |  | len 1–255; matches regex | Name of the MySQL database to connect to |
| `hostname` | `string` | yes |  | len 1–255; matches regex | Database hostname or IP address |
| `port` | `number` |  | `3306` | range 1–65535 | If no value is provided, the default port number (3306) will be used. |
| `username` | `string` | yes |  | len 1–255 | (no description) |
| `password` | `password (secret)` | yes |  | secret | Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`sql_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_sql_mysql
description: "Example sql/mysql connector. Replace with a real description (10+ chars)."
spec:
  type: sql
  subtype: mysql
  values:
    database: "x"
    hostname: "x"
    # optional: port: 3306
    username: "x"
    password: ${EXAMPLE_SQL_MYSQL_PASSWORD}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

### subtype: oracle

**Oracle**

Connect to Oracle database

**Usage guidance**

Use the Oracle connector when the user wants to query or interact with
an Oracle database. The connector uses thin mode (no Oracle Client
libraries required). The user needs to provide the host, port, service
name, username, and password. Default port is 1521. Note: Oracle uses
a service name, not a database name. Use <<__SAM_REQUIRED__>> for
password and any other values not mentioned in the conversation.

> ⚠ All agents using this connector will have the same database access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the database level. For security, use credentials with minimal necessary permissions (e.g., read-only, limited to specific schemas).

**Connection template**: `oracle://$USERNAME:$PASSWORD@$HOSTNAME:$PORT/$SERVICE_NAME`

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `service_name` | `string` | yes |  | len 1–255; matches regex | Oracle service name (not database name) |
| `hostname` | `string` | yes |  | len 1–255; matches regex | Database hostname or IP address |
| `port` | `number` |  | `1521` | range 1–65535 | If no value is provided, the default port number (1521) will be used. |
| `username` | `string` | yes |  | len 1–255 | (no description) |
| `password` | `password (secret)` | yes |  | secret | Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`sql_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_sql_oracle
description: "Example sql/oracle connector. Replace with a real description (10+ chars)."
spec:
  type: sql
  subtype: oracle
  values:
    service_name: "x"
    hostname: "x"
    # optional: port: 1521
    username: "x"
    password: ${EXAMPLE_SQL_ORACLE_PASSWORD}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

### subtype: postgres

**PostgreSQL**

Connect to PostgreSQL database

**Usage guidance**

Use the PostgreSQL connector when the user wants to query or interact with
a PostgreSQL database. The connector provides a SQL tool that the agent can
use to run read and write queries. The user needs to provide the host, port,
database name, username, and password. For the builder, use
<<__SAM_REQUIRED__>> for password and any other values not mentioned in the
conversation.

> ⚠ All agents using this connector will have the same database access. Agent Mesh cannot restrict what queries agents execute—access control must be configured at the database level. For security, use credentials with minimal necessary permissions (e.g., read-only, limited to specific schemas).

**Connection template**: `postgresql://$USERNAME:$PASSWORD@$HOSTNAME:$PORT/$DATABASE`

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `database` | `string` | yes |  | len 1–255; matches regex | Name of the PostgreSQL database to connect to |
| `hostname` | `string` | yes |  | len 1–255; matches regex | Database hostname or IP address |
| `port` | `number` |  | `5432` | range 1–65535 | If no value is provided, the default port number (5432) will be used. |
| `username` | `string` | yes |  | len 1–255 | (no description) |
| `password` | `password (secret)` | yes |  | secret | Leave placeholder to keep existing value. After saving, this value will no longer be displayed. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`sql_query`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_sql_postgres
description: "Example sql/postgres connector. Replace with a real description (10+ chars)."
spec:
  type: sql
  subtype: postgres
  values:
    database: "x"
    hostname: "x"
    # optional: port: 5432
    username: "x"
    password: ${EXAMPLE_SQL_POSTGRES_PASSWORD}  # secret — provide via env var
    # optional: hil: null  # value of type hil
```

## type: web_search

### subtype: exa

**Exa**

Search the web with Exa and cite the sources

**Usage guidance**

Use the Web Search connector with the Exa provider when the user wants
an agent to search the public web and cite its sources, and has (or
will get) an Exa API key. The agent gets one web_search tool; every
result it cites is numbered in the chat. Exa has no image search.

Always use <<__SAM_REQUIRED__>> for the API key: it is a credential and
never belongs in an artifact. Leave api_base at its default unless the
user names a private mirror or proxy. Set safe_search to "yes" only when
the user asks for unsafe content to be filtered out.

> ⚠ Exa bills each search to this API key, and every agent that uses this connector shares the key and its credits.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `api_key` | `password (secret)` | yes |  | len 1–1024; secret | Your Exa API key. Leave the placeholder to keep an existing value. |
| `api_base` | `string` | yes | `https://api.exa.ai` | max len 2048; matches regex | Exa's API endpoint. Change it only to route searches through a private mirror or proxy. |
| `max_results` | `number` |  | `5` | range 1–20 | How many results a search returns when the agent does not ask for a number. |
| `safe_search` | `select` |  | `no` | one of: no, yes | Filter unsafe content out of the results. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`web_search`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_web_search_exa
description: "Example web_search/exa connector. Replace with a real description (10+ chars)."
spec:
  type: web_search
  subtype: exa
  values:
    api_key: ${EXAMPLE_WEB_SEARCH_EXA_API_KEY}  # secret — provide via env var
    api_base: "https://api.exa.ai"
    # optional: max_results: 5
    # optional: safe_search: "no"
    # optional: hil: null  # value of type hil
```

### subtype: tavily

**Tavily**

Search the web with Tavily and cite the sources

**Usage guidance**

Use the Web Search connector with the Tavily provider when the user
wants an agent to search the public web and cite its sources, and has
(or will get) a Tavily API key. The agent gets one web_search tool;
every result it cites is numbered in the chat.

Always use <<__SAM_REQUIRED__>> for the API key: it is a credential and
never belongs in an artifact. Leave api_base at its default unless the
user names a private mirror or proxy. Set safe_search to "yes" only when
the user asks for adult content to be filtered out.

> ⚠ Tavily bills each search to this API key, and every agent that uses this connector shares the key and its plan limits.

| Field | Type | Required | Default | Validation | Description |
|---|---|---|---|---|---|
| `api_key` | `password (secret)` | yes |  | len 1–1024; secret | Your Tavily API key. Leave the placeholder to keep an existing value. |
| `api_base` | `string` | yes | `https://api.tavily.com` | max len 2048; matches regex | Tavily's API endpoint. Change it only to route searches through a private mirror or proxy. |
| `max_results` | `number` |  | `5` | range 1–20 | How many results a search returns when the agent does not ask for a number. |
| `safe_search` | `select` |  | `no` | one of: no, yes | Filter adult content out of the results. |
| `hil` | `hil` |  |  |  | Approval gates for this connector's tools, keyed by role (`web_search`). `{}` removes them. |

#### Example

```yaml
kind: connector
name: example_web_search_tavily
description: "Example web_search/tavily connector. Replace with a real description (10+ chars)."
spec:
  type: web_search
  subtype: tavily
  values:
    api_key: ${EXAMPLE_WEB_SEARCH_TAVILY_API_KEY}  # secret — provide via env var
    api_base: "https://api.tavily.com"
    # optional: max_results: 5
    # optional: safe_search: "no"
    # optional: hil: null  # value of type hil
```

