/* ---- Console layouts (v17): PS5 / PS4 / PS3 / Xbox 360 / Xbox One / Series X / Daijisho / iiSU / Beacon ----
   A full-screen, controller-friendly home that replaces the panel and dock. Arrow keys / D-pad move,
   Enter / A opens, Esc / B goes back, the Home button (or the floating ⌂) brings you back from an app. */
const CONSOLE_IDS = ['ps5', 'ps4', 'ps3', 'x360', 'xone', 'xsx', 'daijisho', 'iisu', 'beacon'];
const CN_CAT_ICON = { Recent: 'clock', Games: 'gamepad', Productivity: 'edit', Creativity: 'palette', Developer: 'code', Education: 'book', Music: 'music', Internet: 'globe', Fun: 'smile', Utilities: 'wrench', 'Web Apps': 'link', Other: 'apps', Settings: 'settings' };
const CN_FOC = '[data-capp],[data-cact],[data-ccat],[data-ctab]';
const ConsoleHome = {
  k: null, f: null, cat: 0, tab: 0, sel: null, xmb: { c: 0, i: {} }, djOpen: false,
  kind() { const l = Settings.get('layout'); return CONSOLE_IDS.includes(l) ? l : null; },
  apps() { return PhoneHome.apps(); },
  cats() { return PhoneHome.cats(); },
  desc(a) { if (!this._meta) this._meta = new Map(AppStore.entries().map(e => [e.id, e])); const m = this._meta.get(a.id); return (m && m.desc) || (m && m.cat) || 'App'; },
  recent(n = 12) {
    const seen = new Set(), out = [], add = a => { if (a && !a.hidden && !seen.has(a.id) && out.length < n) { seen.add(a.id); out.push(a); } };
    (Store.get('console.recent', []) || []).forEach(id => add(Apps.get(id)));
    const g = this.cats().find(([c]) => c === 'Games'); (g ? g[1] : []).forEach(add);
    ['browser', 'video', 'music', 'photos', 'store', 'linuxfiles', 'terminal', 'claude', 'settings'].forEach(id => add(Apps.get(id)));
    this.apps().forEach(add);
    return out;
  },
  /** Category groups used by the styles with tabs / pivots / sidebars: Recent first, then the store categories. */
  groups() {
    if (!this._groups) this._groups = [['Recent', this.recent(14)]].concat(this.cats());
    return this._groups;
  },
  games() { const g = this.cats().find(([c]) => c === 'Games'); return g ? g[1] : []; },
  media() { const g = new Set(this.games().map(a => a.id)); return this.recent(40).filter(a => !g.has(a.id)); },
  user() { return Settings.get('username') || 'Player'; },
  av() { return `<i class="cn-av">${esc((this.user()[0] || 'P').toUpperCase())}</i>`; },
  t(a, cls = '', label = true) { return `<button class="cn-t${cls ? ' ' + cls : ''}" data-capp="${a.id}" style="--c:${esc(a.color || '#3a3a44')}">${tile(a.icon, a.color)}${label ? `<span>${esc(a.name)}</span>` : ''}</button>`; },
  act(id, icon, label, cls = 'cn-ib') { return `<button class="${cls}" data-cact="${id}" title="${esc(label)}">${svg(icon)}${cls === 'cn-ib' ? '' : `<span>${esc(label)}</span>`}</button>`; },
  hints(x) {
    const k = x ? [['A', 'Select'], ['B', 'Back'], ['⌂', 'Home']] : [['✕', 'Enter'], ['○', 'Back'], ['⌂', 'Home']];
    return `<div class="cn-hints${x ? ' x' : ''}">${k.map(([b, l]) => `<span><i>${b}</i>${l}</span>`).join('')}</div>`;
  },
  init() {
    this.el = h('<div id="console-home" tabindex="-1"></div>');
    $('#desktop').insertBefore(this.el, $('#windows'));
    this.guide = h(`<button id="cn-guide" title="Home — back to the console screen">${svg('home')}</button>`);
    document.body.appendChild(this.guide);
    this.guide.hidden = true;
    this.guide.addEventListener('click', () => this.goHome());
    Bus.on('settings', ({ key }) => { if (['layout', 'iconStyle', 'username', 'clock24'].includes(key)) this.apply(true); });
    Bus.on('apps', () => { if (this.k) this.apply(true); });
    Bus.on('wm', () => this.onWm());
    setInterval(() => this.tick(), 5000);
    this.el.addEventListener('click', e => this.onClick(e));
    let lx = -1, ly = -1;
    this.el.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse' || (Math.abs(e.clientX - lx) < 3 && Math.abs(e.clientY - ly) < 3)) return;
      lx = e.clientX; ly = e.clientY;
      const b = e.target.closest(CN_FOC); if (b && b !== this.f && this.k !== 'ps3' && this.el.contains(b)) this.focus(b, false);
    });
    this.el.addEventListener('wheel', e => { const r = e.target.closest('.cn-hrow'); if (r && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { r.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    document.addEventListener('keydown', e => this.onKey(e), true);
    window.addEventListener('gamepadconnected', () => this.pad());
    this.pad();
    this.apply(true);
  },
  apply(force) {
    const k = this.kind(), r = document.documentElement;
    if (!k) { delete r.dataset.console; this.k = null; this.el.innerHTML = ''; this.guide.hidden = true; return; }
    if (!force && k === this.k && this.el.firstChild) return;
    if (k !== this.k) { this.cat = 0; this.tab = 0; this.djOpen = false; this.xmb = { c: -1, i: {} }; }
    this.k = k; r.dataset.console = k; this.el.dataset.cn = k;
    this.render();
    this.onWm();
  },
  render() {
    this._groups = null; this._meta = null; this.f = null;
    const k = this.k, R = this['r_' + k];
    this.el.innerHTML = R.call(this);
    this.fill();
    this.tick();
    if (k !== 'ps3') { const fs = this.focusables(); this.focus(fs.find(n => n.dataset.capp && n.closest('.cn-main')) || fs.find(n => n.closest('.cn-main')) || fs[0], false); }
  },
  fill() { const F = this['f_' + this.k]; if (F) F.call(this); },

  /* ---------- PlayStation 5: Games / Media tabs, a row of tiles, a big hero for the focused title ---------- */
  r_ps5() {
    return `<div class="cn-bg"></div>
      <div class="cn-top"><div class="cn-tabs"><button data-ctab="0">Games</button><button data-ctab="1">Media</button></div><div class="cn-flex"></div>
        ${this.act('search', 'search', 'Search')}${this.act('settings', 'settings', 'Settings')}${this.av()}<b class="cn-time"></b></div>
      <div class="cn-main"><div class="cn-row cn-hrow cn-scroll"></div>
        <div class="cn-hero"><h1 class="cn-title"></h1><p class="cn-sub"></p><button class="cn-play" data-cact="open">${svg('play')}<span>Play</span></button><button class="cn-more" data-cact="menu" title="Options">•••</button></div>
      </div>${this.hints(false)}`;
  },
  f_ps5() {
    const list = this.tab ? this.media().slice(0, 14) : this.recent(14);
    this.el.querySelectorAll('[data-ctab]').forEach(b => b.classList.toggle('on', +b.dataset.ctab === this.tab));
    this.el.querySelector('.cn-row').innerHTML = list.map(a => this.t(a, '', false)).join('') + this.act('library', 'apps', this.tab ? 'All media' : 'Game Library', 'cn-t cn-lib');
  },

  /* ---------- PlayStation 4: function row on top, content row, title + Start under the tile ---------- */
  r_ps4() {
    const fn = [['store', 'store', 'Store'], ['search', 'search', 'Search'], ['notifications', 'bell', 'Notifications'], ['music', 'music', 'Music'], ['settings', 'settings', 'Settings'], ['power', 'power', 'Power']];
    return `<div class="cn-bg"><svg viewBox="0 0 1600 900" preserveAspectRatio="none"><path d="M0 560 C 300 470 520 660 820 560 S 1300 450 1600 540 L1600 900 L0 900Z" fill="rgba(255,255,255,.06)"/><path d="M0 640 C 350 560 600 720 900 640 S 1350 560 1600 640 L1600 900 L0 900Z" fill="rgba(255,255,255,.05)"/></svg></div>
      <div class="cn-top">${this.av()}<span class="cn-user">${esc(this.user())}</span><div class="cn-flex"></div><span class="cn-bat"></span><b class="cn-time"></b></div>
      <div class="cn-func">${fn.map(([id, ic, l]) => this.act(id, ic, l)).join('')}</div>
      <div class="cn-main"><div class="cn-row cn-hrow cn-scroll">${this.recent(14).map(a => this.t(a, '', false)).join('')}${this.act('library', 'apps', 'Library', 'cn-t cn-lib')}</div>
        <div class="cn-info"><b class="cn-title"></b><span class="cn-start">Start</span></div></div>${this.hints(false)}`;
  },

  /* ---------- PlayStation 3: the cross-media bar ---------- */
  xmbCats() {
    if (this._xc) return this._xc;
    const set = { name: 'Settings', items: [Apps.get('settings'), { act: 'appearance', icon: 'palette', name: 'Theme Settings' }, { act: 'search', icon: 'search', name: 'Search' }, { act: 'lock', icon: 'lock', name: 'Lock' }, { act: 'shutdown', icon: 'power', name: 'Turn Off System' }].filter(Boolean) };
    const user = { name: 'Users', items: [{ act: 'profile', icon: 'user', name: this.user() }, { act: 'logout', icon: 'logout', name: 'Log Out' }] };
    return (this._xc = [user, set].concat(this.cats().map(([c, l]) => ({ name: c, items: l }))));
  },
  r_ps3() {
    this._xc = null;
    const cs = this.xmbCats();
    if (this.xmb.c < 0 || this.xmb.c >= cs.length) this.xmb.c = Math.max(0, cs.findIndex(c => c.name === 'Games'));
    return `<div class="cn-bg"><svg viewBox="0 0 1600 900" preserveAspectRatio="none"><g fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.4">
        <path class="cn-w1" d="M-200 470 C 200 380 500 600 900 480 S 1500 380 1900 470"/><path class="cn-w2" d="M-200 500 C 250 420 550 620 950 500 S 1550 420 1900 500"/><path class="cn-w3" d="M-200 520 C 150 460 600 600 1000 520 S 1500 440 1900 520"/></g></svg></div>
      <div class="cn-top"><div class="cn-flex"></div><span class="cn-date"></span><b class="cn-time"></b></div>
      <div class="cn-xmb"><div class="cn-xcats">${cs.map((c, i) => `<button class="cn-xc" data-ccat="${i}">${svg(CN_CAT_ICON[c.name] || (c.name === 'Users' ? 'user' : 'apps'))}<span>${esc(c.name)}</span></button>`).join('')}</div><div class="cn-xitems"></div></div>
      ${this.hints(false)}`;
  },
  f_ps3(rebuild = true) {
    const cs = this.xmbCats(), ci = this.xmb.c, c = cs[ci], ii = clamp(this.xmb.i[ci] || 0, 0, Math.max(0, c.items.length - 1));
    this.xmb.i[ci] = ii;
    const W = 150, cats = this.el.querySelector('.cn-xcats'), box = this.el.querySelector('.cn-xitems');
    cats.style.transform = `translateX(${-ci * W}px)`;
    cats.querySelectorAll('.cn-xc').forEach((b, i) => b.classList.toggle('on', i === ci));
    if (rebuild) box.innerHTML = c.items.map(a => a.act
      ? `<button class="cn-xi" data-cact="${a.act}">${tile(a.icon, 'linear-gradient(135deg,#5a6070,#262a33)')}<span><b>${esc(a.name)}</b></span></button>`
      : `<button class="cn-xi" data-capp="${a.id}">${tile(a.icon, a.color)}<span><b>${esc(a.name)}</b><small>${esc(this.desc(a))}</small></span></button>`).join('');
    [...box.children].forEach((n, i) => { n.style.transform = `translateY(${(i - ii) * 74 + (i < ii ? -170 : 0)}px)`; n.classList.toggle('on', i === ii); });
    const cur = box.children[ii];
    if (this.f) this.f.classList.remove('cn-f');
    this.f = cur || cats.children[ci]; if (this.f) this.f.classList.add('cn-f');
  },
  nav_ps3(d) {
    const cs = this.xmbCats();
    if (d === 'left' || d === 'right') { const n = clamp(this.xmb.c + (d === 'left' ? -1 : 1), 0, cs.length - 1); if (n !== this.xmb.c) { this.xmb.c = n; this.f_ps3(true); } }
    else { const ci = this.xmb.c, n = clamp((this.xmb.i[ci] || 0) + (d === 'up' ? -1 : 1), 0, Math.max(0, cs[ci].items.length - 1)); if (n !== this.xmb.i[ci]) { this.xmb.i[ci] = n; this.f_ps3(false); } }
    return true;
  },

  /* ---------- Xbox 360 (Metro dashboard): lowercase pivots and flat tiles on a light background ---------- */
  r_x360() {
    const piv = this.groups().map(([c], i) => `<button class="cn-pv" data-ccat="${i}">${esc(c === 'Recent' ? 'home' : c.toLowerCase())}</button>`).join('');
    return `<div class="cn-top"><div class="cn-flex"></div>${this.av()}<span class="cn-user">${esc(this.user())}</span><b class="cn-time"></b></div>
      <div class="cn-pivots cn-hrow cn-scroll"><button class="cn-pv" data-cact="search">bing</button>${piv}<button class="cn-pv" data-cact="settings">settings</button></div>
      <div class="cn-main"><div class="cn-tiles cn-hrow cn-scroll"></div></div>${this.hints(true)}`;
  },
  f_x360() {
    const [, list] = this.groups()[this.cat] || this.groups()[0];
    this.el.querySelectorAll('.cn-pv[data-ccat]').forEach(b => b.classList.toggle('on', +b.dataset.ccat === this.cat));
    this.el.querySelector('.cn-tiles').innerHTML = list.slice(0, 15).map((a, i) => this.t(a, i === 0 ? 'cn-big' : '')).join('');
  },

  /* ---------- Xbox One: Pins, Home and a featured column ---------- */
  r_xone() {
    const rec = this.recent(9), pins = (Settings.get('phoneDock') || ['browser', 'linuxfiles', 'terminal', 'claude', 'settings']).map(id => Apps.get(id)).filter(Boolean), games = this.games().slice(0, 4);
    return `<div class="cn-top">${this.av()}<span class="cn-user">${esc(this.user())}</span><div class="cn-flex"></div>${this.act('search', 'search', 'Search')}${this.act('settings', 'settings', 'Settings')}<b class="cn-time"></b></div>
      <div class="cn-main cn-cols cn-hrow cn-scroll">
        <section class="cn-pins"><h3>Pins</h3>${pins.map(a => this.t(a, 'cn-wide')).join('')}</section>
        <section class="cn-home"><h3>Home</h3><div class="cn-hgrid">${rec[0] ? this.t(rec[0], 'cn-big') : ''}${rec.slice(1, 5).map(a => this.t(a)).join('')}${this.act('library', 'apps', 'My games & apps', 'cn-t cn-wide cn-lib')}${this.act('store', 'store', 'Store', 'cn-t cn-wide cn-lib')}</div></section>
        <section class="cn-feat"><h3>Games</h3><div class="cn-fgrid">${games.map(a => this.t(a, 'cn-tall')).join('')}</div></section>
        <section class="cn-feat"><h3>Apps</h3><div class="cn-fgrid">${this.media().slice(4, 8).map(a => this.t(a, 'cn-tall')).join('')}</div></section>
      </div>${this.hints(true)}`;
  },

  /* ---------- Xbox Series X|S: wallpaper, “jump back in” row and category rows ---------- */
  r_xsx() {
    const rows = this.cats().slice(0, 5).map(([c, l]) => `<h3>${esc(c)}</h3><div class="cn-row cn-hrow cn-scroll">${l.slice(0, 16).map(a => this.t(a, '', false)).join('')}</div>`).join('');
    return `<div class="cn-shade"></div>
      <div class="cn-top">${this.av()}${this.act('search', 'search', 'Search')}${this.act('store', 'store', 'Store')}${this.act('settings', 'settings', 'Settings')}${this.act('power', 'power', 'Power')}<div class="cn-flex"></div><span class="cn-bat"></span><b class="cn-time"></b></div>
      <div class="cn-main cn-vscroll cn-scroll"><div class="cn-jump"><b class="cn-title"></b></div>
        <div class="cn-row cn-hrow cn-scroll cn-first">${this.recent(10).map((a, i) => this.t(a, i === 0 ? 'cn-big' : '', false)).join('')}${this.act('library', 'apps', 'My games & apps', 'cn-t cn-lib')}</div>
        ${rows}</div>${this.hints(true)}`;
  },

  /* ---------- Daijisho: a carousel of “platforms”, then a list with artwork ---------- */
  r_daijisho() {
    const gs = this.groups();
    return `<div class="cn-top"><b class="cn-time"></b><div class="cn-flex"></div><span class="cn-bat"></span>${this.act('search', 'search', 'Search')}${this.act('settings', 'settings', 'Settings')}</div>
      <div class="cn-main">
        <div class="cn-car"${this.djOpen ? ' hidden' : ''}><div class="cn-cartrack">${gs.map(([c, l], i) => `<button class="cn-card" data-ccat="${i}"><span class="cn-cico">${svg(CN_CAT_ICON[c] || 'apps')}</span><b>${esc(c)}</b><small>${l.length} app${l.length === 1 ? '' : 's'}</small></button>`).join('')}</div></div>
        <div class="cn-djl"${this.djOpen ? '' : ' hidden'}><div class="cn-djlist cn-scroll"></div><div class="cn-djart"></div></div>
      </div>${this.hints(true)}`;
  },
  f_daijisho() {
    const gs = this.groups(), [c, l] = gs[this.cat] || gs[0];
    const car = this.el.querySelector('.cn-car'), djl = this.el.querySelector('.cn-djl');
    car.hidden = this.djOpen; djl.hidden = !this.djOpen;
    this.el.querySelectorAll('.cn-card').forEach((b, i) => b.classList.toggle('on', i === this.cat));
    const tr = this.el.querySelector('.cn-cartrack'); tr.style.transform = `translateX(${-this.cat * 300}px)`;
    if (this.djOpen) this.el.querySelector('.cn-djlist').innerHTML = `<h2>${esc(c)}</h2>` + l.map(a => this.t(a, 'cn-li')).join('');
  },
  nav_daijisho(d) {
    if (this.djOpen) return false;
    if (d === 'left' || d === 'right') { const n = clamp(this.cat + (d === 'left' ? -1 : 1), 0, this.groups().length - 1); this.cat = n; this.fill(); this.focus(this.el.querySelectorAll('.cn-card')[n], false); return true; }
    return false;
  },

  /* ---------- iiSU: soft bubbles on a dotted background, category chips, a round-button dock ---------- */
  r_iisu() {
    return `<div class="cn-top">${this.av()}<span class="cn-user">${esc(this.user())}</span><div class="cn-flex"></div><span class="cn-bat"></span><b class="cn-time"></b></div>
      <div class="cn-chips cn-hrow cn-scroll">${this.groups().map(([c], i) => `<button class="cn-chip" data-ccat="${i}">${svg(CN_CAT_ICON[c] || 'apps')}<span>${esc(c)}</span></button>`).join('')}</div>
      <div class="cn-main"><div class="cn-bub cn-hrow cn-scroll"></div><b class="cn-title"></b></div>
      <div class="cn-dockbar">${this.act('search', 'search', 'Search')}${this.act('store', 'store', 'Store')}${this.act('library', 'apps', 'All apps')}${this.act('settings', 'settings', 'Settings')}${this.act('power', 'power', 'Power')}</div>${this.hints(true)}`;
  },
  f_iisu() {
    const [, l] = this.groups()[this.cat] || this.groups()[0];
    this.el.querySelectorAll('.cn-chip').forEach(b => b.classList.toggle('on', +b.dataset.ccat === this.cat));
    this.el.querySelector('.cn-bub').innerHTML = l.map(a => this.t(a, '', false)).join('');
  },

  /* ---------- Beacon: platform sidebar on the left, a grid of covers on the right ---------- */
  r_beacon() {
    return `<aside class="cn-side cn-scroll"><div class="cn-brand">${svg('gamepad')}<b>Library</b></div>
        ${this.groups().map(([c, l], i) => `<button class="cn-sb" data-ccat="${i}">${svg(CN_CAT_ICON[c] || 'apps')}<span>${esc(c)}</span><small>${l.length}</small></button>`).join('')}
        <div class="cn-flex"></div>${this.act('search', 'search', 'Search', 'cn-sb')}${this.act('settings', 'settings', 'Settings', 'cn-sb')}</aside>
      <div class="cn-bmain"><div class="cn-top"><b class="cn-title"></b><div class="cn-flex"></div><span class="cn-bat"></span><b class="cn-time"></b></div>
        <div class="cn-main cn-bgrid cn-scroll"></div></div>${this.hints(true)}`;
  },
  f_beacon() {
    const [, l] = this.groups()[this.cat] || this.groups()[0];
    this.el.querySelectorAll('.cn-sb[data-ccat]').forEach(b => b.classList.toggle('on', +b.dataset.ccat === this.cat));
    this.el.querySelector('.cn-bgrid').innerHTML = l.map(a => this.t(a, 'cn-cover')).join('');
  },

  /* ---------- focus & navigation ---------- */
  focusables() { return [...this.el.querySelectorAll(CN_FOC)].filter(n => n.offsetParent !== null); },
  focus(n, scroll = true) {
    if (!n) return;
    if (this.f && this.f !== n) this.f.classList.remove('cn-f');
    this.f = n; n.classList.add('cn-f');
    if (scroll) this.reveal(n);
    if (n.dataset.ccat != null && this.k !== 'ps3' && this.k !== 'daijisho' && +n.dataset.ccat !== this.cat) { this.cat = +n.dataset.ccat; this.fill(); }
    if (n.dataset.ctab != null && +n.dataset.ctab !== this.tab) { this.tab = +n.dataset.ctab; this.fill(); }
    if (n.dataset.capp) this.hero(Apps.get(n.dataset.capp));
  },
  /** Scroll every scrollable ancestor (marked .cn-scroll) just enough to show the focused element. */
  reveal(n) {
    for (let s = n.parentElement; s && s !== this.el; s = s.parentElement) {
      if (!s.classList.contains('cn-scroll')) continue;
      const r = n.getBoundingClientRect(), sr = s.getBoundingClientRect(), p = 48;
      let dx = 0, dy = 0;
      if (s.scrollWidth > s.clientWidth) { if (r.left < sr.left + p) dx = r.left - sr.left - p; else if (r.right > sr.right - p) dx = r.right - sr.right + p; }
      if (s.scrollHeight > s.clientHeight) { if (r.top < sr.top + p) dy = r.top - sr.top - p; else if (r.bottom > sr.bottom - p) dy = r.bottom - sr.bottom + p; }
      if (dx || dy) s.scrollBy({ left: dx, top: dy, behavior: Settings.get('reduceMotion') ? 'auto' : 'smooth' });
    }
  },
  hero(a) {
    if (!a) return;
    this.sel = a.id;
    this.el.style.setProperty('--hc', a.color || '#334');
    this.el.querySelectorAll('.cn-title').forEach(n => { n.textContent = a.name; });
    this.el.querySelectorAll('.cn-sub').forEach(n => { n.textContent = this.desc(a); });
    const art = this.el.querySelector('.cn-djart');
    if (art) art.innerHTML = `<div class="cn-artbox" style="--c:${esc(a.color || '#333')}">${tile(a.icon, a.color)}</div><b>${esc(a.name)}</b><small>${esc(this.desc(a))}</small>`;
  },
  nav(d) {
    const own = this['nav_' + this.k];
    if (own && own.call(this, d)) return;
    const all = this.focusables(); if (!all.length) return;
    if (!this.f || !all.includes(this.f)) { this.focus(all[0]); return; }
    const c = this.f.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2, hz = d === 'left' || d === 'right';
    let best = null, bd = Infinity;
    all.forEach(n => {
      if (n === this.f) return;
      const r = n.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const main = d === 'left' ? -dx : d === 'right' ? dx : d === 'up' ? -dy : dy;
      if (main <= 4) return;
      // distance from our edge to the other box along the cross axis (0 when they overlap)
      const gap = hz ? Math.max(0, r.top - c.bottom, c.top - r.bottom) : Math.max(0, r.left - c.right, c.left - r.right);
      const score = main + gap * 4 + (hz ? Math.abs(dy) : Math.abs(dx)) * .3;
      if (score < bd) { bd = score; best = n; }
    });
    if (best) this.focus(best);
  },
  activate() { if (this.f) this.f.click(); },
  back() {
    if (this.k === 'daijisho' && this.djOpen) { this.djOpen = false; this.fill(); this.focus(this.el.querySelectorAll('.cn-card')[this.cat], false); return; }
    const first = this.el.querySelector('.cn-main [data-capp]'); if (first) this.focus(first);
  },
  homeVisible() { return !!this.k && Session.state === 'desktop' && !WM.list().some(w => !w.minimized); },
  goHome() { WM.list().filter(w => !w.minimized).forEach(w => WM.minimize(w)); setTimeout(() => this.el.focus({ preventScroll: true }), 50); },
  onKey(e) {
    if (!this.k || e.ctrlKey || e.altKey || e.metaKey || !this.homeVisible()) return;
    const t = e.target; if (!(t === document.body || t === document.documentElement || this.el.contains(t))) return;
    if (document.querySelector('.ctx, #start-menu.open, #spotlight:not([hidden]), .popover.open')) return;
    const map = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
    if (map[e.key]) this.nav(map[e.key]);
    else if (e.key === 'Enter' || e.key === ' ') this.activate();
    else if (e.key === 'Escape' || e.key === 'Backspace') this.back();
    else return;
    e.preventDefault(); e.stopPropagation();
  },
  /** Gamepad: D-pad / left stick to move, A to open, B to go back, Home (or Select + Start) to return here. */
  pad() {
    if (this._padOn || !navigator.getGamepads) return;
    const has = () => [...navigator.getGamepads()].some(Boolean);
    if (!has()) return;
    this._padOn = true;
    const prev = {}; let rep = 0;
    const loop = () => {
      const p = [...navigator.getGamepads()].find(Boolean);
      if (!p) { this._padOn = false; return; }
      if (this.k) {
        const b = i => !!(p.buttons[i] && p.buttons[i].pressed), ax = p.axes || [], now = performance.now();
        const dir = b(12) || ax[1] < -.55 ? 'up' : b(13) || ax[1] > .55 ? 'down' : b(14) || ax[0] < -.55 ? 'left' : b(15) || ax[0] > .55 ? 'right' : null;
        const home = b(16) || (b(8) && b(9));
        if (home && !prev.home) this.goHome();
        if (this.homeVisible() && !document.querySelector('.ctx, #start-menu.open, #spotlight:not([hidden])')) {
          if (dir && (dir !== prev.dir || now > rep)) { this.nav(dir); rep = now + (dir !== prev.dir ? 380 : 130); }
          if (b(0) && !prev.a) this.activate();
          if (b(1) && !prev.b) this.back();
        }
        Object.assign(prev, { dir, home, a: b(0), b: b(1) });
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },
  onWm() {
    if (!this.k) return;
    const w = WM.active;
    if (w && w.appId && !w.minimized) {
      const r = Store.get('console.recent', []) || [];
      if (r[0] !== w.appId) Store.set('console.recent', [w.appId].concat(r.filter(x => x !== w.appId)).slice(0, 20));
    }
    const vis = this.homeVisible();
    this.guide.hidden = vis;
    if (vis && this._vis === false) this.render();   // coming back home: refresh the recent row
    this._vis = vis;
  },
  launch(id) {
    const w = WM.open(id);
    if (w && Settings.get('consoleMax') !== false && !w.maximized && WM.maximize) WM.maximize(w);
  },
  onClick(e) {
    const a = e.target.closest('[data-capp]'); if (a) { this.launch(a.dataset.capp); return; }
    const c = e.target.closest('[data-ccat]');
    if (c) {
      const i = +c.dataset.ccat;
      if (this.k === 'ps3') { this.xmb.c = i; this.f_ps3(true); return; }
      if (this.k === 'daijisho') { this.cat = i; this.djOpen = true; this.fill(); this.focus(this.el.querySelector('.cn-djlist [data-capp]') || c, true); return; }
      this.cat = i; this.fill(); this.focus(c, false); return;
    }
    const t = e.target.closest('[data-ctab]'); if (t) { this.tab = +t.dataset.ctab; this.fill(); this.focus(t, false); return; }
    const b = e.target.closest('[data-cact]'); if (b) this.action(b.dataset.cact, b);
  },
  action(id, el) {
    const r = el.getBoundingClientRect();
    const power = () => ContextMenu.show(r.left, r.bottom + 4, [
      { label: 'Lock', icon: 'lock', action: () => Session.lock() },
      { label: 'Sleep', icon: 'sleep', action: () => Session.sleep() },
      { label: 'Restart', icon: 'reload', action: () => Session.restart() },
      { label: 'Turn off', icon: 'power', action: () => Session.shutdown() },
      '-',
      { label: 'Switch to desktop layout', icon: 'workspaces', action: () => Theme.setLayout('pop') }
    ]);
    ({
      open: () => this.sel && this.launch(this.sel),
      menu: () => { const id = this.sel, a = Apps.get(id); if (a) ContextMenu.show(r.left, r.bottom + 4, [{ label: `Open ${a.name}`, icon: 'play', action: () => this.launch(id) }, { label: 'Remove from recent', icon: 'close', action: () => { Store.set('console.recent', (Store.get('console.recent', []) || []).filter(x => x !== id)); this.render(); } }]); },
      search: () => Spotlight.show(),
      settings: () => this.launch('settings'),
      appearance: () => WM.open('settings', { section: 'layout' }),
      store: () => this.launch('store'),
      music: () => this.launch('music'),
      notifications: () => { const b = $('#pn-clock'); if (b) setTimeout(() => b.click(), 0); },
      library: () => StartMenu.show(),
      profile: () => WM.open('settings', { section: 'users' }),
      lock: () => Session.lock(), logout: () => Session.lock(), shutdown: () => Session.shutdown(),
      power
    })[id]?.();
  },
  tick() {
    if (!this.k || !this.el.firstChild) return;
    const d = new Date(), h12 = !Settings.get('clock24');
    this.el.querySelectorAll('.cn-time').forEach(n => { n.textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: h12 }); });
    this.el.querySelectorAll('.cn-date').forEach(n => { n.textContent = d.toLocaleDateString([], { day: 'numeric', month: 'numeric' }); });
    const b = typeof Panel !== 'undefined' && Panel.battery;
    this.el.querySelectorAll('.cn-bat').forEach(n => { n.textContent = b ? `${Math.round(b.level * 100)}%${b.charging ? ' ⚡' : ''}` : ''; });
  }
};

