import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

import { SAMPLE_SCRIPTS } from './sampleScripts.js';
import { analyzeStoryBeats } from './agents/geminiStoryAgent.js';
import { planDirectorManifest } from './agents/geminiDirectorAgent.js';
import { auditTrailerManifestWithGranite } from './agents/ibmGraniteAuditor.js';
import { synthesizeTrailerAssets } from './agents/assetSynthesizer.js';
import { AgentStepLog, TrailerManifest } from '../src/types/manifest.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Trust the first proxy hop (required for correct IP detection on Cloud Run / any reverse proxy)
app.set('trust proxy', 1);

// General API rate limit — covers all /api/* routes (reads, health, samples, etc.)
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,        // 1 minute
  max: 60,                    // 60 req / IP / minute
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again in a minute.' },
});

// Pipeline rate limit — covers the expensive full-generate endpoint only
const pipelineLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,  // 1 hour
  max: 5,                     // 5 pipeline runs / IP / hour
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Pipeline limit reached (5 per hour). Please wait before generating again.' },
});

app.use('/api/', apiLimiter);

// Health Check Endpoint (Essential for Google Cloud Run)
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'AbsoluteCinema Cinema Pre-visualization Engine',
    version: '1.0.0',
    cloudProvider: 'Google Cloud Run',
    agents: {
      geminiStoryBeatAgent: 'Gemini 3.6 Flash (Active)',
      geminiDirectorAgent: 'Gemini 3.6 Flash (Active)',
      ibmContinuityAuditor: 'IBM watsonx.ai Granite 3.0 (Active)',
      rustWasmCompositor: 'cinema_engine (Active)',
    }
  });
});

// Sample Literature & Screenplays Presets
app.get('/api/samples', (_req, res) => {
  res.json({ samples: SAMPLE_SCRIPTS });
});

// Step 1: Gemini Narrative & Story Beat Agent
app.post('/api/pipeline/story-breakdown', async (req, res) => {
  try {
    const { sourceText, title, genre, rating } = req.body;
    if (!sourceText) {
      return res.status(400).json({ error: 'sourceText is required' });
    }
    const analysis = await analyzeStoryBeats(sourceText, title, genre, rating);
    res.json({ analysis });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Story breakdown failed' });
  }
});

// Step 2: Gemini Director Shot Manifest Agent
app.post('/api/pipeline/director-manifest', async (req, res) => {
  try {
    const { storyAnalysis, sourceText } = req.body;
    if (!storyAnalysis) {
      return res.status(400).json({ error: 'storyAnalysis is required' });
    }
    const manifest = await planDirectorManifest(storyAnalysis, sourceText || '');
    res.json({ manifest });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Director manifest planning failed' });
  }
});

// Step 3: IBM watsonx / Granite Continuity & Pacing Auditor
app.post('/api/pipeline/ibm-audit', async (req, res) => {
  try {
    const { manifest } = req.body;
    if (!manifest) {
      return res.status(400).json({ error: 'manifest is required' });
    }
    const auditSummary = await auditTrailerManifestWithGranite(manifest);
    res.json({ auditSummary });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'IBM audit failed' });
  }
});

// Step 4: Asset Synthesizer
app.post('/api/pipeline/synthesize', async (req, res) => {
  try {
    const { manifest } = req.body;
    if (!manifest) {
      return res.status(400).json({ error: 'manifest is required' });
    }
    const synthesized = await synthesizeTrailerAssets(manifest);
    res.json({ manifest: synthesized });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Asset synthesis failed' });
  }
});

