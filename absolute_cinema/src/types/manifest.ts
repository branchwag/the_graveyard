export interface CameraTransform {
  scale: number;
  translate_x: number;
  translate_y: number;
  rotation: number;
  vignette_intensity: number;
  chromatic_aberration: number;
}

export interface AudioStemLevels {
  voiceover_gain: number;
  music_gain: number;
  ambience_gain: number;
  sfx_gain: number;
  lowpass_cutoff: number;
  should_trigger_braam: boolean;
  should_trigger_whoosh: boolean;
}

export type ActType = 'Teaser' | 'Setup' | 'Escalation' | 'Climax' | 'TitleDrop';
export type CameraMovementType = 
  | 'SlowZoomIn' 
  | 'SlowZoomOut' 
  | 'PanLeftToRight' 
  | 'PanRightToLeft' 
  | 'TiltUp' 
  | 'TiltDown' 
  | 'DutchAngleDrift' 
  | 'DollyCrash' 
  | 'Static';

export type TransitionType = 'Cut' | 'FadeToBlack' | 'CrossFade' | 'WhipPan' | 'Glitch';
export type ColorGradeType = 'teal-orange' | 'noir-monochrome' | 'neon-cyberpunk' | 'warm-golden' | 'cold-dystopian';

export interface ShotManifest {
  id: string;
  index: number;
  title: string;
  act: ActType;
  duration_seconds: number;
  visual_prompt: string;
  image_url?: string;
  camera_movement: CameraMovementType;
  transition_in: TransitionType;
  transition_duration: number;
  voiceover_text?: string;
  voiceover_audio_url?: string;
  voiceover_start_offset: number;
  voiceover_duration: number;
  subtitle_text?: string;
  sound_fx_cue?: string;
  mood: string;
  color_grade: ColorGradeType;
  lighting_notes?: string;
  sound_design_notes?: string;
}

export interface IbmAuditSummary {
  approved: boolean;
  pacing_score: number;        // 0 to 100
  narrative_flow_score: number; // 0 to 100
  rating_compliance: string;   // e.g. "PG-13 (Approved)", "R (Contains high tension)"
  auditor_notes: string[];
  audio_sync_recommendations: string[];
  continuity_flags: string[];
  model_used: string;          // e.g. "ibm/granite-3-8b-instruct" or "ibm/granite-13b-chat"
  audit_timestamp: string;
}

export interface StoryBeatAnalysis {
  project_title: string;
  logline: string;
  genre: string;
  target_mpaa_rating: string;
  core_theme: string;
  dramatic_question: string;
  visual_style: string;
  soundscape_theme: string;
  bpm: number;
  key_motifs: string[];
  acts: {
    act: ActType;
    purpose: string;
    target_duration_seconds: number;
    emotional_tone: string;
  }[];
}

export type AgentMode = 'live' | 'heuristic';

export interface PipelineAgentStatus {
  name: string;
  mode: AgentMode;
  /** Human-readable detail, e.g. model name or reason for fallback. */
  detail: string;
}

export interface PipelineReport {
  agents: PipelineAgentStatus[];
  /** True when every agent ran in live mode (no fallbacks). */
  all_live: boolean;
}

export interface TrailerManifest {
  project_title: string;
  logline: string;
  genre: string;
  mpaa_rating: string;
  target_runtime_seconds: number;
  bpm: number;
  audio_theme: string;
  shots: ShotManifest[];
  ibm_audit?: IbmAuditSummary;
  story_analysis?: StoryBeatAnalysis;
  created_at?: string;
  /** Set by the server when Google Cloud TTS was unavailable for all shots. */
  voiceover_synthesis_failed?: boolean;
  /** Human-readable reason voiceover synthesis failed (e.g. missing key vs quota exhaustion). */
  voiceover_synthesis_failure_reason?: string;
  /** Set by the server when Gemini image generation was unavailable for all shots (procedural artboards used instead). */
  image_synthesis_failed?: boolean;
  /** Human-readable reason image synthesis failed (e.g. missing key vs quota exhaustion). */
  image_synthesis_failure_reason?: string;
  /** Describes which agents ran live vs fell back to heuristics. */
  pipeline_report?: PipelineReport;
}

export interface ActiveFrameInfo {
  current_time: number;
  total_duration: number;
  active_shot_index: number;
  total_shots: number;
  shot_progress: number;
  is_transitioning: boolean;
  transition_type: string;
  transition_progress: number;
  current_image_url: string;
  next_image_url?: string;
  camera_transform: CameraTransform;
  audio_mix: AudioStemLevels;
  active_subtitle?: string;
  active_voiceover_audio?: string;
  active_act: string;
  color_grade: string;
  timecode_str: string;
}

export type PipelineStage = 
  | 'idle' 
  | 'story_analysis' 
  | 'director_planning' 
  | 'ibm_audit' 
  | 'asset_synthesis' 
  | 'wasm_compilation' 
  | 'ready' 
  | 'error';

export interface AgentStepLog {
  id: string;
  timestamp: string;
  agentName: 'Gemini Story Beat Agent' | 'Gemini Director Agent' | 'IBM watsonx Granite Auditor' | 'Asset Synthesis Engine' | 'Rust WASM Compositor';
  badgeType: 'google' | 'ibm' | 'rust' | 'system';
  action: string;
  details?: any;
  status: 'running' | 'complete' | 'warning' | 'error';
}
