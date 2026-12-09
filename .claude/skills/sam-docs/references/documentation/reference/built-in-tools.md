---
published: true
title: Built-In Tools
description: Reference catalog of the tools an agent in Solace Agent Mesh can attach without writing any code, covering the group each tool belongs to, its parameters, what it returns, and any scope or availability requirement.
sidebar_position: 1050
type: reference
tags: [product:agent-mesh]
---

# Built-In Tools

Solace Agent Mesh ships with a catalog of built-in tools any agent can call. This page lists each tool with its parameters, return value, and any scope requirement.

Attach tools by selecting a toolset in the agent editor's **Toolsets** picker, or by listing an individual tool name or group name under `tools:` in agent YAML. The Artifact Tools toolset is attached to every new agent. For custom tool code your team packages, see [Creating Toolsets](../building/toolsets.md).

## Built-In Toolsets

| Toolset (UI) | Group name (YAML) | Tools it contains |
|---|---|---|
| Artifact Tools | `builtin_artifact_tools` | `list_artifacts`, `load_artifact`, `delete_artifact`, `append_to_artifact`, `artifact_search_and_replace_regex`, `artifact_grep` |
| Data Analysis Tools | `data_analysis` | `query_data_with_sql`, `create_sqlite_db`, `transform_data_with_jmespath`, `merge_structured_data`, `reinterpret_artifact`, `create_chart_from_plotly_config` |
| Diagram Tools | `builtin_diagram_tools` | `mermaid_diagram_generator` |
| Document Tools | `builtin_document_tools` | `pptx_create_presentation`, `pdf_ops`, `render_document_to_images`, `html_to_pdf` |
| File Tools | `builtin_file_tools` | `convert_file_to_markdown`, `convert_pdf_to_markdown`, `pdf_extract_text` |
| Human-in-Loop Tools | `hil_tools` | `ask_user_question` |
| Image Tools | `builtin_image_tools` | `create_image_from_description`, `describe_image`, `describe_audio`, `edit_image_with_gemini`, `generate_image_with_gemini` |
| Media Tools | `builtin_media_tools` | `ffmpeg`, `ffprobe`, `image_magick` |
| Research Tools | `builtin_research_tools` | `web_search_google`, `deep_research` |
| Time Tools | `builtin_time_tools` | `get_current_time` |
| Web Request Tools | `builtin_web_request_tools` | `web_request`, `web_search_google` |

