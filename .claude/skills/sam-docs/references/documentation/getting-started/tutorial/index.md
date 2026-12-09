---
published: true
title: Try Agent Mesh
description: A hands-on tutorial that builds a multi-agent system for a fictional coffee shop with Solace Agent Mesh UI and the Agent Mesh CLI.
sidebar_position: 0
type: tutorial
tags: [product:agent-mesh]
---

# Try Agent Mesh

In this tutorial, you build a multi-agent system for a fictional coffee shop, Solly's Coffee. Your agents check inventory levels, pull product data from a supplier's REST API, generate purchase orders when stock runs low, and respond automatically when events arrive on an event broker.

Along the way, you'll see how Agent Mesh handles the hard parts of agent coordination: routing requests to the right specialist, connecting agents to external data via connectors, enforcing consistent business processes, validating agent behavior before deployment, and exposing agents to external systems through entrypoints. The tutorial covers both dynamic orchestration, where a large language model (LLM) decides which agents to call, and deterministic workflows, where the execution path is prescribed in code.

This tutorial follows the agent development lifecycle, a framework for building production-ready agents:

- Build — Create and configure agents.
- Test — Validate agent behavior with evaluations.
- Deploy — Push configurations to production environments.
- Observe — Monitor agent performance and interactions.
- Improve — Refine agents based on production feedback.

## Prerequisites

This tutorial uses both the Agent Mesh UI and the Agent Mesh CLI. The Agent Mesh UI runs locally and connects to an LLM provider for AI capabilities; the Agent Mesh CLI deploys your configurations to it.

Before you begin, make sure you have the following items:

- A supported operating system — Windows 10 and later, macOS 11 and later, or Linux
- LLM API credentials — from Anthropic, OpenAI, Google, Azure, AWS, or a local Ollama installation
- Docker or Podman — required for Step 7 only, to run a local event broker instance
- 60-90 minutes — to complete the tutorial

## Tutorial Steps

Complete the steps in order. Each step builds on agents and configurations created in earlier steps.

| Step | Description |
| :---: | --- |
| ![Step 1](../../../../static/img/num1.png) | **[Step 1: Install Agent Mesh](install-sam.md)** |
| ![Step 2](../../../../static/img/num2.png) | **[Step 2: Configure Your LLM Provider](configure-llm.md)** |
| ![Step 3](../../../../static/img/num3.png) | **[Step 3: Build Multi-Agent Orchestration](multi-agent-orchestration.md)** |
| ![Step 4](../../../../static/img/num4.png) | **[Step 4: Add a Connector](add-connector.md)** |
| ![Step 5](../../../../static/img/num5.png) | **[Step 5: Create a Workflow](deterministic-workflow.md)** |
| ![Step 6](../../../../static/img/num6.png) | **[Step 6: Test Agent Competence with Evaluations](evaluations.md)** |
| ![Step 7](../../../../static/img/num7.png) | **[Step 7: Add an Entrypoint](entrypoints-sam.md)** |
| ![Complete](../../../../static/img/complete.png) | **[Next Steps](next-steps.md)** |
