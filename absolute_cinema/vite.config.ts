import { defineConfig, Plugin } from 'vite';
import { config as loadEnv } from 'dotenv';
loadEnv(); // populate process.env from .env for the Vite dev middleware
import { SAMPLE_SCRIPTS } from './server/sampleScripts.js';
import { analyzeStoryBeats } from './server/agents/geminiStoryAgent.js';
import { planDirectorManifest } from './server/agents/geminiDirectorAgent.js';
import { auditTrailerManifestWithGranite } from './server/agents/ibmGraniteAuditor.js';
import { synthesizeTrailerAssets } from './server/agents/assetSynthesizer.js';
import { AgentStepLog } from './src/types/manifest.js';

function apiDevPlugin(): Plugin {
  return {
    name: 'absolute-cinema-api-dev-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0];

        if (url === '/api/health') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            status: 'healthy',
            timestamp: new Date().toISOString(),
            service: 'AbsoluteCinema Cinema Pre-visualization Engine (Vite Dev Mode)',
            version: '1.0.0',
            cloudProvider: 'Google Cloud Run Ready',
            agents: {
              geminiStoryBeatAgent: 'Gemini 3.6 Flash (Active)',
              geminiDirectorAgent: 'Gemini 3.6 Flash (Active)',
              ibmContinuityAuditor: 'IBM watsonx.ai Granite 3.0 (Active)',
              rustWasmCompositor: 'cinema_engine (Active)',
            }
          }));
          return;
        }

        if (url === '/api/debug/keys') {
          const geminiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
          const ibmKey = process.env.IBM_WATSONX_APIKEY || process.env.WATSONX_APIKEY || '';
          const ibmProject = process.env.IBM_PROJECT_ID || process.env.WATSONX_PROJECT_ID || '';
          const ibmUrl = process.env.IBM_WATSONX_URL || '';

          // IBM project IDs are UUIDs: 8-4-4-4-12 hex chars
          const ibmProjectOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ibmProject);

          // Probe Gemini TTS with a single short word — free tier, no billing needed.
          // This is the same endpoint/quota bucket assetSynthesizer.ts uses for voiceover;
          // classic Cloud TTS is not usable here since it rejects plain API keys.
          let ttsProbeOk = false;
          let ttsProbeError: string | null = null;
          if (geminiKey) {
            try {
              const probe = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${geminiKey}`,
                {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    contents: [{ parts: [{ text: 'test' }] }],
                    generationConfig: {
                      responseModalities: ['AUDIO'],
                      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Charon' } } },
                    },
                  }),
                }
              );
              const body = await probe.json() as any;
              const audio = body?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
              if (probe.ok && audio) {
                ttsProbeOk = true;
              } else {
                ttsProbeError = body?.error?.message || `HTTP ${probe.status}`;
              }
            } catch (e: any) {
              ttsProbeError = e.message;
            }
          }

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({
            google_tts_voiceover: {
              ok: ttsProbeOk,
              engine: 'Gemini 2.5 Flash TTS (gemini-2.5-flash-preview-tts)',
              key_present: geminiKey.length > 0,
              key_preview: geminiKey ? geminiKey.slice(0, 6) + '...' : '(not set)',
              probe: ttsProbeOk ? 'Gemini TTS call succeeded ✅' : ttsProbeError,
              fix: !geminiKey ? 'Set GEMINI_API_KEY in .env' : !ttsProbeOk ? ttsProbeError : null,
            },
            ibm_watsonx: {
              key_present: ibmKey.length > 0,
              key_preview: ibmKey ? ibmKey.slice(0, 8) + '...' : '(not set)',
              project_id: ibmProject || '(not set)',
              project_id_ok: ibmProjectOk,
              url: ibmUrl || '(not set)',
              fix: !ibmProjectOk && ibmProject
                ? 'IBM_PROJECT_ID must be a UUID from your watsonx.ai project Manage tab, not the project name'
                : null,
            },
          }));
          return;
        }

        if (url === '/api/samples') {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ samples: SAMPLE_SCRIPTS }));
          return;
        }

        if (url === '/api/pipeline/full-generate' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => { body += chunk; });
          req.on('end', async () => {
            try {
              const { sourceText, title, genre, rating } = JSON.parse(body || '{}');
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

              manifest.pipeline_report = {
                agents: [storyStatus, directorStatus, ibmStatus, imageStatus, ttsStatus, wasmStatus],
                all_live: [storyStatus, directorStatus, ibmStatus, imageStatus, ttsStatus].every(s => s.mode === 'live'),
              };

              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({
                success: true,
                manifest,
                logs,
              }));
            } catch (err: any) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: err.message || 'Pipeline generation failed' }));
            }
          });
          return;
        }

        next();
      });
    }
  };
}

export default defineConfig({
  root: '.',
  plugins: [apiDevPlugin()],
  server: {
    port: 3000,
  },
  build: {
    outDir: 'dist/client',
    target: 'esnext'
  }
});
