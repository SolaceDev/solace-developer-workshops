---
published: true
title: Connecting External Agents
description: Connecting an A2A-speaking agent that lives outside Agent Mesh through the Agent Mesh UI, including the A2A version it uses and checks on the signature of its agent card.
sidebar_position: 1
type: howtoguide
tags: [product:agent-mesh]
---

# Connecting External Agents

An external agent is any agent that speaks the Agent-to-Agent (A2A) protocol and runs outside Solace Agent Mesh, on a partner's infrastructure, in a separate cluster, behind a third-party API gateway, or anywhere reachable over HTTPS. After you connect it through the Agent Mesh UI, it appears alongside the agents you run inside Agent Mesh and can be delegated tasks the same way.

This page covers how to bring an external A2A agent into your deployment from the Agent Mesh UI, choose the A2A version Agent Mesh uses with it, and check the signature of its agent card. For the wire format the agent and Agent Mesh use to communicate, see [Agent-to-Agent Protocol](../../concepts/a2a-protocol.md).

## When to Connect an External Agent

Connecting an external agent is the right choice when the external service already speaks A2A over HTTPS, for example a vendor's hosted analytics agent, and you want your orchestrator and peer agents to delegate to it without any HTTPS integration work. The agent runs on infrastructure you do not control, yet appears in agent-card discovery and accepts the standard peer delegation calls as if it were running inside Agent Mesh.

It is the wrong choice when the external service is a generic HTTP API rather than an A2A agent. For that, configure an OpenAPI tool instead.

Connect the agent through an Agent Link Entrypoint instead when your team builds it in Python with a framework such as LangChain, LangGraph, the OpenAI Agents SDK, Google Agent Development Kit (ADK), CrewAI, Strands Agents, or Microsoft Agent Framework, and it does not run an A2A server. An agent that connects this way is a *link agent*:

- It opens one WebSocket connection to Agent Mesh with the Agent Mesh Link SDK (`sam-link-sdk`).
- Agent Mesh shows its model calls, tool calls, token usage, and approval requests on the **Activities** page and in the chat, as it does for an agent inside Agent Mesh.

For more information, see [Agent Link Entrypoints (Early Access)](../entrypoints/agent-link/index.md).

The following table contrasts a connected external agent, a link agent, and an agent you author and run inside Agent Mesh.

| Aspect | External Agent | Link Agent | Agent |
|---|---|---|---|
| Transport to the external code | A2A over HTTPS; Agent Mesh calls the agent | WebSocket; the agent connects to the Agent Link Entrypoint | A2A over Solace event mesh |
| Where the agent runs | Outside Agent Mesh, on infrastructure you do not control | Outside Agent Mesh, anywhere that reaches Agent Mesh over HTTPS | Inside Agent Mesh, on the runtime you deploy |
| Authentication | The Platform service stores credentials for the external agent and presents them on every call | The agent presents its own token; Agent Mesh stores only the token's SHA-256 digest | Not applicable, the agent is part of your deployment |
| How you configure it | The Agent Mesh UI wizard or the Platform service REST API | Declarative configuration, the Platform service REST API, or the runtime configuration of the Entrypoint Executor | The Agent Mesh UI or declarative configuration |
| Steps visible in Agent Mesh | The status updates and answer the external agent streams back | Each model call, tool call, and token count the agent reports, plus its approval requests and questions | Each model call and tool call, plus approval requests and questions |
| Discoverability to peers | Appears in agent-card discovery like an agent inside Agent Mesh | Appears in agent-card discovery while connected, or while asleep for a request-driven agent | Appears in agent-card discovery directly |
| Use case | Third-party, partner, or legacy A2A agents | Agents your teams build with an agent framework outside Agent Mesh | Agents you author |

## How External Agent Connections Work

When you connect an external agent, the Platform service stores an external-agent record (the URL, agent card location, and the credentials needed to call it) and stands up a proxy that bridges two transports:

- A2A over HTTPS, used by the external agent.
- A2A over the Solace event mesh, used by every agent inside your deployment.

The proxy fetches the external agent's card so other agents can discover it, forwards task requests from the event broker to the external agent's HTTPS endpoint, and streams responses back onto the event broker. Heartbeats and discovery work the same way they do for an agent running inside Agent Mesh, so peer agents and the orchestrator do not need to know that the agent is external.

