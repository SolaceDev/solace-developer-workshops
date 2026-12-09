---
published: true
title: Deprecations
description: Names and API routes that Solace Agent Mesh has deprecated, what replaces each one, and when the old form is removed.
sidebar_position: 1080
type: reference
tags: [product:agent-mesh]
---

# Deprecations

A deprecated name or route keeps working until at least its removal date. Each entry gives the date it was deprecated, the old form, what replaces it, and the removal date. The removal date is the earliest date that Agent Mesh can remove the old form. Move to the new form before that date.

## System Users Renamed to Service Accounts

Since 2026-11-24, Solace Agent Mesh calls a system user a *service account*. A service account is the same principal as before: an identity that Agent Mesh owns, that an entrypoint runs as through `run_as`, and that receives the scopes of its roles. Only the name changes. The `system:` prefix on its subject, such as `system:support-webhook`, stays as it is. Agent Mesh removes the old forms no earlier than 2027-12-01.

For what a service account is and how it gets its roles, see [Service Accounts](./rbac-reference.md#service-accounts) in the RBAC Reference. For the keys a pipeline uses to act as one, see [Managing API Keys](../administering/api-keys.md).

### Management API

The old routes keep working until at least the removal date. Every response from an old route, other than an authentication or authorization refusal, carries the three headers in the following table. The `isSystemUser` field is deprecated too. The routes that return it, such as those that list, create, get, and update budget assignments, are not deprecated, so they send only `X-Solace-Api-Deprecated` and not `Deprecation` or `Link`.

| Header | Value |
|---|---|
| `X-Solace-Api-Deprecated` | The address of this page. |
| `Deprecation` | When the route was deprecated, as `@` followed by a Unix timestamp in seconds. |
| `Link` | The address of this page, with `rel="deprecation"`. |

When a `sam` command calls a deprecated route or a route that returns a deprecated field, it prints one warning to standard error after the command finishes, naming each route it called:

```text
warning: this run called platform API routes that are deprecated or return deprecated fields: GET /api/v2/platform/rbac/systemUsers (see https://docs.solace.com/Agent-Mesh/Framework/reference/deprecations.htm#system-users-renamed-to-service-accounts)
```

To find scripts and integrations that still use the old routes or read `isSystemUser`, watch for the `X-Solace-Api-Deprecated` header, which every affected response carries, and for this warning. The routes that return `isSystemUser` send that header to every caller until the removal date, so check each client that calls them for reads of `isSystemUser`.

The following table lists each old form and its replacement.

| Old | New |
|---|---|
| `GET /api/v2/platform/rbac/systemUsers` | `GET /api/v2/platform/rbac/serviceAccounts` |
| `POST /api/v2/platform/rbac/systemUsers` | `POST /api/v2/platform/rbac/serviceAccounts` |
| `GET /api/v2/platform/rbac/systemUsers/{id}` | `GET /api/v2/platform/rbac/serviceAccounts/{id}` |
| `PUT /api/v2/platform/rbac/systemUsers/{id}` | `PUT /api/v2/platform/rbac/serviceAccounts/{id}` |
| `DELETE /api/v2/platform/rbac/systemUsers/{id}` | `DELETE /api/v2/platform/rbac/serviceAccounts/{id}` |
| Resource `type` value `systemUser` | `serviceAccount` |
| Response field `isSystemUser` | `isServiceAccount` |

The old routes answer with `"type": "systemUser"`, and the new ones with `"type": "serviceAccount"`. Every other field is the same, and the two routes read and write the same records, so a service account created through one route is listed by the other. Every response that carries `isServiceAccount` also carries `isSystemUser` with the same value until at least the removal date. Update your clients to read `isServiceAccount` before that date.

### Declarative Configuration

A configuration repository declares a service account with the `serviceAccount` kind. The following table lists each old form and its replacement.

| Old | New |
|---|---|
| `kind: systemUser` | `kind: serviceAccount` |
| Manifest key `systemUsers` | `serviceAccounts` |
| Directory `rbac/system-users/` | `rbac/service-accounts/` |

Both `sam config plan` and `sam config apply` read the old form until at least the removal date, and print a warning once per run when a repository still uses it.

Before you move any service account to the new form, upgrade every `sam` command that plans or applies the repository, including the ones in your pipeline images.

:::danger
A version of the `sam` command released before the rename ignores the `serviceAccounts` manifest key. If a manifest lists only `serviceAccounts`, the plan from an older `sam` command shows no changes to service accounts, and `sam config apply` creates or updates none of them. If a manifest lists both keys, the plan from an older `sam` command lists each service account under `serviceAccounts` as a delete, and `sam config apply --prune` deletes it, along with its grants, API keys, and budget assignments.
:::

To move a repository to the new form, perform these steps:

1. Rename the `rbac/system-users/` directory to `rbac/service-accounts/`.
2. In each file in that directory, change `kind: systemUser` to `kind: serviceAccount`.
3. In every manifest that lists service accounts, rename the `systemUsers` key to `serviceAccounts`.

Make all three changes for a service account together. Both `sam config plan` and `sam config apply` refuse a service account whose directory, `kind`, and manifest key use different forms. Different service accounts can use different forms, so you can also move them one at a time: move the account's file to `rbac/service-accounts/`, change its `kind`, and move its name from `systemUsers` to `serviceAccounts` in every manifest that lists it.

A repository that still uses the old form keeps it when you run `sam config pull`, so a pipeline on an older version of the `sam` command keeps working until you move a service account to the new form. To list the fields of the `serviceAccount` kind, run `sam config schema show serviceAccount`. The fields are the same under both names.

## Next Steps

- To find what a service account is and how it gets its roles, see [RBAC Reference](./rbac-reference.md).
- To issue the API keys a pipeline uses to act as a service account, see [Managing API Keys](../administering/api-keys.md).
- To look up the `sam config` commands that read and write the configuration kinds, see [CLI Reference](./cli.md).
