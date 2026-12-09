---
published: true
title: Connecting External Agents with the CLI
description: Connect an external agent and set its A2A version and agent card signature checks with sam api, because external agents are not declarative config.
sidebar_position: 2
type: howtoguide
tags: [product:agent-mesh]
---

# Connecting External Agents with the CLI

External agents are not managed through declarative config. Unlike agents you author, an external agent is an Agent-to-Agent (A2A) proxy connection that skips the YAML round-trip: there is no `kind` for one, and `sam config` does not create, export, or reconcile external agents.

Connect and manage external agents from the Solace Agent Mesh UI instead, as described in [Connecting External Agents](./index.md). For automation, the Platform service also exposes external-agent endpoints under `/api/v2/platform/remoteAgents` that you can call with `sam api`. For more information, see [sam api](../../reference/cli.md#sam-api).

:::note
The external-agent endpoints are not part of the published API reference, so their paths and response structures can change in a later release.
:::

## Setting the A2A Version and Agent Card Trust

The create (`POST /api/v2/platform/remoteAgents`) and replace (`PUT /api/v2/platform/remoteAgents/{id}`) requests accept three fields that match the **A2A Protocol** section of the Agent Mesh UI wizard. For more information about how the proxy applies them, see [A2A Versions and Agent Card Signatures](./index.md#a2a-versions-and-agent-card-signatures).

The following table describes the fields.

| Field | Type | Default | Description |
|---|---|---|---|
| `protocolVersion` (**A2A Version**) | String | `auto` | The A2A version the proxy uses with the agent: `auto` (the highest version that both the agent card and Agent Mesh support), `v1_0` (A2A 1.0), or `v0_3` (A2A 0.3). |
| `trustedCardJwksUrls` (**Trusted JWKS URLs**) | Array of strings | Empty | The URLs of the JSON Web Key Sets (JWKS) whose keys can sign the agent card. With at least one URL, the proxy accepts a signed card only when a key from these key sets verifies it; leaving the field out skips the signature check. |
| `requireSignedCard` (**Require Signed Card**) | boolean | `false` | When `true`, the proxy refuses an agent card that carries no signature, and sends no task until it accepts a signed card. This field requires at least one URL in `trustedCardJwksUrls`. |

The `trustedCardJwksUrls` field has these limits:

- It accepts up to 10 URLs.
- Each URL is an absolute URL that uses `https`, or `http` on a loopback host such as `localhost`.
- Each URL is at most 2,048 bytes long.

You cannot set `trustedCardJwksUrls` or `requireSignedCard` when `agentCardLocation` is `none`, because both check a fetched agent card.

Unlike the Agent Mesh UI wizard, the REST API lets you set `trustedCardJwksUrls` without `requireSignedCard`. The proxy then verifies a signed card against the trusted key sets but still accepts an unsigned card.

The following example shows a request body that connects an agent, keeps the default A2A version, and requires a card signed by a key from one trusted key set:

```json
{
  "name": "Shipping tracker",
  "agentUrl": "https://agents.example.com/a2a/shipping",
  "agentCardLocation": "well_known",
  "agentAuthConfig": {"type": "none"},
  "protocolVersion": "auto",
  "trustedCardJwksUrls": ["https://agents.example.com/.well-known/jwks.json"],
  "requireSignedCard": true
}
```

To create the agent from that body, save it as `remote-agent.json` and run the following command. The command stores the `id` of the new agent in `AGENT_ID`:

```bash
AGENT_ID=$(sam api -X POST /api/v2/platform/remoteAgents --input remote-agent.json --jq .data.id)
```

Creating the agent does not deploy it. Deploy it from the agent page in the Agent Mesh UI, as described in [Deploying and Managing External Agents](./index.md#deploying-and-managing-external-agents), or send a deployment request for the agent's `id`:

```bash
sam api -X POST /api/v2/platform/agentDeployments --field agentId="$AGENT_ID" --field action=deploy
```

A change to `protocolVersion`, `trustedCardJwksUrls`, or `requireSignedCard` takes effect only after you deploy the agent again. Send the deployment request with `action` set to one of these values:

- Use `update` for an agent that is already deployed. The request is rejected unless the agent is deployed or its last deployment failed.
- Use `deploy` for an agent that is not deployed.

For more information about checking that the proxy accepted the card, see [Checking the Interface and Signature Outcome of a Deployed Agent](#checking-the-interface-and-signature-outcome-of-a-deployed-agent).

:::warning
A replace request (`PUT`) replaces the whole agent and clears or resets any optional field that you leave out. For example:

- A replace that omits `trustedCardJwksUrls` stops the signature check.
- A replace that omits `requireSignedCard` sets it to `false`.
- A replace that omits `protocolVersion` resets it to `auto`.

An authentication secret that you leave out, send empty, or send as `<REDACTED>` is kept when the replace keeps the authentication type. If the replace changes where the secret is sent, such as the agent URL or the agent card URL, send the secret again, or the request fails.
:::

Send every field you want to keep in a replace request. The request rejects fields that appear only in responses, such as `remoteProtocol` (described in [Checking the Interface and Signature Outcome of a Deployed Agent](#checking-the-interface-and-signature-outcome-of-a-deployed-agent)), so build the body from the request fields instead of sending a get response back unchanged.

## Checking the Card Before You Connect

The fetch card request (`PUT /api/v2/platform/remoteAgents/fetchCard`) reads an agent card before you save the agent, as **Fetch Agent Card** does in the wizard. Its response includes two fields about the card, described in the following table.

| Field | Type | Description |
|---|---|---|
| `interfaces` | Array of objects | The A2A versions and protocol bindings that the card offers and Agent Mesh can use. Each version and binding pair appears once, most preferred first. Each object has a `version` (`v1_0` or `v0_3`) and a `binding` (`jsonrpc` or `http_json`). The array is empty only when the card has no top-level URL and lists interfaces, none of which Agent Mesh can use. |
| `signed` | boolean | The value is `true` when the card carries at least one signature. The request does not verify the signature. |

The wizard shows these fields as **Supported interfaces** and **Card signature**.

The following example fetches a card and shows only those two fields:

```bash
sam api -X PUT /api/v2/platform/remoteAgents/fetchCard \
  --field agentCardUrl=https://agents.example.com/.well-known/agent-card.json \
  --jq '.data | {interfaces, signed}'
```

A get request with `?expand=card` (`GET /api/v2/platform/remoteAgents/{id}?expand=card`) returns the same two fields in `cardData`, read with the agent's stored credentials.

## Checking the Interface and Signature Outcome of a Deployed Agent

A get or list response carries `remoteProtocol`, which reports how the deployed proxy reaches the agent, as the proxy last published it.

The following table describes the fields of `remoteProtocol`.

| Field | Type | Description |
|---|---|---|
| `selectedVersion` | String | The A2A version in use: `v1_0` (A2A 1.0) or `v0_3` (A2A 0.3). |
| `binding` | String | The protocol binding in use: `jsonrpc` or `http_json`. |
| `deprecated` | boolean | The value is `true` when the selected version is the older A2A 0.3. The agent still works, but Solace recommends moving it to A2A 1.0 when the agent offers it. |
| `cardSignature` | String | The outcome of the latest signature check: `verified` (a trusted key signed the card), `unsigned` (the card carries no signature), `unchecked` (no trusted JWKS URLs are set), or `refused` (the latest card failed the check after an earlier card passed it, so the proxy sends no tasks to the agent). |

For an agent whose `agentCardLocation` is `none`, the proxy fetches no card, so `remoteProtocol` reports `jsonrpc` at the version that `protocolVersion` names and a `cardSignature` of `unchecked`. With `auto`, that version is A2A 0.3, so `deprecated` is `true` and the Agent Mesh UI labels the agent **Older Version**.

Until the proxy has accepted a card, `remoteProtocol` is `null`. The proxy starts without an accepted card on a first deployment, on a deployment with the `update` action, and when it restarts. For more information, see [Before the Proxy Accepts a Card](./index.md#before-the-proxy-accepts-a-card).

The Agent Mesh UI shows `selectedVersion` and `binding` together as **Interface In Use**, and `cardSignature` as **Card Signature**, with `unchecked` shown as **Not checked**.

The following example shows the interface and signature outcome of one agent, where `AGENT_ID` is the `id` that the create command stored, or the `id` in a list response:

```bash
sam api "/api/v2/platform/remoteAgents/$AGENT_ID" --jq '.data.remoteProtocol'
```

The following example shows the outcome of every agent across all pages of the list:

```bash
sam api /api/v2/platform/remoteAgents --paginate --jq '.data[] | {id, name, remoteProtocol}'
```

The `deployed` object in a get or list response also records the `protocolVersion`, `trustedCardJwksUrls`, and `requireSignedCard` values that the latest successful deployment ran with.

## Next Steps

- To set the same options in the Agent Mesh UI, see [A2A Protocol](./index.md#a2a-protocol).
- To resolve a refused card or an agent that does not reach **Running** status, see [Troubleshooting](./index.md#troubleshooting).
