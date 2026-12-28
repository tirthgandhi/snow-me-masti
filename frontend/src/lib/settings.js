export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    id: "low",
    label: "Low",
    blurb: "Best for integrated GPUs and old laptops.",
    dpr: 0.7,
    shadows: false,
    shadowMap: 512,
    particles: 0.35,
    scenery: 0.4,
    snowflakes: 0.4,
    terrainSegments: 36,
    antialias: false,
    postprocessing: false,
    msaa: 0,
    bloom: 0,
    environment: false,
    mist: false,
    godRays: false,
    adaptiveResolution: true,
  }),
  medium: Object.freeze({
    id: "medium",
    label: "Medium",
    blurb: "Balanced visuals with smooth frame rates.",
    dpr: 1,
    shadows: false,
    shadowMap: 1024,
    particles: 0.7,
    scenery: 0.7,
    snowflakes: 0.7,
    terrainSegments: 56,
    antialias: true,
    postprocessing: true,
    msaa: 2,
    bloom: 0.22,
    environment: true,
    mist: true,
    godRays: false,
    adaptiveResolution: true,
  }),
  high: Object.freeze({
    id: "high",
    label: "High",
    blurb: "Full shadows, snowfall and scenery density.",
    dpr: 1.25,
    shadows: true,
    shadowMap: 1024,
    particles: 1,
    scenery: 1,
    snowflakes: 1,
    terrainSegments: 72,
    antialias: true,
    postprocessing: true,
    msaa: 4,
    bloom: 0.34,
    environment: true,
    mist: true,
    godRays: true,
    adaptiveResolution: true,
  }),
  ultra: Object.freeze({
    id: "ultra",
    label: "Ultra",
    blurb: "Maximum density for gaming PCs and discrete GPUs.",
    dpr: 1.75,
    shadows: true,
    shadowMap: 2048,
    particles: 1.6,
    scenery: 1.4,
    snowflakes: 1.7,
    terrainSegments: 96,
    antialias: true,
    postprocessing: true,
    msaa: 4,
    bloom: 0.44,
    environment: true,
    mist: true,
    godRays: true,
    adaptiveResolution: true,
  }),
});

export function resolveQuality(settings) {
  const preset = QUALITY_PRESETS[settings?.quality] || QUALITY_PRESETS.high;
  const scale = Math.max(0.5, Math.min(1.5, (Number(settings?.resolutionScale) || 100) / 100));
  return { ...preset, dpr: preset.dpr * scale };
}

export const DEFAULT_SETTINGS = Object.freeze({
  quality: "high",
  resolutionScale: 100,
  fullscreen: false,
  cameraSensitivity: 50,
  mouseSensitivity: 50,
  masterVolume: 80,
  musicVolume: 55,
  effectsVolume: 85,
  vibration: true,
  uiScale: 100,
  reducedMotion: false,
});

export const SETTING_LIMITS = Object.freeze({
  cameraSensitivity: [10, 100],
  mouseSensitivity: [10, 100],
  masterVolume: [0, 100],
  musicVolume: [0, 100],
  effectsVolume: [0, 100],
  uiScale: [80, 125],
  resolutionScale: [50, 150],
});

export function cameraSensitivityFactor(settings) {
  const value = Number(settings?.cameraSensitivity ?? 50);
  return 0.45 + (Math.max(10, Math.min(100, value)) / 100) * 1.1;
}

export function mouseSensitivityFactor(settings) {
  const value = Number(settings?.mouseSensitivity ?? 50);
  return 0.35 + (Math.max(10, Math.min(100, value)) / 100) * 1.3;
}
