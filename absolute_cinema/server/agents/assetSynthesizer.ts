import { TrailerManifest, ShotManifest } from '../../src/types/manifest.js';

export async function synthesizeTrailerAssets(
  manifest: TrailerManifest
): Promise<TrailerManifest> {
  const updatedShots: ShotManifest[] = [];
  let anyAudioSynthesized = false;
  const shotsNeedingAudio = manifest.shots.filter(s => s.voiceover_text && !s.voiceover_audio_url);

  let anyImageSynthesized = false;
  const shotsNeedingImage = manifest.shots.filter(s => !s.image_url);

  for (const shot of manifest.shots) {
    let imageUrl = shot.image_url;
    if (!imageUrl) {
      imageUrl = await synthesizeGeminiImage(shot, manifest.genre, manifest.project_title);
      if (imageUrl) anyImageSynthesized = true;
    }
    if (!imageUrl) {
      imageUrl = generateCinematicArtboard(shot, manifest.genre, manifest.project_title);
    }

    let voiceoverAudioUrl = shot.voiceover_audio_url;

    if (!voiceoverAudioUrl && shot.voiceover_text) {
      voiceoverAudioUrl = await synthesizeGeminiVoiceover(shot.voiceover_text);
      if (voiceoverAudioUrl) anyAudioSynthesized = true;
    } else if (voiceoverAudioUrl) {
      anyAudioSynthesized = true;
    }

    updatedShots.push({
      ...shot,
      image_url: imageUrl,
      voiceover_audio_url: voiceoverAudioUrl,
    });
  }

  // Signal to the client that voiceover/imagery could not be synthesized so it can
  // show an actionable warning instead of silently degrading.
  const voiceover_synthesis_failed = shotsNeedingAudio.length > 0 && !anyAudioSynthesized;
  const image_synthesis_failed = shotsNeedingImage.length > 0 && !anyImageSynthesized;

  return {
    ...manifest,
    shots: updatedShots,
    voiceover_synthesis_failed,
    voiceover_synthesis_failure_reason: voiceover_synthesis_failed ? lastTtsFailureReason : undefined,
    image_synthesis_failed,
    image_synthesis_failure_reason: image_synthesis_failed ? lastImageFailureReason : undefined,
  };
}

// The Gemini generateContent audio endpoint is the only TTS path a plain AI-Studio
// GEMINI_API_KEY can authenticate to — classic Cloud Text-to-Speech rejects API keys
// outright ("Expected OAuth2 access token...") and needs a service account + a
// billing-enabled GCP project, which this key doesn't have.
//
// Its free-tier quota is small and, once exhausted, does not come back within the
// same run — so instead of retrying every shot for minutes, we retry briefly only
// when the API reports a short cooldown, and otherwise trip a circuit breaker that
// skips voiceover for the rest of this cooldown window instead of blocking on calls
// that are guaranteed to fail.
const TTS_MAX_ATTEMPTS = 3;
const TTS_MAX_SHORT_RETRY_MS = 20_000; // only actually wait for retries the API says are this short
const TTS_QUOTA_COOLDOWN_MS = 10 * 60 * 1000; // skip TTS entirely for 10 min after exhaustion
let quotaCooldownUntil = 0;

// Tracks *why* the most recent synthesis attempt failed, so the client can show an
// accurate reason instead of always assuming a missing API key.
let lastTtsFailureReason: string | undefined;

