import { renderHeader } from './components/Header.js';
import { renderScriptInputStudio } from './components/ScriptInputStudio.js';
import { renderAgentPipelineVisualizer, updatePipelineVisualState, appendLogEntry, renderPipelineReport } from './components/AgentPipelineVisualizer.js';
import { renderCinemaPlayer, CinemaPlayerController } from './components/CinemaPlayer.js';
import { renderDirectorInspector, updateInspectorData, setupInspectorEvents } from './components/DirectorInspector.js';

import { fetchSampleScripts, executePipeline, SampleScript } from './services/api.js';
import { wasmBridge } from './services/wasmLoader.js';
import { TrailerManifest } from './types/manifest.js';
import confetti from 'canvas-confetti';

// ── Voiceover warning banner ──────────────────────────────────────────────────
// Shown once when the manifest has no synthesized audio, or when playback
// first tries to speak a line that has no audio URL.
let voWarningShown = false;

function escapeHtml(s: string): string {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function showVoiceoverWarning(reason?: string) {
  if (voWarningShown) return;
  voWarningShown = true;

  const banner = document.createElement('div');
  banner.id = 'vo-warning-banner';
  banner.setAttribute('role', 'alert');
  banner.style.cssText = [
    'position:fixed', 'bottom:20px', 'left:50%', 'transform:translateX(-50%)',
    'z-index:9999', 'max-width:620px', 'width:calc(100% - 40px)',
    'background:#1c1c1e', 'border:1px solid #f59e0b', 'border-radius:8px',
    'padding:14px 44px 14px 16px', 'display:flex', 'align-items:flex-start', 'gap:12px',
    'box-shadow:0 4px 24px rgba(0,0,0,0.6)', 'font-family:system-ui,sans-serif',
    'font-size:13px', 'line-height:1.5', 'color:#e5e7eb',
  ].join(';');

  const reasonHtml = reason
    ? escapeHtml(reason)
    : `No Google Cloud TTS API key was found. Set <code style="background:#2d2d2f;padding:1px 5px;border-radius:3px;color:#93c5fd">GOOGLE_API_KEY</code>
       or <code style="background:#2d2d2f;padding:1px 5px;border-radius:3px;color:#93c5fd">GEMINI_API_KEY</code>
       in your server environment and re-run the pipeline.`;

  banner.innerHTML = `
    <span style="font-size:20px;line-height:1;flex-shrink:0">⚠️</span>
    <div>
      <strong style="color:#fbbf24;display:block;margin-bottom:4px">Voiceover audio not generated</strong>
      ${reasonHtml}
    </div>
    <button id="vo-warning-dismiss"
      style="position:absolute;top:10px;right:12px;background:none;border:none;color:#9ca3af;font-size:18px;cursor:pointer;line-height:1"
      aria-label="Dismiss">✕</button>
  `;

  document.body.appendChild(banner);
  document.getElementById('vo-warning-dismiss')?.addEventListener('click', () => banner.remove());
}

window.addEventListener('voiceover:missing', () => showVoiceoverWarning(), { once: true });
// ─────────────────────────────────────────────────────────────────────────────

let activeManifest: TrailerManifest | null = null;
let cinemaController: CinemaPlayerController | null = null;
let currentSamples: SampleScript[] = [];

async function bootstrap() {
  const app = document.getElementById('app');
  if (!app) return;

  // 1. Fetch Sample Literature Presets
  currentSamples = await fetchSampleScripts();

  // 2. Render Full Page Layout
  app.innerHTML = `
    <div class="app-container">
      ${renderHeader()}
      
      <div class="studio-grid">
        <div class="studio-left-col">
          <div id="scriptStudioMount">${renderScriptInputStudio(currentSamples)}</div>
          <div id="pipelineVisualizerMount">${renderAgentPipelineVisualizer()}</div>
        </div>

        <div class="studio-right-col">
          <div id="cinemaPlayerMount">${renderCinemaPlayer()}</div>
          <div id="directorInspectorMount">${renderDirectorInspector()}</div>
        </div>
      </div>
    </div>
  `;

  // 3. Initialize WebAssembly Cinema Engine & Player
  try {
    await wasmBridge.initialize();
    console.log('🦀 WASM Cinema Timeline Engine Ready');
  } catch (e) {
    console.error('Failed to load WASM engine:', e);
  }

  const canvas = document.getElementById('cinemaCanvas') as HTMLCanvasElement;
  cinemaController = new CinemaPlayerController();
  if (canvas) {
    cinemaController.initialize(canvas);
  }

  // 4. Setup Inspector Event Listeners
  setupInspectorEvents(() => activeManifest);

  // 5. Setup Preset Script Selector Buttons
  setupPresetHandlers();

  // 6. Setup "Run Autonomous Pipeline" CTA
  setupGenerateHandler();
}

function setupPresetHandlers() {
  const container = document.getElementById('presetsContainer');
  const scriptTextArea = document.getElementById('scriptText') as HTMLTextAreaElement;
  const projectTitleInput = document.getElementById('projectTitle') as HTMLInputElement;
  const genreInput = document.getElementById('targetGenre') as HTMLInputElement;
  const ratingSelect = document.getElementById('targetRating') as HTMLSelectElement;

  if (!container) return;

  container.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest('.preset-chip') as HTMLElement;
    if (!target) return;

    container.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
    target.classList.add('active');

    const sampleId = target.getAttribute('data-sample-id');

    if (sampleId === 'custom') {
      if (scriptTextArea) {
        scriptTextArea.value = '';
        scriptTextArea.placeholder = 'Paste raw literary text, novel chapter, or screenplay scene here...';
        scriptTextArea.focus();
      }
      if (projectTitleInput) projectTitleInput.value = '';
      if (genreInput) genreInput.value = '';
      if (ratingSelect) ratingSelect.value = 'PG-13';
      return;
    }

    const sample = currentSamples.find(s => s.id === sampleId);
    if (sample) {
      if (scriptTextArea) scriptTextArea.value = sample.excerpt;
      if (projectTitleInput) projectTitleInput.value = sample.title.split(';')[0].split(':')[0];
      if (genreInput) genreInput.value = sample.genre;
      if (ratingSelect) ratingSelect.value = sample.suggestedRating || 'PG-13';
    }
  });
}