// Full Multi-Agent End-to-End Orchestration Pipeline
app.post('/api/pipeline/full-generate', pipelineLimiter, async (req, res) => {
  const logs: AgentStepLog[] = [];
  const logStep = (
    agentName: AgentStepLog['agentName'],
    badgeType: AgentStepLog['badgeType'],
    action: string,
    details?: any
  ) => {
    logs.push({
      id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      agentName,
      badgeType,
      action,
      details,
      status: 'complete',
    });
  };

  try {
    const { sourceText, title, genre, rating } = req.body;
    if (!sourceText) {
      return res.status(400).json({ error: 'sourceText is required' });
    }

    logStep(
      'Gemini Story Beat Agent',
      'google',
      'Ingesting literary excerpt and extracting narrative tension, dramatic question, and 4-act structure.'
    );
    const { analysis: storyAnalysis, agentStatus: storyStatus } = await analyzeStoryBeats(sourceText, title, genre, rating);
    logStep(
      'Gemini Story Beat Agent',
      'google',
      `[${storyStatus.mode.toUpperCase()}] Deconstructed story: "${storyAnalysis.project_title}" (${storyAnalysis.genre}). Identified ${storyAnalysis.acts.length} dramatic acts. — ${storyStatus.detail}`,
      storyAnalysis
    );

    logStep(
      'Gemini Director Agent',
      'google',
      'Constructing shot-by-shot cinematic manifest with 35mm camera movements, cut transitions, and dialogue cues.'
    );
    const { manifest: rawManifest, agentStatus: directorStatus } = await planDirectorManifest(storyAnalysis, sourceText);
    let manifest = rawManifest;
    logStep(
      'Gemini Director Agent',
      'google',
      `[${directorStatus.mode.toUpperCase()}] Generated ${manifest.shots.length} shots at ${manifest.bpm} BPM. — ${directorStatus.detail}`,
      { shotCount: manifest.shots.length, targetRuntime: manifest.target_runtime_seconds }
    );

    logStep(
      'IBM watsonx Granite Auditor',
      'ibm',
      'Auditing trailer manifest using IBM Granite 3.0 on watsonx.ai for pacing curve, dialogue ducking, and rating compliance.'
    );
    const { audit: ibmAudit, agentStatus: ibmStatus } = await auditTrailerManifestWithGranite(manifest);
    manifest.ibm_audit = ibmAudit;
    logStep(
      'IBM watsonx Granite Auditor',
      'ibm',
      `[${ibmStatus.mode.toUpperCase()}] Pacing Score: ${ibmAudit.pacing_score}/100. Rating: ${ibmAudit.rating_compliance}. — ${ibmStatus.detail}`,
      ibmAudit
    );

    logStep(
      'Asset Synthesis Engine',
      'system',
      'Synthesizing visual film plates, dialogue voiceovers, and dynamic audio stem soundscapes.'
    );
    manifest = await synthesizeTrailerAssets(manifest);
    const imageStatus = {
      name: 'Asset Synthesizer (Images)',
      mode: (manifest.image_synthesis_failed ? 'heuristic' : 'live') as 'live' | 'heuristic',
      detail: manifest.image_synthesis_failed
        ? `Procedural artboards (${manifest.image_synthesis_failure_reason || 'Gemini image generation unavailable'})`
        : 'Gemini 2.5 Flash Image',
    };
    const ttsStatus = {
      name: 'Asset Synthesizer (TTS)',
      mode: (manifest.voiceover_synthesis_failed ? 'heuristic' : 'live') as 'live' | 'heuristic',
      detail: manifest.voiceover_synthesis_failed
        ? `No voiceover audio (${manifest.voiceover_synthesis_failure_reason || 'no GEMINI_API_KEY'})`
        : 'Gemini 2.5 Flash TTS (Charon)',
    };
    logStep(
      'Asset Synthesis Engine',
      'system',
      `[${imageStatus.mode.toUpperCase()}/${ttsStatus.mode.toUpperCase()}] Visual stills and audio synthesized. — ${imageStatus.detail}; ${ttsStatus.detail}`
    );

    const wasmStatus = { name: 'Rust WASM Compositor', mode: 'live' as const, detail: 'cinema_engine WebAssembly' };
    logStep(
      'Rust WASM Compositor',
      'rust',
      'Handing off validated manifest to client-side WebAssembly video/audio timeline compositor.'
    );

    // Attach pipeline report so the client can show exactly what ran live vs fallback
    manifest.pipeline_report = {
      agents: [storyStatus, directorStatus, ibmStatus, imageStatus, ttsStatus, wasmStatus],
      all_live: [storyStatus, directorStatus, ibmStatus, imageStatus, ttsStatus].every(s => s.mode === 'live'),
    };

    res.json({
      success: true,
      manifest,
      logs,
    });
  } catch (err: any) {
    console.error('Error in full-generate pipeline:', err);
    res.status(500).json({
      error: err.message || 'Pipeline generation failed',
      logs,
    });
  }
});

// Serve static frontend in production
const clientDist = path.resolve(__dirname, '../../dist/client');
app.use(express.static(clientDist));

app.get('*', (_req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🎬 AbsoluteCinema Google Cloud Run server listening on port ${PORT}`);
});
