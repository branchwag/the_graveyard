import { ActiveFrameInfo, TrailerManifest } from '../types/manifest.js';

// CinemaEngine type — mirrors the wasm-bindgen generated class.
// Declared here so the rest of the codebase has a type without a hard
// static import that would break Vite when wasm_pkg hasn't been built yet.
interface CinemaEngine {
  engine_version(): string;
  load_manifest_json(json: string): number;
  compute_frame_json(time: number): string;
  validate_manifest_json(json: string): string;
  get_total_duration(): number;
  get_shot_count(): number;
}

let engineInstance: CinemaEngine | null = null;
let isInitializing = false;
let initPromise: Promise<CinemaEngine> | null = null;

export async function getWasmCinemaEngine(): Promise<CinemaEngine> {
  if (engineInstance) return engineInstance;
  if (isInitializing && initPromise) return initPromise;

  isInitializing = true;
  initPromise = (async () => {
    try {
      // Dynamic import keeps Vite from resolving the path at build time —
      // the file only needs to exist when this function is actually called
      // (i.e. after `npm run build:wasm` has been run).
      const wasmModule = await import('../wasm_pkg/cinema_engine.js' as string);
      await wasmModule.default();
      engineInstance = new wasmModule.CinemaEngine() as CinemaEngine;
      console.log('🦀 [Rust WASM] Cinema Engine initialized:', engineInstance.engine_version());
      return engineInstance;
    } catch (err) {
      console.warn('🦀 [Rust WASM] WebAssembly engine unavailable — JS fallback active.', err);
      throw err;
    } finally {
      isInitializing = false;
    }
  })();

  return initPromise;
}

export class WasmTimelineBridge {
  private engine: CinemaEngine | null = null;

  public async initialize(): Promise<void> {
    try {
      this.engine = await getWasmCinemaEngine();
    } catch {
      // WASM not built yet — CinemaPlayer's JS fallback (computeJsFrameFallback) handles rendering.
      this.engine = null;
    }
  }

  public loadManifest(manifest: TrailerManifest): number {
    if (!this.engine) return 0;
    return this.engine.load_manifest_json(JSON.stringify(manifest));
  }

  public computeFrame(timeSeconds: number): ActiveFrameInfo | null {
    if (!this.engine) return null;
    try {
      return JSON.parse(this.engine.compute_frame_json(timeSeconds)) as ActiveFrameInfo;
    } catch {
      return null;
    }
  }

  public getTotalDuration(): number {
    return this.engine ? this.engine.get_total_duration() : 0;
  }

  public getShotCount(): number {
    return this.engine ? this.engine.get_shot_count() : 0;
  }
}

export const wasmBridge = new WasmTimelineBridge();