async function synthesizeGeminiVoiceover(text: string): Promise<string | undefined> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    lastTtsFailureReason = 'No GEMINI_API_KEY or GOOGLE_API_KEY configured on the server.';
    return undefined;
  }

  if (Date.now() < quotaCooldownUntil) {
    const secondsLeft = Math.ceil((quotaCooldownUntil - Date.now()) / 1000);
    console.warn(`[AssetSynthesizer] Skipping TTS — quota cooldown active for ${secondsLeft}s more.`);
    lastTtsFailureReason = `Google TTS free-tier quota was exhausted earlier in this session — retrying automatically in ${secondsLeft}s.`;
    return undefined;
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } },
    },
  });

  for (let attempt = 1; attempt <= TTS_MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

      if (res.ok) {
        const data = (await res.json()) as any;
        const audioContent = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        const mimeType = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.mimeType || 'audio/wav';
        if (audioContent) {
          console.log('[AssetSynthesizer] TTS shot synthesized.');
          lastTtsFailureReason = undefined;
          return `data:${mimeType};base64,${audioContent}`;
        }
        console.warn('[AssetSynthesizer] TTS ok but no audioContent in response.');
        lastTtsFailureReason = 'Google TTS returned no audio content unexpectedly.';
        return undefined;
      }

      const errBody = (await res.json().catch(() => ({}))) as any;
      const msg: string = errBody?.error?.message || `HTTP ${res.status}`;

      if (res.status === 429) {
        const retryMatch = msg.match(/retry in ([\d.]+)s/);
        const retryMs = retryMatch ? Math.ceil(parseFloat(retryMatch[1]) * 1000) + 2000 : null;

        if (retryMs !== null && retryMs <= TTS_MAX_SHORT_RETRY_MS && attempt < TTS_MAX_ATTEMPTS) {
          console.warn(`[AssetSynthesizer] TTS 429 (attempt ${attempt}/${TTS_MAX_ATTEMPTS}) — waiting ${Math.round(retryMs / 1000)}s: ${msg}`);
          await new Promise(r => setTimeout(r, retryMs));
          continue;
        }

        // No short retry hint, or we've used up our short retries — the quota isn't
        // coming back soon. Trip the breaker instead of blocking every remaining shot.
        quotaCooldownUntil = Date.now() + TTS_QUOTA_COOLDOWN_MS;
        console.warn(`[AssetSynthesizer] TTS quota exhausted — skipping voiceover for ${TTS_QUOTA_COOLDOWN_MS / 60000} min: ${msg}`);
        lastTtsFailureReason = 'Google TTS free-tier quota exhausted for this session.';
        return undefined;
      }

      // Any other HTTP error — not recoverable.
      console.warn('[AssetSynthesizer] Gemini TTS error:', msg);
      lastTtsFailureReason = `Google TTS error: ${msg}`;
      return undefined;

    } catch (err) {
      console.warn('[AssetSynthesizer] Gemini TTS call failed:', err);
      lastTtsFailureReason = 'Google TTS request failed (network error).';
      return undefined;
    }
  }

  return undefined;
}

// Real per-shot cinematic stills via Gemini's native image-generation model, using the
// same GEMINI_API_KEY/GOOGLE_API_KEY and generateContent endpoint as the TTS call above —
// this is a Google-provided model actually invoked at runtime (not a design-time asset),
// which is what the hackathon's Google Cloud AI tooling requirement calls for. If the key
// is missing, quota is exhausted, or the call fails, we fall back to the procedural SVG
// artboard below rather than blocking the pipeline.
const IMAGE_MAX_ATTEMPTS = 2;
const IMAGE_MAX_SHORT_RETRY_MS = 15_000;
const IMAGE_QUOTA_COOLDOWN_MS = 10 * 60 * 1000;
let imageQuotaCooldownUntil = 0;
let lastImageFailureReason: string | undefined;

