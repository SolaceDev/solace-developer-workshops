---
published: true
title: "Step 3: Build Multi-Agent Orchestration"
description: Create two agents with Quick Build and watch the Orchestrator delegate a multi-step request across both of them.
sidebar_position: 30
type: tutorial
tags: [product:agent-mesh]
---

# Step 3: Build Multi-Agent Orchestration

You've completed [Step 2: Configure Your LLM Provider](configure-llm.md).

An agent is a worker powered by a large language model (LLM) that performs a specific task. You give it instructions, connect it to tools and data sources, and it reasons through requests using natural language. Instead of writing code for every scenario, you describe what you want the agent to do and it figures out how.

In this step, you create two agents: one that checks inventory levels and one that generates purchase orders. Then you see how the Orchestrator, a built-in agent that coordinates other agents, can delegate a multi-step request across both of them. This delegation is dynamic orchestration, where an LLM analyzes what you need and decides which agents to call.

:::note
LLMs are nondeterministic. The exact agent names, follow-up questions, and responses you see may differ from this tutorial depending on your LLM provider, model version, and Solace Agent Mesh release.
:::

## The Scenario: Solly's Coffee

Imagine you run a coffee business, Solly's Coffee, and you want to automate inventory management. When stock runs low, you need to check current levels and generate purchase orders. This two-step process benefits from coordination between specialized agents.

To set up this process, you'll create two agents:

- Inventory Checker — An agent that reports current stock levels for coffee shop supplies.
- Purchase Order — An agent that generates restock orders when inventory is low.

The Orchestrator coordinates them to handle requests like "check our coffee bean inventory and reorder if we're low".

The Orchestrator isn't a special system component. It's a regular Agent Mesh agent, included by default, that's configured to delegate tasks instead of completing them itself. Like any agent, it reasons with an LLM: it reads each available agent's description, tools, and skills, then uses the general model (configured in [Step 2: Configure Your LLM Provider](configure-llm.md)) to decide which agent handles a request. Any agent can be configured to delegate work this way. The Orchestrator is the one Agent Mesh provides by default.

## Create the Agents

Agent Mesh provides several ways to create agents, including manual configuration, CLI, and AI-assisted generation. This tutorial uses Quick Build, a guided conversational experience that's great for quickly prototyping and iterating on an agent's design. When you're happy with an agent, you can also define it as version-controlled YAML for production deployment, the same way you'll do for workflows in Step 5.

Quick Build may ask a few clarifying questions as it works through your request. For example, it might ask about file formats, what to name the agent, or whether you want the agent available for interactive chat or only for workflows. Analyzing your request and responses and presenting a build plan can take a short time, depending on your LLM provider and model.

You create each agent in its own Quick Build conversation. Each Quick Build conversation is one build, so after the first agent is deployed, you start a new conversation for the second agent:

1. In the navigation bar, select **Builder > Quick Build**.

   ![Chat interface in Quick Build for creating agents with natural language.](../../../../static/img/sam-quickbuild.png)

2. In the **Chat Input** field, paste the following text to describe the first agent:

   ```text
   I want to create an agent that checks inventory levels for a single coffee shop. It should read from inventory CSV files shared in the conversation and report current quantities when asked. It should provide clear, factual reports including item names, current quantities, and units of measurement. If asked about an item not in inventory, it should inform the user that item is not tracked. It only reports quantities. It does not flag low stock or make recommendations.
   ```

3. Review the build plan. Quick Build proposes an agent configuration with a name, instructions, and tools suited to the task. Select **Build & Activate** to deploy the agent.

   Quick Build creates and deploys the agent. This can take a few minutes, depending on your LLM provider and model. When it's finished, it may ask if you want to **Switch to Test Mode**. Skip this for now. You'll build the second agent first, then test both together.

4. After the first agent is complete, select **New build session** (**+**), to the left of the build name at the top of the Quick Build page, to start a new conversation.

5. In the **Chat Input** field of the new conversation, paste the following text to describe the second agent:

   ```text
   I want to create an agent that generates purchase orders for a coffee shop chain. When given an item name, current quantity, and reorder threshold, it should generate a structured purchase order including: PO number (auto-generated), date, item details, and reorder quantity (typically 2-3x the threshold, used as a general guideline). It should output the PO as a formatted text file that can be sent to suppliers. Supplier information should be built into the agent.
   ```

