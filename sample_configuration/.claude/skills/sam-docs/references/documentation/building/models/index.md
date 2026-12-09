---
published: true
title: Configuring Models
description: Create and manage the model configurations your agents use from the Agent Mesh UI.
sidebar_position: 1
type: howtoguide
tags: [product:agent-mesh]
---

# Configuring Models

A model configuration tells Solace Agent Mesh how to reach a large language model (LLM): which provider hosts it, which model to call, and the credentials to authenticate with. Each configuration has a short *alias* (for example, `general`) that agents reference in place of the underlying provider details. You create and manage these configurations from the Agent Mesh UI, with no YAML to write and no restart.

This page covers creating and managing model configurations from the **Models** page in the UI. For installation instructions, see [Install and Deploy](../../installing/index.md). To manage the same configurations as version-controllable YAML instead, see [Managing Configuration as Code](../declarative-config/index.md).

## How Agent Mesh Uses Models

Every agent reasons with a model, but an agent does not name a provider or hold an API key itself. Instead, each agent references a model configuration by its alias through the **Model** picker in the agent editor. This indirection lets you point many agents at one configuration and change the underlying provider or model in a single place.

A model configuration is composed of a few parts:

- *Display name*: the alias agents and teammates use to reference the model, such as `general`.
- *Model provider*: the service that hosts the model, such as Anthropic, OpenAI, or a Custom OpenAI-compatible endpoint.
- *Model name*: the specific model to call, such as `claude-sonnet-4-6`.
- *Authentication*: the credentials Agent Mesh uses to reach the provider, such as an API key.
- *Advanced settings*: optional settings that apply to every agent that uses the model, such as a limit on response length, prompt caching, and request parameters specific to the provider.

Every deployment starts with two built-in model aliases:

- *general*: the model that the Orchestrator agent, most built-in AI features, and every agent that does not select another model use.
- *planning*: the model that [Quick Build (Experimental)](../quick-build.md) uses to help you design and create agents, workflows, and other components.

You connect these aliases to an LLM provider yourself, either during first-run setup or later on this page. Until a default alias is connected to a provider, it is flagged as not configured and agents cannot use it. Both aliases always carry a **Default** badge and cannot be deleted, though you can edit them to point at a different provider or model.

