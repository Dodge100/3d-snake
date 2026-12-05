# Snake 3D

A self contained 3D snake game for the browser. The snake moves through a floating board that can be a cube or any rectangular prism, with smooth movement, sound effects, touch controls, and three cameras.

## Play

Open `index.html` in a modern browser. No build step, server, or network connection is required.

## Controls

- Arrow keys or WASD to steer left, right, up, and down
- C to cycle between the outside camera, first person camera, and chase camera
- The chase camera follows behind and above the head, looking down the snake's path
- G to toggle the cell grid during a run
- Space or P to pause
- R to restart after a run ends
- M to mute or unmute sound
- Swipe or use the on screen pad on touch devices

## Settings

The start screen pins a full-height settings rail to the left edge and keeps the live board preview on the right. The rail is split into three tabs, and the start button stays pinned to the bottom while the active tab scrolls. The preview uses the outside camera and automatically zooms toward the snake while the Snake tab is open; a saved first person or chase camera applies as soon as the run starts. On narrow screens the rail fills the screen.

- Setup tab
  - Mods: the Setup tab lists every rule with its name and a one-line explanation in a two column list. Tap a row to switch that rule on or off, and stack as many as you like; active rows show a tick and the heading reports how many are on. Classic is the empty state and clears the stack
  - Fruit: pick Amount to type any count from 1 to 30, or switch to Dice, Bomb, or Tally. The count field only appears while Amount is selected
  - Speed: drag the slow to fast slider to change the tick rate; 1.0x is normal and 2.0x is fastest
- Snake tab
  - Body and pattern: Cubes or Serpent, with Solid, Checkered, or Spotted patterns
  - Colors: set separate Head, Main, and Accent colors
- Board tab
  - Board size: set X, Y, and Z independently from 3 to 24 cells, or pick Small, Classic, or Large
  - Theme: Neon, Night, Ocean, Sunset, or Mono, with a color swatch on each option
  - Display: toggle the cell grid and the death popup
  - Session: toggle the run timer

The first fruit always spawns directly in front of the snake, one cell ahead. If that cell is blocked it falls back to two cells ahead, then to any free cell. Every fruit after that is placed randomly in free space.

## Fruit counts

- Amount keeps any number from 1 to 30 fruits on the board
- Dice starts with one fruit and rolls a new count from 1 to 6 after each fruit is eaten
- Bomb starts with one fruit, then keeps 24 on the board
- Tally places five fruits and only the lowest-value one can be eaten

## Official modes

