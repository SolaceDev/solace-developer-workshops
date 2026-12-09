---
published: true
title: "Step 1: Install Agent Mesh"
description: Download and install Solace Agent Mesh UI and the Agent Mesh CLI on Windows, macOS, or Linux.
sidebar_position: 10
type: tutorial
tags: [product:agent-mesh]
---

# Step 1: Install Agent Mesh

This step covers downloading and launching Solace Agent Mesh. The download is a single installer that provides both a graphical interface and a command-line tool. This tutorial uses both depending on the task.

## Prerequisites

Agent Mesh UI requires a connection to a large language model (LLM) provider to power AI agent interactions. Before you begin, ensure you have at least one of these options:

- An API key from a cloud LLM provider such as Anthropic, OpenAI, Google AI Studio, Azure OpenAI, or AWS Bedrock
- An API endpoint URL and API key for your provider of choice
- Ollama installed locally for offline operation without cloud API costs, providing its own local API endpoint. Download Ollama from [ollama.com](https://ollama.com).

You configure your provider credentials in [Step 2: Configure Your LLM Provider](configure-llm.md) after installation. Any of these providers works. The tutorial uses LiteLLM as an example, but the steps are similar for all providers.

The free download from GitHub can also offer free trial credits through your Solace ID. Step 2 covers both options.

## Download and Install Agent Mesh

Agent Mesh is available for Windows, macOS, and Linux. Log in to the [Solace Products website](https://products.solace.com/), select **Products**, select **Agent_Mesh**, then **Enterprise**, and select the release you want to install. From the release contents, download the desktop installer for your operating system from the `Desktop` folder.

Agent Mesh UI is also available as a free download from the [latest release on GitHub](https://github.com/SolaceProducts/solace-agent-mesh/releases/latest). The names of the free download files contain `-desktop-free-`. The free download asks you to sign in with a Solace ID the first time you launch it.

The installer includes two components:

- **Agent Mesh UI** — Use the Agent Mesh UI to build and test agents interactively. It runs on your computer as a single application with an in-memory event broker, so you can evaluate Agent Mesh without setting anything else up. Launch it from your applications menu or desktop shortcut.
- **Agent Mesh CLI** — Use the CLI to deploy what you build to production. Run `sam` from any terminal to push configurations to team or production environments. The CLI communicates with any instance of Agent Mesh, including the one running on your computer. For more information, see [CLI Reference](../../reference/cli.md).

Follow the installation steps for your operating system:

- **Windows** — Download the `.zip` archive (for example, `solace-agent-mesh-<version>-desktop-windows-x64.zip`). In File Explorer, right-click the `.zip` file and select **Extract All**. The extracted folder contains the `.exe` installer. Run the installer. It installs to your user folder and does not require administrator privileges.

  1. If Windows SmartScreen shows a "Windows protected your PC" warning, click **More information**.
  2. Click **Run anyway**.

  This warning is expected for newly released software.

- **macOS** — Download the `.dmg` file for the processor type of your Mac, Apple Silicon or Intel (for example, `solace-agent-mesh-<version>-desktop-macos-intel.dmg`). Open the `.dmg` and drag Agent Mesh to your Applications folder.
- **Linux (Experimental)** — Linux support is in the Experimental stage. Agent Mesh ships a Debian package (`.deb`), an RPM package (`.rpm`), and a portable archive (`.tar.gz`), each built for one of two WebKitGTK versions. Check which version your distribution provides.

  On Debian or Ubuntu, run:

  ```bash
  apt-cache policy libwebkit2gtk-4.1-0 libwebkit2gtk-4.0-37
  ```

  On Fedora, RHEL, Rocky Linux, or AlmaLinux, run:

  ```bash
  dnf list webkit2gtk4.1 webkit2gtk3
  ```

  Then download and install the package that matches your distribution, architecture, and WebKitGTK version (for example, `solace-agent-mesh-<version>-desktop-linux-<arch>-webkit2gtk-<abi>.deb`). On Debian or Ubuntu, run:

  ```bash
  sudo apt install ./solace-agent-mesh-<version>-desktop-linux-<arch>-webkit2gtk-<abi>.deb
  ```

  On Fedora, RHEL, Rocky Linux, or AlmaLinux, run:

  ```bash
  sudo dnf install ./solace-agent-mesh-<version>-desktop-linux-<arch>-webkit2gtk-<abi>.rpm
  ```

Next, you configure Agent Mesh.

## Tutorial Steps

You've completed the first step in the tutorial. Click the link next to **Next Lesson** in the table to continue.

| Step | Description |
| :---: | --- |
| ![Step 1](../../../../static/img/num1.png) | **Install Agent Mesh - Complete** |
| ![Step 2](../../../../static/img/num2.png) | **Next Lesson: [Step 2: Configure Your LLM Provider](configure-llm.md)** |
| ![Step 3](../../../../static/img/num3.png) | **Build Multi-Agent Orchestration** <!-- upcoming --> |
| ![Step 4](../../../../static/img/num4.png) | **Add a Connector** <!-- upcoming --> |
| ![Step 5](../../../../static/img/num5.png) | **Create a Workflow** <!-- upcoming --> |
| ![Step 6](../../../../static/img/num6.png) | **Test Agent Competence with Evaluations** <!-- upcoming --> |
| ![Step 7](../../../../static/img/num7.png) | **Add an Entrypoint** <!-- upcoming --> |
| ![Complete](../../../../static/img/complete.png) | **Next Steps** <!-- upcoming --> |

You can return to [Try Agent Mesh](index.md) at any time.
