use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum CameraMovement {
    SlowZoomIn,
    SlowZoomOut,
    PanLeftToRight,
    PanRightToLeft,
    TiltUp,
    TiltDown,
    DutchAngleDrift,
    DollyCrash,
    Static,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CameraTransform {
    pub scale: f64,
    pub translate_x: f64, // percentage (-50.0 to 50.0)
    pub translate_y: f64, // percentage (-50.0 to 50.0)
    pub rotation: f64,    // degrees
    pub vignette_intensity: f64,
    pub chromatic_aberration: f64,
}

impl CameraMovement {
    pub fn from_str(s: &str) -> Self {
        match s.to_lowercase().replace(['-', '_'], "").as_str() {
            "slowzoomin" | "zoomin" | "pushin" => CameraMovement::SlowZoomIn,
            "slowzoomout" | "zoomout" | "pullout" => CameraMovement::SlowZoomOut,
            "panlefttoright" | "panright" => CameraMovement::PanLeftToRight,
            "panrighttoleft" | "panleft" => CameraMovement::PanRightToLeft,
            "tiltup" => CameraMovement::TiltUp,
            "tiltdown" => CameraMovement::TiltDown,
            "dutchangle" | "dutchangledrift" => CameraMovement::DutchAngleDrift,
            "dollycrash" | "whipzoom" | "crashzoom" => CameraMovement::DollyCrash,
            _ => CameraMovement::SlowZoomIn,
        }
    }
}

pub fn smooth_step(edge0: f64, edge1: f64, x: f64) -> f64 {
    let t = ((x - edge0) / (edge1 - edge0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

pub fn ease_in_out_cubic(x: f64) -> f64 {
    let x = x.clamp(0.0, 1.0);
    if x < 0.5 {
        4.0 * x * x * x
    } else {
        1.0 - (-2.0 * x + 2.0).powi(3) / 2.0
    }
}

pub fn calculate_camera_transform(
    movement: &CameraMovement,
    progress: f64, // 0.0 to 1.0
    intensity: f64, // modifier, e.g. 1.0
) -> CameraTransform {
    let p = progress.clamp(0.0, 1.0);
    let eased = smooth_step(0.0, 1.0, p);
    let cubic = ease_in_out_cubic(p);

    match movement {
        CameraMovement::SlowZoomIn => CameraTransform {
            scale: 1.0 + (0.15 * eased * intensity),
            translate_x: 0.0,
            translate_y: 0.0,
            rotation: 0.0,
            vignette_intensity: 0.35 + (0.1 * eased),
            chromatic_aberration: 0.5 * eased,
        },
        CameraMovement::SlowZoomOut => CameraTransform {
            scale: (1.18 - (0.18 * eased * intensity)).max(1.0),
            translate_x: 0.0,
            translate_y: 0.0,
            rotation: 0.0,
            vignette_intensity: 0.4 - (0.05 * eased),
            chromatic_aberration: 0.2,
        },
        CameraMovement::PanLeftToRight => CameraTransform {
            scale: 1.08,
            translate_x: -3.0 + (6.0 * cubic * intensity),
            translate_y: 0.0,
            rotation: 0.0,
            vignette_intensity: 0.35,
            chromatic_aberration: 0.3,
        },
        CameraMovement::PanRightToLeft => CameraTransform {
            scale: 1.08,
            translate_x: 3.0 - (6.0 * cubic * intensity),
            translate_y: 0.0,
            rotation: 0.0,
            vignette_intensity: 0.35,
            chromatic_aberration: 0.3,
        },
        CameraMovement::TiltUp => CameraTransform {
            scale: 1.08,
            translate_x: 0.0,
            translate_y: 3.0 - (6.0 * cubic * intensity),
            rotation: 0.0,
            vignette_intensity: 0.38,
            chromatic_aberration: 0.2,
        },
        CameraMovement::TiltDown => CameraTransform {
            scale: 1.08,
            translate_x: 0.0,
            translate_y: -3.0 + (6.0 * cubic * intensity),
            rotation: 0.0,
            vignette_intensity: 0.38,
            chromatic_aberration: 0.2,
        },
        CameraMovement::DutchAngleDrift => CameraTransform {
            scale: 1.12,
            translate_x: -1.0 + (2.0 * eased),
            translate_y: 0.0,
            rotation: -1.5 + (3.0 * eased * intensity),
            vignette_intensity: 0.45,
            chromatic_aberration: 0.6 * eased,
        },
        CameraMovement::DollyCrash => {
            // fast exponential zoom punch
            let crash_eased = p.powf(2.5);
            CameraTransform {
                scale: 1.0 + (0.35 * crash_eased * intensity),
                translate_x: 0.0,
                translate_y: 0.0,
                rotation: (p * std::f64::consts::PI * 4.0).sin() * 0.4 * crash_eased,
                vignette_intensity: 0.3 + (0.3 * crash_eased),
                chromatic_aberration: 1.2 * crash_eased,
            }
        }
        CameraMovement::Static => CameraTransform {
            scale: 1.0,
            translate_x: 0.0,
            translate_y: 0.0,
            rotation: 0.0,
            vignette_intensity: 0.3,
            chromatic_aberration: 0.1,
        },
    }
}
