---
published: true
title: Best Practices for Configuration as Code
description: A checklist of practices for managing Agent Mesh configuration as code, from one manifest to several teams.
sidebar_position: 11
type: reference
tags: [product:agent-mesh]
---

# Best Practices for Configuration as Code

Start with a small setup, and add a practice when your setup needs it.

| Applies To | Practice |
|---|---|
| All setups | Keep the manifest and all resource files in Git. |
| All setups | Keep secret values out of Git. Use `${VAR}` or `vault://`. |
| Staging and production | Use one Agent Mesh deployment and one manifest for each environment, on one branch. |
| Staging and production | Let only a pipeline apply to staging and production, with an API key that belongs to a service account. Keep the production API key in a protected CI/CD environment. |
| Staging and production | Run `sam config plan` for each pull request, and apply on merge. Release to production only a commit that the pipeline applied to staging. |
| Staging and production | Use `--prune` only when this repository is the only source of changes to the deployment and the manifest lists every resource of its kinds on the deployment, including the built-in agents. Otherwise, delete each removed resource yourself. |
| Several teams | Keep the resources of each team in its own repository, with a team prefix on each name. |
| Several teams | Keep the environment manifests and shared resources in a platform repository that administrators own. Store the API keys in the CI/CD environments of its pipeline. Import team resources with `sources`, pinned to full commit IDs. |

## Further Reading

- [OpenGitOps Principles](https://opengitops.dev/)
- [Argo CD Best Practices](https://argo-cd.readthedocs.io/en/stable/user-guide/best_practices/)
- [Flux: Ways of Structuring Your Repositories](https://fluxcd.io/flux/guides/repository-structure/)
- [Kong decK: Federated Configuration](https://developer.konghq.com/deck/apiops/federated-configuration/)
- [HCP Terraform: Workspace Best Practices](https://developer.hashicorp.com/terraform/cloud-docs/workspaces/best-practices)
- [Pulumi: Organizing Projects and Stacks](https://www.pulumi.com/docs/iac/guides/basics/organizing-projects-stacks/)

## What Next?

To set up one team with several environments, see [Promoting Changes Between Environments](./promoting-changes-between-environments.md). To add more teams, see [Scaling to Several Teams](./scaling-to-several-teams.md).

## Related Topics

- [Planning and Applying Changes](./planning-and-applying.md)
- [Secrets and Variables](./secrets-and-variables.md)
