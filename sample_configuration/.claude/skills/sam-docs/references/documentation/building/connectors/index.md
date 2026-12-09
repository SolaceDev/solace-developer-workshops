---
published: true
title: Configuring Connectors
description: Configure shared external data sources and services—knowledge bases, databases, web search, MCP servers, OpenAPI endpoints—and assign them to agents in Agent Mesh.
sidebar_position: 0
type: explanation
tags: [product:agent-mesh]
---

# Configuring Connectors

Connectors allow your agents to access external data sources and services. You configure each connector with credentials and connection details for a specific system. Agents use connectors to retrieve information, execute queries, and interact with external platforms through natural language conversations.

:::note
Some connector types require outbound network access from your Solace Agent Mesh deployment to reach external systems.
:::

## Connector Types

Agent Mesh provides the following connector types, grouped into Apps (purpose-built integrations for specific products), Custom (you bring your own specification or endpoint), and Experimental (in active development, except MongoDB, which is in the Beta stage). Web Search connectors are in the Early Access stage.

### Apps

- [Amazon Bedrock Connectors](./amazon-bedrock/index.md)—retrieve context from Amazon Bedrock Knowledge Bases for Retrieval-Augmented Generation
- [Event Mesh Connectors](./event-mesh/index.md)—send messages to backend services over a Solace event broker using Request-Reply or Publish-Subscribe
- [SQL Connectors](./sql/index.md)—query and analyze database information using natural language
- [Slack Connectors](./slack/index.md)—send messages and update existing messages in Slack channels
- [Web Search Connectors (Early Access)](./web-search/index.md)—search the internet through Tavily or Exa and cite the sources

### Custom

- [MCP Connectors](./mcp/index.md)—communicate with remote Model Context Protocol (MCP) servers and access external tools
- [OpenAPI Connectors](./openapi/index.md)—interact with REST APIs described by OpenAPI specifications

### Experimental

These connector types are in the Experimental stage and under active development, except MongoDB, which is in the Beta stage. Their configuration schemas and behavior are subject to change. We recommend that you do not use the Experimental connector types in production environments.

- [AWS Context Connectors (Experimental)](./mcp/aws-context.md)—answer from the shared business knowledge that AWS Context builds over your AWS data
- [Document Database Connectors](./document-db/index.md)—query MongoDB collections (Beta) or Amazon DynamoDB tables (Experimental) through natural language
- [Graph Database Connectors (Experimental)](./graph-db/index.md)—query Neo4j or Amazon Neptune graph databases using Cypher through natural language
- [Search Connectors (Experimental)](./search/index.md)—query Elasticsearch clusters or Amazon OpenSearch domains through natural language

## Creating Connectors

You create connectors through the **Connectors** section of the Agent Mesh UI:

1. Navigate to the **Connectors** page
2. Click **Create Connector**
3. Select the connector type
4. Fill in the required fields

Required fields vary by connector type, but all connectors require a unique name and connection credentials appropriate for the target system.

After you create a connector, you can assign it to any agent in your deployment. Reusing a single connector across agents avoids duplicating connection configuration. Workflows can also reference a connector directly from a tool node in declarative config, calling its tools without an agent; see [Call Tools Directly with Tool Nodes](../workflows/cli.md#call-tools-directly-with-tool-nodes). Web Search and AWS Context connectors are the exceptions: tool nodes do not offer their tools, so use an agent node instead.

## Shared Credential Model

All connector types in Agent Mesh implement a shared credential model. When you create a connector, you configure it with credentials such as database passwords, API keys, or cloud service account tokens. All agents assigned to that connector use the connector's credentials and have identical access permissions to the external system. AWS Context connectors that use **Sign in with AWS (each user)** are an exception: each user signs in with their own AWS identity. For more information, see [Credentials](./mcp/aws-context.md#credentials).

You cannot restrict one agent to read-only access and another agent to write access if they share the same connector. Security boundaries exist at the external system level (database permissions, API scopes, and similar controls), not at the connector assignment level within Agent Mesh.

If different agents require different levels of access to the same system, you must create multiple connectors with different credentials, each having appropriate permissions configured in the external system.

## Assigning Connectors to Agents

You assign connectors to agents through Agent Builder. When creating or editing an agent, you select connectors from the available connectors list. You can assign multiple connectors to a single agent if it needs to access multiple external systems.

Changes to a connector's assignment (adding or removing it from an agent) take effect when you next deploy the agent. Changes to a connector's own configuration are different: Agent Mesh automatically redeploys the affected agents. For more information, see [Editing Connectors](#editing-connectors).

## Managing Connectors

You can edit a connector's configuration or delete a connector at any time through the Connectors interface.

### Editing Connectors

You can modify connector configurations at any time through the Connectors interface. When you save changes, Agent Mesh automatically redeploys all deployed agents — and workflows — that use the connector. The redeployed agents use the updated configuration, including any new credentials or connection details.

You cannot change a connector's type or subtype after creation. To switch a connector to a different type, delete the existing connector and create a new one.

### Deleting Connectors

You can delete a connector at any time, even if agents are assigned to it. When you delete a connector that agents are using, Agent Mesh automatically redeploys those agents without the deleted connector's tools. The agents continue to run but can no longer access the external system that the connector provided.

The deletion process removes the connector configuration from Agent Mesh but does not affect the external system. Database users, API keys, and other external credentials remain in place, requiring separate cleanup if you no longer need them.

## Access Control

Connector operations require specific role-based access control (RBAC) capabilities. The following table shows the capabilities and what they control:

| Capability                 | Purpose                                 |
| -------------------------- | --------------------------------------- |
| `connector:*:create`       | Create connectors                       |
| `connector:*:read`         | View and list connectors                |
| `connector:*:update`       | Modify connectors and their credentials |
| `connector:*:delete`       | Delete connectors                       |

For detailed information about configuring role-based access control and assigning capabilities to users, see [RBAC Reference](../../reference/rbac-reference.md).

## What Next?

You have just reviewed how connectors work. Most readers next want to create their first connector and assign it to an agent, starting with [SQL Connectors](./sql/index.md).
