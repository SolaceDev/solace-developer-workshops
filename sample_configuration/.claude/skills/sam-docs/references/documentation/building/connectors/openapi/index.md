---
published: true
title: OpenAPI Connectors
description: Configure OpenAPI connectors so agents can call REST APIs described by an OpenAPI 3.0 or 3.1 specification.
sidebar_position: 1
type: howtoguide
tags: [product:agent-mesh]
---

# OpenAPI Connectors

OpenAPI connectors let agents interact with REST APIs described by an OpenAPI 3.0 or 3.1 specification, in JSON or YAML. The connector reads your specification to determine the available endpoints, parameter requirements, request/response formats, content types, and security schemes, then converts each operation into a tool that agents invoke through natural language. To change how the connector constructs a request, update the specification file and re-upload it. The form exposes three overrides that adjust runtime behavior without modifying the specification: a base URL, custom headers, and an allow list of operation IDs.

## Prerequisites

Before you create an OpenAPI connector, ensure you have the following:

- An OpenAPI 3.0 or 3.1 specification file in JSON or YAML that describes the REST API. The connector does not support OpenAPI 2.0 (Swagger); convert an older specification with the [Swagger Converter](https://converter.swagger.io/) or a similar tool
- API credentials if the API requires authentication—an API key, a username and password, a bearer token, or OAuth2/OIDC client credentials with the authorization and token endpoint URLs. Public APIs need none
- Network connectivity from Solace Agent Mesh to the API endpoints, with firewalls and security groups permitting outbound HTTPS traffic

## Creating an OpenAPI Connector

To create an OpenAPI connector:

1. In the Agent Mesh UI, go to the **Connectors** page and click **Create Connector**.
2. Select **OpenAPI** as the connector type.
3. Enter a **Connector Name** that is unique across all connectors in your deployment.
4. Enter a **Description** of 10–1000 characters. The agent's language model uses this text to decide when to call the API.
5. Upload the **OpenAPI Specification File**—a JSON or YAML file conforming to OpenAPI 3.0 or 3.1, up to 10 MB.
6. Enter the **Base URL** used for all API requests, such as `https://api.example.com/v1`. This overrides the `servers[].url` entries in the specification.
7. Optionally add **Custom Headers** that the specification does not declare, such as tenant identifiers. Enter one per line as `Header-Name: value`.
8. Optionally set an **Allow List** of comma-separated operation IDs to expose as tools. When empty, agents can invoke every operation the specification defines.
9. Select the **Authentication Type** and complete the fields it reveals, as described in [Authentication Configuration](#authentication-configuration).
10. Click **Create** to save the connector.

:::tip
Operations without an explicit `operationId` field are still exposed as tools; the connector generates an ID from the HTTP method and path. Adding `operationId` to your specification produces clearer tool names for the language model and makes the allow list easier to maintain.
:::

## Authentication Configuration

### None

Select this option for public APIs that do not require authentication. No additional configuration is needed.

### API Key

| Field            | Required | Description                                                                            |
| ---------------- | -------- | -------------------------------------------------------------------------------------- |
| Location         | Yes      | Where the connector sends the key: `Header` or `Query Parameter`                       |
| Parameter Name   | Yes      | Name of the header or query parameter that carries the key (for example, `X-API-Key`)  |
| API Key Value    | Yes      | The API key value                                                                      |

### HTTP Authentication

Select the HTTP authentication method (`Basic` or `Bearer`).

**Basic**

| Field    | Required | Description                            |
| -------- | -------- | -------------------------------------- |
| Username | Yes      | The username for Basic authentication  |
| Password | Yes      | The password for Basic authentication  |

The connector encodes the username and password in Base64 and sends them in the `Authorization` header.

**Bearer**

| Field | Required | Description           |
| ----- | -------- | --------------------- |
| Token | Yes      | The bearer token value |

The connector sends the token in the `Authorization` header with the `Bearer` prefix.

### OAuth2/OIDC Authentication

The connector uses the authorization code grant. When an agent first invokes a tool, Agent Mesh redirects the user to the provider to authorize the connector. Agent Mesh stores the resulting tokens and refreshes the access token at invocation time when it expires.

| Field                       | Required | Description                                                                                                                                                  |
| --------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authorization Endpoint      | Yes      | The URL where users authorize the application                                                                                                                |
| Token Endpoint              | Yes      | The URL where the connector obtains access tokens                                                                                                            |
| Refresh URL                 | No       | The URL the connector uses to refresh expired access tokens. Defaults to the token endpoint when empty                                                       |
| Client ID                   | Yes      | Your OAuth2 client identifier                                                                                                                                |
| Client Secret               | No       | Your OAuth2 client secret. Leave empty for flows that use only Proof Key for Code Exchange (PKCE)                                                            |
| Scopes                      | No       | Space-separated list of OAuth2 scopes to request (for example, `read write`)                                                                                 |
| Token Endpoint Auth Method  | Yes      | How the connector authenticates at the token endpoint: `Client Secret Basic` (default), `Client Secret Post`, or `None (PKCE only)`                           |
| PKCE                        | No       | Whether each sign-in sends a PKCE challenge: `Enabled (S256)` (default) or `Disabled`                                                                        |

When PKCE is `Enabled (S256)`, the connector sends a PKCE challenge with each sign-in, and sends the matching verifier with the token request. The challenge uses the `S256` method. Be aware of the following details:

- A new connector starts with PKCE enabled.
- Set PKCE to `Disabled` only when sign-in fails with PKCE enabled, as it can with Atlassian Cloud confidential clients. PKCE protects the authorization code from interception, so disabling it removes that protection.
- When Token Endpoint Auth Method is `None (PKCE only)`, the connector always sends PKCE, because a client without a secret needs PKCE to protect the authorization code.
- If you set PKCE to `Disabled` and Token Endpoint Auth Method to `None (PKCE only)`, Agent Mesh does not save the connector and shows a validation error.

In declarative config, this setting is the `auth_oauth_pkce` field. For more information about the field, see [Authentication Fields](./cli.md#authentication-fields).

Each OAuth2/OIDC connector stores its own tokens for each user, so an agent can use connectors for several systems at once. Agent Mesh shows the connector's name in the sign-in prompt, so give the connector a name your users recognize.

## Upgrading OAuth2/OIDC Connectors

When you upgrade from an Agent Mesh version earlier than 2.611.0, OpenAPI connectors that use OAuth2/OIDC authentication change in the following ways:

- Agent Mesh sets PKCE to `Disabled` on every connector that existed before the upgrade, so these connectors keep signing in without PKCE, as before.
  - A connector with Token Endpoint Auth Method `None (PKCE only)` is the exception. It always sends PKCE, so it starts sending PKCE when you redeploy the agents and workflows that use it.
  - To turn PKCE on for another connector, edit the connector and set PKCE to `Enabled (S256)`. Agent Mesh then redeploys the agents and workflows that use the connector, if they are deployed.
- Each connector stores its own tokens:
  - Before the upgrade, all OAuth2/OIDC OpenAPI connectors on an agent shared one set of stored tokens for each user.
  - Agent Mesh now keeps a separate set of tokens for each connector.
  - Agent Mesh does not reuse the shared set, because the shared set does not record which system issued the tokens.

To finish the upgrade, perform these steps:

1. Redeploy every agent and workflow that uses an OAuth2/OIDC OpenAPI connector. Until you redeploy an agent or workflow, it keeps using the shared tokens. After the upgrade, the page of each deployed agent that uses one of these connectors shows the message "There are undeployed changes for this agent. Please review and deploy these updates." Agent Mesh shows no such message for workflows. Use one of the following methods:
   - To redeploy agents and workflows in one action, edit the connector and save it. Agent Mesh then redeploys every deployed agent and workflow that uses the connector.
   - To redeploy an agent in the Agent Mesh UI, select **Deploy Updates** from the actions menu of the agent.
   - To redeploy agents from the CLI, run `sam config apply`. For more information, see [Upgrading Existing Connectors](./cli.md#upgrading-existing-connectors).
   - To redeploy a workflow through the Platform service REST API, send a `POST` request to `/api/v2/platform/workflowDeployments` with `action` set to `update` and `workflowId` set to the ID of the workflow. For more information, see [What the Platform Service Manages](../../../concepts/platform-service.md#what-the-platform-service-manages).
2. Tell your users to expect one more sign-in prompt for each OAuth2/OIDC connector on each agent or workflow that uses it. After you redeploy the agent or workflow, Agent Mesh asks each user to sign in the next time the agent calls a tool from that connector.

## After You Create the Connector

The connector is available to assign to agents. For information about assigning, editing, and deleting connectors, see [Configuring Connectors](../index.md).

## Security Considerations

OpenAPI connectors use a shared credential model. For more information, see [Configuring Connectors](../index.md).

Any user whose request reaches the agent can invoke any operation the connector's credentials allow. Use read-only API credentials and the allow list to limit exposure.

## Troubleshooting

The following troubleshooting tips might help you to resolve issues with this connector.

### Connector Fails to Load the OpenAPI Specification

Check the following:

- The specification file is valid JSON or YAML
- The specification validates with a tool such as Swagger Editor or the OpenAPI CLI
- The file upload completed
- The specification conforms to OpenAPI 3.0 or 3.1

### API Calls Fail with 401 or 403 Errors

Check the following:

- API credentials work when tested directly with curl or Postman
- Credentials have not expired
- The authentication type matches what the API expects (API Key, HTTP Basic, Bearer, or OAuth2/OIDC)
- The parameter name or header name is correct
- Credentials have sufficient permissions for the operations agents attempt to invoke
- For OAuth2/OIDC, the authorization endpoint, token endpoint, client ID, and client secret (if used) are correct
- For OAuth2/OIDC, your client credentials permit the requested scopes

### OAuth2/OIDC Sign-In Fails

If the authorization server rejects PKCE, set PKCE to `Disabled`. You cannot disable PKCE on a connector whose Token Endpoint Auth Method is `None (PKCE only)`.

### Agents Report That Operations Are Not Available

Check the following:

- The specification contains paths with operations defined
- The allow list, if set, lists the operation IDs you expect to expose
- Connector logs show tool loading messages
- The specification was uploaded and processed

## What Next?

After you create an OpenAPI connector, assign it to an agent so the agent can call the API's operations during conversations. For more information, see [Configuring Connectors](../index.md).

To configure this connector from the command line instead of the Agent Mesh UI, see [OpenAPI Connectors via the CLI](./cli.md).
