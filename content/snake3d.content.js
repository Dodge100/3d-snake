/*
 * Snake 3D — core content pack.
 *
 * Everything in the object below is plain JSON. It is the single source of
 * truth for modes, themes, speeds, fruit rules, snake looks, board presets and
 * UI copy. Add a new pack by copying this file, changing the ids, and loading
 * it after this one (or by calling SnakeContent.register(pack) yourself).
 *
 * Modes are built from a list of "effects". An effect is a small, documented
 * behaviour primitive that the game engine already knows how to run. Compose
 * effects to make a new mode, or add a new primitive in the effect registry
 * inside game.js if you need something that does not exist yet.
 */
(function () {
  'use strict';

  var pack = {
    "schema": 1,
    "id": "snake3d.core",
    "name": "Snake 3D Core",
    "version": "1.0.0",

    "tuning": {
      "baseTick": 0.26,
      "minTick": 0.1,
      "levelEvery": 4,
      "levelTickStep": 0.018,
      "maxQueue": 2,
      "maxPixelRatio": 1.5,
      "minSize": 3,
      "maxSize": 24,
      "fruitCountMin": 1,
      "fruitCountMax": 30,
      "maxTickCatchUp": 6
    },

    "defaults": {
      "size": [9, 9, 9],
      "speed": "x10",
      "theme": "neon",
      "body": "serpent",
      "pattern": "spotted",
      "fruitRule": "amount",
      "fruitCount": 1,
      "headColor": "#ff7a84",
      "mainColor": "#a884ff",
      "accentColor": "#6ad4ff"
    },

    "palette": {
      "apple": "#ff3b47",
      "appleEmissive": "#5c0a1c",
      "leaf": "#6ee7c8",
      "stem": "#8a6a5a",
      "particleA": "#ff3b47",
      "particleB": "#ffcc66",
      "particleC": "#9d7bff",
      "particleD": "#5bc8ff"
    },

    "legacyColors": {
      "green": "#1fc77c",
      "blue": "#2b8cff",
      "cyan": "#22d3ee",
      "yellow": "#ffd24a",
      "orange": "#ff8a3d",
      "red": "#ff4d5e",
      "purple": "#b26bff",
      "pink": "#ff6bc1"
    },

    "speeds": [
      { "id": "x04", "label": "0.4x (Slow)", "scale": 0.4 },
      { "id": "x05", "label": "0.5x", "scale": 0.5 },
      { "id": "x06", "label": "0.6x", "scale": 0.6 },
      { "id": "x07", "label": "0.7x", "scale": 0.7 },
      { "id": "x08", "label": "0.8x", "scale": 0.8 },
      { "id": "x09", "label": "0.9x", "scale": 0.9 },
      { "id": "x10", "label": "1.0x (Normal)", "scale": 1.0 },
      { "id": "x11", "label": "1.1x", "scale": 1.1 },
      { "id": "x12", "label": "1.2x", "scale": 1.2 },
      { "id": "x13", "label": "1.3x", "scale": 1.3 },
      { "id": "x14", "label": "1.4x", "scale": 1.4 },
      { "id": "x15", "label": "1.5x (Fast)", "scale": 1.5 },
      { "id": "x16", "label": "1.6x", "scale": 1.6 },
      { "id": "x17", "label": "1.7x", "scale": 1.7 },
      { "id": "x18", "label": "1.8x", "scale": 1.8 },
      { "id": "x19", "label": "1.9x", "scale": 1.9 },
      { "id": "x20", "label": "2.0x (Fastest)", "scale": 2.0 }
    ],

    "bodyStyles": [
      { "id": "cubes", "label": "Cubes", "mesh": "cubes" },
      { "id": "serpent", "label": "Serpent", "mesh": "serpent" }
    ],

    "patterns": [
      { "id": "solid", "label": "Solid", "texture": "solid" },
      { "id": "checkered", "label": "Checker", "texture": "checkered" },
      { "id": "spotted", "label": "Spotted", "texture": "spotted" }
    ],

    "fruitRules": [
      {
        "id": "amount",
        "label": "Amount",
        "kind": "fixed",
        "initial": 1,
        "count": 1,
        "min": 1,
        "max": 30,
        "hasCount": true,
        "hint": "Keep an exact number of fruit on the board."
      },
      {
        "id": "dice",
        "label": "Dice",
        "kind": "dice",
        "initial": 1,
        "min": 1,
        "max": 6,
        "hasCount": false,
        "hint": "Roll a new count from 1 to 6 after each fruit."
      },
      {
        "id": "bomb",
        "label": "Bomb",
        "kind": "bomb",
        "initial": 1,
        "count": 24,
        "hasCount": false,
        "hint": "Start with one fruit, then keep 24 on the board."
      },
      {
        "id": "tally",
        "label": "Tally",
        "kind": "tally",
        "initial": 5,
        "count": 5,
        "hasCount": false,
        "hint": "Five fruit, only the lowest-value one can be eaten."
      }
    ],

    "sizePresets": [
      { "id": "small", "label": "Small", "size": [7, 7, 7] },
      { "id": "classic", "label": "Classic", "size": [9, 9, 9] },
      { "id": "large", "label": "Large", "size": [13, 13, 13] }
    ],

    "effects": {
      "wrapEdges": {
        "description": "The board wraps at the edges instead of killing you.",
        "defaults": {}
      },
      "immortal": {
        "description": "Nothing can kill the snake; filling the board wins.",
        "defaults": {}
      },
      "wallPerFruit": {
        "description": "Spawn a solid wall block after every fruit.",
        "defaults": { "minHeadDistance": 4, "spacing": 1 }
      },
      "trailWalls": {
        "description": "Wall blocks ring the cell behind the head and fade out.",
        "defaults": { "life": 5, "sides": 4 }
      },
      "portalPairs": {
        "description": "Fruit spawn in pairs; eating one teleports you to its twin.",
        "defaults": { "maxPairs": 12 }
      },
      "hollowBody": {
        "description": "Every Nth body segment is hollow and can be passed through.",
        "defaults": { "every": 2 }
      },
      "growthMultiplier": {
        "description": "Grow by more than one segment per fruit.",
        "defaults": { "amount": 2 }
      },
      "swapEnds": {
        "description": "Head and tail swap after every fruit.",
        "defaults": { "turnLock": 2 }
      },
      "glidingFruit": {
        "description": "Fruit drifts freely through the board and bounces off solids.",
        "defaults": { "speed": 3.05, "radius": 0.38, "minSpeed": 2.7, "maxSpeed": 5.2 }
      },
      "mirrorSnake": {
        "description": "A mirrored snake shares the board and is lethal.",
        "defaults": {}
      },
      "keyLock": {
        "description": "Fruit is locked until you collect a key.",
        "defaults": { "minHeadDistance": 2 }
      },
      "crateLock": {
        "description": "Push a crate onto a target to unlock the fruit.",
        "defaults": { "minHeadDistance": 2 }
      },
      "poisonFruit": {
        "description": "A gray fruit hijacks your steering for a few ticks.",
        "defaults": { "minHeadDistance": 3, "minTicks": 8 }
      },
      "phasedFruit": {
        "description": "Fruit phases between dimensions; eating swaps the active one.",
        "defaults": { "phases": 2 }
      },
      "mines": {
        "description": "Flags arm a lethal radius if you linger next to them.",
        "defaults": { "max": 10, "armTicks": 4, "minHeadDistance": 3 }
      },
      "statueWalls": {
        "description": "Your body leaves short-lived stone blocks behind after a fruit.",
        "defaults": { "count": 3, "life": 2 }
      },
      "headLight": {
        "description": "Only the area around the head is lit.",
        "defaults": { "dim": 0.1, "near": 1.2, "far": 3.4, "intensity": 5.2, "distance": 4.8 }
      },
      "shieldCage": {
        "description": "Fruit sits inside an energy cage; only open faces can be entered.",
        "defaults": { "openFaces": 2 }
      },
      "turnTiles": {
        "description": "Tiles replay your past turns when you cross them.",
        "defaults": { "max": 14 }
      },
      "magnetFruit": {
        "description": "Fruit is pulled toward your head.",
        "defaults": { "pull": 0.42, "range": 1.15 }
      },
      "gates": {
        "description": "Gate tiles shift you across the board.",
        "defaults": { "max": 6 }
      },
      "bridges": {
        "description": "Bridge tiles carry you one extra cell.",
        "defaults": { "max": 8 }
      }
    },

    "modes": [
      {
        "id": "classic",
        "label": "Classic",
        "hint": "Walls and tail are deadly.",
        "effects": []
      },
      {
        "id": "wall",
        "label": "Wall",
        "hint": "A new wall block per fruit.",
        "effects": [{ "type": "wallPerFruit" }]
      },
      {
        "id": "portal",
        "label": "Portal",
        "hint": "Fruit pairs teleport you.",
        "effects": [{ "type": "portalPairs" }]
      },
      {
        "id": "cheese",
        "label": "Cheese",
        "hint": "Hollow body, double growth.",
        "effects": [{ "type": "hollowBody" }, { "type": "growthMultiplier" }]
      },
      {
        "id": "borderless",
        "label": "Borderless",
        "hint": "Edges wrap to the other side.",
        "effects": [{ "type": "wrapEdges" }]
      },
      {
        "id": "twin",
        "label": "Twin",
        "hint": "Head and tail swap after a fruit.",
        "effects": [{ "type": "swapEnds" }]
      },
      {
        "id": "winged",
        "label": "Winged",
        "hint": "Fruit drifts and bounces.",
        "effects": [{ "type": "glidingFruit" }]
      },
      {
        "id": "yinyang",
        "label": "Yin Yang",
        "hint": "A mirrored snake shadows you.",
        "effects": [{ "type": "mirrorSnake" }]
      },
      {
        "id": "key",
        "label": "Key",
        "hint": "Find the key to unlock fruit.",
        "effects": [{ "type": "keyLock" }]
      },
      {
        "id": "sokoban",
        "label": "Sokoban",
        "hint": "Push crates onto targets.",
        "effects": [{ "type": "crateLock" }]
      },
      {
        "id": "poison",
        "label": "Poison",
        "hint": "Gray fruit hijacks your steering.",
        "effects": [{ "type": "poisonFruit" }]
      },
      {
        "id": "dimension",
        "label": "Dimension",
        "hint": "Fruit phases between worlds.",
        "effects": [{ "type": "phasedFruit" }]
      },
      {
        "id": "minesweeper",
        "label": "Minesweeper",
        "hint": "Flags arm a lethal radius.",
        "effects": [{ "type": "mines" }]
      },
      {
        "id": "statue",
        "label": "Statue",
        "hint": "Your body turns to stone.",
        "effects": [{ "type": "statueWalls" }]
      },
      {
        "id": "light",
        "label": "Light",
        "hint": "Only light near your head.",
        "effects": [{ "type": "headLight" }]
      },
      {
        "id": "shield",
        "label": "Shield",
        "hint": "Fruit is locked in a cage.",
        "effects": [{ "type": "shieldCage" }]
      },
      {
        "id": "arrow",
        "label": "Arrow",
        "hint": "Tiles replay your past turns.",
        "effects": [{ "type": "turnTiles" }]
      },
      {
        "id": "hotdog",
        "label": "Hotdog",
        "hint": "Walls surround your wake, fading after 5 moves.",
        "effects": [{ "type": "trailWalls" }]
      },
      {
        "id": "magnet",
        "label": "Magnet",
        "hint": "Fruit is pulled to your head.",
        "effects": [{ "type": "magnetFruit" }]
      },
      {
        "id": "gate",
        "label": "Gate",
        "hint": "Gates shift you across.",
        "effects": [{ "type": "gates" }]
      },
      {
        "id": "bridge",
        "label": "Bridge",
        "hint": "Bridge tiles carry you one cell.",
        "effects": [{ "type": "bridges" }]
      },
      {
        "id": "peaceful",
        "label": "Peaceful",
        "hint": "No death, just fill the board.",
        "effects": [{ "type": "immortal" }, { "type": "wrapEdges" }]
      }
    ],

    "presets": [
      { "id": "classic", "label": "Classic", "hint": "Plain run.", "modes": [] },
      { "id": "chaos", "label": "Chaos", "hint": "Wall, Poison and Minesweeper.", "modes": ["wall", "poison", "minesweeper"] },
      { "id": "gauntlet", "label": "Gauntlet", "hint": "Shield, Arrow, Gate and Bridge.", "modes": ["shield", "arrow", "gate", "bridge"] },
      { "id": "drift", "label": "Drift", "hint": "Winged and Magnet.", "modes": ["winged", "magnet"] },
      { "id": "mirror", "label": "Mirror", "hint": "Yin Yang and Twin.", "modes": ["yinyang", "twin"] },
      { "id": "zen", "label": "Zen", "hint": "Peaceful and Light.", "modes": ["peaceful", "light"] }
    ],

    "deathMessages": {
      "wall": "You hit the board wall.",
      "self": "You bit your own tail.",
      "mine": "You hit a mine.",
      "shield": "You hit a fruit shield.",
      "mirror": "You hit your mirrored twin.",
      "win": "You filled the entire board."
    },

    "keymap": {
      "ArrowUp": "up",
      "KeyW": "up",
      "ArrowDown": "down",
      "KeyS": "down",
      "ArrowLeft": "left",
      "KeyA": "left",
      "ArrowRight": "right",
      "KeyD": "right"
    },

    "themes": [
      {
        "id": "neon",
        "label": "Neon",
        "swatch": ["#ff3b47", "#c9202e", "#ff8a72"],
        "colors": {
          "background": "#17171c",
          "floor": "#131318",
          "ring": "#4a3a52",
          "gridX": "#5a5164",
          "gridY": "#5a5164",
          "gridZ": "#5a5164",
          "edge": "#ffd6d8",
          "panel": "#241f2d",
          "star": "#ffffff",
          "dust": "#d9a8c8"
        }
      },
      {
        "id": "night",
        "label": "Night",
        "swatch": ["#7b6cff", "#5a4fd8", "#b9a7ff"],
        "colors": {
          "background": "#14141c",
          "floor": "#101018",
          "ring": "#353560",
          "gridX": "#4e4a68",
          "gridY": "#4e4a68",
          "gridZ": "#4e4a68",
          "edge": "#ded8ff",
          "panel": "#1c1c30",
          "star": "#ded8ff",
          "dust": "#a79bff"
        }
      },
      {
        "id": "ocean",
        "label": "Ocean",
        "swatch": ["#5bc8ff", "#2e7bd8", "#9df3ff"],
        "colors": {
          "background": "#12181f",
          "floor": "#0e141a",
          "ring": "#2a5a70",
          "gridX": "#3f5568",
          "gridY": "#3f5568",
          "gridZ": "#3f5568",
          "edge": "#d6f6ff",
          "panel": "#18242e",
          "star": "#d6f6ff",
          "dust": "#86d8f5"
        }
      },
      {
        "id": "sunset",
        "label": "Sunset",
        "swatch": ["#ffb066", "#ff6b8b", "#ff9e5e"],
        "colors": {
          "background": "#1c161a",
          "floor": "#171114",
          "ring": "#66414c",
          "gridX": "#65504e",
          "gridY": "#65504e",
          "gridZ": "#65504e",
          "edge": "#ffe2cd",
          "panel": "#2a1e24",
          "star": "#ffe2cd",
          "dust": "#f5b08a"
        }
      },
      {
        "id": "mono",
        "label": "Mono",
        "swatch": ["#dedee6", "#9a9aab", "#f4f4f8"],
        "colors": {
          "background": "#141418",
          "floor": "#101014",
          "ring": "#3c3c46",
          "gridX": "#4a4a54",
          "gridY": "#4a4a54",
          "gridZ": "#4a4a54",
          "edge": "#ffffff",
          "panel": "#1e1e24",
          "star": "#ffffff",
          "dust": "#a8a8b6"
        }
      }
    ]
  };

  window.SnakeContent = window.SnakeContent || { packs: [] };
  window.SnakeContent.packs = window.SnakeContent.packs || [];
  window.SnakeContent.packs.push(pack);
})();
