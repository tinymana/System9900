// Every screen on the terminal. Each one has draw(c), enter(values, c) and its own function keys.
(function (G) {
  const T = G.TERM, M = G.SIM, D = G.DATA;
  const A = { scr: 'SIGN', c: {}, st: [], msg: null, keep: null, user: 'DESK', hasSave: false, onHost() {}, onSound() {} };
  const { fmt, dow, parse, usd } = M, R = () => M.R();
  const KEY = 'system9900';

  // ---- moving between screens --------------------------------------------
  A.go = (scr, c = {}) => { if (scr !== A.scr) A.st.push([A.scr, A.c]); A.scr = scr; A.c = c; };
  A.swap = (scr, c = {}) => { A.scr = scr; A.c = c; };
  A.back = () => { const p = A.st.pop(); if (p) [A.scr, A.c] = p; else A.home(); };
  A.home = () => { A.st = []; A.scr = 'MENU'; A.c = {}; };
  A.say = t => { A.msg = [t, 'w']; };
  A.err = (t, f) => { A.msg = [t, 'wR']; A.keep = f || true; A.onSound('err'); };
  const sure = (c, k, t) => { if (c.sure === k) { c.sure = ''; return true; } A.err(t); c.arm = k; return false; };

  A.keys = () => {
    const s = SCR[A.scr]; if (s.bare) return s.keys ? s.keys(A.c) : {};
    return { F1: ['Help', () => A.go('HELP')], F3: ['Resort', v => resort(v)], ...(A.scr === 'MENU' ? {} : { F4: ['Back', () => A.back()] }), F9: ['Next call', nextCall], F12: ['Cancel', () => A.home()], ...(s.keys ? s.keys(A.c) : {}) };
  };
  // One trip to the host: run the key, move the clock, save, redraw.
  A.key = k => {
    const s = SCR[A.scr], v = T.vals(), map = A.keys(), c = A.c;
    let f = k === 'Enter' ? s.enter : map[k] && map[k][1];
    if (k === 'PageDown' || k === 'PageUp') f = (v, c) => page(c, k === 'PageDown' ? 1 : -1);
    if (k === 'F8' && !map.F8 && s.page8) f = s.page8;
    if (!f) { T.lock = k === 'Enter' ? '' : k.toUpperCase() + ' IS NOT USED ON THIS SCREEN'; A.onSound('err'); return T.paint(); }
    A.run(() => f(v, c), v, /^(Enter|F\d+)$/.test(k) && k !== 'F9' && k !== 'F1');
  };
  A.run = (f, v, host = true) => {
    const c = A.c; A.msg = null; A.keep = null; c.arm = '';
    f(); c.sure = c.arm;
    if (host && M.S && !SCR[A.scr].bare) { M.S.today.trips++; M.trip(); }
    A.save(); A.draw(A.keep ? v : null); A.onHost(); A.onSound('enter');
  };
  A.save = () => { if (M.S) try { localStorage.setItem(KEY, JSON.stringify({ ...M.S, events: [], user: A.user })); } catch (e) { /* private window */ } };
  A.saved = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } };

  A.draw = v => {
    const s = SCR[A.scr], pos = [T.r, T.c]; T.clear(); T.lock = '';
    if (!s.bare) {
      const S = M.S, r = R(); T.put(1, 2, 'SYS9900', 'b'); T.mid(1, (typeof s.title === 'function' ? s.title(A.c) : s.title).toUpperCase(), 'w'); T.right(1, 79, dow(S.day) + ' ' + fmt(S.day), 't');
      T.put(2, 2, 'RESORT: ', 't'); T.put(2, 10, r.code, 'y', () => A.key('F3')); T.put(2, 15, r.name, 'g'); T.put(2, 50, 'USER: ' + A.user, 't'); T.right(2, 79, M.clock(S.min), 't');
    }
    s.draw(A.c);
    if (A.msg) T.put(22, 2, A.msg[0].slice(0, 78), A.msg[1]);
    let r = 23, c = 2; const map = A.keys(), ks = Object.keys(map).sort((a, b) => a.slice(1) - b.slice(1));
    for (const k of ks) { const t = k + '=' + map[k][0]; if (c + t.length > 79) { r++; c = 2; } T.put(r, c, k, 'w', () => A.key(k)); T.put(r, c + k.length, '=' + map[k][0], 'b', () => A.key(k)); c += t.length + 2; }
    T.oia = s.bare ? '' : M.S.tickets.length ? 'MSG ' + M.S.tickets.length : '';
    if (v) { for (const k in v) T.set(k, v[k]); if (A.keep === true) T.go(...pos); else T.focus(A.keep); }
    else if (s.free && A.c.stay) T.go(...pos);
    else if (A.c.focus) { T.focus(A.c.focus); A.c.focus = ''; }
    else T.focus();
    T.paint();
  };
  function nextCall() {
    const S = M.S;
    if (!S.tickets.length) { if (!M.wait()) return A.say(S.min >= M.CLOSE ? 'THE DESK IS CLOSED. MENU 15 RUNS THE NIGHT AUDIT' : 'NOTHING WAITING'); }
    const i = S.tickets.findIndex(t => t.id === S.sel); S.sel = S.tickets[(i + 1) % S.tickets.length].id; A.keep = true;
  }
  function resort(v) {
    const code = (v.cmd || '').toUpperCase();
    if (M.S.resorts[code]) return change(code);
    if (D.RESORTS[code]) return A.err(code + ' IS NOT UNDER CONTRACT. SEE MENU 12', 'cmd');
    A.go('RESORT');
  }
  function change(code) { M.S.cur = code; A.home(); A.say('RESORT ' + code + ' ' + D.RESORTS[code].name + ' IS ACTIVE'); }

  // ---- drawing helpers ---------------------------------------------------
  const lead = (r, c, s, w = 20) => { s += ' '; while (s.length < w - 2) s += (c + s.length) % 2 ? ' ' : '.'; T.put(r, c, s.slice(0, w - 2) + ' :', 't'); };
  const ask = (r, c, label, w, id, len, val, kind) => { lead(r, c, label, w); T.field(id, r, c + w + 1, len, val, kind); };
  const show = (r, c, label, w, val, a = 'g', hot) => { lead(r, c, label, w); T.put(r, c + w + 1, val, a, hot); };
  const row = (r, cells) => cells.forEach(([c, s, a, hot]) => T.put(r, c, s == null ? '' : s, a || 'g', hot));
  const cut = (s, n) => String(s).slice(0, n);
  const hue = { OWN: 'g', RCI: 'y', II: 'p', RNT: 't' };
  // A scrolling list ("subfile"). draw(item, row) fills a line; codes typed in Opt fields come back as o0, o1...
  function list(c, items, r0, rows, draw, none = 'NOTHING TO LIST') {
    c.n = items.length; c.rows = rows; c.top = Math.max(0, Math.min(c.top || 0, Math.floor(Math.max(0, items.length - 1) / rows) * rows)); c.items = items;
    if (!items.length) T.put(r0 + 1, 4, none, 'w');
    items.slice(c.top, c.top + rows).forEach((x, i) => draw(x, r0 + i, 'o' + i));
    if (items.length) { const more = c.top + rows < items.length; T.right(r0 + rows, 79, more ? 'More...' : 'Bottom', 'w', more ? () => A.key('PageDown') : null); if (c.top) T.put(r0 + rows, 62, 'Page up', 'w', () => A.key('PageUp')); }
  }
  function page(c, d) { if (SCR[A.scr].page) return SCR[A.scr].page(c, d); if (!c.rows) return A.err('NO MORE PAGES'); const t = (c.top || 0) + d * c.rows; if (t < 0 || t >= c.n) return A.err(d > 0 ? 'BOTTOM OF THE LIST' : 'TOP OF THE LIST'); c.top = t; }
  const opts = (v, c) => (c.items || []).slice(c.top, c.top + c.rows).map((x, i) => [(v['o' + i] || '').toUpperCase(), x, 'o' + i]).filter(x => x[0]);
  const codes = (r, s) => { let c = 2; T.put(r, c, 'Type option, press Enter.', 'b'); c = 2; s.split('|').forEach(x => { T.put(r + 1, c, x.split('=')[0], 'w'); T.put(r + 1, c + x.indexOf('='), '=' + x.split('=')[1], 'b'); c += x.length + 3; }); };
  const open = (id, c = {}) => A.go('RES', { id, ...c });
  const getRes = (id, f) => { const x = M.res(R(), id); if (!x) A.err('RESERVATION ' + (id || '') + ' NOT FOUND AT ' + R().code, f); return x; };
  const when = (v, id) => { const d = parse(v[id] || ''); if (d == null) A.err('TYPE THE DATE AS MMDDYY', id); return d; };
  const nights = (v, id, max = 30) => { const n = +v[id]; if (!(n >= 1 && n <= max)) { A.err('NIGHTS MUST BE 1 TO ' + max, id); return 0; } return n; };
  const utype = (v, id) => { const t = (v[id] || '').toUpperCase(); if (!D.TYPES.includes(t)) { A.err('UNIT TYPE IS ST, 1B OR 2B', id); return ''; } return t; };
  const flagAt = (r, c, x) => { const f = M.flag(R(), x); if (f) T.put(r, c, f, f === 'OVERBOOK' || f === 'UNIT SHUT' ? 'rR' : 'yR'); };

  const MENU = [[1, 'Search by Reservation Number', 'FIND'], [2, 'New Rental Reservation', 'BOOK', { type: 'RNT' }], [3, 'Exchange Inbound Entry  (RCI / II)', 'BOOK', { type: 'EXC' }], [4, 'Room Control Chart', 'CHART'], [5, 'Availability Search', 'AVAIL'],
    [6, 'Out of Order Units', 'OOO'], [7, 'Departures and In House', 'INHOUSE'], [8, 'Search by Arrival Date', 'ARR'], [9, 'Exception Report', 'EXC'], [10, 'Rental Rates', 'RATES'], [11, 'Housekeeping', 'HK'], [12, 'Company and Improvements', 'CO'], [13, 'Owner Master Record', 'ACCT'], [14, 'Message Queue', 'MSGS'], [15, 'Night Audit  (End of Day)', 'AUDIT']];

  const SCR = {
    SIGN: {
      bare: true,
      draw() {
        T.mid(2, 'Sign On', 'w'); T.put(3, 48, 'System  . . . . . :   SYS9900', 'g'); T.put(4, 48, 'Subsystem . . . . :   QINTER', 'g'); T.put(5, 48, 'Display . . . . . :   FRONTDESK', 'g');
        T.mid(8, 'S Y S T E M   9 9 0 0', 'y'); T.mid(9, 'Resort Reservations and Front Desk', 't');
        lead(12, 18, 'User', 34); T.field('user', 12, 53, 10, A.user === 'DESK' ? '' : A.user);
        if (A.hasSave) { lead(13, 18, '1=Continue  2=New game', 34); T.field('opt', 13, 53, 1, '1', 'num'); }
        T.mid(17, 'Press Enter to open the desk.', 'w', null); T.hots.push({ r: 17, c: 26, n: 29, f: () => A.key('Enter') });
        T.mid(20, 'June 2001. You run the front desk at a small timeshare resort.', 'b'); T.mid(21, 'Dale works nights. Dale makes mistakes.', 'b');
      },
      enter(v) {
        A.user = (v.user || 'DESK').toUpperCase(); const s = A.hasSave && v.opt !== '2' && A.saved();
        if (s) { M.load(s); A.user = v.user ? A.user : s.user || 'DESK'; } else M.start();
        if (M.pcDue()) return A.swap('MOVE');
        A.home(); A.say(s ? 'WELCOME BACK' : 'GOOD MORNING. DALE LEFT YOU A NOTE. THE PHONE IS ALREADY RINGING');
      },
    },

    MENU: {
      title: 'Main Front Desk Menu',
      draw() {
        MENU.forEach(([n, t], i) => { T.right(4 + i, 5, n, 'w', () => A.run(() => pickMenu(String(n)))); T.put(4 + i, 7, t, 'g', () => A.run(() => pickMenu(String(n)))); });
        const S = M.S, r = R(), b = (i, l, v, a) => { T.put(6 + i, 53, l, 't'); T.right(6 + i, 78, v, a || 'w'); };
        const due = r.res.filter(x => x.arr === S.day && x.st === 'RES'), ih = r.res.filter(x => x.st === 'INH'), ex = M.exceptions(r).length, dirty = r.units.filter(u => u.st === 'DIRTY').length;
        T.put(4, 53, 'TODAY AT ' + r.code, 'y');
        b(0, 'Arrivals to come', due.filter(x => !x.here).length); b(1, 'At the counter now', due.filter(x => x.here).length, due.some(x => x.here) ? 'yR' : 'w');
        b(2, 'Checking out', ih.filter(x => M.end(x) <= S.day).length); b(3, 'Units to clean', dirty); b(4, 'Units occupied', ih.length + ' OF ' + r.units.length);
        b(6, 'Exceptions', ex, ex ? 'rR' : 'w'); b(7, 'Messages', S.tickets.length, S.tickets.length ? 'yR' : 'w');
        b(9, 'Guest rating', S.rating.toFixed(1)); b(10, 'Cash on hand', usd(S.cash), S.cash < 0 ? 'r' : 'w');
        T.put(20, 2, 'Selection or command', 't'); T.put(20, 23, '===>', 'w'); T.field('cmd', 20, 28, 30);
      },
      enter(v) { pickMenu(v.cmd); },
    },

    RESORT: {
      title: 'Change Resort',
      draw() {
        row(5, [[4, 'Code', 'w'], [12, 'Resort', 'w'], [44, 'Units', 'w'], [54, 'Status', 'w']]);
        Object.entries(D.RESORTS).forEach(([k, x], i) => { const on = M.S.resorts[k]; row(7 + i, [[4, k, 'y', on && (() => A.run(() => change(k)))], [12, x.name], [46, String(on ? on.units.length : x.units.split(' ').length)], [54, k === M.S.cur ? 'ACTIVE' : on ? 'UNDER CONTRACT' : 'NOT UNDER CONTRACT', on ? 'g' : 'b']]); });
        T.put(20, 2, 'Resort code', 't'); T.put(20, 23, '===>', 'w'); T.field('cmd', 20, 28, 3);
      },
      enter(v) { const k = (v.cmd || '').toUpperCase(); if (M.S.resorts[k]) change(k); else A.err(D.RESORTS[k] ? k + ' IS NOT UNDER CONTRACT. SEE MENU 12' : 'TYPE A RESORT CODE FROM THE LIST', 'cmd'); },
    },

    FIND: {
      title: 'Search by Reservation Number',
      draw() { ask(6, 4, 'Reservation number', 26, 'id', 5, '', 'num'); T.put(8, 4, 'Or press F2 to search by guest name.', 'b'); },
      enter(v) { const x = getRes(v.id, 'id'); if (x) open(x.id); },
      keys: () => ({ F2: ['Name search', () => A.go('NAMES', { kind: 'RES' })] }),
    },

    NAMES: {
      title: c => c.kind === 'OWN' ? 'Owner Name Search' : 'Guest Name Search',
      draw(c) {
        ask(4, 2, 'Last name', 16, 'q', 18, c.q || ''); T.put(4, 40, 'Part of a name is fine. Blank lists all.', 'b');
        row(6, [[2, 'Opt', 'w'], [7, c.kind === 'OWN' ? 'Acct' : 'Res #', 'w'], [14, 'Name', 'w'], [40, c.kind === 'OWN' ? 'City' : 'Arrives', 'w'], [64, c.kind === 'OWN' ? 'Balance' : 'Status', 'w']]);
        if (c.q == null) return;
        const q = c.q, src = c.kind === 'OWN' ? R().owners : R().res, hit = src.filter(x => (x.last + ', ' + x.first).includes(q)).sort((a, b) => M.who(a).localeCompare(M.who(b)));
        list(c, hit, 8, 12, (x, r, id) => { T.field(id, r, 3, 1); row(r, c.kind === 'OWN' ? [[7, x.id, 'y', () => A.run(() => A.go('OWNER', { id: x.id }))], [14, M.who(x)], [40, x.city.slice(0, 22)], [64, usd(x.bal), x.bal ? 'r' : 'g']] : [[7, x.id, 'y', () => A.run(() => open(x.id))], [14, M.who(x)], [40, fmt(x.arr) + '  ' + x.n + ' NTS'], [64, M.status(x)]]); }, 'NO NAMES MATCH');
        c.focus = hit.length ? 'o0' : 'q';
      },
      enter(v, c) { const o = opts(v, c)[0]; if (o && v.q.toUpperCase() === (c.q || '')) return c.kind === 'OWN' ? A.go('OWNER', { id: o[1].id }) : open(o[1].id); c.q = v.q.toUpperCase(); c.top = 0; },
    },

    RES: {
      title: c => c.edit ? 'Change Reservation' : 'Reservation Detail',
      draw(c) {
        const r = R(), x = M.res(r, c.id), e = c.edit;
        row(4, [[2, 'Res #', 't'], [8, x.id, 'y'], [16, 'Type', 't'], [21, x.type, hue[x.type]], [28, 'Status', 't'], [35, M.status(x), x.st === 'CXL' ? 'r' : 'w'], [50, 'Entered by', 't'], [61, x.by]]); flagAt(4, 69, x);
        const fl = (rr, cc, l, w, id, len, val, kind) => e ? ask(rr, cc, l, w, id, len, val, kind) : show(rr, cc, l, w, val);
        fl(6, 2, 'Last name', 16, 'last', 18, x.last); fl(7, 2, 'First name', 16, 'first', 14, x.first); fl(8, 2, 'Phone', 16, 'phone', 12, x.phone);
        fl(6, 44, 'Arrival date', 18, 'arr', 8, fmt(x.arr), 'date'); fl(7, 44, 'Nights', 18, 'n', 2, x.n, 'num'); fl(8, 44, 'Unit type', 18, 'utype', 2, x.utype);
        if (!e) T.put(6, 73, dow(x.arr), 'b'); show(9, 44, 'Departure date', 18, fmt(M.end(x)) + '  ' + dow(M.end(x)));
        if (x.conf) show(9, 2, 'Confirmation', 16, x.type + ' ' + x.conf); else if (x.owner) show(9, 2, 'Owner account', 16, x.owner, 'y', () => A.run(() => A.go('OWNER', { id: x.owner }))); else show(9, 2, 'Rental total', 16, usd(x.rate * x.n));
        fl(10, 2, 'Note', 16, 'note', 50, x.note || '');
        row(12, [[2, 'Room block', 'w'], [18, 'Unit', 'w'], [26, 'Type', 'w'], [34, 'From', 'w'], [46, 'Thru', 'w'], [57, 'Nights', 'w']]);
        M.segs(x).slice(0, 4).forEach((s, i) => { const u = s.u && M.unitOf(r, s.u); row(13 + i, [[18, s.u || 'NONE', s.u ? 'g' : 'yR'], [26, u ? u.type : ''], [34, fmt(s.from)], [46, fmt(s.from + s.n)], [60, s.n]]); });
        if (e) return T.put(20, 2, 'Type changes, press Enter.', 'b');
        if (!c.room) { // the small menu at the bottom
          let cc = 2; for (const [k, t] of [['1', 'Change'], ['2', 'Check in'], ['3', 'Owner'], ['4', 'Chart'], ['7', 'Block/Unblock'], ['9', x.st === 'CXL' ? 'Reinstate' : 'Cancel res']]) { const go = () => A.run(() => resMenu(c, k)); T.put(18, cc, k, 'w', go); T.put(18, cc + 1, '=' + t, 'b', go); cc += t.length + 5; }
          T.put(20, 2, 'Selection', 't'); T.put(20, 15, '===>', 'w'); T.field('sel', 20, 20, 7); return;
        }
        T.put(18, 2, 'BLOCK / UNBLOCK', 'y');
        if (c.near) { T.put(19, 2, 'Closest open:', 't'); c.near.slice(0, 7).forEach((u, i) => T.put(19, 17 + i * 9, (u.u + ' ' + u.type).padEnd(7), i ? 'g' : 'w', () => A.run(() => roomIt(c, u.u)))); }
        else T.put(18, 20, M.noRoom(x) ? 'Type a room. Leave it blank to search for one.' : 'Type a new room to move them. Blank it out to unblock.', 'b');
        T.put(20, 2, 'Room number', 't'); T.put(20, 15, '===>', 'w'); T.field('unit', 20, 20, 3, c.fill || '', 'num');
      },
      enter(v, c) {
        const r = R(), x = M.res(r, c.id);
        if (c.room) return roomIt(c, +v.unit || 0);
        if (!c.edit) return v.sel ? resMenu(c, v.sel) : A.back();
        if (!v.last) return A.err('LAST NAME IS REQUIRED', 'last');
        const arr = when(v, 'arr'); if (arr == null) return; const n = nights(v, 'n'); if (!n) return; const t = utype(v, 'utype'); if (!t) return;
        const e = M.change(r, x, { last: v.last, first: v.first, phone: v.phone, note: v.note, arr, n, utype: t }); if (e) return A.err(e, 'arr');
        c.edit = false; A.say(x.id + ' CHANGED. ' + (M.noRoom(x) ? 'ITS ROOM IS TAKEN THOSE NIGHTS. 7 TO BLOCK ANOTHER' : 'ROOM ' + x.rooms[0] + ' IS BLOCKED'));
      },
      keys: c => c.edit ? { F4: ['Back', () => { c.edit = false; }] } : c.room ? {
        F4: ['Back', () => { if (c.quick) return A.back(); c.room = false; }],
        F7: ['Search', v => closest(c, +v.unit || 0)],
        F8: ['All rooms', () => { c.room = false; A.go('BLOCK', { id: c.id }); }],
      } : {
        F2: ['Change', () => { const x = M.res(R(), c.id); if (x.st !== 'RES') return A.err('RESERVATION IS ' + M.status(x)); c.edit = true; }],
        F7: ['Block/Unblock', () => resMenu(c, '7')],
        F8: ['Check in', () => doCheckIn(c, c.id, c.sure === 'F8')],
        F10: M.res(R(), c.id).st === 'CXL' ? ['Reinstate', () => { const x = M.res(R(), c.id); x.st = 'RES'; x.rooms.fill(0); A.say(x.id + ' IS ACTIVE AGAIN. 7 TO BLOCK A ROOM'); }] : ['Cancel res', () => { const x = M.res(R(), c.id); if (x.st !== 'RES') return A.err('RESERVATION IS ' + M.status(x)); if (sure(c, 'F10', 'CANCEL ' + x.id + ' ' + x.last + '? PRESS F10 AGAIN TO CONFIRM')) { M.cancel(R(), x); A.say(x.id + ' IS CANCELLED'); } }],
      },
    },

    BLOCK: {
      title: 'Block a Unit',
      draw(c) {
        const r = R(), x = M.res(r, c.id);
        row(4, [[2, x.id, 'y'], [9, M.who(x), 'w'], [44, fmt(x.arr)], [54, x.n + ' NIGHTS'], [66, x.utype], [70, x.type, hue[x.type]]]);
        T.put(5, 2, 'Unit', 't'); T.put(5, 7, '===>', 'w'); T.field('unit', 5, 12, 3, '', 'num'); T.put(5, 18, 'or 1 beside a unit.  . = open night   X = taken', 'b');
        row(6, [[2, 'Opt', 'w'], [7, 'Unit', 'w'], [13, 'Type', 'w'], [19, 'Nights open', 'w'], [35, 'In the way', 'w']]);
        const us = r.units.filter(u => M.rank(u.type) >= M.rank(x.utype)).sort((a, b) => M.openRun(r, b.u, x.arr, x.n, x) - M.openRun(r, a.u, x.arr, x.n, x) || M.rank(a.type) - M.rank(b.type) || a.u - b.u);
        list(c, us, 7, 13, (u, rr, id) => {
          const k = M.openRun(r, u.u, x.arr, x.n, x), all = k === x.n; T.field(id, rr, 3, 1);
          const bar = Array.from({ length: Math.min(x.n, 14) }, (_, i) => M.nightOpen(r, u.u, x.arr + i, x) ? '.' : 'X').join(''), inWay = [...new Set(Array.from({ length: x.n }, (_, i) => M.oooOn(r, u.u, x.arr + i) ? 'OUT OF ORDER' : M.inUnit(r, u.u, x.arr + i, x).map(y => y.id + ' ' + y.last)).flat())];
          row(rr, [[7, u.u, all ? 'w' : 'b', all && (() => A.run(() => blockIt(c, u.u)))], [13, u.type, all ? 'g' : 'b'], [19, bar, all ? 'g' : 'b'], [35, all ? 'OPEN THE WHOLE STAY' : cut(inWay.join('  '), 44), all ? 'g' : 'b']]);
          if (x.rooms.includes(u.u)) T.put(rr, 70, 'NOW HERE', 'y');
        });
      },
      enter(v, c) { const o = opts(v, c)[0], u = v.unit || (o && o[1].u); if (!u) return A.err('TYPE A UNIT NUMBER', 'unit'); blockIt(c, u, v.unit ? 'unit' : o[2]); },
      keys: c => ({ F6: ['Chart', () => { const x = M.res(R(), c.id); A.go('CHART', { from: x.arr - 2, hold: x.id }); }] }),
    },

    BOOK: {
      title: c => c.type === 'RNT' ? 'New Rental Reservation' : c.type === 'OWN' ? 'Book Owner Week' : 'Exchange Inbound Entry',
      draw(c) {
        const p = c.pre || {}; let r = 5; const f = (l, id, len, kind) => ask(r++, 2, l, 22, id, len, p[id] == null ? '' : p[id], kind);
        if (c.type === 'EXC') { f('Company  RCI or II', 'co', 3); f('Confirmation #', 'conf', 8); }
        f('Last name', 'last', 18); f('First name', 'first', 14); f('Arrival date', 'arr', 8, 'date'); f('Nights', 'n', 2, 'num'); f('Unit type  ST 1B 2B', 'utype', 2); f('Unit to block', 'unit', 3, 'num');
        T.put(20, 2, c.ask ? 'Type a unit from the list, or press Enter again to save with no room.' : 'Fill in the reservation, press Enter.', 'b');
        if (c.ask) {
          const { arr, n, t } = c.ask, us = M.freeUnits(R(), t, arr, n, null, true).sort((a, b) => M.rank(a.type) - M.rank(b.type));
          T.put(4, 50, 'OPEN ' + fmt(arr) + ' FOR ' + n + ' NTS', 'y');
          us.slice(0, 13).forEach((u, i) => row(6 + i, [[50, u.u, 'w', () => { T.set('unit', u.u); A.key('Enter'); }], [56, u.type], [61, u.view], [73, c.type === 'RNT' ? '$' + R().rates[t] : '']]));
          if (!us.length) { T.put(6, 50, 'NO UNIT IS OPEN FOR THE', 'w'); T.put(7, 50, 'WHOLE STAY. SEE MENU 4', 'w'); }
        }
        if (c.last) { T.put(15, 2, 'LAST ENTRY', 't'); T.put(16, 2, c.last, 'g'); }
      },
      enter(v, c) {
        const r = R(), up = s => (v[s] || '').toUpperCase(); let type = c.type;
        if (type === 'EXC') { type = up('co'); if (type === 'I') type = 'II'; if (type === 'R') type = 'RCI'; if (!['RCI', 'II'].includes(type)) return A.err('COMPANY IS RCI OR II', 'co'); if (!/^[RI]\d{6}$/.test(up('conf'))) return A.err('CONFIRMATION IS A LETTER AND 6 DIGITS', 'conf'); if (r.res.some(x => x.conf === up('conf') && M.live(x))) return A.err(up('conf') + ' IS ALREADY ENTERED', 'conf'); }
        if (!v.last) return A.err('LAST NAME IS REQUIRED', 'last');
        const arr = when(v, 'arr'); if (arr == null) return; if (arr < M.S.day) return A.err('ARRIVAL DATE IS IN THE PAST', 'arr');
        const n = nights(v, 'n'); if (!n) return; const t = utype(v, 'utype'); if (!t) return;
        const key = [arr, n, t].join();
        if (!v.unit && c.seen !== key) { c.seen = key; c.ask = { arr, n, t }; c.pre = v; c.focus = 'unit'; return A.say(M.freeUnits(r, t, arr, n, null, true).length ? 'PICK A UNIT' : 'NOTHING IS OPEN FOR ALL ' + n + ' NIGHTS'); }
        const b = M.book(r, { type, last: up('last'), first: up('first'), conf: type === 'RNT' ? '' : up('conf'), arr, n, utype: t, unit: +v.unit || 0, by: 'DESK' });
        if (b.err) { c.ask = { arr, n, t }; return A.err(b.err, 'unit'); }
        const x = b.x; A.say(x.id + ' SAVED. ' + (x.rooms[0] ? 'UNIT ' + x.rooms[0] + ' BLOCKED' : 'NO ROOM BLOCKED YET'));
        A.c = { type: c.type, last: `${x.id}  ${M.who(x)}  ${fmt(arr)}  ${n} NTS  ${x.rooms[0] || 'NO ROOM'}`, pre: c.type === 'EXC' ? { co: type } : {}, focus: c.type === 'EXC' ? 'conf' : '' };
      },
      keys: () => ({ F5: ['Availability', v => { const d = parse(v.arr || ''); A.go('AVAIL', { from: d == null ? M.S.day + 1 : d, n: +v.n || 7 }); }] }),
    },

    CHART: {
      title: 'Room Control Chart', free: true,
      draw(c) {
        const r = R(), S = M.S; if (c.from == null) c.from = S.day; const F = c.from;
        for (let i = 0; i < 14; i++) { const d = F + i; T.put(4, 9 + i * 5, dow(d).slice(0, 2) + fmt(d).slice(3, 5), d === S.day ? 'yR' : [0, 5, 6].includes(M.dt(d).getUTCDay()) ? 'w' : 't'); }
        T.put(4, 2, fmt(F).slice(0, 5), 'y'); c.cells = {};
        r.units.forEach((u, i) => {
          const rr = 5 + i; T.put(rr, 2, u.u, 'w'); T.put(rr, 6, u.type, 'b');
          for (let k = 0; k < 14;) {
            const d = F + k, on = M.inUnit(r, u.u, d), o = M.oooOn(r, u.u, d), key = on.map(x => x.id).join() + (o ? 'X' : '');
            let z = k + 1; while (z < 14 && M.inUnit(r, u.u, F + z).map(x => x.id).join() + (M.oooOn(r, u.u, F + z) ? 'X' : '') === key) z++;
            const w = (z - k) * 5, c0 = 9 + k * 5;
            if (!key) for (let q = k; q < z; q++) T.put(rr, 9 + q * 5, '  .  ', 'b');
            else if (o) T.put(rr, c0, '(OUT OF ORDER'.slice(0, w - 1).padEnd(w - 1, '-') + ')', 'r');
            else {
              const x = on[0], two = on.length > 1, s = M.split(x);
              const L = d > x.arr && M.inUnit(r, u.u, d - 1).includes(x) ? '<' : '(', E = M.inUnit(r, u.u, F + z).includes(x) && z === 14 ? '>' : ')';
              const t = w === 5 ? String(x.id) : (L + (two ? (w < 14 ? x.id + '+' + (on.length - 1) : on.map(y => y.id + ' ' + y.last).join(' AND ')) : x.id + ' ' + x.last)).slice(0, w - 1).padEnd(w - 1, '-') + E;
              T.put(rr, c0, t, x.id === c.hold ? 'wR' : two ? 'rR' : hue[x.type] + (s ? 'R' : ''));
              for (let q = k; q < z; q++) c.cells[rr + ':' + q] = on.map(y => y.id);
            }
            k = z;
          }
        });
        const R0 = 5 + r.units.length; c.R0 = R0;
        const none = r.res.filter(x => x.st === 'RES' && M.noRoom(x) && M.end(x) > S.day).sort((a, b) => a.arr - b.arr);
        let cc = 12; T.put(20, 2, 'No room:', 't'); if (!none.length) T.put(20, cc, 'ALL BLOCKED', 'b');
        for (const x of none) { const t = `${x.id} ${cut(x.last, 8)} ${x.utype} ${fmt(x.arr).slice(0, 5)} ${x.n}N`; if (cc + t.length > 79) { T.put(20, cc, '+', 'w'); break; } T.put(20, cc, t, x.id === c.hold ? 'wR' : 'y', () => { c.hold = x.id; c.stay = false; A.msg = null; A.draw(); }); cc += t.length + 2; }
        T.put(21, 2, 'Command ===>', 't'); T.field('cmd', 21, 15, 24); T.put(21, 41, 'U res   B res unit   or a date MMDDYY', 'b');
        if (R0 < 19) { T.put(19, 2, 'Owner', 'g'); T.put(19, 9, 'RCI', 'y'); T.put(19, 14, 'II', 'p'); T.put(19, 18, 'Rental', 't'); T.put(19, 26, 'SPLIT', 'gR'); T.put(19, 33, 'SOLD TWICE', 'rR'); T.put(19, 45, 'HELD', 'wR'); }
        if (c.hold && !A.msg) { const h = M.res(r, c.hold); if (h) A.msg = [`HOLDING ${h.id} ${h.last}  ${h.utype}  ${fmt(h.arr)}  ${h.n} NIGHTS. TYPE B AND A UNIT`, 'w']; }
      },
      page(c, d) { c.from += d * 7; c.stay = true; },
      enter(v, c) {
        const r = R(), w = (v.cmd || '').toUpperCase().split(/[\s,]+/).filter(Boolean); c.stay = false;
        if (!w.length) { const a = at(c); if (a) return open(a); return A.err('TYPE A COMMAND, OR PUT THE CURSOR ON A STAY', 'cmd'); }
        if (w.length === 1 && /^\d{5}$/.test(w[0])) { if (getRes(w[0], 'cmd')) open(+w[0]); return; }
        const d = w.length === 1 && parse(w[0]); if (d) { c.from = d; return; }
        const g = w[0].match(/^([UB])(\d+)$/); if (g) w.splice(0, 1, g[1], g[2]);
        if (w[0] === 'U' && w.length > 1) { const done = []; for (const id of w.slice(1)) { const x = getRes(id, 'cmd'); if (!x) return; const e = M.unblock(r, x); if (e) return A.err(id + ' ' + e, 'cmd'); done.push(x.id + ' ' + x.last); c.hold = x.id; } return A.say(done.join(' AND ') + ' UNBLOCKED'); }
        if (w[0] === 'B' && w.length > 1) {
          const id = w.length > 2 ? w[1] : c.hold, u = w.length > 2 ? w[2] : w[1]; if (!id) return A.err('TYPE B, THE RESERVATION AND THE UNIT', 'cmd');
          const x = getRes(id, 'cmd'); if (!x) return; const e = M.block(r, x, +u); if (e) return A.err(e, 'cmd'); c.hold = 0; return A.say(x.id + ' ' + x.last + ' BLOCKED IN ' + u + ' FOR ALL ' + x.n + ' NIGHTS');
        }
        A.err('USE  U 10234  OR  B 10234 201', 'cmd');
      },
      keys: c => ({
        F5: ['Today', () => { c.from = M.S.day; }],
        F6: ['Unblock', () => { const id = at(c); c.stay = true; if (!id) return A.err('PUT THE CURSOR ON A STAY FIRST'); const x = M.res(R(), id), e = M.unblock(R(), x); if (e) return A.err(e); c.hold = id; A.say(x.id + ' ' + x.last + ' UNBLOCKED. CURSOR TO A UNIT AND F7, OR TYPE B AND THE UNIT'); }],
        F7: ['Block here', () => { c.stay = true; const u = R().units[T.r - 5]; if (!c.hold) return A.err('NOTHING IS HELD. F6 ON A STAY PICKS IT UP'); if (!u) return A.err('PUT THE CURSOR ON A UNIT ROW'); const x = M.res(R(), c.hold), e = M.block(R(), x, u.u); if (e) return A.err(e); c.hold = 0; A.say(x.id + ' ' + x.last + ' BLOCKED IN ' + u.u); }],
        F8: ['Week >', () => page(c, 1)], F10: ['< Week', () => page(c, -1)],
      }),
    },

    AVAIL: {
      title: c => c.owner ? 'Owner Week Availability' : 'Availability Search',
      draw(c) {
        const r = R(); if (c.from == null) c.from = M.S.day + 1; c.n2 = c.n2 || c.n || 7; const o = c.owner && M.owner(r, c.owner);
        ask(4, 2, 'Arrival date', 16, 'from', 8, fmt(c.from), 'date'); ask(4, 32, 'Nights', 10, 'n', 2, c.n2, 'num'); if (o) T.put(4, 50, 'ACCT ' + o.id + ' ' + cut(M.who(o), 18), 'y'); else ask(4, 50, 'Type', 8, 'type', 2, c.type || '');
        for (let i = 0; i < 14; i++) T.put(6, 10 + i * 5, dow(c.from + i).slice(0, 2) + fmt(c.from + i).slice(3, 5), i < c.n2 ? 'w' : 'b');
        const ts = D.TYPES.filter(t => c.type ? t === c.type : 1); ts.forEach((t, k) => { T.put(7 + k, 2, t + ' open', 't'); for (let i = 0; i < 14; i++) { const n = r.units.filter(u => u.type === t && M.nightOpen(r, u.u, c.from + i)).length; T.put(7 + k, 12 + i * 5, n, n ? 'g' : 'r'); } });
        row(11, [[2, 'Opt', 'w'], [7, 'Unit', 'w'], [13, 'Type', 'w'], [19, 'View', 'w'], [32, 'Rate', 'w'], [40, 'Open from', 'w'], [52, 'Open until', 'w']]); T.put(11, 66, o ? '1=Book week' : '1=Rent 3=Inbnd', 'b');
        const us = r.units.filter(u => (!c.type || u.type === c.type) && M.isFree(r, u.u, c.from, c.n2));
        list(c, us, 12, 8, (u, rr, id) => { let a = c.from, z = c.from + c.n2; while (a > M.S.day && M.nightOpen(r, u.u, a - 1)) a--; while (z < c.from + 45 && M.nightOpen(r, u.u, z)) z++; T.field(id, rr, 3, 1); row(rr, [[7, u.u, 'w', () => A.run(() => pickAvail(c, u, '1'))], [13, u.type], [19, u.view], [32, '$' + r.rates[u.type]], [40, fmt(a)], [52, fmt(z)]]); if (z - a === c.n2) T.put(rr, 64, 'EXACT FIT', 'y'); }, 'NO SINGLE UNIT IS OPEN FOR ALL ' + c.n2 + ' NIGHTS');
      },
      enter(v, c) {
        const d = when(v, 'from'); if (d == null) return; const n = nights(v, 'n'); if (!n) return; const t = c.owner ? c.type : (v.type || '').toUpperCase(); if (t && !D.TYPES.includes(t)) return A.err('UNIT TYPE IS ST, 1B OR 2B', 'type');
        const o = opts(v, c)[0];
        if (o && d === c.from && n === c.n2 && t === (c.type || '')) return pickAvail(c, o[1], o[0], o[2]);
        c.from = d; c.n2 = n; c.type = t; c.top = 0; c.focus = M.freeUnits(R(), 'ST', d, n, null, true).some(u => !t || u.type === t) ? 'o0' : 'from';
      },
      keys: c => ({ F7: ['Day before', () => { c.from = Math.max(M.S.day, c.from - 1); }], F8: ['Day after', () => { c.from++; }] }),
    },

    OOO: {
      title: 'Out of Order Units',
      draw(c) {
        ask(4, 2, 'Unit', 18, 'unit', 3, '', 'num'); ask(5, 2, 'First night', 18, 'from', 8, '', 'date'); ask(6, 2, 'Nights', 18, 'n', 2, '', 'num'); ask(7, 2, 'Reason', 18, 'why', 24, '');
        row(10, [[2, 'Opt', 'w'], [7, 'Unit', 'w'], [14, 'First night', 'w'], [28, 'Nights', 'w'], [37, 'Reason', 'w'], [66, '4=Put back', 'b']]);
        const l = R().units.flatMap(u => u.ooo.map(o => ({ u, o }))); list(c, l, 11, 9, (x, r, id) => { T.field(id, r, 3, 1); row(r, [[7, x.u.u, 'w'], [14, fmt(x.o.from)], [30, x.o.n], [37, x.o.why]]); }, 'EVERY UNIT IS IN SERVICE');
      },
      enter(v, c) {
        const o = opts(v, c); if (o.length) { if (o[0][0] !== '4') return A.err('USE 4 TO PUT A UNIT BACK', o[0][2]); o.forEach(([, x]) => { x.u.ooo = x.u.ooo.filter(q => q !== x.o); }); return A.say('UNIT ' + o[0][1].u.u + ' IS BACK IN SERVICE'); }
        if (!v.unit) return A.err('TYPE A UNIT NUMBER', 'unit'); const d = when(v, 'from'); if (d == null) return; const n = nights(v, 'n'); if (!n) return;
        const e = M.addOoo(R(), +v.unit, d, n, (v.why || 'MAINTENANCE').toUpperCase()); e ? A.err(e, 'unit') : A.say('UNIT ' + v.unit + ' IS OUT OF ORDER ' + n + ' NIGHTS FROM ' + fmt(d));
      },
      keys: () => ({ F6: ['Chart', () => A.go('CHART')] }),
    },

    ARR: {
      title: 'Search by Arrival Date',
      draw(c) {
        if (c.day == null) c.day = M.S.day; ask(3, 2, 'Arrival date', 16, 'day', 8, fmt(c.day), 'date'); T.put(3, 29, dow(c.day), 'b');
        codes(4, 'C=Check in|2=Change|5=Display|B=Block room|U=Unblock');
        row(7, [[2, 'Opt', 'w'], [7, 'Res #', 'w'], [14, 'Unit', 'w'], [20, 'Guest', 'w'], [44, 'Type', 'w'], [50, 'Nts', 'w'], [55, 'Status', 'w'], [67, 'Problem', 'w']]);
        const l = R().res.filter(x => x.arr === c.day && x.st !== 'CXL').sort((a, b) => (b.here ? 1 : 0) - (a.here ? 1 : 0) || a.id - b.id);
        list(c, l, 8, 13, resRow, 'NO ARRIVALS ON THIS DATE'); if (l.length) c.focus = 'o0';
      },
      enter(v, c) { const d = when(v, 'day'); if (d == null) return; if (d !== c.day) { c.day = d; c.top = 0; return; } resOpts(v, c); },
      keys: c => ({ F7: ['Day before', () => { c.day--; c.top = 0; }], F8: ['Day after', () => { c.day++; c.top = 0; }] }),
    },

    INHOUSE: {
      title: 'Departures and In House',
      draw(c) {
        codes(4, 'O=Check out|5=Display'); row(7, [[2, 'Opt', 'w'], [7, 'Res #', 'w'], [14, 'Unit', 'w'], [20, 'Guest', 'w'], [44, 'Type', 'w'], [50, 'Nts', 'w'], [55, 'Departs', 'w'], [67, 'Due', 'w']]);
        const l = R().res.filter(x => x.st === 'INH').sort((a, b) => M.end(a) - M.end(b) || a.rooms[0] - b.rooms[0]);
        list(c, l, 8, 13, (x, r, id) => { T.field(id, r, 3, 1); row(r, [[7, x.id, 'y', () => A.run(() => open(x.id))], [14, x.rooms[0], 'w'], [20, cut(M.who(x), 22)], [44, x.type, hue[x.type]], [51, x.n], [55, fmt(M.end(x))]]); if (M.end(x) <= M.S.day) T.put(r, 67, 'OUT TODAY', 'yR'); }, 'NOBODY IS IN HOUSE');
      },
      enter(v, c) {
        const o = opts(v, c); if (!o.length) return A.back(); let n = 0;
        for (const [k, x, id] of o) { if (k === '5') return open(x.id); if (k !== 'O') return A.err('USE O OR 5', id); const e = M.checkOut(R(), x); if (e) return A.err(e, id); n++; }
        A.say(n + (n > 1 ? ' GUESTS' : ' GUEST') + ' CHECKED OUT. HOUSEKEEPING HAS THE UNITS');
      },
    },

    EXC: {
      title: 'Exception Report',
      draw(c) {
        codes(4, '4=Chart|5=Display|B=Block room|U=Unblock'); row(7, [[2, 'Opt', 'w'], [7, 'Res #', 'w'], [14, 'Problem', 'w'], [26, 'Guest', 'w'], [48, 'Arrives', 'w'], [58, 'Nts', 'w'], [63, 'Type', 'w'], [68, 'Units', 'w']]);
        list(c, M.exceptions(R()), 8, 13, ({ x, kind }, r, id) => { T.field(id, r, 3, 1); row(r, [[7, x.id, 'y', () => A.run(() => open(x.id))], [14, kind, kind === 'OVERBOOK' || kind === 'UNIT SHUT' ? 'rR' : 'yR'], [26, cut(M.who(x), 20)], [48, fmt(x.arr)], [59, x.n], [63, x.utype], [68, cut([...new Set(x.rooms.filter(Boolean))].join(' ') || '-', 12)]]); }, 'NO EXCEPTIONS. EVERY STAY HAS ONE ROOM TO ITSELF');
      },
      enter(v, c) { const o = opts(v, c); if (!o.length) return A.back(); resOpts(v, c, e => e.x); },
      keys: () => ({ F6: ['Chart', () => A.go('CHART')] }),
    },

    RATES: {
      title: 'Rental Rates',
      draw() {
        const r = R(); row(5, [[4, 'Unit type', 'w'], [22, 'Nightly rate', 'w'], [40, 'Renters expect', 'w'], [60, 'Units', 'w']]);
        D.TYPES.forEach((t, i) => { const n = r.units.filter(u => u.type === t).length; if (!n) return; T.put(7 + i * 2, 4, { ST: 'ST  STUDIO', '1B': '1B  1-BEDROOM', '2B': '2B  2-BEDROOM' }[t], 'g'); T.put(7 + i * 2, 22, '$', 't'); T.field('r' + t, 7 + i * 2, 24, 3, r.rates[t], 'num'); T.put(7 + i * 2, 42, 'ABOUT $' + M.worth(t), 't'); T.put(7 + i * 2, 61, n); });
        const d = M.demand(r); T.put(14, 4, 'Rental calls', 't'); T.put(14, 22, d > 1.4 ? 'RINGING OFF THE HOOK' : d > .85 ? 'STEADY' : d > .5 ? 'SLOW' : 'VERY SLOW', d > .85 ? 'g' : 'y');
        T.put(16, 4, 'Charge more and fewer people call. A better rating and a better property', 'b'); T.put(17, 4, 'raise what renters expect to pay. New rates apply to new bookings.', 'b');
      },
      enter(v) { const r = R(); for (const t of D.TYPES) if (v['r' + t] != null) { const n = +v['r' + t]; if (n < 20) return A.err('RATE IS TOO LOW', 'r' + t); r.rates[t] = n; } A.say('RATES SAVED FOR ' + r.code); },
    },

    HK: {
      title: 'Housekeeping',
      draw(c) {
        const r = R(), S = M.S; ask(4, 2, 'Housekeepers', 18, 'hk', 1, r.hk, 'num'); T.put(4, 25, '$85 a day each. One unit takes ' + (S.own.includes('WASH') ? 50 : 75) + ' minutes.', 'b');
        row(6, [[2, 'Opt', 'w'], [7, 'Unit', 'w'], [14, 'Type', 'w'], [21, 'Status', 'w'], [34, 'Arriving today', 'w'], [66, '1=Clean first', 'b']]);
        const ord = { DIRTY: 0, OCCUPIED: 2, CLEAN: 1 }; list(c, r.units.slice().sort((a, b) => ord[a.st] - ord[b.st] || a.u - b.u), 7, 14, (u, rr, id) => { const x = r.res.find(x => x.arr === S.day && x.st === 'RES' && x.rooms[0] === u.u); T.field(id, rr, 3, 1); row(rr, [[7, u.u, 'w'], [14, u.type], [21, u.st, u.st === 'DIRTY' ? 'yR' : u.st === 'CLEAN' ? 'g' : 'b'], [34, x ? M.who(x) : '', x && x.here ? 'y' : 'g'], [66, u.first ? 'NEXT' : '', 'w']]); });
      },
      enter(v, c) { const r = R(), n = +v.hk, o = opts(v, c); if (n < 1 || n > 6) return A.err('1 TO 6 HOUSEKEEPERS', 'hk'); if (n !== r.hk) { r.hk = n; A.say(n + ' ON THE SCHEDULE'); } for (const [k, u, id] of o) { if (k !== '1') return A.err('USE 1', id); if (u.st !== 'DIRTY') return A.err('UNIT ' + u.u + ' IS ' + u.st, id); u.first = true; A.say('UNIT ' + u.u + ' IS NEXT'); } },
    },

    CO: {
      title: 'Company and Improvements',
      draw(c) {
        const S = M.S; show(4, 2, 'Cash on hand', 18, usd(S.cash), 'w'); show(4, 44, 'Guest rating', 18, S.rating.toFixed(1), 'w');
        row(6, [[2, 'Opt', 'w'], [7, 'Project', 'w'], [42, 'Cost', 'w'], [50, 'What you get', 'w']]); T.put(5, 2, '1=Buy', 'b');
        list(c, D.UPGRADES, 8, 9, (u, r, id) => { const own = S.own.includes(u.id), ok = S.cash >= u.cost; if (!own) T.field(id, r, 3, 1); row(r, [[7, u.name, own ? 'b' : ok ? 'g' : 't'], [40, own ? 'DONE' : ('$' + u.cost.toLocaleString()).padStart(7), own ? 'b' : ok ? 'w' : 't'], [50, u.does, 'b']]); });
        T.put(19, 2, 'The board meets every Thursday night. A rating of 85 earns an A and $1,500.', 'b');
      },
      enter(v, c) { const o = opts(v, c)[0]; if (!o) return A.back(); if (o[0] !== '1') return A.err('USE 1 TO BUY', o[2]); const e = M.buy(o[1].id); if (!e && o[1].id === 'PC') { A.st = []; return A.swap('MOVE'); } e ? A.err(e, o[2]) : A.say(D.RESORTS[o[1].id] ? o[1].id + ' IS YOURS TO MANAGE. TYPE ' + o[1].id + ' AND PRESS F3 AT THE MENU' : o[1].name + ' IS DONE'); },
    },

    ACCT: {
      title: 'Owner Master Record',
      draw() { ask(6, 4, 'Owner account number', 28, 'id', 4, '', 'num'); T.put(8, 4, 'Or press F2 to search by name.', 'b'); },
      enter(v) { const o = M.owner(R(), v.id); o ? A.go('OWNER', { id: o.id }) : A.err('ACCOUNT ' + (v.id || '') + ' NOT FOUND AT ' + R().code, 'id'); },
      keys: () => ({ F2: ['Name search', () => A.go('NAMES', { kind: 'OWN' })] }),
    },

    OWNER: {
      title: c => c.edit ? 'Update Owner Record' : 'Owner Master Record',
      draw(c) {
        const o = M.owner(R(), c.id), e = c.edit, fl = (r, l, id, len) => e ? ask(r, 2, l, 20, id, len, o[id]) : show(r, 2, l, 20, o[id]);
        show(4, 2, 'Account number', 20, o.id, 'y'); fl(5, 'Last name', 'last', 18); fl(6, 'First name', 'first', 14); fl(7, 'Street address', 'addr', 30); fl(8, 'City, state, ZIP', 'city', 26); fl(9, 'Phone', 'phone', 12);
        show(10, 2, 'Maintenance fee', 20, usd(o.bal), o.bal ? 'w' : 'g'); T.put(10, 36, o.bal ? 'DELINQUENT' : 'CURRENT', o.bal ? 'rR' : 'g');
        T.put(4, 56, 'Notes on file', 't'); T.put(4, 71, o.notes.length, 'w'); o.notes.slice(-4).forEach((n, i) => T.put(5 + i, 56, cut(n, 24), 'p'));
        if (e) { T.put(20, 2, 'Type changes, press Enter.', 'b'); return; }
        T.put(12, 2, 'N', 'w'); row(12, [[3, '=Notes', 'b'], [12, 'O', 'w'], [13, '=History', 'b'], [24, 'A', 'w'], [25, '=Availability', 'b'], [41, 'P', 'w'], [42, '=Payment', 'b'], [53, 'B', 'w'], [54, '=Bank', 'b'], [62, 'R', 'w'], [63, '=Rental agrmt', 'b']]);
        row(13, [[2, 'Opt', 'w'], [7, 'Interval', 'w'], [18, 'Kind', 'w'], [26, 'Type', 'w'], [33, 'This year', 'w'], [60, 'Rental agreement', 'w']]);
        list(c, o.weeks, 14, 5, (w, r, id) => { T.field(id, r, 3, 1); row(r, [[7, w.no, 'y'], [18, w.kind], [26, w.type], [33, w.st === 'BOOKED' ? 'BOOKED' : w.st === 'BANKED' ? 'BANKED WITH ' + w.co : 'OPEN', w.st === 'OPEN' ? 'w' : 'g'], [60, w.agree ? 'YES' : 'NO']]); if (w.st === 'BOOKED') T.put(r, 40, w.res, 'y', () => A.run(() => open(w.res))); });
      },
      enter(v, c) {
        const r = R(), o = M.owner(r, c.id);
        if (c.edit) { if (!v.last) return A.err('LAST NAME IS REQUIRED', 'last'); for (const k of ['last', 'first', 'addr', 'city', 'phone']) o[k] = v[k].toUpperCase().replace(/\s+/g, ' '); c.edit = false; return A.say('OWNER RECORD UPDATED'); }
        const q = opts(v, c)[0]; if (!q) return A.back(); const [k, w, f] = q, i = o.weeks.indexOf(w), can = () => w.st === 'OPEN' ? (w.agree ? A.err('THAT WEEK IS IN THE RENTAL PROGRAM', f) : true) : A.err('THAT WEEK IS ALREADY ' + w.st, f);
        if (k === 'N') A.go('NOTES', { id: o.id }); else if (k === 'O') A.go('HIST', { id: o.id }); else if (k === 'P') o.bal ? A.go('PAY', { id: o.id }) : A.err('NOTHING IS OWED ON THIS ACCOUNT', f);
        else if (k === 'A') { if (w.st !== 'OPEN' || w.agree) return can(); A.go('AVAIL', { owner: o.id, wk: i, type: w.type, n: 7 }); }
        else if (k === 'B') { if (w.st !== 'OPEN' || w.agree) return can(); A.go('BANK', { id: o.id, wk: i }); } else if (k === 'R') { if (w.st !== 'OPEN') return can(); A.go('AGREE', { id: o.id, wk: i }); }
        else A.err('USE N, O, A, P, B OR R', f);
      },
      keys: c => c.edit ? { F4: ['Back', () => { c.edit = false; }] } : { F2: ['Update', () => { c.edit = true; c.focus = 'addr'; }], F6: ['Name search', () => A.go('NAMES', { kind: 'OWN' })] },
    },
    NOTES: {
      title: 'Owner Notes',
      draw(c) { const o = ownerLine(c); T.put(6, 2, 'Add a note, press Enter.', 'b'); T.field('note', 7, 2, 70); list(c, o.notes.slice().reverse(), 10, 10, (n, r) => T.put(r, 4, cut(n, 74), 'p'), 'NO NOTES YET'); },
      enter(v, c) { if (!v.note) return A.back(); M.owner(R(), c.id).notes.push(fmt(M.S.day).slice(0, 5) + ' ' + v.note); A.say('NOTE ADDED'); },
    },
    HIST: { title: 'Owner History', draw(c) { const o = ownerLine(c); list(c, o.hist.slice().reverse(), 7, 13, (n, r) => T.put(r, 4, n)); }, enter() { A.back(); } },
    PAY: {
      title: 'Post a Payment',
      draw(c) { const o = ownerLine(c); show(7, 4, 'Maintenance fee due', 28, usd(o.bal), 'w'); ask(9, 4, 'Amount', 28, 'amt', 8, '', 'amt'); ask(10, 4, 'Paid by  CK VI MC CA', 28, 'how', 2, 'VI'); },
      enter(v, c) { const how = (v.how || '').toUpperCase(); if (!['CK', 'VI', 'MC', 'CA'].includes(how)) return A.err('PAID BY IS CK, VI, MC OR CA', 'how'); const o = M.owner(R(), c.id), e = M.pay(R(), o, +v.amt, how); if (e) return A.err(e, 'amt'); A.back(); A.say(usd(+v.amt) + ' POSTED TO ' + o.id + '. BALANCE ' + usd(o.bal)); },
    },
    BANK: {
      title: 'Bank a Week',
      draw(c) { const o = ownerLine(c), w = o.weeks[c.wk]; show(7, 4, 'Interval', 28, w.no + '  ' + w.type, 'y'); ask(9, 4, 'Deposit with  RCI or II', 28, 'co', 3); T.put(12, 4, 'The exchange company gets the week and sends you an inbound guest.', 'b'); },
      enter(v, c) { let k = v.co.toUpperCase(); if (k === 'R') k = 'RCI'; if (k === 'I') k = 'II'; if (!['RCI', 'II'].includes(k)) return A.err('COMPANY IS RCI OR II', 'co'); const o = M.owner(R(), c.id), w = o.weeks[c.wk]; w.st = 'BANKED'; w.co = k; o.hist.push(fmt(M.S.day) + ' BANKED ' + w.no + ' WITH ' + k); A.back(); A.say(w.no + ' BANKED WITH ' + k); },
    },
    AGREE: {
      title: 'Rental Agreement',
      draw(c) { const o = ownerLine(c), w = o.weeks[c.wk]; show(7, 4, 'Interval', 28, w.no + '  ' + w.type, 'y'); ask(9, 4, 'Rental program  Y or N', 28, 'yn', 1, w.agree ? 'Y' : 'N'); T.put(12, 4, 'You rent the week out and the owner gets a check.', 'b'); },
      enter(v, c) { const k = v.yn.toUpperCase(); if (!'YN'.includes(k) || !k) return A.err('ANSWER Y OR N', 'yn'); const o = M.owner(R(), c.id), w = o.weeks[c.wk]; w.agree = k === 'Y'; o.hist.push(fmt(M.S.day) + ' ' + w.no + (w.agree ? ' INTO' : ' OUT OF') + ' RENTAL PROGRAM'); A.back(); A.say(w.no + (w.agree ? ' IS IN' : ' IS OUT OF') + ' THE RENTAL PROGRAM'); },
    },

    MSGS: {
      title: 'Message Queue',
      draw(c) {
        T.put(4, 2, '5 shows the message on the desk beside you. F9 goes to the next one.', 'b'); row(6, [[2, 'Opt', 'w'], [7, 'Time', 'w'], [17, 'Resort', 'w'], [25, 'From', 'w'], [50, 'How', 'w'], [64, 'Waits until', 'w']]);
        list(c, M.S.tickets.slice(), 7, 13, (t, r, id) => { T.field(id, r, 3, 1); row(r, [[7, M.clock(t.at), 'g'], [17, t.code, 'y'], [25, cut(t.via === 'note' ? (t.by ? 'HANK' : 'DALE') : t.via === 'fax' ? t.co + ' INBOUNDS' : M.who(t.who), 23), 'w', () => A.run(() => { M.S.sel = t.id; }, null, false)], [50, { phone: 'PHONE', fax: 'FAX', note: 'NOTE', counter: 'AT COUNTER' }[t.via]], [64, t.due ? M.clock(t.due) : t.via === 'counter' ? 'CLOSING' : '-']]); if (t.id === M.S.sel) T.put(r, 76, 'OPEN', 'yR'); }, 'NO MESSAGES');
      },
      enter(v, c) { const o = opts(v, c)[0]; if (!o) return A.back(); M.S.sel = o[1].id; A.say('MESSAGE IS ON THE DESK'); },
    },

    AUDIT: {
      title: 'Night Audit',
      draw() {
        const p = M.pending(), S = M.S, l = (r, t, n, bad) => { lead(r, 4, t, 44); T.right(r, 52, n, n && bad ? 'yR' : 'w'); };
        l(5, 'Time at the desk', M.clock(S.min)); l(7, 'Guests still due or waiting today', p.due, 1); l(8, 'Calls still to come', p.calls, 1); l(9, 'Messages still open', p.open, 1);
        T.put(12, 4, p.due || p.calls ? 'Closing now turns those guests and callers away.' : 'The desk is clear.', p.due || p.calls ? 'y' : 'g');
        if (p.due || p.calls) T.put(13, 4, 'F9 lets the clock run to the next one.', 'b');
        T.put(16, 4, 'F10 closes the day, posts the money and hands the desk to Dale.', 'b');
      },
      enter() { A.back(); },
      keys: c => ({ F10: ['Close the day', () => { const p = M.pending(); if ((p.due || p.calls) && !sure(c, 'F10', 'PRESS F10 AGAIN TO CLOSE WITH WORK LEFT')) return; const rep = M.audit(); A.st = []; A.swap('REPORT', { rep }); A.onSound('audit'); }] }),
    },
    REPORT: {
      title: 'Daily Report', bare: true,
      draw(c) {
        const q = c.rep || M.S.lastRep; T.put(1, 2, 'SYS9900', 'b'); T.mid(1, 'DAILY REPORT', 'w'); T.right(1, 79, dow(q.day) + ' ' + fmt(q.day), 't');
        const m = (r, l, n, a) => { lead(r, 2, l, 26); T.right(r, 40, usd(n), a || (n < 0 ? 'r' : 'g')); }, k = (r, l, n, a) => { lead(r, 45, l, 24); T.right(r, 78, n, a || 'w'); };
        T.put(3, 2, 'MONEY', 'y'); m(4, 'Rentals', q.rent); m(5, 'Exchange fees', q.fees); m(6, 'Maintenance fees', q.maint); m(7, 'Service bonus', q.bonus); let r = 8; q.cost.forEach(([l, n]) => m(r++, l[0] + l.slice(1).toLowerCase(), -n)); if (q.spent) m(r++, 'Improvements', -q.spent);
        const net = q.rent + q.fees + q.maint + q.bonus - q.spent - q.cost.reduce((s, x) => s + x[1], 0); m(r + 1, 'Net for the day', net, net < 0 ? 'r' : 'w'); if (q.board) m(r + 2, 'Board bonus', q.board.b); if (q.loan) m(r + 3, 'Loan from the board', q.loan, 'y'); m(r + 4, 'Cash on hand', q.cash, 'w');
        T.put(3, 45, 'DESK', 'y'); k(4, 'Messages handled', q.done); k(5, 'Messages lost', q.lost + q.missed, q.lost + q.missed ? 'r' : 'w'); k(6, 'Checked in', q.ins); k(7, 'Turned away', q.walked, q.walked ? 'r' : 'w'); k(8, 'Moved rooms mid-stay', q.splits, q.splits ? 'r' : 'w'); k(9, 'Trips to the host', q.trips); if (q.occ.length === 1) k(10, 'Occupancy', q.occ[0]); else { T.put(10, 45, 'Occupancy', 't'); T.right(10, 78, q.occ.join(' '), 'w'); }
        k(12, 'Guest rating', q.rating.toFixed(1)); const ch = Math.round((q.rating - q.start) * 10) / 10; k(13, 'Change today', (ch >= 0 ? '+' : '') + ch, ch < 0 ? 'r' : 'g');
        if (q.board) T.mid(19, 'THE BOARD GRADED YOUR WEEK:  ' + q.board.g, 'yR');
        T.mid(21, q.walked ? 'Guests without a room tell everyone they know.' : q.lost + q.missed ? 'A few got away. Tomorrow is another desk.' : 'Not one left on hold. Beautiful.', 't'); T.put(23, 2, 'Enter', 'w', () => A.key('Enter')); T.put(23, 7, '=Open the desk for ' + dow(q.day + 1) + ' ' + fmt(q.day + 1), 'b', () => A.key('Enter')); T.go(23, 2);
      },
      enter() { if (M.pcDue()) return A.swap('MOVE'); const n = M.S.pc === true ? 0 : M.S.day; A.home(); A.say('GOOD MORNING. ' + (n === 5 ? 'HEAD OFFICE IS SENDING A PC ON FRIDAY' : n === 6 ? 'YOUR NEW PC COMES TOMORROW' : 'DALE SAYS IT WAS A QUIET NIGHT')); },
    },
    MOVE: {
      bare: true,
      draw() {
        const paid = M.S.day < 7; T.put(1, 2, 'SYS9900', 'b'); T.mid(1, 'SYSTEM MESSAGE', 'w'); T.right(1, 79, dow(M.S.day) + ' ' + fmt(M.S.day), 't');
        T.put(4, 10, paid ? 'YOUR NEW PC IS HERE' : 'FROM HEAD OFFICE', 'y');
        [paid ? 'You beat head office to it. This is the last screen you will' : 'Every resort is moving from terminals to personal computers. This is', paid ? 'see on the old green terminal.' : 'the last screen you will see on the old green terminal.', '', 'Your reservations, owners and notes come with you. Every key and every', 'menu number does exactly what it did before.', '', 'One thing is new. You can pick any background and any font color.', '', 'Dale asked if he could keep the terminal. We said yes.'].forEach((s, i) => T.put(6 + i, 10, s, 'g'));
        T.put(19, 10, 'Enter', 'w', () => A.key('Enter')); T.put(19, 15, '=Turn off the terminal and start the PC', 'b', () => A.key('Enter')); T.go(19, 10);
      },
      enter() { M.moveToPc(); A.swap('NEWPC'); A.onSound('pc'); },
    },
    NEWPC: {
      bare: true,
      draw() {
        const all = Object.values(M.S.resorts), sum = f => all.reduce((n, r) => n + f(r), 0), l = (r, t, n) => { lead(r, 6, t, 40); T.right(r, 54, n, 'w'); };
        T.put(2, 6, 'SYSTEM 9900 FOR PC', 'w'); T.put(4, 6, 'Copying your desk from the old terminal', 'g');
        l(6, 'Reservations', sum(r => r.res.length)); l(7, 'Owner records', sum(r => r.owners.length)); l(8, 'Units', sum(r => r.units.length)); l(9, 'Exceptions, also copied', sum(r => M.exceptions(r).length));
        T.put(12, 6, 'Done. Pick your colors now, or any time with the Colors button', 'g'); T.put(13, 6, 'under the screen.', 'g');
        T.put(16, 6, 'Enter', 'w', () => A.key('Enter')); T.put(16, 11, '=Open the desk', 'b', () => A.key('Enter')); T.go(16, 6);
      },
      enter() { A.home(); A.say('WELCOME TO THE NEW PC. EVERYTHING IS WHERE YOU LEFT IT'); },
    },

    HELP: {
      title: 'Help',
      draw() {
        const l = [['Enter', 'Send the screen. The clock only moves on Enter or an F key.'], ['Tab', 'Next field. Shift+Tab goes back. Arrows move the cursor anywhere.'], ['Esc or F12', 'Cancel, back to the menu.   F4  Back one screen.'], ['F9', 'Next call or message. If none, the clock runs ahead.'], ['Page Up/Down', 'Scroll a list, or move the room chart a week.'], ['Insert, End', 'Insert mode. Jump to the end of a field.'], ['Keypad +', 'Field Exit: clear the rest of the field and move on.']];
        l.forEach(([k, t], i) => row(4 + i, [[2, k, 'w'], [16, t, 'g']]));
        T.put(12, 2, 'FASTER', 'y');
        [['8', 'Dates go in as six digits. 060901 is 06/09/01.'], ['1 10234', 'At the menu, an option and a number jump straight there.'], ['13 2004', 'Same for an owner account.'], ['U 10234', 'At the menu or the chart, unblocks a stay.'], ['B 10234 201', 'Blocks that stay into unit 201 for every night.'], ['7 201', 'Does the same from inside the reservation.']].forEach(([k, t], i) => row(13 + i, [[2, k, 'w'], [16, t, 'g']]));
        T.put(19, 2, 'You can also click or tap any menu line, reservation number or F key.', 'b');
      },
      enter() { A.back(); },
    },
  };

  // ---- shared actions ----------------------------------------------------
  function pickMenu(s) {
    const w = (s || '').trim().toUpperCase().split(/\s+/), n = +w[0];
    if (!w[0]) return A.err('TYPE A NUMBER FROM THE MENU', 'cmd');
    if (D.RESORTS[w[0]]) return M.S.resorts[w[0]] ? change(w[0]) : A.err(w[0] + ' IS NOT UNDER CONTRACT. SEE MENU 12', 'cmd');
    if (/^[UB]\d*$/.test(w[0])) { A.go('CHART'); return SCR.CHART.enter({ cmd: s }, A.c); }
    if (n === 1 && w[1]) { const x = getRes(w[1], 'cmd'); return x && open(x.id); }
    if (n === 13 && w[1]) { const o = M.owner(R(), w[1]); return o ? A.go('OWNER', { id: o.id }) : A.err('ACCOUNT ' + w[1] + ' NOT FOUND AT ' + R().code, 'cmd'); }
    if (/^\d{5}$/.test(w[0])) { const x = getRes(w[0], 'cmd'); return x && open(x.id); }
    const m = MENU.find(x => x[0] === n); if (!m) return A.err('PICK A NUMBER FROM 1 TO 15', 'cmd');
    const c = { ...(m[3] || {}) }, d = w[1] && parse(w[1]);
    if (d != null && d !== undefined && w[1]) { if (n === 4 || n === 5) c.from = d; if (n === 8) c.day = d; }
    A.go(m[2], c);
  }
  function at(c) { const k = Math.floor((T.c - 9) / 5), l = c.cells && T.c >= 9 && c.cells[T.r + ':' + k]; return l && l[l.length - 1]; }
  // The reservation's bottom menu. "7 201" blocks room 201 in one go.
  function resMenu(c, s) {
    const w = String(s).toUpperCase().split(/\s+/), x = M.res(R(), c.id), key = { 1: 'F2', 2: 'F8', 9: 'F10' }[w[0]];
    if (w[0] === '7') { if (openRoom(c) && w[1]) roomIt(c, +w[1] || 0); return; }
    if (w[0] === '3') return x.owner ? A.go('OWNER', { id: x.owner }) : A.err('THIS GUEST IS NOT AN OWNER', 'sel');
    if (w[0] === '4') return A.go('CHART', { from: Math.max(M.S.day, x.arr - 2) });
    if (!key) return A.err('PICK 1, 2, 3, 4, 7 OR 9', 'sel');
    if (c.sure === key || key === 'F2') return SCR.RES.keys(c)[key][1]();
    SCR.RES.keys(c)[key][1](); if (c.arm) { A.msg[0] = A.msg[0].replace(/PRESS F10 AGAIN/, 'TYPE 9 AGAIN').replace(/F8 TO/, 'TYPE 2 AGAIN TO'); A.keep = null; }
  }
  function openRoom(c) {
    const x = M.res(R(), c.id); if (x.st !== 'RES') { c.room = false; return A.err(x.st === 'INH' ? 'GUEST IS ALREADY IN HOUSE' : 'RESERVATION IS ' + M.status(x)); }
    c.room = true; c.near = null; c.fill = x.rooms.find(Boolean) || ''; return true;
  }
  function roomDone(c, t) { c.room = false; c.near = null; if (c.quick) A.back(); if (t) A.say(t); }
  function roomIt(c, u) {
    const r = R(), x = M.res(r, c.id);
    if (!u) { const was = x.rooms.find(Boolean); if (!was) return closest(c, 0); const e = M.unblock(r, x); if (e) return A.err(e, 'unit'); c.was = was; c.fill = ''; c.near = null; return A.say(x.id + ' ' + x.last + ' UNBLOCKED FROM ' + was + '. TYPE A ROOM, OR ENTER TO SEARCH'); }
    if (M.whole(r, x) && x.rooms[0] === u) return roomDone(c);
    const e = M.block(r, x, u); if (e) return closest(c, u, e);
    roomDone(c, x.id + ' ' + x.last + ' BLOCKED IN ' + u + ' FOR ALL ' + x.n + ' NIGHTS');
  }
  // Open rooms for the whole stay: the booked type first, then whichever number is nearest.
  function closest(c, u, why) {
    const r = R(), x = M.res(r, c.id), now = M.whole(r, x) ? x.rooms[0] : 0, near = u || now || c.was || 0;
    c.near = M.freeUnits(r, x.utype, x.arr, x.n, x, true).filter(q => q.u !== now).sort((a, b) => M.rank(a.type) - M.rank(b.type) || Math.abs(a.u - near) - Math.abs(b.u - near) || a.u - b.u);
    if (!c.near.length) { c.near = null; return A.err((why ? why + '. ' : '') + (now ? 'NO OTHER ROOM' : 'NO ROOM') + ' IS OPEN ALL ' + x.n + ' NIGHTS', 'unit'); }
    c.fill = c.near[0].u; A.say((why ? why + '. ' : '') + 'CLOSEST OPEN IS ' + c.fill + '. ENTER BLOCKS IT');
  }
  function blockIt(c, u, f) { const x = M.res(R(), c.id), e = M.block(R(), x, +u); if (e) return A.err(e, f || 'unit'); A.back(); A.say(x.id + ' ' + x.last + ' BLOCKED IN ' + u + ' FOR ALL ' + x.n + ' NIGHTS'); }
  function doCheckIn(c, id, force) { const x = M.res(R(), id), e = M.checkIn(R(), x, force); if (e) { A.err(e); if (e.includes('F8')) c.arm = 'F8'; return false; } A.say(x.last + ' IS IN ' + x.rooms[0] + '. ENJOY THE STAY'); return true; }
  function resRow(x, r, id) { T.field(id, r, 3, 1); row(r, [[7, x.id, 'y', () => A.run(() => open(x.id))], [14, x.rooms[0] || '-', 'w'], [20, cut(M.who(x), 22)], [44, x.type, hue[x.type]], [51, x.n], [55, M.status(x), M.status(x) === 'HERE' ? 'yR' : 'g']]); flagAt(r, 67, x); }
  function resOpts(v, c, get = x => x) {
    const o = opts(v, c); if (!o.length) return A.back(); let n = 0; const r = R();
    for (const [k, y, f] of o) {
      const x = get(y);
      if (k === 'C') { const e = M.checkIn(r, x); if (e) { if (n) for (const q in v) if (/^o\d/.test(q)) v[q] = ''; const note = e.includes('F8') ? x.id + ' CHANGES ROOMS MID-STAY. FIX IT, OR 5 THEN F8' : e; return A.err((n ? n + ' IN. ' : '') + note, f); } n++; v[f] = ''; A.say(x.last + ' IS IN ' + x.rooms[0] + '. ENJOY THE STAY'); }
      else if (k === 'U') { const e = M.unblock(r, x); if (e) return A.err(e, f); A.say(x.id + ' ' + x.last + ' UNBLOCKED'); }
      else if (k === '5') return open(x.id); else if (k === '2') return x.st === 'RES' ? open(x.id, { edit: true }) : A.err('RESERVATION IS ' + M.status(x), f);
      else if (k === 'B') { open(x.id, { quick: true }); return openRoom(A.c); } else if (k === '4') return A.go('CHART', { from: Math.max(M.S.day, x.arr - 2) });
      else return A.err('THAT OPTION IS NOT ON THE LIST', f);
    }
    if (n > 1) A.say(n + ' GUESTS CHECKED IN');
  }
  function pickAvail(c, u, k, f) {
    if (c.owner) {
      const r = R(), o = M.owner(r, c.owner), w = o.weeks[c.wk], b = M.book(r, { type: 'OWN', last: o.last, first: o.first, owner: o.id, phone: o.phone, arr: c.from, n: c.n2, utype: w.type, unit: u.u, by: 'DESK' });
      if (b.err) return A.err(b.err, f); w.st = 'BOOKED'; w.res = b.x.id; A.back(); return A.say(b.x.id + ' BOOKED. ' + o.last + ' IN ' + u.u + ' ' + fmt(b.x.arr));
    }
    if (k !== '1' && k !== '3') return A.err('USE 1 OR 3', f);
    A.go('BOOK', { type: k === '1' ? 'RNT' : 'EXC', pre: { arr: fmt(c.from), n: c.n2, utype: u.type, unit: u.u } });
  }
  function ownerLine(c) { const o = M.owner(R(), c.id); row(4, [[2, 'Acct', 't'], [7, o.id, 'y'], [14, M.who(o), 'w'], [44, o.city]]); return o; }

  // A tap on the chart names the stay without a trip to the host.
  T.onTap = () => { if (A.scr !== 'CHART') return; const id = at(A.c); if (!id) return; const x = M.res(R(), id); T.put(22, 2, `${x.id} ${M.who(x)}  ${x.type}  ${x.utype}  ${fmt(x.arr)}  ${x.n} NIGHTS`.padEnd(78), 'w'); T.paint(); };
  A.SCR = SCR; G.APP = A;
})(globalThis);
