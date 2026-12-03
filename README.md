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
  - Mode: tap any number of modes in the always-visible picker to stack their rules in one run. The active list above it shows each selected rule as a chip you can remove, and Classic clears the stack
  - Fruit: type any amount from 1 to 30, or switch the rule to Dice, Bomb, or Tally
  - Speed: drag the slow to fast slider to change the tick rate; 1.0x is normal and 2.0x is fastest
- Snake tab
  - Body and pattern: Cubes or Serpent, with Solid, Checkered, or Spotted patterns
  - Colors: set separate Head, Main, and Accent colors
- Board tab
  - Board size: set X, Y, and Z independently from 3 to 24 cells, or pick Small, Classic, or Large
  - Theme: Neon, Night, Ocean, Sunset, or Mono, with a color swatch on each option
  - Display: toggle the cell grid and the death popup
  - Mods: toggle the run timer

The first fruit always spawns directly in front of the snake, one cell ahead. If that cell is blocked it falls back to two cells ahead, then to any free cell. Every fruit after that is placed randomly in free space.

## Fruit counts

- Amount keeps any number from 1 to 30 fruits on the board
- Dice starts with one fruit and rolls a new count from 1 to 6 after each fruit is eaten
- Bomb starts with one fruit, then keeps 24 on the board
- Tally places five fruits and only the lowest-value one can be eaten

## Official modes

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
- Hotdog: walls line your body and stop quick double turns
- Magnet: fruit is pulled toward your head
- Gate: gates shift you across the board
- Bridge: bridge tiles carry you one cell further
- Peaceful: you cannot die; fill the board to win

## Stacking modes

Modes are a set rather than a single choice, so the picker is always open while you build a run. Tap Wall and Poison together and both rules apply at once, add Shield and Arrow for a four rule run, or stack any other combination. The active list at the top shows every selected rule as a chip with a remove button, and the hint below it explains the rule when only one is active. Classic is the only exclusive choice: tapping it clears the stack back to a plain run.

## Fruit physics

Gliding fruit from Winged and Magnet is a solid object. It bounces off board walls, off your body, and off every other fruit, so fruit never passes through the snake or through a neighbour. In Cheese mode only the solid segments count as obstacles, matching what you can see.

## Mods

The run timer follows the Google Snake Mod Loader.

## Files

- `index.html` contains the game interface
- `style.css` contains the flat color UI styling
- `game.js` contains the game and 3D scene code
- `three.min.js` and `RoundedBoxGeometry.js` are the local Three.js runtime files

High score, sound preference, camera choice, best run times, and game settings are saved in local storage when the browser allows it. The cell grid is drawn as a 3D lattice from outside and as wall face guides in first person.
