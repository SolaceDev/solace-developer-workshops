# [Hands-on] Event Mesh Entrypoint

Trigger the travel planning workflow from events on the Solace broker instead of from a chat.

---

## What is an entrypoint?

An entrypoint is the way into Agent Mesh from the outside. It receives a request from a person or another system, turns it into a task for an agent or workflow, and can send the result back. So far you have used one entrypoint without creating it: the built-in web chat.

Entrypoints and connectors work in opposite directions:

| | Direction | Example |
|---|---|---|
| **Entrypoint** | The outside world starts a task in Agent Mesh | A booking system publishes an event, and a workflow runs |
| **Connector** | An agent reaches out while it works on a task | FlightSearchAgent queries the flights database |

Agent Mesh has an entrypoint type for each kind of outside caller:

| Type | Who reaches in | Status |
|---|---|---|
| `event_mesh` | Systems that publish events to a Solace broker | GA |
| `webhook` | Systems that send HTTP requests, such as GitHub or a CI pipeline | GA |
| `slack` | People chatting in Slack | GA |
| `teams` | People chatting in Microsoft Teams | GA |
| `google_chat` | People chatting in Google Chat | Early access |
| `mcp` | MCP clients such as Claude Code or Cursor, calling your agents as tools | Early access |
| `agent_link` | Agents built outside Agent Mesh, joining the mesh | Early access |

Like agents and workflows, an entrypoint is a resource. You can create it in **Builder → Entrypoints**, or declare it in YAML and apply it with `sam config`.

---

## The event mesh entrypoint

An event mesh entrypoint connects to a Solace broker and subscribes to topics. Each **event rule** says:

- **What to listen for:** one or more topic subscriptions. The wildcards `*` (one level) and `>` (all remaining levels) are supported.
- **Who handles it:** an agent, with a prompt template built from the message, or a workflow, with the message as its input.
- **When to acknowledge:** as soon as the message arrives, or only after the task finishes.
- **Where the result goes:** a topic for successful results and a topic for errors.

Nobody has to open a chat. Any system that can publish to the broker can start work in Agent Mesh, and any system that subscribes to the result topic gets the answer. The publisher and the subscribers don't need to know about each other or about Agent Mesh.

---

## The use case: plan trips from booking requests

A travel booking portal lets employees request a trip through a form. Today, a travel coordinator reads every request and plans it by hand. Instead, when an employee submits the form, the portal publishes a **trip requested** event:

```
acme/travel/trip/requested/v1/{origin}/{destination}
```

The event mesh entrypoint subscribes to `acme/travel/trip/requested/v1/>`, so it receives every trip request whatever the origin and destination. For each one, it runs **TravelPlanningWorkflow** and publishes the plan to `acme/travel/trip/planned/v1`. The portal, an email service, or an approvals system can subscribe to that topic and act on the plan.

```
 Booking portal                    Agent Mesh                               Subscribers
┌──────────────┐  trip requested  ┌────────────────────────────────────┐  trip planned  ┌────────────────┐
│ request form │ ───────────────→ │ trip-requests entrypoint           │ ─────────────→ │ portal, email, │
└──────────────┘                  │   → TravelPlanningWorkflow         │                │ approvals ...  │
                                  │       flights · hotels · local     │                └────────────────┘
                                  │       → itinerary · budget         │
                                  └────────────────────────────────────┘
```

Why the workflow and not the orchestrator? The request arrives as structured data with every field the workflow needs, and the plan must be produced the same way every time. There is no conversation to manage, so the deterministic workflow is the right target.

> [!NOTE]
> The entrypoint runs the workflow directly, so the plan has no weather forecast. In the chat, the TravelOrchestratorAgent called WeatherAdvisorAgent alongside the workflow.

---

## Step 1: Review the entrypoint

Open [sample_configuration/entrypoints/trip-requests.yaml](../sample_configuration/entrypoints/trip-requests.yaml):

```yaml
kind: entrypoint
name: trip-requests
description: "Listens for trip request events on the local Solace broker, runs TravelPlanningWorkflow for each one, and publishes the finished plan back to the broker."
spec:
  type: event_mesh
  values:
    broker_url: ${SOLACE_BROKER_URL}
    broker_vpn: ${SOLACE_BROKER_VPN}
    broker_username: ${SOLACE_BROKER_USERNAME}
    broker_password: ${SOLACE_BROKER_PASSWORD}

    event_rules:
      - name: plan_requested_trips
        subscriptions:
          - topic: "acme/travel/trip/requested/v1/>"
        messageFormat: json
        targetWorkflowName: TravelPlanningWorkflow
        inputExpression: "input.payload:"
        acknowledgmentPolicy:
          mode: on_completion
          timeoutSeconds: 660
        successOutput:
          enabled: true
          topic: "acme/travel/trip/planned/v1"
          topicType: static
          responseType: structured
        errorOutput:
          enabled: true
          topic: "acme/travel/trip/failed/v1"
          topicType: static
          responseType: error
```

