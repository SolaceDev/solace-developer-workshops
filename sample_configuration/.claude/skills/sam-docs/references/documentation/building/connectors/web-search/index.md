---
published: true
title: Web Search Connectors (Early Access)
description: Configure a Web Search connector with a Tavily or Exa API key so agents can search the internet and cite their sources.
sidebar_position: 1
type: howtoguide
tags: [product:agent-mesh]
---

# Web Search Connectors (Early Access)

:::warning
This feature is in the Early Access stage and under active development. Configuration schemas and behavior are subject to change. We recommend that you do not use this feature in production environments.
:::

A Web Search connector lets agents search the internet through Tavily or Exa and cite the pages they find. You create the connector once with the provider's API key, then assign it to any agent. Each assigned agent gets one web search tool, and every result the agent cites appears as a numbered citation in the Agent Mesh UI chat.

The Agent Mesh UI marks the Web Search connector type with an **EARLY ACCESS** badge.

Web Search connectors are not the same as [Search Connectors (Experimental)](../search/index.md), which query your own Elasticsearch clusters and Amazon OpenSearch domains.

If your agents use the `web_search_google` or `deep_research` built-in tool, see [Replacing Google Custom Search](#replacing-google-custom-search).

## Network Access and Billing

The web search tool runs in the Secure Tool Runtime. For more information, see [Where Each Tool Runs](../../tools.md#where-each-tool-runs). Every search goes from the Secure Tool Runtime to the provider's API, so the Secure Tool Runtime must have outbound HTTPS access to `api.tavily.com` for Tavily or `api.exa.ai` for Exa, or to the address that you set in **API Base URL**. The agent receives the results.

The `deep_research` built-in tool also searches through the agent's Web Search connector, but it runs in the Agent-Workflow Executor, not in the Secure Tool Runtime, so the Agent-Workflow Executor must have outbound HTTPS access to the provider. For more information, see [Deep Research with a Web Search Connector](./migrate-from-google.md#deep-research-with-a-web-search-connector).

The provider bills each search to the connector's API key. Every agent assigned to the connector shares that key, so every agent also shares the key's rate limits, plan limits, and credits.

## Choosing a Provider

The following table shows the search options that each provider supports.

| Search option | Tavily | Exa |
|---|---|---|
| Image search | Yes | No |
| Recency filter (past day, week, month, or year) | Yes | Yes |
| Include or exclude specific domains | Yes | Yes |

The agent sets these options for each search. The agent sees only the options that the connector's provider supports.

## Prerequisites

Before you create this connector, ensure you have the following:

- An API key from [Tavily](https://tavily.com) or [Exa](https://exa.ai)
- Outbound HTTPS access from the Secure Tool Runtime to the provider, as described in [Network Access and Billing](#network-access-and-billing)

## Creating the Connector

To create a Web Search connector, perform these steps:

1. In the Agent Mesh UI, navigate to the **Connectors** page and click **Create Connector**.
2. Select **Web Search** as the connector type, then select the provider: **Tavily** or **Exa**.
3. Enter a **Connector Name** that is unique across all connectors in your deployment. You can rename it later.
4. Enter a **Description** of 10 to 1,000 characters that tells other users what the connector is for.
5. Enter the provider's **API Key**. The form masks the value.
6. If your organization routes searches through a private mirror or proxy, enter its address in **API Base URL**. Otherwise, keep the default. For more information, see [Connector Fields](#connector-fields).
7. (Optional) Change **Results per Search** and **Safe Search**.
8. Click **Create** to save the connector. Agent Mesh checks the API key before it saves the connector. For more information, see [API Key Check](#api-key-check).

When you later edit a saved connector, keep the placeholder value in the **API Key** field to preserve the existing key. If you change the **API Base URL**, enter the key again, because Agent Mesh does not send the stored key to a new address.

### Connector Fields

The following table describes the fields that a Web Search connector takes.

| Field | Required | Default | Description |
|---|---|---|---|
| **API Key** | Yes | None | The API key from your Tavily or Exa account. |
| **API Base URL** | Yes | `https://api.tavily.com` (Tavily) or `https://api.exa.ai` (Exa) | The provider API endpoint that searches go to. Change it only to use a private mirror or proxy. |
| **Results per Search** | No | `5` | The number of results a search returns when the agent does not ask for a specific number, from 1 to 20. |
| **Safe Search** | No | **No** | Whether to filter adult or unsafe content out of the results. To filter, select **Yes**. |

The **API Base URL** must be an absolute `http://` or `https://` URL with a hostname. Agent Mesh rejects a URL that contains a username or password.

### API Key Check

When you create the connector, or edit it and enter a new API key, Agent Mesh runs one test search with that key. The test search asks the provider for a single result. If you edit the connector and keep the existing key, Agent Mesh does not run a test search. The result of the test search determines whether Agent Mesh saves the connector:

- If the provider rejects the key, Agent Mesh does not save the connector and shows an error that starts with "Tavily rejected the API key" or "Exa rejected the API key". Check that the key is correct and active, then save again.
- If the key has reached its rate limit, plan limit, or credit limit, Agent Mesh saves the connector and shows a warning. Agents' searches fail until the limit resets.
- If the provider returns any other error, or the Platform service cannot reach the provider, Agent Mesh saves the connector and shows a warning that the key could not be checked.

The Platform service runs the test search from its own network location, which can differ from the network location of the Secure Tool Runtime that runs the searches. Be aware of the following limitations of the test search:

- The Platform service does not send the test search through an outbound proxy.
- By default, the Platform service does not contact private network addresses. For more information about the private-address setting, see [Connectivity](../../../reference/env-vars.md#connectivity).
- A test search against a private mirror usually ends in a warning.

A connector that saves with a warning can still work for the agents. If the agents' searches fail, see [Searches Fail After the Connector Saves with a Warning](#searches-fail-after-the-connector-saves-with-a-warning).

## Tools the Connector Provides

When you assign this connector to an agent, the agent gets one web search tool named `web_search_` followed by the last eight characters of the connector's ID, for example `web_search_3f9c2a71`. If you assign several Web Search connectors to one agent, each connector gives the agent its own tool with its own name.

The agent's language model can set the following parameters when it calls the tool.

| Parameter | Required | Description |
|---|---|---|
| `query` | Yes | The search query. |
| `max_results` | No | The number of results, from 1 to 20. Defaults to the connector's **Results per Search** value. |
| `recency` | No | Only results published within the last `day`, `week`, `month`, or `year`. |
| `include_domains` | No | Only results from these domains, for example `example.com`. |
| `exclude_domains` | No | No results from these domains. |
| `search_type` | No | Set to `image` for an image search. Tavily only. |

The agent cites the results it uses in its response, and the Agent Mesh UI chat shows each citation as a numbered link to its source page.

The tool is built for agents, and workflow tool nodes do not offer it. To run a web search from a workflow, use an agent node whose agent has the connector assigned.

For more information about assigning, editing, and deleting connectors, see [Configuring Connectors](../index.md).

## Replacing Google Custom Search

The `web_search_google` and `deep_research` built-in tools search through the Google Custom Search JSON API. Google shuts down the Custom Search JSON API on January 1, 2027. After that date, `web_search_google` cannot return results, and the `deep_research` tool cannot search unless the agent has a Web Search connector. For more information about the built-in tools, see [Web and Research](../../../reference/built-in-tools.md#web-and-research).

To keep web search working, perform these actions for each agent that uses `web_search_google` or `deep_research`:

- Assign a Web Search connector.
- Exclude `web_search_google` from each of the agent's toolsets that contain it.
- Keep `deep_research`.
- Redeploy the agent.

For more information about migrating agents in the Agent Mesh UI and with the Agent Mesh CLI, see [Replacing Google Custom Search (Early Access)](./migrate-from-google.md).

## Security Considerations

Web Search connectors use a shared credential model. For more information, see [Shared Credential Model](../index.md#shared-credential-model).

To track usage and cost per team or use case, create a separate connector with its own API key for each one.

The agent sends its search queries to the provider. Queries can contain text from the user's conversation, so review the provider's data handling terms before you assign the connector to agents that handle sensitive data.

:::warning
The API key lets anyone who holds it run searches that the provider bills to your account. Treat it as a production secret. Never commit downloaded configuration files that contain a real key. If a key leaks, revoke it in your provider account, create a replacement, and update the connector.
:::

## Troubleshooting

Use the following tips to resolve issues with this connector.

### Save Fails Because the Provider Rejected the API Key

Agent Mesh shows "Tavily rejected the API key" or "Exa rejected the API key" and does not save the connector.

Check the following:

- The key is copied in full, without extra spaces.
- The key is active in your Tavily or Exa account.
- The key belongs to the provider that you selected.

### Searches Fail After the Connector Saves with a Warning

The connector saved with a warning that the key could not be checked, and the agent's searches fail.

Check the following:

- The **API Base URL** is the provider's default, or the address of a mirror or proxy that the Secure Tool Runtime can reach.
- The network that the Secure Tool Runtime runs in permits outbound HTTPS traffic to the provider or to the mirror or proxy.
- The key has not reached its rate limit, plan limit, or credit limit, as shown in your provider account.

### Agent Does Not Use the Web Search Tool

The agent answers without running a web search.

Check the following:

- The connector is assigned to the agent, and you redeployed the agent after you assigned it. For more information, see [Assigning Connectors to Agents](../index.md#assigning-connectors-to-agents).
- The agent's instructions say when to run a web search, for example "Run a web search for current information before you answer questions about recent events".

### Search Tool Is Not Found or Citations Are Missing After an Upgrade

The agent's web search fails because the tool is not found, or the search returns results but the chat shows no numbered citations. The `deep_research` tool can also fail with an error that starts with "Google Search API key and CSE ID must be configured".

To use Web Search connectors, run the current release of the Secure Tool Runtime, the Agent-Workflow Executor, and the Platform service. Check the following:

- The Secure Tool Runtime runs the current release. An older Secure Tool Runtime does not have the web search tool.
- The Agent-Workflow Executor runs the current release. Agents on an older Agent-Workflow Executor return search results without citations, and their `deep_research` tool cannot read the connector's settings.

Upgrade any component that does not run the current release. If you upgrade the components separately, upgrade the Secure Tool Runtime first, then the Agent-Workflow Executor, and then the Platform service. Assign a Web Search connector to agents only after all three run the current release.

## Next Steps

From here, you can:

- Assign the connector to an agent. For more information, see [Assigning Connectors to Agents](../index.md#assigning-connectors-to-agents).
- Define the connector as version-controllable YAML instead. For more information, see [Web Search Connectors via the CLI (Early Access)](./cli.md).
- Move agents that use `web_search_google` or `deep_research` to the connector. For more information, see [Replacing Google Custom Search (Early Access)](./migrate-from-google.md).
