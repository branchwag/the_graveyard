import { TrailerManifest, ActiveFrameInfo } from '../types/manifest.js';
import { wasmBridge } from '../services/wasmLoader.js';
import { soundEngine } from '../services/soundSynth.js';

export class CinemaPlayerController {
  private manifest: TrailerManifest | null = null;
  private isPlaying = false;
  private currentTime = 0;
  private totalDuration = 0;
  private lastFrameTime = 0;
  private animationFrameId: number | null = null;

  // Cached image elements for fast GPU canvas rendering
  private imageCache: Map<string, HTMLImageElement> = new Map();

  // Elements
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private progressFill: HTMLElement | null = null;
  private timecodeEl: HTMLElement | null = null;
  private subtitleEl: HTMLElement | null = null;
  private playPauseBtn: HTMLElement | null = null;
  private actPillEl: HTMLElement | null = null;

  private lastTriggeredShot = -1;
  private lastVoShot = -1;

  public initialize(canvasEl: HTMLCanvasElement) {
    this.canvas = canvasEl;
    this.ctx = this.canvas.getContext('2d');
    this.setupEventListeners();
  }

  public setManifest(manifest: TrailerManifest) {
    this.manifest = manifest;
    let duration = 0;
    try {
      duration = wasmBridge.loadManifest(manifest);
    } catch (e) {
      console.warn('WASM loadManifest caught, computing JS duration fallback:', e);
    }
    if (!duration || duration <= 0) {
      duration = manifest.shots.reduce((sum, s) => sum + (s.duration_seconds || 4.0), 0);
    }
    this.totalDuration = duration;
    this.currentTime = 0;
    this.lastTriggeredShot = -1;
    this.lastVoShot = -1;

    // Preload images into cache
    for (const shot of manifest.shots) {
      if (shot.image_url) {
        const img = new Image();
        img.onload = () => {
          this.renderFrame(this.currentTime);
        };
        img.src = shot.image_url;
        this.imageCache.set(shot.image_url, img);
      }
    }

    this.updateTimelineMarkers();
    this.updateShotCarousel();
    this.renderFrame(0);

    // Hide the pre-generation placeholder once a manifest is ready.
    const placeholder = document.getElementById('cinemaPlaceholder');
    if (placeholder) placeholder.style.display = 'none';
  }

