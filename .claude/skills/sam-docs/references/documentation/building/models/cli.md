---
published: true
title: Configuring Models with the CLI
description: Define a model configuration as declarative-config YAML and apply it into Agent Mesh with sam config.
sidebar_position: 2
type: howtoguide
tags: [product:agent-mesh]
---

# Configuring Models with the CLI

To create and manage model configurations from the Solace Agent Mesh UI, and to understand what a model configuration is and how agents use it, see [Configuring Models](./index.md). This page covers authoring a model as version-controllable YAML, called *declarative config*: the YAML specific to the `model` kind. For the `sam config plan`, `apply`, and `pull` workflow that applies to every kind, see [Managing Configuration as Code](../declarative-config/index.md).

The example on this page is an Anthropic model, the same kind of configuration the Agent Mesh UI page builds, so you can compare the two paths directly.

## Before You Start

You need a running Agent Mesh instance to apply config to. For how to install or deploy one, see [Install and Deploy](../../installing/index.md).

The `general` and `planning` model aliases already exist in every deployment; this page adds another alongside them.

## Write the Model

A model is one file under the `models/` directory of a declarative-config repo, listed by name in the manifest:

```yaml
# manifest.yaml
kind: manifest
name: models
description: Model configurations.
target:
  url: http://127.0.0.1:8800
resources:
  models:
    - analysis
```

The following file defines an Anthropic model. The alias is the top-level `name`; the provider, model, endpoint, and credentials live under `spec`:

```yaml
# models/analysis.yaml
kind: model
name: analysis
description: General-purpose model for analysis tasks.
spec:
  provider: anthropic
  modelName: claude-sonnet-4-6
  apiBase: https://api.anthropic.com
  authConfig:
    type: apikey
    api_key: ${ANTHROPIC_API_KEY}
  maxInputTokens: 200000
```

The top-level `name` is the model's *alias*, the identity agents reference; use kebab-case for portability. The optional top-level `description` is the **Description** field in the Agent Mesh UI. The fields under `spec` map to the sections of the UI editor:

