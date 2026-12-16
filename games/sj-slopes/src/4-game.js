/* ================= game flow ================= */
let state = 'menu', paused = false, liftT = 0, finishT = 0, lastResult = null;
let REC = [], recAcc = 0, GHOST = null, REPLAY = null;
const TEST = { input: null };
function loadPark(id) {
  parkId = id; PK = buildPark(PARK[id]);
  buildMeshes(); FLAKES.length = 0; PARTS.length = 0;
  PK.start[1] = PK.h(PK.start[0], PK.start[2]);
  try { GHOST = SV.set.ghost ? JSON.parse(localStorage.getItem('sjslopes.ghost.' + id) || 'null') : null; } catch { GHOST = null; }
}
function resetRun() { const big = PK && (PK.def.ultimate || PK.def.endless); RUN.lives = big ? 3 : 0; RUN.mult = PK && PK.def.ultimate ? 1.25 : 1; RUN.far = 0; RUN.lastSt = 'ground'; RUN.out = false; RUN.t = 0; RUN.total = 0; RUN.tricks = []; RUN.line = null; RUN.recent = []; RUN.bestLine = 0; RUN.done = false; REC = []; recAcc = 0; }
function startSession(id) {
  showScreen(null); toast('Loading ' + PARK[id].name + '…');
  setTimeout(() => { loadPark(id); startLift(); if (window.SLOPES_MP) SLOPES_MP.parkChanged(); }, 30);
}
function startLift() { state = 'lift'; liftT = 0; RD.st = 'lift'; $('hud').classList.remove('hidden'); $('hLift').classList.remove('hidden'); $('hPark').textContent = PK.def.name.toUpperCase(); hudBest(); audio(); }
function dropIn() {
  if (PK && PK.def.endless && PK.L > 1300) loadPark(parkId);
  $('hLift').classList.add('hidden'); placeAtStart(); resetRun(); state = 'ride'; paused = false; finishT = 0;
  CAM.dir = [0, 0, -1]; CAM.eye = V.add(RD.p, [0, 3.2, 6.5]);
  hudTrickText(SV.tutorial < 2 ? 'Drop in! Hold SPACE before a kicker, spin with A / D' : 'Drop in!', ''); SV.tutorial++; save();
}
function finishRun() {
  if (state !== 'ride') return;
  const v = bankLine(); if (v) hudBank(v);
  state = 'finish'; finishT = 0; RUN.done = true;
  if (PK.def.endless) { RUN.far = Math.max(RUN.far, -RD.p[2]); const bonus = Math.round(RUN.far) * 5; RUN.total += bonus; RUN.tricks.push({ name: `Distance ${Math.round(RUN.far)} m`, pts: bonus }); SV.stats.farthest = Math.max(SV.stats.farthest || 0, Math.round(RUN.far)); if (RUN.far >= 3000) trophy('unlimited'); }
  const total = Math.round(RUN.total), prev = SV.best[parkId] || 0, isBest = total > prev;
  const xp = Math.round(total / 45 + RUN.tricks.filter(t => !t.lost).length * 35 + 80), flakes = Math.round(total / 450 + 15);
  const before = passInfo().tier;
  SV.xp += xp; SV.flakes += flakes; SV.runs++; SV.stats.parks[parkId] = (SV.stats.parks[parkId] || 0) + 1; SV.stats.bestLine = Math.max(SV.stats.bestLine, RUN.bestLine);
  if (isBest) { SV.best[parkId] = total; try { localStorage.setItem('sjslopes.ghost.' + parkId, JSON.stringify(REC)); } catch {} }
  SV.bestLine[parkId] = Math.max(SV.bestLine[parkId] || 0, RUN.bestLine);
  const after = passInfo().tier, unlocked = [];
  for (let t = before + 1; t <= after; t++) { const r = tierReward(t); if (r.flakes) { SV.flakes += r.flakes; unlocked.push(`Tier ${t}: ${r.flakes} ❄`); } else if (r.grab) unlocked.push(`Tier ${t}: ${r.grab} grab`); else unlocked.push(`Tier ${t}: ${r.name} (${r.cat})`); }
  const chal = checkChallenges();
  if (RUN.bestLine >= 25000) trophy('line'); if (PARKS.every(p => SV.stats.parks[p.id])) trophy('parks'); if (after >= 10) trophy('tier10');
  if (window.SJG && SJG.score) try { SJG.score(total, parkId); } catch {}
  save();
  lastResult = { total, prev, isBest, xp, flakes, unlocked, chal, tricks: RUN.tricks.slice(), t: RUN.t, line: RUN.bestLine, rec: REC.slice(), out: RUN.out && !PK.def.endless ? PK.secAt(-RD.p[2]).name : null, far: PK.def.endless ? Math.round(RUN.far) : 0 };
  if (PK.def.ultimate && !RUN.out) { trophy('ultimate'); SV.stats.ultimateDone = 1; }
  if (window.SLOPES_MP) SLOPES_MP.runEnd(total);
}
const CHAL = [
  { id: 'c1', name: 'Land 10 tricks', ok: () => SV.stats.landed >= 10, xp: 300 }, { id: 'c2', name: 'Land a 720', ok: () => SV.stats.maxSpin >= 720, xp: 400 },
  { id: 'c3', name: 'Land a flip', ok: () => SV.stats.maxFlips >= 1, xp: 400 }, { id: 'c4', name: 'Slide 50 m of rails and boxes', ok: () => SV.stats.railM >= 50, xp: 400 },
  { id: 'c5', name: 'Bank a 15,000 line', ok: () => SV.stats.bestLine >= 15000, xp: 500 }, { id: 'c6', name: 'Score 30,000 in one run', ok: () => Object.values(SV.best).some(v => v >= 30000), xp: 600 },
  { id: 'c7', name: 'Finish a run in every park', ok: () => PARKS.every(p => SV.stats.parks[p.id]), xp: 800 }, { id: 'c8', name: 'Land a 1080', ok: () => SV.stats.maxSpin >= 1080, xp: 700 },
  { id: 'c9', name: 'Land a double flip or roll', ok: () => SV.stats.maxFlips >= 2, xp: 800 }, { id: 'c10', name: 'Ride with friends', ok: () => (SV.stats.mp || 0) >= 1, xp: 300 },
  { id: 'c11', name: 'Win a jam', ok: () => SV.stats.jams >= 1, xp: 800 }, { id: 'c12', name: 'Score 80,000 in one run', ok: () => Object.values(SV.best).some(v => v >= 80000), xp: 1200 },
  { id: 'c13', name: 'Finish The Ultimate', ok: () => !!SV.stats.ultimateDone, xp: 1500 },
  { id: 'c14', name: 'Ride 2,000 m in Unlimited', ok: () => (SV.stats.farthest || 0) >= 2000, xp: 1200 },
];
function checkChallenges() { const got = []; for (const c of CHAL) if (!SV.chal[c.id] && c.ok()) { SV.chal[c.id] = 1; SV.xp += c.xp; got.push(c); } if (got.length) save(); return got; }

