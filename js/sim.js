// The resort itself: units, reservations, owners, tickets, money and the night audit.
// No drawing in here, so test/sim.test.js can run it without a browser.
(function (G) {
  const D = G.DATA;
  const EPOCH = Date.UTC(2001, 5, 1); // day 0 is Friday, June 1, 2001
  const OPEN = 480, CLOSE = 1020, TRIP = 3; // 8 AM, 5 PM, minutes per Enter
  let S = null;

  // ---- dates -------------------------------------------------------------
  const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const dt = d => new Date(EPOCH + d * 864e5);
  const p2 = n => String(n).padStart(2, '0');
  const fmt = d => { const x = dt(d); return p2(x.getUTCMonth() + 1) + '/' + p2(x.getUTCDate()) + '/' + p2(x.getUTCFullYear() % 100); };
  const dow = d => DOW[dt(d).getUTCDay()];
  const say = d => dt(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  function parse(s) {
    const n = String(s).replace(/\D/g, '');
    if (n.length !== 6) return null;
    const m = +n.slice(0, 2), d = +n.slice(2, 4), y = +n.slice(4) + (+n.slice(4) > 69 ? 1900 : 2000);
    const t = new Date(Date.UTC(y, m - 1, d));
    if (t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
    return Math.round((t - EPOCH) / 864e5);
  }
  const clock = m => (Math.floor(m / 60) % 12 || 12) + ':' + p2(m % 60) + (m >= 720 ? ' PM' : ' AM');
  const usd = n => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // ---- random, saved with the game ---------------------------------------
  function rnd() {
    S.seed = (S.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(S.seed ^ (S.seed >>> 15), 1 | S.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = a => a[Math.floor(rnd() * a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const person = () => ({ last: pick(D.LAST), first: pick(D.FIRST) });
  const phone = () => '555-01' + p2(int(0, 99));

  // ---- looking things up -------------------------------------------------
  const R = code => S.resorts[code || S.cur];
  const rank = t => D.TYPES.indexOf(t);
  const unitOf = (r, u) => r.units.find(x => x.u === +u);
  const live = x => x.st === 'RES' || x.st === 'INH';
  const end = x => x.arr + x.n;
  const res = (r, id) => r.res.find(x => x.id === +id) || full(r, r.past.find(x => x.id === +id));
  const owner = (r, id) => r.owners.find(x => x.id === +id);
  const who = x => x.last + ', ' + x.first;

  // Who is in unit u on night d (returns every reservation, so overbooks show).
  const inUnit = (r, u, d, skip) => r.res.filter(x => live(x) && x !== skip && d >= x.arr && d < end(x) && x.rooms[d - x.arr] === u);
  const oooOn = (r, u, d) => unitOf(r, u).ooo.find(o => d >= o.from && d < o.from + o.n);
  const nightOpen = (r, u, d, skip) => !oooOn(r, u, d) && !inUnit(r, u, d, skip).length;
  function openRun(r, u, arr, n, skip) { let c = 0; for (let i = 0; i < n; i++) if (nightOpen(r, u, arr + i, skip)) c++; return c; }
  const isFree = (r, u, arr, n, skip) => openRun(r, u, arr, n, skip) === n;
  const freeUnits = (r, type, arr, n, skip, up) => r.units.filter(x => (up ? rank(x.type) >= rank(type) : x.type === type) && isFree(r, x.u, arr, n, skip));

  const noRoom = x => x.rooms.some(u => !u);
  const split = x => new Set(x.rooms.filter(Boolean)).size > 1;
  const clash = (r, x) => x.rooms.some((u, i) => u && inUnit(r, u, x.arr + i, x).length);
  const shut = (r, x) => x.rooms.some((u, i) => u && oooOn(r, u, x.arr + i));
  const whole = (r, x) => live(x) && !noRoom(x) && !split(x) && !clash(r, x) && !shut(r, x);
  const flag = (r, x) => !live(x) ? '' : clash(r, x) ? 'OVERBOOK' : shut(r, x) ? 'UNIT SHUT' : noRoom(x) ? 'NO ROOM' : split(x) ? 'SPLIT' : '';
  const here = x => x.st === 'RES' && x.here;
  const status = x => here(x) ? 'HERE' : { RES: 'RESERVED', INH: 'IN HOUSE', OUT: 'CHECKED OUT', CXL: 'CANCELLED', NS: 'NO SHOW', UNF: 'NOT FILLED' }[x.st];
  function segs(x) {
    const out = [];
    x.rooms.forEach((u, i) => { const l = out[out.length - 1]; if (l && l.u === u) l.n++; else out.push({ u, from: x.arr + i, n: 1 }); });
    return out;
  }
  function exceptions(r) {
    return r.res.filter(x => live(x) && end(x) > S.day && flag(r, x)).sort((a, b) => a.arr - b.arr)
      .map(x => ({ x, kind: flag(r, x) }));
  }

  // ---- making a resort ---------------------------------------------------
  const conf = co => co[0] + int(100000, 999999);
  const street = () => int(12, 989) + ' ' + pick(D.STREET) + pick([' ST', ' AVE', ' DR', ' LN']);
  const mail = p => p.first[0] + p.last + '@EXAMPLE.NET';
  const newCard = () => ({ ct: pick(['VI', 'VI', 'MC', 'AX', 'DS']), c4: String(int(1000, 9999)), cx: p2(int(1, 12)) + p2(int(2, 4)) });
  const guest = () => { const p = person(); return { ...p, phone: phone(), addr: street(), city: pick(D.CITY), email: rnd() < .4 ? mail(p) : '' }; };
  // Reservations somebody else typed in. Rentals come with a card and the deposit already taken.
  function typed(r, f) {
    const x = addRes(r, { ...guest(), conf: f.type === 'RNT' || f.type === 'OWN' ? '' : conf(f.type), confirm: pick(['0', '1', '1', '2']), ...f });
    if (x.confirm === '2' && !x.email) x.confirm = '1';
    if (x.type === 'RNT') { x.code = x.n >= 7 ? 'R2' : pick(['RR', 'RR', 'RR', 'R1']); x.rate = rateFor(r, x.code, x.utype); x.card = newCard(); x.paid = depositDue(r, x); }
    return x;
  }
  const cents = n => Math.round(n * 100) / 100;
  const rateFor = (r, code, type) => cents(r.rates[type] * D.CODES[code].f);
  const total = x => cents(x.rate * x.n), owed = x => cents(total(x) - x.paid);
  const depositDue = (r, x) => cents(Math.min(total(x), x.rate * D.RESORTS[r.code].dep));
  const lastCancel = (r, x) => x.arr - Math.ceil(D.RESORTS[r.code].hours / 24);
  const ownerNote = (o, text, by, where) => o.notes.push(fmt(S.day) + ' ' + (by || 'SYS') + ' ' + (where || '').padEnd(4) + text);
  // Every interval has a room and a week on file, floating ones too. Odd and even owners get every other year and pay half every year.
  const inSpan = (w, spans) => spans.some(([a, b]) => a <= b ? w >= a && w <= b : w >= a || w <= b);
  const seasonOf = (code, w) => inSpan(w, D.RESORTS[code].red) ? 'RED' : inSpan(w, D.RESORTS[code].white) ? 'WHITE' : 'BLUE';
  const SEASON = { BLUE: 0, WHITE: 1, RED: 2 };
  function newWeek(r, type, unit, wkno) {
    const u = unit || (pick(r.units.filter(q => q.type === type)) || pick(r.units)).u, want = pick(['RED', 'RED', 'RED', 'WHITE', 'BLUE']); let wk = wkno;
    if (!wk) for (let i = 0; i < 80; i++) { wk = int(1, 52); if (seasonOf(r.code, wk) === want) break; }
    return { no: u + '-' + p2(wk), unit: u, wk, kind: unit ? 'FIXED' : 'FLOAT', type, season: seasonOf(r.code, wk), use: unit ? 'ANNUAL' : pick(['ANNUAL', 'ANNUAL', 'ANNUAL', 'ODD', 'EVEN']), st: 'OPEN', agree: false, escrow: 0 };
  }
  const year = d => dt(d).getUTCFullYear();
  const cantUse = (r, w, arr) => w.use === 'ODD' && year(arr) % 2 === 0 ? 'ODD YEAR OWNER. NO WEEK IN ' + year(arr) : w.use === 'EVEN' && year(arr) % 2 ? 'EVEN YEAR OWNER. NO WEEK IN ' + year(arr)
    : w.kind === 'FIXED' && calWeek(arr) !== w.wk ? 'FIXED WEEK ' + w.wk + ' ONLY. ' + fmt(arr) + ' IS WEEK ' + calWeek(arr) : w.kind === 'FLOAT' && SEASON[seasonOf(r.code, calWeek(arr))] > SEASON[w.season] ? w.season + ' SEASON OWNER. ' + fmt(arr) + ' IS ' + seasonOf(r.code, calWeek(arr)) : '';
  const assess = o => { const n = pick([385, 412, 468, 525, 560, 612, 645.5, 718.25]); return o.weeks[0] && o.weeks[0].use !== 'ANNUAL' ? cents(n / 2) : n; };
  const coming = x => x.st === 'RES' && x.code !== 'EV'; // an EV week has no guest yet
  // A deed transfer opens a new account. The old one stays on file with its history.
  function transfer(r, o, w, f) {
    const n = { ...f, id: S.nextAcct++, bal: 0, notes: [], weeks: [w], since: year(S.day) }; r.owners.push(n);
    o.weeks = o.weeks.filter(q => q !== w); (o.sold = o.sold || []).push({ no: w.no, to: n.id, on: S.day }); if (!o.weeks.length) o.former = true;
    ownerNote(o, 'DEED RECORDED. ' + w.no + ' SOLD TO ACCT ' + n.id); ownerNote(n, 'DEED RECORDED. ' + w.no + ' FROM ACCT ' + o.id);
    return n;
  }
  function newOwner(r, type, unit, wkno) {
    const o = Object.assign(person(), { id: S.nextAcct++, addr: street(), city: pick(D.CITY), phone: phone(), bal: 0, email: '', notes: [], weeks: [] });
    if (rnd() < .5) o.email = mail(o);
    o.weeks.push(newWeek(r, type, unit, wkno));
    if (rnd() < .18) o.weeks.push(newWeek(r, type, 0));
    if (rnd() < .3) o.bal = assess(o);
    r.owners.push(o); bygone(r, o);
    return o;
  }
  // Stays from before the game began, so every owner has a history to look through.
  function bygone(r, o) {
    // The company opened in 1983. One owner in four goes back ten years or more.
    const years = rnd() < .27 ? int(10, 17) : int(1, 7), t = o.weeks[0].type, us = r.units.filter(q => q.type === t), log = []; o.since = 2001 - years;
    const by = age => age > 4500 && rnd() < .6 ? [pick(D.STAFF.old), r.code] : rnd() < .5 ? [pick(D.STAFF.cc), 'CC'] : [pick(D.STAFF.desk), r.code];
    for (let y = 1; y <= years; y++) {
      if (rnd() < .22) continue;
      let arr = S.day - y * 364 + int(-60, 60); while (![5, 6, 0].includes(dt(arr).getUTCDay())) arr++; if (arr > S.day - 20) continue;
      const code = pick(['RT', 'RT', 'RT', 'RT', 'BT', 'RV']), n = code === 'BT' ? int(2, 4) : 7;
      let id = 9990 + Math.round((arr - S.day) * 1.35); while (r.past.some(x => x.id === id)) id--;
      const x = { id, st: rnd() < .1 ? 'CXL' : 'OUT', code, by: by(S.day - arr)[0], owner: o.id, arr, n, utype: t, u: (pick(us) || pick(r.units)).u };
      if (code === 'BT') x.rate = Math.round(D.MARKET[t] * (.45 - y * .015)); if (code === 'RV') x.g = [pick(D.LAST), pick(D.FIRST)]; if (rnd() < .3) x.note = pick(['LATE ARRIVAL', 'ASKED FOR GROUND FLOOR', 'LEFT A SWIMSUIT', 'CALLED ABOUT CRIB', 'EXTRA TOWELS']);
      r.past.push(x);
      if (rnd() < .45) log.push([arr - int(10, 90), code === 'BT' ? 'BOOKED BONUS TIME, RES ' + id : 'CONFIRMED WEEK, RES ' + id]);
    }
    for (let k = Math.round(years * (.5 + rnd())); k > 0; k--) log.push([S.day - int(8, years * 364), pick(D.OLDNOTES)]);
    o.notes = [...log.sort((a, b) => a[0] - b[0]).map(([d, text]) => { const [i, w] = by(S.day - d); return fmt(d) + ' ' + i + ' ' + w.padEnd(4) + text; }), ...o.notes];
  }
  // Old stays are stored small; this fills in the rest when one is opened.
  function full(r, x) {
    if (!x || x.rooms) return x;
    const o = (x.owner && owner(r, x.owner)) || { last: '', first: '', addr: '', city: '', phone: '' }, rate = x.rate || 0, own = !x.g;
    return { here: false, type: 'OWN', conf: '', last: x.g ? x.g[0] : o.last, first: x.g ? x.g[1] : o.first, addr: own ? o.addr : '', city: own ? o.city : '', phone: own ? o.phone : '', email: '', card: rate ? { ct: 'VI', c4: String(1000 + (x.id * 37) % 9000), cx: '1202' } : {}, confirm: '1', note: '', ...x, rate, paid: x.st === 'OUT' ? cents(rate * x.n) : 0, rooms: Array(x.n).fill(x.u) };
  }
  function small(r, x) { // finished stays keep only what somebody might look up later
    const o = x.owner && owner(r, x.owner), s = { id: x.id, st: x.st, code: x.code, by: x.by, owner: x.owner || 0, arr: x.arr, n: x.n, utype: x.utype, u: x.rooms ? x.rooms[0] : x.u };
    if (x.type !== 'OWN') s.type = x.type; if (!o || x.last !== o.last || x.first !== o.first) s.g = [x.last, x.first];
    for (const k of ['rate', 'note', 'conf']) if (x[k]) s[k] = x[k];
    return s;
  }
  const bookings = (r, id) => [...r.past, ...r.res].filter(x => x.owner === id).sort((a, b) => b.arr - a.arr).map(x => full(r, x));
  function addRes(r, f) {
    const x = Object.assign({ id: S.nextRes++, st: 'RES', here: false, owner: 0, conf: '', by: 'DESK', note: '', phone: '', addr: '', city: '', email: '', rate: 0, paid: 0, card: {}, confirm: '0' }, f);
    if (!x.code) x.code = x.type === 'RNT' ? 'RR' : x.type === 'OWN' ? 'RT' : 'EX';
    if (!x.rooms) x.rooms = Array(x.n).fill(f.unit || 0);
    delete x.unit; r.res.push(x);
    return x;
  }
  function place(r, u, arr, n, kind) {
    const base = { arr, n, utype: u.type, unit: u.u, by: 'SYS' };
    if (kind !== 'RNT') {
      const reuse = r.owners.length > 60 ? .95 : .5, ok = w => w && w.type === u.type && w.st === 'OPEN' && !w.agree && !cantUse(r, w, arr);
      let o = r.owners.find(o => !o.former && ok(o.weeks[0]) && !(o.keep && rnd() < .6) && rnd() < reuse);
      if (!o) { o = newOwner(r, u.type, rnd() < .45 ? u.u : 0, calWeek(arr)); if (cantUse(r, o.weeks[0], arr)) { o.weeks[0].wk = calWeek(arr); o.weeks[0].no = o.weeks[0].unit + '-' + p2(calWeek(arr)); o.weeks[0].season = seasonOf(r.code, calWeek(arr)); o.weeks[0].use = 'ANNUAL'; } }
      if (kind !== 'OWN') { // an exchanged week: the owner stays on it, and the guest comes later
        const waiting = arr > S.day + 5 && rnd() < .75, g = waiting ? { last: o.last, first: o.first, phone: '', addr: '', city: '', email: '' } : guest();
        const x = addRes(r, { ...base, ...g, type: kind, code: waiting ? 'EV' : 'EX', conf: waiting ? '' : conf(kind), owner: o.id, confirm: waiting ? '0' : '1' });
        o.weeks[0].st = 'BOOKED'; o.weeks[0].res = x.id; return x;
      }
      const x = addRes(r, { ...base, type: 'OWN', last: o.last, first: o.first, owner: o.id, phone: o.phone, addr: o.addr, city: o.city, email: o.email, confirm: '1' });
      o.weeks[0].st = 'BOOKED'; o.weeks[0].res = x.id;
      return x;
    }
    return typed(r, { ...base, type: kind });
  }
  function extend(r, to) {
    for (const u of r.units) {
      while (u.gen < to) {
        const at = u.gen, wk = [5, 6, 0], far = at > 9 ? .5 : 1; // later weeks are left for you to fill
        if (rnd() < .5 * far) {
          let a = at; while (!wk.includes(dt(a).getUTCDay())) a++;
          if (a - at >= 3 && rnd() < .3 && isFree(r, u.u, at, a - at)) place(r, u, at, int(2, a - at), 'RNT');
          const n = rnd() < .08 ? 14 : 7;
          if (isFree(r, u.u, a, n)) place(r, u, a, n, pick(['OWN', 'OWN', 'OWN', 'RCI', 'RCI', 'II', 'RNT']));
          u.gen = a + n;
        } else if (rnd() < .45 * far) {
          const n = int(2, 5), a = at + int(0, 2);
          if (isFree(r, u.u, a, n)) place(r, u, a, n, 'RNT');
          u.gen = a + n;
        } else u.gen = at + int(2, 6);
      }
    }
  }
  function makeResort(code) {
    const d = D.RESORTS[code], r = { code, name: d.name, units: [], res: [], past: [], owners: [], rates: { ...D.MARKET }, hk: 1, work: 0, log: [] };
    r.units = d.units.split(' ').map((s, i) => { const m = s.match(/^(\d+):?(ST|1B|2B)$/); return { u: +m[1], type: m[2], view: d.views[i % d.views.length], st: 'CLEAN', first: false, ooo: [], gen: S.day - int(2, 6) }; });
    S.resorts[code] = r;
    extend(r, S.day + 32);
    for (let i = 0; i < 12; i++) newOwner(r, pick(D.TYPES.filter(t => r.units.some(u => u.type === t))), 0).keep = true;
    for (let i = 0; i < 6; i++) { // people who sold, and whose records are still here
      const t = pick(r.units).type, o = newOwner(r, t, 0), w = o.weeks[0], ago = int(90, 1400), p = person(); o.bal = 0; o.weeks = [];
      const n = { ...p, id: S.nextAcct++, addr: street(), city: pick(D.CITY), phone: phone(), email: '', bal: 0, notes: [], weeks: [w], since: year(S.day - ago), keep: true };
      r.owners.push(n); o.former = true; o.sold = [{ no: w.no, to: n.id, on: S.day - ago }]; r.past = r.past.filter(x => x.owner !== o.id || x.arr < S.day - ago); o.notes = o.notes.filter(q => parse(q.slice(0, 8)) < S.day - ago);
      o.notes.push(fmt(S.day - ago) + ' KMS ' + code.padEnd(4) + 'DEED RECORDED. ' + w.no + ' SOLD TO ACCT ' + n.id); n.notes.push(fmt(S.day - ago) + ' KMS ' + code.padEnd(4) + 'DEED RECORDED. ' + w.no + ' FROM ACCT ' + o.id);
    }
    for (const x of r.res) if (x.st === 'RES' && x.code === 'EV' && x.arr <= S.day + 1) { Object.assign(x, guest(), { code: 'EX', conf: conf(x.type) }); }
    for (const x of r.res) if (x.arr < S.day) { x.st = end(x) < S.day ? 'OUT' : 'INH'; }
    r.res = r.res.filter(x => x.st !== 'OUT');
    for (const x of r.res) if (x.st === 'INH') unitOf(r, x.rooms[0]).st = 'OCCUPIED';
    return r;
  }

  // ---- things the desk can do. Each returns '' or a reason it can't -------
  function block(r, x, u, from, n) {
    const unit = unitOf(r, u);
    if (!unit) return 'UNIT ' + u + ' IS NOT ON FILE';
    if (x.st === 'INH') return 'GUEST IS ALREADY IN HOUSE';
    if (!live(x)) return 'RESERVATION IS ' + status(x);
    if (rank(unit.type) < rank(x.utype)) return 'UNIT ' + u + ' IS SMALLER THAN THE ' + x.utype + ' BOOKED';
    const a = from == null ? x.arr : from, k = n || x.n;
    for (let d = a; d < a + k; d++) {
      const o = inUnit(r, unit.u, d, x)[0];
      if (o) return 'UNIT ' + u + ' TAKEN ' + fmt(d) + ' BY ' + o.id + ' ' + o.last;
      if (oooOn(r, unit.u, d)) return 'UNIT ' + u + ' IS OUT OF ORDER ' + fmt(d);
    }
    for (let d = a; d < a + k; d++) x.rooms[d - x.arr] = unit.u;
    return '';
  }
  function unblock(r, x) {
    if (x.st === 'INH') return 'GUEST IS ALREADY IN HOUSE';
    if (!live(x)) return 'RESERVATION IS ' + status(x);
    x.rooms = Array(x.n).fill(0);
    return '';
  }
  // Some resorts give out their own rooms. You book the type and they take it from there.
  function autoRoom(r, x) { const u = freeUnits(r, x.utype, x.arr, x.n, x, true).sort((a, b) => rank(a.type) - rank(b.type))[0]; return u ? block(r, x, u.u) : 'NOTHING IS OPEN ALL ' + x.n + ' NIGHTS'; }
  function change(r, x, f) {
    if (x.st !== 'RES') return 'RESERVATION IS ' + status(x);
    if (f.arr < S.day) return 'ARRIVAL DATE IS IN THE PAST';
    const moved = f.arr !== x.arr || f.n !== x.n || f.utype !== x.utype;
    for (const k of ['type', 'code', 'rate', 'conf', 'owner']) if (f[k] != null) x[k] = f[k];
    if (!moved) return '';
    const old = split(x) ? 0 : x.rooms[0];
    Object.assign(x, { arr: f.arr, n: f.n, utype: f.utype, rooms: Array(f.n).fill(0) });
    if (x.arr !== S.day) x.here = false;
    if (old) block(r, x, old);
    if (!D.RESORTS[r.code].blocks && noRoom(x)) autoRoom(r, x);
    return '';
  }
  function cancel(r, x) {
    if (x.st !== 'RES') return 'RESERVATION IS ' + status(x);
    x.st = 'CXL'; x.here = false;
    x.late = S.day > lastCancel(r, x); if (x.paid && !x.late) { earn('rent', -x.paid); x.paid = 0; } // in time: the deposit goes back
    const o = x.owner && owner(r, x.owner), w = o && o.weeks.find(w => w.res === x.id);
    if (w) { w.st = 'OPEN'; w.res = 0; }
    return '';
  }
  function checkIn(r, x, force) {
    if (x.st !== 'RES') return 'RESERVATION IS ' + status(x);
    if (!x.here) return x.arr === S.day ? x.last + ' HAS NOT ARRIVED YET' : 'ARRIVAL DATE IS ' + fmt(x.arr);
    const f = flag(r, x), u = x.rooms[0];
    if (f === 'OVERBOOK' || f === 'UNIT SHUT' || !u) return x.id + ' ' + (f || 'NO ROOM') + '. BLOCK AN OPEN UNIT FIRST';
    if (unitOf(r, u).st !== 'CLEAN') return 'UNIT ' + u + ' IS ' + unitOf(r, u).st + '. SEE MENU 11';
    if (x.code === 'EV') return 'NO GUEST ON FILE. THIS WEEK IS STILL WAITING TO BE FILLED';
    const o = x.owner && (x.code === 'RT' || x.code === 'BT') && owner(r, x.owner);
    if (o && o.bal > 0) return 'ACCT ' + o.id + ' OWES ' + usd(o.bal) + '. POST IT IN MENU 13';
    if (f && !force) return x.id + ' CHANGES ROOMS MID-STAY. F8 TO CHECK IN ANYWAY';
    x.st = 'INH'; x.here = false; unitOf(r, u).st = 'OCCUPIED';
    if (f) { rate(-1.5); S.today.splits++; }
    if (x.rate) { earn('rent', owed(x)); x.paid = total(x); }
    if (x.code === 'EX') earn('fees', 45);
    if (o) ownerNote(o, 'CHECKED IN UNIT ' + u + ' RES ' + x.id);
    S.today.ins++;
    return '';
  }
  function checkOut(r, x) {
    if (x.st !== 'INH') return 'RESERVATION IS ' + status(x);
    if (end(x) > S.day) return x.last + ' IS BOOKED THROUGH ' + fmt(end(x));
    x.st = 'OUT'; const u = unitOf(r, x.rooms[x.n - 1]); u.st = 'DIRTY'; S.today.outs++;
    return '';
  }
  function book(r, f) {
    if (f.arr < S.day) return { err: 'ARRIVAL DATE IS IN THE PAST' };
    const x = { ...f, st: 'RES', rooms: Array(f.n).fill(0) }, u = f.unit; delete x.unit;
    if (u) { const e = block(r, x, u); if (e) return { err: e }; } else if (!D.RESORTS[r.code].blocks) { const e = autoRoom(r, x); if (e) return { err: e }; }
    const y = addRes(r, { ...x, mine: true }); if (f.rate == null) y.rate = rateFor(r, y.code, y.utype);
    const due = depositDue(r, y); if (due && y.card.c4) { y.paid = due; earn('rent', due); }
    return { x: y };
  }
  function pay(r, o, amt, how) {
    if (!(amt > 0)) return 'ENTER AN AMOUNT';
    if (amt > o.bal + .001) return 'AMOUNT IS MORE THAN THE BALANCE OF ' + usd(o.bal);
    o.bal = Math.round((o.bal - amt) * 100) / 100;
    ownerNote(o, 'PAYMENT ' + usd(amt) + ' ' + how);
    earn('maint', amt);
    return '';
  }
  function addOoo(r, u, from, n, why) {
    const unit = unitOf(r, u);
    if (!unit) return 'UNIT ' + u + ' IS NOT ON FILE';
    if (from < S.day) return 'FIRST NIGHT IS IN THE PAST';
    for (let d = from; d < from + n; d++) { const o = inUnit(r, unit.u, d)[0]; if (o) return o.id + ' ' + o.last + ' IS BLOCKED THERE ' + fmt(d) + '. MOVE THEM FIRST'; }
    unit.ooo.push({ from, n, why });
    return '';
  }
  // The office moves from the terminal to a PC after the first week, or sooner if you pay for it.
  const PCDAY = 7, pcDue = () => S.pc !== true && (S.day >= PCDAY || S.own.includes('PC'));
  function moveToPc() { S.pc = true; if (!S.own.includes('PC')) S.own.push('PC'); }
  function buy(id) {
    const u = D.UPGRADES.find(x => x.id === id);
    if (S.own.includes(id)) return 'ALREADY DONE';
    if (S.cash < u.cost) return 'COSTS ' + usd(u.cost) + '. CASH ON HAND IS ' + usd(S.cash);
    S.cash -= u.cost; S.own.push(id); S.today.spent += u.cost;
    if (id === 'BEDS') rate(4);
    if (id === 'POOL') rate(5);
    if (id === 'BLDG') { const r = S.resorts.PDC; for (const n of [206, 207]) r.units.push({ u: n, type: '1B', view: 'OCEAN', st: 'CLEAN', first: false, ooo: [], gen: S.day + 3 }); r.units.sort((a, b) => a.u - b.u); extend(r, S.day + 32); }
    if (D.RESORTS[id]) makeResort(id);
    return '';
  }
  function earn(k, n) { S.cash += n; S.today[k] += n; }
  function rate(n) { if (n > 0) n *= Math.min(1, (101 - S.rating) / 24); S.rating = Math.max(5, Math.min(100, Math.round((S.rating + n) * 10) / 10)); }

  // Renters compare your rate with what the place is worth to them.
  function worth(type) {
    const m = dt(S.day).getUTCMonth(), season = m >= 5 && m <= 7 ? 1.15 : m === 11 || m <= 2 ? .95 : 1;
    const q = 1 + (S.own.includes('DSL') ? .08 : 0) + (S.own.includes('POOL') ? .1 : 0);
    return Math.round(D.MARKET[type] * season * q * (.7 + S.rating / 230));
  }
  function demand(r) { // 1 is normal; 2 is the phone ringing off the hook
    const a = D.TYPES.filter(t => r.units.some(u => u.type === t)).map(t => Math.pow(worth(t) / Math.max(20, r.rates[t]), 2));
    return Math.max(.15, Math.min(2, a.reduce((s, x) => s + x, 0) / a.length));
  }

  // ---- mistakes made overnight -------------------------------------------
  const busyTicket = id => S.tickets.some(t => (t.res || []).includes(id));
  function makeSplit(r) {
    const c = [];
    for (const a of r.units) for (const b of r.units) if (a.u < b.u && a.type === b.type && !a.ooo.length && !b.ooo.length) {
      const all = r.res.filter(x => live(x) && end(x) > S.day && x.rooms.some(u => u === a.u || u === b.u));
      if (all.some(x => flag(r, x) && end(x) > S.day)) continue;
      for (let k = S.day + 2; k < S.day + 12; k++) {
        const span = all.filter(x => x.arr < k && end(x) > k);
        if (!span.length || span.some(x => x.st !== 'RES' || x.arr <= S.day || x.utype !== a.type || busyTicket(x.id))) continue;
        let z = k + 1; while (all.some(x => x.arr < z && end(x) > z)) z++;
        if (z - k > 20) continue;
        const touched = all.filter(x => x.arr >= k && x.arr < z);
        if (touched.some(x => x.utype !== a.type || busyTicket(x.id))) continue;
        c.push({ a: a.u, b: b.u, k, z, all, span, hard: touched.length });
      }
    }
    if (!c.length) return null;
    c.sort((p, q) => p.hard - q.hard);
    const m = c[int(0, Math.min(c.length - 1, S.day < 2 ? 3 : c.length - 1))];
    for (const x of m.all) x.rooms = x.rooms.map((u, i) => { const d = x.arr + i; return d < m.k || d >= m.z ? u : u === m.a ? m.b : u === m.b ? m.a : u; });
    return m.span;
  }
  function makeOverbook(r) {
    for (const a of shuffle(r.res.filter(x => x.st === 'RES' && x.arr > S.day + 1 && x.arr < S.day + 12 && whole(r, x) && !busyTicket(x.id)))) {
      const arr = a.arr + int(0, Math.max(0, a.n - 2)), n = int(2, 5);
      let k = 0; while (k < n && arr + k < end(a)) k++;
      if (k < 2 || !freeUnits(r, a.utype, arr, k, null, true).length) continue;
      const kind = pick(['RNT', 'RCI', 'II']);
      const b = typed(r, { arr, n: k, utype: a.utype, unit: a.rooms[0], type: kind, by: 'DAL' });
      return [a, b];
    }
    return null;
  }
  function openStay(r, lo, hi, nights, up) { // a stay that can really be booked
    for (let i = 0; i < 60; i++) {
      const type = pick(r.units).type, n = pick(nights), arr = S.day + int(lo, hi);
      if (freeUnits(r, type, arr, n, null, up).length) return { utype: type, n, arr };
    }
    return null;
  }
  function makeNoRoom(r) {
    const s = openStay(r, 1, 8, [2, 3, 4, 5, 7]); if (!s) return null;
    const kind = pick(['RNT', 'RNT', 'RCI', 'II']);
    return [typed(r, { ...s, type: kind, by: 'DAL' })];
  }

  // ---- tickets -----------------------------------------------------------
  const nm = x => x.first[0] + x.first.slice(1).toLowerCase() + ' ' + x.last[0] + x.last.slice(1).toLowerCase();
  const spell = x => x.last + ', ' + x.first;
  const own = (r, f) => shuffle(r.owners).find(o => !o.former && !S.tickets.some(t => t.acct === o.id) && f(o));
  const MAKE = {
    RENTAL(r) {
      const s = openStay(r, 1, 24, [2, 3, 3, 4, 5, 7]); if (!s) return null;
      const g = guest(), p = { last: g.last, first: g.first }, t = D.TYPENAME[s.utype], q = S.day ? rnd() : 1, vt = q < .12, code = vt ? 'VT' : s.n >= 7 ? 'R2' : q < .32 ? 'R1' : q < .42 ? 'R3' : q < .46 ? 'R4' : 'RR';
      return { via: 'phone', who: p, d: { ...g, ...newCard() }, want: { ...p, type: vt ? 'OWN' : 'RNT', code, utype: s.utype, n: s.n, lo: s.arr, hi: s.arr }, text: pick([
        `Hi, do you have a ${t} for ${s.n} nights starting ${say(s.arr)}?`,
        `I'd like to rent a ${t}. We'd get in ${say(s.arr)} and stay ${s.n} nights.`,
        `My sister raves about you. A ${t}, ${say(s.arr)}, ${s.n} nights, please.`]) + ({ VT: ' I own at another one of your resorts, so make it vacation time.', R2: ' What is the rate for a whole week?', R1: ' I have AAA.', R3: ' An owner there sent me to you.', R4: ' I work at one of your other resorts, if that helps.' }[code] || '') };
    },
    FLEX(r) {
      const s = openStay(r, 4, 20, [3, 4, 5, 6]); if (!s) return null;
      const g = guest(), p = { last: g.last, first: g.first }, lo = s.arr - int(1, 3), hi = s.arr + int(1, 3);
      return { via: 'phone', who: p, d: { ...g, ...newCard() }, want: { ...p, type: 'RNT', code: 'RR', utype: s.utype, n: s.n, lo: Math.max(S.day + 1, lo), hi }, text: `We're flexible. ${s.n} nights in a ${D.TYPENAME[s.utype]}, arriving any day from ${say(Math.max(S.day + 1, lo))} to ${say(hi)}. Whatever you have.` };
    },
    // The weekly report of weeks that found a guest. Each one matches a reservation waiting as EV.
    INBOUND(r, big) {
      const ev = shuffle(r.res.filter(x => x.st === 'RES' && x.code === 'EV' && x.arr > S.day + 1 && !busyTicket(x.id))); if (!ev.length) return null;
      const co = ev[0].type === 'OWN' ? pick(['RCI', 'II']) : ev[0].type, l = ev.filter(x => x.type === co || x.type === 'OWN').slice(0, big ? 5 : S.day ? int(1, 2) : 2).sort((a, b) => a.arr - b.arr);
      return { via: 'fax', co, who: { last: co, first: '' }, res: l.map(x => x.id), list: l.map(x => { const g = guest(); return { res: x.id, acct: x.owner, arr: x.arr, n: x.n, utype: x.utype, type: co, conf: conf(co), last: g.last, first: g.first, phone: g.phone }; }), text: '' };
    },
    NOROOM(r) { const a = makeNoRoom(r); return a && { via: 'note', who: a[0], res: [a[0].id], text: `I took ${a[0].id} ${spell(a[0])} and I think I forgot to block a room. ${a[0].utype}, gets in ${fmt(a[0].arr)}.` }; },
    SPLIT(r) {
      const a = makeSplit(r); if (!a) return null;
      return { via: 'note', who: a[0], res: a.map(x => x.id), text: a.length > 1 ? `${a[0].id} ${a[0].last} and ${a[1].id} ${a[1].last} both came out disjointed. Can you get each one into a single room for the whole stay?` : `${a[0].id} ${a[0].last} is in two different rooms. Can you fix it so they stay put all ${a[0].n} nights?` };
    },
    OVERBOOK(r) { const a = makeOverbook(r); return a && { via: 'note', who: a[1], res: a.map(x => x.id), text: `Unit ${a[0].rooms[0]} is sold twice. ${a[0].id} ${a[0].last} and ${a[1].id} ${a[1].last}. One of them has to move.` }; },
    WRONGWEEK(r) {
      for (const x of shuffle(r.res.filter(x => x.st === 'RES' && x.type !== 'RNT' && x.code !== 'EV' && x.n === 7 && x.arr > S.day + 1 && whole(r, x) && !busyTicket(x.id)))) {
        for (const w of shuffle([x.arr - 7, x.arr + 7])) if (w > S.day && freeUnits(r, x.utype, w, 7, x, true).length) {
          const o = x.code === 'RT' && owner(r, x.owner), k = o && o.weeks.find(q => q.res === x.id);
          if (k && k.kind === 'FLOAT' && cantUse(r, k, w)) continue; if (k && k.kind === 'FIXED') { k.wk = calWeek(w); k.no = k.unit + '-' + p2(k.wk); k.season = seasonOf(r.code, k.wk); }
          return { via: 'phone', who: x, res: [x.id], arr: w, text: pick([`My confirmation ${x.id} says ${say(x.arr)}. That's the wrong week! We always come ${say(w)}.`, `Whoever booked ${x.id} put us in the wrong week. It should start ${say(w)}, not ${say(x.arr)}.`]) };
        }
      }
      return null;
    },
    PAYMENT(r) { const o = own(r, o => o.bal > 0); return o && { via: 'phone', who: o, acct: o.id, amt: o.bal, text: pick([`I got a late notice on my maintenance fee. Account ${o.id}. Can I pay the whole ${usd(o.bal)} by card?`, `Putting a check in the mail bothers my wife. Take ${usd(o.bal)} on the Visa? Account ${o.id}.`]) }; },
    ADDRESS(r) { const o = own(r, () => 1); const a = int(100, 989) + ' ' + pick(D.STREET) + ' ' + pick(['ST', 'AVE', 'CT', 'WAY']), c = pick(D.CITY.filter(c => c !== o.city)); return { via: 'phone', who: o, acct: o.id, addr: a, city: c, text: `We finally moved! Account ${o.id}. New address is ${a}, ${c}.` }; },
    OWNERBOOK(r) {
      const can = w => w.kind === 'FLOAT' && w.st === 'OPEN' && !w.agree;
      if (S.day > 2 && rnd() < .3) { // they ask for something their deed doesn't allow
        const o = own(r, o => o.weeks.length === 1 && can(o.weeks[0]) && [7, 14, 21].some(k => cantUse(r, o.weeks[0], S.day + k)));
        if (o) for (let i = 0; i < 40; i++) { const a = S.day + int(4, 24), why = cantUse(r, o.weeks[0], a); if (why && [5, 6, 0].includes(dt(a).getUTCDay())) return { via: 'phone', who: o, acct: o.id, arr: a, no: /YEAR/.test(why) ? `They own every other year, and ${year(a)} isn't theirs.` : `They own ${o.weeks[0].season.toLowerCase()} season, and that week isn't.`, text: `I want to use my floating week. ${say(a)}, if it's open. Account ${o.id}.` }; }
      }
      const o = own(r, o => o.weeks.some(w => can(w) && [5, 12, 19].some(k => !cantUse(r, w, S.day + k)))); if (!o) return null;
      const w = o.weeks.find(w => can(w) && [5, 12, 19].some(k => !cantUse(r, w, S.day + k)));
      for (let i = 0; i < 60; i++) { const a = S.day + int(3, 24); if ([5, 6, 0].includes(dt(a).getUTCDay()) && !cantUse(r, w, a) && freeUnits(r, w.type, a, 7).length) return { via: 'phone', who: o, acct: o.id, arr: a, text: `I want to use my floating week. ${say(a)}, if it's open. ${rnd() < .5 ? 'Account ' + o.id + '.' : "I don't have my account number handy."}` }; }
      return null;
    },
    BONUS(r) {
      const o = own(r, () => 1), type = o.weeks[0].type, max = D.RESORTS[r.code].bonus;
      if (S.day > 2 && rnd() < .2) { const arr = S.day + max + int(6, 25); return { via: 'phone', who: o, acct: o.id, no: `Bonus time opens ${max} days ahead here.`, text: `Can I get bonus time way ahead? 3 nights in a ${D.TYPENAME[type]}, starting ${say(arr)}. Account ${o.id}.`, arr }; }
      for (let i = 0; i < 40; i++) { const n = int(2, 4), arr = S.day + int(1, 12); if (freeUnits(r, type, arr, n).length) return { via: 'phone', who: o, acct: o.id, want: { last: o.last, first: o.first, type: 'OWN', code: 'BT', utype: type, n, lo: arr, hi: arr }, text: `Any bonus time open? ${n} nights in a ${D.TYPENAME[type]}, starting ${say(arr)}. Account ${o.id}.` }; }
      return null;
    },
    BADRATE(r) {
      const x = shuffle(r.res.filter(x => x.st === 'RES' && x.type === 'RNT' && x.arr > S.day + 1 && x.rate === rateFor(r, x.code, x.utype) && !busyTicket(x.id)))[0]; if (!x) return null;
      const right = x.rate, w = String(Math.round(right)), off = pick([+(w[0] === '1' ? '2' + w.slice(1) : '1' + w), +(w.slice(0, -2) + w.slice(-1) + w.slice(-2, -1)), Math.round(right) + 100]); x.rate = off === right ? right + 50 : off; x.by = 'DAL';
      return { via: 'phone', who: x, res: [x.id], rate: right, was: x.rate, text: pick([`My confirmation ${x.id} says ${usd(x.rate)} a night. I was quoted ${usd(right)}!`, `Who typed this? ${x.id} shows ${usd(x.rate)} a night and Dale told me ${usd(right)}.`]) };
    },
    CONFIRM(r) {
      const x = shuffle(r.res.filter(x => x.st === 'RES' && x.arr > S.day + 1 && x.type !== 'OWN' && x.code !== 'EV' && !busyTicket(x.id)))[0]; if (!x) return null;
      x.confirm = '0'; const e = mail(x); return { via: 'phone', who: x, res: [x.id], email: e, text: `I never got a confirmation for ${x.id}. Can you email it? It's ${e.toLowerCase()}.` };
    },
    // The exchange company says an owner gave up a week. Their reservation goes from RT to EV.
    DEPOSIT(r, big) {
      const co = pick(['RCI', 'RCI', 'II', 'II', 'OTH']), l = shuffle(r.res.filter(x => x.st === 'RES' && x.code === 'RT' && x.owner && x.arr > S.day + 3 && x.n === 7 && !busyTicket(x.id))).slice(0, big ? int(2, 4) : 1);
      return l.length ? { via: 'fax', co, who: { last: co, first: '' }, res: l.map(x => x.id), list: l.sort((a, b) => a.arr - b.arr).map(x => ({ res: x.id, acct: x.owner, last: x.last, arr: x.arr, n: x.n, utype: x.utype, type: co })), text: '' } : null;
    },
    AGREE(r) { const o = own(r, o => o.weeks.some(w => w.st === 'OPEN' && !w.agree)); return o && { via: 'note', title: 'Mail: rental agreement', who: o, acct: o.id, text: `Signed rental agreement came in the mail. ${o.last}, ${o.first}, account ${o.id}.` }; },
    DEED(r) {
      const o = own(r, o => o.weeks.length === 1 && o.weeks[0].st === 'OPEN' && !o.bal && !r.res.some(x => x.owner === o.id)); if (!o) return null; const g = guest();
      return { via: 'note', title: 'Mail: recorded deed', who: o, acct: o.id, nw: g, next: S.nextAcct, text: `Recorded deed in the mail. Account ${o.id} ${o.last} sold ${o.weeks[0].no} to ${g.last}, ${g.first}.\n${g.addr}\n${g.city}\n${g.phone}` };
    },
    NOTE(r) { const o = own(r, () => 1), n = pick([['late', 'we get in late, around eleven at night'], ['crib', 'we need a crib in the room'], ['ground floor', 'my knee is bad and we need the ground floor'], ['feather', 'no feather pillows, please'], ['dog', 'our neighbor lost a dog there last year and may call'], ['anniversary', 'it is our fiftieth anniversary']]); return { via: 'phone', who: o, acct: o.id, word: n[0], text: `Account ${o.id}. Put a note on there that ${n[1]}. Be sure it says "${n[0]}".` }; },
    CANCEL(r) { const x = shuffle(r.res.filter(x => x.st === 'RES' && x.arr > S.day + 1 && x.type === 'RNT' && !busyTicket(x.id)))[0]; return x && { via: 'phone', who: x, res: [x.id], text: pick([`Something came up. Please cancel ${x.id}.`, `We have to cancel. Number is ${x.id}. Sorry!`]) }; },
    REPAIR(r) {
      for (const u of shuffle(r.units)) for (const n of [3, 2]) {
        const from = S.day + int(1, 5), hit = [...new Set(Array.from({ length: n }, (_, i) => inUnit(r, u.u, from + i)).flat())];
        if (u.ooo.length || hit.length > 1 || hit.some(x => x.st !== 'RES' || !whole(r, x) || busyTicket(x.id) || !freeUnits(r, x.utype, x.arr, x.n, x, true).some(q => q.u !== u.u))) continue;
        return { via: 'note', by: 'Hank, maintenance', title: 'Note from Hank', who: { last: 'HANK', first: '' }, unit: u.u, from, n, text: `${pick(['A/C is shot', 'Water heater is leaking', 'Tub needs regrouting', 'Carpet has to come up'])} in ${u.u}. I need it out of order ${n} nights from ${fmt(from)}.${hit.length ? ' I think somebody is booked in there.' : ''}` };
      }
      return null;
    },
  };

  // Each check returns '' when done, or what is still wrong. A '?' means nothing has been tried yet.
  function roomSays(r, x) {
    const f = flag(r, x); return f === 'NO ROOM' ? 'It\'s booked, but no room is blocked yet.' : f === 'SPLIT' ? 'That puts them in two different rooms.' : f ? 'That room is already taken.' : '';
  }
  function match(r, t, w) {
    const mine = r.res.filter(x => x.id >= t.from && live(x) && x.mine && (w.type === 'OWN') === (x.type === 'OWN') && (!t.acct || x.owner === t.acct));
    const x = mine.find(x => x.last === w.last && x.first === w.first && x.type === w.type) || mine.find(x => !S.claimed.includes(x.id) && x.last === w.last && (x.first === w.first || x.arr === w.lo)) || mine.find(x => !S.claimed.includes(x.id) && (w.conf ? x.conf === w.conf : x.first === w.first && x.n === w.n && x.arr >= w.lo && x.arr <= w.hi));
    if (!x) return { why: '?' };
    S.claimed.push(x.id);
    let why = '';
    if (x.last !== w.last) why = `It's spelled ${w.last}.`;
    else if (x.first !== w.first) why = `First name is ${w.first}.`;
    else if (x.type !== w.type) why = `${w.last} refers from ${D.REFER[w.type]}, not ${D.REFER[x.type]}.`;
    else if (w.conf && x.conf !== w.conf) why = `${w.last}: confirmation should be ${w.conf}.`;
    else if (x.utype !== w.utype) why = `${w.last} needs a ${D.TYPENAME[w.utype]}.`;
    else if (x.n !== w.n) why = `${w.last} is ${w.n} nights.`;
    else if (x.arr < w.lo || x.arr > w.hi) why = `${w.last} arrives ${w.lo === w.hi ? say(w.lo) : 'between ' + fmt(w.lo) + ' and ' + fmt(w.hi)}.`;
    else if (w.code && x.rate > rateFor(r, w.code, w.utype) + .5 && x.code !== w.code) why = { R1: 'Don\'t I get the AAA rate?', R2: 'That isn\'t the rate for a whole week.', R3: 'She said owners\' friends get a better rate than that.', R4: 'Isn\'t there an employee rate?', BT: 'That isn\'t the bonus time rate.', VT: 'Vacation time is cheaper than that.' }[w.code] || 'That\'s more than you quoted.';
    else if (w.code === 'BT' && x.code !== 'BT') why = 'I want to save my week. Book it as bonus time.';
    else why = roomSays(r, x);
    return { x, why };
  }
  const CHECK = {
    RENTAL(r, t) { return match(r, t, t.want).why; },
    FLEX(r, t) { return match(r, t, t.want).why; },
    BONUS(r, t) { return t.no ? '?' : match(r, t, t.want).why; },
    DEPOSIT(r, t) { t.ok = t.list.map(g => { const x = res(r, g.res); return !live(x) || x.code === 'EV' || x.code === 'EX'; }); return t.ok.every(Boolean) ? '' : '?'; },
    DEED(r, t) {
      const n = r.owners.find(o => o.id >= t.next && o.last === t.nw.last), o = owner(r, t.acct); if (n) return n.first !== t.nw.first ? `First name on the deed is ${t.nw.first}.` : n.addr !== t.nw.addr || n.city !== t.nw.city ? 'That isn\'t the address on the deed.' : '';
      return o.last === t.nw.last ? `You typed over ${t.who.last}. Put the old name back. The new owner needs their own account.` : r.owners.some(o => o.id >= t.next && o.sold == null && o.weeks[0] && r.owners.find(q => q.id === t.acct).former) ? `The name on the deed is ${t.nw.last}, ${t.nw.first}.` : '?';
    },
    BADRATE(r, t) { const x = res(r, t.res[0]); return Math.abs(x.rate - t.rate) < .01 ? '' : x.rate === t.was ? '?' : `Still not right. It was ${usd(t.rate)}.`; },
    CONFIRM(r, t) { const x = res(r, t.res[0]), e = x.email.toUpperCase() === t.email; return x.confirm === '2' && e ? '' : x.confirm === '2' ? `You sent it to the wrong address. It's ${t.email.toLowerCase()}.` : x.confirm === '1' ? 'By email, please. Not in the mail.' : '?'; },
    INBOUND(r, t) {
      let why = ''; t.ok = t.list.map(g => {
        const x = res(r, g.res); if (!live(x)) return true; if (x.code === 'EX' && x.conf === g.conf && x.last === g.last && x.first === g.first && x.type === g.type) return true;
        const y = r.res.find(y => y !== x && live(y) && y.conf === g.conf);
        if (y) why = why || `${g.conf} went on the wrong week. It belongs on ${fmt(g.arr)}, account ${g.acct}.`; else if (x.code === 'EX') why = why || (x.conf !== g.conf ? `${fmt(g.arr)} should have confirmation ${g.conf}.` : x.type !== g.type ? `${g.last} comes from ${D.REFER[g.type]}.` : `The guest on ${g.conf} is ${g.last}, ${g.first}.`); else if (x.last === g.last) why = why || `${g.last} is on it. Now the code goes from EV to EX.`;
        return false;
      });
      return t.ok.every(Boolean) ? '' : why || '?';
    },
    NOROOM: fixAll, SPLIT: fixAll, OVERBOOK: fixAll,
    WRONGWEEK(r, t) { const x = res(r, t.res[0]); return !live(x) ? 'Wait, you cancelled it?' : x.arr !== t.arr ? (x.arr === t.was ? '?' : 'Not that week either. ' + say(t.arr) + '.') : roomSays(r, x); },
    PAYMENT(r, t) { const b = owner(r, t.acct).bal; return !b ? '' : b < t.amt ? 'I meant to pay all of it. ' + usd(b) + ' is left.' : '?'; },
    ADDRESS(r, t) { const o = owner(r, t.acct), a = o.addr === t.addr, c = o.city === t.city; return a && c ? '' : o.addr === t.old[0] && o.city === t.old[1] ? '?' : !a ? `The street is ${t.addr}.` : `The city line is ${t.city}.`; },
    OWNERBOOK(r, t) { const x = r.res.filter(x => x.id >= t.from && x.owner === t.acct && live(x)).pop(); return t.no || !x ? '?' : x.code !== 'RT' ? 'I wanted to use my week, not pay for it.' : x.arr !== t.arr ? 'I wanted ' + say(t.arr) + '.' : roomSays(r, x); },
    AGREE(r, t) { return owner(r, t.acct).weeks.some(w => w.agree) ? '' : '?'; },
    NOTE(r, t) { const a = owner(r, t.acct).notes.slice(t.had).filter(n => !n.includes(' SYS ')); return a.some(n => n.toLowerCase().includes(t.word)) ? '' : a.length ? `Make sure the note says "${t.word}".` : '?'; },
    CANCEL(r, t) { return res(r, t.res[0]).st === 'CXL' ? '' : '?'; },
    REPAIR(r, t) { for (let d = t.from2; d < t.from2 + t.n; d++) if (!oooOn(r, t.unit, d)) return unitOf(r, t.unit).ooo.length ? 'Need it ' + t.n + ' nights from ' + fmt(t.from2) + '.' : '?'; return ''; },
    CHECKIN(r, t) { const x = res(r, t.res[0]); return x.st === 'INH' ? '' : '?'; },
  };
  function fixAll(r, t) {
    const a = t.res.map(i => res(r, i));
    if (a.some(x => x.st === 'CXL')) return 'You can\'t just cancel them! Put it back with F10 on the reservation.';
    return a.every(x => x.st === 'OUT' || x.st === 'INH' || whole(r, x)) ? '' : '?';
  }

  function addTicket(code, kind, big) {
    const r = R(code), from = S.nextRes, t = MAKE[kind](r, big);
    if (!t) return null;
    if (kind === 'REPAIR') t.from2 = t.from;
    if (kind === 'WRONGWEEK') t.was = res(r, t.res[0]).arr;
    if (kind === 'ADDRESS') { const o = owner(r, t.acct); t.old = [o.addr, o.city]; }
    if (kind === 'NOTE') t.had = owner(r, t.acct).notes.length;
    t.who = { last: t.who.last, first: t.who.first };
    Object.assign(t, { id: S.nextTicket++, code, kind, from, at: S.min, real: Date.now(), why: '?', due: t.via === 'phone' ? S.min + int(130, 190) : 0 });
    S.tickets.push(t);
    ev(t.via, t);
    return t;
  }
  function ev(k, t, text) { S.events.push({ k, id: t && t.id, text }); }

  function checkTickets() {
    S.claimed = [];
    for (const t of S.tickets.slice()) {
      if (t.fixed) continue;
      const w = CHECK[t.kind](R(t.code), t);
      if (w !== t.why && w && w !== '?') ev('huh', t, w);
      t.why = w;
      if (!w) close(t, true);
    }
  }
  function close(t, ok) {
    S.tickets = S.tickets.filter(x => x !== t);
    if (ok) {
      const secs = Math.max(1, Math.round((Date.now() - t.real) / 1000)), b = S.best[t.kind];
      t.secs = secs; t.record = t.kind !== 'CHECKIN' && b && secs < b; if (!b || secs < b) S.best[t.kind] = secs;
      if (t.d) { const x = match(R(t.code), t, t.want).x, d = t.d; if (x && x.phone === d.phone && x.addr === d.addr && x.city === d.city && x.card.c4 === d.c4) { t.neat = true; earn('bonus', 15); } }
      S.today.done++; S.total++; rate(t.kind === 'CHECKIN' ? .4 : .5); earn('bonus', t.kind === 'CHECKIN' ? 5 : 20 * (t.list ? t.list.length : 1));
      ev('done', t, t.via === 'note' ? 'Filed.' : t.via === 'fax' ? 'All guests entered.' : D.THANKS[(t.id * 7) % D.THANKS.length]);
    } else { S.today.lost++; rate(t.kind === 'CHECKIN' ? -3 : -1.5); ev('lost', t, t.via === 'phone' ? 'They hung up.' : 'Too late to fix.'); }
    S.last = { ...t, ok };
  }

  // Telling a caller no. It costs nothing when there really is nothing open.
  const CANSAYNO = ['RENTAL', 'FLEX', 'OWNERBOOK', 'WRONGWEEK', 'NOROOM', 'OVERBOOK', 'REPAIR', 'BONUS'];
  function decline(t) {
    const r = R(t.code), any = (type, arr, n, x) => freeUnits(r, type, arr, n, x, true).length > 0; let had;
    if (t.no) { close(t, true); S.events[S.events.length - 1].text = 'Right call. ' + t.no; return; }
    if (t.want) { had = false; for (let a = t.want.lo; a <= t.want.hi; a++) had = had || any(t.want.utype, a, t.want.n); }
    else if (t.kind === 'WRONGWEEK') { const x = res(r, t.res[0]); had = any(x.utype, t.arr, x.n, x); }
    else if (t.kind === 'REPAIR') had = [...new Set(Array.from({ length: t.n }, (_, i) => inUnit(r, t.unit, t.from2 + i)).flat())].every(x => x.st === 'RES' && freeUnits(r, x.utype, x.arr, x.n, x, true).some(u => u.u !== t.unit));
    else if (t.via === 'note') had = t.res.some(i => { const x = res(r, i); return x.st === 'RES' && !whole(r, x) && any(x.utype, x.arr, x.n, x); });
    else { const w = owner(r, t.acct).weeks.find(w => w.st === 'OPEN' && w.kind === 'FLOAT' && !w.agree); had = !!w && any(w.type, t.arr, 7); }
    close(t, false); if (!had) { S.today.lost--; S.rating = Math.min(100, Math.round((S.rating + 1.5) * 10) / 10); }
    S.events[S.events.length - 1].text = had ? 'There was an open unit for that!' : t.via === 'note' ? 'Fair enough. There is nowhere to put them.' : 'They understand. You really are full.';
    S.last.full = !had;
  }

  // ---- the clock ---------------------------------------------------------
  const KINDS = { RENTAL: 4, FLEX: 2, INBOUND: 1.5, DEPOSIT: 2.5, DEED: 1, NOROOM: 2, SPLIT: 4, OVERBOOK: 3, WRONGWEEK: 2.5, PAYMENT: 2, ADDRESS: 1.2, OWNERBOOK: 1.6, AGREE: 1, NOTE: 1.2, CANCEL: 1.6, REPAIR: 1.2, BONUS: 2, BADRATE: 1.6, CONFIRM: 1.6 };
  function vacancy(r) { let n = 0; for (const u of r.units) for (let d = 1; d < 26; d++) if (nightOpen(r, u.u, S.day + d)) n++; return n / r.units.length / 25; }
  function schedule() {
    S.sched = []; if (S.off) return;
    const list = [];
    if (S.day === 0) ['NOROOM', 'RENTAL', 'PAYMENT', 'SPLIT', 'INBOUND', 'WRONGWEEK', 'OVERBOOK'].forEach((k, i) => list.push({ at: OPEN + [0, 6, 45, 90, 150, 205, 260][i], kind: k, code: 'PDC' }));
    else for (const code in S.resorts) {
      const r = R(code), dem = demand(r), main = code === 'PDC', n = (main ? 6 : 3) + Math.min(main ? 5 : 3, Math.floor(S.day / 2)) + Math.round(dem) + Math.min(4, (S.years || 1) - 1), wd = dt(S.day).getUTCDay();
      if (wd === 1) list.push({ at: OPEN + 20, kind: 'INBOUND', code, big: 1 }); if (wd === 3) list.push({ at: OPEN + 30, kind: 'DEPOSIT', code, big: 1 }); // the weekly faxes
      const room = Math.max(.12, Math.min(1.2, vacancy(r) / .45)), sloppy = S.own.includes('DALE') ? .5 : 1;
      const w = Object.entries(KINDS).map(([k, v]) => [k, k === 'RENTAL' || k === 'FLEX' ? v * dem * room : 'NOROOM SPLIT OVERBOOK'.includes(k) ? (D.RESORTS[code].blocks ? v * sloppy : 0) : k === 'REPAIR' && !D.RESORTS[code].blocks ? 0 : v]);
      const sum = w.reduce((s, x) => s + x[1], 0);
      for (let i = 0; i < n; i++) { let q = rnd() * sum, k = 0; while ((q -= w[k][1]) > 0) k++; list.push({ at: i < 2 ? OPEN + i * 5 : int(OPEN + 15, CLOSE - 80), kind: w[k][0], code }); }
    }
    S.sched = list.sort((a, b) => a.at - b.at);
    for (const code in S.resorts) for (const x of R(code).res) if (x.arr === S.day && coming(x)) x.eta = int(780, 975);
  }
  function tick(mins) {
    const to = Math.min(CLOSE, S.min + mins);
    while (S.min < to) {
      S.min++;
      for (const code in S.resorts) {
        const r = R(code), need = S.own.includes('WASH') ? 50 : 75;
        if (S.min === 660) for (const x of r.res) if (x.st === 'INH' && end(x) <= S.day) checkOut(r, x);
        const dirty = r.units.filter(u => u.st === 'DIRTY').sort((a, b) => b.first - a.first);
        if (dirty.length) { r.work += r.hk; if (r.work >= need) { r.work = 0; dirty[0].st = 'CLEAN'; dirty[0].first = false; } } else r.work = 0;
        for (const x of r.res) if (x.arr === S.day && coming(x) && !x.here && S.min >= (x.eta || 900)) arrive(code, x);
      }
      while (S.sched[0] && S.sched[0].at <= S.min) { const s = S.sched.shift(); if (!addTicket(s.code, s.kind, s.big)) [...shuffle(['FLEX', 'CANCEL', 'NOROOM', 'SPLIT', 'PAYMENT', 'RENTAL']), 'ADDRESS', 'NOTE'].some(k => addTicket(s.code, k)); }
      for (const t of S.tickets.slice()) if (t.due && S.min >= t.due) close(t, false);
    }
  }
  function arrive(code, x) {
    x.here = true;
    const r = R(code), o = x.owner && (x.code === 'RT' || x.code === 'BT') && owner(r, x.owner), owes = o && o.bal > 0;
    const t = { id: S.nextTicket++, code, kind: 'CHECKIN', via: 'counter', who: { last: x.last, first: x.first }, res: [x.id], from: 0, at: S.min, real: Date.now(), why: '?', due: 0,
      text: owes ? `Checking in, name's ${x.last[0] + x.last.slice(1).toLowerCase()}. And here's the ${usd(o.bal)} I owe on account ${o.id}.` : pick(['Checking in!', 'Hi there. We have a reservation.', 'Long drive. Is our room ready?', 'We made it! Checking in.']) + ` The name is ${nm(x)}.` };
    S.tickets.push(t); ev('counter', t);
  }
  // One round trip to the host: time passes, tickets get checked.
  function trip(n) {
    checkTickets(); tick(n == null ? Math.max(1, TRIP + 1 - Object.keys(S.resorts).length) : n); // a bigger company has more hands
    checkTickets();
  }
  // Nothing on the desk? Let the clock run to the next thing that happens.
  function wait() {
    let n = 0; while (!S.tickets.length && S.min < CLOSE && n++ < 600) tick(1);
    return S.tickets.length > 0;
  }
  function pending() { // what would be left undone if the day closed now
    let due = 0; for (const c in S.resorts) due += R(c).res.filter(x => x.arr === S.day && coming(x)).length;
    return { due, calls: S.sched.length, open: S.tickets.length };
  }

  // ---- career -----------------------------------------------------------
  // A year is 52 resort weeks, Friday to Thursday. Week 22 starts June 1.
  const WEEKS = 52, RANKS = [[0, 'TRAINEE'], [3, 'RESERVATIONS CLERK'], [8, 'SENIOR CLERK'], [15, 'DESK SUPERVISOR'], [24, 'RESERVATIONS MANAGER'], [34, 'RESORT MANAGER'], [60, 'REGIONAL DIRECTOR']];
  const week = d => Math.floor(d / 7), calWeek = d => (21 + week(d)) % 52 + 1, careerWeek = () => week(S.day) % WEEKS + 1;
  const rankAt = p => RANKS.filter(x => x[0] <= p).pop()[1], nextRank = p => RANKS.find(x => x[0] > p);
  const YEARS = 10, yearDue = () => week(S.day) >= WEEKS * (S.years || 1);
  // Weeks off: a relief crew keeps the desk going. They do fine, not great, and you earn no points.
  function takeOff(weeks) {
    const was = { cash: S.cash, rating: S.rating, day: S.day }; let ins = 0, away = 0; S.off = true;
    for (let i = 0; i < weeks * 7; i++) {
      S.sched = []; S.tickets = []; S.min = CLOSE;
      for (const code in S.resorts) {
        const r = R(code);
        for (const x of r.res) if (x.st === 'INH' && end(x) <= S.day) checkOut(r, x);
        for (const u of r.units) if (u.st === 'DIRTY') u.st = 'CLEAN';
        for (let k = Math.round(demand(r) * vacancy(r) * 4 * rnd()); k > 0; k--) { const q = openStay(r, 1, 24, [2, 3, 4, 5, 7]); if (q) typed(r, { ...q, unit: freeUnits(r, q.utype, q.arr, q.n, null, true)[0].u, type: pick(['RNT', 'RNT', 'RCI', 'II']), by: pick(D.STAFF.desk) }); }
        for (const x of r.res) if (x.arr <= S.day + 2 && x.st === 'RES' && !whole(r, x)) { const u = freeUnits(r, x.utype, x.arr, x.n, x, true)[0]; if (u) block(r, x, u.u); }
        for (const x of r.res) if (x.st === 'RES' && x.code === 'EV' && x.arr < S.day + 10 && rnd() < .3) Object.assign(x, guest(), { code: 'EX', type: x.type === 'OWN' ? 'RCI' : x.type, conf: conf(x.type === 'OWN' ? 'RCI' : x.type) });
        for (const x of r.res) if (x.arr === S.day && coming(x)) { x.here = true; const o = x.owner && x.code !== 'EX' && owner(r, x.owner); if (o && o.bal) pay(r, o, o.bal, 'CK'); if (!checkIn(r, x, true)) ins++; }
      }
      S.cash -= 120; rate((72 - S.rating) * .03); const rep = audit(); away += rep.walked;
    }
    S.off = false; S.weekly = null; S.min = OPEN; schedule(); trip(0); tick(1);
    return (S.lastOff = { weeks, ins, away, cash: S.cash - was.cash, rating: S.rating, from: was.rating });
  }

  // ---- night audit -------------------------------------------------------
  const blank = () => ({ rent: 0, fees: 0, maint: 0, bonus: 0, spent: 0, done: 0, lost: 0, ins: 0, outs: 0, splits: 0, walked: 0, trips: 0, start: S.rating });
  function audit() {
    const rep = { day: S.day, ...S.today, cost: [], occ: [] };
    let wages = 0, walk = 0, upkeep = 0;
    for (const code in S.resorts) {
      const r = R(code);
      for (const x of r.res) {
        if (x.st === 'INH' && end(x) <= S.day) checkOut(r, x);
        if (x.arr <= S.day && x.st === 'RES' && x.code === 'EV') { x.st = 'UNF'; continue; }
        if (x.arr === S.day && x.st === 'RES') { x.st = 'NS'; x.here = false; rep.walked++; walk += 120; rate(-3); }
      }
      const occ = r.res.filter(x => x.st === 'INH').length; rep.occ.push(code + ' ' + Math.round(occ / r.units.length * 100) + '%');
      wages += 150 + r.hk * 85; upkeep += r.units.length * 15;
    }
    rep.cost = [['WAGES', wages], ['UPKEEP AND UTILITIES', upkeep]]; if (walk) rep.cost.push(['GUESTS PUT UP ELSEWHERE', walk]);
    S.cash -= wages + upkeep + walk;
    // Phone calls are gone; notes and faxes wait until morning unless the stay has started.
    for (const t of S.tickets.slice()) {
      if (t.kind === 'CHECKIN') S.tickets = S.tickets.filter(x => x !== t);
      else if (t.via === 'phone') { close(t, false); rep.lost++; }
      else if (t.via === 'fax') { rate(-.5); if (t.list.some(g => g.arr <= S.day + 1)) { close(t, false); rep.lost++; } }
      else if (t.kind === 'REPAIR' && t.from2 <= S.day) { close(t, false); rep.lost++; }
      else if (t.res && t.res.every(i => res(R(t.code), i).arr <= S.day)) S.tickets = S.tickets.filter(x => x !== t);
    }
    rep.missed = S.sched.length; if (rep.missed) rate(-.5 * rep.missed);
    if (S.day % 7 === 6) {
      const g = S.rating >= 85 ? 'A' : S.rating >= 72 ? 'B' : S.rating >= 55 ? 'C' : 'D', b = { A: 1500, B: 800, C: 250, D: 0 }[g];
      S.cash += b; rep.board = { g, b };
      if (!S.off) { const p = S.points || 0, got = { A: 4, B: 3, C: 2, D: 0 }[g]; S.points = p + got; S.worked = (S.worked || 0) + 1; S.weekly = { g, b, got, week: week(S.day) % WEEKS + 1, up: rankAt(p) !== rankAt(p + got) }; }
    }
    if (S.cash < 0) { rep.loan = Math.ceil(-S.cash / 500) * 500 + 500; S.cash += rep.loan; rate(-4); }
    rep.rating = S.rating; rep.cash = S.cash;
    S.day++; S.min = OPEN;
    if (dt(S.day).getUTCMonth() === 0 && dt(S.day).getUTCDate() === 1) for (const code in S.resorts) { const r = R(code); for (const o of r.owners) for (const w of o.weeks) { const x = w.res && r.res.find(x => x.id === w.res && live(x)); if (!x) { w.st = 'OPEN'; w.res = 0; } } } // a new use year
    S.today = blank(); S.events = []; S.lastRep = rep;
    for (const code in S.resorts) {
      const r = R(code);
      r.units.forEach(u => { if (u.st === 'DIRTY') u.st = 'CLEAN'; u.first = false; u.ooo = u.ooo.filter(o => o.from + o.n > S.day); }); r.work = 0;
      const keep = x => live(x) || S.day - end(x) < 3 || S.tickets.some(t => (t.res || []).includes(x.id));
      r.past.push(...r.res.filter(x => !keep(x)).map(x => small(r, x))); r.res = r.res.filter(keep);
      let spare = r.past.filter(x => !x.owner).length - 250; if (spare > 0) r.past = r.past.filter(x => x.owner || spare-- <= 0);
      for (const o of r.owners) if (!o.former && !o.bal && rnd() < .035) { o.bal = assess(o); ownerNote(o, 'MAINT FEE BILLED ' + usd(o.bal)); }
      if (r.owners.filter(o => !o.former && o.weeks.some(w => w.st === 'OPEN' && !w.agree && (w.use === 'ANNUAL' || (w.use === 'ODD') === (year(S.day) % 2 === 1)))).length < 14) newOwner(r, pick(r.units).type, 0).keep = true;
      extend(r, S.day + 32);
    }
    schedule(); trip(0); tick(1);
    return rep;
  }

  function start(seed) {
    S = { v: 1, pc: false, staff: {}, points: 0, worked: 0, years: 1, weekly: null, seed: seed || (Date.now() & 0x7fffffff), day: 0, min: OPEN - 1, cash: 4000, rating: 70, cur: 'PDC', resorts: {}, tickets: [], sched: [], events: [], own: [], claimed: [], best: {}, total: 0, nextRes: 10210, nextAcct: 2001, nextTicket: 1, sel: 0, last: null };
    S.today = blank(); makeResort('PDC'); schedule(); tick(1);
    return S;
  }
  // Bring a game saved by an earlier version up to date.
  function load(o) {
    S = o;
    for (const c in S.resorts) {
      const r = S.resorts[c];
      for (const w of r.owners) for (const k of w.weeks) if (!k.use) { const q = newWeek(r, k.type, k.kind === 'FIXED' ? parseInt(k.no, 10) : 0, +(k.no.match(/-(\d\d)/) || [0, 1])[1]); Object.assign(k, { no: q.no, unit: q.unit, wk: q.wk, season: 'RED', use: 'ANNUAL', escrow: 0 }); if (k.st === 'BANKED') k.st = 'OPEN'; S.fmt3 = true; }
      if (S.fmt3) { for (const x of r.res) if (x.type === 'RNT' && x.code) x.code = x.code === 'R1' ? 'RR' : 'R1'; }
      if (r.past) continue; r.past = [];
      for (const w of r.owners) { w.email = ''; w.notes = [...(w.hist || []).filter(h => !/STAYED/.test(h)).map(h => h.replace(/^(\S+) /, '$1 SYS     ')), ...w.notes]; delete w.hist; bygone(r, w); }
      for (const x of r.res) {
        const w = x.owner && owner(r, x.owner); x.code = x.type === 'RNT' ? 'RR' : x.type === 'OWN' ? 'RT' : 'EX'; x.mine = x.by === 'DESK'; x.by = x.by === 'DESK' ? (S.user || 'DSK').slice(0, 3) : x.by.slice(0, 3);
        Object.assign(x, { addr: w ? w.addr : street(), city: w ? w.city : pick(D.CITY), email: '', card: x.type === 'RNT' ? newCard() : {}, confirm: '1' }); x.paid = x.st === 'RES' ? 0 : total(x);
      }
    }
    if (S.fmt3) { S.tickets = S.tickets.filter(t => ['CHECKIN', 'SPLIT', 'NOROOM', 'OVERBOOK', 'PAYMENT', 'ADDRESS', 'NOTE', 'WRONGWEEK'].includes(t.kind)); S.sched = S.sched.filter(t => t.kind !== 'BANK'); delete S.fmt3; }
    return S;
  }

  G.SIM = { WEEKS, YEARS, coming, cantUse, seasonOf, transfer, year, calWeek, careerWeek, rankAt, nextRank, yearDue, takeOff, full, bookings, rateFor, total, owed, depositDue, lastCancel, ownerNote, earn, cents, pcDue, moveToPc, start, load, get S() { return S; }, OPEN, CLOSE, fmt, dow, say, parse, clock, usd, R, rank, unitOf, live, end, res, owner, who, inUnit, oooOn, nightOpen, openRun, isFree, freeUnits, noRoom, split, clash, whole, flag, status, segs, vacancy, exceptions, block, unblock, change, cancel, checkIn, checkOut, book, pay, addOoo, buy, worth, demand, decline, CANSAYNO, trip, tick, wait, pending, audit, addTicket, nm, MAKE, dt };
})(globalThis);