After Google shuts down the Custom Search JSON API on January 1, 2027, the `web_search_google` tool cannot return results, and the `deep_research` tool cannot search unless the agent has a Web Search connector. For more information, see [`web_search_google`](#web_search_google) and [`deep_research`](#deep_research).

The `builtin_code_execution` group name (for `execute_python_code`) is also valid in YAML.

## YAML-Only Tools

These tools do not appear in the toolset picker. Attach them by listing the individual tool or group name under `tools:` in agent YAML.

| Tool | YAML group | Scope |
|---|---|---|
| `notify_user` | `notification_tools` | `notify:*:send` |
| `schedule_task` | `scheduling_tools` | None |
| `list_scheduled_tasks` | `scheduling_tools` | None |
| `update_scheduled_task` | `scheduling_tools` | None |
| `delete_scheduled_task` | `scheduling_tools` | None |
| `set_scheduled_task_enabled` | `scheduling_tools` | None |
| `index_search` | None | None |
| `select_voice` | None | None |
| `text_to_speech` | None | None |
| `multi_speaker_text_to_speech` | None | None |
| `transcribe_audio` | None | None |

## Artifact Management

Six tools that operate on session artifacts: the files an agent creates, edits, or receives during a task.

### `list_artifacts`

Lists artifact filenames and versions for the current session with a summary of each artifact's latest metadata.

No parameters.

Returns: an array under `artifacts`, each entry with filename, available integer versions, and a `metadata_summary` (`description`, `type`, `size`, `schema_type` when known).

### `load_artifact`

Loads artifact content by filename, returning text, a visual attachment for supported images, or a short binary summary.

| Name | Type | Required | Description |
|---|---|---|---|
| `filename` | string | Yes | Artifact filename to load. |
| `version` | integer | No | Zero-indexed version to pin to. Omit for latest. |
| `load_metadata_only` | boolean | No | Return only metadata (MIME type, size, schema). |
| `max_content_length` | integer | No | Maximum characters to return (clamped 100-100,000). |
| `include_line_numbers` | boolean | No | Prefix each line with its 1-based number. Useful before search-and-replace. |
| `offset` | integer | No | Start reading from this 1-based line. |
| `limit` | integer | No | Maximum lines to return. |

Returns: content plus filename, version, MIME type, and size. Supported image types (PNG, JPEG, WEBP, GIF) up to 20 MiB are attached as a visual block so a vision-capable model can see them directly.

### `delete_artifact`

Deletes all versions of an artifact. Two-phase: first call returns a warning; a second call with `confirm_delete: true` performs the deletion.

| Name | Type | Required | Description |
|---|---|---|---|
| `filename` | string | Yes | Artifact to delete. |
| `confirm_delete` | boolean | No | Must be `true` to perform the deletion. |

Returns: on confirmation, the number of versions deleted.

Notes: version-specific deletion is not supported; the tool deletes all versions or none.

### `append_to_artifact`

Appends a chunk to an artifact by loading its latest version, appending, and saving the result as a new version. Preserves the original MIME type. If the artifact does not exist, the tool creates it from the chunk as its first version, using the `mime_type` you supply. A filename that pins a version, such as `report.csv:3`, must name a version that exists.

| Name | Type | Required | Description |
|---|---|---|---|
| `filename` | string | Yes | Artifact to append to. |
| `content_chunk` | string | Yes | Content to append (about 3 KiB max). Binary MIME types require base64. |
| `mime_type` | string | Yes | MIME type of the chunk. Determines whether base64 decoding is attempted. |

Returns: the new version number and total size of the combined artifact in bytes.

### `artifact_search_and_replace_regex`

Runs literal or regex search-and-replace on an artifact's text content. Supports single or batch operations and saves either as a new version or a new file.

| Name | Type | Required | Description |
|---|---|---|---|
| `filename` | string | Yes | Artifact filename, with optional `:version` suffix. |
| `search_expression` | string | No | Pattern to search for in single-replacement mode. A regular expression uses Go RE2 syntax, which does not support lookahead, lookbehind, or backreferences. |
| `replace_expression` | string | No | Replacement text. Use `$1`, `$2` for capture groups, and `$$` for a literal dollar sign. |
| `is_regexp` | boolean | No | Treat `search_expression` as a regular expression. |
| `regexp_flags` | string | No | Regex flags: `g` (global), `i` (case-insensitive), `m` (multiline), `s` (dotall). Without `g`, only the first regex match is replaced. |
| `new_filename` | string | No | Save the result under this new filename instead of updating the original. |
| `new_description` | string | No | Description for the output artifact. |
| `replacements` | array | No | Batch mode. Array of `{search, replace, is_regexp, regexp_flags}` applied in order. Every match of each entry is replaced, with or without `g`. Cannot combine with `search_expression`. |

Returns: match and replacement counts and the saved output artifact. Batch mode adds a per-operation status list.

### `artifact_grep`

Searches artifact content for lines matching a regular expression.

| Name | Type | Required | Description |
|---|---|---|---|
| `pattern` | string | Yes | Regular expression to search for, in Go RE2 syntax, which does not support lookahead, lookbehind, or backreferences. |
| `filename` | string | No | Artifact to search. Omit to search every artifact in the session. |
| `version` | integer | No | Specific version. Latest if omitted. |

Returns: matching lines as `line:content` for a single-file search or `file:line:content` when searching across files, plus the total match count.

### Removed Since V1

Two artifact tools that shipped in the auto-injected Artifact Tools group in v1 are no longer present. The agent invoked them at runtime rather than an operator attaching them by name, so removing them does not break existing agents.

| Removed tool | What to use instead |
|---|---|
| `extract_content_from_artifact` | `load_artifact` and reason over the content directly. |
| `apply_embed_and_create_artifact` | Nothing to attach. The runtime resolves an `«artifact_content:...»` embed directive in an agent's output automatically when it creates the artifact. |

`extract_content_from_artifact` was used to summarize or qualitatively extract information from an artifact of any text-based type. In v2 the agent reads the artifact with `load_artifact` (already in the auto-attached Artifact Tools) and reasons over it in its own context. When an artifact is not directly readable as text, use a tool suited to its format. For a binary document, use a Markdown conversion tool; for an image, use an image-description tool.

An `extract_content_from_artifact_config` block carried over from a v1 agent configuration has no effect in v2; you can remove it.

## General Tools

Time, prompt-the-user, document conversion, and text extraction.

### `get_current_time`

Gets the current date and time in the user's local time zone.

No parameters. Timezone is resolved from the user's session.

Returns: an ISO 8601 timestamp plus separate fields for time zone, time zone offset, time zone abbreviation, formatted time, Unix timestamp, date, time, and day of week.

Notes: invalid IANA time zones fall back to UTC.

### `ask_user_question`

Renders a structured follow-up form in the user's chat and waits for the response. Use only for bounded multiple-choice questions (2-4 concrete options), multi-field structured input such as credentials, or explicit confirmation before an irreversible action. Ask ordinary clarifying questions as a normal assistant reply.

| Name | Type | Required | Description |
|---|---|---|---|
| `message` | string | No | Overall context shown above the questions. |
| `component_name` | string | No | Component this question relates to. Passed through to the Agent Mesh UI for status tracking. |
| `questions` | array | Yes | 1–4 question objects, each with `question`, `header` (max 12 chars), optional `options` (0–4 choices, each `label` and `description`), `placeholder`, and `multiSelect`. |

Returns: a `status` of `answered`, `cancelled`, or `timed_out`, plus the `answers` map when the user replied. Default timeout is 45 minutes.

Notes: interactive agents only; do not attach to autonomous or workflow agents. Fails if every question is text-only. Returns an error on channels that cannot render an interactive prompt (for example, an Event Mesh entrypoint).

### `convert_file_to_markdown`

Converts a file artifact into a Markdown artifact. Accepts DOCX, XLSX, PPTX, EPUB, Jupyter notebooks (`.ipynb`), HTML, CSV, and plain text; JSON, XML, YAML, and Markdown pass through unchanged. PDF input goes to `convert_pdf_to_markdown` (layout-aware extraction into a Markdown artifact) or `pdf_extract_text` (per-page text carrying physical page numbers); calling this tool with a PDF returns an error. Images and audio are not chained in; use `describe_image`, `describe_audio`, or `transcribe_audio` instead. For PPTX input, each slide's speaker notes appear under a `### Notes` heading after the slide's text. Does not recurse into ZIP archives. `pdf_ops` is unrelated (PDF-to-PDF, not Markdown conversion).

| Name | Type | Required | Description |
|---|---|---|---|
| `input_filename` | string | Yes | Input artifact filename, with optional `:version` suffix. |

Returns: a new artifact named `<basename>_converted.md` with the `text/markdown` MIME type.

### `convert_pdf_to_markdown`

Converts a PDF artifact to Markdown with layout-aware text extraction.

When the PDF contains bordered tables, the tool reads them from the ruled lines that divide their cells and places them at the top of the output under a `## Tables` heading. The document text follows under a `## Document text` heading, which is always present. A PDF with no readable bordered table carries the document text alone, and a PDF whose tables could not be read carries a `## Tables` heading holding notes and no table.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_filename` | string | Yes | PDF artifact to convert. |

Returns: a new artifact named `<basename>_converted.md` with the `text/markdown` MIME type and a short preview in the response data. The response also reports `table_extraction_status` and `table_count`, the latter being the number of tables written under the `## Tables` heading, so an agent can distinguish a PDF that contains no tables from one whose tables could not be read:

| `table_extraction_status` | Meaning |
|---|---|
| `ok` | Nothing interrupted the scan. Every bordered table that held text appears under the `## Tables` heading. |
| `partial` | Some tables were read, but a page could not be read or pages went unscanned. Notes at the top of the `## Tables` heading identify which. |
| `none_found` | The scanned pages contain no readable bordered table. |
| `failed` | No table could be read. A `## Tables` heading may still appear, carrying only the notes. The document text converts either way. |
| `unavailable` | This deployment does not include the table reader. |

A status of `ok` covers only bordered tables that held text. A borderless table is never counted, and a ruled area holding no text is omitted with a note, so `ok` does not mean the PDF held no other tables.

:::warning
Tables inside the `## Document text` section come from the position of words on the page, so a narrow column can push its value into the next one. Read values from the `## Tables` section when the answer depends on which value belongs to which column. A table drawn without ruled borders appears only in the document text, and a status of `ok` does not guarantee that columns whose cells are marked rather than typed, such as ticks or signatures, survived.
:::

Notes: the tool scans at most the first 100 pages and starts no new page after 30 seconds, so a single very large page can still run longer. A PDF that exceeds either bound still converts, and reports `partial` rather than `none_found` so that unscanned pages are not mistaken for a document without tables.

### `pdf_extract_text`

Extracts per-page plain text from a PDF artifact. Each entry carries its physical page number, so an agent can cite the page a passage came from. For a searchable artifact instead, use `convert_pdf_to_markdown`.

The pages come back in the response for a short PDF. Extracted text larger than the Secure Tool Runtime's `tool_output_llm_return_max_bytes` (100 KB by default) is written to a JSON artifact instead and the response carries a reference to it, so a long PDF produces an artifact either way.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_document` | artifact | Yes | PDF artifact to extract text from. |
| `max_bytes` | integer | No | Maximum input size in bytes. The tool rejects larger inputs before parsing. Defaults to `52428800` (50 MiB). |
| `max_pages` | integer | No | Maximum number of pages to read. Defaults to `5000`. |

Returns: `pages`, a list of `{number, text}` entries where `number` is the 1-indexed physical page; `num_pages`, the document's total page count; and `truncated`.

Notes: a page whose `number` is `0` came from the raw content-stream fallback, used when the structured parser fails — page-accurate citation is not available for those entries. Hitting `max_pages` returns a successful but partial result with `truncated` set to `true`. Encrypted or password-protected PDFs return an error.

:::note Desktop bundle
Of the two PDF text routes, only `pdf_extract_text` runs in the desktop bundle: `convert_pdf_to_markdown` needs a Python tool worker that the bundle does not start. Prefer `pdf_extract_text` there. A Kubernetes deployment includes both. See also [Tool Availability](../installing/desktop.md#tool-availability).
:::

## Image and Audio

Generate, edit, and describe images; describe and transcribe audio; and generate speech. The `select_voice`, `text_to_speech`, `multi_speaker_text_to_speech`, and `transcribe_audio` tools are not part of any built-in toolset; list them by name under `tools:` in agent YAML to attach them (see [YAML-Only Tools](#yaml-only-tools)).

### `create_image_from_description`

Generates an image from a text description using a configured OpenAI-compatible image generation model and saves it as a PNG artifact.

| Name | Type | Required | Description |
|---|---|---|---|
| `image_description` | string | Yes | Textual prompt for image generation. |
| `output_filename` | string | No | Desired filename for the output PNG. |

Returns: a PNG artifact plus generation metadata (`source_prompt`, `generation_model`, `generation_tool`, `description`, `request_timestamp`).

Notes: set `model` in `tool_config` to a model alias, such as `image_gen`, to generate the image through that model configuration. Agent Mesh then checks the call against budgets and records it at that model configuration's price. Agent Mesh does not record a call to a provider that bills images individually and reports no token counts. If `model` names a provider's model instead, the tool calls the OpenAI-compatible API in `api_base` directly with `api_key`. Agent Mesh refuses this direct API call while a budget is spent, but does not record it. The tool merges optional `extra_params` into the request.

### `describe_image`

Describes an image artifact using the agent's configured multimodal large language model (LLM).

| Name | Type | Required | Description |
|---|---|---|---|
| `input_image` | string | Yes | Input image artifact, with optional `:version` suffix. |
| `prompt` | string | No | Custom prompt. Defaults to `What is in this image?`. |

Returns: the textual description plus the filename and version analyzed.

Notes: requires a multimodal LLM. The tool uses the agent's model unless `model` in `tool_config` names a model alias, in which case it uses that model configuration. The tool ignores a `model` value that names no model alias. Supported formats: PNG, JPEG, WEBP, GIF.

### `describe_audio`

Describes an audio recording using a multimodal model.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_audio` | string | Yes | Input audio artifact, with optional `:version` suffix. |
| `prompt` | string | No | Custom prompt. Defaults to `What is in this recording?`. |

Returns: the textual description plus the filename and version analyzed.

Notes: requires a multimodal LLM. The tool uses the agent's model unless `model` in `tool_config` names a model alias, in which case it uses that model configuration. The tool ignores a `model` value that names no model alias. Supported formats: WAV, MP3.

### `edit_image_with_gemini`

Edits an existing image based on a text prompt using Google Gemini image generation models.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_image` | string | Yes | Input image artifact. |
| `edit_prompt` | string | Yes | Text description of the edits to apply. |
| `output_filename` | string | No | Desired filename for the output image. |
| `use_pro_model` | boolean | No | Use the pro model for higher-fidelity output. |

Returns: the edited image as a JPEG artifact plus metadata linking it to the original. Always writes JPEG output regardless of input format or requested extension.

Notes: set `model` and `pro_model` in `tool_config` to model aliases to edit images through those model configurations. Agent Mesh then checks each call against budgets and records it at the model configuration's price. Agent Mesh does not record a call to a provider that bills images individually and reports no token counts. If they name Gemini models instead, including their defaults `gemini-3.1-flash-image-preview` and `gemini-3-pro-image-preview`, the tool calls the Gemini API directly with `gemini_api_key` and `gemini_api_base`. Agent Mesh refuses these direct Gemini API calls while a budget is spent, but does not record them.

### `generate_image_with_gemini`

Generates an image from a text description using Google Gemini image generation models. Standard model is fast and cheaper; pro model targets higher fidelity.

| Name | Type | Required | Description |
|---|---|---|---|
| `image_description` | string | Yes | Textual prompt for image generation. |
| `output_filename` | string | No | Desired filename for the output PNG. |
| `use_pro_model` | boolean | No | Use the pro model. More expensive; reserve for infographics, charts, diagrams, or images that need precise text placement. |

Returns: a PNG artifact plus metadata (`source_prompt`, `generation_model`, `generation_tool`, `used_pro_model`, `original_requested_filename`, `request_timestamp`).

Notes: set `model` and `pro_model` in `tool_config` to model aliases to generate images through those model configurations. Agent Mesh then checks each call against budgets and records it at the model configuration's price. Agent Mesh does not record a call to a provider that bills images individually and reports no token counts. If they name Gemini models instead, including their defaults `gemini-3.1-flash-image-preview` and `gemini-3-pro-image-preview`, the tool calls the Gemini API directly with `gemini_api_key` and `gemini_api_base`. Agent Mesh refuses these direct Gemini API calls while a budget is spent, but does not record them.

### `select_voice`

Selects a suitable voice name given optional gender and tone constraints. Pass the returned name to a `text_to_speech` tool for consistent voice across calls.

| Name | Type | Required | Description |
|---|---|---|---|
| `gender` | string | No | Desired gender: `male`, `female`, or `neutral`. |
| `tone` | string | No | Tone preference such as `friendly` or `professional`. |
| `exclude_voices` | array of string | No | Voice names to exclude. |

Returns: the selected `voice_name`.

### `text_to_speech`

Generates an MP3 audio artifact from text using Gemini text-to-speech by default, in one voice chosen by name or by gender and tone.

| Name | Type | Required | Description |
|---|---|---|---|
| `text` | string | Yes | Text to convert to speech. |
| `voice_name` | string | No | Voice name, such as `Kore` or `Puck`. Overrides `gender` and `tone`. |
| `gender` | string | No | Voice gender: `male`, `female`, or `neutral`. Used when `voice_name` is not set. |
| `tone` | string | No | Tone preference, such as `friendly` or `professional`. Used when `voice_name` is not set. |
| `language` | string | No | Language code, such as `fr-FR`, or a language name, such as `french`. Defaults to `en-US`. |
| `output_filename` | string | No | Filename for the output MP3 artifact. |

Returns: an MP3 artifact plus the voice and language used.

Notes: runs in the Secure Tool Runtime and requires FFmpeg. The `voice_name` and `language` keys in `tool_config` set the default voice and language. Set `model` in `tool_config` to a model alias to generate the speech through that model configuration. Agent Mesh then checks the call against budgets and records it at that model configuration's price, whether an agent or a workflow tool node runs the tool. Agent Mesh does not record a call to a provider that bills speech by the character and reports no token counts. If `model` names a Gemini model instead, including the default `gemini-2.5-flash-preview-tts`, the tool calls the Gemini API directly with `gemini_api_key` and `gemini_api_base`. Agent Mesh still refuses that direct call while a budget is spent, but does not record it.

### `multi_speaker_text_to_speech`

Generates one MP3 audio artifact from a conversation script with several speakers, each in their own voice, using Gemini text-to-speech by default.

| Name | Type | Required | Description |
|---|---|---|---|
| `conversation_text` | string | Yes | Script with speaker labels, such as `Speaker1: Hello` on one line and `Speaker2: Hi there` on the next. |
| `speaker_configs` | array | No | One entry per speaker. Each entry has a `name` that matches a speaker label in the script, and either a `voice` or a `gender` and `tone`. Defaults to `default_speakers` in `tool_config`. |
| `language` | string | No | Language code, such as `fr-FR`, or a language name, such as `french`. Defaults to `en-US`. |
| `output_filename` | string | No | Filename for the output MP3 artifact. |

Returns: an MP3 artifact plus the speakers and language used.

Notes: runs in the Secure Tool Runtime and requires FFmpeg. The tool reads `model`, `gemini_api_key`, and `gemini_api_base` in `tool_config` the same way as [`text_to_speech`](#text_to_speech), and Agent Mesh checks and records its calls the same way.

### `transcribe_audio`

Transcribes an audio recording and saves the transcription as a text artifact.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_audio` | string | Yes | Input audio artifact. |
| `output_filename` | string | No | Filename for the transcription text file, without `.txt`. Auto-generated from the source name if omitted. |
| `description` | string | No | Description recorded in the artifact metadata. |

Returns: the transcription text artifact plus word count and character count.

Notes: set `model` in `tool_config` to a model alias to transcribe through that model configuration. Agent Mesh then checks the call against budgets and records it at that model configuration's price. Agent Mesh does not record a call to a provider that bills transcription by the second and reports no token counts. If `model` names a provider's model instead, the tool calls the OpenAI-compatible transcription API in `api_base` directly with `api_key`. Agent Mesh refuses this direct API call while a budget is spent, but does not record it. Supported formats: WAV, MP3.

## Web and Research

Fetch URLs, search, and run multi-step research.

### `web_request`

Makes an HTTP request to a URL, processes the content (for example converting HTML to Markdown), and saves the result as an artifact.

| Name | Type | Required | Description |
|---|---|---|---|
| `url` | string | Yes | URL to fetch. |
| `method` | string | No | HTTP method: `GET` (default), `POST`, `PUT`, `DELETE`. |
| `headers` | object | No | HTTP headers as key-value pairs. |
| `body` | string | No | Request body for `POST` and `PUT`. |
| `output_artifact_filename` | string | No | Custom filename. Omit for research fetches; auto-named results are saved as hidden working artifacts. |

Returns: the fetched content saved as an artifact plus its filename, size, and detected MIME type.

Notes: SSRF checks block loopback and non-public addresses by default (set `allow_loopback: true` in `tool_config` to permit). Transient network failures are retried; 4xx and 5xx responses return as-is.

### `web_search_google`

Searches the web using the Google Custom Search API.

| Name | Type | Required | Description |
|---|---|---|---|
| `query` | string | Yes | Search query. |
| `max_results` | integer | No | Number of results, 1-10. Defaults to 5. |
| `search_type` | string | No | Set to `image` for an image search. |
| `date_restrict` | string | No | Restrict by recency, for example `d7` for the last 7 days. |
| `safe_search` | string | No | Safe search level: `off`, `medium`, or `high`. |

Returns: search results with citation IDs the agent's response can reference. Image results are attached to the Agent Mesh UI automatically; do not cite them or reference them by URL in the response text.

Notes: requires `tool_config` with `google_search_api_key`, `google_cse_id`, and `api_base`. No public-endpoint fallback; missing any of the three errors out.

:::warning
Google shuts down the Custom Search JSON API on January 1, 2027. After that date, `web_search_google` cannot return results. To replace `web_search_google`, assign a Web Search connector to the agent and exclude `web_search_google` from each toolset that contains it. For more information, see [Replacing Google Custom Search (Early Access)](../building/connectors/web-search/migrate-from-google.md).
:::

### `deep_research`

Runs deep, iterative research on a topic using web search and LLM analysis. Produces a research report with citations. A run takes about 5-10 minutes depending on depth.

| Name | Type | Required | Description |
|---|---|---|---|
| `research_question` | string | Yes | Research question or topic to investigate. |
| `research_type` | string | No | `quick` (3 iterations, about 5 minutes) or `in-depth` (10 iterations, about 10 minutes). Default `quick`. |
| `max_iterations` | integer | No | Override the maximum number of research iterations. |
| `max_runtime_minutes` | integer | No | Maximum runtime, 1-10 minutes. Takes precedence when both minutes and seconds are set. |
| `max_runtime_seconds` | integer | No | Maximum runtime, 60-600 seconds. |
| `sources` | array of string | No | Sources to search: `web`, `kb`. The `web` source searches through the agent's Web Search connector, or through Google Custom Search if the agent has no Web Search connector. |
| `kb_ids` | array of string | No | Specific knowledge base IDs to search when `kb` is in `sources`. |

Returns: a research report artifact with inline citations, plus progress and status events streamed while the run is in flight.

Notes: long-running tool. An interactive plan-verification step lets the user start, edit, or cancel the plan before the run starts; set `interactive_plan_verification: false` in `tool_config` to disable it.

When the agent has a Web Search connector, `deep_research` searches through the connector's provider and its **API Key**, **API Base URL**, and **Safe Search** settings, and ignores the Google Custom Search keys in `tool_config`. If the agent has several Web Search connectors, the tool uses the connector with the earliest **Created** time. The tool runs in the Agent-Workflow Executor, which must have outbound HTTPS access to the provider. For more information, including how safe search combines with `tool_config` and how to control which connector the tool uses, see [Deep Research with a Web Search Connector](../building/connectors/web-search/migrate-from-google.md#deep-research-with-a-web-search-connector).

Without a Web Search connector, the tool searches through Google Custom Search with the `google_search_api_key`, `google_cse_id`, and `api_base` keys in `tool_config`.

:::warning
Google shuts down the Custom Search JSON API on January 1, 2027. After that date, `deep_research` cannot search through Google Custom Search. To keep it working, assign a Web Search connector to the agent. For more information, see [Replacing Google Custom Search (Early Access)](../building/connectors/web-search/migrate-from-google.md).
:::

## Data Analysis

Load, query, transform, and merge structured data.

### `query_data_with_sql`

Runs a read-only SQL query against data artifacts (CSV, JSON, YAML, SQLite) loaded as tables in an in-memory SQLite database.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_files` | object | Yes | Mapping of table name to artifact filename. Filenames may include a `:version` suffix. |
| `sql_query` | string | Yes | A single read-only `SELECT` statement to run against the loaded tables. |
| `jmespath_transforms` | object | No | Mapping of table name to a JMESPath expression that reshapes the artifact after parsing and before load. Not supported for SQLite artifacts. |
| `output_filename` | string | No | Base name for the output artifact. Extension is added automatically. |
| `result_description` | string | No | Description for the result artifact's metadata. |
| `output_format` | string | No | `csv` (default) or `json`. |

Returns: the query results saved as a CSV or JSON artifact.

Notes: the tool accepts a single read-only `SELECT` statement, which can start with a `WITH` clause, so that a query can read only the data loaded from `input_files`. The tool rejects other input without running it and returns the error `Only a single read-only SELECT statement is allowed.` The tool rejects these kinds of input:

- Input that contains more than one statement.
- Any statement other than `SELECT`, including statements that attach a database (`ATTACH`), change database settings (`PRAGMA`), or modify data (`INSERT`, `UPDATE`, `DELETE`, or `DROP`).
- A `SELECT` statement that reads an internal SQLite table other than the schema table (`sqlite_master`).
- A `SELECT` statement that calls a function outside the SQLite core, aggregate, window, math, JSON, and date and time functions.

The tool also rejects queries that combine `JOIN` with a bare aggregate (`SUM`, `AVG`, `COUNT`) and `GROUP BY` at the same level; pre-aggregate each table in a CTE first. When a query fails, the error lists the columns of each loaded table and, for a misspelled column name, suggests the closest match. The response also includes `result_preview`, which holds the first rows of the result (at most 50 rows and 2,048 bytes), and `result_truncated`, which is `true` when the preview omits rows. A single row larger than the byte limit is still returned whole and marked as truncated. To change the preview limits, set `max_result_preview_rows` or `max_result_preview_bytes` in the tool's `tool_config`. If a workflow passes `result_preview` to a later node, for example as the `items` of a map node, raise `max_result_preview_bytes` so that the node receives every row; for results over 50 rows, also raise `max_result_preview_rows`. A query fails if its full result exceeds `max_result_bytes` in `tool_config` (default 256 MiB). On an agent, set these keys on the first `tools` entry that includes the tool, such as the `data_analysis` `builtin-group` entry; a later entry for the same tool has its `tool_config` ignored.

### `create_sqlite_db`

Converts a CSV or JSON artifact into a SQLite database artifact. Pair with `query_data_with_sql` for a "prepare once, query many" workflow on larger datasets.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_filename` | string | Yes | Input CSV or JSON artifact, with optional `:version` suffix. |
| `output_db_filename` | string | Yes | Filename for the output SQLite database artifact. |
| `table_name` | string | No | Table name inside the database. Defaults to `data`. |

Returns: a `.sqlite` artifact containing the input rows in the named table.

### `transform_data_with_jmespath`

Applies a JMESPath expression to a JSON, YAML, or CSV artifact to filter, project, reshape, or aggregate. Always saves the result as a JSON artifact.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_filename` | string | Yes | Input artifact, with optional `:version` suffix. |
| `jmespath_expression` | string | Yes | JMESPath expression. |
| `output_filename` | string | No | Filename for the output JSON artifact. |
| `result_description` | string | No | Description for the result artifact's metadata. |

Returns: the transformed data as a JSON artifact.

Notes: the response also includes `result_preview`, which holds at most 50 rows and 2,048 bytes of the transformed data, and `result_truncated`, which is `true` when the preview omits data. A single list item larger than the byte limit is still returned whole and marked as truncated. To change the preview limits, set `max_result_preview_rows` or `max_result_preview_bytes` in the tool's `tool_config`. If a workflow passes `result_preview` to a later node, for example as the `items` of a map node, raise `max_result_preview_bytes` so that the node receives the complete result; for lists over 50 items, also raise `max_result_preview_rows`. On an agent, set these keys on the first `tools` entry that includes the tool, such as the `data_analysis` `builtin-group` entry; a later entry for the same tool has its `tool_config` ignored.

### `merge_structured_data`

Deep-merges a patch object into an existing JSON or YAML artifact using RFC 7396 (JSON Merge Patch) semantics: maps merge recursively; arrays and scalars replace wholesale; `null` in the patch deletes the corresponding key.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_filename` | string | Yes | JSON or YAML artifact to modify. |
| `patch` | object | Yes | Patch object to deep-merge into the artifact. |
| `path` | string | No | Dot-separated path to merge at (for example, `server.logging`). Merges at the root when omitted. |
| `result_description` | string | No | Description for the result artifact's metadata. |

Returns: the merged data saved as a new version of the same artifact.

### `reinterpret_artifact`

Re-saves an artifact's bytes unchanged under a new filename or MIME type. Performs no content conversion, only re-labels the type so a file whose extension misrepresents its contents (for example, a `.dat` file that is actually YAML) becomes acceptable to the data-analysis tools.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_filename` | string | Yes | Artifact to reinterpret. |
| `output_filename` | string | No | Desired filename. Its extension implies the MIME type when `mime_type` is omitted. |
| `mime_type` | string | No | Target MIME type, for example `application/x-yaml`, `application/json`, or `text/csv`. |
| `description` | string | No | Description for the new artifact's metadata. |

Returns: a new artifact under the reinterpreted type plus the inferred schema, so the agent can query the data without a follow-up load.

Notes: the original artifact is left untouched. `output_filename` must differ from `input_filename`.

### `create_chart_from_plotly_config`

Generates a static chart image (PNG, JPG, SVG, or PDF) from a Plotly JSON or YAML configuration.

| Name | Type | Required | Description |
|---|---|---|---|
| `config_content` | string | Yes | Plotly configuration as a string. |
| `config_format` | string | Yes | `json` or `yaml`. |
| `output_filename` | string | Yes | Desired filename for the output image artifact. |
| `output_format` | string | No | Image format: `png` (default), `jpg`, `jpeg`, `webp`, `svg`, or `pdf`. |

Returns: the rendered chart saved as an image artifact.

Notes: runs in the Secure Tool Runtime.

:::note Desktop bundle
The `create_chart_from_plotly_config` tool renders with Chromium, which the desktop bundle does not include. The bundle finds an installed Google Chrome, Chromium, or Microsoft Edge automatically, so the tool works if you already run one of those browsers. See [Tool Availability](../installing/desktop.md#tool-availability).
:::

## Document, Diagram, and Media

Produce and manipulate documents, diagrams, and media files.

:::note Desktop bundle
The tools `render_document_to_images`, `html_to_pdf`, `mermaid_diagram_generator`, `image_magick`, `ffmpeg`, and `ffprobe` rely on external engines (LibreOffice, Chromium, ImageMagick, poppler, ffmpeg) that the desktop bundle does not include, so those tools do not work there unless the engine each one requires is available on your machine. The bundle finds an installed Chrome, Chromium, or Edge automatically, so the Chromium-based tools usually work with no setup. A Kubernetes deployment includes all of them. See [Tool Availability](../installing/desktop.md#tool-availability).
:::

### `pptx_create_presentation`

Creates a PowerPoint (`.pptx`) presentation from a slide-spec artifact you have already saved as YAML or JSON. Supports rich per-slide layouts (bullet lists, comparison, big number, timeline, icon grid, table, chart, quote, image variants) and a customizable theme.

| Name | Type | Required | Description |
|---|---|---|---|
| `slides` | string | Yes | Slide-spec artifact (YAML or JSON). The slide-spec shape is described in the tool's instructions, which the agent's LLM receives when the tool is attached. |
| `title` | string | Yes | Presentation title, applied to deck metadata. |
| `author` | string | No | Author name, applied to deck metadata. |
| `theme` | object | No | Color and font overlay (`headingFont`, `bodyFont`, `labelFont`, `colors`). Only include the fields you want to change; the deployment default fills the rest. |
| `style` | object | No | Card surface treatment: `card_style` (`elevated`, `flat`, `outlined`, `filled`) and `card_corners` (`rounded`, `square`). |
| `output_name` | string | No | Output filename. Defaults to `presentation`. |
| `images` | array | No | Array of image artifact filenames (PNG or JPEG). Slide specs reference them by 0-based index string in `image_ref` or `bg_image_ref`. |

Returns: a `.pptx` artifact.

Notes: the deck's look comes from a template profile, which applies its colors, fonts, footer, and any logo or decorations automatically. Set it per agent with `template_profile` in the tool's `tool_config`:

- `neutral` (the default): the styled layouts in the standard Office colors and fonts, with no logo.
- `solace_2025`: the Solace brand, with the Solace logo and decorations.
- `none`: plain slides with no profile styling.

`template_profile_path` loads a profile JSON file from the runtime host instead. Profile names are not case sensitive. If `template_profile` matches no built-in profile, or if the tool cannot load the file at `template_profile_path`, the tool returns an error instead of producing a deck.

To change the default for every agent that does not set its own in a Kubernetes deployment, set the `SAM_PPTX_TEMPLATE_PROFILE` environment variable under the `environmentVariables` value of the Helm chart. The Helm chart starts the Agent-Workflow Executor with the base configuration file from its container image, and the Agent-Workflow Executor reads the variable from that file. The variable has no effect in the desktop bundle or in any `sam run`; there, set `template_profile` on each agent instead. A PowerPoint tool node in a workflow does not read this variable either; set `template_profile` in the node's tool configuration instead. For more information, see [Environment Variables](./env-vars.md).

### `pdf_ops`

Performs PDF-to-PDF operations: merge multiple PDFs, split into individual pages, extract a page range, rotate pages, add a text watermark, apply encryption or decryption, or read PDF metadata.

| Name | Type | Required | Description |
|---|---|---|---|
| `operation` | string | Yes | One of `merge`, `split`, `extract_pages`, `rotate`, `watermark`, `encrypt`, `decrypt`, `info`. |
| `input_pdf` | artifact | Yes | Primary input PDF. |
| `additional_pdfs` | array of artifact | No | Additional PDFs merged after `input_pdf` (merge only, in order). |
| `page_range` | string | No | pdfcpu page selector, for example `1-3,5,7-`. Required for `extract_pages`, optional for `rotate`. |
| `rotation` | integer | No | Rotation in degrees; must be 90, 180, or 270. Required for `rotate`. |
| `watermark_text` | string | No | Text content for the watermark operation. |
| `watermark_opts` | string | No | Optional pdfcpu watermark description string. |
| `password` | string | No | User password for `encrypt` or `decrypt`. |
| `output_filename` | string | No | Output filename. Defaults per operation. |

Returns: the output PDF (or PDFs for `split`) as artifacts. `info` returns structured metadata.

Notes: does not perform OCR or convert to or from non-PDF formats. Output files are capped at 200 MiB each.

### `render_document_to_images`

Renders a document (PowerPoint, Word, Excel, OpenDocument, HTML, or PDF) to one PNG per page so the agent can visually inspect its own output.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_document` | artifact | Yes | Document to render. |
| `dpi` | integer | No | Render resolution. Default 150. |
| `pages` | string | No | 1-based page selector: `N`, `N-M`, or `N-`. Default all pages. |
| `max_pages` | integer | No | Maximum pages to render. Default 50. |
| `timeout_seconds` | integer | No | Maximum execution time. Default 180. |

Returns: one PNG artifact per page, named `<document>-page-<N>.png`. Load each page PNG with `load_artifact` to attach it to the conversation.

Notes: HTML renders through LibreOffice, so modern CSS and JavaScript are not fully supported. Use `html_to_pdf` for high-fidelity HTML.

### `html_to_pdf`

Renders a styled HTML artifact to a high-fidelity PDF using headless Chromium. Supports modern CSS, web fonts, `@page` rules, page breaks, and running headers or footers.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_document` | artifact | Yes | HTML artifact to render. Save the complete HTML document as an artifact first, then pass its filename. |
| `images` | array of artifact | No | Saved image artifacts the HTML shows. The tool places each image next to the HTML under its filename, so the HTML references the image with that filename as the `src`. |
| `output_filename` | string | No | Defaults to the input basename with `.pdf`. |
| `page_size` | string | No | `letter` (default), `legal`, `tabloid`, `a3`, `a4`, or `a5`. |
| `orientation` | string | No | `portrait` (default) or `landscape`. |
| `margins_inches` | number | No | Uniform margin in inches for all four sides. |
| `print_background` | boolean | No | Render background colors and images. Defaults to true. |
| `timeout_seconds` | integer | No | Maximum execution time. Default 120. |

Returns: a PDF artifact.

Notes: to show a saved image, list it in `images` and use its filename as the `src`. Any other image or font must be a `data:` URI or an absolute `https://` URL so the renderer can reach it.

### `mermaid_diagram_generator`

Generates a PNG or SVG image from Mermaid diagram syntax and saves it as an artifact.

| Name | Type | Required | Description |
|---|---|---|---|
| `mermaid_syntax` | string | Yes | Mermaid diagram source. |
| `output_filename` | string | No | Desired output filename. The extension controls the format when `format` is unset. |
| `format` | string | No | `png` (default) or `svg`. SVG is significantly faster and smaller. |

Returns: the rendered diagram as an image artifact.

### `ffmpeg`

Executes FFmpeg commands for audio or video processing: convert, resize, trim, merge, extract, apply filters. Reference inputs with `{input[N]}` placeholders; use `{output}` for the output path.

| Name | Type | Required | Description |
|---|---|---|---|
| `command` | string | Yes | FFmpeg arguments (without the `ffmpeg` prefix). Use `{input[N]}`, `{output}`, and `{output_dir}` placeholders. Wrap any argument that contains `;`, `&`, `\|`, `<`, or `>` in single or double quotation marks. The tool does not run the command through a shell, so it rejects these characters when they are unquoted. Do not include redirection and pipes such as `2>&1`, `> file`, or `\| cmd`. If you quote them, the tool passes them to the binary as literal arguments. |
| `input_files` | array of artifact | Yes | Input media artifacts. Send an empty array for commands that generate media from scratch. |
| `output_filename` | string | Yes | Filename for the output, without a directory. The extension determines the container format. |
| `timeout_seconds` | integer | No | Maximum execution time. Default 300. |

Returns: the output media as one or more artifacts.

Notes: the tool rejects URLs, network protocols such as `http:`, `tcp:`, `udp:`, `rtmp:`, `pipe:`, and `fd:`, absolute and home-directory paths, and arguments that contain a `..` path segment. Playlist and manifest inputs (streaming index files such as `.m3u8`, `.m3u`, `.mpd`, and `.sdp`) are not accepted, nor is `-f` with the `hls`, `applehttp`, `dash`, `sdp`, `rtp`, or `rtsp` format for an input. The tool also rejects `-f` with capture devices such as `avfoundation`, `dshow`, `gdigrab`, `x11grab`, `v4l2`, `alsa`, and `pulse` for an input, because they record the host's screen, camera, or microphone. The `-filter_script`, `-filter_complex_script`, `-protocol_whitelist`, `-protocol_blacklist`, and `-dump_attachment` options, options written as `-/option`, and the `frei0r`, `ladspa`, `lv2`, `zmq`, `azmq`, `sendcmd`, and `asendcmd` filters are also blocked. A concat list (a text file that lists the inputs to join) must be passed as `{input[N]}`, can refer to other input artifacts only by filename, and cannot use the `option` directive. Inputs keep their filenames, and FFmpeg runs in the directory that holds them, so a filter can name an input directly. When two inputs share a filename, ignoring case, the tool prefixes the later one with its index, for example `2_clip.mp4`, and the result names the renamed input. To process media at a URL, first download it with `web_request`, then pass the resulting artifact in `input_files`.

### `ffprobe`

Inspects media file metadata using FFprobe: codecs, resolution, duration, bitrate, streams.

| Name | Type | Required | Description |
|---|---|---|---|
| `input_file` | artifact | Yes | Media artifact to inspect. |
| `command` | string | No | Additional FFprobe arguments. Defaults to full format and stream information as JSON. Wrap any argument that contains `;`, `&`, `\|`, `<`, or `>` in single or double quotation marks. The tool does not run the command through a shell, so it rejects these characters when they are unquoted. Do not include redirection and pipes such as `2>&1`, `> file`, or `\| cmd`. If you quote them, the tool passes them to the binary as literal arguments. |
| `timeout_seconds` | integer | No | Maximum execution time. Default 30. |

Returns: the FFprobe JSON output as inline data.

Notes: the restrictions listed for `ffmpeg` also apply to `command` and `input_file`.

### `image_magick`

Executes ImageMagick commands for image manipulation: resize, crop, convert, composite, annotate, apply effects.

| Name | Type | Required | Description |
|---|---|---|---|
| `command` | string | Yes | ImageMagick command arguments (without the binary name). Use `{input[N]}`, `{output}`, and `{output_dir}` placeholders. Wrap any argument that contains `;`, `&`, `\|`, `<`, or `>` in single or double quotation marks. The tool does not run the command through a shell, so it rejects these characters when they are unquoted. Do not include redirection and pipes such as `2>&1`, `> file`, or `\| cmd`. If you quote them, the tool passes them to the binary as literal arguments. Reference files only through the placeholders. |
| `input_images` | array of artifact | Yes | Input image artifacts. Send an empty array for commands that create images from scratch. The tool rejects `.mvg` and `.msl` artifacts. To process an image at a URL, first download it with `web_request`, then pass the resulting artifact in this parameter. |
| `output_filename` | string | Yes | Filename for the output, without a directory. Use a pattern such as `frame_%04d.png` for multi-file output. |
| `timeout_seconds` | integer | No | Maximum execution time. Default 60. |

Returns: the output images as artifacts plus the binary actually used (`magick` under ImageMagick 7 or `convert` under ImageMagick 6).

Notes: the tool rejects arguments that start with `/`, `~`, `@`, or `\|`, and arguments that contain a `..` path segment. It also rejects the `-script` option and input prefixes that reach the network or run ImageMagick scripts, such as `https:`, `url:`, `inline:`, `msl:`, and `mvg:`. It accepts `text:` only when the argument reads an input, for example `text:{input[0]}`. Text for `-annotate`, `label:`, and `caption:` can contain URLs, slashes, and colons. ImageMagick also runs under a security policy that limits file reads and writes, other than fonts, to the tool's working directory. On Windows, the tool first checks that ImageMagick accepts the file read and write limits. If ImageMagick refuses them, the tool logs the warning `imagemagick path policy disabled` once for each process and runs without the file limit. On other hosts, a call fails if ImageMagick refuses the limits.

## Code Execution

Sandboxed Python execution.

### `execute_python_code`

Runs arbitrary Python in a sandbox for any computation: calculations, data generation, analysis, simulations, format conversion, and chart/file creation. Ships with pandas, numpy, scipy, scikit-learn, matplotlib, sympy, faker, and more. No network access.

| Name | Type | Required | Description |
|---|---|---|---|
| `python_code` | string | Yes | Python source to execute. |
| `input_artifacts` | array of string | No | Filenames to stage into the sandbox as `INPUT_ARTIFACTS[<name>]`. Omit when the code reads no artifacts. |

Returns: captured output, any artifacts the code creates with the `save_artifact(...)` helper, and the files the code writes directly in its working directory, such as `top.csv` from `df.to_csv("top.csv")`. If the code raises an exception, the tool returns the error and any output that the code printed before it, but no artifacts.

Notes: the sandbox has no network access. For anything requiring external HTTP, use `web_request` or a connector instead. The code runs in a new, empty working directory, so it reads input artifacts through `INPUT_ARTIFACTS` rather than by a relative path. The tool saves each file that the code writes in that directory as an artifact under the same name, up to 20 files and 50 MiB in total per call. Artifacts from `save_artifact(...)` do not count toward these limits. The tool ignores hidden files, hidden directories, and `__pycache__`. When the code writes a file with the same name as one it passed to `save_artifact(...)`, the tool keeps the `save_artifact(...)` version. The tool skips any other entry that it cannot save as a separate artifact, such as a subdirectory, a symbolic link, a file with a non-ASCII name, a file with a name that the artifact store reserves, a file whose name differs from a `save_artifact(...)` name only in letter case, or a file that exceeds the limits. The tool result reports up to 20 skipped entries, with the reason for each.

## Task, Notification, and Search

Schedule follow-up work, notify users, and search indexed project documents.

### `schedule_task`

Schedules a workflow or agent to be invoked later: once at a specific time, or repeatedly on a cron or interval schedule. The scheduled invocation runs as a fresh task under the caller's identity.

| Name | Type | Required | Description |
|---|---|---|---|
| `target_name` | string | Yes | Name of the workflow or agent to invoke. |
| `target_type` | string | No | `agent` or `workflow`. Defaults to `agent`. |
| `schedule_type` | string | Yes | `one_time`, `cron`, or `interval`. |
| `schedule` | string | Yes | ISO 8601 timestamp for `one_time`, cron expression for `cron`, or duration for `interval` (for example, `15m`, `24h`). |
| `message` | string | Yes | Instruction delivered to the target when the schedule fires. |
| `name` | string | No | Human-readable label. A unique name is generated when omitted. |
| `timezone` | string | No | IANA timezone for `cron` and `one_time` schedules. Defaults to UTC. |
| `timeout_seconds` | integer | No | Maximum seconds the fired invocation may run. Defaults to 3600. |

Returns: a `scheduled_task_id` once the event broker has accepted the request. The call does not block until the task fires.

Notes: the scheduled invocation runs under the creator's identity and re-checks their invoke scopes when it fires.

The remaining `scheduling_tools` let an agent view and manage the caller's scheduled tasks conversationally on any gateway (web, Slack, Teams, Google Chat, WhatsApp). They enforce ownership on the gateway (a caller sees and changes only their own tasks plus namespace-level tasks), so they declare no dedicated scope.

### `list_scheduled_tasks`

Lists the scheduled tasks the caller owns, with each task's id, name, schedule, target, enabled state, and next/last run times. Use the returned ids with the tools below.

| Name | Type | Required | Description |
|---|---|---|---|
| `enabled_only` | boolean | No | When true, return only enabled tasks. Defaults to false. |

### `update_scheduled_task`

Changes an existing scheduled task's schedule, message, name, description, or timezone. Only the supplied fields change. Use `set_scheduled_task_enabled` to pause/resume and `delete_scheduled_task` to remove.

| Name | Type | Required | Description |
|---|---|---|---|
| `task_id` | string | Yes | ID of the task to update (from `list_scheduled_tasks`). |
| `name` | string | No | New human-readable name. |
| `description` | string | No | New description. |
| `schedule_type` | string | No | `one_time`, `cron`, or `interval`. Provide `schedule_expression` to match. |
| `schedule_expression` | string | No | New schedule expression matching `schedule_type`. |
| `timezone` | string | No | New IANA timezone for `cron`/`one_time`. |
| `message` | string | No | New instruction delivered to the target when the task fires. |

### `delete_scheduled_task`

Permanently removes a scheduled task so it no longer fires. Cannot be undone; confirm with the user first. To pause without deleting, use `set_scheduled_task_enabled` with `enabled=false`.

| Name | Type | Required | Description |
|---|---|---|---|
| `task_id` | string | Yes | ID of the task to delete (from `list_scheduled_tasks`). |

### `set_scheduled_task_enabled`

Enables (resumes) or disables (pauses) a scheduled task without deleting it.

| Name | Type | Required | Description |
|---|---|---|---|
| `task_id` | string | Yes | ID of the task (from `list_scheduled_tasks`). |
| `enabled` | boolean | Yes | `true` to enable/resume, `false` to disable/pause. |

### `notify_user`

Sends a fire-and-forget notification to a user through their configured channels, for example the in-app inbox, a webhook, a Slack connector, or a Slack, Microsoft Teams, or Google Chat entrypoint. Unlike `ask_user_question`, this does not wait for a reply.

| Name | Type | Required | Description |
|---|---|---|---|
| `message` | string | Yes | Notification body text. |
| `title` | string | No | Short headline shown above the message. |
| `recipient_user_id` | string | No | User to notify. Defaults to the current user. |
| `channels` | array of string | No | Restrict delivery to these channel types, for example `["web", "webhook"]`. The in-app inbox has the channel type `web`. When omitted, uses all of the recipient's configured channels. |

Returns: `status` (`accepted`), the `request_id`, and the `recipient` after the event broker accepts the request. Delivery is asynchronous. For more information about how notifications reach users, see [Configuring Notifications (Early Access)](../administering/notifications.md).

Notes: requires the `notify:*:send` scope.

:::warning
The tool can send a notification to any user ID passed in `recipient_user_id`. The `notify:*:send_others` scope does not restrict it.
:::

### `index_search`

Searches project documents using BM25 full-text indexing. Returns relevant text chunks from uploaded files (PDF, DOCX, PPTX, and text files) with precise location citations.

| Name | Type | Required | Description |
|---|---|---|---|
| `query` | string | Yes | Search query. Use specific keywords, not conversational questions. |
| `top_k` | integer | No | Number of results, 1-10. Default 5. |
| `min_score` | number | No | Relevance threshold, 0–100, relative to the top hit. 0 keeps all results; 50 keeps only hits at least half as relevant as the best. |

Returns: matching chunks with unique citation IDs (`idx0r0`, `idx0r1`, and so on) plus location information such as `Page 5`, `Paragraph 8`, or `Slide 3`. Place citations after the period in the response text; the Agent Mesh UI displays sources automatically.

Notes: requires a project with uploaded documents and a built BM25 index.

## Next Steps

- To attach these tools to an agent, see [Creating Agents](../building/agents/index.md).
- To ship custom tools alongside these built-ins, see [Creating Toolsets](../building/toolsets.md).
- To bundle on-demand instructions and tools, see [Creating Skills](../building/skills.md).