async function synthesizeGeminiImage(
  shot: ShotManifest,
  genre: string,
  projectTitle: string
): Promise<string | undefined> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    lastImageFailureReason = 'No GEMINI_API_KEY or GOOGLE_API_KEY configured on the server.';
    return undefined;
  }

  if (Date.now() < imageQuotaCooldownUntil) {
    const secondsLeft = Math.ceil((imageQuotaCooldownUntil - Date.now()) / 1000);
    console.warn(`[AssetSynthesizer] Skipping image synthesis — quota cooldown active for ${secondsLeft}s more.`);
    lastImageFailureReason = `Gemini image generation quota was exhausted earlier in this session — retrying automatically in ${secondsLeft}s.`;
    return undefined;
  }

  const prompt = `${shot.visual_prompt}

Cinematic movie trailer still frame for a ${genre} film titled "${projectTitle}". Act: ${shot.act}. Mood: ${shot.mood}. ${shot.lighting_notes ? `Lighting: ${shot.lighting_notes}.` : ''} Color grade: ${shot.color_grade}. Widescreen 2.39:1 anamorphic aspect ratio, photorealistic film still, high production value, no text, no watermark, no subtitles, no logos.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`;
  const body = JSON.stringify({
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ['IMAGE'] },
  });

  for (let attempt = 1; attempt <= IMAGE_MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

      if (res.ok) {
        const data = (await res.json()) as any;
        const parts = data?.candidates?.[0]?.content?.parts || [];
        const imagePart = parts.find((p: any) => p?.inlineData?.data);
        if (imagePart) {
          const mimeType = imagePart.inlineData.mimeType || 'image/png';
          console.log(`[AssetSynthesizer] Image synthesized for shot "${shot.id}".`);
          lastImageFailureReason = undefined;
          return `data:${mimeType};base64,${imagePart.inlineData.data}`;
        }
        console.warn('[AssetSynthesizer] Image gen ok but no inline image data in response.');
        lastImageFailureReason = 'Gemini image generation returned no image data unexpectedly.';
        return undefined;
      }

      const errBody = (await res.json().catch(() => ({}))) as any;
      const msg: string = errBody?.error?.message || `HTTP ${res.status}`;

      if (res.status === 429) {
        const retryMatch = msg.match(/retry in ([\d.]+)s/);
        const retryMs = retryMatch ? Math.ceil(parseFloat(retryMatch[1]) * 1000) + 2000 : null;

        if (retryMs !== null && retryMs <= IMAGE_MAX_SHORT_RETRY_MS && attempt < IMAGE_MAX_ATTEMPTS) {
          console.warn(`[AssetSynthesizer] Image gen 429 (attempt ${attempt}/${IMAGE_MAX_ATTEMPTS}) — waiting ${Math.round(retryMs / 1000)}s: ${msg}`);
          await new Promise(r => setTimeout(r, retryMs));
          continue;
        }

        imageQuotaCooldownUntil = Date.now() + IMAGE_QUOTA_COOLDOWN_MS;
        console.warn(`[AssetSynthesizer] Image gen quota exhausted — skipping image synthesis for ${IMAGE_QUOTA_COOLDOWN_MS / 60000} min: ${msg}`);
        lastImageFailureReason = 'Gemini image generation quota exhausted for this session.';
        return undefined;
      }

      console.warn('[AssetSynthesizer] Gemini image gen error:', msg);
      lastImageFailureReason = `Gemini image generation error: ${msg}`;
      return undefined;

    } catch (err) {
      console.warn('[AssetSynthesizer] Gemini image gen call failed:', err);
      lastImageFailureReason = 'Gemini image generation request failed (network error).';
      return undefined;
    }
  }

  return undefined;
}

/**
 * Fallback visual: a procedurally generated SVG/DataURL cinematic artboard with dramatic
 * lighting, film grain, anamorphic widescreen bars, and atmospheric gradients. Used only
 * when synthesizeGeminiImage() above could not produce a real generated still (no API key,
 * quota exhausted, or an unrecoverable error).
 */
