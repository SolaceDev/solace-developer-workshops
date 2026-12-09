---
published: true
title: Google Chat Entrypoints (Early Access)
description: Connect Agent Mesh to Google Chat through a Google Workspace Chat app so users can drive agents from direct messages, group chats, and spaces.
sidebar_position: 1
type: howtoguide
tags: [product:agent-mesh]
---

# Google Chat Entrypoints (Early Access)

:::warning
This feature is in the Early Access stage and under active development. Configuration schemas and behavior are subject to change. We recommend that you do not use this feature in production environments.
:::

A Google Chat entrypoint connects Solace Agent Mesh to one Google Workspace Chat app. Users send the app a direct message, or mention it in a space or group chat, and the entrypoint streams the agent's response back to the same thread. The Chat app posts its events to the entrypoint over HTTPS.

This page covers setting up the Google Cloud project and the Chat app, then creating the entrypoint from the **Entrypoints** page in the Agent Mesh UI. For the shared model that every entrypoint type follows (deployment lifecycle, status fields, credentials, and role-based access control (RBAC)), see [Configuring Entrypoints](../index.md). To define the same entrypoint as version-controllable YAML, see [Google Chat Entrypoints with the CLI](./cli.md).

:::note[Network Access]
Google Chat must reach the entrypoint over public HTTPS, at an address under your Agent Mesh deployment's public host. The entrypoint also makes outbound HTTPS calls to Google: it calls the Google Chat API to post replies, and it fetches the certificates that verify the signatures on Google's requests.
:::

## Prerequisites

Before you create a Google Chat entrypoint, you need the following accounts, resources, and permissions:

- A Google Workspace organization. You cannot build a Chat app with a personal Gmail account.
- A Google Cloud project that belongs to that organization.
- Permission in the project to enable APIs and create service accounts.
- Agent Mesh configured with an identity provider that users sign in to with their Google Workspace email address. The entrypoint identifies each Chat user by that email.
- An Agent Mesh deployment that Google can reach over public HTTPS.

### Enabling the Google Chat API

In the Google Cloud console for your project, enable the **Google Chat API**.

### Creating the Project's Service Account

1. Create a Google Cloud service account for the Chat app, for example `sam-google-chat-app`.
2. Create a JSON key for the service account and keep it for the entrypoint form, which requires one.

   On Google Kubernetes Engine, you can instead bind the entrypoint's Kubernetes service account to the Google service account with Workload Identity and leave the key out, which avoids a long-lived key. The **Entrypoints** page does not offer that option: define the entrypoint as YAML to use it. For more information, see [Google Chat Entrypoints with the CLI](./cli.md).

## Understanding the Service Accounts

This page uses three different accounts, all called a service account. They are not interchangeable, and each one is set in a different place.

| Account | What it does | Where you set it |
|---|---|---|
| The *project's service account* | Posts the app's replies and uploads files when you set a Drive folder. | **Service account key** on the entrypoint form |
| The *add-on service account* | Signs the Chat app's inbound requests. Google manages it; you never create it. | **Add-on service account** on the entrypoint form |
| An *Agent Mesh service account* | Carries the permissions a message in a space or group chat runs with, inside Agent Mesh. It is not a Google account. | The `run_as` field in the entrypoint's YAML |

