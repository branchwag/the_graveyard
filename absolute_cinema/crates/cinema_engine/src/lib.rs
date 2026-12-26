pub mod audio_mixer;
pub mod camera;
pub mod timeline;

use timeline::{TimelineEngine, TrailerManifest};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct CinemaEngine {
    timeline: TimelineEngine,
}

#[wasm_bindgen]
impl CinemaEngine {
    #[wasm_bindgen(constructor)]
    pub fn new() -> CinemaEngine {
        CinemaEngine {
            timeline: TimelineEngine::new(),
        }
    }

    #[wasm_bindgen]
    pub fn load_manifest_json(&mut self, json_str: &str) -> Result<f64, JsValue> {
        let manifest: TrailerManifest = serde_json::from_str(json_str)
            .map_err(|e| JsValue::from_str(&format!("Failed to parse trailer manifest JSON: {}", e)))?;
        
        self.timeline.load_manifest(manifest);
        Ok(self.timeline.get_total_duration())
    }

    #[wasm_bindgen]
    pub fn compute_frame_json(&self, time_seconds: f64) -> Result<String, JsValue> {
        let frame_opt = self.timeline.compute_frame(time_seconds);
        match frame_opt {
            Some(frame) => serde_json::to_string(&frame)
                .map_err(|e| JsValue::from_str(&format!("Failed to serialize frame: {}", e))),
            None => Err(JsValue::from_str("No active manifest loaded")),
        }
    }

    #[wasm_bindgen]
    pub fn get_total_duration(&self) -> f64 {
        self.timeline.get_total_duration()
    }

    #[wasm_bindgen]
    pub fn get_shot_count(&self) -> usize {
        self.timeline.get_shot_count()
    }

    #[wasm_bindgen]
    pub fn validate_manifest_json(&self, json_str: &str) -> String {
        match serde_json::from_str::<TrailerManifest>(json_str) {
            Ok(manifest) => {
                let shot_count = manifest.shots.len();
                let total_time: f64 = manifest.shots.iter().map(|s| s.duration_seconds).sum();
                serde_json::json!({
                    "valid": true,
                    "shot_count": shot_count,
                    "total_duration": total_time,
                    "has_ibm_audit": manifest.ibm_audit.is_some()
                }).to_string()
            }
            Err(e) => {
                serde_json::json!({
                    "valid": false,
                    "error": format!("{}", e)
                }).to_string()
            }
        }
    }

    #[wasm_bindgen]
    pub fn get_bpm_grid(&self, bpm: f64, total_duration: f64) -> Vec<f64> {
        let beat_interval = if bpm > 0.0 { 60.0 / bpm } else { 0.5 };
        let mut beats = Vec::new();
        let mut t = 0.0;
        while t <= total_duration {
            beats.push(t);
            t += beat_interval;
        }
        beats
    }

    #[wasm_bindgen]
    pub fn engine_version(&self) -> String {
        "AbsoluteCinema Rust-WASM Cinema Engine v1.0.0 (High Performance)".to_string()
    }
}
