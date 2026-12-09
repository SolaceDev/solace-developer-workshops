---
published: true
title: OpenAPI Connectors via the CLI
description: Configure an OpenAPI connector as declarative YAML and apply it with the Agent Mesh CLI, so agents can call the operations of a REST API described by an OpenAPI specification.
sidebar_position: 2
type: howtoguide
tags: [product:agent-mesh]
---

# OpenAPI Connectors via the CLI

An OpenAPI connector turns each operation in an OpenAPI 3.0 or 3.1 specification into a tool that agents invoke through natural language. You define the connector as a declarative config resource and apply it with the Solace Agent Mesh CLI, instead of using the Agent Mesh UI. To configure the same connector in the UI, and to read about how the connector reads the specification and its authentication options in depth, see [OpenAPI Connectors](./index.md).

The following sections describe the YAML shape and the `sam config` command workflow.

:::note
OpenAPI connectors require outbound network access from your Agent Mesh deployment to reach the API endpoints, and to reach the specification URL if you host the specification remotely.
:::

## Prerequisites

Before you author an OpenAPI connector, ensure you have the following:

- An OpenAPI 3.0 or 3.1 specification in JSON or YAML, reachable at a URL that Agent Mesh can fetch. The connector does not support OpenAPI 2.0 (Swagger)
- The base URL for the API, which overrides the `servers[].url` entries in the specification
- API credentials if the API requires authentication. Provide an API key, a username and password, a bearer token, or OAuth2 client credentials. Public APIs need none
- The `sam` CLI installed and a declarative config directory with a `manifest.yaml`. For more information, see [Platform Service](../../../concepts/platform-service.md)

## Creating the Connector

An OpenAPI connector is one resource in a declarative config directory. To create the connector, perform the following steps:

1. Write the connector file under the `connectors/` directory, as described in [Connector YAML](#connector-yaml).
2. Reference any secrets through environment variables, as described in [Referencing Secrets](#referencing-secrets).
3. Add the connector to the manifest and apply it, as described in [Applying the Connector](#applying-the-connector).

### Connector YAML

A connector is a single YAML file under the `connectors/` directory. The file declares the resource envelope (`kind`, `name`, and `description`) and a `spec` block that sets `type: api`, `subtype: openapi`, and the connection details under `values`.

Point the connector at the specification with `specification_url` and set the `base_url` for all API requests:

```yaml
# connectors/potterdb-api.yaml
kind: connector
name: potterdb-api
description: "PotterDB REST API exposed from its OpenAPI 3 specification."
spec:
  type: api
  subtype: openapi
  values:
    specification_url: "https://api.example.com/openapi.json"
    base_url: "https://api.potterdb.com"
    auth_type: "none"
```

The `name` must be 3–255 characters and unique across all connectors in your deployment. The `description` is 10–1000 characters; the agent's language model reads it to decide when to call the API. The sections below list the fields `values` accepts.

#### Specification and Request Fields

These fields point the connector at the OpenAPI specification and set how it calls the API.

| Field               | Required | Description                                                                                                       |
| ------------------- | -------- | --------------------------------------------------------------------------------------------------------------- |
| `specification_url` | Yes*     | URL to the OpenAPI specification that Agent Mesh fetches at apply time                                            |
| `base_url`          | Yes      | Base URL used for all API requests, such as `https://api.example.com/v1`. Overrides the `servers` in the spec    |
| `custom_headers`    | No       | HTTP headers the specification does not declare, sent with every request, such as `X-Tenant-ID`                  |
| `allow_list`        | No       | Comma-separated operation IDs to expose as tools. When empty, every operation the specification defines is exposed |

*The Agent Mesh UI accepts a file upload instead of a URL. From the Agent Mesh CLI, host the specification at a URL the Platform service can reach and set `specification_url`.

:::tip
Operations without an explicit `operationId` field are still exposed as tools; the connector generates an ID from the HTTP method and path. Adding `operationId` to the specification produces clearer tool names and makes `allow_list` easier to maintain.
:::

#### Authentication Fields

Set `auth_type` to `none`, `apikey`, `http`, or `oauth`. Each value requires a different set of the fields below.

For `auth_type: apikey`:

| Field                  | Required | Default  | Description                                                     |
| ---------------------- | -------- | -------- | --------------------------------------------------------------- |
| `auth_apikey_location` | Yes      | `header` | Where the key is sent: `header` or `query`                      |
| `auth_apikey_name`     | Yes      |          | Name of the header or query parameter, such as `X-API-Key`     |
| `auth_apikey_value`    | Yes      |          | The API key value (secret)                                      |

For `auth_type: http`:

| Field                      | Required | Default | Description                                              |
| -------------------------- | -------- | ------- | -------------------------------------------------------- |
| `auth_http_scheme`         | Yes      | `basic` | The HTTP authorization scheme: `basic` or `bearer`       |
| `auth_http_basic_username` | Yes      |         | Username, when `auth_http_scheme` is `basic`             |
| `auth_http_basic_password` | Yes      |         | Password, when `auth_http_scheme` is `basic` (secret)    |
| `auth_http_bearer_token`   | Yes      |         | Bearer token, when `auth_http_scheme` is `bearer` (secret) |

For `auth_type: oauth`:

| Field                                    | Required | Default                | Description                                                                          |
| ---------------------------------------- | -------- | ---------------------- | ------------------------------------------------------------------------------------ |
| `auth_oauth_authorization_url`           | Yes      |                        | The authorization endpoint where users authorize the application                     |
| `auth_oauth_token_url`                   | Yes      |                        | The token endpoint where codes are exchanged for access tokens                        |
| `auth_oauth_refresh_url`                 | No       |                        | Refresh endpoint; defaults to the token endpoint when unset                          |
| `auth_oauth_client_id`                   | Yes      |                        | Your OAuth2 client identifier                                                        |
| `auth_oauth_client_secret`               | No       |                        | Your OAuth2 client secret; leave empty for flows that use only Proof Key for Code Exchange (secret) |
| `auth_oauth_scopes`                      | No       |                        | Space-separated scopes to request, such as `read write`                              |
| `auth_oauth_token_endpoint_auth_method`  | No       | `client_secret_basic`  | How to authenticate at the token endpoint: `client_secret_basic`, `client_secret_post`, or `none` |
| `auth_oauth_pkce`                        | No       | `enabled`              | Whether each sign-in sends a Proof Key for Code Exchange (PKCE) challenge: `enabled` or `disabled` (the PKCE field in the Agent Mesh UI) |

When `auth_oauth_pkce` is `enabled`, the connector sends a PKCE challenge with each sign-in, and sends the matching verifier with the token request. The challenge uses the `S256` method. Be aware of the following details:

- If you omit `auth_oauth_pkce`, Agent Mesh uses `enabled`. For more information about the effect on connectors that already exist, see [Upgrading Existing Connectors](#upgrading-existing-connectors).
- Set `auth_oauth_pkce` to `disabled` only when sign-in fails with PKCE enabled, as it can with Atlassian Cloud confidential clients. PKCE protects the authorization code from interception, so disabling it removes that protection.
- When `auth_oauth_token_endpoint_auth_method` is `none`, the connector always sends PKCE, because a client without a secret needs PKCE to protect the authorization code.
- Agent Mesh returns a validation error if you combine `none` with `disabled`. `sam config plan` does not check this combination, but `sam config apply` reports the validation error.

Each OAuth connector stores its own tokens for each user. Agent Mesh shows the connector's `name` in the sign-in prompt, so give the connector a name your users recognize.

### Referencing Secrets

Never write a real credential into the YAML file. The secret fields (`auth_apikey_value`, `auth_http_basic_password`, `auth_http_bearer_token`, and `auth_oauth_client_secret`) take a `${VAR}` placeholder that the Agent Mesh CLI substitutes from the environment at apply time:

```yaml
# connectors/weather-api.yaml
kind: connector
name: weather-api
description: "Weather REST API, authenticated with an API key header."
spec:
  type: api
  subtype: openapi
  values:
    specification_url: "https://api.example.com/openapi.json"
    base_url: "https://api.example.com/v1"
    auth_type: "apikey"
    auth_apikey_location: "header"
    auth_apikey_name: "X-API-Key"
    auth_apikey_value: ${WEATHER_API_KEY}
```

Set the variable before you run `sam config apply`. The Agent Mesh CLI also loads a `.env` file from the nearest ancestor directory, so you can keep the value there instead of exporting it:

```bash
export WEATHER_API_KEY="your-api-key"
```

Use the `${VAR, default}` form to supply a fallback when the variable is unset. When you run `sam config pull` to export an existing connector, the Agent Mesh CLI rewrites each secret field back to a `${VAR}` placeholder, so a pulled repository never contains a live credential.

### Applying the Connector

List the connector under `resources.connectors` in the manifest, alongside any agents that use it:

```yaml
# manifest.yaml
kind: manifest
name: my-deployment
description: Connectors and the agents that use them.
target:
  url: https://platform.example.com
resources:
  connectors:
    - potterdb-api
  agents:
    - my-agent
```

Validate your changes without affecting the Platform service, then apply them when you are ready:

```bash
sam config plan
sam config apply
```

`sam config plan` shows the connectors and agents that would be created, updated, or deleted. `sam config apply` reconciles the Platform service to match the manifest; it creates and updates resources but does not delete anything unless you pass `--prune`. Create the connector before the agent that references it. An agent that names a connector missing from the Platform service fails to deploy.

| Command             | Description                                                              |
| ------------------- | ---------------------------------------------------------------------- |
| `sam config plan`   | Preview the changes an apply would make, without changing the Platform service  |
| `sam config apply`  | Create and update the manifest's resources on the Platform service             |
| `sam config pull`   | Export the Platform service's live config into editable YAML, secrets redacted  |

For the full command reference, see [Platform Service](../../../concepts/platform-service.md).

## Upgrading Existing Connectors

When you upgrade from an Agent Mesh version earlier than 2.611.0, Agent Mesh sets `auth_oauth_pkce` to `disabled` on every OAuth connector that existed before the upgrade, except those with `auth_oauth_token_endpoint_auth_method: none`. These connectors keep signing in without PKCE, as before. Users still sign in once more, as described later in this section.

A declarative config repository that you wrote before the upgrade has no `auth_oauth_pkce` for these connectors, which means `enabled`. The next `sam config apply` therefore turns PKCE on for them and redeploys the deployed agents and workflows that use them. Run `sam config plan` first to preview the change. If the authorization server rejects PKCE, choose one of the following before you apply:

- Run `sam config pull --url <platform-url> -o <repository-directory> --merge --only connector` to write the stored `auth_oauth_pkce: disabled` into your connector files. The `--merge` flag lets pull write into your existing repository, and `--only connector` leaves your other files unchanged. Pull rewrites each credential field into a `${KIND_NAME_FIELD}` placeholder variable, such as `${CONNECTOR_CRM_API_AUTH_OAUTH_CLIENT_SECRET}` for the example that follows, so export those variables before you run `sam config apply`. For more information, see [Export Running State with Pull](../../declarative-config/exporting-and-migrating.md#export-running-state-with-pull).
- Add `auth_oauth_pkce: disabled` to the connector yourself, as the following example shows:

```yaml
# connectors/crm-api.yaml
kind: connector
name: crm-api
description: "CRM REST API, signed in to with each user's own account."
spec:
  type: api
  subtype: openapi
  values:
    specification_url: "https://api.example.com/openapi.json"
    base_url: "https://api.example.com/v1"
    auth_type: "oauth"
    auth_oauth_authorization_url: "https://login.example.com/authorize"
    auth_oauth_token_url: "https://login.example.com/token"
    auth_oauth_client_id: "crm-client"
    auth_oauth_client_secret: ${CRM_CLIENT_SECRET}
    auth_oauth_pkce: "disabled"
```

Make sure `manifest.yaml` lists `crm-api` under `resources.connectors`.

The upgrade also gives each OAuth connector its own stored tokens, and each user signs in once more to each OAuth connector. Each agent and workflow keeps using the shared tokens until you redeploy it. To redeploy from the CLI, run `sam config apply`. Be aware of the following details:

- The apply redeploys every agent whose deployment is out of sync. After the upgrade, these agents include each deployed agent that uses an OAuth connector.
- The apply redeploys a workflow only when the apply changes that workflow or a connector that the workflow uses, or when the workflow is not deployed or its last deployment failed. It does not redeploy any other deployed workflow.

For more information about redeploying the other workflows and the rest of the upgrade steps, see [Upgrading OAuth2/OIDC Connectors](./index.md#upgrading-oauth2oidc-connectors).

## Security Considerations

OpenAPI connectors use a shared credential model: any user whose request reaches the agent can invoke any operation the connector's credentials allow. Use read-only API credentials and the `allow_list` to limit which operations agents can invoke. For more information, see [Configuring Connectors](../index.md).

## Troubleshooting

The following tips might help you resolve issues with an OpenAPI connector applied from the Agent Mesh CLI.

### Apply Fails to Load the Specification

Check the following:

- The `specification_url` is reachable from Agent Mesh and returns the specification
- The specification is valid JSON or YAML and conforms to OpenAPI 3.0 or 3.1
- The `base_url` is a complete URL, at least 11 characters long

### Apply Fails to Substitute a Secret

Check the following:

- The environment variable named in each `${VAR}` placeholder is set, or defined in a `.env` file the Agent Mesh CLI loads
- You ran `sam config apply` in a shell where the variable is exported

### API Calls Fail with 401 or 403 Errors

Check the following:

- The credential works when tested directly against the API
- The `auth_type` and its fields match what the API expects
- The `auth_apikey_name` matches the header or query parameter the API requires
- For `auth_type: oauth`, the authorization endpoint, token endpoint, client ID, and client secret are correct

### OAuth Sign-In Fails

If the authorization server rejects PKCE, set `auth_oauth_pkce` to `disabled`. You cannot disable PKCE on a connector whose `auth_oauth_token_endpoint_auth_method` is `none`.

### Agents Report That Operations Are Not Available

Check the following:

- The specification contains paths with operations defined
- The `allow_list`, if set, names the operation IDs you expect to expose
- The connector applied successfully and the agent that references it deployed

## What Next?

After you apply an OpenAPI connector, reference it from an agent so the agent can call the API's operations during conversations. For more information, see [Creating Agents with the CLI](../../agents/cli.md).

To configure this connector in the Agent Mesh UI instead, see [OpenAPI Connectors](./index.md).
