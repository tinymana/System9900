// node test/sim.test.js : plays many days against the rules, with no browser.
const fs = require('fs'), path = require('path'), assert = require('assert');
for (const f of ['data', 'sim']) (0, eval)(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'));
const M = globalThis.SIM, D = globalThis.DATA;

// Solve a ticket the way a good clerk would, using only desk actions.
const solve = t => M.autoSolve(t);
const kinds = {}, stuck = {}; let occ = 0, nn = 0, total = 0, games = +process.argv[2] || 25, days = 21, cash = [], rating = [], per = [];
for (let g = 1; g <= games; g++) {
  M.start(g * 7919);
  for (let d = 0; d < days; d++) {
    const S = M.S; let guard = 0, n0 = S.total; const tried = {};
    for (const c in S.resorts) for (const x of S.resorts[c].res) { assert(x.rooms.length === x.n, 'room nights match'); if (x.st === 'INH' && M.end(x) === S.day) M.checkOut(S.resorts[c], x); }
    while (guard++ < 900) {
      const t = S.tickets.find(t => !t.crew && (tried[t.id] || 0) < (t.kind === 'CHECKIN' ? 40 : 2));
      if (t) { if (!tried[t.id]) kinds[t.kind] = (kinds[t.kind] || 0) + 1; tried[t.id] = (tried[t.id] || 0) + 1; total++; solve(t); M.trip(3); const left = S.tickets.includes(t); if (left && tried[t.id] === 2 && M.CANSAYNO.includes(t.kind)) { M.decline(t); if (M.S.last.full) continue; } if (left && tried[t.id] === 2 && t.kind !== 'CHECKIN') { stuck[t.kind] = (stuck[t.kind] || 0) + 1; if (process.argv[3]) console.log(g, d, t.kind, t.why, t.text, t.res); } M.trip(6); }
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
const progTotal = M.S.hist.reduce((n, x) => n + x.prog, 0); assert(progTotal > 0, 'rental program pays'); assert(Object.values(M.S.resorts).some(r => r.past.some(x => x.code === 'RV' && x.owner)), 'rentals land on owner accounts'); assert(M.S.hist.every(x => Number.isFinite(x.rent + x.cost)));
console.log({ progTotal: Math.round(progTotal), worked, points: M.S.points, rank: M.rankAt(M.S.points), owners: M.R().owners.length, saveKB: kb(), rating: M.S.rating, cash: Math.round(M.S.cash) });
assert.equal(M.S.day, 364); assert(worked >= 9 && worked <= 11); assert(kb() < 1500);
// Staff: hire everyone who applied, then leave the desk to them for two weeks.
{
  M.start(901); M.S.points = M.HIRE_AT; M.S.cash = 20000; const apps = M.S.apps.slice(); apps.forEach((c, i) => assert.equal(M.hire(c, i % 2 ? 'DESK' : 'PHONES'), ''));
  let crew = 0, lost = 0; for (let d = 0; d < 14; d++) { while (M.S.min < M.CLOSE) M.trip(5); const rep = M.audit(); crew += rep.crew; lost += rep.lost; }
  const dale = M.S.crew.find(c => c.init === 'DAL'); M.letGo(dale); assert(!M.nightClerk('PDC')); const rep = M.audit(); assert.deepEqual(rep.nonight, ['PDC']);
  console.log({ staffHandled: crew, lostWithNobodyAtTheDesk: lost, apps: M.S.apps.length, crew: M.S.crew.map(c => c.init + ' L' + c.skill + ' ' + c.days + 'd').join(' ') });
  assert(crew > 60, 'staff do real work'); JSON.parse(JSON.stringify(M.S));
}
const avg = a => Math.round(a.reduce((s, x) => s + x, 0) / a.length * 10) / 10;
console.log({ kinds, stuck, ticketsPerDay: avg(per), worthAfter3Weeks: avg(cash), rating: avg(rating), occupancy: Math.round(occ / nn * 100) });
for (const k in kinds) assert((stuck[k] || 0) / kinds[k] < .15, k + ' is too often unsolvable');
console.log('ok');
