# Kind: `experiment`

Manifest path: `resources.experiments`

An experiment binds a dataset to a target, an agent or a workflow, and a
list of evaluators, parameterising the evaluation run. Trigger an experiment
from the CLI with `sam eval run <experiment-name>` (it polls the run
to completion and prints a results summary).

Cross-resource references — `datasetId`, `evaluatorIds`,
`primaryEvaluatorId`, `models[].modelConfigId` — take *names* rather than
platform UUIDs. The reconciler resolves names to IDs at apply time using
the platform's list of datasets, evaluators and models; a dangling
reference hard-errors at plan time with a clear message naming the
missing resource.

The optional `models` field pins which model configs the agent runs
under: a list (max 3) of maps, each keyed by `modelConfigId` naming a
model by its name (the model's alias). A model's platform ID is also
accepted, but it only applies to the installation it came from. Omit
`models` to evaluate the agent's configured model.

`runAs` names the service account the experiment's runs execute as. Give it a
bare name (`runAs: reporting-evals`) and the platform stores the subject
`system:reporting-evals`; an already-prefixed value is kept as-is, so both
spellings of the same principal read as unchanged. The manifest is the
desired state: omitting `runAs` reverts the experiment to the built-in
eval service account, so declare it explicitly on any experiment that needs a
scoped principal.

That built-in principal is `system:eval`, which holds `agent:*:invoke`,
`workflow:*:invoke`, and `tool:*:*`.

Runs carry exactly the scopes that principal holds. The platform resolves it
from one merged view — the baked-in system defaults, the operator's
authorization config, and service accounts and role grants provisioned as platform
records — so a `serviceAccount` you declare in the same manifest takes effect
without touching any mounted YAML.

The named service account has to exist when the experiment is saved: the
platform refuses a `runAs` naming one that does not. `apply` creates service
accounts before experiments, so declare the `serviceAccount` in the same
manifest. Saving also needs the applying credential to hold every scope that
service account holds, and the 403 lists the missing ones. An unset `runAs`
counts as `system:eval`, so creating an experiment without one, or clearing
`runAs`, needs `agent:*:invoke`, `workflow:*:invoke`, and `tool:*:*`. An
update that leaves `runAs` alone is not checked.

The service account also has to hold a role by the time a run starts. A
`runAs` that resolves to no scopes fails the run with a message naming the
principal, rather than executing it under a broader grant. Check the platform log
line `execution service: run publishing as principal` for the `runAs` a run
actually used, and the signer's WARN for a refusal.

`runAs` cannot name a built-in principal an entrypoint runs as (`system:default`,
`system:channel`); `sam config plan` flags it and the platform rejects the write. Tool credentials
are keyed by principal, so an experiment naming one would share a credential
slot with live traffic — and the Connect Tools panel would then offer to
disconnect it out from under that traffic. Declare a service account of your own
instead. Note that this rejection covers only the built-ins: reusing one custom
service account across a live entrypoint's `run_as` and an experiment's `runAs`
collides on the same credential key.

Experiments depend on their referenced datasets and evaluators, so
list them in the manifest's `resources:` block under
`datasets:` and `evaluators:` (or import the relevant sources). The
reconciler applies datasets and evaluators before experiments so a
fresh apply lands cleanly.

### Workflow targets (Early Access)

Set `targetWorkflow` instead of `targetAgent` to evaluate a workflow; set
one or the other, never both. It takes the workflow's name. `sam config
plan` accepts a workflow declared in the same manifest or one already on
the platform, and fails on any other name.

Each example of a workflow experiment's dataset gives the workflow its
input as `inputData`, a JSON object matching the workflow's input schema
(the dataset's `input_data` column). An example with only a prompt sends
the prompt as the workflow's text input. The response the evaluators grade
is the workflow's output.

The platform checks a workflow experiment when it is saved and refuses it
when the workflow does not exist, when the `runAs` principal cannot invoke
it (`workflow:*:invoke` covers every workflow), or when an example's input
does not fit the workflow's input schema or attaches an input file. The
error names each refused example by its sequence number.

On a workflow target, `models` sets the model for the workflow's agent
steps; omit it and each step runs on its own configured model.

Two built-in evaluators check expectations stored on each example:
`Workflow Path` grades the steps a workflow ran against the dataset's
`expected_path` column, and `Output Facts` checks the response against its
`expected_facts` column. Name them in `evaluatorIds` like any other
evaluator.

```yaml
kind: experiment
name: order-exceptions-regression
description: Order exception workflow against the regression set.
spec:
  datasetId: order-exceptions
  targetWorkflow: order_exception_handler
  evaluatorIds: ["Workflow Path", "Output Facts"]
  primaryEvaluatorId: Workflow Path
```


## Schema

Authoring fields for the "experiment" resource.

| Field | Type | Required | Validation | Description |
|---|---|---|---|---|
| `name` | `string` | yes | max 255 | Name is the experiment's display name (unique per platform). |
| `description` | `string` |  |  | Description summarises the experiment's purpose. |
| `datasetId` | `string` | yes | max 255 | DatasetID references the dataset to evaluate against. In config-apply manifests this is the dataset's name, resolved to an ID at apply time. |
| `targetAgent` | `string` |  | max 255 | TargetAgent is the name of the agent under evaluation. Set it or targetWorkflow, not both. |
| `targetWorkflow` | `string` |  | max 255 | TargetWorkflow is the name of the workflow under evaluation, in place of targetAgent: set one or the other, not both. Its examples carry inputData matching the workflow's input schema. |
| `models` | `list<object>` |  | max 3 | Models optionally pins which model configs the agent runs under; each entry is a map keyed by "modelConfigId" (the model-config to use). In config-apply manifests this is the model's name, resolved to an ID at apply time; a model ID is also accepted. At most 3 entries; omit to use the agent's configured model. |
| `runsPerExample` | `integer` |  | 1–10; tri-state pointer | RunsPerExample repeats each example this many times (1–10; default 1). |
| `maxWorkers` | `integer` |  | 1–20; tri-state pointer | MaxWorkers caps concurrent example evaluations (1–20). |
| `evaluatorIds` | `list<string>` | yes | len 1–5 | EvaluatorIDs lists the evaluators to score with (their names in config-apply manifests). At least one is required; at most 5. |
| `primaryEvaluatorId` | `string` |  | tri-state pointer | PrimaryEvaluatorID names the evaluator whose score is the headline metric; it must be one of evaluatorIds. |
| `runAs` | `string` |  | tri-state pointer | RunAs names the Agent Mesh service account this experiment's runs execute as. A bare name is namespaced to system:<name>; an already-prefixed value is kept as-is. Omit (or send an empty string) to run as the built-in eval service account. Runs carry exactly the scopes that principal holds, resolved from the platform's merged RBAC state (baked-in system defaults, operator authorization YAML, and DB-provisioned service accounts and role grants). A save that sets or changes the service account must name one that exists, and the caller must hold every scope it holds. The check also covers a create that leaves runAs unset, which runs as the eval service account. An update that does not change runAs is not checked. A principal that holds no scopes when the run starts fails the run rather than executing under a broader grant. Built-in service accounts other than the eval one are rejected: tool credentials are keyed by principal, so an experiment naming one would share a credential slot with the Agent Mesh features that run as it, which Connect Tools then offers to disconnect. Declare a service account of your own instead. |

## Example

```yaml
kind: experiment
name: example_experiment
# optional: description: "Example experiment description (replace me)."
spec:
  datasetId: ""
  # optional: targetAgent: ""
  # optional: targetWorkflow: ""
  # optional: models: []  # see schema for element shape
  # optional: runsPerExample: 1
  # optional: maxWorkers: 1
  evaluatorIds: []
  # optional: primaryEvaluatorId: ""
  # optional: runAs: ""
```