/* ================= HUD ================= */
let trickT = 0, bankT = 0, landT = 0, hudAcc = 0;
function hudTrickText(t, line) { $('hTrick').textContent = t; trickT = 2.6; if (line != null) $('hLine').textContent = line; }
function hudTrick(name, pts, res) {
  const l = RUN.line, mult = l ? (1 + LINE_STEP * (l.items.length - 1)) : 1;
  hudTrickText(`${name}  +${fmt(pts)}`, l && l.items.length > 1 ? `LINE ×${mult.toFixed(1)} · ${fmt(lineValue(l))}` : '');
  if (res === 'clean' || res === 'sketchy') hudLand(res);
  sfx.trick();
}
function hudLand(res) { const el = $('hLand'); el.textContent = { clean: 'CLEAN', sketchy: 'SKETCHY', crash: 'CRASH' }[res] || ''; el.className = 'h-land ' + (res === 'clean' ? 'ok' : res === 'crash' ? 'bad' : 'meh'); landT = 1.6; }
function hudBank(v) { $('hLine').textContent = `LINE BANKED +${fmt(v)}`; bankT = 2.2; sfx.bank(); }
function hudBest() { const b = SV.best[parkId]; $('hBest').textContent = b ? 'BEST ' + fmt(b) : ''; }
function hudFrame(dt) {
  if (trickT > 0 && (trickT -= dt) <= 0) $('hTrick').textContent = '';
  if (landT > 0 && (landT -= dt) <= 0) $('hLand').textContent = '';
  if (bankT > 0 && (bankT -= dt) <= 0) $('hLine').textContent = '';
  if ((hudAcc += dt) < 0.08) return; hudAcc = 0;
  if (PK && PK.def.endless && (state === 'ride' || state === 'finish')) $('hPark').textContent = `UNLIMITED · ${fmt(Math.round(Math.max(0, -RD.p[2])))} m · ${PK.secAt(-RD.p[2]).name.toUpperCase()}  ${'❤️'.repeat(Math.max(0, RUN.lives))}`;
  else if (PK && PK.def.ultimate && (state === 'ride' || state === 'finish')) $('hPark').textContent = `THE ULTIMATE · ${PK.secAt(-RD.p[2]).name.toUpperCase()}  ${'❤️'.repeat(Math.max(0, RUN.lives))}`;
  const l = RUN.line; if (l && l.items.length && bankT <= 0) $('hLine').textContent = `LINE ×${(1 + LINE_STEP * (l.items.length - 1)).toFixed(1)} · ${fmt(lineValue(l))}`;
  else if (!l && bankT <= 0 && trickT <= 0) $('hLine').textContent = '';
  $('hTotal').firstChild.nodeValue = fmt(RUN.total);
  $('hSpd').textContent = Math.round(V.len(RD.v) * 3.6);
  const t = RUN.t; $('hTime').textContent = `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  $('hPop').style.width = (RD.load * 100) + '%';
  if (window.SLOPES_MP) SLOPES_MP.hud();
}
function toast(t, ms = 2600) { const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), ms); }
function feed(t) { const el = $('hFeed'), d = document.createElement('div'); d.textContent = t; el.prepend(d); while (el.children.length > 5) el.lastChild.remove(); setTimeout(() => d.remove(), 7000); }

/* ================= screens ================= */
const SCREENS = ['title', 'map', 'results', 'pause', 'locker', 'passScr', 'calScr', 'setScr', 'howScr', 'recScr'];
let backTo = 'title';
function showScreen(id) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  if (id === 'title') renderProfile(); if (id === 'map') renderMap(); if (id === 'locker') renderLocker(); if (id === 'passScr') renderPass(); if (id === 'calScr') renderCal(); if (id === 'setScr') renderSettings(); if (id === 'howScr') renderHow(); if (id === 'recScr') renderRecords();
  $('touch').classList.toggle('hidden', !(I.touch && !id && (state === 'ride' || state === 'lift')));
}
function renderProfile() {
  const pi = passInfo();
  $('prof').innerHTML = `<span class="chip">🏔️ Summit Pass tier ${pi.tier}/30</span><span class="chip">❄ ${fmt(SV.flakes)} flakes</span><span class="chip">🎿 ${fmt(SV.runs)} runs</span>${(() => { const c = calToday(); return c && !c.claimed ? '<span class="chip" style="border-color:#fbbf24">🎁 A gift is waiting</span>' : ''; })()}`;
}
let mapMode = 'solo';
function renderMap() {
  const mp = window.SLOPES_MP && SLOPES_MP.on;
  $('mapSub').textContent = mp ? (SLOPES_MP.isHost() ? 'You host this room: everyone rides the park you pick.' : 'The host picks the park. You can look around meanwhile.') : 'Take the gondola up and drop in.';
  $('parks').innerHTML = PARKS.map(p => {
    const pk = p, kick = { fresh: 4, steel: 3, thunder: 3, moon: 1, wilds: 2, ultimate: 13, unlimited: 0 }[p.id], rails = { fresh: 4, steel: 8, thunder: 0, moon: 0, wilds: 0, ultimate: 12, unlimited: 0 }[p.id];
    return `<button class="park" data-park="${p.id}" style="background:linear-gradient(160deg,${pk.col[0]},${pk.col[1]})${p.ultimate ? ';grid-column:1/-1;min-height:150px;box-shadow:0 0 0 2px #fde68a,0 0 34px rgba(251,191,36,.35)' : p.endless ? ';grid-column:1/-1;min-height:150px;box-shadow:0 0 0 2px #67e8f9,0 0 34px rgba(34,211,238,.35)' : ''}"><span class="diff" style="color:${p.dc}">${p.diff}</span><b>${esc(p.name)}</b><span class="v">${esc(p.vibe)}</span>
      <span class="st">${kick ? `<span>${kick} kicker${kick > 1 ? 's' : ''}</span>` : ''}${rails ? `<span>${rails} rails & boxes</span>` : ''}${p.id === 'moon' ? '<span>superpipe</span><span>night</span>' : ''}${p.id === 'wilds' ? '<span>cliff drops</span><span>trees</span><span>powder</span>' : ''}${p.ultimate ? '<span>superpipe</span><span>3 lives</span><span>×1.25</span>' : ''}${p.endless ? '<span>never ends</span><span>random features</span><span>3 lives</span><span>+5 / metre</span>' : ''}</span>
      <span class="best">${SV.best[p.id] ? '🏆 Best ' + fmt(SV.best[p.id]) : 'No run yet'}${p.endless && SV.stats.farthest ? ' · farthest ' + fmt(SV.stats.farthest) + ' m' : ''}</span></button>`;
  }).join('');
}
function renderResults() {
  const r = lastResult; if (!r) return;
  const pi = passInfo(), tr = r.tricks.filter(t => !t.lost), lost = r.tricks.filter(t => t.lost);
  $('resCard').innerHTML = `<div class="res-top"><div><div class="sub" style="margin:0">${esc(PK.def.name)}${r.far ? ' · ' + fmt(r.far) + ' m' : ''}${r.out ? ' · out of lives in ' + esc(r.out) : PK.def.ultimate ? ' · all five parks!' : ''} · ${Math.floor(r.t / 60)}:${(r.t % 60).toFixed(1).padStart(4, '0')}</div><div class="res-total">${fmt(r.total)}</div></div>
      <div>${r.isBest ? '<div class="res-new">★ NEW PERSONAL BEST</div>' : `<div class="sub" style="margin:0">Best ${fmt(Math.max(r.prev, r.total))}</div>`}<div class="sub" style="margin:0">Best line ${fmt(r.line)} · ${tr.length} trick${tr.length === 1 ? '' : 's'}${lost.length ? ` · ${lost.length} crash${lost.length > 1 ? 'es' : ''}` : ''}</div></div></div>
    <div class="tlist">${tr.length || lost.length ? r.tricks.map(t => `<div><span${t.lost ? ' class="x"' : ''}>${esc(t.name)}${t.rep ? ' <small style="opacity:.6">(repeat)</small>' : ''}</span><b${t.lost ? ' class="x"' : ''}>${t.lost ? fmt(t.pts) : '+' + fmt(t.pts)}</b></div>`).join('') : '<div><span>No tricks this run — hold SPACE before a kicker and spin with A/D!</span></div>'}</div>
    <div class="row" style="justify-content:space-between"><b>Summit Pass tier ${pi.tier}</b><span>+${fmt(r.xp)} XP · +${fmt(r.flakes)} ❄</span></div>
    <div class="xpbar"><i style="width:${pi.tier >= 30 ? 100 : Math.round(pi.rest / pi.need * 100)}%"></i></div>
    ${r.unlocked.length ? `<div class="sub">🎉 Unlocked: ${r.unlocked.map(esc).join(' · ')}</div>` : ''}${r.chal.length ? `<div class="sub">✅ Challenge done: ${r.chal.map(c => esc(c.name) + ' (+' + c.xp + ' XP)').join(' · ')}</div>` : ''}
    <div class="row"><button class="btn pri" data-go="again">🚡 Take the gondola</button><button class="btn" data-go="restart">⟲ Ride again from the top</button><button class="btn" data-go="replay">🎥 Watch replay</button><button class="btn" data-go="map">🗺️ Change park</button><button class="btn" data-go="title">Menu</button></div>`;
}
function renderPause() {
  const mp = window.SLOPES_MP && SLOPES_MP.on, host = mp && SLOPES_MP.isHost();
  $('pauseSub').textContent = mp ? 'The mountain keeps going for your friends.' : PK ? PK.def.name : '';
  $('pauseMenu').innerHTML = [['resume', '▶ Resume'], ...(PK && PK.def.endless && state === 'ride' ? [['bank', `🏁 End run here & bank it (${fmt(Math.round(Math.max(0, -RD.p[2])))} m)`]] : []), ['restart', '⟲ Restart run (R)'], ['map', '🗺️ Change park'], ...(host ? [['jam', '🏁 Start a 3-minute jam'], ['duel', '⚔️ Start a duel: one run each']] : []), ...(mp ? [['players', '👥 Riders (hold Tab)'], ['leave', '🚪 Leave the room']] : []), ['locker', '🎽 Locker'], ['settings', '⚙️ Settings'], ['howto', '📖 How to ride'], ['title', '🏠 Quit to menu']]
    .map(([g, t]) => `<button class="btn${g === 'resume' ? ' pri' : ''}" data-go="${g}">${t}</button>`).join('');
}
function togglePause(force) {
  if (state !== 'ride' && state !== 'lift' && state !== 'finish') return;
  paused = force == null ? !paused : force;
  if (paused) { renderPause(); showScreen('pause'); backTo = 'pause'; } else showScreen(null);
}
window.SLOPES_UI = { togglePause };
/* Locker */
let lkCat = 'jacket', PR = null;
const CATS = [['jacket', 'Jackets'], ['pants', 'Pants'], ['helmet', 'Helmets'], ['goggles', 'Goggles'], ['skis', 'Skis'], ['trail', 'Trails'], ['grabs', 'Grabs']];
function renderLocker() {
  $('lkFlakes').textContent = '❄ ' + fmt(SV.flakes);
  $('lkTabs').innerHTML = CATS.map(([c, n]) => `<button class="tab${c === lkCat ? ' on' : ''}" data-lk="${c}">${n}</button>`).join('');
  if (lkCat === 'grabs') {
    $('lkItems').innerHTML = [0, 1, 2].map(i => `<div class="it" style="grid-column:1/-1;flex-direction:row;justify-content:space-between"><span>${['Shift', 'Q', 'E'][i]} grab</span><select data-gslot="${i}" style="font:inherit;color:inherit;background:rgba(255,255,255,.08);border:1px solid var(--line);border-radius:10px;padding:6px">${Object.keys(GRABS).map(g => `<option value="${g}"${SV.gear['grab' + (i + 1)] === g ? ' selected' : ''}${grabOwned(g) ? '' : ' disabled'}>${g}${grabOwned(g) ? '' : ' — tier ' + GRAB_UNLOCK[g]}</option>`).join('')}</select></div>`).join('');
  } else {
    $('lkItems').innerHTML = ITEMS.filter(i => i.cat === lkCat).map(i => {
      const own = owns(i.id), on = SV.gear[lkCat] === i.id, bg = i.c.length > 1 ? `linear-gradient(135deg,${i.c.join(',')})` : i.c[0];
      const how = own ? (on ? 'Equipped' : 'Equip') : i.price ? `❄ ${i.price}` : i.pass ? `Pass tier ${i.pass}` : 'Snow Calendar';
      return `<button class="it${on ? ' on' : ''}${own ? '' : ' lock'}" data-item="${i.id}">${own ? '' : '<span class="lock-i">🔒</span>'}<span class="sw" style="background:${bg}"></span>${esc(i.name)}<span class="pr">${how}</span></button>`;
    }).join('');
  }
  if (!PR && window.GL3D) try { PR = GL3D.create($('prev'), { maxDpr: 2 }); } catch {}
}
function drawPreview(t) {
  if (!PR || $('locker').classList.contains('hidden')) return;
  const main = R; R = PR;
  try {
    R.begin({ eye: [0, 1.05, 3.1], yaw: 0, pitch: -0.08, fov: 0.75 }, { sky: '#0f1d33', amb: [0.75, 0.8, 0.9], sunCol: [0.85, 0.82, 0.78], sun: [0.6, 0.9, 0.7], fog: [40, 90], spec: 0.25 });
    R.shadow(0, 0, 0, 0.7, 0.45);
    drawRider({ p: [0, 0, 0], q: Q.axis([0, 1, 0], t * 0.5 + 0.6), crouch: 0.2, grab: lkCat === 'grabs' ? SV.gear.grab1 : null });
    R.end();
  } finally { R = main; }
}
/* Summit Pass */
function renderPass() {
  const pi = passInfo();
  $('passSub').textContent = `Tier ${pi.tier} of 30 · ${pi.tier >= 30 ? 'complete!' : fmt(pi.rest) + ' / ' + fmt(pi.need) + ' XP to the next tier'} · earn XP from runs and challenges.`;
  $('passBar').style.width = (pi.tier >= 30 ? 100 : pi.rest / pi.need * 100) + '%';
  $('passList').innerHTML = TIERS.map(t => { const r = tierReward(t), got = pi.tier >= t; const ic = r.flakes ? '❄' : r.grab ? '🤙' : { jacket: '🧥', pants: '👖', helmet: '⛑️', goggles: '🥽', skis: '🎿', trail: '✨' }[r.cat] || '🎁';
    return `<div class="tier${got ? ' got' : ''}${pi.tier + 1 === t ? ' now' : ''}"><b>${t}</b><span class="rw" style="${r.c ? `background:linear-gradient(135deg,${r.c.join(',')}${r.c.length < 2 ? ',' + r.c[0] : ''})` : ''}">${ic}</span>${esc(r.flakes ? r.flakes + ' flakes' : r.grab ? r.grab + ' grab' : r.name)}${got ? '<small>✓</small>' : ''}</div>`; }).join('');
  $('chal').innerHTML = CHAL.map(c => `<div><span>${SV.chal[c.id] ? '✅' : '⬜'} ${esc(c.name)}</span><b>${c.xp} XP</b></div>`).join('');
  setTimeout(() => { const el = $('passList').querySelector('.now') || $('passList').querySelector('.got:last-of-type'); if (el) el.scrollIntoView({ inline: 'center', block: 'nearest' }); }, 50);
}
/* Snow Calendar: December = 24 doors (one a day); other months = a 7-day streak */
const CAL_ITEMS = ITEMS.filter(i => i.cal);
const dayKey = d => d.toISOString().slice(0, 10);
function calToday() {
  const d = new Date();
  if (d.getMonth() === 11) { const y = 'dec' + d.getFullYear(), day = d.getDate(), got = (SV.cal[y] || []); return day <= 24 ? { claimed: got.includes(day) } : null; }
  return { claimed: (SV.cal.daily || {}).last === dayKey(d) };
}
function calReward(day) { const idx = [6, 10, 14, 18, 22, 24].indexOf(day); return idx >= 0 && CAL_ITEMS[idx] ? { item: CAL_ITEMS[idx] } : { flakes: 40 + day * 12 }; }
function renderCal() {
  const d = new Date();
  if (d.getMonth() === 11) {
    const y = 'dec' + d.getFullYear(), got = SV.cal[y] || [], today = d.getDate();
    $('calSub').textContent = 'One door a day until the 24th. Missed one? Open it any time this month.';
    $('calGrid').innerHTML = Array.from({ length: 24 }, (_, i) => i + 1).map(n => { const open = got.includes(n), r = calReward(n);
      return `<button class="door${open ? ' open' : ''}${n === today && !open ? ' today' : ''}${n > today ? ' later' : ''}" data-door="${n}" ${n > today ? 'disabled' : ''}>${open ? (r.item ? '🎁' : '❄') : n}${open ? `<small>${r.item ? esc(r.item.name) : r.flakes + ' ❄'}</small>` : ''}</button>`; }).join('');
  } else {
    const st = SV.cal.daily || { last: '', streak: 0 }, claimedToday = st.last === dayKey(d);
    $('calSub').textContent = `Come back every day: day 7 of a streak gives a rare item. Streak: ${st.streak || 0}.`;
    $('calGrid').innerHTML = Array.from({ length: 7 }, (_, i) => i + 1).map(n => { const done = n <= (st.streak || 0) % 7 || (claimedToday && n === ((st.streak - 1) % 7) + 1);
      return `<button class="door${done ? ' open' : ''}${!claimedToday && n === ((st.streak || 0) % 7) + 1 ? ' today' : ''}" data-door="d${n}">${done ? '❄' : n}<small>${n === 7 ? 'rare item' : (30 + n * 15) + ' ❄'}</small></button>`; }).join('');
  }
}
function openDoor(v) {
  const d = new Date();
  if (String(v).startsWith('d')) {
    const st = SV.cal.daily || { last: '', streak: 0 }; if (st.last === dayKey(d)) return toast('Already opened today — come back tomorrow!');
    const y = new Date(d); y.setDate(d.getDate() - 1); st.streak = st.last === dayKey(y) ? (st.streak || 0) + 1 : 1; st.last = dayKey(d); SV.cal.daily = st;
    const n = ((st.streak - 1) % 7) + 1; if (n === 7) { const it = CAL_ITEMS.find(i => !SV.owned[i.id]); if (it) { SV.owned[it.id] = 1; toast('🎁 ' + it.name + ' is in your Locker!'); } else { SV.flakes += 300; toast('🎁 +300 flakes'); } } else { SV.flakes += 30 + n * 15; toast(`❄ +${30 + n * 15} flakes`); }
  } else {
    const n = +v, y = 'dec' + d.getFullYear(), got = SV.cal[y] || (SV.cal[y] = []); if (got.includes(n) || n > d.getDate()) return;
    got.push(n); const r = calReward(n); if (r.item) { SV.owned[r.item.id] = 1; toast('🎁 ' + r.item.name + ' is in your Locker!'); } else { SV.flakes += r.flakes; toast(`❄ +${r.flakes} flakes`); }
  }
  save(); renderCal();
}
/* Settings / how-to / records */
function renderSettings() {
  const s = SV.set, rng = (k, a, b, st) => `<input type="range" min="${a}" max="${b}" step="${st}" value="${s[k]}" data-set="${k}">`, chk = k => `<input type="checkbox" data-set="${k}"${s[k] ? ' checked' : ''}>`;
  $('setList').innerHTML = `<span>Graphics</span><select data-set="q">${[['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low (fast)']].map(([v, n]) => `<option value="${v}"${s.q === v ? ' selected' : ''}>${n}</option>`).join('')}</select>
    <span>Music</span>${rng('music', 0, 1, 0.05)}<span>Sound effects</span>${rng('sfx', 0, 1, 0.05)}<span>Camera distance</span>${rng('cam', 0.7, 1.6, 0.05)}
    <span>Show your best-run ghost</span>${chk('ghost')}<span>Name tags over friends</span>${chk('tags')}<span>Camera shake</span>${chk('shake')}<span>Landing assist (straightens you out near the snow)</span>${chk('assist')}
    <span>Your progress</span><button class="btn sm" data-go="wipe" style="background:rgba(248,113,113,.2)">Reset everything</button>`;
}
function applyQuality() { if (!R) return; const q = SV.set.q; R.scale = q === 'low' ? 0.55 : q === 'medium' ? 0.75 : q === 'high' ? 1 : (matchMedia('(pointer:coarse)').matches ? 0.7 : 0.9); R.quality = q === 'low' ? 'low' : 'high'; }
function renderHow() {
  $('howBody').innerHTML = `<p class="sub">Ride the park top to bottom. Hit kickers and rails, spin and flip, grab, and land clean. Tricks in a row make a <b>line</b>, which pays more the longer it gets. Ride on the snow for two seconds to bank it; crash and the line is gone.</p>
  <h3>Controls</h3><div class="keys"><kbd>A</kbd><kbd>D</kbd><span>Carve on the snow · spin left / right in the air</span>
  <kbd>W</kbd><span>Tuck for speed · frontflip in the air</span><kbd>S</kbd><span>Brake · backflip in the air</span><kbd>←</kbd><kbd>→</kbd><span>Roll in the air: with a spin it makes a cork</span>
  <kbd>Space</kbd><span>Hold to load, release to pop. Hold it into a kicker's lip for a bigger, faster-spinning jump</span><kbd>Shift</kbd><kbd>Q</kbd><kbd>E</kbd><span>Grabs (pick them in the Locker) — hold at least ¼ s</span>
  <kbd>↓</kbd><span>Chill: rotate at half speed</span><kbd>B</kbd><span>Butter: hold and turn with A/D on the snow</span><kbd>R</kbd><span>Restart from the top</span><kbd>F</kbd><span>Skip the gondola ride</span><kbd>Esc</kbd><span>Pause</span><kbd>T</kbd><span>Chat (with friends)</span><kbd>Tab</kbd><span>Riders in the room</span></div>
  <p class="sub" style="margin-top:8px">Gamepad: left stick carve/spin/flip · A pop · X/Y/B grabs · LB/RB roll · Start pause. Touch: left side of the screen is the stick; buttons for pop, grabs and rolls.</p>
  <h3>Points</h3><div class="keys"><span>Spins</span><span>180: 350 · 360: 1,000 · 540: 1,900 · 720: 3,200 · 1080: 6,800 · 1440: 12,000 — every extra half turn is worth more</span>
  <span>Flips & rolls</span><span>A flip adds 2,400, a double 6,200, a triple 11,000. Flips or rolls with a spin (corks, rodeos, mistys) pay +15%</span>
  <span>Grabs</span><span>Held ¼ s: ×1.2 · held 1 s: ×1.35 · each different grab in the same air: +10%</span>
  <span>Landing</span><span>Clean (skis straight, switch counts): +400 and +12% · sketchy: half · crash: the whole line is lost</span>
  <span>Lines</span><span>Each trick after the first adds ×0.3 to the line. Repeating a trick pays less (70%, 45%, 30%) — mix it up</span>
  <span>Rails</span><span>Points per metre: 50-50 140, slide 210 (turn with A/D on the rail), switch +20%, spin onto it +40% per 180</span></div>
  <h3>Big modes</h3><p class="sub"><b>The Ultimate</b>: all five parks in one descent, 3 lives, every line pays ×1.25. <b>Unlimited</b>: the mountain never ends — random features keep coming and the sky keeps changing; 3 lives, +5 points a metre, and you can end the run from the pause menu to bank it.</p>
  <h3>With friends</h3><p class="sub">“Ride together” opens a SanjivramOS room (up to 16 riders). The host picks the park and can start a 3-minute <b>jam</b> (best run counts) or a <b>duel</b> (one run each). Chat with T, see everyone with Tab.</p>`;
}
function renderRecords() {
  const st = SV.stats;
  $('recBody').innerHTML = `<div class="tlist">${PARKS.map(p => `<div><span>${esc(p.name)}</span><b>${SV.best[p.id] ? fmt(SV.best[p.id]) : '—'}${SV.bestLine[p.id] ? ` <small style="opacity:.7">· line ${fmt(SV.bestLine[p.id])}</small>` : ''}</b></div>`).join('')}</div>
  <div class="tlist"><div><span>Runs</span><b>${fmt(SV.runs)}</b></div><div><span>Tricks landed</span><b>${fmt(st.landed)}</b></div><div><span>Biggest spin</span><b>${st.maxSpin}°</b></div><div><span>Most flips / rolls in one air</span><b>${st.maxFlips}</b></div><div><span>Rail and box metres</span><b>${fmt(st.railM)} m</b></div><div><span>Best line ever</span><b>${fmt(st.bestLine)}</b></div><div><span>Crashes</span><b>${fmt(st.crashes)}</b></div><div><span>Jams won</span><b>${st.jams || 0}</b></div></div>`;
}

/* ================= clicks ================= */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-park],[data-lk],[data-item],[data-door],[data-rc]'); if (!b) return;
  audio();
  if (b.dataset.park) {
    const mp = window.SLOPES_MP && SLOPES_MP.on;
    if (mp && !SLOPES_MP.isHost()) return toast('The host picks the park.');
    startSession(b.dataset.park); if (mp) SLOPES_MP.shoutPark(b.dataset.park); return;
  }
  if (b.dataset.lk) { lkCat = b.dataset.lk; renderLocker(); return; }
  if (b.dataset.item) {
    const it = ITEM[b.dataset.item];
    if (owns(it.id)) { SV.gear[it.cat] = it.id; save(); renderLocker(); if (window.SLOPES_MP) SLOPES_MP.gearChanged(); return; }
    if (it.price) { if (SV.flakes < it.price) return toast(`You need ${fmt(it.price - SV.flakes)} more flakes.`); if (!confirm(`Buy ${it.name} for ${it.price} flakes?`)) return; SV.flakes -= it.price; SV.owned[it.id] = 1; SV.gear[it.cat] = it.id; save(); renderLocker(); toast('🎉 ' + it.name + ' is yours'); return; }
    return toast(it.pass ? `Reach Summit Pass tier ${it.pass} to unlock ${it.name}.` : `${it.name} hides behind a Snow Calendar door.`);
  }
  if (b.dataset.door) { openDoor(b.dataset.door); return; }
  if (b.dataset.rc) { replayCtl(b.dataset.rc); return; }
  const g = b.dataset.go;
  if (g === 'solo') { mapMode = 'solo'; backTo = 'title'; showScreen('map'); }
  else if (g === 'multi') { if (window.SLOPES_MP) SLOPES_MP.join(); }
  else if (g === 'back') showScreen(state === 'menu' || backTo === 'title' ? 'title' : backTo);
  else if (['locker', 'pass', 'cal', 'howto', 'settings', 'records'].includes(g)) { backTo = $('pause').classList.contains('hidden') ? (state === 'finish' ? 'results' : 'title') : 'pause'; showScreen({ locker: 'locker', pass: 'passScr', cal: 'calScr', howto: 'howScr', settings: 'setScr', records: 'recScr' }[g]); }
  else if (g === 'resume') togglePause(false);
  else if (g === 'bank') { togglePause(false); finishRun(); }
  else if (g === 'restart') { showScreen(null); paused = false; dropIn(); }
  else if (g === 'again') { showScreen(null); startLift(); }
  else if (g === 'map') { paused = false; backTo = state === 'menu' ? 'title' : 'pause'; showScreen('map'); }
  else if (g === 'replay') startReplay();
  else if (g === 'title') { paused = false; toMenu(); }
  else if (g === 'jam' || g === 'duel') { togglePause(false); SLOPES_MP.startJam(g); }
  else if (g === 'players') { togglePause(false); SLOPES_MP.showPlayers(true); setTimeout(() => SLOPES_MP.showPlayers(false), 5000); }
  else if (g === 'leave') { SLOPES_MP.leave(); toMenu(); }
  else if (g === 'wipe') { if (confirm('Reset all your Sanji Slopes progress, items and records?')) { SV = clone(DEF); save(); for (const p of PARKS) localStorage.removeItem('sjslopes.ghost.' + p.id); renderSettings(); toast('Fresh start!'); } }
});
document.addEventListener('change', e => {
  const s = e.target.closest('[data-set]'); if (s) { const k = s.dataset.set; SV.set[k] = s.type === 'checkbox' ? s.checked : s.type === 'range' ? +s.value : s.value; save(); if (k === 'q') applyQuality(); if (k === 'ghost' && PK) loadGhost(); return; }
  const g = e.target.closest('[data-gslot]'); if (g) { SV.gear['grab' + (+g.dataset.gslot + 1)] = g.value; save(); if (window.SLOPES_MP) SLOPES_MP.gearChanged(); }
});
document.addEventListener('input', e => { const s = e.target.closest('input[type=range][data-set]'); if (s) { SV.set[s.dataset.set] = +s.value; if (MUS) MUS.g.gain.value = SV.set.music * 0.5; } if (e.target.id === 'rpos' && REPLAY) REPLAY.t = +e.target.value / 1000 * REPLAY.dur; });
function loadGhost() { try { GHOST = SV.set.ghost ? JSON.parse(localStorage.getItem('sjslopes.ghost.' + parkId) || 'null') : null; } catch { GHOST = null; } }
function toMenu() { state = 'menu'; RD.st = 'lift'; $('hud').classList.add('hidden'); $('rbar').classList.add('hidden'); REPLAY = null; showScreen('title'); }

/* ================= replay + ghost ================= */
const GRAB_LIST = Object.keys(GRABS);
function recFrame(dt) {
  if ((recAcc += dt) < 1 / 15) return; recAcc = 0;
  const r2 = v => Math.round(v * 100) / 100;
  REC.push([r2(RD.p[0]), r2(RD.p[1]), r2(RD.p[2]), r2(RD.q[0]), r2(RD.q[1]), r2(RD.q[2]), r2(RD.q[3]), r2(RD.crouch), RD.grab ? GRAB_LIST.indexOf(RD.grab) : -1]);
  if (REC.length > 15 * 60 * 6) REC.shift();
}
function frameAt(rec, t) {
  if (!rec || !rec.length) return null;
  const f = clamp(t * 15, 0, rec.length - 1), i = Math.floor(f), u = f - i, a = rec[i], b = rec[Math.min(rec.length - 1, i + 1)];
  return { p: [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], q: Q.slerp([a[3], a[4], a[5], a[6]], [b[3], b[4], b[5], b[6]], u), crouch: lerp(a[7], b[7], u), grab: a[8] >= 0 ? GRAB_LIST[a[8]] : null, v: V.mul(V.sub([b[0], b[1], b[2]], [a[0], a[1], a[2]]), 15) };
}
function startReplay() {
  if (!lastResult || !lastResult.rec.length) return toast('Nothing to replay yet.');
  REPLAY = { rec: lastResult.rec, t: 0, dur: lastResult.rec.length / 15, cam: 'follow', speed: 1, orbit: 0 };
  state = 'replay'; showScreen(null); $('hud').classList.add('hidden'); $('rbar').classList.remove('hidden');
}
function replayCtl(c) {
  if (!REPLAY) return;
  if (c === 'exit') { REPLAY = null; $('rbar').classList.add('hidden'); state = 'finish'; renderResults(); showScreen('results'); return; }
  if (c === 'slow') { REPLAY.speed = REPLAY.speed === 1 ? 0.5 : REPLAY.speed === 0.5 ? 0.25 : 1; toast('Speed ' + REPLAY.speed + '×', 900); return; }
  REPLAY.cam = c;
}
function replayFrame(dt) {
  const R2 = REPLAY; R2.t = (R2.t + dt * R2.speed) % R2.dur; $('rpos').value = Math.round(R2.t / R2.dur * 1000);
  const f = frameAt(R2.rec, R2.t); if (!f) return;
  const o = { p: f.p, v: f.v, st: 'air', hd: hdOf(f.v) };
  if (R2.cam === 'follow') chaseCam(dt, o);
  else { R2.orbit += dt * 0.5; const off = R2.cam === 'orbit' ? [Math.sin(R2.orbit) * 7, 2.5, Math.cos(R2.orbit) * 7] : R2.cam === 'side' ? [9, 2, 0] : [0, 14, 12]; CAM.eye = V.add(CAM.eye, V.mul(V.sub(V.add(f.p, off), CAM.eye), 1 - Math.exp(-dt * 4))); CAM.look = V.add(f.p, [0, 1, 0]); }
  REPLAY.f = f;
}

/* ================= main loop ================= */
let last = performance.now(), menuT = 0;
function hotkeys() {
  if (document.activeElement && /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox') return;
  if (I.hit('Escape') || I.hit('KeyP') || I.hit('Btnmenu')) { if (state === 'replay') replayCtl('exit'); else if (!$('pause').classList.contains('hidden') || state === 'ride' || state === 'lift' || state === 'finish') { if (SCREENS.some(s => s !== 'pause' && s !== 'results' && !$(s).classList.contains('hidden'))) showScreen(paused ? 'pause' : state === 'finish' ? 'results' : null); else if (state !== 'finish') togglePause(); } }
  if (paused) return;
  if (state === 'lift' && (I.hit('KeyF') || I.hit('Tap') || I.hit('Btnpop') || I.hit('Space') || I.hit('Enter'))) dropIn();
  if (state === 'ride' && I.hit('KeyR')) dropIn();
  if (window.SLOPES_MP) SLOPES_MP.keys();
}
function update(dt) {
  if (state === 'menu') {
    menuT += dt * 0.08; const d = 70 + Math.sin(menuT * 0.7) * 40, c = PK.cx(d), tgt = [c, PK.h(c, -d), -d];
    CAM.eye = V.add(tgt, [Math.sin(menuT) * 46, 20 + Math.sin(menuT * 1.3) * 5, Math.cos(menuT) * 46]); CAM.look = V.add(tgt, [0, 2, 0]); CAM.fov = 1.05;
  } else if (state === 'lift') {
    if (!paused) liftT += dt / 9;
    const L = PK.lift, n = L.length - 1, f = clamp(1 - liftT, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, p = V.add(V.add(L[i], V.mul(V.sub(L[i + 1], L[i]), u)), [-1.9, -2.2, 0]);
    CAM.eye = p; const dd = -p[2] + 25; CAM.look = [PK.cx(dd), PK.h(PK.cx(dd), -dd) + 2, -dd]; CAM.fov = 1.15;
    if (liftT >= 1) dropIn();
  } else if (state === 'ride' || state === 'finish') {
    if (!paused) {
      let acc = Math.min(dt, 0.05);
      while (acc > 1e-6) { const h = Math.min(SUB, acc); physics(h); acc -= h; if (state === 'ride' && RD.st !== 'crash' && treeHit()) crash(); }
      if (state === 'ride') {
        RUN.t += dt; recFrame(dt);
        if (SLMOD.lives && RUN.lives) RUN.lives = 3;
        if (RD.st === 'crash' && RUN.lastSt !== 'crash' && RUN.lives) { RUN.lives--; if (RUN.lives <= 0) { RUN.out = true; toast(PK.def.endless ? `Out of lives after ${fmt(Math.round(-RD.p[2]))} m.` : 'Out of lives — the Ultimate ends here.', 3200); finishRun(); } else toast(`💔 ${RUN.lives} crash${RUN.lives > 1 ? 'es' : ''} left`, 1800); }
        RUN.lastSt = RD.st;
        if (RUN.line && RD.st === 'ground') { RUN.line.idle += dt; if (RUN.line.idle > 2.0) { const v = bankLine(); if (v) hudBank(v); } }
        if (PK.def.endless) { RUN.far = Math.max(RUN.far, -RD.p[2]); growMountain(-RD.p[2]); } else if (-RD.p[2] > PK.L + 3) finishRun();
        if (Math.abs(RD.p[0] - PK.cx(-RD.p[2])) > PK.W + 58 || RD.p[1] < PK.h(RD.p[0], RD.p[2]) - 3) { toast('Back on the course!'); const z = Math.min(-12, RD.p[2]); placeAtStart(); RD.p = [PK.cx(-z), 0, z]; RD.p[1] = PK.h(RD.p[0], z); RD.v = [0, 0, -2]; }
      } else { finishT += dt; RD.v = V.mul(RD.v, Math.exp(-dt * 1.2)); if (finishT > 1.6 && $('results').classList.contains('hidden') && !REPLAY) { renderResults(); showScreen('results'); } }
      if (RD.spray > 1) { spray(V.add(RD.p, [0, 0, 0]), Math.floor(RD.spray), 2.5); RD.spray = 0; }
      trailFx(dt);
    }
    chaseCam(dt, RD);
  } else if (state === 'replay') replayFrame(dt);
  CAM.shake *= Math.exp(-dt * 6);
  for (let i = PARTS.length - 1; i >= 0; i--) { const p = PARTS[i]; p.life -= dt; if (p.life <= 0) { PARTS.splice(i, 1); continue; } p.v[1] -= (p.add ? 0.5 : 6) * dt; p.p = V.add(p.p, V.mul(p.v, dt)); }
  if (!PK.secAt(-CAM.eye[2]).snow) FLAKES.length = 0; else { while (FLAKES.length < 220) FLAKES.push([CAM.eye[0] + (Math.random() - 0.5) * 50, CAM.eye[1] + Math.random() * 25 - 5, CAM.eye[2] + (Math.random() - 0.5) * 50, Math.random()]); for (const f of FLAKES) { f[1] -= dt * (1.2 + f[3]); f[0] += Math.sin(performance.now() / 900 + f[3] * 9) * dt * 0.6; if (f[1] < CAM.eye[1] - 14 || Math.abs(f[0] - CAM.eye[0]) > 26 || Math.abs(f[2] - CAM.eye[2]) > 26) { f[0] = CAM.eye[0] + (Math.random() - 0.5) * 50; f[1] = CAM.eye[1] + 12 + Math.random() * 8; f[2] = CAM.eye[2] + (Math.random() - 0.5) * 50; } } }
}
function render() {
  if (!R || !PK) return;
  aimCam();
  const env = Object.assign({}, PK.envAt(-CAM.eye[2]), { lights: PK.lights || [] });
  R.begin({ eye: CAM.eye, yaw: CAM.yaw, pitch: CAM.pitch, fov: CAM.fov }, env);
  drawWorld(env);
  if (state === 'ride' || state === 'finish') {
    const g = PK.h(RD.p[0], RD.p[2]); R.shadow(RD.p[0], g, RD.p[2], 0.75, clamp(0.4 - (RD.p[1] - g) * 0.03, 0.1, 0.4));
    drawRider({ p: RD.p, q: RD.q, crouch: RD.crouch, grab: RD.grab });
    if (GHOST && SV.set.ghost && state === 'ride') { const f = frameAt(GHOST, RUN.t); if (f) drawRider({ p: f.p, q: f.q, crouch: f.crouch, grab: f.grab, cols: { j: ['#e0f2fe', '#bae6fd'], p: ['#cbd5e1'], h: ['#f8fafc'], gg: '#7dd3fc', s: ['#e0f2fe', '#7dd3fc'] }, alpha: 0.35 }); }
  }
  if (state === 'replay' && REPLAY && REPLAY.f) { const f = REPLAY.f, g = PK.h(f.p[0], f.p[2]); R.shadow(f.p[0], g, f.p[2], 0.75, 0.35); drawRider({ p: f.p, q: f.q, crouch: f.crouch, grab: f.grab }); }
  if (window.SLOPES_MP) SLOPES_MP.draw();
  for (const p of PARTS) R.glow(p.p, p.s * clamp(p.life * 2, 0.2, 1), p.c, (p.add ? 0.9 : 0.55) * clamp(p.life * 2, 0, 1));
  for (const f of FLAKES) R.glow([f[0], f[1], f[2]], 0.07, [1, 1, 1], 0.8);
  R.end();
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (TEST.input) Object.assign(IN, TEST.input); else readInput();
  hotkeys();
  update(dt);
  hudFrame(dt); soundFrame();
  try { render(); } catch (e) { if (!loop.err) { loop.err = 1; console.error(e); } }
  drawPreview(now / 1000);
  if (window.SLOPES_MP) SLOPES_MP.frame(dt);
  I.endFrame();
}
