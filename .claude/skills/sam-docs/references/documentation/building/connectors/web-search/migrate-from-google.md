---
published: true
title: Replacing Google Custom Search (Early Access)
description: Move agents that use the web_search_google and deep_research built-in tools from Google Custom Search to a Web Search connector before Google shuts down the Custom Search JSON API.
sidebar_position: 3
type: howtoguide
tags: [product:agent-mesh]
---

# Replacing Google Custom Search (Early Access)

:::warning
This feature is in the Early Access stage and under active development. Configuration schemas and behavior are subject to change. We recommend that you do not use this feature in production environments.
:::

Google shuts down the Custom Search JSON API on January 1, 2027. Two built-in tools search through that API: `web_search_google` and `deep_research`. After that date, `web_search_google` cannot return results, and `deep_research` cannot search unless the agent has a Web Search connector, which searches through Tavily or Exa instead.

This page describes what changes for each tool and how to migrate each agent, in the Agent Mesh UI or with the Solace Agent Mesh CLI. For more information about creating the connector, choosing a provider, and the tool that the connector provides, see [Web Search Connectors (Early Access)](./index.md).

## Prerequisites

Before you migrate an agent, ensure you have the following:

- A Web Search connector, as described in [Creating the Connector](./index.md#creating-the-connector) or [Web Search Connectors via the CLI (Early Access)](./cli.md)
- Outbound HTTPS access to the provider from the Secure Tool Runtime, as described in [Network Access and Billing](./index.md#network-access-and-billing)
- Outbound HTTPS access to the provider from the Agent-Workflow Executor, if the agent uses `deep_research`, as described in [Deep Research with a Web Search Connector](#deep-research-with-a-web-search-connector)

## Changes to Each Tool

The two tools migrate differently. The following table shows which toolsets contain each tool and what happens when you assign a Web Search connector to an agent that has it.

| Tool | Toolsets that contain it | After you assign a Web Search connector |
|---|---|---|
| `web_search_google` | Research Tools (`builtin_research_tools`) and Web Request Tools (`builtin_web_request_tools`) | The tool does not change, and it keeps searching through Google Custom Search. The connector gives the agent a separate web search tool. Remove `web_search_google` from the agent so that the agent uses only the connector's tool. |
| `deep_research` | Research Tools (`builtin_research_tools`) | The tool searches through the connector's provider. Keep `deep_research` on the agent. |

### Mapping `web_search_google` Parameters to the Connector's Tool

The connector's tool is named `web_search_` followed by the last eight characters of the connector's ID, for example `web_search_3f9c2a71`. Its parameters differ from the parameters of `web_search_google`, so update any agent instructions that name `web_search_google` or its parameters. The following table maps each `web_search_google` parameter to the connector tool.

| `web_search_google` parameter | Connector tool equivalent |
|---|---|
| `query` | `query` |
| `max_results`, from 1 to 10 | `max_results`, from 1 to 20 |
| `search_type` set to `image` | `search_type` set to `image`, with Tavily only |
| `date_restrict`, for example `d7` | `recency`, set to `day`, `week`, `month`, or `year` |
| `safe_search` | None (the connector's **Safe Search** setting applies to every search) |
| None | `include_domains` and `exclude_domains` |

For more information about the parameters of the connector's tool, see [Tools the Connector Provides](./index.md#tools-the-connector-provides).

### Deep Research with a Web Search Connector

When an agent has both the `deep_research` tool and a Web Search connector, Agent Mesh configures `deep_research` to search through the connector each time it deploys the agent. The tool's research behavior does not change. Be aware of the following details about the settings:

- The connector's provider, **API Key**, and **API Base URL** settings replace the Google Custom Search settings of `deep_research`.
- The connector's **Safe Search** setting applies to `deep_research`, unless `safe_search` in the tool configuration is already on or has a value that Agent Mesh cannot read as true or false. In either case, safe search stays on.
- The connector's **Results per Search** setting does not apply to `deep_research`. Each `deep_research` search requests five results unless the tool configuration sets `max_sources_per_iteration`.
- The other `deep_research` settings, such as `interactive_plan_verification`, stay in effect. That setting controls whether `deep_research` shows its research plan for the user to start, edit, or cancel before it searches. It is on by default.
- Agent Mesh keeps the agent's stored Google Custom Search settings for `deep_research`. If you later remove every Web Search connector from the agent and redeploy it, `deep_research` searches through Google Custom Search again.

You set the `deep_research` tool configuration (`safe_search`, `max_sources_per_iteration`, `interactive_plan_verification`, and the Google Custom Search values) in the agent's declarative configuration, under `spec.toolsetConfigs` for the Research Tools toolset, or through the platform service API. For more information about the platform service, see [Platform Service](../../../concepts/platform-service.md). The Agent Mesh UI does not show the settings of built-in toolsets. The following example turns off plan verification:

```yaml
# agents/research-assistant.yaml (excerpt)
spec:
  toolsetConfigs:
    - toolsetName: builtin_research_tools
      configValues:
        deep_research:
          interactive_plan_verification: false
```

Be aware of the following details about which connector `deep_research` uses:

- If you assign several Web Search connectors to the agent, `deep_research` uses the connector with the earliest **Created** time. If two connectors have the same **Created** time, `deep_research` uses the one with the lowest **ID**. To see a connector's **Created** time and **ID**, select the connector on the **Connectors** page.
- If you remove the connector that `deep_research` uses from the agent and redeploy the agent, `deep_research` uses the next-oldest connector.

To control which key and plan `deep_research` uses, assign only one Web Search connector to an agent that uses `deep_research`.

The provider bills each `deep_research` search to the connector's API key. A single research run sends many searches, so `deep_research` uses more of the key's rate limits, plan limits, and credits than the connector's web search tool does.

:::note
The `deep_research` tool runs in the Agent-Workflow Executor, not in the Secure Tool Runtime, so its searches go from the Agent-Workflow Executor to the provider. The Agent-Workflow Executor must have outbound HTTPS access to `api.tavily.com` for Tavily or `api.exa.ai` for Exa, or to the address that you set in **API Base URL**. If its `HTTPS_PROXY` environment variable names a forward proxy, it sends the searches through that proxy. For more information, see [Where Each Tool Runs](../../tools.md#where-each-tool-runs).
:::

## Migrating Agents in the Agent Mesh UI

Repeat this procedure for each agent that uses `web_search_google` or `deep_research`. To migrate an agent in the Agent Mesh UI, perform these steps:

1. In the Agent Mesh UI, select **Builder** > **Agents** from the navigation bar. In the agent's row, click **More**, and then click **Edit**.
2. In the **Connectors** section, click **Edit**, and then click **Add Connector**. In the **Add Connectors** dialog, select the Web Search connector, and then click **Close**. Click **Apply**.
3. In the **Toolsets** section, click **Edit**. For each selected toolset that contains `web_search_google`, expand the toolset and clear the `web_search_google` checkbox. Keep the toolset's other tools selected, including `deep_research`. Click **Apply**.
4. In the **Instructions** section, click **Edit**. Replace any mention of `web_search_google` or its parameters with a general instruction, for example "Run a web search for current information before you answer questions about recent events". Click **Apply**.
5. Click **Save and Deploy**.

Agent Mesh applies the connector to `deep_research` only when it deploys the agent, so an agent that you save without deploying keeps searching through Google Custom Search.

## Migrating Agents with the CLI

To migrate an agent that you manage as declarative configuration, change the agent's file in three ways:

- List the Web Search connector under `spec.connectors`.
- List `web_search_google` under `spec.toolsetExcludedTools`, keyed by each toolset that contains it.
- Replace any mention of `web_search_google` or its parameters in `spec.systemPrompt` with a general instruction.

The following example shows an agent that keeps `deep_research`, removes `web_search_google`, and searches through the `tavily-search` connector:

```yaml
# agents/research-assistant.yaml
kind: agent
name: research-assistant
description: Researches questions on the internet and cites its sources.
spec:
  systemPrompt: |
    You research questions for the analyst team. Run a web search for current
    information. For questions that need a full report, run deep research.
    Cite your sources.
  modelProvider:
    - general
  toolsets:
    - builtin_research_tools
  toolsetExcludedTools:
    builtin_research_tools:
      - web_search_google
  connectors:
    - tavily-search
  inputModes:
    - text
  outputModes:
    - text
```

List the connector under `resources.connectors` in the manifest, and then apply the changes. For more information about the connector file and the manifest, see [Web Search Connectors via the CLI (Early Access)](./cli.md).

```bash
sam config plan
sam config apply
```

The `sam config apply` command deploys every agent that it updates, so `deep_research` switches to the connector in the same run, unless you pass `--no-deploy`.

## Verifying the Migration

After the agent deploys, open a chat with the agent and check each tool:

- Ask a question about a recent event. The response shows numbered citations. To see which tools the agent called, click **View activity details** on the response, which opens the **Activity** tab. The tool calls name the connector's tool rather than `web_search_google`.
- If the agent has `deep_research`, ask it to research a topic. Unless `interactive_plan_verification` is off, the chat first shows the research plan; click **Start** to run it. The run reports its search progress and ends with a report that cites its sources.

If either check fails, see [Troubleshooting](#troubleshooting).

## Removing the Google Credentials

After you migrate every agent, remove the Google Custom Search credentials so that no agent can fall back to them. To remove the credentials, perform these steps:

1. Remove the Google Custom Search values (`google_search_api_key`, `google_cse_id`, and `api_base`) from the `deep_research` and `web_search_google` configuration of each agent. The Agent Mesh UI does not show the settings of built-in toolsets, so use declarative configuration or the platform service API for this step. The API key is stored as a secret, and a secret that you leave out of a tool's block keeps its stored value. To clear the API key in declarative configuration, perform these steps:
   1. Remove each tool's whole block under `spec.toolsetConfigs`, and run `sam config apply`.
   2. If a block also set other values, such as `interactive_plan_verification`, add the block back without the Google Custom Search values, and run `sam config apply` again.
2. If your Helm values set `toolApiKeys.googleSearchApiKey` or `toolApiKeys.googleCseId`, remove them. For more information, see [Helm Values Reference](../../../reference/helm-values.md).
3. Delete the API key in your Google Cloud project.

:::warning
When an agent's file no longer sets `spec.toolsetConfigs` at all, `sam config apply` removes every stored toolset setting of the agent, including the settings of custom toolsets that you saved in the Agent Mesh UI. To keep settings such as `interactive_plan_verification`, keep those entries in the file. For more information, see [Planning and Applying Changes](../../declarative-config/planning-and-applying.md).
:::

## Troubleshooting

Use the following tips to resolve issues that occur when you migrate an agent.

### Deep Research Reports a Missing Google Search API Key

The `deep_research` tool fails with an error that starts with "Google Search API key and CSE ID must be configured".

Check the following:

- The agent has a Web Search connector.
- The agent was deployed after you assigned the connector.
- The Agent-Workflow Executor runs the current release. An older Agent-Workflow Executor cannot read the connector's settings, so `deep_research` fails with this error. For more information about the order in which to upgrade the components, see [Search Tool Is Not Found or Citations Are Missing After an Upgrade](./index.md#search-tool-is-not-found-or-citations-are-missing-after-an-upgrade).

### Deep Research Searches Fail While the Web Search Tool Works

The connector's web search tool returns results, but `deep_research` fails with an error that starts with "Deep research search failed" or "Deep research found no sources".

The two tools send their searches from different places. Check the following:

- The network that the Agent-Workflow Executor runs in permits outbound HTTPS traffic to the provider, or to the address in the connector's **API Base URL**.
- If the Agent-Workflow Executor reaches the internet through a forward proxy, its `HTTPS_PROXY` environment variable names that proxy.
- The key has not reached its rate limit, plan limit, or credit limit, as shown in your provider account.

### Deep Research Searches Through a Different Connector

The agent has several Web Search connectors, and `deep_research` bills searches to a key that you did not expect.

The `deep_research` tool uses the Web Search connector with the earliest **Created** time. If two connectors have the same **Created** time, the tool uses the one with the lowest **ID**. To see a connector's **Created** time and **ID**, select the connector on the **Connectors** page. To choose the connector, assign only that Web Search connector to the agent, or create a separate agent for each connector.

### Agent Still Calls the Google Search Tool

The agent's tool calls still name `web_search_google`.

Check the following:

- The `web_search_google` checkbox is not selected in any selected toolset that contains it. Both Research Tools and Web Request Tools contain the tool.
- The agent's instructions do not name `web_search_google`.
- The agent was deployed after you changed it.

## Next Steps

From here, you can:

- Review the provider options and the tool the connector gives an agent. For more information, see [Web Search Connectors (Early Access)](./index.md).
- Review the parameters and settings of `deep_research`. For more information, see [Built-In Tools](../../../reference/built-in-tools.md#deep_research).
