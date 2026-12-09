---
published: true
title: Google Chat Entrypoints with the CLI
description: Define a Google Chat entrypoint as declarative-configuration YAML and apply it to Agent Mesh with sam config.
sidebar_position: 2
type: howtoguide
tags: [product:agent-mesh]
---

# Google Chat Entrypoints with the CLI

:::warning
This feature is in the Early Access stage and under active development. Configuration schemas and behavior are subject to change. We recommend that you do not use this feature in production environments.
:::

To create and manage Google Chat entrypoints from the Agent Mesh UI, and to understand the deployment lifecycle and shared model that every entrypoint type follows, see [Google Chat Entrypoints (Early Access)](./index.md) and [Configuring Entrypoints](../index.md). This page covers authoring a Google Chat entrypoint as *declarative configuration*: the YAML specific to the `entrypoint` kind with `type: google_chat`, applied to Solace Agent Mesh with `sam config apply`.

The example on this page defines an entrypoint like the `HR Assistant` entrypoint that the Agent Mesh UI page builds, under the name `hr-assistant-chat`.

## Before You Begin

You need a running Agent Mesh instance. For more information about installing Agent Mesh, see [Install and Deploy](../../../installing/index.md).

You also need the Google Cloud project and the project's service account. For more information, see [Prerequisites](./index.md#prerequisites) in Google Chat Entrypoints (Early Access).

## Writing the Entrypoint

An entrypoint is one file under the `entrypoints/` directory of a declarative-configuration repository, listed by name in the manifest.

```yaml
# manifest.yaml
kind: manifest
name: hr-assistant
description: HR Google Chat entrypoint.
target:
  url: http://127.0.0.1:8800
resources:
  entrypoints:
    - hr-assistant-chat
```

The following file, saved under `entrypoints/`, defines the Google Chat entrypoint. The `spec.type` field is `google_chat`, and the Google Chat fields go under `spec.values`.

```yaml
# entrypoints/hr-assistant-chat.yaml
kind: entrypoint
name: hr-assistant-chat
description: Google Chat app for HR policy questions.
spec:
  type: google_chat
  slug: hr-assistant-chat
  deploy: true
  values:
    addon_service_account_email: service-123456789012@gcp-sa-gsuiteaddons.iam.gserviceaccount.com
    service_account_key: '${GOOGLE_CHAT_SERVICE_ACCOUNT_KEY}'
    default_agent_name: hr-assistant
    allowed_email_domains: acme.com
```

The `slug` sets the entrypoint's address, so you know the address before you apply the file. It is the **Webhook path** setting in the Agent Mesh UI. You cannot change the slug of an existing entrypoint: `sam config plan` refuses the change.

Most of the fields under `spec.values` have a matching setting in the Google Chat entrypoint form in the Agent Mesh UI. The form does not show `endpoint_url`, `feedback_enabled`, `artifact_drive_access_days`, `run_as`, `auth_audience_type`, or `project_number`.

