import { GoogleGenerativeAI } from '@google/generative-ai';
import { StoryBeatAnalysis, ActType, PipelineAgentStatus } from '../../src/types/manifest.js';

export async function analyzeStoryBeats(
  sourceText: string,
  userTitle?: string,
  userGenre?: string,
  userRating?: string
): Promise<{ analysis: StoryBeatAnalysis; agentStatus: PipelineAgentStatus }> {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

  if (apiKey) {
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const model = genAI.getGenerativeModel({
        model: 'gemini-3.6-flash',
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.7,
        },
      });
      const prompt = `You are an elite Hollywood Film Producer and Narrative Architect powered by Gemini 1.5 Pro.
Analyze the following source text (novel excerpt or screenplay scene) and decompose it into an impactful 4-Act Cinematic Trailer Beat Sheet.

Source Text:
"""
${sourceText}
"""

Target User Overrides (if specified):
Title: ${userTitle || 'Auto-detect'}
Genre: ${userGenre || 'Auto-detect'}
Rating: ${userRating || 'Auto-detect'}

Return ONLY a valid JSON object matching this schema:
{
  "project_title": "string (Catchy cinematic title)",
  "logline": "string (One punchy high-concept sentence)",
  "genre": "string (e.g. Cosmic Sci-Fi, Dark Gothic Thriller, Neo-Noir)",
  "target_mpaa_rating": "string (PG-13, R, or PG)",
  "core_theme": "string",
  "dramatic_question": "string",
  "visual_style": "string (e.g. Anamorphic 35mm, chiaroscuro lighting, desaturated shadows)",
  "soundscape_theme": "string (e.g. Low sub-bass drones, Hans Zimmer style horns, ticking clock)",
  "bpm": number (typically 75 to 110 for trailers),
  "key_motifs": ["string", "string", "string"],
  "acts": [
    {
      "act": "Teaser",
      "purpose": "Hook and atmospheric intrigue",
      "target_duration_seconds": 4.5,
      "emotional_tone": "Tense / Mysterious"
    },
    {
      "act": "Setup",
      "purpose": "Introduce the protagonist and the forbidden boundary",
      "target_duration_seconds": 6.0,
      "emotional_tone": "Foreboding / Curiosity"
    },
    {
      "act": "Escalation",
      "purpose": "The stakes explode, tension accelerates",
      "target_duration_seconds": 7.5,
      "emotional_tone": "Urgent / Accelerating"
    },
    {
      "act": "Climax",
      "purpose": "Peak conflict, rapid montage, overwhelming crescendo",
      "target_duration_seconds": 6.0,
      "emotional_tone": "Epic / Cataclysmic"
    },
    {
      "act": "TitleDrop",
      "purpose": "Final haunting audio cue and dramatic title reveal",
      "target_duration_seconds": 4.0,
      "emotional_tone": "Unresolved Chill"
    }
  ]
}`;

      const response = await model.generateContent(prompt);
      const responseText = response.response.text() || '';
      const parsed = JSON.parse(responseText) as StoryBeatAnalysis;
      return {
        analysis: parsed,
        agentStatus: { name: 'Story Beat Agent', mode: 'live', detail: 'Gemini 3.6 Flash' },
      };
    } catch (err) {
      console.warn('[GeminiStoryAgent] Live API call failed or timed out, using fallback heuristics:', err);
    }
  }

  // Fallback intelligent breakdown heuristic (keeps system 100% operational offline)
  return {
    analysis: generateHeuristicStoryAnalysis(sourceText, userTitle, userGenre, userRating),
    agentStatus: {
      name: 'Story Beat Agent',
      mode: 'heuristic',
      detail: apiKey ? 'Keyword heuristic (live Gemini call failed — see server logs)' : 'Keyword heuristic (no GEMINI_API_KEY)',
    },
  };
}