function setupGenerateHandler() {
  const btn = document.getElementById('btnGenerate');
  const btnText = document.getElementById('btnGenerateText');
  const scriptTextArea = document.getElementById('scriptText') as HTMLTextAreaElement;
  const projectTitleInput = document.getElementById('projectTitle') as HTMLInputElement;
  const genreInput = document.getElementById('targetGenre') as HTMLInputElement;
  const ratingSelect = document.getElementById('targetRating') as HTMLSelectElement;

  if (!btn) return;

  btn.addEventListener('click', async () => {
    const text = scriptTextArea?.value?.trim();
    if (!text) {
      alert('Please enter or select a source text excerpt.');
      return;
    }

    const title = projectTitleInput?.value?.trim();
    const genre = genreInput?.value?.trim();
    const rating = ratingSelect?.value;

    btn.setAttribute('disabled', 'true');
    if (btnText) btnText.textContent = 'Orchestrating Multi-Agent Pipeline...';

    try {
      // Step 1: Story Analysis Stage
      updatePipelineVisualState('story_analysis');
      appendLogEntry({
        id: '1',
        timestamp: new Date().toISOString(),
        agentName: 'Gemini Story Beat Agent',
        badgeType: 'google',
        action: `Initiating dramatic story decomposition for "${title || 'Untitled'}"...`,
        status: 'running'
      });

      await new Promise(r => setTimeout(r, 600));

      // Step 2: Director Stage
      updatePipelineVisualState('director_planning');
      appendLogEntry({
        id: '2',
        timestamp: new Date().toISOString(),
        agentName: 'Gemini Director Agent',
        badgeType: 'google',
        action: 'Generating 35mm shot manifest, camera trajectory, and cut timing grid...',
        status: 'running'
      });

      await new Promise(r => setTimeout(r, 500));

      // Step 3: IBM Granite Audit Stage
      updatePipelineVisualState('ibm_audit');
      appendLogEntry({
        id: '3',
        timestamp: new Date().toISOString(),
        agentName: 'IBM watsonx Granite Auditor',
        badgeType: 'ibm',
        action: 'Running watsonx.ai Granite 3.0 continuity, dramatic pacing, and MPAA rating audit...',
        status: 'running'
      });

      // Execute backend multi-agent pipeline
      const response = await executePipeline(text, title, genre, rating);

      // Step 4: Asset Synthesis
      updatePipelineVisualState('asset_synthesis');
      await new Promise(r => setTimeout(r, 400));

      // Step 5: Rust WASM
      updatePipelineVisualState('wasm_compilation');
      await new Promise(r => setTimeout(r, 300));

      // Stream returned server logs
      if (response.logs && response.logs.length > 0) {
        for (const log of response.logs) {
          appendLogEntry(log);
        }
      }

      activeManifest = response.manifest;

      // Show pipeline report — which agents ran live vs heuristic fallback
      if (activeManifest?.pipeline_report) {
        renderPipelineReport(activeManifest.pipeline_report);
      }

      // Warn immediately if the server couldn't synthesize any voiceover audio.
      if (activeManifest?.voiceover_synthesis_failed) {
        voWarningShown = false; // reset so a new pipeline run can re-show the banner
        showVoiceoverWarning(activeManifest.voiceover_synthesis_failure_reason);
      }

      // Update Cinema Player with new Manifest
      if (cinemaController && activeManifest) {
        cinemaController.setManifest(activeManifest);
      }

      // Update Movie Header Titles
      const screenTitle = document.getElementById('screenMovieTitle');
      const screenGenre = document.getElementById('screenGenreBadge');
      const screenMpaa = document.getElementById('screenMpaaBadge');
      if (screenTitle && activeManifest) screenTitle.textContent = activeManifest.project_title.toUpperCase();
      if (screenGenre && activeManifest) screenGenre.textContent = activeManifest.genre;
      if (screenMpaa && activeManifest) screenMpaa.textContent = activeManifest.mpaa_rating;

      // Update Inspector & IBM Granite Scorecard
      updateInspectorData(activeManifest);
      updatePipelineVisualState('ready');

      // Celebration Confetti!
      try {
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
          colors: ['#00d2ff', '#0f62fe', '#e5a93b', '#ffffff']
        });
      } catch (_) {}

    } catch (err: any) {
      console.error('Pipeline error:', err);
      alert(`Generation failed: ${err.message}`);
      updatePipelineVisualState('idle');
    } finally {
      btn.removeAttribute('disabled');
      if (btnText) btnText.textContent = 'Run Autonomous Trailer Pipeline';
    }
  });
}

// Bootstrap on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