```mermaid
flowchart LR
  peer[Peer Agent in the Agent-Workflow Executor]
  broker[(Solace Event Mesh)]
  proxy[A2A Proxy]
  ext[External A2A Agent]

  peer -->|publish task| broker
  broker -->|subscribe| proxy
  proxy -->|HTTPS task| ext
  ext -->|HTTPS response| proxy
  proxy -->|status and result| broker
  broker -->|stream| peer
```

The proxy resolves artifact references between the artifact store in your deployment and what the external agent expects, and it handles authentication against the external agent using the credentials you supply.

## A2A Versions and Agent Card Signatures

The proxy supports two versions of the A2A protocol for external agents: A2A 1.0 and the older A2A 0.3. You can let the proxy choose the version from the agent card or select one version. The proxy can also check the agent card's signature against keys you trust and, if you require a signed card, send the agent no tasks until a card passes the check.

### A2A Versions

An agent card lists the interfaces where the agent accepts tasks. Each interface pairs an A2A version with a protocol binding. The proxy uses these interfaces, in this order of preference:

1. A2A 1.0 over JSON-RPC
2. A2A 1.0 over HTTP+JSON
3. A2A 0.3 over JSON-RPC

The proxy does not use gRPC interfaces or A2A 0.3 over HTTP+JSON. When the card has a top-level URL, the proxy also treats that URL as an A2A 0.3 JSON-RPC interface, so such a card always offers at least A2A 0.3.

The **A2A Version** setting determines which of those interfaces the proxy can choose.

| Setting | Behavior |
|---|---|
| **Automatic** | This value is the default. The proxy uses the highest version that both the agent card and Agent Mesh support. |
| **A2A 1.0** | The proxy uses only A2A 1.0. If the agent card offers no A2A 1.0 interface, the proxy does not accept the card, and the agent does not reach **Running** status. |
| **A2A 0.3** | The proxy uses only A2A 0.3. Select this version for an agent whose A2A 1.0 interface does not work yet. |

With **Automatic**, the proxy also follows these rules:

- If an A2A 1.0 interface returns a version-not-supported error, the proxy retries once over the agent's A2A 0.3 interface.
- For an agent without an agent card, the proxy uses A2A 0.3, because it has no card that lists the versions the agent supports.

A2A 0.3 still works, but Solace recommends A2A 1.0 when the external agent offers it. The Agent Mesh UI labels an agent that the proxy reaches over A2A 0.3 as **Older Version**.

### Agent Card Signatures

An agent card can carry signatures in the JSON Web Signature format. Two settings control how the proxy checks them:

- **Trusted JWKS URLs** — This setting lists up to 10 URLs of JSON Web Key Sets (JWKS) whose keys can sign the agent card. When you set at least one, the proxy accepts a signed card only when a key from one of these key sets verifies one of its signatures.
- **Require Signed Card** — With this setting, the proxy refuses a card that carries no signature. This setting requires at least one trusted JWKS URL.

