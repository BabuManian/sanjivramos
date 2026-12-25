/* SanjivramOS obby game shell — everything around the Obby3D engine, so a new obby is just worlds + a course generator.
   Needs gl3d.js and obby3d.js (kit.js, look.js, friends3d.js and modmenu.js are optional but expected).
   ObbyGame.start({
     id: 'obby', name: 'Sky Obby', title: 'SKY OBBY', blurb: 'menu text',      // id = trophies / online game / save key 'sj-<id>'
     stages: 500, worldSize: 10, worlds: [{ name, sky, cols, kill, grad, floor: { col, depth, emit } }],
     trophies: [...], stageTrophies: { 1: 's1' }, worldTrophies: ['w1', …], finishTrophy: 'done', coinTrophy: ['coins', 100],
     generate(api) { … api.add({ k, b, chunk: stage, … }) … },   // lays out the WHOLE course once, as plain data
     setup(W) {}, onStart(stage, W) {}, onStage(stage, W) {},       // optional hooks
     ahead: 4, behind: 1,                                          // which stages are built around your checkpoint
     speedrun: true, deathText: () => '…', keys: '<div>…</div>',
   })
   Only the stages around your checkpoint exist as 3D objects (the rest is plain data), so a course can have hundreds
   of stages without slowing down. Saves: best stage, coins (and which were taken), trails, best world times. */