| Field | Description |
|---|---|
| `provider` | The model provider: `anthropic`, `openai`, `azure_openai`, `bedrock`, `google_ai_studio`, `vertex_ai`, `ollama`, `custom` (any OpenAI-compatible endpoint), or `typesafe` (decision models only). The `openai` and `google_ai_studio` providers serve both chat models and decision models. This is the **Model Provider** picker in the UI. |
| `modelType` | Optional. Either `chat` or `decision` (Early Access). The default is `chat`, the type every agent uses. Only workflow decision nodes and decision-model evaluators can call a `decision` model, which requires `provider: typesafe`, `provider: openai`, or `provider: google_ai_studio`. You cannot change the type, or a decision model's provider, after you create the model. For more information, see [Define a Decision Model (Early Access)](#define-a-decision-model-early-access). |
| `modelName` | The provider's model identifier, such as `claude-sonnet-4-6`. This is the **Model Name** field. For `provider: custom`, start the identifier with a model prefix, such as `anthropic/` in `anthropic/claude-sonnet-4-6`, to select the API that Agent Mesh uses to call a chat model. If the identifier has no prefix that Agent Mesh recognizes, Agent Mesh selects the API from the whole identifier. For a Claude model behind an OpenAI-compatible large language model (LLM) gateway, write `openai/claude-sonnet-4-6`. If the identifier already starts with a prefix that Agent Mesh recognizes, such as `openai/gpt-oss-120b` on a vLLM server, add the API's prefix in front, as in `openai/openai/gpt-oss-120b`. For more information, including how Agent Mesh selects the API from an identifier without a recognized prefix, see [Setting the Model Prefix for a Custom Model](./index.md#setting-the-model-prefix-for-a-custom-model) in Configuring Models. |
| `apiBase` | The provider endpoint. This is the **API Base URL** field. For a chat model with `provider: custom` or `provider: openai`, you can set it to either a base URL or the provider's complete chat completions URL, ending in `/chat/completions`. For more information, see [Entering an API Base URL for a Custom Model](./index.md#entering-an-api-base-url-for-a-custom-model) in Configuring Models. |
| `authConfig` | The credentials, keyed by a `type` discriminator: `apikey` takes an `api_key`; `none` takes no credentials; `oauth2` takes `client_id`, `client_secret`, and `token_url`; `azure_workload_identity` takes the `client_id` and `tenant_id` of a Microsoft Entra identity. This is the **Authentication Type** field and its credential inputs. For more information about `azure_workload_identity`, including the provider it requires, see [Authenticating Models with Azure Workload Identity](./azure-workload-identity.md). |
| `modelParams` | Optional. The settings in the **Advanced Settings** section of the Agent Mesh UI: `max_tokens` is **Max Tokens**, `cache_strategy` is **Prompt Caching Strategy**, `extra_headers` holds the **Custom HTTP Headers**, and every other key is a custom parameter, such as `temperature` or `stream_idle_timeout_seconds`. For more information, see [Set Advanced Settings](#set-advanced-settings). |
| `maxInputTokens` | Optional context-window limit, the **Max Input Tokens** field. |
| `pricing` | Optional. The model's prices per 1,000,000 tokens in US dollars (USD): `input`, `output`, `cacheRead`, and `cacheWrite`, each a quoted decimal string such as `"3"` or `"0.30"`. This is the **Pricing** section in the Agent Mesh UI. For more information, see [Pricing Models](./index.md#pricing-models). |

The following rules apply to `pricing`:

- Give each rate at most four decimal places.
- Quote each rate. The `sam config plan` command fails on an unquoted YAML number.
- Set `input` and `output` together.
- Set both cache rates, `cacheRead` and `cacheWrite`, or neither, and set them only with `input` and `output`. If you leave out both cache rates, Agent Mesh prices cached tokens at the input rate.
- List every rate that you want to keep. Running `sam config apply` replaces the whole price, so it clears any rate you leave out of `pricing`.
- Omit `pricing` to manage the price in the Agent Mesh UI instead, or write `pricing: {}` to clear it.

Never commit a real key. Reference it with `${ANTHROPIC_API_KEY}`, and `sam config apply` substitutes the value from the environment. For the full secret-handling rules, see [Managing Configuration as Code](../declarative-config/index.md).

To discover every field the `model` kind accepts, run `sam config schema show model`. To print a templated starting file, run `sam config schema example model`.

:::note
For a local or self-hosted, OpenAI-compatible endpoint such as Ollama, set `authConfig` to `{type: none}`; no key is required. Set `provider` to `ollama`, or to `custom` for any other OpenAI-compatible endpoint. This is the **Authentication Type** set to **None** in the UI.
:::

## Set Advanced Settings

The `modelParams` map holds the settings that the **Advanced Settings** section of the Agent Mesh UI shows. Agent Mesh sends each custom parameter, except the few that it reads itself, to the provider with each request for an agent's response and with each **Test Connection** check in the Agent Mesh UI. To set a request parameter that your provider supports, add it as a key, such as `temperature: 0.2`. For more information about each setting, custom parameters, and the parameters that Agent Mesh reads, see [Configuring Advanced Settings](./index.md#configuring-advanced-settings) in Configuring Models.

The following block adds a 1-hour prompt cache, a longer stream idle timeout, more retries, and a custom HTTP header to the `analysis` model. Add it to the `spec` of `models/analysis.yaml`:

```yaml
# models/analysis.yaml
...
spec:
  modelParams:
    cache_strategy: 1h
    stream_idle_timeout_seconds: 600
    num_retries: 4
    extra_headers:
      X-Team-Id: analytics
...
```

The following rules apply to `modelParams`:

- Set `cache_strategy` to `5m`, `1h`, or `none`. These values match the **5 minutes (default)**, **1 hour**, and **Disabled** options in the Agent Mesh UI. The `sam config plan` command accepts any other value without an error, but Agent Mesh uses `5m` instead. For more information, see [Prompt Caching](../../concepts/smart-context-management.md#prompt-caching) in Smart Context Management.
- Write each number and boolean without quotation marks. The `sam config plan` command accepts a quoted number or boolean without an error, but Agent Mesh does not apply it as written:
  - For a parameter that Agent Mesh reads, such as `stream_idle_timeout_seconds: "600"`, Agent Mesh reads the value as `0`. A quoted timeout falls back to its default, and a quoted `num_retries` or `llm_retry_budget_seconds` turns retries off.
  - For `temperature`, `max_tokens`, or `parallel_tool_calls`, such as `temperature: "0.2"` or `parallel_tool_calls: "true"`, Agent Mesh does not send the parameter to the provider.
  - For any other custom parameter, such as `top_p: "0.9"`, Agent Mesh sends the value to the provider as text, and a provider that expects a number may reject it.
- Do not use the name of a field that Agent Mesh sets on every request as a custom parameter: `model`, `messages`, `stream`, `stream_options`, `tools`, or `tool_choice`. The `sam config plan` command accepts them without an error, but Agent Mesh does not send them to the provider.
- Do not use the name of a setting that the LiteLLM library reads for itself, such as `drop_params`, `timeout`, or `organization`, as a custom parameter. The `sam config plan` command accepts them without an error, but Agent Mesh does not send them to the provider.
- Write `extra_headers` as a map of header names to values, such as `X-Team-Id: analytics`.
- List every setting that you want to keep. Running `sam config apply` replaces the whole `modelParams` map, including any setting that you added in the Agent Mesh UI.
- Unlike `pricing`, omitting `modelParams` does not keep the advanced settings that you set in the Agent Mesh UI. Running `sam config apply` on a file without `modelParams` clears every advanced setting of the model. For example, if you set **Prompt Caching Strategy** to **1 hour** in the Agent Mesh UI and then apply a file without `modelParams`, the model returns to the 5-minute default.

:::warning
Agent Mesh does not mask `modelParams`, including `extra_headers`. Do not put an API key, a password, or another secret in `modelParams`. Put credentials in `authConfig`.
:::

## Define a Decision Model (Early Access)

:::warning
This feature is in the Early Access stage and under active development. Configuration schemas and behavior are subject to change. We recommend that you do not use this feature in production environments.
:::

A decision model is the model that workflow decision nodes and decision-model evaluators call. For how decision nodes use it, see [Routing with Decision Nodes (Early Access)](../workflows/decision-nodes.md). For how evaluators use it, see [Decision-Model Evaluators (Early Access)](../../evaluating-agent-performance/evaluators.md#decision-model-evaluators-early-access). The following file defines a TypeSafe decision model with the alias `ticket-router`, which a workflow names in its `decision.model_alias` field and an evaluator names in its `model` field:

```yaml
# ticket-router.yaml
kind: model
name: ticket-router
description: TypeSafe decision model for workflow decision nodes.
spec:
  modelType: decision
  provider: typesafe
  modelName: jev-1.13.0            # pin a version; the provider can move an alias such as jev-latest
  apiBase: https://api.typesafe.ai  # set it explicitly; if omitted, every plan reports a change
  authConfig:
    type: apikey
    api_key: ${TYPESAFE_API_KEY}
```

To reach TypeSafe through OpenRouter instead, set `apiBase` to `https://openrouter.ai/api` and `modelName` to `typesafe/jev-1.13`. With the same `apiBase`, you can set `modelName` to `openai/gpt-6-luna-decisions` instead. That model reads images as well as text, and so do the Jev models, whether `apiBase` is the TypeSafe API or OpenRouter. For more information, see [Sending Images to the Decision Model](../workflows/decision-nodes.md#sending-images-to-the-decision-model).

The following file defines an OpenAI decision model with the alias `ticket-router-openai`.

```yaml
# ticket-router-openai.yaml
kind: model
name: ticket-router-openai
description: OpenAI decision model for workflow decision nodes.
spec:
  modelType: decision                  # without it, an openai model is a chat model
  provider: openai
  modelName: gpt-6-luna
  apiBase: https://api.openai.com/v1   # set it explicitly; if omitted, every plan reports a change
  authConfig:
    type: apikey
    api_key: ${OPENAI_API_KEY}
```

The following file defines a Google AI Studio decision model, which calls the Google Gemini Decisions API, with the alias `ticket-router-gemini`. The model authenticates with the same Google AI Studio API key that a Gemini chat model uses.

```yaml
# ticket-router-gemini.yaml
kind: model
name: ticket-router-gemini
description: Gemini decision model for workflow decision nodes.
spec:
  modelType: decision                  # without it, a google_ai_studio model is a chat model
  provider: google_ai_studio
  modelName: gemini-decision-1
  apiBase: https://generativelanguage.googleapis.com/v1beta   # set it explicitly; if omitted, every plan reports a change
  authConfig:
    type: apikey
    api_key: ${GEMINI_API_KEY}
```

A decision-model evaluator (Early Access) can also call a decision model. To limit the size of each call, the evaluator reads the `max_state_bytes` entry in `modelParams`, or `maxInputTokens` when `max_state_bytes` is not set. The Agent Mesh UI does not offer either setting for a decision model, so set them in this file. For more information, see [Sizing Cases to the Decision Model](../../evaluating-agent-performance/evaluators.md#sizing-cases-to-the-decision-model).

Save each file under the `models/` directory, and list its name, such as `ticket-router`, under `resources.models` in your manifest. Then apply it as described in [Apply and Verify](#apply-and-verify).

The following rules apply to a decision model:

- Always set `apiBase`. Agent Mesh fills in an omitted value, so the `sam config plan` command reports a difference from your file on every run.
- The `api_key` is required. The `sam config plan` command fails on a new decision model without one, and on an update that switches its `authConfig` to another type. An update that omits the key keeps the stored one.
- The `modelType` cannot change after creation. The `sam config plan` command fails on a file that changes it, and on a `provider: typesafe` model that omits `modelType: decision`. A `provider: openai` or `provider: google_ai_studio` model that omits `modelType` is a chat model.
- A decision model's `provider` cannot change after creation. The `sam config plan` command fails on a file that changes it. To move to another provider, define a new decision model and point your workflows at it.
- An agent cannot use a decision model.
- While workflow decision nodes and decision-model evaluators are both disabled, the `sam config plan` command fails on a new decision model, and Agent Mesh rejects any request to create one. You can still edit existing decision models.
- You cannot rename a decision model while a workflow's `decision.model_alias` names it, in either the workflow's saved version or its deployed version.
- The `sam config apply --prune` command deletes models after it applies and redeploys workflows, so you can point a workflow at a new decision model and remove the old one in a single apply. The command never undeploys a workflow to delete a model. While any workflow still names the model, including a workflow that `--no-deploy` left deployed on that model, the deletion fails and the error names the workflow. A later apply skips any workflow whose file is unchanged, so before you apply again, redeploy that workflow on another decision model yourself.

:::warning
A workflow decision node sends its input to a third party. That third party is the decision model's provider (TypeSafe, OpenAI, or Google), or a pass-through service such as OpenRouter that forwards the call. For a workflow that you save in the Agent Mesh UI or apply with `sam config apply`, registering a decision model is what allows that data to leave your deployment. Review the provider's data-processing terms before you register one. Decision nodes are enabled by default, but an administrator can disable them by setting the `SAM_FEATURE_WORKFLOW_DECISION_NODE` environment variable to `false`.
:::

## Apply and Verify

Preview the change with `sam config plan -m manifest.yaml`, then apply the manifest to create the model:

```bash
sam config apply -m manifest.yaml
```

```text
Applied models:
  + analysis             created
```

To confirm the result, export the model back into YAML with `sam config pull --only model --name analysis --url http://127.0.0.1:8800 -o ./pulled`, or open the Agent Mesh UI and find `analysis` on the **Models** page. A model has no deploy phase; after it is applied, it is immediately available for agents to reference.

A manifest that lists only `analysis` shows the seeded `general` and `planning` as deletes in the plan, but `apply` leaves them in place. For how the plan and apply diff works, including the display-only delete entries and `--prune`, see [Managing Configuration as Code](../declarative-config/index.md).

A toolset or agent can set the model its remote tools call with a tool's `_model_alias` setting. When a toolset or agent in your manifest names a model that `--prune` would delete, `sam config plan` prints a warning that names the toolset or agent, and `sam config apply --prune` fails. Point the toolset or agent at another model before you prune the model. For more information, see [Choosing the Model for a Remote Tool](../tools.md#choosing-the-model-for-a-remote-tool).

## What Next?

You have a model defined as version-controllable YAML. Most readers next:

- To manage model configurations from the Agent Mesh UI, see [Configuring Models](./index.md).
- To point an agent at this model by its alias, see [Creating Agents with the CLI](../agents/cli.md).
- For the plan, apply, and pull workflow that applies to every kind, see [Managing Configuration as Code](../declarative-config/index.md).