6. Quick Build may ask a few clarifying questions again before presenting the plan. Review the build plan and select **Build & Activate**.

When the second agent finishes building, Quick Build may again ask if you want to **Switch to Test Mode**. Skip this too. First you'll confirm both agents are deployed, then test them together in a new chat.

## Verify the Agents

You can confirm both agents are deployed and running:

1. In the navigation bar, select **Builder > Agents**.
2. Verify both agents appear in the list with status **Running**.

The following image shows both agents running:

![Agents page showing both agents with Running status.](../../../../static/img/sam-agents-running.png)

:::note
Quick Build generates agent names based on your description. Your agents may have slightly different names (for example, `InventoryChecker` versus `Inventory-Checker`). Note the exact names because you'll need them in later steps.
:::

## Test Dynamic Multi-Agent Orchestration

Now we'll test how the Orchestrator dynamically coordinates your two agents:

1. In the navigation bar, select **New Chat**.
2. Ensure **Orchestrator** is selected as the active agent.
3. In the **Chat Input** field, enter the following text to create some inventory data:

   ```text
   Create a coffee shop inventory file with these items:
   - Coffee beans: 8 lbs
   - Whole milk: 15 gallons
   - Paper cups (16 oz): 120 units
   - Cup lids: 85 units
   - Vanilla syrup: 4 bottles

   Save it as inventory.csv
   ```

   The file is saved to the conversation, and your agents can access it. You can also download it from the chat interface if needed.

4. In the **Chat Input** field, enter the following text to test multi-agent coordination:

   ```text
   Check our current coffee bean inventory and if we have less than 10 lbs, generate a purchase order to restock.
   ```

Watch the response. The Orchestrator coordinates both agents to fulfill your request:

1. Plans the approach — The Orchestrator announces it will first check inventory, then conditionally generate a purchase order.
2. Calls Inventory Checker — Delegates to your inventory checking agent to read the current stock level.
3. Evaluates the result — Sees that 8 lbs is below the 10 lb threshold.
4. Calls Purchase Order — Delegates to your Purchase Order agent to generate a restock order.
5. Returns unified response — Combines results from both agents into a comprehensive answer.

You can review what happened in two different views:

- **Activities** — Select **Activities** in the navigation bar to see the sequence of agent calls for your request.

  ![Activities view showing the sequence of agent calls for the request.](../../../../static/img/sam-workflow-activities.png)

- **Agent Mesh (Hierarchical layout)** — Select **Agent Mesh** in the navigation bar. On the **Agents** tab, select the **Hierarchical** layout in the top right, to see a visual representation of the agent hierarchy.

  ![Hierarchical view showing Orchestrator agent with the two agents you created as subagents.](../../../../static/img/sam-agent-hierarchical.png)

Any agent can be configured this way. For example, your inventory checking agent can have its own subagents for different warehouse locations or inventory categories, orchestrating inventory tasks across them.

Now that you have agents ready to work, you'll connect them to an external data source to get data they need to complete tasks.

## Tutorial Steps

You've completed step 3 of the tutorial. Click the link next to **Next Lesson** in the table to continue.

| Step | Description |
| :---: | --- |
| ![Step 1](../../../../static/img/num1.png) | **Install Agent Mesh - Complete** |
| ![Step 2](../../../../static/img/num2.png) | **Configure Your LLM Provider - Complete** |
| ![Step 3](../../../../static/img/num3.png) | **Build Multi-Agent Orchestration - Complete** |
| ![Step 4](../../../../static/img/num4.png) | **Next Lesson: [Step 4: Add a Connector](add-connector.md)** |
| ![Step 5](../../../../static/img/num5.png) | **Create a Workflow** <!-- upcoming --> |
| ![Step 6](../../../../static/img/num6.png) | **Test Agent Competence with Evaluations** <!-- upcoming --> |
| ![Step 7](../../../../static/img/num7.png) | **Add an Entrypoint** <!-- upcoming --> |
| ![Complete](../../../../static/img/complete.png) | **Next Steps** <!-- upcoming --> |

You can return to [Try Agent Mesh](index.md) at any time.
