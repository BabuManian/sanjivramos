/* ================= riding together (SanjivramOS rooms) ================= */
const MP = {
  F: null, on: false, gear: new Map(), board: new Map(), jam: null, chat: [], chatOpen: false, lastGear: 0, lastTrick: 0, sm: new Map(),
  isHost() { return !!(MP.F && MP.F.isHost); },
  async join() {
    if (MP.on) { backTo = 'title'; showScreen('map'); return; }
    if (!window.SJFriends || !(await SJFriends.available())) { toast('Riding together needs SanjivramOS — open Sanji Slopes from the SanjivramOS desktop.', 4200); return; }
    try { MP.F = await SJFriends.join({ game: 'slopes', gameName: 'Sanji Slopes', max: 16, min: 1 }); } catch { return; }
    MP.on = true; SV.stats.mp = (SV.stats.mp || 0) + 1; save();
    const F = MP.F;
    F.on('shout', (d, from, who) => MP.onShout(d, from, who || {}));
    F.on('join', o => { feed(`👋 ${o.name} joined`); if (MP.isHost() && PK && state !== 'menu') setTimeout(() => MP.shoutPark(parkId), 400); MP.gearChanged(); });
    F.on('left', uid => { MP.board.delete(uid); MP.gear.delete(uid); });
    $('chat').classList.remove('hidden');
    if (MP.isHost()) { toast('You host this room — pick the park.'); backTo = 'title'; showScreen('map'); }
    else { toast('Joined! Waiting for the host to pick a park…', 4000); MP.say({ sl: 'need' }); }
  },
  say(d) { if (MP.F) try { MP.F.shout(d); } catch {} },
  shoutPark(id) { MP.say({ sl: 'park', id }); },
  parkChanged() { MP.gearChanged(); },
  gearChanged() { if (MP.on) MP.say({ sl: 'gear', g: SV.gear }); },
  trick(name, pts) { if (!MP.on) return; const now = performance.now(); if (now - MP.lastTrick < 300) return; MP.lastTrick = now; MP.say({ sl: 'trick', n: name, p: Math.round(pts) }); },
  runEnd(total) {
    if (!MP.on) return;
    MP.say({ sl: 'run', s: total, pk: parkId });
    MP.noteRun(MP.F.me.id, total);
  },
  noteRun(uid, s) {
    const b = MP.board.get(uid) || { best: 0, last: 0, jam: 0, runs: 0 }; b.last = s; b.best = Math.max(b.best, s); b.runs++;
    if (MP.jam && performance.now() < MP.jam.end + 3000 && (MP.jam.mode === 'jam' || b.runs - (b.jamStartRuns || 0) <= 1)) b.jam = Math.max(b.jam || 0, s);
    MP.board.set(uid, b);
  },
  nameOf(uid) { if (MP.F && uid === MP.F.me.id) return 'You'; const p = (MP.F && MP.F.players ? MP.F.players() : []).find(m => m.id === uid); return p ? (p.display || p.username || 'Rider') : (MP.F && MP.F.list().find(o => o.id === uid) || {}).name || 'Rider'; },
  onShout(d, from, who) {
    if (!d || !d.sl) return;
    const name = who.display || MP.nameOf(from);
    if (d.sl === 'park') { if (!MP.isHost() && PARK[d.id] && (state === 'menu' || parkId !== d.id || !PK)) { toast(`${name} picked ${PARK[d.id].name}`); startSession(d.id); } }
    else if (d.sl === 'need') { if (MP.isHost() && PK && state !== 'menu') MP.shoutPark(parkId); MP.gearChanged(); }
    else if (d.sl === 'gear') { if (d.g && typeof d.g === 'object') MP.gear.set(from, d.g); }
    else if (d.sl === 'trick') feed(`${name}: ${String(d.n).slice(0, 60)}${d.p ? ' +' + fmt(d.p) : ''}`);
    else if (d.sl === 'run') { MP.noteRun(from, +d.s || 0); feed(`🏁 ${name} finished: ${fmt(d.s)}`); }
    else if (d.sl === 'chat') MP.addChat(name, d.t);
    else if (d.sl === 'jam') MP.beginJam(d.mode, d.left);
    else if (d.sl === 'jamEnd') MP.endJam(d.board);
  },
  startJam(mode) { if (!MP.isHost()) return; const left = mode === 'duel' ? 240 : 180; MP.say({ sl: 'jam', mode, left }); MP.beginJam(mode, left); },
  beginJam(mode, left) {
    MP.jam = { mode, end: performance.now() + left * 1000, host: MP.isHost() };
    for (const [, b] of MP.board) { b.jam = 0; b.jamStartRuns = b.runs; }
    toast(mode === 'duel' ? '⚔️ Duel! One run each — your first finish counts.' : '🏁 Jam on! Best run in 3 minutes wins.', 4000);
    if (state === 'ride' || state === 'finish' || state === 'lift') { showScreen(null); dropIn(); }
    $('hJam').classList.remove('hidden');
  },
  ranking() {
    const ids = new Set([...MP.board.keys(), MP.F.me.id, ...MP.F.list().map(o => o.id)]);
    return [...ids].map(id => ({ id, name: MP.nameOf(id), s: (MP.board.get(id) || {}).jam || 0 })).sort((a, b) => b.s - a.s);
  },
  endJam(board) {
    if (!MP.jam) return; const mode = MP.jam.mode; MP.jam = null; $('hJam').classList.add('hidden');
    const list = board || MP.ranking();
    if (list[0] && list[0].id === MP.F.me.id && list[0].s > 0) { SV.stats.jams = (SV.stats.jams || 0) + 1; save(); trophy('jam'); }
    const medal = ['🥇', '🥈', '🥉'];
    toast(`${mode === 'duel' ? 'Duel' : 'Jam'} over: ` + list.slice(0, 3).map((r, i) => `${medal[i]} ${r.id === MP.F.me.id ? 'You' : r.name} ${fmt(r.s)}`).join('  '), 7000);
    for (const r of list.slice(0, 3)) feed(`${medal[list.indexOf(r)]} ${r.id === MP.F.me.id ? 'You' : r.name} — ${fmt(r.s)}`);
  },
  hud() {
    if (!MP.jam) return; const left = Math.max(0, (MP.jam.end - performance.now()) / 1000);
    const top = MP.ranking()[0];
    $('hJam').textContent = `${MP.jam.mode === 'duel' ? '⚔️ DUEL' : '🏁 JAM'} ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}${top && top.s ? ` · lead: ${top.id === MP.F.me.id ? 'You' : top.name} ${fmt(top.s)}` : ''}`;
    if (left <= 0 && MP.isHost()) { const b = MP.ranking(); MP.say({ sl: 'jamEnd', board: b }); MP.endJam(b); }
  },
  addChat(name, t) {
    const box = $('chat'), d = document.createElement('div'); d.className = 'ln'; d.innerHTML = `<b>${esc(name)}</b> ${esc(String(t).slice(0, 200))}`;
    box.insertBefore(d, $('chatIn') || null); while (box.querySelectorAll('.ln').length > 6) box.querySelector('.ln').remove(); setTimeout(() => d.remove(), 14000);
  },
  openChat() {
    if (MP.chatOpen) return; MP.chatOpen = true;
    const inp = document.createElement('input'); inp.id = 'chatIn'; inp.maxLength = 200; inp.placeholder = 'Say something… (Enter sends, Esc closes)'; $('chat').appendChild(inp); inp.focus();
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { const t = inp.value.trim(); if (t) { MP.say({ sl: 'chat', t }); MP.addChat('You', t); } MP.closeChat(); } else if (e.key === 'Escape') MP.closeChat(); });
  },
  closeChat() { MP.chatOpen = false; const i = $('chatIn'); if (i) i.remove(); canvas.focus && canvas.focus(); },
  showPlayers(on) {
    const el = $('plist'); el.classList.toggle('hidden', !on); if (!on) return;
    const me = MP.F.me.id, rows = [{ id: me, name: 'You', pk: parkId }, ...MP.F.list().map(o => ({ id: o.id, name: o.name, pk: o.t.pk }))];
    el.innerHTML = `<b style="display:block;margin-bottom:6px">Riders on the mountain (${rows.length})</b>` + rows.map(r => { const b = MP.board.get(r.id) || {}; return `<div class="p"><span>${esc(r.name)}${r.id === me ? '' : ''}</span><span style="opacity:.7">${esc((PARK[r.pk] || {}).name || '—')}</span><b>${b.best ? fmt(b.best) : '—'}${MP.jam ? ` · jam ${fmt(b.jam || 0)}` : ''}</b></div>`; }).join('');
  },
  keys() {
    if (!MP.on || MP.chatOpen) return;
    if (I.hit('KeyT') && state !== 'menu') { setTimeout(() => MP.openChat(), 0); I.keys.KeyT = false; }
    const tab = !!I.keys.Tab; if (tab !== MP.tabOn) { MP.tabOn = tab; MP.showPlayers(tab); }
  },
  frame(dt) {
    if (!MP.on || !MP.F) return;
    const F = MP.F; F.update(dt);
    if (PK && (state === 'ride' || state === 'finish' || state === 'lift')) {
      const q = RD.q, st = { x: RD.p[0], y: RD.p[1], z: RD.p[2], yaw: RD.hd, gy: PK.h(RD.p[0], RD.p[2]), spd: 0, qa: q[0], qb: q[1], qc: q[2], qd: q[3], c: RD.crouch, g: RD.grab ? GRAB_LIST.indexOf(RD.grab) : -1, pk: parkId, lift: state === 'lift' ? 1 : 0 };
      F.send(st);
      const now = performance.now(); if (now - MP.lastGear > 15000) { MP.lastGear = now; MP.gearChanged(); }
    }
  },
  draw() {
    if (!MP.on || !MP.F || !R || !PK) return;
    for (const o of MP.F.list()) {
      const t = o.t; if (t.pk !== parkId || t.lift || t.qa == null) continue;
      const tq = Q.norm([t.qa, t.qb, t.qc, t.qd]); let sq = MP.sm.get(o.id) || tq; sq = Q.slerp(sq, tq, 0.35); MP.sm.set(o.id, sq);
      const p = [o.x, o.y, o.z], g = PK.h(p[0], p[2]);
      R.shadow(p[0], g, p[2], 0.7, 0.3);
      drawRider({ p, q: sq, crouch: t.c || 0, grab: t.g >= 0 ? GRAB_LIST[t.g] : null, gear: Object.assign({}, DEF.gear, MP.gear.get(o.id) || {}) });
    }
    if (SV.set.tags) MP.F.tags(R, $('tags'), o => o.t.pk === parkId && !o.t.lift); else $('tags').innerHTML = '';
  },
  leave() { try { MP.F.leave(); } catch {} MP.on = false; MP.F = null; MP.jam = null; $('chat').classList.add('hidden'); $('tags').innerHTML = ''; $('hJam').classList.add('hidden'); toast('You left the room.'); },
};
window.SLOPES_MP = MP;


