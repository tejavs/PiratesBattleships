// Weather templates. `intensity` blends from calm (0) to the full preset (1).
// Colours are linear RGB arrays or CSS hex strings (sRGB).

const CALM_WATER = {
  deep: '#04283d', scatter: '#2bb3a0', foam: [0.92, 0.96, 0.97],
  ripples: 0.45, reflect: 1, gloss: 0, foamCoverage: 0.55,
};

const THUNDER = {
  label: 'Thunderstorm',
  intensity: 0.85,
  sky: {
    zenith: [0.03, 0.035, 0.05], horizon: [0.12, 0.14, 0.17], sunScale: 0.15, cloudCover: 0.97,
    cloudA: [0.10, 0.115, 0.14], cloudB: [0.065, 0.075, 0.095],
  },
  water: { ...CALM_WATER },
  waves: { speed: 1, chop: 0.18, length: 0.3 },
  rain: { colors: ['#c4cfdf', '#b8c4d6', '#d0d8e4'], fall: 22, length: 1.3, opacity: 1 },
  lightningPerMinute: 9,
  shipSpeed: 1,
  splash: '#f2f7fa',
  fog: 0.0022,
  haze: 0.0011,
};

export const WEATHER = {
  clear: { ...THUNDER, label: 'Clear skies', intensity: 0 },

  thunder: THUNDER,

  candy: {
    label: 'Cotton Candy Storm',
    intensity: 0.85,
    sky: {
      zenith: [0.40, 0.28, 0.72], horizon: [1.0, 0.62, 0.84], sunScale: 0.7, cloudCover: 0.82,
      cloudA: [1.0, 0.58, 0.84], cloudB: [0.55, 0.74, 1.0], // pink and baby-blue floss
    },
    // thick, glossy, slow pink slime
    water: {
      deep: '#6e0a47', scatter: '#ff5fbf', foam: [1.0, 0.8, 0.92],
      ripples: 0.22, reflect: 0.3, gloss: 1, foamCoverage: 0.72,
    },
    waves: { speed: 0.5, chop: -0.28, length: 0.45 },
    rain: { colors: ['#ff9fd6', '#9fd8ff', '#fff2fb'], fall: 8, length: 0.55, opacity: 1.6 },
    lightningPerMinute: 5,
    shipSpeed: 0.5, // sailing through goo: half speed
    splash: '#ffc2e6',
    fog: 0.0016,
    haze: 0.0008,
  },
};

WEATHER.fish = {
  label: 'Fish Storm',
  intensity: 0.8,
  sky: {
    zenith: [0.05, 0.09, 0.1], horizon: [0.24, 0.35, 0.35], sunScale: 0.35, cloudCover: 0.9,
    cloudA: [0.2, 0.3, 0.3], cloudB: [0.12, 0.2, 0.22],
  },
  water: {
    deep: '#06332e', scatter: '#2fd6a0', foam: [0.86, 1.0, 0.95],
    ripples: 0.55, reflect: 1, gloss: 0, foamCoverage: 0.6,
  },
  waves: { speed: 1.1, chop: 0.12, length: 0.15 },
  rain: { colors: ['#b9d6d0', '#a9c8c4', '#cfe3de'], fall: 20, length: 1.1, opacity: 0.8 },
  lightningPerMinute: 3,
  shipSpeed: 1,
  splash: '#e6fff6',
  fog: 0.0018,
  haze: 0.0009,
  fish: true, // koi / sharks / pufferfish rain + the sea monster (creatures/FishStorm.js)
};

export const CALM = CALM_WATER;
export const WEATHER_ORDER = ['clear', 'thunder', 'candy', 'fish'];
