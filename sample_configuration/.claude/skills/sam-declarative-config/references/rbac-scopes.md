# RBAC scope reference

Scopes are the permission strings a role grants. They appear in `rbacRole.spec.scopes`; every other RBAC kind references roles by name and never names a scope directly.

## Grammar

Every scope is three colon-separated segments: `<category>:<resource>:<verb>`.

The second segment addresses *which* instances the scope covers:

| Segment 2 | Meaning | Example |
|---|---|---|
| `<id>` | One named instance | `agent:hr-bot:invoke` |
| `*` | Any instance, or the whole collection where the category has no instances | `agent_builder:*:update` |
| `_` | Older spelling of `*`; some entries in the following catalog, and roles that hold them, still use it | `rbac:_:read` |

Write `*` in segment 2, even where the following catalog shows `_`: write `rbac:*:read` for `rbac:_:read`. A `*` covers any instance where the category has instances and the whole collection where it has none, so a `*` alone does not mean the scope takes an instance id.

In a **granted** scope, a segment-2 `_` is read as `*` — they are the same permission in two spellings, so a role holding `connector:_:*` satisfies a check for `connector:*:read`. The equivalence applies only to segment 2 of a three-segment scope: a segment-3 `_` is never a wildcard over verbs, and it never rewrites the scope being checked. The equivalence is what makes `*` safe to write for a `_` catalog entry, and it keeps roles that hold `_` working.

The bare `*` is a separate, legacy spelling of the universal grant (equivalent to `*:*:*`). Both are live in shipped role seeds; prefer `*:*:*` in new config.

## Verbs

Use only the verbs that the following assignable scope catalog uses: the CRUD verbs `read`, `create`, `update`, `delete`, plus `invoke` and the per-subject verbs a category lists (such as `read_feedback`). The synonyms `view`, `edit`, `write`, `manage`, `execute` and `delegate` are not used by any gate — a role granting one is stored without error and authorizes nothing.

## Invoke scopes are resolved per instance

The scope that gates invoking a mesh participant depends on what the participant is, so an invoke grant cannot be written generically:

| Target | Scope |
|---|---|
| Deployed workflow | `workflow:<uuid>:invoke` |
| Platform-deployed agent | `agent:<uuid>:invoke` |
| Plain-named (config) agent | `agent:<name>:invoke` |

`agent:*:invoke` does **not** cover deployed workflows — those gate on the `workflow` category. A role meant to invoke both needs a scope in each.

## Who may write RBAC config

Every RBAC write — roles, grants, claim mappings, service accounts and the default-role set — requires the universal grant (`*:*:*` or the legacy `*`). A caller holding `rbac:*:read` can plan but not apply: `sam config plan` still previews the changes, then each write is refused with "RBAC management requires a super administrator". Nothing is partially written, since the refusal is uniform.

## Assignable scope catalog

Generated from the CLI's own catalog at the bundled version. A scope outside this list, other than the `*` spelling of a `_` entry, is not gated by any route, so it is stored without error and grants nothing, except `budget:*:assign`, `budget:*:create`, `budget:*:delete`, `budget:*:update`: routes enforce these, but they are reserved for the universal grant and the built-in `sam_manager` role, so do not put them on a custom role.

