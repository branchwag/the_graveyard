import { AgentStepLog, PipelineStage, PipelineReport } from '../types/manifest.js';

export function renderAgentPipelineVisualizer(): string {
  return `
    <div class="pipeline-container">
      <div class="card-header" style="margin-bottom: 8px;">
        <div class="card-title" style="font-size: 14px;">
          <span>🤖</span> Autonomous Multi-Agent Pipeline
        </div>
        <span id="pipelineStatusBadge" class="badge" style="background: rgba(255,255,255,0.06); color: var(--text-muted); font-size: 11px;">
          Status: Ready
        </span>
      </div>

      <div class="pipeline-steps-grid">
        <div class="agent-step-node" id="node-story">
          <div class="node-header">
            <span class="node-number">01</span>
            <span class="node-status-dot"></span>
          </div>
          <div class="node-title">Story Beat Agent</div>
          <div class="node-tech-tag">Gemini 3.6 Flash</div>
        </div>

        <div class="agent-step-node" id="node-director">
          <div class="node-header">
            <span class="node-number">02</span>
            <span class="node-status-dot"></span>
          </div>
          <div class="node-title">Director Manifest</div>
          <div class="node-tech-tag">Gemini 3.6 Flash</div>
        </div>

        <div class="agent-step-node" id="node-ibm">
          <div class="node-header">
            <span class="node-number">03</span>
            <span class="node-status-dot"></span>
          </div>
          <div class="node-title">IBM Pacing Audit</div>
          <div class="node-tech-tag">watsonx Granite</div>
        </div>

        <div class="agent-step-node" id="node-assets">
          <div class="node-header">
            <span class="node-number">04</span>
            <span class="node-status-dot"></span>
          </div>
          <div class="node-title">Asset Synthesizer</div>
          <div class="node-tech-tag">Imagen 3 &amp; Audio</div>
        </div>

        <div class="agent-step-node" id="node-wasm">
          <div class="node-header">
            <span class="node-number">05</span>
            <span class="node-status-dot"></span>
          </div>
          <div class="node-title">WASM Compositor</div>
          <div class="node-tech-tag">Rust WebAssembly</div>
        </div>
      </div>

      <div class="agent-terminal" id="agentTerminal">
        <div class="log-entry">
          <span class="log-time">[00:00:00]</span>
          <span class="log-agent log-agent-system">[SYSTEM]</span>
          <span class="log-msg">AbsoluteCinema Multi-Agent Orchestrator initialized. Ready for screenplay input.</span>
        </div>
      </div>
    </div>
  `;
}

export function updatePipelineVisualState(stage: PipelineStage) {
  const nodes = {
    story: document.getElementById('node-story'),
    director: document.getElementById('node-director'),
    ibm: document.getElementById('node-ibm'),
    assets: document.getElementById('node-assets'),
    wasm: document.getElementById('node-wasm'),
  };

  const statusBadge = document.getElementById('pipelineStatusBadge');

  // Reset all
  Object.values(nodes).forEach(n => {
    if (n) {
      n.classList.remove('active', 'completed');
    }
  });

  if (stage === 'story_analysis') {
    nodes.story?.classList.add('active');
    if (statusBadge) {
      statusBadge.textContent = 'Step 1/5: Analyzing Story Beats...';
      statusBadge.className = 'badge badge-google';
    }
  } else if (stage === 'director_planning') {
    nodes.story?.classList.add('completed');
    nodes.director?.classList.add('active');
    if (statusBadge) {
      statusBadge.textContent = 'Step 2/5: Synthesizing Shot Manifest...';
      statusBadge.className = 'badge badge-google';
    }
  } else if (stage === 'ibm_audit') {
    nodes.story?.classList.add('completed');
    nodes.director?.classList.add('completed');
    nodes.ibm?.classList.add('active');
    if (statusBadge) {
      statusBadge.textContent = 'Step 3/5: IBM Granite Pacing Audit...';
      statusBadge.className = 'badge badge-ibm';
    }
  } else if (stage === 'asset_synthesis') {
    nodes.story?.classList.add('completed');
    nodes.director?.classList.add('completed');
    nodes.ibm?.classList.add('completed');
    nodes.assets?.classList.add('active');
    if (statusBadge) {
      statusBadge.textContent = 'Step 4/5: Synthesizing Visuals & Audio...';
      statusBadge.className = 'badge';
    }
  } else if (stage === 'wasm_compilation') {
    nodes.story?.classList.add('completed');
    nodes.director?.classList.add('completed');
    nodes.ibm?.classList.add('completed');
    nodes.assets?.classList.add('completed');
    nodes.wasm?.classList.add('active');
    if (statusBadge) {
      statusBadge.textContent = 'Step 5/5: Rust WASM Timeline Linking...';
      statusBadge.className = 'badge badge-rust';
    }
  } else if (stage === 'ready') {
    Object.values(nodes).forEach(n => n?.classList.add('completed'));
    if (statusBadge) {
      statusBadge.textContent = 'Status: Cinema Ready 🎬';
      statusBadge.className = 'badge badge-cloudrun';
    }
  }
}

