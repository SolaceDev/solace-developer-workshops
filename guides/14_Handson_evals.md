# [Hands-on] Evaluations

Test FlightSearchAgent against a set of known questions, score every answer automatically, and get a number you can track as the agent changes.

---

## What are evals?

Agents are nondeterministic. The same request can produce a different answer after you change the agent's instructions, its model, or one of its connectors. Clicking through a few chats doesn't tell you whether a change made the agent better or worse.

Evaluations (evals) are automated tests for agents. You write down requests with known good answers, run the agent on each one, and score every response. Each run gives you a pass rate. You run the same eval again after every change, and compare the results.

In Agent Mesh, an eval is made of three resources:

| Resource | What it is | In this section |
|---|---|---|
| **Dataset** | A named set of examples. Each example has a prompt, and optionally an expected response and facts the response must or must not contain | `flight-search-tests`: 6 flight search requests |
| **Evaluator** | A scorer that grades one response | `flight-search-accuracy`, plus the built-in `Output Facts` |
| **Experiment** | A dataset, a target agent or workflow, and up to 5 evaluators. Running it produces a report | `flight-search-eval` |

### Evaluator types

| Type | How it scores | Examples |
|---|---|---|
| **Heuristic** | Rules, with no LLM call. Fast, free, and the same result every time | `valid_json`, `levenshtein`, `rouge`, `Output Facts`, `Workflow Path` |
| **LLM-as-a-judge** | An LLM grades the response with a prompt you write, and picks one label from a scale you define | Built-in: `LLM Judge`, `Factuality`, `Closed QA`, `SQL`, and more. Or your own |
| **Decision** (early access) | A decision model answers one typed question about the response | "Did the agent answer every part of the question?" |

An LLM judge sees more than the final answer. Agent Mesh also gives it the agent's **execution transcript**: every tool the agent called, with the parameters it passed and the results it got back. So a judge can check *how* the agent got its answer, for example that the prices came from a database query and were not invented.

Heuristic and LLM evaluators work well together. A heuristic catches hard facts cheaply. A judge grades what rules can't, such as whether the agent followed its process.

### How evals are configured

You can build all three resources in the web UI under **Evaluations → Experiment Lab**, or declare them in YAML like every other resource and apply them with `sam config`:

```
sample_configuration/
├── datasets/
│   ├── flight-search-tests.yaml              the dataset
│   └── flight-search-tests.examples.csv      its examples
├── evaluators/
│   └── flight-search-accuracy.yaml           the LLM judge
└── experiments/
    └── flight-search-eval.yaml               dataset + agent + evaluators
```

Then run an experiment from the UI, or with `sam eval run`. Because `sam eval run` fails when the pass rate is below a threshold, you can also run it in a CI pipeline to block a change that makes the agent worse.

---

## Step 1: Review the dataset

Open [sample_configuration/datasets/flight-search-tests.yaml](../sample_configuration/datasets/flight-search-tests.yaml). It names the dataset and points at a CSV file with the examples:

```yaml
kind: dataset
name: flight-search-tests
description: "Test cases for FlightSearchAgent: ..."
spec:
  examples_file: flight-search-tests.examples.csv
```

Open [flight-search-tests.examples.csv](../sample_configuration/datasets/flight-search-tests.examples.csv). Each row is one example:

| Column | What it holds |
|---|---|
| `sequence_number` | The example's position |
| `prompt` | The request sent to the agent |
| `expected_response` | What a correct answer contains. The LLM judge compares against it |
| `expected_facts` | Values the response must contain (`required`) or must not contain (`forbidden`). The `Output Facts` evaluator checks them |

The six examples each test a different part of the agent's instructions. The expected answers come from the travel database itself:

| # | Prompt | What it tests |
|---|---|---|
| 1 | Economy, Singapore to Tokyo, 1 traveler | A simple direct search. Tokyo has two airports, so the agent must search by city |
| 2 | Economy, London to Paris, 2 travelers | Multiplying the price by the number of travelers |
| 3 | Business, New York to London | A different cabin class |
| 4 | Bengaluru to San Francisco | No cabin given (default ECONOMY), a city stored as BANGALORE, and no direct flight, so the agent must find a connection |
| 5 | The best hotel in Tokyo | An out-of-scope request. The agent must decline and must not search |
| 6 | Premium economy, Singapore to Tokyo, 3 travelers | Another cabin class and a total price |

> [!TIP]
> A good dataset covers the agent's normal requests, its rules, and its edge cases, not just the easy path. Add a row every time you find a request the agent gets wrong.

## Step 2: Review the evaluator

Open [sample_configuration/evaluators/flight-search-accuracy.yaml](../sample_configuration/evaluators/flight-search-accuracy.yaml):

```yaml
kind: evaluator
name: flight-search-accuracy
description: "Judges whether FlightSearchAgent answered with real flights ..."
spec:
  type: llm_judge
  model: general
  promptTemplate: |
    ...
    Request:
    {{ Prompt }}

    What a correct answer contains:
    {{ Expected Response }}

    Agent response:
    {{ Response }}
    ...
    Reply with exactly one label:
    - correct: meets every check
    - partial: ...
    - incorrect: ...
  choiceScores:
    correct: 1.0
    partial: 0.5
    incorrect: 0.0
```

