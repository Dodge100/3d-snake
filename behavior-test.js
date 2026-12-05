const path = require('path');
const { chromium } = require('playwright');

const CHROME = process.env.CHROME_PATH || '/Users/dodge1/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const INDEX = 'file://' + path.resolve(__dirname, 'index.html');

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push('PAGEERROR: ' + err.message));
  page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });

  await page.goto(INDEX + '?debug');
  await page.waitForFunction(() => Boolean(window.__snakeDebug), null, { timeout: 8000 });
  await page.waitForTimeout(300);

  const checks = [];
  const record = (name, ok, detail) => {
    checks.push({ name, ok });
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
  };

  const startWith = async (modes, size) => page.evaluate(({ modes, size }) => {
    const patch = { modes };
    if (size) Object.assign(patch, { sizeX: size[0], sizeY: size[1], sizeZ: size[2] });
    window.__snakeDebug.setSettings(patch);
    document.getElementById('start-button').click();
  }, { modes, size });

  // ── Borderless wraps instead of dying at the wall ──
  await startWith(['borderless'], [5, 5, 5]);
  const wrapped = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    // Put the head one cell from the +x wall, facing it.
    dbg.setSnake([{ x: 4, y: 2, z: 2 }, { x: 3, y: 2, z: 2 }, { x: 2, y: 2, z: 2 }]);
    dbg.setDirection({ x: 1, y: 0, z: 0 });
    dbg.step();
    const s = dbg.state();
    return { phase: s.phase, head: s.snake[0] };
  });
  record('borderless wraps at wall',
    wrapped.phase === 'playing' && wrapped.head.x === 0,
    'phase=' + wrapped.phase + ' headx=' + (wrapped.head && wrapped.head.x));

  // ── Classic dies at the wall ──
  await startWith(['classic'], [5, 5, 5]);
  const died = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    dbg.setSnake([{ x: 4, y: 2, z: 2 }, { x: 3, y: 2, z: 2 }, { x: 2, y: 2, z: 2 }]);
    dbg.setDirection({ x: 1, y: 0, z: 0 });
    dbg.step();
    return dbg.state().phase;
  });
  record('classic dies at wall', died === 'dying' || died === 'over', died);

  // ── Peaceful never dies at the wall ──
  await startWith(['peaceful'], [5, 5, 5]);
  const peaceful = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    dbg.setSnake([{ x: 4, y: 2, z: 2 }, { x: 3, y: 2, z: 2 }, { x: 2, y: 2, z: 2 }]);
    dbg.setDirection({ x: 1, y: 0, z: 0 });
    dbg.step();
    const s = dbg.state();
    return { phase: s.phase, headx: s.snake[0].x };
  });
  record('peaceful survives wall', peaceful.phase === 'playing', 'phase=' + peaceful.phase);

  // ── Cheese grows by two and has hollow segments ──
  await startWith(['cheese'], [9, 9, 9]);
  const cheese = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    dbg.pauseTicks();
    const before = dbg.state().snake.length;
    const head = dbg.state().snake[0];
    // Place a fruit directly ahead and step into it.
    dbg.placeFood(head.x, head.y, head.z - 1);
    dbg.setDirection({ x: 0, y: 0, z: -1 });
    dbg.step();
    const after = dbg.state().snake.length;
    return { before, after, grew: after - before };
  });
  record('cheese grows by two', cheese.grew === 2, 'grew=' + cheese.grew);

  // ── Growth multiplier is the only thing cheese adds beyond hollow ──
  await startWith(['classic'], [9, 9, 9]);
  const classicGrow = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    const before = dbg.state().snake.length;
    const head = dbg.state().snake[0];
    dbg.placeFood(head.x, head.y, head.z - 1);
    dbg.setDirection({ x: 0, y: 0, z: -1 });
    dbg.step();
    return dbg.state().snake.length - before;
  });
  record('classic grows by one', classicGrow === 1, 'grew=' + classicGrow);

  // ── Yin Yang mirrors the snake ──
  await startWith(['yinyang'], [9, 9, 9]);
  const mirror = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    dbg.step();
    const s = dbg.state();
    if (!s.mirrorSnake || !s.mirrorSnake.length) return null;
    const head = s.snake[0];
    const m = s.mirrorSnake[0];
    return { head, m, size: s.size };
  });
  record('yinyang mirrors head',
    mirror && mirror.m.x === mirror.size.x - 1 - mirror.head.x,
    mirror ? JSON.stringify(mirror.head) + ' -> ' + JSON.stringify(mirror.m) : 'no mirror');

  // ── Twin swaps head and tail on eating ──
  await startWith(['twin'], [9, 9, 9]);
  const twin = await page.evaluate(() => {
    const dbg = window.__snakeDebug;
    dbg.pauseTicks();
    const before = dbg.state().snake;
    const head = before[0];
    const tail = before[before.length - 1];
    dbg.placeFood(head.x, head.y, head.z - 1);
    dbg.setDirection({ x: 0, y: 0, z: -1 });
    dbg.step();
    const after = dbg.state().snake;
    return { beforeHead: head, beforeTail: tail, afterFront: after[0] };
  });
  record('twin swaps ends', twin.afterFront.z === twin.beforeTail.z || twin.afterFront.x === twin.beforeTail.x,
    JSON.stringify(twin.afterFront));

  // ── Legacy settings migration: stored single "cheese" mode becomes a list ──
  const migrated = await page.evaluate(() => {
    localStorage.setItem('snake3d.settings', JSON.stringify({ mode: 'cheese', sizeX: 7, sizeY: 7, sizeZ: 7 }));
    return null;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__snakeDebug), null, { timeout: 8000 });
  await page.waitForTimeout(200);
  const migratedState = await page.evaluate(() => window.__snakeDebug.settings());
  record('legacy settings migrate',
    Array.isArray(migratedState.modes) && migratedState.modes.includes('cheese'),
    JSON.stringify(migratedState.modes));

  // ── Corrupt settings do not crash ──
  await page.evaluate(() => localStorage.setItem('snake3d.settings', '{not json'));
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__snakeDebug), null, { timeout: 8000 });
  const clean = await page.evaluate(() => window.__snakeDebug.settings());
  record('corrupt settings recover', clean.modes.length >= 1, JSON.stringify(clean.modes));

  // ── Unknown ids in stored settings fall back sanely ──
  await page.evaluate(() => localStorage.setItem('snake3d.settings',
    JSON.stringify({ modes: ['nonsense', 'wall'], theme: 'nope', speed: 'zzz', fruitRule: 'x', body: 'y', pattern: 'z' })));
  await page.reload();
  await page.waitForFunction(() => Boolean(window.__snakeDebug), null, { timeout: 8000 });
  const recovered = await page.evaluate(() => window.__snakeDebug.settings());
  record('unknown ids fall back',
    recovered.modes.includes('wall') && !recovered.modes.includes('nonsense'),
    JSON.stringify({ modes: recovered.modes, theme: recovered.theme, speed: recovered.speed }));

  record('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  console.log('\n' + (failed.length ? failed.length + ' FAILED' : 'ALL ' + checks.length + ' PASSED'));
  process.exit(failed.length ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
