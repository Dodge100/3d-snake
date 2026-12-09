(() => {
  'use strict';

  const canvas = document.getElementById('game-canvas');
  const fatalError = document.getElementById('fatal-error');

  if (!window.THREE || !THREE.RoundedBoxGeometry) {
    if (fatalError) fatalError.hidden = false;
    return;
  }

  THREE.ColorManagement.legacyMode = false;

  const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── Content registry ───────────────────────────────────────────────
  // All game content (modes, themes, speeds, fruit rules, looks) comes from
  // JSON packs merged by content-loader.js. Nothing below hardcodes a mode.
  const content = window.SnakeContent && window.SnakeContent.registry;
  if (!content) {
    if (fatalError) fatalError.hidden = false;
    return;
  }

  // These are re-bound by reloadContent(), so a pack can be registered after
  // startup and take effect without a page reload.
  let TUNING;
  let DEFAULTS;
  let DEFAULT_SIZE;
  let MIN_SIZE;
  let MAX_SIZE;
  let BASE_TICK;
  let MIN_TICK;
  let LEVEL_EVERY;
  let LEVEL_TICK_STEP;
  let MAX_QUEUE;
  let MAX_PIXEL_RATIO;
  let MAX_TICK_CATCH_UP;
  let FRUIT_COUNT_MIN;
  let FRUIT_COUNT_MAX;
  let EFFECTS;
  let MODES;
  let THEMES;
  let SPEEDS;
  let SPEED_ORDER;
  let BODY_STYLES;
  let PATTERNS;
  let FRUIT_RULES;
  let FRUIT_RULE_IDS;
  let DEATH_MESSAGES;
  let KEY_ACTIONS;
  let LEGACY_COLORS;
  let DEFAULT_SNAKE_COLORS;
  let COLORS;

  const HIGH_SCORE_KEY = 'snake3d.highScore';
  const MUTED_KEY = 'snake3d.muted';
  const CAMERA_KEY = 'snake3d.camera';
  const SETTINGS_KEY = 'snake3d.settings';
  const CAMERA_MODES = ['static', 'first', 'chase'];
  const CAMERA_LOOK = {
    static: { grid: 0.16, edge: 0.6 },
    first: { grid: 0.34, edge: 0.82 },
    chase: { grid: 0.2, edge: 0.66 }
  };

  function colorNumber(hex) {
    return window.SnakeContent.hexToNumber(hex);
  }

  // Bind every registry-derived table from the current content registry.
  // Called once at startup and again whenever a pack is registered later.
  function bindContent() {
    const registry = window.SnakeContent && window.SnakeContent.registry;
    if (!registry) return false;

    TUNING = registry.tuning;
    DEFAULTS = registry.defaults;

    DEFAULT_SIZE = { x: DEFAULTS.size[0], y: DEFAULTS.size[1], z: DEFAULTS.size[2] };
    MIN_SIZE = TUNING.minSize;
    MAX_SIZE = TUNING.maxSize;
    BASE_TICK = TUNING.baseTick;
    MIN_TICK = TUNING.minTick;
    LEVEL_EVERY = TUNING.levelEvery;
    LEVEL_TICK_STEP = TUNING.levelTickStep;
    MAX_QUEUE = TUNING.maxQueue;
    MAX_PIXEL_RATIO = TUNING.maxPixelRatio;
    MAX_TICK_CATCH_UP = TUNING.maxTickCatchUp;
    FRUIT_COUNT_MIN = TUNING.fruitCountMin;
    FRUIT_COUNT_MAX = TUNING.fruitCountMax;

    EFFECTS = registry.effects;
    MODES = registry.modesById;
    THEMES = registry.themesById;
    SPEEDS = registry.speedsById;
    SPEED_ORDER = registry.speedOrder;
    BODY_STYLES = registry.bodyStylesById;
    PATTERNS = registry.patternsById;
    FRUIT_RULES = registry.fruitRules;
    FRUIT_RULE_IDS = FRUIT_RULES.map((rule) => rule.id);
    DEATH_MESSAGES = registry.deathMessages;
    KEY_ACTIONS = registry.keymap;
    LEGACY_COLORS = registry.legacyColors;

    DEFAULT_SNAKE_COLORS = {
      head: DEFAULTS.headColor,
      main: DEFAULTS.mainColor,
      accent: DEFAULTS.accentColor
    };

    COLORS = {
      background: 0x17171c,
      floor: 0x131318,
      ring: 0x4a3a52,
      gridX: 0x5a5164,
      gridY: 0x5a5164,
      gridZ: 0x5a5164,
      edge: 0xffd6d8,
      apple: colorNumber(registry.palette.apple),
      appleEmissive: colorNumber(registry.palette.appleEmissive),
      leaf: colorNumber(registry.palette.leaf),
      stem: colorNumber(registry.palette.stem),
      particleA: colorNumber(registry.palette.particleA),
      particleB: colorNumber(registry.palette.particleB),
      particleC: colorNumber(registry.palette.particleC),
      particleD: colorNumber(registry.palette.particleD)
    };
    return true;
  }

  if (!bindContent()) {
    if (fatalError) fatalError.hidden = false;
    return;
  }

  // The live registry (re-read on demand so late packs are visible).
  function registry() {
    return window.SnakeContent && window.SnakeContent.registry;
  }

  // Legacy Blender presets, kept only so saved settings migrate cleanly.
  const LEGACY_MODE_MIXES = Object.freeze({
    wallPoison: ['wall', 'poison'],
    wallMines: ['wall', 'minesweeper'],
    wingedMagnet: ['winged', 'magnet'],
    shieldArrow: ['shield', 'arrow'],
    gateBridge: ['gate', 'bridge'],
    portalWall: ['portal', 'wall'],
    twinStatue: ['twin', 'statue'],
    random: []
  });

  const TIME_KEY = 'snake3d.bestTimes';

  const settings = loadSettings();

  const els = {
    score: document.getElementById('score-value'),
    best: document.getElementById('best-value'),
    level: document.getElementById('level-value'),
    pauseButton: document.getElementById('pause-button'),
    soundButton: document.getElementById('sound-button'),
    cameraButton: document.getElementById('camera-button'),
    startButton: document.getElementById('start-button'),
    resumeButton: document.getElementById('resume-button'),
    restartButton: document.getElementById('restart-button'),
    startBest: document.getElementById('start-best'),
    finalScore: document.getElementById('final-score'),
    finalBest: document.getElementById('final-best'),
    finalLevel: document.getElementById('final-level'),
    overReason: document.getElementById('over-reason'),
    newBest: document.getElementById('new-best'),
    startOverlay: document.getElementById('start-overlay'),
    pauseOverlay: document.getElementById('pause-overlay'),
    overOverlay: document.getElementById('over-overlay'),
    startPanel: document.getElementById('start-panel'),
    menuButton: document.getElementById('menu-button'),
    overSettingsButton: document.getElementById('over-settings-button'),
    quickRestart: document.getElementById('quick-restart'),
    quickScore: document.getElementById('quick-score'),
    quickRestartButton: document.getElementById('quick-restart-button'),
    quickSettingsButton: document.getElementById('quick-settings-button'),
    sizeInputs: {
      x: document.getElementById('size-x'),
      y: document.getElementById('size-y'),
      z: document.getElementById('size-z')
    },
    settingGroups: Array.from(document.querySelectorAll('[data-setting]')),
    gridToggle: document.getElementById('grid-toggle'),
    deathToggle: document.getElementById('death-toggle'),
    headColorInput: document.getElementById('head-color'),
    mainColorInput: document.getElementById('main-color'),
    accentColorInput: document.getElementById('accent-color'),
    speedSlider: document.getElementById('speed-slider'),
    speedFill: document.getElementById('speed-fill'),
    speedReadout: document.getElementById('speed-readout'),
    fruitCountInput: document.getElementById('fruit-count'),
    fruitAmountField: document.getElementById('fruit-amount-field'),
    modsGrid: document.querySelector('.mods[data-setting="mode"]'),
    modsSummary: document.getElementById('mods-summary'),
    presetRow: document.getElementById('preset-row'),
    fruitRuleGroup: document.querySelector('[data-setting="fruitRule"]'),
    bodyGroup: document.querySelector('[data-setting="body"]'),
    patternGroup: document.querySelector('[data-setting="pattern"]'),
    themeGrid: document.querySelector('[data-setting="theme"]'),
    sizePresetRow: document.getElementById('size-preset-row'),
    speedTicks: document.getElementById('speed-ticks'),
    timerStat: document.getElementById('timer-stat'),
    timerDivider: document.getElementById('timer-divider'),
    timerValue: document.getElementById('timer-value'),
    flash: document.getElementById('screen-flash'),
    live: document.getElementById('live-region'),
    touchButtons: Array.from(document.querySelectorAll('[data-direction]'))
  };

  const overlays = [els.startOverlay, els.pauseOverlay, els.overOverlay];

  const INITIAL_DIRECTION = Object.freeze({ x: 0, y: 0, z: -1 });
  const INITIAL_UP = Object.freeze({ x: 0, y: 1, z: 0 });

  // The six outward normals of a cube. The shield effect closes most of them so
  // the fruit sits inside a cage and can only be reached through open faces.
  const SHIELD_NORMALS = Object.freeze([
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 }
  ]);

  let renderer;
  let scene;
  let camera;
  let cameraTarget;
  let cameraMode = readCameraMode();
  let cameraDistance = 24;
  let chaseBack = 3.2;
  let chaseHeight = 2.9;
  let chaseLookAhead = 2.8;
  let cameraReady = false;
  let cameraSnap = true;
  const staticDirection = new THREE.Vector3(0.82, 0.62, 1.0).normalize();
  const UP_AXIS = new THREE.Vector3(0, 1, 0);
  const pointerTarget = { x: 0, y: 0 };
  const pointerCurrent = { x: 0, y: 0 };
  let swipe = null;

  let arenaGroup;
  let arenaEdgeMaterials = [];
  let arenaGrid = null;
  let arenaGridMaterial = null;
  let arenaFaceGrid = null;
  let arenaFaceGridMaterial = null;
  let arenaPanels = null;
  let arenaPanelMaterial = null;

  let floorMesh = null;

  let snakeGroup;
  let snakeMeshes = [];
  let snakeFrom = [];
  let snakeTo = [];
  let snakeVisualPoints = [];
  let headMesh = null;
  let headLight = null;
  // Shared shader uniforms for light mode. Every scene material is patched to
  // fade to black with distance from the snake's head, so the lit bubble stays
  // centred on the head in every camera mode instead of on the camera.
  const headMask = {
    pos: { value: new THREE.Vector3() },
    near: { value: 1.2 },
    far: { value: 3.4 },
    on: { value: 0 }
  };
  const headMaskPatched = new WeakSet();
  let bodyGeometry;
  let headGeometry;
  let bodyMaterial;
  let headMaterial;
  let accentMaterial;
  let tongueMaterial;
  let bodyTexture = null;
  let eyeGeometry;
  let pupilGeometry;
  let glintGeometry;
  let eyeMaterial;
  let pupilMaterial;
  let glintMaterial;
  let serpentGroup = null;
  let serpentBodyMesh = null;
  let serpentTail = null;
  let serpentCapGeometry = null;
  let serpentBlobGeometry = null;
  let serpentTongue = null;
  let serpentNeedsUpdate = true;
  let serpentChainCount = 0;
  let skinPreviewActive = false;
  let skinPreviewBlend = 0;

  let foodRoot;
  let foodLight;
  let fruitId = 1;
  let fruitMeshes = [];
  let wallRoot;
  let wallMeshes = new Map();
  let wallMaterial;
  let statueMaterial;
  let hotdogMaterial;
  let modeRoot;
  let modeMeshes = {};
  let modeAssets = {};
  let arenaLighting = null;

  let particleGroup;
  let burstParticles = [];
  let burstActive = false;
  let burstAge = 0;
  let burstBox;
  let burstBoxAge = 0;

  let snakePulse = 0;
  let arenaPulse = 0;
  let lightBoost = 0;
  let shake = 0;
  let flashTimer = null;
  let overlayTimer = null;
  let lastFrameTime = performance.now();
  let elapsed = 0;
  let debugTicksPaused = false;

  const headTargetQuat = new THREE.Quaternion();
  const tmpRight = new THREE.Vector3();
  const tmpUp = new THREE.Vector3();
  const tmpBack = new THREE.Vector3();
  const tmpMatrix = new THREE.Matrix4();
  const tmpForward = new THREE.Vector3();
  const tmpCameraUp = new THREE.Vector3();
  const chasePosition = new THREE.Vector3();
  const chaseLook = new THREE.Vector3();
  const chaseUp = new THREE.Vector3();
  const chaseDesiredPosition = new THREE.Vector3();
  const chaseDesiredLook = new THREE.Vector3();
  const chaseDesiredUp = new THREE.Vector3();
  const previewCenter = new THREE.Vector3();
  const previewTarget = new THREE.Vector3();
  const previewDirection = new THREE.Vector3();

  const game = {
    phase: 'start',
    snake: [],
    previousSnake: [],
    snakeBreaks: [],
    direction: { x: 0, y: 0, z: -1 },
    up: { x: 0, y: 1, z: 0 },
    right: { x: 1, y: 0, z: 0 },
    queue: [],
    food: { x: 0, y: 0, z: 0 },
    fruits: [],
    walls: [],
    mirrorSnake: [],
    modeState: emptyModeState(),
    score: 0,
    level: 1,
    foodEaten: 0,
    interval: BASE_TICK,
    tickElapsed: 0,
    lastProgress: 0,
    tickCount: 0,
    dimension: 0,
    poisonTicks: 0,
    turnLock: 0,
    runTime: 0,
    best: Math.max(0, Math.floor(Number(readStorage(HIGH_SCORE_KEY, '0')) || 0)),
    bestTimes: readBestTimes(),
    newBest: false
  };

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.muted = readStorage(MUTED_KEY, 'false') === 'true';
    }

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }

      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return null;

      try {
        this.ctx = new AudioContextClass();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.58;
        this.master.connect(this.ctx.destination);
      } catch (error) {
        this.ctx = null;
        this.master = null;
        return null;
      }

      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    setMuted(value) {
      this.muted = Boolean(value);
      writeStorage(MUTED_KEY, this.muted ? 'true' : 'false');
    }

    tone(frequency, duration, type, volume, delay, endFrequency) {
      if (this.muted) return;
      const ctx = this.unlock();
      if (!ctx || !this.master) return;

      const start = ctx.currentTime + (delay || 0);
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();

      oscillator.type = type || 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      if (endFrequency) {
        oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      oscillator.connect(gain);
      gain.connect(this.master);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.03);
    }

    click() {
      this.tone(360, 0.055, 'sine', 0.035, 0);
    }

    start() {
      this.tone(392, 0.12, 'triangle', 0.05, 0);
      this.tone(523.25, 0.14, 'triangle', 0.05, 0.09);
      this.tone(659.25, 0.22, 'triangle', 0.05, 0.18);
    }

    eat() {
      this.tone(660, 0.07, 'triangle', 0.05, 0);
      this.tone(990, 0.1, 'sine', 0.045, 0.045);
    }

    levelUp() {
      this.tone(523.25, 0.1, 'triangle', 0.05, 0);
      this.tone(659.25, 0.1, 'triangle', 0.05, 0.07);
      this.tone(783.99, 0.18, 'triangle', 0.05, 0.14);
    }

    poison() {
      this.tone(190, 0.18, 'sawtooth', 0.035, 0, 110);
      this.tone(140, 0.24, 'triangle', 0.03, 0.08, 80);
    }

    gameOver() {
      this.tone(240, 0.45, 'sawtooth', 0.045, 0, 90);
      this.tone(160, 0.6, 'triangle', 0.045, 0.08, 65);
    }
  }

  const sound = new SoundEngine();

  function readStorage(key, fallback) {
    try {
      const value = window.localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function readCameraMode() {
    const stored = readStorage(CAMERA_KEY, 'static');
    return CAMERA_MODES.includes(stored) ? stored : 'static';
  }

  function readBestTimes() {
    try {
      const parsed = JSON.parse(readStorage(TIME_KEY, '{}'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function emptyModeState() {
    return {
      key: null,
      crate: null,
      target: null,
      gates: [],
      bridges: [],
      arrows: [],
      mines: [],
      shields: [],
      diceRoll: 0,
      mineTimer: 0,
      mineCell: null
    };
  }

  function bestTimeKey() {
    return [
      settings.modes.slice().sort().join('+') || 'classic',
      settings.fruitRule,
      settings.fruitCount,
      settings.sizeX + 'x' + settings.sizeY + 'x' + settings.sizeZ
    ].join(':');
  }

  function formatTime(milliseconds) {
    const total = Math.max(0, Math.floor(milliseconds));
    const minutes = Math.floor(total / 60000);
    const seconds = Math.floor((total % 60000) / 1000);
    const tenths = Math.floor((total % 1000) / 100);
    return String(minutes).padStart(2, '0') + ':' +
      String(seconds).padStart(2, '0') + '.' + tenths;
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (error) {
      // Storage can be blocked in private or local file contexts.
    }
  }

  function sanitizeSize(value, fallback) {
    const number = Math.round(Number(value));
    if (!Number.isFinite(number)) return fallback;
    return clamp(number, MIN_SIZE, MAX_SIZE);
  }

  function normalizeHex(value, fallback) {
    const text = String(value || '').trim();
    return /^#[0-9a-f]{6}$/i.test(text) ? text.toLowerCase() : fallback;
  }

  function normalizeSpeed(value) {
    if (SPEEDS[value]) return value;
    const legacy = { slow: 'x06', normal: 'x10', fast: 'x15' };
    if (legacy[value] && SPEEDS[legacy[value]]) return legacy[value];
    return SPEEDS[DEFAULTS.speed] ? DEFAULTS.speed : SPEED_ORDER[0];
  }

  function normalizeFruitCount(value, fallback) {
    const number = Math.round(Number(value));
    if (Number.isFinite(number)) return clamp(number, FRUIT_COUNT_MIN, FRUIT_COUNT_MAX);
    const safeFallback = Math.round(Number(fallback));
    return Number.isFinite(safeFallback)
      ? clamp(safeFallback, FRUIT_COUNT_MIN, FRUIT_COUNT_MAX)
      : FRUIT_COUNT_MIN;
  }

  function normalizeFruitRule(value) {
    return FRUIT_RULE_IDS.includes(value) ? value : defaultFruitRuleId();
  }

  function defaultFruitRuleId() {
    return FRUIT_RULES.some((rule) => rule.id === DEFAULTS.fruitRule)
      ? DEFAULTS.fruitRule
      : (FRUIT_RULES[0] && FRUIT_RULES[0].id) || 'amount';
  }

  // The fruit rule whose label owns the count field (Amount by default).
  function countFruitRuleId() {
    const rule = FRUIT_RULES.find((item) => item.hasCount);
    return rule ? rule.id : defaultFruitRuleId();
  }

  function defaultThemeId() {
    return THEMES[DEFAULTS.theme] ? DEFAULTS.theme : (registry().themes[0] && registry().themes[0].id);
  }

  function defaultBodyId() {
    return BODY_STYLES[DEFAULTS.body] ? DEFAULTS.body : (registry().bodyStyles[0] && registry().bodyStyles[0].id);
  }

  function defaultPatternId() {
    return PATTERNS[DEFAULTS.pattern] ? DEFAULTS.pattern : (registry().patterns[0] && registry().patterns[0].id);
  }

  // Classic is the "no mods" sentinel: it is never stored alongside real modes.
  function classicModeId() {
    return MODES.classic ? 'classic' : null;
  }

  function isClassicOnly(list) {
    const classic = classicModeId();
    return !classic || !list.length || (list.length === 1 && list[0] === classic);
  }

  // Modes are a set, not a single choice. Any combination can be active at
  // once, and an empty set means plain Classic.
  function sanitizeModeKey(key) {
    if (typeof key !== 'string') return null;
    if (!Object.prototype.hasOwnProperty.call(MODES, key)) return null;
    if (key === classicModeId()) return null;
    return key;
  }

  function normalizeModeList(list) {
    const seen = [];
    (Array.isArray(list) ? list : []).forEach((key) => {
      const clean = sanitizeModeKey(key);
      if (clean && seen.indexOf(clean) === -1) seen.push(clean);
    });
    return seen.length ? seen : [classicModeId() || (registry().modes[0] && registry().modes[0].id)];
  }

  function normalizeModes(stored) {
    if (Array.isArray(stored.modes)) return normalizeModeList(stored.modes);

    // Migrate the old single-mode settings, including Blender presets.
    if (stored.mode === 'blender') {
      const preset = LEGACY_MODE_MIXES[stored.blenderMix];
      if (preset && preset.length) return normalizeModeList(preset);
      return normalizeModeList([]);
    }
    return normalizeModeList(stored.mode ? [stored.mode] : []);
  }

  function loadSettings() {
    let stored = {};
    try {
      stored = JSON.parse(readStorage(SETTINGS_KEY, '{}')) || {};
    } catch (error) {
      stored = {};
    }

    const legacyMain = LEGACY_COLORS[stored.color] || DEFAULT_SNAKE_COLORS.main;
    const legacyFruitRule = FRUIT_RULE_IDS.includes(stored.fruitCount)
      ? stored.fruitCount
      : null;
    const amountRule = countFruitRuleId();

    return {
      sizeX: sanitizeSize(stored.sizeX, DEFAULT_SIZE.x),
      sizeY: sanitizeSize(stored.sizeY, DEFAULT_SIZE.y),
      sizeZ: sanitizeSize(stored.sizeZ, DEFAULT_SIZE.z),
      speed: normalizeSpeed(stored.speed),
      modes: normalizeModes(stored),
      fruitCount: normalizeFruitCount(legacyFruitRule ? 1 : stored.fruitCount, DEFAULTS.fruitCount),
      fruitRule: normalizeFruitRule(stored.fruitRule || legacyFruitRule || amountRule),
      timer: stored.timer === true,
      body: BODY_STYLES[stored.body] ? stored.body : defaultBodyId(),
      pattern: PATTERNS[stored.pattern] ? stored.pattern : defaultPatternId(),
      headColor: normalizeHex(stored.headColor, DEFAULT_SNAKE_COLORS.head),
      mainColor: normalizeHex(stored.mainColor, legacyMain),
      accentColor: normalizeHex(stored.accentColor, DEFAULT_SNAKE_COLORS.accent),
      theme: THEMES[stored.theme] ? stored.theme : defaultThemeId(),
      grid: stored.grid !== false,
      deathPopup: stored.deathPopup !== false
    };
  }

  function saveSettings() {
    writeStorage(SETTINGS_KEY, JSON.stringify(settings));
  }

  function getSettingsSnapshot() {
    return {
      sizeX: settings.sizeX,
      sizeY: settings.sizeY,
      sizeZ: settings.sizeZ,
      speed: settings.speed,
      modes: settings.modes.slice(),
      fruitCount: settings.fruitCount,
      fruitRule: settings.fruitRule,
      timer: settings.timer,
      body: settings.body,
      pattern: settings.pattern,
      headColor: settings.headColor,
      mainColor: settings.mainColor,
      accentColor: settings.accentColor,
      theme: settings.theme,
      grid: settings.grid,
      deathPopup: settings.deathPopup
    };
  }

  function currentTheme() {
    const theme = THEMES[settings.theme] || THEMES[defaultThemeId()];
    if (!theme) return {};
    if (theme.flat) return theme.flat;
    // Flatten { id, label, swatch, colors:{...} } into { ...colors } once, so
    // every caller can keep reading theme.background / theme.gridY directly.
    const flat = { id: theme.id, label: theme.label, swatch: theme.swatch };
    Object.keys(theme.colors || {}).forEach((key) => {
      flat[key] = theme.colors[key];
    });
    theme.flat = flat;
    return flat;
  }

  function currentSpeed() {
    return SPEEDS[settings.speed] || SPEEDS[DEFAULTS.speed] || SPEEDS[SPEED_ORDER[0]];
  }

  function pixelRatioLimit() {
    return MAX_PIXEL_RATIO;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function damp(current, target, speed, dt) {
    return current + (target - current) * (1 - Math.exp(-speed * dt));
  }

  function easeOutBack(value) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const shifted = value - 1;
    return 1 + c3 * shifted * shifted * shifted + c1 * shifted * shifted;
  }

  function cloneCell(cell) {
    return { x: cell.x, y: cell.y, z: cell.z };
  }

  function sameCell(a, b) {
    return a.x === b.x && a.y === b.y && a.z === b.z;
  }

  function cellDistance(a, b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z);
  }

  function dotVector(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  function crossVector(a, b) {
    return {
      x: a.y * b.z - a.z * b.y,
      y: a.z * b.x - a.x * b.z,
      z: a.x * b.y - a.y * b.x
    };
  }

  function negateVector(v) {
    return { x: -v.x, y: -v.y, z: -v.z };
  }

  function snapComponent(value) {
    if (value > 0.5) return 1;
    if (value < -0.5) return -1;
    return 0;
  }

  function normalizeFrame(frame) {
    const direction = {
      x: snapComponent(frame.direction.x),
      y: snapComponent(frame.direction.y),
      z: snapComponent(frame.direction.z)
    };
    const up = {
      x: snapComponent(frame.up.x),
      y: snapComponent(frame.up.y),
      z: snapComponent(frame.up.z)
    };
    return {
      direction,
      up,
      right: crossVector(direction, up)
    };
  }

  function currentFrame() {
    return {
      direction: cloneCell(game.direction),
      up: cloneCell(game.up),
      right: cloneCell(game.right)
    };
  }

  function steerFrame(frame, action) {
    const direction = frame.direction;
    const up = frame.up;
    const right = frame.right;
    let nextDirection;
    let nextUp;
    let nextRight;

    if (action === 'left') {
      nextDirection = negateVector(right);
      nextUp = up;
      nextRight = crossVector(nextDirection, nextUp);
    } else if (action === 'right') {
      nextDirection = right;
      nextUp = up;
      nextRight = crossVector(nextDirection, nextUp);
    } else if (action === 'up') {
      nextDirection = up;
      nextRight = right;
      nextUp = crossVector(nextRight, nextDirection);
    } else if (action === 'down') {
      nextDirection = negateVector(up);
      nextRight = right;
      nextUp = crossVector(nextRight, nextDirection);
    } else {
      return normalizeFrame(frame);
    }

    return normalizeFrame({
      direction: nextDirection,
      up: nextUp,
      right: nextRight
    });
  }

  function applySteer(action) {
    const next = steerFrame(currentFrame(), action);
    game.direction = next.direction;
    game.up = next.up;
    game.right = next.right;
  }

  function applyFrameToQuaternion(frame, target) {
    tmpRight.set(frame.right.x, frame.right.y, frame.right.z);
    tmpUp.set(frame.up.x, frame.up.y, frame.up.z);
    tmpBack.set(-frame.direction.x, -frame.direction.y, -frame.direction.z);
    tmpMatrix.makeBasis(tmpRight, tmpUp, tmpBack);
    target.setFromRotationMatrix(tmpMatrix);
    return target;
  }

  function cellWorld(cell) {
    return new THREE.Vector3(
      cell.x - (settings.sizeX - 1) / 2,
      cell.y - (settings.sizeY - 1) / 2,
      cell.z - (settings.sizeZ - 1) / 2
    );
  }

  function fruitWorldPosition(fruit) {
    return cellWorld(fruit.pos || fruit.cell);
  }

  function isInside(cell) {
    return cell.x >= 0 && cell.x < settings.sizeX &&
      cell.y >= 0 && cell.y < settings.sizeY &&
      cell.z >= 0 && cell.z < settings.sizeZ;
  }

  function wrapCell(cell) {
    const wrapped = cloneCell(cell);
    if (wrapped.x < 0) wrapped.x = settings.sizeX - 1;
    else if (wrapped.x >= settings.sizeX) wrapped.x = 0;
    if (wrapped.y < 0) wrapped.y = settings.sizeY - 1;
    else if (wrapped.y >= settings.sizeY) wrapped.y = 0;
    if (wrapped.z < 0) wrapped.z = settings.sizeZ - 1;
    else if (wrapped.z >= settings.sizeZ) wrapped.z = 0;
    return wrapped;
  }

  function getIntervalForLevel(level) {
    const base = Math.max(MIN_TICK, BASE_TICK - (level - 1) * LEVEL_TICK_STEP);
    return base / currentSpeed().scale;
  }

  function announce(message) {
    if (!els.live) return;
    els.live.textContent = '';
    window.setTimeout(() => {
      els.live.textContent = message;
    }, 40);
  }

  function showFatal() {
    overlays.forEach((overlay) => {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
    });
    if (fatalError) fatalError.hidden = false;
  }

  function init() {
    try {
      initScene();
      initEnvironment();
      initArena();
      initSnakeAssets();
      initFood();
      initWalls();
      initModeVisuals();
      initParticles();
      initUI();
      resetGame();
      showStart();
      bindEvents();
      onResize();
      lastFrameTime = performance.now();
      requestAnimationFrame(frame);
      exposeDebugTools();
    } catch (error) {
      console.error('Snake 3D could not start.', error);
      showFatal();
    }
  }

  function initScene() {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioLimit()));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.shadowMap.enabled = false;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(currentTheme().background, 1);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(currentTheme().background);
    scene.fog = new THREE.Fog(currentTheme().background, 55, 165);

    camera = new THREE.PerspectiveCamera(38, 1, 0.05, 220);
    cameraTarget = new THREE.Vector3(0, 0, 0);

    const hemisphere = new THREE.HemisphereLight(0xffe6e6, 0x121018, 0.72);
    scene.add(hemisphere);

    const keyLight = new THREE.DirectionalLight(0xfff2d7, 1.24);
    keyLight.position.set(9, 17, 11);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc9a8ff, 0.42);
    fillLight.position.set(-12, 8, -6);
    scene.add(fillLight);

    const rimLight = new THREE.PointLight(0xff5a62, 1.0, 34, 2);
    rimLight.position.set(-10, 7, -11);
    scene.add(rimLight);

    const underLight = new THREE.PointLight(0x8f6bff, 0.9, 24, 2);
    underLight.position.set(0, -7, 0);
    scene.add(underLight);

    const coreLight = new THREE.PointLight(0xffb8bc, 0.5, 16, 2);
    coreLight.position.set(0, 2, 0);
    scene.add(coreLight);

    arenaLighting = {
      hemisphere,
      keyLight,
      fillLight,
      rimLight,
      underLight,
      coreLight
    };

    updateCameraProjection();
    cameraReady = true;
    updateCamera(0.016, 0);
  }

  // The scene stays deliberately bare: one flat floor and the board. No
  // starfield, no drifting motes, no decorative rings.
  function initEnvironment() {
    const theme = currentTheme();
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: theme.floor,
      roughness: 1,
      metalness: 0
    });
    floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), floorMaterial);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -7.6;
    scene.add(floorMesh);
  }

  function disposeArena() {
    if (!arenaGroup) return;

    scene.remove(arenaGroup);
    const geometries = new Set();
    const materials = new Set();

    arenaGroup.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (!object.material) return;
      if (Array.isArray(object.material)) {
        object.material.forEach((material) => materials.add(material));
      } else {
        materials.add(object.material);
      }
    });

    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());

    arenaGroup = null;
    arenaEdgeMaterials = [];
    arenaGrid = null;
    arenaGridMaterial = null;
    arenaFaceGrid = null;
    arenaFaceGridMaterial = null;
    arenaPanels = null;
    arenaPanelMaterial = null;
  }

  function initArena() {
    const theme = currentTheme();
    const width = settings.sizeX;
    const height = settings.sizeY;
    const depth = settings.sizeZ;
    const halfX = width / 2;
    const halfY = height / 2;
    const halfZ = depth / 2;

    arenaGroup = new THREE.Group();
    scene.add(arenaGroup);

    const positions = [];
    const colors = [];
    const colorX = new THREE.Color(theme.gridX);
    const colorY = new THREE.Color(theme.gridY);
    const colorZ = new THREE.Color(theme.gridZ);

    function addLine(ax, ay, az, bx, by, bz, color) {
      positions.push(ax, ay, az, bx, by, bz);
      colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }

    for (let y = 0; y <= height; y += 1) {
      for (let z = 0; z <= depth; z += 1) {
        addLine(-halfX, -halfY + y, -halfZ + z, halfX, -halfY + y, -halfZ + z, colorX);
      }
    }
    for (let x = 0; x <= width; x += 1) {
      for (let z = 0; z <= depth; z += 1) {
        addLine(-halfX + x, -halfY, -halfZ + z, -halfX + x, halfY, -halfZ + z, colorY);
      }
    }
    for (let x = 0; x <= width; x += 1) {
      for (let y = 0; y <= height; y += 1) {
        addLine(-halfX + x, -halfY + y, -halfZ, -halfX + x, -halfY + y, halfZ, colorZ);
      }
    }

    const gridGeometry = new THREE.BufferGeometry();
    gridGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    gridGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    arenaGridMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.28,
      depthWrite: false
    });
    arenaGrid = new THREE.LineSegments(gridGeometry, arenaGridMaterial);
    arenaGrid.visible = settings.grid;
    arenaGroup.add(arenaGrid);

    const thickness = 0.045;

    function addEdgeGroup(axis, color, geometry, positionsList) {
      const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.82,
        depthWrite: false
      });
      arenaEdgeMaterials.push(material);
      positionsList.forEach((position) => {
        const edge = new THREE.Mesh(geometry, material);
        edge.position.set(position[0], position[1], position[2]);
        arenaGroup.add(edge);
      });
    }

    addEdgeGroup('x', theme.gridX, new THREE.BoxGeometry(width, thickness, thickness), [
      [0, -halfY, -halfZ], [0, -halfY, halfZ], [0, halfY, -halfZ], [0, halfY, halfZ]
    ]);
    addEdgeGroup('y', theme.gridY, new THREE.BoxGeometry(thickness, height, thickness), [
      [-halfX, 0, -halfZ], [-halfX, 0, halfZ], [halfX, 0, -halfZ], [halfX, 0, halfZ]
    ]);
    addEdgeGroup('z', theme.gridZ, new THREE.BoxGeometry(thickness, thickness, depth), [
      [-halfX, -halfY, 0], [-halfX, halfY, 0], [halfX, -halfY, 0], [halfX, halfY, 0]
    ]);

    arenaPanels = new THREE.Group();
    arenaPanelMaterial = new THREE.MeshBasicMaterial({
      color: theme.panel,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 1,
      depthWrite: false
    });

    const panelOffset = 0.03;
    [
      { geometry: new THREE.PlaneGeometry(depth, height), position: [halfX + panelOffset, 0, 0], rotation: [0, -Math.PI / 2, 0] },
      { geometry: new THREE.PlaneGeometry(depth, height), position: [-halfX - panelOffset, 0, 0], rotation: [0, Math.PI / 2, 0] },
      { geometry: new THREE.PlaneGeometry(width, depth), position: [0, halfY + panelOffset, 0], rotation: [Math.PI / 2, 0, 0] },
      { geometry: new THREE.PlaneGeometry(width, depth), position: [0, -halfY - panelOffset, 0], rotation: [-Math.PI / 2, 0, 0] },
      { geometry: new THREE.PlaneGeometry(width, height), position: [0, 0, halfZ + panelOffset], rotation: [0, 0, 0] },
      { geometry: new THREE.PlaneGeometry(width, height), position: [0, 0, -halfZ - panelOffset], rotation: [0, 0, 0] }
    ].forEach((face) => {
      const panel = new THREE.Mesh(face.geometry, arenaPanelMaterial);
      panel.position.set(face.position[0], face.position[1], face.position[2]);
      panel.rotation.set(face.rotation[0], face.rotation[1], face.rotation[2]);
      // Panels are full-face backdrops; draw them before the cell grid so the
      // nearby lattice stays visible from inside the board.
      panel.renderOrder = -1;
      arenaPanels.add(panel);
    });
    arenaPanels.visible = false;
    arenaGroup.add(arenaPanels);

    // First person sits inside the board, where a 3D lattice reads as lines
    // crossing the middle of the view. Draw the cell grid on the inner walls
    // instead so it stays readable from inside.
    const facePositions = [];
    const faceColors = [];
    function addFaceLine(ax, ay, az, bx, by, bz, color) {
      facePositions.push(ax, ay, az, bx, by, bz);
      faceColors.push(color.r, color.g, color.b, color.r, color.g, color.b);
    }

    const faceInset = 0.02;
    const innerX = Math.max(0, halfX - faceInset);
    const innerY = Math.max(0, halfY - faceInset);
    const innerZ = Math.max(0, halfZ - faceInset);

    [-innerX, innerX].forEach((x) => {
      for (let z = 0; z <= depth; z += 1) {
        const zz = -halfZ + z;
        addFaceLine(x, -halfY, zz, x, halfY, zz, colorX);
      }
      for (let y = 0; y <= height; y += 1) {
        const yy = -halfY + y;
        addFaceLine(x, yy, -halfZ, x, yy, halfZ, colorX);
      }
    });
    [-innerY, innerY].forEach((y) => {
      for (let z = 0; z <= depth; z += 1) {
        const zz = -halfZ + z;
        addFaceLine(-halfX, y, zz, halfX, y, zz, colorY);
      }
      for (let x = 0; x <= width; x += 1) {
        const xx = -halfX + x;
        addFaceLine(xx, y, -halfZ, xx, y, halfZ, colorY);
      }
    });
    [-innerZ, innerZ].forEach((z) => {
      for (let y = 0; y <= height; y += 1) {
        const yy = -halfY + y;
        addFaceLine(-halfX, yy, z, halfX, yy, z, colorZ);
      }
      for (let x = 0; x <= width; x += 1) {
        const xx = -halfX + x;
        addFaceLine(xx, -halfY, z, xx, halfY, z, colorZ);
      }
    });

    const faceGeometry = new THREE.BufferGeometry();
    faceGeometry.setAttribute('position', new THREE.Float32BufferAttribute(facePositions, 3));
    faceGeometry.setAttribute('color', new THREE.Float32BufferAttribute(faceColors, 3));
    arenaFaceGridMaterial = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      depthWrite: false
    });
    arenaFaceGrid = new THREE.LineSegments(faceGeometry, arenaFaceGridMaterial);
    arenaFaceGrid.renderOrder = 2;
    arenaFaceGrid.visible = settings.grid && effectiveCameraMode() === 'first';
    arenaGroup.add(arenaFaceGrid);

    const cornerGeometry = new THREE.BoxGeometry(0.11, 0.11, 0.11);
    const cornerMaterial = new THREE.MeshBasicMaterial({
      color: theme.edge,
      transparent: true,
      opacity: 0.95
    });
    [-halfX, halfX].forEach((x) => {
      [-halfY, halfY].forEach((y) => {
        [-halfZ, halfZ].forEach((z) => {
          const corner = new THREE.Mesh(cornerGeometry, cornerMaterial);
          corner.position.set(x, y, z);
          arenaGroup.add(corner);
        });
      });
    });

    syncArenaCameraLook();
    syncArenaModeVisuals();
  }

  function syncArenaModeVisuals() {
    if (arenaPanelMaterial) {
      const open = effectOn('wrapEdges') || immortal();
      arenaPanelMaterial.opacity = open ? 0.18 : 1;
    }
    if (arenaPanels) arenaPanels.visible = effectiveCameraMode() === 'first';
  }

  function rebuildArena() {
    disposeArena();
    initArena();
    updateCameraProjection();
    updateCamera(0.016, elapsed);
  }

  function makeSnakeTexture(pattern, mainHex, accentHex, alongBody) {
    if (pattern === 'solid') return null;

    const size = 128;
    const textureCanvas = document.createElement('canvas');
    textureCanvas.width = size;
    textureCanvas.height = size;
    const context = textureCanvas.getContext('2d');

    context.fillStyle = mainHex;
    context.fillRect(0, 0, size, size);

    if (pattern === 'checkered') {
      const cells = alongBody ? 2 : 8;
      const cell = size / cells;
      context.fillStyle = accentHex;
      for (let y = 0; y < cells; y += 1) {
        for (let x = 0; x < cells; x += 1) {
          if ((x + y) % 2 === 0) {
            context.fillRect(x * cell, y * cell, cell, cell);
          }
        }
      }
    } else if (pattern === 'spotted') {
      context.fillStyle = accentHex;
      const spots = alongBody
        ? [
            [0.2, 0.22, 0.16], [0.72, 0.16, 0.13], [0.46, 0.58, 0.18],
            [0.1, 0.82, 0.11], [0.84, 0.8, 0.14]
          ]
        : [
            [0.1, 0.16, 0.1], [0.42, 0.08, 0.075], [0.72, 0.18, 0.11], [0.93, 0.52, 0.075],
            [0.2, 0.5, 0.085], [0.54, 0.42, 0.11], [0.82, 0.76, 0.09], [0.08, 0.84, 0.065],
            [0.36, 0.9, 0.1], [0.66, 0.96, 0.055], [0.02, 0.56, 0.05], [0.96, 0.02, 0.045]
          ];
      spots.forEach((spot) => {
        context.beginPath();
        context.arc(spot[0] * size, spot[1] * size, spot[2] * size, 0, Math.PI * 2);
        context.fill();
      });
    }

    const texture = new THREE.CanvasTexture(textureCanvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    if (alongBody) texture.repeat.set(2, 2);
    if (renderer) texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  function applySnakeSkin() {
    const main = new THREE.Color(settings.mainColor);
    const head = new THREE.Color(settings.headColor);
    const accent = new THREE.Color(settings.accentColor);
    const shade = (color) => color.clone().multiplyScalar(0.24);

    if (bodyTexture) {
      bodyTexture.dispose();
      bodyTexture = null;
    }
    bodyTexture = makeSnakeTexture(
      settings.pattern,
      settings.mainColor,
      settings.accentColor,
      settings.body === 'serpent'
    );

    if (bodyMaterial) {
      bodyMaterial.map = bodyTexture;
      if (bodyTexture) bodyMaterial.color.setHex(0xffffff);
      else bodyMaterial.color.copy(main);
      bodyMaterial.emissive.copy(shade(main));
      bodyMaterial.emissiveIntensity = 0.3;
      bodyMaterial.needsUpdate = true;
    }
    if (headMaterial) {
      headMaterial.color.copy(head);
      headMaterial.emissive.copy(shade(head));
      headMaterial.emissiveIntensity = 0.34;
    }
    if (accentMaterial) {
      accentMaterial.color.copy(accent);
      accentMaterial.emissive.copy(shade(accent));
      accentMaterial.emissiveIntensity = 0.26;
    }
    if (headLight) headLight.color.copy(head);
  }

  function initSnakeAssets() {
    bodyGeometry = new THREE.RoundedBoxGeometry(0.82, 0.82, 0.82, 2, 0.16);
    headGeometry = new THREE.RoundedBoxGeometry(0.94, 0.94, 0.94, 3, 0.2);
    serpentCapGeometry = new THREE.SphereGeometry(1, 16, 12);
    serpentBlobGeometry = new THREE.SphereGeometry(1, 20, 14);

    bodyMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.4,
      metalness: 0.08,
      emissiveIntensity: 0.3
    });
    headMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.34,
      metalness: 0.06,
      emissiveIntensity: 0.34
    });
    accentMaterial = new THREE.MeshStandardMaterial({
      roughness: 0.38,
      metalness: 0.06,
      emissiveIntensity: 0.26
    });

    eyeGeometry = new THREE.SphereGeometry(0.095, 18, 14);
    pupilGeometry = new THREE.SphereGeometry(0.05, 14, 12);
    glintGeometry = new THREE.SphereGeometry(0.015, 8, 6);
    eyeMaterial = new THREE.MeshStandardMaterial({
      color: 0xfff2fa,
      roughness: 0.24,
      emissive: 0x3a1a2e,
      emissiveIntensity: 0.2
    });
    pupilMaterial = new THREE.MeshBasicMaterial({ color: 0x17091a });
    glintMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });

    snakeGroup = new THREE.Group();
    scene.add(snakeGroup);

    headLight = new THREE.PointLight(0xffffff, 0.6, 6, 2);
    scene.add(headLight);

    applySnakeSkin();
  }

  function addEyes(group, sideX, sideY, sideZ, scale) {
    [-1, 1].forEach((side) => {
      const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
      eye.position.set(side * sideX, sideY, sideZ);
      eye.scale.setScalar(scale);
      group.add(eye);

      const pupil = new THREE.Mesh(pupilGeometry, pupilMaterial);
      pupil.position.set(side * sideX, sideY, sideZ - 0.052);
      pupil.scale.setScalar(scale);
      group.add(pupil);

      const glint = new THREE.Mesh(glintGeometry, glintMaterial);
      glint.position.set(side * sideX + 0.016, sideY + 0.022, sideZ - 0.105);
      group.add(glint);
    });
  }

  function createHeadMesh() {
    const group = new THREE.Group();
    const head = new THREE.Mesh(headGeometry, headMaterial);
    group.add(head);

    const crest = new THREE.Mesh(
      new THREE.RoundedBoxGeometry(0.15, 0.07, 0.56, 2, 0.03),
      accentMaterial
    );
    crest.position.set(0, 0.48, -0.02);
    group.add(crest);

    addEyes(group, 0.2, 0.13, -0.47, 1);
    return group;
  }

  function createSerpentHead() {
    const group = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.44, 28, 20), headMaterial);
    skull.scale.set(1, 0.84, 1.36);
    skull.position.z = -0.08;
    group.add(skull);

    const crest = new THREE.Mesh(
      new THREE.RoundedBoxGeometry(0.12, 0.05, 0.62, 2, 0.03),
      accentMaterial
    );
    crest.position.set(0, 0.35, -0.04);
    group.add(crest);

    addEyes(group, 0.19, 0.12, -0.55, 1);

    [-1, 1].forEach((side) => {
      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), accentMaterial);
      brow.position.set(side * 0.17, 0.23, -0.49);
      brow.scale.set(1.15, 0.55, 0.8);
      group.add(brow);

      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), pupilMaterial);
      nostril.position.set(side * 0.08, 0.02, -0.66);
      group.add(nostril);
    });

    const tongue = new THREE.Group();
    tongue.position.set(0, -0.12, -0.69);
    const tongueBase = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.2), accentMaterial);
    tongueBase.position.z = -0.1;
    tongue.add(tongueBase);
    [-1, 1].forEach((side) => {
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.026, 0.12), accentMaterial);
      fork.position.set(side * 0.045, -0.004, -0.25);
      fork.rotation.y = side * 0.3;
      tongue.add(fork);
    });
    group.add(tongue);
    serpentTongue = tongue;

    return group;
  }

  function createBodyMesh() {
    return new THREE.Mesh(bodyGeometry, bodyMaterial);
  }

  function targetScaleFor(index, length) {
    if (index === 0) return 1;
    if (length <= 2) return 0.9;
    const ratio = (index - 1) / (length - 2);
    return 0.96 - 0.17 * ratio * ratio;
  }

  function bodyScaleFor(index, length) {
    if (isHollowSegment(index)) return 0;
    return targetScaleFor(index, length);
  }

  function setSnakeTargets(fromCells, toCells) {
    snakeFrom = fromCells.map(cellWorld);
    snakeTo = toCells.map(cellWorld);
    snakeVisualPoints = snakeTo.map((point) => point.clone());
  }

  function clearSnakeMeshes() {
    if (!snakeGroup) return;
    if (serpentBodyMesh) {
      serpentBodyMesh.geometry.dispose();
      serpentBodyMesh = null;
    }
    if (serpentTail) {
      serpentTail.geometry.dispose();
      serpentTail = null;
    }
    while (snakeGroup.children.length > 0) {
      snakeGroup.remove(snakeGroup.children[0]);
    }
    snakeMeshes = [];
    snakeFrom = [];
    snakeTo = [];
    snakeVisualPoints = [];
    headMesh = null;
    serpentGroup = null;
    serpentTongue = null;
    serpentNeedsUpdate = true;
    serpentChainCount = 0;
  }

  function buildSnakeMeshes() {
    clearSnakeMeshes();
    setSnakeTargets(game.snake, game.snake);

    if (settings.body === 'serpent') {
      serpentGroup = new THREE.Group();
      snakeGroup.add(serpentGroup);

      serpentBodyMesh = new THREE.Mesh(new THREE.BufferGeometry(), bodyMaterial);
      serpentBodyMesh.frustumCulled = false;
      serpentGroup.add(serpentBodyMesh);

      serpentTail = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), bodyMaterial);
      serpentGroup.add(serpentTail);

      headMesh = createSerpentHead();
      serpentGroup.add(headMesh);

      serpentNeedsUpdate = true;
      updateSnakeVisuals(1, 0.016, elapsed);
    } else {
      headMesh = createHeadMesh();
      snakeGroup.add(headMesh);
      snakeMeshes.push(headMesh);

      for (let i = 1; i < game.snake.length; i += 1) {
        const body = createBodyMesh();
        snakeGroup.add(body);
        snakeMeshes.push(body);
      }

      snakeMeshes.forEach((mesh, index) => {
        mesh.position.copy(snakeTo[index]);
        mesh.scale.setScalar(index === 0 ? 1 : bodyScaleFor(index, game.snake.length));
      });

      applyFrameToQuaternion(game, headTargetQuat);
      headMesh.quaternion.copy(headTargetQuat);
    }

    if (headMesh) headMesh.visible = effectiveCameraMode() !== 'first';
  }

  function syncSnakeMeshes() {
    if (settings.body === 'serpent') return;

    while (snakeMeshes.length < game.snake.length) {
      const index = snakeMeshes.length;
      const mesh = createBodyMesh();
      mesh.position.copy(snakeTo[index] || cellWorld(game.snake[index]));
      mesh.scale.setScalar(0.001);
      snakeGroup.add(mesh);
      snakeMeshes.push(mesh);
    }

    while (snakeMeshes.length > game.snake.length) {
      const mesh = snakeMeshes.pop();
      snakeGroup.remove(mesh);
    }
  }

  function updateMeshTargets() {
    const fromCells = game.previousSnake.length > 0 ? game.previousSnake : game.snake;
    snakeFrom = game.snake.map((cell, index) => cellWorld(fromCells[index] || cell));
    snakeTo = game.snake.map(cellWorld);
    while (snakeVisualPoints.length < snakeTo.length) {
      snakeVisualPoints.push(snakeTo[snakeVisualPoints.length].clone());
    }
    snakeVisualPoints.length = snakeTo.length;
    serpentNeedsUpdate = true;
  }

  function updateSerpentBody() {
    if (!serpentBodyMesh || !serpentTail || snakeVisualPoints.length === 0) return;

    const points = snakeVisualPoints;
    if (points.length < 2) {
      serpentBodyMesh.visible = false;
      serpentTail.visible = false;
      serpentChainCount = 0;
      serpentNeedsUpdate = false;
      return;
    }

    if (bodyTexture && settings.pattern !== 'solid') {
      bodyTexture.repeat.set(clamp((points.length - 1) * 0.95, 1.5, 26), 2);
    }

    const total = points.length - 1;
    const radius = 0.36;
    const positions = [];
    const uvs = [];
    const indices = [];
    const center = new THREE.Vector3();
    let chainCount = 0;

    if (effectOn('hollowBody')) {
      const blobSource = serpentBlobGeometry || serpentCapGeometry;
      const capPosition = blobSource && blobSource.attributes.position;
      const capUv = blobSource && blobSource.attributes.uv;
      const capIndex = blobSource && blobSource.index;
      let blobs = 0;
      if (capPosition && capUv && capIndex) {
        for (let i = 1; i < points.length; i += 1) {
          if (isHollowSegment(i)) continue;
          const globalT = total > 0 ? i / total : 0;
          const taper = 1 - 0.38 * globalT;
          const blobRadius = radius * taper * 1.18;
          const point = points[i];
          const base = positions.length / 3;
          for (let v = 0; v < capPosition.count; v += 1) {
            positions.push(
              point.x + capPosition.getX(v) * blobRadius,
              point.y + capPosition.getY(v) * blobRadius,
              point.z + capPosition.getZ(v) * blobRadius
            );
            uvs.push(globalT, capUv.getY(v));
          }
          for (let t = 0; t < capIndex.count; t += 1) {
            indices.push(capIndex.getX(t) + base);
          }
          blobs += 1;
        }
      }

      const cheeseGeometry = new THREE.BufferGeometry();
      cheeseGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      cheeseGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      cheeseGeometry.setIndex(indices);
      cheeseGeometry.computeVertexNormals();

      serpentBodyMesh.geometry.dispose();
      serpentBodyMesh.geometry = cheeseGeometry;
      serpentBodyMesh.visible = positions.length > 0;
      serpentChainCount = blobs;

      const tailIndex = points.length - 1;
      serpentTail.position.copy(points[tailIndex]);
      serpentTail.scale.setScalar(radius * 0.62);
      serpentTail.visible = blobs > 0 && !isHollowSegment(tailIndex);

      serpentNeedsUpdate = false;
      return;
    }

    const breaks = game.snakeBreaks.filter((index) => index > 0 && index < points.length);
    const addTube = (start, end) => {
      if (end <= start) return;
      const chainPoints = points.slice(start, end + 1);
      let chainLength = 0;
      for (let i = 1; i < chainPoints.length; i += 1) {
        chainLength += chainPoints[i].distanceTo(chainPoints[i - 1]);
      }
      if (chainLength < 0.001) return;

      const curve = new THREE.CatmullRomCurve3(chainPoints, false, 'centripetal', 0.5);
      const tubularSegments = Math.max(8, Math.min(220, (chainPoints.length - 1) * 8));
      const tube = new THREE.TubeGeometry(curve, tubularSegments, radius, 12, false);
      const position = tube.attributes.position;
      const uv = tube.attributes.uv;
      const base = positions.length / 3;
      const span = end - start;

      for (let i = 0; i < position.count; i += 1) {
        const t = uv.getX(i);
        curve.getPointAt(t, center);
        const globalT = (start + t * span) / total;
        const taper = 1 - 0.38 * globalT;
        positions.push(
          center.x + (position.getX(i) - center.x) * taper,
          center.y + (position.getY(i) - center.y) * taper,
          center.z + (position.getZ(i) - center.z) * taper
        );
        uvs.push(globalT, uv.getY(i));
      }

      const index = tube.index;
      for (let i = 0; i < index.count; i += 1) {
        indices.push(index.getX(i) + base);
      }
      tube.dispose();
      chainCount += 1;
    };

    const addCap = (pointIndex) => {
      if (!serpentCapGeometry) return;
      const globalT = pointIndex / total;
      const taper = 1 - 0.38 * globalT;
      const capRadius = radius * taper;
      const point = points[pointIndex];
      const position = serpentCapGeometry.attributes.position;
      const uv = serpentCapGeometry.attributes.uv;
      const base = positions.length / 3;

      for (let i = 0; i < position.count; i += 1) {
        positions.push(
          point.x + position.getX(i) * capRadius,
          point.y + position.getY(i) * capRadius,
          point.z + position.getZ(i) * capRadius
        );
        uvs.push(uv.getX(i), uv.getY(i));
      }

      const index = serpentCapGeometry.index;
      for (let i = 0; i < index.count; i += 1) {
        indices.push(index.getX(i) + base);
      }
    };

    const chainStarts = [0, ...breaks];
    const chainEnds = [...breaks.map((index) => index - 1), points.length - 1];
    chainStarts.forEach((start, index) => addTube(start, chainEnds[index]));

    const capIndices = new Set();
    breaks.forEach((index) => {
      if (index - 1 > 0) capIndices.add(index - 1);
      if (index < points.length - 1) capIndices.add(index);
    });
    capIndices.forEach(addCap);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    serpentBodyMesh.geometry.dispose();
    serpentBodyMesh.geometry = geometry;
    serpentBodyMesh.visible = positions.length > 0;
    serpentChainCount = chainCount;

    const tail = points[points.length - 1];
    serpentTail.position.copy(tail);
    serpentTail.scale.setScalar(radius * 0.62);
    serpentTail.visible = true;

    serpentNeedsUpdate = false;
  }

  function snapSnakeToTargets() {
    syncSnakeMeshes();
    setSnakeTargets(game.snake, game.snake);

    if (settings.body === 'serpent') {
      updateSerpentBody();
      if (headMesh) {
        headMesh.position.copy(snakeVisualPoints[0]);
        applyFrameToQuaternion(game, headTargetQuat);
        headMesh.quaternion.copy(headTargetQuat);
        headMesh.visible = effectiveCameraMode() !== 'first';
      }
    } else {
      snakeMeshes.forEach((mesh, index) => {
        mesh.position.copy(snakeTo[index]);
        mesh.scale.setScalar(index === 0 ? 1 : bodyScaleFor(index, game.snake.length));
        if (index === 0) {
          applyFrameToQuaternion(game, headTargetQuat);
          mesh.quaternion.copy(headTargetQuat);
          mesh.visible = effectiveCameraMode() !== 'first';
        }
      });
    }
  }

  function initFood() {
    foodRoot = new THREE.Group();
    scene.add(foodRoot);

    const fruitGeometry = new THREE.SphereGeometry(0.3, 24, 18);
    const stemGeometry = new THREE.CylinderGeometry(0.022, 0.035, 0.17, 8);
    const leafGeometry = new THREE.SphereGeometry(0.13, 12, 8);
    const outlineGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.84, 0.84, 0.84));
    const ringGeometry = new THREE.RingGeometry(0.36, 0.42, 40);

    for (let i = 0; i < 64; i += 1) {
      const group = new THREE.Group();
      const pivot = new THREE.Group();
      group.add(pivot);

      const bodyMaterial = new THREE.MeshStandardMaterial({
        color: COLORS.apple,
        roughness: 0.3,
        metalness: 0.05,
        emissive: COLORS.appleEmissive,
        emissiveIntensity: 0.32
      });
      const body = new THREE.Mesh(fruitGeometry, bodyMaterial);
      body.scale.set(1, 0.94, 1);
      pivot.add(body);

      const stemMaterial = new THREE.MeshStandardMaterial({
        color: COLORS.stem,
        roughness: 0.82,
        metalness: 0.02
      });
      const stem = new THREE.Mesh(stemGeometry, stemMaterial);
      stem.position.set(0.012, 0.32, 0);
      stem.rotation.z = 0.1;
      pivot.add(stem);

      const leafMaterial = new THREE.MeshStandardMaterial({
        color: COLORS.leaf,
        roughness: 0.55,
        metalness: 0.02,
        emissive: 0x2e1230,
        emissiveIntensity: 0.2
      });
      const leaf = new THREE.Mesh(leafGeometry, leafMaterial);
      leaf.scale.set(1.5, 0.32, 0.8);
      leaf.position.set(0.17, 0.38, 0);
      leaf.rotation.z = -0.38;
      pivot.add(leaf);

      const outline = new THREE.LineSegments(
        outlineGeometry,
        new THREE.LineBasicMaterial({
          color: currentTheme().gridY,
          transparent: true,
          opacity: 0.5,
          depthWrite: false
        })
      );
      group.add(outline);

      const ring = new THREE.Mesh(
        ringGeometry,
        new THREE.MeshBasicMaterial({
          color: COLORS.apple,
          transparent: true,
          opacity: 0.34,
          side: THREE.DoubleSide,
          depthWrite: false
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.34;
      group.add(ring);

      group.visible = false;
      group.userData.pivot = pivot;
      group.userData.body = body;
      group.userData.stem = stem;
      group.userData.leaf = leaf;
      group.userData.outline = outline;
      group.userData.ring = ring;
      foodRoot.add(group);
      fruitMeshes.push(group);
    }

    foodLight = new THREE.PointLight(COLORS.apple, 0, 6, 2);
    foodRoot.add(foodLight);
    foodRoot.visible = true;
  }

  function initWalls() {
    wallRoot = new THREE.Group();
    scene.add(wallRoot);
    wallMaterial = new THREE.MeshStandardMaterial({
      color: 0x8a8496,
      roughness: 0.78,
      metalness: 0.08,
      emissive: 0x1a1520,
      emissiveIntensity: 0.35
    });
    statueMaterial = new THREE.MeshStandardMaterial({
      color: 0xb2adc4,
      roughness: 0.9,
      metalness: 0.04,
      emissive: 0x241a2a,
      emissiveIntensity: 0.28
    });
    hotdogMaterial = new THREE.MeshStandardMaterial({
      color: 0xb77b45,
      roughness: 0.86,
      metalness: 0.02,
      emissive: 0x2b1608,
      emissiveIntensity: 0.34,
      transparent: true,
      opacity: 0.5
    });
  }

  function initModeVisuals() {
    modeRoot = new THREE.Group();
    scene.add(modeRoot);
    modeMeshes = emptyModeVisuals();

    modeAssets = {
      keyRing: new THREE.TorusGeometry(0.16, 0.045, 8, 20),
      keyShaft: new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8),
      keyMaterial: new THREE.MeshStandardMaterial({
        color: 0xffd24a,
        roughness: 0.3,
        metalness: 0.52,
        emissive: 0x3a2600,
        emissiveIntensity: 0.45
      }),
      keyhole: new THREE.BoxGeometry(0.84, 0.84, 0.1),
      keyholeMaterial: new THREE.MeshStandardMaterial({
        color: 0x241830,
        roughness: 0.9,
        metalness: 0.05,
        emissive: 0x100a18,
        emissiveIntensity: 0.3
      }),
      keyholeEdge: new THREE.EdgesGeometry(new THREE.BoxGeometry(0.88, 0.88, 0.12)),
      keyholeEdgeMaterial: new THREE.LineBasicMaterial({
        color: 0xffd24a,
        transparent: true,
        opacity: 0.7
      }),
      crate: new THREE.RoundedBoxGeometry(0.76, 0.76, 0.76, 2, 0.08),
      crateMaterial: new THREE.MeshStandardMaterial({
        color: 0x9c6b3d,
        roughness: 0.82,
        metalness: 0.04,
        emissive: 0x1d0f05,
        emissiveIntensity: 0.28
      }),
      crateEdge: new THREE.EdgesGeometry(new THREE.BoxGeometry(0.8, 0.8, 0.8)),
      crateEdgeMaterial: new THREE.LineBasicMaterial({
        color: 0xffd7a0,
        transparent: true,
        opacity: 0.55
      }),
      target: new THREE.TorusGeometry(0.28, 0.045, 8, 24),
      targetMaterial: new THREE.MeshBasicMaterial({
        color: 0xff3b47,
        transparent: true,
        opacity: 0.8
      }),
      gate: new THREE.TorusGeometry(0.32, 0.055, 8, 24),
      gateMaterial: new THREE.MeshStandardMaterial({
        color: 0xff9a3d,
        roughness: 0.3,
        metalness: 0.2,
        emissive: 0x5a2200,
        emissiveIntensity: 0.6
      }),
      bridge: new THREE.BoxGeometry(0.82, 0.08, 0.82),
      bridgeMaterial: new THREE.MeshStandardMaterial({
        color: 0x55d6ff,
        roughness: 0.4,
        metalness: 0.25,
        emissive: 0x0b3548,
        emissiveIntensity: 0.5
      }),
      arrow: new THREE.ConeGeometry(0.2, 0.46, 3),
      arrowMaterial: new THREE.MeshStandardMaterial({
        color: 0xff3b47,
        roughness: 0.4,
        metalness: 0.1,
        emissive: 0x4a1216,
        emissiveIntensity: 0.5
      }),
      mine: new THREE.IcosahedronGeometry(0.27, 1),
      mineMaterial: new THREE.MeshStandardMaterial({
        color: 0x4a1018,
        roughness: 0.6,
        metalness: 0.18,
        emissive: 0x3a0008,
        emissiveIntensity: 0.7
      }),
      mineRing: new THREE.RingGeometry(0.4, 0.46, 28),
      mineRingMaterial: new THREE.MeshBasicMaterial({
        color: 0xff3f56,
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false
      }),
      shieldFace: new THREE.PlaneGeometry(0.92, 0.92),
      shieldMaterial: new THREE.MeshStandardMaterial({
        color: 0x55d6ff,
        roughness: 0.18,
        metalness: 0.22,
        transparent: true,
        opacity: 0.34,
        emissive: 0x0b3548,
        emissiveIntensity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false
      }),
      shieldEdge: new THREE.EdgesGeometry(new THREE.BoxGeometry(0.96, 0.96, 0.96)),
      shieldEdgeMaterial: new THREE.LineBasicMaterial({
        color: 0x9ceaff,
        transparent: true,
        opacity: 0.55
      }),
      mirror: new THREE.RoundedBoxGeometry(0.7, 0.7, 0.7, 2, 0.08),
      mirrorMaterial: new THREE.MeshStandardMaterial({
        color: 0xff6bc1,
        roughness: 0.4,
        metalness: 0.15,
        transparent: true,
        opacity: 0.28,
        emissive: 0x4a0d2c,
        emissiveIntensity: 0.5
      })
    };
  }

  function emptyModeVisuals() {
    return {
      key: null,
      keyhole: null,
      crate: null,
      target: null,
      gates: [],
      bridges: [],
      arrows: [],
      mines: [],
      shields: [],
      mirror: null
    };
  }

  function clearModeRoot() {
    if (!modeRoot) return;
    while (modeRoot.children.length > 0) {
      modeRoot.remove(modeRoot.children[0]);
    }
    modeMeshes = emptyModeVisuals();
  }

  function addModeMesh(mesh) {
    modeRoot.add(mesh);
    return mesh;
  }

  function syncModeVisuals() {
    if (!modeRoot) return;
    clearModeRoot();
    const state = game.modeState;

    if (state.key) {
      const group = new THREE.Group();
      const ring = new THREE.Mesh(modeAssets.keyRing, modeAssets.keyMaterial);
      const shaft = new THREE.Mesh(modeAssets.keyShaft, modeAssets.keyMaterial);
      shaft.position.y = -0.2;
      ring.position.y = 0.08;
      group.add(ring, shaft);
      group.position.copy(cellWorld(state.key));
      group.position.y += 0.05;
      modeMeshes.key = addModeMesh(group);
    }

    const lockedFruit = game.fruits.find((fruit) => fruit.locked);
    if (lockedFruit) {
      const keyhole = new THREE.Group();
      const panel = new THREE.Mesh(modeAssets.keyhole, modeAssets.keyholeMaterial);
      const edge = new THREE.LineSegments(modeAssets.keyholeEdge, modeAssets.keyholeEdgeMaterial);
      keyhole.add(panel, edge);
      keyhole.position.copy(cellWorld(lockedFruit.cell));
      keyhole.position.y -= 0.34;
      modeMeshes.keyhole = addModeMesh(keyhole);
    }

    if (state.crate) {
      const group = new THREE.Group();
      const box = new THREE.Mesh(modeAssets.crate, modeAssets.crateMaterial);
      const edge = new THREE.LineSegments(modeAssets.crateEdge, modeAssets.crateEdgeMaterial);
      group.add(box, edge);
      group.position.copy(cellWorld(state.crate));
      modeMeshes.crate = addModeMesh(group);
    }

    if (state.target) {
      const target = new THREE.Mesh(modeAssets.target, modeAssets.targetMaterial);
      target.rotation.x = -Math.PI / 2;
      target.position.copy(cellWorld(state.target));
      target.position.y -= 0.32;
      modeMeshes.target = addModeMesh(target);
    }

    state.gates.forEach((gate) => {
      [gate.a, gate.b].forEach((cell) => {
        const mesh = new THREE.Mesh(modeAssets.gate, modeAssets.gateMaterial);
        mesh.position.copy(cellWorld(cell));
        mesh.rotation.x = -Math.PI / 2;
        modeMeshes.gates.push(addModeMesh(mesh));
      });
    });

    state.bridges.forEach((cell) => {
      const mesh = new THREE.Mesh(modeAssets.bridge, modeAssets.bridgeMaterial);
      mesh.position.copy(cellWorld(cell));
      mesh.position.y -= 0.3;
      modeMeshes.bridges.push(addModeMesh(mesh));
    });

    state.arrows.forEach((arrow) => {
      const mesh = new THREE.Mesh(modeAssets.arrow, modeAssets.arrowMaterial);
      const direction = new THREE.Vector3(arrow.direction.x, arrow.direction.y, arrow.direction.z).normalize();
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      mesh.position.copy(cellWorld(arrow.cell));
      mesh.position.y -= 0.28;
      modeMeshes.arrows.push(addModeMesh(mesh));
    });

    state.mines.forEach((mine) => {
      const group = new THREE.Group();
      const core = new THREE.Mesh(modeAssets.mine, modeAssets.mineMaterial);
      const ring = new THREE.Mesh(modeAssets.mineRing, modeAssets.mineRingMaterial);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -0.3;
      group.add(core, ring);
      group.position.copy(cellWorld(mine.cell));
      group.userData.phase = mine.phase;
      modeMeshes.mines.push(addModeMesh(group));
    });

    state.shields.forEach((shield) => {
      const fruit = shieldFruit(shield);
      if (!fruit) return;
      const group = new THREE.Group();
      const cubeEdge = new THREE.LineSegments(modeAssets.shieldEdge, modeAssets.shieldEdgeMaterial);
      group.add(cubeEdge);

      const facing = new THREE.Vector3(0, 0, 1);
      const normal = new THREE.Vector3();
      shield.faces.forEach((face) => {
        normal.set(face.x, face.y, face.z);
        const panel = new THREE.Mesh(modeAssets.shieldFace, modeAssets.shieldMaterial);
        panel.quaternion.setFromUnitVectors(facing, normal);
        panel.position.copy(normal).multiplyScalar(0.46);
        panel.userData.shieldPanel = true;
        group.add(panel);
      });

      group.position.copy(fruitWorldPosition(fruit));
      group.userData.fruitId = fruit.id;
      group.userData.shield = shield;
      modeMeshes.shields.push(addModeMesh(group));
    });

    updateMirrorVisual();
  }

  function updateMirrorSnake() {
    if (!effectOn('mirrorSnake')) {
      game.mirrorSnake = [];
      return;
    }
    game.mirrorSnake = game.snake.map((cell) => ({
      x: settings.sizeX - 1 - cell.x,
      y: settings.sizeY - 1 - cell.y,
      z: settings.sizeZ - 1 - cell.z
    }));
  }

  function updateMirrorVisual() {
    if (!modeRoot || !effectOn('mirrorSnake') || !game.mirrorSnake.length) return;
    const group = new THREE.Group();
    game.mirrorSnake.forEach((cell) => {
      const mesh = new THREE.Mesh(modeAssets.mirror, modeAssets.mirrorMaterial);
      mesh.position.copy(cellWorld(cell));
      group.add(mesh);
    });
    modeMeshes.mirror = addModeMesh(group);
  }

  // Light mode must read the same from outside, chase and first person, so the
  // darkness is anchored to the head in world space rather than to the camera.
  // Patch every material to fade its final colour out with distance from the
  // head; the shader stays dormant unless the mode is active.
  function patchHeadMaskMaterial(material) {
    if (!material || material.isShaderMaterial || headMaskPatched.has(material)) return;
    headMaskPatched.add(material);
    material.onBeforeCompile = (shader) => {
      if (!shader.vertexShader.includes('#include <project_vertex>') ||
          !shader.fragmentShader.includes('#include <fog_fragment>')) {
        return;
      }
      shader.uniforms.uHeadMaskPos = headMask.pos;
      shader.uniforms.uHeadMaskNear = headMask.near;
      shader.uniforms.uHeadMaskFar = headMask.far;
      shader.uniforms.uHeadMaskOn = headMask.on;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vHeadMaskWorld;'
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvHeadMaskWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec3 uHeadMaskPos;\nuniform float uHeadMaskNear;\nuniform float uHeadMaskFar;\nuniform float uHeadMaskOn;\nvarying vec3 vHeadMaskWorld;'
        )
        .replace(
          '#include <fog_fragment>',
          '#include <fog_fragment>\nfloat headMaskDistance = distance( vHeadMaskWorld, uHeadMaskPos );\nfloat headMaskFade = smoothstep( uHeadMaskNear, uHeadMaskFar, headMaskDistance );\ngl_FragColor.rgb *= 1.0 - headMaskFade * uHeadMaskOn;'
        );
    };
    material.customProgramCacheKey = () => 'head-mask';
    material.needsUpdate = true;
  }

  function patchHeadMaskMaterials() {
    if (!scene) return;
    scene.traverse((object) => {
      if (!object.material) return;
      if (Array.isArray(object.material)) {
        object.material.forEach(patchHeadMaskMaterial);
      } else {
        patchHeadMaskMaterial(object.material);
      }
    });
  }

  function applyLightingMode() {
    const light = effectOn('headLight');
    document.body.dataset.light = light ? 'on' : 'off';
    if (arenaLighting) {
      const dim = light ? effectValue('headLight', 'dim', 0.1) : 1;
      arenaLighting.hemisphere.intensity = 0.72 * dim;
      arenaLighting.keyLight.intensity = 1.24 * dim;
      arenaLighting.fillLight.intensity = 0.42 * dim;
      arenaLighting.rimLight.intensity = 1.0 * dim;
      arenaLighting.underLight.intensity = 0.9 * dim;
      arenaLighting.coreLight.intensity = 0.5 * dim;
    }
    if (headLight) {
      headLight.intensity = light ? effectValue('headLight', 'intensity', 5.2) : 0.6;
      headLight.distance = light ? effectValue('headLight', 'distance', 4.8) : 6;
    }
    headMask.near.value = effectValue('headLight', 'near', 1.2);
    headMask.far.value = effectValue('headLight', 'far', 3.4);
    headMask.on.value = light ? 1 : 0;
    if (light) patchHeadMaskMaterials();
    applyBackdropColor();
    if (scene && scene.fog) {
      scene.fog.near = 55;
      scene.fog.far = 165;
    }
  }

  function updateTimerUI() {
    if (els.timerStat) els.timerStat.hidden = !settings.timer;
    if (els.timerDivider) els.timerDivider.hidden = !settings.timer;
    if (document.body) document.body.classList.toggle('has-timer', settings.timer);
    if (els.timerValue) els.timerValue.textContent = formatTime(game.runTime);
    const best = game.bestTimes[bestTimeKey()];
    if (els.timerStat) {
      els.timerStat.title = best ? 'Best ' + formatTime(best) : 'No best time yet';
    }
  }

  function initParticles() {
    particleGroup = new THREE.Group();
    particleGroup.visible = false;
    scene.add(particleGroup);

    const colors = [COLORS.particleA, COLORS.particleB, COLORS.particleC, COLORS.particleD];
    const geometry = new THREE.RoundedBoxGeometry(0.09, 0.09, 0.09, 1, 0.02);

    for (let i = 0; i < 28; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1
      });
      const particle = new THREE.Mesh(geometry, material);
      particle.userData.velocity = new THREE.Vector3();
      particle.userData.spin = new THREE.Vector3();
      particle.userData.baseScale = 1;
      particle.visible = false;
      particleGroup.add(particle);
      burstParticles.push(particle);
    }

    burstBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.8, 0.8, 0.8)),
      new THREE.LineBasicMaterial({
        color: currentTheme().gridY,
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    );
    burstBox.visible = false;
    scene.add(burstBox);
  }

  function clearGameTimers() {
    if (overlayTimer) {
      window.clearTimeout(overlayTimer);
      overlayTimer = null;
    }
    if (flashTimer) {
      window.clearTimeout(flashTimer);
      flashTimer = null;
    }
  }

  function setPhase(phase) {
    game.phase = phase;
    document.body.dataset.phase = phase;
    if (camera) updateCameraProjection();
    syncCameraUI();
  }

  // ── Effect engine ──────────────────────────────────────────────────
  // A mode is just a list of effects in JSON. These helpers turn the active
  // mode set into concrete numbers the rest of the game reads, so adding a mode
  // never requires editing gameplay code.

  function modeOn(name) {
    const classic = classicModeId();
    if (!name || name === classic) return false;
    return settings.modes.indexOf(name) !== -1;
  }

  // Classic is the absence of rules, so it never mixes with anything else.
  function toggleMode(key) {
    const classic = classicModeId();
    if (!sanitizeModeKey(key) && key !== classic) return;
    if (key === classic) {
      settings.modes = [classic];
      return;
    }
    const next = settings.modes.filter((item) => item !== classic);
    const index = next.indexOf(key);
    if (index === -1) next.push(key);
    else next.splice(index, 1);
    settings.modes = next.length ? next : [classic];
  }

  function setModeList(list) {
    settings.modes = normalizeModeList(list);
  }

  // Every effect type that any active mode declares, with its options merged.
  // Cached per settings revision so the hot path stays cheap.
  let effectCache = null;
  let effectCacheKey = '';

  function activeEffects() {
    const key = settings.modes.join('+');
    if (effectCache && effectCacheKey === key) return effectCache;

    const merged = {};
    settings.modes.forEach((modeId) => {
      const mode = MODES[modeId];
      if (!mode || !Array.isArray(mode.effects)) return;
      mode.effects.forEach((entry) => {
        const type = typeof entry === 'string' ? entry : entry && entry.type;
        if (!type || !EFFECTS[type]) return;
        const options = (entry && entry.options) || {};
        if (!merged[type]) {
          merged[type] = Object.assign({}, EFFECTS[type].defaults || {});
        }
        Object.keys(options).forEach((optionKey) => {
          const value = options[optionKey];
          const current = merged[type][optionKey];
          if (typeof value === 'number' && typeof current === 'number') {
            merged[type][optionKey] = Math.max(current, value);
          } else if (typeof value === 'boolean') {
            merged[type][optionKey] = Boolean(current) || value;
          } else if (current === undefined) {
            merged[type][optionKey] = value;
          }
        });
      });
    });

    effectCache = merged;
    effectCacheKey = key;
    return merged;
  }

  // Options for one effect type, or null when no active mode uses it.
  function effect(type) {
    return activeEffects()[type] || null;
  }

  function effectOn(type) {
    return Boolean(activeEffects()[type]);
  }

  function effectValue(type, option, fallback) {
    const options = activeEffects()[type];
    if (!options) return fallback;
    return options[option] === undefined ? fallback : options[option];
  }

  // Whether the active rule set is lethal at all.
  function immortal() {
    return effectOn('immortal');
  }

  function tallyOn() {
    const rule = registry().fruitRulesById[settings.fruitRule];
    return Boolean(rule && rule.kind === 'tally');
  }

  function isHollowSegment(index) {
    const hollow = effect('hollowBody');
    if (!hollow) return false;
    const every = Math.max(2, Math.round(hollow.every || 2));
    return index % every === every - 1;
  }

  function growthPerFruit() {
    return Math.max(1, Math.round(effectValue('growthMultiplier', 'amount', 1)));
  }

  function cellKey(cell) {
    return cell.x + ',' + cell.y + ',' + cell.z;
  }

  function wallAt(cell) {
    return game.walls.some((wall) => sameCell(wall, cell));
  }

  function fruitAt(cell) {
    return game.fruits.find((fruit) => sameCell(fruit.cell, cell)) || null;
  }

  function wingedFruitNear(cell) {
    if (!effectOn('glidingFruit')) return null;
    return game.fruits.find((fruit) => {
      if (!fruit.winged || !fruit.pos || !fruit.edible || fruit.locked) return false;
      return Math.hypot(
        fruit.pos.x - cell.x,
        fruit.pos.y - cell.y,
        fruit.pos.z - cell.z
      ) <= 0.62;
    }) || null;
  }

  function isBlockedCell(cell, options) {
    const opts = options || {};
    if (!isInside(cell)) return true;
    if (opts.snake !== false && game.snake.some((segment, index) =>
      !isHollowSegment(index) && sameCell(segment, cell))) return true;
    if (opts.walls !== false && wallAt(cell)) return true;
    if (opts.fruits !== false && game.fruits.some((fruit) => sameCell(fruit.cell, cell))) return true;
    if (opts.mirror !== false && game.mirrorSnake.some((segment) => sameCell(segment, cell))) return true;
    if (opts.objects === false) return false;

    const state = game.modeState;
    if (state.key && sameCell(state.key, cell)) return true;
    if (state.crate && sameCell(state.crate, cell)) return true;
    if (state.target && sameCell(state.target, cell)) return true;
    if (state.mines.some((mine) => sameCell(mine.cell, cell))) return true;
    if (state.arrows.some((arrow) => sameCell(arrow.cell, cell))) return true;
    if (state.bridges.some((bridge) => sameCell(bridge, cell))) return true;
    if (state.gates.some((gate) => sameCell(gate.a, cell) || sameCell(gate.b, cell))) return true;
    return false;
  }

  function collectFreeCells(minimumHeadDistance, options) {
    const cells = [];
    const head = game.snake[0];
    for (let y = 0; y < settings.sizeY; y += 1) {
      for (let z = 0; z < settings.sizeZ; z += 1) {
        for (let x = 0; x < settings.sizeX; x += 1) {
          const cell = { x, y, z };
          if (minimumHeadDistance && cellDistance(cell, head) < minimumHeadDistance) continue;
          if (isBlockedCell(cell, options)) continue;
          cells.push(cell);
        }
      }
    }
    return cells;
  }

  function randomFreeCell(minimumHeadDistance, options) {
    const cells = collectFreeCells(minimumHeadDistance || 0, options);
    if (!cells.length) return null;
    return cells[Math.floor(Math.random() * cells.length)];
  }

  function wallMaterialFor(kind) {
    if (kind === 'statue') return statueMaterial;
    if (kind === 'hotdog') return hotdogMaterial;
    return wallMaterial;
  }

  function addWall(cell, kind, life) {
    if (!isInside(cell)) return null;
    if (isBlockedCell(cell, { snake: kind !== 'statue', fruits: true })) return null;
    const wall = {
      x: cell.x,
      y: cell.y,
      z: cell.z,
      kind: kind || 'wall',
      life: typeof life === 'number' ? life : Infinity
    };
    game.walls.push(wall);
    const mesh = new THREE.Mesh(
      new THREE.RoundedBoxGeometry(0.9, 0.9, 0.9, 2, 0.1),
      wallMaterialFor(wall.kind)
    );
    mesh.position.copy(cellWorld(cell));
    mesh.userData.wall = wall;
    wallRoot.add(mesh);
    wallMeshes.set(cellKey(cell), mesh);
    return wall;
  }

  function removeWall(wall) {
    const index = game.walls.indexOf(wall);
    if (index >= 0) game.walls.splice(index, 1);
    const key = cellKey(wall);
    const mesh = wallMeshes.get(key);
    if (mesh) {
      wallRoot.remove(mesh);
      wallMeshes.delete(key);
    }
  }

  function rebuildWalls() {
    wallMeshes.forEach((mesh) => wallRoot.remove(mesh));
    wallMeshes.clear();
    game.walls.forEach((wall) => {
      const mesh = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.9, 0.9, 0.9, 2, 0.1),
        wallMaterialFor(wall.kind)
      );
      mesh.position.copy(cellWorld(wall));
      mesh.userData.wall = wall;
      wallRoot.add(mesh);
      wallMeshes.set(cellKey(wall), mesh);
    });
  }

  function updateStatueWalls() {
    for (let i = game.walls.length - 1; i >= 0; i -= 1) {
      const wall = game.walls[i];
      if (wall.kind !== 'statue' || wall.life === Infinity) continue;
      wall.life -= 1;
      if (wall.life <= 0) removeWall(wall);
    }
  }

  function addStatueWalls() {
    const candidates = game.snake.slice(2, 7);
    let added = 0;
    candidates.forEach((cell) => {
      if (added >= 3) return;
      if (cellDistance(cell, game.snake[0]) < 2) return;
      if (isBlockedCell(cell, { snake: false, fruits: true })) return;
      if (addWall(cell, 'statue', 2)) added += 1;
    });
  }

  function fruitSpawnType() {
    if (tallyOn()) return 'apple';
    if (effectOn('phasedFruit')) return 'dimension';
    return 'apple';
  }

  function acquireFruitVisual() {
    const visual = fruitMeshes.find((mesh) => !mesh.visible);
    if (!visual) return null;
    visual.visible = true;
    return visual;
  }

  function configureFruitVisual(fruit) {
    const visual = fruit.visual;
    if (!visual) return;
    const parts = visual.userData;
    const theme = currentTheme();
    const ghost = fruit.type === 'dimension' && fruit.dimension !== game.dimension;
    let bodyColor = COLORS.apple;
    let emissive = COLORS.appleEmissive;
    let ringColor = COLORS.apple;
    let outlineColor = theme.gridY;
    let leafVisible = true;

    if (fruit.type === 'poison') {
      bodyColor = 0x8b938c;
      emissive = 0x161c18;
      ringColor = 0x9aa39a;
      outlineColor = 0x7c867f;
      leafVisible = false;
    } else if (fruit.type === 'dimension') {
      bodyColor = fruit.dimension === 0 ? 0x8fd8ff : 0xc69bff;
      emissive = fruit.dimension === 0 ? 0x0c3450 : 0x2a1248;
      ringColor = bodyColor;
      outlineColor = bodyColor;
      if (ghost) {
        bodyColor = 0x40505a;
        emissive = 0x0a1014;
        ringColor = 0x50606a;
      }
    }

    if (!fruit.edible) {
      bodyColor = 0x5a3f2a;
      emissive = 0x1a0d06;
      ringColor = 0x8c6a45;
      outlineColor = 0x8c6a45;
    }
    if (fruit.locked) {
      bodyColor = 0x6d4a2e;
      ringColor = 0x9c7a42;
      outlineColor = 0x9c7a42;
    }

    parts.stem.visible = leafVisible;

    parts.leaf.visible = leafVisible;

    parts.body.material.color.setHex(bodyColor);
    parts.body.material.emissive.setHex(emissive);
    parts.body.material.emissiveIntensity = ghost ? 0.12 : 0.32;
    parts.body.material.transparent = ghost;
    parts.body.material.opacity = ghost ? 0.28 : 1;
    parts.outline.material.color.setHex(outlineColor);
    parts.outline.material.opacity = ghost ? 0.16 : 0.48;
    parts.ring.material.color.setHex(ringColor);
    parts.ring.material.opacity = ghost ? 0.1 : 0.34;
    fruit.baseScale = 1;
    visual.scale.setScalar(fruit.initial ? 1 : 0.001);
    fruit.ringColor = ringColor;
  }

  function spawnFruitAt(cell, type, extra) {
    if (!cell || !isInside(cell)) return null;
    if (isBlockedCell(cell, { fruits: true })) return null;
    const visual = acquireFruitVisual();
    if (!visual) return null;

    const fruit = {
      id: fruitId,
      cell: cloneCell(cell),
      pos: { x: cell.x, y: cell.y, z: cell.z },
      vel: null,
      winged: false,
      type: type || 'apple',
      value: 10,
      edible: true,
      locked: false,
      dimension: 0,
      pairId: null,
      index: 0,
      poison: false,
      portal: false,
      solid: true,
      spawn: extra && extra.initial ? 1 : 0,
      phase: Math.random() * Math.PI * 2,
      visual
    };
    fruitId += 1;

    if (extra) Object.assign(fruit, extra);
    if (fruit.type === 'dimension') {
      fruit.dimension = extra && typeof extra.dimension === 'number'
        ? extra.dimension
        : game.fruits.filter((item) => !item.poison).length % 2;
      fruit.value = 15;
    }

    fruit.visual.position.copy(cellWorld(fruit.cell));
    fruit.visual.userData.pivot.rotation.set(0, 0, 0);
    configureFruitVisual(fruit);
    game.fruits.push(fruit);
    if (effectOn('glidingFruit')) ensureWingedMotion(fruit);
    if (effectOn('shieldCage') && !fruit.poison) {
      const shield = makeShield(fruit);
      if (shield) {
        game.modeState.shields.push(shield);
        syncModeVisuals();
      }
    }
    updateFoodAlias();
    return fruit;
  }

  function releaseFruit(fruit) {
    const index = game.fruits.indexOf(fruit);
    if (index >= 0) game.fruits.splice(index, 1);
    if (fruit.visual) {
      fruit.visual.visible = false;
      fruit.visual.scale.setScalar(1);
      fruit.visual.userData.pivot.rotation.set(0, 0, 0);
      fruit.visual = null;
    }
    dropShieldForFruit(fruit);
    updateFoodAlias();
  }

  function clearFruits() {
    game.fruits.forEach((fruit) => {
      if (fruit.visual) {
        fruit.visual.visible = false;
        fruit.visual.scale.setScalar(1);
        fruit.visual.userData.pivot.rotation.set(0, 0, 0);
      }
    });
    game.fruits = [];
  }

  function updateFoodAlias() {
    const primary = game.fruits.find((fruit) =>
      fruit.edible && !fruit.locked && !fruit.poison && fruit.solid &&
      (fruit.type !== 'dimension' || fruit.dimension === game.dimension)
    ) || game.fruits.find((fruit) => !fruit.poison) || game.fruits[0];
    if (primary) {
      game.food = cloneCell(primary.cell);
      if (foodLight) {
        foodLight.position.copy(fruitWorldPosition(primary));
        foodLight.position.y += 0.16;
        foodLight.color.setHex(primary.ringColor || COLORS.apple);
      }
    }
  }

  function forwardCell(steps) {
    const head = game.snake[0];
    const distance = typeof steps === 'number' ? steps : 1;
    return {
      x: head.x + game.direction.x * distance,
      y: head.y + game.direction.y * distance,
      z: head.z + game.direction.z * distance
    };
  }

  function currentFruitRule() {
    return registry().fruitRulesById[settings.fruitRule] || FRUIT_RULES[0] || {};
  }

  function desiredInitialCount() {
    const rule = currentFruitRule();
    if (rule.kind === 'fixed' && rule.hasCount) return settings.fruitCount;
    if (typeof rule.initial === 'number') return rule.initial;
    return settings.fruitCount;
  }

  // How many fruit should be on the board after a refill, derived from the
  // fruit rule's declared "kind". New rules only need to pick a kind.
  function desiredFruitCount() {
    const rule = currentFruitRule();
    const kind = rule.kind || 'fixed';
    if (kind === 'dice') {
      if (logicalFruitCount() === 0) {
        game.modeState.diceRoll = 1 + Math.floor(Math.random() * 6);
        return game.modeState.diceRoll;
      }
      return logicalFruitCount();
    }
    if (kind === 'bomb') {
      return game.foodEaten >= 1
        ? Math.max(1, Math.round(rule.count || 24))
        : (typeof rule.initial === 'number' ? rule.initial : 1);
    }
    if (kind === 'tally') {
      return Math.max(1, Math.round(rule.count || 5));
    }
    // "fixed": hold an exact count. Use the live count when the rule owns it.
    return rule.hasCount ? settings.fruitCount : Math.max(1, Math.round(rule.count || 1));
  }

  function spawnRandomFruit(options) {
    const opts = options || {};
    const minDistance = typeof opts.minHeadDistance === 'number' ? opts.minHeadDistance : 2;
    let cell = randomFreeCell(minDistance);
    // Refills must still find a home on a crowded board. If every free cell is
    // close to the head, take one of them instead of leaving the board with no
    // fruit and no way to finish.
    if (!cell && opts.relaxDistance && minDistance > 0) {
      cell = randomFreeCell(0);
    }
    if (!cell) return null;
    const fruit = spawnFruitAt(cell, opts.type || fruitSpawnType(), opts.extra);
    if (fruit && opts.dimension !== undefined) {
      fruit.dimension = opts.dimension;
      configureFruitVisual(fruit);
    }
    return fruit;
  }

  function spawnPortalPartner(fruit) {
    if (!fruit) return null;
    const partner = spawnRandomFruit({ minHeadDistance: 2, type: fruit.type });
    if (!partner) return null;
    const pairId = fruit.pairId || fruit.id;
    fruit.pairId = pairId;
    partner.pairId = pairId;
    fruit.portal = true;
    partner.portal = true;
    configureFruitVisual(fruit);
    configureFruitVisual(partner);
    return partner;
  }

  function setupTally() {
    game.fruits.forEach((fruit, index) => {
      if (fruit.poison) return;
      fruit.index = index;
      fruit.edible = index === 0;
      configureFruitVisual(fruit);
    });
  }

  function spawnPoisonFruit() {
    if (!effectOn('poisonFruit')) return null;
    if (game.fruits.some((fruit) => fruit.poison)) return null;
    return spawnRandomFruit({
      minHeadDistance: 3,
      type: 'poison',
      extra: { poison: true, value: 0 }
    });
  }

  function setupKey() {
    if (!effectOn('keyLock')) return;
    const key = randomFreeCell(2);
    if (!key) {
      game.modeState.key = null;
      game.fruits.forEach((fruit) => {
        if (fruit.poison) return;
        fruit.locked = false;
        configureFruitVisual(fruit);
      });
      return;
    }
    game.modeState.key = key;
    game.fruits.forEach((fruit) => {
      if (fruit.poison) return;
      fruit.locked = true;
      configureFruitVisual(fruit);
    });
    syncModeVisuals();
  }

  function setupSokoban() {
    if (!effectOn('crateLock')) return;
    const target = randomFreeCell(2);
    if (!target) {
      unlockFruits();
      return;
    }
    game.modeState.target = target;
    const crate = randomFreeCell(2);
    if (!crate) {
      game.modeState.target = null;
      unlockFruits();
      return;
    }
    game.modeState.crate = crate;
    game.fruits.forEach((fruit) => {
      if (fruit.poison) return;
      fruit.locked = true;
      configureFruitVisual(fruit);
    });
    syncModeVisuals();
  }

  function spawnMine(minimumHeadDistance) {
    if (!effectOn('mines')) return;
    const cell = randomFreeCell(typeof minimumHeadDistance === 'number' ? minimumHeadDistance : 3);
    if (!cell) return;
    if (game.modeState.mines.length >= Math.max(1, effectValue('mines', 'max', 10))) game.modeState.mines.shift();
    game.modeState.mines.push({ cell, phase: Math.random() * Math.PI * 2 });
    syncModeVisuals();
  }

  function spawnGate() {
    if (!effectOn('gates')) return;
    if (game.modeState.gates.length >= Math.max(1, effectValue('gates', 'max', 6))) return;
    const a = randomFreeCell(3);
    if (!a) return;
    const b = randomFreeCell(3);
    if (!b) return;
    game.modeState.gates.push({ a, b });
    syncModeVisuals();
  }

  function spawnBridge() {
    if (!effectOn('bridges')) return;
    if (game.modeState.bridges.length >= Math.max(1, effectValue('bridges', 'max', 8))) return;
    const cell = randomFreeCell(3);
    if (!cell) return;
    game.modeState.bridges.push(cell);
    syncModeVisuals();
  }

  function addArrow(cell, direction) {
    if (!effectOn('turnTiles')) return;
    if (game.modeState.arrows.some((arrow) => sameCell(arrow.cell, cell))) return;
    game.modeState.arrows.push({ cell: cloneCell(cell), direction: cloneCell(direction) });
    if (game.modeState.arrows.length > Math.max(1, effectValue('turnTiles', 'max', 14))) game.modeState.arrows.shift();
    syncModeVisuals();
  }

  // A shield is a cage of cube faces around the fruit itself. Every face is
  // closed except the one or two that line up with a free neighbour, so the
  // fruit can only be reached by entering through an open side.
  //
  // Open only faces that lead somewhere the snake can actually come from, so a
  // caged fruit is never sealed inside the arena wall. The face pointing back
  // toward the head is always left open, otherwise a fruit that spawns ahead of
  // the snake would kill it on the first move.
  function pickShieldOpen(cell, fruit) {
    const reachable = [];
    SHIELD_NORMALS.forEach((normal, index) => {
      const neighbour = {
        x: cell.x + normal.x,
        y: cell.y + normal.y,
        z: cell.z + normal.z
      };
      if (isInside(neighbour) && !wallAt(neighbour)) reachable.push(index);
    });
    if (!reachable.length) return [0];

    // The head, not the fruit, decides which side must stay open.
    const head = game.snake[0] || cell;
    const delta = {
      x: head.x - cell.x,
      y: head.y - cell.y,
      z: head.z - cell.z
    };
    const ax = Math.abs(delta.x);
    const ay = Math.abs(delta.y);
    const az = Math.abs(delta.z);
    let towardHead;
    if (ax >= ay && ax >= az) {
      towardHead = { x: Math.sign(delta.x) || 1, y: 0, z: 0 };
    } else if (ay >= az) {
      towardHead = { x: 0, y: Math.sign(delta.y) || 1, z: 0 };
    } else {
      towardHead = { x: 0, y: 0, z: Math.sign(delta.z) || 1 };
    }
    const towardIndex = SHIELD_NORMALS.findIndex((normal) => sameCell(normal, towardHead));

    const open = [];
    if (towardIndex >= 0 && reachable.includes(towardIndex)) open.push(towardIndex);

    const pool = reachable.filter((index) => !open.includes(index));
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const swap = pool[i];
      pool[i] = pool[j];
      pool[j] = swap;
    }
    const wanted = Math.min(Math.max(1, effectValue('shieldCage', 'openFaces', 2)), reachable.length);
    while (open.length < wanted && pool.length) {
      open.push(pool.shift());
    }
    if (!open.length) open.push(reachable[0]);
    return open.sort((a, b) => a - b);
  }

  function makeShield(fruit) {
    if (!effectOn('shieldCage') || !fruit || fruit.poison) return null;
    const openIndices = pickShieldOpen(fruit.cell, fruit);
    return {
      cell: cloneCell(fruit.cell),
      fruitId: fruit.id,
      openIndices,
      faces: SHIELD_NORMALS
        .filter((normal, index) => !openIndices.includes(index))
        .map(cloneCell)
    };
  }

  // Cages are built once per fruit and kept while it lives, so the open faces
  // never flip on a player who has already committed to an approach.
  function refreshShields() {
    if (!effectOn('shieldCage')) {
      game.modeState.shields = [];
      return;
    }
    const fruits = game.fruits.filter((fruit) => !fruit.poison);
    const next = [];
    fruits.forEach((fruit) => {
      const existing = shieldForFruit(fruit);
      next.push(existing || makeShield(fruit));
    });
    game.modeState.shields = next.filter(Boolean);
    syncModeVisuals();
  }

  function shieldForFruit(fruit) {
    if (!fruit) return null;
    return game.modeState.shields.find((shield) => shield.fruitId === fruit.id) || null;
  }

  function shieldFruit(shield) {
    if (!shield) return null;
    return game.fruits.find((fruit) => fruit.id === shield.fruitId) || null;
  }

  // The head always touches the face of the cage that points back toward it,
  // so a fruit is protected when that particular face is closed.
  function shieldBlocksEntry(fruit, fromCell) {
    const shield = shieldForFruit(fruit);
    if (!shield) return false;
    const center = fruit.pos || fruit.cell;
    const from = fromCell || game.snake[0];
    const delta = {
      x: from.x - center.x,
      y: from.y - center.y,
      z: from.z - center.z
    };
    const ax = Math.abs(delta.x);
    const ay = Math.abs(delta.y);
    const az = Math.abs(delta.z);
    let entry;
    if (ax >= ay && ax >= az) {
      entry = { x: Math.sign(delta.x) || -1, y: 0, z: 0 };
    } else if (ay >= az) {
      entry = { x: 0, y: Math.sign(delta.y) || 1, z: 0 };
    } else {
      entry = { x: 0, y: 0, z: Math.sign(delta.z) || -1 };
    }
    return shield.faces.some((face) => sameCell(face, entry));
  }

  function dropShieldForFruit(fruit) {
    if (!fruit || !game.modeState.shields.length) return;
    const index = game.modeState.shields.findIndex((shield) => shield.fruitId === fruit.id);
    if (index >= 0) game.modeState.shields.splice(index, 1);
  }

  // In Winged the fruit drifts off its spawn cell, so the cage has to travel
  // with it or the rendered cube and the collision faces would drift apart.
  function syncShieldCells() {
    game.modeState.shields.forEach((shield) => {
      const fruit = shieldFruit(shield);
      if (!fruit) return;
      const cell = fruit.winged && fruit.pos ? wingedFruitCell(fruit.pos) : fruit.cell;
      if (!sameCell(shield.cell, cell)) shield.cell = cloneCell(cell);
    });
  }

  function spawnInitialFruits() {
    clearFruits();
    const dimensionMode = effectOn('phasedFruit') && !tallyOn();
    const portalPairs = effectOn('portalPairs') && !tallyOn() && !dimensionMode;
    const count = portalPairs ? Math.min(desiredInitialCount(), 12) : desiredInitialCount();
    const type = fruitSpawnType();
    const ahead = forwardCell();
    const farAhead = forwardCell(2);
    const initialExtra = { initial: true };
    if (dimensionMode) initialExtra.dimension = 0;
    let first = null;
    if (isInside(ahead) && !isBlockedCell(ahead, { fruits: false })) {
      first = spawnFruitAt(ahead, type, initialExtra);
    }
    if (!first && isInside(farAhead) && !isBlockedCell(farAhead, { fruits: false })) {
      first = spawnFruitAt(farAhead, type, initialExtra);
    }
    if (!first) {
      const fallback = randomFreeCell(1);
      if (fallback) {
        first = spawnFruitAt(fallback, type, initialExtra);
      }
    }

    if (first && portalPairs) spawnPortalPartner(first);

    if (dimensionMode) {
      for (let i = 1; i < count; i += 1) {
        if (!spawnRandomFruit({ minHeadDistance: 2, dimension: 0 })) break;
      }
      for (let i = 0; i < count; i += 1) {
        if (!spawnRandomFruit({ minHeadDistance: 2, dimension: 1 })) break;
      }
    } else {
      for (let i = 1; i < count; i += 1) {
        const fruit = spawnRandomFruit({ minHeadDistance: 2 });
        if (!fruit) break;
        if (portalPairs) spawnPortalPartner(fruit);
      }
    }

    if (tallyOn()) setupTally();
    spawnPoisonFruit();
    if (effectOn('keyLock')) setupKey();
    if (effectOn('crateLock')) setupSokoban();
    if (effectOn('mines')) {
      spawnMine(4);
      spawnMine(4);
    }
    refreshShields();
    updateFoodAlias();
  }

  function spawnDimensionFruit() {
    let zero = 0;
    let one = 0;
    game.fruits.forEach((fruit) => {
      if (fruit.type !== 'dimension' || fruit.poison) return;
      if (fruit.dimension === 0) zero += 1;
      else one += 1;
    });
    const dimension = zero <= one ? 0 : 1;
    return spawnRandomFruit({ minHeadDistance: 2, dimension, relaxDistance: true });
  }

  function logicalFruitCount() {
    if (effectOn('portalPairs') && !tallyOn()) {
      const ids = new Set();
      game.fruits.forEach((fruit) => {
        if (fruit.poison) return;
        ids.add(fruit.pairId || fruit.id);
      });
      return ids.size;
    }
    return game.fruits.filter((fruit) => !fruit.poison).length;
  }

  function boardIsFilled() {
    if (logicalFruitCount() !== 0) return false;
    const totalCells = settings.sizeX * settings.sizeY * settings.sizeZ;
    if (game.snake.length < totalCells) return false;
    return collectFreeCells(0).length === 0;
  }

  function refillFruits(eaten) {
    if (!eaten) return;
    updateStatueWalls();

    if (!eaten.poison && effectOn('poisonFruit')) {
      const poison = game.fruits.find((fruit) => fruit.poison);
      if (poison) releaseFruit(poison);
      spawnPoisonFruit();
    }

    if (tallyOn()) {
      if (logicalFruitCount() === 0) {
        const tally = currentFruitRule();
        const total = Math.max(1, Math.round(tally.count || 5));
        for (let i = 0; i < total; i += 1) {
          const fruit = spawnRandomFruit({ minHeadDistance: 2, relaxDistance: true });
          if (!fruit) break;
        }
        setupTally();
      } else {
        const next = game.fruits
          .filter((fruit) => !fruit.poison)
          .sort((a, b) => a.index - b.index)[0];
        if (next) {
          next.edible = true;
          configureFruitVisual(next);
        }
      }
    } else {
      const dimensionMode = effectOn('phasedFruit') && !tallyOn();
      let desired = desiredFruitCount();
      if (dimensionMode) desired *= 2;

      if (effectOn('portalPairs') && !tallyOn() && !dimensionMode) {
        desired = Math.min(desired, 12);
      }

      let guard = 0;
      const spawnGuard = Math.max(40, desired + 4);
      while (logicalFruitCount() < desired && guard < spawnGuard) {
        guard += 1;
        if (dimensionMode) {
          if (!spawnDimensionFruit()) break;
        } else {
          const fruit = spawnRandomFruit({ minHeadDistance: 2, relaxDistance: true });
          if (!fruit) break;
          if (effectOn('portalPairs')) spawnPortalPartner(fruit);
        }
      }
    }

    if (effectOn('keyLock')) setupKey();
    if (effectOn('crateLock')) setupSokoban();
    if (effectOn('mines')) spawnMine(3);
    if (effectOn('gates') && game.foodEaten % 2 === 1) spawnGate();
    if (effectOn('bridges') && game.foodEaten % 2 === 1) spawnBridge();
    if (effectOn('statueWalls')) addStatueWalls();
    refreshShields();
    updateFoodAlias();
  }

  function resetGame() {
    clearGameTimers();
    setPhase('start');
    game.modeState = emptyModeState();

    let spawnX = Math.floor((settings.sizeX - 1) / 2);
    const spawnY = Math.floor((settings.sizeY - 1) / 2);
    if (effectOn('mirrorSnake') && settings.sizeX >= 3) {
      spawnX = spawnX > 0 ? spawnX - 1 : spawnX + 1;
    }
    const spawnZ = settings.sizeZ >= 4
      ? clamp(Math.floor((settings.sizeZ - 1) / 2), 1, settings.sizeZ - 3)
      : 1;
    const length = settings.sizeZ >= 4 ? 3 : 2;
    game.snake = [];
    for (let i = 0; i < length; i += 1) {
      game.snake.push({ x: spawnX, y: spawnY, z: spawnZ + i });
    }

    game.previousSnake = game.snake.map(cloneCell);
    game.snakeBreaks = [];
    game.direction = cloneCell(INITIAL_DIRECTION);
    game.up = cloneCell(INITIAL_UP);
    game.right = crossVector(game.direction, game.up);
    game.queue = [];
    game.score = 0;
    game.level = 1;
    game.foodEaten = 0;
    game.interval = getIntervalForLevel(1);
    game.tickElapsed = 0;
    game.lastProgress = 0;
    game.tickCount = 0;
    game.dimension = 0;
    game.poisonTicks = 0;
    game.turnLock = 0;
    game.runTime = 0;
    game.newBest = false;
    game.walls = [];
    game.mirrorSnake = [];

    snakePulse = 0;
    arenaPulse = 0;
    shake = 0;
    cameraSnap = true;
    burstActive = false;
    burstAge = 0;
    burstBoxAge = 0;
    if (particleGroup) particleGroup.visible = false;
    if (burstBox) burstBox.visible = false;
    if (els.flash) els.flash.classList.remove('is-active');
    if (els.newBest) els.newBest.hidden = true;

    clearFruits();
    rebuildWalls();
    clearModeRoot();
    buildSnakeMeshes();
    updateMirrorSnake();
    spawnInitialFruits();
    syncModeVisuals();
    applyLightingMode();
    syncArenaModeVisuals();
    updateTimerUI();
    updateStats();
    updateBestLabels();
    syncCameraUI();
  }

  function beginGame() {
    if (game.phase === 'playing' || game.phase === 'paused') return;

    skinPreviewActive = false;
    skinPreviewBlend = 0;

    clearGameTimers();
    hideOverlays();
    hideQuickRestart();
    resetGame();
    setPhase('playing');
    updateCameraProjection();
    updateCamera(0.016, elapsed);
    syncSettingsUI();
    syncPauseButton();
    updateStats();
    sound.unlock();
    sound.start();
    focusCanvas();
    announce('Game started. Use arrow keys or WASD to steer. Press C to switch cameras.');
  }

  function pauseGame() {
    if (game.phase !== 'playing') return;
    game.queue = [];
    setPhase('paused');
    syncPauseButton();
    sound.click();
    openOverlay(els.pauseOverlay, els.resumeButton);
    announce('Game paused.');
  }

  function resumeGame() {
    if (game.phase !== 'paused') return;
    setPhase('playing');
    hideOverlays();
    syncPauseButton();
    sound.click();
    focusCanvas();
    announce('Game resumed.');
  }

  function showStart() {
    setPhase('start');
    syncSkinPreviewToActiveTab();
    updateCameraProjection();
    updateCamera(0.016, elapsed);
    syncPauseButton();
    updateStats();
    updateBestLabels();
    hideQuickRestart();
    openOverlay(els.startOverlay, els.startButton);
    announce('Snake 3D. Steer a snake through a 3D board. Eat apples, avoid the walls and your tail. Press Enter to start.');
  }

  function returnToStart() {
    clearGameTimers();
    resetGame();
    showStart();
  }

  function showQuickRestart() {
    if (!els.quickRestart) return;
    if (els.quickScore) els.quickScore.textContent = String(game.score);
    els.quickRestart.hidden = false;
  }

  function hideQuickRestart() {
    if (els.quickRestart) els.quickRestart.hidden = true;
  }

  function endGame(reason) {
    if (game.phase !== 'playing') return;

    setPhase('dying');
    game.queue = [];
    clearGameTimers();
    snapSnakeToTargets();
    syncPauseButton();
    sound.gameOver();
    triggerFlash();
    if (!REDUCED_MOTION) shake = 0.28;

    game.newBest = game.score > game.best;
    if (game.newBest) {
      game.best = game.score;
      writeStorage(HIGH_SCORE_KEY, String(game.best));
    }
    if (settings.timer && game.score > 0) {
      const key = bestTimeKey();
      const previous = game.bestTimes[key];
      if (!previous || game.runTime < previous) {
        game.bestTimes[key] = Math.round(game.runTime);
        writeStorage(TIME_KEY, JSON.stringify(game.bestTimes));
      }
    }
    updateStats();
    updateBestLabels();
    announce('Game over. Score ' + game.score + '.');

    const delay = REDUCED_MOTION ? 420 : 720;
    overlayTimer = window.setTimeout(() => {
      overlayTimer = null;
      showGameOver(reason);
    }, delay);
  }

  function showGameOver(reason) {
    if (game.phase !== 'dying') return;

    setPhase('over');
    syncPauseButton();

    const messages = DEATH_MESSAGES;
    const fallback = messages.wall || 'Game over.';
    if (els.overReason) {
      els.overReason.textContent = messages[reason] || fallback;
    }
    if (els.finalScore) els.finalScore.textContent = String(game.score);
    if (els.finalBest) els.finalBest.textContent = String(game.best);
    if (els.finalLevel) els.finalLevel.textContent = String(game.level);
    if (els.newBest) els.newBest.hidden = !game.newBest;

    updateBestLabels();
    if (settings.deathPopup) {
      hideQuickRestart();
      openOverlay(els.overOverlay, els.restartButton);
    } else {
      hideOverlays();
      showQuickRestart();
    }
    announce(
      'Game over. ' + (messages[reason] || fallback) +
      ' Final score ' + game.score + '. Best score ' + game.best + '.'
    );
  }

  function queueSteer(action) {
    if (!action || game.phase !== 'playing' || game.poisonTicks > 0) return;
    if (game.queue.length >= MAX_QUEUE) return;

    let frame = currentFrame();
    for (let i = 0; i < game.queue.length; i += 1) {
      frame = steerFrame(frame, game.queue[i]);
    }

    const candidate = steerFrame(frame, action);
    if (dotVector(candidate.direction, frame.direction) < -0.5) return;
    if (sameCell(candidate.direction, frame.direction)) return;

    game.queue.push(action);
  }

  function setDirection(direction) {
    const nextDirection = cloneCell(direction);
    let nextUp = game.up;
    if (Math.abs(dotVector(nextDirection, nextUp)) > 0.5) {
      const candidates = [
        { x: 1, y: 0, z: 0 },
        { x: 0, y: 1, z: 0 },
        { x: 0, y: 0, z: 1 }
      ];
      nextUp = candidates.find((candidate) =>
        Math.abs(dotVector(candidate, nextDirection)) < 0.5
      ) || { x: 0, y: 1, z: 0 };
    }
    game.direction = nextDirection;
    game.up = cloneCell(nextUp);
    game.right = crossVector(game.direction, game.up);
  }

  function choosePoisonDirection() {
    const head = game.snake[0];
    const directions = [
      { x: 1, y: 0, z: 0 }, { x: -1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 },
      { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: -1 }
    ];
    const reverse = negateVector(game.direction);
    const options = directions.filter((direction) => {
      if (sameCell(direction, reverse)) return false;
      const cell = {
        x: head.x + direction.x,
        y: head.y + direction.y,
        z: head.z + direction.z
      };
      if (!isInside(cell) || wallAt(cell)) return false;
      if (game.snake.some((segment) => sameCell(segment, cell))) return false;
      if (fruitAt(cell)) return false;
      return true;
    });
    if (options.length) {
      setDirection(options[Math.floor(Math.random() * options.length)]);
    }
  }

  function unlockFruits() {
    game.modeState.key = null;
    game.modeState.crate = null;
    game.modeState.target = null;
    game.fruits.forEach((fruit) => {
      if (fruit.poison) return;
      fruit.locked = false;
      configureFruitVisual(fruit);
    });
    syncModeVisuals();
  }

  function fruitCanMoveTo(fruit, cell) {
    if (!isInside(cell)) return false;
    if (isBlockedCell(cell, { fruits: true })) return false;
    return true;
  }

  function moveFruitTo(fruit, cell) {
    fruit.cell = cloneCell(cell);
    fruit.pos = { x: cell.x, y: cell.y, z: cell.z };
  }

  function randomWingedDirection() {
    let direction;
    do {
      direction = {
        x: Math.random() * 2 - 1,
        y: Math.random() * 2 - 1,
        z: Math.random() * 2 - 1
      };
    } while (Math.hypot(direction.x, direction.y, direction.z) < 0.2);
    const length = Math.hypot(direction.x, direction.y, direction.z);
    return {
      x: direction.x / length,
      y: direction.y / length,
      z: direction.z / length
    };
  }

  function wingedFruitSpeed() {
    const min = effectValue('glidingFruit', 'minSpeed', 2.7);
    const max = effectValue('glidingFruit', 'maxSpeed', 5.2);
    return clamp(1 / Math.max(game.interval, MIN_TICK), min, max);
  }

  function ensureWingedMotion(fruit) {
    if (fruit.winged) return;
    fruit.winged = true;
    fruit.speedScale = 0.9 + Math.random() * 0.2;
    if (!fruit.pos) {
      fruit.pos = { x: fruit.cell.x, y: fruit.cell.y, z: fruit.cell.z };
    }
    const direction = randomWingedDirection();
    const speed = wingedFruitSpeed() * fruit.speedScale;
    fruit.vel = {
      x: direction.x * speed,
      y: direction.y * speed,
      z: direction.z * speed
    };
  }

  function wingedBounds() {
    const radius = effectValue('glidingFruit', 'radius', 0.38);
    return {
      minX: -0.5 + radius,
      maxX: settings.sizeX - 0.5 - radius,
      minY: -0.5 + radius,
      maxY: settings.sizeY - 0.5 - radius,
      minZ: -0.5 + radius,
      maxZ: settings.sizeZ - 0.5 - radius
    };
  }

  function wingedFruitCell(position) {
    return {
      x: clamp(Math.round(position.x), 0, settings.sizeX - 1),
      y: clamp(Math.round(position.y), 0, settings.sizeY - 1),
      z: clamp(Math.round(position.z), 0, settings.sizeZ - 1)
    };
  }

  // A gliding fruit is a solid object. It bounces off walls, the snake body and
  // every other fruit instead of drifting through them. The test is a real
  // distance check rather than a cell comparison, because a fruit can clip the
  // edge of a neighbouring cell without ever sharing its centre.
  const FRUIT_SOLID_RADIUS = 0.74;

  function fruitContactsSolid(fruit) {
    const pos = fruit.pos;
    if (!pos) return false;

    if (wallAt(wingedFruitCell(pos))) return true;

    const fruitHit = FRUIT_SOLID_RADIUS;
    for (let i = 0; i < game.fruits.length; i += 1) {
      const other = game.fruits[i];
      if (other === fruit) continue;
      const otherPos = other.pos || other.cell;
      if (Math.hypot(otherPos.x - pos.x, otherPos.y - pos.y, otherPos.z - pos.z) < fruitHit) {
        return true;
      }
    }

    const bodyHit = FRUIT_SOLID_RADIUS;
    for (let i = 1; i < game.snake.length; i += 1) {
      if (isHollowSegment(i)) continue;
      const segment = game.snake[i];
      if (Math.hypot(segment.x - pos.x, segment.y - pos.y, segment.z - pos.z) < bodyHit) {
        return true;
      }
    }

    if (effectOn('mirrorSnake')) {
      for (let i = 0; i < game.mirrorSnake.length; i += 1) {
        const segment = game.mirrorSnake[i];
        if (Math.hypot(segment.x - pos.x, segment.y - pos.y, segment.z - pos.z) < bodyHit) {
          return true;
        }
      }
    }

    return false;
  }

  function stepWingedAxis(fruit, axis, delta, min, max) {
    const previous = fruit.pos[axis];
    let next = previous + delta;
    if (next < min) {
      next = min;
      fruit.vel[axis] = Math.abs(fruit.vel[axis]);
    } else if (next > max) {
      next = max;
      fruit.vel[axis] = -Math.abs(fruit.vel[axis]);
    }

    fruit.pos[axis] = next;
    if (fruitContactsSolid(fruit)) {
      fruit.pos[axis] = previous;
      fruit.vel[axis] = -fruit.vel[axis];
    }
  }

  // The snake moves on the tick, the fruit moves on the frame, so a body segment
  // can sweep into a fruit that was legal a moment ago. Push the fruit back out
  // along the shortest escape route so nothing ever renders inside the body.
  function separateFruitFromSolids(fruit) {
    const pos = fruit.pos;
    if (!pos) return;

    const limit = FRUIT_SOLID_RADIUS;
    const bounds = wingedBounds();
    let pushX = 0;
    let pushY = 0;
    let pushZ = 0;
    let worst = 0;

    const consider = (target) => {
      const dx = pos.x - target.x;
      const dy = pos.y - target.y;
      const dz = pos.z - target.z;
      const distance = Math.hypot(dx, dy, dz);
      if (distance >= limit) return;
      const overlap = limit - distance;
      if (overlap <= worst) return;
      worst = overlap;
      if (distance > 0.0001) {
        pushX = dx / distance;
        pushY = dy / distance;
        pushZ = dz / distance;
      } else {
        pushX = 1;
        pushY = 0;
        pushZ = 0;
      }
    };

    for (let i = 1; i < game.snake.length; i += 1) {
      if (isHollowSegment(i)) continue;
      consider(game.snake[i]);
    }
    if (effectOn('mirrorSnake')) {
      game.mirrorSnake.forEach(consider);
    }
    game.fruits.forEach((other) => {
      if (other === fruit) return;
      const otherPos = other.pos || other.cell;
      consider(otherPos);
    });

    if (worst <= 0) return;

    const escape = worst + 0.02;
    pos.x = clamp(pos.x + pushX * escape, bounds.minX, bounds.maxX);
    pos.y = clamp(pos.y + pushY * escape, bounds.minY, bounds.maxY);
    pos.z = clamp(pos.z + pushZ * escape, bounds.minZ, bounds.maxZ);

    if (fruit.vel) {
      fruit.vel.x = pushX * Math.abs(fruit.vel.x) + pushX * 0.35;
      fruit.vel.y = pushY * Math.abs(fruit.vel.y) + pushY * 0.35;
      fruit.vel.z = pushZ * Math.abs(fruit.vel.z) + pushZ * 0.35;
    }
  }

  function stepWingedFruit(fruit, dt) {
    const bounds = wingedBounds();
    stepWingedAxis(fruit, 'x', fruit.vel.x * dt, bounds.minX, bounds.maxX);
    stepWingedAxis(fruit, 'y', fruit.vel.y * dt, bounds.minY, bounds.maxY);
    stepWingedAxis(fruit, 'z', fruit.vel.z * dt, bounds.minZ, bounds.maxZ);
  }

  function updateWingedFruits(dt) {
    if (game.phase !== 'playing' || debugTicksPaused || !effectOn('glidingFruit')) return;
    game.fruits.forEach((fruit) => {
      ensureWingedMotion(fruit);
      const targetSpeed = wingedFruitSpeed() * (fruit.speedScale || 1);
      const speed = Math.hypot(fruit.vel.x, fruit.vel.y, fruit.vel.z) || targetSpeed;
      if (speed > 0.0001) {
        const scale = targetSpeed / speed;
        fruit.vel.x *= scale;
        fruit.vel.y *= scale;
        fruit.vel.z *= scale;
      }
      const steps = clamp(Math.ceil(targetSpeed * dt / 0.18), 1, 6);
      const stepDt = dt / steps;
      for (let i = 0; i < steps; i += 1) {
        stepWingedFruit(fruit, stepDt);
      }
      separateFruitFromSolids(fruit);
      const cell = wingedFruitCell(fruit.pos);
      if (!sameCell(cell, fruit.cell)) {
        fruit.cell = cell;
      }
    });
    if (effectOn('shieldCage')) syncShieldCells();
  }

  function stepMagnetFruits() {
    if (!effectOn('magnetFruit')) return;
    const head = game.snake[0];
    game.fruits.forEach((fruit) => {
      if (fruit.winged && fruit.pos && fruit.vel) {
        const dx = head.x - fruit.pos.x;
        const dy = head.y - fruit.pos.y;
        const dz = head.z - fruit.pos.z;
        const length = Math.hypot(dx, dy, dz);
        if (length <= 1.15) return;
        const speed = Math.hypot(fruit.vel.x, fruit.vel.y, fruit.vel.z) || effectValue('glidingFruit', 'speed', 3.05);
        const pull = 0.42;
        const vx = fruit.vel.x / speed * (1 - pull) + dx / length * pull;
        const vy = fruit.vel.y / speed * (1 - pull) + dy / length * pull;
        const vz = fruit.vel.z / speed * (1 - pull) + dz / length * pull;
        const nextLength = Math.hypot(vx, vy, vz) || 1;
        fruit.vel.x = vx / nextLength * speed;
        fruit.vel.y = vy / nextLength * speed;
        fruit.vel.z = vz / nextLength * speed;
        return;
      }

      const distance = cellDistance(fruit.cell, head);
      if (distance <= 1) return;
      const axes = [
        { axis: 'x', delta: head.x - fruit.cell.x },
        { axis: 'y', delta: head.y - fruit.cell.y },
        { axis: 'z', delta: head.z - fruit.cell.z }
      ].filter((entry) => entry.delta !== 0)
        .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

      for (let i = 0; i < axes.length; i += 1) {
        const direction = { x: 0, y: 0, z: 0 };
        direction[axes[i].axis] = Math.sign(axes[i].delta);
        const cell = {
          x: fruit.cell.x + direction.x,
          y: fruit.cell.y + direction.y,
          z: fruit.cell.z + direction.z
        };
        if (!fruitCanMoveTo(fruit, cell)) continue;
        moveFruitTo(fruit, cell);
        return;
      }
    });
    updateFoodAlias();
  }

  // Hotdog walls ring the cell you just left, so the four sides of your wake
  // are always one block behind the head. The head's own neighbours stay clear,
  // which is what keeps a single turn legal, while the walls around your wake
  // are what make a U-turn fatal. Each wall fades out after its configured
  // trailWalls.life and is gone for good.
  function addHotdogWalls() {
    if (!effectOn('trailWalls')) return;
    const head = game.snake[0];
    if (!head) return;
    const behind = {
      x: head.x - game.direction.x,
      y: head.y - game.direction.y,
      z: head.z - game.direction.z
    };
    const sides = [
      game.right,
      negateVector(game.right),
      game.up,
      negateVector(game.up)
    ];
    sides.forEach((side) => {
      const cell = {
        x: behind.x + side.x,
        y: behind.y + side.y,
        z: behind.z + side.z
      };
      if (!isInside(cell)) return;
      // Never bury a fruit you have not eaten yet, and never spawn on the snake.
      if (fruitAt(cell)) return;
      if (isBlockedCell(cell, { snake: true, fruits: true })) return;
      addWall(cell, 'hotdog', effectValue('trailWalls', 'life', 5));
    });
  }

  function updateHotdogWalls() {
    for (let i = game.walls.length - 1; i >= 0; i -= 1) {
      const wall = game.walls[i];
      if (wall.kind !== 'hotdog') continue;
      // A fruit can drift into a wall cell; drop the wall rather than the fruit.
      if (fruitAt(wall)) {
        removeWall(wall);
        continue;
      }
      if (wall.life === Infinity) continue;
      wall.life -= 1;
      if (wall.life <= 0) removeWall(wall);
    }
  }

  function spawnWallModeWall() {
    if (!effectOn('wallPerFruit')) return;
    const cells = collectFreeCells(4).filter((cell) =>
      !game.walls.some((wall) => cellDistance(wall, cell) <= 1)
    );
    if (!cells.length) return;
    addWall(cells[Math.floor(Math.random() * cells.length)], 'wall', Infinity);
  }

  function updateMineDanger(cell) {
    if (!effectOn('mines') || immortal()) return false;
    const state = game.modeState;
    const nearby = state.mines.find((mine) =>
      !sameCell(mine.cell, cell) && cellDistance(mine.cell, cell) <= 1
    );
    if (nearby) {
      if (state.mineCell === nearby) {
        state.mineTimer += 1;
        if (state.mineTimer >= 4) return true;
      } else {
        state.mineCell = nearby;
        state.mineTimer = 1;
      }
      return false;
    }

    if (state.mineCell) {
      const index = state.mines.indexOf(state.mineCell);
      if (index >= 0) {
        state.mines.splice(index, 1);
        syncModeVisuals();
      }
    }
    state.mineCell = null;
    state.mineTimer = 0;
    return false;
  }

  function refreshMirrorVisual() {
    if (modeMeshes.mirror) {
      modeRoot.remove(modeMeshes.mirror);
      modeMeshes.mirror = null;
    }
    updateMirrorVisual();
  }

  function stepGame() {
    if (game.phase !== 'playing') return;
    game.tickCount += 1;

    if (effectOn('magnetFruit')) {
      stepMagnetFruits();
    }

    const arrowHere = effectOn('turnTiles')
      ? game.modeState.arrows.find((arrow) => sameCell(arrow.cell, game.snake[0]))
      : null;
    if (arrowHere) {
      if (dotVector(game.direction, arrowHere.direction) < -0.5) {
        endGame('wall');
        return;
      }
      setDirection(arrowHere.direction);
      game.queue = [];
      game.modeState.arrows = game.modeState.arrows.filter((arrow) => arrow !== arrowHere);
      syncModeVisuals();
    }

    const oldHead = cloneCell(game.snake[0]);
    const oldDirection = cloneCell(game.direction);
    let turned = false;

    if (game.poisonTicks > 0) {
      game.poisonTicks -= 1;
      choosePoisonDirection();
      turned = !sameCell(oldDirection, game.direction);
    } else if (game.turnLock > 0) {
      game.turnLock -= 1;
      game.queue = [];
    } else if (game.queue.length > 0) {
      applySteer(game.queue.shift());
      turned = !sameCell(oldDirection, game.direction);
    }

    const head = game.snake[0];
    let next = {
      x: head.x + game.direction.x,
      y: head.y + game.direction.y,
      z: head.z + game.direction.z
    };
    let wrapped = false;
    let teleported = false;
    let headJumped = false;
    let snakeReversed = false;

    if (effectOn('gates')) {
      const gate = game.modeState.gates.find((item) =>
        sameCell(item.a, next) || sameCell(item.b, next)
      );
      if (gate) {
        next = sameCell(gate.a, next) ? cloneCell(gate.b) : cloneCell(gate.a);
        teleported = true;
        headJumped = true;
        cameraSnap = true;
      }
    }

    if (!isInside(next)) {
      if (effectOn('wrapEdges') || immortal()) {
        next = wrapCell(next);
        wrapped = true;
        headJumped = true;
        cameraSnap = true;
      } else {
        endGame('wall');
        return;
      }
    }

    if (wallAt(next) && !immortal()) {
      endGame('wall');
      return;
    }

    if (game.modeState.crate && sameCell(game.modeState.crate, next) && !immortal()) {
      const push = {
        x: next.x + game.direction.x,
        y: next.y + game.direction.y,
        z: next.z + game.direction.z
      };
      const blocked = !isInside(push) || wallAt(push) ||
        game.snake.some((segment) => sameCell(segment, push)) ||
        fruitAt(push) ||
        game.modeState.mines.some((mine) => sameCell(mine.cell, push));
      if (blocked) {
        const relocation = randomFreeCell(2);
        if (relocation) game.modeState.crate = relocation;
      } else {
        game.modeState.crate = push;
        if (sameCell(push, game.modeState.target)) unlockFruits();
      }
      syncModeVisuals();
    }

    if (game.modeState.key && sameCell(game.modeState.key, next)) {
      unlockFruits();
    }

    if (effectOn('mines') &&
        game.modeState.mines.some((mine) => sameCell(mine.cell, next)) &&
        !immortal()) {
      endGame('mine');
      return;
    }

    if (!immortal()) {
      const shielded = fruitAt(next) || wingedFruitNear(next);
      if (shielded && shieldBlocksEntry(shielded)) {
        endGame('shield');
        return;
      }
    }

    if (effectOn('mirrorSnake') &&
        game.mirrorSnake.some((segment) => sameCell(segment, next)) &&
        !immortal()) {
      endGame('mirror');
      return;
    }

    if (effectOn('bridges') && !fruitAt(next)) {
      const bridge = game.modeState.bridges.find((cell) => sameCell(cell, next));
      if (bridge) {
        const extra = {
          x: next.x + game.direction.x,
          y: next.y + game.direction.y,
          z: next.z + game.direction.z
        };
        if (isInside(extra) && !wallAt(extra) && !fruitAt(extra) &&
            !game.snake.some((segment) => sameCell(segment, extra))) {
          next = extra;
          teleported = true;
          cameraSnap = true;
        }
      }
    }

    let fruit = fruitAt(next);
    if (!fruit) fruit = wingedFruitNear(next);
    let willEat = false;
    if (fruit) {
      if (fruit.poison) {
        willEat = true;
      } else if (fruit.locked || !fruit.edible) {
        if (!immortal()) {
          endGame('wall');
          return;
        }
      } else if (fruit.type === 'dimension' && fruit.dimension !== game.dimension) {
        willEat = false;
      } else {
        willEat = true;
      }
    }

    if (!immortal()) {
      const bodyLimit = (willEat || effectOn('trailWalls'))
        ? game.snake.length
        : game.snake.length - 1;
      for (let i = 0; i < bodyLimit; i += 1) {
        if (isHollowSegment(i)) continue;
        if (sameCell(game.snake[i], next)) {
          endGame('self');
          return;
        }
      }
    }

    if (updateMineDanger(next)) {
      endGame('mine');
      return;
    }

    game.previousSnake = game.snake.map(cloneCell);
    let leveledUp = false;

    if (willEat && fruit) {
      const eatenCell = cloneCell(fruit.cell);
      const value = fruit.value || 0;
      const wasPoison = fruit.poison;
      let partner = null;

      if (fruit.portal) {
        partner = game.fruits.find((item) =>
          item !== fruit && item.pairId && item.pairId === fruit.pairId
        ) || null;
        if (partner) {
          const partnerCell = cloneCell(partner.cell);
          const partnerBlocked = wallAt(partnerCell) ||
            game.snake.some((segment) => sameCell(segment, partnerCell));
          releaseFruit(partner);
          if (!partnerBlocked) {
            next = partnerCell;
            teleported = true;
            headJumped = true;
            cameraSnap = true;
          }
        }
      }

      releaseFruit(fruit);

      if (wasPoison) {
        game.poisonTicks = Math.max(8, Math.floor(game.snake.length * 2 / 3));
        game.queue = [];
        game.snake = [next, ...game.snake.slice(0, -1)];
        sound.poison();
        announce('Poisoned. Control lost for ' + game.poisonTicks + ' ticks.');
        spawnPoisonFruit();
        triggerEatBurst(eatenCell);
      } else {
        game.score += value;
        game.foodEaten += 1;
        if (fruit.type === 'dimension') {
          game.dimension = game.dimension === 0 ? 1 : 0;
          game.fruits.forEach((item) => {
            if (item.type === 'dimension') configureFruitVisual(item);
          });
        }

        const growth = growthPerFruit();
        game.snake = [next, ...game.snake];
        for (let i = 1; i < growth; i += 1) {
          game.snake.push(cloneCell(game.snake[game.snake.length - 1]));
        }
        syncSnakeMeshes();

        if (game.foodEaten % LEVEL_EVERY === 0) {
          game.level += 1;
          game.interval = getIntervalForLevel(game.level);
          leveledUp = true;
        }

        if (effectOn('swapEnds')) {
          game.snake.reverse();
          setDirection(negateVector(game.direction));
          game.queue = [];
          game.turnLock = Math.max(game.turnLock, 2);
          teleported = true;
          snakeReversed = true;
          cameraSnap = true;
        }

        lightBoost = 1;
        snakePulse = 1;
        arenaPulse = 1;
        updateStats(true, leveledUp);
        triggerEatBurst(eatenCell);
        if (leveledUp) {
          sound.levelUp();
          announce('Level ' + game.level + '. Speed increased.');
        } else {
          sound.eat();
        }

        refillFruits(fruit);
        spawnWallModeWall();
        if (game.phase !== 'playing') return;

        if (boardIsFilled()) {
          endGame('win');
          return;
        }
      }
    } else {
      game.snake = [next, ...game.snake.slice(0, -1)];
    }

    if (turned && effectOn('turnTiles')) {
      addArrow(oldHead, game.direction);
    }

    if (wrapped || teleported) {
      game.previousSnake = game.snake.map(cloneCell);
    }

    if (snakeReversed) {
      game.snakeBreaks = [];
    } else {
      game.snakeBreaks = game.snakeBreaks
        .map((index) => index + 1)
        .filter((index) => index > 0 && index <= game.snake.length);
      if (headJumped && game.snake.length > 1 && !game.snakeBreaks.includes(1)) {
        game.snakeBreaks.push(1);
        game.snakeBreaks.sort((a, b) => a - b);
      }
    }

    updateMeshTargets();
    updateMirrorSnake();
    refreshMirrorVisual();
    updateHotdogWalls();
    addHotdogWalls();

    // The winning cell can also be reached on a normal move (for example after
    // an overlap resolves), so do not rely on the eat branch to notice a full board.
    if (boardIsFilled()) {
      endGame('win');
    }
  }

  function initUI() {
    overlays.forEach((overlay) => {
      if (!overlay) return;
      overlay.setAttribute('aria-hidden', overlay.classList.contains('is-open') ? 'false' : 'true');
    });

    applySoundUI();
    syncPauseButton();
    syncCameraUI();
    updateStats();
    updateBestLabels();
    syncSettingsUI();

    els.startButton.addEventListener('click', beginGame);
    els.resumeButton.addEventListener('click', resumeGame);
    els.restartButton.addEventListener('click', beginGame);
    els.pauseButton.addEventListener('click', () => {
      if (game.phase === 'playing') {
        pauseGame();
      } else if (game.phase === 'paused') {
        resumeGame();
      }
    });
    els.soundButton.addEventListener('click', toggleMute);
    els.cameraButton.addEventListener('click', toggleCamera);

    if (els.menuButton) els.menuButton.addEventListener('click', returnToStart);
    if (els.overSettingsButton) els.overSettingsButton.addEventListener('click', returnToStart);
    if (els.quickRestartButton) els.quickRestartButton.addEventListener('click', beginGame);
    if (els.quickSettingsButton) els.quickSettingsButton.addEventListener('click', returnToStart);

    initSettingsUI();

    [els.score, els.level].forEach((element) => {
      if (!element) return;
      element.addEventListener('animationend', () => {
        element.classList.remove('is-bump');
      });
    });
  }

  function initSettingsTabs() {
    const tabs = Array.from(document.querySelectorAll('[data-settings-tab]'));
    const panels = Array.from(document.querySelectorAll('[data-settings-panel]'));
    if (tabs.length === 0 || panels.length === 0) return;

    const scroller = document.querySelector('.settings-scroll');

    const selectTab = (tab, focusTab) => {
      tabs.forEach((item) => {
        const active = item === tab;
        item.setAttribute('aria-selected', active ? 'true' : 'false');
        item.tabIndex = active ? 0 : -1;
      });
      panels.forEach((panel) => {
        panel.hidden = panel.id !== tab.getAttribute('aria-controls');
      });
      skinPreviewActive = tab.id === 'tab-snake';
      if (scroller) scroller.scrollTop = 0;
      if (focusTab) tab.focus();
    };

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab, false));
      tab.addEventListener('keydown', (event) => {
        let nextIndex = null;
        if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
        else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = tabs.length - 1;
        if (nextIndex === null) return;
        event.preventDefault();
        selectTab(tabs[nextIndex], true);
      });
    });

    const activeTab = tabs.find((tab) => tab.getAttribute('aria-selected') === 'true') || tabs[0];
    selectTab(activeTab, false);
  }

  function syncSkinPreviewToActiveTab() {
    const tab = document.querySelector('[data-settings-tab][aria-selected="true"]');
    skinPreviewActive = Boolean(tab && tab.id === 'tab-snake');
  }

  // Mods read as a plain checklist: name on the left, one-line rule under it,
  // a small tick on the right. Every row comes from the content registry, so a
  // new mode in a JSON pack shows up here with no UI changes.
  function renderModsGrid() {
    if (!els.modsGrid) return;
    els.modsGrid.textContent = '';
    registry().modes.forEach((mode) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'mod-row';
      row.dataset.value = mode.id;
      row.setAttribute('aria-pressed', 'false');
      row.setAttribute('aria-label', mode.label + '. ' + (mode.hint || ''));

      const text = document.createElement('span');
      text.className = 'mod-row-text';

      const name = document.createElement('span');
      name.className = 'mod-row-name';
      name.textContent = mode.label;

      const desc = document.createElement('span');
      desc.className = 'mod-row-desc';
      desc.textContent = mode.hint || '';

      text.append(name, desc);

      const tick = document.createElement('span');
      tick.className = 'mod-row-tick';
      tick.setAttribute('aria-hidden', 'true');

      row.append(text, tick);
      els.modsGrid.appendChild(row);
    });

    syncMods();
  }

  function renderPresetRow() {
    if (!els.presetRow) return;
    els.presetRow.textContent = '';
    if (!registry().presets.length) {
      els.presetRow.hidden = true;
      return;
    }
    els.presetRow.hidden = false;
    registry().presets.forEach((preset) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'segment-option';
      button.dataset.preset = preset.id;
      button.textContent = preset.label;
      if (preset.hint) button.title = preset.hint;
      button.setAttribute('aria-pressed', 'false');
      els.presetRow.appendChild(button);
    });
  }

  function modeLabel(key) {
    const mode = MODES[key];
    return mode ? mode.label : key;
  }

  function syncMods() {
    const list = settings.modes.filter((key) => key !== classicModeId());
    if (els.modsSummary) {
      els.modsSummary.textContent = list.length
        ? list.map(modeLabel).join(' + ')
        : 'None';
      els.modsSummary.classList.toggle('is-active', list.length > 0);
    }

    // Classic is "no mods", so it reads as on only when the stack is empty.
    if (els.modsGrid) {
      els.modsGrid.querySelectorAll('[data-value]').forEach((row) => {
        const key = row.dataset.value;
        const on = key === classicModeId() ? list.length === 0 : list.indexOf(key) !== -1;
        row.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }

    if (els.presetRow) {
      els.presetRow.querySelectorAll('[data-preset]').forEach((button) => {
        const preset = registry().presetsById[button.dataset.preset];
        const active = preset && sameModeSet(preset.modes || [], list);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function sameModeSet(a, b) {
    const left = a.filter((key) => key !== classicModeId()).slice().sort();
    const right = b.filter((key) => key !== classicModeId()).slice().sort();
    if (left.length !== right.length) return false;
    return left.every((key, index) => key === right[index]);
  }

  function applyPreset(id) {
    const preset = registry().presetsById[id];
    if (!preset) return;
    setModeList(preset.modes || []);
    sound.click();
    announce('Preset ' + preset.label + ' loaded.');
    commitSettings(false);
  }

  function makeSegmentOption(value, label, extra) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'segment-option';
    button.dataset.value = value;
    button.textContent = label;
    if (extra && extra.title) button.title = extra.title;
    if (extra && extra.ariaLabel) button.setAttribute('aria-label', extra.ariaLabel);
    button.setAttribute('aria-pressed', 'false');
    return button;
  }

  // Render a segmented control straight from a registry list.
  function renderSegmented(group, entries) {
    if (!group) return;
    group.textContent = '';
    entries.forEach((entry) => {
      group.appendChild(makeSegmentOption(entry.id, entry.label, {
        title: entry.hint,
        ariaLabel: entry.hint ? entry.label + '. ' + entry.hint : entry.label
      }));
    });
  }

  function ensureFruitAmountField() {
    if (els.fruitAmountField) return els.fruitAmountField;
    const field = document.createElement('label');
    field.className = 'fruit-amount';
    field.id = 'fruit-amount-field';
    field.hidden = true;

    const label = document.createElement('span');
    label.className = 'fruit-amount-label';
    label.textContent = 'Amount';

    const input = document.createElement('input');
    input.id = 'fruit-count';
    input.type = 'number';
    input.min = String(FRUIT_COUNT_MIN);
    input.max = String(FRUIT_COUNT_MAX);
    input.step = '1';
    input.value = String(settings ? settings.fruitCount : DEFAULTS.fruitCount);
    input.inputMode = 'numeric';
    input.setAttribute('aria-label', 'Fruit amount');

    field.append(label, input);
    els.fruitAmountField = field;
    els.fruitCountInput = input;
    return field;
  }

  function bindFruitCountInput() {
    if (!els.fruitCountInput) return;
    const input = els.fruitCountInput;
    const applyFruitCount = () => {
      const next = normalizeFruitCount(input.value, settings.fruitCount);
      input.value = String(next);
      if (next === settings.fruitCount && settings.fruitRule === countFruitRuleId()) return;
      applySettingValue('fruitCount', next);
    };
    input.addEventListener('focus', () => {
      if (settings.fruitRule === countFruitRuleId()) return;
      applySettingValue('fruitRule', countFruitRuleId());
    });
    input.addEventListener('change', applyFruitCount);
    input.addEventListener('keydown', (event) => {
      if (event.code !== 'Enter') return;
      event.preventDefault();
      input.blur();
    });
  }

  function renderFruitRuleGroup() {
    const group = els.fruitRuleGroup;
    if (!group) return;
    group.textContent = '';

    const rules = registry().fruitRules;
    const countRule = rules.find((rule) => rule.hasCount);
    let slot = null;

    rules.forEach((rule) => {
      const isCountRule = countRule && rule.id === countRule.id;
      if (isCountRule) {
        slot = document.createElement('div');
        slot.className = 'segment-slot';
        group.appendChild(slot);
      }
      const target = isCountRule ? slot : group;
      const option = makeSegmentOption(rule.id, rule.label, {
        title: rule.hint,
        ariaLabel: rule.hint ? rule.label + '. ' + rule.hint : rule.label
      });
      target.appendChild(option);
      if (isCountRule) slot.appendChild(ensureFruitAmountField());
    });

    bindFruitCountInput();
  }

  function renderThemeGrid() {
    if (!els.themeGrid) return;
    els.themeGrid.textContent = '';
    els.themeGrid.style.gridTemplateColumns = 'repeat(' +
      Math.max(1, Math.min(6, registry().themes.length)) + ', minmax(0, 1fr))';

    registry().themes.forEach((theme) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-option';
      button.dataset.value = theme.id;
      button.setAttribute('aria-pressed', 'false');

      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      const palette = (theme.swatch && theme.swatch.length ? theme.swatch : [
        theme.css.gridY, theme.css.gridX, theme.css.edge
      ]);
      swatch.style.setProperty('--sw-a', palette[0] || '#888888');
      swatch.style.setProperty('--sw-b', palette[1] || palette[0] || '#555555');
      swatch.style.setProperty('--sw-c', palette[2] || palette[0] || '#aaaaaa');

      const name = document.createElement('span');
      name.className = 'theme-name';
      name.textContent = theme.label;

      button.append(swatch, name);
      els.themeGrid.appendChild(button);
    });
  }

  function renderSizePresets() {
    if (!els.sizePresetRow) return;
    els.sizePresetRow.textContent = '';
    registry().sizePresets.forEach((preset) => {
      const size = preset.size || [];
      const button = makeSegmentOption(preset.id, preset.label, {
        ariaLabel: preset.label + ' board, ' + size.join(' by ')
      });
      button.dataset.sizePreset = size.join(',');
      els.sizePresetRow.appendChild(button);
    });
  }

  function initSettingsUI() {
    renderPresetRow();
    renderModsGrid();
    renderFruitRuleGroup();
    renderSegmented(els.bodyGroup, registry().bodyStyles);
    renderSegmented(els.patternGroup, registry().patterns);
    renderThemeGrid();
    renderSizePresets();
    initSettingsTabs();

    // Size bounds come from tuning, so a pack can widen the board range.
    ['x', 'y', 'z'].forEach((axis) => {
      const input = els.sizeInputs[axis];
      if (!input) return;
      input.min = String(MIN_SIZE);
      input.max = String(MAX_SIZE);
    });

    ['x', 'y', 'z'].forEach((axis) => {
      const input = els.sizeInputs[axis];
      if (!input) return;
      input.addEventListener('change', applySizeInputs);
      input.addEventListener('keydown', (event) => {
        if (event.code !== 'Enter') return;
        event.preventDefault();
        input.blur();
      });
    });

    if (els.sizePresetRow) {
      els.sizePresetRow.addEventListener('click', (event) => {
        const button = event.target.closest('[data-size-preset]');
        if (!button) return;
        const values = (button.dataset.sizePreset || '').split(',').map((value) => Number(value));
        if (values.length !== 3 || values.some((value) => !Number.isFinite(value))) return;
        setArenaSize(values[0], values[1], values[2]);
      });
    }

    if (els.presetRow) {
      els.presetRow.addEventListener('click', (event) => {
        const button = event.target.closest('[data-preset]');
        if (!button) return;
        applyPreset(button.dataset.preset);
      });
    }

    if (els.speedSlider) {
      els.speedSlider.max = String(Math.max(0, SPEED_ORDER.length - 1));
      const previewSpeed = () => {
        const index = Math.max(0, Math.min(SPEED_ORDER.length - 1, Number(els.speedSlider.value) || 0));
        const key = SPEED_ORDER[index] || SPEED_ORDER[0];
        const label = (SPEEDS[key] || currentSpeed()).label;
        if (els.speedFill) {
          els.speedFill.style.width = (index / (SPEED_ORDER.length - 1)) * 100 + '%';
        }
        els.speedSlider.setAttribute('aria-valuetext', label);
        if (els.speedReadout) els.speedReadout.textContent = label;
        return key;
      };

      els.speedSlider.addEventListener('input', previewSpeed);
      els.speedSlider.addEventListener('change', () => {
        const speed = previewSpeed();
        applySettingValue('speed', speed);
        announce('Speed ' + (SPEEDS[speed] || currentSpeed()).label.toLowerCase() + '.');
      });
    }

    els.settingGroups.forEach((group) => {
      if (group.tagName === 'SELECT') {
        group.addEventListener('change', () => {
          applySettingValue(group.dataset.setting, group.value);
        });
        return;
      }
      group.addEventListener('click', (event) => {
        const button = event.target.closest('[data-value]');
        if (!button || !group.contains(button)) return;
        applySettingValue(group.dataset.setting, button.dataset.value);
      });
    });

    document.querySelectorAll('[data-mod]').forEach((input) => {
      input.addEventListener('change', () => {
        if (input.dataset.mod !== 'timer') return;
        settings.timer = input.checked;
        announce('Run timer ' + (settings.timer ? 'on.' : 'off.'));
        saveSettings();
        syncSettingsUI();
      });
    });

    [
      { input: els.headColorInput, key: 'headColor' },
      { input: els.mainColorInput, key: 'mainColor' },
      { input: els.accentColorInput, key: 'accentColor' }
    ].forEach((field) => {
      if (!field.input) return;
      const updateColor = () => {
        settings[field.key] = normalizeHex(field.input.value, settings[field.key]);
        saveSettings();
        applySnakeSkin();
      };
      field.input.addEventListener('input', updateColor);
      field.input.addEventListener('change', updateColor);
    });

    if (els.gridToggle) {
      els.gridToggle.addEventListener('change', () => {
        settings.grid = els.gridToggle.checked;
        saveSettings();
        syncArenaCameraLook();
        syncSettingsUI();
        announce('Cell grid ' + (settings.grid ? 'on.' : 'off.'));
      });
    }

    if (els.deathToggle) {
      els.deathToggle.addEventListener('change', () => {
        settings.deathPopup = els.deathToggle.checked;
        saveSettings();
        syncSettingsUI();
        if (game.phase === 'over') {
          if (settings.deathPopup) {
            hideQuickRestart();
            openOverlay(els.overOverlay, els.restartButton);
          } else {
            hideOverlays();
            showQuickRestart();
          }
        }
      });
    }
  }

  function applySettingValue(key, value) {
    let structural = false;

    if (key !== 'mode' && key !== 'fruitCount' && String(settings[key]) === String(value)) return;

    if (key === 'mode') {
      if (!MODES[value]) return;
      toggleMode(value);
    } else if (key === 'speed' && SPEEDS[value]) {
      settings.speed = value;
    } else if (key === 'fruitCount') {
      settings.fruitCount = normalizeFruitCount(value, settings.fruitCount);
      settings.fruitRule = countFruitRuleId();
    } else if (key === 'fruitRule' && FRUIT_RULE_IDS.includes(value)) {
      settings.fruitRule = value;
    } else if (key === 'body' && BODY_STYLES[value]) {
      settings.body = value;
      structural = true;
    } else if (key === 'pattern' && PATTERNS[value]) {
      settings.pattern = value;
    } else if (key === 'theme' && THEMES[value]) {
      settings.theme = value;
      structural = true;
    } else {
      return;
    }

    commitSettings(structural);
  }

  function applySizeInputs() {
    const x = sanitizeSize(els.sizeInputs.x ? els.sizeInputs.x.value : settings.sizeX, settings.sizeX);
    const y = sanitizeSize(els.sizeInputs.y ? els.sizeInputs.y.value : settings.sizeY, settings.sizeY);
    const z = sanitizeSize(els.sizeInputs.z ? els.sizeInputs.z.value : settings.sizeZ, settings.sizeZ);
    setArenaSize(x, y, z);
  }

  function setArenaSize(x, y, z) {
    const nextX = sanitizeSize(x, settings.sizeX);
    const nextY = sanitizeSize(y, settings.sizeY);
    const nextZ = sanitizeSize(z, settings.sizeZ);

    if (nextX === settings.sizeX && nextY === settings.sizeY && nextZ === settings.sizeZ) {
      syncSettingsUI();
      return;
    }

    settings.sizeX = nextX;
    settings.sizeY = nextY;
    settings.sizeZ = nextZ;
    commitSettings(true);
  }

  function commitSettings(structural) {
    saveSettings();
    if (structural) rebuildArena();
    applyTheme();
    applySnakeSkin();
    syncArenaCameraLook();
    syncArenaModeVisuals();
    syncSettingsUI();

    if (game.phase === 'start') {
      resetGame();
      updateCameraProjection();
      updateCamera(0.016, elapsed);
    } else {
      returnToStart();
    }
  }

  // Re-read every table from the content registry, re-normalise the saved
  // settings against the new content, and rebuild the whole UI. Call this after
  // registering a pack so its modes, themes and rules appear immediately.
  function reloadContent() {
    if (!bindContent()) return false;

    const next = loadSettings();
    Object.keys(settings).forEach((key) => { delete settings[key]; });
    Object.assign(settings, next);

    effectCache = null;
    effectCacheKey = '';

    if (typeof renderPresetRow === 'function') {
      renderPresetRow();
      renderModsGrid();
      renderFruitRuleGroup();
      renderSegmented(els.bodyGroup, registry().bodyStyles);
      renderSegmented(els.patternGroup, registry().patterns);
      renderThemeGrid();
      renderSizePresets();
      syncSettingsUI();
    }

    if (game.phase === 'start') {
      resetGame();
      updateCameraProjection();
      updateCamera(0.016, elapsed);
    } else {
      returnToStart();
    }
    return true;
  }

  function syncSettingsUI() {
    ['x', 'y', 'z'].forEach((axis) => {
      const input = els.sizeInputs[axis];
      if (input) input.value = String(settings['size' + axis.toUpperCase()]);
    });

    els.settingGroups.forEach((group) => {
      const key = group.dataset.setting;
      const current = settings[key];
      if (group.tagName === 'SELECT') {
        group.value = current;
        return;
      }
      group.querySelectorAll('[data-value]').forEach((button) => {
        const value = button.dataset.value;
        const on = key === 'mode'
          ? (value === classicModeId() ? isClassicOnly(settings.modes) : modeOn(value))
          : value === current;
        button.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });

    if (els.speedSlider) {
      const speedKey = SPEEDS[settings.speed] ? settings.speed : (SPEED_ORDER[0] || 'x10');
      const index = Math.max(0, SPEED_ORDER.indexOf(speedKey));
      const label = SPEEDS[speedKey].label;
      els.speedSlider.value = String(index);
      if (els.speedFill) {
        els.speedFill.style.width = (index / (SPEED_ORDER.length - 1)) * 100 + '%';
      }
      els.speedSlider.setAttribute('aria-valuetext', label);
      if (els.speedReadout) els.speedReadout.textContent = label;
    }

    document.querySelectorAll('[data-mod]').forEach((input) => {
      if (input.dataset.mod === 'timer') input.checked = settings.timer;
    });

    if (els.sizePresetRow) {
      els.sizePresetRow.querySelectorAll('[data-size-preset]').forEach((button) => {
        const values = (button.dataset.sizePreset || '').split(',').map((value) => Number(value));
        const active = values.length === 3 &&
          values[0] === settings.sizeX &&
          values[1] === settings.sizeY &&
          values[2] === settings.sizeZ;
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    if (els.gridToggle) els.gridToggle.checked = settings.grid;
    if (els.deathToggle) els.deathToggle.checked = settings.deathPopup;
    if (els.fruitCountInput) els.fruitCountInput.value = String(settings.fruitCount);
    if (els.fruitAmountField) {
      const showAmount = Boolean(currentFruitRule().hasCount) &&
        settings.fruitRule === countFruitRuleId();
      els.fruitAmountField.hidden = !showAmount;
      const slot = els.fruitAmountField.parentElement;
      const countOption = slot
        ? slot.querySelector('.segment-option[data-value="' + countFruitRuleId() + '"]')
        : null;
      if (countOption) countOption.hidden = showAmount;
    }

    syncMods();
    updateTimerUI();

    if (els.headColorInput) els.headColorInput.value = settings.headColor;
    if (els.mainColorInput) els.mainColorInput.value = settings.mainColor;
    if (els.accentColorInput) els.accentColorInput.value = settings.accentColor;
  }

  function applyTheme() {
    applyBackdropColor();
    if (floorMesh) floorMesh.material.color.setHex(currentTheme().floor);
    game.fruits.forEach((fruit) => configureFruitVisual(fruit));
    if (burstBox) burstBox.material.color.setHex(currentTheme().gridY);
  }

  function applyBackdropColor() {
    const theme = currentTheme();
    const color = new THREE.Color(theme.background);
    // Match the shader darkness so the horizon does not sit brighter than the
    // rest of the scene while light mode is active.
    if (effectOn('headLight')) color.multiplyScalar(0.18);
    if (renderer) renderer.setClearColor(color, 1);
    if (scene) {
      scene.background.copy(color);
      scene.fog.color.copy(color);
    }
  }

  function toggleGrid() {
    settings.grid = !settings.grid;
    saveSettings();
    syncArenaCameraLook();
    syncSettingsUI();
    announce('Cell grid ' + (settings.grid ? 'on.' : 'off.'));
  }

  function updateStats(animateScore, animateLevel) {
    if (els.score) els.score.textContent = String(game.score);
    if (els.best) els.best.textContent = String(Math.max(game.best, game.score));
    if (els.level) els.level.textContent = String(game.level);

    if (animateScore) bump(els.score);
    if (animateLevel) bump(els.level);
  }

  function bump(element) {
    if (!element || REDUCED_MOTION) return;
    element.classList.remove('is-bump');
    void element.offsetWidth;
    element.classList.add('is-bump');
  }

  function updateBestLabels() {
    if (els.best) els.best.textContent = String(Math.max(game.best, game.score));
    if (els.startBest) els.startBest.textContent = String(game.best);
    if (els.finalBest) els.finalBest.textContent = String(game.best);
  }

  function syncPauseButton() {
    if (!els.pauseButton) return;
    const canPause = game.phase === 'playing' || game.phase === 'paused';
    const isPaused = game.phase === 'paused';
    els.pauseButton.disabled = !canPause;
    els.pauseButton.classList.toggle('is-paused', isPaused);
    els.pauseButton.setAttribute('aria-label', isPaused ? 'Resume game' : 'Pause game');
    els.pauseButton.title = isPaused ? 'Resume game' : 'Pause game';
  }

  function effectiveCameraMode() {
    return game.phase === 'start' ? 'static' : cameraMode;
  }

  function cameraLook() {
    return CAMERA_LOOK[effectiveCameraMode()] || CAMERA_LOOK.static;
  }

  function cameraName(mode) {
    if (mode === 'first') return 'first person';
    if (mode === 'chase') return 'chase';
    return 'outside';
  }

  function nextCameraMode() {
    const index = CAMERA_MODES.indexOf(cameraMode);
    return CAMERA_MODES[(index + 1) % CAMERA_MODES.length];
  }

  function gridOpacityScale() {
    const span = Math.max(settings.sizeX, settings.sizeY, settings.sizeZ);
    return clamp(9 / span, 0.36, 1);
  }

  function syncArenaCameraLook() {
    const look = cameraLook();
    const firstPerson = effectiveCameraMode() === 'first';
    const lightMode = effectOn('headLight');
    if (arenaGrid) arenaGrid.visible = settings.grid && (!firstPerson || lightMode);
    if (arenaGridMaterial) {
      arenaGridMaterial.opacity = arenaGrid.visible
        ? look.grid * gridOpacityScale()
        : 0;
    }
    if (arenaFaceGrid) arenaFaceGrid.visible = settings.grid && firstPerson;
    if (arenaFaceGridMaterial) {
      arenaFaceGridMaterial.opacity = settings.grid && firstPerson
        ? look.grid * gridOpacityScale()
        : 0;
    }
    if (arenaPanels) {
      arenaPanels.visible = firstPerson;
    }
    arenaEdgeMaterials.forEach((material) => {
      material.opacity = look.edge;
    });
    syncArenaModeVisuals();
  }

  function syncCameraUI() {
    document.body.dataset.camera = cameraMode;
    syncArenaCameraLook();
    if (headMesh) headMesh.visible = effectiveCameraMode() !== 'first';
    if (!els.cameraButton) return;
    const isFirst = cameraMode === 'first';
    const isChase = cameraMode === 'chase';
    const next = nextCameraMode();
    els.cameraButton.classList.toggle('is-first-person', isFirst);
    els.cameraButton.classList.toggle('is-chase', isChase);
    els.cameraButton.setAttribute('aria-pressed', cameraMode === 'static' ? 'false' : 'true');
    els.cameraButton.setAttribute('aria-label', 'Switch to ' + cameraName(next) + ' camera');
    els.cameraButton.title = 'Switch to ' + cameraName(next) + ' camera';
  }

  function setCameraMode(mode) {
    if (!CAMERA_MODES.includes(mode)) return;
    if (cameraMode === mode) return;

    cameraMode = mode;
    cameraSnap = true;
    writeStorage(CAMERA_KEY, cameraMode);
    syncCameraUI();
    if (headMesh) headMesh.visible = effectiveCameraMode() !== 'first';
    updateCameraProjection();
    updateCamera(0.016, elapsed);
    sound.click();
    announce(cameraName(cameraMode) + ' camera.');
  }

  function toggleCamera() {
    setCameraMode(nextCameraMode());
  }

  function applySoundUI() {
    if (!els.soundButton) return;
    els.soundButton.classList.toggle('is-muted', sound.muted);
    els.soundButton.setAttribute('aria-pressed', sound.muted ? 'true' : 'false');
    els.soundButton.setAttribute('aria-label', sound.muted ? 'Unmute sound' : 'Mute sound');
    els.soundButton.title = sound.muted ? 'Unmute sound' : 'Mute sound';
  }

  function toggleMute() {
    const nextMuted = !sound.muted;
    sound.setMuted(nextMuted);
    applySoundUI();
    if (!nextMuted) {
      sound.unlock();
      sound.click();
    }
  }

  function openOverlay(overlay, focusTarget) {
    overlays.forEach((item) => {
      const isOpen = item === overlay;
      item.classList.toggle('is-open', isOpen);
      item.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
    });

    window.setTimeout(() => {
      if (overlay.classList.contains('is-open') && focusTarget) {
        try {
          focusTarget.focus({ preventScroll: true });
        } catch (error) {
          focusTarget.focus();
        }
      }
    }, 120);
  }

  function hideOverlays() {
    overlays.forEach((overlay) => {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
    });
  }

  function focusCanvas() {
    try {
      canvas.focus({ preventScroll: true });
    } catch (error) {
      canvas.focus();
    }
  }

  function triggerFlash() {
    if (REDUCED_MOTION || !els.flash) return;
    if (flashTimer) window.clearTimeout(flashTimer);
    els.flash.classList.add('is-active');
    flashTimer = window.setTimeout(() => {
      els.flash.classList.remove('is-active');
      flashTimer = null;
    }, 90);
  }

  function triggerEatBurst(cell) {
    const world = cellWorld(cell);

    burstBox.position.copy(world);
    burstBox.scale.setScalar(0.2);
    burstBox.material.opacity = 0.9;
    burstBox.visible = true;
    burstBoxAge = 0;

    if (REDUCED_MOTION) return;

    burstActive = true;
    burstAge = 0;
    particleGroup.visible = true;

    burstParticles.forEach((particle) => {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.6 + Math.random() * 2.6;
      particle.visible = true;
      particle.position.set(
        world.x + (Math.random() - 0.5) * 0.16,
        world.y + (Math.random() - 0.5) * 0.16,
        world.z + (Math.random() - 0.5) * 0.16
      );
      particle.userData.velocity.set(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed + 1.4,
        Math.sin(phi) * Math.sin(theta) * speed
      );
      particle.userData.spin.set(
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9,
        (Math.random() - 0.5) * 9
      );
      particle.userData.baseScale = 0.55 + Math.random() * 0.9;
      particle.scale.setScalar(particle.userData.baseScale);
      particle.rotation.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
    });
  }

  function updateParticles(dt) {
    if (burstBox.visible) {
      burstBoxAge += dt;
      const progress = burstBoxAge / 0.55;
      burstBox.scale.setScalar(0.2 + progress * 2.4);
      burstBox.material.opacity = Math.max(0, 0.9 * (1 - progress));
      if (progress >= 1) burstBox.visible = false;
    }

    if (!burstActive) return;

    burstAge += dt;
    const life = 1 - burstAge / 0.9;
    if (life <= 0) {
      burstActive = false;
      particleGroup.visible = false;
      return;
    }

    burstParticles.forEach((particle) => {
      if (!particle.visible) return;
      particle.userData.velocity.y -= 7.2 * dt;
      particle.position.addScaledVector(particle.userData.velocity, dt);
      particle.rotation.x += particle.userData.spin.x * dt;
      particle.rotation.y += particle.userData.spin.y * dt;
      particle.rotation.z += particle.userData.spin.z * dt;
      particle.scale.setScalar(particle.userData.baseScale * Math.max(0, life));
    });
  }

  function updateFood(dt, time) {
    updateWingedFruits(dt);

    let primary = null;
    game.fruits.forEach((fruit) => {
      if (!fruit.visual) return;
      if (fruit.spawn < 1) {
        fruit.spawn = Math.min(1, fruit.spawn + dt * 4.4);
      }
      let scale = Math.max(0.001, easeOutBack(fruit.spawn)) * (fruit.baseScale || 1);
      if (effectiveCameraMode() === 'chase' && camera) {
        const distance = fruit.visual.position.distanceTo(camera.position);
        scale *= clamp((distance - 1.1) / 2.2, 0, 1);
      }
      fruit.visual.scale.setScalar(Math.max(0.001, scale));

      const targetPosition = fruitWorldPosition(fruit);
      if (fruit.winged) {
        fruit.visual.position.copy(targetPosition);
      } else if (fruit.visual.position.distanceToSquared(targetPosition) > 0.0001) {
        fruit.visual.position.lerp(targetPosition, 1 - Math.exp(-dt * 16));
      } else {
        fruit.visual.position.copy(targetPosition);
      }

      const pivot = fruit.visual.userData.pivot;
      pivot.position.y = Math.sin(time * 2.1 + fruit.phase) * 0.05;
      pivot.rotation.y = time * 0.65 + fruit.phase;

      const outline = fruit.visual.userData.outline;
      outline.scale.setScalar(1 + Math.sin(time * 2.7 + fruit.phase) * 0.02);
      outline.material.opacity = (fruit.solid ? 0.44 : 0.16) +
        Math.sin(time * 2.2 + fruit.phase) * 0.1;

      const ring = fruit.visual.userData.ring;
      ring.rotation.z = time * 0.5 + fruit.phase;
      ring.scale.setScalar(1 + Math.sin(time * 3.1 + fruit.phase) * 0.04);

      if (!primary && fruit.edible && !fruit.locked && !fruit.poison &&
          (fruit.type !== 'dimension' || fruit.dimension === game.dimension)) {
        primary = fruit;
      }
    });

    if (!primary) {
      primary = game.fruits.find((fruit) => !fruit.poison) || null;
    }
    if (primary) {
      game.food = cloneCell(primary.cell);
    }
    if (foodLight) {
      if (primary) {
        foodLight.position.copy(fruitWorldPosition(primary));
        foodLight.position.y += 0.16;
        foodLight.color.setHex(primary.ringColor || COLORS.apple);
        foodLight.intensity = effectOn('headLight')
          ? 1.2 + lightBoost * 1.8
          : 0.9 + Math.sin(time * 2.5) * 0.16;
      } else {
        foodLight.intensity = 0;
      }
    }

    modeMeshes.mines.forEach((group) => {
      const ring = group.children[1];
      if (ring) {
        ring.scale.setScalar(1 + Math.sin(time * 4 + group.userData.phase) * 0.12);
        ring.material.opacity = 0.26 + Math.sin(time * 4 + group.userData.phase) * 0.1;
      }
    });

    updateShieldVisuals(time);
  }

  // The cage rides on the fruit, which matters in Winged where the fruit glides
  // through the arena instead of sitting still on a cell.
  function updateShieldVisuals(time) {
    if (!modeMeshes.shields.length) return;

    // The cage is axis aligned to match the collision faces exactly, so only the
    // glow breathes; rotating it would lie about where the openings are.
    const glow = 0.5 + Math.sin(time * 2.4) * 0.5;
    if (modeAssets && modeAssets.shieldMaterial) {
      modeAssets.shieldMaterial.opacity = 0.26 + glow * 0.16;
    }
    if (modeAssets && modeAssets.shieldEdgeMaterial) {
      modeAssets.shieldEdgeMaterial.opacity = 0.4 + glow * 0.3;
    }

    modeMeshes.shields.forEach((group) => {
      const fruit = game.fruits.find((item) => item.id === group.userData.fruitId);
      if (!fruit) return;
      group.position.copy(fruitWorldPosition(fruit));
    });
  }

  function updateSnakeVisuals(progress, dt, time) {
    const clamped = clamp(progress, 0, 1);
    const visualFrame = game.phase === 'playing' && game.queue.length > 0
      ? steerFrame(game, game.queue[0])
      : game;

    applyFrameToQuaternion(visualFrame, headTargetQuat);

    while (snakeVisualPoints.length < snakeTo.length) {
      snakeVisualPoints.push(snakeTo[snakeVisualPoints.length].clone());
    }
    snakeVisualPoints.length = snakeTo.length;

    const snapIndices = new Set(game.snakeBreaks.map((index) => index - 1));
    for (let i = 0; i < snakeTo.length; i += 1) {
      if (snapIndices.has(i)) {
        snakeVisualPoints[i].copy(snakeTo[i]);
      } else {
        const from = snakeFrom[i] || snakeTo[i];
        snakeVisualPoints[i].lerpVectors(from, snakeTo[i], clamped);
      }
    }

    if (settings.body === 'serpent') {
      if (serpentNeedsUpdate || game.phase === 'playing') updateSerpentBody();
      if (headMesh) {
        headMesh.position.copy(snakeVisualPoints[0]);
        headMesh.quaternion.slerp(headTargetQuat, 1 - Math.exp(-24 * dt));
        headMesh.visible = effectiveCameraMode() !== 'first';
        if (headLight) {
          headLight.position.copy(headMesh.position);
          headLight.position.y += 0.28;
        }
      }
      return;
    }

    snakeMeshes.forEach((mesh, index) => {
      if (snakeVisualPoints[index]) {
        mesh.position.copy(snakeVisualPoints[index]);
      }

      const targetScale = index === 0 ? 1 : bodyScaleFor(index, game.snake.length);
      const nextScale = damp(mesh.scale.x, targetScale, 12, dt);
      mesh.scale.setScalar(nextScale);

      if (index === 0) {
        mesh.quaternion.slerp(headTargetQuat, 1 - Math.exp(-24 * dt));
        mesh.visible = effectiveCameraMode() !== 'first';
        if (headLight) {
          headLight.position.copy(mesh.position);
          headLight.position.y += 0.28;
        }
      }
    });
  }

  function updateEffects(dt) {
    snakePulse *= Math.exp(-dt * 5.2);
    lightBoost *= Math.exp(-dt * 1.2);
    if (headLight) {
      headMask.pos.value.copy(headLight.position);
      if (effectOn('headLight')) {
        headLight.distance = effectValue('headLight', 'distance', 4.8) + lightBoost * 0.8;
        headLight.intensity = effectValue('headLight', 'intensity', 5.2) + lightBoost * 1.4;
        headMask.far.value = effectValue('headLight', 'far', 3.4) + lightBoost * 0.6;
      }
    }
    bodyMaterial.emissiveIntensity = 0.3 + snakePulse * 0.42;
    headMaterial.emissiveIntensity = 0.34 + snakePulse * 0.5;
    accentMaterial.emissiveIntensity = 0.26 + snakePulse * 0.35;

    arenaPulse *= Math.exp(-dt * 3.4);
    if (arenaGroup) {
      arenaGroup.scale.setScalar(1 + arenaPulse * 0.006);
    }
    const look = cameraLook();
    const firstPerson = effectiveCameraMode() === 'first';
    const lightMode = effectOn('headLight');
    arenaEdgeMaterials.forEach((material) => {
      material.opacity = Math.min(1, look.edge + arenaPulse * 0.16);
    });
    const gridOpacity = settings.grid
      ? (look.grid + arenaPulse * 0.08) * gridOpacityScale() * (lightMode ? 2.4 : 1)
      : 0;
    if (arenaGrid) arenaGrid.visible = settings.grid && (!firstPerson || lightMode);
    if (arenaGridMaterial) arenaGridMaterial.opacity = arenaGrid.visible ? gridOpacity : 0;
    if (arenaFaceGrid) arenaFaceGrid.visible = settings.grid && firstPerson;
    if (arenaFaceGridMaterial) arenaFaceGridMaterial.opacity = firstPerson ? gridOpacity : 0;
  }

  function updateEnvironment() {
    // Nothing ambient moves, by design.
  }

  function startStageRatio(width) {
    if (game.phase !== 'start' || width <= 900) return 1;
    const stage = document.querySelector('.start-stage');
    if (!stage) return 1;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0) return 1;
    return clamp(rect.width / Math.max(1, width), 0.3, 1);
  }

  function computeStaticDistance(stageRatio) {
    const radius = 0.5 * Math.sqrt(
      settings.sizeX * settings.sizeX +
      settings.sizeY * settings.sizeY +
      settings.sizeZ * settings.sizeZ
    );
    const verticalFov = THREE.MathUtils.degToRad(camera.fov);
    const horizontalFov = 2 * Math.atan(
      Math.tan(verticalFov / 2) * camera.aspect * stageRatio
    );
    const halfFov = Math.min(verticalFov, horizontalFov) / 2;
    const fit = camera.aspect < 0.8 ? 0.94 : 1.02;
    const startZoom = game.phase === 'start' ? 1.04 : 1;
    return Math.max(14, radius / Math.sin(halfFov) * fit * startZoom);
  }

  function applyStartViewOffset(width, height) {
    if (!camera) return;

    const canSplit = width > 900 && game.phase === 'start' && els.startPanel;
    if (!canSplit) {
      camera.clearViewOffset();
      return;
    }

    const stage = document.querySelector('.start-stage');
    const stageRect = stage ? stage.getBoundingClientRect() : null;
    if (!stageRect || stageRect.width <= 0) {
      camera.clearViewOffset();
      return;
    }
    const shift = (stageRect.left + stageRect.right) / 2 - width / 2;
    camera.setViewOffset(width, height, -shift, 0, width, height);
  }

  function updateCameraProjection() {
    if (!camera) return;

    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const aspect = width / Math.max(1, height);
    const stageRatio = startStageRatio(width);
    const mode = effectiveCameraMode();

    camera.aspect = aspect;

    if (mode === 'first') {
      camera.fov = aspect < 0.8 ? 76 : 68;
    } else if (mode === 'chase') {
      if (aspect < 0.8) {
        camera.fov = 82;
        chaseBack = 4.8;
        chaseHeight = 4.0;
        chaseLookAhead = 3.4;
      } else {
        camera.fov = 62;
        chaseBack = 3.2;
        chaseHeight = 2.9;
        chaseLookAhead = 2.8;
      }
    } else if (aspect < 0.8) {
      camera.fov = 42;
      cameraDistance = computeStaticDistance(stageRatio);
    } else if (aspect < 1.25) {
      camera.fov = 40;
      cameraDistance = computeStaticDistance(stageRatio);
    } else {
      camera.fov = 38;
      cameraDistance = computeStaticDistance(stageRatio);
    }

    applyStartViewOffset(width, height);
    camera.updateProjectionMatrix();
  }

  function updateCamera(dt, time) {
    if (!camera || !cameraReady) return;

    pointerCurrent.x = damp(pointerCurrent.x, pointerTarget.x, 5, dt);
    pointerCurrent.y = damp(pointerCurrent.y, pointerTarget.y, 5, dt);

    const mode = effectiveCameraMode();

    if (mode === 'first' && headMesh) {
      tmpForward.set(0, 0, -1).applyQuaternion(headMesh.quaternion);
      tmpCameraUp.set(0, 1, 0).applyQuaternion(headMesh.quaternion);

      camera.position.copy(headMesh.position)
        .addScaledVector(tmpForward, 0.34)
        .addScaledVector(tmpCameraUp, 0.1);
      camera.quaternion.copy(headMesh.quaternion);

      if (shake > 0.001) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake;
        camera.position.z += (Math.random() - 0.5) * shake;
        shake *= Math.exp(-dt * 4.5);
        if (shake < 0.001) shake = 0;
      }
      return;
    }

    if (mode === 'chase' && headMesh) {
      tmpForward.set(0, 0, -1).applyQuaternion(headMesh.quaternion);
      tmpCameraUp.set(0, 1, 0).applyQuaternion(headMesh.quaternion);

      chaseDesiredPosition.copy(headMesh.position)
        .addScaledVector(tmpForward, -chaseBack)
        .addScaledVector(tmpCameraUp, chaseHeight);
      chaseDesiredLook.copy(headMesh.position)
        .addScaledVector(tmpForward, chaseLookAhead)
        .addScaledVector(tmpCameraUp, 0.1);
      chaseDesiredUp.copy(tmpCameraUp);

      if (cameraSnap) {
        chasePosition.copy(chaseDesiredPosition);
        chaseLook.copy(chaseDesiredLook);
        chaseUp.copy(chaseDesiredUp);
        cameraSnap = false;
      } else {
        chasePosition.lerp(chaseDesiredPosition, 1 - Math.exp(-14 * dt));
        chaseLook.lerp(chaseDesiredLook, 1 - Math.exp(-18 * dt));
        chaseUp.lerp(chaseDesiredUp, 1 - Math.exp(-18 * dt));
        if (chaseUp.lengthSq() < 0.0001) chaseUp.copy(chaseDesiredUp);
        else chaseUp.normalize();
      }

      camera.position.copy(chasePosition);
      camera.up.copy(chaseUp);
      camera.lookAt(chaseLook);

      if (shake > 0.001) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake;
        camera.position.z += (Math.random() - 0.5) * shake;
        shake *= Math.exp(-dt * 4.5);
        if (shake < 0.001) shake = 0;
      }
      return;
    }

    let yaw = 0;
    if (!REDUCED_MOTION && (game.phase === 'start' || game.phase === 'over')) {
      yaw = Math.sin(time * 0.22) * 0.02;
    }
    yaw += pointerCurrent.x * 0.035;

    const previewActive = game.phase === 'start' && skinPreviewActive;
    skinPreviewBlend = damp(skinPreviewBlend, previewActive ? 1 : 0, 3.4, dt);

    previewTarget.copy(cameraTarget);
    let distance = cameraDistance;

    if (skinPreviewBlend > 0.001) {
      previewCenter.set(0, 0, 0);
      if (snakeVisualPoints.length > 0) {
        snakeVisualPoints.forEach((point) => previewCenter.add(point));
        previewCenter.multiplyScalar(1 / snakeVisualPoints.length);
      } else {
        previewCenter.copy(cameraTarget);
      }
      previewTarget.lerp(previewCenter, skinPreviewBlend);
      const closeDistance = clamp(
        Math.max(settings.sizeX, settings.sizeY, settings.sizeZ) * 0.5,
        6,
        9
      );
      distance = cameraDistance + (closeDistance - cameraDistance) * skinPreviewBlend;
    }

    const direction = staticDirection.clone().applyAxisAngle(UP_AXIS, yaw);
    if (skinPreviewBlend > 0.001) {
      previewDirection.set(0.92, 0.5, -1.05)
        .normalize()
        .applyAxisAngle(UP_AXIS, yaw * 0.4);
      direction.lerp(previewDirection, skinPreviewBlend).normalize();
    }
    camera.position.copy(previewTarget).addScaledVector(direction, distance);
    camera.up.copy(UP_AXIS);

    if (shake > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shake;
      camera.position.y += (Math.random() - 0.5) * shake;
      camera.position.z += (Math.random() - 0.5) * shake;
      shake *= Math.exp(-dt * 4.5);
      if (shake < 0.001) shake = 0;
    }

    camera.lookAt(previewTarget);
  }

  function onResize() {
    if (!renderer || !camera) return;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioLimit()));
    renderer.setSize(width, height, false);
    updateCameraProjection();
    updateCamera(0.016, elapsed);
  }

  function bindEvents() {
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', () => {
      window.setTimeout(onResize, 120);
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game.phase === 'playing') pauseGame();
    });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    canvas.addEventListener('pointerdown', handleCanvasPointerDown);

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', onResize);
    }

    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      showFatal();
    });

    els.touchButtons.forEach((button) => {
      const action = button.dataset.direction;
      const press = (event) => {
        event.preventDefault();
        if (game.phase !== 'playing') return;
        queueSteer(action);
        button.classList.add('is-pressed');
        try {
          button.setPointerCapture(event.pointerId);
        } catch (error) {
          // Pointer capture is optional.
        }
      };
      const release = () => {
        button.classList.remove('is-pressed');
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
    });
  }

  function handleKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    const targetIsButton = Boolean(
      event.target &&
      event.target.closest &&
      event.target.closest('button')
    );
    const targetIsField = Boolean(
      event.target &&
      event.target.closest &&
      event.target.closest('input, textarea, select')
    );

    if (event.code === 'Tab') {
      trapFocus(event);
      return;
    }

    if (targetIsField) return;

    if (event.code === 'Space') {
      if (targetIsButton) return;
      event.preventDefault();
      if (event.repeat) return;
      if (game.phase === 'playing') {
        pauseGame();
      } else if (game.phase === 'paused') {
        resumeGame();
      } else if (game.phase === 'start' || game.phase === 'over') {
        beginGame();
      }
      return;
    }

    if (event.code === 'Enter') {
      if (targetIsButton) return;
      if (event.repeat) return;
      if (game.phase === 'start' || game.phase === 'over') {
        beginGame();
      } else if (game.phase === 'paused') {
        resumeGame();
      }
      return;
    }

    if (event.code === 'Escape' || event.code === 'KeyP') {
      if (game.phase === 'playing') {
        event.preventDefault();
        pauseGame();
      } else if (game.phase === 'paused') {
        event.preventDefault();
        resumeGame();
      }
      return;
    }

    if (event.code === 'KeyR') {
      if (game.phase === 'over' || game.phase === 'dying') {
        event.preventDefault();
        beginGame();
      }
      return;
    }

    if (event.code === 'KeyM') {
      if (event.repeat) return;
      toggleMute();
      return;
    }

    if (event.code === 'KeyC') {
      if (event.repeat) return;
      toggleCamera();
      return;
    }

    if (event.code === 'KeyG') {
      if (event.repeat) return;
      toggleGrid();
      return;
    }

    const action = KEY_ACTIONS[event.code];
    if (action) {
      event.preventDefault();
      if (game.phase === 'playing') queueSteer(action);
    }
  }

  function trapFocus(event) {
    const overlay = document.querySelector('.overlay.is-open');
    if (!overlay) return;

    const focusable = Array.from(overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter((element) => element.offsetParent !== null && element.tabIndex >= 0);
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (!overlay.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleCanvasPointerDown(event) {
    if (game.phase !== 'playing') return;
    if (event.pointerType === 'mouse') return;
    if (event.button !== undefined && event.button !== 0) return;

    swipe = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      used: false
    };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      // Pointer capture is optional.
    }
    event.preventDefault();
  }

  function handlePointerMove(event) {
    if (event.pointerType === 'mouse') {
      pointerTarget.x = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      pointerTarget.y = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    }

    if (!swipe || event.pointerId !== swipe.id || swipe.used) return;

    const dx = event.clientX - swipe.x;
    const dy = event.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      queueSteer(dx > 0 ? 'right' : 'left');
    } else {
      queueSteer(dy > 0 ? 'down' : 'up');
    }
    swipe.used = true;
  }

  function handlePointerUp(event) {
    if (!swipe || event.pointerId !== swipe.id) return;
    swipe = null;
  }

  function frame(now) {
    requestAnimationFrame(frame);

    const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.1);
    lastFrameTime = now;
    elapsed += dt;

    if (game.phase === 'playing') {
      game.runTime += dt * 1000;
      updateTimerUI();
    }

    if (game.phase === 'playing' && !debugTicksPaused) {
      game.tickElapsed += dt;
      let steps = 0;
      // Allow a few catch-up ticks so a slow frame does not visibly stall the
      // snake, but drop any surplus beyond that so it never lurches.
      while (game.tickElapsed >= game.interval && steps < MAX_TICK_CATCH_UP) {
        game.tickElapsed -= game.interval;
        stepGame();
        steps += 1;
        if (game.phase !== 'playing') break;
      }
      if (game.tickElapsed >= game.interval) {
        game.tickElapsed = game.interval * 0.999;
      }
    }

    let progress = 1;
    if (game.phase === 'playing') {
      progress = clamp(game.tickElapsed / game.interval, 0, 1);
      game.lastProgress = progress;
    } else if (game.phase === 'paused' || game.phase === 'start') {
      progress = game.lastProgress;
    }

    updateSnakeVisuals(progress, dt, elapsed);
    updateFood(dt, elapsed);
    updateParticles(dt);
    updateEffects(dt);
    updateEnvironment(elapsed);
    updateCamera(dt, elapsed);
    renderer.render(scene, camera);
  }

  function exposeDebugTools() {
    let enabled = false;
    try {
      enabled = new URLSearchParams(window.location.search).has('debug');
    } catch (error) {
      enabled = false;
    }
    if (!enabled) return;

    window.__snakeDebug = {
      state() {
        return {
          phase: game.phase,
          score: game.score,
          best: game.best,
          level: game.level,
          foodEaten: game.foodEaten,
          interval: game.interval,
          direction: cloneCell(game.direction),
          up: cloneCell(game.up),
          right: cloneCell(game.right),
          food: cloneCell(game.food),
          fruits: game.fruits.map((fruit) => ({
            cell: cloneCell(fruit.cell),
            pos: fruit.pos ? {
              x: fruit.pos.x,
              y: fruit.pos.y,
              z: fruit.pos.z
            } : cloneCell(fruit.cell),
            winged: Boolean(fruit.winged),
            type: fruit.type,
            value: fruit.value,
            edible: fruit.edible,
            locked: fruit.locked,
            dimension: fruit.dimension,
            poison: fruit.poison,
            portal: fruit.portal,
            pairId: fruit.pairId
          })),
          walls: game.walls.map((wall) => ({
            x: wall.x,
            y: wall.y,
            z: wall.z,
            kind: wall.kind,
            life: wall.life === Infinity ? null : wall.life
          })),
          snake: game.snake.map(cloneCell),
          snakeBreaks: game.snakeBreaks.slice(),
          mirrorSnake: game.mirrorSnake.map(cloneCell),
          dimension: game.dimension,
          poisonTicks: game.poisonTicks,
          turnLock: game.turnLock,
          tickCount: game.tickCount,
          runTime: game.runTime,
          key: game.modeState.key ? cloneCell(game.modeState.key) : null,
          crate: game.modeState.crate ? cloneCell(game.modeState.crate) : null,
          target: game.modeState.target ? cloneCell(game.modeState.target) : null,
          gates: game.modeState.gates.map((gate) => ({
            a: cloneCell(gate.a),
            b: cloneCell(gate.b)
          })),
          bridges: game.modeState.bridges.map(cloneCell),
          arrows: game.modeState.arrows.map((arrow) => ({
            cell: cloneCell(arrow.cell),
            direction: cloneCell(arrow.direction)
          })),
          mines: game.modeState.mines.map((mine) => cloneCell(mine.cell)),
          shields: game.modeState.shields.map((shield) => ({
            cell: cloneCell(shield.cell),
            fruitId: shield.fruitId,
            faces: shield.faces.map(cloneCell),
            open: SHIELD_NORMALS
              .filter((normal, index) => shield.openIndices.includes(index))
              .map(cloneCell)
          })),
          mineTimer: game.modeState.mineTimer,
          modes: settings.modes.slice(),
          cameraMode,
          size: { x: settings.sizeX, y: settings.sizeY, z: settings.sizeZ },
          settings: getSettingsSnapshot()
        };
      },
      placeFood(x, y, z) {
        if (game.phase !== 'playing') return false;
        if (x < 0 || x >= settings.sizeX || y < 0 || y >= settings.sizeY || z < 0 || z >= settings.sizeZ) {
          return false;
        }
        if (game.snake.some((cell) => cell.x === x && cell.y === y && cell.z === z)) {
          return false;
        }
        if (wallAt({ x, y, z })) return false;

        let fruit = game.fruits.find((item) => !item.poison);
        if (!fruit) {
          fruit = spawnFruitAt({ x, y, z }, fruitSpawnType(), { initial: true });
          if (!fruit) return false;
        } else {
          const occupant = fruitAt({ x, y, z });
          if (occupant && occupant !== fruit) releaseFruit(occupant);
          fruit.cell = { x, y, z };
          fruit.pos = { x, y, z };
          fruit.edible = true;
          fruit.locked = false;
          fruit.solid = true;
          fruit.spawn = 1;
          if (fruit.visual) {
            fruit.visual.position.copy(cellWorld(fruit.cell));
            fruit.visual.scale.setScalar(fruit.baseScale || 1);
          }
          // A moved fruit needs its cage rebuilt at the new cell.
          if (effectOn('shieldCage')) {
            dropShieldForFruit(fruit);
            const shield = makeShield(fruit);
            if (shield) game.modeState.shields.push(shield);
            syncModeVisuals();
          }
        }
        updateFoodAlias();
        return true;
      },
      // Test hook: pin the open faces of the first cage so both the blocked and
      // the allowed approach can be checked deterministically.
      setShieldOpen(indices) {
        if (game.phase !== 'playing' || !effectOn('shieldCage')) return false;
        const shield = game.modeState.shields[0];
        if (!shield || !Array.isArray(indices)) return false;
        const openIndices = indices
          .map((value) => Math.round(Number(value)))
          .filter((value) => value >= 0 && value < SHIELD_NORMALS.length);
        if (!openIndices.length) return false;
        shield.openIndices = openIndices;
        shield.faces = SHIELD_NORMALS
          .filter((normal, index) => !openIndices.includes(index))
          .map(cloneCell);
        syncModeVisuals();
        return true;
      },
      pauseTicks() {
        debugTicksPaused = true;
      },
      resumeTicks() {
        debugTicksPaused = false;
        game.tickElapsed = 0;
      },
      step() {
        if (game.phase !== 'playing') return false;
        stepGame();
        game.lastProgress = 0;
        return true;
      },
      // Test hook: install an exact snake pose so collision rules can be
      // exercised without relying on a lucky random walk.
      setSnake(cells) {
        if (game.phase !== 'playing') return false;
        if (!Array.isArray(cells) || cells.length < 1) return false;
        const clean = cells.map((cell) => ({
          x: Math.round(Number(cell.x)) || 0,
          y: Math.round(Number(cell.y)) || 0,
          z: Math.round(Number(cell.z)) || 0
        })).filter(isInside);
        if (!clean.length) return false;
        game.snake = clean.map(cloneCell);
        game.previousSnake = clean.map(cloneCell);
        game.snakeBreaks = [];
        snakeFrom = game.snake.map(cellWorld);
        snakeTo = game.snake.map(cellWorld);
        snakeVisualPoints = snakeTo.map((point) => point.clone());
        syncSnakeMeshes();
        serpentNeedsUpdate = true;
        return true;
      },
      setDirection(direction) {
        if (game.phase !== 'playing') return false;
        const next = {
          x: Math.round(Number(direction.x)) || 0,
          y: Math.round(Number(direction.y)) || 0,
          z: Math.round(Number(direction.z)) || 0
        };
        if (Math.abs(next.x) + Math.abs(next.y) + Math.abs(next.z) !== 1) return false;
        setDirection(next);
        game.queue = [];
        return true;
      },
      setProgress(value) {
        if (game.phase !== 'playing') return false;
        const progress = clamp(Number(value) || 0, 0, 1);
        game.tickElapsed = progress * game.interval;
        game.lastProgress = progress;
        return true;
      },
      setCamera(mode) {
        if (!CAMERA_MODES.includes(mode)) return false;
        setCameraMode(mode);
        return true;
      },
      settings() {
        return getSettingsSnapshot();
      },
      screenBounds() {
        if (!camera) return null;
        camera.updateMatrixWorld(true);
        const halfX = settings.sizeX / 2;
        const halfY = settings.sizeY / 2;
        const halfZ = settings.sizeZ / 2;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        [-halfX, halfX].forEach((x) => {
          [-halfY, halfY].forEach((y) => {
            [-halfZ, halfZ].forEach((z) => {
              const point = new THREE.Vector3(x, y, z).project(camera);
              minX = Math.min(minX, point.x);
              maxX = Math.max(maxX, point.x);
              minY = Math.min(minY, point.y);
              maxY = Math.max(maxY, point.y);
            });
          });
        });

        return { minX, maxX, minY, maxY };
      },
      // Register a content pack at runtime and apply it live.
      registerPack(pack) {
        if (!pack || typeof pack !== 'object') return false;
        window.SnakeContent.register(pack);
        window.SnakeContent.rebuild();
        return reloadContent();
      },
      reloadContent() {
        return reloadContent();
      },
      registry() {
        const r = registry();
        return {
          modes: r.modes.map((m) => m.id),
          themes: r.themes.map((t) => t.id),
          speeds: r.speeds.map((s) => s.id),
          fruitRules: r.fruitRules.map((f) => f.id),
          presets: r.presets.map((p) => p.id)
        };
      },
      setSettings(patch) {
        if (!patch || typeof patch !== 'object') return false;
        let structural = false;

        if (Object.prototype.hasOwnProperty.call(patch, 'sizeX')) {
          settings.sizeX = sanitizeSize(patch.sizeX, settings.sizeX);
          structural = true;
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'sizeY')) {
          settings.sizeY = sanitizeSize(patch.sizeY, settings.sizeY);
          structural = true;
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'sizeZ')) {
          settings.sizeZ = sanitizeSize(patch.sizeZ, settings.sizeZ);
          structural = true;
        }
        if (patch.speed && SPEEDS[patch.speed]) settings.speed = patch.speed;
        if (patch.modes) settings.modes = normalizeModeList(patch.modes);
        else if (patch.mode && MODES[patch.mode]) settings.modes = [patch.mode];
        if (patch.toggleMode) toggleMode(patch.toggleMode);
        if (Object.prototype.hasOwnProperty.call(patch, 'fruitCount')) {
          settings.fruitCount = normalizeFruitCount(patch.fruitCount, settings.fruitCount);
        }
        if (patch.fruitRule) settings.fruitRule = normalizeFruitRule(patch.fruitRule);
        if (Object.prototype.hasOwnProperty.call(patch, 'timer')) settings.timer = Boolean(patch.timer);
        if (patch.body && BODY_STYLES[patch.body]) {
          settings.body = patch.body;
          structural = true;
        }
        if (patch.pattern && PATTERNS[patch.pattern]) settings.pattern = patch.pattern;
        if (patch.headColor) settings.headColor = normalizeHex(patch.headColor, settings.headColor);
        if (patch.mainColor) settings.mainColor = normalizeHex(patch.mainColor, settings.mainColor);
        if (patch.accentColor) settings.accentColor = normalizeHex(patch.accentColor, settings.accentColor);
        if (patch.theme && THEMES[patch.theme]) {
          settings.theme = patch.theme;
          structural = true;
        }
        if (Object.prototype.hasOwnProperty.call(patch, 'grid')) settings.grid = Boolean(patch.grid);
        if (Object.prototype.hasOwnProperty.call(patch, 'deathPopup')) settings.deathPopup = Boolean(patch.deathPopup);

        commitSettings(structural);
        return getSettingsSnapshot();
      },
      snakeMeshScales() {
        return snakeMeshes.map((mesh) => Number(mesh.scale.x.toFixed(3)));
      },
      visual() {
        return {
          cameraMode,
          queue: game.queue.slice(),
          headPosition: headMesh ? headMesh.position.toArray() : null,
          headQuaternion: headMesh ? headMesh.quaternion.toArray() : null,
          cameraPosition: camera.position.toArray(),
          cameraQuaternion: camera.quaternion.toArray(),
          gridVisible: Boolean((arenaGrid && arenaGrid.visible) || (arenaFaceGrid && arenaFaceGrid.visible)),
          faceGridVisible: Boolean(arenaFaceGrid && arenaFaceGrid.visible),
          panelsVisible: Boolean(arenaPanels && arenaPanels.visible),
          body: settings.body,
          pattern: settings.pattern,
          skinPreview: skinPreviewActive || skinPreviewBlend > 0.5,
          serpentVisible: Boolean(serpentBodyMesh && serpentBodyMesh.visible),
          serpentChains: serpentChainCount,
          shieldPositions: modeMeshes.shields.map((group) => group.position.toArray()),
          shieldPanelCounts: modeMeshes.shields.map((group) =>
            group.children.filter((child) => child.userData.shieldPanel).length),
          snakePoints: snakeVisualPoints.map((point) => point.toArray()),
          snakeMeshCount: snakeMeshes.length,
          pixelRatio: renderer ? renderer.getPixelRatio() : null,
          viewOffset: camera.view && camera.view.enabled ? {
            x: camera.view.offsetX,
            y: camera.view.offsetY,
            width: camera.view.width,
            height: camera.view.height
          } : null,
          background: scene && scene.background ? '#' + scene.background.getHexString() : null
        };
      }
    };
  }

  init();
})();
