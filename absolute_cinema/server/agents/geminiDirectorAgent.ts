import { GoogleGenerativeAI } from '@google/generative-ai';
import { StoryBeatAnalysis, ShotManifest, TrailerManifest, PipelineAgentStatus } from '../../src/types/manifest.js';

export async function planDirectorManifest(
  storyAnalysis: StoryBeatAnalysis,
  sourceText: string
): Promise<{ manifest: TrailerManifest; agentStatus: PipelineAgentStatus }> {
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
      const prompt = `You are a visionary Hollywood Trailer Director and Master Cinematographer powered by Google Cloud Agent Builder.
Based on the following story breakdown and original text, generate a precision shot-by-shot Trailer Manifest JSON.

Story Breakdown:
${JSON.stringify(storyAnalysis, null, 2)}

Original Source:
"""
${sourceText.slice(0, 1500)}
"""

Requirements:
- Generate 6 to 8 shots spanning the acts: Teaser, Setup, Escalation, Climax, TitleDrop.
- Provide vivid cinematographic prompts (35mm anamorphic, lighting, focal depth, environment).
- Specify camera movements: "SlowZoomIn", "SlowZoomOut", "PanLeftToRight", "PanRightToLeft", "TiltUp", "TiltDown", "DutchAngleDrift", "DollyCrash", "Static".
- Specify transitions: "Cut", "FadeToBlack", "CrossFade", "WhipPan", "Glitch".
- Specify color grades: "teal-orange", "noir-monochrome", "neon-cyberpunk", "warm-golden", "cold-dystopian".
- Include dramatic voiceover text excerpts where appropriate.

Return ONLY a valid JSON object matching this schema:
{
  "project_title": "${storyAnalysis.project_title}",
  "logline": "${storyAnalysis.logline}",
  "genre": "${storyAnalysis.genre}",
  "mpaa_rating": "${storyAnalysis.target_mpaa_rating}",
  "target_runtime_seconds": 26.0,
  "bpm": ${storyAnalysis.bpm},
  "audio_theme": "${storyAnalysis.soundscape_theme}",
  "story_analysis": ${JSON.stringify(storyAnalysis)},
  "shots": [
    {
      "id": "shot-1",
      "index": 0,
      "title": "Opening Atmosphere",
      "act": "Teaser",
      "duration_seconds": 4.5,
      "visual_prompt": "Cinematic 35mm film still, ultra-wide establishing shot...",
      "camera_movement": "SlowZoomIn",
      "transition_in": "FadeToBlack",
      "transition_duration": 1.2,
      "voiceover_text": "Dramatic opening line...",
      "voiceover_start_offset": 0.8,
      "voiceover_duration": 3.0,
      "subtitle_text": "Dramatic opening line...",
      "sound_fx_cue": "deep_sub_braam",
      "mood": "Mysterious",
      "color_grade": "teal-orange",
      "lighting_notes": "Low-key volumetric rim lighting",
      "sound_design_notes": "Ambient rain and low cello drone"
    }
  ]
}`;

      const response = await model.generateContent(prompt);
      const responseText = response.response.text() || '';
      const parsed = JSON.parse(responseText) as TrailerManifest;
      return {
        manifest: parsed,
        agentStatus: { name: 'Director Manifest Agent', mode: 'live', detail: 'Gemini 3.6 Flash' },
      };
    } catch (err) {
      console.warn('[GeminiDirectorAgent] Live API call failed, using heuristic director planning:', err);
    }
  }

  return {
    manifest: generateHeuristicDirectorManifest(storyAnalysis, sourceText),
    agentStatus: {
      name: 'Director Manifest Agent',
      mode: 'heuristic',
      detail: apiKey ? 'Shot template library (live Gemini call failed — see server logs)' : 'Shot template library (no GEMINI_API_KEY)',
    },
  };
}