| Scope | Name | Description |
|---|---|---|
| `*:*:read_usage` | View usage | View every user's LLM spend and token usage on the Cost and Token Usage dashboard: totals, the breakdowns by workflow, agent, user and model, each user's name and email, and the budget that applies to each user. Also shows what evaluation runs cost. |
| `activity:*:read` | View all users' activity | View task activity across all users through the Activity Monitor — grants tenant-wide reports, cross-user failure lists, and full task traces. Content read is bundled: a holder can read any user's prompts, tool arguments, tool results and system prompt, including the raw task export. It grants reads only — it never permits cancelling or modifying another user's task. Users without this scope see their own task activity and the activity of the agents they hold a trace read on. |
| `agent:*:invoke` | Invoke agents | Invoke (chat with or delegate to) agents over A2A. |
| `agent:*:read_feedback` | View agent feedback | View thumbs feedback on tasks handled by any agent. |
| `agent:*:read_trace` | View agent traces | Open the full contents of task traces, including prompts, tool inputs and outputs, for every agent. A trace opens only when every agent it ran is covered. Also lists every agent's top-level tasks, whoever ran them, including runs attributed to service accounts, and opens them. With evidence:*:read, the agent:*:read_trace grant also opens the evidence store's plain-language explanations of findings and the evaluation sets drafted for them, which a model writes from traces of any agent. |
| `agent_builder:*:delete` | Delete agents | Delete agents. |
| `agent_builder:*:deploy` | Deploy agents | Deploy agents. |
| `agent_builder:*:read` | View agents | View agent configuration. |
| `agent_builder:*:test` | Test agents | Run agents in test mode. |
| `agent_builder:*:update` | Update agents | Update agent configuration. |
| `agent_builder:_:create` | Create agents | Create new agents. |
| `budget:*:read` | View budgets | View LLM spend budgets, which budget is each tier's default, and which budget and top-up apply to the Agent Mesh and to each user who has signed in and each service account, with their names and emails. |
| `builder:_:use` | Use builders | Access the agent and workflow builder section of the UI. |
| `connector:*:delete` | Delete connectors | Delete connectors. |
| `connector:*:read` | View connectors | View connector configuration. |
| `connector:*:update` | Update connectors | Update connector configuration. |
| `connector:_:create` | Create connectors | Create new connectors. |
| `deployment:_:read` | View deployments | View the deployment audit log. |
| `entrypoint:*:delete` | Delete entrypoints | Delete entrypoints. |
| `entrypoint:*:deploy` | Deploy entrypoints | Deploy entrypoints. |
| `entrypoint:*:read` | View entrypoints | View entrypoint configuration. |
| `entrypoint:*:update` | Update entrypoints | Update entrypoint configuration. Naming a different service account, or making the entrypoint run as one, requires holding that service account's scopes. Other edits do not, so the holder can change what an entrypoint does even when it runs with more access than the holder has. |
| `entrypoint:_:create` | Create entrypoints | Create new entrypoints. An entrypoint can name or run as only service accounts whose scopes the holder holds, including the built-in default service account when no service account is set. |
| `evaluation:_:create` | Create evaluations | Create evaluation datasets and experiments, including the service account an experiment's runs execute as. Naming a service account requires holding its scopes. Leaving it unset requires the scopes of the built-in evaluation service account, which the experiment then runs as. Runs also reach the tool credentials connected to that service account. |
| `evaluation:_:delete` | Delete evaluations | Delete evaluation datasets and experiments. |
| `evaluation:_:invoke` | Run evaluations | Trigger evaluation runs, and connect or disconnect the tool credentials their service account runs with. |
| `evaluation:_:read` | View evaluations | View evaluation datasets, experiments, and runs. With the evidence evaluation sets feature on, these include the sets the evidence store drafts: a model writes their problem statements, requests and expected responses from agents' traces, and may paraphrase what the traces say. |
| `evaluation:_:update` | Update evaluations | Update evaluation datasets and experiments, including the service account an experiment's runs execute as. Changing that service account requires holding the new one's scopes. Other edits do not, so the holder can change what an experiment does even when it runs with more access than the holder has. |
| `evidence:*:read` | View the evidence store | View evidence population health, the ingestion quarantine, the content-free trace evidence and the findings grouped from it, the configuration drift findings computed from the deployment (skill ids and tool names, no trace content), the configuration change proposals drafted from it, and each evidence pass's daily limit and use; a proposal's summary and values also need the read scope of the agent or skill it changes. A finding's plain-language explanation and its evaluation set, which a model writes from its traces, also need agent:*:read_trace. It shows every agent's and workflow's name, usage and cost, and who decided each proposal, whichever agents the caller can otherwise read. |
| `evidence:*:update` | Operate the evidence store | Request quarantine retries, derivation rebuilds and bounded rewinds of evidence population, and raise an evidence pass's daily limit for the rest of the UTC day, by at most its configured limit and, for evaluation sets, no further than their daily maximum. |
| `evidence_proposal:*:update` | Review configuration proposals | Reject or dismiss the configuration change proposals drafted from evidence findings. A rejection holds its target off for the cooldown; a dismissal frees the target at once and holds only the proposal's finding off for a day. Either also takes evidence:*:read and the read scope of the agent or skill the proposal changes. |
| `model_config:*:delete` | Delete model configurations | Delete model configurations. |
| `model_config:*:read` | View model configurations | View model configuration. |
| `model_config:*:update` | Update model configurations | Update model configuration. |
| `model_config:_:create` | Create model configurations | Create new model configurations. |
| `notify:_:read_others` | Read others' notifications | Read other users' notifications and notification settings, and mark their notifications read. |
| `notify:_:send` | Send notifications | Let agents send notifications with the notify_user tool. |
| `notify:_:send_others` | Send notifications to others | Send notifications to other users, and change, delete or answer the notifications and notification settings of other users. |
| `profile_provider:*:read` | View profile provider | View which toolset is wired as the identity profile provider. |
| `profile_provider:_:update` | Manage profile provider | Configure the identity profile provider. |
| `project:_:share` | Share projects | Share projects with other users. |
| `prompt:_:share` | Share prompts | Share saved prompt templates with other users. |
| `rbac:_:read` | View roles & permissions | View RBAC roles, assignments, and claim mappings. |
| `skill:*:delete` | Delete skills | Delete skills. |
| `skill:*:read` | View skills | View skill configuration. |
| `skill:*:update` | Update skills | Update skill configuration. |
| `skill:_:create` | Create skills | Create new skills. |
| `toolset:*:delete` | Delete toolsets | Delete toolsets. |
| `toolset:*:read` | View toolsets | View toolset configuration. |
| `toolset:*:update` | Update toolsets | Update toolset configuration. |
| `toolset:_:create` | Create toolsets | Create new toolsets. |
| `webui_settings:*:read` | View web UI settings | View the instance-level web UI settings overrides (branding, assistant defaults, and feedback handling). |
| `webui_settings:*:update` | Update web UI settings | Set or clear instance-level web UI settings overrides, including the system purpose injected into web UI tasks and whether user feedback is published to the event mesh. |
| `workflow:*:invoke` | Invoke workflows | Invoke workflows over A2A. |
| `workflow:*:read_feedback` | View workflow feedback | View thumbs feedback on tasks handled by any workflow. |
| `workflow_builder:*:delete` | Delete workflows | Delete workflows. |
| `workflow_builder:*:deploy` | Deploy workflows | Deploy workflows. |
| `workflow_builder:*:read` | View workflows | View workflow configuration. |
| `workflow_builder:*:update` | Update workflows | Update workflow configuration. |
| `workflow_builder:_:create` | Create workflows | Create new workflows. |

## Verifying a role after apply

Read the stored role back and confirm the scopes are the ones you authored:

```
sam api /api/v2/platform/rbac/roles
```

A clean `sam config plan` on the next run is the other signal: it means the platform's copy matches the repo. Read `references/rbacRole.md` for the role file's own shape.
