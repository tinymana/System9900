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
  A.save = () => { if (M.S) try { localStorage.setItem(KEY, JSON.stringify({ ...M.S, events: [], user: A.user })); A.unsaved = false; } catch (e) { A.unsaved = true; } };
  A.saved = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; } };

  A.draw = v => {
    const s = SCR[A.scr], pos = [T.r, T.c]; T.clear(); T.lock = '';
    if (!s.bare) {
      const S = M.S, r = R(); T.put(1, 2, 'SYS9900', 'b'); T.mid(1, (typeof s.title === 'function' ? s.title(A.c) : s.title).toUpperCase(), 'w'); T.right(1, 79, dow(S.day) + ' ' + fmt(S.day), 't');
      T.put(2, 2, 'RESORT: ', 't'); T.put(2, 10, r.code, 'y', () => A.key('F3')); T.put(2, 15, r.name, 'g'); T.put(2, 50, 'USER: ' + A.user, 't'); T.put(2, 62, 'WK ' + M.calWeek(S.day), 't'); T.right(2, 79, M.clock(S.min), 't');
    }
    s.draw(A.c);
    if (A.msg) T.put(22, 2, A.msg[0].slice(0, 78), A.msg[1]);
    let r = 23, c = 2; const map = A.keys(), ks = Object.keys(map).sort((a, b) => a.slice(1) - b.slice(1));
    for (const k of ks) { const t = k + '=' + map[k][0]; if (c + t.length > 79) { r++; c = 2; } T.put(r, c, k, 'w', () => A.key(k)); T.put(r, c + k.length, '=' + map[k][0], 'b', () => A.key(k)); c += t.length + 2; }
    T.oia = s.bare ? '' : A.unsaved ? 'NOT SAVING ON THIS DEVICE' : M.S.tickets.length ? 'MSG ' + M.S.tickets.length : '';
    if (v) { for (const k in v) T.set(k, v[k]); if (A.keep === true) T.go(...pos); else T.focus(A.keep); }
    else if (s.free && A.c.stay) T.go(...pos);
    else if (A.c.focus) { T.focus(A.c.focus); A.c.focus = ''; }
    else T.focus();
    T.paint();
  };
  function nextCall() {
    const S = M.S;
    if (!S.tickets.some(t => !t.crew)) { if (!M.wait()) return A.say(S.min >= M.CLOSE ? 'THE DESK IS CLOSED. MENU 15 RUNS THE NIGHT AUDIT' : 'NOTHING WAITING'); }
    const mine = S.tickets.filter(t => !t.crew), i = mine.findIndex(t => t.id === S.sel); S.sel = mine[(i + 1) % mine.length].id; A.keep = true;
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
  const hue = { OWN: 'g', RCI: 'y', II: 'p', OTH: 'b', RNT: 't' };
  // A scrolling list ("subfile"). draw(item, row) fills a line; codes typed in Opt fields come back as o0, o1...
  function list(c, items, r0, rows, draw, none = 'NOTHING TO LIST', h = 1) {
    c.n = items.length; c.rows = rows; c.top = Math.max(0, Math.min(c.top || 0, Math.floor(Math.max(0, items.length - 1) / rows) * rows)); c.items = items;
    if (!items.length) T.put(r0 + 1, 4, none, 'w');
    items.slice(c.top, c.top + rows).forEach((x, i) => draw(x, r0 + i * h, 'o' + i));
    if (items.length) { const more = c.top + rows < items.length; T.right(r0 + rows * h, 79, more ? 'More...' : 'Bottom', 'w', more ? () => A.key('PageDown') : null); if (c.top) T.put(r0 + rows * h, 62, 'Page up', 'w', () => A.key('PageUp')); }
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

  // The top line of a reservation, in the order it was always keyed.
  const TOP = [['init', 'Initials', 2, 3], ['pin', '', 6, 3, 'pin'], ['refer', 'Refer', 12, 5], ['rate', 'Rate', 19, 7, 'amt'], ['arr', 'Start', 28, 8, 'date'], ['n', 'Nts', 38, 2, 'num'], ['end', 'End', 42, 8, 'date'], ['code', 'Code', 52, 2], ['utype', 'Type', 58, 2], ['conf', 'Conf/Acct', 64, 8]];
  const topVals = x => ({ init: x.by, refer: D.REFER[x.type], rate: x.rate ? x.rate.toFixed(2) : '', arr: fmt(x.arr), n: x.n, end: fmt(M.end(x)), code: x.code, utype: x.utype, conf: ['RT', 'BT', 'RV', 'BB'].includes(x.code) ? x.owner || '' : x.conf });
  const topPart = (v, edit) => TOP.forEach(([id, l, c, len, kind]) => { T.put(4, c, l, 't'); if (edit) T.field(id, 5, c, len, v[id], kind); else T.put(5, c, id === 'pin' ? '' : v[id], id === 'code' ? 'w' : 'g'); });
  function namePart(v, edit) { const f = (r, c, l, w, id, len) => edit ? ask(r, c, l, w, id, len, v[id]) : show(r, c, l, w, v[id]); f(7, 2, 'Last name', 18, 'last', 18); f(7, 44, 'First name', 14, 'first', 14); f(8, 2, 'Address', 18, 'addr', 30); f(9, 2, 'City ST ZIP', 18, 'city', 26); f(10, 2, 'Phone', 18, 'phone', 12); f(10, 36, 'Email', 10, 'email', 32); }
  function cardFields(v) { lead(13, 2, 'Card  VI MC AX DS', 22); T.field('ct', 13, 25, 2, v.ct); T.put(13, 29, 'Last 4', 't'); T.field('c4', 13, 36, 4, v.c4, 'num'); T.put(13, 42, 'Exp', 't'); T.field('cx', 13, 46, 4, v.cx, 'num'); }
  function codeHelp() { T.put(18, 2, 'Refer', 't'); T.put(18, 9, 'OWNER  RCI  II  OTHER  RENT', 'b'); T.put(19, 2, 'Code', 't'); T.put(19, 9, 'RT=Regular  BT=Bonus 50%  VT=Vacation 30% off  RV=Rental by owner', 'b'); T.put(20, 9, 'EV=Exchanged EX=Exch guest BB=Bulk bank RR=Rack R1-R5=10-50% off', 'b'); }
  // Initials and the 3-digit code. The code never shows on the screen.
  function whoIs(v) {
    const k = (v.init || '').toUpperCase(), on = M.S.staff; if (!/^[A-Z]{3}$/.test(k)) return A.err('ENTER YOUR 3 INITIALS TO START IT', 'init');
    if (!on[k]) return A.err(k + ' IS NOT ON FILE. SIGN ON ONCE TO ADD YOURSELF', 'init'); if (on[k] !== v.pin) return A.err(v.pin ? 'THAT CODE DOES NOT GO WITH ' + k : 'ENTER YOUR 3 DIGIT CODE', 'pin'); return k;
  }
  function readCard(v) {
    const ct = (v.ct || '').toUpperCase(), c4 = v.c4 || '', cx = v.cx || ''; if (!ct && !c4 && !cx) return {};
    if (!['VI', 'MC', 'AX', 'DS'].includes(ct)) return A.err('CARD IS VI, MC, AX OR DS', 'ct'); if (c4.length !== 4) return A.err('TYPE THE LAST 4 DIGITS', 'c4'); if (!/^(0[1-9]|1[0-2])\d\d$/.test(cx)) return A.err('EXPIRATION IS MMYY', 'cx'); return { ct, c4, cx };
  }
  // Read the top line. "was" is what the screen showed, so a typed-over rate stays and an untouched one follows the code.
  function readTop(v, was, x) {
    const r = R(), up = k => (v[k] || '').toUpperCase(), by = whoIs(v); if (!by) return;
    const type = { OWNER: 'OWN', OWN: 'OWN', RCI: 'RCI', R: 'RCI', II: 'II', I: 'II', OTHER: 'OTH', OTH: 'OTH', O: 'OTH', RENT: 'RNT', RNT: 'RNT' }[up('refer')]; if (!type) return A.err('REFER IS OWNER, RCI, II, OTHER OR RENT', 'refer');
    const arr = when(v, 'arr'); if (arr == null) return; if (arr < M.S.day && !(x && arr === x.arr)) return A.err('START DATE IS IN THE PAST', 'arr');
    const e0 = String(was.end || ''), n0 = String(was.n || ''); let n = +v.n || 0;
    if (v.end && v.end !== e0) { const e = when(v, 'end'); if (e == null) return; if (!v.n || v.n === n0) n = e - arr; else if (e !== arr + n) return A.err('END IS NOT ' + n + ' NIGHTS AFTER THE START', 'end'); }
    if (!(n >= 1 && n <= 30)) return A.err('NIGHTS MUST BE 1 TO 30', 'n');
    const code = up('code') || { OWN: 'RT', RNT: 'RR' }[type] || 'EX', k = D.CODES[code]; if (!k) return A.err(code + ' IS NOT A CODE', 'code'); if (!k.for.includes(type)) return A.err('CODE ' + code + ' DOES NOT GO WITH ' + D.REFER[type], 'code');
    const t = utype(v, 'utype'); if (!t) return;
    let cf = up('conf'), own = 0;
    if (code === 'EX') { if (!/^[RIO]\d{6}$/.test(cf) || cf[0] !== type[0]) return A.err('CONFIRMATION IS ' + type[0] + ' AND 6 DIGITS', 'conf'); if (r.res.some(q => q !== x && q.conf === cf && M.live(q))) return A.err(cf + ' IS ALREADY ENTERED', 'conf'); own = x ? x.owner : 0; }
    else if (code === 'EV' && x && x.owner) { own = x.owner; cf = ''; }
    else if (code === 'BB') { const h = M.houseOf(r); if (!cf && x && x.owner) cf = String(x.owner); const q = M.owner(r, cf); if (!q) return A.err(cf ? 'ACCOUNT ' + cf + ' IS NOT ON FILE' : 'TYPE THE RESORT ACCOUNT, ' + h.id, 'conf'); if (!q.house && !(x && x.code === 'BB' && x.owner === q.id)) return A.err('BB GOES ON THE RESORT ACCOUNT, ' + h.id + '. GIVE IT OUT FROM MENU 3, F7', 'conf'); own = q.id; cf = ''; }
    else if (['RT', 'BT', 'RV', 'EV'].includes(code)) { if (!cf && x && x.owner) cf = String(x.owner); own = M.owner(r, cf) ? +cf : 0; if (own && M.owner(r, cf).coll && !(x && x.owner === own)) return A.err('ACCOUNT ' + cf + ' IS IN COLLECTIONS. NO BOOKINGS', 'conf'); if (!own) return A.err(cf ? 'ACCOUNT ' + cf + ' IS NOT ON FILE' : 'TYPE THE OWNER ACCOUNT NUMBER', 'conf'); cf = ''; } else cf = '';
    const days = D.RESORTS[r.code].bonus; if (code === 'BT' && arr - M.S.day > days && !(x && x.arr === arr)) return A.err('BONUS TIME OPENS ' + days + ' DAYS AHEAD AT ' + r.code, 'arr');
    if (x && code === 'RT' && arr !== x.arr) { const w = M.owner(r, own).weeks.find(w => w.res === x.id), no = w && M.cantUse(r, w, arr); if (no) return A.err(no, 'arr'); }
    const auto = !v.rate || (v.rate === String(was.rate || '') && (code !== was.code || t !== was.utype));
    return { by, type, code, arr, n, utype: t, conf: cf, owner: own, rate: auto ? M.rateFor(r, code, t, arr) : M.cents(+v.rate || 0) };
  }

  const MENU = [[1, 'Search by Reservation Number', 'FIND'], [2, 'New Reservation', 'BOOK', { type: 'RNT', pre: { refer: 'RENT', code: 'RR' } }], [3, 'Exchange Inbounds and Bulk Bank', 'INB'], [4, 'Room Control Chart', 'CHART'], [5, 'Availability Search', 'AVAIL'],
    [6, 'Out of Order Units', 'OOO'], [7, 'Departures and In House', 'INHOUSE'], [8, 'Search by Arrival Date', 'ARR'], [9, 'Exception Report', 'EXC'], [10, 'Resort Guide and Rates', 'RATES'], [11, 'Housekeeping', 'HK'], [12, 'Company and Improvements', 'CO'], [13, 'Owner Master Record', 'ACCT'], [14, 'Message Queue', 'MSGS'], [15, 'Night Audit  (End of Day)', 'AUDIT'], [16, 'Staff', 'STAFF'], [17, 'Monthly Report', 'MONTH']];

  const SCR = {
    SIGN: {
      bare: true,
      draw() {
        T.mid(2, 'Sign On', 'w'); T.put(3, 48, 'System  . . . . . :   SYS9900', 'g'); T.put(4, 48, 'Subsystem . . . . :   QINTER', 'g'); T.put(5, 48, 'Display . . . . . :   FRONTDESK', 'g');
        T.mid(8, 'S Y S T E M   9 9 0 0', 'y'); T.mid(9, 'Resort Reservations and Front Desk', 't');
        lead(11, 18, 'Initials', 34); T.field('init', 11, 53, 3, /^[A-Z]{3}$/.test(A.user) && A.user !== 'DSK' ? A.user : ''); lead(12, 18, '3 digit code', 34); T.field('pin', 12, 53, 3, '', 'pin');
        if (A.hasSave) { lead(13, 18, '1=Continue  2=New game', 34); T.field('opt', 13, 53, 1, '1', 'num'); }
        T.mid(15, 'New here? Make up any three digits. The code will not show as you type.', 'b'); if (T.vals().init) A.c.focus = 'pin';
        T.mid(17, 'Press Enter to open the desk.', 'w', null); T.hots.push({ r: 17, c: 26, n: 29, f: () => A.key('Enter') });
        T.mid(20, 'June 2001. You run the front desk at a small timeshare resort.', 'b'); T.mid(21, 'Dale works nights. Dale makes mistakes.', 'b');
      },
      enter(v) {
        const k = (v.init || '').toUpperCase(), s = A.hasSave && v.opt !== '2' && A.saved(), on = (s && s.staff) || {};
        if (!/^[A-Z]{3}$/.test(k)) return A.err('TYPE YOUR 3 INITIALS', 'init'); if (!/^\d{3}$/.test(v.pin || '')) return A.err('TYPE A 3 DIGIT CODE', 'pin'); if (on[k] && on[k] !== v.pin) return A.err('THAT CODE DOES NOT GO WITH ' + k, 'pin');
        if (s) M.load(s); else M.start(); (M.S.staff = M.S.staff || {})[k] = v.pin; A.user = k;
        morning(s ? 'WELCOME BACK' : 'GOOD MORNING. DALE LEFT YOU A NOTE. THE PHONE IS ALREADY RINGING');
      },
    },

    MENU: {
      title: 'Main Front Desk Menu',
      draw() {
        MENU.forEach(([n, t], i) => { T.right(3 + i, 5, n, 'w', () => A.run(() => pickMenu(String(n)))); T.put(3 + i, 7, t, 'g', () => A.run(() => pickMenu(String(n)))); });
        const S = M.S, r = R(), b = (i, l, v, a) => { T.put(6 + i, 53, l, 't'); T.right(6 + i, 78, v, a || 'w'); };
        const due = r.res.filter(x => x.arr === S.day && M.coming(x)), ih = r.res.filter(x => x.st === 'INH'), ex = M.exceptions(r).length, dirty = r.units.filter(u => u.st === 'DIRTY').length;
        T.put(4, 53, 'TODAY AT ' + r.code, 'y');
        b(0, 'Arrivals to come', due.filter(x => !x.here).length); b(1, 'At the counter now', due.filter(x => x.here).length, due.some(x => x.here) ? 'yR' : 'w');
        b(2, 'Checking out', ih.filter(x => M.end(x) <= S.day).length); b(3, 'Units to clean', dirty); b(4, 'Units occupied', ih.length + ' OF ' + r.units.length);
        b(6, 'Exceptions', ex, ex ? 'rR' : 'w'); b(7, 'Messages', S.tickets.length, S.tickets.length ? 'yR' : 'w');
        b(8, 'Guest rating', S.rating.toFixed(1)); b(9, 'Cash on hand', usd(S.cash), S.cash < 0 ? 'r' : 'w');
        T.put(17, 53, 'WEEK ' + M.careerWeek() + ' OF ' + M.WEEKS + '  YEAR ' + (S.years || 1) + ' OF ' + M.YEARS, 'y'); T.put(18, 53, M.rankAt(S.points || 0), 'w');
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
        const q = c.q, src = c.kind === 'OWN' ? R().owners : [...R().res, ...R().past.map(x => M.full(R(), x))], hit = src.filter(x => (x.last + ', ' + x.first).includes(q)).sort((a, b) => M.who(a).localeCompare(M.who(b)));
        list(c, hit, 8, 12, (x, r, id) => { T.field(id, r, 3, 1); row(r, c.kind === 'OWN' ? [[7, x.id, x.former ? 'd' : 'y', () => A.run(() => A.go('OWNER', { id: x.id }))], [14, M.who(x), x.former ? 'd' : 'g'], [40, x.city.slice(0, 22), x.former ? 'd' : 'g'], [64, x.former ? 'FORMER OWNER' : usd(x.bal), x.former ? 'd' : x.bal ? 'r' : 'g']] : [[7, x.id, 'y', () => A.run(() => open(x.id))], [14, M.who(x)], [40, fmt(x.arr) + '  ' + x.n + ' NTS'], [64, M.status(x)]]); }, 'NO NAMES MATCH');
        c.focus = hit.length ? 'o0' : 'q';
      },
      enter(v, c) { const o = opts(v, c)[0]; if (o && v.q.toUpperCase() === (c.q || '')) return c.kind === 'OWN' ? A.go('OWNER', { id: o[1].id }) : open(o[1].id); c.q = v.q.toUpperCase(); c.top = 0; },
    },

    RES: {
      title: c => ({ top: 'Change Reservation', name: 'Change Name and Address', pay: 'Payment and Confirmation', note: 'Add a Note' }[c.part] || 'Reservation'),
      draw(c) {
        const r = R(), x = M.res(r, c.id), P = c.part;
        row(3, [[2, 'Res #', 't'], [8, x.id, 'y'], [16, M.status(x), x.st === 'CXL' ? 'r' : 'w'], [32, D.CODES[x.code].name + '', 'g']]); flagAt(3, 58, x); if (x.owner && (x.code === 'EV' || x.code === 'EX')) { T.put(3, 70, 'ACCT', 't'); T.put(3, 75, x.owner, 'y', () => A.run(() => A.go('OWNER', { id: x.owner }))); }
        topPart(P === 'top' ? { ...topVals(x), init: '' } : topVals(x), P === 'top');
        if (x.owner && P !== 'top' && ['RT', 'BT', 'RV'].includes(x.code)) T.put(5, 64, x.owner, 'y', () => A.run(() => A.go('OWNER', { id: x.owner })));
        namePart(x, P === 'name');
        // third part: the money on the left, the room on the right
        T.put(12, 2, 'Payment', 'w'); T.put(12, 53, D.RESORTS[r.code].blocks ? 'Room block' : 'Room, given out by resort', 'w');
        const card = x.card || {}, dep = D.RESORTS[r.code].dep ? 'FIRST NIGHT' : 'NONE HERE';
        if (P === 'pay') {
          cardFields({ ct: card.ct, c4: card.c4, cx: card.cx }); show(14, 2, 'Rack total', 22, usd(M.total(x)));
          lead(15, 2, 'Deposit paid', 22); T.field('paid', 15, 25, 8, x.paid ? x.paid.toFixed(2) : '', 'amt'); T.put(15, 35, 'DUE ' + usd(M.depositDue(r, x)), 'b'); show(16, 2, 'Balance at check-in', 22, usd(M.owed(x)));
          show(17, 2, 'Cancel by', 22, fmt(M.lastCancel(r, x)) + '  ' + D.RESORTS[r.code].hours + ' HOURS, OR LOSE THE DEPOSIT'); ask(18, 2, 'Confirmation', 22, 'cfm', 1, x.confirm, 'num'); T.put(18, 28, '0=None  1=Mail  2=Email', 'b'); T.put(20, 2, 'Type changes, press Enter.', 'b');
        } else {
          show(13, 2, 'Card', 22, card.c4 ? `${card.ct} ENDING ${card.c4}  EXP ${card.cx.slice(0, 2)}/${card.cx.slice(2)}` : 'NONE'); show(14, 2, 'Rack total', 22, usd(M.total(x)));
          show(15, 2, 'Deposit paid', 22, usd(x.st === 'OUT' || x.st === 'INH' ? x.paid : Math.min(x.paid, M.total(x))) + (x.rate ? '  ' + dep : '')); show(16, 2, 'Confirmation', 22, ['NOT SENT', 'MAILED', 'EMAILED'][+x.confirm]);
          show(17, 2, 'Note', 22, cut(x.note || '', 54), 'p');
        }
        M.segs(x).slice(0, 4).forEach((g, i) => { const u = g.u && M.unitOf(r, g.u); row(13 + i, [[53, g.u || 'NONE', g.u ? 'g' : 'yR'], [58, u ? u.type : ''], [62, fmt(g.from).slice(0, 5) + '-' + fmt(g.from + g.n).slice(0, 5)], [75, g.n + 'N']]); });
        if (P === 'top') return codeHelp();
        if (P === 'name') return T.put(20, 2, 'Type changes, press Enter.', 'b');
        if (P === 'pay') return;
        if (P === 'note') { T.put(19, 2, 'One line, then Enter.', 'b'); T.put(20, 2, 'Note ===>', 't'); T.field('note', 20, 12, 60, x.note || ''); return; }
        if (!c.room) { // the number menu covers the rest of the third part
          [[['1', 'Change'], ['2', 'Name/Address'], ['3', 'Payment'], ['4', 'Add note'], ['7', 'Room block']], [['8', 'Check in'], ['9', 'Check out'], ['10', x.st === 'CXL' ? 'Reinstate' : 'Cancel res']]].forEach((l, i) => { let cc = 2; for (const [k, t] of l) { const go = () => A.run(() => resMenu(c, k)); T.put(18 + i, cc, k, 'w', go); T.put(18 + i, cc + k.length, '=' + t, 'b', go); cc += t.length + k.length + 4; } });
          T.put(20, 2, 'Selection', 't'); T.put(20, 15, '===>', 'w'); T.field('sel', 20, 20, 7); return;
        }
        T.put(18, 2, 'BLOCK / UNBLOCK', 'y');
        if (c.near) { T.put(19, 2, 'Closest open:', 't'); c.near.slice(0, 7).forEach((u, i) => T.put(19, 17 + i * 9, (u.u + ' ' + u.type).padEnd(7), i ? 'g' : 'w', () => A.run(() => roomIt(c, u.u)))); }
        else T.put(18, 20, M.noRoom(x) ? 'Type a room. Leave it blank to search for one.' : 'Type a new room to move them. Blank it out to unblock.', 'b');
        T.put(20, 2, 'Room number', 't'); T.put(20, 15, '===>', 'w'); T.field('unit', 20, 20, 3, c.fill || '', 'num');
      },
      enter(v, c) {
        const r = R(), x = M.res(r, c.id), up = k => (v[k] || '').toUpperCase().replace(/\s+/g, ' ');
        if (c.room) return roomIt(c, +v.unit || 0);
        if (c.part === 'top') {
          const t = readTop(v, topVals(x), x); if (!t) return; const e = M.change(r, x, t); if (e) return A.err(e, 'arr');
          const ev = t.code === 'EV' && x.code === 'EV'; x.by = t.by; c.part = ''; return A.say(x.id + (ev ? ' IS EV, WAITING FOR A GUEST. ' : ' CHANGED. ') + (M.noRoom(x) ? 'ITS ROOM IS TAKEN THOSE NIGHTS. 7 TO BLOCK ANOTHER' : 'ROOM ' + x.rooms[0] + ' IS BLOCKED'));
        }
        if (c.part === 'name') { if (!v.last) return A.err('LAST NAME IS REQUIRED', 'last'); for (const k of ['last', 'first', 'addr', 'city', 'phone', 'email']) x[k] = up(k); c.part = ''; return A.say('NAME AND ADDRESS UPDATED'); }
        if (c.part === 'note') { x.note = v.note.toUpperCase(); c.part = ''; return A.say(v.note ? 'NOTE ADDED' : 'NOTE CLEARED'); }
        if (c.part === 'pay') {
          const card = readCard(v); if (!card) return; const paid = M.cents(+v.paid || 0), was = x.paid;
          if (paid > M.total(x)) return A.err('THAT IS MORE THAN THE RACK TOTAL OF ' + usd(M.total(x)), 'paid'); if (paid > was && !card.c4) return A.err('NO CARD ON FILE TO CHARGE', 'ct');
          if (!'012'.includes(v.cfm || '0')) return A.err('CONFIRMATION IS 0, 1 OR 2', 'cfm'); if (v.cfm === '2' && !x.email) return A.err('NO EMAIL ON FILE. F4, THEN 2 TO ADD ONE', 'cfm');
          x.card = card; x.paid = paid; if (paid !== was) M.earn('rent', M.cents(paid - was)); x.confirm = v.cfm || '0'; c.part = '';
          return A.say((paid > was ? usd(paid - was) + ' CHARGED. ' : paid < was ? usd(was - paid) + ' REFUNDED. ' : '') + ['NO CONFIRMATION SENT', 'CONFIRMATION MAILED', 'CONFIRMATION EMAILED TO ' + x.email][+x.confirm]);
        }
        return v.sel ? resMenu(c, v.sel) : A.back();
      },
      keys: c => c.part ? { F4: ['Back', () => { c.part = ''; }] } : c.room ? {
        F4: ['Back', () => { if (c.quick) return A.back(); c.room = false; }],
        F7: ['Search', v => closest(c, +v.unit || 0)],
        F8: ['All rooms', () => { c.room = false; A.go('BLOCK', { id: c.id }); }],
      } : {
        F2: ['Change', () => resMenu(c, '1')], F6: ['Chart', () => A.go('CHART', { from: Math.max(M.S.day, M.res(R(), c.id).arr - 2) })], F7: ['Room block', () => resMenu(c, '7')],
        F8: ['Check in', () => doCheckIn(c, c.id, c.sure === 'F8')],
        F10: M.res(R(), c.id).st === 'CXL' ? ['Reinstate', () => { const x = M.res(R(), c.id); if (x.arr < M.S.day) return A.err('THAT STAY IS IN THE PAST'); x.st = 'RES'; x.rooms.fill(0); A.say(x.id + ' IS ACTIVE AGAIN. 7 TO BLOCK A ROOM'); }] : ['Cancel res', () => {
          const x = M.res(R(), c.id); if (x.st !== 'RES') return A.err('RESERVATION IS ' + M.status(x)); if (!sure(c, 'F10', 'CANCEL ' + x.id + ' ' + x.last + '? PRESS F10 AGAIN TO CONFIRM')) return;
          const dep = x.paid; M.cancel(R(), x); A.say(x.id + ' IS CANCELLED' + (dep ? x.late ? '. TOO LATE FOR A REFUND, ' + usd(dep) + ' KEPT' : '. ' + usd(dep) + ' DEPOSIT REFUNDED' : ''));
        }],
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
      title: c => c.type === 'RNT' ? 'New Reservation' : c.type === 'OWN' ? 'New Owner Reservation' : 'Exchange Inbound Entry',
      draw(c) {
        const p = c.pre = c.pre || {}, r = R(), pol = D.RESORTS[r.code].dep;
        T.put(3, 2, 'NEW', 'yR'); T.put(3, 6, 'Enter your initials and code to start it. The number comes at the end.', 'b');
        topPart(p, true); namePart(p, true); T.put(12, 2, 'Payment', 'w'); cardFields(p);
        const q = c.ask; show(14, 2, 'Rack total', 22, q ? usd(M.cents(q.rate * q.n)) : ''); show(15, 2, 'Deposit', 22, !pol ? 'NONE AT THIS RESORT' : q ? usd(q.rate) + '  FIRST NIGHT' : 'FIRST NIGHT');
        if (D.RESORTS[r.code].blocks) ask(16, 2, 'Room number', 22, 'unit', 3, p.unit, 'num'); else show(16, 2, 'Room number', 22, 'GIVEN OUT BY THE RESORT'); ask(17, 2, 'Confirmation', 22, 'cfm', 1, p.cfm == null ? '0' : p.cfm, 'num'); T.put(17, 28, '0=None 1=Mail 2=Email', 'b');
        if (q) { T.put(12, 53, 'Open all ' + q.n + ' nights', 'w'); (c.near || []).slice(0, 10).forEach((u, i) => T.put(13 + i % 5, i < 5 ? 53 : 66, u.u + ' ' + u.type, u.u === +p.unit ? 'w' : 'g', () => { T.set('unit', u.u); A.key('Enter'); })); if (!c.near.length) T.put(13, 53, 'NOTHING. SEE MENU 4', 'y'); }
        codeHelp(); T.put(21, 2, c.last || '', 'g');
      },
      enter(v, c) {
        const r = R(), up = k => (v[k] || '').toUpperCase().replace(/\s+/g, ' '), t = readTop(v, c.shown || c.pre, null); if (!t) return;
        const p = { ...v, init: t.by, refer: D.REFER[t.type], code: t.code, rate: t.rate ? t.rate.toFixed(2) : '', arr: fmt(t.arr), n: t.n, end: fmt(t.arr + t.n), utype: t.utype, conf: t.owner || t.conf };
        const o = t.owner && M.owner(r, t.owner); if (o && t.code !== 'RV' && !v.last) for (const k of ['last', 'first', 'addr', 'city', 'phone', 'email']) p[k] = o[k];
        if (!p.last) return A.err('LAST NAME IS REQUIRED', 'last');
        const card = readCard(v); if (!card) return; if (!'012'.includes(v.cfm || '0')) return A.err('CONFIRMATION IS 0, 1 OR 2', 'cfm'); if (v.cfm === '2' && !p.email) return A.err('TYPE AN EMAIL ADDRESS TO SEND IT TO', 'email');
        let wk = null; if (o && (t.code === 'RT' || t.code === 'RV')) {
          const l = [o.weeks[c.wk], ...o.weeks].filter(w => w && w.st === 'OPEN' && !w.agree && w.type === t.utype); wk = l.find(w => !M.cantUse(r, w, t.arr));
          if (!wk) return A.err(l[0] ? M.cantUse(r, l[0], t.arr) : 'ACCT ' + o.id + ' HAS NO OPEN ' + t.utype + ' WEEK. BT IS BONUS TIME', l[0] ? 'arr' : 'code'); if (t.n !== 7) return A.err('AN OWNER WEEK IS 7 NIGHTS', 'n');
        }
        const key = [t.arr, t.n, t.utype].join();
        if (c.seen !== key && !(v.unit && !c.seen)) {
          c.seen = key; c.ask = t; c.near = M.freeUnits(r, t.utype, t.arr, t.n, null, true).sort((a, b) => M.rank(a.type) - M.rank(b.type) || a.u - b.u);
          p.unit = c.near.some(u => u.u === +v.unit) ? v.unit : c.near.length ? c.near[0].u : ''; c.pre = c.shown = p; c.focus = 'unit';
          if (!D.RESORTS[r.code].blocks) { c.focus = 'cfm'; return c.near.length ? A.say('A ' + t.utype + ' IS OPEN ALL ' + t.n + ' NIGHTS. ENTER SAVES IT') : A.err('NOTHING IS OPEN ALL ' + t.n + ' NIGHTS', 'arr'); }
          return A.say(c.near.length ? 'ROOM ' + p.unit + ' IS OPEN. ENTER SAVES IT, OR TYPE ANOTHER ROOM' : 'NOTHING IS OPEN ALL ' + t.n + ' NIGHTS. ENTER SAVES IT WITH NO ROOM');
        }
        const b = M.book(r, { type: t.type, code: t.code, rate: t.rate, conf: t.conf, owner: t.owner, by: t.by, arr: t.arr, n: t.n, utype: t.utype, last: p.last.toUpperCase(), first: (p.first || '').toUpperCase(), addr: (p.addr || '').toUpperCase(), city: (p.city || '').toUpperCase(), phone: p.phone || '', email: (p.email || '').toUpperCase(), card, confirm: v.cfm || '0', unit: +v.unit || 0 });
        if (b.err) { c.ask = t; return A.err(b.err, D.RESORTS[r.code].blocks ? 'unit' : 'arr'); }
        const x = b.x; if (wk) { wk.st = 'BOOKED'; wk.res = x.id; }
        const msg = 'RESERVATION ' + x.id + ' ASSIGNED. ' + (x.rooms[0] ? 'ROOM ' + x.rooms[0] : 'NO ROOM BLOCKED YET') + (x.paid ? '. ' + usd(x.paid) + ' DEPOSIT CHARGED' : '');
        if (c.owner) { while (A.st.length && A.scr !== 'OWNER') A.back(); return A.say(msg); }
        A.say(msg); const ex = t.code === 'EX';
        A.c = { type: c.type, last: `LAST ONE  ${x.id}  ${M.who(x)}  ${fmt(t.arr)}  ${t.n} NTS  ${x.rooms[0] || 'NO ROOM'}`, pre: ex ? { init: t.by, pin: v.pin, refer: D.REFER[t.type], code: 'EX' } : { refer: 'RENT', code: 'RR' }, focus: ex ? 'arr' : 'init' };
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
        if (R0 < 19) { T.put(19, 2, 'Owner', 'g'); T.put(19, 9, 'RCI', 'y'); T.put(19, 14, 'II', 'p'); T.put(19, 18, 'Rental', 't'); T.put(19, 26, 'Other', 'b'); T.put(19, 33, 'SPLIT', 'gR'); T.put(19, 40, 'SOLD TWICE', 'rR'); T.put(19, 52, 'HELD', 'wR'); }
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
      title: c => c.owner ? 'Owner Availability' : 'Availability Search',
      draw(c) {
        const r = R(); if (c.from == null) c.from = M.S.day + 1; c.n2 = c.n2 || c.n || 7; const o = c.owner && M.owner(r, c.owner);
        ask(4, 2, 'Arrival date', 16, 'from', 8, fmt(c.from), 'date'); ask(4, 32, 'Nights', 10, 'n', 2, c.n2, 'num'); if (o) T.put(4, 50, 'ACCT ' + o.id + ' ' + cut(M.who(o), 18), 'y'); else ask(4, 50, 'Type', 8, 'type', 2, c.type || '');
        for (let i = 0; i < 14; i++) T.put(6, 10 + i * 5, dow(c.from + i).slice(0, 2) + fmt(c.from + i).slice(3, 5), i < c.n2 ? 'w' : 'b');
        const ts = D.TYPES.filter(t => c.type ? t === c.type : 1); ts.forEach((t, k) => { T.put(7 + k, 2, t + ' open', 't'); for (let i = 0; i < 14; i++) { const n = r.units.filter(u => u.type === t && M.nightOpen(r, u.u, c.from + i)).length; T.put(7 + k, 12 + i * 5, n, n ? 'g' : 'r'); } });
        row(11, [[2, 'Opt', 'w'], [7, 'Unit', 'w'], [13, 'Type', 'w'], [19, 'View', 'w'], [32, 'Rate', 'w'], [40, 'Open from', 'w'], [52, 'Open until', 'w']]); T.put(11, 63, o ? (c.own ? '1=Week  2=Bonus' : '2=Bonus time') : '1=Book', 'b');
        const us = r.units.filter(u => (!c.type || u.type === c.type) && M.isFree(r, u.u, c.from, c.n2));
        list(c, us, 12, 8, (u, rr, id) => { let a = c.from, z = c.from + c.n2; while (a > M.S.day && M.nightOpen(r, u.u, a - 1)) a--; while (z < c.from + 45 && M.nightOpen(r, u.u, z)) z++; T.field(id, rr, 3, 1); row(rr, [[7, u.u, 'w', () => A.run(() => pickAvail(c, u, c.owner && !(c.own && c.n2 === 7) ? '2' : '1'))], [13, u.type], [19, u.view], [32, '$' + r.rates[u.type]], [40, fmt(a)], [52, fmt(z)]]); if (z - a === c.n2) T.put(rr, 64, 'EXACT FIT', 'y'); }, 'NO SINGLE UNIT IS OPEN FOR ALL ' + c.n2 + ' NIGHTS');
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
        const l = [...R().res, ...R().past.filter(x => x.arr === c.day).map(x => M.full(R(), x))].filter(x => x.arr === c.day && x.st !== 'CXL').sort((a, b) => (b.here ? 1 : 0) - (a.here ? 1 : 0) || a.id - b.id);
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

    INB: {
      title: 'Exchanges Waiting for a Guest',
      draw(c) {
        T.put(4, 2, 'Match each guest on the fax to the week their owner gave up.', 'b');
        row(6, [[2, 'Opt', 'w'], [7, 'Res #', 'w'], [14, 'Start', 'w'], [28, 'Nts', 'w'], [33, 'Type', 'w'], [39, 'From', 'w'], [46, 'Acct', 'w'], [53, 'Owner', 'w']]);
        const r = R(), l = r.res.filter(x => x.st === 'RES' && x.code === 'EV').sort((a, b) => a.arr - b.arr || a.id - b.id);
        list(c, l, 7, 11, (x, rr, id) => { const o = M.owner(r, x.owner); T.field(id, rr, 3, 1); row(rr, [[7, x.id, 'y', () => A.run(() => inbound(c, x))], [14, fmt(x.arr) + ' ' + dow(x.arr)], [29, x.n], [33, x.utype], [39, x.type === 'OWN' ? '-' : D.REFER[x.type], hue[x.type]], [46, x.owner || '-', 'w'], [53, o ? M.who(o) : '']]); }, 'NO EXCHANGED WEEKS ARE WAITING');
        T.put(20, 2, 'Reservation number', 't'); T.put(20, 22, '===>', 'w'); T.field('id', 20, 27, 5, '', 'num'); T.put(20, 34, 'or 1 beside one', 'b'); if (!A.keep) c.focus = l.length ? 'o0' : 'id';
      },
      keys: () => ({ F7: ['Bulk bank', () => A.go('BANK')] }),
      enter(v, c) { if (v.id) { const x = getRes(v.id, 'id'); if (!x) return; if (x.code === 'BB') return A.go('GIVE', { id: x.id }); return x.st === 'RES' && x.code === 'EV' ? inbound(c, x) : A.err(x.id + ' IS NOT WAITING. ITS CODE IS ' + x.code, 'id'); } const q = opts(v, c)[0]; q ? inbound(c, q[1]) : A.back(); },
    },
    BANK: {
      title: 'Bulk Bank',
      draw(c) {
        T.put(4, 2, 'Space held for owners who missed last year\'s week. Give one to an owner.', 'b');
        row(6, [[2, 'Opt', 'w'], [7, 'Res #', 'w'], [14, 'Start', 'w'], [28, 'Nts', 'w'], [33, 'Type', 'w'], [39, 'Room', 'w'], [46, 'Given to', 'w']]);
        const r = R(), l = r.res.filter(x => x.code === 'BB' && x.st === 'RES').sort((a, b) => !a.held - !b.held || a.arr - b.arr || a.id - b.id), open = l.filter(x => x.held).length;
        list(c, l, 7, 11, (x, rr, id) => { const o = !x.held && M.owner(r, x.owner); if (x.held) T.field(id, rr, 3, 1); row(rr, [[7, x.id, 'y', () => A.go('GIVE', { id: x.id })], [14, fmt(x.arr) + ' ' + dow(x.arr)], [29, x.n], [33, x.utype], [39, x.rooms[0] || '-', 'w'], [46, o ? o.id + ' ' + cut(M.who(o), 22) : 'OPEN', o ? 'g' : 'y']]); }, 'NO BULK BANK WEEKS ARE BOOKED. THEY GO IN AT THE END OF THE YEAR');
        T.put(19, 2, open + ' OPEN  ' + (l.length - open) + ' GIVEN OUT', 'w');
        T.put(20, 2, 'Reservation number', 't'); T.put(20, 22, '===>', 'w'); T.field('id', 20, 27, 5, '', 'num'); T.put(20, 34, 'or 1 beside an open one', 'b'); if (!A.keep) c.focus = open ? 'o0' : 'id';
      },
      enter(v, c) { if (v.id) { const x = getRes(v.id, 'id'); if (!x) return; return x.code === 'BB' && x.st === 'RES' && x.held ? A.go('GIVE', { id: x.id }) : A.err(x.id + ' IS NOT AN OPEN BULK BANK WEEK', 'id'); } const q = opts(v, c)[0]; q ? A.go('GIVE', { id: q[1].id }) : A.back(); },
    },
    GIVE: {
      title: 'Give a Bulk Bank Week',
      draw(c) {
        const r = R(), x = M.res(r, c.id); row(3, [[2, 'Res #', 't'], [8, x.id, 'y'], [16, 'BB', 'yR'], [20, !x.held ? 'GIVEN TO ' + x.owner : 'OPEN, ON RESORT ACCOUNT ' + x.owner, !x.held ? 'g' : 'w']]); topPart(topVals(x), false);
        show(7, 2, 'Room', 22, x.rooms[0] || 'GIVEN OUT BY THE RESORT');
        T.put(9, 2, 'Initials', 't'); T.field('init', 9, 25, 3, A.c.mem && A.c.mem.init); T.field('pin', 9, 29, 3, '', 'pin'); ask(10, 2, 'Owner account', 22, 'acct', 6, '', 'num');
        T.put(13, 2, 'The owner must have missed last year\'s week and owe nothing.', 'b'); T.put(14, 2, 'Their name goes on the reservation. It stays code BB.', 'b');
        if (!x.held) c.focus = null;
      },
      enter(v, c) {
        const r = R(), x = M.res(r, c.id); if (!x.held) return A.back(); const by = whoIs(v); if (!by) return; const o = M.owner(r, v.acct);
        if (!o) return A.err(v.acct ? 'ACCOUNT ' + v.acct + ' IS NOT ON FILE' : 'TYPE THE OWNER ACCOUNT NUMBER', 'acct'); const e = M.giveBank(r, x, o, by); if (e) return A.err(e, 'acct');
        A.back(); A.say(x.id + ' GIVEN TO ' + o.id + ' ' + M.who(o) + ', ' + fmt(x.arr) + (x.rooms[0] ? ', ROOM ' + x.rooms[0] : ''));
      },
    },
    ENTRY: {
      title: 'Enter Inbound Guest',
      draw(c) {
        const r = R(), x = M.res(r, c.id), o = M.owner(r, x.owner), p = c.pre; row(3, [[2, 'Res #', 't'], [8, x.id, 'y'], [16, 'EV', 'yR'], [20, 'becomes', 'b'], [28, 'EX', 'w'], [44, o ? 'Week from ' + o.id + ' ' + cut(M.who(o), 22) : '', 'g']]); topPart(topVals(x), false);
        T.put(7, 2, 'Initials', 't'); T.field('init', 7, 25, 3, p.init); T.field('pin', 7, 29, 3, p.pin, 'pin');
        [['Company', 'co', 5], ['Confirmation', 'conf', 7], ['Last name', 'last', 18], ['First name', 'first', 14], ['Address', 'addr', 30], ['City ST ZIP', 'city', 26], ['Phone', 'phone', 12], ['Email', 'email', 32]].forEach(([l, id, n], i) => ask(8 + i, 2, l, 22, id, n, p[id]));
        ask(16, 2, 'Send confirmation', 22, 'cfm', 1, '0', 'num'); T.put(16, 28, '0=None 1=Mail 2=Email', 'b'); T.put(20, 2, 'Type the guest from the fax, press Enter.', 'b');
      },
      enter(v, c) {
        const r = R(), x = M.res(r, c.id), by = whoIs(v); if (!by) return; const co = { RCI: 'RCI', R: 'RCI', II: 'II', I: 'II', OTHER: 'OTH', OTH: 'OTH', O: 'OTH' }[v.co]; if (!co) return A.err('COMPANY IS RCI, II OR OTHER', 'co');
        if (!/^[RIO]\d{6}$/.test(v.conf) || v.conf[0] !== co[0]) return A.err('CONFIRMATION IS ' + co[0] + ' AND 6 DIGITS', 'conf'); if (r.res.some(q => q !== x && q.conf === v.conf && M.live(q))) return A.err(v.conf + ' IS ALREADY ENTERED', 'conf');
        if (!v.last) return A.err('LAST NAME IS REQUIRED', 'last'); if (!'012'.includes(v.cfm || '0')) return A.err('CONFIRMATION IS 0, 1 OR 2', 'cfm'); if (v.cfm === '2' && !v.email) return A.err('TYPE AN EMAIL ADDRESS TO SEND IT TO', 'email');
        Object.assign(x, { code: 'EX', type: co, conf: v.conf, by, last: v.last, first: v.first, addr: v.addr, city: v.city, phone: v.phone, email: v.email, confirm: v.cfm || '0', mine: true });
        A.back(); A.c.mem = { init: by, pin: v.pin, co: D.REFER[co] }; A.say(x.id + ' IS NOW EX. ' + M.who(x) + ', ' + fmt(x.arr) + (x.rooms[0] ? ', ROOM ' + x.rooms[0] : ''));
      },
    },

    RATES: {
      title: 'Resort Guide and Rates',
      draw() {
        const r = R(), g = D.RESORTS[r.code], d = M.demand(r), span = l => l.map(([a, b]) => a + '-' + b).join(', '), pct = r.spct || M.SPCT, boss = (M.S.points || 0) >= M.MONEY_AT, now = M.seasonAt(r, M.S.day + 10);
        row(4, [[2, 'Base rate', 'w'], [30, 'Red', 'r'], [38, 'White', 'w'], [46, 'Blue', 'b'], [55, 'Renters expect', 'w']]);
        D.TYPES.forEach((t, i) => { const n = r.units.filter(u => u.type === t).length; if (!n) return; T.put(5 + i, 2, { ST: 'ST  STUDIO', '1B': '1B  1-BEDROOM', '2B': '2B  2-BEDROOM' }[t]); T.put(5 + i, 20, '$', 't'); T.field('r' + t, 5 + i, 22, 3, r.rates[t], 'num'); ['RED', 'WHITE', 'BLUE'].forEach((s, k) => T.put(5 + i, 30 + k * 8, '$' + Math.round(r.rates[t] * pct[s] / 100), s === now ? 'w' : 'g')); T.put(5 + i, 55, 'ABOUT $' + M.worth(t, M.S.day + 10, r.code) + ' NOW', 't'); });
        T.put(8, 2, 'Season %', 't'); ['RED', 'WHITE', 'BLUE'].forEach((s, k) => boss ? T.field('p' + s, 8, 30 + k * 8, 3, pct[s], 'num') : T.put(8, 30 + k * 8, pct[s] + '%', 'b')); T.put(8, 55, 'Calls', 't'); T.put(8, 62, d > 1.4 ? 'NONSTOP' : d > .85 ? 'STEADY' : d > .5 ? 'SLOW' : 'VERY SLOW', d > .85 ? 'g' : 'y');
        const l = (rr, t, v, a) => show(rr, 2, t, 18, v, a); l(9, 'Deposit', g.dep ? 'FIRST NIGHT' : 'NONE'); l(10, 'Cancel by', g.hours + ' HOURS BEFORE ARRIVAL, OR THE DEPOSIT IS KEPT'); l(11, 'Room blocking', g.blocks ? 'BLOCK A ROOM WHEN YOU BOOK' : 'DO NOT BLOCK. THE RESORT GIVES OUT ITS OWN ROOMS');
        l(12, 'Owner weeks', '7 NIGHTS. FLOATERS BOOK THEIR OWN SEASON OR A LOWER ONE'); l(13, 'Bonus time', 'UP TO ' + g.bonus + ' DAYS AHEAD, HALF OF RACK'); l(14, 'Seasons by week', 'RED ' + span(g.red), 'r'); T.put(14, 44, 'WHITE ' + span(g.white), 'w'); T.put(14, 66, 'BLUE THE REST', 'b');
        T.put(16, 2, 'Who gets which rental code', 'w'); D.RATEFOR.forEach(([k, t], i) => { const rr = 17 + i % 3, cc = i < 3 ? 2 : 42; T.put(rr, cc, k, 'w'); T.put(rr, cc + 4, Math.round(D.CODES[k].f * 100) + '%', 't'); T.put(rr, cc + 10, t); }); T.put(21, 2, (boss ? 'Season % sets the rate in red, white and blue weeks. ' : 'Season pricing opens at Desk Supervisor. ') + 'Charge more, fewer call.', 'b');
      },
      enter(v) { const r = R(); for (const t of D.TYPES) if (v['r' + t] != null) { const n = +v['r' + t]; if (n < 20) return A.err('RATE IS TOO LOW', 'r' + t); r.rates[t] = n; } for (const k of ['RED', 'WHITE', 'BLUE']) if (v['p' + k] != null) { const n = +v['p' + k]; if (n < 30 || n > 300) return A.err('SEASON % IS 30 TO 300', 'p' + k); (r.spct = r.spct || { ...M.SPCT })[k] = n; } A.say('RATES SAVED FOR ' + r.code); },
    },

    HK: {
      title: 'Housekeeping',
      draw(c) {
        const r = R(), S = M.S; ask(4, 2, 'Housekeepers', 18, 'hk', 1, r.hk, 'num'); T.put(4, 25, '$85 a day each. One unit takes ' + (S.own.includes('WASH') ? 50 : 75) + ' minutes.', 'b');
        row(6, [[2, 'Opt', 'w'], [7, 'Unit', 'w'], [14, 'Type', 'w'], [21, 'Status', 'w'], [34, 'Arriving today', 'w'], [66, '1=Clean first', 'b']]);
        const ord = { DIRTY: 0, OCCUPIED: 2, CLEAN: 1 }; list(c, r.units.slice().sort((a, b) => ord[a.st] - ord[b.st] || a.u - b.u), 7, 14, (u, rr, id) => { const x = r.res.find(x => x.arr === S.day && M.coming(x) && x.rooms[0] === u.u); T.field(id, rr, 3, 1); row(rr, [[7, u.u, 'w'], [14, u.type], [21, u.st, u.st === 'DIRTY' ? 'yR' : u.st === 'CLEAN' ? 'g' : 'b'], [34, x ? M.who(x) : '', x && x.here ? 'y' : 'g'], [66, u.first ? 'NEXT' : '', 'w']]); });
      },
      enter(v, c) { const r = R(), n = +v.hk, o = opts(v, c); if (n < 1 || n > 6) return A.err('1 TO 6 HOUSEKEEPERS', 'hk'); if (n !== r.hk) { r.hk = n; A.say(n + ' ON THE SCHEDULE'); } for (const [k, u, id] of o) { if (k !== '1') return A.err('USE 1', id); if (u.st !== 'DIRTY') return A.err('UNIT ' + u.u + ' IS ' + u.st, id); u.first = true; A.say('UNIT ' + u.u + ' IS NEXT'); } },
    },

    CO: {
      title: 'Company and Improvements',
      draw(c) {
        const S = M.S; show(4, 2, 'Cash on hand', 18, usd(S.cash), 'w'); show(4, 44, 'Guest rating', 18, S.rating.toFixed(1), 'w');
        row(6, [[2, 'Opt', 'w'], [7, 'Project', 'w'], [42, 'Cost', 'w'], [50, 'What you get', 'w']]); T.put(5, 2, '1=Buy', 'b');
        list(c, D.UPGRADES, 8, 9, (u, r, id) => { const own = S.own.includes(u.id), ok = S.cash >= u.cost; if (!own) T.field(id, r, 3, 1); row(r, [[7, u.name, own ? 'b' : ok ? 'g' : 't'], [40, own ? 'DONE' : ('$' + u.cost.toLocaleString()).padStart(7), own ? 'b' : ok ? 'w' : 't'], [50, u.does, 'b']]); });
        T.put(19, 2, 'The board grades you every Thursday night. A rating of 85 earns an A and $1,500.', 'b');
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
        const r = R(), o = M.owner(r, c.id), e = c.edit, dim = o.former ? 'd' : 'g', fl = (rr, l, id, len) => e ? ask(rr, 2, l, 16, id, len, o[id]) : show(rr, 2, l, 16, o[id], dim), rt = (rr, l, v, a) => show(rr, 45, l, 18, v, a || dim);
        show(4, 2, 'Account', 16, o.id, 'y'); if (o.former) T.put(4, 26, 'FORMER OWNER', 'wR');
        fl(5, 'Last name', 'last', 18); fl(6, 'First name', 'first', 14); fl(7, 'Address', 'addr', 24); fl(8, 'City ST ZIP', 'city', 24); fl(9, 'Phone', 'phone', 12); fl(10, 'Email', 'email', 24);
        show(11, 2, 'Maint fee', 16, usd(o.bal), o.bal ? 'w' : 'g'); T.put(11, 30, o.former ? '' : o.house ? 'RESORT INVENTORY' : o.coll ? 'COLLECTIONS' : o.bal ? 'DELINQUENT' : 'CURRENT', o.bal ? 'rR' : 'g');
        const w = o.weeks[0], sold = (o.sold || [])[0], seas = { RED: 'r', WHITE: 'w', BLUE: 'b' };
        if (w) { rt(4, 'Room and week', w.unit + '  WEEK ' + w.wk); rt(5, 'Use', w.kind); rt(6, 'Years', { ANNUAL: 'EVERY YEAR', ODD: 'ODD YEARS', EVEN: 'EVEN YEARS' }[w.use], w.use === 'ANNUAL' ? '' : 'y'); rt(7, 'Season', w.season, seas[w.season]); rt(8, 'Rental agreement', w.agree ? 'YES' : 'NO'); rt(9, 'Escrow', usd(w.escrow || 0)); }
        else if (sold) { rt(4, 'Sold', sold.no); rt(5, 'On', fmt(sold.on)); show(6, 45, 'New account', 18, sold.to, 'y', () => A.run(() => A.go('OWNER', { id: sold.to }))); }
        rt(10, 'Owner since', o.since || 2000); rt(11, 'Notes on file', o.notes.length, 'w');
        if (e) { T.put(20, 2, 'Type changes, press Enter.', 'b'); return; }
        let cc = 2; for (const [k, t] of [['N', 'Notes'], ['O', 'History'], ['D', 'Avail'], ['P', 'Payment'], ['R', 'Rental'], ['T', 'Transfer'], ['C', 'Collections']]) { T.put(12, cc, k, 'w'); T.put(12, cc + 1, '=' + t, k === 'C' && o.coll ? 'rR' : 'b'); cc += t.length + 4; }
        row(13, [[2, 'Opt', 'w'], [7, 'Interval', 'w'], [18, 'Use', 'w'], [26, 'Years', 'w'], [34, 'Season', 'w'], [42, 'Type', 'w'], [49, 'This year', 'w'], [68, 'Rental', 'w']]);
        list(c, o.weeks.length ? o.weeks : [{ gone: true, no: sold ? sold.no : '-' }], 14, 5, (w, rr, id) => {
          T.field(id, rr, 3, 1); if (w.gone) return row(rr, [[7, w.no, 'd'], [18, 'SOLD', 'd']]);
          const x = (w.st === 'BOOKED' || w.st === 'RENTED') && w.res && M.res(r, w.res), no = w.st === 'OPEN' && w.use !== 'ANNUAL' && (w.use === 'ODD') !== (M.year(M.S.day) % 2 === 1); row(rr, [[7, w.no, 'y'], [18, w.kind], [26, w.use], [34, w.season, seas[w.season]], [42, w.type], [49, x ? (x.code === 'EV' || x.code === 'EX' ? 'EXCHANGED' : x.code === 'RV' ? 'RENTED' : 'BOOKED') : no ? 'NOT THEIR YEAR' : w.st, x ? 'g' : no ? 'y' : 'w'], [68, w.agree ? 'YES' : 'NO']]); if (x) T.put(rr, 59, w.res, 'y', () => A.run(() => open(w.res)));
        });
      },
      enter(v, c) {
        const r = R(), o = M.owner(r, c.id);
        if (c.edit) { if (!v.last) return A.err('LAST NAME IS REQUIRED', 'last'); for (const k of ['last', 'first', 'addr', 'city', 'phone', 'email']) o[k] = v[k].toUpperCase().replace(/\s+/g, ' '); c.edit = false; return A.say('OWNER RECORD UPDATED'); }
        const q = opts(v, c)[0]; if (!q) return A.back(); const [k, w, f] = q, i = o.weeks.indexOf(w);
        if (k === 'C') return o.coll ? A.go('COLL', { id: o.id }) : A.err('THIS ACCOUNT IS NOT IN COLLECTIONS', f); if (k === 'N') return A.go('NOTES', { id: o.id }); if (k === 'O') return A.go('HIST', { id: o.id }); if (w.gone) return A.err('FORMER OWNER. N AND O STILL WORK', f);
        if (o.coll && 'PDR'.includes(k)) return A.err('ACCOUNT IS IN COLLECTIONS. C FOR THE NUMBER TO GIVE THEM', f);
        if (k === 'P') return o.bal ? A.go('PAY', { id: o.id }) : A.err('NOTHING IS OWED ON THIS ACCOUNT', f);
        if (k === 'D' || k === 'A') { const own = w.st === 'OPEN' && !w.agree; return A.go('AVAIL', { owner: o.id, wk: i, type: w.type, n: own ? 7 : 2, own }); }
        if (k === 'R') { if (w.st === 'RENTED') return A.err('ALREADY RENTED THIS YEAR. ' + usd(w.escrow) + ' IN ESCROW', f); if (!w.agree && w.st !== 'OPEN') return A.err('THAT WEEK IS ALREADY BOOKED', f); w.agree = !w.agree; M.ownerNote(o, 'RENTAL AGREEMENT ' + (w.agree ? 'ON FILE FOR ' : 'REMOVED FROM ') + w.no); return A.say(w.agree ? 'SIGNED RENTAL AGREEMENT IS ON FILE FOR ' + w.no : 'RENTAL AGREEMENT REMOVED FROM ' + w.no); }
        if (k === 'T') return w.st === 'OPEN' ? A.go('DEED', { id: o.id, wk: i }) : A.err('THAT WEEK HAS A RESERVATION. FINISH IT FIRST', f);
        A.err('USE N, O, D, P, R, T OR C', f);
      },
      keys: c => c.edit ? { F4: ['Back', () => { c.edit = false; }] } : { F2: ['Name search', () => A.go('NAMES', { kind: 'OWN' })], F6: ['Update', () => { c.edit = true; c.focus = 'addr'; }] },
    },
    DEED: {
      title: 'Deed Transfer',
      draw(c) {
        const o = ownerLine(c), w = o.weeks[c.wk]; T.put(6, 2, 'Selling', 't'); T.put(6, 10, w.no + '  ' + w.kind + '  ' + w.use + '  ' + w.season + '  ' + w.type, 'y'); T.put(8, 2, 'New owner. They get their own account number. ' + o.last + ' stays on file.', 'b');
        T.put(10, 2, 'Initials', 't'); T.field('init', 10, 21, 3); T.field('pin', 10, 25, 3, '', 'pin'); [['Last name', 'last', 18], ['First name', 'first', 14], ['Address', 'addr', 24], ['City ST ZIP', 'city', 24], ['Phone', 'phone', 12], ['Email', 'email', 24]].forEach(([l, id, n], i) => ask(11 + i, 2, l, 18, id, n));
      },
      enter(v, c) { if (!whoIs(v)) return; if (!v.last || !v.first) return A.err('FIRST AND LAST NAME ARE REQUIRED', v.last ? 'first' : 'last'); const o = M.owner(R(), c.id), w = o.weeks[c.wk], f = {}; for (const k of ['last', 'first', 'addr', 'city', 'phone', 'email']) f[k] = v[k].replace(/\s+/g, ' '); const n = M.transfer(R(), o, w, f); A.back(); A.go('OWNER', { id: n.id }); if (A.st.length) A.st.push(['OWNER', { id: o.id }]); A.say('ACCOUNT ' + n.id + ' OPENED FOR ' + n.last + '. ' + w.no + ' MOVED FROM ' + o.id); },
    },
    COLL: {
      title: 'Collections',
      draw(c) {
        const o = ownerLine(c), k = o.coll; show(6, 4, 'Balance placed', 24, usd(o.bal), 'r'); show(7, 4, 'Placed on', 24, fmt(k.on)); show(9, 4, 'Agency', 24, k.name, 'w'); show(10, 4, 'Phone', 24, k.phone, 'y');
        T.put(13, 4, 'The owner has to call the agency. The desk cannot take a payment,', 'g'); T.put(14, 4, 'book a week or change the rental agreement on this account.', 'g'); T.put(16, 4, 'Giving out the number is noted on the account.', 'b');
        if (!c.gave) { c.gave = true; M.giveNumber(o, A.user); }
      },
      enter() { A.back(); },
    },
    NOTES: {
      title: 'Owner Notes',
      draw(c) {
        const o = ownerLine(c); row(5, [[2, 'Date', 'w'], [11, 'By', 'w'], [15, 'Where', 'w']]); list(c, o.notes.slice().reverse(), 6, 12, (n, r) => { T.put(r, 2, cut(n, 78), n.includes(' SYS ') ? 'b' : 'g'); const m = n.match(/RES (\d+)$/); if (m) T.put(r, 2 + m.index + 4, m[1], 'y', () => A.run(() => { const x = getRes(m[1]); if (x) open(x.id); })); }, 'NO NOTES YET. F1 ADDS ONE');
        if (c.add) { T.put(19, 2, 'Initials', 't'); T.field('init', 20, 2, 3); T.field('pin', 20, 6, 3, '', 'pin'); T.put(19, 12, 'Note', 't'); T.field('note', 20, 12, 60); } else T.put(20, 2, 'F1 adds a note.', 'b');
      },
      enter(v, c) { if (!c.add) return A.back(); const by = whoIs(v); if (!by) return; if (!v.note) return A.err('TYPE THE NOTE', 'note'); c.add = false; c.top = 0; M.ownerNote(M.owner(R(), c.id), v.note, by, R().code); A.say('NOTE ADDED'); },
      keys: c => ({ F1: ['Add note', () => { c.add = true; }], ...(c.add ? { F4: ['Back', () => { c.add = false; }] } : {}) }),
    },
    HIST: {
      title: 'Owner Booking History',
      draw(c) {
        ownerLine(c); const r = R(), l = M.bookings(r, c.id).sort((a, b) => b.arr - a.arr);
        row(5, [[2, 'Opt', 'w'], [7, 'Res #', 'w'], [14, 'Start', 'w'], [24, 'Nts', 'w'], [29, 'End', 'w'], [39, 'Room', 'w'], [45, 'Type', 'w'], [51, 'Refer', 'w'], [58, 'Code', 'w'], [64, 'Status', 'w']]); row(6, [[14, 'Guest', 't'], [39, 'Rate', 't'], [51, 'Conf', 't'], [64, 'By', 't']]);
        list(c, l, 7, 5, (x, rr, id) => { T.field(id, rr, 3, 1); row(rr, [[7, x.id, 'y', () => A.run(() => open(x.id))], [14, fmt(x.arr)], [25, x.n], [29, fmt(M.end(x))], [39, x.rooms[0] || '-', 'w'], [45, x.utype], [51, D.REFER[x.type], hue[x.type]], [58, x.code, 'w'], [64, M.status(x), x.st === 'CXL' ? 'r' : x.st === 'OUT' ? 'b' : 'w']]); row(rr + 1, [[14, cut(M.who(x), 24), 'b'], [39, x.rate ? usd(x.rate) : '', 'b'], [51, x.conf, 'b'], [64, x.by, 'b']]); }, 'NO RESERVATIONS ON THIS ACCOUNT', 2);
        T.put(20, 2, 'Reservation number', 't'); T.put(20, 22, '===>', 'w'); T.field('id', 20, 27, 5, '', 'num'); T.put(20, 34, 'or 5 beside one', 'b'); if (!A.keep) c.focus = 'id';
      },
      enter(v, c) { if (v.id) { const x = getRes(v.id, 'id'); if (x) open(x.id); return; } const q = opts(v, c)[0]; q ? open(q[1].id) : A.back(); },
    },
    PAY: {
      title: 'Post a Payment',
      draw(c) { const o = ownerLine(c); show(7, 4, 'Maintenance fee due', 28, usd(o.bal), 'w'); ask(9, 4, 'Amount', 28, 'amt', 8, '', 'amt'); ask(10, 4, 'Paid by  CK VI MC CA', 28, 'how', 2, 'VI'); },
      enter(v, c) { const how = (v.how || '').toUpperCase(); if (!['CK', 'VI', 'MC', 'CA'].includes(how)) return A.err('PAID BY IS CK, VI, MC OR CA', 'how'); const o = M.owner(R(), c.id), e = M.pay(R(), o, +v.amt, how); if (e) return A.err(e, 'amt'); A.back(); A.say(usd(+v.amt) + ' POSTED TO ' + o.id + '. BALANCE ' + usd(o.bal)); },
    },
    STAFF: {
      title: 'Staff',
      draw(c) {
        const S = M.S, open = (S.points || 0) >= M.HIRE_AT;
        T.put(4, 2, open ? 'F6 shows who applied this week.' : 'Hiring opens when you make Senior Clerk. Until then it is you and nights.', open ? 'b' : 'y');
        codes(5, 'D=Desk|P=Phones|N=Nights|0=Off|M=Move here|4=Let go');
        staffHead(8, true); list(c, S.crew, 9, 9, (x, rr, id) => { T.field(id, rr, 3, 1); staffRow(x, rr, true); }, 'NOBODY ON STAFF');
        T.put(19, 2, 'Desk takes the counter, notes and faxes. Phones take calls and faxes.', 'b'); T.put(20, 2, 'Level 1: calls, check-ins. 2: exchanges, owner weeks. 3: room fixes, deeds.', 'b');
      },
      enter(v, c) {
        const o = opts(v, c); if (!o.length) return A.back();
        for (const [k, x, f] of o) {
          if (k === '4') { if (c.sure !== 'go' + x.init) { c.arm = 'go' + x.init; return A.err('LET ' + x.first + ' ' + x.last + ' GO? TYPE 4 AGAIN', f); } M.letGo(x); A.say(x.init === 'DAL' ? 'DALE PACKS UP HIS STAPLER. NIGHTS AT ' + x.code + ' ARE EMPTY' : x.first + ' ' + x.last + ' IS OFF THE PAYROLL'); continue; }
          const role = k === 'M' ? x.role : { D: 'DESK', P: 'PHONES', N: 'NIGHTS', 0: '' }[k]; if (role == null) return A.err('USE D, P, N, 0, M OR 4', f);
          const e = M.setJob(x, role, k === 'M' ? M.S.cur : x.code || M.S.cur); if (e) return A.err(e, f); A.say(x.first + ' IS ON ' + (role || 'NOTHING') + ' AT ' + x.code);
        }
      },
      keys: () => ({ F6: ['Applicants', () => A.go('APPS')] }),
    },
    APPS: {
      title: 'Applicants',
      draw(c) {
        const open = (M.S.points || 0) >= M.HIRE_AT; T.put(4, 2, open ? 'New people apply every Friday. They start at ' + R().code + '.' : 'Hiring opens when you make Senior Clerk.', open ? 'b' : 'y');
        codes(5, '1=Hire on phones|2=Hire on desk|3=Hire on nights');
        staffHead(8); list(c, M.S.apps, 9, 8, (x, rr, id) => { T.field(id, rr, 3, 1); staffRow(x, rr); }, 'NOBODY THIS WEEK. TRY FRIDAY');
        T.put(19, 2, 'Right is how often they get a job right. Speed is minutes a job.', 'b'); T.put(20, 2, 'Each level takes on more kinds of work. They learn on the job.', 'b');
      },
      enter(v, c) {
        const o = opts(v, c)[0]; if (!o) return A.back(); const role = { 1: 'PHONES', 2: 'DESK', 3: 'NIGHTS' }[o[0]]; if (!role) return A.err('USE 1, 2 OR 3', o[2]);
        const e = M.hire(o[1], role); if (e) return A.err(e, o[2]); A.say(o[1].first + ' ' + o[1].last + ' STARTS ON ' + role + ' AT ' + R().code + '. $' + o[1].wage + ' A DAY');
      },
    },

    MONTH: {
      title: 'Monthly Report',
      draw(c) {
        const S = M.S; if ((S.points || 0) < M.MONEY_AT) { T.put(5, 4, 'The monthly report opens when you make Desk Supervisor.', 'y'); T.put(7, 4, 'You have ' + (S.points || 0) + ' career points. Desk Supervisor takes ' + M.MONEY_AT + '.', 'b'); return; }
        const now = M.dt(S.day), m = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + (c.m || 0), 1)), key = d => { const x = M.dt(d); return x.getUTCFullYear() * 12 + x.getUTCMonth(); };
        const k = m.getUTCFullYear() * 12 + m.getUTCMonth(), h = (S.hist || []).filter(x => key(x.d) === k), sum = f => h.reduce((n, x) => n + (f(x) || 0), 0), cap = sum(x => Object.values(x.occ).reduce((n, o) => n + o[1], 0)), used = sum(x => Object.values(x.occ).reduce((n, o) => n + o[0], 0));
        T.put(3, 2, m.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }).toUpperCase() + (h.length ? '   ' + h.length + ' DAYS CLOSED' : '   NO DAYS CLOSED YET'), 'y');
        const rent = sum(x => x.rent), rn = sum(x => x.rn), inn = rent + sum(x => x.fees) + sum(x => x.maint) + sum(x => x.prog) + sum(x => x.bonus), out = sum(x => x.cost), m2 = (r, l, n, a) => { lead(r, 2, l, 26); T.right(r, 40, usd(n), a || (n < 0 ? 'r' : 'g')); }, k2 = (r, l, n, a) => { lead(r, 45, l, 22); T.right(r, 78, n, a || 'w'); };
        m2(5, 'Rentals', rent); m2(6, 'Exchange fees', sum(x => x.fees)); m2(7, 'Maintenance fees', sum(x => x.maint)); m2(8, 'Rental program', sum(x => x.prog)); m2(9, 'Service bonus', sum(x => x.bonus)); m2(10, 'Costs', -out); m2(12, 'Net', inn - out, inn - out < 0 ? 'r' : 'w');
        k2(5, 'Occupancy', cap ? Math.round(used / cap * 100) + '%' : '-'); k2(6, 'Rental nights', rn); k2(7, 'Average rate', rn ? usd(rent / rn) : '-'); k2(8, 'Rent per unit night', cap ? usd(rent / cap) : '-');
        Object.keys(S.resorts).forEach((code, i) => { const a = sum(x => x.occ[code] && x.occ[code][0]), b = sum(x => x.occ[code] && x.occ[code][1]); k2(10 + i, code + ' occupancy', b ? Math.round(a / b * 100) + '%' : '-'); });
        T.put(14, 2, 'Last eight weeks at ' + S.cur, 'w'); const wk = Math.floor(S.day / 7);
        for (let i = 0; i < 8; i++) { const w = wk - 7 + i, l = (S.hist || []).filter(x => Math.floor(x.d / 7) === w), a = l.reduce((n, x) => n + (x.occ[S.cur] ? x.occ[S.cur][0] : 0), 0), b = l.reduce((n, x) => n + (x.occ[S.cur] ? x.occ[S.cur][1] : 0), 0), p = b ? a / b : 0, rr = 15 + (i % 4), cc = i < 4 ? 2 : 41;
          T.put(rr, cc, 'WK ' + String(M.calWeek(w * 7)).padStart(2), 't'); if (!b) { T.put(rr, cc + 7, '-', 'b'); continue; } T.put(rr, cc + 7, '\u2588'.repeat(Math.round(p * 22)), p > .8 ? 'g' : p > .55 ? 'y' : 'r'); T.put(rr, cc + 7 + Math.round(p * 22), '\u2591'.repeat(22 - Math.round(p * 22)), 'b'); T.put(rr, cc + 31, Math.round(p * 100) + '%', 'w'); }
        T.put(20, 2, 'Money is for the whole company. Occupancy is counted at the night audit.', 'b');
      },
      enter() { A.back(); },
      keys: c => ({ F7: ['Month before', () => { c.m = (c.m || 0) - 1; }], F8: ['Month after', () => { c.m = Math.min(0, (c.m || 0) + 1); }] }),
    },

    MSGS: {
      title: 'Message Queue',
      draw(c) {
        T.put(4, 2, '5 shows the message on the desk beside you. F9 goes to the next one.', 'b'); row(6, [[2, 'Opt', 'w'], [7, 'Time', 'w'], [17, 'Resort', 'w'], [25, 'From', 'w'], [50, 'How', 'w'], [64, 'Waits until', 'w']]);
        list(c, M.S.tickets.slice(), 7, 13, (t, r, id) => { T.field(id, r, 3, 1); row(r, [[7, M.clock(t.at), 'g'], [17, t.code, 'y'], [25, cut(t.title ? t.title.toUpperCase() : t.via === 'note' ? (t.sig || 'DALE').toUpperCase() : t.via === 'fax' ? D.REFER[t.co] + (t.kind === 'DEPOSIT' ? ' DEPOSIT REPORT' : ' INBOUNDS') : M.who(t.who), 23), 'w', () => A.run(() => { M.S.sel = t.id; }, null, false)], [50, { phone: 'PHONE', fax: 'FAX', note: 'NOTE', counter: 'AT COUNTER' }[t.via]], [64, t.due ? M.clock(t.due) : t.via === 'counter' ? 'CLOSING' : '-']]); if (t.id === M.S.sel) T.put(r, 76, 'OPEN', 'yR'); }, 'NO MESSAGES');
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
        T.put(3, 2, 'MONEY', 'y'); m(4, 'Rentals', q.rent); m(5, 'Exchange fees', q.fees); m(6, 'Maintenance fees', q.maint); m(7, 'Service bonus', q.bonus); let r = 8; if (q.prog) m(r++, 'Rental program', q.prog); q.cost.forEach(([l, n]) => m(r++, l[0] + l.slice(1).toLowerCase(), -n)); if (q.spent) m(r++, 'Improvements', -q.spent);
        const net = q.rent + q.fees + q.maint + (q.prog || 0) + q.bonus - q.spent - q.cost.reduce((s, x) => s + x[1], 0); m(r + 1, 'Net for the day', net, net < 0 ? 'r' : 'w'); if (q.board) m(r + 2, 'Board bonus', q.board.b); if (q.loan) m(r + 3, 'Loan from the board', q.loan, 'y'); m(r + 4, 'Cash on hand', q.cash, 'w');
        T.put(3, 45, 'DESK', 'y'); k(4, 'Messages handled', q.done); k(5, 'Messages lost', q.lost + q.missed, q.lost + q.missed ? 'r' : 'w'); k(6, 'Checked in', q.ins); k(7, 'Turned away', q.walked, q.walked ? 'r' : 'w'); k(8, 'Moved rooms mid-stay', q.splits, q.splits ? 'r' : 'w'); k(11, 'Done by your staff', q.crew || 0); k(9, 'Trips to the host', q.trips); if (q.occ.length === 1) k(10, 'Occupancy', q.occ[0]); else { T.put(10, 45, 'Occupancy', 't'); T.right(10, 78, q.occ.join(' '), 'w'); }
        k(12, 'Guest rating', q.rating.toFixed(1)); const ch = Math.round((q.rating - q.start) * 10) / 10; k(13, 'Change today', (ch >= 0 ? '+' : '') + ch, ch < 0 ? 'r' : 'g');
        if (q.board) T.mid(19, 'THE BOARD GRADED YOUR WEEK:  ' + q.board.g, 'yR');
        if (q.grew && q.grew.length) T.mid(20, q.grew.join(' AND ') + ' LEARNED NEW WORK TODAY', 'y'); T.mid(21, q.nonight && q.nonight.length ? 'Nobody worked nights at ' + q.nonight.join(' or ') + '. The phone rang all night.' : q.walked ? 'Guests without a room tell everyone they know.' : q.lost + q.missed ? 'A few got away. Tomorrow is another desk.' : 'Not one left on hold. Beautiful.', 't'); T.put(23, 2, 'Enter', 'w', () => A.key('Enter')); T.put(23, 7, '=Open the desk for ' + dow(q.day + 1) + ' ' + fmt(q.day + 1), 'b', () => A.key('Enter')); T.go(23, 2);
      },
      enter() { const n = M.S.pc === true ? 0 : M.S.day; morning('GOOD MORNING. ' + (n === 5 ? 'HEAD OFFICE IS SENDING A PC ON FRIDAY' : n === 6 ? 'YOUR NEW PC COMES TOMORROW' : 'DALE SAYS IT WAS A QUIET NIGHT')); },
    },
    WEEK: {
      bare: true,
      draw(c) {
        const S = M.S, w = S.weekly || {}, p = S.points || 0, nx = M.nextRank(p), l = (r, t, n, a) => { lead(r, 10, t, 34); T.put(r, 46, n, a || 'w'); };
        T.put(1, 2, 'SYS9900', 'b'); T.mid(1, 'YOUR WEEK', 'w'); T.right(1, 79, 'WEEK ' + w.week + ' OF ' + M.WEEKS, 't');
        l(4, 'Board grade', w.g, 'yR'); l(5, 'Board bonus', usd(w.b || 0)); l(6, 'Career points', '+' + w.got + '   ' + p + ' TOTAL'); l(7, 'Weeks worked this career', S.worked); l(9, 'Your job', M.rankAt(p), w.up ? 'yR' : 'w'); if (w.up) T.put(10, 46, 'YOU GOT PROMOTED', 'y'); else if (nx) T.put(10, 46, (nx[0] - p) + ' MORE FOR ' + nx[1], 'b');
        const left = weeksLeft(); T.put(13, 10, 'Work next week, or take some weeks off. A relief crew runs the desk', 'g'); T.put(14, 10, 'while you are gone, and you earn no points for those weeks.', 'g');
        T.put(15, 10, 'Work 10 weeks with 4 or 5 off between them and you finish the year.', 'b');
        lead(18, 10, 'Weeks off, 0 to ' + Math.min(5, left), 34); T.field('off', 18, 45, 1, '0', 'num'); T.put(19, 10, left + ' weeks left this year', 'b');
        T.put(23, 2, 'Enter', 'w', () => A.key('Enter')); T.put(23, 7, '=Go on', 'b', () => A.key('Enter'));
      },
      enter(v) {
        const n = +v.off || 0, max = Math.min(5, weeksLeft()); if (n > max) return A.err('0 TO ' + max + ' WEEKS', 'off');
        M.S.weekly = null; if (!n) return morning('GOOD MORNING. A NEW WEEK'); const o = M.takeOff(n);
        morning('BACK AFTER ' + n + (n > 1 ? ' WEEKS. ' : ' WEEK. ') + o.ins + ' CHECKED IN, ' + (o.cash < 0 ? 'LOST ' : 'MADE ') + usd(Math.abs(Math.round(o.cash))) + ', RATING ' + o.rating.toFixed(1));
      },
    },
    YEAR: {
      bare: true,
      draw() {
        const S = M.S, l = (r, t, n, a) => { lead(r, 10, t, 34); T.put(r, 46, n, a || 'w'); }, best = Object.entries(S.best).filter(b => b[0] !== 'CHECKIN').sort((a, b) => a[1] - b[1])[0];
        T.put(1, 2, 'SYS9900', 'b'); T.mid(1, 'YEAR ' + (S.years || 1) + ' COMPLETE', 'w'); T.mid(3, (S.years || 1) * 52 + ' WEEKS AT THE FRONT DESK', 'y');
        l(6, 'Clerk', A.user); l(7, 'Job', M.rankAt(S.points || 0), 'yR'); l(8, 'Career points', S.points || 0); l(9, 'Weeks worked', S.worked || 0); l(10, 'Messages handled', S.total.toLocaleString()); l(11, 'Guest rating', S.rating.toFixed(1)); l(12, 'Cash on hand', usd(S.cash)); l(13, 'Resorts managed', Object.keys(S.resorts).join(' '));
        if (best) l(14, 'Fastest fix', best[1] + ' SECONDS, ' + ({ NOROOM: 'ROOM BLOCK', OVERBOOK: 'OVERBOOK', SPLIT: 'SPLIT STAY', WRONGWEEK: 'WRONG WEEK', OWNERBOOK: 'OWNER WEEK', BADRATE: 'WRONG RATE', BANK: 'BANKED WEEK', AGREE: 'RENTAL AGREEMENT', BONUS: 'BONUS TIME' }[best[0]] || best[0]));
        const end = (S.years || 1) >= M.YEARS; T.put(17, 10, end ? 'Ten years. 520 weeks. The company names a break room after you.' : 'The board would like you to stay. Dale made you a card.', 'g'); T.put(18, 10, end ? 'Dale cries. Then he books your party on the wrong week.' : 'He spelled your initials wrong.', 'g');
        T.put(23, 2, 'Enter', 'w', () => A.key('Enter')); T.put(23, 7, end ? '=Sign off for the last time' : '=Start year ' + ((S.years || 1) + 1) + ' with everything you have built', 'b', () => A.key('Enter')); T.go(23, 2);
      },
      enter() { if ((M.S.years || 1) >= M.YEARS) { A.hasSave = true; return A.swap('SIGN'); } M.S.years = (M.S.years || 1) + 1; morning('HAPPY ANNIVERSARY. YEAR ' + M.S.years + ' STARTS NOW'); },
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

  // What comes first each morning: the weekly review, the end of a year, the new PC, then the desk.
  const weeksLeft = () => M.WEEKS * (M.S.years || 1) - Math.floor(M.S.day / 7);
  function morning(text) { A.st = []; if (M.S.weekly) return A.swap('WEEK'); if (M.yearDue()) return A.swap('YEAR'); if (M.pcDue()) return A.swap('MOVE'); A.home(); A.say(text); }

  // ---- shared actions ----------------------------------------------------
  function pickMenu(s) {
    const w = (s || '').trim().toUpperCase().split(/\s+/), n = +w[0];
    if (!w[0]) return A.err('TYPE A NUMBER FROM THE MENU', 'cmd');
    if (D.RESORTS[w[0]]) return M.S.resorts[w[0]] ? change(w[0]) : A.err(w[0] + ' IS NOT UNDER CONTRACT. SEE MENU 12', 'cmd');
    if (/^[UB]\d*$/.test(w[0])) { A.go('CHART'); return SCR.CHART.enter({ cmd: s }, A.c); }
    if (n === 1 && w[1]) { const x = getRes(w[1], 'cmd'); return x && open(x.id); }
    if (n === 13 && w[1]) { const o = M.owner(R(), w[1]); return o ? A.go('OWNER', { id: o.id }) : A.err('ACCOUNT ' + w[1] + ' NOT FOUND AT ' + R().code, 'cmd'); }
    if (/^\d{5}$/.test(w[0])) { const x = getRes(w[0], 'cmd'); return x && open(x.id); }
    const m = MENU.find(x => x[0] === n); if (!m) return A.err('PICK A NUMBER FROM 1 TO 17', 'cmd');
    const c = { ...(m[3] || {}) }, d = w[1] && parse(w[1]);
    if (d != null && d !== undefined && w[1]) { if (n === 4 || n === 5) c.from = d; if (n === 8) c.day = d; }
    A.go(m[2], c);
  }
  function at(c) { const k = Math.floor((T.c - 9) / 5), l = c.cells && T.c >= 9 && c.cells[T.r + ':' + k]; return l && l[l.length - 1]; }
  // The reservation's bottom menu. "7 201" blocks room 201 in one go.
  function resMenu(c, s) {
    const w = String(s).toUpperCase().split(/\s+/), x = M.res(R(), c.id), part = { 1: 'top', 2: 'name', 3: 'pay', 4: 'note' }[w[0]], key = { 8: 'F8', 10: 'F10' }[w[0]];
    if (w[0] === '7' || w[0] === '5') { if (openRoom(c) && w[1]) roomIt(c, +w[1] || 0); return; }
    if (part) { if (x.st !== 'RES' && !(x.st === 'INH' && (part === 'name' || part === 'note'))) return A.err('RESERVATION IS ' + M.status(x)); c.part = part; return; }
    if (w[0] === '9') { const e = M.checkOut(R(), x); return e ? A.err(e, 'sel') : A.say(x.last + ' IS CHECKED OUT. HOUSEKEEPING HAS ' + x.rooms[x.n - 1]); }
    if (!key) return A.err('PICK A NUMBER FROM THE MENU', 'sel');
    SCR.RES.keys(c)[key][1](); if (c.arm) { A.msg[0] = A.msg[0].replace(/PRESS F10 AGAIN/, 'TYPE 10 AGAIN').replace(/F8 TO/, 'TYPE 8 AGAIN TO'); A.keep = null; }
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
  function resRow(x, r, id) { T.field(id, r, 3, 1); row(r, [[7, x.id, 'y', () => A.run(() => open(x.id))], [14, x.rooms[0] || '-', 'w'], [20, cut(M.who(x), 22)], [44, x.type === 'RNT' ? 'RENTAL' : D.REFER[x.type], hue[x.type]], [51, x.n], [55, x.code === 'EV' && x.st === 'RES' ? 'NO GUEST' : M.status(x), M.status(x) === 'HERE' ? 'yR' : 'g']]); flagAt(r, 67, x); }
  function resOpts(v, c, get = x => x) {
    const o = opts(v, c); if (!o.length) return A.back(); let n = 0; const r = R();
    for (const [k, y, f] of o) {
      const x = get(y);
      if (k === 'C') { const e = M.checkIn(r, x); if (e) { if (n) for (const q in v) if (/^o\d/.test(q)) v[q] = ''; const note = e.includes('F8') ? x.id + ' CHANGES ROOMS MID-STAY. FIX IT, OR 5 THEN F8' : e; return A.err((n ? n + ' IN. ' : '') + note, f); } n++; v[f] = ''; A.say(x.last + ' IS IN ' + x.rooms[0] + '. ENJOY THE STAY'); }
      else if (k === 'U') { const e = M.unblock(r, x); if (e) return A.err(e, f); A.say(x.id + ' ' + x.last + ' UNBLOCKED'); }
      else if (k === '5') return open(x.id); else if (k === '2') return x.st === 'RES' ? open(x.id, { part: 'top' }) : A.err('RESERVATION IS ' + M.status(x), f);
      else if (k === 'B') { open(x.id, { quick: true }); return openRoom(A.c); } else if (k === '4') return A.go('CHART', { from: Math.max(M.S.day, x.arr - 2) });
      else return A.err('THAT OPTION IS NOT ON THE LIST', f);
    }
    if (n > 1) A.say(n + ' GUESTS CHECKED IN');
  }
  function pickAvail(c, u, k, f) {
    if (c.owner) {
      const o = M.owner(R(), c.owner); if (k !== '1' && k !== '2') return A.err('USE 1 FOR THEIR WEEK OR 2 FOR BONUS TIME', f);
      if (k === '1' && !c.own) return A.err('THAT WEEK IS ALREADY USED. 2 IS BONUS TIME', f); if (k === '1' && c.n2 !== 7) return A.err('AN OWNER WEEK IS 7 NIGHTS. 2 IS BONUS TIME', f);
      const no = k === '1' && M.cantUse(R(), o.weeks[c.wk], c.from); if (no) return A.err(no, f);
      const pre = { refer: 'OWNER', code: k === '1' ? 'RT' : 'BT', arr: fmt(c.from), n: c.n2, utype: c.type, conf: o.id, unit: u.u }; for (const q of ['last', 'first', 'addr', 'city', 'phone', 'email']) pre[q] = o[q];
      return A.go('BOOK', { type: 'OWN', owner: o.id, wk: c.wk, pre });
    }
    if (k !== '1') return A.err('USE 1 TO BOOK', f);
    A.go('BOOK', { type: 'RNT', pre: { refer: 'RENT', code: 'RR', arr: fmt(c.from), n: c.n2, utype: u.type, unit: u.u } });
  }
  function inbound(c, x) { A.go('ENTRY', { id: x.id, pre: { co: x.type === 'OWN' ? '' : D.REFER[x.type], ...(c.mem || {}) } }); }
  const staffHead = (r, mine) => row(r, [[2, 'Opt', 'w'], [7, 'Init', 'w'], [12, 'Name', 'w'], [33, mine ? 'Job' : '', 'w'], [41, mine ? 'At' : '', 'w'], [46, 'Lvl', 'w'], [51, 'Right', 'w'], [58, 'Speed', 'w'], [65, 'Wage', 'w'], [72, mine ? 'Days' : '', 'w']]);
  function staffRow(x, r, mine) { row(r, [[7, x.init, 'y'], [12, cut(x.last + ', ' + x.first, 20)], [47, x.skill, 'w'], [51, Math.round(x.care * 100) + '%', x.care < .65 ? 'r' : x.care > .85 ? 'g' : 'w'], [58, x.speed + ' MIN'], [65, '$' + x.wage]]); if (mine) { row(r, [[33, x.role || 'OFF', x.role ? 'w' : 'b'], [41, x.code], [73, x.days]]); if (x.t) T.put(r, 77, 'BUSY', 'yR'); } }
  function ownerLine(c) { const o = M.owner(R(), c.id); row(4, [[2, 'Acct', 't'], [7, o.id, 'y'], [14, M.who(o), 'w'], [44, o.city]]); return o; }

  // A tap on the chart names the stay without a trip to the host.
  T.onTap = () => { if (A.scr !== 'CHART') return; const id = at(A.c); if (!id) return; const x = M.res(R(), id); T.put(22, 2, `${x.id} ${M.who(x)}  ${x.type}  ${x.utype}  ${fmt(x.arr)}  ${x.n} NIGHTS`.padEnd(78), 'w'); T.paint(); };
  A.SCR = SCR; G.APP = A;
})(globalThis);
