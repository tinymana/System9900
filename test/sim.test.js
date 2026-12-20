// node test/sim.test.js : plays many days against the rules, with no browser.
const fs = require('fs'), path = require('path'), assert = require('assert');
for (const f of ['data', 'sim']) (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'));
const M = globalThis.SIM, D = globalThis.DATA;

// Solve a ticket the way a good clerk would, using only desk actions.
function fit(r, x) { // put x in one unit, bumping others if needed
  const free = M.freeUnits(r, x.utype, x.arr, x.n, x, true).sort((a, b) => M.rank(a.type) - M.rank(b.type))[0];
  if (free) return M.block(r, x, free.u) === '';
  return false;
}
function rearrange(r, list) { // unblock everything movable of that type nearby, then place longest first
  const lo = Math.min(...list.map(x => x.arr)), hi = Math.max(...list.map(M.end));
  const pool = r.res.filter(x => x.st === 'RES' && x.utype === list[0].utype && M.end(x) > lo - 7 && x.arr < hi + 21), save = new Map(pool.map(x => [x, x.rooms.slice()]));
  const units = r.units.filter(u => u.type === list[0].utype); let steps = 0;
  pool.forEach(x => M.unblock(r, x)); pool.sort((a, b) => a.arr - b.arr);
  const go = i => { if (i === pool.length) return true; if (++steps > 4000) return false; for (const u of units) if (!M.block(r, pool[i], u.u)) { if (go(i + 1)) return true; M.unblock(r, pool[i]); } return false; };
  if (go(0)) return true; pool.forEach(x => { x.rooms = save.get(x); }); return false;
}
function untangle(r, x) { // from the night of the split, the two units trade places until both are empty
  for (let i = 0; i < 4 && M.split(x); i++) {
    const s = M.segs(x), a = s[0].u, b = s[1].u, k = s[1].from, both = r.res.filter(y => M.live(y) && y.rooms.some(u => u === a || u === b));
    let z = k + 1; while (both.some(y => y !== x && y.arr < z && M.end(y) > z) || (x.arr < z && M.end(x) > z)) z++;
    if (both.some(y => y.st === 'INH' && M.end(y) > k)) return false;
    for (const y of both) y.rooms = y.rooms.map((u, j) => { const d = y.arr + j; return d < k || d >= z ? u : u === a ? b : u === b ? a : u; });
  }
  return M.whole(r, x);
}
function solve(t) {
  if (t.no) { M.decline(t); return true; }
  const S = M.S, r = M.R(t.code), x = t.res && M.res(r, t.res[0]), o = t.acct && M.owner(r, t.acct);
  const put = (w, lo, hi) => { for (let a = lo; a <= hi; a++) { const u = M.freeUnits(r, w.utype, a, w.n, null, true)[0]; if (u) return !M.book(r, { ...w, lo: undefined, arr: a, unit: u.u, by: 'DESK' }).err; } return false; };
  switch (t.kind) {
    case 'BADRATE': x.rate = t.rate; return true;
    case 'CONFIRM': x.email = t.email; x.confirm = '2'; return true;
    case 'BONUS': return put({ ...t.want, owner: t.acct }, t.want.lo, t.want.hi);
    case 'RENTAL': case 'FLEX': return put(t.want, t.want.lo, t.want.hi);
    case 'INBOUND': for (const g of t.list) Object.assign(M.res(r, g.res), { code: 'EX', conf: g.conf, last: g.last, first: g.first, type: g.type }); return true;
    case 'DEPOSIT': for (const g of t.list) M.res(r, g.res).code = 'EV'; return true;
    case 'DEED': M.transfer(r, o, o.weeks[0], { ...t.nw }); return true;
    case 'NOROOM': case 'SPLIT': case 'OVERBOOK': { const l = t.res.map(i => M.res(r, i)); for (const y of l) if (!M.whole(r, y) && !fit(r, y) && M.split(y)) untangle(r, y); return l.every(y => M.whole(r, y)) || rearrange(r, l); }
    case 'WRONGWEEK': assert.equal(M.change(r, x, { ...x, arr: t.arr }), ''); return M.whole(r, x) || fit(r, x) || rearrange(r, [x]);
    case 'PAYMENT': return !M.pay(r, o, t.amt, 'VI');
    case 'ADDRESS': o.addr = t.addr; o.city = t.city; return true;
    case 'OWNERBOOK': { const w = o.weeks.find(w => w.kind === 'FLOAT' && w.st === 'OPEN' && !M.cantUse(r, w, t.arr)), u = M.freeUnits(r, w.type, t.arr, 7, null, true)[0]; return !!u && !M.book(r, { type: 'OWN', code: 'RT', last: o.last, first: o.first, owner: o.id, arr: t.arr, n: 7, utype: w.type, unit: u.u, by: 'DESK' }).err; }
    case 'AGREE': o.weeks.find(w => w.st === 'OPEN').agree = true; return true;
    case 'NOTE': o.notes.push(t.word); return true;
    case 'CANCEL': return !M.cancel(r, x);
    case 'REPAIR': { for (let d = t.from2; d < t.from2 + t.n; d++) for (const y of M.inUnit(r, t.unit, d)) { const u = M.freeUnits(r, y.utype, y.arr, y.n, y, true).find(u => u.u !== t.unit); if (!u || M.block(r, y, u.u)) return false; } return !M.addOoo(r, t.unit, t.from2, t.n, 'FIX'); }
    case 'CHECKIN': { const w = x.owner && M.owner(r, x.owner); if (w && w.bal) M.pay(r, w, w.bal, 'CK'); if (!M.whole(r, x)) fit(r, x) || rearrange(r, [x]); return !M.checkIn(r, x, true); }
  }
}
const kinds = {}, stuck = {}; let occ = 0, nn = 0, total = 0, games = +process.argv[2] || 25, days = 21, cash = [], rating = [], per = [];
for (let g = 1; g <= games; g++) {
  M.start(g * 7919);
  for (let d = 0; d < days; d++) {
    const S = M.S; let guard = 0, n0 = S.total; const tried = {};
    for (const c in S.resorts) for (const x of S.resorts[c].res) { assert(x.rooms.length === x.n, 'room nights match'); if (x.st === 'INH' && M.end(x) === S.day) M.checkOut(S.resorts[c], x); }
    while (guard++ < 900) {
      const t = S.tickets.find(t => (tried[t.id] || 0) < (t.kind === 'CHECKIN' ? 40 : 2));
      if (t) { if (!tried[t.id]) kinds[t.kind] = (kinds[t.kind] || 0) + 1; tried[t.id] = (tried[t.id] || 0) + 1; total++; solve(t); M.trip(3); const left = S.tickets.includes(t); if (left && tried[t.id] === 2 && t.kind !== 'CHECKIN') { stuck[t.kind] = (stuck[t.kind] || 0) + 1; if (process.argv[3]) console.log(g, d, t.kind, t.why, t.text, t.res); } M.trip(6); }
      else if (S.min >= M.CLOSE) break; else if (S.tickets.length) M.trip(15); else M.wait();
    }
    per.push(S.total - n0);
    const want = D.UPGRADES.find(u => !S.own.includes(u.id) && S.cash > u.cost + 1500); if (want) M.buy(want.id);
    for (const c in S.resorts) { occ += S.resorts[c].res.filter(x => x.st === 'INH').length / S.resorts[c].units.length; nn++; }
    const rep = M.audit(); assert(Number.isFinite(rep.cash)); assert(S.today.done === 0 && S.today.rent <= 0 && S.lastRep === rep, 'each day starts clean'); JSON.parse(JSON.stringify(S));
  }
  cash.push(M.S.cash + M.S.own.reduce((s, i) => s + D.UPGRADES.find(u => u.id === i).cost, 0)); rating.push(M.S.rating);
}
// A whole career year: work one week, take four or five off.
M.start(77); let worked = 0; const kb = () => Math.round(JSON.stringify(M.S).length / 1024);
while (!M.yearDue()) {
  for (let d = 0; d < 7; d++) { const S = M.S; for (let g = 0; g < 300 && S.min < M.CLOSE; g++) { const t = S.tickets[g % Math.max(1, S.tickets.length)]; if (t) solve(t); M.trip(6); } M.audit(); }
  worked++; const left = 52 - Math.floor(M.S.day / 7); if (left > 0) { const o = M.takeOff(Math.min(left, worked % 2 ? 4 : 5)); assert(Number.isFinite(o.cash)); if (process.argv[3]) console.log(M.fmt(M.S.day), M.calWeek(M.S.day), o); }
  for (const x of M.R().res) if (x.st === 'INH') assert(x.arr <= M.S.day && M.end(x) >= M.S.day - 1, 'in house makes sense');
}
console.log({ worked, points: M.S.points, rank: M.rankAt(M.S.points), owners: M.R().owners.length, saveKB: kb(), rating: M.S.rating, cash: Math.round(M.S.cash) });
assert.equal(M.S.day, 364); assert(worked >= 9 && worked <= 11); assert(kb() < 1500);
const avg = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length * 10) / 10;
console.log({ kinds, stuck, ticketsPerDay: avg(per), worthAfter3Weeks: avg(cash), rating: avg(rating), occupancy: Math.round(occ / nn * 100) });
for (const k in kinds) assert((stuck[k] || 0) / kinds[k] < .15, k + ' is too often unsolvable');
console.log('ok');
