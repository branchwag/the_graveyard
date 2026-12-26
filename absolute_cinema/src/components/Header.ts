export function renderHeader(): string {
  return `
    <header class="app-header">
      <div class="header-brand">
        <div class="header-logo-icon">🎬</div>
        <div class="header-titles">
          <h1>AbsoluteCinema <span style="font-size: 14px; font-weight: normal; color: var(--accent-cyan); border: 1px solid rgba(0,210,255,0.3); padding: 2px 8px; border-radius: 9999px;">PREVIZ v1.0</span></h1>
          <div class="tagline">Autonomous Screenplay-to-Trailer Synthesis &amp; Pacing Audit Pipeline</div>
        </div>
      </div>
      <div class="track-badges">
        <span class="badge badge-google">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14h2v2h-2v-2zm0-10h2v8h-2V6z"/></svg>
          Gemini 3.6 Flash
        </span>
        <span class="badge badge-ibm">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16v3H4V4zm0 6h16v3H4v-3zm0 6h16v3H4v-3z"/></svg>
          IBM watsonx Track
        </span>
        <span class="badge badge-rust">
          🦀 Rust WASM
        </span>
        <span class="badge badge-cloudrun">
          ☁️ Google Cloud Run
        </span>
      </div>
    </header>
  `;
}
