---
published: true
title: AWS Context Connectors (Experimental)
description: Connect agents to an AWS Context agent context so they answer from the shared business knowledge that AWS Context builds over your AWS data.
sidebar_position: 3
type: howtoguide
tags: [product:agent-mesh]
---

# AWS Context Connectors (Experimental)

:::warning
This feature is in the Experimental stage and under active development. Configuration schemas and behavior are subject to change. We recommend that you do not use this feature in production environments.
:::

AWS Context builds a context graph over your data in Amazon Aurora, Amazon DynamoDB, Amazon Athena, Amazon Redshift, and Amazon S3 Tables, and serves it to agents through a hosted Model Context Protocol (MCP) server in each AWS Region where AWS Context is available. An AWS Context connector connects Solace Agent Mesh agents to one agent context on that server. Agents can then search the graph, follow its relationships, and ask the retrieval agent that AWS Context provides questions about your data.

The connector is a subtype of the MCP connector type that [MCP Connectors](./index.md) describes. Agent Mesh fills in the server URL, signs every request with AWS Signature Version 4 (SigV4) or lets each user sign in with AWS, and sends the agent context ID on every call to a tool that takes one. Agent Mesh removes the ID from the tool arguments that the large language model (LLM) sees, so the LLM never supplies it.

## Prerequisites

Before you create an AWS Context connector, ensure that you have the following:

- Outbound HTTPS access from the agents to these endpoints:
  - `context-mcp.<region>.api.aws`
  - The AWS Security Token Service (AWS STS) endpoint `sts.<region>.amazonaws.com`, when the agents use IAM Roles for Service Accounts (IRSA) or a role ARN
  - AWS Sign-In at `<region>.oauth.signin.aws`, when users sign in with AWS
- An agent context in AWS Context in US East (N. Virginia), US West (Oregon), or Europe (Ireland), and its ID, which starts with `ac-`
- An AWS Identity and Access Management (IAM) identity that is allowed the AWS Context action behind each tool that agents call, such as `context:SearchAgentContext`, `context:TraverseAgentContext`, and `context:AgenticRetrieve`, and not denied `context-mcp:InvokeMcp`
- One of the following sources for that identity:
  - A workload identity, when Agent Mesh runs on AWS: IRSA, Amazon EKS Pod Identity, or an Amazon EC2 instance profile
  - A long-term AWS access key, which is the only shared option on Amazon ECS or on a host outside AWS
  - Each user's own AWS sign-in, when users sign in with AWS

