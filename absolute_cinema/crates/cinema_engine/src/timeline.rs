use crate::audio_mixer::{calculate_audio_mix, AudioStemLevels};
use crate::camera::{calculate_camera_transform, CameraMovement, CameraTransform};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct Shot {
    pub id: String,
    pub index: usize,
    pub title: String,
    pub act: String, // "Teaser", "Setup", "Escalation", "Climax", "TitleDrop"
    pub duration_seconds: f64,
    pub visual_prompt: String,
    pub image_url: Option<String>,
    pub camera_movement: String,
    pub transition_in: String, // "Cut", "FadeToBlack", "CrossFade", "WhipPan", "Glitch"
    pub transition_duration: f64,
    pub voiceover_text: Option<String>,
    pub voiceover_audio_url: Option<String>,
    pub voiceover_start_offset: f64,
    pub voiceover_duration: f64,
    pub subtitle_text: Option<String>,
    pub sound_fx_cue: Option<String>,
    pub mood: String,
    pub color_grade: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct TrailerManifest {
    pub project_title: String,
    pub logline: String,
    pub genre: String,
    pub mpaa_rating: String,
    pub target_runtime_seconds: f64,
    pub bpm: f64,
    pub audio_theme: String,
    pub shots: Vec<Shot>,
    pub ibm_audit: Option<IbmAuditSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default)]
pub struct IbmAuditSummary {
    pub approved: bool,
    pub pacing_score: f64,
    pub narrative_flow_score: f64,
    pub rating_compliance: String,
    pub auditor_notes: Vec<String>,
    pub audio_sync_recommendations: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActiveFrameInfo {
    pub current_time: f64,
    pub total_duration: f64,
    pub active_shot_index: usize,
    pub total_shots: usize,
    pub shot_progress: f64,
    pub is_transitioning: bool,
    pub transition_type: String,
    pub transition_progress: f64,
    pub current_image_url: String,
    pub next_image_url: Option<String>,
    pub camera_transform: CameraTransform,
    pub audio_mix: AudioStemLevels,
    pub active_subtitle: Option<String>,
    pub active_voiceover_audio: Option<String>,
    pub active_act: String,
    pub color_grade: String,
    pub timecode_str: String,
}

pub struct TimelineEngine {
    manifest: Option<TrailerManifest>,
    total_duration: f64,
    shot_start_times: Vec<f64>,
}

impl TimelineEngine {
    pub fn new() -> Self {
        TimelineEngine {
            manifest: None,
            total_duration: 0.0,
            shot_start_times: Vec::new(),
        }
    }

    pub fn load_manifest(&mut self, manifest: TrailerManifest) {
        let mut cumulative = 0.0;
        let mut starts = Vec::with_capacity(manifest.shots.len());
        for shot in &manifest.shots {
            starts.push(cumulative);
            cumulative += shot.duration_seconds.max(0.5);
        }
        self.total_duration = cumulative;
        self.shot_start_times = starts;
        self.manifest = Some(manifest);
    }

    pub fn get_total_duration(&self) -> f64 {
        self.total_duration
    }

    pub fn get_shot_count(&self) -> usize {
        self.manifest.as_ref().map(|m| m.shots.len()).unwrap_or(0)
    }

    pub fn compute_frame(&self, time: f64) -> Option<ActiveFrameInfo> {
        let manifest = self.manifest.as_ref()?;
        if manifest.shots.is_empty() {
            return None;
        }

        let clamped_time = time.clamp(0.0, self.total_duration);
        
        // Find current shot
        let mut shot_idx = 0;
        for (i, &start) in self.shot_start_times.iter().enumerate() {
            let duration = manifest.shots[i].duration_seconds;
            if clamped_time >= start && clamped_time < start + duration {
                shot_idx = i;
                break;
            }
            if i == self.shot_start_times.len() - 1 && clamped_time >= start {
                shot_idx = i;
            }
        }

        let shot = &manifest.shots[shot_idx];
        let shot_start = self.shot_start_times[shot_idx];
        let time_in_shot = (clamped_time - shot_start).max(0.0);
        let shot_progress = (time_in_shot / shot.duration_seconds.max(0.1)).clamp(0.0, 1.0);

        // Camera calculations
        let camera_mov = CameraMovement::from_str(&shot.camera_movement);
        let camera_transform = calculate_camera_transform(&camera_mov, shot_progress, 1.0);

        // Transitions
        let trans_duration = shot.transition_duration.max(0.2);
        let is_transition_in = time_in_shot < trans_duration;
        let transition_progress = if is_transition_in {
            (time_in_shot / trans_duration).clamp(0.0, 1.0)
        } else {
            1.0
        };

        // Next image if cross-fading
        let next_image_url = if shot_idx + 1 < manifest.shots.len() {
            manifest.shots[shot_idx + 1].image_url.clone()
        } else {
            None
        };

        // Voiceover active check
        let is_vo_active = if let Some(_) = &shot.voiceover_text {
            let vo_start = shot.voiceover_start_offset;
            let vo_end = vo_start + shot.voiceover_duration.max(1.0);
            time_in_shot >= vo_start && time_in_shot <= vo_end
        } else {
            false
        };

        let is_climax = shot.act.to_lowercase().contains("climax") || shot.act.to_lowercase().contains("titledrop");
        let audio_mix = calculate_audio_mix(
            clamped_time,
            self.total_duration,
            is_vo_active,
            is_climax,
            shot_progress,
        );

        let active_subtitle = if is_vo_active {
            shot.subtitle_text.clone().or_else(|| shot.voiceover_text.clone())
        } else {
            None
        };

        let active_voiceover_audio = if is_vo_active {
            shot.voiceover_audio_url.clone()
        } else {
            None
        };

        let current_image = shot.image_url.clone().unwrap_or_else(|| "".to_string());

        let timecode_str = format_timecode(clamped_time);

        Some(ActiveFrameInfo {
            current_time: clamped_time,
            total_duration: self.total_duration,
            active_shot_index: shot_idx,
            total_shots: manifest.shots.len(),
            shot_progress,
            is_transitioning: is_transition_in,
            transition_type: shot.transition_in.clone(),
            transition_progress,
            current_image_url: current_image,
            next_image_url,
            camera_transform,
            audio_mix,
            active_subtitle,
            active_voiceover_audio,
            active_act: shot.act.clone(),
            color_grade: shot.color_grade.clone(),
            timecode_str,
        })
    }
}

pub fn format_timecode(seconds: f64) -> String {
    let total_secs = seconds.floor() as u64;
    let mins = total_secs / 60;
    let secs = total_secs % 60;
    let millis = ((seconds - seconds.floor()) * 100.0).floor() as u64;
    format!("{:02}:{:02}.{:02}", mins, secs, millis)
}
