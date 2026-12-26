use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioStemLevels {
    pub voiceover_gain: f64, // 0.0 to 1.0
    pub music_gain: f64,     // 0.0 to 1.0
    pub ambience_gain: f64,  // 0.0 to 1.0
    pub sfx_gain: f64,       // 0.0 to 1.0
    pub lowpass_cutoff: f64, // Hz, e.g. 20000.0 (open) to 800.0 (muffled)
    pub should_trigger_braam: bool,
    pub should_trigger_whoosh: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AudioCue {
    pub time_seconds: f64,
    pub cue_type: String, // "braam", "riser", "impact", "sub_drop"
    pub intensity: f64,
}

pub fn calculate_audio_mix(
    current_time: f64,
    total_duration: f64,
    is_voiceover_active: bool,
    is_climax_shot: bool,
    shot_progress: f64,
) -> AudioStemLevels {
    let mut music: f64 = 0.75;
    let mut ambience: f64 = 0.60;
    let voiceover: f64 = if is_voiceover_active { 0.95 } else { 0.0 };

    // Dialogue ducking
    if is_voiceover_active {
        music *= 0.45; // duck music by ~55% during spoken lines
        ambience *= 0.60;
    }

    // Trailer tension curve: build up towards the final 25% of total trailer duration
    let timeline_ratio = (current_time / total_duration.max(1.0)).clamp(0.0, 1.0);
    if timeline_ratio > 0.65 {
        let swell = (timeline_ratio - 0.65) / 0.35;
        music = (music * (1.0 + (swell * 0.35))).min(1.0);
    }

    if is_climax_shot {
        music = 1.0;
        ambience = 0.75;
    }

    // Trigger braam at the onset of a new shot or climax
    let should_trigger_braam = shot_progress < 0.06;
    let should_trigger_whoosh = shot_progress > 0.94;

    AudioStemLevels {
        voiceover_gain: voiceover,
        music_gain: music.clamp(0.0, 1.0),
        ambience_gain: ambience.clamp(0.0, 1.0),
        sfx_gain: 0.85,
        lowpass_cutoff: 20000.0,
        should_trigger_braam,
        should_trigger_whoosh,
    }
}