(() => {
  'use strict';
  if (window.ObbyGame) return;
  const CSS = `:root{color-scheme:dark}
html,body{margin:0;height:100%;overflow:hidden;background:#0b1020;color:#f8fafc;font:14px system-ui,-apple-system,"Segoe UI",sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
#gl{position:fixed;inset:0;width:100%;height:100%;display:block}
#tags{position:fixed;inset:0;pointer-events:none;z-index:2;overflow:hidden}
button{font:inherit;color:inherit;border:none;background:none;cursor:pointer}
.hud{position:fixed;z-index:3;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.6)}
#top{left:50%;top:10px;transform:translateX(-50%);text-align:center}
#top b{display:block;font:800 22px system-ui}#top small{opacity:.85;font-weight:600}
#stats{left:12px;top:12px;display:flex;flex-direction:column;gap:4px;font-weight:700;background:rgba(0,0,0,.3);padding:8px 12px;border-radius:12px}
#room{right:12px;top:12px;background:rgba(0,0,0,.35);padding:8px 12px;border-radius:12px;font-size:13px;min-width:140px;max-height:45vh;overflow:hidden}
#room:empty{display:none}
#msg{left:50%;top:38%;transform:translate(-50%,-50%);font:900 46px system-ui;color:#fde047;opacity:0;transition:opacity .3s;text-align:center;width:max-content;max-width:92vw}
#msg small{display:block;font-size:16px;color:#fff;font-weight:600}
#hint{left:50%;top:74px;transform:translateX(-50%);background:rgba(15,23,42,.82);border:1px solid rgba(255,255,255,.18);padding:8px 16px;border-radius:999px;font-weight:700;font-size:15px;opacity:0;transition:opacity .3s;max-width:86vw;text-align:center}
.panel{position:fixed;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;background:rgba(5,10,25,.55);backdrop-filter:blur(8px)}
.panel[hidden]{display:none}
.card{width:min(820px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;background:linear-gradient(180deg,rgba(30,41,82,.95),rgba(12,18,40,.95));border:1px solid rgba(255,255,255,.12);border-radius:20px;padding:20px 22px;box-shadow:0 30px 80px rgba(0,0,0,.5);box-sizing:border-box}
h1{margin:0;font:900 46px/1 system-ui;letter-spacing:1px;background:var(--title-grad,linear-gradient(90deg,#7dd3fc,#f0abfc,#fde047));-webkit-background-clip:text;background-clip:text;color:transparent}
h2{margin:0 0 10px;font:800 22px system-ui}
.sub{opacity:.8;margin:8px 0 14px;line-height:1.5}
.btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.btn{padding:11px 18px;border-radius:14px;background:rgba(255,255,255,.1);font-weight:800}
.btn.pri{background:linear-gradient(135deg,#22c55e,#0ea5e9);color:#fff;box-shadow:0 8px 24px rgba(14,165,233,.35)}
.btn:disabled{opacity:.35}
.wlhead{display:flex;align-items:baseline;justify-content:space-between;margin-top:16px}.wlhead small{opacity:.75}
.wlbar{height:6px;border-radius:99px;background:rgba(255,255,255,.12);margin-top:6px;overflow:hidden}.wlbar i{display:block;height:100%;background:linear-gradient(90deg,#22c55e,#0ea5e9)}
.worlds{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:10px}
.world{padding:12px;border-radius:16px;text-align:left;color:#fff;min-height:84px;position:relative;overflow:hidden;text-shadow:0 1px 4px rgba(0,0,0,.55)}
.world b{display:block;font-size:15px}.world small{opacity:.9}
.world .wt{position:absolute;right:8px;bottom:6px;font-size:11px;opacity:.9}
.world.lock{filter:grayscale(1);opacity:.45}.world.cur{outline:3px solid #fde047}
.shop{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.item{padding:10px;border-radius:14px;background:rgba(255,255,255,.07);text-align:left}
.item.on{outline:2px solid #22c55e}.item b{display:block}.item small{opacity:.75}
.sw{display:inline-block;width:18px;height:18px;border-radius:50%;vertical-align:middle;margin-right:6px;box-shadow:0 0 10px currentColor}
#touch{position:fixed;right:14px;bottom:18px;z-index:4;display:none;gap:10px;align-items:flex-end}
#touch.on{display:flex}
#touch button{width:74px;height:74px;border-radius:50%;background:rgba(255,255,255,.2);font-weight:900;font-size:13px;touch-action:none}
#touch button.on{background:rgba(34,197,94,.6)}
#touch .sm{width:54px;height:54px}
.keys{columns:2;font-size:13px;line-height:1.8;opacity:.85}.keys b{display:inline-block;min-width:70px;color:#7dd3fc}`;
  const TRAILS = [['none', 'No trail', 0, null], ['sky', 'Sky sparkle', 15, [0.4, 0.75, 1]], ['mint', 'Mint', 25, [0.3, 1, 0.6]], ['fire', 'Fire', 40, [1, 0.45, 0.1]], ['gold', 'Gold dust', 60, [1, 0.85, 0.3]], ['violet', 'Violet', 80, [0.75, 0.4, 1]], ['rainbow', 'Rainbow', 120, 'rainbow']];
  function trailCol(id) { const t = TRAILS.find(x => x[0] === id); if (!t || !t[3]) return null; if (t[3] === 'rainbow') return p => { const h = (p[0] + p[2]) * 0.15 + performance.now() * 0.002; return [0.5 + 0.5 * Math.sin(h), 0.5 + 0.5 * Math.sin(h + 2.1), 0.5 + 0.5 * Math.sin(h + 4.2)]; }; return t[3]; }
  /* what a world's platforms are made of, by its name: [sides, top] */
  const MADE = [[/ice|frost|polar|snow|blizzard|aurora|pole|harbour|frozen/i, ['ice', 'snow']], [/candy|gum|chocolate|lolli|cotton/i, ['plaster', 'tiles']], [/bamboo|mushroom|glowcap|beach|reef|sea|jungle|midnight ruins|cloud/i, ['planks', 'planks']],
    [/brick|roof|toy|clown|normal|trust|troll|ballroom/i, ['brick', 'slab']], [/neon|cyber|pixel|glitch|station|launch|orbit|moon|mars|star|galax|hole|rift|void|prism|spectrum|primary|clock|factory|rainbow/i, ['panel', 'panel']]];
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor(t * 10 % 10)}`;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function start(cfg) {
    const N = cfg.stages, WS = cfg.worldSize || 10, WORLDS = cfg.worlds;
    const wIndex = s => Math.min(WORLDS.length - 1, Math.floor(Math.min(s, N - 1) / WS)), worldOf = s => WORLDS[wIndex(s)], SKINS = WORLDS.map(w => (MADE.find(m => m[0].test(w.name)) || [0, ['stone', 'slab']])[1]);
    /* ---------- page ---------- */
    document.title = cfg.name;
    const st = document.createElement('style'); st.textContent = CSS + (cfg.css || ''); document.head.appendChild(st);
    document.body.insertAdjacentHTML('beforeend', `<canvas id="gl"></canvas><div id="tags"></div>
<div class="hud" id="top"></div><div class="hud" id="stats"></div><div class="hud" id="room"></div><div class="hud" id="msg"></div><div class="hud" id="hint"></div>
<div id="touch"><button class="sm" data-btn="menu">☰</button><button class="sm" data-btn="run">🏃</button><button data-btn="jump">JUMP</button></div>
<div class="panel" id="menu"><div class="card">
  <h1>${esc(cfg.title || cfg.name)}</h1>
  <p class="sub" id="mSub">${cfg.blurb || ''}</p>
  <div class="btns"><button class="btn pri" id="bPlay">▶ Play</button>${cfg.speedrun === false ? '' : '<button class="btn" id="bRun">⏱ Speedrun from stage 1</button>'}<button class="btn" id="bOnline">🌐 Play with friends</button><button class="btn" id="bShop">✨ Trails</button><button class="btn" id="bKeys">⌨ Controls</button><button class="btn" id="bLook">🧍 My character</button></div>
  <div id="keys" hidden style="margin-top:12px"><div class="keys"><div><b>WASD</b> move</div><div><b>Space</b> jump (hold = higher)</div><div><b>Shift</b> run faster</div><div><b>Mouse</b> turn the camera (click to lock)</div><div><b>Wheel</b> zoom</div><div><b>R</b> back to the last flag</div><div><b>Esc</b> menu</div><div><b>Pad</b> stick + A</div>${cfg.keys || ''}</div><p style="opacity:.7;font-size:13px">Phone: left side = walk, right side = turn the camera, big button = jump.</p></div>
  <div class="wlhead"><b>${WORLDS.length > 6 ? `${WORLDS.length} worlds` : 'Worlds'}</b><small id="wlProg"></small></div><div class="wlbar"><i id="wlBar"></i></div>
  <div class="worlds" id="worlds"></div>
  <label style="display:flex;gap:8px;align-items:center;margin-top:12px;opacity:.85"><input type="checkbox" id="lowq"> Faster graphics (for older phones)</label>
  <label style="display:flex;gap:8px;align-items:center;margin-top:6px;opacity:.85"><input type="checkbox" id="xmasq"> 🎄 Christmas (snow, snowmen, presents, Santa hat)</label>
</div></div>
<div class="panel" id="shop" hidden><div class="card"><h2>✨ Trails <small id="coinsShop" style="opacity:.8;font-size:15px"></small></h2><div class="shop" id="shopList"></div><div class="btns"><button class="btn" data-close>Back</button></div></div></div>
<div class="panel" id="done" hidden><div class="card" style="text-align:center"><div id="doneText"></div><div class="btns" style="justify-content:center"><button class="btn pri" data-close>Keep playing</button><button class="btn" id="bMenu2">Menu</button></div></div></div>`);
    if (cfg.titleGrad) document.documentElement.style.setProperty('--title-grad', cfg.titleGrad);
    const $ = id => document.getElementById(id), G3 = GL3D;
    const kit = window.SJG ? SJG.init(cfg.id, { title: cfg.name, vs: false, trophies: cfg.trophies || [] }) : null;
    const unlock = id => { if (id && kit) try { kit.unlock(id); } catch {} };
    const TEST = /[?&]nogl\b/.test(location.search);
    let R = null; if (!TEST) { try { R = G3.create($('gl'), { maxDpr: 1.5 }); } catch (e) { console.warn(e); } }
    if (!R && !TEST) $('mSub').textContent = `This browser can’t run WebGL, so ${cfg.name} can’t be drawn here. Try Chrome or Firefox with hardware acceleration on.`;
    const IN = G3.Input($('gl')); IN.bindButtons($('touch'));
    const KEY = cfg.saveKey || 'sj-' + cfg.id, DEF = () => ({ best: 0, coins: 0, taken: [], trails: ['none'], trail: 'none', times: {}, low: false });
    const store = { get() { try { return Object.assign(DEF(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch { return DEF(); } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch {} } };
    let SV = store.get(); SV.best = Math.min(SV.best, N);
    const look = () => window.SJLook ? SJLook.cached : null;

    /* ---------- the course: laid out once as plain data; only the stages near you are built ---------- */
    const STG = Array.from({ length: N + 1 }, () => []), CPB = []; let coinN = 0;
    const api = { N, WS, worlds: WORLDS, worldOf, wIndex, rng: G3.rng,
      add(d) { d.chunk = d.chunk || 0; (STG[d.chunk] || STG[N]).push(d); if (d.k === 'cp') CPB[d.stage] = d; return d; },
      coinId(s) { return s + ':' + (coinN++); } };
    cfg.generate(api);
    for (let s = 0; s <= N; s++) if (!CPB[s]) throw new Error(`${cfg.name}: stage ${s} has no checkpoint`);
    let W = null; const loaded = new Set();
    function makeWorld() {
      W = Obby3D.create({ R, input: IN, look, onDie, onCheckpoint, onCoin, onPower: ob => { if (ob.trophy) unlock(cfg.finishTrophy); }, onMsg }); W.decor = cfg.decor || null; W.skin = s => SKINS[wIndex(s)];
      if (cfg.setup) cfg.setup(W);
    }
    function loadAround(s) {
      const lo = Math.max(0, s - (cfg.behind != null ? cfg.behind : 1)), hi = Math.min(N, s + (cfg.ahead || 4));
      for (const id of [...loaded]) if (id < lo || id > hi) { W.dropChunk(id); loaded.delete(id); }
      for (let i = lo; i <= hi; i++) if (!loaded.has(i)) {
        for (const d of STG[i]) { const ob = Object.assign({}, d, { b: d.b.slice() }); if (d.dir) ob.dir = d.dir.slice(); if (ob.k === 'coin' && SV.taken.includes(ob.id)) ob.taken = true; W.add(ob); }
        loaded.add(i);
      }
    }
    const cpAt = s => { const b = CPB[s].b; return [(b[0] + b[3]) / 2, b[4], (b[2] + b[5]) / 2]; };

    /* ---------- playing ---------- */
    let running = false, paused = false, run = null, F = null, msgT = 0, hintT = 0;
    function startAt(stage, speed) {
      if (!R && !TEST) return;
      if (!W) makeWorld();
      stage = Math.max(0, Math.min(stage, SV.best, N));
      loadAround(stage);
      const c = cpAt(stage); W.cpStage = stage; W.place(c[0], c[1] + 0.05, c[2]);
      W.trail = trailCol(SV.trail);
      run = { t: 0, deaths: 0, worldDeaths: 0, worldT: 0, speed: !!speed, startStage: stage };
      const nx = cpAt(Math.min(stage + 1, N)), dx = nx[0] - W.P.x, dz = nx[2] - W.P.z;
      if (Math.hypot(dx, dz) > 0.5) { W.cam.yaw = Math.atan2(-dx, -dz); W.P.face = W.P.yaw = W.cam.yaw; }
      if (cfg.onStart) cfg.onStart(stage, W);
      $('menu').hidden = true; running = true; paused = false; closePanels();
      $('touch').classList.toggle('on', IN.touch);
      flash(`Stage ${stage + 1}`, worldOf(stage).name);
    }
    /** jump to a stage while playing (mod menu, menus) */
    function teleport(stage) {
      stage = Math.max(0, Math.min(N, stage | 0));
      if (stage > SV.best) { SV.best = stage; store.set(SV); }
      if (!running) { startAt(stage); return; }
      loadAround(stage);
      const c = cpAt(stage); W.cpStage = stage; W.place(c[0], c[1] + 0.05, c[2]);
      if (cfg.onStart) cfg.onStart(stage, W);
      flash(`Stage ${stage + 1}`, worldOf(stage).name);
    }
    function onDie() { if (!run) return; run.deaths++; run.worldDeaths++; if (cfg.deathText) flash(cfg.deathText(), ''); }
    function onCheckpoint(s) {
      if (!run) return;
      loadAround(s);
      if (s > SV.best) { SV.best = s; store.set(SV); }
      sfxWin(); flash(s >= N ? 'YOU DID IT!' : `Stage ${s + 1}`, s >= N ? `All ${N} stages!` : s % WS === 0 ? worldOf(s).name : '');
      if (cfg.stageTrophies && cfg.stageTrophies[s]) unlock(cfg.stageTrophies[s]);
      if (s % WS === 0 && s > run.startStage) {
        const wi = s / WS - 1, full = run.startStage <= s - WS;
        if (cfg.worldTrophies) unlock(cfg.worldTrophies[wi]);
        if (full && run.worldDeaths === 0) unlock('clean');
        if (full && run.worldT < 240) unlock('speed');
        if (full) { const k = 'w' + wi; if (!SV.times[k] || run.worldT < SV.times[k]) { SV.times[k] = Math.round(run.worldT * 10) / 10; store.set(SV); } kit && kit.score(Math.round(run.worldT * 10) / 10, 'world' + (wi + 1)); }
        run.worldT = 0; run.worldDeaths = 0;
      }
      if (cfg.onStage) cfg.onStage(s, W);
      if (s >= N) { if (run.speed) kit && kit.score(Math.round(run.t), 'speedrun'); unlock(cfg.finishTrophy); setTimeout(() => showDone(), 900); }
      if (F) F.send(myState(), true);
    }
    function onCoin(c) { SV.coins++; if (c.id && !SV.taken.includes(c.id)) SV.taken.push(c.id); store.set(SV); if (cfg.coinTrophy && SV.coins >= cfg.coinTrophy[1]) unlock(cfg.coinTrophy[0]); }
    function onMsg(text) { $('hint').textContent = text; $('hint').style.opacity = 1; hintT = 3.5; }
    function sfxWin() { G3.tone(523, 0.08, 'square', 0.04); setTimeout(() => G3.tone(784, 0.14, 'square', 0.04), 90); }
    function flash(t, sub) { $('msg').innerHTML = `${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}`; $('msg').style.opacity = 1; msgT = 1.8; }
    function showDone() { $('done').hidden = false; paused = true; if (document.pointerLockElement) document.exitPointerLock(); $('doneText').innerHTML = `<h2>🏆 ${esc(cfg.name)} complete!</h2><p class="sub">All ${N} stages${run.speed ? ` in <b>${fmt(run.t)}</b>` : ''}, with ${run.deaths} fall${run.deaths === 1 ? '' : 's'} this run. Coins: <b>${SV.coins}</b> — spend them on trails.</p>`; }
    const stageAt = () => W && W.cpStage != null ? W.cpStage : 0;
    const myState = () => ({ x: W.P.x, y: W.P.y, z: W.P.z, yaw: W.P.yaw, spd: Math.min(1, Math.hypot(W.P.vx, W.P.vz) / 5), stage: stageAt(), label: 'Stage ' + (stageAt() + 1), dead: W.P.dead > 0 ? 1 : 0 });

    /* ---------- loop ---------- */
    let last = performance.now(), camC = null;
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!running) return;
      const raw = IN.frame();
      if (IN.hit('Escape') || IN.hit('Btnmenu')) { toMenu(); IN.endFrame(); return; }
      if (paused) { IN.endFrame(); render(); return; }
      if (IN.hit('KeyR')) W.die();
      const inp = { down: IN.down('KeyC') || IN.down('ControlLeft'), mx: raw.mx, mz: raw.mz, run: raw.run || IN.down('run'), jump: IN.hit('Space') || IN.hit('Btnjump') || IN.hit('Tap') || IN.hit('KeyJ'), jumpHeld: IN.down('Space') || IN.down('jump') || IN.down('KeyJ'), lookX: raw.lookX, lookY: raw.lookY, wheel: raw.wheel };
      step(dt, inp); render();
      IN.endFrame();
    }
    function step(dt, inp) {
      W.update(dt, inp); camC = W.camera(inp, dt);
      run.t += dt; run.worldT += dt;
      if (F) { F.send(myState()); F.update(dt); }
      msgT -= dt; if (msgT <= 0) $('msg').style.opacity = 0;
      if (hintT > 0) { hintT -= dt; if (hintT <= 0) $('hint').style.opacity = 0; }
      hud();
    }
    function render() {
      if (!R || !W || !camC) return;
      const w = worldOf(stageAt()), env = Object.assign({ view: SV.low ? 80 : 150 }, w.sky);
      W.render(camC, env, r => { if (F) F.draw(r); if (w.floor) { const y = W.spawn[1] - (w.floor.depth || 40); r.box(W.P.x - 300, y, W.P.z - 300, W.P.x + 300, y + 2, W.P.z + 300, w.floor.col, 1, w.floor.emit != null ? w.floor.emit : 1); } });
      if (F) F.tags(R, $('tags'));
    }
    let hudT = 0;
    function hud() {
      if ((hudT -= 1) > 0) return; hudT = 6;
      const s = stageAt();
      $('top').innerHTML = `<b>Stage ${Math.min(s + 1, N)} / ${N}</b><small>${esc(worldOf(s).name)}${WORLDS.length > 1 ? ` · world ${wIndex(s) + 1}` : ''}</small>`;
      $('stats').innerHTML = `<span>⏱ ${fmt(run.t)}</span><span>💀 ${run.deaths}</span><span>${W.xmas ? '🎁' : '🪙'} ${SV.coins}</span>`;
      if (F) { const list = [{ name: 'You', stage: s }].concat(F.list().map(o => ({ name: o.name, stage: o.t.stage || 0 }))).sort((a, b) => b.stage - a.stage); $('room').innerHTML = `<b>🌐 Room ${F.net.room ? F.net.room.code : ''}</b>` + list.slice(0, 12).map((p, i) => `<div>${i + 1}. ${SJFriends.esc(p.name)} — ${p.stage + 1}</div>`).join(''); }
    }

    /* ---------- menus ---------- */
    function closePanels() { for (const id of ['shop', 'done']) $(id).hidden = true; paused = false; last = performance.now(); }
    document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { closePanels(); if (!running) $('menu').hidden = false; });
    function toMenu() { running = false; $('menu').hidden = false; $('touch').classList.remove('on'); $('tags').innerHTML = ''; if (document.pointerLockElement) document.exitPointerLock(); renderWorlds(); }
    $('bMenu2').onclick = () => { closePanels(); toMenu(); };
    function renderWorlds() {
      const curW = wIndex(Math.min(SV.best, N - 1));
      $('worlds').innerHTML = WORLDS.map((w, i) => { const open = SV.best >= i * WS, t = SV.times['w' + i], a = i * WS + 1, b = Math.min(N, (i + 1) * WS);
        return `<button class="world${open ? '' : ' lock'}${i === curW ? ' cur' : ''}" data-w="${i}" style="background:${w.grad}" ${open ? '' : 'disabled'}><b>${i + 1}. ${esc(w.name)}</b><small>Stages ${a}–${b}${open ? '' : ' · 🔒'}</small>${t ? `<span class="wt">⏱ ${fmt(t)}</span>` : ''}</button>`; }).join('');
      $('worlds').querySelectorAll('[data-w]').forEach(b => b.onclick = () => startAt(+b.dataset.w * WS));
      $('bPlay').textContent = SV.best > 0 ? `▶ Continue (stage ${Math.min(SV.best + 1, N)})` : '▶ Play';
      $('wlProg').textContent = `${Math.min(SV.best, N)} / ${N} stages`; $('wlBar').style.width = (Math.min(SV.best, N) / N * 100).toFixed(1) + '%';
      const cur = $('worlds').querySelector('.cur'); if (cur && WORLDS.length > 8) setTimeout(() => cur.scrollIntoView({ block: 'nearest' }), 0);
    }
    $('bPlay').onclick = () => startAt(SV.best);
    if ($('bRun')) $('bRun').onclick = () => startAt(0, true);
    $('bKeys').onclick = () => { $('keys').hidden = !$('keys').hidden; };
    $('bLook').onclick = () => { location.href = '../sj-avatar/'; };
    $('lowq').checked = !!SV.low; if (R) { R.quality = SV.low ? 'low' : 'high'; R.scale = SV.low ? 0.65 : 1; }
    $('xmasq').checked = Obby3D.xmasOn();
    $('xmasq').onchange = () => { try { localStorage.setItem('sjobby.xmas', $('xmasq').checked ? 'on' : 'off'); } catch {} if (W) W.xmas = $('xmasq').checked; };
    $('lowq').onchange = () => { SV.low = $('lowq').checked; store.set(SV); if (R) { R.quality = SV.low ? 'low' : 'high'; R.scale = SV.low ? 0.65 : 1; } };
    function renderShop() {
      $('coinsShop').textContent = `🪙 ${SV.coins}`;
      $('shopList').innerHTML = TRAILS.map(([id, name, price, c]) => { const own = SV.trails.includes(id), col = Array.isArray(c) ? `rgb(${c.map(v => v * 255 | 0)})` : c === 'rainbow' ? '#f0abfc' : '#64748b'; return `<button class="item${SV.trail === id ? ' on' : ''}" data-t="${id}"><b><span class="sw" style="background:${col};color:${col}"></span>${name}</b><small>${own ? (SV.trail === id ? 'Wearing' : 'Tap to wear') : `🪙 ${price}`}</small></button>`; }).join('');
      $('shopList').querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const t = TRAILS.find(x => x[0] === b.dataset.t); if (!SV.trails.includes(t[0])) { if (SV.coins < t[2]) { b.querySelector('small').textContent = `Need 🪙 ${t[2] - SV.coins} more`; return; } SV.coins -= t[2]; SV.trails.push(t[0]); } SV.trail = t[0]; store.set(SV); if (W) W.trail = trailCol(SV.trail); renderShop(); });
    }
    $('bShop').onclick = () => { renderShop(); $('menu').hidden = true; $('shop').hidden = false; };

    /* ---------- online ---------- */
    const modOwner = who => !!who && (!!who.mods || (window.SJMod && SJMod.OWNERS.includes(String(who.username || '').toLowerCase())));
    function onModShout(d, from, who) {   // owner / mod commands from the room (checked against the server's sender id)
      if (!d || !d.mod || !modOwner(who) || !W) return;
      const name = who.display || who.username;
      if (d.mod === 'tp' && running) { W.place(+d.x, +d.y + 0.05, +d.z); W.P.vx = W.P.vy = W.P.vz = 0; flash('👑 Teleported', `${name} brought everyone`); }
      if (d.mod === 'say') flash('👑 ' + String(d.text || '').slice(0, 60), name);
      if (d.mod === 'freeze') { W.frozen = !!d.on; flash(d.on ? '🧊 Frozen' : 'Unfrozen', 'by ' + name); }
      if (d.mod === 'stage' && running) { teleport(+d.s || 0); flash(`👑 Stage ${(+d.s || 0) + 1}`, `${name} moved everyone`); }
    }
    $('bOnline').onclick = async () => {
      if (!window.SJFriends || !(await SJFriends.available())) { alert(`Online play needs SanjivramOS (open ${cfg.name} from the SanjivramOS desktop).`); return; }
      try { F = await SJFriends.join({ game: cfg.id, gameName: cfg.name }); } catch { return; }
      if (F.players().length > 1) unlock('friends');
      F.on('join', () => unlock('friends')); F.on('shout', onModShout);
      startAt(0);
    };
    if (new URLSearchParams(location.search).get('join') || new URLSearchParams(location.search).get('online')) setTimeout(() => $('bOnline').click(), 600);

    /* ---------- owner / mods menu (sj-gamekit/modmenu.js; the 🧗 Player mods come from obby3d.js) ---------- */
    (window.SJModQ = window.SJModQ || []).push(S => {
      S.add('🌍 World', [
        { t: 'select', label: 'Teleport to world', placeholder: 'Pick a world…', options: () => WORLDS.map((w, i) => [i * WS, `${i + 1}. ${w.name} (stage ${i * WS + 1})`]).concat([[N, `🏁 Finish (stage ${N + 1})`]]), on: v => v !== '' && teleport(+v) },
        { t: 'button', label: '🔢 Go to stage…', run: () => { const v = prompt(`Stage number (1–${N + 1}):`, String(stageAt() + 1)); if (v && +v > 0) teleport(+v - 1); } },
        { t: 'button', label: '⏭ Next stage', run: () => teleport(stageAt() + 1) },
        { t: 'button', label: '⏮ Previous stage', run: () => teleport(stageAt() - 1) },
        { t: 'button', label: '⏩ Next world', run: () => teleport((wIndex(stageAt()) + 1) * WS) },
        { t: 'button', label: '💀 Respawn', run: () => W && W.die() },
      ]);
      S.add('🎁 Unlocks', [
        { t: 'button', label: '🔓 Unlock every world', run: () => { SV.best = N; store.set(SV); renderWorlds(); S.toast(`All ${WORLDS.length} worlds unlocked`); } },
        { t: 'button', label: '🪙 +100 coins', run: () => { SV.coins += 100; store.set(SV); S.toast(`🪙 ${SV.coins}`); } },
        { t: 'button', label: '🪙 +1000 coins', run: () => { SV.coins += 1000; store.set(SV); S.toast(`🪙 ${SV.coins}`); } },
        { t: 'button', label: '✨ All trails', run: () => { SV.trails = TRAILS.map(t => t[0]); store.set(SV); S.toast('Every trail unlocked'); } },
      ]);
      S.add('🌐 Online room', [
        { t: 'button', label: '📍 Bring everyone to me', run: () => { if (!F) throw new Error('Join an online room first'); F.shout({ mod: 'tp', x: W.P.x, y: W.P.y, z: W.P.z }); S.toast('Everyone is coming to you'); } },
        { t: 'button', label: '🚩 Move everyone to my stage', run: () => { if (!F) throw new Error('Join an online room first'); F.shout({ mod: 'stage', s: stageAt() }); S.toast(`Everyone → stage ${stageAt() + 1}`); } },
        { t: 'select', label: 'Go to player', placeholder: 'Pick a player…', options: () => F ? F.list().map(o => [o.id, o.name]) : [], on: v => { const o = F && F.list().find(x => String(x.id) === String(v)); if (!o) throw new Error('Not in the room'); W.place(o.x, o.y + 0.05, o.z); } },
        { t: 'button', label: '📢 Message everyone', run: () => { if (!F) throw new Error('Join an online room first'); const t = prompt('Big message for everyone in the room:'); if (t) { F.shout({ mod: 'say', text: t.slice(0, 60) }); flash('👑 ' + t.slice(0, 60), 'you'); } } },
        { t: 'toggle', id: 'roomFreeze', label: 'Freeze everyone else', keep: false, on: v => { if (!F) throw new Error('Join an online room first'); F.shout({ mod: 'freeze', on: !!v }); } },
      ]);
    });

    if (window.SJLook) SJLook.get();
    renderWorlds();
    document.addEventListener('visibilitychange', () => { if (document.hidden && running) last = performance.now(); });
    requestAnimationFrame(frame);
    if (G3.fullscreenButton) { G3.fullscreenButton(); G3.viewButton && G3.viewButton(); }
    // test hooks (SanjivramOS automated checks)
    const hooks = { render: () => render(), get camC() { return camC; }, get W() { return W; }, get run() { return run; }, get SV() { return SV; }, get loaded() { return [...loaded].sort((a, b) => a - b); }, N, STG, CPB, cfg, startAt, teleport, loadAround,
      step: (n, dt = 1 / 60, inp = {}) => { for (let i = 0; i < n; i++) step(dt, Object.assign({ mx: 0, mz: 0, run: false, jump: false, jumpHeld: false, lookX: 0, lookY: 0, wheel: 0 }, inp)); return { x: W.P.x, y: W.P.y, z: W.P.z, stage: stageAt(), dead: W.P.dead }; } };
    window.__obby = hooks;
    return hooks;
  }
  window.ObbyGame = { start, TRAILS };
})();
