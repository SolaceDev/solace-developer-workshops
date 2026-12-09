---
published: true
title: Install and Deploy
description: Choose your install path — desktop bundle or Kubernetes — then configure, monitor, and troubleshoot your deployment.
sidebar_position: 0
type: explanation
tags: [product:agent-mesh]
---

# Install and Deploy

This section covers everything you need to get Solace Agent Mesh running. If you haven't yet chosen an installation option, see [Choosing Your Installation Path](../getting-started/choosing-your-path.md).

## Before You Begin

- [Before You Begin](./before-you-begin.md)—Prerequisites that apply across all installation options.

## Installation Options

Choose based on where you are. The desktop bundle is for evaluating Agent Mesh on your own laptop and is not supported for team or production workloads. When you are ready to run Agent Mesh for a team or in production, deploy with Kubernetes.

- [Installing the Desktop Bundle](./desktop.md)—Evaluate Agent Mesh on your laptop.
- [Deploying with Kubernetes](./kubernetes/index.md)—Team and production deployments using Helm.

## Configure, Monitor, and Troubleshoot

- [Configuring Agent Mesh](./configure.md)—Configure your event broker connection, LLM provider, storage, and authentication. Does not apply to the desktop bundle.
- [Monitoring Your Deployment](./monitor.md)—Set up logging, metrics, and health checks.
- [Troubleshooting Your Installation](./troubleshoot.md)—Diagnose and resolve common installation and deployment issues.

## What's Next

- [Building Your Agent Mesh](../building/index.md)—Create agents, configure entrypoints, add tools, and package skills.
- [Administering Agent Mesh](../administering/index.md)—Authentication, RBAC, observability, upgrades, and troubleshooting.
- [Production Readiness Checklist](../administering/production-readiness-checklist.md)—The pre-production gate before you carry live traffic.