  private setupEventListeners() {
    this.progressFill = document.getElementById('timelineProgress');
    this.timecodeEl = document.getElementById('hudTimecode');
    this.subtitleEl = document.getElementById('subtitleOverlay');
    this.playPauseBtn = document.getElementById('btnPlayPause');
    this.actPillEl = document.getElementById('hudActPill');

    const track = document.getElementById('timelineTrack');
    if (track) {
      track.addEventListener('click', (e) => {
        const rect = track.getBoundingClientRect();
        const ratio = (e.clientX - rect.left) / rect.width;
        this.seek(ratio * this.totalDuration);
      });
    }

    if (this.playPauseBtn) {
      this.playPauseBtn.addEventListener('click', () => {
        this.togglePlay();
      });
    }

    if (this.canvas) {
      this.canvas.style.cursor = 'pointer';
      this.canvas.addEventListener('click', () => {
        this.togglePlay();
      });
    }

    window.addEventListener('keydown', (e) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'textarea' || activeTag === 'input' || activeTag === 'select') return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        this.seek(Math.max(0, this.currentTime - 3));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        this.seek(Math.min(this.totalDuration, this.currentTime + 3));
      }
    });

    const btnRewind = document.getElementById('btnRewind');
    if (btnRewind) {
      btnRewind.addEventListener('click', () => this.seek(Math.max(0, this.currentTime - 3)));
    }

    const btnForward = document.getElementById('btnForward');
    if (btnForward) {
      btnForward.addEventListener('click', () => this.seek(Math.min(this.totalDuration, this.currentTime + 3)));
    }

    const btnFullscreen = document.getElementById('btnFullscreen');
    if (btnFullscreen) {
      btnFullscreen.addEventListener('click', () => this.toggleFullscreen());
    }

    const btnExportVideo = document.getElementById('btnExportVideo');
    if (btnExportVideo) {
      btnExportVideo.addEventListener('click', () => this.exportVideo());
    }

    // Master Volume Slider & Mute
    const volSlider = document.getElementById('masterVolSlider') as HTMLInputElement;
    const volLabel = document.getElementById('volPercentLabel');
    const btnMute = document.getElementById('btnMute');

    if (volSlider) {
      volSlider.addEventListener('input', (e) => {
        const val = Number((e.target as HTMLInputElement).value);
        soundEngine.setMasterVolume(val);
        if (volLabel) volLabel.textContent = `${Math.round(val * 100)}%`;
        if (btnMute) btnMute.textContent = val === 0 || soundEngine.isMuted ? '🔇' : '🔊';
      });
    }

    if (btnMute) {
      btnMute.addEventListener('click', () => {
        const isMuted = soundEngine.toggleMute();
        btnMute.textContent = isMuted ? '🔇' : '🔊';
        if (volLabel) volLabel.textContent = isMuted ? '0%' : `${Math.round(soundEngine.masterVolume * 100)}%`;
      });
    }

  }

  public togglePlay() {
    if (this.isPlaying) {
      this.pause();
    } else {
      this.play();
    }
  }

  public play() {
    if (!this.manifest || !this.manifest.shots || this.manifest.shots.length === 0) return;
    if (this.totalDuration <= 0) {
      this.totalDuration = this.manifest.shots.reduce((acc, s) => acc + (s.duration_seconds || 4.0), 0);
    }
    soundEngine.init();
    soundEngine.resume();
    soundEngine.startAmbientBed(this.manifest.genre);

    if (this.currentTime >= this.totalDuration) {
      this.currentTime = 0;
      this.lastTriggeredShot = -1;
      this.lastVoShot = -1;
    }

    this.isPlaying = true;
    this.lastFrameTime = performance.now();
    if (this.playPauseBtn) {
      this.playPauseBtn.innerHTML = '⏸';
    }

    this.loop();
  }

  public pause() {
    this.isPlaying = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    soundEngine.stopAll();
    if (this.playPauseBtn) {
      this.playPauseBtn.innerHTML = '▶';
    }
  }

  public seek(timeSeconds: number) {
    this.currentTime = Math.max(0, Math.min(this.totalDuration, timeSeconds));
    this.renderFrame(this.currentTime);
  }

  public jumpToShot(shotIndex: number) {
    if (!this.manifest || !this.manifest.shots[shotIndex]) return;
    let time = 0;
    for (let i = 0; i < shotIndex; i++) {
      time += this.manifest.shots[i].duration_seconds;
    }
    this.seek(time);
  }

  private loop() {
    if (!this.isPlaying) return;

    const now = performance.now();
    const delta = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;

    this.currentTime += delta;

    if (this.currentTime >= this.totalDuration) {
      this.currentTime = this.totalDuration;
      this.renderFrame(this.currentTime);
      this.pause();
      return;
    }

    this.renderFrame(this.currentTime);
    this.animationFrameId = requestAnimationFrame(() => this.loop());
  }

  public renderFrame(time: number) {
    let frame: ActiveFrameInfo | null = wasmBridge.computeFrame(time);
    if (!frame && this.manifest && this.manifest.shots.length > 0) {
      frame = this.computeJsFrameFallback(time);
    }
    if (!frame || !this.ctx || !this.canvas) return;

    // 1. Audio and SFX triggers from Rust WASM calculations
    if (this.isPlaying) {
      soundEngine.updateStemLevels(
        frame.audio_mix.music_gain,
        frame.audio_mix.ambience_gain,
        frame.audio_mix.sfx_gain,
        frame.audio_mix.voiceover_gain
      );

      // Trigger Braam on shot transition onset
      if (frame.active_shot_index !== this.lastTriggeredShot) {
        this.lastTriggeredShot = frame.active_shot_index;
        if (frame.active_shot_index > 0) {
          soundEngine.triggerBraam(frame.active_act.toLowerCase().includes('climax') ? 1.0 : 0.7);
        }
      }

      // Trigger Voiceover speech if entering VO segment
      if (frame.active_subtitle && this.lastVoShot !== frame.active_shot_index) {
        this.lastVoShot = frame.active_shot_index;
        soundEngine.speakVoiceover(frame.active_subtitle, frame.active_voiceover_audio);
      }
    }

    // 2. Render Cinema Canvas with Ken Burns 2.5D Camera
    const width = this.canvas.width;
    const height = this.canvas.height;
    this.ctx.clearRect(0, 0, width, height);

    const img = this.imageCache.get(frame.current_image_url);
    if (img && img.complete) {
      this.ctx.save();

      // Apply Color Grading Filter
      this.ctx.filter = this.getColorGradeFilter(frame.color_grade);

      // Apply Rust WASM Camera Transforms (Scale, Pan, Rotation)
      this.ctx.translate(width / 2, height / 2);
      this.ctx.scale(frame.camera_transform.scale, frame.camera_transform.scale);
      this.ctx.rotate((frame.camera_transform.rotation * Math.PI) / 180);
      this.ctx.translate(
        (frame.camera_transform.translate_x / 100) * width,
        (frame.camera_transform.translate_y / 100) * height
      );

      this.ctx.drawImage(img, -width / 2, -height / 2, width, height);
      this.ctx.restore();

      // Vignette effect from WASM camera math
      if (frame.camera_transform.vignette_intensity > 0) {
        this.renderVignette(width, height, frame.camera_transform.vignette_intensity);
      }

      // Transition handling (e.g. FadeToBlack or CrossFade)
      if (frame.is_transitioning) {
        if (frame.transition_type === 'FadeToBlack') {
          const blackAlpha = 1.0 - frame.transition_progress;
          this.ctx.fillStyle = `rgba(0, 0, 0, ${blackAlpha})`;
          this.ctx.fillRect(0, 0, width, height);
        }
      }
    } else {
      // Fallback dark gradient canvas
      this.ctx.fillStyle = '#05070a';
      this.ctx.fillRect(0, 0, width, height);
    }

    // 3. Update DOM UI (Scrubber, Timecode, Subtitles, HUD)
    if (this.progressFill && this.totalDuration > 0) {
      this.progressFill.style.width = `${(time / this.totalDuration) * 100}%`;
    }

    if (this.timecodeEl) {
      this.timecodeEl.textContent = frame.timecode_str;
    }

    const timeCurrentLabel = document.getElementById('timeCurrentLabel');
    if (timeCurrentLabel) {
      timeCurrentLabel.textContent = frame.timecode_str;
    }

    if (this.actPillEl) {
      this.actPillEl.textContent = `ACT: ${frame.active_act.toUpperCase()} // SHOT ${frame.active_shot_index + 1}/${frame.total_shots}`;
    }

    if (this.subtitleEl) {
      if (frame.active_subtitle) {
        this.subtitleEl.style.display = 'block';
        this.subtitleEl.innerHTML = `<span class="subtitle-text">${frame.active_subtitle}</span>`;
      } else {
        this.subtitleEl.style.display = 'none';
      }
    }

    // Update active state on shot carousel
    this.updateActiveShotThumb(frame.active_shot_index);
  }

  private computeJsFrameFallback(time: number): ActiveFrameInfo {
    const shots = this.manifest!.shots;
    let cumulative = 0;
    let activeIdx = 0;
    let shotStartTime = 0;

    for (let i = 0; i < shots.length; i++) {
      const dur = shots[i].duration_seconds || 4.0;
      if (time >= cumulative && time < cumulative + dur) {
        activeIdx = i;
        shotStartTime = cumulative;
        break;
      }
      if (i === shots.length - 1 && time >= cumulative) {
        activeIdx = i;
        shotStartTime = cumulative;
      }
      cumulative += dur;
    }

    const shot = shots[activeIdx] || shots[0];
    const shotDur = shot.duration_seconds || 4.0;
    const timeInShot = Math.max(0, time - shotStartTime);
    const progress = Math.min(1, Math.max(0, timeInShot / shotDur));

    const scale = 1.0 + (0.15 * progress);
    const transX = shot.camera_movement === 'PanLeftToRight' ? -3 + (6 * progress) : shot.camera_movement === 'PanRightToLeft' ? 3 - (6 * progress) : 0;
    const rot = shot.camera_movement === 'DutchAngleDrift' ? -1.5 + (3 * progress) : 0;

    const isVoActive = !!shot.voiceover_text && timeInShot >= (shot.voiceover_start_offset || 0) && timeInShot <= ((shot.voiceover_start_offset || 0) + (shot.voiceover_duration || 3));

    const totalSecs = Math.floor(time);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    const millis = Math.floor((time - totalSecs) * 100);
    const timecodeStr = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${millis.toString().padStart(2, '0')}`;

    return {
      current_time: time,
      total_duration: this.totalDuration,
      active_shot_index: activeIdx,
      total_shots: shots.length,
      shot_progress: progress,
      is_transitioning: timeInShot < 1.0,
      transition_type: shot.transition_in || 'CrossFade',
      transition_progress: Math.min(1, timeInShot / 1.0),
      current_image_url: shot.image_url || '',
      camera_transform: {
        scale,
        translate_x: transX,
        translate_y: 0,
        rotation: rot,
        vignette_intensity: 0.4,
        chromatic_aberration: 0.2
      },
      audio_mix: {
        voiceover_gain: isVoActive ? 0.95 : 0.0,
        music_gain: isVoActive ? 0.4 : 0.8,
        ambience_gain: isVoActive ? 0.4 : 0.7,
        sfx_gain: 0.85,
        lowpass_cutoff: 20000,
        should_trigger_braam: progress < 0.05,
        should_trigger_whoosh: progress > 0.95
      },
      active_subtitle: isVoActive ? shot.subtitle_text || shot.voiceover_text : undefined,
      active_voiceover_audio: isVoActive ? shot.voiceover_audio_url : undefined,
      active_act: shot.act || 'Act',
      color_grade: shot.color_grade || 'teal-orange',
      timecode_str: timecodeStr
    };
  }

  private getColorGradeFilter(grade: string): string {
    switch (grade) {
      case 'teal-orange':
        return 'contrast(1.15) saturate(1.2) hue-rotate(-5deg)';
      case 'noir-monochrome':
        return 'grayscale(1) contrast(1.3) brightness(0.9)';
      case 'neon-cyberpunk':
        return 'contrast(1.25) saturate(1.5) hue-rotate(20deg)';
      case 'warm-golden':
        return 'sepia(0.3) saturate(1.3) contrast(1.1)';
      case 'cold-dystopian':
        return 'saturate(0.7) contrast(1.2) hue-rotate(185deg)';
      default:
        return 'none';
    }
  }

  private renderVignette(width: number, height: number, intensity: number) {
    if (!this.ctx) return;
    const gradient = this.ctx.createRadialGradient(
      width / 2, height / 2, width * 0.35,
      width / 2, height / 2, width * 0.7
    );
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, intensity)})`);
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, width, height);
  }

  private updateTimelineMarkers() {
    const markersContainer = document.getElementById('shotMarkers');
    if (!markersContainer || !this.manifest || this.totalDuration <= 0) return;

    markersContainer.innerHTML = '';
    for (const shot of this.manifest.shots) {
      const marker = document.createElement('div');
      marker.className = 'shot-marker';
      marker.style.width = `${(shot.duration_seconds / this.totalDuration) * 100}%`;
      markersContainer.appendChild(marker);
    }

    const timeTotalLabel = document.getElementById('timeTotalLabel');
    if (timeTotalLabel) {
      const mins = Math.floor(this.totalDuration / 60);
      const secs = Math.floor(this.totalDuration % 60);
      timeTotalLabel.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.00`;
    }
  }

  private updateShotCarousel() {
    const carousel = document.getElementById('shotCarousel');
    if (!carousel || !this.manifest) return;

    carousel.innerHTML = this.manifest.shots
      .map(
        (shot, idx) => `
        <div class="shot-card-thumb ${idx === 0 ? 'active' : ''}" data-shot-index="${idx}">
          <span class="shot-thumb-act">${shot.act}</span>
          <span class="shot-thumb-title">#${idx + 1} ${shot.title}</span>
          <span class="shot-thumb-time">${shot.duration_seconds.toFixed(1)}s • ${shot.camera_movement}</span>
        </div>
      `
      )
      .join('');

    carousel.querySelectorAll('.shot-card-thumb').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = Number(card.getAttribute('data-shot-index'));
        this.jumpToShot(idx);
      });
    });
  }

  private updateActiveShotThumb(activeIdx: number) {
    const cards = document.querySelectorAll('.shot-card-thumb');
    cards.forEach((card, idx) => {
      if (idx === activeIdx) {
        card.classList.add('active');
      } else {
        card.classList.remove('active');
      }
    });
  }

  public async exportVideo() {
    if (!this.manifest || !this.canvas) return;
    const btn = document.getElementById('btnExportVideo');
    if (btn) {
      btn.innerHTML = '⏺ Recording &amp; Rendering...';
      btn.setAttribute('disabled', 'true');
    }

    try {
      soundEngine.init();
      soundEngine.resume();

      const canvasStream = (this.canvas as any).captureStream ? (this.canvas as any).captureStream(30) : null;
      if (!canvasStream) {
        throw new Error('Canvas captureStream not supported in this environment');
      }

      const audioCtx = soundEngine.getAudioContext();
      const masterGain = soundEngine.getMasterGain();

      if (audioCtx && masterGain) {
        const dest = audioCtx.createMediaStreamDestination();
        masterGain.connect(dest);
        const audioTrack = dest.stream.getAudioTracks()[0];
        if (audioTrack) {
          canvasStream.addTrack(audioTrack);
        }
      }

      const mimeType = typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

      const recorder = new MediaRecorder(canvasStream, { mimeType });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const filename = `${(this.manifest?.project_title || 'trailer').toLowerCase().replace(/\s+/g, '_')}_trailer.webm`;
        a.download = filename;
        a.click();

        if (btn) {
          btn.innerHTML = '✅ Downloaded!';
          setTimeout(() => {
            btn.innerHTML = '🎥 Export Video (.webm)';
            btn.removeAttribute('disabled');
          }, 3000);
        }
      };

      recorder.start();
      this.seek(0);
      this.play();

      const checkEndInterval = setInterval(() => {
        if (!this.isPlaying || this.currentTime >= this.totalDuration) {
          clearInterval(checkEndInterval);
          setTimeout(() => {
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
          }, 300);
        }
      }, 200);
    } catch (err: any) {
      console.error('Video export error:', err);
      alert('Video export note: ' + err.message);
      if (btn) {
        btn.innerHTML = '🎥 Export Video (.webm)';
        btn.removeAttribute('disabled');
      }
    }
  }

  private toggleFullscreen() {
    const screen = document.getElementById('cinemaScreenWrapper');
    if (!screen) return;
    if (!document.fullscreenElement) {
      screen.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }
}

export function renderCinemaPlayer(): string {
  return `
    <div class="screening-room">
      <div class="screening-header">
        <div class="project-badge-group">
          <span class="movie-title" id="screenMovieTitle">No trailer generated yet.</span>
          <span class="movie-genre-badge" id="screenGenreBadge">Gothic Horror / Sci-Fi</span>
          <span class="movie-mpaa-badge" id="screenMpaaBadge">PG-13</span>
        </div>
        <div style="font-size: 12px; color: var(--text-muted); font-family: var(--font-mono);">
          🦀 RUST WASM RENDERER: 24.000 FPS
        </div>
      </div>

      <div class="cinema-screen-wrapper" id="cinemaScreenWrapper">
        <div class="letterbox-bar letterbox-top"></div>
        <div class="letterbox-bar letterbox-bottom"></div>

        <div class="screen-hud">
          <div class="hud-pill" id="hudActPill">
            ACT: TEASER // SHOT 1/6
          </div>
          <div class="hud-pill">
            <span class="rec-dot"></span>
            <span id="hudTimecode">00:00.00</span>
          </div>
        </div>

        <canvas id="cinemaCanvas" class="cinema-canvas" width="1280" height="720"></canvas>

        <!-- Shown before the first pipeline run; hidden once a manifest is loaded -->
        <div id="cinemaPlaceholder" style="
          position:absolute;inset:0;display:flex;flex-direction:column;
          align-items:center;justify-content:center;gap:16px;
          background:linear-gradient(135deg,#05070a 0%,#0d1520 60%,#091219 100%);
          color:#4a5568;font-family:system-ui,sans-serif;pointer-events:none;
        ">
          <div style="font-size:48px;opacity:0.3">🎬</div>
          <div style="font-size:15px;font-weight:600;color:#2d3748;letter-spacing:2px;text-transform:uppercase">No Trailer Generated</div>
          <div style="font-size:12px;color:#2d3748;max-width:280px;text-align:center;line-height:1.6">
            Paste a screenplay or novel excerpt on the left,<br>then click <strong style="color:#3a4a5a">Run Autonomous Trailer Pipeline</strong>.
          </div>
        </div>

        <div class="film-grain-overlay"></div>

        <div class="subtitle-overlay" id="subtitleOverlay" style="display: none;">
          <span class="subtitle-text"></span>
        </div>
      </div>

      <div class="player-controls">
        <div class="timeline-scrubber-container">
          <div class="timeline-track" id="timelineTrack">
            <div class="shot-markers" id="shotMarkers"></div>
            <div class="timeline-progress" id="timelineProgress"></div>
          </div>
          <div class="timeline-labels">
            <span id="timeCurrentLabel">00:00.00</span>
            <span id="timeTotalLabel">00:26.00</span>
          </div>
        </div>

        <div class="control-buttons-row">
          <div class="playback-controls">
            <button class="btn-control-icon" id="btnRewind" title="Rewind 3s">⏪</button>
            <button class="btn-play-pause" id="btnPlayPause" title="Play / Pause">▶</button>
            <button class="btn-control-icon" id="btnForward" title="Forward 3s">⏩</button>

            <!-- Master Volume Control -->
            <div class="volume-control-group">
              <button class="btn-mute" id="btnMute" title="Mute / Unmute">🔊</button>
              <input type="range" id="masterVolSlider" class="master-vol-slider" min="0" max="1" step="0.05" value="0.9" title="Master Volume" />
              <span class="vol-percent-label" id="volPercentLabel">90%</span>
            </div>
          </div>

          <!-- Narrator voice info (fixed server-side via Google Cloud TTS Chirp3-HD) -->
          <div class="voice-selector-group">
            <label style="font-size: 11px; color: var(--text-muted); font-weight: 600; text-transform: uppercase;">Narrator Voice:</label>
            <span style="font-size: 12px; color: var(--text-secondary); font-family: var(--font-mono);">🎙️ Gemini 2.5 Flash TTS (Charon)</span>
          </div>

          <div style="display: flex; gap: 8px;">
            <button class="btn-secondary" id="btnExportVideo" title="Record and download standalone .webm video file">
              <span>🎥</span> Export Video (.webm)
            </button>
            <button class="btn-secondary" id="btnFullscreen">
              <span>⛶</span> Fullscreen
            </button>
          </div>
        </div>

        <div class="shot-carousel" id="shotCarousel"></div>
      </div>
    </div>
  `;
}