When users sign in with AWS, each user's identity also needs `signin:AuthorizeOAuth2Access` and `signin:CreateOAuth2Token` on `arn:aws:signin:*:*:service-principal/context-mcp.amazonaws.com`, and users' browsers must reach the Agent Mesh OAuth callback URL. For more information, see [The OAuth Callback and Redirect](../../../administering/secure-user-delegated-access.md#the-oauth-callback-and-redirect).

## Creating an AWS Context Connector

To create an AWS Context connector, perform these steps:

1. In the Agent Mesh UI, navigate to the **Connectors** page and click **Create Connector**.
2. Select **AWS Context**.
3. Enter a **Connector Name** of 3-255 characters that is unique across all connectors in your deployment, such as `Customer Context`.
4. Select the **AWS Region** of the agent context.
5. Enter the **Agent context ID**, such as `ac-0123456789abcdef0123456789abcdef`.
6. Under **AWS credentials**, select **Workload identity**, **AWS access key**, or **Sign in with AWS (each user)**. For more information, see [Credentials](#credentials).

   If you select **AWS access key**, enter the **AWS access key ID** and **AWS secret access key**.
7. (Optional) If you selected **Workload identity** or **AWS access key**, enter a **Role ARN** to assume an IAM role, and optionally an **External ID** and a **Session name**.
8. (Optional) Enter an **Allow list** of the AWS Context tools that agents can call. For more information, see [Tool Selection](#tool-selection).
9. Click **Create**.

Agent Mesh doesn't connect to AWS Context when you save the connector, so it doesn't check the credentials or list the tools at that point. With **Workload identity** or **AWS access key**, each agent that uses the connector lists the tools when it starts, signing with the credentials that the connector selects. With **Sign in with AWS (each user)**, agents use tool definitions built into Agent Mesh and connect when a user's first tool call needs AWS Context.

## Credentials

The **AWS credentials** option sets whose AWS identity agents act with:

- **Workload identity** — The agent signs with the AWS identity of the environment that it runs in: IRSA when present, otherwise Amazon EKS Pod Identity, otherwise the Amazon EC2 instance profile. The agent ignores the `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` environment variables, because a deployment often sets them for object storage. The agent doesn't use an Amazon ECS task role, so on Amazon ECS, select **AWS access key**.
- **AWS access key** — The agent signs with the long-term access key in **AWS access key ID** and **AWS secret access key**. Agent Mesh doesn't support temporary keys that need a session token.
- **Sign in with AWS (each user)** — The first time an agent calls an AWS Context tool for a user, Agent Mesh shows the user a link to sign in with AWS. The user approves access with an active AWS Management Console session or signs in, and the agent then acts with that user's AWS permissions. Agents can call only the default tools that [Tool Selection](#tool-selection) lists, and the **Role ARN**, **External ID**, and **Session name** fields don't apply.

:::warning
Any user with permission to create connectors can create one that signs with the workload identity. Limit what that identity can do in IAM, including which roles it can assume.
:::

When users sign in with AWS, Agent Mesh registers itself with AWS Sign-In automatically, so you don't create an OAuth client. Agent Mesh stores each user's credential and reuses it on later tool calls. For more information, see [Per-User Credential Storage and Time-to-Live](../../../administering/secure-user-delegated-access.md#per-user-credential-storage-and-time-to-live).

To assume an IAM role with **Workload identity** or **AWS access key**, set the following optional fields.

| Field        | Description |
| ------------ | ----------- |
| Role ARN     | The IAM role that agents assume. Agents renew the role's credentials five minutes before they expire. |
| External ID  | The external ID that the role's trust policy requires. Set it only together with a **Role ARN**. |
| Session name | The session name that AWS CloudTrail records for the role. Set it only together with a **Role ARN**. The default is `solace-agent-mesh-mcp`. |

## Tool Selection

If you leave the **Allow list** empty, agents can call only these default tools, which read the agent context:

- `context___SearchAgentContext`
- `context___TraverseAgentContext`
- `context___AgenticRetrieve`
- `context___GetAgentContext`

To narrow this set, enter the tools in the **Allow list**, for example `context___SearchAgentContext, context___AgenticRetrieve`. With **Workload identity** or **AWS access key**, you can also allow other tools that AWS Context provides. List every tool that agents need, because the **Allow list** replaces the default tools.

The following table describes the other AWS Context tools.

| Tools | What they do |
| ----- | ------------ |
| `context___AgenticRetrieveStream`, `context___ExecuteSql`, `context___RetrieveKnowledgeBase`, `context___GetChangeSet`, `context___ListChangeSets`, `context___ListChangeSetOperations`, `context___GetCurationProposal`, `context___ListCurationProposals` | These tools read the agent context, its data, or its pending changes. |
| `context___ListAgentContexts` | This tool lists every agent context in the AWS account, not only the connector's agent context. |
| `context___CreateChangeSet`, `context___UpdateChangeSet`, `context___AcceptCurationProposal`, `context___RejectCurationProposal` | These tools change the agent context. A change can apply to the graph immediately. |
| `context___PutTrace` | This tool records a session trace in AWS Context. It isn't tied to the connector's agent context. |

## Configuring the Connector with the CLI

In a declarative config directory, an AWS Context connector is a `connector` resource with `type: mcp` and `subtype: aws_context`. Never write a real credential into the YAML file. The secret fields (`aws_access_key_id`, `aws_secret_access_key`, and `external_id`) take a `${VAR}` placeholder that the Agent Mesh CLI substitutes from the environment at apply time. For more information, see [Referencing Secrets](./cli.md#referencing-secrets).

The following example shows an AWS Context connector that signs with the workload identity of the environment that the agents run in:

```yaml
# connectors/customer-context.yaml
kind: connector
name: customer-context
description: "Customer knowledge from AWS Context."
spec:
  type: mcp
  subtype: aws_context
  values:
    region: "us-east-1"
    agent_context_id: "ac-0123456789abcdef0123456789abcdef"
    auth_type: "workload_identity"
    allow_list: "context___SearchAgentContext, context___AgenticRetrieve"
```

The following example signs with an access key and assumes an IAM role:

```yaml
# connectors/customer-context-key.yaml
kind: connector
name: customer-context-key
description: "Customer knowledge from AWS Context, read through an assumed IAM role."
spec:
  type: mcp
  subtype: aws_context
  values:
    region: "eu-west-1"
    agent_context_id: "ac-0123456789abcdef0123456789abcdef"
    auth_type: "access_key"
    aws_access_key_id: "${AWS_CONTEXT_ACCESS_KEY_ID}"
    aws_secret_access_key: "${AWS_CONTEXT_SECRET_ACCESS_KEY}"
    role_arn: "arn:aws:iam::123456789012:role/AgentMeshContextReader"
```

The following example shows an AWS Context connector that lets each user sign in with AWS:

```yaml
# connectors/customer-context-per-user.yaml
kind: connector
name: customer-context-per-user
description: "Customer knowledge from AWS Context, read with each user's own AWS permissions."
spec:
  type: mcp
  subtype: aws_context
  values:
    region: "us-east-1"
    agent_context_id: "ac-0123456789abcdef0123456789abcdef"
    auth_type: "aws_sign_in"
```

The connector takes the following values.

| Field                   | Required                          | Default             | Description |
| ----------------------- | --------------------------------- | ------------------- | ----------- |
| `region`                | No                                | `us-east-1`         | The AWS Region of the agent context: `us-east-1`, `us-west-2`, or `eu-west-1`. |
| `agent_context_id`      | Yes                               |                     | The agent context ID, which starts with `ac-`. |
| `auth_type`             | Yes                               |                     | The AWS identity that agents act with: `workload_identity`, `access_key`, or `aws_sign_in` for each user's own sign-in. |
| `aws_access_key_id`     | When `auth_type` is `access_key`  |                     | The access key ID, as a `${VAR}` placeholder. |
| `aws_secret_access_key` | When `auth_type` is `access_key`  |                     | The secret access key, as a `${VAR}` placeholder. |
| `role_arn`              | No                                |                     | The IAM role to assume. You can't set it with `aws_sign_in`. |
| `external_id`           | No                                |                     | The external ID for the role, as a `${VAR}` placeholder. Set it only with `role_arn`. |
| `session_name`          | No                                |                     | The role session name. Set it only with `role_arn`. |
| `allow_list`            | No                                | The default tools   | A comma-separated list of tool names that agents can call. With `aws_sign_in`, it can name only the default tools. |

List the connector under `resources.connectors` in `manifest.yaml`, then apply it. For more information, see [Applying the Connector](./cli.md#applying-the-connector).

## AWS Context Connector Limitations

Consider the following limitations when you use an AWS Context connector:

- Workflow tool nodes don't offer the tools of an AWS Context connector. To call them from a workflow, use an agent node whose agent has the connector assigned.
- With **Workload identity** or **AWS access key**, every agent that uses the connector reads the agent context with the same credentials. Control what agents can read with IAM and with the permissions in AWS Context, or select **Sign in with AWS (each user)**.
- AWS Context connectors don't prefix their tool names, so an agent can use two of them only if their **Allow list** values name different tools. An empty **Allow list** counts as the four default tools.
- Agent Mesh refuses to save an agent whose connectors expose the same tool twice, but it doesn't recheck the agent when you change a connector's **Allow list** later. Check the agents that use both connectors after you change an **Allow list**.
- With **Sign in with AWS (each user)**, agents can call only the four default tools, and they use tool definitions built into Agent Mesh rather than the definitions that AWS Context lists.

## Troubleshooting

The following sections describe common issues with AWS Context connectors and how to resolve them.

### Agents Report Missing Tools

With **Workload identity** or **AWS access key**, the agent can't list the tools when it starts. To resolve this issue:

1. Check the agent log for the error from AWS Context.
2. Verify that the agent can reach `https://context-mcp.<region>.api.aws/mcp` over HTTPS.
3. Verify that the selected **AWS credentials** are available where the agent runs. On Amazon ECS or on a host outside AWS, select **AWS access key**.
4. Verify that no IAM policy denies the identity the `context-mcp:InvokeMcp` action.

### A Tool Call Fails with an Authorization Error

AWS Context authenticates the request but refuses the action. To resolve this issue:

1. Grant the IAM identity the AWS Context action for the tool, for example `context:SearchAgentContext` for `context___SearchAgentContext`.
2. If the connector sets a **Role ARN**, grant the action to the role instead, and make sure that the role's trust policy allows the base identity to assume the role.
3. If users sign in with AWS, grant the action to each user's own identity.

### A User Can't Complete the AWS Sign-In

The AWS sign-in page refuses access, or the user never returns to Agent Mesh. The user's IAM identity lacks the AWS Sign-In permissions, or the user's browser can't reach the Agent Mesh OAuth callback URL. To resolve this issue:

1. Grant the user's identity `signin:AuthorizeOAuth2Access` and `signin:CreateOAuth2Token` on `arn:aws:signin:*:*:service-principal/context-mcp.amazonaws.com`.
2. Verify that the user's browser can reach the Agent Mesh OAuth callback URL. For more information, see [The OAuth Callback and Redirect](../../../administering/secure-user-delegated-access.md#the-oauth-callback-and-redirect).

## Next Steps

After you create an AWS Context connector, assign it to an agent so that the agent can answer from the agent context. For more information, see [Assigning Connectors to Agents](../index.md#assigning-connectors-to-agents).
