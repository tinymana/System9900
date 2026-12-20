"""Plays whole days by typing on the real screens.  python3 test/play.py [days]"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CLERK = r'''
async (days) => {
  const M = SIM, A = APP, T = TERM, log = {}, lost = [], bad = [];
  const type = s => { for (const ch of String(s)) T.key(ch); }, key = k => T.key(k), tab = () => T.key('Tab');
  const cmd = s => { key('Escape'); type(s); key('Enter'); };
  const d6 = d => M.fmt(d).replace(/\//g, '');
  const look = () => { // the display must never hold junk
    const t = T.text(); if (/undefined|NaN|null|\[object/.test(t)) bad.push(A.scr + ': ' + t.match(/.{0,30}(undefined|NaN|null|\[object).{0,20}/)[0]);
    const R = A.c.rows ? 1 : 0; return R;
  };
  const best = (r, x, t, a, n) => M.freeUnits(r, t, a, n, x, true).sort((p, q) => M.rank(p.type) - M.rank(q.type))[0];
  const blockBy = (x, u) => { 
    const k = M.S.today.trips % 4; if (!k) return cmd(`B ${x.id} ${u}`);
    cmd('1 ' + x.id); if (k === 1) { type('7 ' + u); key('Enter'); look(); return; }
    type('7'); key('Enter'); look(); if (k === 2) type(u); else { key('F7'); look(); } key('Enter'); look();
    if (A.scr !== 'RES' || A.c.room || !M.whole(M.R(), x)) bad.push('block menu ' + k + ': ' + x.id + ' ' + (A.msg && A.msg[0]));
  };
  function untangle(r, x) {
    const s = M.segs(x); if (s.length < 2) return; const a = s[0].u, b = s[1].u, k = s[1].from, both = r.res.filter(y => M.live(y) && y.rooms.some(u => u === a || u === b));
    let z = k + 1; while (both.some(y => y.arr < z && M.end(y) > z)) z++;
    const mv = both.filter(y => M.end(y) > k && y.arr < z).map(y => [y.id, y.rooms[0] && (y.arr < k ? y.rooms[0] : y.rooms[0] === a ? b : a)]);
    cmd('4'); look(); for (const m of mv) { type('U ' + m[0]); key('Enter'); } for (const m of mv) { type('B ' + m[0] + ' ' + m[1]); key('Enter'); look(); }
  }
  function solve(t) {
    const S = M.S; if (S.cur !== t.code) { key('Escape'); type(t.code); key('F3'); }
    const r = M.R(t.code), x = t.res && M.res(r, t.res[0]), o = t.acct && M.owner(r, t.acct);
    if (t.want) { let a = t.want.lo, u; for (; a <= t.want.hi && !(u = best(r, null, t.want.utype, a, t.want.n)); a++); if (!u) return false;
      if (u.type === t.want.utype) { cmd('5'); type(d6(a)); type(t.want.n); if (t.want.n < 10) tab(); type(t.want.utype); key('Enter'); look(); const i = A.c.items.findIndex(q => q.u === u.u); for (let k = 0; k < i; k++) tab(); type('1'); key('Enter'); look(); type(t.want.last); tab(); type(t.want.first); key('Enter'); }
      else { cmd('2'); type(t.want.last); tab(); type(t.want.first); tab(); type(d6(a)); type(t.want.n); tab(); type(t.want.utype); key('Enter'); look(); type(u.u); key('Enter'); }
      look(); return true; }
    if (t.list) { cmd('3'); let first = true; t.list.forEach((g, i) => { if (t.ok && t.ok[i]) return; const u = best(r, null, g.utype, g.arr, g.n); if (!u) return; if (first) { type(g.type); if (g.type === 'II') tab(); } first = false; type(g.conf); if (g.conf.length < 8) tab(); type(g.last); tab(); type(g.first); if (g.first.length < 14) tab(); type(d6(g.arr)); type(g.n); tab(); type(g.utype); key('Enter'); look(); type(u.u); key('Enter'); look(); }); return true; }
    if (['NOROOM', 'SPLIT', 'OVERBOOK'].includes(t.kind)) { for (const i of t.res) { const y = M.res(r, i); if (M.whole(r, y)) continue; const u = best(r, y, y.utype, y.arr, y.n); if (u) blockBy(y, u.u); else if (M.split(y)) untangle(r, y); } return true; }
    if (t.kind === 'WRONGWEEK') { cmd('1 ' + x.id); key('F2'); tab(); tab(); type(''); T.focus('arr'); type(d6(t.arr)); key('Enter'); look(); if (!M.whole(r, x)) { const u = best(r, x, x.utype, x.arr, x.n); if (u) { key('F7'); type(u.u); key('Enter'); } } return true; }
    const wk = f => { cmd('13 ' + o.id); look(); const i = o.weeks.findIndex(f); for (let k = 0; k < i; k++) tab(); };
    if (t.kind === 'PAYMENT') { wk(() => 1); type('P'); key('Enter'); look(); type(t.amt); tab(); type('CK'); key('Enter'); }
    if (t.kind === 'ADDRESS') { wk(() => 1); key('F2'); look(); type(t.addr); tab(); type(t.city); key('Enter'); }
    if (t.kind === 'OWNERBOOK') { const w = o.weeks.find(w => w.kind === 'FLOAT' && w.st === 'OPEN' && !w.agree); if (!w || !best(r, null, w.type, t.arr, 7)) return false; wk(q => q === w); type('A'); key('Enter'); type(d6(t.arr)); key('Enter'); look(); type('1'); key('Enter'); }
    if (t.kind === 'BANK') { wk(w => w.st === 'OPEN' && !w.agree); type('B'); key('Enter'); look(); type(t.co); key('Enter'); }
    if (t.kind === 'AGREE') { wk(w => w.st === 'OPEN' && !w.agree); type('R'); key('Enter'); look(); type('Y'); key('Enter'); }
    if (t.kind === 'NOTE') { wk(() => 1); type('N'); key('Enter'); look(); type('guest says ' + t.word); key('Enter'); }
    if (t.kind === 'CANCEL') { cmd('1 ' + x.id); key('F10'); key('F10'); }
    if (t.kind === 'REPAIR') { for (let d = t.from2; d < t.from2 + t.n; d++) for (const y of M.inUnit(r, t.unit, d)) { const u = M.freeUnits(r, y.utype, y.arr, y.n, y, true).find(u => u.u !== t.unit); if (u) blockBy(y, u.u); } cmd('6'); type(t.unit); if (String(t.unit).length < 3) tab(); type(d6(t.from2)); type(t.n); tab(); type('REPAIR'); key('Enter'); look(); }
    if (t.kind === 'CHECKIN') {
      const w = x.owner && M.owner(r, x.owner); if (w && w.bal) { cmd('13 ' + w.id); type('P'); key('Enter'); type(w.bal); tab(); key('Enter'); }
      if (!M.whole(r, x)) { const u = best(r, x, x.utype, x.arr, x.n); if (u) blockBy(x, u.u); else if (M.split(x)) untangle(r, x); }
      cmd('8'); look(); const i = A.c.items.slice(0, A.c.rows).indexOf(x); if (i >= 0) { for (let k = 0; k < i; k++) tab(); type('C'); key('Enter'); look(); }
    }
    return true;
  }
  for (let day = 0; day < days; day++) {
    const tried = {}; let n = 0;
    for (const code in M.S.resorts) { if (M.S.cur !== code) { key('Escape'); type(code); key('F3'); } cmd('7'); look(); const out = A.c.items.slice(0, A.c.rows).filter(x => M.end(x) <= M.S.day); out.forEach((_, i) => { type('O'); }); if (out.length) key('Enter'); look(); }
    while (n++ < 400) {
      const t = M.S.tickets.find(t => (tried[t.id] || 0) < (t.kind === 'CHECKIN' ? 20 : 3));
      if (t) { tried[t.id] = (tried[t.id] || 0) + 1; const l = log[t.kind] = log[t.kind] || { seen: 0, done: 0, trips: 0 }; if (tried[t.id] === 1) l.seen++; const n0 = M.S.today.trips; solve(t); l.trips += M.S.today.trips - n0; if (!M.S.tickets.includes(t)) l.done++; else if (tried[t.id] === 3 && M.CANSAYNO.includes(t.kind) && (M.decline(t), M.S.last.full)) { l.full = (l.full || 0) + 1; } else if (tried[t.id] === 3) lost.push([day, t.kind, t.why, A.msg && A.msg[0], t.text, t.res && t.res[0]].join(' | ')); }
      else if (M.S.min >= M.CLOSE) break; else { key('F9'); if (M.S.tickets.length) { cmd('9'); look(); cmd('14'); look(); cmd('11'); look(); } }
      if (n % 12 === 0) await new Promise(r => setTimeout(r));
    }
    cmd('12'); look(); const u = DATA.UPGRADES.findIndex(u => !M.S.own.includes(u.id) && M.S.cash > u.cost + 800); if (u >= 0) { T.focus('o' + u); type('1'); key('Enter'); look(); }
    cmd('10'); look(); cmd('15'); look(); key('F10'); if (A.scr !== 'REPORT') key('F10'); look(); window.__rep = T.text(); if (day < days - 1) { key('Enter'); while (['MOVE', 'NEWPC'].includes(A.scr)) { look(); key('Enter'); } }
  }
  return { log, lost, bad, cash: M.S.cash, own: M.S.own, rating: M.S.rating, report: window.__rep };
}'''
days = int(sys.argv[1]) if len(sys.argv) > 1 else 7
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={'width': 1440, 'height': 860}); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto((ROOT / 'index.html').as_uri()); g.wait_for_timeout(400)
    g.evaluate("localStorage.setItem('system9900.sound','off')"); g.reload(); g.wait_for_timeout(400)
    g.keyboard.type('ROBOT'); g.keyboard.press('Enter')
    r = g.evaluate(CLERK, days)
    for k, v in r['log'].items(): print(f"{k:10} seen {v['seen']:3}  done {v['done']:3}  truly full {v.get('full', 0):3}  trips each {v['trips'] / max(1, v['seen']):.1f}")
    print('not solved:', len(r['lost'])); print('\n'.join(r['lost'][:12])); print('junk on screen:', r['bad'][:5]); print('script errors:', errs[:5])
    print(r['cash'], r['own'], r['rating']); print(r['report'])
    g.screenshot(path='/tmp/report.png'); b.close()
    assert not errs and not r['bad'], 'broken screens'
    assert len(r['lost']) < .08 * sum(v['seen'] for v in r['log'].values()), 'too many tickets unsolved'
