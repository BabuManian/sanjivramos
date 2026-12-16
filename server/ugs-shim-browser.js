/* Runs INSIDE Game Stash game pages (browser code, inlined by games.js — not a server module).
   Those pages are sandboxed (their own "null" origin, so they can't touch SanjivramOS), which makes the browser refuse
   IndexedDB and service workers. Emulators (EmulatorJS), Unity and many web games need them, so here are stand-ins:
   - navigator.serviceWorker: a harmless stub (reading the real one throws).
   - indexedDB: a complete in-memory IndexedDB. Small databases (game saves) are kept with the game's other saved data
     (the localStorage stand-in's store, window.__sjugsStore), so saves survive; big caches (ROMs, cores, assets) don't. */
(function () {
  'use strict';
  if (self.origin !== 'null') return;
  /* ---------- service worker ---------- */
  try { void navigator.serviceWorker; } catch (e) {
    var reg = { scope: location.href, active: null, installing: null, waiting: null, navigationPreload: null, onupdatefound: null,
      update: function () { return Promise.resolve(reg); }, unregister: function () { return Promise.resolve(true); }, addEventListener: function () {}, removeEventListener: function () {} };
    var sw = { controller: null, ready: Promise.resolve(reg), oncontrollerchange: null, onmessage: null, onmessageerror: null,
      register: function () { return Promise.resolve(reg); }, getRegistration: function () { return Promise.resolve(undefined); }, getRegistrations: function () { return Promise.resolve([]); },
      startMessages: function () {}, addEventListener: function () {}, removeEventListener: function () {} };
    try { Object.defineProperty(navigator, 'serviceWorker', { value: sw, configurable: true }); } catch (e2) {}
  }
  /* ---------- IndexedDB ---------- */
  var blocked = false;
  try { indexedDB.open('__sj_probe__'); } catch (e) { blocked = true; }
  if (!blocked) return;
  var HOP = Object.prototype.hasOwnProperty, DBS = {}, ST = self.__sjugsStore || null;
  var later = function (f) { setTimeout(f, 0); };
  function dom(name, msg) { try { return new DOMException(msg || name, name); } catch (e) { var er = new Error(msg || name); er.name = name; return er; } }
  function list(a) { a = a.slice().sort(); a.contains = function (x) { return a.indexOf(x) >= 0; }; a.item = function (i) { return a[i] === undefined ? null : a[i]; }; return a; }
  var clone = typeof structuredClone === 'function' ? function (v) { try { return structuredClone(v); } catch (e) { return v; } } : function (v) { return v; };
  /* keys: number < Date < string < binary < array (the IndexedDB order) */
  function rank(k) { if (typeof k === 'number') return isNaN(k) ? -1 : 0; if (k instanceof Date) return isNaN(+k) ? -1 : 1; if (typeof k === 'string') return 2; if (k instanceof ArrayBuffer || ArrayBuffer.isView(k)) return 3; if (Array.isArray(k)) { for (var i = 0; i < k.length; i++) if (rank(k[i]) < 0) return -1; return 4; } return -1; }
  function bytes(b) { return b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength); }
  function cmp(a, b) {
    var ra = rank(a), rb = rank(b);
    if (ra < 0 || rb < 0) throw dom('DataError', 'Not a valid key');
    if (ra !== rb) return ra < rb ? -1 : 1;
    if (ra === 0 || ra === 2) return a < b ? -1 : a > b ? 1 : 0;
    if (ra === 1) return +a < +b ? -1 : +a > +b ? 1 : 0;
    if (ra === 3) { var x = bytes(a), y = bytes(b), n = Math.min(x.length, y.length); for (var i = 0; i < n; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return x.length < y.length ? -1 : x.length > y.length ? 1 : 0; }
    for (var j = 0; j < Math.min(a.length, b.length); j++) { var c = cmp(a[j], b[j]); if (c) return c; }
    return a.length < b.length ? -1 : a.length > b.length ? 1 : 0;
  }
  function getPath(v, kp) {
    if (Array.isArray(kp)) { var out = []; for (var i = 0; i < kp.length; i++) { var x = getPath(v, kp[i]); if (x === undefined) return undefined; out.push(x); } return out; }
    if (kp === '') return v;
    var parts = String(kp).split('.');
    for (var j = 0; j < parts.length; j++) { if (v == null || typeof v !== 'object' && typeof v !== 'string') return undefined; v = v[parts[j]]; }
    return v;
  }
  function setPath(v, kp, val) { var parts = String(kp).split('.'); for (var i = 0; i < parts.length - 1; i++) { if (v[parts[i]] == null) v[parts[i]] = {}; v = v[parts[i]]; } v[parts[parts.length - 1]] = val; }
  function KR(lower, upper, lo, uo) { this.lower = lower; this.upper = upper; this.lowerOpen = !!lo; this.upperOpen = !!uo; }
  KR.prototype.includes = function (k) {
    if (this.lower !== undefined) { var c = cmp(k, this.lower); if (c < 0 || (c === 0 && this.lowerOpen)) return false; }
    if (this.upper !== undefined) { var d = cmp(k, this.upper); if (d > 0 || (d === 0 && this.upperOpen)) return false; }
    return true;
  };
  KR.only = function (k) { if (rank(k) < 0) throw dom('DataError'); return new KR(k, k, false, false); };
  KR.lowerBound = function (k, o) { return new KR(k, undefined, o, false); };
  KR.upperBound = function (k, o) { return new KR(undefined, k, false, o); };
  KR.bound = function (a, b, lo, uo) { if (cmp(a, b) > 0) throw dom('DataError', 'lower is greater than upper'); return new KR(a, b, lo, uo); };
  function range(q) { return q == null ? null : q instanceof KR ? q : KR.only(q); }
  /* events */
  function Target() {}
  Target.prototype.addEventListener = function (t, f) { if (!f) return; this._l = this._l || {}; (this._l[t] = this._l[t] || []).push(f); };
  Target.prototype.removeEventListener = function (t, f) { var a = this._l && this._l[t]; if (a) { var i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } };
  Target.prototype.dispatchEvent = function (ev) { fire(this, ev.type, ev); return true; };
  function fire(t, type, extra) {
    var ev = { type: type, target: t, currentTarget: t, bubbles: false, cancelable: true, defaultPrevented: false, timeStamp: Date.now(),
      preventDefault: function () { this.defaultPrevented = true; }, stopPropagation: function () {}, stopImmediatePropagation: function () {} };
    if (extra) for (var k in extra) if (k !== 'type') ev[k] = extra[k];
    var h = t['on' + type], l = (t._l && t._l[type] || []).slice();
    if (typeof h === 'function') try { h.call(t, ev); } catch (e) { later(function () { throw e; }); }
    for (var i = 0; i < l.length; i++) try { typeof l[i] === 'function' ? l[i].call(t, ev) : l[i].handleEvent(ev); } catch (e) { later(function () { throw e; }); }
    return ev;
  }
  function Req(source, tx) { this.source = source || null; this.transaction = tx || null; this.readyState = 'pending'; this.result = undefined; this.error = null; this.onsuccess = this.onerror = null; }
  Req.prototype = Object.create(Target.prototype);
  /* transactions: requests run in order, then 'complete' fires once nothing else was asked for */
  function Tx(db, names, mode) {
    this.db = db; this.mode = mode || 'readonly'; this.objectStoreNames = list(names); this.error = null; this.durability = 'default';
    this.oncomplete = this.onerror = this.onabort = null; this._q = []; this._done = false; this._busy = false; var self = this; later(function () { self._run(); });
  }
  Tx.prototype = Object.create(Target.prototype);
  Tx.prototype.objectStore = function (n) {
    if (this._done) throw dom('InvalidStateError', 'The transaction has finished.');
    var s = this.db._d.stores[n]; if (!s || (this.mode !== 'versionchange' && this.objectStoreNames.indexOf(n) < 0)) throw dom('NotFoundError', 'No objectStore named ' + n + ' in this transaction');
    return new OS(this, s);
  };
  Tx.prototype._add = function (fn, source, req) { if (this._done) throw dom('TransactionInactiveError', 'The transaction has finished.'); var r = req || new Req(source, this); this._q.push([r, fn]); if (!this._busy) { var self = this; later(function () { self._run(); }); } return r; };
  Tx.prototype._run = function () {
    if (this._done || this._busy) return; this._busy = true;
    while (this._q.length && !this._done) {
      var it = this._q.shift(), r = it[0];
      try { r.result = it[1](); r.error = null; r.readyState = 'done'; fire(r, 'success'); }
      catch (e) { r.error = e; r.result = undefined; r.readyState = 'done'; var ev = fire(r, 'error', { error: e }); if (!ev.defaultPrevented) { this._busy = false; this.abort(e); return; } }
    }
    this._busy = false;
    var self = this; if (!this._done) later(function () { if (self._done) return; if (self._q.length) self._run(); else self._commit(); });
  };
  Tx.prototype._commit = function () { if (this._done) return; this._done = true; if (this.mode !== 'readonly') persist(this.db._d); fire(this, 'complete'); if (this._onfinish) this._onfinish(); };
  Tx.prototype.abort = function (e) { if (this._done) return; this._done = true; this._q = []; this.error = e || dom('AbortError'); fire(this, 'error', { error: this.error }); fire(this, 'abort'); if (this._onfinish) this._onfinish(this.error); };
  Tx.prototype.commit = function () { var self = this; later(function () { if (!self._q.length) self._commit(); }); };
  /* databases */
  function DB(d) { this._d = d; this.name = d.name; this.onversionchange = this.onclose = this.onabort = this.onerror = null; }
  DB.prototype = Object.create(Target.prototype);
  Object.defineProperty(DB.prototype, 'version', { get: function () { return this._d.version; } });
  Object.defineProperty(DB.prototype, 'objectStoreNames', { get: function () { return list(Object.keys(this._d.stores)); } });
  DB.prototype.createObjectStore = function (n, o) {
    if (!this._utx) throw dom('InvalidStateError', 'Only while upgrading the database');
    o = o || {}; n = String(n); if (this._d.stores[n]) throw dom('ConstraintError', 'An objectStore named ' + n + ' already exists');
    var s = this._d.stores[n] = { name: n, keyPath: o.keyPath == null ? null : o.keyPath, autoIncrement: !!o.autoIncrement, recs: [], seq: 1, indexes: {} };
    return new OS(this._utx, s);
  };
  DB.prototype.deleteObjectStore = function (n) { if (!this._utx) throw dom('InvalidStateError'); if (!this._d.stores[n]) throw dom('NotFoundError'); delete this._d.stores[n]; };
  DB.prototype.transaction = function (names, mode) {
    names = typeof names === 'string' ? [names] : Array.prototype.slice.call(names);
    for (var i = 0; i < names.length; i++) if (!this._d.stores[names[i]]) throw dom('NotFoundError', 'No objectStore named ' + names[i]);
    if (!names.length) throw dom('InvalidAccessError');
    return new Tx(this, names, mode === 'readwrite' ? 'readwrite' : 'readonly');
  };
  DB.prototype.close = function () {};
  /* object stores */
  function find(recs, k) { var lo = 0, hi = recs.length - 1; while (lo <= hi) { var m = (lo + hi) >> 1, c = cmp(recs[m].k, k); if (c === 0) return m; if (c < 0) lo = m + 1; else hi = m - 1; } return -lo - 1; }
  function OS(tx, s) { this.transaction = tx; this._s = s; this.name = s.name; this.keyPath = s.keyPath; this.autoIncrement = s.autoIncrement; }
  Object.defineProperty(OS.prototype, 'indexNames', { get: function () { return list(Object.keys(this._s.indexes)); } });
  function writable(tx) { if (tx.mode === 'readonly') throw dom('ReadOnlyError', 'The transaction is read-only.'); }
  function putRec(s, v, key, noOverwrite) {
    if (s.keyPath != null) {
      if (key !== undefined) throw dom('DataError', 'The object store uses in-line keys and the key parameter was provided.');
      key = getPath(v, s.keyPath);
      if (key === undefined) { if (!s.autoIncrement) throw dom('DataError', 'No key'); key = s.seq++; setPath(v, s.keyPath, key); }
    } else if (key === undefined) { if (!s.autoIncrement) throw dom('DataError', 'No key'); key = s.seq++; }
    if (rank(key) < 0) throw dom('DataError', 'Not a valid key');
    if (s.autoIncrement && typeof key === 'number' && key >= s.seq) s.seq = Math.floor(key) + 1;
    for (var n in s.indexes) { var ix = s.indexes[n]; if (!ix.unique) continue; var ik = getPath(v, ix.keyPath); if (ik === undefined || rank(ik) < 0) continue;
      for (var i = 0; i < s.recs.length; i++) { var o = s.recs[i]; if (cmp(o.k, key) !== 0) { var ok = getPath(o.v, ix.keyPath); if (ok !== undefined && rank(ok) >= 0 && cmp(ok, ik) === 0) throw dom('ConstraintError', 'Unique index ' + n); } } }
    var at = find(s.recs, key);
    if (at >= 0) { if (noOverwrite) throw dom('ConstraintError', 'Key already exists in the object store.'); s.recs[at].v = v; }
    else s.recs.splice(-at - 1, 0, { k: key, v: v });
    return key;
  }
  function matching(s, q) { var r = range(q), out = []; for (var i = 0; i < s.recs.length; i++) if (!r || r.includes(s.recs[i].k)) out.push(s.recs[i]); return out; }
  OS.prototype.put = function (v, k) { writable(this.transaction); var s = this._s, c = clone(v); return this.transaction._add(function () { return putRec(s, c, k, false); }, this); };
  OS.prototype.add = function (v, k) { writable(this.transaction); var s = this._s, c = clone(v); return this.transaction._add(function () { return putRec(s, c, k, true); }, this); };
  OS.prototype.get = function (q) { var s = this._s; if (q === undefined) throw dom('DataError'); return this.transaction._add(function () { var m = matching(s, q)[0]; return m ? clone(m.v) : undefined; }, this); };
  OS.prototype.getKey = function (q) { var s = this._s; return this.transaction._add(function () { var m = matching(s, q)[0]; return m ? m.k : undefined; }, this); };
  OS.prototype.getAll = function (q, n) { var s = this._s; return this.transaction._add(function () { return matching(s, q).slice(0, n || Infinity).map(function (r) { return clone(r.v); }); }, this); };
  OS.prototype.getAllKeys = function (q, n) { var s = this._s; return this.transaction._add(function () { return matching(s, q).slice(0, n || Infinity).map(function (r) { return r.k; }); }, this); };
  OS.prototype.count = function (q) { var s = this._s; return this.transaction._add(function () { return matching(s, q).length; }, this); };
  OS.prototype.delete = function (q) { writable(this.transaction); var s = this._s; return this.transaction._add(function () { var r = range(q); s.recs = s.recs.filter(function (x) { return !r.includes(x.k); }); return undefined; }, this); };
  OS.prototype.clear = function () { writable(this.transaction); var s = this._s; return this.transaction._add(function () { s.recs = []; return undefined; }, this); };
  OS.prototype.openCursor = function (q, dir) { return cursor(this, this._s, null, q, dir, false); };
  OS.prototype.openKeyCursor = function (q, dir) { return cursor(this, this._s, null, q, dir, true); };
  OS.prototype.createIndex = function (n, kp, o) { if (this.transaction.mode !== 'versionchange') throw dom('InvalidStateError'); o = o || {}; if (this._s.indexes[n]) throw dom('ConstraintError'); this._s.indexes[n] = { name: n, keyPath: kp, unique: !!o.unique, multiEntry: !!o.multiEntry }; return new IX(this, this._s.indexes[n]); };
  OS.prototype.deleteIndex = function (n) { delete this._s.indexes[n]; };
  OS.prototype.index = function (n) { var ix = this._s.indexes[n]; if (!ix) throw dom('NotFoundError', 'No index named ' + n); return new IX(this, ix); };
  /* indexes */
  function IX(os, ix) { this.objectStore = os; this._ix = ix; this.name = ix.name; this.keyPath = ix.keyPath; this.unique = ix.unique; this.multiEntry = ix.multiEntry; }
  function ixEntries(s, ix, q) {
    var r = range(q), out = [];
    for (var i = 0; i < s.recs.length; i++) {
      var rec = s.recs[i], ik = getPath(rec.v, ix.keyPath);
      if (ik === undefined) continue;
      var keys = ix.multiEntry && Array.isArray(ik) ? ik : [ik];
      for (var j = 0; j < keys.length; j++) if (rank(keys[j]) >= 0 && (!r || r.includes(keys[j]))) out.push({ k: keys[j], pk: rec.k, v: rec.v });
    }
    out.sort(function (a, b) { return cmp(a.k, b.k) || cmp(a.pk, b.pk); });
    return out;
  }
  IX.prototype.get = function (q) { var s = this.objectStore._s, ix = this._ix; return this.objectStore.transaction._add(function () { var m = ixEntries(s, ix, q)[0]; return m ? clone(m.v) : undefined; }, this); };
  IX.prototype.getKey = function (q) { var s = this.objectStore._s, ix = this._ix; return this.objectStore.transaction._add(function () { var m = ixEntries(s, ix, q)[0]; return m ? m.pk : undefined; }, this); };
  IX.prototype.getAll = function (q, n) { var s = this.objectStore._s, ix = this._ix; return this.objectStore.transaction._add(function () { return ixEntries(s, ix, q).slice(0, n || Infinity).map(function (e) { return clone(e.v); }); }, this); };
  IX.prototype.getAllKeys = function (q, n) { var s = this.objectStore._s, ix = this._ix; return this.objectStore.transaction._add(function () { return ixEntries(s, ix, q).slice(0, n || Infinity).map(function (e) { return e.pk; }); }, this); };
  IX.prototype.count = function (q) { var s = this.objectStore._s, ix = this._ix; return this.objectStore.transaction._add(function () { return ixEntries(s, ix, q).length; }, this); };
  IX.prototype.openCursor = function (q, dir) { return cursor(this, this.objectStore._s, this._ix, q, dir, false); };
  IX.prototype.openKeyCursor = function (q, dir) { return cursor(this, this.objectStore._s, this._ix, q, dir, true); };
  /* cursors */
  function cursor(src, s, ix, q, dir, keyOnly) {
    dir = dir || 'next';
    var os = ix ? src.objectStore : src, tx = os.transaction, items = null, pos = -1, req = new Req(src, tx), cur;
    function load() {
      items = ix ? ixEntries(s, ix, q) : matching(s, q).map(function (r) { return { k: r.k, pk: r.k, v: r.v }; });
      if (dir.indexOf('prev') === 0) items.reverse();
      if (dir.indexOf('unique') > 0) { var seen = []; items = items.filter(function (e) { for (var i = 0; i < seen.length; i++) if (cmp(seen[i], e.k) === 0) return false; seen.push(e.k); return true; }); }
    }
    function step(n, toKey, toPk) {
      return function () {
        if (!items) load();
        pos += n || 1;
        while (pos < items.length && toKey !== undefined) { var c = cmp(items[pos].k, toKey) * (dir.indexOf('prev') === 0 ? -1 : 1); if (c > 0 || (c === 0 && (toPk === undefined || cmp(items[pos].pk, toPk) * (dir.indexOf('prev') === 0 ? -1 : 1) >= 0))) break; pos++; }
        if (pos >= items.length) return null;
        var e = items[pos]; cur.key = e.k; cur.primaryKey = e.pk; if (!keyOnly) cur.value = clone(e.v); return cur;
      };
    }
    cur = { source: src, direction: dir, request: req, key: undefined, primaryKey: undefined,
      continue: function (k) { tx._add(step(1, k), src, req); },
      continuePrimaryKey: function (k, pk) { tx._add(step(1, k, pk), src, req); },
      advance: function (n) { tx._add(step(n), src, req); },
      update: function (v) { writable(tx); var pk = cur.primaryKey, c = clone(v); return tx._add(function () { return putRec(s, c, s.keyPath != null ? undefined : pk, false); }, src); },
      delete: function () { writable(tx); var pk = cur.primaryKey; return tx._add(function () { var at = find(s.recs, pk); if (at >= 0) s.recs.splice(at, 1); return undefined; }, src); } };
    return tx._add(step(1), src, req);
  }
  /* saving small databases with the game's other saved data */
  var BIG = /(^|[^a-z])(cache|caches|core|cores|roms?|bios|assets?|states?|files?db|unitycache)([^a-z]|$)/i, LIMIT = 300000, pend = {};
  function b64(u) { var s = ''; for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function unb64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function enc(v) {
    if (v == null || typeof v !== 'object') return typeof v === 'number' && !isFinite(v) ? { '~t': 'num', v: String(v) } : v;
    if (v instanceof Date) return { '~t': 'date', v: +v };
    if (v instanceof ArrayBuffer) return { '~t': 'ab', b: b64(new Uint8Array(v)) };
    if (ArrayBuffer.isView(v)) return { '~t': v.constructor.name, b: b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (typeof Blob !== 'undefined' && v instanceof Blob) return null;
    if (Array.isArray(v)) return v.map(enc);
    var o = {}; for (var k in v) if (HOP.call(v, k)) o[k] = enc(v[k]); return o;
  }
  function dec(v) {
    if (v == null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(dec);
    var t = v['~t'];
    if (t) { if (t === 'date') return new Date(v.v); if (t === 'num') return Number(v.v); var u = unb64(v.b); if (t === 'ab') return u.buffer; var C = self[t]; return C && C.BYTES_PER_ELEMENT ? new C(u.buffer, 0, u.byteLength / C.BYTES_PER_ELEMENT) : u; }
    var o = {}; for (var k in v) o[k] = dec(v[k]); return o;
  }
  function persist(d) {
    if (!ST || BIG.test(d.name) || pend[d.name]) return;
    pend[d.name] = setTimeout(function () {
      delete pend[d.name];
      var snap = { v: d.version, s: {} };
      for (var n in d.stores) { var s = d.stores[n]; snap.s[n] = { kp: s.keyPath, ai: s.autoIncrement, seq: s.seq, ix: s.indexes, r: s.recs.map(function (r) { return [enc(r.k), enc(r.v)]; }) }; }
      var j; try { j = JSON.stringify(snap); } catch (e) { return; }
      var key = '__sjidb:' + d.name;
      if (j.length > LIMIT) { if (HOP.call(ST.d, key)) { delete ST.d[key]; ST.save(); } return; }
      if (ST.d[key] !== j) { ST.d[key] = j; ST.save(); }
    }, 400);
  }
  if (ST) for (var key in ST.d) if (key.indexOf('__sjidb:') === 0) try {
    var snap = JSON.parse(ST.d[key]), name = key.slice(8), d = DBS[name] = { name: name, version: snap.v, stores: {} };
    for (var n in snap.s) { var x = snap.s[n]; d.stores[n] = { name: n, keyPath: x.kp, autoIncrement: x.ai, seq: x.seq, indexes: x.ix || {}, recs: x.r.map(function (r) { return { k: dec(r[0]), v: dec(r[1]) }; }) }; }
  } catch (e) {}
  /* the factory */
  var factory = {
    open: function (name, version) {
      name = String(name);
      if (version !== undefined && (!(version >= 1) || version !== Math.floor(version))) throw new TypeError('The version provided must be a positive integer');
      var req = new Req(null, null); req.onupgradeneeded = req.onblocked = null;
      later(function () {
        var d = DBS[name], old = d ? d.version : 0, v = version === undefined ? (old || 1) : version;
        if (v < old) { req.error = dom('VersionError', 'The requested version (' + v + ') is less than the existing version (' + old + ').'); req.readyState = 'done'; fire(req, 'error', { error: req.error }); return; }
        if (!d) d = DBS[name] = { name: name, version: 0, stores: {} };
        var db = new DB(d);
        req.result = db;
        if (v > old) {
          d.version = v; var tx = new Tx(db, Object.keys(d.stores), 'versionchange'); db._utx = tx; req.transaction = tx; req.readyState = 'done';
          tx._onfinish = function (err) {
            db._utx = null; req.transaction = null;
            if (err) { d.version = old; req.result = undefined; req.error = err; fire(req, 'error', { error: err }); }
            else fire(req, 'success');
          };
          fire(req, 'upgradeneeded', { oldVersion: old, newVersion: v, dataLoss: 'none' });
        } else { req.readyState = 'done'; fire(req, 'success'); }
      });
      return req;
    },
    deleteDatabase: function (name) {
      var req = new Req(null, null); req.onblocked = null;
      later(function () { var old = DBS[name] ? DBS[name].version : 0; delete DBS[name]; if (ST && HOP.call(ST.d, '__sjidb:' + name)) { delete ST.d['__sjidb:' + name]; ST.save(); } req.readyState = 'done'; fire(req, 'success', { oldVersion: old, newVersion: null }); });
      return req;
    },
    databases: function () { return Promise.resolve(Object.keys(DBS).map(function (n) { return { name: n, version: DBS[n].version }; })); },
    cmp: function (a, b) { return cmp(a, b); },
  };
  var put = function (n, v) { try { Object.defineProperty(self, n, { value: v, configurable: true, writable: true }); } catch (e) { try { self[n] = v; } catch (e2) {} } };
  put('indexedDB', factory); put('IDBKeyRange', KR);
  put('IDBRequest', Req); put('IDBOpenDBRequest', Req); put('IDBTransaction', Tx); put('IDBDatabase', DB); put('IDBObjectStore', OS); put('IDBIndex', IX);
  self.__sjidb = { DBS: DBS, persist: persist };   // for SanjivramOS's checks
})();
