import { SampleScript } from '../services/api.js';

export function renderScriptInputStudio(samples: SampleScript[]): string {
  const presetButtons = samples
    .map(
      (s, i) => `
      <button class="preset-chip ${i === 0 ? 'active' : ''}" data-sample-id="${s.id}">
        <span>📜</span>
        <span>${s.title.split(';')[0].split(':')[0]}</span>
      </button>
    `
    )
    .join('') + `
      <button class="preset-chip" data-sample-id="custom">
        <span>✏️</span>
        <span>Custom</span>
      </button>
    `;

  const defaultSample = samples[0] || {
    title: 'Frankenstein',
    genre: 'Gothic Horror / Sci-Fi',
    suggestedRating: 'PG-13',
    excerpt: '',
  };

  return `
    <div class="studio-card">
      <div class="card-header">
        <div class="card-title">
          <span>✍️</span> Source Material Studio
        </div>
        <span style="font-size: 11px; color: var(--text-muted); font-family: var(--font-mono);">
          Raw Text / Play Scene
        </span>
      </div>

      <div class="form-group">
        <label class="form-label">Literary Presets &amp; Scene Excerpts</label>
        <div class="presets-container" id="presetsContainer">
          ${presetButtons}
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="scriptText">Screenplay Scene or Novel Excerpt</label>
        <textarea 
          id="scriptText" 
          class="form-textarea" 
          placeholder="Paste raw literary text, novel chapter, or screenplay scene here..."
        >${defaultSample.excerpt}</textarea>
      </div>

      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="projectTitle">Project Title (Optional)</label>
          <input 
            type="text" 
            id="projectTitle" 
            class="form-input" 
            value="${defaultSample.title.split(';')[0]}"
            placeholder="e.g. Prometheus Unbound"
          />
        </div>
        <div class="form-group">
          <label class="form-label" for="targetRating">Target MPAA Rating</label>
          <select id="targetRating" class="form-select">
            <option value="PG-13" selected>PG-13 (Broad Cinematic)</option>
            <option value="R">R (Mature / High Tension)</option>
            <option value="PG">PG (Theatrical General)</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label" for="targetGenre">Cinematic Genre / Mood Override</label>
        <input 
          type="text" 
          id="targetGenre" 
          class="form-input" 
          value="${defaultSample.genre}" 
          placeholder="e.g. Dark Gothic Sci-Fi, Cosmic Mystery"
        />
      </div>

      <button id="btnGenerate" class="btn-primary">
        <span>⚡</span>
        <span id="btnGenerateText">Run Autonomous Trailer Pipeline</span>
      </button>
    </div>
  `;
}