| Field | Description |
|---|---|
| `endpoint_url` | The full `https://` address at which Google Chat reaches the entrypoint, ending in `/events`. Leave it out to use the entrypoint's own address, which requires the deployment's external web address (the public address at which users open the Agent Mesh UI) to start with `https://`. Without such an address, `sam config apply` rejects a Google Chat entrypoint that leaves `endpoint_url` out. |
| `addon_service_account_email` | For a Chat app that uses Google Workspace add-on features: the **Service account email** from the app's **Connection settings**. Leave it out when the Chat app does not use Google Workspace add-on features. |
| `service_account_key` | The service account's JSON key. Leave it out when the entrypoint runs with Workload Identity or another source of Application Default Credentials. You can leave it out only in YAML: the Google Chat entrypoint form in the Agent Mesh UI requires a key. |
| `default_agent_name` | The agent that handles messages that do not mention another agent. Defaults to `Orchestrator` in the Agent Mesh UI form. When you leave it out of the YAML, the entrypoint sorts the agents it discovers by internal agent name and routes to the first one. The internal name is not always the name you see in the Agent Mesh UI, so set `default_agent_name` explicitly. |
| `allowed_email_domains` | Comma-separated Workspace domains whose users can message the app. The entrypoint refuses senders from other domains before it looks up their identity. Each entry must be a whole domain, such as `acme.com`: `sam config apply` rejects an email address and a value with no dot in it, such as `gmail`. |
| `use_user_identity_in_channels` | When `true`, spaces and group chats run as the sender instead of the Agent Mesh service account. Defaults to `false`. |
| `feedback_enabled` | When `true`, the app offers thumbs-up and thumbs-down buttons on each answer. Defaults to `false`. |
| `thread_history_limit` | How many earlier messages of a space thread the agent sees when a user mentions the app in a reply in that thread. A whole number from `0` to `100`; `0`, the default, turns thread history off. Requires a one-time approval from a Google Workspace administrator. For more information, see [Showing the Agent Earlier Thread Messages](./index.md#showing-the-agent-earlier-thread-messages). |
| `artifact_drive_folder_id` | The ID of a shared drive, or of a folder in a shared drive, where the entrypoint puts the files the agent creates. The entrypoint shares each file with the person who asked for it. Leave it out to name the files in the reply, with a link to the Agent Mesh UI. For more information, see [Sharing Files Through Google Drive](./index.md#sharing-files-through-google-drive). |
| `artifact_drive_access_days` | How many days the person who asked for a file can open it after the entrypoint shares it. Applies only when `artifact_drive_folder_id` is set. A whole number from `1` to `365`. Defaults to `30`. |
| `run_as` | The Agent Mesh service account that spaces and group chats run as. Leave it out for the built-in default Agent Mesh service account. |
| `auth_audience_type` | `endpoint_url` (the default) or `project_number`, matching the Chat app's **Authentication Audience** setting. |
| `project_number` | The Google Cloud project number. Required with the `project_number` audience. |

Reference the key as `'${GOOGLE_CHAT_SERVICE_ACCOUNT_KEY}'` so the YAML is safe to commit, and provide the value through the environment when you run `sam config apply`.

:::warning[Quote the Key]
Keep the single quotes. Agent Mesh substitutes the variable as text before it reads the YAML, and the key is JSON, so without the quotes the YAML parser reads the value as a mapping and `sam config apply` rejects it.
:::

To list every field the type accepts, including the advanced ones, run `sam config schema show entrypoint --type google_chat`. To print a templated starting file, run `sam config schema example entrypoint --type google_chat`. The template prints the service account key placeholder without quotes. Add single quotes around the placeholder before you apply the file.

## Applying and Verifying the Entrypoint

Preview the change with `sam config plan -m manifest.yaml`, then apply the manifest to create and deploy the entrypoint:

```bash
export GOOGLE_CHAT_SERVICE_ACCOUNT_KEY="$(cat sam-google-chat-app-key.json)"
sam config apply -m manifest.yaml
```

After `sam config apply` completes, connect the Chat app to the entrypoint:

1. The entrypoint serves its events at `/gw/<entrypoint>/events` under the public host of your Agent Mesh deployment, where `<entrypoint>` is the entrypoint's slug, or its ID when it has no slug. With the `hr-assistant-chat` slug, the address is `https://sam.example.com/gw/hr-assistant-chat/events`. The **Webhook URL** row on the entrypoint's page in the Agent Mesh UI shows the exact address.
2. Configure the Chat app as in step 9 of [Creating a Google Chat Entrypoint](./index.md#creating-a-google-chat-entrypoint), using that address as its **HTTP endpoint URL**. For a Chat app that does not use add-on features, clear **Build this Chat app as a Google Workspace add-on** in step 9.2 and skip step 10, which checks the add-on service account. If you set `auth_audience_type: project_number`, select **Project Number** as the app's **Authentication Audience** in step 9.4.

Then send the Chat app a direct message. The app posts a status message saying that it is working on the request, then edits it into the agent's answer.

## HTTPS Request Verification

Google Chat signs every request it posts to the entrypoint, and the entrypoint checks the signature before it reads the event:

- With the `endpoint_url` audience, the default, the entrypoint verifies each request's Google ID token for the `endpoint_url` address. It requires the token to come from `chat@system.gserviceaccount.com` or, when `addon_service_account_email` is set, from that account instead.
- With the `project_number` audience, set `auth_audience_type: project_number` and set `project_number` to the Cloud project number. The entrypoint verifies each request's token against the Google Chat signing certificates. A Chat app that uses Google Workspace add-on features cannot use this audience.

For an add-on Chat app, the entrypoint also points the app's buttons at the entrypoint endpoint, where Google sends an add-on app's button clicks.

The entrypoint refuses any request with a missing or invalid signature, with HTTP 401. It returns HTTP 200 only after it stores the event on the event broker, so the event survives if the entrypoint stops immediately after responding. If the entrypoint cannot store the event, it returns HTTP 503, Google Chat shows the user that the app is not responding, and the user may need to send the message again.

## Next Steps

You have defined a Google Chat entrypoint as YAML. Most readers next want to control who can use it, covered in [Matching Senders to Agent Mesh Users](./index.md#matching-senders-to-agent-mesh-users).