/* ================= owner mod menu (sj-gamekit/modmenu.js) ================= */
(window.SJModQ = window.SJModQ || []).push(S => {
  const set = (k, v) => { SLMOD[k] = v; };
  S.add('⛷️ Riding', [
    { t: 'toggle', id: 'perfect', label: 'Never crash (every landing clean)', on: v => set('perfect', !!v) },
    { t: 'toggle', id: 'lives', label: 'Infinite lives (Ultimate / Unlimited)', on: v => set('lives', !!v) },
    { t: 'slider', id: 'airG', label: 'Air gravity', min: 0.15, max: 1.5, step: 0.05, value: 1, fmt: v => v < 0.4 ? v.toFixed(2) + ' 🌙' : v.toFixed(2) + '×', on: v => set('airG', v) },
    { t: 'slider', id: 'pop', label: 'Pop power', min: 1, max: 6, step: 0.1, value: 1, fmt: v => v.toFixed(1) + '×', on: v => set('pop', v) },
    { t: 'slider', id: 'spin', label: 'Spin & flip speed', min: 0.5, max: 4, step: 0.1, value: 1, fmt: v => v.toFixed(1) + '×', on: v => set('spin', v) },
    { t: 'slider', id: 'slope', label: 'Downhill speed', min: 0.5, max: 3, step: 0.1, value: 1, fmt: v => v.toFixed(1) + '×', on: v => set('slope', v) },
    { t: 'slider', id: 'score', label: 'Score multiplier', min: 1, max: 20, step: 1, value: 1, fmt: v => v + '×', on: v => set('score', v) },
  ]);
  S.add('🏔️ Run', [
    { t: 'select', label: 'Go to park', placeholder: 'Pick a park…', options: () => PARKS.map(p => [p.id, p.name]), on: v => v && startSession(v) },
    { t: 'button', label: '🏁 Jump to the finish', run: () => { if (state !== 'ride' || !PK || PK.def.endless) throw new Error('Ride a park first'); const d = PK.L - 25; RD.p = [PK.cx(d), PK.h(PK.cx(d), -d) + 0.1, -d]; RD.v = [0, 0, -12]; RD.st = 'ground'; } },
    { t: 'button', label: '⏭ Skip the lift', run: () => { if (state === 'lift') dropIn(); } },
  ]);
  S.add('🎁 Unlocks', [
    { t: 'button', label: '❄ +5,000 flakes', run: () => { SV.flakes += 5000; save(); S.toast('❄ ' + fmt(SV.flakes)); } },
    { t: 'button', label: '🏔️ Max Summit Pass', run: () => { SV.xp = Math.max(SV.xp, 999999); save(); S.toast('Summit Pass tier 30'); } },
    { t: 'button', label: '🎽 Unlock every item', run: () => { for (const id of Object.keys(ITEM)) SV.owned[id] = 1; save(); S.toast('Every Locker item unlocked'); } },
  ]);
});
/* ================= boot ================= */
applyQuality();
loadPark('fresh');
showScreen('title');
I.bindButtons($('touch'));
canvas.tabIndex = 0;
addEventListener('keydown', e => { if (e.code === 'Tab' && MP.on) e.preventDefault(); });
addEventListener('pointerdown', () => audio(), { once: true });
addEventListener('keydown', () => audio(), { once: true });
requestAnimationFrame(loop);
/* test hooks (used by SanjivramOS's automated checks) */
window.__slopes = { RD, RUN, IN, TEST, get PK() { return PK; }, get state() { return state; }, loadPark, dropIn, startSession, physics, finishRun, scoreAir, buildPark, PARKS, get SV() { return SV; }, MP, update, CAM, sim(sec, fn, dt = 1 / 60) { for (let t = 0; t < sec; t += dt) { if (fn && fn(t) === false) break; if (TEST.input) Object.assign(IN, TEST.input); update(dt); } }, step(dt) { let acc = dt; while (acc > 1e-6) { const h = Math.min(SUB, acc); physics(h); acc -= h; } } };
})();
</script>
</body>
</html>