export function appendLogEntry(log: AgentStepLog) {
  const terminal = document.getElementById('agentTerminal');
  if (!terminal) return;

  const time = new Date(log.timestamp).toLocaleTimeString();
  const agentClass = 
    log.badgeType === 'google' ? 'log-agent-google' :
    log.badgeType === 'ibm' ? 'log-agent-ibm' :
    log.badgeType === 'rust' ? 'log-agent-rust' : 'log-agent-system';

  const entry = document.createElement('div');
  entry.className = 'log-entry';
  entry.innerHTML = `
    <span class="log-time">[${time}]</span>
    <span class="log-agent ${agentClass}">[${log.agentName.toUpperCase()}]</span>
    <span class="log-msg">${log.action}</span>
  `;

  terminal.appendChild(entry);
  terminal.scrollTop = terminal.scrollHeight;
}

export function renderPipelineReport(report: PipelineReport) {
  const existing = document.getElementById('pipeline-report-banner');
  if (existing) existing.remove();

  const banner = document.createElement('div');
  banner.id = 'pipeline-report-banner';

  const rows = report.agents.map(agent => {
    const isLive = agent.mode === 'live';
    const dot = isLive
      ? `<span style="color:#22c55e;font-size:15px;line-height:1">●</span>`
      : `<span style="color:#f59e0b;font-size:15px;line-height:1">●</span>`;
    const badge = isLive
      ? `<span style="background:#14532d;color:#86efac;font-size:10px;padding:1px 6px;border-radius:3px;font-weight:600;letter-spacing:.5px">LIVE</span>`
      : `<span style="background:#451a03;color:#fcd34d;font-size:10px;padding:1px 6px;border-radius:3px;font-weight:600;letter-spacing:.5px">HEURISTIC</span>`;
    return `
      <div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid #1f2937">
        ${dot}
        <span style="flex:1;font-size:12px;color:#e5e7eb">${agent.name}</span>
        ${badge}
        <span style="font-size:11px;color:#6b7280;font-family:monospace">${agent.detail}</span>
      </div>`;
  }).join('');

  const headerColor = report.all_live ? '#22c55e' : '#f59e0b';
  const headerText = report.all_live
    ? '✅ All agents ran live — full AI pipeline active'
    : '⚠️ Some agents used heuristic fallbacks — set API keys to enable live models';

  banner.style.cssText = [
    'margin-top:12px', 'border:1px solid #374151', 'border-radius:6px',
    'overflow:hidden', 'font-family:system-ui,sans-serif',
  ].join(';');

  banner.innerHTML = `
    <div style="background:#111827;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px">
      <span style="font-size:12px;font-weight:600;color:${headerColor}">${headerText}</span>
      <button id="pipeline-report-toggle"
        style="background:none;border:none;color:#6b7280;font-size:18px;cursor:pointer;line-height:1;padding:0"
        aria-label="Collapse">▾</button>
    </div>
    <div id="pipeline-report-rows" style="background:#0d1117;padding:4px 12px 8px">
      ${rows}
    </div>
  `;

  const pipelineContainer = document.querySelector('.pipeline-container');
  if (pipelineContainer) {
    pipelineContainer.appendChild(banner);
  }

  // Collapse / expand toggle
  document.getElementById('pipeline-report-toggle')?.addEventListener('click', (e) => {
    const rowsEl = document.getElementById('pipeline-report-rows');
    const btn = e.currentTarget as HTMLButtonElement;
    if (rowsEl) {
      const collapsed = rowsEl.style.display === 'none';
      rowsEl.style.display = collapsed ? 'block' : 'none';
      btn.textContent = collapsed ? '▾' : '▸';
    }
  });
}