Every model an agent uses is a *chat model*. A deployment can also register a *decision model* (Early Access), a structured model from TypeSafe, OpenAI, or Google that answers typed questions. Only workflow decision nodes and decision-model evaluators can call a decision model. Agents, LLM-as-a-Judge evaluators, and other features that use a model cannot. For more information, see [Adding a Decision Model (Early Access)](#adding-a-decision-model-early-access) and [Decision-Model Evaluators (Early Access)](../../evaluating-agent-performance/evaluators.md#decision-model-evaluators-early-access).

### Choosing Models for Your Agents

Most providers offer their models in tiers that trade capability for speed and lower cost:

- *Frontier models*: a provider's largest and most capable models. They handle complex, multi-step tasks best, but they respond more slowly and cost the most per token.
- *Mid-range models*: models that balance response quality with speed and cost. They handle most everyday agent work well.
- *Small models*: fast, low-cost models that suit narrow, well-defined tasks. They are less reliable than larger models at following long instructions and calling tools.

Some providers also offer *reasoning models*, which work through a problem step by step before they answer. They plan better than models of the same size that answer directly, but they take longer and use more tokens for each request.

A model that you host yourself, such as a model that Ollama serves, is often a small model, so check how reliably it calls tools before agents depend on it. For more information about recording what each model costs, see [Pricing Models](#pricing-models).

The two default aliases do different work, so different tiers often suit them:

- The **general** model serves the Orchestrator agent, most built-in AI features, and every agent that does not select another model, including the tools that those agents run. It usually handles most of the requests in a deployment, so a mid-range model usually suits this alias.
- The **planning** model serves Quick Build, which designs agents, workflows, and other components from your description. A frontier model or a reasoning model usually suits this alias. For more information, see [Quick Build (Experimental)](../quick-build.md).

The Orchestrator agent decides how to handle each request, delegates work to other agents, and combines their results. A mistake in planning affects every step after it, so a frontier model or a reasoning model may suit the Orchestrator agent better than the mid-range model that you usually assign to **general**. To give the Orchestrator agent a different model, add a model configuration and select it in the **Model** picker of the Orchestrator agent. For more information, see [Using a Model in an Agent](#using-a-model-in-an-agent).

You can start by pointing both aliases at the same model and later move either one to a different model without changing your agents. For an agent whose work differs from the rest, add a model configuration and select it in that agent's **Model** picker. For example, a small model can suit an agent that classifies short requests, and a frontier model can suit an agent that writes code or analyzes long documents. For more information, see [Using a Model in an Agent](#using-a-model-in-an-agent).

An agent that reads long documents also requires a model with a large enough *context window*, the limit on how much text a model can read at once. To record a model's context window, set **Max Input Tokens** when you add the model. For more information, see [Adding a Model](#adding-a-model).

## Opening the Models Page

On the navigation bar, expand **System Settings** and select **Models**. The page lists every model configuration with the following columns:

- **Name**: the configuration's alias.
- **Model**: the model name it calls, without any recognized model prefix. A decision model shows its whole name. For more information, see [Setting the Model Prefix for a Custom Model](#setting-the-model-prefix-for-a-custom-model).
- **Model Provider**: the provider that hosts it.
- **Input** and **Output**: the model's prices per 1,000,000 tokens in US dollars (USD). A dash marks an unpriced model. To see a priced model's cache rates, hover over or focus its **Input** price. For more information, see [Pricing Models](#pricing-models).
- **Last Updated**: when the configuration was last changed.

Select the **Name**, **Model**, or **Model Provider** column header to sort by that column. The built-in **general** and **planning** configurations carry a **Default** badge, and a default configuration that has not yet been connected to a provider is flagged so you can finish setting it up. Each row has an **Actions** menu, and **Add Model** creates a new configuration.

## Adding a Model

The following steps add a model configuration for an Anthropic model and make it available to your agents.

1. On the **Models** page, click **Add Model**.

2. If the form shows **Model Type**, leave **Chat (LLM) model** selected. If it does not, go to the next step. The form shows **Model Type** only while workflow decision nodes or decision-model evaluators are enabled.

3. Enter a **Display Name** and a **Description**. The display name is the alias agents reference, so keep it short and descriptive, such as `analysis`. The description tells teammates what the model is suited for.

4. Select a **Model Provider**. The list includes Amazon Bedrock, Anthropic, Microsoft Foundry (formerly Azure OpenAI), Google AI Studio, Google Vertex AI, Ollama, OpenAI, and Custom, which covers any provider that implements the OpenAI-compatible API protocol. Select **Anthropic**.

5. Enter your Anthropic API key in **API Key**. To check what you entered, click **Show password**.

6. Set **Model Name**. When the provider and key are valid, the list populates with the models available to your account. You can also type a model name directly. If the provider is **Custom**, also set **Model Prefix**, the field to the left of **Model Name**. **Model Prefix** starts as `openai/`. It is disabled whenever **Model Name** is disabled. The *model prefix*, such as `anthropic/`, selects the API that Agent Mesh uses to call the model. For more information, see [Setting the Model Prefix for a Custom Model](#setting-the-model-prefix-for-a-custom-model).

7. (Optional) Set **Max Input Tokens** to the model's context-window limit. The context-usage indicator in the Agent Mesh UI measures a conversation against this value. If you leave it blank, Agent Mesh falls back to a built-in limit for well-known models. For any other model, the indicator does not appear. For more information about the context-usage indicator, see [Sessions](../../concepts/sessions.md).

8. (Optional) Under **Pricing**, enter what the model costs per 1,000,000 tokens in USD, in **Input Price / 1M Tokens** and **Output Price / 1M Tokens**. To set separate rates for cached tokens, select **Cached input tokens have different prices**, then enter **Cache Read Price / 1M Tokens** and **Cache Write Price / 1M Tokens**. For more information, see [Pricing Models](#pricing-models).

9. (Optional) Expand **Advanced Settings** to set **Max Tokens** or a **Prompt Caching Strategy**, or to add **Custom Parameters** or **Custom HTTP Headers**. For more information, see [Configuring Advanced Settings](#configuring-advanced-settings).

10. Click **Test Connection** to confirm Agent Mesh can reach the model. A failed test shows a message inline that names the kind of problem, such as rejected credentials or an unknown model name, and what to check.

   If **Test Connection** fails but the details are correct, you can still save the configuration: in the next step, click **Add**, then **Save Anyway** in the **Connection Test Failed** dialog. This is useful when the provider is not reachable from where you are working.

11. Click **Add** to save the configuration. It appears on the **Models** page, ready for agents to reference.

:::note
Microsoft Foundry, Ollama, and Custom also require an **API Base URL**, the provider's endpoint. For more information about the API base URL of a Custom model, see [Entering an API Base URL for a Custom Model](#entering-an-api-base-url-for-a-custom-model).

Some providers offer more than one **Authentication Type**:

- Custom offers **API Key**, **OAuth2**, and **None**.
- Ollama offers **API Key** and **None**.
- Microsoft Foundry offers **API Key** and **OAuth2**. On a deployment that enables it, the list also includes **Azure Workload Identity**, which lets the model sign in to Azure without a stored key. For more information, see [Authenticating Models with Azure Workload Identity](./azure-workload-identity.md).

For a local or self-hosted, OpenAI-compatible endpoint, select **Custom** or **Ollama**, set **Authentication Type** to **None**, and provide only the **API Base URL**; no API key is required.
:::

### Setting the Model Prefix for a Custom Model

A model prefix, such as `openai/` or `anthropic/`, selects the API that Agent Mesh uses to call a model whose provider is **Custom**. For any other provider, **Model Prefix** does not appear.

In **Model Prefix**, enter the prefix for the API that your model endpoint serves. Agent Mesh recognizes these prefixes: `openai/`, `anthropic/`, `gemini/`, `google/`, `vertex_ai/`, `vertex/`, `bedrock/`, `azure/`, `ollama/`, `cerebras/`, `cohere/`, `groq/`, `huggingface/`, `mistral/`, `nebius/`, `openrouter/`, `perplexity/`, `replicate/`, and `xai/`. This page describes two of them:

- `openai/`: the OpenAI Chat Completions API. Agent Mesh sends the API key in an `Authorization: Bearer` header. Use it for any OpenAI-compatible endpoint, including an LLM gateway that serves Claude models. An LLM gateway is a proxy in front of one or more model providers, such as LiteLLM.
- `anthropic/`: the Anthropic Messages API. Agent Mesh sends the API key in an `x-api-key` header and sends requests to **API Base URL** followed by `/v1/messages`. If **API Base URL** ends in `/v1`, Agent Mesh drops that `/v1` first. Use it for a model endpoint that serves the Anthropic Messages API at `/v1/messages`.

A new **Custom** model starts with `openai/` regardless of its model name, so a Claude model behind an OpenAI-compatible LLM gateway uses the OpenAI Chat Completions API unless you enter `anthropic/`.

A **Custom** model saved without a recognized prefix, for example from a configuration file that you apply with `sam config apply` or from a deployment's [LLM Provider](../../installing/configure.md#llm-provider) settings, uses the API that Agent Mesh selects from its whole model name: the Anthropic Messages API for a name that contains `claude` or `anthropic`, the Gemini API for a name that contains `gemini`, and the OpenAI Chat Completions API for any other name. **Model Prefix** shows the prefix for that API, and **Model Name** shows the whole saved name. Saving the model stores the prefix in front of the name, so the model keeps its API and Agent Mesh sends the same model name as before. For example, a model saved as `meta-llama/Llama-3.3-70B-Instruct` opens with the prefix `openai/` and the name `meta-llama/Llama-3.3-70B-Instruct`, and saves as `openai/meta-llama/Llama-3.3-70B-Instruct`. Agent Mesh sends `meta-llama/Llama-3.3-70B-Instruct` with the OpenAI Chat Completions API. A model that you saved with a prefix that Agent Mesh does not recognize opens the same way. For example, `hosted_vllm/llama-3` opens with the prefix `openai/` and the name `hosted_vllm/llama-3`, and saving it again stores `openai/hosted_vllm/llama-3`.

If you enter a prefix that Agent Mesh does not recognize, Agent Mesh saves the prefix as you entered it and sends it to your model endpoint as part of the model name. Agent Mesh then selects the API from the whole model name, including the prefix, as it does for a model without a recognized prefix. For example, with the prefix `hosted_vllm/` and the model name `llama-3`, Agent Mesh sends `hosted_vllm/llama-3` with the OpenAI Chat Completions API. With the prefix `litellm_proxy/` and the model name `claude-sonnet-4-6`, Agent Mesh sends `litellm_proxy/claude-sonnet-4-6` with the Anthropic Messages API. Your model endpoint must accept the whole name. If it accepts only `llama-3`, enter `openai/` in **Model Prefix** instead.

If your model endpoint uses a model name that contains a `/`, such as `openai/gpt-oss-120b` on a vLLM server or `meta-llama/Llama-3.3-70B-Instruct`, enter the prefix for the API that your endpoint serves in **Model Prefix** and the whole name in **Model Name**. For example, with the prefix `openai/` and the model name `openai/gpt-oss-120b`, Agent Mesh saves `openai/openai/gpt-oss-120b` and sends `openai/gpt-oss-120b` with the OpenAI Chat Completions API.

Do not split such a name across the two fields. If you enter the first part of the name in **Model Prefix** and Agent Mesh recognizes it, such as `openai/` or `google/`, Agent Mesh treats it as the model prefix and does not send it. A different prefix can also select a different API. For example, with the prefix `google/` and the model name `gemma-3-27b-it`, Agent Mesh sends `gemma-3-27b-it` to your model endpoint with the Gemini API instead of sending `google/gemma-3-27b-it` with the OpenAI Chat Completions API. To send `google/gemma-3-27b-it` with the OpenAI Chat Completions API, enter `openai/` in **Model Prefix** and `google/gemma-3-27b-it` in **Model Name**.

On the **Models** page, the **Model** column shows the model name with any recognized prefix removed, such as `llama-3` for `openai/llama-3`. To see a **Custom** model's prefix, open the model's **Actions** menu and select **Open Details**. The details page shows the prefix for the model's API under **Model Prefix**.

### Entering an API Base URL for a Custom Model

For a chat model whose provider is **Custom** and that uses the OpenAI Chat Completions API (see [Setting the Model Prefix for a Custom Model](#setting-the-model-prefix-for-a-custom-model)), **API Base URL** accepts either of two forms:

- **A base URL.** For example, `https://llm.example.com`. Agent Mesh sends chat requests to the base URL followed by `/v1/chat/completions`. If the base URL already ends in `/v1`, Agent Mesh drops that `/v1` first, so `https://llm.example.com/v1` reaches the same endpoint. When you select a **Model Name**, Agent Mesh lists the available models from the base URL followed by `/v1/models`.
- **The provider's complete chat completions URL.** Use this form for a provider that does not serve its API under `/v1`. Enter the full URL, ending in `/chat/completions`. Agent Mesh calls that URL exactly as you wrote it, and lists models from the `/models` URL beside it. A trailing `/` is allowed, and a query string is kept. For example, Volcengine Ark serves chat completions at `https://ark.cn-beijing.volces.com/api/v3/chat/completions`, so Agent Mesh lists its models at `https://ark.cn-beijing.volces.com/api/v3/models`.

A **Requests go to** line under **API Base URL** shows the URL that Agent Mesh calls for the **API Base URL**, **Model Prefix**, and **Model Name** values that you entered, so you can confirm the URL before you save. The line appears only when the model uses the OpenAI Chat Completions API or the Anthropic Messages API. For example, it does not appear for the prefix `groq/`. It also does not appear for the prefix `hosted_vllm/` with the model name `gemini-2.5-pro`, because Agent Mesh calls that model with the Gemini API.

The complete chat completions URL applies only to chat models whose provider is **Custom**, or **OpenAI** when you configure the model with the CLI. Other providers and decision models treat **API Base URL** as a base URL, as before. The following limits also apply to a complete chat completions URL:

- With a recognized model prefix other than `openai/`, such as `anthropic/` or `groq/`, Agent Mesh treats **API Base URL** as a base URL.
- With a model name that has no recognized prefix and contains `claude`, `anthropic`, or `gemini`, Agent Mesh treats **API Base URL** as a base URL. With the `sam` CLI, the same applies to `provider: openai`, for example with `modelName: claude-sonnet-4-6`.
- Models that accept a request only through the OpenAI Responses API do not work with a complete chat completions URL. These include the OpenAI `-pro` models, and some GPT-5 models when the request includes tools. With a provider that serves its API under `/v1`, use a base URL for these models instead.

:::note
Earlier Agent Mesh releases do not recognize a complete chat completions URL. They append `/v1/chat/completions` to it. Upgrade every Agent Mesh component before you use this form.
:::

## Adding a Decision Model (Early Access)

:::warning
This feature is in the Early Access stage and under active development. Configuration schemas and behavior are subject to change. We recommend that you do not use this feature in production environments.
:::

A decision model is the model that workflow decision nodes and decision-model evaluators call to answer typed questions. A decision node classifies its input and routes on the answer, and a decision-model evaluator scores an agent's response. For more information about decision nodes, see [Routing with Decision Nodes (Early Access)](../workflows/decision-nodes.md). For more information about decision-model evaluators, see [Decision-Model Evaluators (Early Access)](../../evaluating-agent-performance/evaluators.md#decision-model-evaluators-early-access).

Before you begin, complete these prerequisites:

- Get an API key from your decision model's provider: TypeSafe, OpenAI, Google (a Google AI Studio API key for the Gemini API), or a pass-through service that serves the TypeSafe API, such as OpenRouter.
- Confirm that workflow decision nodes or decision-model evaluators are enabled. The **Add Model** form offers decision models while either feature is enabled.

  - Workflow decision nodes are enabled by default. An administrator can disable them by setting the `SAM_FEATURE_WORKFLOW_DECISION_NODE` environment variable to `false`.
  - Decision-model evaluators are enabled by default. An administrator can disable them by setting the `SAM_FEATURE_EVAL_DECISION_EVALUATOR` environment variable to `false`.

:::warning
A workflow decision node or a decision-model evaluator sends data to a third party. That third party is the decision model's provider (TypeSafe, OpenAI, or Google), or a pass-through service such as OpenRouter that forwards the call. For a workflow that you save in the Agent Mesh UI or apply with `sam config apply`, registering a decision model is what allows that data to leave your deployment. The same is true for an evaluator that names the decision model. Review the provider's data-processing terms before you register one.
:::

To add a decision model, perform these steps:

1. On the **Models** page, click **Add Model**.

2. Under **Model Type**, select **Decision model**, which carries an **Early Access** badge. The form hides **Max Input Tokens** and **Advanced Settings**, which do not apply to a decision model.

3. Enter a **Display Name** and a **Description**. The display name is the alias that a workflow's `decision.model_alias` field or an evaluator's `model` field names, such as `ticket-router`.

4. Select a **Model Provider**: **TypeSafe**, **OpenAI**, or **Google AI Studio** (for the Google Gemini Decisions API). All three carry the **Early Access** badge of decision models.

5. Enter the connection details:

   - **API Base URL** — For TypeSafe, leave the field blank to use the TypeSafe API at `https://api.typesafe.ai`, or enter a pass-through that serves the same API, such as `https://openrouter.ai/api`. For OpenAI, leave the field blank to use the OpenAI API at `https://api.openai.com/v1`, or enter another base URL that serves the OpenAI Decisions API, such as a regional OpenAI API endpoint. For Google AI Studio, leave the field blank to use the Gemini API at `https://generativelanguage.googleapis.com/v1beta`, or enter another base URL that serves the Gemini Decisions API.
   - **API Key** — Enter the API key from your provider or pass-through service. A decision model always authenticates with an API key.

6. Enter or select the **Model Name**:

   - For TypeSafe, enter a version such as `jev-1.13.0`, or `typesafe/jev-1.13` through OpenRouter. Use a pinned version rather than an alias such as `jev-latest`, which the provider can move to a newer version and change how deployed workflows route.
   - For a TypeSafe model that reads images, enter a Jev version, such as `jev-1.14.0`, with the TypeSafe API base URL. With the OpenRouter API base URL, enter `typesafe/jev-1.14` or `openai/gpt-6-luna-decisions`. For more information, see [Sending Images to the Decision Model](../workflows/decision-nodes.md#sending-images-to-the-decision-model).
   - For OpenAI, select `gpt-6-luna` from the list.
   - For Google AI Studio, select `gemini-decision-1` from the list.

7. (Optional) Under **Pricing**, enter what the model costs per 1,000,000 tokens in USD, in **Input Price / 1M Tokens** and **Output Price / 1M Tokens**. The form offers no cache rates for a decision model. For more information, see [Pricing Models](#pricing-models).

8. Click **Test Connection** to confirm that Agent Mesh can reach the model. For a decision model, the test asks the model one yes-or-no question.

9. Click **Add** to save the configuration. The model appears on the **Models** page with a **Decision** badge, and **Open Details** shows its **Model Type** as **Decision model**.

:::note
Be aware of the following considerations about decision models:

- A model's type cannot change after it is created.
- A decision model's provider cannot change after it is created. The **Edit** form shows the provider but does not let you change it. To move to another provider, add a decision model on that provider and point your workflows at it.
- The **Model** picker in the agent editor does not list decision models.
- You cannot rename a decision model while a workflow's `decision.model_alias` names it, in either the workflow's saved version or its deployed version.
- Deleting a decision model undeploys the deployed workflows that name it. For more information, see [Managing Models](#managing-models).
:::

## Managing Models

Select a configuration's **Actions** menu to reach its lifecycle actions:

- **Open Details**: view the configuration's provider, model, and audit information.
- **Edit**: reopen the editor to change the provider, model, credentials, or advanced settings. Stored credentials are masked. Enter a credential only when you replace one, change the provider, or change the authentication type. You cannot change a model's alias while a toolset, a skill, or an agent's settings name it as a remote tool's model. The error names each one. Point each one at another model, then change the alias.
- **Delete**: remove the configuration.

If you change **Model Provider** while you edit a model, the editor clears **Model Name**, **API Base URL**, the rates under **Pricing**, and the authentication fields, such as **API Key**. **Display Name**, **Description**, **Max Input Tokens**, and the settings under **Advanced Settings** keep their values. If the new provider offers a choice of **Authentication Type**, as **Custom** does, the editor also clears that field, so select a type. If you change only **Authentication Type**, the editor clears only the authentication fields.

After either change, enter the credentials that the new provider or authentication type requires. The editor does not restore the saved credentials, even if you change back to the original provider or authentication type. After a provider change, also select a **Model Name**. Remove any setting under [Custom Parameters](#custom-parameters) or [Custom HTTP Headers](#custom-http-headers) that the new provider does not accept, then click **Test Connection**, which sends your settings with its request.

The **Delete Model** dialog lists the agents and workflows that use the configuration. The list includes agents whose remote tools call the model through a toolset, skill, or agent setting. Deleting the configuration undeploys the ones that are deployed, and the dialog marks each of them **Will be undeployed**. Agents and workflows that are saved but not deployed still reference the deleted configuration's alias, so update them to use another configuration before you deploy them. To confirm the deletion, type the configuration's alias. The built-in **general** and **planning** configurations are required, so you cannot delete them; selecting **Delete** on either one opens an **Unable to Delete** dialog instead. For more information about the model a remote tool calls, see [Choosing the Model for a Remote Tool](../tools.md#choosing-the-model-for-a-remote-tool).

## Pricing Models

Agent Mesh records the cost of every LLM call from the prices on the model configuration the call used, and a budget sets a monthly spending limit on that cost. For more information, see [Managing Model Spend with Budgets](../../administering/budgets/index.md).

A model's price has up to four rates, each in US dollars per 1,000,000 tokens with at most four decimal places:

- **Input**: prompt tokens not served from the provider's cache.
- **Output**: completion tokens, including reasoning tokens.
- **Cache Read**: prompt tokens served from the provider's cache.
- **Cache Write**: tokens written into the provider's cache.

Enter the input and output rates together. The cache rates are optional. Enter them together, and only after you price input and output. If you leave both cache rates blank, Agent Mesh prices cached tokens at the input rate.

:::warning
A model with no price is unpriced, not free. Agent Mesh records the tokens of a call to an unpriced model but no cost, so the call does not count toward any budget. To record a model as costing nothing, enter `0` for both the input and output rates. To leave a model unpriced, leave its rates blank.
:::

A price change applies to calls that Agent Mesh records after the change; it never changes the cost of calls already recorded.

Agent Mesh can price some tokens differently from how your provider bills them:

- Agent Mesh prices cache writes at the cache-write rate only when the provider reports them separately, as providers such as Anthropic and Amazon Bedrock do. Otherwise, it prices them at the input rate. Anthropic charges more for a 1-hour cache write than for a 5-minute one, but Agent Mesh prices both at the model's cache-write rate.
- Agent Mesh prices image and audio input at the model's input rate, but some providers charge a different rate for it.

Prices are visible only to users who hold `model_config:*:read`.

The Agent Mesh UI offers only input and output rates for a decision model. Agent Mesh records the calls of a decision model and refuses them while a budget is spent, like the calls of any other model.

## Configuring Advanced Settings

The **Advanced Settings** section of the model form holds optional settings for one model. They apply to every agent that uses that model. To set the same values in a declarative model resource, see [Set Advanced Settings](./cli.md#set-advanced-settings) in Configuring Models with the CLI.

**Max Tokens** sets the maximum number of tokens that the model can generate in one response. The Agent Mesh UI has no setting for an agent's own limit. To set one, use the CLI to add `maxTokens` to the agent's `spec.additionalConfigurations`. An agent that sets its own limit uses it instead of this one. For more information about `additionalConfigurations`, see [Configure Settings Not Yet Modeled as Fields](../agents/cli.md#configure-settings-not-yet-modeled-as-fields) in Creating Agents with the CLI. To see the settings that an agent accepts, run `sam config schema show agent`.

**Prompt Caching Strategy** sets how long the provider keeps the start of a prompt, such as the agent's instructions and tool list, in its cache so that later requests in a conversation can re-use it. The options are **5 minutes (default)**, **1 hour**, and **Disabled**. Providers that support prompt caching can reuse the stable parts that Agent Mesh marks in each request. Whether a provider honors the marks depends on the provider and on how Agent Mesh reaches it. For more information about what Agent Mesh caches, see [Prompt Caching](../../concepts/smart-context-management.md#prompt-caching) in Smart Context Management. For more information about how Agent Mesh prices cached tokens, see [Pricing Models](#pricing-models).

### Custom Parameters

Model providers accept request parameters that fine-tune how a model behaves, such as how varied its responses are. The form has fields only for the few settings that most models share. Custom parameters let you set any other parameter that the model's provider supports.

Agent Mesh sends each custom parameter to the provider as a key-value pair with each request for an agent's response and with each **Test Connection** check. Agent Mesh does not send a custom parameter in these cases:

- The parameter is one that Agent Mesh reads itself. For more information, see [Parameters That Agent Mesh Reads](#parameters-that-agent-mesh-reads).
- The parameter names a field that Agent Mesh sets on every request: `model`, `messages`, `stream`, `stream_options`, `tools`, or `tool_choice`.
- The parameter is a setting that the LiteLLM library reads for itself, such as `drop_params`, `timeout`, or `organization`. To set a request timeout, use `request_timeout_seconds`.
- The request is one of the other requests that Agent Mesh makes to the model, such as a request for history compaction or a request to name a session. Agent Mesh also does not send **Max Tokens** with these requests, because a limit that works for an agent's responses may be too low for this work. For example, a **Max Tokens** value of `200` may be enough for an agent's answers but stops a summary of a long conversation before it is complete. For more information about history compaction, see [History Compaction](../../concepts/smart-context-management.md#history-compaction) in Smart Context Management.
- The parameter is `top_p`, `top_k`, `seed`, `frequency_penalty`, `presence_penalty`, or `parallel_tool_calls`, and the model's provider has no equivalent for it. For example, Agent Mesh does not send `seed` to a model whose provider is **Anthropic**.
- The parameter is `parallel_tool_calls` and the request includes no tools.
- The model is one that Agent Mesh calls through the OpenAI Responses API, such as the `-pro` models, and the parameter is one that this API does not accept, such as `stop`, `seed`, `frequency_penalty`, or `presence_penalty`. Agent Mesh logs a warning that names each one.

Request parameters are provider-specific. Each provider decides which parameters its models accept, what each parameter does, and which values it allows. A newer model may also reject a parameter that an older model from the same provider accepts. To find the parameters that your model supports, check the API reference in your provider's documentation.

Some providers expect `top_p`, `top_k`, `seed`, `frequency_penalty`, `presence_penalty`, and `parallel_tool_calls` under a different name or in a different part of the request. When you enter one of these parameters as a number, or `parallel_tool_calls` as a boolean, Agent Mesh sends it in the form that the model's provider expects.

The following table shows examples of custom parameters that many providers accept. The values are examples only, so choose your own values from your provider's documentation:

| Key | Example Value | Effect |
|---|---|---|
| `temperature` | `0.2` | Sets how varied the model's responses are. A lower value gives more focused and consistent responses, and a higher value gives more varied ones. |
| `top_p` | `0.9` | Limits each step of a response to the most likely choices. Providers usually recommend that you change `temperature` or `top_p`, but not both. If you set both for a model whose provider is **Anthropic**, Agent Mesh sends only `temperature`. |

The form has no **Temperature** field, because providers handle temperature differently and some newer models reject it. To set the temperature, add a `temperature` custom parameter.

A model that you saved with a **Temperature** value in an earlier release keeps that value, and the form shows it as a `temperature` custom parameter.

If a model rejects the `temperature` custom parameter, **Test Connection** fails, but agents that use the model stop sending the temperature and retry the request without it.

To add a custom parameter, perform these steps:

1. In the model form, expand **Advanced Settings**.

2. Under **Custom Parameters**, click **New Pair**.

3. Enter the parameter's key, such as `temperature`.

4. Enter the value:

   - Write a number or a boolean without quotation marks, such as `0.2` or `true`.
   - Agent Mesh saves any other value as text, including a quoted number, such as `"0.2"`.
   - The form also saves an object or a list as text, so you cannot set a custom parameter to an object or a list.

5. Click **Test Connection**. The test sends your custom parameters to the provider. If the provider rejects a parameter, the test fails with a message to check the model name and the generation parameters.

6. Click **Add** to save a new model, or **Save** to save changes to an existing one.

:::warning
Agent Mesh saves a quoted value, such as `"0.2"`, without an error and sends it to the provider as text. A provider that expects a number may reject a value sent as text. Agent Mesh does not send a `temperature` or `parallel_tool_calls` custom parameter saved as text.
:::

The form compares each key with a list of common request parameters for the selected provider. When a key is not on that list, the form shows the warning "Some custom parameters may not be supported by the selected model", followed by the keys that are not on the list. The list is not complete, so the warning does not mean that the provider rejects the key. Check the key's spelling against your provider's documentation, then click **Test Connection** to confirm that the provider accepts it.

:::warning
If the provider rejects the `temperature` custom parameter, Agent Mesh stops sending only the temperature. If the provider rejects an agent's request with an HTTP 400 error, Agent Mesh sends the request again without the model's custom parameters and **Max Tokens**. Agent Mesh does not check which parameter caused the error, and it does not retry an error that reports a conversation too long for the model. If the repeated request succeeds, Agent Mesh stops sending the model's custom parameters and **Max Tokens** and logs a warning that names them. Agent Mesh sends them again after you change and save the model's settings, or after Agent Mesh restarts.

**Test Connection** does not retry without your custom parameters, so it fails and shows a message inline that names the kind of problem and what to check. The message does not name the parameter that the provider rejects. To find it, remove your custom parameters, add them back one at a time, and click **Test Connection** after each one.
:::

#### Parameters That Agent Mesh Reads

A few custom parameters configure how Agent Mesh calls the provider, not how the model behaves. Agent Mesh reads these keys and does not send them to the provider. They are not on the form's list of common request parameters, so the form warns about them. You can ignore that warning.

The following table lists the supported custom parameters that tune how Agent Mesh calls the model:

| Key | Description | Default |
|---|---|---|
| `stream_idle_timeout_seconds` | The number of seconds Agent Mesh waits for more data from a streamed response before it abandons the request. For more information, see [Raising the Stream Idle Timeout](#raising-the-stream-idle-timeout). | `300` |
| `request_timeout_seconds` | The number of seconds Agent Mesh waits for the provider to respond to a request. For a streamed response, this limit ends when the response starts, and `stream_idle_timeout_seconds` applies after that. | `600` |
| `num_retries` | The number of times Agent Mesh retries a request that fails with a temporary error, such as a rate limit, a server error, or a network error. Agent Mesh does not retry a streamed response after the response starts. Set `0` to turn retries off. | `2`, or `5` for a rate-limited request |
| `llm_retry_budget_seconds` | The number of seconds Agent Mesh keeps retrying a failing request. After that time, Agent Mesh starts no new attempt, but it does not stop an attempt that is already running. Set `0` to turn retries off. | `120` |

:::warning
Enter each of these values as a number without quotation marks. Agent Mesh saves a quoted number, such as `"600"`, without an error, but reads it as `0`. A quoted timeout falls back to its default, and a quoted `num_retries` or `llm_retry_budget_seconds` turns retries off.
:::

For example, if a model's provider often rejects requests with rate-limit errors, you can let Agent Mesh retry each request more often and for longer by adding the following custom parameters:

| Key | Value |
|---|---|
| `num_retries` | `6` |
| `llm_retry_budget_seconds` | `300` |

### Custom HTTP Headers

Custom HTTP headers are headers that Agent Mesh adds to every request that it sends to the model. Use them for a header that your provider or LLM gateway requires, such as a routing or account header. Each header has the same value on every request, and a header name or value cannot contain a line break. To add a header, click **New Header** under **Custom HTTP Headers**, then enter the header name and its value.

:::warning
Agent Mesh does not mask custom parameters or custom HTTP headers. Do not enter an API key, a password, or another secret in either one. Enter credentials in the authentication fields, which Agent Mesh masks.
:::

## Raising the Stream Idle Timeout

By default, Agent Mesh abandons a streamed model response when the provider sends no data for 300 seconds, and the request fails with a `stream idle timeout` error. Some providers send a tool call only after the model finishes generating it, so a large tool-call argument, such as a complete HTML page, can leave the stream silent for several minutes. If an agent's requests fail with this error, raise the timeout on the model that the agent references.

To raise the stream idle timeout, perform these steps:

1. On the **Models** page, open the model's **Actions** menu and select **Edit**.

2. Expand **Advanced Settings**.

3. Under **Custom Parameters**, click **New Pair**, enter `stream_idle_timeout_seconds` as the key, and enter the number of seconds to wait, such as `600`, as the value.

4. Click **Save**.

You can set the same parameter when you add a model. If the form warns that some custom parameters may not be supported by the selected model, you can ignore the warning: Agent Mesh still applies the setting. A value of `0` or less uses the 300-second default. To set the same value in a declarative model resource, see [Configuring Models with the CLI](./cli.md).

Enter `stream_idle_timeout_seconds` as an unquoted number, such as `600`. For more information about quoted values, see [Parameters That Agent Mesh Reads](#parameters-that-agent-mesh-reads).

Two other timeouts can end the request before a silent stream reaches the stream idle timeout:

- When an agent delegates to a peer agent, the delegating agent receives no progress while the peer's stream is silent. Set the delegating agent's `spec.additionalConfigurations.interAgentCommunication.requestTimeoutSeconds` to a value greater than the stream idle timeout of the peer agent's model. The default is 120 seconds. For more information about the `additionalConfigurations` block, see [Configure Settings Not Yet Modeled as Fields](../agents/cli.md#configure-settings-not-yet-modeled-as-fields) in Creating Agents with the CLI.
- For an agent node in a workflow, the node timeout counts from when the node starts, so it must cover the agent's whole run, including a silent stream. In the workflow resource, set `timeout` on the node, or set `spec.appConfig.default_node_timeout` for nodes that set none. Both take a duration, such as `10m`, and the default is `5m`. For more information about workflow files, see [Creating Workflows with the CLI (Early Access)](../workflows/cli.md).

:::warning
Setting `requestTimeoutSeconds` also changes the defaults of `workflowRequestTimeoutSeconds` and `subTaskTimeoutSeconds`. Both default to 600 seconds, but after you set `requestTimeoutSeconds`, they default to your value or 300 seconds, whichever is larger. To keep them at 600 seconds, set them explicitly.
:::

## Using a Model in an Agent

Agents choose a model in the agent editor. When you create or edit an agent, the **Model** picker lists every configuration from the **Models** page by its alias, and the agent uses whichever one you select for its reasoning. A new agent uses the **general** configuration by default. For the full agent workflow, see [Creating Agents](../agents/index.md).

## Define Models as Code Instead

The Agent Mesh UI is one way to manage model configurations; the `sam` CLI is the other. With declarative config you describe a model as YAML and reconcile it into Agent Mesh with `sam config apply`, the version-controllable path that suits GitOps and automation. To create the same model from the command line, see [Configuring Models with the CLI](./cli.md).

## Next Steps

You have model configurations that your agents can use. Most readers next want to put them to work:

- To create an agent that uses one of these models, see [Creating Agents](../agents/index.md).
- To manage model configurations as version-controlled YAML, see [Managing Configuration as Code](../declarative-config/index.md).