| Field | What it does |
|---|---|
| `broker_*` | Connects to the local broker. `sam config` reads the values from the `.env` file at the root of the repository |
| `subscriptions` | Listens for trip requests from any origin to any destination |
| `targetWorkflowName` | Sends each event to TravelPlanningWorkflow |
| `inputExpression` | Passes the JSON payload to the workflow. Because the workflow declares an `input_schema`, each payload field becomes a workflow input, such as `workflow.input.origin` |
| `acknowledgmentPolicy` | Acknowledges the event only after the workflow finishes, so a request is not lost if a run fails. The timeout is a little longer than the workflow's 10-minute limit |
| `successOutput` | Publishes the workflow result to `acme/travel/trip/planned/v1` |
| `errorOutput` | Publishes failures to `acme/travel/trip/failed/v1`, so they are visible on the broker too |

## Step 2: Review the manifest

Open [sample_configuration/manifests/13-event-mesh-entrypoint.yaml](../sample_configuration/manifests/13-event-mesh-entrypoint.yaml). It adds the entrypoint to the resources from the previous sections:

```yaml
kind: manifest
name: 13-event-mesh-entrypoint
description: Adds an event mesh entrypoint that triggers the travel planning workflow from broker events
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
```

## Step 3: Plan and apply

From the root of the repository, run:

```bash
export TRAVEL_DB_PASSWORD=travel123
sam config plan --manifest sample_configuration/manifests/13-event-mesh-entrypoint.yaml
```

The plan shows `trip-requests` to create.

```bash
sam config apply --manifest sample_configuration/manifests/13-event-mesh-entrypoint.yaml
```

> [!NOTE]
> On SAM Desktop, add `--target desktop` to both commands. You also need a Solace broker running locally on `ws://localhost:8008`.

## Step 4: Verify the entrypoint

1. Go to **Builder → Entrypoints**
1. Confirm `trip-requests` is listed and running
1. Open it to see the event rule, its subscription, and its output topics

## Step 5: Subscribe to the results

Use the **Solace Try Me** extension in VS Code to watch the result topics:

1. Open the **Solace Try Me** view from the activity bar
1. In the subscribe section, select the **Default Localhost** broker config and connect. It points at the local broker (Message VPN `default`, user `default`)
1. Subscribe to `acme/travel/trip/>`

This one subscription shows the request you publish, the plan, and any error.

## Step 6: Publish a trip request

The booking portal doesn't exist, so publish its event yourself from the **Solace Try Me** extension.

<div align="center">
  <img src="./img/try-me-publish.png" alt="Solace Try Me publish panel" width="50%" style="box-shadow: 0 4px 8px rgb(0,200,130); border-radius: 8px;">
</div>

1. Open the **Solace Try Me** view from the activity bar, and expand the **Publish** section
1. Under **Solace Broker Config**, select **Default Localhost** and click **Connect**
1. Leave **Topic** selected, and enter this topic in **Publish to topic**:

    ```
    acme/travel/trip/requested/v1/London/Paris
    ```

1. Leave **Delivery Mode** as **Direct** and **Message Type** as **TextMessage**
1. Paste this JSON into **Message Content**:

    ```json
    {
      "origin": "London",
      "destination": "Paris",
      "destination_location": "Paris, France",
      "start_date": "2027-03-10",
      "end_date": "2027-03-14",
      "travelers": 2,
      "cabin": "ECONOMY",
      "preferences": "French food, museums, and parks. Mid-range hotel."
    }
    ```

1. Click **Publish**

The payload has exactly the fields in the workflow's `input_schema`.

## Step 7: Watch the workflow run

1. In Agent Mesh, open the activity view. A new TravelPlanningWorkflow run appears, started by the entrypoint rather than a chat
1. Watch `flights`, `hotels`, and `local` run in parallel, followed by `budget` and `itinerary`
1. When the run finishes, the Try Me extension shows a message on `acme/travel/trip/planned/v1` with the flight, hotel, local experiences, itinerary, and budget

The `trip-requests` entrypoint received the event, ran the workflow, and published the plan back to the broker. Nobody opened a chat.

> [!TIP]
> Publish a second request with a different route, such as `.../requested/v1/Singapore/Tokyo`. The same subscription picks it up, because `>` matches any origin and destination.

### Try a failure

In the Try Me **Publish** section, publish a request that is missing required fields to `acme/travel/trip/requested/v1/London/Rome`:

```json
{"origin": "London", "destination": "Rome"}
```

The workflow rejects the input before any node runs, and the error appears on `acme/travel/trip/failed/v1`.

---
Section complete! Close this file and return to the Workshop Tracker to continue.
