const path = require('path');
const { chromium } = require('playwright');

const CHROME = process.env.CHROME_PATH || '/Users/dodge1/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const INDEX = 'file://' + path.resolve(__dirname, 'index.html');

// A user pack: adds one new mode (composing existing effects), one new theme,
// one new speed, one new fruit rule and one new preset. It overrides nothing.
const USER_PACK = {
  schema: 1,
  id: 'user.test',
  name: 'User Test Pack',
  speeds: [{ id: 'x30', label: '3.0x (Insane)', scale: 3.0 }],
  fruitRules: [{
    id: 'pair',
    label: 'Pair',
    kind: 'fixed',
    count: 2,
    initial: 2,
    hasCount: false,
    hint: 'Always keep exactly two fruit.'
  }],
  effects: {
    fastFruit: { description: 'Fruit drifts faster than usual.', defaults: { minSpeed: 4, maxSpeed: 8 } }
  },
  modes: [
    {
      id: 'hyper',
      label: 'Hyper',
      hint: 'Gliding fruit at double speed.',
      effects: [{ type: 'glidingFruit' }, { type: 'fastFruit' }]
    },
    {
      id: 'doublewrap',
      label: 'Double Wrap',
      hint: 'Wrap edges and mirror the snake.',
      effects: [{ type: 'wrapEdges' }, { type: 'mirrorSnake' }]
    }
  ],
  themes: [{
    id: 'candy',
    label: 'Candy',
    swatch: ['#ff9ecd', '#ff5fa2', '#ffd6ea'],
    colors: {
      background: '#241026', floor: '#1c0b1f', ring: '#5a2a55',
      gridX: '#6a3a66', gridY: '#6a3a66', gridZ: '#6a3a66',
      edge: '#ffd6ea', panel: '#2e1330', star: '#ffd6ea', dust: '#ff9ecd'
    }
  }],
  presets: [{ id: 'hyperwrap', label: 'Hyper Wrap', hint: 'Hyper + Double Wrap.', modes: ['hyper', 'doublewrap'] }]
};

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push('PAGEERROR: ' + err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

  // Inject the user pack before any page script runs.
  await page.addInitScript((pack) => {
    window.__USER_PACK = pack;
  }, USER_PACK);

  await page.goto(INDEX + '?debug');
  await page.waitForFunction(() => Boolean(window.__snakeDebug), null, { timeout: 8000 });
  await page.waitForTimeout(300);

  const checks = [];
  const record = (name, ok, detail) => {
    checks.push({ name, ok });
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
  };

  // Register the user pack live through the debug hook.
  const result = await page.evaluate((pack) => {
    window.__snakeDebug.registerPack(pack);
    return window.__snakeDebug.registry();
  }, USER_PACK);

  record('user mode registered', result.modes.includes('hyper') && result.modes.includes('doublewrap'),
    result.modes.filter((id) => id === 'hyper' || id === 'doublewrap').join(','));
  record('user theme registered', result.themes.includes('candy'), result.themes.join(','));
  record('user speed registered', result.speeds.includes('x30'), String(result.speeds.length));
  record('user fruit rule registered', result.fruitRules.includes('pair'), result.fruitRules.join(','));
  record('user preset registered', result.presets.includes('hyperwrap'), result.presets.join(','));

  // Now drive the game with the user mode via the debug hook and confirm the
  // gliding fruit effect is actually active (fruit gets a velocity).
  const run = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    dbg.setSettings({ modes: ['hyper'] });
    document.getElementById('start-button').click();
    dbg.step();
    const s = dbg.state();
    return {
      phase: s.phase,
      modes: s.modes,
      wingedFruit: s.fruits.some((f) => f.winged)
    };
  });
  record('user mode runs', run.phase === 'playing' && run.modes.includes('hyper'), run.phase);
  record('user mode effect active', run.wingedFruit, 'gliding=' + run.wingedFruit);

  // Theme from the user pack applies its colours.
  const candyBg = await page.evaluate(() => {
    window.__snakeDebug.setSettings({ theme: 'candy' });
    return window.__snakeDebug.visual().background;
  });
  record('user theme applies', candyBg === '#241026', String(candyBg));

  record('no console errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  console.log('\n' + (failed.length ? failed.length + ' FAILED' : 'ALL ' + checks.length + ' PASSED'));
  process.exit(failed.length ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