Every mode below is defined in the core content pack as a list of effects, not as hand-written code. See [Content packs](#content-packs) to add your own or recombine these.

- Classic: walls and your tail are deadly
- Wall: a random block becomes a wall after every fruit
- Portal: fruit pairs teleport your head to the partner fruit
- Cheese: every other body segment is hollow and can be passed through, solid segments are still lethal, and fruit grows you twice
- Borderless: the board wraps at the edges
- Twin: the head and tail swap after every fruit
- Winged: fruit glides freely through the board, bouncing off walls, your body, and other fruit
- Yin Yang: a mirrored snake shares the board with you
- Key: collect the key to unlock each fruit
- Sokoban: push crates onto targets to open the fruit
- Poison: gray fruit takes control and steers you randomly for a few ticks
- Dimension: fruit phases between two dimensions, and eating swaps the active one
- Minesweeper: flags arm a lethal radius around them
- Statue: your body turns to stone when you eat
- Light: only the area around your head is lit
- Shield: fruit sits inside a cube of energy faces, and only its open sides can be entered
- Arrow: tiles replay your past turns
- Hotdog: a wall trails one block behind you, on either side, and each one fades out after 5 moves. You can turn normally, but doubling back into your own wake kills you. Walls never land on a fruit you have not eaten
- Magnet: fruit is pulled toward your head
- Gate: gates shift you across the board
- Bridge: bridge tiles carry you one cell further
- Peaceful: you cannot die; fill the board to win

## Stacking modes

Mods are a set rather than a single choice, so the list is always open while you build a run. Turn on Wall and Poison together and both rules apply at once, add Shield and Arrow for a four mod run, or stack any other combination. Each row states what the rule does, so there is nothing to guess at. Classic is the only exclusive choice: tapping it clears everything back to a plain run.

## Fruit physics

Gliding fruit from Winged and Magnet is a solid object. It bounces off board walls, off your body, and off every other fruit, so fruit never passes through the snake or through a neighbour. In Cheese mode only the solid segments count as obstacles, matching what you can see.

## Mods

The run timer follows the Google Snake Mod Loader.

## Content packs

All game content is data, not code. Modes, themes, speeds, fruit rules, snake looks, board presets, keybindings and death messages are described in JSON and merged at startup by `content-loader.js`. The core pack lives in `content/snake3d.content.js` and is deliberately plain JSON wrapped in one `SnakeContent.packs.push(...)` call.

A pack is a JSON object with an `id` and any of these sections. Everything is optional; whatever you leave out falls back to the core pack.

| Key | What it holds |
| --- | --- |
| `modes` | Modes: `{ id, label, hint, effects: [...] }` |
| `effects` | New effect primitives, or defaults to extend an existing one |
| `presets` | Named mode combinations shown above the mod list |
| `themes` | Board palettes: `{ id, label, swatch, colors }` |
| `speeds` | Speed steps: `{ id, label, scale }` |
| `fruitRules` | Fruit behaviours: `{ id, label, kind, initial, count, hasCount }` |
| `bodyStyles` | Snake bodies: `{ id, label }` |
| `patterns` | Skin patterns: `{ id, label }` |
| `sizePresets` | Board size buttons: `{ id, label, size: [x, y, z] }` |
| `deathMessages` | Per-cause game-over text, keyed by `wall`, `self`, `mine`, `win`, … |
| `keymap` | Keyboard codes to actions, e.g. `"KeyW": "up"` |
| `tuning` | Engine constants (tick length, level pacing, size range) |
| `defaults` | Starting settings for a fresh profile |
| `palette` | Fruit and particle colours |

### Adding a mode

Modes are **lists of effects**, so a new mode is usually just a new combination of behaviour the engine already knows. This adds a mode that glides fruit and mirrors the snake:

```json
{
  "id": "kraken",
  "label": "Kraken",
  "hint": "Fruit glides and the snake mirrors itself.",
  "effects": [
    { "type": "glidingFruit", "options": { "minSpeed": 4, "maxSpeed": 7 } },
    { "type": "mirrorSnake" }
  ]
}
```

Effects stack across every active mode: numbers take the largest value, flags turn on, and anything else keeps the first value set. Options are optional; leave them off to use the effect's defaults.

### The effect vocabulary

These effect types exist today. Each is a documented primitive in `game.js`; add a new one there only when you need behaviour that does not exist yet, then reference it from JSON like any other.

`wrapEdges`, `immortal`, `wallPerFruit`, `trailWalls`, `portalPairs`, `hollowBody`, `growthMultiplier`, `swapEnds`, `glidingFruit`, `mirrorSnake`, `keyLock`, `crateLock`, `poisonFruit`, `phasedFruit`, `mines`, `statueWalls`, `headLight`, `shieldCage`, `turnTiles`, `magnetFruit`, `gates`, `bridges`.

The core pack shows each one's options in its `effects` block.

### Adding a theme, speed or rule

```json
{
  "themes": [{
    "id": "mint",
    "label": "Mint",
    "swatch": ["#5ff2c0", "#22b58c", "#c8ffe9"],
    "colors": {
      "background": "#101a17", "floor": "#0b1411", "ring": "#2a5a4c",
      "gridX": "#3f6a5c", "gridY": "#3f6a5c", "gridZ": "#3f6a5c",
      "edge": "#c8ffe9", "panel": "#152420",
      "star": "#c8ffe9", "dust": "#5ff2c0"
    }
  }],
  "speeds": [{ "id": "x25", "label": "2.5x (Blistering)", "scale": 2.5 }]
}
```

Fruit rules pick a `kind`: `fixed` holds an exact count (`hasCount: true` puts the count box on that rule), `dice` rolls a new count after each fruit, `bomb` jumps to its `count` after the first fruit, and `tally` only lets you eat the lowest-value fruit.

### Loading your packs

Packs load in order and later packs win when two share an id, so you can override a core mode or theme by reusing its id.

1. **Script tag (no server needed).** Wrap your JSON in a file that registers it, and load it after the core pack but before `game.js`:

   ```html
   <script src="content/snake3d.content.js"></script>
   <script src="content/my-pack.js"></script>
   <script src="content-loader.js"></script>
   <script src="game.js"></script>
   ```

   ```js
   // content/my-pack.js
   window.SnakeContent = window.SnakeContent || { packs: [] };
   window.SnakeContent.packs.push({ /* your JSON */ });
   ```

2. **From another script or the console.** `SnakeContent.loadURL('my-pack.json')` fetches a remote pack (needs http/https, not `file://`).

After registering a pack at runtime, call `__snakeDebug.reloadContent()` from a `?debug` console session to rebuild the UI and settings without a reload.

`content/example-pack.json` is a complete pack with two modes, a theme, a speed, a preset and a board size, ready to copy.

## Files

- `index.html` contains the game interface
- `style.css` contains the flat color UI styling
- `game.js` contains the game engine, 3D scene, and the effect primitives
- `content-loader.js` merges content packs into the registry the game reads
- `content/snake3d.content.js` is the core content pack (all modes, themes, speeds, rules)
- `content/example-pack.json` is a sample user pack
- `three.min.js` and `RoundedBoxGeometry.js` are the local Three.js runtime files
- `smoke-test.js`, `behavior-test.js` and `user-pack-test.js` are Playwright checks

Run the checks (they need the dev dependency and a Chromium binary):

```sh
npm install
npx playwright install chromium
npm test
```

Set `CHROME_PATH` to point at a specific browser build if the default path does not match your machine.

High score, sound preference, camera choice, best run times, and game settings are saved in local storage when the browser allows it. The cell grid is drawn as a 3D lattice from outside and as wall face guides in first person.
