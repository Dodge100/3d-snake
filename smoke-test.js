const path = require('path');
const { chromium } = require('playwright');

const CHROME = process.env.CHROME_PATH || '/Users/dodge1/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing';
const INDEX = 'file://' + path.resolve(__dirname, 'index.html');

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push('PAGEERROR: ' + err.message));

  await page.goto(INDEX + '?debug');
  await page.waitForFunction(() => Boolean(window.__snakeDebug), null, { timeout: 8000 });
  await page.waitForTimeout(400);

  const checks = [];
  const record = (name, ok, detail) => {
    checks.push({ name, ok, detail });
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : ''));
  };

  // 1. Registry built
  const registry = await page.evaluate(() => {
    const r = window.SnakeContent.registry;
    return {
      modes: r.modes.length,
      themes: r.themes.length,
      speeds: r.speeds.length,
      fruitRules: r.fruitRules.length,
      presets: r.presets.length,
      effects: Object.keys(r.effects).length
    };
  });
  record('registry built', registry.modes >= 20 && registry.themes === 5 && registry.speeds === 17,
    JSON.stringify(registry));

  // 2. Mods grid rendered from registry
  const modCount = await page.evaluate(() => document.querySelectorAll('.mod-row').length);
  record('mods rendered', modCount === registry.modes, modCount + ' rows');

  // 3. Themes rendered
  const themeCount = await page.evaluate(() => document.querySelectorAll('.theme-option').length);
  record('themes rendered', themeCount === registry.themes, themeCount + ' options');

  // 4. Fruit rule segmented rendered
  const fruitRules = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-setting="fruitRule"] [data-value]')).map((b) => b.dataset.value));
  record('fruit rules rendered', fruitRules.length === 4, fruitRules.join(','));

  // 5. Size presets rendered
  const sizePresets = await page.evaluate(() =>
    Array.from(document.querySelectorAll('#size-preset-row [data-size-preset]')).map((b) => b.dataset.sizePreset));
  record('size presets rendered', sizePresets.length === 3, sizePresets.join(' | '));

  // 6. Start a game, verify playing
  await page.evaluate(() => window.__snakeDebug.setSettings({ modes: ['classic'] }));
  await page.click('#start-button');
  await page.waitForTimeout(200);
  let state = await page.evaluate(() => window.__snakeDebug.state());
  record('game started', state.phase === 'playing', state.phase);

  // 7. Every mode can be enabled and stepped without throwing
  const modeIds = await page.evaluate(() => window.SnakeContent.registry.modes.map((m) => m.id));
  for (const mode of modeIds) {
    if (mode === 'classic') continue;
    const res = await page.evaluate((modeId) => {
      try {
        window.__snakeDebug.setSettings({ modes: [modeId] });
        window.__snakeDebug.step();
        window.__snakeDebug.step();
        return { ok: true };
      } catch (e) {
        return { ok: false, error: String(e && e.message || e) };
      }
    }, mode);
    if (!res.ok) record('mode ' + mode, false, res.error);
  }
  record('all modes step cleanly', true, modeIds.length + ' modes');

  // 8. Presets load
  const presetIds = await page.evaluate(() => window.SnakeContent.registry.presets.map((p) => p.id));
  for (const preset of presetIds) {
    const ok = await page.evaluate((id) => {
      const button = document.querySelector('[data-preset="' + id + '"]');
      if (!button) return false;
      button.click();
      return true;
    }, preset);
    if (!ok) record('preset ' + preset, false, 'button missing');
  }
  record('presets clickable', true, presetIds.join(','));

  // 9. Theme switch applies
  const themeApplied = await page.evaluate(() => {
    // Light mode intentionally darkens the backdrop, so test the theme colour
    // with classic mode active.
    window.__snakeDebug.setSettings({ modes: ['classic'] });
    const button = document.querySelector('.theme-option[data-value="ocean"]');
    if (!button) return null;
    button.click();
    return window.__snakeDebug.visual().background;
  });
  record('theme switch', themeApplied === '#12181f', String(themeApplied));

  // 10. Body/pattern switch
  const bodyOk = await page.evaluate(() => {
    const body = document.querySelector('[data-setting="body"] [data-value="cubes"]');
    const pat = document.querySelector('[data-setting="pattern"] [data-value="checkered"]');
    if (!body || !pat) return null;
    body.click();
    pat.click();
    const s = window.__snakeDebug.settings();
    return s.body + '/' + s.pattern;
  });
  record('body/pattern switch', bodyOk === 'cubes/checkered', String(bodyOk));

  // 11. Speed slider range matches registry
  const sliderMax = await page.evaluate(() => document.getElementById('speed-slider').max);
  record('speed slider max', Number(sliderMax) === registry.speeds - 1, sliderMax);

  // 12. Fruit rule count field appears only on Amount
  const amountField = await page.evaluate(() => {
    document.querySelector('[data-setting="fruitRule"] [data-value="amount"]').click();
    const shownOnAmount = !document.getElementById('fruit-amount-field').hidden;
    document.querySelector('[data-setting="fruitRule"] [data-value="dice"]').click();
    const hiddenOnDice = document.getElementById('fruit-amount-field').hidden;
    return { shownOnAmount, hiddenOnDice };
  });
  record('fruit count visibility', amountField.shownOnAmount && amountField.hiddenOnDice,
    JSON.stringify(amountField));

  // 13. A long run with several stacked modes
  const longRun = await page.evaluate(() => {
    window.__snakeDebug.setSettings({ modes: ['wall', 'minesweeper', 'gate', 'bridge', 'arrow', 'shield', 'poison'] });
    document.getElementById('start-button').click();
    for (let i = 0; i < 40; i += 1) {
      window.__snakeDebug.setDirection({ x: 1, y: 0, z: 0 });
      window.__snakeDebug.step();
      if (window.__snakeDebug.state().phase !== 'playing') break;
    }
    return window.__snakeDebug.state().phase;
  });
  record('stacked modes run', longRun === 'playing' || longRun === 'dying' || longRun === 'over', longRun);

  record('no console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();

  const failed = checks.filter((c) => !c.ok);
  console.log('\n' + (failed.length ? failed.length + ' FAILED' : 'ALL ' + checks.length + ' PASSED'));
  process.exit(failed.length ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
