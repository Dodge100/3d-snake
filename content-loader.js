/*
 * Snake 3D — content registry.
 *
 * Collects one or more content packs (see content/snake3d.content.js) and
 * merges them into a single lookup table that game.js reads at startup.
 *
 * Loading order matters: later packs win when two packs define the same id, so
 * a user pack can override a core mode, theme or speed simply by reusing its id.
 *
 * Add a pack any of these ways:
 *   1. Drop a file in content/ and add a <script> tag after this one.
 *   2. Call SnakeContent.register(packObject) before game.js runs.
 *   3. Call SnakeContent.loadURL('my-pack.json') and then SnakeContent.rebuild().
 *
 * A pack is JSON with an "id" and any of the sections used by the core pack.
 */
(function () {
  'use strict';

  var root = window.SnakeContent = window.SnakeContent || {};
  if (!Array.isArray(root.packs)) root.packs = [];

  var DEFAULTS = {
    schema: 1,
    tuning: {
      baseTick: 0.26,
      minTick: 0.1,
      levelEvery: 4,
      levelTickStep: 0.018,
      maxQueue: 2,
      maxPixelRatio: 1.5,
      minSize: 3,
      maxSize: 24,
      fruitCountMin: 1,
      fruitCountMax: 30,
      maxTickCatchUp: 6
    },
    defaults: {
      size: [9, 9, 9],
      speed: 'x10',
      theme: 'neon',
      body: 'serpent',
      pattern: 'spotted',
      fruitRule: 'amount',
      fruitCount: 1,
      headColor: '#ff7a84',
      mainColor: '#a884ff',
      accentColor: '#6ad4ff'
    },
    palette: {
      apple: '#ff3b47',
      appleEmissive: '#5c0a1c',
      leaf: '#6ee7c8',
      stem: '#8a6a5a',
      particleA: '#ff3b47',
      particleB: '#ffcc66',
      particleC: '#9d7bff',
      particleD: '#5bc8ff'
    },
    legacyColors: {},
    speeds: [],
    bodyStyles: [],
    patterns: [],
    fruitRules: [],
    sizePresets: [],
    effects: {},
    modes: [],
    presets: [],
    deathMessages: {},
    keymap: {},
    themes: []
  };

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function warn(message) {
    if (window.console && window.console.warn) {
      window.console.warn('[SnakeContent] ' + message);
    }
  }

  function mergeInto(target, source) {
    if (!isObject(source)) return target;
    Object.keys(source).forEach(function (key) {
      var value = source[key];
      if (isObject(value) && isObject(target[key])) {
        mergeInto(target[key], value);
      } else {
        target[key] = clone(value);
      }
    });
    return target;
  }

  // Lists merge by "id": a later pack replaces an entry with the same id and
  // appends anything new, so overrides are local and additive.
  function mergeList(current, incoming) {
    var list = current.slice();
    if (!Array.isArray(incoming)) return list;
    incoming.forEach(function (entry) {
      if (!isObject(entry) || typeof entry.id !== 'string') {
        warn('Skipped a list entry without a string id.');
        return;
      }
      var index = -1;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i] && list[i].id === entry.id) {
          index = i;
          break;
        }
      }
      if (index >= 0) list[index] = mergeInto(clone(list[index]), entry);
      else list.push(clone(entry));
    });
    return list;
  }

  function byId(list) {
    var map = {};
    list.forEach(function (entry) {
      map[entry.id] = entry;
    });
    return map;
  }

  function hexToNumber(value) {
    if (typeof value === 'number' && isFinite(value)) return value;
    var text = String(value == null ? '' : value).trim();
    if (/^#?[0-9a-f]{6}$/i.test(text)) return parseInt(text.replace('#', ''), 16);
    if (/^#?[0-9a-f]{3}$/i.test(text)) {
      var short = text.replace('#', '');
      return parseInt(short[0] + short[0] + short[1] + short[1] + short[2] + short[2], 16);
    }
    return null;
  }

  function normalizeTheme(theme) {
    var colors = {};
    Object.keys(theme.colors || {}).forEach(function (key) {
      var value = hexToNumber(theme.colors[key]);
      if (value !== null) colors[key] = value;
    });
    return {
      id: theme.id,
      label: theme.label || theme.id,
      swatch: Array.isArray(theme.swatch) ? theme.swatch.slice(0, 3) : [],
      colors: colors,
      // Raw strings are kept so the UI can paint swatches without conversion.
      css: theme.colors || {}
    };
  }

  function validate(built) {
    var effectTypes = built.effects;
    built.modes.forEach(function (mode) {
      (mode.effects || []).forEach(function (effect) {
        var type = typeof effect === 'string' ? effect : effect && effect.type;
        if (!type || !effectTypes[type]) {
          warn('Mode "' + mode.id + '" uses unknown effect "' + type + '".');
        }
      });
    });
    if (!built.modes.length) warn('No modes defined; the game needs at least one.');
    if (!built.themes.length) warn('No themes defined; falling back to a blank palette.');
    return built;
  }

  function build() {
    var merged = clone(DEFAULTS);
    var listSections = ['speeds', 'bodyStyles', 'patterns', 'fruitRules', 'sizePresets', 'modes', 'presets', 'themes'];
    var mapSections = ['effects', 'deathMessages', 'keymap', 'legacyColors'];

    root.packs.forEach(function (pack) {
      if (!isObject(pack)) {
        warn('Ignored a pack that was not an object.');
        return;
      }
      if (isObject(pack.tuning)) mergeInto(merged.tuning, pack.tuning);
      if (isObject(pack.defaults)) mergeInto(merged.defaults, pack.defaults);
      if (isObject(pack.palette)) mergeInto(merged.palette, pack.palette);

      listSections.forEach(function (section) {
        if (pack[section]) merged[section] = mergeList(merged[section], pack[section]);
      });
      mapSections.forEach(function (section) {
        if (isObject(pack[section])) {
          merged[section] = merged[section] || {};
          mergeInto(merged[section], pack[section]);
        }
      });
    });

    var built = {
      tuning: merged.tuning,
      defaults: merged.defaults,
      palette: merged.palette,
      legacyColors: merged.legacyColors,
      speeds: merged.speeds,
      speedOrder: merged.speeds.map(function (speed) { return speed.id; }),
      bodyStyles: merged.bodyStyles,
      patterns: merged.patterns,
      fruitRules: merged.fruitRules,
      sizePresets: merged.sizePresets,
      effects: merged.effects,
      modes: merged.modes,
      presets: merged.presets,
      deathMessages: merged.deathMessages,
      keymap: merged.keymap,
      themes: merged.themes.map(normalizeTheme)
    };

    built.speedsById = byId(built.speeds);
    built.bodyStylesById = byId(built.bodyStyles);
    built.patternsById = byId(built.patterns);
    built.fruitRulesById = byId(built.fruitRules);
    built.modesById = byId(built.modes);
    built.presetsById = byId(built.presets);
    built.themesById = byId(built.themes);

    root.registry = validate(built);
    return root.registry;
  }

  root.register = function (pack) {
    if (!isObject(pack)) return false;
    root.packs.push(pack);
    return true;
  };

  root.registerAll = function (packs) {
    (Array.isArray(packs) ? packs : []).forEach(root.register);
  };

  root.loadURL = function (url) {
    return fetch(url, { cache: 'no-cache' })
      .then(function (response) {
        if (!response.ok) throw new Error('HTTP ' + response.status);
        return response.json();
      })
      .then(function (pack) {
        root.register(pack);
        return pack;
      });
  };

  root.rebuild = function () {
    return build();
  };

  root.hexToNumber = hexToNumber;

  // Build once immediately so game.js always finds a registry. A user pack that
  // loads later can call SnakeContent.rebuild() before starting a run.
  if (!root.registry) build();
})();
