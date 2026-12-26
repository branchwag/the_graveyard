# 🎬 AbsoluteCinema — Autonomous Cinema & Trailer Synthesis Pipeline

> **Devpost Submission for "Agentic Cinema: The Blockbuster Hackathon" (IBM Partner Track)**  
> *Powered by Google Cloud (Gemini 1.5 Pro & Agent Builder), IBM watsonx (Granite 3.0), and Rust WebAssembly.*

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](https://opensource.org/licenses/Apache-2.0)
[![Google Cloud Run](https://img.shields.io/badge/Google_Cloud-Cloud_Run-4285F4?logo=google-cloud&logoColor=white)](https://cloud.google.com/run)
[![IBM watsonx Track](https://img.shields.io/badge/IBM_Partner_Track-watsonx.ai_Granite-054ADA?logo=ibm&logoColor=white)](https://www.ibm.com/products/watsonx-ai)
[![Rust WebAssembly](https://img.shields.io/badge/Compositor-Rust_WASM-DEA584?logo=rust&logoColor=white)](https://rustwasm.github.io/)

---

## 🌟 Executive Summary & Problem Statement

In the entertainment industry, turning literary intellectual property (novels, stage plays, treatments) into greenlit film productions is a multi-month, high-friction bottleneck. Screenwriters, producers, and studio directors struggle to pre-visualize how a manuscript translates to dynamic cinematic pacing, camera angles, dramatic cut frequencies, and audio-visual trailers.

**AbsoluteCinema** is an autonomous multi-agent previz and trailer synthesis platform that transforms raw literature into fully validated, 35mm-styled cinematic theatrical trailers—complete with:
1. **Dramatic Beat Extraction** (Gemini 1.5 Pro)
2. **Shot Manifest & Anamorphic Camera Direction** (Google Cloud Agent Builder)
3. **Continuity, Tension & MPAA Rating Audit** (IBM watsonx / Granite 3.0)
4. **Photorealistic Plates & Audio Stem Sound Design** (Imagen 3 & Web Audio Synthesizer)
5. **Real-time Client-Side Timeline Rendering** (Rust WebAssembly)

---

## 🏗️ Multi-Agent Architecture

```
                                  [ User Input: Raw Novel Text or Play Scene ]
                                                       │
                                                       ▼
                             ┌──────────────────────────────────────────────────┐
                             │  Agent 1: Narrative & Beat Sheet Architect       │
                             │  • Tech: Google Gemini 1.5 Pro                   │
                             │  • Action: 4-Act Story Curve, Theme, Sound Motif │
                             └─────────────────────────┬────────────────────────┘
                                                       │
                                                       ▼
                             ┌──────────────────────────────────────────────────┐
                             │  Agent 2: Director & Shot Manifest Agent         │
                             │  • Tech: Google Cloud Agent Builder              │
                             │  • Action: 35mm Prompts, Cut Timings, VO Cues    │
                             └─────────────────────────┬────────────────────────┘
                                                       │
                                                       ▼
                             ┌──────────────────────────────────────────────────┐
                             │  Agent 3: Continuity & Pacing Auditor            │
                             │  • Tech: IBM watsonx.ai (Granite 3.0)            │
                             │  • Action: ASL Cadence, Dialogue Ducking, MPAA   │
                             └─────────────────────────┬────────────────────────┘
                                                       │
                                                       ▼
                             ┌──────────────────────────────────────────────────┐
                             │  Agent 4: Asset & Audio Stem Synthesizer         │
                             │  • Tech: Gemini 2.5 Flash Image + Gemini TTS     │
                             │  • Action: Visual Plates, Trailer Braams, VO     │
                             └─────────────────────────┬────────────────────────┘
                                                       │
                                                       ▼
                             ┌──────────────────────────────────────────────────┐
                             │  Engine 5: High-Performance Cinema Compositor    │
                             │  • Tech: Rust WebAssembly (wasm-bindgen)         │
                             │  • Action: 24 FPS Ken Burns, Letterboxing, LUTs  │
                             └──────────────────────────────────────────────────┘
```

---

## 🛡️ IBM Partner Track Integration

AbsoluteCinema integrates IBM technologies in both **Runtime Execution** and **Development Workflow**:

### 1. Runtime Integration: IBM watsonx.ai & Granite 3.0
- **Package**: `@ibm-cloud/watsonx-ai` (imported and executed at runtime in [`server/agents/ibmGraniteAuditor.ts`]).
- **Role**: Serves as the independent **Film Continuity, Pacing & MPAA Rating Compliance Auditor**.
- **Capabilities**:
  - Computes Average Shot Length (ASL) and validates dramatic cut acceleration into the climax.
  - Audits dialogue-to-visual timing to avoid audio masking.
  - Verifies MPAA rating compliance (e.g. PG-13 / R) according to theatrical advertising standards.
  - Emits real-time scoring (Pacing Score / 100, Narrative Flow / 100) displayed on the live screening dashboard.

### 2. Development Integration: IBM Bob AI Assistant
- **Role**: **IBM Bob** (via IBM's Bob IDE) was used for an end-to-end debugging and refactor session on the trailer pipeline's audio and rendering path.
- **Verified contributions**:
  - Diagnosed and fixed unnatural-sounding voiceover across both the server-side Google Cloud TTS path (`server/agents/assetSynthesizer.ts`) and the browser `SpeechSynthesisUtterance` fallback (`src/services/soundSynth.ts`)
  - Rewrote the TTS rate-limit/retry logic (`TTS_RPM_GAP_MS`) to honor the API's reported backoff instead of a fixed delay with a hard retry cap
  - Updated the Gemini model configuration to `gemini-3.6-flash` across the story and director agents
  - Performed the project-wide `CineAgent` → `AbsoluteCinema` rename
  - Added `express-rate-limit` middleware, a `/api/debug/keys` diagnostic endpoint, and the WASM loader shim (`src/services/wasmLoader.ts`)
  - Extended the `TrailerManifest` schema in `src/types/manifest.ts`

---

## 🦀 Rust + WebAssembly Cinema Engine

Rather than relying on expensive, slow cloud video rendering servers (which drain API budgets and incur hosting costs), AbsoluteCinema compiles a high-performance **Rust engine** to **WebAssembly**:
- **Zero Server Rendering Cost**: Executes entirely on the user's browser GPU/CPU at 24.000 FPS.
- **Dynamic 2.5D Ken Burns Transforms**: Smooth easing curves (`SlowZoomIn`, `PanLeftToRight`, `DutchAngleDrift`, `DollyCrash`).
- **Real-Time Dynamic Audio Stem Mixer**: Dynamic volume ducking during voiceovers, Hollywood BRAAM brass impacts, and ambient drone synthesis.

---

## ☁️ 100% Free-Tier Deployment on Google Cloud Run

AbsoluteCinema is packaged as a minimal, production-ready container optimized for **Google Cloud Run** (leveraging Google Cloud's free tier: 2,000,000 free requests/month).

### 🚀 One-Command Deployment:
```bash
./deploy-cloud-run.sh
```

Or manually using the Google Cloud SDK:
```bash
gcloud run deploy absolute-cinema \
  --source . \
  --region us-central1 \
  --platform managed \
  --allow-unauthenticated
```

---

## 💻 Local Development Quickstart

### Prerequisites
- Node.js v20+
- Rust & `wasm-pack` (`cargo install wasm-pack`)

### Installation & Run
```bash
# 1. Install dependencies
npm install

# 2. Build the Rust WASM module
npm run build:wasm

# 3. Start local development server
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## 🔑 Environment Variables — Step-by-Step Setup

Create a `.env` file in the project root:
```env
# Google Cloud Gemini
GEMINI_API_KEY=your_gemini_api_key

# IBM watsonx.ai
IBM_WATSONX_APIKEY=your_ibm_cloud_api_key
IBM_PROJECT_ID=your_watsonx_project_id
IBM_WATSONX_URL=https://us-south.ml.cloud.ibm.com
```

The IBM side in particular has a few non-obvious steps and easy-to-grab-the-wrong-thing traps. Follow these exactly — each step below notes the mistake that looks right but isn't.

### 1. `GEMINI_API_KEY` — Google AI Studio

1. Go to **[aistudio.google.com/apikey](https://aistudio.google.com/apikey)**.
2. Click **Create API key** → select or create a Google Cloud project → copy the key.
3. Paste it as `GEMINI_API_KEY` in `.env`.

This single key covers the story/director Gemini agents, the TTS voiceover call, and (optionally — see below) real per-shot image generation. Google's free tier has a **daily** quota on `gemini-2.5-flash-preview-tts` — if voiceover synthesis suddenly stops working with a `429` that never clears, you've hit that daily cap, not a bug; it resets the next day.

#### Real AI-generated shot imagery requires billing

`assetSynthesizer.ts` calls Gemini's native image-generation model (`gemini-2.5-flash-image`) per shot, using `shot.visual_prompt` from the Director Agent's manifest, so each trailer's visuals come from a real Google model call rather than a static asset. **This is gated differently than TTS**: every Gemini image model (`gemini-2.5-flash-image`, `gemini-3.1-flash-image`, `gemini-3.1-flash-lite-image`) returns `429 RESOURCE_EXHAUSTED` with `limit: 0` on a free-tier AI Studio key — not "quota used up," but "not available at all" until the Google Cloud project behind the key has billing enabled. TTS and text generation both work fine on the same free-tier key; only image output requires billing.

To enable real generated visuals:
1. Go to the [Google Cloud Console billing page](https://console.cloud.google.com/billing) for the project you created your `GEMINI_API_KEY` under (step 2 above), and link a billing account. New projects typically qualify for Google's free trial credit, and per-image cost on this model is small (roughly $0.04/image, so ~$0.30 per 6–8 shot trailer).
2. No code or `.env` changes are needed — `synthesizeGeminiImage()` in `assetSynthesizer.ts` will simply start succeeding instead of hitting the quota wall.

Without billing enabled, the pipeline **does not fail** — each shot falls back to a procedurally generated SVG cinematic artboard (gradient background, lighting HUD overlay, title card), and the pipeline report honestly labels `Asset Synthesizer (Images)` as `HEURISTIC` with the real reason (`Gemini image generation quota exhausted for this session` / no key), rather than pretending the fallback art is a live model output.

### 2. `IBM_WATSONX_APIKEY` — a *real* IBM Cloud IAM key (not a project/service credential)

⚠️ **The #1 mistake**: IBM shows you several things that *look* like API keys but aren't the right kind. Both of these will fail with `Provided API key could not be found` no matter how correctly they're pasted:
- A key from inside a watsonx **project's** Manage → General → Storage → "Regenerate credentials" panel — that's the Cloud Object Storage bucket credential, unrelated to model inference.
- A key already listed on the API keys page whose **Description says "created/managed by task credentials... managed for your use with Watson Studio operations. Please do not delete here."** — that's an internal key IBM Cloud Pak for Data manages for itself; it is not usable as an external `IamAuthenticator` credential.

The correct steps:
1. Go to **[cloud.ibm.com/iam/apikeys](https://cloud.ibm.com/iam/apikeys)** (account-level IAM, not inside any project).
2. Click the blue **Create +** button (top-right of the table) — do **not** copy one of the existing auto-generated rows.
3. Name it (e.g. `absolute-cinema-watsonx`) → **Create**.
4. IBM shows the raw key **exactly once**. Copy it immediately into `.env` as `IBM_WATSONX_APIKEY`. If you navigate away before copying, you can only regenerate (which invalidates the old value), not retrieve it again.

A correctly-created key is a plain ~44-character string with no `cpd-` or `ApiKey-` prefix.

### 3. `IBM_PROJECT_ID` — a watsonx project **with a Watson Machine Learning instance attached**

Having a project alone is not enough — the project also needs a **Watson Machine Learning (WML)** service instance (branded "watsonx.ai Runtime" in the catalog) associated with it, or every request fails with `project_id ... is not associated with a WML instance`.

1. Go to **[dataplatform.cloud.ibm.com/projects](https://dataplatform.cloud.ibm.com/projects)** (this is a different site from `cloud.ibm.com` — Cloud Pak for Data, not the general IBM Cloud console).
2. Click **New project +** → give it a name → **Create**.
3. Open the project → **Manage** tab → **Services & integrations** → **Associate service**.
4. In the service picker, choose **watsonx.ai Runtime** (labeled "Formerly known as Watson Machine Learning") — not watsonx.ai Studio, not watsonx Assistant, not watsonx.governance.
5. Pick the **Lite (Free)** plan, region **Dallas (us-south)** (to match the default `IBM_WATSONX_URL` below), and confirm.
6. Back in the project's **Manage → General** tab, copy the **Project ID** into `.env` as `IBM_PROJECT_ID`.

If the "Associate service" dialog shows **"No services available"** right after creating the instance, this is a stale-cache UI bug, not a real absence — hard-refresh the page (Ctrl+Shift+R) and try again before assuming something went wrong.

### 4. `IBM_WATSONX_URL` — must match the region you picked above

Leave as the default `https://us-south.ml.cloud.ibm.com` if you created the WML instance in Dallas. If you picked a different region, use its matching watsonx.ai endpoint instead (e.g. `https://eu-de.ml.cloud.ibm.com` for Frankfurt).

### Troubleshooting by error message

| Error you see | What it means | Fix |
|---|---|---|
| `Provided API key could not be found` | Wrong credential type in `IBM_WATSONX_APIKEY` | Create a fresh key per step 2 above — don't reuse a project/service credential |
| `project_id ... is not associated with a WML instance` | The watsonx project has no WML/watsonx.ai Runtime instance linked | Associate one per step 3 above |
| `Model 'ibm/granite-3-8b-instruct' was not found` (or any model ID) | IBM periodically deprecates/renames foundation models | Check your plan's current catalog: `GET https://us-south.ml.cloud.ibm.com/ml/v1/foundation_model_specs?version=2023-05-29` (with an IAM bearer token) and update the `modelId` in `server/agents/ibmGraniteAuditor.ts` to a current Granite model from the list |
| TTS keeps returning `429` | Free-tier quota exhausted on `gemini-2.5-flash-preview-tts` | `assetSynthesizer.ts` trips a circuit breaker after a couple of short retries and skips voiceover for 10 minutes rather than retrying every shot for minutes — check server logs for `TTS quota exhausted`, then wait it out or try again later |
| Shots always show stylized artboards instead of real generated images, pipeline report shows `Asset Synthesizer (Images)` as `HEURISTIC` with `limit: 0` in server logs | Gemini image generation needs a billing-enabled GCP project — the free tier is hard-capped at zero, not just rate-limited | Enable billing per "Real AI-generated shot imagery requires billing" above; the app keeps working with artboards either way |

Note on TTS specifically: classic Google Cloud Text-to-Speech (`texttospeech.googleapis.com`) looks like an appealing alternative quota bucket, but it **rejects plain API keys outright** (`API keys are not supported by this API. Expected OAuth2 access token...`) — it needs a service account or OAuth2 credentials on a billing-enabled GCP project, which a Google AI Studio key doesn't provide. The Gemini `generateContent` audio endpoint above is the only TTS path this app's `GEMINI_API_KEY` can actually authenticate to.

If `IBM_WATSONX_APIKEY` or `IBM_PROJECT_ID` are missing or still wrong after all this, the app **does not crash** — `ibmGraniteAuditor.ts` automatically falls back to a rule-based heuristic engine so the pipeline keeps working end-to-end. Check `GET /api/health` or the pipeline's `agentStatus` output to see whether IBM calls are running in `"live"` or `"heuristic"` mode.

---

## 📜 Open Source License

This project is licensed under the **Apache License 2.0**. See the [LICENSE](LICENSE) file for complete details.
