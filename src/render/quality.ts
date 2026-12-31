export type QualityName = 'low' | 'medium' | 'high' | 'ultra';
export interface Quality {
  name: QualityName;
  /** Upper bound on device pixel ratio, multiplied by the player's render scale. */
  dpr: number; msaa: number; fxaa: boolean;
  /** Shadow map sizes; 0 turns the caster off. */
  sun: number; lantern: number; lanternEvery: number;
  fogSteps: number; fogScale: number; aoSamples: number; bloom: number;
  /** Fur shells for the controlled pair. */
  fur: number;
  grass: number; particles: number; /** Loose drops around waterfalls, 1 = full. */ falls: number; texSize: number; /** Texture size of the rock, walls and floors, which fill most of the picture. */ groundSize: number; /** Loose stones per square metre along the walls. */ scree: number; /** Edge crispness of the finished picture. */ sharpen: number; aniso: number;
  /** Distance at which small set dressing disappears. */
  detail: number;
  /** Terrain: extra detail layer and full wet shading. */
  richTerrain: boolean;
}
export const QUALITY: Record<QualityName, Quality> = {
  low: { name: 'low', dpr: 1, msaa: 0, fxaa: true, sun: 1024, lantern: 0, lanternEvery: 1, fogSteps: 10, fogScale: 0.25, aoSamples: 0, bloom: 4, fur: 0, grass: 1200, particles: 400, falls: 0.3, texSize: 512, groundSize: 512, scree: 0, sharpen: 0.25, aniso: 2, detail: 26, richTerrain: false },
  medium: { name: 'medium', dpr: 1, msaa: 0, fxaa: true, sun: 1536, lantern: 256, lanternEvery: 2, fogSteps: 16, fogScale: 0.5, aoSamples: 6, bloom: 5, fur: 10, grass: 6000, particles: 900, falls: 0.7, texSize: 512, groundSize: 1024, scree: 1.6, sharpen: 0.3, aniso: 4, detail: 38, richTerrain: true },
  high: { name: 'high', dpr: 1.5, msaa: 4, fxaa: false, sun: 2048, lantern: 512, lanternEvery: 1, fogSteps: 24, fogScale: 0.5, aoSamples: 9, bloom: 6, fur: 18, grass: 12000, particles: 1600, falls: 1, texSize: 1024, groundSize: 1024, scree: 3, sharpen: 0.18, aniso: 8, detail: 55, richTerrain: true },
  ultra: { name: 'ultra', dpr: 2, msaa: 4, fxaa: false, sun: 4096, lantern: 1024, lanternEvery: 1, fogSteps: 40, fogScale: 0.5, aoSamples: 14, bloom: 6, fur: 26, grass: 20000, particles: 2600, falls: 1.4, texSize: 1024, groundSize: 1024, scree: 4.5, sharpen: 0.18, aniso: 16, detail: 80, richTerrain: true },
};
export const QUALITY_NAMES: QualityName[] = ['low', 'medium', 'high', 'ultra'];
