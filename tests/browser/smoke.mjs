// Teste de navegador REAL (Chromium + WebGL por software SwiftShader) — executado pelo GitHub Actions, não no sandbox do Claude.
// Falha (exit 1) se algum item falhar. Gera test-results/report.json, capturas de tela e um resumo para a aba Actions.
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import fs from 'node:fs';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8080';
const OUT = 'test-results'; fs.mkdirSync(OUT, { recursive: true });
const report = { base: BASE, startedAt: new Date().toISOString(), checks: [], console: [], pageErrors: [], perf: {} };
const check = (name, ok, detail = '') => { report.checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 400) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && !ok ? ' → ' + detail : ''}`); return !!ok; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BAD = /unable to compile|shader|effect|webgl: invalid|error compiling|glsl/i;

async function watch(page, label) {
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) report.console.push({ label, type: m.type(), text: m.text().slice(0, 300) }); });
  page.on('pageerror', (e) => report.pageErrors.push({ label, text: String(e.message).slice(0, 300) }));
}
function imageStats(buf) {
  const png = PNG.sync.read(buf); let n = 0, sum = 0, sum2 = 0, dark = 0;
  for (let y = 0; y < png.height; y += 4) for (let x = 0; x < png.width; x += 4) { const i = (png.width * y + x) * 4, l = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]; n++; sum += l; sum2 += l * l; if (l < 8) dark++; }
  const mean = sum / n; return { mean, std: Math.sqrt(Math.max(0, sum2 / n - mean * mean)), darkFraction: dark / n };
}
const waitReady = (page, ms = 240000) => page.waitForFunction(() => window.__lastdrop && typeof window.__lastdrop.ready === 'boolean', null, { timeout: ms });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
try {
  // ================= EXPLORE (celular, paisagem, toque) =================
  {
    const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); await watch(page, 'explore-mobile');
    await page.goto(`${BASE}/explore.html`);
    await waitReady(page);
    const ready = await page.evaluate(() => window.__lastdrop.ready === true);
    check('explore: carregou sem falha de inicialização', ready, await page.evaluate(() => window.__lastdrop.error || ''));
    if (ready) {
      await page.waitForSelector('#loading.done', { timeout: 20000 }).catch(() => {});
      check('explore: tela de carregamento saiu', await page.evaluate(() => document.getElementById('loading').classList.contains('done')));
      await sleep(2500);
      const d = await page.evaluate(() => window.__lastdrop.diagnostics());
      report.perf.exploreMobile = { fps: d.fps, triangles: d.triangles, meshes: d.meshes, textureMemoryEstimateMB: d.textureMemoryEstimateMB, heapMB: d.heapMB, profile: d.profile, resolution: d.resolution, world: d.world };
      check('mundo: nenhuma falha interna ao montar', d.world.failures.length === 0, d.world.failures.join(' | '));
      check('mundo: vento aplicado (plugins de material)', d.world.windPlugins > 0, 'windPlugins=' + d.world.windPlugins);
      check('cena: triângulos e malhas presentes', d.triangles > 1000 && d.meshes > 20, `tri=${d.triangles} meshes=${d.meshes}`);
      const shot = await page.screenshot({ path: `${OUT}/explore-mobile.png` }); const st = imageStats(shot);
      check('imagem: não é tela vazia/preta/uniforme', st.std > 12 && st.darkFraction < 0.6, JSON.stringify(st));
      // movimento por teclado, câmera acima do terreno, energia
      const p0 = await page.evaluate(() => ({ x: window.__lastdrop.player.x, z: window.__lastdrop.player.z }));
      await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft'); await sleep(2500); await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
      const p1 = await page.evaluate(() => { const l = window.__lastdrop; return { x: l.player.x, z: l.player.z, st: l.player.stamina, camAbove: l.cam.y - l.world.heightAt(l.cam.x, l.cam.z) }; });
      check('controle: teclado move o jogador', Math.hypot(p1.x - p0.x, p1.z - p0.z) > 1.5, JSON.stringify({ p0, p1 }));
      check('câmera: acima do terreno', p1.camAbove >= 0.4, 'folga=' + p1.camAbove);
      check('energia: sprint consome stamina', p1.st < 100, 'stamina=' + p1.st);
      // multitoque: joystick (esquerda) + olhar (direita) ao mesmo tempo
      const cdp = await ctx.newCDPSession(page); const before = await page.evaluate(() => ({ x: window.__lastdrop.player.x, z: window.__lastdrop.player.z, yaw: window.__lastdrop.cam.yaw }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 260, id: 1 }, { x: 640, y: 200, id: 2 }] });
      for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 160, y: 260 - i * 7, id: 1 }, { x: 640 + i * 12, y: 200, id: 2 }] }); await sleep(80); }
      await sleep(600); const mid = await page.evaluate(() => ({ joyActive: document.getElementById('stick').classList.contains('active') }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const after = await page.evaluate(() => ({ x: window.__lastdrop.player.x, z: window.__lastdrop.player.z, yaw: window.__lastdrop.cam.yaw }));
      check('toque: joystick aparece e jogador anda', mid.joyActive && Math.hypot(after.x - before.x, after.z - before.z) > 0.5, JSON.stringify({ mid, before, after }));
      check('toque simultâneo: câmera gira enquanto o joystick está ativo', Math.abs(after.yaw - before.yaw) > 0.05, `Δyaw=${after.yaw - before.yaw}`);
      // menus, mapa interativo, destino
      await page.keyboard.press('Escape'); check('pausa: menu abre', await page.evaluate(() => !document.getElementById('pause').hidden));
      for (const [btn, modal] of [['pSettings', 'panel'], ['close', 'pause'], ['pProfile', 'profileModal'], ['profileClose', 'pause'], ['pMap', 'map']]) { await page.click('#' + btn); check(`menu: ${btn} → ${modal}`, await page.evaluate((m) => !document.getElementById(m).hidden, modal)); }
      const box = await page.locator('#bigmap').boundingBox(); await page.mouse.wheel(0, -300); await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.45);
      check('mapa: toque marca destino', (await page.evaluate(() => window.__lastdrop.diagnostics().dest)) !== null);
      await page.click('#mapClose'); check('pausa: fecha e retoma a partida', await page.evaluate(() => document.getElementById('pause').hidden && document.getElementById('map').hidden));
      // qualidade: troca ao vivo
      await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('ld-game-settings') || '{}'); localStorage.setItem('ld-game-settings', JSON.stringify({ ...s, quality: 'ultra', reflections: 'planar' })); });
      const d2 = await page.evaluate(() => window.__lastdrop.diagnostics());
      check('diagnóstico copiável: campos principais', ['version', 'profile', 'world', 'registry', 'audio', 'inventory', 'regions'].every((k) => k in d2));
      check('áudio: contexto criado (após gestos do usuário)', d2.audio.available === false || d2.audio.enabled === true, JSON.stringify(d2.audio));
      check('regiões: 18 listadas', Object.keys(d2.regions).length === 18);
    }
    await ctx.close();
  }
  // ================= EXPLORE com perfis Baixa e Ultra (desempenho registrado, sem limite de aprovação) =================
  for (const q of ['low', 'ultra']) {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } }); const page = await ctx.newPage(); await watch(page, 'explore-' + q);
    await page.addInitScript((qq) => localStorage.setItem('ld-game-settings', JSON.stringify({ quality: qq, reflections: qq === 'ultra' ? 'planar' : 'simple' })), q);
    await page.goto(`${BASE}/explore.html`); await waitReady(page);
    const ok = await page.evaluate(() => window.__lastdrop.ready === true); check(`explore ${q}: carregou`, ok, await page.evaluate(() => window.__lastdrop.error || ''));
    if (ok) { await sleep(3000); const d = await page.evaluate(() => window.__lastdrop.diagnostics()); report.perf['explore_' + q] = { fps: d.fps, triangles: d.triangles, textureMemoryEstimateMB: d.textureMemoryEstimateMB, heapMB: d.heapMB, failures: d.world.failures }; check(`explore ${q}: sem falhas internas`, d.world.failures.length === 0, d.world.failures.join('|')); await page.screenshot({ path: `${OUT}/explore-${q}.png` }); }
    await ctx.close();
  }
  // ================= LOBBY =================
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 560 } }); const page = await ctx.newPage(); await watch(page, 'lobby');
    await page.goto(`${BASE}/index.html`); await waitReady(page);
    check('lobby: carregou', await page.evaluate(() => window.__lastdrop.ready === true), await page.evaluate(() => window.__lastdrop.error || ''));
    await page.click('#gate'); await page.waitForSelector('#lobby:not([hidden])', { timeout: 10000 });
    check('lobby: menu visível após o toque de entrada', true); await sleep(1200);
    check('lobby: imagem 3D renderizada', imageStats(await page.screenshot({ path: `${OUT}/lobby.png` })).std > 12);
    for (const [name, pane] of [['profile', 'dProfile'], ['char', 'dChar'], ['modes', 'dModes'], ['friends', 'dFriends'], ['map', 'dMap'], ['settings', 'dSettings']]) { await page.click(`[data-open="${name}"]`); check(`lobby: gaveta ${name} abre`, await page.evaluate((id) => !document.getElementById(id).hidden && document.getElementById(id).textContent.length > 20 || id === 'dMap', pane)); }
    await page.click('[data-open="friends"]'); await page.fill('#fId', 'LD-ABCDEF'); await page.fill('#fNick', 'Teste'); await page.click('#fAdd');
    check('amigos: adicionar por ID funciona (lista local)', await page.evaluate(() => document.getElementById('fList').textContent.includes('LD-ABCDEF')));
    await page.fill('#fId', 'invalido'); await page.click('#fAdd'); check('amigos: ID inválido é recusado', await page.evaluate(() => /inválido/i.test(document.getElementById('fMsg').textContent)));
    await page.click('[data-open="modes"]'); check('modos: só Exploração é selecionável', await page.evaluate(() => [...document.querySelectorAll('#modeList .mode')].filter((b) => !b.disabled).length === 1));
    await page.click('#drawerClose'); await Promise.all([page.waitForURL('**/explore.html', { timeout: 15000 }), page.click('#play')]);
    check('lobby: JOGAR leva à partida', page.url().includes('explore.html'));
    await ctx.close();
  }
} catch (e) { check('execução do teste', false, e.stack || e.message); }
finally { await browser.close(); }

const shaderErrors = report.console.filter((c) => BAD.test(c.text));
check('console: nenhum erro de shader/compilação/WebGL inválido', shaderErrors.length === 0, shaderErrors.map((c) => c.text).slice(0, 3).join(' || '));
check('página: nenhum erro de JavaScript não tratado', report.pageErrors.length === 0, report.pageErrors.map((e) => e.text).slice(0, 3).join(' || '));
report.finishedAt = new Date().toISOString(); fs.writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2));
const failed = report.checks.filter((c) => !c.ok);
const md = [`## LAST DROP — teste de navegador (Chromium + SwiftShader)`, `${report.checks.length - failed.length}/${report.checks.length} verificações passaram.`, '', '| | Verificação | Detalhe |', '|---|---|---|', ...report.checks.map((c) => `| ${c.ok ? '✅' : '❌'} | ${c.name} | ${c.ok ? '' : c.detail.replace(/\|/g, '/')} |`), '', '**Desempenho registrado (software GL; não representa o celular):**', '```json', JSON.stringify(report.perf, null, 1), '```', `Erros/avisos de console: ${report.console.length} · erros de página: ${report.pageErrors.length}`].join('\n');
fs.writeFileSync(`${OUT}/summary.md`, md); if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
console.log(md); process.exit(failed.length ? 1 : 0);