function generateHeuristicDirectorManifest(
  story: StoryBeatAnalysis,
  sourceText: string
): TrailerManifest {
  const isFrank = story.project_title.toLowerCase().includes('prometheus') || story.project_title.toLowerCase().includes('frankenstein');
  const isMacbeth = story.project_title.toLowerCase().includes('blood') || story.project_title.toLowerCase().includes('macbeth');
  const isSciFi = story.project_title.toLowerCase().includes('chronos') || story.project_title.toLowerCase().includes('titan');
  const isCyber = story.project_title.toLowerCase().includes('neon') || story.project_title.toLowerCase().includes('2099');

  let shots: ShotManifest[] = [];

  if (isFrank) {
    shots = [
      {
        id: "shot-1",
        index: 0,
        title: "The Midnight Laboratory",
        act: "Teaser",
        duration_seconds: 4.5,
        visual_prompt: "Cinematic 35mm film still, dark Victorian gothic laboratory, rain beating against arched stained glass windows, flickering candle on antique wooden desk, electrical galvanic apparatus in shadows, volumetric haze, Arri Alexa 65 cinematography",
        camera_movement: "SlowZoomIn",
        transition_in: "FadeToBlack",
        transition_duration: 1.0,
        voiceover_text: "It was on a dreary night of November that I beheld the accomplishment of my toils.",
        voiceover_start_offset: 0.6,
        voiceover_duration: 3.2,
        subtitle_text: "It was on a dreary night of November...",
        sound_fx_cue: "distant_thunder_sub",
        mood: "Foreboding Dread",
        color_grade: "cold-dystopian",
        lighting_notes: "Single flickering candle flame and distant blue lightning strikes",
        sound_design_notes: "Looming rain on leaded glass, low octave cello bow"
      },
      {
        id: "shot-2",
        index: 1,
        title: "The Spark of Being",
        act: "Setup",
        duration_seconds: 4.0,
        visual_prompt: "Close up of complex brass switches, coiled copper wires discharging vivid blue electrical arcs, smoke rising from galvanic coils, dramatic shallow depth of field, high contrast chiaroscuro lighting",
        camera_movement: "PanLeftToRight",
        transition_in: "CrossFade",
        transition_duration: 0.8,
        voiceover_text: "I collected the instruments of life around me, to infuse a spark into the lifeless thing.",
        voiceover_start_offset: 0.4,
        voiceover_duration: 3.0,
        subtitle_text: "...to infuse a spark into the lifeless thing.",
        sound_fx_cue: "electrical_arc_braam",
        mood: "Feverish Obsession",
        color_grade: "teal-orange",
        lighting_notes: "High voltage electric spark illuminations",
        sound_design_notes: "Sizzling high frequency sparks and accelerating heartbeat"
      },
      {
        id: "shot-3",
        index: 2,
        title: "The Awakening Eye",
        act: "Escalation",
        duration_seconds: 3.8,
        visual_prompt: "Macro cinematic shot of a creature's dull yellow watery eye suddenly opening wide, reflection of lightning in the iris, pale stretched skin, sweat and terror, Panavision anamorphic flare",
        camera_movement: "DutchAngleDrift",
        transition_in: "Cut",
        transition_duration: 0.2,
        voiceover_text: "By the glimmer of the light... I saw the dull yellow eye open.",
        voiceover_start_offset: 0.2,
        voiceover_duration: 2.8,
        subtitle_text: "I saw the dull yellow eye open.",
        sound_fx_cue: "visceral_gasp_impact",
        mood: "Shock and Horror",
        color_grade: "cold-dystopian",
        lighting_notes: "Cold strobe lightning illuminating the eye pupil",
        sound_design_notes: "Deep orchestral hit and sudden intake of breath"
      },
      {
        id: "shot-4",
        index: 3,
        title: "The Creature Rises",
        act: "Climax",
        duration_seconds: 4.2,
        visual_prompt: "Low angle wide silhouette shot, towering figure rising from an iron operating table, severed leather straps, lightning flashes through shattered skylight, torrential rain pouring inside",
        camera_movement: "DollyCrash",
        transition_in: "WhipPan",
        transition_duration: 0.3,
        voiceover_text: "How can I describe the wretch whom with such infinite pains I formed?",
        voiceover_start_offset: 0.3,
        voiceover_duration: 3.2,
        subtitle_text: "How can I describe the wretch I had formed?",
        sound_fx_cue: "colossal_braam_hit",
        mood: "Monstrous Triumph",
        color_grade: "cold-dystopian",
        lighting_notes: "Blinding backlighting through shattered roof",
        sound_design_notes: "Full symphonic brass crescendo, industrial metallic crash"
      },
      {
        id: "shot-5",
        index: 4,
        title: "The Creator's Regret",
        act: "Climax",
        duration_seconds: 3.5,
        visual_prompt: "Medium shot of Victor Frankenstein clutching his head in utter despair, backing against a bookshelf in horror, tears and rain mixing on his face, shadow of the giant monster falling across him",
        camera_movement: "TiltUp",
        transition_in: "Glitch",
        transition_duration: 0.2,
        voiceover_text: "Great God! What have I done?",
        voiceover_start_offset: 0.2,
        voiceover_duration: 2.5,
        subtitle_text: "Great God! What have I done?",
        sound_fx_cue: "sub_drop_boom",
        mood: "Despair and Cataclysm",
        color_grade: "noir-monochrome",
        lighting_notes: "Deep shadow enveloping the scientist",
        sound_design_notes: "Sudden sonic vacuum drop followed by ringing tinnitus"
      },
      {
        id: "shot-6",
        index: 5,
        title: "Title Reveal: PROMETHEUS UNBOUND",
        act: "TitleDrop",
        duration_seconds: 4.5,
        visual_prompt: "Cinematic dark background with floating golden embers and cracked gothic typography, smoke drifting across metallic letterforms, minimalist film title card",
        camera_movement: "SlowZoomOut",
        transition_in: "FadeToBlack",
        transition_duration: 1.0,
        voiceover_text: "THIS COMING SEASON.",
        voiceover_start_offset: 0.5,
        voiceover_duration: 2.0,
        subtitle_text: "PROMETHEUS UNBOUND",
        sound_fx_cue: "final_anvil_strike",
        mood: "Epic Finality",
        color_grade: "warm-golden",
        lighting_notes: "Gilded edge highlights on 3D metallic typography",
        sound_design_notes: "Single heavy metallic anvil resonance fading to silence"
      }
    ];
  } else if (isMacbeth) {
    shots = [
      {
        id: "shot-1",
        index: 0,
        title: "The Hall of Shadows",
        act: "Teaser",
        duration_seconds: 4.5,
        visual_prompt: "Cinematic 35mm film still, ancient stone castle corridor lit by flickering torches, long sinister shadows, cold draft blowing through tapestries, dark Scottish gothic realism, Roger Deakins lighting style",
        camera_movement: "SlowZoomIn",
        transition_in: "FadeToBlack",
        transition_duration: 1.0,
        voiceover_text: "Is this a dagger which I see before me, the handle toward my hand?",
        voiceover_start_offset: 0.5,
        voiceover_duration: 3.2,
        subtitle_text: "Is this a dagger which I see before me?",
        sound_fx_cue: "hollow_castle_drone",
        mood: "Paranoia and Dread",
        color_grade: "noir-monochrome",
        lighting_notes: "Flickering amber torchlight cast on rough granite walls",
        sound_design_notes: "Whispering spectral voices, slow solemn bass drum"
      },
      {
        id: "shot-2",
        index: 1,
        title: "The Spectral Blade",
        act: "Setup",
        duration_seconds: 4.0,
        visual_prompt: "Extreme close up of an ornate medieval steel dagger floating in mid-air, bathed in eerie moonlight, blade shimmering with phantom sharpness, deep black background",
        camera_movement: "DutchAngleDrift",
        transition_in: "CrossFade",
        transition_duration: 0.6,
        voiceover_text: "Art thou not, fatal vision, sensible to feeling as to sight?",
        voiceover_start_offset: 0.3,
        voiceover_duration: 3.0,
        subtitle_text: "Art thou not, fatal vision, sensible to feeling as to sight?",
        sound_fx_cue: "blade_ring_metallic",
        mood: "Delirium",
        color_grade: "cold-dystopian",
        lighting_notes: "Ethereal silver rim light on Damascus steel blade",
        sound_design_notes: "Piercing harmonic whistle and clock pendulum rhythm"
      },
      {
        id: "shot-3",
        index: 2,
        title: "The Gouts of Blood",
        act: "Escalation",
        duration_seconds: 3.8,
        visual_prompt: "Macro shot of fresh crimson blood drops seeping along the steel fuller of the dagger, glistening in the torchlight, terrifying omen, high speed cinematography 1000fps",
        camera_movement: "SlowZoomOut",
        transition_in: "Cut",
        transition_duration: 0.2,
        voiceover_text: "And on thy blade and dudgeon, gouts of blood, which was not so before.",
        voiceover_start_offset: 0.3,
        voiceover_duration: 3.0,
        subtitle_text: "And on thy blade... gouts of blood.",
        sound_fx_cue: "blood_pulse_impact",
        mood: "Impending Murder",
        color_grade: "teal-orange",
        lighting_notes: "Saturated scarlet blood against black metal",
        sound_design_notes: "Rapid double heartbeat and screeching violin tremolo"
      },
      {
        id: "shot-4",
        index: 3,
        title: "The Crown and The Dagger",
        act: "Climax",
        duration_seconds: 4.2,
        visual_prompt: "Wide epic shot of Macbeth standing before the golden royal throne, wearing heavy fur mantle, holding twin bloody daggers, thunder flashing through high cathedral windows",
        camera_movement: "DollyCrash",
        transition_in: "WhipPan",
        transition_duration: 0.3,
        voiceover_text: "It is the bloody business which informs thus to mine eyes!",
        voiceover_start_offset: 0.3,
        voiceover_duration: 3.2,
        subtitle_text: "It is the bloody business!",
        sound_fx_cue: "monumental_war_horn",
        mood: "Fatal Ambition",
        color_grade: "noir-monochrome",
        lighting_notes: "Golden glint from the crown juxtaposed with dark stormy shadows",
        sound_design_notes: "Thundering Scottish war horn blast, battle chant crescendo"
      },
      {
        id: "shot-5",
        index: 5,
        title: "Title Reveal: THE BLOOD OF KINGS",
        act: "TitleDrop",
        duration_seconds: 4.5,
        visual_prompt: "Deep black background, golden medieval typography slowly etched by crimson scratches, falling embers and fog, epic film title card",
        camera_movement: "SlowZoomIn",
        transition_in: "FadeToBlack",
        transition_duration: 1.0,
        voiceover_text: "NATURE SEEMS DEAD. AND WICKED DREAMS ABUSE.",
        voiceover_start_offset: 0.4,
        voiceover_duration: 2.8,
        subtitle_text: "THE BLOOD OF KINGS",
        sound_fx_cue: "final_gong_resonance",
        mood: "Tragic Majesty",
        color_grade: "warm-golden",
        lighting_notes: "Chiseled gold relief reflections",
        sound_design_notes: "Deep Tibetan singing bowl reverberation into utter silence"
      }
    ];
  } else {
    // General Sci-Fi / Modern cinematic default
    shots = [
      {
        id: "shot-1",
        index: 0,
        title: "The Horizon of the Unknown",
        act: "Teaser",
        duration_seconds: 4.5,
        visual_prompt: "Epic cinematic widescreen, vast cosmic landscape with glowing auroras and planetary rings, high-tech exploration vessel approaching a giant geometric structure, 70mm IMAX cinematography",
        camera_movement: "SlowZoomIn",
        transition_in: "FadeToBlack",
        transition_duration: 1.0,
        voiceover_text: "In the furthest reaches of known space, something has been waiting.",
        voiceover_start_offset: 0.6,
        voiceover_duration: 3.0,
        subtitle_text: "Something has been waiting...",
        sound_fx_cue: "deep_space_drone",
        mood: "Cosmic Wonder",
        color_grade: "teal-orange",
        lighting_notes: "Soft cyan nebula glow and sharp planetary rim highlight",
        sound_design_notes: "Sub-harmonic interstellar resonance, analog radio hiss"
      },
      {
        id: "shot-2",
        index: 1,
        title: "The Signal Awakens",
        act: "Setup",
        duration_seconds: 4.0,
        visual_prompt: "Close up of futuristic navigation console screens displaying complex cryptographic telemetry waves, reflection of a terrified astronaut visor, red warning alert lights pulse",
        camera_movement: "PanLeftToRight",
        transition_in: "CrossFade",
        transition_duration: 0.6,
        voiceover_text: "The telemetry returned an impossibility. A signal recorded decades from now.",
        voiceover_start_offset: 0.4,
        voiceover_duration: 3.2,
        subtitle_text: "A signal recorded decades from now.",
        sound_fx_cue: "telemetry_pulse_beep",
        mood: "Disquieting Suspense",
        color_grade: "neon-cyberpunk",
        lighting_notes: "Pulsing crimson hazard strobes against cybernetic displays",
        sound_design_notes: "Rhythmic computer alarm chirp and accelerating pulse"
      },
      {
        id: "shot-3",
        index: 2,
        title: "The Monolith Breach",
        act: "Escalation",
        duration_seconds: 3.8,
        visual_prompt: "Massive scale shot of an obsidian alien monument fracturing with blinding pure white light, gravitational shockwaves distorting the atmosphere, dust storms rising",
        camera_movement: "TiltUp",
        transition_in: "Cut",
        transition_duration: 0.2,
        voiceover_text: "Once the boundary is opened, reality itself begins to collapse.",
        voiceover_start_offset: 0.2,
        voiceover_duration: 2.8,
        subtitle_text: "Reality itself begins to collapse.",
        sound_fx_cue: "gravity_warp_braam",
        mood: "Cataclysmic Awakening",
        color_grade: "cold-dystopian",
        lighting_notes: "Blinding god-rays bursting through geometric fissure",
        sound_design_notes: "Massive bass sweep and rising orchestral crescendo"
      },
      {
        id: "shot-4",
        index: 3,
        title: "The Point of No Return",
        act: "Climax",
        duration_seconds: 4.2,
        visual_prompt: "Hyper-dynamic action shot of the exploration crew sprinting across the observation bridge as celestial debris tears through the hull, stars warping around them",
        camera_movement: "DollyCrash",
        transition_in: "WhipPan",
        transition_duration: 0.3,
        voiceover_text: "There is no return journey.",
        voiceover_start_offset: 0.3,
        voiceover_duration: 2.5,
        subtitle_text: "There is no return journey.",
        sound_fx_cue: "supernova_impact",
        mood: "Peak Adrenaline",
        color_grade: "teal-orange",
        lighting_notes: "High intensity flare and strobe reflections",
        sound_design_notes: "Thunderous cinematic braam combined with choir climax"
      },
      {
        id: "shot-5",
        index: 4,
        title: "Title Reveal",
        act: "TitleDrop",
        duration_seconds: 4.5,
        visual_prompt: "Deep starfield with floating crystalline shards, chrome futuristic typography reflecting distant nebulae, pristine title logo reveal",
        camera_movement: "SlowZoomOut",
        transition_in: "FadeToBlack",
        transition_duration: 1.0,
        voiceover_text: "EXPERIENCE THE INEVITABLE.",
        voiceover_start_offset: 0.5,
        voiceover_duration: 2.2,
        subtitle_text: story.project_title.toUpperCase(),
        sound_fx_cue: "final_cosmic_impact",
        mood: "Epic Finality",
        color_grade: "warm-golden",
        lighting_notes: "Prismatic lens dispersion on title typography",
        sound_design_notes: "Low rumble dissolving into cosmic silence"
      }
    ];
  }

  const totalRuntime = shots.reduce((acc, s) => acc + s.duration_seconds, 0);

  return {
    project_title: story.project_title,
    logline: story.logline,
    genre: story.genre,
    mpaa_rating: story.target_mpaa_rating,
    target_runtime_seconds: totalRuntime,
    bpm: story.bpm,
    audio_theme: story.soundscape_theme,
    story_analysis: story,
    shots
  };
}
