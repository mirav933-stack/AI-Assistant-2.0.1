# WanGP bridge integration plan

**Status:** architecture and API contract prepared; not deployed.  
**Purpose:** connect the AI Assistant 2.0.1 browser app to a WanGP process running on the same GPU host, while keeping the existing ComfyUI integration intact.

## Why a bridge is required

WanGP exposes a Python API in `shared/api.py` and an MCP server. The Python API is an in-process interface, not a public REST endpoint. The MCP HTTP endpoint is Streamable HTTP and speaks MCP, not the ComfyUI REST protocol. The browser app must not send ComfyUI `/prompt` requests to a WanGP server.

The recommended first integration is a small authenticated Python bridge on the same machine as WanGP. It calls `shared.api.init(...)` once, keeps the session warm, submits jobs with `session.submit_task(...)`, and exposes a small app-specific HTTPS API to the frontend.

Official API reference: https://github.com/deepbeepmeep/WanGP/blob/main/docs/API.md

## Architecture

```text
AI Assistant 2.0.1 (Vercel frontend)
        |
        | HTTPS + bearer token
        v
WanGP Bridge (FastAPI, same GPU host)
        |
        | in-process Python API
        v
WanGP shared.api.init() -> WanGPSession -> GPU queue
        |
        +--> output files / gallery
```

- Vercel hosts the UI only; it does not run the video model.
- The bridge and WanGP must run on the GPU host, not in Vercel serverless.
- The browser never receives filesystem paths or WanGP internal credentials.
- The bridge returns opaque job IDs and short-lived, authenticated download URLs.
- Keep ComfyUI and WanGP as separate engine choices in the UI.

## Supported WanGP API facts

- Initialize one reusable session with `from shared.api import init` and `init(root=Path(WANGP_ROOT), ...)`.
- Submit one task with `session.submit_task(settings)`; use `submit_manifest(settings_list)` for a batch only after single-task testing.
- Discover installed models with `session.list_model_metadata(main_output="video", inputs="image", limit=...)`.
- Read model-specific limits with `session.get_model_schema(model_type)` and pristine defaults with `session.get_default_settings(model_type)`.
- A job exposes `job.events.iter(timeout=...)`, `job.result()`, `job.done`, and `job.cancel()`.
- A successful result exposes `generated_files`; errors are structured in `result.errors`.
- WanGP settings should be based on settings exported from the WanGP UI. Do not hardcode a model ID or invent settings for a model that has not been discovered on the host.

## Bridge API contract

| Method | Route | Purpose |
|---|---|---|
| GET | `/health` | Authenticated readiness, WanGP session status, version if known |
| GET | `/models?output=video&input=image` | Return installed/available video models and capability summaries |
| GET | `/models/{model_type}/schema` | Return model-specific frame, FPS, input and sliding-window metadata |
| GET | `/models/{model_type}/defaults` | Return WanGP defaults for the selected model |
| POST | `/jobs` | Validate and submit a single scene; return `job_id` |
| GET | `/jobs/{job_id}` | Return queued/running/completed/failed/cancelled status and progress |
| POST | `/jobs/{job_id}/cancel` | Request cancellation |
| GET | `/jobs/{job_id}/files/{index}` | Stream a completed output file after path-containment checks |

All routes except a deliberately minimal health probe must require a high-entropy bearer token. CORS must allow only the exact deployed app origin. Use HTTPS. Do not expose the raw WanGP MCP server or arbitrary filesystem access to the public internet.

## Job behavior

1. Accept only a JSON object with a discovered `model_type`, a non-empty prompt, and a bounded set of allowed settings.
2. Validate model capability and input roles using WanGP metadata/schema before submitting.
3. Use a single persistent `WanGPSession` and one bounded queue; do not initialize a new model session per HTTP request.
4. Return a job ID immediately. A worker consumes WanGP events and stores only sanitized progress fields.
5. On completion, verify each output path resolves inside the configured WanGP output directory before making it downloadable.
6. On cancellation, call `job.cancel()`; report cancellation as requested until the job actually stops.
7. Keep job records in memory for the first prototype. Add durable storage only after the single-scene path works.

## Character continuity workflow

For a first test, choose a discovered model whose schema explicitly supports image reference conditioning. Do not assume every image-to-video model supports a persistent character reference. Read the model schema and model guidance first, then pass the exact reference fields required by that model.

For the established 5-second prototype:
- one reference image of the character;
- one short scene prompt with a single clear action;
- conservative resolution and frame count allowed by the model;
- generate one scene, inspect the result, then try a second scene with the same reference;
- only after both scenes pass, add scene batching and timeline assembly.

The previously selected MiniMax H3 Ref2VA candidate remains conditional on the model actually being installed and available on the GPU host. Do not silently substitute a similarly named model.

## Security and reliability checklist

- [ ] Bridge runs on the same GPU machine as WanGP.
- [ ] HTTPS reverse proxy and bearer authentication are enabled.
- [ ] Exact frontend origin is allowlisted; wildcard CORS is forbidden.
- [ ] Request size, prompt length, batch size, job count and runtime are bounded.
- [ ] Model IDs and settings are validated against WanGP metadata/schema.
- [ ] Output paths are resolved and constrained to the configured output directory.
- [ ] No arbitrary path, shell command, upload destination, or filesystem browsing endpoint.
- [ ] Tokens are not stored in localStorage or committed to Git.
- [ ] ComfyUI and WanGP protocols remain separate.
- [ ] A real one-scene generation and browser download are verified before marking the integration complete.

## Terms and attribution

The official WanGP API documentation states that products integrating the API must disclose WanGP use in the user interface and documentation, and that API use is subject to WanGP Terms and Conditions. The UI should therefore identify the engine as **WanGP** and link to its official repository and terms.

## What is not done yet

This document is an implementation blueprint, not a running bridge. It does not create a GPU server, obtain Kaggle authorization, install model weights, or prove that a free GPU runtime can keep a WanGP process alive. Those steps require an active GPU session and a real hardware report.
