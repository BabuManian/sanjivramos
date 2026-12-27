/* Runway Rush — rounds, CPU models, online play, the runway show and the dressing room. */
(() => {
  'use strict';
  const RW = window.RW;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = { get(k, d) { try { const v = localStorage.getItem('rwrush.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('rwrush.' + k, JSON.stringify(v)); } catch {} } };
  const now = () => Date.now();
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clone = o => JSON.parse(JSON.stringify(o));
  const SERVER = /^https?:$/.test(location.protocol);
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('toasts').appendChild(d); setTimeout(() => d.remove(), 2600); }

  /* ================= profile, unlocks, trophies ================= */
  const P = Object.assign({ xp: 0, wins: 0, rounds: 0, walks: 0, podiums: 0, rated: 0, reacts: 0, themes: {}, best: 0, called: 0 }, LS.get('profile', {}));
  const saveP = () => LS.set('profile', P);
  const level = (xp = P.xp) => Math.floor((Math.sqrt(1 + 8 * xp / 100) - 1) / 2) + 1;
  const xpFor = l => 100 * (l - 1) * l / 2;
  const myName = () => (LS.get('name', '') || 'You').slice(0, 18);
  const okU = u => !u || ((!u.lvl || level() >= u.lvl) && (!u.wins || P.wins >= u.wins));
  const uText = u => u.wins ? `${u.wins} win${u.wins > 1 ? 's' : ''}` : `level ${u.lvl}`;
  const POSES = [['strut', 'Strut'], ['hip', 'Hand on hip'], ['wave', 'Wave'], ['peace', 'Peace'], ['power', 'Power pose', { lvl: 2 }], ['twirl', 'Twirl', { lvl: 2 }], ['lean', 'Lean', { lvl: 3 }], ['shy', 'Cute & shy', { lvl: 3 }], ['flex', 'Flex', { lvl: 4 }], ['bow', 'Bow', { lvl: 5 }], ['jump', 'Jump for joy', { wins: 3 }]];
  const FX = [['none', 'No effect'], ['sparkle', '✨ Sparkles'], ['hearts', '💖 Hearts'], ['stars', '⭐ Stars', { lvl: 2 }], ['petals', '🌸 Petals', { lvl: 2 }], ['bubbles', '🫧 Bubbles', { lvl: 3 }], ['snow', '❄️ Snow', { lvl: 3 }], ['confetti', '🎉 Confetti', { lvl: 4 }], ['notes', '🎵 Music notes', { lvl: 4 }], ['aura', '💫 Glow aura', { lvl: 5 }], ['butterflies', '🦋 Butterflies', { lvl: 5 }], ['flames', '🔥 Flames', { lvl: 6 }], ['bats', '🦇 Bats', { lvl: 6 }], ['lightning', '⚡ Lightning', { lvl: 7 }], ['rainbow', '🌈 Rainbow trail', { lvl: 8 }], ['crowns', '👑 Crown rain', { wins: 5 }]];
  const FX_E = { sparkle: ['✨', '⭐'], hearts: ['💖', '💗', '💕'], stars: ['⭐', '🌟'], petals: ['🌸', '🌺'], bubbles: ['🫧'], snow: ['❄️'], notes: ['🎵', '🎶'], butterflies: ['🦋'], flames: ['🔥'], bats: ['🦇'], lightning: ['⚡'], crowns: ['👑', '💎'] };
  const SONGS = [
    { id: 'house', n: 'Catwalk House', bpm: 124, root: 45, prog: [0, 0, 5, 3], k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', bass: 'x..x..x.x..x..x.', lead: [0, 7, 12, 7, 3, 7, 10, 7], wave: 'sawtooth' },
    { id: 'pop', n: 'Bubblegum Pop', bpm: 116, root: 48, prog: [0, 7, 9, 5], k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', lead: [12, 16, 19, 16, 12, 19, 24, 19], wave: 'square', major: 1 },
    { id: 'lofi', n: 'Lo-fi Lounge', bpm: 80, root: 43, prog: [0, 5, 3, 7], k: 'x.....x...x.....', s: '....x.......x...', h: '..x...x...x...xx', bass: 'x.......x.......', lead: [7, 10, 14, 10, 12, 10, 7, 5], wave: 'triangle' },
    { id: 'synth', n: 'Neon Synthwave', bpm: 100, root: 40, prog: [0, 8, 3, 10], k: 'x...x...x...x...', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx', bass: 'xxxxxxxxxxxxxxxx', lead: [12, 15, 19, 22, 19, 15, 12, 10], wave: 'sawtooth', lvl: 2 },
    { id: 'boom', n: 'Boom Bap Swagger', bpm: 90, root: 41, prog: [0, 0, 3, 5], k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x.....x.x.......', lead: [12, -1, 15, -1, 10, -1, 12, 7], wave: 'square', lvl: 3 },
    { id: 'techno', n: 'Warehouse Techno', bpm: 130, root: 36, prog: [0, 0, 0, 1], k: 'x...x...x...x...', s: '........x.......', h: '..x...x...x...x.', bass: '..x...x...x...x.', lead: [0, 0, 12, 0, 0, 10, 0, 7], wave: 'sawtooth', lvl: 4 },
    { id: 'waltz', n: 'Royal Waltz', bpm: 150, root: 50, prog: [0, 5, 7, 0], k: 'x.....x.....', s: '....x.x.....', h: '', bass: 'x.....x.....', lead: [12, 16, 19, 16, 19, 24], wave: 'triangle', major: 1, steps: 12, lvl: 5 },
    { id: 'disco', n: 'Mirror Ball Disco', bpm: 118, root: 45, prog: [0, 5, 0, 7], k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', bass: 'x.xx..x.x.xx..x.', lead: [12, 19, 24, 19, 15, 19, 22, 19], wave: 'square', lvl: 6 },
    { id: 'dnb', n: 'Jungle Rush', bpm: 170, root: 38, prog: [0, 3, 5, 3], k: 'x.........x.....', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.', bass: 'x.......x.x.....', lead: [12, 15, 17, 19, 17, 15, 12, 10], wave: 'sawtooth', lvl: 8 },
    { id: 'spooky', n: 'Haunted Heels', bpm: 96, root: 42, prog: [0, 1, 0, 6], k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.', bass: 'x..x....x..x....', lead: [12, 13, 12, 18, 12, 13, 15, 11], wave: 'triangle', wins: 2 },
  ];
  const PACKS = [
    { id: 'runway', n: 'Runway', e: ['🔥', '😍', '👏', '💅', '✨'] },
    { id: 'words', n: 'Words', e: ['Slay!', 'Iconic', 'Fierce', 'Love it', 'On theme!'], word: 1 },
    { id: 'hype', n: 'Hype', e: ['🚀', '💯', '🤩', '🙌', '⚡'], u: { wins: 1 } },
    { id: 'cute', n: 'Cute', e: ['🥰', '🌸', '🦋', '💖', '🧸'], u: { lvl: 3 } },
    { id: 'fun', n: 'Fun', e: ['😂', '🤯', '👀', '🫠', '🥳'], u: { lvl: 5 } },
    { id: 'royal', n: 'Royal', e: ['👑', '💎', '🌹', '🦢', '🏆'], u: { wins: 5 } },
  ];
  const ALL_REACTS = new Set(PACKS.flatMap(p => p.e));
  const TROPHIES = [
    { id: 'first', name: 'Debut', desc: 'Walk your first runway', icon: '👠' }, { id: 'win', name: 'Top Model', desc: 'Come 1st in a round', icon: '🥇' }, { id: 'win10', name: 'Supermodel', desc: 'Win 10 rounds', icon: '👑' },
    { id: 'podium10', name: 'Podium Regular', desc: 'Finish top 3 ten times', icon: '🏅' }, { id: 'five', name: 'Flawless', desc: 'Average 4.8★ or more from 3+ ratings', icon: '🌟' }, { id: 'judge', name: "Judge's Pet", desc: 'Walk a look with 95%+ theme fit', icon: '🎯' },
    { id: 'themes12', name: 'Trendsetter', desc: 'Walk 12 different themes', icon: '🗺️' }, { id: 'look25', name: 'Archivist', desc: 'Have 25 looks in your lookbook', icon: '📸' }, { id: 'rate100', name: 'Critic', desc: 'Rate 100 looks', icon: '⭐' },
    { id: 'react100', name: 'Hype Squad', desc: 'Send 100 reactions', icon: '📣' }, { id: 'called', name: 'Called It', desc: 'The theme you voted for wins', icon: '🗳️' }, { id: 'online', name: 'Going Global', desc: 'Play an online round', icon: '🌐' },
    { id: 'lvl5', name: 'Rising Star', desc: 'Reach level 5', icon: '🚀' }, { id: 'lvl10', name: 'Icon', desc: 'Reach level 10', icon: '💎' },
  ];
  try { window.SJG && SJG.init('runway', { title: 'Runway Rush', trophies: TROPHIES, vs: false }); } catch {}
  const unlock = id => { try { if (window.SJG && !SJG.has(id)) SJG.unlock(id); } catch {} };
  const hasT = id => { try { return !!(window.SJG && SJG.has(id)); } catch { return false; } };

  /* ================= audio ================= */
  let AC = null, master = null, song = null;
  const audioOn = () => LS.get('music', 1) !== 0;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = .22; master.connect(AC.destination); } catch { AC = null; } } if (AC && AC.state === 'suspended') AC.resume().catch(() => {}); return AC; }
  let noiseBuf = null;
  const noise = () => { if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * .5, AC.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = AC.createBufferSource(); s.buffer = noiseBuf; return s; };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  function env(t, dur, peak, out) { const g = AC.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + .005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); g.connect(out); return g; }
  function tone(t, f, dur, type, vol, out = master, f2) { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur); o.connect(env(t, dur, vol, out)); o.start(t); o.stop(t + dur + .02); }
  function hit(t, dur, hp, vol, out = master) { const s = noise(), f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; s.connect(f); f.connect(env(t, dur, vol, out)); s.start(t); s.stop(t + dur + .02); }
  function sfx(n) {
    if (!audioOn() || !ac()) return; const t = AC.currentTime;
    if (n === 'click') tone(t, 880, .06, 'triangle', .25);
    else if (n === 'star') { tone(t, 1046, .12, 'triangle', .3); tone(t + .07, 1568, .16, 'triangle', .25); }
    else if (n === 'cam') hit(t, .05, 3000, .35);
    else if (n === 'whoosh') hit(t, .35, 800, .15);
    else if (n === 'win') [0, 4, 7, 12, 16].forEach((x, i) => tone(t + i * .09, mtof(72 + x), .35, 'square', .12));
    else if (n === 'tick') tone(t, 1320, .04, 'sine', .15);
  }
  function playSong(id, secs) {
    stopSong(); if (!audioOn() || !ac()) return; const S = SONGS.find(s => s.id === id) || SONGS[0];
    const out = AC.createGain(); out.gain.value = 1; out.connect(master);
    const steps = S.steps || 16, stepDur = 60 / S.bpm / 4, minor = [0, 3, 7], major = [0, 4, 7];
    const st = { out, t: AC.currentTime + .05, step: 0, end: AC.currentTime + secs, timer: 0 };
    const sched = () => {
      while (st.t < AC.currentTime + .2 && st.t < st.end) {
        const i = st.step % steps, bar = Math.floor(st.step / steps) % S.prog.length, root = S.root + S.prog[bar];
        if (S.k[i] === 'x') tone(st.t, 150, .22, 'sine', .9, out, 42);
        if (S.s[i] === 'x') { hit(st.t, .16, 1500, .35, out); tone(st.t, 220, .08, 'triangle', .2, out, 120); }
        if (S.h && S.h[i] === 'x') hit(st.t, .035, 7000, .14, out);
        if (S.bass[i] === 'x') tone(st.t, mtof(root), stepDur * 1.7, S.wave === 'triangle' ? 'triangle' : 'sawtooth', .16, out);
        if (i % 2 === 0) { const n = S.lead[(i / 2) % S.lead.length]; if (n >= 0) tone(st.t, mtof(root + 12 + n), stepDur * 1.6, S.wave, .055, out); }
        if (i === 0) (S.major ? major : minor).forEach(x => tone(st.t, mtof(root + 24 + x), stepDur * steps * .9, 'sine', .03, out));
        st.t += stepDur; st.step++;
      }
      if (st.t >= st.end) { clearInterval(st.timer); }
    };
    st.timer = setInterval(sched, 40); sched(); song = st;
    out.gain.setValueAtTime(1, Math.max(AC.currentTime, st.end - .6)); out.gain.linearRampToValueAtTime(0.0001, st.end);
  }
  function stopSong() { if (!song) return; clearInterval(song.timer); try { song.out.gain.cancelScheduledValues(AC.currentTime); song.out.gain.setValueAtTime(song.out.gain.value, AC.currentTime); song.out.gain.linearRampToValueAtTime(0.0001, AC.currentTime + .25); const o = song.out; setTimeout(() => o.disconnect(), 400); } catch {} song = null; }

  /* ================= outfit safety (anything from the network is redrawn through this) ================= */
  const HEXC = /^#[0-9a-f]{6}$/i;
  const okC = (v, d) => (typeof v === 'string' && (HEXC.test(v) || v === 'none')) ? v : d;
  const PAT_IDS = new Set(RW.PATTERNS.map(p => p[0]));
  function clean(o) {
    if (!o || typeof o !== 'object') return RW.baseOutfit();
    const r = { skin: okC(o.skin, RW.SKINS[1]), eye: okC(o.eye, RW.EYES[0]), lip: okC(o.lip, RW.LIPS[0]), expr: RW.EXPR.some(e => e[0] === o.expr) ? o.expr : 'smile', h: Math.max(.9, Math.min(1.1, +o.h || 1)), slots: {} };
    const sl = o.slots && typeof o.slots === 'object' ? o.slots : {};
    for (const s of RW.SLOTS) { const w = sl[s.id]; if (!w || typeof w !== 'object') continue; const it = RW.BY_ID[w.i]; if (!it || it.s !== s.id) continue; const x = { i: it.id }; if (w.a) x.a = okC(w.a, it.a); if (w.b) x.b = okC(w.b, it.b); if (w.p && PAT_IDS.has(w.p)) x.p = w.p; if (w.c) x.c = 1; r.slots[s.id] = x; }
    return r;
  }
  const cleanName = n => String(n || 'Model').replace(/[\u0000-\u001f<>]/g, '').slice(0, 18) || 'Model';
  const poseOk = x => POSES.some(p => p[0] === x) ? x : 'hip', fxOk = x => FX.some(p => p[0] === x) ? x : 'none', songOk = x => SONGS.some(p => p.id === x) ? x : 'house';

  /* ================= screens ================= */
  const SCREENS = ['home', 'vote', 'dress', 'runway', 'results', 'lookbook', 'trophies'];
  let cur = 'home';
  function show(id) { cur = id; SCREENS.forEach(s => $(s).hidden = s !== id); if (id !== 'runway') { stopSong(); stopAnim(); } }

  /* ================= the match engine (host-authoritative; solo = you are the host) ================= */
  const BOT_NAMES = ['Aria', 'Blaze', 'Coco', 'Dante', 'Echo', 'Fifi', 'Gigi', 'Harlow', 'Indigo', 'Jade', 'Kai', 'Lux', 'Milo', 'Nova', 'Opal', 'Pixie', 'Quinn', 'Raven', 'Sable', 'Tilly', 'Uma', 'Vex', 'Wren', 'Xena', 'Yuki', 'Zara', 'Bijou', 'Cosmo', 'Dazzle', 'Ember'];
  let E = null;   // { online, host, me, net, st, priv }
  const U = { o: null, pose: LS.get('pose', 'hip'), song: LS.get('song', 'house'), fx: LS.get('fx', 'sparkle'), edits: 0, ready: false, vote: null, rates: {}, phaseKey: '', walkKey: '', studio: false, hist: [], cat: 'top', practice: false, sentAt: 0 };
  if (!okU((POSES.find(p => p[0] === U.pose) || [])[2])) U.pose = 'hip';

  function cfgFromUI() { return { bots: +$('oBots').value, style: +$('oStyle').value, walk: +$('oWalk').value, vote: +$('oVote').value }; }
  function newPlayer(id, name, bot) { return { id, name: cleanName(name), bot: !!bot, wins: 0, pts: 0, ready: false, sk: bot ? rand(.05, .9) : 0, bias: bot ? rand(-.45, .35) : 0 }; }
  function startMatch(online, net) {
    const cfg = cfgFromUI(); const me = online ? net.me.id : 'me';
    E = { online, host: online ? net.isHost : true, me, net, priv: { fits: {}, ratings: {}, bot: {} }, st: { v: 0, round: 0, phase: 'idle', endAt: 0, cfg, opts: [], votes: {}, theme: null, players: [], order: [], wi: -1, walk: null, results: null, skipped: [], last: [] } };
    if (E.host) {
      E.st.players.push(newPlayer(me, myName(), false));
      const nb = online ? Math.max(0, Math.min(cfg.bots, 4 - net.players().length)) : cfg.bots;
      shuffle(BOT_NAMES).slice(0, nb).forEach((n, i) => E.st.players.push(newPlayer('bot' + i, n, true)));
      if (online) net.players().forEach(m => { if (m.id !== me) E.st.players.push(newPlayer(m.id, m.display, false)); });
      startVote();
    }
    U.rates = {}; U.phaseKey = ''; U.walkKey = '';
    if (!E.host) { show('vote'); $('vCards').innerHTML = '<div class="muted">Waiting for the host…</div>'; }
  }
  const pl = id => E.st.players.find(p => p.id === id);
  function setPhase(ph, secs) { const st = E.st; st.phase = ph; st.endAt = now() + secs * 1000; publish(); }
  function startVote() {
    const st = E.st; st.round++; st.votes = {}; st.results = null; st.walk = null; st.theme = null; st.skipped = [];
    st.opts = shuffle(RW.THEMES.filter(t => !st.last.includes(t.id))).slice(0, 4).map(t => t.id);
    st.players.forEach(p => { p.ready = false; });
    E.priv = { fits: {}, ratings: {}, bot: {} };
    st.players.filter(p => p.bot).forEach(p => { E.priv.bot[p.id] = { voteAt: now() + rand(1.5, st.cfg.vote * 800) }; });
    setPhase('vote', st.cfg.vote);
  }
  function startStyle() {
    const st = E.st; const counts = {}; Object.values(st.votes).forEach(t => counts[t] = (counts[t] || 0) + 1);
    const top = Math.max(0, ...Object.values(counts)); const best = st.opts.filter(t => (counts[t] || 0) === top);
    st.theme = pick(best.length ? best : st.opts); st.last = [st.theme].concat(st.last).slice(0, 8);
    const th = RW.THEME[st.theme];
    st.players.filter(p => p.bot).forEach(p => { E.priv.fits[p.id] = { o: RW.randomOutfit(th, p.sk), pose: pick(POSES)[0], song: pick(SONGS).id, fx: pick(FX.slice(1))[0], edits: 9 }; E.priv.bot[p.id] = { readyAt: now() + st.cfg.style * 1000 * rand(.3, .92) }; });
    st.shortened = false;
    setPhase('style', st.cfg.style);
  }
  function startWalks() {
    const st = E.st; st.skipped = [];
    const order = [];
    for (const p of st.players) {
      const f = E.priv.fits[p.id];
      if (!f || !f.o || (!p.ready && (f.edits || 0) < 2) || !(f.o.slots.top || f.o.slots.dress)) { st.skipped.push(p.name); continue; }
      order.push(p.id);
    }
    st.order = shuffle(order); st.wi = -1; nextWalk();
  }
  function nextWalk() {
    const st = E.st; st.wi++;
    while (st.wi < st.order.length && !pl(st.order[st.wi])) st.wi++;
    if (st.wi >= st.order.length) return finishRound();
    const id = st.order[st.wi], p = pl(id), f = E.priv.fits[id];
    st.walk = { id, name: p.name, o: f.o, pose: f.pose, song: f.song, fx: f.fx, lvl: f.lvl || 1, dur: st.cfg.walk * 1000 };
    E.priv.ratings[id] = E.priv.ratings[id] || {};
    const fitv = RW.fit(f.o, st.theme);
    st.players.filter(b => b.bot && b.id !== id).forEach(b => {
      const v = Math.max(1, Math.min(5, Math.round(1 + 4 * Math.pow(fitv, 1.8) + (Math.random() + Math.random() - 1) * 1.1 + b.bias)));
      E.priv.bot[b.id] = Object.assign(E.priv.bot[b.id] || {}, { rateAt: now() + st.cfg.walk * 1000 * rand(.3, .85), rateV: v, reactAt: Math.random() < .45 ? now() + st.cfg.walk * 1000 * rand(.35, .8) : 0, reactE: v >= 4 ? pick(['🔥', '😍', '👏', '💅', '✨', 'Slay!', 'Iconic', 'Love it']) : pick(['👏', '✨', '👀']) });
    });
    setPhase('walk', st.cfg.walk);
  }
  function finishRound() {
    const st = E.st, R = E.priv.ratings, th = st.theme;
    const byRater = {}; for (const m in R) for (const r in R[m]) (byRater[r] = byRater[r] || []).push(R[m][r]);
    const weight = {}; for (const r in byRater) { const a = byRater[r]; weight[r] = (a.length >= 3 && a.every(v => v === 1)) ? .25 : (a.length >= 4 && a.every(v => v === 5)) ? .6 : 1; }
    const res = st.order.filter(pl).map((id, k) => {
      const p = pl(id), f = E.priv.fits[id], fitv = RW.fit(f.o, th);
      let vs = Object.entries(R[id] || {}).filter(([r]) => r !== id).map(([r, v]) => ({ v, w: weight[r] || 1 })).sort((a, b) => a.v - b.v);
      const n = vs.length; if (n >= 5) vs = vs.slice(1, -1);
      const sw = vs.reduce((s, x) => s + x.w, 0); const avg = sw ? vs.reduce((s, x) => s + x.v * x.w, 0) / sw : 1 + 4 * Math.pow(fitv, 1.8);
      return { id, name: p.name, bot: p.bot, avg: Math.round(avg * 100) / 100, n, fit: Math.round(fitv * 100), k, o: f.o, ready: p.readyAt || 9e15 };
    });
    res.sort((a, b) => b.avg - a.avg || b.fit - a.fit || b.n - a.n || a.ready - b.ready);
    res.forEach((r, i) => { r.place = i + 1; const p = pl(r.id); if (i === 0) p.wins++; p.pts += Math.round(r.avg * 10) + ([30, 20, 10][i] || 0); if (i > 2) delete r.o; });
    st.results = res; st.walk = null;
    setPhase('results', 14);
  }

  /* host tick */
  setInterval(() => {
    if (!E || !E.host) return; const st = E.st, t = now(), B = E.priv.bot;
    if (st.phase === 'vote') {
      st.players.filter(p => p.bot).forEach(p => { const b = B[p.id]; if (b && b.voteAt && t > b.voteAt && !st.votes[p.id]) { st.votes[p.id] = Math.random() < .5 && Object.values(st.votes).length ? pick(Object.values(st.votes)) : pick(st.opts); publish(); } });
      if (st.players.every(p => st.votes[p.id]) && st.endAt - t > 1500) { st.endAt = t + 1500; publish(); }
      if (t >= st.endAt) startStyle();
    } else if (st.phase === 'style') {
      st.players.filter(p => p.bot).forEach(p => { const b = B[p.id]; if (b && !p.ready && t > b.readyAt) { p.ready = true; p.readyAt = t; publish(); } });
      const humans = st.players.filter(p => !p.bot);
      if (!st.shortened && humans.length && humans.every(p => p.ready) && st.endAt - t > 4000) { st.shortened = true; st.players.forEach(p => { if (!p.ready) { p.ready = true; p.readyAt = t; } }); st.endAt = t + 3500; publish(); }
      if (t >= st.endAt) setPhase('prep', 2.5);
    } else if (st.phase === 'prep') { if (t >= st.endAt) startWalks(); }
    else if (st.phase === 'walk') {
      const w = st.walk;
      if (w) st.players.filter(p => p.bot && p.id !== w.id).forEach(p => { const b = B[p.id]; if (!b) return; if (b.rateAt && t > b.rateAt) { E.priv.ratings[w.id][p.id] = b.rateV; b.rateAt = 0; } if (b.reactAt && t > b.reactAt) { b.reactAt = 0; reaction(p.id, b.reactE); } });
      if (!w || !pl(w.id) || t >= st.endAt) nextWalk();
    } else if (st.phase === 'results') { if (t >= st.endAt) startVote(); }
    if (E.online && t - (E.lastPub || 0) > 1000) publish();
  }, 200);

  /* actions — everything a player does goes through the host */
  function act(t, d) { if (!E) return; if (E.host) hostAct(E.me, t, d); else if (E.net) E.net.send({ rr: 'a', t, d }); }
  function hostAct(from, t, d) {
    const st = E.st, p = pl(from);
    if (t === 'hi') { if (!p) st.players.push(newPlayer(from, d && d.name, false)); else p.name = cleanName(d && d.name); publish(); return; }
    if (!p) return;
    if (t === 'vote' && st.phase === 'vote' && st.opts.includes(d)) { st.votes[from] = d; publish(); }
    else if (t === 'fit' && (st.phase === 'style' || st.phase === 'prep') && d && typeof d === 'object') { E.priv.fits[from] = { o: clean(d.o), pose: poseOk(d.pose), song: songOk(d.song), fx: fxOk(d.fx), edits: Math.max(0, Math.min(999, +d.edits || 0)), lvl: Math.max(1, Math.min(99, +d.lvl || 1)) }; }
    else if (t === 'ready' && st.phase === 'style') { p.ready = !!d; p.readyAt = d ? now() : 0; publish(); }
    else if (t === 'rate' && st.phase === 'walk' && d && st.walk && d.m === st.walk.id && from !== d.m) { const v = Math.round(+d.v); if (v >= 1 && v <= 5) E.priv.ratings[d.m][from] = v; }
    else if (t === 'react' && ALL_REACTS.has(d)) { if (now() - (p.lastReact || 0) < 350) return; p.lastReact = now(); reaction(from, d); }
  }
  function reaction(from, e) { const p = pl(from); const m = { rr: 'r', e, from, name: p ? p.name : '' }; if (E.online && E.net) E.net.send(m, 'all'); showReaction(m); }

  /* publishing state */
  let pubQ = 0;
  function publish() {
    if (!E || !E.host) return; E.st.v++;
    if (E.online && E.net) { if (!pubQ) pubQ = setTimeout(() => { pubQ = 0; E.lastPub = now(); E.net.send({ rr: 's', s: Object.assign({}, E.st, { left: E.st.endAt - now(), endAt: 0 }) }, 'all'); }, 60); }
    onState();
  }

  /* ================= online ================= */
  async function goOnline() {
    if (!SERVER) { toast('Online needs SanjivramOS — open Runway Rush from the OS'); return; }
    let net;
    try { if (!window.SJNet) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '../sj-gamekit/net.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); net = await SJNet.lobby({ game: 'runway', gameName: 'Runway Rush', max: 15, min: 1, modes: ['Runway show'], settings: { hostGrace: 20000 } }); }
    catch (e) { return; }
    if (!net) return;
    unlock('online');
    startMatch(true, net);
    net.on('m', (d, from) => {
      if (!d || typeof d !== 'object' || !E) return;
      if (d.rr === 'a' && E.host) hostAct(from, d.t, d.d);
      else if (d.rr === 's' && !E.host && d.s) { const s = d.s; s.endAt = now() + (+s.left || 0); E.st = s; onState(); }
      else if (d.rr === 'r' && !E.host) { if (ALL_REACTS.has(d.e)) showReaction({ e: d.e, from: d.from, name: cleanName(d.name) }); }
      else if (d.rr === 'resend' && !E.host) sendFit(true);
    });
    net.on('peer-left', d => { if (E && E.host) { const id = d && (d.uid || (d.user && d.user.id)); E.st.players = E.st.players.filter(p => p.id !== id); publish(); } });
    net.on('host', d => { if (!E) return; const was = E.host; E.host = d && d.host === E.me; if (E.host && !was) { toast('You are the host now'); E.priv = { fits: {}, ratings: {}, bot: {} }; if (U.o) E.priv.fits[E.me] = fitMsg(); E.st.endAt = now() + Math.max(3000, E.st.endAt - now()); E.net.send({ rr: 'resend' }, 'all'); if (E.st.phase === 'walk' || E.st.phase === 'results') setPhase('results', 6); else publish(); } });
    net.on('closed', () => toast('Disconnected from the room'));
    if (!E.host) net.send({ rr: 'a', t: 'hi', d: { name: myName() } });
  }
  function leave() { if (E && E.net) try { E.net.leave(); } catch {} E = null; stopSong(); renderHome(); show('home'); }

  /* ================= state → UI ================= */
  function onState() {
    if (!E || U.practice) return; const st = E.st; const key = st.round + ':' + st.phase;
    if (key !== U.phaseKey) { U.phaseKey = key; enterPhase(st.phase); }
    if (st.phase === 'vote') renderVote();
    else if (st.phase === 'style') renderWho('dWho');
    else if (st.phase === 'walk') { const wk = st.round + ':' + st.wi; if (wk !== U.walkKey) { U.walkKey = wk; startRunway(st.walk); } renderQueue(); }
  }
  function enterPhase(ph) {
    const st = E.st;
    if (ph === 'vote') { U.vote = null; show('vote'); $('vRound').textContent = `Round ${st.round}${E.online ? ' · online' : ''}`; renderVote(true); }
    else if (ph === 'style') { U.ready = false; U.edits = 0; openDress(false); }
    else if (ph === 'prep') { sendFit(true); show('runway'); runwayIntro(); }
    else if (ph === 'walk') { if (cur !== 'runway') show('runway'); }
    else if (ph === 'results') { stopSong(); showResults(); }
  }
  /* timers */
  setInterval(() => {
    if (!E) return; const st = E.st, left = Math.max(0, Math.ceil((st.endAt - now()) / 1000));
    const tot = { vote: st.cfg.vote, style: st.cfg.style, walk: st.cfg.walk, results: 14, prep: 2.5 }[st.phase] || 1;
    if (st.phase === 'vote') { $('vTimer').textContent = left; $('vTimer').classList.toggle('low', left <= 3); $('vBar').style.width = (100 * Math.max(0, st.endAt - now()) / (tot * 1000)) + '%'; }
    if (st.phase === 'style' && !U.studio) { $('dTimer').textContent = left >= 60 ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : left; $('dTimer').classList.toggle('low', left <= 10); if (left <= 5 && left > 0 && left !== U.lastTick) { U.lastTick = left; sfx('tick'); } }
    if (st.phase === 'walk') $('rTimer').textContent = left;
    if (st.phase === 'results') { $('resTimer').textContent = left; $('resNext').textContent = `Next theme vote in ${left}s`; }
  }, 250);

  /* ---------- vote ---------- */
  function themeGrad(th) { const c = th.colors || ['#e11d48', '#ff7a00', '#ffe14d', '#22c55e', '#2b4cdb', '#7b2cff']; return [c[0], c[Math.min(c.length - 1, 2)] || c[0]]; }
  function renderVote(full) {
    const st = E.st, counts = {}; Object.values(st.votes).forEach(t => counts[t] = (counts[t] || 0) + 1);
    if (full || !$('vCards').querySelector('.vcard')) {
      $('vCards').innerHTML = st.opts.map(id => { const th = RW.THEME[id], [a, b] = themeGrad(th); return `<button class="vcard" data-t="${id}" style="--c1:${RW.shade(a, -.15)};--c2:${RW.shade(b, -.35)}"><span class="votes" data-v="${id}">0</span><div class="e">${th.e}</div><div class="n">${esc(th.n)}</div><div class="b">${esc(th.blurb)}</div><div class="sw">${(th.colors || ['#e11d48', '#ff7a00', '#ffe14d', '#22c55e', '#2b4cdb', '#7b2cff']).map(c => `<i style="background:${c}"></i>`).join('')}</div></button>`; }).join('');
      $('vCards').querySelectorAll('.vcard').forEach(b => b.onclick = () => { U.vote = b.dataset.t; sfx('click'); act('vote', U.vote); $('vCards').querySelectorAll('.vcard').forEach(x => x.classList.toggle('mine', x === b)); });
    }
    st.opts.forEach(id => { const el = $('vCards').querySelector(`[data-v="${id}"]`); if (el) el.textContent = (counts[id] || 0) + ' vote' + ((counts[id] || 0) === 1 ? '' : 's'); });
    $('vWho').innerHTML = st.players.map(p => `<span class="pill${st.votes[p.id] ? ' ok' : ''}">${p.bot ? '🤖' : '👤'} ${esc(p.name)}</span>`).join('');
  }
  function renderWho(el) { const st = E.st; $(el).innerHTML = st.players.length > 1 ? st.players.map(p => `<span class="pill${p.ready ? ' ok' : ''}" title="${p.ready ? 'Ready' : 'Styling…'}">${p.ready ? '✓' : '✂️'} ${esc(p.name)}</span>`).join('') : ''; }

  /* ================= dressing room ================= */
  const ME_KEY = 'outfit';
  function curTheme() { return U.studio ? RW.THEME[$('dThemePick').value] : (E && RW.THEME[E.st.theme]); }
  function openDress(studio, outfit) {
    U.studio = studio; U.hist = [];
    U.o = clean(outfit || LS.get(ME_KEY, null) || RW.baseOutfit());
    show('dress');
    const th = curTheme() || RW.THEMES[0];
    $('dTimer').hidden = studio; $('dReady').hidden = studio; $('dBack').hidden = !studio; $('dSave').hidden = !studio; $('dPractice').hidden = !studio; $('dThemePick').hidden = !studio; $('dWho').innerHTML = '';
    $('dReady').textContent = "I'm ready"; $('dReady').classList.add('pri');
    if (studio && !$('dThemePick').options.length) { $('dThemePick').innerHTML = RW.THEMES.map(t => `<option value="${t.id}">Judge vs ${t.e} ${esc(t.n)}</option>`).join(''); }
    renderDressHead(); renderWalkSetup(); renderCats(); renderGrid(); renderColors(); renderFig();
    if (!studio) sendFit(true);
  }
  function renderDressHead() { const th = curTheme(); $('dTheme').textContent = th ? th.e + ' ' + th.n : 'Style studio'; $('dBlurb').textContent = th ? th.blurb : ''; $('dBlurb').hidden = !th; }
  function renderWalkSetup() {
    $('dPoses').innerHTML = POSES.map(([id, n, u]) => `<button class="chip${U.pose === id ? ' on' : ''}" data-p="${id}" ${okU(u) ? '' : `disabled title="Unlocks at ${uText(u)}"`}>${okU(u) ? '' : '🔒 '}${n}</button>`).join('');
    $('dPoses').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { U.pose = b.dataset.p; LS.set('pose', U.pose); renderWalkSetup(); renderFig(); changed(false); });
    $('dSong').innerHTML = SONGS.map(s => `<option value="${s.id}" ${okU(s) ? '' : 'disabled'}>${okU(s) ? '🎵' : '🔒'} ${esc(s.n)}${okU(s) ? '' : ' · ' + uText(s)}</option>`).join(''); $('dSong').value = U.song;
    $('dFx').innerHTML = FX.map(([id, n, u]) => `<option value="${id}" ${okU(u) ? '' : 'disabled'}>${okU(u) ? '' : '🔒 '}${n}${okU(u) ? '' : ' · ' + uText(u)}</option>`).join(''); $('dFx').value = U.fx;
  }
  function renderCats() {
    $('dCats').innerHTML = RW.SLOTS.map(s => `<button class="cat${U.cat === s.id ? ' on' : ''}${U.o.slots[s.id] || s.id === 'body' ? ' has' : ''}" data-c="${s.id}"><span class="e">${s.e}</span>${s.n}<span class="dot"></span></button>`).join('');
    $('dCats').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { U.cat = b.dataset.c; $('dQ').value = ''; renderCats(); renderGrid(); renderColors(); });
  }
  const thumbCache = {};
  function thumb(it) {
    if (thumbCache[it.id]) return thumbCache[it.id];
    const s = RW.SLOTS.find(x => x.id === it.s);
    const o = { skin: '#d8cfe4', eye: '#6b7280', lip: '#b8a9c9', expr: 'smile', slots: { [it.s]: { i: it.id } } };
    if (['hat', 'face'].includes(it.s)) o.slots.hair = { i: 'buzz', a: '#b8a9c9' };
    return thumbCache[it.id] = RW.render(o, { box: s.box, uid: 'th' + it.id });
  }
  function renderGrid() {
    const q = $('dQ').value.trim().toLowerCase(), th = curTheme(), fitFirst = $('dFitFirst').checked;
    if (U.cat === 'body' && !q) { $('dGrid').innerHTML = '<div class="muted" style="grid-column:1/-1;padding:10px">Pick skin tone, eyes, lips, expression and height below. ↓</div>'; return; }
    let list = RW.ITEMS.filter(i => q ? (i.n.toLowerCase().includes(q) || i.t.some(t => t.startsWith(q)) || i.s.startsWith(q)) : i.s === U.cat);
    const score = i => th ? i.t.filter(t => th.tags.includes(t)).length : 0;
    if (fitFirst && th) list = list.slice().sort((a, b) => score(b) - score(a));
    const none = !q ? `<button class="item none" data-none="1">✕<br>None</button>` : '';
    $('dGrid').innerHTML = none + list.map(i => { const sc = score(i), on = U.o.slots[i.s] && U.o.slots[i.s].i === i.id; return `<button class="item${on ? ' on' : ''}" data-i="${i.id}" title="${esc(i.n)} · ${esc(i.t.join(', '))}">${sc ? `<span class="fit">${'★'.repeat(Math.min(3, sc))}</span>` : ''}${thumb(i)}<span class="n">${esc(i.n)}</span></button>`; }).join('');
    $('dGrid').querySelectorAll('[data-i]').forEach(b => b.onclick = () => wear(b.dataset.i));
    const nb = $('dGrid').querySelector('[data-none]'); if (nb) nb.onclick = () => { if (!U.o.slots[U.cat]) return; pushHist(); delete U.o.slots[U.cat]; changed(); };
  }
  function pushHist() { U.hist.push(clone(U.o)); if (U.hist.length > 60) U.hist.shift(); }
  function wear(id) {
    const it = RW.BY_ID[id]; if (!it) return; pushHist(); sfx('click');
    const prev = U.o.slots[it.s];
    if (prev && prev.i === id) delete U.o.slots[it.s];
    else {
      const w = { i: id }; if (prev && prev.c) { w.a = it.a === 'none' ? 'none' : prev.a; w.b = prev.b; w.p = prev.p; w.c = 1; }
      U.o.slots[it.s] = w; const sd = RW.SLOTS.find(s => s.id === it.s); (sd.clears || []).forEach(x => delete U.o.slots[x]);
      if (it.s === 'top' && !U.o.slots.bottom) U.o.slots.bottom = { i: 'jeans' };
      U.cat = it.s;
    }
    changed();
  }
  function changed(edit = true) {
    if (edit) U.edits++;
    LS.set(ME_KEY, U.o);
    renderCats(); renderGrid(); renderColors(); renderFig();
    if (!U.studio) { clearTimeout(U.fitT); U.fitT = setTimeout(() => sendFit(), 500); }
  }
  function renderFig() {
    $('dFig').innerHTML = RW.render(U.o, { uid: 'dress', cls: U.pose !== 'strut' ? 'p-' + U.pose : '' });
    const th = curTheme(); $('dMeterBox').hidden = !th;
    if (th) { const f = Math.round(RW.fit(U.o, th) * 100); $('dMeter').style.width = f + '%'; $('dMeterTxt').textContent = f + '%'; }
  }
  function swatches(list, curV, attr, themeCols) {
    return (themeCols ? themeCols.map(c => `<button class="sw th" style="background:${c}" data-${attr}="${c}" title="Theme colour"></button>`).join('') + '<span style="width:8px"></span>' : '') + list.map(c => { const v = Array.isArray(c) ? c[1] : c, n = Array.isArray(c) ? c[0] : v; return `<button class="sw${curV === v ? ' on' : ''}" style="background:${v}" data-${attr}="${v}" title="${esc(n)}"></button>`; }).join('');
  }
  function renderColors() {
    const box = $('dColors'), th = curTheme(), tc = th && th.colors;
    if (U.cat === 'body') {
      box.innerHTML = `<div class="sws"><span class="lab">Skin</span>${swatches(RW.SKINS, U.o.skin, 'skin')}</div><div class="sws"><span class="lab">Eyes</span>${swatches(RW.EYES, U.o.eye, 'eye')}</div><div class="sws"><span class="lab">Lips</span>${swatches(RW.LIPS, U.o.lip, 'lip')}</div>
        <div class="sws"><span class="lab">Face</span>${RW.EXPR.map(([id, n]) => `<button class="chip${U.o.expr === id ? ' on' : ''}" data-ex="${id}">${n}</button>`).join('')}</div>
        <div class="sws"><span class="lab">Height</span><input type="range" id="dH" min="0.9" max="1.1" step="0.01" value="${U.o.h || 1}"></div>`;
      box.querySelectorAll('[data-skin],[data-eye],[data-lip]').forEach(b => b.onclick = () => { pushHist(); const k = b.dataset.skin ? 'skin' : b.dataset.eye ? 'eye' : 'lip'; U.o[k] = b.dataset[k]; changed(); });
      box.querySelectorAll('[data-ex]').forEach(b => b.onclick = () => { pushHist(); U.o.expr = b.dataset.ex; changed(); });
      $('dH').oninput = e => { U.o.h = +e.target.value; LS.set(ME_KEY, U.o); renderFig(); }; $('dH').onchange = () => changed();
      return;
    }
    const w = U.o.slots[U.cat]; const it = w && RW.BY_ID[w.i];
    if (!it) { box.innerHTML = `<div class="muted" style="font-size:13px">Pick a piece above to change its colours and pattern.</div>`; return; }
    const a = w.a || it.a, b = w.b || it.b, pt = w.p || it.p;
    const main = U.cat === 'hair' ? RW.HAIRS.concat(RW.COLORS.map(c => c[1]).filter(c => !RW.HAIRS.includes(c))) : RW.COLORS;
    box.innerHTML = `<div class="row" style="gap:6px"><b style="font-size:13px">${esc(it.n)}</b><span class="muted" style="font-size:12px">${esc(it.t.join(' · '))}</span></div>
      ${it.a === 'none' ? '' : `<div class="sws"><span class="lab">Main</span>${swatches(main, a, 'ca', U.cat === 'hair' ? null : tc)}<input type="color" id="dCA" value="${HEXC.test(a) ? a : '#888888'}" title="Any colour"></div>`}
      <div class="sws"><span class="lab">Accent</span>${swatches(RW.COLORS, b, 'cb')}<input type="color" id="dCB" value="${HEXC.test(b) ? b : '#888888'}" title="Any colour"></div>
      ${U.cat === 'hair' || it.a === 'none' ? '' : `<div class="sws"><span class="lab">Pattern</span>${RW.PATTERNS.map(([id, n]) => `<button class="pat${pt === id ? ' on' : ''}" data-pt="${id}" title="${n}"><svg viewBox="0 0 30 30"><defs>${id === 'solid' ? '' : RW.patDef('ps' + id, id, a, b)}</defs><rect width="30" height="30" fill="${id === 'solid' ? a : 'url(#ps' + id + ')'}"/></svg></button>`).join('')}</div>`}`;
    const setW = (k, v) => { pushHist(); const ww = U.o.slots[U.cat]; ww[k] = v; ww.c = 1; if (k === 'a' && !ww.b) ww.b = it.b; changed(); };
    box.querySelectorAll('[data-ca]').forEach(x => x.onclick = () => setW('a', x.dataset.ca));
    box.querySelectorAll('[data-cb]').forEach(x => x.onclick = () => setW('b', x.dataset.cb));
    box.querySelectorAll('[data-pt]').forEach(x => x.onclick = () => setW('p', x.dataset.pt));
    const ca = $('dCA'); if (ca) ca.onchange = e => setW('a', e.target.value.toLowerCase());
    const cb = $('dCB'); if (cb) cb.onchange = e => setW('b', e.target.value.toLowerCase());
  }
  function fitMsg() { return { o: U.o, pose: U.pose, song: U.song, fx: U.fx, edits: U.edits + (U.ready ? 2 : 0), lvl: level() }; }
  function sendFit(force) { if (!E || U.studio || !U.o) return; if (!force && now() - U.sentAt < 300) return; U.sentAt = now(); act('fit', fitMsg()); }

  $('dQ').oninput = () => renderGrid(); $('dFitFirst').onchange = () => renderGrid();
  $('dSong').onchange = e => { U.song = e.target.value; LS.set('song', U.song); changed(false); };
  $('dFx').onchange = e => { U.fx = e.target.value; LS.set('fx', U.fx); changed(false); };
  $('dSongTry').onclick = () => { if (song) { stopSong(); return; } playSong(U.song, 6); };
  $('dRand').onclick = () => { pushHist(); const th = curTheme(); const r = RW.randomOutfit(th, .75); r.skin = U.o.skin; r.eye = U.o.eye; r.lip = U.o.lip; r.h = U.o.h; U.o = r; Object.values(U.o.slots).forEach(w => w.c = 1); changed(); sfx('whoosh'); };
  $('dUndo').onclick = () => { if (!U.hist.length) return toast('Nothing to undo'); U.o = U.hist.pop(); changed(); };
  $('dLoad').onclick = () => lookPicker(o => { pushHist(); U.o = clean(o); changed(); });
  $('dReady').onclick = () => { if (!E) return; const o = U.o; if (!(o.slots.top || o.slots.dress)) return toast('Put on a top or a dress first'); U.ready = !U.ready; sendFit(true); act('ready', U.ready); $('dReady').textContent = U.ready ? '✓ Ready — tap to keep styling' : "I'm ready"; $('dReady').classList.toggle('pri', !U.ready); sfx('click'); };
  $('dThemePick').onchange = () => { renderDressHead(); renderGrid(); renderColors(); renderFig(); };
  $('dBack').onclick = () => { renderHome(); show('home'); };
  $('dSave').onclick = () => { addLook({ o: clone(U.o), th: $('dThemePick').value, kind: 'saved', pose: U.pose }); toast('Saved to your lookbook 📸'); };
  $('dPractice').onclick = () => practiceWalk();

  /* ================= runway ================= */
  let anim = 0, parts = [], walkInfo = null;
  function stopAnim() { clearInterval(anim); anim = 0; parts = []; const cv = $('fx'); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); }
  function runwayIntro() {
    const st = E.st, th = RW.THEME[st.theme];
    $('rRound').textContent = `Round ${st.round} · runway`; $('rTheme').textContent = th ? th.e + ' ' + th.n : '';
    $('model').innerHTML = ''; $('mName').innerHTML = ''; $('rStars').innerHTML = ''; $('rReacts').innerHTML = ''; $('rQueue').innerHTML = '';
    $('rMsg').hidden = false; $('rMsg').innerHTML = 'Models,<br>to the runway!'; sfx('whoosh');
  }
  function startRunway(w, practice) {
    if (!w) return; $('rMsg').hidden = true; const me = practice || (E && w.id === E.me);
    walkInfo = { w: Object.assign({}, w, { o: clean(w.o), pose: poseOk(w.pose), fx: fxOk(w.fx), song: songOk(w.song) }), t0: now(), dur: w.dur || 9000, me, practice: !!practice, flashes: 0 };
    const W = walkInfo.w;
    $('model').innerHTML = RW.render(W.o, { uid: 'walk' }); $('model').classList.toggle('aura', W.fx === 'aura');
    if (W.fx === 'aura') $('model').style.setProperty('--aura', (W.o.slots.top || W.o.slots.dress || {}).a || '#ff3d9a');
    const anime = (W.lvl || 1) >= 7;
    $('mName').innerHTML = `<b${anime ? ' class="anim"' : ''}>${esc(W.name)}</b><span>${practice ? 'Practice walk' : me ? 'That’s you!' : 'Now walking'}</span>`;
    if (!practice) { const th = E && RW.THEME[E.st.theme]; $('rTheme').textContent = th ? th.e + ' ' + th.n : ''; $('rRound').textContent = `Round ${E.st.round} · model ${E.st.wi + 1} of ${E.st.order.length}`; }
    renderStars(); renderReacts(); playSong(W.song, walkInfo.dur / 1000); sfx('whoosh');
    if (me && !practice) { P.walks++; saveP(); unlock('first'); }
    stopAnim(); anim = setInterval(frame, 40); frame();
  }
  function frame() {
    if (!walkInfo) return; const st = walkInfo, t = Math.min(1, (now() - st.t0) / st.dur), m = $('model'), fig = m.querySelector('.rwfig'); if (!fig) return;
    const H = $('stage').clientHeight; let k, phase;
    if (t < .42) { k = t / .42; phase = 'in'; } else if (t < .8) { k = 1; phase = 'pose'; } else { k = 1 - (t - .8) / .2; phase = 'out'; }
    const e = k * k * (3 - 2 * k), sc = .36 + .64 * e, ty = -(1 - e) * H * .4, flip = phase === 'out' ? -1 : 1;
    m.style.transform = `translateX(-50%) translateY(${ty}px) scale(${sc * flip},${sc})`; m.style.opacity = phase === 'out' && t > .95 ? (1 - t) * 20 : 1;
    fig.classList.toggle('walk', phase !== 'pose');
    POSES.forEach(([p]) => fig.classList.toggle('p-' + p, phase === 'pose' && st.w.pose === p && p !== 'strut'));
    if (phase === 'pose' && Math.random() < .07) { const f = $('flash'); f.style.opacity = .35; setTimeout(() => f.style.opacity = 0, 70); sfx('cam'); }
    /* particles */
    const cv = $('fx'), cw = cv.clientWidth, ch = cv.clientHeight; if (cv.width !== cw) cv.width = cw; if (cv.height !== ch) cv.height = ch;
    const g = cv.getContext('2d'); g.clearRect(0, 0, cw, ch);
    const r = fig.getBoundingClientRect(), sr = cv.getBoundingClientRect(), cx = r.left - sr.left + r.width / 2, cy = r.top - sr.top + r.height * .55, fx = st.w.fx;
    if (fx !== 'none' && fx !== 'aura' && t < .97) {
      const n = fx === 'rainbow' ? 2 : fx === 'confetti' ? 3 : 1;
      for (let i = 0; i < n; i++) parts.push({ x: cx + rand(-r.width * .5, r.width * .5), y: cy + rand(-r.height * .45, r.height * .45), vx: rand(-1, 1), vy: fx === 'snow' || fx === 'crowns' || fx === 'petals' ? rand(.5, 1.6) : rand(-1.8, -.4), life: 1, s: rand(12, 24) * sc + 6, e: FX_E[fx] ? pick(FX_E[fx]) : null, c: `hsl(${(now() / 8 + i * 60) % 360} 90% 60%)`, rot: rand(0, 6) });
      if (fx === 'snow' || fx === 'crowns' || fx === 'petals') { const q = parts[parts.length - 1]; q.y = cy - r.height * .6; }
    }
    if (fx === 'lightning' && Math.random() < .05) { g.strokeStyle = '#fff6a8'; g.lineWidth = 3; g.shadowColor = '#ffe14d'; g.shadowBlur = 16; g.beginPath(); let x = cx + rand(-r.width, r.width), y = 0; g.moveTo(x, y); while (y < cy) { x += rand(-20, 20); y += rand(15, 35); g.lineTo(x, y); } g.stroke(); g.shadowBlur = 0; }
    parts = parts.filter(p => (p.life -= .02) > 0);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.rot += .05; g.globalAlpha = Math.min(1, p.life * 1.6);
      if (fx === 'rainbow') { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s * .35, 0, 7); g.fill(); }
      else if (fx === 'confetti') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c; g.fillRect(-p.s * .2, -p.s * .1, p.s * .4, p.s * .2); g.restore(); }
      else if (p.e) { g.font = `${p.s | 0}px serif`; g.textAlign = 'center'; g.fillText(p.e, p.x, p.y); }
    }
    g.globalAlpha = 1;
    if (t >= 1 && st.practice) { stopAnim(); walkInfo = null; U.practice = false; stopSong(); openDress(true, U.o); }
  }
  function renderStars() {
    const W = walkInfo && walkInfo.w, mine = walkInfo && walkInfo.me;
    if (!W || walkInfo.practice) { $('rStars').innerHTML = ''; $('rHint').textContent = walkInfo && walkInfo.practice ? 'Practice walk — this is how everyone will see you.' : ''; return; }
    const key = E.st.round + ':' + W.id, v = U.rates[key] || 0;
    $('rHint').textContent = mine ? 'You’re on the runway — everyone else is rating you!' : 'Rate the look — how well does it fit the theme?';
    $('rStars').innerHTML = [1, 2, 3, 4, 5].map(i => `<button class="star${i <= v ? ' on' : ''}" data-s="${i}" ${mine ? 'disabled' : ''} aria-label="${i} star${i > 1 ? 's' : ''}">⭐</button>`).join('');
    $('rStars').querySelectorAll('[data-s]').forEach(b => b.onclick = () => { const s = +b.dataset.s; if (!U.rates[key]) { P.rated++; saveP(); if (P.rated >= 100) unlock('rate100'); } U.rates[key] = s; act('rate', { m: W.id, v: s }); sfx('star'); renderStars(); });
  }
  function renderReacts() {
    const packs = PACKS.filter(p => okU(p.u));
    $('rReacts').innerHTML = packs.map(p => p.e.map(e => `<button class="react${p.word ? ' word' : ''}" data-e="${esc(e)}">${esc(e)}</button>`).join('')).join('<span style="width:6px"></span>');
    $('rReacts').querySelectorAll('[data-e]').forEach(b => b.onclick = () => { if (walkInfo && walkInfo.practice) { showReaction({ e: b.dataset.e, name: myName() }); return; } if (now() - (U.lastR || 0) < 350) return; U.lastR = now(); act('react', b.dataset.e); P.reacts++; saveP(); if (P.reacts >= 100) unlock('react100'); });
  }
  function showReaction(m) {
    if (cur !== 'runway') return; const st = $('stage'); const d = document.createElement('div'); const word = !/\p{Extended_Pictographic}/u.test(m.e);
    d.className = 'floaty' + (word ? ' word' : ''); d.innerHTML = `${esc(m.e)}${m.name ? `<small>${esc(m.name)}</small>` : ''}`;
    d.style.left = rand(8, 82) + '%'; d.style.bottom = rand(4, 18) + '%'; st.appendChild(d); setTimeout(() => d.remove(), 2300);
  }
  function renderQueue() {
    const st = E.st; $('rQueue').innerHTML = st.order.map((id, i) => { const p = pl(id); return p ? `<span class="q${i === st.wi ? ' now' : i < st.wi ? ' done' : ''}">${esc(p.name)}</span>` : ''; }).join('');
    $('rWho').innerHTML = st.skipped && st.skipped.length ? `<span class="pill" title="Didn't dress up in time">⏭ skipped: ${esc(st.skipped.join(', '))}</span>` : '';
  }
  function practiceWalk() {
    U.practice = true; show('runway'); $('rMsg').hidden = true; $('rQueue').innerHTML = ''; $('rWho').innerHTML = ''; $('rTimer').textContent = '';
    const th = RW.THEME[$('dThemePick').value]; $('rRound').textContent = 'Style studio'; $('rTheme').textContent = th ? th.e + ' ' + th.n : '';
    startRunway({ id: 'me', name: myName(), o: U.o, pose: U.pose, song: U.song, fx: U.fx, lvl: level(), dur: 9000 }, true);
  }
  $('rLeave').onclick = () => { if (U.practice) { U.practice = false; stopAnim(); walkInfo = null; openDress(true, U.o); return; } if (confirm('Leave this show?')) leave(); };
  $('vLeave').onclick = () => { if (confirm('Leave this show?')) leave(); };
  $('resLeave').onclick = () => leave();

  /* ================= results ================= */
  function showResults() {
    show('results'); const st = E.st, R = st.results || [], th = RW.THEME[st.theme];
    $('resRound').textContent = `Round ${st.round} · ${th ? th.e + ' ' + th.n : ''}`;
    $('resTitle').textContent = R.length ? 'The podium' : 'Nobody walked this round';
    const slot = (r, cls) => r ? `<div class="pod ${cls}"><div class="fig">${RW.render(clean(r.o), { uid: 'pod' + cls, cls: 'p-' + (cls === 'p1' ? 'power' : cls === 'p2' ? 'hip' : 'peace') })}</div><div class="nm">${esc(r.name)}${r.id === E.me ? ' (you)' : ''}</div><div class="sc">${r.avg.toFixed(2)}★ · ${r.n} rating${r.n === 1 ? '' : 's'}</div><div class="blk"><b>${cls[1]}</b></div></div>` : '';
    $('podium').innerHTML = slot(R[1], 'p2') + slot(R[0], 'p1') + slot(R[2], 'p3');
    $('resList').innerHTML = R.map(r => `<div class="rli${r.id === E.me ? ' me' : ''}"><span class="pl">${r.place}</span><span class="nm">${r.bot ? '🤖 ' : ''}${esc(r.name)}</span><span class="muted" style="font-size:12px">fit ${r.fit}%</span><b>${r.avg.toFixed(2)}★</b><span class="muted" style="font-size:12px;width:70px;text-align:right">${(pl(r.id) || {}).wins || 0} win${((pl(r.id) || {}).wins || 0) === 1 ? '' : 's'}</span></div>`).join('') + (st.skipped && st.skipped.length ? `<div class="muted" style="font-size:13px;margin-top:4px">Skipped (didn't dress up in time): ${esc(st.skipped.join(', '))}</div>` : '');
    const mine = R.find(r => r.id === E.me);
    if (R.length && R[0]) sfx(mine && mine.place === 1 ? 'win' : 'star');
    /* my rewards */
    if (U.awarded === E.st.round) { $('resMe').innerHTML = U.resHtml || ''; return; }
    U.awarded = st.round;
    if (mine) {
      const lv0 = level(); let xp = 25 + Math.round(mine.avg * 10) + ([60, 40, 25][mine.place - 1] || 0) + Math.min(30, 2 * Object.keys(U.rates).filter(k => k.startsWith(st.round + ':')).length);
      P.xp += xp; P.rounds++; if (mine.place === 1) P.wins++; if (mine.place <= 3) P.podiums++; P.themes[st.theme] = (P.themes[st.theme] || 0) + 1; P.best = Math.max(P.best, mine.avg);
      if (U.vote && U.vote === st.theme) { P.called++; unlock('called'); }
      saveP();
      if (mine.place === 1) unlock('win'); if (P.wins >= 10) unlock('win10'); if (P.podiums >= 10) unlock('podium10');
      if (mine.avg >= 4.8 && mine.n >= 3) unlock('five'); if (mine.fit >= 95) unlock('judge'); if (Object.keys(P.themes).length >= 12) unlock('themes12');
      const lv = level(); if (lv >= 5) unlock('lvl5'); if (lv >= 10) unlock('lvl10');
      try { window.SJG && SJG.score(Math.round(mine.avg * 100), 'stars'); SJG.score(P.wins, 'wins'); } catch {}
      addLook({ o: clone(U.o), th: st.theme, stars: mine.avg, place: mine.place, n: R.length, kind: 'walk', pose: U.pose });
      const nx = xpFor(lv + 1), pc = Math.round(100 * (P.xp - xpFor(lv)) / (nx - xpFor(lv)));
      $('resMe').hidden = false;
      $('resMe').innerHTML = `<div class="kicker">${mine.place === 1 ? 'You won the round! 👑' : mine.place <= 3 ? 'You made the podium!' : 'Nice walk!'}</div><div style="font:italic 800 26px var(--serif);margin:6px 0">#${mine.place} of ${R.length} · ${mine.avg.toFixed(2)}★ · theme fit ${mine.fit}%</div><div class="muted">+${xp} XP · level ${lv}${lv > lv0 ? ' — LEVEL UP! New poses, songs or effects may be unlocked 🎉' : ''}</div><div class="bar" style="margin:8px auto 0;max-width:340px"><i style="width:${pc}%"></i></div>`;
      U.resHtml = $('resMe').innerHTML;
    } else { $('resMe').hidden = false; $('resMe').innerHTML = `<div class="muted">You didn’t walk this round${st.skipped && st.skipped.includes(myName()) ? ' — dress up and press “I’m ready” next time!' : '.'}</div>`; U.resHtml = $('resMe').innerHTML; }
  }
  $('resLook').onclick = () => openLookbook(true);

  /* ================= lookbook ================= */
  function looks() { return LS.get('looks', []); }
  function addLook(l) { const a = looks(); l.id = now().toString(36) + Math.random().toString(36).slice(2, 6); l.date = now(); a.unshift(l); LS.set('looks', a.slice(0, 150)); if (a.length >= 25) unlock('look25'); }
  let lookReturn = false;
  function openLookbook(fromResults) {
    lookReturn = !!fromResults; show('lookbook'); const a = looks();
    $('lGrid').innerHTML = a.length ? a.map(l => { const th = RW.THEME[l.th]; return `<div class="look"><div class="fig">${RW.render(clean(l.o), { uid: 'lk' + l.id, cls: 'p-' + poseOk(l.pose) })}</div><div class="t">${th ? th.e + ' ' + esc(th.n) : 'Studio look'}</div><div class="s">${l.kind === 'walk' ? `#${l.place} of ${l.n} · ${(+l.stars || 0).toFixed(2)}★` : 'Saved in the studio'} · ${new Date(l.date).toLocaleDateString()}</div><div class="row"><button class="btn sm" data-wear="${l.id}">Wear</button><button class="btn sm" data-png="${l.id}" title="Download picture">⬇</button><button class="btn sm" data-del="${l.id}" title="Delete">🗑</button></div></div>`; }).join('') : '<div class="muted">No looks yet — walk a runway or save one in the style studio.</div>';
    $('lGrid').querySelectorAll('[data-wear]').forEach(b => b.onclick = () => { const l = looks().find(x => x.id === b.dataset.wear); if (!l) return; LS.set(ME_KEY, clean(l.o)); if (E && E.st.phase === 'style') openDress(false, l.o); else openDress(true, l.o); });
    $('lGrid').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { LS.set('looks', looks().filter(x => x.id !== b.dataset.del)); openLookbook(lookReturn); });
    $('lGrid').querySelectorAll('[data-png]').forEach(b => b.onclick = () => { const l = looks().find(x => x.id === b.dataset.png); if (l) downloadPng(l); });
  }
  $('lBack').onclick = () => { if (lookReturn && E) { U.phaseKey = ''; U.walkKey = ''; onState(); } else { renderHome(); show('home'); } };
  function downloadPng(l) {
    const th = RW.THEME[l.th]; const svg = RW.render(clean(l.o), { uid: 'png', w: 600, h: 1200, cls: 'p-' + poseOk(l.pose) });
    const img = new Image(); const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 1280); gr.addColorStop(0, '#2a1240'); gr.addColorStop(1, '#0c0614'); g.fillStyle = gr; g.fillRect(0, 0, 720, 1280);
      g.drawImage(img, 60, 20, 600, 1200); URL.revokeObjectURL(url);
      g.fillStyle = '#f6c54b'; g.font = 'italic 900 44px Georgia,serif'; g.textAlign = 'center'; g.fillText('RUNWAY RUSH', 360, 70);
      g.fillStyle = '#fff'; g.font = '700 30px system-ui,sans-serif'; g.fillText((th ? th.n : 'Studio look') + (l.kind === 'walk' ? ` · #${l.place} · ${(+l.stars).toFixed(2)}★` : ''), 360, 1240);
      c.toBlob(bl => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'runway-rush-look.png'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); });
    };
    img.src = url;
  }
  function lookPicker(cb) {
    const a = looks(); if (!a.length) return toast('Your lookbook is empty — save a look in the studio first');
    const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="card"><div class="row"><h2 class="grow" style="font-size:22px">Load a look</h2><button class="btn sm" data-x>✕</button></div><div class="lgrid">${a.slice(0, 40).map(l => { const th = RW.THEME[l.th]; return `<button class="look" data-l="${l.id}"><div class="fig" style="height:160px">${RW.render(clean(l.o), { uid: 'lp' + l.id })}</div><div class="s">${th ? th.e + ' ' + esc(th.n) : 'Studio look'}</div></button>`; }).join('')}</div></div>`;
    document.body.appendChild(m); m.onclick = e => { if (e.target === m || e.target.closest('[data-x]')) m.remove(); const b = e.target.closest('[data-l]'); if (b) { const l = a.find(x => x.id === b.dataset.l); m.remove(); if (l) cb(l.o); } };
  }

  /* ================= trophies & home ================= */
  function openTrophies() {
    show('trophies');
    $('tGrid').innerHTML = TROPHIES.map(t => `<div class="card troph${hasT(t.id) ? '' : ' off'}"><span class="i">${hasT(t.id) ? t.icon : '🔒'}</span><div><b>${esc(t.name)}</b><div class="muted" style="font-size:13px">${esc(t.desc)}</div></div></div>`).join('');
    const U2 = [].concat(POSES.filter(p => p[2]).map(p => ({ n: 'Pose: ' + p[1], u: p[2] })), SONGS.filter(s => s.lvl || s.wins).map(s => ({ n: 'Walk song: ' + s.n, u: s })), FX.filter(f => f[2]).map(f => ({ n: 'Effect: ' + f[1], u: f[2] })), PACKS.filter(p => p.u).map(p => ({ n: `Reactions: ${p.n} ${p.e.slice(0, 3).join('')}`, u: p.u })), [{ n: 'Animated name on the runway', u: { lvl: 7 } }]);
    $('uGrid').innerHTML = U2.map(x => `<div class="card troph${okU(x.u) ? '' : ' off'}"><span class="i">${okU(x.u) ? '✅' : '🔒'}</span><div><b>${esc(x.n)}</b><div class="muted" style="font-size:13px">${okU(x.u) ? 'Unlocked' : 'Unlocks at ' + uText(x.u)}</div></div></div>`).join('');
  }
  function renderHome() {
    $('name').value = LS.get('name', ''); $('nItems').textContent = RW.ITEMS.length;
    const lv = level();
    $('stats').innerHTML = [['Level', lv], ['Wins', P.wins], ['Podiums', P.podiums], ['Walks', P.walks], ['Best', P.best ? P.best.toFixed(2) + '★' : '—'], ['Looks', looks().length]].map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join('');
    const th = pick(RW.THEMES); $('showcase').innerHTML = [RW.randomOutfit(th, .9), clean(LS.get(ME_KEY, null) || RW.randomOutfit(pick(RW.THEMES), .9)), RW.randomOutfit(pick(RW.THEMES), .9)].map((o, i) => RW.render(o, { uid: 'sc' + i, cls: ['p-hip', 'p-power', 'p-peace'][i] })).join('');
  }
  $('name').onchange = e => { LS.set('name', cleanName(e.target.value).trim()); };
  ['oBots', 'oStyle', 'oWalk', 'oVote'].forEach(id => { const v = LS.get(id, null); if (v != null) $(id).value = v; $(id).onchange = e => LS.set(id, e.target.value); });
  $('oMusic').value = String(LS.get('music', 1)); $('oMusic').onchange = e => { LS.set('music', +e.target.value); if (!+e.target.value) stopSong(); };
  $('bSolo').onclick = () => { ac(); startMatch(false); };
  $('bOnline').onclick = () => { ac(); goOnline(); };
  $('bStudio').onclick = () => { ac(); openDress(true); };
  $('bLook').onclick = () => openLookbook(false);
  $('bTrophy').onclick = () => openTrophies();
  $('tBack').onclick = () => { renderHome(); show('home'); };
  document.addEventListener('pointerdown', () => ac(), { once: true });
  renderHome(); show('home');

  if (new URLSearchParams(location.search).get('join') || new URLSearchParams(location.search).get('online')) setTimeout(goOnline, 300);

  /* test hook */
  window.__runway = { get E() { return E; }, U, P, RW, startMatch, act, skip() { if (E && E.host) E.st.endAt = now(); }, wear, openDress, practiceWalk, openLookbook, openTrophies, level };
})();
