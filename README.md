# Snake 3D

A self contained 3D snake game for the browser. The snake moves through a floating arena that can be a cube or any rectangular prism, with smooth movement, sound effects, touch controls, and three cameras.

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
- Mouse steer moves the head toward the pointer while a run is active

## Settings

The start screen pins a full-height settings rail to the left edge and keeps the live arena preview on the right. The rail is split into three tabs, and the start button stays pinned to the bottom while the active tab scrolls. The preview always uses the outside camera and zooms toward the snake when you change its skin; a saved first person or chase camera applies as soon as the run starts. On narrow screens the rail fills the screen.

- Setup tab
  - Arena size: set X, Y, and Z independently from 3 to 24 cells, or pick Small, Classic, or Large
  - Mode: open the mode picker to choose from the full list, including the Chess and Candy mod modes; its rule hint stays visible, and Blender reveals a mix picker
  - Fruit: pick 1, 3, 5, or 10 fruit, or Dice, Bomb, and Tally from one row
  - Speed: drag the 0.4x to 2.0x slider to change the tick rate; 1.0x is normal
- Snake tab
  - Body and pattern: Cubes or Serpent, with Solid, Checkered, or Spotted patterns
  - Colors: set separate Head, Main, and Accent colors
  - Zoom preview: keeps the start preview close to the snake
- Board tab
  - Theme: Neon, Night, Ocean, Sunset, or Mono, with a color swatch on each option
  - Display: toggle the cell grid and the death popup
  - Mods: toggle Mouse steer, Run timer, and Danger outlines

The first fruit always spawns directly in front of the snake, one cell ahead. If that cell is blocked it falls back to two cells ahead, then to any free cell. Every fruit after that is placed randomly in free space.

## Fruit counts

- 1, 3, 5, and 10 keep that many fruits on the board
- Dice starts with one fruit and rolls a new count from 1 to 6 after each fruit is eaten
- Bomb starts with one fruit, then keeps 24 on the board
- Tally places five fruits and only the lowest-value one can be eaten

## Official modes

- Classic: walls and your tail are deadly
- Wall: a random block becomes a wall after every fruit
- Portal: fruit pairs teleport your head to the partner fruit
- Cheese: every other body segment is hollow, and fruit grows you twice
- Borderless: the arena wraps at the edges
- Twin: the head and tail swap after every fruit
- Winged: fruit glides freely through the arena, bouncing off walls and edges
- Yin Yang: a mirrored snake shares the arena with you
- Key: collect the key to unlock each fruit
- Sokoban: push crates onto targets to open the fruit
- Poison: gray fruit takes control and steers you randomly for a few ticks
- Dimension: fruit phases between two dimensions, and eating swaps the active one
- Minesweeper: flags arm a lethal radius around them
- Statue: your body turns to stone when you eat
- Light: only the area around your head is lit
- Shield: fruit is guarded by energy shields
- Arrow: tiles replay your past turns
- Hotdog: walls line your body and stop quick double turns
- Magnet: fruit is pulled toward your head
- Gate: gates shift you across the arena
- Bridge: bridge tiles carry you one cell further
- Peaceful: you cannot die; fill the arena to win
- Blender: mix two or more rules into one run

Blender presets pair Wall with Poison, Wall with Mines, Winged with Magnet, Shield with Arrow, Gate with Bridge, Portal with Wall, and Twin with Statue, or pick a random mix.

## Mod modes

- Chess: fruit spawn as white and black chess pieces. Eating a piece of the other color captures it, takes its point value, and grows you an extra segment
- Candy: every fruit grows you by a random two to five segments

The Chess and Candy modes come from the Google Snake Mod Loader, and the mod toggles for Mouse steer, Run timer, and Danger outlines follow the same loader's mods.

## Files

- `index.html` contains the game interface
- `style.css` contains the flat color UI styling
- `game.js` contains the game and 3D scene code
- `three.min.js` and `RoundedBoxGeometry.js` are the local Three.js runtime files

High score, sound preference, camera choice, best run times, and game settings are saved in local storage when the browser allows it.