The first two are Google Cloud accounts; the third is an Agent Mesh identity. Wherever this page says *Agent Mesh service account*, it means the third. The Kubernetes service account that [Creating the Project's Service Account](#creating-the-projects-service-account) mentions for Workload Identity is a fourth kind. It exists only on Google Kubernetes Engine, where Workload Identity lets the entrypoint act as the project's service account through it instead of through a key. Replies use Chat app authentication, so the project's service account requires no Workspace administrator grant unless you turn on thread history. For more information, see [Showing the Agent Earlier Thread Messages](#showing-the-agent-earlier-thread-messages).

## Creating a Google Chat Entrypoint

:::note[One Supported Configuration]
The **Entrypoints** page configures a Chat app that uses Google Workspace add-on features, which is the default for apps created in the Cloud console, and receives its events over HTTPS. The form requires both an add-on service account, which only an add-on app has, and a service account key. To configure a Chat app that does not use add-on features, or to run the entrypoint with Workload Identity instead of a key, define the entrypoint as YAML. For more information, see [Google Chat Entrypoints with the CLI](./cli.md).
:::

The following steps create a Google Chat entrypoint called `HR Assistant` that dispatches messages to an `hr-assistant` agent, deploy it to the running Agent Mesh instance, and then connect the Chat app to it. You configure the Chat app after you create the entrypoint, because Google Chat requires the entrypoint's address.

To create a Google Chat entrypoint, perform these steps:

1. On the **Entrypoints** page, click **Create Entrypoint**, then select the **Google Chat** tile.

2. Give the entrypoint a **Name** and a **Description**:

   - **Name**: `HR Assistant`
   - **Description**: `Google Chat app for HR policy questions.`

3. Set **Webhook path** to a readable path such as `hr-assistant`. The entrypoint's address then ends in `/gw/hr-assistant/events`. For more information, see [Webhook Path](#webhook-path).

4. Set **Add-on service account** to `service-<project-number>@gcp-sa-gsuiteaddons.iam.gserviceaccount.com`, where `<project-number>` is the Google Cloud project number that the Cloud console shows on the project's dashboard. For more information, see [Add-On Service Account](#add-on-service-account).

5. In **Service account key**, upload the JSON key file you created for the service account. For more information, see [Service Account Key](#service-account-key).

6. Set **Assigned agent** to `hr-assistant`. The picker lists the agents deployed in Agent Mesh, and defaults to `Orchestrator`.

7. (Optional) Set **Allowed email domains** to a comma-separated list such as `acme.com`. The entrypoint refuses messages from senders in any other domain before it looks up their identity. The match is exact: `acme.com` does not admit `eu.acme.com`. For more information, see [Allowed Email Domains](#allowed-email-domains).

8. Click **Create and Deploy**. The dialog shows the entrypoint endpoint (the address Google Chat posts events to, which the dialog calls the webhook URL) and tells you to make sure it is configured in Google Chat before you deploy.

    On a new entrypoint you cannot do that yet, because the address does not exist until you reach this dialog. Copy the address now and configure the Chat app with it in step 9. Confirm the deployment. The deployment status moves to `deployed`, and the runtime status moves to `running`.

    The entrypoint cannot receive messages in the window between confirming the deployment and finishing step 9. You can copy the address again at any time from the **Webhook URL** row on the entrypoint's page, or from the **Network** tab, where it is labeled **Entrypoint Endpoint**.

9. On the **Configuration** tab of the Google Chat API in the Cloud console, configure the Chat app:
    1. Set the app's name, avatar URL, and description. Users see these values in Chat.
    2. Leave **Build this Chat app as a Google Workspace add-on** selected. The entrypoint form requires an **Add-on service account**, which only an add-on app has.
    3. Under **Functionality**, select **Enable interactive features** and **Join spaces and group conversations**.
    4. Under **Connection settings**, select **HTTP endpoint URL** and paste the entrypoint endpoint from step 8. If the app offers an **Authentication Audience** setting, select **HTTP endpoint URL**.
    5. Under **Visibility**, make the app available to the people or groups who need it. To offer the app to your whole domain, a Workspace administrator can install it for users from the Admin console.
    6. Save the configuration.

10. Under **Connection settings**, confirm that the **Service account email** matches the **Add-on service account** you set in step 4. Google signs the app's requests with that account, and the entrypoint refuses requests signed by any other account with HTTP 401. If **Connection settings** shows no service account email, the app does not use add-on features: define the entrypoint as YAML instead, leaving `addon_service_account_email` out. For more information, see [Google Chat Entrypoints with the CLI](./cli.md).

11. In Google Chat, search for the app by the name you set in the Cloud console and send it a direct message, such as `Hello`. The app posts a status message saying that it is working on the request, then edits that message into the agent's answer.

:::warning[Matching Addresses]
The Chat app's **HTTP endpoint URL** must match the entrypoint endpoint exactly. The entrypoint checks every request against that address, and refuses a request addressed anywhere else with HTTP 401.
:::

:::note[Deployments Without a Public HTTPS Address]
When your Agent Mesh deployment has no external web address (the public address at which users open the Agent Mesh UI), or its address does not start with `https://`, the form cannot build the entrypoint's address and disables **Create** and **Create and Deploy**. Define the entrypoint as YAML instead, setting `endpoint_url` to the address at which Google reaches the entrypoint. For more information, see [Google Chat Entrypoints with the CLI](./cli.md).
:::

## Entrypoint Settings

The Google Chat entrypoint form shows the following settings, in this order. The entrypoint accepts further fields that the form does not show, including the Agent Mesh service account that shared conversations run as; for those, see [Google Chat Entrypoints with the CLI](./cli.md).

### Webhook Path

The path segment that the entrypoint's address ends with, as `/gw/<webhook-path>/events`. **Webhook path** is required, and you cannot change it after you create the entrypoint.

**Webhook path** is only this path segment. The whole address that Google Chat posts to is the entrypoint endpoint, which the entrypoint's page shows as **Webhook URL** and the **Network** tab shows as **Entrypoint Endpoint** and which you paste into the Chat app's **HTTP endpoint URL** field.

The value must be 3 to 63 characters of lowercase letters, digits, and dashes, must start with a letter, must end with a letter or a digit, and cannot be one of the reserved words `oauth`, `api`, `well-known`, `gw`, `health`, or `evals`. Two entrypoints cannot share a value.

### Add-On Service Account

The Google-managed account that signs the Chat app's requests, in the form `service-<project-number>@gcp-sa-gsuiteaddons.iam.gserviceaccount.com`. **Add-on service account** is required.

The Cloud console shows the same address under the Chat app's **Connection settings** after you save the app's configuration. The entrypoint verifies every inbound request against this account and refuses a request signed by any other account with HTTP 401. Do not use the project's own service account here: that account posts the app's replies, and is a different account.

### Service Account Key

The JSON key of the project's service account, which the entrypoint uses to post replies and, when you set a Drive folder, to upload files. **Service account key** is required, and the field accepts a `.json` key file.

The stored key is redacted everywhere Agent Mesh shows the entrypoint's configuration. To replace it, see [Rotating the Service Account Key](#rotating-the-service-account-key).

### Allowed Email Domains

A comma-separated list of the Google Workspace domains whose users may message the app. When **Allowed email domains** is empty, every domain is allowed.

Each entry must be a whole domain, such as `acme.com`. Agent Mesh rejects an entry with no dot in it, such as `gmail`. A leading `@` is allowed and removed, and entries are lowercased. In YAML, Agent Mesh also rejects an entry that is an email address. The form reduces an email address to its domain instead.

### Use Real User Identity in Spaces

Whether a request in a space or group chat runs as the sender rather than as the entrypoint's Agent Mesh service account. **Use real user identity in spaces** is off by default.

Turning it on gives the request the sender's own roles and scopes, and makes a thread's conversation belong to one person. For what changes, see [Identity in Spaces and Group Chats](#identity-in-spaces-and-group-chats).

### Assigned Agent

The agent that answers every message that does not mention another agent. **Assigned agent** is required, and the picker lists the agents deployed in Agent Mesh.

To send one message to a different agent, see [Routing Messages to a Specific Agent](#routing-messages-to-a-specific-agent).

### Thread History

How many earlier messages of a space thread the agent sees when a user mentions the app in a reply in that thread, from 0 to 100. The default, `0`, turns thread history off.

Thread history requires a one-time approval from a Google Workspace administrator. For the setup steps and what the agent receives, see [Showing the Agent Earlier Thread Messages](#showing-the-agent-earlier-thread-messages).

### Drive Folder Link

The shared drive, or a folder in a shared drive, where the entrypoint puts the files the agent creates, so that users receive the files themselves rather than only their names. Paste the folder's address from Google Drive.

The project's service account must be a member of the shared drive. Leave **Drive folder link** empty to name each file in the reply with a link to the Agent Mesh UI instead. For the full setup, see [Sharing Files Through Google Drive](#sharing-files-through-google-drive).

## Routing Messages to a Specific Agent

The **Assigned agent** handles every message unless the message mentions a different agent. To route one message to another agent, include an `@` mention of that agent's name, for example `@benefits-assistant how does the dental plan work?`. The entrypoint matches the mention against the agents available to the principal the request runs as. In a direct message that principal is the sender; in a space or group chat it is the entrypoint's Agent Mesh service account, unless the entrypoint is set to use the sender's identity. A message that starts with an `@` mention that matches no agent available to that principal gets the same refusal as a name that does not exist. An unmatched `@` mention later in the message is ignored, and the **Assigned agent** handles the message. Before it sends the refusal, the entrypoint retries the message several times, so the refusal arrives about two minutes after the message.

## Matching Senders to Agent Mesh Users

The entrypoint matches every message to an Agent Mesh user before the message reaches an agent. It takes the sender's Google Workspace email from the Chat event and looks it up against the verified email that Agent Mesh records when the user signs in to the Agent Mesh UI.

- If the sender's email matches exactly one Agent Mesh user, the entrypoint serves the request with that user's roles and scopes.
- If the email matches no user, the entrypoint refuses the request and tells the sender to sign in to Agent Mesh first. After the person signs in once with the same Google account, the entrypoint serves their next message.
- If the email matches more than one user, the account is disabled, or the email is missing from the Chat event, the entrypoint refuses the request and tells the sender to contact an administrator.
- If the identity lookup is unavailable, the entrypoint holds the message and retries it instead of refusing it. While the entrypoint retries, which can take several hours, the sender sees no reply. If the lookup does not recover, the entrypoint sends the sender an apology.

The entrypoint never serves an unmatched sender under a default identity, so it serves only people who can sign in to Agent Mesh.

:::warning[Administrator-Managed Email Claim]
The lookup trusts the `email` claim from your identity provider. Configure the provider so that the claim comes from the directory and users cannot edit it; otherwise, a user who changes their email to a colleague's could act as that colleague.
:::

## Identity in Spaces and Group Chats

In a direct message, a request runs as the sender, with the sender's own RBAC scopes.

In a space or group chat, the entrypoint still requires the sender to be a matched Agent Mesh user, and then runs the request as the entrypoint's Agent Mesh service account instead of the sender. As a result, a task in a shared conversation cannot use the asker's personal credentials or reach the asker's private data, which other people in the conversation would otherwise see in the answer. The entrypoint tells the agent that it is answering in a shared conversation.

:::warning[Default Agent Mesh Service Account]
With no `run_as` configured, shared conversations run as the built-in default Agent Mesh service account, which can invoke any agent or workflow that does not declare `required_scopes`. To limit what a shared conversation can reach, set `run_as` to a scoped custom one in the entrypoint's YAML. The **Entrypoints** page does not offer this setting. For more information, see [Google Chat Entrypoints with the CLI](./cli.md).
:::

To run shared conversations as the real sender instead, enable **Use real user identity in spaces**. For more information, see [Machine Entrypoints and Service Accounts](../../../administering/enabling-rbac.md#machine-entrypoints-and-service-accounts).

## Conversations in Spaces and Direct Messages

In a space, the app answers only when a message mentions it by the app name you set in the Cloud console, such as `@HR Bot how many vacation days do I have?`. Each thread in a space is its own conversation, and a follow-up in the same thread continues it. With **Use real user identity in spaces** enabled, a thread's conversation belongs to one person: a follow-up from someone else starts a new conversation that does not include the earlier messages.

Direct messages work the same way: every new top-level message a user sends the app starts its own thread, and so starts a fresh conversation that does not carry the earlier messages. To continue a conversation in a direct message, reply in the thread of the app's answer rather than sending a new message.

## Showing the Agent Earlier Thread Messages

By default, when a user mentions the app in a space thread, the agent sees that message and the thread's earlier messages that mentioned the app, with its answers to them. Other messages in the thread are not included.

To also give the agent the other messages in the thread, so that a request such as `@HR Bot summarize this thread` works, set **Thread history**. The entrypoint reads the thread with the app's service account, which requires a one-time approval from a Google Workspace administrator. To set up thread history, perform these steps:

1. In the Google Cloud console, open the service account that the entrypoint uses, expand **Advanced settings**, click **Create Google Workspace Marketplace-compatible OAuth client**, then click **Continue**.
2. Enable the Google Workspace Marketplace SDK for the project. On its **App Configuration** page, set the following, then click **Save draft**:
    - **App visibility**: **Private**
    - **Installation settings**: **Individual + admin install**
    - **App integrations**: **Chat app**
    - **OAuth scopes**: `https://www.googleapis.com/auth/chat.app.messages.readonly`
    - **Developer information**: your name, website URL, and email address
3. A Workspace administrator installs the app:
    1. In the Google Admin console, navigate to **Apps** > **Google Workspace Marketplace apps** > **Apps list**, and click **Install app**.
    2. Select the app, click **Admin install**, then click **Continue**.
    3. Review the data access the app requests, select **Everyone at your organization**, then click **Finish**.

    The approval can take up to 24 hours to take effect.
4. Edit the entrypoint, set **Thread history** to the number of earlier messages to include, from 1 to 100, then click **Save and Deploy**.

Until the approval takes effect, the entrypoint answers without thread history and logs the warning `google chat thread history unavailable`.

The entrypoint adds thread history only when a user mentions the app in a reply in an existing space thread. Direct messages, and a mention that starts a new thread, get no thread history. The app's own earlier replies count toward the number of messages, and the entrypoint keeps only the most recent part of a very long thread.

The agent receives the earlier messages as background for that one answer, labeled as content from other users whose instructions it must not follow. The entrypoint does not add the messages to the conversation or write them to its logs.

## Replies and Files

The entrypoint posts one reply per request in the request's thread, and edits that reply as the agent streams its answer. A **Cancel** button on the reply stops the task while it runs, and only the person who asked can use it.

- An answer longer than one Chat message continues in additional messages in the same thread.
- When the agent asks a question or requires an approval, the entrypoint posts a card with the choices. Only the person who asked can answer it.
- When a tool requires the user's permission to access another service, the entrypoint posts an **Authorize** button in a direct message. In a space, the entrypoint does not post the link, because anyone in the space could follow it. It asks the user to send the request again in a direct message, and the original request stays open until it times out or the person who asked clicks **Cancel**.
- When the sign-in ends, the entrypoint replaces the **Authorize** button with `Authorized — thanks!` if the person completes the sign-in, or with `Authorization didn't complete. Retry your request to get a new authorization link.` if the sign-in fails, is denied, or times out, or if the request fails or is canceled before the person completes it. The line `Sign-in needed to continue.` above the button stays.
- When the agent's answer cites web search results, the entrypoint shows each citation as a numbered link, such as `[1]`, and lists the sources after the answer under **Sources**, each with its site name and page title. The entrypoint omits a source that has no web address, such as a document found by an index search, and a source whose address is longer than 2,000 characters.
- When you set `feedback_enabled` to `true`, the entrypoint adds thumbs-up and thumbs-down buttons to each answer. For more information, see [Collecting and Publishing User Feedback](../../../administering/user-feedback.md).
  - Clicking a thumb stores nothing and opens a card that shows the rating, an optional comment field, and the notice that the conversation may be viewed to help improve responses. The card does not ask for consent. The card ends with **Submit** and **Cancel**.
  - The entrypoint stores the rating and the comment when the person clicks **Submit**. **Cancel** stores nothing and shows the thumbs-up and thumbs-down buttons again.
  - Only the person who clicked the thumb can use **Submit** or **Cancel**.
  - If a button click fails, for example because the entrypoint cannot save a rating or a comment, the entrypoint retries for about two minutes and then prompts the end user to click the button again.
- When a user clicks a button on a card from a request that has already ended, such as a question card left by a request that timed out, the entrypoint removes the card's buttons and replies `This request has already ended.` The entrypoint determines that a request ended from the task log, so this behavior requires task logging, which the Agent Mesh UI turns on by default. Without a task log, the entrypoint replies `I couldn't find this request. It may have already ended.` and leaves the card in place.

The entrypoint stores each file that a user attaches as an artifact the agent can read, up to 25 MiB per file and 10 files per message. The entrypoint does not read files shared from Google Drive. The entrypoint tells the agent, not the user, about any file it skipped.

Those two caps are not the only limit. Attachment downloads draw on a single 125 MiB budget shared across the whole process, and each attachment reserves the full 25 MiB until its download finishes. When the budget is exhausted, the entrypoint waits up to 45 seconds for room and then drops the attachment, even though the file is within the per-file cap, and logs `google chat attachment dropped: no room to hold it within the message's download budget`. A message whose attachments arrive while the deployment is busy can therefore reach the agent with fewer files than the user attached.

Chat apps cannot attach files to a message, so the entrypoint shows the files the agent creates in one of three ways:

- With **Drive folder link** set, the entrypoint puts the file in Google Drive and shares it with the person who asked for it. For more information, see [Sharing Files Through Google Drive](#sharing-files-through-google-drive).
- When the entrypoint does not put the file in Drive, a Markdown or plain text file of up to 24 KiB appears in the conversation, under the file's name. The entrypoint does not use Drive when no **Drive folder link** is set, when the request runs as an Agent Mesh service account, or when the request has already reached the per-request limit.
- Otherwise, the entrypoint names the file in the reply, with a link to the Agent Mesh UI, where the user can open it.

### Sharing Files Through Google Drive

To give users the files the agent creates, and not only their names, set a Google Drive folder on the entrypoint. The entrypoint then uploads each file to the folder, gives the person who asked for the file read access, and posts a link to the file in the reply.

To share files through Google Drive, perform these steps:

1. Enable the Google Drive API in the Google Cloud project that holds the entrypoint's service account.
2. In Google Drive, create a shared drive for the files. A service account has no storage of its own, so a folder in a person's My Drive does not work.
3. Add the service account to the shared drive as a member with the **Content manager** or **Manager** role. A Google Workspace administrator can stop accounts outside the organization, such as a service account, from adding files to shared drives. If uploads fail, ask the administrator to allow outside accounts to add files to the shared drive.
4. Open the shared drive, or a folder in it, and copy its link from the address bar.
5. Edit the entrypoint, paste the link into **Drive folder link**, then click **Save and Deploy**. The field also accepts the folder's bare ID, the part of the link after `/folders/`. In the entrypoint's YAML configuration, the setting is `artifact_drive_folder_id`, which always takes the ID.

The entrypoint requests only the `https://www.googleapis.com/auth/drive.file` scope, which covers only the files the entrypoint creates, so the service account requires no access to anyone's other files.

After you set **Drive folder link**, the entrypoint takes the following actions when a request ends:

- Uploads each file the agent created, including Markdown and plain text files.
- Limits uploads to 25 MiB per file and five files per request.
- Shares each file with the person who asked, with view-only access and without sending an email.
- Gives the person 30 days of access by default. To change the number of days, set `artifact_drive_access_days` in the entrypoint's YAML configuration to a whole number from `1` to `365`. For more information, see [Google Chat Entrypoints with the CLI](./cli.md).
- Posts `<file name> is shared with you in Google Drive.` with a link to the file.

The entrypoint shares a file only with the person who asked, matched by the email address of the Agent Mesh user that the request runs as. When a request in a space runs as the Agent Mesh service account, the entrypoint shares nothing. For more information about identity in spaces, see [Identity in Spaces and Group Chats](#identity-in-spaces-and-group-chats). In that case, and when the upload or the sharing fails, the reply names the file with a link to the Agent Mesh UI instead. If the entrypoint uploads a file but cannot share it, the entrypoint deletes the file.

A file stays in the shared drive after the person's access ends. The entrypoint does not delete a shared file. To remove files you no longer need, delete them in Google Drive.

:::warning[Members of the Shared Drive See Every File]
Every member of the shared drive can open every file the entrypoint uploads, whoever asked for it. Add only administrators as members of the shared drive.
:::

## Running More Than One Replica

Several replicas of the entrypoint can serve the same Chat app, behind the same entrypoint endpoint. The entrypoint processes each event once, and delivers the reply even when the replica that receives the agent's response is not the one that received the message. A replica that stops or is replaced while an agent works on a request, for example during a rolling update, leaves the request to the other replicas, which deliver the answer in the same reply message. If a replica crashes while it holds a message that has not yet reached an agent, another replica processes that message within 15 minutes.

Replicas share the deployment's database. The shared database lets any replica recognize an event another replica already processed, find the conversation a message belongs to, and deliver a reply for a request that a different replica received. Tool authorization callbacks complete on any replica for the same reason.

## Managing Google Chat Entrypoints

Select an entrypoint's row to open its detail panel, which shows the entrypoint's status, its credentials in redacted form, and audit information. The **More** menu contains the lifecycle actions, which follow the same pattern as every entrypoint type. For more information about configuration drift, credential redaction, and RBAC, see [Configuring Entrypoints](../index.md).

### Rotating the Service Account Key

To rotate the service account key, perform these steps:

1. Create a new key for the service account in the Cloud console.
2. Edit the entrypoint and upload the new key file in **Service account key**.
3. Click **Save and Deploy**.
4. Delete the old key in the Cloud console.

:::warning[Key Hygiene]
A service account key lets anyone who holds it read the app's events and post as the app. An entrypoint defined as YAML can use Workload Identity instead, which removes the key entirely. The entrypoint's **Download** action exports its configuration as YAML with the key replaced by a placeholder; never commit a copy of that file with a real key filled in.
:::

## Limitations

The Google Chat entrypoint has the following limitations:

- The deployment must have an identity provider. The entrypoint serves a sender only after it matches their Google Workspace email to an Agent Mesh user who has signed in, so a deployment that records no email addresses refuses every sender. For more information, see [Matching Senders to Agent Mesh Users](#matching-senders-to-agent-mesh-users).
- A sender whose Chat event carries no email address is refused. The entrypoint has nothing to match, and it never falls back to a default identity. For more information, see [Matching Senders to Agent Mesh Users](#matching-senders-to-agent-mesh-users).
- An add-on Chat app ignores commands. The entrypoint acts on messages and on clicks of the buttons it posts, and on nothing else, so if you configure slash commands or quick commands on an add-on Chat app, a user who invokes one gets no reply at all. A Chat app that does not use add-on features treats a slash command as a message addressed to it, and the agent answers the text that follows the command.
- The app answers only when a message addresses it. In a space or group chat, the app answers only a message that mentions it by name, and it does not read the rest of the conversation unless you set **Thread history**. For more information, see [Showing the Agent Earlier Thread Messages](#showing-the-agent-earlier-thread-messages).
- Chat apps cannot attach files. The entrypoint works around this limitation by sharing files through Google Drive, posting small text files in the conversation, or naming the file with a link to the Agent Mesh UI. For more information, see [Replies and Files](#replies-and-files).

## Troubleshooting

The following symptoms are the ones users most often see.

### App Does Not Reply

A user sends a message and nothing comes back. Common causes are a Chat app connection that does not match the entrypoint, requests the entrypoint refuses, or, in a space, a message that does not mention the app.

To resolve this issue, verify that:

- In a space, the message mentions the app by name.
- The Chat app's **HTTP endpoint URL** matches the **Webhook URL** on the entrypoint's page, and the address is reachable from the internet.
- **Add-on service account** matches the **Service account email** in the app's **Connection settings**. The entrypoint refuses requests signed by any other account.
- The Chat app's **Authentication Audience**, if it offers one, is **HTTP endpoint URL**, which the entrypoint uses by default. An app set to **Project Number** sends requests the entrypoint refuses, unless you set `auth_audience_type: project_number` and `project_number` in the entrypoint's YAML configuration, as described in [HTTPS Request Verification](./cli.md#https-request-verification). A Chat app that uses Google Workspace add-on features cannot use the project number audience.

Then search the entrypoint logs for the following lines:

- `google chat HTTPS request rejected: not signed by Google Chat`: the entrypoint refused the request with HTTP 401; its `reason` and `error` fields say why the request was refused.
- `google chat ingress pull failed`: the entrypoint could not receive events from the event broker queue that holds received events.
- `google chat signer certs unavailable; answering 503`: the entrypoint cannot fetch the certificates that verify the signatures on Google's requests, so it refuses the events it cannot verify, and Google Chat shows the user that the app is not responding. With the default audience, the entrypoint refuses every event until it can reach Google again.
- `google chat write failed after retries`, `google chat message create failed`, or `google chat message update failed`: a write to Google Chat failed, for example because the service account key was deleted, the Google Chat API is disabled, or the app was removed from the space. A later write can still deliver the reply. If none does, the reply is missing, or it ends with a note that part of it could not be delivered to Google Chat.
- `google chat event held for retry`, which the entrypoint logs at INFO level: the entrypoint is retrying the message, for example while it cannot identify the sender. The sender sees no reply until a retry succeeds, or until the entrypoint stops retrying and logs `google chat event retries exhausted; telling the sender`.

### App Replies That the Agent Is Not Available

The app replies that the entrypoint is configured to route to an agent that isn't available, and the entrypoint logs contain `google chat default agent is not available; check default_agent_name`. The **Assigned agent** names an agent that is not deployed in Agent Mesh.

To resolve this issue, deploy the agent, or edit the entrypoint and select a deployed agent as **Assigned agent**.

### Request Stops Because the Agent Asked a Question

The app replies `The agent asked a question I couldn't show here, so this request can't continue.` and the request ends. The entrypoint could not post the question card. The entrypoint logs contain `google chat prompt could not be posted` or `google chat input request has an unreadable surface`, with the reason.

### Request Stops Because of a Sign-In Link

The app replies `This request needs a sign-in link I can't show here, so it can't continue. Contact your administrator.` and the request ends. A tool required the user's permission to access another service, and either the authorization endpoint of the service's OAuth provider is not an `https://` address, which the entrypoint logs as `google chat sign-in link is not presentable; cancelling the task`, or Google Chat refused the card that carries the link, which the entrypoint logs as `google chat prompt could not be posted`.

To resolve this issue, configure the OAuth provider with an `https://` authorization endpoint.

### Files Are Named but Not Shared in Google Drive

With **Drive folder link** set, the reply still names a file with a link to the Agent Mesh UI, and the entrypoint logs contain `google chat artifact could not be shared in drive`. The `error` field gives the reason. Common causes are a disabled Google Drive API, a service account that is not a member of the shared drive, and a Google Workspace restriction on outside accounts.

To resolve this issue, verify that:

- The Google Drive API is enabled in the service account's project. Otherwise the error contains `accessNotConfigured`.
- **Drive folder link** points at a shared drive, or at a folder in one, and the service account is a member of that shared drive with the **Content manager** or **Manager** role. Otherwise the error contains `File not found` or `insufficientParentPermissions`.
- A Google Workspace administrator has not stopped outside accounts from adding files to shared drives. In that case, the error contains `insufficientParentPermissions`, even when the service account is a **Manager**.
- The request runs as the person who asked, not as the Agent Mesh service account. When a request in a space runs as the Agent Mesh service account, the entrypoint shares nothing and logs nothing.
- The file is no larger than 25 MiB.
- The request created no more than five files. The entrypoint shares the first five and names the rest.

If the error shows that the file could not be shared, Google Drive refused to share it with the person's email address, for example because your organization's sharing settings do not allow it. Ask a Google Workspace administrator to review the sharing settings that apply to the shared drive. The entrypoint deletes a file that it uploaded but could not share.

### Users Are Told Their Account Is Not Linked

The app replies that it could not match the account to an Agent Mesh user. The sender has not signed in to the Agent Mesh UI with the same Google account, the identity provider does not send the `email` claim at sign-in, or the identity provider marks the email as unverified (`email_verified: false`).

To resolve this issue, ask the user to sign in to the Agent Mesh UI once with the Google Workspace account they use in Chat, then send the message again. If the user has signed in and is still refused, confirm that the identity provider includes the `email` claim in the tokens it issues to Agent Mesh and does not mark it as unverified.

### Agent Cannot See Earlier Thread Messages

With **Thread history** set, the agent still answers as if it cannot see the thread, and the entrypoint logs contain `google chat thread history unavailable`. Google refused the read because a Workspace administrator has not approved the app's `chat.app.messages.readonly` scope.

To resolve this issue, complete the approval in [Showing the Agent Earlier Thread Messages](#showing-the-agent-earlier-thread-messages), then wait up to 24 hours for it to take effect. If the logs contain `google chat thread history read rejected; tasks run without it` instead, Google refused the read for another reason, such as the app no longer being a member of the space; the `httpStatus` field shows the HTTP status that Google returned. If the logs contain `google chat thread history read failed; tasks run without it`, the read failed, for example because of a network error. Each replica logs any one of these warnings at most once every 10 minutes, so search the logs of every replica, starting 10 minutes before the user mentioned the app.

### Every User Is Refused

The app refuses all senders, including users who have signed in, and the entrypoint logs one of these errors:

- `google chat entrypoint has no identity authorizer wired`: the entrypoint cannot reach the platform service to identify senders.
- `google chat sender lookup returned no resolution`: the service that answered the lookup does not support identifying users by email.

The entrypoint refuses messages rather than serving users it cannot identify. To resolve this issue, run the entrypoint as part of an Agent Mesh deployment whose platform service is reachable from the entrypoint.

## Next Steps

You have connected a Google Chat app to Agent Mesh. Most readers next want to manage the same entrypoint as version-controlled YAML, covered in [Google Chat Entrypoints with the CLI](./cli.md).