function generateHeuristicStoryAnalysis(
  sourceText: string,
  userTitle?: string,
  userGenre?: string,
  userRating?: string
): StoryBeatAnalysis {
  const lower = sourceText.toLowerCase();
  
  let genre = userGenre || 'Cinematic Drama / Thriller';
  let title = userTitle || 'Untitled Vision';
  let visualStyle = 'Anamorphic 35mm film, volumetric fog, dynamic chiaroscuro lighting';
  let soundscape = 'Deep atmospheric sub-bass braams, distant cello harmonics, accelerating pulse';
  let bpm = 88;
  let rating = userRating || 'PG-13';

  if (lower.includes('frankenstein') || lower.includes('spark of being') || lower.includes('limbs')) {
    title = userTitle || 'PROMETHEUS UNBOUND';
    genre = 'Gothic Sci-Fi Horror';
    visualStyle = 'Dark Victorian gothic laboratory, electrical arc flares, cold rain on gothic stonework';
    soundscape = 'Industrial thunder crackles, biological heart thumps, distorted pipe organ braam';
    bpm = 92;
    rating = userRating || 'PG-13';
  } else if (lower.includes('dagger') || lower.includes('macbeth') || lower.includes('bloody')) {
    title = userTitle || 'THE BLOOD OF KINGS';
    genre = 'Psychological Tragedy Thriller';
    visualStyle = 'Cold Scottish highlands, torchlit stone corridors, crimson blood contrasts';
    soundscape = 'Whispering chorals, rhythmic war drums, piercing string crescendo';
    bpm = 84;
    rating = userRating || 'R';
  } else if (lower.includes('titan') || lower.includes('monolith') || lower.includes('telemetry')) {
    title = userTitle || 'CHRONOS: BEYOND TITAN';
    genre = 'Hard Cosmic Sci-Fi';
    visualStyle = 'Deep space obsidian monolith, Saturn ring reflection, sterile spaceship cockpit';
    soundscape = '14Hz infrasound drone, analog distress beeps, Hans Zimmer interstellar organs';
    bpm = 78;
    rating = userRating || 'PG-13';
  } else if (lower.includes('shinjuku') || lower.includes('neural') || lower.includes('cyber')) {
    title = userTitle || 'NEON EXTRACTION 2099';
    genre = 'Cyberpunk Action Thriller';
    visualStyle = 'Neon drenched holographic rain, reflection on carbon armor, ultra-wide anamorphic flare';
    soundscape = 'Synthwave bassline, metallic cocking sounds, glitch percussion breaks';
    bpm = 104;
    rating = userRating || 'R';
  } else if (lower.includes('blackwood') || lower.includes('manor') || lower.includes('conservatory')) {
    title = userTitle || 'THE GHOSTS OF BLACKWOOD';
    genre = 'Supernatural Gothic Mystery';
    visualStyle = 'Mist shrouded ancestral estate, pale candlelight, frosted stained glass';
    soundscape = 'Detuned harpsichord arpeggio, cold wind drafts, heavy oak door resonance';
    bpm = 80;
    rating = userRating || 'PG-13';
  }

  return {
    project_title: title,
    logline: `When an forbidden threshold is crossed, a relentless force is awakened that threatens to dismantle reality.`,
    genre,
    target_mpaa_rating: rating,
    core_theme: "The terrifying price of defying nature and mortality.",
    dramatic_question: "Can humanity survive what it has unleashed?",
    visual_style: visualStyle,
    soundscape_theme: soundscape,
    bpm,
    key_motifs: ["Forbidden Knowledge", "Irreversible Transformation", "The Haunting Past"],
    acts: [
      {
        act: 'Teaser',
        purpose: 'Establish atmosphere, solitude, and the initial ominous discovery',
        target_duration_seconds: 4.5,
        emotional_tone: 'Eerie, Contemplative'
      },
      {
        act: 'Setup',
        purpose: 'Introduce the protagonist facing the point of no return',
        target_duration_seconds: 5.5,
        emotional_tone: 'Tense, Anticipatory'
      },
      {
        act: 'Escalation',
        purpose: 'The breach occurs; chaos begins to unravel',
        target_duration_seconds: 6.5,
        emotional_tone: 'Urgent, Accelerating'
      },
      {
        act: 'Climax',
        purpose: 'Maximum visual impact, rapid montage cuts, overwhelming sound crescendo',
        target_duration_seconds: 5.5,
        emotional_tone: 'Epic, Breathless'
      },
      {
        act: 'TitleDrop',
        purpose: 'Final dramatic silence, haunting closing quote, and cinematic title reveal',
        target_duration_seconds: 4.0,
        emotional_tone: 'Lingering Dread'
      }
    ]
  };
}