| Field | What it does |
|---|---|
| `type: llm_judge` | An LLM grades each response |
| `model` | The model alias the judge uses. `general` is the default alias |
| `promptTemplate` | The grading instructions. `{{ Prompt }}`, `{{ Expected Response }}`, and `{{ Response }}` are filled in for each example. `{{ Response }}` is required |
| `choiceScores` | The labels the judge can choose, and the score each one is worth. A score of 0.5 or higher counts as a pass |

The judge also receives the execution transcript, so the template asks it to check that the agent queried `flight_offers` and that every price came from a query result.

The experiment also uses **Output Facts**, a built-in heuristic evaluator. You don't declare it. It checks each response against the example's `expected_facts`, with no LLM call.

## Step 3: Review the experiment

Open [sample_configuration/experiments/flight-search-eval.yaml](../sample_configuration/experiments/flight-search-eval.yaml):

```yaml
kind: experiment
name: flight-search-eval
description: "Runs the flight-search-tests dataset against FlightSearchAgent ..."
spec:
  datasetId: flight-search-tests
  targetAgent: FlightSearchAgent
  evaluatorIds:
    - flight-search-accuracy
    - Output Facts
  primaryEvaluatorId: flight-search-accuracy
  runsPerExample: 1
  maxWorkers: 3
```

| Field | What it does |
|---|---|
| `datasetId` | The dataset to run, by name |
| `targetAgent` | The agent under test. Use `targetWorkflow` to test a workflow instead |
| `evaluatorIds` | The evaluators that score each response, by name. Up to 5 |
| `primaryEvaluatorId` | The evaluator whose score is the headline number |
| `runsPerExample` | How many times to run each example. Run each one several times to see how consistent the agent is |
| `maxWorkers` | How many examples run at the same time |

## Step 4: Review the manifest

Open [sample_configuration/manifests/14-evals.yaml](../sample_configuration/manifests/14-evals.yaml). It adds the three eval resources to the resources from the previous sections:

```yaml
kind: manifest
name: 14-evals
description: Adds a dataset, an LLM judge, and an experiment that evaluate FlightSearchAgent
target:
  url: http://localhost:8800
resources:
  toolsets:
    - travel-planner
  connectors:
    - flights-db
    - hotels-db
    - places-mcp
  agents:
    - FlightSearchAgent
    - HotelSearchAgent
    - LocalExperiencesAgent
    - TravelOrchestratorAgent
  workflows:
    - TravelPlanningWorkflow
  entrypoints:
    - trip-requests
  datasets:
    - flight-search-tests
  evaluators:
    - flight-search-accuracy
  experiments:
    - flight-search-eval
```

## Step 5: Plan and apply

From the root of the repository, run:

```bash
export TRAVEL_DB_PASSWORD=travel123
sam config plan --manifest sample_configuration/manifests/14-evals.yaml
```

The plan shows `flight-search-tests`, `flight-search-accuracy`, and `flight-search-eval` to create.

```bash
sam config apply --manifest sample_configuration/manifests/14-evals.yaml
```

> [!NOTE]
> On SAM Desktop, add `--target desktop` to both commands.

Go to **Evaluations → Experiment Lab** and open the **Datasets**, **Evaluators**, and **Experiments** tabs to see the new resources.

## Step 6: Run the experiment

Run the experiment from the terminal:

```bash
sam eval run flight-search-eval --manifest sample_configuration/manifests/14-evals.yaml --threshold 0.8
```

The command starts a run, prints each example's result as it finishes, and ends with a summary for each evaluator. It exits with an error if fewer than 80% of the results pass, which is how you would use it in a CI pipeline.

> [!TIP]
> You can also run it from the UI: open the experiment in **Evaluations → Experiment Lab → Experiments** and click **Run Experiment**.

A run takes a few minutes. Each example is a full agent run with database queries, followed by a call to the judge.

## Step 7: Review the results

1. In **Evaluations → Experiment Lab → Experiments**, open `flight-search-eval`
1. The results screen shows the overall score, a chart of scores over time, and the report history
1. Open the latest report, and open an example to see:
    - the agent's response
    - the score from each evaluator, with the judge's reasoning
    - for Output Facts, which facts held and which were missing

> [!NOTE]
> A failure on the first run is common, and it doesn't always mean the agent is wrong. Read the reasoning first. Sometimes the expected answer or the evaluator is too strict, and sometimes the agent really did break a rule.

## Step 8: Change the agent and compare

Evals pay off when you change something:

1. Go to **Builder → Agents** and edit FlightSearchAgent. For example, remove the line about default values (1 traveler, ECONOMY) from its instructions
1. Click **Save and Deploy**
1. Run the experiment again
1. Compare the new report with the previous one in the report history. Example 4, which has no cabin in the prompt, is the most likely to change

Put the instructions back when you are done, or apply the manifest again to restore them.

---
Section complete! Close this file and return to the Workshop Tracker to continue.
