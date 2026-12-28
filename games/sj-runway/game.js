/* Runway Rush 3D — rounds (solo / duo / online), CPU models, the 3D dressing room, the runway show, the podium and the lookbook.
   Data: window.RWC (catalog3d.js).  3D: window.RW3D (rw3d.js), ONE shared canvas that moves between the screens (see SPEC-3D.md §5).
   Online: SJNet.lobby, host-authoritative. Messages {rr:…}:
     'a'  client→host action {t,d}: hi, vote, fit, ready, rate, react, tchat (team sticker), need (missing show data)
     's'  host→all state (small: no outfits)          'r'  host→all reaction        'resend' new host → all: send your look again
     'pf' host→teammate: partner look {id,name,bot,round,f}   'tc' host→teammate: team sticker {i,from,name}
     'b'  host→all/one: show data for the current walk / podium {k,d:{f:{id:fit}}} (outfits are only sent here, once)        */
(() => {
  'use strict';
  const C = window.RWC;
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem('rwrush.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('rwrush.' + k, JSON.stringify(v)); return true; } catch { return false; } },
  };
  const now = () => Date.now();
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const clone = o => JSON.parse(JSON.stringify(o));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const HEX = /^#[0-9a-f]{6}$/i;
  const SERVER = /^https?:$/.test(location.protocol);
  function toast(t) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; $('toasts').appendChild(d); setTimeout(() => d.remove(), 2600); }

  /* ================= profile, unlocks, trophies ================= */
  const P = Object.assign({ xp: 0, wins: 0, rounds: 0, walks: 0, podiums: 0, rated: 0, reacts: 0, themes: {}, best: 0, called: 0, duoWalks: 0, duoWins: 0, partnerEdits: 0 }, LS.get('profile', {}));
  if (!P.themes || typeof P.themes !== 'object') P.themes = {};
  const saveP = () => LS.set('profile', P);
  const level = (xp = P.xp) => Math.floor((Math.sqrt(1 + 8 * xp / 100) - 1) / 2) + 1;
  const xpFor = l => 100 * (l - 1) * l / 2;
  const myName = () => (LS.get('name', '') || 'You').slice(0, 18);
  const okU = u => !u || ((!u.lvl || level() >= u.lvl) && (!u.wins || P.wins >= u.wins));
  const uText = u => u.wins ? `${u.wins} win${u.wins > 1 ? 's' : ''}` : `level ${u.lvl}`;
  const inL = (list, v, d) => list.some(x => x[0] === v) ? v : d;
  const okIn = (list, v) => { const e = list.find(x => x[0] === v); return !!e && okU(e[2]); };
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
  /* team quick-chat stickers: 0..5 players can send, 6..8 are CPU partner replies */
  const STICKERS = ['💖 Love it!', '🎨 Match colours?', '👗 Try a dress', '✨ More sparkle', '⏰ Hurry up!', '✅ I\'m ready!', '👍 Got it!', '😍 Obsessed!', '🔥 We look amazing'];
  const DUO_BONUS = 0.25;   // team score = rating average + DUO_BONUS × duo sync (0..1)
  const TROPHIES = [
    { id: 'first', name: 'Debut', desc: 'Walk your first runway', icon: '👠' }, { id: 'win', name: 'Top Model', desc: 'Come 1st in a round', icon: '🥇' }, { id: 'win10', name: 'Supermodel', desc: 'Win 10 rounds', icon: '👑' },
    { id: 'podium10', name: 'Podium Regular', desc: 'Finish top 3 ten times', icon: '🏅' }, { id: 'five', name: 'Flawless', desc: 'Average 4.8★ or more from 3+ ratings', icon: '🌟' }, { id: 'judge', name: "Judge's Pet", desc: 'Walk a look with 95%+ theme fit', icon: '🎯' },
    { id: 'themes12', name: 'Trendsetter', desc: 'Walk 12 different themes', icon: '🗺️' }, { id: 'look25', name: 'Archivist', desc: 'Save 25 looks to your lookbook', icon: '📸' }, { id: 'rate100', name: 'Critic', desc: 'Rate 100 looks', icon: '⭐' },
    { id: 'react100', name: 'Hype Squad', desc: 'Send 100 reactions', icon: '📣' }, { id: 'called', name: 'Called It', desc: 'The theme you voted for wins', icon: '🗳️' }, { id: 'online', name: 'Going Global', desc: 'Play an online round', icon: '🌐' },
    { id: 'lvl5', name: 'Rising Star', desc: 'Reach level 5', icon: '🚀' }, { id: 'lvl10', name: 'Icon', desc: 'Reach level 10', icon: '💎' },
    { id: 'duo', name: 'Dynamic Duo', desc: 'Walk the runway with a partner', icon: '👯' }, { id: 'duowin', name: 'Power Couple', desc: 'Win a duo round', icon: '💞' },
    { id: 'sync90', name: 'Perfectly in Sync', desc: 'Walk a duo look with 90%+ duo sync', icon: '🔗' }, { id: 'duo10', name: 'Besties', desc: 'Walk 10 duo runways', icon: '🫶' },
    { id: 'stylist', name: 'Personal Stylist', desc: 'Restyle your CPU partner', icon: '✂️' }, { id: 'lab', name: 'Colour Lab', desc: 'Give one piece a custom colour, pattern and finish', icon: '🧪' },
  ];
  try { window.SJG && SJG.init('runway', { title: 'Runway Rush', trophies: TROPHIES, vs: false }); } catch {}
  const unlock = id => { try { if (window.SJG && !SJG.has(id)) SJG.unlock(id); } catch {} };
  const hasT = id => { try { return !!(window.SJG && SJG.has(id)); } catch { return false; } };

  /* ================= audio (WebAudio walk songs) ================= */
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
    else if (n === 'pop') tone(t, 660, .08, 'sine', .25, master, 990);
  }
  function playSong(id, secs) {
    stopSong(); if (!audioOn() || !ac() || !(secs > .3)) return; const S = SONGS.find(s => s.id === id) || SONGS[0];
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
      if (st.t >= st.end) clearInterval(st.timer);
    };
    st.timer = setInterval(sched, 40); sched(); song = st;
    out.gain.setValueAtTime(1, Math.max(AC.currentTime, st.end - .6)); out.gain.linearRampToValueAtTime(0.0001, st.end);
  }
  function stopSong() { if (!song) return; clearInterval(song.timer); try { song.out.gain.cancelScheduledValues(AC.currentTime); song.out.gain.setValueAtTime(song.out.gain.value, AC.currentTime); song.out.gain.linearRampToValueAtTime(0.0001, AC.currentTime + .25); const o = song.out; setTimeout(() => o.disconnect(), 400); } catch {} song = null; }

  /* ================= safety: anything from the network or storage goes through here ================= */
  const cleanName = n => String(n || 'Model').replace(/[\u0000-\u001f<>]/g, '').slice(0, 18) || 'Model';
  const songOk = x => SONGS.some(p => p.id === x) ? x : 'house';
  function cleanFit(f) {
    f = f && typeof f === 'object' ? f : {};
    return { o: C.clean(f.o), pose: inL(C.POSES, f.pose, 'hip'), walk: inL(C.WALKS, f.walk, 'classic'), dp: inL(C.DUO_POSES, f.dp, 'highfive'), song: songOk(f.song), fx: inL(C.FX, f.fx, 'none'),
      edits: clamp(Math.round(+f.edits || 0), 0, 999), lvl: clamp(Math.round(+f.lvl || 1), 1, 99) };
  }
  function cleanBlob(d) {
    const out = { f: {} }; if (!d || typeof d !== 'object' || !d.f || typeof d.f !== 'object') return out;
    let n = 0; for (const k of Object.keys(d.f)) { if (++n > 40) break; out.f[String(k).slice(0, 80)] = cleanFit(d.f[k]); }
    return out;
  }
  const isDataImg = s => typeof s === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s);

  /* ================= the shared 3D view ================= */
  const CV = document.createElement('canvas'); CV.className = 'gl';
  let V = null, sceneNow = '', hostEl = null, gfxLow = false;
  function wantLow() { const g = LS.get('gfx', 'auto'); if (g === 'fast') return true; if (g === 'pretty') return false; return Math.min(screen.width || innerWidth, screen.height || innerHeight) <= 520 || (navigator.hardwareConcurrency || 8) <= 4; }
  function glOk() { try { const c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl'); if (!g) return false; const x = g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); return true; } catch { return false; } }
  const G3 = (() => {
    if (!window.RW3D || typeof RW3D.create !== 'function') return 'missing';
    if (!glOk()) return 'nogl';
    try { gfxLow = wantLow(); V = RW3D.create(CV, { low: gfxLow }); if (V && V.ok === false) V = null; return V ? 'ok' : 'fail'; } catch (e) { console.warn('RW3D.create failed', e); V = null; return 'fail'; }
  })();
  /** every RW3D call goes through here: a renderer problem must never break the game */
  function v3(fn, ...a) { if (!V || typeof V[fn] !== 'function') return undefined; try { return V[fn](...a); } catch (e) { console.warn('RW3D.' + fn, e); return undefined; } }
  const ro = window.ResizeObserver ? new ResizeObserver(() => v3('resize')) : null;
  addEventListener('resize', () => v3('resize'));
  /** puts the shared canvas into a screen's .v3d host and switches the scene */
  function attach(id, scene, theme) {
    const h = $(id); if (!h) return;
    if (!V) { h.classList.add('off'); return; }
    if (hostEl !== h) { if (ro && hostEl) ro.unobserve(hostEl); hostEl = h; h.prepend(CV); if (ro) ro.observe(h); v3('resize'); }
    v3('pause', false);
    if (scene && scene !== sceneNow) { sceneNow = scene; v3('scene', scene); }
    if (theme && C.THEME[theme]) v3('setTheme', theme);
  }
  function figOf(id, f, name, extra) { return Object.assign({ id, outfit: f.o, x: 0, z: 0, yaw: 0, pose: f.pose || 'hip', walk: f.walk || 'classic', anim: 'idle', fx: 'none', name: name || '' }, extra || {}); }
  function toJpeg(src, w, h, q = .8) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => { try { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#1a0d28'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h); let out = c.toDataURL('image/jpeg', q); if (out.length > 80000) out = c.toDataURL('image/jpeg', .55); res(out); } catch { res(null); } };
      im.onerror = () => res(null); im.src = src;
    });
  }
  /** a small JPEG of what the view shows now (full-body camera), for the lookbook */
  async function snapView(w = 240, h = 360) {
    if (!V) return null;
    v3('camera', 'orbit', { focus: 'full' }); await wait(340);
    let d = null; try { d = await Promise.resolve(V.snapshot(w, h)); } catch { d = null; }
    if (typeof d !== 'string' || !d.startsWith('data:image')) return null;
    const j = await toJpeg(d, w, h); return isDataImg(j) ? j : null;
  }
  /* item thumbnails: V.thumb(id, colours) lazily, as cards scroll into view; cached for the session */
  const TH = new Map(), thQ = [], thPend = new Set(), thFail = new Map(); let thBusy = 0;
  const thumbCols = it => Object.assign([it.a, it.b], { a: it.a, b: it.b, p: it.p, f: it.f });
  function putThumb(el, url) { const im = new Image(); im.alt = ''; im.decoding = 'async'; im.src = url; el.textContent = ''; el.appendChild(im); }
  function applyThumb(id) { const u = TH.get(id); if (!u) return; document.querySelectorAll(`.pic[data-t="${id}"]`).forEach(el => { if (!el.querySelector('img')) putThumb(el, u); }); }
  function wantThumb(el) { const id = el.dataset.t; if (TH.has(id)) { if (!el.querySelector('img')) putThumb(el, TH.get(id)); return; } if ((thFail.get(id) || 0) >= 3 || thPend.has(id) || thQ.includes(id)) return; thQ.push(id); pumpThumbs(); }
  function pumpThumbs() {
    while (V && thBusy < 2 && thQ.length) {
      const id = thQ.shift(); if (TH.has(id)) { applyThumb(id); continue; } const it = C.BY_ID[id]; if (!it || thPend.has(id)) continue;
      thPend.add(id); thBusy++;
      let p; try { p = Promise.resolve(V.thumb(id, thumbCols(it))); } catch (e) { p = Promise.reject(e); }
      Promise.race([p, wait(12000).then(() => { throw new Error('thumb timeout'); })])
        .then(url => { if (isDataImg(url)) { TH.set(id, url); applyThumb(id); } else thFail.set(id, (thFail.get(id) || 0) + 1); })
        .catch(() => thFail.set(id, (thFail.get(id) || 0) + 1))
        .finally(() => { thPend.delete(id); thBusy--; pumpThumbs(); });
    }
  }
  const io = window.IntersectionObserver ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); wantThumb(e.target); } }), { root: $('dGrid'), rootMargin: '160px' }) : null;

  /* ================= screens ================= */
  const SCREENS = ['home', 'vote', 'dress', 'runway', 'results', 'lookbook', 'trophies'];
  let cur = 'home';
  function show(id) {
    if (cur === 'runway' && id !== 'runway') { stopSong(); stopWalk(); }
    cur = id; SCREENS.forEach(s => $(s).hidden = s !== id);
    if (id === 'vote' || id === 'trophies') v3('pause', true);
  }

  /* ================= the match engine (host-authoritative; solo = you are the host) ================= */
  const BOT_NAMES = ['Aria', 'Blaze', 'Coco', 'Dante', 'Echo', 'Fifi', 'Gigi', 'Harlow', 'Indigo', 'Jade', 'Kai', 'Lux', 'Milo', 'Nova', 'Opal', 'Pixie', 'Quinn', 'Raven', 'Sable', 'Tilly', 'Uma', 'Vex', 'Wren', 'Xena', 'Yuki', 'Zara', 'Bijou', 'Cosmo', 'Dazzle', 'Ember'];
  let E = null;   // { online, host, me, net, st, priv, blob }
  const WS = LS.get('walkset', {}) || {};
  const U = {
    o: null, pose: okIn(C.POSES, WS.pose) ? WS.pose : 'hip', walk: okIn(C.WALKS, WS.walk) ? WS.walk : 'classic', dp: okIn(C.DUO_POSES, WS.dp) ? WS.dp : 'highfive',
    song: SONGS.some(s => s.id === WS.song && okU(s)) ? WS.song : 'house', fx: okIn(C.FX, WS.fx) ? WS.fx : 'sparkle',
    edits: 0, ready: false, vote: null, rates: {}, phaseKey: '', walkKey: '', studio: false, hist: [], redo: [], cat: 'top', practice: false, sentAt: 0,
    edit: 'me', pf: null, blob: null, anim: 'idle', fxPrev: false, cam: 'full', mode: LS.get('mode', 'solo') === 'duo' ? 'duo' : 'solo', snapImg: null, snapRound: -1, podKey: '',
  };
  function cfgFromUI() {
    const q = $('oQuick').checked;
    return { bots: +$('oBots').value, style: q ? 45 : +$('oStyle').value, walk: q ? 6 : +$('oWalk').value, vote: q ? 8 : +$('oVote').value, res: q ? 8 : 14, duo: U.mode === 'duo', quick: q };
  }
  let botN = 0;
  function newPlayer(id, name, bot) { return { id, name: cleanName(name), bot: !!bot, wins: 0, pts: 0, ready: false, team: null, sk: bot ? +rand(.05, .9).toFixed(2) : 0, bias: bot ? +rand(-.45, .35).toFixed(2) : 0 }; }
  function addBot() { const used = new Set(E.st.players.map(p => p.name)); const n = shuffle(BOT_NAMES).find(x => !used.has(x)) || ('Model ' + (botN + 1)); const p = newPlayer('bot' + (botN++), n, true); E.st.players.push(p); return p; }
  function startMatch(online, net) {
    const cfg = cfgFromUI(); const me = online ? net.me.id : 'me';
    if (online && net.room && net.room.mode) cfg.duo = /duo/i.test(net.room.mode);
    botN = 0;
    E = { online, host: online ? net.isHost : true, me, net, blob: null, blobN: 0, priv: { fits: {}, ratings: {}, bot: {}, units: {} },
      st: { v: 0, round: 0, phase: 'idle', endAt: 0, cfg, opts: [], votes: {}, theme: null, players: [], teams: [], order: [], wi: -1, walk: null, results: null, skipped: [], last: [], bk: '' } };
    U.rates = {}; U.phaseKey = ''; U.walkKey = ''; U.pf = null; U.blob = null; U.podKey = '';
    if (E.host) {
      E.st.players.push(newPlayer(me, myName(), false));
      if (online) net.players().forEach(m => { if (m.id !== me) E.st.players.push(newPlayer(m.id, m.display, false)); });
      const humans = E.st.players.length, nb = online ? Math.max(0, Math.min(cfg.bots, 4 - humans)) : cfg.bots;
      E.botTarget = nb; for (let i = 0; i < nb; i++) addBot();
      startVote();
    } else { show('vote'); $('vCards').innerHTML = '<div class="muted">Waiting for the host…</div>'; $('vTeams').innerHTML = ''; }
  }
  const pl = id => E && E.st.players.find(p => p.id === id);
  const teamOf = id => E && E.st.teams.find(t => t.m.includes(id));
  const unitName = u => { const t = E.st.teams.find(x => x.id === u); if (t) return t.n; const p = pl(u); return p ? p.name : ''; };
  function partnerId() { if (!E) return null; const t = teamOf(E.me); return t ? (t.m.find(x => x !== E.me) || null) : null; }
  function setPhase(ph, secs) { const st = E.st; st.phase = ph; st.endAt = now() + secs * 1000; publish(); }
  /** duo: pair humans in join order, the odd one gets a CPU partner, the bots pair up */
  function pairTeams() {
    const st = E.st; st.players.forEach(p => p.team = null); st.teams = [];
    if (!st.cfg.duo) return;
    if (st.players.length % 2) {
      const bots = st.players.filter(p => p.bot);
      if (bots.length > (E.botTarget || 0)) st.players.splice(st.players.indexOf(bots[bots.length - 1]), 1); else addBot();
    }
    const seq = st.players.filter(p => !p.bot).concat(st.players.filter(p => p.bot));
    for (let i = 0; i < seq.length; i += 2) {
      const a = seq[i], b = seq[i + 1], t = { id: 't' + (i / 2), m: b ? [a.id, b.id] : [a.id], n: b ? `${a.name} & ${b.name}` : a.name };
      a.team = t.id; if (b) b.team = t.id; st.teams.push(t);
    }
  }
  function botFit(p, th) {
    const ok = l => l.filter(x => !x[2]);   // CPU models stick to the starter moves
    return { o: C.randomOutfit(th, p.sk), pose: pick(C.POSES)[0], walk: pick(C.WALKS)[0], dp: pick(ok(C.DUO_POSES))[0], song: pick(SONGS).id, fx: pick(C.FX.slice(1))[0], edits: 9, lvl: 1 + Math.floor(p.sk * 8) };
  }
  function startVote() {
    const st = E.st; st.round++; st.votes = {}; st.results = null; st.walk = null; st.theme = null; st.skipped = []; st.fastV = false; st.bk = '';
    st.opts = shuffle(C.THEMES.filter(t => !st.last.includes(t.id))).slice(0, 4).map(t => t.id);
    st.players.forEach(p => { p.ready = false; p.readyAt = 0; });
    pairTeams();
    E.priv = { fits: {}, ratings: {}, bot: {}, units: {} };
    st.players.filter(p => p.bot).forEach(p => { E.priv.bot[p.id] = { voteAt: now() + rand(1.5, st.cfg.vote * 800) }; });
    setPhase('vote', st.cfg.vote);
  }
  function sendBotPartnerLooks() {
    for (const t of E.st.teams) for (const hid of t.m) { const h = pl(hid); if (!h || h.bot) continue; for (const bid of t.m) { const b = pl(bid); if (b && b.bot) sendPF(hid, bid); } }
  }
  function startStyle() {
    const st = E.st; const counts = {}; Object.values(st.votes).forEach(t => counts[t] = (counts[t] || 0) + 1);
    const top = Math.max(0, ...Object.values(counts)); const best = st.opts.filter(t => (counts[t] || 0) === top);
    st.theme = pick(best.length ? best : st.opts); st.last = [st.theme].concat(st.last).slice(0, 8);
    const th = C.THEME[st.theme];
    st.players.filter(p => p.bot).forEach(p => { E.priv.fits[p.id] = botFit(p, th); E.priv.bot[p.id] = { readyAt: now() + st.cfg.style * 1000 * rand(.3, .92) }; });
    st.shortened = false;
    sendBotPartnerLooks();
    setPhase('style', st.cfg.style);
  }
  const validFit = p => { const f = E.priv.fits[p.id]; return !!(f && f.o && (p.bot || p.ready || (f.edits || 0) >= 2) && (f.o.slots.top || f.o.slots.dress)); };
  function startWalks() {
    const st = E.st; st.skipped = []; const units = {}, order = [];
    if (st.cfg.duo && st.teams.length) {
      for (const t of st.teams) {
        const mem = t.m.map(pl).filter(Boolean); if (!mem.length) continue;
        const humans = mem.filter(p => !p.bot);
        if (humans.length && !humans.some(validFit)) { st.skipped.push(t.n); continue; }
        const ids = mem.filter(validFit).sort((a, b) => a.bot - b.bot).map(p => p.id);
        mem.filter(p => !p.bot && !validFit(p)).forEach(p => st.skipped.push(p.name));
        if (ids.length) { units[t.id] = ids; order.push(t.id); }
      }
    } else for (const p of st.players) { if (validFit(p)) { units[p.id] = [p.id]; order.push(p.id); } else st.skipped.push(p.name); }
    E.priv.units = units; st.order = shuffle(order); st.wi = -1; nextWalk();
  }
  function unitFitV(ids) {
    const th = E.st.theme, fs = ids.map(id => C.fit(E.priv.fits[id].o, th)), avg = fs.reduce((s, x) => s + x, 0) / fs.length;
    return ids.length < 2 ? avg : avg * .8 + C.duoFit(E.priv.fits[ids[0]].o, E.priv.fits[ids[1]].o, th) * .2;
  }
  /** bots that had not rated the current walk yet do it now (so skipping a walk never costs ratings) */
  function flushBots() {
    const w = E.st.walk; if (!w || E.st.phase !== 'walk') return;
    for (const p of E.st.players) { const b = E.priv.bot[p.id]; if (p.bot && b && b.rateAt && b.rateU === w.u) { E.priv.ratings[w.u][p.id] = b.rateV; b.rateAt = 0; } }
  }
  function setBlob(kind, d) { E.blobN++; E.blob = { k: E.st.round + ':' + kind + ':' + E.blobN, d }; E.st.bk = E.blob.k; U.blob = E.blob; if (E.online && E.net) E.net.send({ rr: 'b', k: E.blob.k, d }, 'all'); }
  function nextWalk() {
    flushBots();
    const st = E.st; st.wi++;
    const alive = u => (E.priv.units[u] || []).some(id => pl(id));
    while (st.wi < st.order.length && !alive(st.order[st.wi])) st.wi++;
    if (st.wi >= st.order.length) return finishRound();
    const u = st.order[st.wi], ids = E.priv.units[u].filter(id => pl(id)), fits = {}; ids.forEach(id => fits[id] = E.priv.fits[id]);
    const lead = fits[ids[0]], dur = Math.round((st.cfg.walk + (ids.length > 1 ? 1.5 : 0)) * 1000);
    setBlob('w', { f: fits });
    st.walk = { u, k: E.blob.k, ids, names: ids.map(id => pl(id).name), name: unitName(u), dp: lead.dp, dur };
    E.priv.ratings[u] = E.priv.ratings[u] || {};
    const fitv = unitFitV(ids);
    st.players.filter(b => b.bot && !ids.includes(b.id)).forEach(b => {
      const v = clamp(Math.round(1 + 4 * Math.pow(fitv, 1.8) + (Math.random() + Math.random() - 1) * 1.1 + b.bias), 1, 5);
      E.priv.bot[b.id] = Object.assign(E.priv.bot[b.id] || {}, { rateU: u, rateAt: now() + dur * rand(.3, .85), rateV: v, reactAt: Math.random() < .45 ? now() + dur * rand(.35, .8) : 0, reactE: v >= 4 ? pick(['🔥', '😍', '👏', '💅', '✨', 'Slay!', 'Iconic', 'Love it']) : pick(['👏', '✨', '👀']) });
    });
    setPhase('walk', dur / 1000);
  }
  function finishRound() {
    const st = E.st, R = E.priv.ratings, th = st.theme;
    const byRater = {}; for (const m in R) for (const r in R[m]) (byRater[r] = byRater[r] || []).push(R[m][r]);
    const weight = {}; for (const r in byRater) { const a = byRater[r]; weight[r] = (a.length >= 3 && a.every(v => v === 1)) ? .25 : (a.length >= 4 && a.every(v => v === 5)) ? .6 : 1; }   // anti-troll
    const res = st.order.filter(u => (E.priv.units[u] || []).some(id => pl(id))).map(u => {
      const ids = E.priv.units[u].filter(id => pl(id)), mem = ids.map(pl), fits = ids.map(id => E.priv.fits[id]);
      const fitv = fits.reduce((s, f) => s + C.fit(f.o, th), 0) / fits.length;
      let vs = Object.entries(R[u] || {}).filter(([r]) => !ids.includes(r)).map(([r, v]) => ({ v, w: weight[r] || 1 })).sort((a, b) => a.v - b.v);
      const n = vs.length; if (n >= 5) vs = vs.slice(1, -1);   // trimmed mean
      const sw = vs.reduce((s, x) => s + x.w, 0); const avg = sw ? vs.reduce((s, x) => s + x.v * x.w, 0) / sw : 1 + 4 * Math.pow(fitv, 1.8);
      const sync = ids.length > 1 ? C.duoFit(fits[0].o, fits[1].o, th) : 0, bonus = ids.length > 1 ? DUO_BONUS * sync : 0;
      return { u, ids, name: unitName(u), names: mem.map(p => p.name), bot: mem.every(p => p.bot), avg: Math.round(avg * 100) / 100, bonus: Math.round(bonus * 100) / 100, score: Math.round((avg + bonus) * 100) / 100,
        n, fit: Math.round(fitv * 100), sync: Math.round(sync * 100), ready: Math.min(...mem.map(p => p.readyAt || 9e15)) };
    });
    res.sort((a, b) => b.score - a.score || b.fit - a.fit || b.n - a.n || a.ready - b.ready);   // tie-breakers: theme fit, more ratings, ready first
    res.forEach((r, i) => { r.place = i + 1; delete r.ready; r.ids.forEach(id => { const p = pl(id); if (i === 0) p.wins++; p.pts += Math.round(r.score * 10) + ([30, 20, 10][i] || 0); }); });
    const pod = {}; res.slice(0, 3).forEach(r => r.ids.forEach(id => { const f = E.priv.fits[id]; pod[id] = { o: f.o, pose: f.pose, walk: f.walk, dp: f.dp, fx: f.fx }; }));
    st.walk = null; st.results = res; setBlob('po', { f: pod });
    setPhase('results', st.cfg.res || 14);
  }

  /* host tick */
  setInterval(() => {
    if (!E || !E.host) return; const st = E.st, t = now(), B = E.priv.bot;
    if (st.phase === 'vote') {
      if (!E.online && st.votes[E.me] && !st.fastV) { st.fastV = true; st.players.forEach(p => { if (B[p.id]) B[p.id].voteAt = t; }); st.endAt = Math.min(st.endAt, t + 1300); }
      st.players.filter(p => p.bot).forEach(p => { const b = B[p.id]; if (b && b.voteAt && t >= b.voteAt && !st.votes[p.id]) { st.votes[p.id] = Math.random() < .5 && Object.values(st.votes).length ? pick(Object.values(st.votes)) : pick(st.opts); publish(); } });
      if (st.players.every(p => st.votes[p.id]) && st.endAt - t > 1500) { st.endAt = t + 1500; publish(); }
      if (t >= st.endAt) startStyle();
    } else if (st.phase === 'style') {
      st.players.filter(p => p.bot).forEach(p => { const b = B[p.id]; if (b && !p.ready && t > b.readyAt) { p.ready = true; p.readyAt = t; publish(); } });
      const humans = st.players.filter(p => !p.bot), soon = E.online ? 3500 : 1500;
      if (!st.shortened && humans.length && humans.every(p => p.ready) && st.endAt - t > soon + 500) { st.shortened = true; st.players.forEach(p => { if (!p.ready) { p.ready = true; p.readyAt = t; } }); st.endAt = t + soon; publish(); }
      if (t >= st.endAt) setPhase('prep', 2.2);
    } else if (st.phase === 'prep') { if (t >= st.endAt) startWalks(); }
    else if (st.phase === 'walk') {
      const w = st.walk;
      if (w) st.players.filter(p => p.bot && !w.ids.includes(p.id)).forEach(p => { const b = B[p.id]; if (!b) return; if (b.rateAt && b.rateU === w.u && t > b.rateAt) { E.priv.ratings[w.u][p.id] = b.rateV; b.rateAt = 0; } if (b.reactAt && t > b.reactAt) { b.reactAt = 0; reaction(p.id, b.reactE); } });
      if (!w || !w.ids.some(id => pl(id)) || t >= st.endAt) nextWalk();
    } else if (st.phase === 'results') { if (t >= st.endAt) startVote(); }
    if (E.online && t - (E.lastPub || 0) > 1000) publish();
  }, 200);

  /* actions — everything a player does goes through the host */
  function act(t, d) { if (!E) return; if (E.host) hostAct(E.me, t, d); else if (E.net) E.net.send({ rr: 'a', t, d }); }
  function hostAct(from, t, d) {
    const st = E.st; let p = pl(from);
    if (t === 'hi') {
      if (!p) { p = newPlayer(from, d && d.name, false); st.players.push(p); lateJoin(p); } else { p.name = cleanName(d && d.name); st.teams.forEach(t => { if (t.m.includes(from)) t.n = t.m.map(id => (pl(id) || {}).name || '').join(' & '); }); }
      publish(); return;
    }
    if (!p) return;
    if (t === 'vote' && st.phase === 'vote' && st.opts.includes(d)) { st.votes[from] = d; publish(); }
    else if (t === 'fit' && (st.phase === 'style' || st.phase === 'prep') && d && typeof d === 'object') {
      if (d.for != null) {   // a player restyles their CPU partner
        const b = pl(d.for), tm = teamOf(from); if (!b || !b.bot || !tm || !tm.m.includes(b.id)) return;
        E.priv.fits[b.id] = Object.assign(cleanFit(d), { edits: 9, lvl: 1 + Math.floor(b.sk * 8) });
      } else { E.priv.fits[from] = cleanFit(d); relayPartner(from); }
    }
    else if (t === 'ready' && st.phase === 'style') { p.ready = !!d; p.readyAt = d ? now() : 0; publish(); }
    else if (t === 'rate' && st.phase === 'walk' && d && st.walk && d.m === st.walk.u && !st.walk.ids.includes(from)) { const v = Math.round(+d.v); if (v >= 1 && v <= 5) E.priv.ratings[d.m][from] = v; }
    else if (t === 'react' && ALL_REACTS.has(d)) { if (now() - (p.lastReact || 0) < 350) return; p.lastReact = now(); reaction(from, d); }
    else if (t === 'tchat' && Number.isInteger(d) && d >= 0 && d < 6) {
      if (now() - (p.lastChat || 0) < 700) return; p.lastChat = now();
      const tm = teamOf(from); if (!tm) return;
      for (const mid of tm.m) { if (mid === from) continue; const m = pl(mid); if (!m) continue;
        if (m.bot) setTimeout(() => { if (E && pl(mid)) sendTo(from, { rr: 'tc', i: 6 + Math.floor(Math.random() * 3), from: mid, name: m.name }); }, rand(800, 1600));
        else sendTo(mid, { rr: 'tc', i: d, from, name: p.name }); }
    }
    else if (t === 'need' && E.blob && d === E.blob.k && from !== E.me) { if (now() - (p.lastNeed || 0) < 800) return; p.lastNeed = now(); E.net.send({ rr: 'b', k: E.blob.k, d: E.blob.d }, from); }
  }
  function sendTo(id, m) { if (id === E.me) onMsg(m, E.me); else if (E.online && E.net) E.net.send(m, id); }
  /** host: a player's look changed — their (human) teammate sees it live */
  function relayPartner(from) { const tm = teamOf(from); if (!tm) return; for (const mid of tm.m) { const m = pl(mid); if (mid !== from && m && !m.bot) sendPF(mid, from); } }
  function sendPF(to, of) { const f = E.priv.fits[of], p = pl(of); if (!f || !p) return; sendTo(to, { rr: 'pf', id: of, name: p.name, bot: p.bot, round: E.st.round, f: { o: f.o, pose: f.pose, walk: f.walk, dp: f.dp, song: f.song, fx: f.fx } }); }
  /** a player who arrives mid-match: in duo shows they get a CPU partner straight away */
  function lateJoin(p) {
    const st = E.st; if (!st.cfg.duo || !['vote', 'style'].includes(st.phase)) return;
    const b = addBot(), t = { id: 't' + (st.teams.length + now() % 1000), m: [p.id, b.id], n: `${p.name} & ${b.name}` };
    p.team = b.team = t.id; st.teams.push(t);
    if (st.phase === 'style') { E.priv.fits[b.id] = botFit(b, C.THEME[st.theme]); b.ready = true; b.readyAt = now(); setTimeout(() => { if (E && pl(p.id)) sendPF(p.id, b.id); }, 400); }
    else E.priv.bot[b.id] = { voteAt: now() + 1000 };
  }
  function reaction(from, e) { const p = pl(from); const m = { rr: 'r', e, from, name: p ? p.name : '' }; if (E.online && E.net) E.net.send(m, 'all'); showReaction(m); }

  /* publishing state (no outfits in here — those travel once, in 'b' and 'pf') */
  let pubQ = 0;
  function publish() {
    if (!E || !E.host) return; E.st.v++;
    if (E.online && E.net && !pubQ) pubQ = setTimeout(() => { pubQ = 0; if (!E || !E.net) return; E.lastPub = now(); E.net.send({ rr: 's', s: Object.assign({}, E.st, { left: E.st.endAt - now(), endAt: 0 }) }, 'all'); }, 60);
    onState();
  }

  /* ================= online ================= */
  function onMsg(d, from) {
    if (!d || typeof d !== 'object' || !E) return;
    if (d.rr === 'a' && E.host) hostAct(from, d.t, d.d);
    else if (d.rr === 's' && !E.host && d.s && typeof d.s === 'object' && Array.isArray(d.s.players)) {
      const s = d.s; s.endAt = now() + (+s.left || 0); if (!Array.isArray(s.teams)) s.teams = []; if (!Array.isArray(s.order)) s.order = []; if (!s.cfg || typeof s.cfg !== 'object') s.cfg = {};
      E.st = s; onState();
    }
    else if (d.rr === 'r' && !E.host) { if (ALL_REACTS.has(d.e)) showReaction({ e: d.e, from: d.from, name: cleanName(d.name) }); }
    else if (d.rr === 'resend' && !E.host) { sendFit(true); if (U.pf && U.pf.bot) sendPartnerFit(true); }
    else if (d.rr === 'b' && (from === E.me || !E.host)) { if (typeof d.k === 'string' && d.k.length < 60) { U.blob = { k: d.k, d: cleanBlob(d.d) }; onState(); } }
    else if (d.rr === 'pf' && (from === E.me || !E.host)) onPF(d);
    else if (d.rr === 'tc' && (from === E.me || !E.host)) {
      if (d.i === -1) { if (U.pf) { U.pf = null; U.edit = 'me'; if (cur === 'dress' && !U.studio) { renderDressHead(); renderTabs(); syncCats(); renderPane(); refreshFigs(); meters(); } } toast('Your partner left — you’ll walk solo'); }
      else if (Number.isInteger(d.i) && STICKERS[d.i]) bubble(STICKERS[d.i], cleanName(d.name), 'r');
    }
  }
  async function goOnline() {
    if (!SERVER) { toast('Online needs SanjivramOS — open Runway Rush from the OS'); return; }
    let net;
    const modes = U.mode === 'duo' ? ['Duo runway', 'Solo runway'] : ['Solo runway', 'Duo runway'];
    try { if (!window.SJNet) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = '../sj-gamekit/net.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); net = await SJNet.lobby({ game: 'runway', gameName: 'Runway Rush 3D', max: 15, min: 1, modes, settings: { hostGrace: 20000 } }); }
    catch (e) { return; }
    if (!net) return;
    unlock('online');
    startMatch(true, net);
    net.on('m', (d, from) => onMsg(d, from));
    net.on('peer-left', d => {
      if (!E || !E.host) return; const raw = d && (d.uid != null ? d.uid : d.user && d.user.id); const st = E.st; if (raw == null) return;
      const gone = st.players.find(p => String(p.id) === String(raw)); if (!gone) return; const id = gone.id;
      st.players = st.players.filter(p => p !== gone);
      st.teams.forEach(t => { if (t.m.includes(id)) { t.m = t.m.filter(x => x !== id); const p = pl(t.m[0]); if (p) { t.n = p.name; if (!p.bot) sendTo(p.id, { rr: 'tc', i: -1 }); } } });
      st.teams = st.teams.filter(t => t.m.length);
      publish();
    });
    net.on('host', d => {
      if (!E) return; const was = E.host; E.host = d && d.host === E.me;
      if (E.host && !was) {
        toast('You are the host now'); const st = E.st, th = C.THEME[st.theme];
        E.priv = { fits: {}, ratings: {}, bot: {}, units: {} }; E.blob = null; E.blobN = 100;
        if (U.o) E.priv.fits[E.me] = cleanFit(fitMsg());
        st.players.filter(p => p.bot).forEach(p => { E.priv.fits[p.id] = botFit(p, th); E.priv.bot[p.id] = { voteAt: now() + 1000, readyAt: now() + 3000 }; });
        if (U.pf && U.pf.bot && E.priv.fits[U.pf.id]) E.priv.fits[U.pf.id] = Object.assign(cleanFit(U.pf.f), { edits: 9 });
        st.endAt = now() + Math.max(3000, st.endAt - now()); E.net.send({ rr: 'resend' }, 'all');
        if (st.phase === 'walk' || st.phase === 'results' || st.phase === 'prep') { st.results = st.results || []; setPhase('results', 6); } else publish();
      }
    });
    net.on('closed', () => toast('Disconnected from the room'));
    if (!E.host) net.send({ rr: 'a', t: 'hi', d: { name: myName() } });
  }
  function leave() { if (E && E.net) try { E.net.leave(); } catch {} E = null; stopSong(); stopWalk(); U.pf = null; U.practice = false; renderHome(); show('home'); }

  /* ================= state → UI ================= */
  let needAt = 0;
  function needBlob(k) { if (!E || E.host || now() - needAt < 1200) return; needAt = now(); act('need', k); }
  function onState() {
    if (!E || U.practice) return; const st = E.st; const key = st.round + ':' + st.phase;
    if (U.pf && !E.host) { const pid = partnerId(); if (pid && U.pf.id !== pid) U.pf = null; }
    if (key !== U.phaseKey) { U.phaseKey = key; enterPhase(st.phase); }
    if (st.phase === 'vote') renderVote();
    else if (st.phase === 'style') { renderWho('dWho'); if (cur === 'dress') renderTabs(); }
    else if (st.phase === 'walk' && st.walk) {
      const wk = st.walk.k;
      if (wk !== U.walkKey) { if (U.blob && U.blob.k === wk) { U.walkKey = wk; startRunway(st.walk, U.blob.d.f); } else needBlob(wk); }
      renderQueue(); renderSkip();
    } else if (st.phase === 'results') { if (cur === 'results' && U.podKey !== st.bk) { if (U.blob && U.blob.k === st.bk) drawPodium(); else if (st.bk) needBlob(st.bk); } }
  }
  function enterPhase(ph) {
    const st = E.st;
    if (ph === 'vote') { U.vote = null; show('vote'); $('vRound').textContent = `Round ${st.round}${st.cfg.duo ? ' · 👯 duo' : ''}${E.online ? ' · online' : ''}`; renderVote(true); }
    else if (ph === 'style') { U.ready = false; U.edits = 0; openDress(false); }
    else if (ph === 'prep') {
      sendFit(true); if (U.pf && U.pf.bot) sendPartnerFit(true);
      const go = () => { if (E && (E.st.phase === 'prep' || E.st.phase === 'walk') && cur !== 'runway') { show('runway'); runwayIntro(); onState(); } };
      if (cur === 'dress' && V) { const r = st.round; snapView().then(img => { U.snapImg = img; U.snapRound = r; go(); }); setTimeout(go, 1500); } else go();
    }
    else if (ph === 'walk') { if (cur !== 'runway') { show('runway'); runwayIntro(); } }
    else if (ph === 'results') { stopSong(); stopWalk(); showResults(); }
  }
  /* timers */
  setInterval(() => {
    if (!E) return; const st = E.st, left = Math.max(0, Math.ceil((st.endAt - now()) / 1000));
    const tot = { vote: st.cfg.vote, style: st.cfg.style, walk: (st.walk && st.walk.dur / 1000) || st.cfg.walk, results: st.cfg.res || 14, prep: 2.2 }[st.phase] || 1;
    if (st.phase === 'vote') { $('vTimer').textContent = left; $('vTimer').classList.toggle('low', left <= 3); $('vBar').style.width = (100 * Math.max(0, st.endAt - now()) / (tot * 1000)) + '%'; }
    if (st.phase === 'style' && !U.studio) { $('dTimer').textContent = left >= 60 ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : left; $('dTimer').classList.toggle('low', left <= 10); if (left <= 5 && left > 0 && left !== U.lastTick) { U.lastTick = left; sfx('tick'); } }
    if (st.phase === 'walk') $('rTimer').textContent = left;
    if (st.phase === 'results') { $('resTimer').textContent = left; $('resNext').textContent = `Next theme vote in ${left}s`; }
  }, 250);

  /* ---------- vote ---------- */
  const shade = (h, k) => { const n = parseInt(String(h).slice(1), 16) || 0; const f = v => clamp(Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k), 0, 255); return '#' + [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join(''); };
  const RAINBOW = ['#e11d48', '#ff7a00', '#ffe14d', '#22c55e', '#2b4cdb', '#7b2cff'];
  function themeGrad(th) { const c = th.colors || RAINBOW; return [c[0], c[Math.min(c.length - 1, 2)] || c[0]]; }
  function renderVote(full) {
    const st = E.st, counts = {}; Object.values(st.votes).forEach(t => counts[t] = (counts[t] || 0) + 1);
    if (full || !$('vCards').querySelector('.vcard')) {
      $('vCards').innerHTML = st.opts.map(id => { const th = C.THEME[id]; if (!th) return ''; const [a, b] = themeGrad(th); return `<button class="vcard" data-t="${id}" style="--c1:${shade(a, -.15)};--c2:${shade(b, -.35)}"><span class="votes" data-v="${id}">0</span><div class="e">${th.e}</div><div class="n">${esc(th.n)}</div><div class="b">${esc(th.blurb)}</div><div class="sw">${(th.colors || RAINBOW).map(c => `<i style="background:${c}"></i>`).join('')}</div></button>`; }).join('');
      $('vCards').querySelectorAll('.vcard').forEach(b => b.onclick = () => { U.vote = b.dataset.t; sfx('click'); act('vote', U.vote); $('vCards').querySelectorAll('.vcard').forEach(x => x.classList.toggle('mine', x === b)); });
    }
    st.opts.forEach(id => { const el = $('vCards').querySelector(`[data-v="${id}"]`); if (el) el.textContent = (counts[id] || 0) + ' vote' + ((counts[id] || 0) === 1 ? '' : 's'); });
    $('vWho').innerHTML = st.players.map(p => `<span class="pill${st.votes[p.id] ? ' ok' : ''}">${p.bot ? '🤖' : '👤'} ${esc(p.name)}</span>`).join('');
    const mt = teamOf(E.me);
    $('vTeams').innerHTML = st.cfg.duo ? (mt ? `<span class="pill" style="border-color:var(--pink)">👯 Your duo: ${esc(mt.n)}</span>` : '') + st.teams.filter(t => t !== mt).map(t => `<span class="pill">👯 ${esc(t.n)}</span>`).join('') : '';
  }
  function renderWho(el) { const st = E.st; $(el).innerHTML = st.players.length > 1 ? st.players.map(p => `<span class="pill${p.ready ? ' ok' : ''}" title="${p.ready ? 'Ready' : 'Styling…'}">${p.ready ? '✓' : '✂️'} ${esc(p.name)}</span>`).join('') : ''; }

  /* ================= dressing room ================= */
  const CATS = C.SLOTS.concat([{ id: 'walk', n: 'Walk & pose', e: '🎬' }]);
  const ITEM_SLOTS = new Set(C.ITEMS.map(i => i.s));
  const slotE = s => (C.SLOTS.find(x => x.id === s) || {}).e || '✨';
  const slotN = s => (C.SLOTS.find(x => x.id === s) || {}).n || s;
  const EYEC = ['#5b3a1e', '#3e2618', '#8a5a2b', '#a0663a', '#2b6cb0', '#4a90d9', '#8fd3ff', '#3f8f4f', '#7a8a3a', '#6b7280', '#7b2cff', '#c0392b', '#14b8a6', '#e8b923'];
  const LIPS = ['#d77a7a', '#e8799a', '#c0392b', '#9f1239', '#ff6ec7', '#ff7f6e', '#b86b4b', '#e6a58f', '#7a4a2a', '#5b1a6b', '#7b2cff', '#141417', '#ffc8dd', '#2b4cdb'];
  const BLUSH = ['#ff8fab', '#ffb3a7', '#e8799a', '#ff6ec7', '#ffa94d', '#c8a2ff', '#e6a58f'];
  const MARKS = [['', 'None'], ['freckles', 'Freckles'], ['stars', 'Face gems'], ['heart', 'Heart']];
  const curTheme = () => U.studio ? C.THEME[$('dThemePick').value] : (E && C.THEME[E.st.theme]);
  const T = () => U.edit === 'partner' && U.pf ? U.pf.f : U;   // the look being edited: has o, pose, walk, dp, song, fx
  const canEdit = () => U.edit === 'me' || !!(U.pf && U.pf.bot);
  const duoOn = () => !!U.pf;
  function randomStart() { const o = C.randomOutfit(pick(C.THEMES), .8); return o; }
  function openDress(studio, outfit, keep) {
    U.studio = studio;
    if (!keep) { U.hist = []; U.redo = []; U.edit = 'me'; }
    U.o = C.clean(outfit || LS.get('outfit3d', null) || randomStart());
    if (studio) { if (!keep) U.pf = LS.get('studioDuo', 0) ? studioPartner() : null; }
    else if (U.pf && (!E || U.pf.round !== E.st.round || U.pf.id !== partnerId())) U.pf = null;
    if (!U.pf) U.edit = 'me';
    show('dress');
    const th = curTheme();
    $('dTimer').hidden = studio; $('dReady').hidden = studio; $('dBack').hidden = !studio; $('dPractice').hidden = !studio; $('dThemePick').hidden = !studio; $('dWho').innerHTML = '';
    $('dReady').textContent = "I'm ready"; $('dReady').classList.add('pri');
    if (studio && !$('dThemePick').options.length) { $('dThemePick').innerHTML = C.THEMES.map(t => `<option value="${t.id}">Judge vs ${t.e} ${esc(t.n)}</option>`).join(''); const lt = LS.get('studioTheme', null); if (C.THEME[lt]) $('dThemePick').value = lt; }
    attach('dView', 'dress', (curTheme() || th || C.THEMES[0]).id); v3('camera', 'orbit', { focus: U.cam = 'full' });
    renderDressHead(); renderTabs(); renderCats(); renderPane(); refreshFigs(); meters();
    if (!studio) { sendFit(true); renderWho('dWho'); }
  }
  function studioPartner() { const f = LS.get('partner3d', null); return { id: 'cpu', name: 'Partner', bot: true, round: -1, f: cleanFit(f && f.o ? f : { o: C.randomOutfit(curTheme() || C.THEMES[0], .8) }) }; }
  function renderDressHead() {
    const th = curTheme(), pid = U.pf && !U.studio ? U.pf : null;
    $('dTheme').textContent = (th ? th.e + ' ' + th.n : 'Style studio') + (pid ? ` · 👯 with ${pid.name}` : '');
    $('dTheme').title = th ? th.blurb : '';
  }
  function renderTabs() {
    const box = $('dTabs'); let h = '';
    if (U.pf) {
      h += `<div class="seg"><button data-ed="me" class="${U.edit === 'me' ? 'on' : ''}">😊 Me</button><button data-ed="partner" class="${U.edit === 'partner' ? 'on' : ''}">👯 ${esc(U.pf.name)}</button></div>`;
      h += `<button class="btn xs" data-act="copy" title="${U.edit === 'me' ? "Copy your partner's colours onto your look" : 'Copy your colours onto your partner'}">🎨 ${U.edit === 'me' ? 'Copy partner’s colours' : 'Copy my colours'}</button>`;
    } else if (E && !U.studio && E.st.cfg.duo) h += `<span class="pill" style="font-size:12px">👯 Waiting for your partner…</span>`;
    if (U.studio) h += `<button class="btn xs${U.pf ? ' gold' : ''}" data-act="studioduo" title="Add a partner to try duo looks and poses">👯 Duo ${U.pf ? 'on' : 'off'}</button>`;
    if (box.dataset.h !== h) { box.innerHTML = h; box.dataset.h = h; }
    const st = $('dStick'); const showSt = !!(E && !U.studio && E.st.cfg.duo && partnerId() != null);
    st.hidden = !showSt; if (showSt && !st.childElementCount) st.innerHTML = STICKERS.slice(0, 6).map((s, i) => `<button data-stk="${i}">${esc(s)}</button>`).join('');
    $('dSyncBox').hidden = !U.pf;
  }
  function renderCats() {
    const o = T().o;
    $('dCats').innerHTML = CATS.map(s => `<button class="cat${U.cat === s.id ? ' on' : ''}${o.slots[s.id] ? ' has' : ''}" data-c="${s.id}"><span class="e">${s.e}</span>${esc(s.n)}<span class="dot"></span></button>`).join('');
  }
  function syncCats() { const o = T().o; $('dCats').querySelectorAll('[data-c]').forEach(b => { b.classList.toggle('has', !!o.slots[b.dataset.c]); b.classList.toggle('on', b.dataset.c === U.cat); }); }
  function setCat(id) {
    if (!CATS.some(c => c.id === id)) return; U.cat = id; $('dQ').value = ''; syncCats(); renderPane(); setSub('grid');
    const b = $('dCats').querySelector(`[data-c="${id}"]`); if (b && b.scrollIntoView) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (id === 'walk') v3('camera', 'orbit', { focus: U.cam = 'full', id: figId() }); else { v3('focusSlot', id); U.cam = ''; }
  }
  const figId = () => U.edit === 'partner' && U.pf ? U.pf.id : 'me';
  function setSub(s) { const p = $('dPane'); p.classList.toggle('sub-grid', s === 'grid'); p.classList.toggle('sub-ed', s === 'ed'); $('dSubs').querySelectorAll('[data-sub]').forEach(b => b.classList.toggle('on', b.dataset.sub === s)); }
  function renderPane() {
    const q = $('dQ').value.trim(), items = !!q || ITEM_SLOTS.has(U.cat), readOnly = !canEdit();
    $('dTools').hidden = !items || readOnly; $('dSubs').hidden = !items || readOnly;
    $('dGrid').hidden = !items || readOnly; $('dEd').classList.toggle('full', !items || readOnly);
    if (items && !readOnly) renderGrid(); else { if (io) io.disconnect(); $('dGrid').innerHTML = ''; }
    renderEd();
  }
  const tagScore = (i, th) => th ? i.t.filter(t => th.tags.includes(t)).length : 0;
  function renderGrid() {
    const q = $('dQ').value.trim().toLowerCase(), th = curTheme(), ff = $('dFitFirst').checked, o = T().o;
    let list = q ? C.ITEMS.filter(i => i.n.toLowerCase().includes(q) || i.t.some(t => t.startsWith(q)) || i.s.startsWith(q) || slotN(i.s).toLowerCase().includes(q)) : C.ITEMS.filter(i => i.s === U.cat);
    if (ff && th) list = list.map((i, k) => ({ i, k, s: tagScore(i, th) })).sort((a, b) => b.s - a.s || a.k - b.k).map(x => x.i);
    const none = !q ? `<button class="item none" data-none="1">✕<br>None</button>` : '';
    const card = i => { const sc = tagScore(i, th), on = o.slots[i.s] && o.slots[i.s].i === i.id, u = TH.get(i.id);
      return `<button class="item${on ? ' on' : ''}" data-i="${i.id}" title="${esc(i.n)} · ${esc(i.t.join(', '))}">${sc ? `<span class="fit" title="Theme pick">${'★'.repeat(Math.min(3, sc))}</span>` : ''}${q ? `<span class="sl">${slotE(i.s)}</span>` : ''}<span class="pic" data-t="${i.id}">${u ? `<img src="${u}" alt="">` : `<span class="ph" style="--a:${i.a};--b:${i.b}">${slotE(i.s)}</span>`}</span><span class="n">${esc(i.n)}</span></button>`; };
    const g = $('dGrid'); g.innerHTML = none + (list.length ? list.map(card).join('') : `<div class="muted" style="grid-column:1/-1;padding:10px">No pieces match “${esc(q)}”.</div>`);
    g.scrollTop = 0;
    if (V) { if (io) { io.disconnect(); g.querySelectorAll('.pic[data-t]').forEach(el => { if (!el.querySelector('img')) io.observe(el); }); } else g.querySelectorAll('.pic[data-t]').forEach(wantThumb); }
  }
  function syncGrid() { const o = T().o; $('dGrid').querySelectorAll('.item[data-i]').forEach(b => { const it = C.BY_ID[b.dataset.i]; b.classList.toggle('on', !!(it && o.slots[it.s] && o.slots[it.s].i === it.id)); }); }

  /* ---- editor forms ---- */
  const swList = (k, list, opt = {}) => {
    const th = opt.theme && curTheme(), tc = th && th.colors ? th.colors : null;
    return `<div class="sws">${opt.none ? `<button class="sw none" data-k="${k}" data-v="" title="None"></button>` : ''}${tc ? tc.map(c => `<button class="sw th" style="background:${c}" data-k="${k}" data-v="${c}" title="Theme colour ★"></button>`).join('') + '<span class="sep"></span>' : ''}${list.map(c => { const v = Array.isArray(c) ? c[1] : c, n = Array.isArray(c) ? c[0] : c; return `<button class="sw" style="background:${v}" data-k="${k}" data-v="${v}" title="${esc(n)}"></button>`; }).join('')}${opt.custom === false ? '' : `<input type="color" data-k="${k}" title="Any colour">`}</div>`;
  };
  const chips = (k, list, opt = {}) => `<div class="sws">${list.map(([v, n, u]) => { const ok = okU(u); return `<button class="chip" data-k="${k}" data-v="${esc(v)}" ${ok ? '' : `disabled title="Unlocks at ${uText(u)}"`}>${ok ? '' : '🔒 '}${esc(n)}${ok ? '' : ` · ${uText(u)}`}</button>`; }).join('')}</div>`;
  const grp = (lab, body) => `<div class="grp"><span class="lab">${lab}</span>${body}</div>`;
  const rng = (k, min, max, step, fmt) => `<div class="rng"><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}"><b data-out="${k}" data-fmt="${fmt}"></b></div>`;
  function patCss(id, a, b) {
    const A = a, B = b;
    switch (id) {
      case 'solid': return A;
      case 'stripes': return `repeating-linear-gradient(90deg,${A} 0 5px,${B} 5px 10px)`;
      case 'bands': return `repeating-linear-gradient(0deg,${A} 0 6px,${B} 6px 12px)`;
      case 'diag': return `repeating-linear-gradient(45deg,${A} 0 4px,${B} 4px 8px)`;
      case 'polka': return `radial-gradient(${B} 24%,transparent 27%) 0 0/9px 9px,${A}`;
      case 'check': return `repeating-linear-gradient(0deg,${B}99 0 4px,transparent 4px 11px),repeating-linear-gradient(90deg,${B}99 0 4px,transparent 4px 11px),${A}`;
      case 'gingham': return `repeating-linear-gradient(0deg,${B}77 0 5px,transparent 5px 10px),repeating-linear-gradient(90deg,${B}77 0 5px,transparent 5px 10px),${A}`;
      case 'houndstooth': return `conic-gradient(${B} 25%,${A} 0 50%,${B} 0 75%,${A} 0) 0 0/7px 7px`;
      case 'argyle': return `conic-gradient(from 45deg,${A} 25%,${B} 0 50%,${A} 0 75%,${B} 0) 0 0/16px 16px`;
      case 'stars': return `radial-gradient(${B} 16%,transparent 20%) 0 0/8px 8px,radial-gradient(${B} 10%,transparent 14%) 4px 4px/8px 8px,${A}`;
      case 'hearts': return `radial-gradient(circle at 35% 40%,${B} 18%,transparent 20%) 0 0/10px 10px,radial-gradient(circle at 65% 40%,${B} 18%,transparent 20%) 0 0/10px 10px,${A}`;
      case 'flowers': return `radial-gradient(#fff 12%,${B} 14% 34%,transparent 37%) 0 0/12px 12px,${A}`;
      case 'sequins': return `radial-gradient(circle,#ffffffcc 15%,${B} 22%,transparent 40%) 0 0/5px 5px,${A}`;
      case 'ombre': return `linear-gradient(${A},${B})`;
      case 'metallic': return `linear-gradient(135deg,${A},#ffffff 42%,${A} 55%,${B})`;
      case 'leopard': return `radial-gradient(circle at 30% 30%,${B} 16%,transparent 22%) 0 0/11px 11px,radial-gradient(circle at 70% 70%,${B} 12%,transparent 18%) 0 0/9px 9px,${A}`;
      case 'zebra': return `repeating-linear-gradient(62deg,${A} 0 4px,${B} 4px 7px)`;
      case 'camo': return `radial-gradient(circle at 25% 30%,${B} 22%,transparent 24%),radial-gradient(circle at 72% 64%,${shade(B, -.3)} 24%,transparent 26%),radial-gradient(circle at 70% 18%,${shade(A, -.25)} 16%,transparent 18%),${A}`;
      case 'denim': return `repeating-linear-gradient(45deg,#ffffff22 0 1px,transparent 1px 3px),${A}`;
      case 'zigzag': return `linear-gradient(135deg,${B} 25%,transparent 25%) -5px 0/10px 10px,linear-gradient(225deg,${B} 25%,transparent 25%) -5px 0/10px 10px,${A}`;
      case 'scales': return `radial-gradient(circle at 50% 0,transparent 52%,${B} 55% 62%,transparent 65%) 0 0/10px 8px,${A}`;
      case 'galaxy': return `radial-gradient(#fff 7%,transparent 10%) 0 0/7px 9px,radial-gradient(circle at 30% 40%,${B},transparent 62%),${shade(A, -.4)}`;
      case 'lace': return `radial-gradient(circle,transparent 28%,${B} 31% 40%,transparent 43%) 0 0/8px 8px,${A}`;
      case 'tiedye': return `conic-gradient(${A},${B},${shade(A, .35)},${B},${A})`;
      default: return A;
    }
  }
  function renderEd() {
    const box = $('dEd'), t = T(), o = t.o, th = curTheme(); let h = '';
    if (!canEdit()) {
      h = `<div class="note" style="font-size:14px">👀 <b>${esc(U.pf.name)}</b> is styling this look — you see it live on the stage. Switch to <b>Me</b> to edit yours.</div>
        <div class="fb-list" style="justify-content:flex-start;max-width:none">${fbItems(o)}</div><div><button class="btn sm" data-act="copy">🎨 Copy ${esc(U.pf.name)}’s colours onto my look</button></div>`;
    } else if (U.cat === 'body') {
      h = grp('Skin tone', swList('skin', C.SKINS)) + grp('Height', rng('h', .9, 1.1, .01, 'pct')) + grp('Build', rng('bw', .85, 1.2, .01, 'pct')) + grp('Nail colour', swList('nails', C.COLORS));
    } else if (U.cat === 'face') {
      h = grp('Eyes', chips('eyes', C.EYES)) + grp('Eye colour', swList('eye', EYEC)) + grp('Brows', chips('brows', C.BROWS)) + grp('Mouth', chips('mouth', C.MOUTHS)) + grp('Lip colour', swList('lip', LIPS))
        + grp('Eyeshadow', swList('shadow', C.COLORS, { none: 1, theme: 1 })) + grp('Blush', swList('blush', BLUSH, { none: 1 })) + grp('Eyeliner', chips('liner', [['0', 'Off'], ['1', 'Wing liner']]))
        + grp('Face marks', chips('mark', MARKS)) + grp('Mark colour', swList('markColor', C.COLORS, { theme: 1 }));
    } else if (U.cat === 'hair') {
      h = grp('Hair style', chips('hs', C.HAIR)) + grp('Hair colour', swList('ha', C.HAIRC.concat(C.COLORS.map(c => c[1]).filter(c => !C.HAIRC.includes(c))))) + grp('Ombré tips', swList('hb', C.HAIRC.concat(['#ff2bd6', '#00e5ff', '#c8a2ff', '#ffe14d']), { none: 1 }));
    } else if (U.cat === 'walk') {
      h = grp('Walk style', chips('walk', C.WALKS)) + grp('Pose at the end of the runway', chips('pose', C.POSES)) + (duoOn() ? grp('Duo pose (walk together)', chips('dp', C.DUO_POSES)) : '')
        + grp('Walk song', `<div class="sws"><select data-k="song">${SONGS.map(s => `<option value="${s.id}" ${okU(s) ? '' : 'disabled'}>${okU(s) ? '🎵' : '🔒'} ${esc(s.n)}${okU(s) ? '' : ' · ' + uText(s)}</option>`).join('')}</select><button class="btn sm" data-act="song">▶ Listen</button></div>`)
        + grp('Walk effect', chips('fx', C.FX))
        + `<div class="sws"><button class="btn sm gold" data-act="prev">▶ Preview walk &amp; pose</button>${duoOn() ? '<button class="btn sm" data-act="prevduo">👯 Preview duo pose</button>' : ''}<button class="btn sm" data-act="prevfx">✨ Preview effect</button></div>`;
    } else {
      const w = o.slots[U.cat], it = w && C.BY_ID[w.i];
      if (!it) h = `<div class="note">Pick a piece above to change its colours, pattern and finish.${U.cat === 'eyes' || U.cat === 'ears' ? '' : ' ★ marks theme picks.'}</div>`;
      else {
        const sc = tagScore(it, th);
        h = `<h4>${slotE(it.s)} ${esc(it.n)} ${sc ? `<span style="color:var(--gold)">${'★'.repeat(Math.min(3, sc))}</span>` : ''}<span class="muted" style="font-weight:600;font-size:12px">${esc(it.t.join(' · '))}</span><span class="grow"></span><button class="btn xs" data-act="remove">✕ Remove</button></h4>`
          + grp('Main colour', swList('sa', C.COLORS, { theme: 1 })) + grp('Accent colour', swList('sb', C.COLORS, { theme: 1 }))
          + grp('Pattern', `<div class="sws">${C.PATTERNS.map(([id, n]) => `<button class="pat" data-k="sp" data-v="${id}" title="${esc(n)}"><i data-pat="${id}"></i><span>${esc(n)}</span></button>`).join('')}</div>`)
          + `<div class="grp" id="dPS">${'<span class="lab">Pattern scale</span>' + rng('sps', .5, 2, .05, 'x')}</div>`
          + grp('Finish', chips('sf', C.FINISHES));
      }
    }
    box.innerHTML = h; syncEd();
  }
  function fbItems(o) { return C.worn(o).map(w => { const it = C.BY_ID[w.i]; return `<span><i style="background:${w.a || it.a}"></i>${esc(it.n)}</span>`; }).join('') || '<span>No pieces yet</span>'; }
  /** marks the current values in the editor without rebuilding it */
  function syncEd() {
    const box = $('dEd');
    box.querySelectorAll('[data-k]').forEach(el => {
      const k = el.dataset.k, v = getF(k), sv = v == null ? '' : typeof v === 'boolean' ? (v ? '1' : '0') : String(v);
      if (el.tagName === 'INPUT') { if (el.type === 'color') { if (HEX.test(sv)) el.value = sv; } else el.value = sv; }
      else if (el.tagName === 'SELECT') el.value = sv;
      else el.classList.toggle('on', el.dataset.v === sv);
    });
    box.querySelectorAll('[data-out]').forEach(el => { const v = +getF(el.dataset.out) || 1; el.textContent = el.dataset.fmt === 'pct' ? Math.round(v * 100) + '%' : v.toFixed(2) + '×'; });
    const w = T().o.slots[U.cat], it = w && C.BY_ID[w.i];
    if (it) { const a = w.a || it.a, b = w.b || it.b; box.querySelectorAll('[data-pat]').forEach(el => el.style.background = patCss(el.dataset.pat, a, b)); const ps = $('dPS'); if (ps) ps.hidden = (w.p || it.p) === 'solid'; }
  }
  function getF(k) {
    const t = T(), o = t.o, b = o.body, w = o.slots[U.cat], it = w && C.BY_ID[w.i];
    switch (k) {
      case 'sa': return w ? (w.a || it.a) : null; case 'sb': return w ? (w.b || it.b) : null; case 'sp': return w ? (w.p || it.p) : null; case 'sf': return w ? (w.f || it.f) : null; case 'sps': return w ? (w.ps || 1) : 1;
      case 'hs': return o.hair.s; case 'ha': return o.hair.a; case 'hb': return o.hair.b;
      case 'pose': case 'walk': case 'dp': case 'song': case 'fx': return t[k];
      case 'mark': return b.mark || '';
      default: return k in b ? b[k] : null;
    }
  }
  const COLK = new Set(['sa', 'sb', 'ha', 'hb', 'skin', 'eye', 'lip', 'shadow', 'blush', 'markColor', 'nails']), NULLK = new Set(['hb', 'shadow', 'blush']);
  /** sets one field of the edited look; returns false when nothing changed */
  function setF(k, v) {
    const t = T(), o = t.o, b = o.body, w = o.slots[U.cat], it = w && C.BY_ID[w.i];
    if (COLK.has(k)) { if (v === '' && NULLK.has(k)) v = null; else { v = String(v).toLowerCase(); if (!HEX.test(v)) return false; } }
    switch (k) {
      case 'sa': case 'sb': case 'sp': case 'sf': case 'sps': {
        if (!w) return false;
        if (k === 'sp' && !C.PATTERNS.some(p => p[0] === v)) return false; if (k === 'sf' && !C.FINISHES.some(p => p[0] === v)) return false;
        if (k === 'sps') v = clamp(+v || 1, .5, 2);
        const f = k[1]; if (w[f === 'p' && k === 'sps' ? 'ps' : f] === v) return false;
        if (k === 'sps') w.ps = v; else w[f] = v; w.c = 1;
        if (!w.a) w.a = it.a; if (!w.b) w.b = it.b;
        if (w.a !== it.a && (w.p || it.p) !== it.p && (w.f || it.f) !== it.f) unlock('lab');
        return true;
      }
      case 'hs': if (!C.HAIR.some(x => x[0] === v)) return false; o.hair.s = v; return true;
      case 'ha': o.hair.a = v; return true; case 'hb': o.hair.b = v; return true;
      case 'eyes': case 'mouth': case 'brows': { const n = +v, list = { eyes: C.EYES, mouth: C.MOUTHS, brows: C.BROWS }[k]; if (!list.some(x => x[0] === n)) return false; b[k] = n; return true; }
      case 'h': b.h = clamp(+v || 1, .9, 1.1); return true; case 'bw': b.bw = clamp(+v || 1, .85, 1.2); return true;
      case 'liner': b.liner = v === '1' || v === true; return true;
      case 'mark': b.mark = ['freckles', 'stars', 'heart'].includes(v) ? v : null; return true;
      case 'pose': case 'walk': case 'dp': case 'fx': { const list = { pose: C.POSES, walk: C.WALKS, dp: C.DUO_POSES, fx: C.FX }[k]; if (!okIn(list, v)) return false; t[k] = v; return true; }
      case 'song': { const s = SONGS.find(x => x.id === v); if (!s || !okU(s)) return false; t.song = v; return true; }
      default: if (COLK.has(k)) { b[k] = v; return true; } return false;
    }
  }
  const WALKK = new Set(['pose', 'walk', 'dp', 'fx', 'song']);
  function pushHist(o = T().o) { U.hist.push({ who: U.edit, o: clone(o) }); if (U.hist.length > 60) U.hist.shift(); U.redo = []; }
  function commitField(k, v) {
    if (!canEdit()) return;
    if (WALKK.has(k)) {
      if (!setF(k, v)) return; sfx('click'); afterEdit('walk');
      if (k === 'pose') previewAnim('pose'); else if (k === 'walk') previewAnim('walk'); else if (k === 'dp') previewAnim('duo'); else if (k === 'fx') previewFx();
      return;
    }
    const before = clone(T().o); if (!setF(k, v)) return;
    U.hist.push({ who: U.edit, o: before }); if (U.hist.length > 60) U.hist.shift(); U.redo = [];
    sfx('click'); afterEdit(k);
  }
  let preLive = null;
  function liveField(k, v) { if (!canEdit()) return; if (!preLive) preLive = clone(T().o); if (setF(k, v)) { syncEdLite(k); refreshFigs(); meters(); } }
  function endLive() { if (!preLive) return; U.hist.push({ who: U.edit, o: preLive }); if (U.hist.length > 60) U.hist.shift(); U.redo = []; preLive = null; afterEdit('live'); }
  function syncEdLite(k) { const el = $('dEd').querySelector(`[data-out="${k}"]`); if (el) { const v = +getF(k) || 1; el.textContent = el.dataset.fmt === 'pct' ? Math.round(v * 100) + '%' : v.toFixed(2) + '×'; } }
  /** after any change: mark the editor, the grid and the category dots, redraw the figures, meters, save + send (debounced) */
  function afterEdit(kind) {
    if (U.edit === 'me') U.edits++;
    else if (U.pf && U.pf.bot && !U.studio) { P.partnerEdits++; if (P.partnerEdits >= 3) unlock('stylist'); }
    syncEd(); syncGrid(); syncCats(); refreshFigs(); meters(); saveLocal();
    if (U.edit === 'me') { if (!U.studio) { clearTimeout(U.fitT); U.fitT = setTimeout(() => sendFit(), 450); } }
    else sendPartnerFit();
  }
  let saveT = 0;
  function saveLocal() { clearTimeout(saveT); saveT = setTimeout(() => { LS.set('outfit3d', U.o); LS.set('walkset', { pose: U.pose, walk: U.walk, dp: U.dp, song: U.song, fx: U.fx }); if (U.studio && U.pf) LS.set('partner3d', U.pf.f); saveP(); }, 300); }
  function wear(id) {
    const it = C.BY_ID[id]; if (!it || !canEdit()) return; const o = T().o; pushHist(o); sfx('click');
    const prev = o.slots[it.s];
    if (prev && prev.i === id) delete o.slots[it.s];
    else {
      const w = { i: id, a: it.a, b: it.b, p: it.p, f: it.f };
      if (prev && prev.c) { w.a = prev.a || w.a; w.b = prev.b || w.b; if (prev.p) w.p = prev.p; if (prev.ps) w.ps = prev.ps; w.c = 1; }
      o.slots[it.s] = w; const sd = C.SLOTS.find(s => s.id === it.s); (sd.clears || []).forEach(x => delete o.slots[x]);
      if (it.s === 'top' && !o.slots.bottom && C.BY_ID.jeans) o.slots.bottom = { i: 'jeans', a: C.BY_ID.jeans.a, b: C.BY_ID.jeans.b, p: C.BY_ID.jeans.p, f: C.BY_ID.jeans.f };
    }
    if (U.cat !== it.s) { U.cat = it.s; syncCats(); if ($('dQ').value.trim()) renderEd(); else renderPane(); } else renderEd();
    v3('focusSlot', it.s);
    afterEdit('wear');
  }
  function unwearCat() { const o = T().o; if (!o.slots[U.cat] || !canEdit()) return; pushHist(o); delete o.slots[U.cat]; renderEd(); afterEdit('wear'); }
  function undo() {
    const h = U.hist.pop(); if (!h) return toast('Nothing to undo');
    const tgt = h.who === 'partner' ? (U.pf && U.pf.bot ? U.pf.f : null) : U; if (!tgt) return undo();
    U.redo.push({ who: h.who, o: clone(tgt.o) }); tgt.o = h.o; U.edit = h.who; renderTabs(); syncCats(); renderPane(); afterEdit('undo');
  }
  function redo() {
    const h = U.redo.pop(); if (!h) return toast('Nothing to redo');
    const tgt = h.who === 'partner' ? (U.pf && U.pf.bot ? U.pf.f : null) : U; if (!tgt) return;
    U.hist.push({ who: h.who, o: clone(tgt.o) }); tgt.o = h.o; U.edit = h.who; renderTabs(); syncCats(); renderPane();
    const keep = U.redo; afterEdit('redo'); U.redo = keep;
  }
  function randomize() {
    if (!canEdit()) return; const t = T(), th = curTheme(); pushHist(t.o);
    const r = C.randomOutfit(th, .8); ['skin', 'h', 'bw', 'eye', 'nails'].forEach(k => r.body[k] = t.o.body[k]);
    Object.values(r.slots).forEach(w => w.c = 1); t.o = r; renderPane(); afterEdit('rand'); sfx('whoosh');
  }
  /** copies the other look's colours onto the edited one, slot by slot (same slot → same colours; others → their main colours) */
  function copyColours() {
    if (!U.pf) return; const src = U.edit === 'me' ? U.pf.f.o : U.o, dst = U.edit === 'me' ? U.o : (U.pf.bot ? U.pf.f.o : null);
    if (!dst) return toast('You can only restyle a CPU partner');
    const pal = C.worn(src).filter(w => !['eyes', 'ears'].includes(C.BY_ID[w.i].s)).map(w => [w.a || C.BY_ID[w.i].a, w.b || C.BY_ID[w.i].b]);
    if (!pal.length) return toast('Nothing to copy yet');
    pushHist(dst); let k = 0;
    for (const s of Object.keys(dst.slots)) { const w = dst.slots[s], m = src.slots[s]; if (m) { w.a = m.a || C.BY_ID[m.i].a; w.b = m.b || C.BY_ID[m.i].b; if (m.p) w.p = m.p; } else { const c = pal[k++ % pal.length]; w.a = c[0]; w.b = c[1]; } w.c = 1; }
    if (src.hair && dst.hair && Math.random() < .5) dst.hair.b = src.hair.b;
    renderEd(); afterEdit('copy'); sfx('whoosh'); toast('🎨 Colours copied — check the Duo sync meter');
  }
  /* figures in the dressing room (coalesced) */
  let figT = 0, animT = 0, fxT = 0;
  function refreshFigs() { if (figT) return; figT = setTimeout(() => { figT = 0; dressFigs(); }, 0); }
  function dressFigs() {
    if (cur !== 'dress') return;
    if (!V) { $('dView').classList.add('off'); $('dFallback').innerHTML = `<div class="big">${U.pf ? '👯' : '👗'}</div><div class="fb-list">${fbItems(T().o)}</div><div style="font-size:12px">3D preview needs WebGL — not available here.</div>`; return; }
    const duo = !!U.pf, a = U.anim;
    /* the renderer re-reads a look only when the outfit object changes, and the editor edits in place: pass copies */
    const figs = [figOf('me', { o: clone(U.o), pose: U.pose, walk: U.walk }, myName(), { x: duo ? -.42 : 0, anim: a === 'duo' ? 'duo' : a, fx: U.fxPrev ? U.fx : 'none', highlight: duo && U.edit === 'me', duo: duo && a === 'duo' ? { partner: U.pf.id, pose: U.dp } : undefined })];
    if (duo) figs.push(figOf(U.pf.id, { o: clone(U.pf.f.o), pose: U.pf.f.pose, walk: U.pf.f.walk }, U.pf.name, { x: .42, anim: a === 'duo' ? 'duo' : a, fx: U.fxPrev ? U.pf.f.fx : 'none', highlight: U.edit === 'partner', duo: a === 'duo' ? { partner: 'me', pose: U.dp } : undefined }));
    v3('figures', figs);
  }
  function previewAnim(kind) {
    clearTimeout(animT);
    const seq = kind === 'walkpose' ? [['walk', 2600], ['pose', 2800]] : [[kind, kind === 'walk' ? 2800 : 3000]];
    const step = i => { if (i >= seq.length) { U.anim = 'idle'; dressFigs(); return; } U.anim = seq[i][0]; dressFigs(); animT = setTimeout(() => step(i + 1), seq[i][1]); };
    step(0);
  }
  function previewFx() { clearTimeout(fxT); U.fxPrev = true; dressFigs(); fxT = setTimeout(() => { U.fxPrev = false; dressFigs(); }, 4000); }
  function meters() {
    const th = curTheme(), t = T();
    $('dMeterBox').hidden = !th;
    if (th) { const f = Math.round(C.fit(t.o, th) * 100); $('dMeter').style.width = f + '%'; $('dMeterTxt').textContent = f + '%'; $('dMeterBox').querySelector('span').textContent = U.edit === 'partner' && U.pf ? `Theme fit · ${U.pf.name}` : 'Theme fit'; }
    if (U.pf) { const s = Math.round(C.duoFit(U.o, U.pf.f.o, th) * 100); $('dSync').style.width = s + '%'; $('dSyncTxt').textContent = `${s}% · +${(DUO_BONUS * s / 100).toFixed(2)}★`; }
  }
  function bubble(text, name, side) {
    if (cur !== 'dress') return; const d = document.createElement('div'); d.className = 'bubble ' + side;
    d.innerHTML = `${esc(text)}${name ? `<small>${esc(name)}</small>` : ''}`; $('dBubbles').appendChild(d); setTimeout(() => d.remove(), 2700); if (side === 'r') sfx('pop');
  }
  function fitMsg() { return { o: U.o, pose: U.pose, walk: U.walk, dp: U.dp, song: U.song, fx: U.fx, edits: U.edits + (U.ready ? 2 : 0), lvl: level() }; }
  function sendFit(force) { if (!E || U.studio || !U.o) return; if (!force && now() - U.sentAt < 300) return; U.sentAt = now(); act('fit', fitMsg()); }
  let pfT = 0;
  function sendPartnerFit(force) {
    if (!E || U.studio || !U.pf || !U.pf.bot) return; clearTimeout(pfT);
    const go = () => { if (E && U.pf && U.pf.bot) act('fit', Object.assign({}, U.pf.f, { for: U.pf.id })); };
    if (force) go(); else pfT = setTimeout(go, 450);
  }
  function onPF(m) {
    if (!E || !m || !['string', 'number'].includes(typeof m.id) || m.id === E.me) return;   // SanjivramOS user ids are numbers
    const pid = partnerId(); if (pid && pid !== m.id) return;
    const was = U.pf; U.pf = { id: m.id, name: cleanName(m.name), bot: !!m.bot, round: +m.round || 0, f: cleanFit(m.f) };
    if (cur === 'dress' && !U.studio) { if (!was || was.id !== U.pf.id) { renderDressHead(); renderTabs(); if (U.cat === 'walk') renderEd(); } if (U.edit === 'partner' && !canEdit()) renderPane(); refreshFigs(); meters(); }
  }

  /* dressing room events (delegated) */
  $('dCats').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { sfx('click'); setCat(b.dataset.c); } };
  $('dGrid').onclick = e => { const b = e.target.closest('[data-i]'); if (b) return wear(b.dataset.i); if (e.target.closest('[data-none]')) unwearCat(); };
  $('dEd').onclick = e => {
    const a = e.target.closest('[data-act]'); if (a) return dressAct(a.dataset.act);
    const b = e.target.closest('button[data-k]'); if (b && !b.disabled) commitField(b.dataset.k, b.dataset.v);
  };
  $('dEd').oninput = e => { const el = e.target; if (el.matches('input[data-k]')) liveField(el.dataset.k, el.value); };
  $('dEd').onchange = e => { const el = e.target; if (el.matches('input[data-k]')) endLive(); else if (el.matches('select[data-k]')) commitField(el.dataset.k, el.value); };
  $('dSubs').onclick = e => { const b = e.target.closest('[data-sub]'); if (b) setSub(b.dataset.sub); };
  $('dTabs').onclick = e => {
    const b = e.target.closest('[data-ed]'); if (b) { U.edit = b.dataset.ed === 'partner' && U.pf ? 'partner' : 'me'; renderTabs(); syncCats(); renderPane(); meters(); refreshFigs(); v3('camera', 'orbit', { focus: U.cam || 'full', id: figId() }); return; }
    const a = e.target.closest('[data-act]'); if (a) dressAct(a.dataset.act);
  };
  $('dStick').onclick = e => { const b = e.target.closest('[data-stk]'); if (!b || !E) return; const i = +b.dataset.stk; bubble(STICKERS[i], 'You', 'l'); act('tchat', i); };
  document.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { U.cam = b.dataset.cam; v3('camera', 'orbit', { focus: U.cam, id: figId() }); });
  function dressAct(a) {
    if (a === 'copy') copyColours();
    else if (a === 'remove') unwearCat();
    else if (a === 'song') { if (song) stopSong(); else playSong(T().song, 6); }
    else if (a === 'prev') previewAnim('walkpose');
    else if (a === 'prevduo') previewAnim('duo');
    else if (a === 'prevfx') previewFx();
    else if (a === 'studioduo') { U.pf = U.pf ? null : studioPartner(); LS.set('studioDuo', U.pf ? 1 : 0); U.edit = 'me'; renderTabs(); syncCats(); renderPane(); refreshFigs(); meters(); }
  }
  $('dPrev').onclick = () => previewAnim(U.pf ? 'duo' : 'walkpose');
  $('dQ').oninput = () => { clearTimeout(U.qT); U.qT = setTimeout(renderPane, 120); };
  $('dFitFirst').onchange = () => renderGrid();
  $('dRand').onclick = randomize;
  $('dUndo').onclick = undo; $('dRedo').onclick = redo;
  document.addEventListener('keydown', e => { if (cur !== 'dress' || e.target.matches('input,select')) return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); } });
  $('dLoad').onclick = () => lookPicker(l => { if (!canEdit()) return; const t = T(); pushHist(t.o); t.o = C.clean(l.o); if (U.edit === 'me') { if (okIn(C.POSES, l.pose)) U.pose = l.pose; if (okIn(C.WALKS, l.walk)) U.walk = l.walk; } renderPane(); afterEdit('load'); });
  $('dReady').onclick = () => {
    if (!E) return; const o = U.o; if (!(o.slots.top || o.slots.dress)) return toast('Put on a top or a dress first');
    U.ready = !U.ready; sendFit(true); act('ready', U.ready);
    $('dReady').textContent = U.ready ? '✓ Ready' : "I'm ready"; $('dReady').title = U.ready ? 'Tap to keep styling' : ''; $('dReady').classList.toggle('pri', !U.ready); sfx('click');
  };
  $('dThemePick').onchange = () => { LS.set('studioTheme', $('dThemePick').value); attach('dView', 'dress', $('dThemePick').value); renderDressHead(); renderPane(); meters(); };
  $('dBack').onclick = () => { renderHome(); show('home'); };
  $('dSave').onclick = async () => {
    const th = U.studio ? $('dThemePick').value : E && E.st.theme;
    const img = await snapView(); if (U.cam && U.cam !== 'full') v3('camera', 'orbit', { focus: U.cam, id: figId() });
    addLook({ o: clone(U.o), th, kind: 'saved', pose: U.pose, walk: U.walk, img, duo: U.pf ? { n: U.pf.name, o: clone(U.pf.f.o) } : null }); toast('Saved to your lookbook 📸');
  };
  $('dPractice').onclick = () => practiceWalk();

  /* ================= runway ================= */
  let walkInfo = null, flashT = 0;
  function stopWalk() { clearInterval(flashT); flashT = 0; walkInfo = null; }
  function flash() { if (V) v3('flash'); else { const f = $('flash'); f.style.opacity = .35; setTimeout(() => f.style.opacity = 0, 70); } sfx('cam'); }
  function runwayIntro() {
    const st = E.st, th = C.THEME[st.theme];
    attach('rView', 'runway', st.theme); v3('camera', 'runway'); v3('figures', []);
    $('rRound').textContent = `Round ${st.round} · runway${st.cfg.duo ? ' · 👯 duo' : ''}`; $('rTheme').textContent = th ? th.e + ' ' + th.n : '';
    $('mName').innerHTML = ''; $('rStars').innerHTML = ''; $('rReacts').innerHTML = ''; $('rQueue').innerHTML = ''; $('rHint').textContent = ''; $('rFallback').innerHTML = '';
    $('rMsg').hidden = false; $('rMsg').innerHTML = st.cfg.duo ? 'Duos,<br>to the runway!' : 'Models,<br>to the runway!'; sfx('whoosh'); renderSkip();
  }
  function startRunway(w, fits, practice) {
    stopWalk(); $('rMsg').hidden = true;
    const ids = (w.ids || []).filter(id => fits[id]); if (!ids.length) return;
    const mine = !!practice || (!!E && ids.includes(E.me)), dur = w.dur || 9000, duo = ids.length > 1;
    const elapsed = practice ? 0 : clamp(dur - (E.st.endAt - now()), 0, dur - 500);
    const names = ids.map((id, i) => (w.names && w.names[i]) || '');
    walkInfo = { w, ids, fits, t0: now() - elapsed, dur, me: mine, practice: !!practice, key: (practice ? 'p' : E.st.round) + ':' + w.u };
    const themeId = practice ? $('dThemePick').value : E.st.theme;
    attach('rView', 'runway', themeId); v3('camera', 'runway');
    v3('figures', ids.map((id, i) => figOf(id, fits[id], names[i], { x: duo ? (i ? .42 : -.42) : 0, anim: 'walk', fx: fits[id].fx, duo: duo ? { partner: ids[1 - i], pose: w.dp } : undefined })));
    const lead = fits[ids[0]];
    v3('walk', { ids, dur, pose: lead.pose, duoPose: duo ? (w.dp || lead.dp) : undefined, walkStyle: lead.walk, fx: lead.fx, start: performance.now() - elapsed });
    const anime = Math.max(...ids.map(id => fits[id].lvl || 1)) >= 7;
    const nm = w.name || names.join(' & ');
    $('mName').innerHTML = `<b${anime ? ' class="anim"' : ''}>${esc(nm)}</b><span>${practice ? (duo ? 'Duo practice' : 'Practice walk') : mine ? (duo ? 'That’s your duo!' : 'That’s you!') : duo ? 'Duo · rate the team' : 'Now walking'}</span>`;
    if (!V) $('rFallback').innerHTML = ids.map(id => `<div class="fb-list">${fbItems(fits[id].o)}</div>`).join('<div>＋</div>');
    if (!practice) { const th = C.THEME[E.st.theme]; $('rTheme').textContent = th ? th.e + ' ' + th.n : ''; $('rRound').textContent = `Round ${E.st.round} · ${duo ? 'duo' : 'model'} ${E.st.wi + 1} of ${E.st.order.length}`; }
    renderStars(); renderReacts(); playSong(lead.song, (dur - elapsed) / 1000); sfx('whoosh');
    if (mine && !practice) { P.walks++; if (duo) { P.duoWalks++; unlock('duo'); if (P.duoWalks >= 10) unlock('duo10'); } saveP(); unlock('first'); }
    flashT = setInterval(() => {
      if (!walkInfo) return; const t = (now() - walkInfo.t0) / walkInfo.dur;
      if (t > .38 && t < .86 && Math.random() < .1) flash();
      if (walkInfo.practice && t >= 1) endPractice();
    }, 250);
    renderSkip();
  }
  function renderSkip() { $('rSkip').hidden = !(U.practice || (E && E.host && !E.online && E.st.phase === 'walk')); }
  $('rSkip').onclick = () => { if (U.practice) return endPractice(); if (E && E.host && E.st.phase === 'walk') { E.st.endAt = now(); sfx('whoosh'); } };
  function renderStars() {
    const W = walkInfo && walkInfo.w, mine = walkInfo && walkInfo.me;
    if (!W || walkInfo.practice) { $('rStars').innerHTML = ''; $('rHint').textContent = walkInfo && walkInfo.practice ? 'Practice walk — this is how everyone will see you.' : ''; return; }
    const key = E.st.round + ':' + W.u, v = U.rates[key] || 0, duo = walkInfo.ids.length > 1;
    $('rHint').textContent = mine ? (duo ? 'Your duo is on the runway — everyone else is rating you!' : 'You’re on the runway — everyone else is rating you!') : duo ? 'Rate the team: do they fit the theme — and each other?' : 'Rate the look — how well does it fit the theme?';
    $('rStars').innerHTML = [1, 2, 3, 4, 5].map(i => `<button class="star${i <= v ? ' on' : ''}" data-s="${i}" ${mine ? 'disabled' : ''} aria-label="${i} star${i > 1 ? 's' : ''}">⭐</button>`).join('');
  }
  $('rStars').onclick = e => {
    const b = e.target.closest('[data-s]'); if (!b || b.disabled || !walkInfo || walkInfo.practice || !E) return;
    const s = +b.dataset.s, W = walkInfo.w, key = E.st.round + ':' + W.u;
    if (!U.rates[key]) { P.rated++; saveP(); if (P.rated >= 100) unlock('rate100'); }
    U.rates[key] = s; act('rate', { m: W.u, v: s }); sfx('star'); renderStars();
  };
  function renderReacts() {
    const packs = PACKS.filter(p => okU(p.u));
    $('rReacts').innerHTML = packs.map(p => p.e.map(e => `<button class="react${p.word ? ' word' : ''}" data-e="${esc(e)}">${esc(e)}</button>`).join('')).join('<span style="width:6px"></span>');
  }
  $('rReacts').onclick = e => {
    const b = e.target.closest('[data-e]'); if (!b) return; const r = b.dataset.e;
    if (walkInfo && walkInfo.practice) { showReaction({ e: r, name: myName() }); return; }
    if (now() - (U.lastR || 0) < 350) return; U.lastR = now(); act('react', r); P.reacts++; saveP(); if (P.reacts >= 100) unlock('react100');
  };
  function showReaction(m) {
    if (cur !== 'runway') return; const st = $('stage'); const d = document.createElement('div'); const word = !/\p{Extended_Pictographic}/u.test(m.e);
    d.className = 'floaty' + (word ? ' word' : ''); d.innerHTML = `${esc(m.e)}${m.name ? `<small>${esc(m.name)}</small>` : ''}`;
    d.style.left = rand(8, 78) + '%'; d.style.bottom = rand(4, 18) + '%'; st.appendChild(d); setTimeout(() => d.remove(), 2300);
    v3('react', m.e, m.name || '');
  }
  function renderQueue() {
    const st = E.st; $('rQueue').innerHTML = st.order.map((u, i) => { const n = unitName(u); return n ? `<span class="q${i === st.wi ? ' now' : i < st.wi ? ' done' : ''}">${esc(n)}</span>` : ''; }).join('');
    $('rWho').innerHTML = st.skipped && st.skipped.length ? `<span class="pill" title="Didn't dress up in time">⏭ skipped: ${esc(st.skipped.join(', '))}</span>` : '';
  }
  function practiceWalk() {
    LS.set('outfit3d', U.o); if (U.pf) LS.set('partner3d', U.pf.f);
    U.practice = true; show('runway'); $('rMsg').hidden = true; $('rQueue').innerHTML = ''; $('rWho').innerHTML = ''; $('rTimer').textContent = '';
    const th = C.THEME[$('dThemePick').value]; $('rRound').textContent = 'Style studio'; $('rTheme').textContent = th ? th.e + ' ' + th.n : '';
    const fits = { me: cleanFit(fitMsg()) }, ids = ['me']; if (U.pf) { fits[U.pf.id] = U.pf.f; ids.push(U.pf.id); }
    startRunway({ u: 'me', ids, names: [myName(), U.pf ? U.pf.name : ''], name: U.pf ? `${myName()} & ${U.pf.name}` : myName(), dp: U.dp, dur: U.pf ? 10500 : 9000 }, fits, true);
  }
  function endPractice() { stopWalk(); stopSong(); U.practice = false; openDress(true, U.o, true); }
  $('rLeave').onclick = () => { if (U.practice) return endPractice(); if (confirm('Leave this show?')) leave(); };
  $('vLeave').onclick = () => { if (confirm('Leave this show?')) leave(); };
  $('resLeave').onclick = () => leave();

  /* ================= results ================= */
  function drawPodium() {
    const st = E.st, R = st.results || [], b = U.blob && U.blob.k === st.bk ? U.blob.d : null;
    attach('podView', 'podium', st.theme); v3('camera', 'podium');
    if (!b) { v3('figures', []); return; }
    U.podKey = st.bk;
    const X = { 1: 0, 2: -1.55, 3: 1.55 }, POSE = { 1: 'power', 2: 'hip', 3: 'peace' }, figs = [];
    R.slice(0, 3).forEach(r => r.ids.forEach((id, j) => {
      const f = b.f[id]; if (!f) return; const duo = r.ids.length > 1;
      figs.push(figOf(id, f, r.names[j] || '', { x: X[r.place] + (duo ? (j ? .3 : -.3) : 0), place: r.place, anim: duo ? 'duo' : 'pose', pose: f.pose || POSE[r.place], fx: r.place === 1 ? (f.fx !== 'none' ? f.fx : 'sparkle') : 'none',
        duo: duo ? { partner: r.ids[1 - j], pose: f.dp } : undefined, highlight: r.ids.includes(E.me) }));
    }));
    v3('figures', figs);
  }
  function showResults() {
    show('results'); const st = E.st, R = st.results || [], th = C.THEME[st.theme], duo = R.some(r => r.ids.length > 1);
    $('resRound').textContent = `Round ${st.round} · ${th ? th.e + ' ' + th.n : ''}${duo ? ' · 👯 duo' : ''}`;
    $('resTitle').textContent = R.length ? 'The podium' : 'Nobody walked this round';
    U.podKey = ''; drawPodium(); if (!U.podKey && st.bk && !E.host) needBlob(st.bk);
    const isMe = r => r.ids.includes(E.me);
    const tag = (r, cls) => r ? `<div class="ptag ${cls}"><div class="pl">${r.place}</div><div class="nm">${r.bot ? '🤖 ' : ''}${esc(r.name)}${isMe(r) ? ' (you)' : ''}</div><div class="sc">${r.score.toFixed(2)}★${r.bonus ? ` <span class="muted">(+${r.bonus.toFixed(2)} sync)</span>` : ''}</div></div>` : '<div></div>';
    $('podTags').innerHTML = R.length ? tag(R[1], 'p2') + tag(R[0], 'p1') + tag(R[2], 'p3') : '';
    $('resList').innerHTML = R.map(r => { const wins = Math.max(...r.ids.map(id => (pl(id) || {}).wins || 0)); return `<div class="rli${isMe(r) ? ' me' : ''}"><span class="pl">${r.place}</span><span class="nm">${r.bot ? '🤖 ' : r.ids.length > 1 ? '👯 ' : ''}${esc(r.name)}</span><span class="x">fit ${r.fit}%${r.ids.length > 1 ? ` · sync ${r.sync}%` : ''} · ${r.n} rating${r.n === 1 ? '' : 's'}</span><b>${r.score.toFixed(2)}★</b><span class="x" style="width:52px;text-align:right">${wins} win${wins === 1 ? '' : 's'}</span></div>`; }).join('')
      + (st.skipped && st.skipped.length ? `<div class="muted" style="font-size:13px;margin-top:4px">Skipped (didn't dress up in time): ${esc(st.skipped.join(', '))}</div>` : '')
      + (duo ? `<div class="muted" style="font-size:12px;margin-top:4px">Team score = audience rating + ${DUO_BONUS}★ × duo sync.</div>` : '');
    const hostCtl = E.host; $('resGo').hidden = !hostCtl; $('resMode').hidden = !(hostCtl && E.online); $('resMode').value = st.cfg.duo ? 'duo' : 'solo';
    const mine = R.find(isMe);
    if (R.length && R[0]) sfx(mine && mine.place === 1 ? 'win' : 'star');
    if (U.awarded === E.st.round) { $('resMe').innerHTML = U.resHtml || ''; return; }
    U.awarded = st.round;
    if (mine) {
      const dW = mine.ids.length > 1;
      const lv0 = level(); let xp = 25 + Math.round(mine.avg * 10) + ([60, 40, 25][mine.place - 1] || 0) + Math.min(30, 2 * Object.keys(U.rates).filter(k => k.startsWith(st.round + ':')).length) + (dW ? Math.round(mine.sync / 5) : 0);
      P.xp += xp; P.rounds++; if (mine.place === 1) { P.wins++; if (dW) P.duoWins++; } if (mine.place <= 3) P.podiums++; P.themes[st.theme] = (P.themes[st.theme] || 0) + 1; P.best = Math.max(P.best, mine.avg);
      if (U.vote && U.vote === st.theme) { P.called++; unlock('called'); }
      saveP();
      if (mine.place === 1) unlock('win'); if (P.wins >= 10) unlock('win10'); if (P.podiums >= 10) unlock('podium10');
      if (mine.avg >= 4.8 && mine.n >= 3) unlock('five'); if (mine.fit >= 95) unlock('judge'); if (Object.keys(P.themes).length >= 12) unlock('themes12');
      if (dW && mine.place === 1) unlock('duowin'); if (dW && mine.sync >= 90) unlock('sync90');
      const lv = level(); if (lv >= 5) unlock('lvl5'); if (lv >= 10) unlock('lvl10');
      try { if (window.SJG) { SJG.score(Math.round(mine.score * 100), dW ? 'duo' : 'stars'); SJG.score(P.wins, 'wins'); } } catch {}
      const pid = mine.ids.find(id => id !== E.me), pn = pid ? (pl(pid) || {}).name : null;
      addLook({ o: clone(U.o), th: st.theme, stars: mine.score, place: mine.place, n: R.length, kind: 'walk', pose: U.pose, walk: U.walk, img: U.snapRound === st.round ? U.snapImg : null, duo: dW && U.pf ? { n: pn || U.pf.name, o: clone(U.pf.f.o) } : null });
      const nx = xpFor(lv + 1), pc = Math.round(100 * (P.xp - xpFor(lv)) / (nx - xpFor(lv)));
      $('resMe').hidden = false;
      $('resMe').innerHTML = `<div class="kicker">${mine.place === 1 ? (dW ? 'Your duo won the round! 👑' : 'You won the round! 👑') : mine.place <= 3 ? (dW ? 'Your duo made the podium!' : 'You made the podium!') : 'Nice walk!'}</div><div style="font:italic 800 24px var(--serif);margin:6px 0">#${mine.place} of ${R.length} · ${mine.score.toFixed(2)}★ · theme fit ${mine.fit}%${dW ? ` · sync ${mine.sync}%` : ''}</div><div class="muted">+${xp} XP · level ${lv}${lv > lv0 ? ' — LEVEL UP! New poses, walks, songs or effects may be unlocked 🎉' : ''}</div><div class="bar" style="margin:8px auto 0;max-width:340px"><i style="width:${pc}%"></i></div>`;
      U.resHtml = $('resMe').innerHTML;
    } else { $('resMe').hidden = false; $('resMe').innerHTML = `<div class="muted">You didn’t walk this round${st.skipped && st.skipped.includes(myName()) ? ' — dress up and press “I’m ready” next time!' : '.'}</div>`; U.resHtml = $('resMe').innerHTML; }
  }
  $('resLook').onclick = () => openLookbook(true);
  $('resGo').onclick = () => { if (E && E.host && E.st.phase === 'results') E.st.endAt = now(); };
  $('resMode').onchange = e => { if (E && E.host) { E.st.cfg.duo = e.target.value === 'duo'; toast(E.st.cfg.duo ? 'Next round: 👯 Duo' : 'Next round: 🧍 Solo'); publish(); } };

  /* ================= lookbook ================= */
  const LOOK_MAX = 40;
  function looks() { const a = LS.get('looks3d', []); return Array.isArray(a) ? a.filter(l => l && typeof l === 'object' && l.o && l.o.v === 2) : []; }
  function storeLooks(a) {
    a = a.slice(0, LOOK_MAX);
    for (let i = a.length - 1; i >= -1; i--) { if (LS.set('looks3d', a)) return true; if (i >= 0) delete a[i].img; }   // out of space: drop pictures, oldest first
    return false;
  }
  function addLook(l) {
    const a = looks(); l.id = now().toString(36) + Math.random().toString(36).slice(2, 6); l.date = now(); if (!isDataImg(l.img)) delete l.img; if (!l.duo) delete l.duo;
    a.unshift(l); storeLooks(a); P.looksSaved = (P.looksSaved || 0) + 1; saveP(); if (P.looksSaved >= 25 || a.length >= 25) unlock('look25');
  }
  function updLook(id, ch) { const a = looks(), l = a.find(x => x.id === id); if (!l) return; Object.assign(l, ch); storeLooks(a); }
  let lookReturn = false, lookSel = null;
  const lookTitle = l => { const th = C.THEME[l.th]; return th ? th.e + ' ' + th.n : 'Studio look'; };
  const lookSub = l => `${l.kind === 'walk' ? `#${+l.place || '?'} of ${+l.n || '?'} · ${(+l.stars || 0).toFixed(2)}★` : 'Saved look'}${l.duo ? ' · 👯 ' + esc(cleanName(l.duo.n)) : ''} · ${new Date(+l.date || 0).toLocaleDateString()}`;
  function openLookbook(fromResults) {
    lookReturn = !!fromResults; show('lookbook'); const a = looks(), classic = (LS.get('looks', []) || []).length;
    $('lNote').innerHTML = `Every look you walk is saved here automatically (the newest ${LOOK_MAX}). Wear it again, or download a picture.${classic ? ` <br><span style="color:var(--gold)">You also have ${classic} classic 2D look${classic === 1 ? '' : 's'} from before the 3D update — they stay saved but can’t be worn in 3D.</span>` : ''}`;
    $('lTop').hidden = !a.length;
    $('lGrid').innerHTML = a.length ? a.map(l => `<button class="look" data-l="${l.id}"><div class="fig">${isDataImg(l.img) ? `<img src="${l.img}" alt="">` : (l.duo ? '👯' : '👗')}</div><div class="t">${esc(lookTitle(l))}</div><div class="s">${lookSub(l)}</div></button>`).join('') : '<div class="muted">No looks yet — walk a runway or save one in the style studio.</div>';
    if (a.length) selectLook((a.find(x => x.id === lookSel) || a[0]).id);
  }
  async function selectLook(id) {
    const l = looks().find(x => x.id === id); if (!l) return; lookSel = id;
    $('lGrid').querySelectorAll('.look').forEach(b => b.classList.toggle('on', b.dataset.l === id));
    const o = C.clean(l.o), po = l.duo ? C.clean(l.duo.o) : null;
    attach('lView', 'dress', C.THEME[l.th] ? l.th : null); v3('camera', 'orbit', { focus: 'full' });
    const figs = [figOf('me', { o, pose: inL(C.POSES, l.pose, 'hip'), walk: inL(C.WALKS, l.walk, 'classic') }, myName(), { x: po ? -.42 : 0, anim: 'pose' })];
    if (po) figs.push(figOf('lp', { o: po, pose: 'hip' }, cleanName(l.duo.n), { x: .42, anim: 'pose' }));
    v3('figures', figs);
    if (!V) $('lView').querySelector('.no3d').innerHTML = `<div class="big">${po ? '👯' : '👗'}</div><div class="fb-list">${fbItems(o)}</div>`;
    $('lInfo').innerHTML = `<div class="kicker">${l.kind === 'walk' ? 'Walked' : 'Saved'}</div><h3 style="margin:6px 0 2px;font:italic 800 22px var(--serif)">${esc(lookTitle(l))}</h3><div class="muted" style="font-size:13px">${lookSub(l)}</div>
      <div class="fb-list" style="justify-content:flex-start;max-width:none;margin:10px 0">${fbItems(o)}</div>
      <div class="row" style="gap:6px"><button class="btn sm pri" data-lw="${l.id}">👗 Wear</button><button class="btn sm" data-lp="${l.id}">⬇ Picture</button><button class="btn sm" data-ld="${l.id}">🗑 Delete</button></div>`;
    if (V && !isDataImg(l.img)) {   // old entries / failed snapshots: make the picture now, lazily
      const img = await snapView(); if (img && lookSel === id && cur === 'lookbook') { updLook(id, { img }); const fig = $('lGrid').querySelector(`[data-l="${id}"] .fig`); if (fig) fig.innerHTML = `<img src="${img}" alt="">`; }
    }
  }
  $('lGrid').onclick = e => { const b = e.target.closest('[data-l]'); if (b) selectLook(b.dataset.l); };
  $('lInfo').onclick = e => {
    const w = e.target.closest('[data-lw]'), p = e.target.closest('[data-lp]'), d = e.target.closest('[data-ld]');
    if (w) { const l = looks().find(x => x.id === w.dataset.lw); if (!l) return; LS.set('outfit3d', C.clean(l.o)); if (okIn(C.POSES, l.pose)) U.pose = l.pose; if (E && E.st.phase === 'style') openDress(false, l.o); else openDress(true, l.o); }
    else if (p) { const l = looks().find(x => x.id === p.dataset.lp); if (l) downloadPng(l); }
    else if (d) { LS.set('looks3d', looks().filter(x => x.id !== d.dataset.ld)); lookSel = null; openLookbook(lookReturn); }
  };
  $('lBack').onclick = () => { if (lookReturn && E) { U.phaseKey = ''; U.walkKey = ''; U.podKey = ''; onState(); } else { renderHome(); show('home'); } };
  async function downloadPng(l) {
    let src = null;
    if (V) { v3('camera', 'orbit', { focus: 'full' }); await wait(300); try { src = await Promise.resolve(V.snapshot(720, 1080)); } catch {} }
    if (typeof src !== 'string' || !src.startsWith('data:image')) src = isDataImg(l.img) ? l.img : null;
    if (!src) return toast('No picture available on this device');
    const im = new Image();
    im.onload = () => {
      const c = document.createElement('canvas'); c.width = 720; c.height = 1280; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 1280); gr.addColorStop(0, '#2a1240'); gr.addColorStop(1, '#0c0614'); g.fillStyle = gr; g.fillRect(0, 0, 720, 1280);
      g.drawImage(im, 0, 100, 720, 1080);
      g.fillStyle = '#f6c54b'; g.font = 'italic 900 44px Georgia,serif'; g.textAlign = 'center'; g.fillText('RUNWAY RUSH', 360, 70);
      const th = C.THEME[l.th]; g.fillStyle = '#fff'; g.font = '700 30px system-ui,sans-serif'; g.fillText((th ? th.n : 'Studio look') + (l.kind === 'walk' ? ` · #${+l.place} · ${(+l.stars || 0).toFixed(2)}★` : ''), 360, 1240);
      c.toBlob(bl => { if (!bl) return; const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'runway-rush-look.png'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); });
    };
    im.src = src;
  }
  function lookPicker(cb) {
    const a = looks(); if (!a.length) return toast('Your lookbook is empty — save a look first');
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="card"><div class="row"><h2 class="grow" style="font-size:22px">Load a look</h2><button class="btn sm" data-x>✕</button></div><div class="lgrid">${a.map(l => `<button class="look" data-l="${l.id}"><div class="fig">${isDataImg(l.img) ? `<img src="${l.img}" alt="">` : '👗'}</div><div class="t">${esc(lookTitle(l))}</div><div class="s">${l.kind === 'walk' ? (+l.stars || 0).toFixed(2) + '★' : 'Saved'}</div></button>`).join('')}</div></div>`;
    document.body.appendChild(m);
    m.onclick = e => { if (e.target === m || e.target.closest('[data-x]')) return m.remove(); const b = e.target.closest('[data-l]'); if (b) { const l = a.find(x => x.id === b.dataset.l); m.remove(); if (l) cb(l); } };
  }

  /* ================= trophies & home ================= */
  function openTrophies() {
    show('trophies');
    $('tGrid').innerHTML = TROPHIES.map(t => `<div class="card troph${hasT(t.id) ? '' : ' off'}"><span class="i">${hasT(t.id) ? t.icon : '🔒'}</span><div><b>${esc(t.name)}</b><div class="muted" style="font-size:13px">${esc(t.desc)}</div></div></div>`).join('');
    const L = (pre, list) => list.filter(p => p[2]).map(p => ({ n: pre + p[1], u: p[2] }));
    const U2 = [].concat(L('Walk: ', C.WALKS), L('Pose: ', C.POSES), L('Duo pose: ', C.DUO_POSES), SONGS.filter(s => s.lvl || s.wins).map(s => ({ n: 'Walk song: ' + s.n, u: s })), L('Effect: ', C.FX),
      PACKS.filter(p => p.u).map(p => ({ n: `Reactions: ${p.n} ${p.e.slice(0, 3).join('')}`, u: p.u })), [{ n: 'Animated name on the runway', u: { lvl: 7 } }]);
    $('uGrid').innerHTML = U2.map(x => `<div class="card troph${okU(x.u) ? '' : ' off'}"><span class="i">${okU(x.u) ? '✅' : '🔒'}</span><div><b>${esc(x.n)}</b><div class="muted" style="font-size:13px">${okU(x.u) ? 'Unlocked' : 'Unlocks at ' + uText(x.u)}</div></div></div>`).join('');
  }
  function renderMode() { $('oMode').querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === U.mode)); $('modeHint').textContent = U.mode === 'duo' ? 'Style & walk with a partner' : 'Every model for themselves'; }
  function renderHome() {
    $('name').value = LS.get('name', ''); $('nItems').textContent = C.ITEMS.length;
    const lv = level(); renderMode();
    $('stats').innerHTML = [['Level', lv], ['Wins', P.wins], ['Podiums', P.podiums], ['Walks', P.walks], ['Duo walks', P.duoWalks], ['Best', P.best ? P.best.toFixed(2) + '★' : '—'], ['Looks', looks().length]].map(([k, v]) => `<div class="stat"><b>${v}</b><span>${k}</span></div>`).join('');
    const th = pick(C.THEMES), mine = C.clean(LS.get('outfit3d', null) || C.randomOutfit(th, .9));
    attach('hView', 'home', th.id);
    v3('figures', [
      figOf('h1', { o: C.randomOutfit(th, .9), pose: 'hip' }, '', { x: -1.05, z: -.35, yaw: .35, anim: 'pose' }),
      figOf('me', { o: mine, pose: U.pose, walk: U.walk }, myName(), { x: 0, anim: 'pose', fx: U.fx }),
      figOf('h2', { o: C.randomOutfit(pick(C.THEMES), .9), pose: 'peace' }, '', { x: 1.05, z: -.35, yaw: -.35, anim: 'pose' }),
    ]);
  }
  $('name').onchange = e => { LS.set('name', cleanName(e.target.value).trim()); };
  $('oMode').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; U.mode = b.dataset.m; LS.set('mode', U.mode); renderMode(); sfx('click'); };
  ['oBots', 'oStyle', 'oWalk', 'oVote', 'oGfx'].forEach(id => { const v = LS.get(id, null); if (v != null && [...$(id).options].some(o => o.value === String(v))) $(id).value = v; $(id).onchange = e => LS.set(id, e.target.value); });
  $('oGfx').value = LS.get('gfx', 'auto'); $('oGfx').onchange = e => { const g = e.target.value; LS.set('gfx', g); if (g === 'auto') toast('Graphics: automatic quality'); else { v3('quality', g === 'fast' ? 'low' : 'high'); toast(g === 'fast' ? 'Fast graphics on' : 'Pretty graphics on'); } };
  $('oQuick').checked = !!LS.get('quick', 0); $('oQuick').onchange = e => LS.set('quick', e.target.checked ? 1 : 0);
  $('oMusic').value = String(LS.get('music', 1)); $('oMusic').onchange = e => { LS.set('music', +e.target.value); if (!+e.target.value) stopSong(); };
  $('bSolo').onclick = () => { ac(); startMatch(false); };
  $('bOnline').onclick = () => { ac(); goOnline(); };
  $('bStudio').onclick = () => { ac(); openDress(true); };
  $('bLook').onclick = () => openLookbook(false);
  $('bTrophy').onclick = () => openTrophies();
  $('tBack').onclick = () => { renderHome(); show('home'); };
  document.addEventListener('pointerdown', () => ac(), { once: true });
  if (G3 !== 'ok') {
    document.querySelectorAll('.v3d').forEach(h => h.classList.add('off'));
    const d = document.createElement('div'); d.className = 'no-gl';
    d.innerHTML = `<span>🕶️ ${G3 === 'nogl' ? 'This browser has 3D (WebGL) turned off, so models are shown as cards.' : '3D graphics could not start on this device, so models are shown as cards.'} Everything else works!</span><button class="btn xs" data-x>OK</button>`;
    d.querySelector('[data-x]').onclick = () => d.remove(); document.body.appendChild(d); setTimeout(() => d.remove(), 12000);
  }
  renderHome(); show('home');
  { const b = $('boot'); if (b) { b.style.opacity = 0; setTimeout(() => b.remove(), 320); } }
  /* the clothes packs load on demand; fetch the rest quietly once the first screen is up, one at a time */
  setTimeout(async () => { const G = window.GL3DModels; if (!G || !G.load) return; for (const pk of (RWC.PACKS || []).concat(['hats', 'wear'])) { try { await G.load(pk); } catch (e) {} await new Promise(r => setTimeout(r, 400)); } }, 2500);

  if (new URLSearchParams(location.search).get('join') || new URLSearchParams(location.search).get('online')) setTimeout(goOnline, 300);

  /* test hooks */
  window.__runway = {
    get E() { return E; }, U, P, RWC: C, get V() { return V; }, G3, startMatch, act, skip() { if (E && E.host) { flushBots(); E.st.endAt = now(); } }, wear, openDress, practiceWalk, openLookbook, openTrophies, level,
    setMode(m) { U.mode = m === 'duo' ? 'duo' : 'solo'; LS.set('mode', U.mode); renderMode(); }, editPartner(on) { if (!U.pf) return false; U.edit = on ? 'partner' : 'me'; renderTabs(); syncCats(); renderPane(); meters(); refreshFigs(); return true; },
    partner: () => U.pf, teams: () => E && E.st.teams, duoFit: () => U.pf ? C.duoFit(U.o, U.pf.f.o, curTheme()) : null, copyColours, undo, redo, setField: commitField, setCat, sticker: i => { bubble(STICKERS[i], 'You', 'l'); act('tchat', i); }, looks,
  };
})();