In the Agent Mesh UI, selecting **Require Signed Card** shows the **Trusted JWKS URLs** field. To set trusted JWKS URLs without requiring a signed card, use the REST API, as described in [Setting the A2A Version and Agent Card Trust](./cli.md#setting-the-a2a-version-and-agent-card-trust).

The proxy accepts a card when it fetches the card, the card offers an interface that the **A2A Version** setting allows, and, if you set trusted JWKS URLs, the card passes the signature check.

The proxy checks the card each time it fetches it. After the proxy has accepted a card, it reports one of the outcomes in the following table. Before the proxy has accepted a card, a card that fails the check is reported as described in [Before the Proxy Accepts a Card](#before-the-proxy-accepts-a-card).

| Outcome | Meaning |
|---|---|
| **Verified** | A key from a trusted key set verified the card's signature. |
| **Unsigned** | The card carries no signature, and **Require Signed Card** is not set. The proxy accepts the card. |
| **Not checked** | No trusted JWKS URLs are set, so the proxy does not check the signature. |
| **Refused** | The latest card failed the check after an earlier card passed it. The proxy sends no tasks to the agent and answers each task with an error until a card passes the check. |

A card fails the check in any of these cases:

- None of the card's signatures verifies with a key from the trusted key sets.
- The card carries more than eight signatures or a malformed signature list.
- The card carries no signature, and **Require Signed Card** is set.

The proxy fetches and checks the card again periodically, so a refused agent recovers after the agent's owner fixes the card or the key set, and you do not need to deploy the agent again.

:::warning
Without **Require Signed Card**, if someone removes the signatures from a card, the proxy accepts the card as unsigned. To protect against a forged agent card, set **Require Signed Card**.
:::

:::note
A signature proves which key signed the card, not when it was signed or for which agent. An older card, or another agent's card, signed by a trusted key also verifies.
:::

For more information about how the proxy fetches trusted key sets and what happens before it accepts a card, see [How the Proxy Checks Agent Cards](#how-the-proxy-checks-agent-cards).

## Connecting an External Agent

You connect an external agent from the **Agents** page (**Builder** > **Agents**) of the Agent Mesh UI by selecting **Add Agent** > **Connect External Agent**. The wizard has three steps: provide the agent location, enter additional information, and review the agent before connecting.

### Step 1: Provide Agent Location

The first step collects the agent's URL, where to find its agent card, and the credentials needed to fetch that card.

#### Agent URL

Enter the base URL where the external agent is hosted (for example, `https://external-agent.example.com`). It must be a valid URL and at most 2,048 characters. The proxy uses this URL as the root for task invocations.

#### Agent Card Location

The agent card is a JSON document that describes the external agent's name, description, supported skills, and input and output modes. Choose where the proxy looks for it:

| Option | When to choose it |
|---|---|
| **Well-known URI** | The agent publishes its card at `/.well-known/agent-card.json` relative to the agent URL. This is the standard A2A location and is the most common choice. |
| **Custom** | The agent publishes its card at a different URL. You then enter the full URL to the card. |
| **No Agent Card** | The external agent does not publish a card. You enter the agent's name, description, skills, and communication modes manually in the next step. |

If you select **Well-known URI**, the wizard fills in the agent card URL from your agent URL automatically. If you select **Custom**, enter the URL to the agent card directly.

#### Agent Card Authentication

If the agent card endpoint requires credentials to access, configure them in this section. Four authentication types are supported, matching what the A2A proxy can present at request time:

| Authentication Type | What the proxy sends |
|---|---|
| **No Authentication** | No credential header is added. Use when the agent card is publicly accessible. |
| **Static Bearer Token** | An `Authorization: Bearer <token>` header on every request. Token length is validated to be 8-512 characters. |
| **Static API Key** | An `X-API-Key: <value>` header on every request. |
| **OAuth 2.0 Client Credentials** | The proxy fetches an access token from your OAuth 2.0 token URL using the client ID, client secret, and optional scope you provide, then sends it as a bearer token. |

#### Agent Card Headers

If the agent card endpoint requires additional HTTP headers, such as a tenant identifier or an API version selector, add them as key-value pairs in the **Agent Card Headers** section. These headers are sent with the card-fetch request only.

#### Fetching the Agent Card

After you enter the location and credentials, select **Fetch Agent Card**. The Platform service calls the external agent on your behalf and validates the response. On failure, an error message explains what went wrong; fix the issue and try again.

On success, the wizard shows a banner with the agent's name from the fetched card and these card details:

- **Supported interfaces** — This line lists the A2A versions and protocol bindings that the card offers and Agent Mesh can use, most preferred first, for example "A2A 1.0 over JSON-RPC, A2A 0.3 over JSON-RPC". The banner omits this line when the card offers none.
- **Card signature** — This line shows **Signed** when the card carries at least one signature, or **Not signed** when it carries none.

The wizard does not verify the card's signature. After deployment, the proxy verifies it against the trusted JWKS URLs that you set in Step 2.

The wizard also shows a warning below the banner in two cases:

- The card offers no A2A interface that Agent Mesh can use. The proxy cannot accept the card, and the agent does not reach **Running** status, until its owner adds an A2A 1.0 or A2A 0.3 interface to the card.
- The card offers only A2A 0.3. The agent works, but Solace recommends that you ask its owner for an A2A 1.0 interface.

For more information about how the proxy chooses among the supported interfaces, see [A2A Versions](#a2a-versions).

:::note
If you select **No Agent Card**, the wizard skips the fetch step. You provide the agent's identity information in Step 2 instead.
:::

### Step 2: Enter Additional Information

The second step configures how the agent appears in your deployment and how the proxy authenticates when invoking tasks.

#### Agent Display Name

When the agent has a card, the wizard shows the external agent's name as read-only and uses it as the default display name. Select **Customize** to enter a different name to display inside your deployment, or **Reset to Default** to restore the card's name. Display name is validated as 3-40 characters.

If the wizard detects that another agent in Agent Mesh already uses your chosen name, it shows a warning. You can still proceed with a duplicate name, but unique names make it easier for other members of your organization to find the correct agent. If the name collides with an existing external agent in the same deployment, the Platform service returns an error when you try to connect; enter a different name and try again.

If you selected **No Agent Card** in Step 1, you enter the agent's name and description manually. The name becomes the identifier other agents use when delegating tasks.

#### Skills and Communication Modes

When the agent has a card, the wizard reads the skills and communication modes it declares and displays them for reference.

When the agent has no card, you define them yourself:

- Add a skill for each capability the external agent provides. Each skill takes a name and a description; the description helps the orchestrator decide when to delegate tasks to this agent.
- Select the input modes (**text**, **file**) the agent accepts.
- Select the output modes (**text**, **file**) the agent can produce.

#### Authentication Details

Configure the credentials the proxy uses when invoking tasks on the external agent. These credentials are stored separately from the agent card credentials and can differ, because many agents serve their card on a public endpoint but require authentication for task calls.

The available authentication types are the same as for the agent card: **No Authentication**, **Static Bearer Token**, **Static API Key**, or **OAuth 2.0 Client Credentials**.

#### A2A Protocol

Select which A2A version the proxy uses with the agent and, for an agent with an agent card, whether the proxy checks the card's signature. For more information, see [A2A Versions and Agent Card Signatures](#a2a-versions-and-agent-card-signatures).

The section has the following fields.

| Field | Description |
|---|---|
| **A2A Version** | Select **Automatic** (the default), **A2A 1.0**, or **A2A 0.3**. For an agent that has no agent card but supports A2A 1.0, select **A2A 1.0**, because **Automatic** uses A2A 0.3 for such an agent. |
| **Require Signed Card** | Select this checkbox to have the proxy refuse a card that is unsigned or not signed by a key from the trusted JWKS URLs. Selecting it shows the **Trusted JWKS URLs** field. |
| **Trusted JWKS URLs** | Enter one JWKS URL per line, for example `https://agent.example.com/.well-known/jwks.json`. The field is required when **Require Signed Card** is selected. |

For an agent without an agent card, the section shows only **A2A Version**.

The **Trusted JWKS URLs** field accepts up to 10 URLs, and each URL must meet these requirements:

- It uses `https`, or `http` on a loopback host such as `localhost`.
- It is at most 2,048 bytes long.

Clearing **Require Signed Card** also clears the trusted JWKS URLs, so the proxy no longer checks signatures.

To check signatures while still accepting unsigned cards, set `trustedCardJwksUrls` without `requireSignedCard` through the REST API, as described in [Setting the A2A Version and Agent Card Trust](./cli.md#setting-the-a2a-version-and-agent-card-trust). An agent saved that way is an exception to this clearing behavior: when you edit it, the wizard shows and keeps its trusted JWKS URLs. To stop checking signatures for such an agent, empty the **Trusted JWKS URLs** field, save, and deploy the agent again.

#### Task Headers

If the external agent requires additional HTTP headers on task requests, such as a routing or correlation header, add them as key-value pairs. These headers are sent with every task invocation.

### Step 3: Review Agent

The final step shows a read-only summary of the configuration. Verify each section before connecting:

- The agent URL and agent card location.
- The display name and description.
- The skills and communication modes.
- The task invocation authentication type.
- The A2A version, the interfaces the fetched card supports, the trusted JWKS URLs, and whether a signed card is required.
- Any custom headers.

Use **Back** to return to a previous step if you need to change anything. When the configuration is correct, select one of the following:

- **Connect Agent** creates the external-agent record without deploying it. The agent appears in the agent list with deployment status **Not Deployed**.
- **Connect and Deploy** creates the external-agent record and deploys it in one action. If the deploy step fails, the agent is still created; the wizard tells you to retry the deploy from the agent row rather than re-running the connect.

## Deploying and Managing External Agents

After you connect an external agent, it shows up in the agent list with deployment status **Not Deployed**. Other agents can only discover and call the external agent after it is deployed.

Deploying an external agent uses the same flow as any other agent. From the agent row, select **Deploy**. The Platform service asks the Agent-Workflow Executor to start an A2A proxy instance for the agent, the proxy publishes the agent card to the event broker after it accepts a card, and the agent moves to **Deployed** status. For more information, see [Before the Proxy Accepts a Card](#before-the-proxy-accepts-a-card).

To change the configuration of a connected agent, for example to rotate a credential, add a header, or change the display name, open the agent from the agent list. The detail page exposes **Edit**, which reopens the same three-step wizard pre-populated with the agent's current configuration. After saving, the detail page shows an Info indicator with the tooltip "Undeployed changes": the configuration has changed but the deployed proxy is still running the old configuration. Select **Deploy** on the detail page to make the changes effective.

You can delete an external agent from the detail page only when it is not deployed. **Undeploy** it first, then delete.

### A2A Protocol Details on the Agent Page

The agent's detail page has an **A2A Protocol** section that shows the protocol settings and, after deployment, what the proxy reports. A change to the A2A version or the card signature settings takes effect only after you deploy the agent again.

The section shows the following fields.

| Field | What it shows |
|---|---|
| **A2A Version** | The A2A version setting: **Automatic**, **A2A 1.0**, or **A2A 0.3**. |
| **Supported Interfaces** | The interfaces that the agent card offers and Agent Mesh can use, read with the stored credentials. The field shows **No A2A interface the agent mesh can use** when the card offers none. |
| **Interface In Use** | The A2A version and protocol binding that the deployed proxy uses, for example **A2A 1.0 over JSON-RPC**, with an **Older Version** label for A2A 0.3. The field shows **Not reported yet** until the proxy publishes its card. |
| **Trusted JWKS URLs** | The trusted JWKS URLs, or **None: the card signature is not checked**. |
| **Require Signed Card** | Whether a signed card is required: **Yes** or **No**. |
| **Card Signature** | The outcome of the latest signature check: **Verified**, **Unsigned**, **Not checked**, or **Refused: tasks are not sent to the agent**. Until the proxy reports an outcome, the field explains that Agent Mesh has not accepted a card yet when trusted JWKS URLs are set, and shows **Not checked** otherwise. |

Some fields appear only in certain cases:

- **Supported Interfaces** appears only when the page fetched the agent card.
- **Interface In Use** appears only for a deployed agent.
- **Trusted JWKS URLs** and **Require Signed Card** appear only for an agent with an agent card.
- **Card Signature** appears only for a deployed agent with an agent card.

The side panel that opens when you select the agent, on the **Agents** page or on the **Agent Mesh** page, also shows **Interface In Use** after the proxy reports it.

When a card fails the check after an earlier card passed it, the detail page and the side panel that opens from the **Agents** page show the warning "The agent card failed its signature check, so no tasks are sent to this agent. Check the agent's card signature and the Trusted JWKS URLs. The card is checked again automatically." For more information about resolving a refused card, see [Agent Card Signature Refused](#agent-card-signature-refused).

### Status for Agents Without Agent Cards

For an external agent with an agent card, the deployed proxy fetches the card from the agent and republishes it periodically. Each republished card is the agent's heartbeat. When the agent stops responding, the proxy stops republishing the card after three failed fetches in a row. The Platform service uses those heartbeats to show whether the proxy and the external agent are reachable, and the agent appears under the **Deployed** tab with **Running** status.

External agents configured with **No Agent Card** have no card for the proxy to fetch. The proxy publishes a card built from the details you entered in the wizard, so the agent page can show the A2A interface that the proxy uses. That card does not show whether the external agent itself is reachable.

When you deploy one of these agents, it appears under the **Deployed** tab with **Registered** status. **Registered** means the proxy is configured and the agent record exists, but the Platform service cannot independently verify that the external agent is running.

:::warning
Registered status does not confirm that the external agent is reachable. If task invocations fail, check the external agent's own logs and the proxy logs. The Platform service itself cannot detect the failure, because the proxy has no card to fetch from the external agent and republishes the card that it builds whether or not the external agent responds.
:::

## How the Proxy Checks Agent Cards

This section describes how the proxy fetches trusted key sets and what happens before the proxy accepts an agent card.

### Trusted Key Sets

The proxy fetches each trusted key set under these rules:

- It verifies the key set's TLS certificate against the system truststore.
- It sends none of the agent card or task credentials.
- It does not follow redirects, so each URL must name the key set itself.
- It accepts a key set of at most 64 KiB.
- It caches each key set for 5 minutes.
- Because the proxy checks the card about once a minute by default, it accepts a key that the signer removed from the key set for up to about 6 minutes.
- It fetches a cached key set again when no signature verifies against it, at most once a minute, to obtain a rotated key.
- It ignores a `jku` header in a signature. Keys come only from the trusted JWKS URLs.
- It honors the `HTTPS_PROXY`, `HTTP_PROXY`, and `NO_PROXY` environment variables of the Agent-Workflow Executor, which runs the proxy.
- It never uses a proxy for loopback hosts.

Setting `HTTPS_PROXY`, `HTTP_PROXY`, or `NO_PROXY` on the Platform service has no effect on this check, because the Platform service does not fetch key sets.

If the proxy cannot fetch a trusted key set and none of the fetched key sets holds a key that the card's signatures name, the proxy cannot verify the card. What happens next depends on the agent's state:

- If the proxy has accepted a card since it started and has not refused one since, it keeps using that card, and the agent shows as **Degraded** because the proxy could not fetch a trusted key set.
- If the proxy has not accepted a card since it started, the agent does not reach **Running** status. For more information, see [Before the Proxy Accepts a Card](#before-the-proxy-accepts-a-card).
- If the proxy accepted a card earlier and has since refused one, the agent keeps showing the refused outcome until a card passes the check, and the key set failure appears only in the proxy log.

In every case, the proxy log names each failing key set by its position in the list.

### Before the Proxy Accepts a Card

The proxy starts without an accepted card on a first deployment, on a deployment that updates the agent, and when it restarts. Until it accepts a card, the proxy publishes no card for the agent, the agent does not reach **Running** status, and the REST API reports `remoteProtocol` as `null`.

Until it accepts a card, the proxy forwards tasks to the agent only when **Require Signed Card** is not set. In that case, the proxy forwards tasks without having checked the card's signature. With **Require Signed Card** set, the proxy answers each task with an error that says the agent has no agent card with a verified signature yet.

The proxy stays in this state in any of these cases:

- The proxy cannot fetch the card.
- The card offers no interface that the **A2A Version** setting allows.
- The card fails the signature check.
- The proxy cannot check the card because it cannot fetch a trusted key set.

A card that fails the check in this state is not reported as **Refused**. The proxy log reports it, and **Card Signature** on the agent page explains that Agent Mesh has not accepted a card yet.

The proxy fetches and checks the card again periodically. After the agent's owner fixes the card or the key set, the proxy leaves this state, and you do not need to deploy the agent again.

A change to a setting in Agent Mesh, such as **A2A Version** or **Trusted JWKS URLs**, takes effect only after you deploy the agent again.

For more information about identifying which case applies, see [Troubleshooting](#troubleshooting).

## Troubleshooting

### Agent Card Fetch Fails

**Symptom:** Selecting **Fetch Agent Card** returns an error in the wizard, or editing an existing agent shows a banner that the card could not be loaded from stored credentials.

**Most likely cause:** The agent card URL is wrong, the agent is not running, or the authentication configuration is missing or incorrect for the agent card endpoint. The Platform service blocks loopback and private-network addresses by default, including an agent on `localhost` in desktop mode. It also connects directly and ignores any proxy configuration.

**Solution:** Verify that the agent URL is reachable from Agent Mesh, that the agent card URL resolves to a valid agent card JSON document, and that the credentials you entered match what the external agent expects. If the agent uses **OAuth 2.0 Client Credentials**, confirm that the token URL is HTTPS and that the client ID and secret are valid. If you are editing an agent and the auto-fetch fails, the stored credentials may be stale; re-enter them and select **Fetch Agent Card** to retry. For an agent on a private network, you can set `SAM_PLATFORM_ALLOW_PRIVATE_MCP` to `true`, which has security implications. For more information about the security implications, see [Connectivity](../../reference/env-vars.md#connectivity).

### Duplicate Name Warning

**Symptom:** The wizard shows a warning that the name is already used by another agent in Agent Mesh.

**Most likely cause:** The display name you entered matches the name of another agent, one you run inside Agent Mesh or one connected externally, that is already visible in your deployment.

**Solution:** Change the display name to something unique. You can proceed with a duplicate name from the wizard, but if the conflict is with another external agent in the same deployment, the Platform service rejects the connect with a conflict error and you must enter a different name.

### Authentication Errors During Task Invocation

**Symptom:** The agent connects successfully and deploys, but tasks delegated to it fail with an authentication error from the external agent.

**Most likely cause:** The task invocation authentication is configured incorrectly. The agent card authentication and task invocation authentication are stored separately, so credentials that work for fetching the card do not necessarily work for calling tasks.

**Solution:** Open the agent from the agent list, select **Edit**, and check the **Authentication Details** section in Step 2. Confirm that the authentication type matches what the external agent expects for task endpoints. After saving, redeploy the agent so the proxy picks up the new credentials.

:::warning
The agent card credentials and task invocation credentials are independent. Fixing one does not fix the other. If both endpoints require authentication, configure both.
:::

### Agent Does Not Reach Running Status

**Symptom:** The agent deploys but never reaches **Running** status, and the proxy logs report that the agent card fetch failed.

**Most likely cause:** The agent does not reach **Running** status for one of these reasons:

- The **A2A Version** setting names a version that the agent card offers no interface for.
- The card offers no interface that Agent Mesh can use: it has no top-level URL and lists only interfaces such as gRPC.

**Solution:** Perform these steps:

1. Open the agent, select **Edit**, and select **Fetch Agent Card**. The success banner lists the card's supported interfaces, and a warning appears when the card offers no A2A interface that Agent Mesh can use. The agent page also shows the interfaces in the **Supported Interfaces** field.
2. If the card lists interfaces, set **A2A Version** to **Automatic** or to a version that the card lists, save, and deploy the agent again.
3. If the card lists no usable interface, ask the agent's owner to add an A2A 1.0 or A2A 0.3 interface.

For more information about the states that keep an agent from reaching **Running** status, see [Before the Proxy Accepts a Card](#before-the-proxy-accepts-a-card). If you set trusted JWKS URLs, the card signature or the key sets can also keep the agent from reaching **Running** status. For more information, see [Agent Card Signature Refused](#agent-card-signature-refused) and [Trusted Key Set Cannot Be Fetched](#trusted-key-set-cannot-be-fetched).

### Agent Card Signature Refused

**Symptom:** The proxy log reports that the agent card failed its signature policy, and the agent page shows one of these outcomes:

- After a card passed the check earlier, a warning states that the agent card failed its signature check, **Card Signature** shows **Refused: tasks are not sent to the agent**, and tasks delegated to the agent fail with an error.
- Before the proxy has accepted a card, the agent does not reach **Running** status, and **Card Signature** explains that Agent Mesh has not accepted a card yet. For more information, see [Before the Proxy Accepts a Card](#before-the-proxy-accepts-a-card).

**Most likely cause:** The card failed the check for one of these reasons:

- The card is signed by a key that none of the trusted key sets holds, for example because the signer rotated its key and has not yet published the new key in its key set.
- A trusted JWKS URL points at the wrong key set.
- A signature has no key ID (`kid`) in its protected header. The proxy ignores such a signature.
- The card was changed after it was signed, or the key under the signature's `kid` does not match the signature.
- A signature uses an algorithm the proxy does not accept. The proxy accepts ES256, ES384, ES512, RS256, RS384, RS512, and EdDSA.
- The card is unsigned and **Require Signed Card** is selected.
- The card carries more than eight signatures or a malformed signature list.

**Solution:** Compare the key ID (`kid`) that each signature names with the keys published at each trusted JWKS URL:

1. Read the `kid` of each signature. Each entry in the card's `signatures` list carries the `kid` in its `protected` header, a Base64url-encoded JSON object; decode it to read the `kid`.
2. Open each trusted JWKS URL to see the `kid` of every key it publishes.
3. If a URL is wrong, open the agent, select **Edit**, correct **Trusted JWKS URLs**, save, and deploy the agent again.
4. If a signature has no `kid`, or the `kid` matches a published key and the card still fails, ask the signer to sign the exact card that the agent serves, with a `kid` in the protected header and an accepted algorithm.
5. If the signer must fix the card or the key set, you do not need to deploy the agent again. The proxy fetches and checks the card again periodically, and starts sending tasks again after a card passes the check.

### Trusted Key Set Cannot Be Fetched

**Symptom:** After the proxy has accepted a card, the deployed agent shows as **Degraded** because the proxy could not fetch the key set at one or more trusted JWKS URLs. Before the proxy has accepted a card, the agent does not reach **Running** status instead. For more information, see [Before the Proxy Accepts a Card](#before-the-proxy-accepts-a-card). The proxy logs a warning that names each failing key set by its position in the list and gives the reason it failed.

**Most likely cause:** The proxy could not fetch a trusted key set for one of these reasons:

- The trusted JWKS URL is unreachable.
- The trusted JWKS URL answers with a status other than 200.
- The trusted JWKS URL redirects to another URL.
- The trusted JWKS URL returns more than 64 KiB.
- The trusted JWKS URL does not return a JSON Web Key Set.
- The key set is served over HTTPS with a certificate from a private certificate authority (CA) that the system truststore does not hold.

**Solution:** Open each trusted JWKS URL and confirm that it returns the key set itself, without a redirect. For a certificate from a private CA, add the CA to the system truststore of the Agent-Workflow Executor container or host, which runs the proxy. On Linux, you can point `SSL_CERT_FILE` or `SSL_CERT_DIR` at a PEM file or directory that holds the private CA. For more information, see [Proxy and TLS Environment Variables](../../administering/tls.md#proxy-and-tls-environment-variables).

## Access Control

External agent connections are gated by the same scopes as the rest of Agent Builder:

| Scope | What it allows |
|---|---|
| `agent_builder:*:create` | Connect a new external agent, including the **Fetch Agent Card** endpoint that previews a card before the agent is saved. |
| `agent_builder:*:read` | List external agents, view the detail page, and read the stored configuration. |
| `agent_builder:*:update` | Edit a connected agent, including rotating credentials, headers, and display name. |
| `agent_builder:*:delete` | Delete an undeployed external agent. |
| `agent_builder:*:deploy` | Deploy or undeploy an external agent, and apply changes to a deployed agent with the `update` deployment action, including through `POST /api/v2/platform/agentDeployments`. |

A role grant of `agent_builder:*:*` covers all five. See [RBAC Reference](../../reference/rbac-reference.md) for the full grammar and for how to assign these scopes to roles and users.

## Connecting External Agents Without the Agent Mesh UI

Unlike agents you author, external agents are not managed through declarative config; there is no `sam config` path or `kind` for an external agent. To connect one outside the Agent Mesh UI, call the Platform service REST API directly. The REST API also sets the A2A version and the agent card signature settings, and reports the interface and signature outcome of a deployed agent. For more information, see [Connecting External Agents with the CLI](./cli.md).

## Next Steps

- For the wire format the proxy speaks to the external agent and to the rest of Agent Mesh, see [Agent-to-Agent Protocol](../../concepts/a2a-protocol.md).
- To author an agent that runs inside the Agent-Workflow Executor, the counterpart to connecting one that runs outside, see [Creating Agents](../agents/index.md).
- To connect an agent built with an agent framework that does not implement A2A, see [Agent Link Entrypoints (Early Access)](../entrypoints/agent-link/index.md).