function generateCinematicArtboard(shot: ShotManifest, genre: string, projectTitle: string): string {
  const colorMap: Record<string, { primary: string; secondary: string; accent: string; glow: string }> = {
    'teal-orange': { primary: '#09151e', secondary: '#162e3d', accent: '#ff7700', glow: '#00d2ff' },
    'noir-monochrome': { primary: '#0a0a0a', secondary: '#1c1c1c', accent: '#e0e0e0', glow: '#888888' },
    'neon-cyberpunk': { primary: '#0d0221', secondary: '#190a36', accent: '#ff007f', glow: '#00f0ff' },
    'warm-golden': { primary: '#1a1005', secondary: '#33200a', accent: '#ffd700', glow: '#ff9900' },
    'cold-dystopian': { primary: '#0b1319', secondary: '#14222d', accent: '#70a5c4', glow: '#a8d8ea' },
  };

  const scheme = colorMap[shot.color_grade] || colorMap['teal-orange'];
  const titleText = escapeXml(shot.title.toUpperCase());
  const actText = escapeXml(shot.act.toUpperCase());
  const moodText = escapeXml(shot.mood);
  const promptExcerpt = escapeXml(shot.visual_prompt.slice(0, 110) + '...');

  // Build SVG artboard with cinematic widescreen lighting, lens flare, film metadata, and bokeh particles
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
  <defs>
    <linearGradient id="bgGrad_${shot.id}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${scheme.primary}" />
      <stop offset="50%" stop-color="${scheme.secondary}" />
      <stop offset="100%" stop-color="#020408" />
    </linearGradient>
    <radialGradient id="lensGlow_${shot.id}" cx="50%" cy="40%" r="60%">
      <stop offset="0%" stop-color="${scheme.glow}" stop-opacity="0.35" />
      <stop offset="50%" stop-color="${scheme.accent}" stop-opacity="0.15" />
      <stop offset="100%" stop-color="#000000" stop-opacity="0" />
    </radialGradient>
    <linearGradient id="flare_${shot.id}" x1="0%" y1="50%" x2="100%" y2="50%">
      <stop offset="0%" stop-color="${scheme.glow}" stop-opacity="0" />
      <stop offset="50%" stop-color="${scheme.glow}" stop-opacity="0.6" />
      <stop offset="100%" stop-color="${scheme.accent}" stop-opacity="0" />
    </linearGradient>
    <filter id="cinematicGlow_${shot.id}">
      <feGaussianBlur stdDeviation="8" result="coloredBlur"/>
      <feMerge>
        <feMergeNode in="coloredBlur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>

  <!-- Background Canvas -->
  <rect width="1280" height="720" fill="url(#bgGrad_${shot.id})" />

  <!-- Volumetric Lighting & Atmospheric Glow -->
  <ellipse cx="640" cy="360" rx="600" ry="340" fill="url(#lensGlow_${shot.id})" />
  
  <!-- Subtle Anamorphic Lens Flare Line -->
  <line x1="100" y1="360" x2="1180" y2="360" stroke="url(#flare_${shot.id})" stroke-width="2" opacity="0.4" />

  <!-- Abstract Cinematic Geometric Silhouette / Frame Elements -->
  <g opacity="0.15" stroke="${scheme.glow}" stroke-width="1" fill="none">
    <circle cx="640" cy="360" r="280" stroke-dasharray="8,8" />
    <circle cx="640" cy="360" r="180" />
    <line x1="640" y1="60" x2="640" y2="660" stroke-dasharray="4,4" />
    <line x1="200" y1="360" x2="1080" y2="360" stroke-dasharray="4,4" />
  </g>

  <!-- Film Metadata HUD Overlay (Top Left & Top Right) -->
  <g font-family="system-ui, -apple-system, sans-serif" font-size="12" fill="${scheme.glow}" opacity="0.8" letter-spacing="2">
    <text x="48" y="52">SCENE: ACT ${actText} // SHOT ${shot.index + 1}</text>
    <text x="48" y="72" font-size="10" opacity="0.6">CAM: ${shot.camera_movement} � TRANS: ${shot.transition_in}</text>
    <text x="1232" y="52" text-anchor="end">FPS: 24.000 � 35MM ANAMORPHIC</text>
    <text x="1232" y="72" font-size="10" opacity="0.6" text-anchor="end">COLOR GRADE: ${shot.color_grade.toUpperCase()}</text>
  </g>

  <!-- Center Visual Focus / Title & Mood Card -->
  <g text-anchor="middle" font-family="'Georgia', serif">
    <text x="640" y="320" font-size="18" fill="${scheme.accent}" letter-spacing="6" font-family="system-ui, sans-serif" opacity="0.9">
      ${actText} � ${moodText.toUpperCase()}
    </text>
    <text x="640" y="380" font-size="38" font-weight="700" fill="#ffffff" letter-spacing="4" filter="url(#cinematicGlow_${shot.id})">
      ${titleText}
    </text>
    <text x="640" y="420" font-size="14" fill="#a0aab8" font-family="system-ui, sans-serif" letter-spacing="1.5" opacity="0.85">
      ${promptExcerpt}
    </text>
  </g>

  <!-- Bottom Cinematic Audio & Dialogue Indicator -->
  <g font-family="system-ui, sans-serif" font-size="11" fill="#718096">
    <rect x="48" y="660" width="1184" height="1" fill="${scheme.glow}" opacity="0.2" />
    <text x="48" y="682" letter-spacing="1">AUDIO CUE: ${shot.sound_fx_cue || 'ambient_sub'}</text>
    <text x="1232" y="682" text-anchor="end" letter-spacing="1">${escapeXml(projectTitle.toUpperCase())}</text>
  </g>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
