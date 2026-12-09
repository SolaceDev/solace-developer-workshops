---
published: true
title: "Step 7: Add an Entrypoint"
description: Deploy an Event Mesh Entrypoint that subscribes to a local event broker so agents respond automatically to low-stock events.
sidebar_position: 70
type: tutorial
tags: [product:agent-mesh]
---

# Step 7: Add an Entrypoint

You've completed [Step 6: Test Agent Competence with Evaluations](evaluations.md).

So far, you've interacted with agents through the chat interface in the Solace Agent Mesh UI. In production, agents often need to respond to events from external systems, for example, a low-stock alert from an inventory system or an order notification from an ecommerce platform.

Entrypoints connect Agent Mesh to these external systems, whether the system is a human or another service that initiates a stimulus. An entrypoint listens for incoming triggers, translates them into agent requests with the right prompts, and publishes the agent's response back to the source. Agent Mesh supports several entrypoint types: Slack, Microsoft Teams, Model Context Protocol (MCP), Event Mesh, and Webhook. For the complete list, see [Configuring Entrypoints](../../building/entrypoints/index.md).

This is the opposite direction from the connector you added in [Step 4: Add a Connector](add-connector.md). A connector lets an agent retrieve data from an external system while it's already handling a request. An entrypoint lets an external system initiate that request in the first place.

This step demonstrates the Event Mesh entrypoint, which subscribes to topics on an event broker. When a message arrives on a subscribed topic, the entrypoint forwards it to your agents for processing, enabling event-driven automation without manual interaction.

## Before You Begin

An Event Mesh entrypoint requires a Solace event broker to subscribe to. This tutorial uses a local event broker running in Docker.

If you don't already have an event broker running, you can start one with Docker or Podman:

**Docker:**

```bash
docker run -d -p 8008:8008 -p 55555:55555 -p 8080:8080 -p 1883:1883 -p 5672:5672 -p 9000:9000 --shm-size=2g --name=solace solace/solace-pubsub-standard
```

**Podman:**

```bash
podman run -d -p 8008:8008 -p 55555:55555 -p 8080:8080 -p 1883:1883 -p 5672:5672 -p 9000:9000 --shm-size=2g --name=solace solace/solace-pubsub-standard
```

Podman users may need to run `podman machine init` and `podman machine start` first if no machine exists.

This command starts an event broker with the following connection parameters:

- Event broker URL — `ws://localhost:8008`
- Message VPN — `default`
- Client Username — `default`
- Client Password — (empty)
- Web console — [http://localhost:8080](http://localhost:8080) (for publishing test messages)

:::note
The default credentials in this step (the empty client password and the `admin` / `admin` console login) and the `sam_dev_user` identity in the entrypoint configuration are for local testing only. Do not use them in a production deployment.
:::

## Configure the Entrypoint

You can create entrypoints using Quick Build, the **Create Entrypoint** option in the Entrypoints tab, or as YAML files deployed via the Agent Mesh CLI. This tutorial uses the CLI approach, which is recommended for production deployments. You'll create two files:

- an entrypoint resource file that defines how to connect to the event broker and what to do with incoming messages
- a manifest file that tells the CLI which resources to deploy and where

Just like the workflow deployment you built in [Step 5: Create a Workflow](deterministic-workflow.md), a declarative entrypoint deployment is a folder of YAML files: one file defining the entrypoint and a manifest file that tells the CLI what to deploy and where. Create that folder structure now:

```text no-copy
solly-coffee-entrypoint/
└── entrypoints/
```

### Create an Entrypoint Resource File

The entrypoint resource file defines how Agent Mesh connects to the event broker. It specifies which topics to subscribe to, which agent handles incoming messages, and where to publish responses. The event broker connection values in this file (`broker_url`, `broker_vpn`, `broker_username`, `broker_password`) match the connection parameters listed in **Before You Begin**.

Create a file named `inventory-alerts.yaml` inside the `entrypoints` folder and paste the following content:

```yaml
kind: entrypoint
name: inventory-alerts
description: Listens for low-stock events and triggers purchase order generation.
spec:
  type: event_mesh
  deploy: true
  values:
    broker_url: "ws://localhost:8008"
    broker_vpn: default
    broker_username: default
    broker_password: ""
    event_rules:
      - name: low_stock_alerts
        subscriptions:
          - topic: "sollys/inventory/alerts/>"
        messageFormat: json
        targetAgent: Orchestrator
        promptTemplate: "Process this inventory alert: {payload}"
        defaultUserIdentity: sam_dev_user
        successOutput:
          enabled: true
          topic: "sollys/inventory/processed"
```

The following table describes what each section does.

| Field | Purpose |
| --- | --- |
| `kind: entrypoint` | Specifies the resource type as an entrypoint |
| `spec.type: event_mesh` | Specifies this entrypoint connects to a Solace event broker |
| `broker_url`, `broker_vpn` | Specifies the connection details for the event broker |
| `subscriptions` | Specifies the topics to listen for. The `>` wildcard matches any subtopic (for example, `coffee-beans`, `milk`) |
| `targetAgent` | Specifies the agent that receives incoming messages. The Orchestrator analyzes the incoming message and decides which agents to invoke |
| `promptTemplate` | Specifies how to format the message for the agent, where `{payload}` expands to the full JSON message |
| `defaultUserIdentity` | Specifies a static identity string attached to every event this rule processes |
| `successOutput` | Specifies the topic to publish the agent's response to (here, `sollys/inventory/processed`). Subscribing to it lets you see the results |

### Create a Manifest File

The manifest is the entry point for the `sam config apply` command. It tells the CLI which Agent Mesh instance to deploy to and lists the resources to include. The CLI looks for resource files in conventional folders (`entrypoints/`, `workflows/`, `agents/`) and matches them by their `name` field. This manifest follows the same shape as the one you created in [Step 5: Create a Workflow](deterministic-workflow.md), just pointing at a different resource type.

Create a file named `manifest.yaml` in the root of your project folder (next to the `entrypoints` folder) and paste the following content:

```yaml
kind: manifest
name: solly-coffee-entrypoint
description: Event Mesh entrypoint for Solly's Coffee tutorial.
target:
  name: desktop
resources:
  entrypoints:
    - inventory-alerts
```

The `target.name` value `desktop` is a reserved name that resolves to the address of your running Agent Mesh UI, so you don't need to look up a URL or port. The `resources.entrypoints` list references the entrypoint by its `name` field (`inventory-alerts`), and the CLI finds the corresponding file at `entrypoints/inventory-alerts.yaml`.

Your final project structure looks like this:

```text no-copy
solly-coffee-entrypoint/
├── manifest.yaml
└── entrypoints/
    └── inventory-alerts.yaml
```

## Deploy the Entrypoint

With the configuration files in place, you can now deploy the entrypoint using the CLI. The CLI reads the manifest, finds the referenced entrypoint file, and deploys it to Agent Mesh. To deploy the entrypoint, perform these steps:

1. Open a terminal (PowerShell or Command Prompt on Windows; Terminal on macOS/Linux).
2. Navigate to your project folder:

   ```bash
   cd path/to/solly-coffee-entrypoint
   ```

3. Apply the configuration:

   ```bash
   sam config apply -m manifest.yaml
   ```

4. Verify the deployment succeeded. You see:

   ```text no-copy
   Applied entrypoints:
     + inventory-alerts  created
   Deployments:
     * inventory-alerts  deploy completed
   ```

5. In Agent Mesh UI, in the navigation bar, select **Builder > Entrypoints** and verify the entrypoint shows status **Running**.

## Test the Entrypoint

Test the entrypoint by publishing a message to the event broker and observing the agent's response. You'll use the event broker's built-in **Try Me!** tool, which lets you publish and subscribe to topics directly from your browser.

### Subscribe to the Response Topic

First, set up a subscriber so you can see the agent's response when it arrives:

1. Open the event broker's web console at [http://localhost:8080](http://localhost:8080).
2. Log in with username `admin` and password `admin`.
3. In the navigation bar, select **Try Me!**. The Try Me! tool opens a split view with a Subscriber panel on the left and a Publisher panel on the right.

   ![Solace event broker Try Me! tool with Subscriber and Publisher panels.](../../../../static/img/event-broker-try-me.png)

4. In the **Subscriber** panel, click **Connect**. Leave the default connection settings (Client Username set to `default`, no password).
5. In the topic subscriber field, enter `sollys/inventory/processed` and click **Subscribe**. This is the topic where the entrypoint publishes agent responses.

### Publish a Low-Stock Alert

Now simulate an inventory system sending a low-stock alert:

1. In the **Publisher** panel, click **Connect**. Leave the default connection settings.
2. In the publish to topic field, enter `sollys/inventory/alerts/coffee-beans`. This topic matches the entrypoint's subscription pattern.
3. In the message body, paste the following JSON:

   ```json
   {
     "item": "coffee beans",
     "current_quantity": 5,
     "threshold": 10,
     "location": "Main Store"
   }
   ```

4. Click **Publish** to send the message to the event broker.
5. Watch the **Subscriber** panel. Within a few seconds, a response appears containing a generated purchase order from your agent.

### Understanding What Occurred

When you published the message, these events occurred:

1. The Event Mesh entrypoint received the message on topic `sollys/inventory/alerts/coffee-beans`, which matched its subscription pattern `sollys/inventory/alerts/>`.
2. The entrypoint rendered the prompt template, replacing `{payload}` with the JSON message.
3. It sent the formatted prompt to the Orchestrator.
4. The Orchestrator analyzed the alert, recognized the low-stock condition (5 < 10), and invoked your purchase order agent.
5. The agent generated a purchase order and returned the result.
6. The entrypoint published the response to `sollys/inventory/processed`.

This sequence is event-driven automation: an external system published an event, and your agents responded automatically.

## Tutorial Summary

With the Event Mesh entrypoint deployed, your agents can respond to business events from any system that can publish to an event broker. This pattern scales to real-world integrations: inventory systems, order platforms, IoT sensors, and more.

This completes the core agent development lifecycle:

- Build — Created agents using Quick Build, connected to external data via connectors, and coordinated agents with workflows and orchestration.
- Test — Validated agent competence with evaluations.
- Deploy — Deployed workflows and entrypoints using the CLI.
- Observe — Monitored agent interactions through the Activities view.
- Improve — Refine agents using evaluation results and observability data. Step 6 shows how to edit an agent and re-run an experiment.

## Tutorial Steps

You've completed step 7 of the tutorial. Click **Next Steps** to continue.

| Step | Description |
| :---: | --- |
| ![Step 1](../../../../static/img/num1.png) | **Install Agent Mesh - Complete** |
| ![Step 2](../../../../static/img/num2.png) | **Configure Your LLM Provider - Complete** |
| ![Step 3](../../../../static/img/num3.png) | **Build Multi-Agent Orchestration - Complete** |
| ![Step 4](../../../../static/img/num4.png) | **Add a Connector - Complete** |
| ![Step 5](../../../../static/img/num5.png) | **Create a Workflow - Complete** |
| ![Step 6](../../../../static/img/num6.png) | **Test Agent Competence with Evaluations - Complete** |
| ![Step 7](../../../../static/img/num7.png) | **Add an Entrypoint - Complete** |
| ![Complete](../../../../static/img/complete.png) | **[Next Steps](next-steps.md)** |

You can return to [Try Agent Mesh](index.md) at any time.
