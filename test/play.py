"""Plays whole days by typing on the real screens.  python3 test/play.py [days] [rich]"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
CLERK = r'''
async (days) => {
  const M = SIM, A = APP, T = TERM, log = {}, lost = [], bad = [];
  const type = s => { for (const ch of String(s)) T.key(ch); }, key = k => T.key(k), tab = () => T.key('Tab');
  const to = id => { for (let k = 0; k < 60 && !(T.on() && T.on().id === id); k++) tab(); if (!T.on() || T.on().id !== id) bad.push(A.scr + ': no field ' + id); };
  const put = o => { for (const k in o) if (o[k] !== '' && o[k] != null) { to(k); key('Backspace'); type(o[k]); } };
  const me = { init: 'ROB', pin: '123' };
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
    if (t.kind === 'BULKBANK') { t.list.forEach((g, i) => { if (t.ok && t.ok[i]) return; cmd('2'); put({ ...me, refer: 'OTHER', arr: d6(g.arr), n: 7, code: 'BB', utype: g.utype, last: 'BULK BANK', first: String(t.year) }); key('Enter'); look(); if (T.fields.some(f => f.id === 'unit')) put({ unit: M.isFree(r, g.unit, g.arr, 7) ? g.unit : '' }); key('Enter'); look(); if (!/ASSIGNED/.test(A.msg && A.msg[0])) bad.push('bulk bank: ' + (A.msg && A.msg[0])); }); return true; }
    if (t.kind === 'BANKUSE') { cmd('3'); look(); key('F7'); look(); if (A.scr !== 'BANK') bad.push('F7 did not open the bulk bank'); if (!r.res.some(M.bankOpen)) { M.decline(t); APP.onHost(); return true; } const i = A.c.items.slice(A.c.top, A.c.top + A.c.rows).findIndex(M.bankOpen); if (i >= 0) { to('o' + i); type('1'); } else put({ id: r.res.find(M.bankOpen).id }); key('Enter'); look(); put({ ...me, acct: t.acct }); key('Enter'); look(); if (!/GIVEN TO/.test(A.msg && A.msg[0])) bad.push('give bank: ' + (A.msg && A.msg[0])); return true; }
    if (t.no) { // against the rules: look it up, try it, then tell them no
      cmd('13 ' + t.acct); look(); type('D'); key('Enter'); look(); put({ from: d6(t.arr), n: t.kind === 'BONUS' ? 3 : 7 }); key('Enter'); look();
      if (A.c.items.length) { to('o0'); type(t.kind === 'BONUS' ? '2' : '1'); key('Enter'); look(); if (A.scr === 'BOOK') { put(me); key('Enter'); look(); } if (!/OWNER|AHEAD/.test(A.msg && A.msg[0])) bad.push('rule did not stop it: ' + t.no + ' / ' + (A.msg && A.msg[0])); }
      M.decline(t); APP.onHost(); return true;
    }
    if (t.want) {
      let a = t.want.lo, u; for (; a <= t.want.hi && !(u = best(r, null, t.want.utype, a, t.want.n)); a++); if (!u) return false;
      const w = t.want, d = t.d || {}, who = { last: w.last, first: w.first, addr: d.addr, city: d.city, phone: d.phone, email: d.email, ct: d.ct, c4: d.c4, cx: d.cx };
      if (t.acct) { // bonus time, from the owner's record
        cmd('13 ' + t.acct); look(); type('D'); key('Enter'); look(); put({ from: d6(a), n: w.n }); key('Enter'); look(); const i = A.c.items.findIndex(q => q.u === u.u); if (i < 0) { cmd('2'); put({ ...me, refer: 'OWNER', arr: d6(a), n: w.n, code: 'BT', utype: w.utype, conf: t.acct }); key('Enter'); look(); if (T.fields.some(f => f.id === 'unit')) put({ unit: u.u }); key('Enter'); return true; }
        to('o' + i); type('2'); key('Enter'); look(); put(me); key('Enter'); look(); if (A.scr === 'BOOK') { key('Enter'); look(); } return true;
      }
      if (u.type === w.utype && w.code !== 'VT') { cmd('5'); put({ from: d6(a), n: w.n, type: w.utype }); key('Enter'); look(); const i = A.c.items.findIndex(q => q.u === u.u); to('o' + i); type('1'); key('Enter'); look(); put({ ...me, code: w.code, ...who }); key('Enter'); look(); if (A.c.pre && A.c.pre.last) key('Enter'); }
      else { cmd('2'); put({ ...me, refer: w.type === 'OWN' ? 'OWNER' : 'RENT', arr: d6(a), n: w.n, code: w.code, utype: w.utype, ...who }); key('Enter'); look(); if (M.S.today.trips % 2 && T.fields.some(f => f.id === 'unit')) put({ unit: u.u }); key('Enter'); }
      look(); return true;
    }
    if (t.kind === 'DEPOSIT') { t.list.forEach((g, i) => { if (t.ok && t.ok[i]) return; cmd('13 ' + g.acct); look(); type('O'); key('Enter'); look(); type(g.res); key('Enter'); look(); type('1'); key('Enter'); put({ ...me, code: 'EV' }); key('Enter'); look(); }); return true; }
    if (t.kind === 'INBOUND') { cmd('3'); look(); let first = true; t.list.forEach((g, i) => { if (t.ok && t.ok[i]) return; const k = A.c.items.slice(A.c.top, A.c.top + A.c.rows).findIndex(q => q.id === g.res); if (k >= 0 && i % 2) { to('o' + k); type('1'); } else put({ id: g.res }); key('Enter'); look(); put({ ...(first ? me : {}), co: DATA.REFER[g.type], conf: g.conf, last: g.last, first: g.first, phone: g.phone }); first = false; key('Enter'); look(); if (A.scr !== 'INB') bad.push('inbound: ' + (A.msg && A.msg[0])); }); return true; }
    if (t.kind === 'DEED') { cmd('13 ' + t.acct); look(); type('T'); key('Enter'); look(); const n = t.nw; put({ ...me, last: n.last, first: n.first, addr: n.addr, city: n.city, phone: n.phone, email: n.email }); key('Enter'); look(); cmd('13'); key('F2'); put({ q: o.last }); key('Enter'); look(); cmd('13 ' + t.acct); look(); type('N'); key('Enter'); look(); return true; }
    if (t.kind === 'BADRATE') { cmd('1 ' + x.id); type('1'); key('Enter'); look(); put({ ...me, rate: t.rate.toFixed(2) }); key('Enter'); look(); return true; }
    if (t.kind === 'CONFIRM') { cmd('1 ' + x.id); type('2'); key('Enter'); look(); put({ email: t.email }); key('Enter'); type('3'); key('Enter'); look(); put({ cfm: '2' }); key('Enter'); look(); type('4'); key('Enter'); look(); type('EMAILED'); key('Enter'); look(); return true; }
    if (['NOROOM', 'SPLIT', 'OVERBOOK'].includes(t.kind)) { for (const i of t.res) { const y = M.res(r, i); if (M.whole(r, y)) continue; const u = best(r, y, y.utype, y.arr, y.n); if (u) blockBy(y, u.u); else if (M.split(y)) untangle(r, y); } return true; }
    if (t.kind === 'WRONGWEEK') { cmd('1 ' + x.id); type('1'); key('Enter'); look(); put({ ...me, arr: d6(t.arr) }); key('Enter'); look(); if (!M.whole(r, x)) { const u = best(r, x, x.utype, x.arr, x.n); if (u) { key('F7'); type(u.u); key('Enter'); } } return true; }
    const wk = f => { cmd('13 ' + o.id); look(); const i = o.weeks.findIndex(f); for (let k = 0; k < i; k++) tab(); };
    if (t.kind === 'PAYMENT') { wk(() => 1); type('P'); key('Enter'); look(); type(t.amt); tab(); type('CK'); key('Enter'); }
    if (t.kind === 'ADDRESS') { wk(() => 1); key('F6'); look(); put({ addr: t.addr, city: t.city }); key('Enter'); }
    if (t.kind === 'OWNERBOOK') { const w = o.weeks.find(w => w.kind === 'FLOAT' && w.st === 'OPEN' && !w.agree && !M.cantUse(r, w, t.arr)); if (!w || !best(r, null, w.type, t.arr, 7)) return false; wk(q => q === w); type('D'); key('Enter'); put({ from: d6(t.arr), n: 7 }); key('Enter'); look(); if (!A.c.items.length) { cmd('2'); put({ ...me, refer: 'OWNER', arr: d6(t.arr), n: 7, code: 'RT', utype: w.type, conf: o.id }); key('Enter'); look(); key('Enter'); look(); return true; } to('o0'); type('1'); key('Enter'); look(); put(me); key('Enter'); look(); if (A.scr === 'BOOK') key('Enter'); }
    if (t.kind === 'AGREE') { wk(w => w.st === 'OPEN' && !w.agree); type('R'); key('Enter'); look(); }
    if (t.kind === 'COLLECT') { wk(() => 1); type('P'); key('Enter'); look(); if (!/COLLECTIONS/.test(A.msg && A.msg[0])) bad.push('collections let a payment through'); key('Backspace'); type('C'); key('Enter'); look(); if (A.scr !== 'COLL') bad.push('C did not open collections'); key('F4'); return true; }
    if (t.kind === 'ESCROW') { wk(() => 1); type('O'); key('Enter'); look(); key('F4'); type('N'); key('Enter'); look(); key('F1'); look(); put({ ...me, note: 'Explained the 10% in the rental agreement' }); key('Enter'); look(); return true; }
    if (t.kind === 'NOTE') { wk(() => 1); type('N'); key('Enter'); look(); key('F1'); look(); put({ ...me, note: 'guest says ' + t.word }); key('Enter'); look(); key('F4'); type('O'); key('Enter'); look(); const h = M.bookings(r, o.id); if (h.length) { type(h[h.length - 1].id); key('Enter'); look(); if (A.scr !== 'RES' || A.c.id !== h[h.length - 1].id) bad.push('history did not open ' + h[h.length - 1].id); } }
    if (t.kind === 'CANCEL') { cmd('1 ' + x.id); type('10'); key('Enter'); look(); type('10'); key('Enter'); look(); }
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
      const t = M.S.tickets.find(t => !t.crew && (tried[t.id] || 0) < (t.kind === 'CHECKIN' ? 20 : 3));
      if (t) { tried[t.id] = (tried[t.id] || 0) + 1; const l = log[t.kind] = log[t.kind] || { seen: 0, done: 0, trips: 0 }; if (tried[t.id] === 1) l.seen++; const n0 = M.S.today.trips; solve(t); l.trips += M.S.today.trips - n0; if (!M.S.tickets.includes(t)) l.done++; else if (tried[t.id] === 3 && M.CANSAYNO.includes(t.kind) && (M.decline(t), M.S.last.full)) { l.full = (l.full || 0) + 1; } else if (tried[t.id] === 3) lost.push([day, t.kind, t.why, A.msg && A.msg[0], t.text, t.res && t.res[0]].join(' | ')); }
      else if (M.S.min >= M.CLOSE) break; else { key('F9'); if (M.S.tickets.length) { cmd('9'); look(); cmd('14'); look(); cmd('11'); look(); } }
      if (n % 12 === 0) await new Promise(r => setTimeout(r));
    }
    if (day === 1 && M.S.points >= M.HIRE_AT) { cmd('16'); look(); key('F6'); look(); for (const k of ['1', '2']) { to('o0'); type(k); key('Enter'); look(); } cmd('16'); look(); to('o1'); type('D'); key('Enter'); look(); if (!M.S.crew.some(c => c.role === 'DESK')) bad.push('staff: ' + (A.msg && A.msg[0])); }
    cmd('12'); look(); const u = DATA.UPGRADES.findIndex(u => !M.S.own.includes(u.id) && M.S.cash > u.cost + 800); if (u >= 0) { T.focus('o' + u); type('1'); key('Enter'); look(); }
    cmd('10'); look(); cmd('15'); look(); key('F10'); if (A.scr !== 'REPORT') key('F10'); look(); window.__rep = T.text(); if (day < days - 1) { key('Enter'); while (['WEEK', 'YEAR', 'MOVE', 'NEWPC'].includes(A.scr)) { look(); key('Enter'); } }
  }
  return { log, lost, bad, cash: M.S.cash, own: M.S.own, rating: M.S.rating, report: window.__rep };
}'''
days = int(sys.argv[1]) if len(sys.argv) > 1 else 7
with sync_playwright() as p:
    b = p.chromium.launch(); g = b.new_page(viewport={'width': 1440, 'height': 860}); errs = []
    g.on('pageerror', lambda e: errs.append(str(e)))
    g.goto((ROOT / 'index.html').as_uri()); g.wait_for_timeout(400)
    g.evaluate("localStorage.setItem('system9900.sound','off')"); g.reload(); g.wait_for_timeout(400)
    g.keyboard.type('ROB123'); g.keyboard.press('Enter')
    if len(sys.argv) > 2: g.evaluate('SIM.S.cash = 60000; SIM.S.points = SIM.HIRE_AT; SIM.addTicket("PDC", "BULKBANK"); SIM.R("PDC").owners.filter(o => !o.coll && !o.bal && !o.former).slice(0, 40).forEach(o => o.weeks[0].missed = 2001)')  # any second argument: start rich, so all three resorts open early
    r = g.evaluate(CLERK, days)
    for k, v in r['log'].items(): print(f"{k:10} seen {v['seen']:3}  done {v['done']:3}  truly full {v.get('full', 0):3}  trips each {v['trips'] / max(1, v['seen']):.1f}")
    print('not solved:', len(r['lost'])); print('\n'.join(r['lost'][:12])); print('junk on screen:', r['bad'][:5]); print('script errors:', errs[:5])
    print(r['cash'], r['own'], r['rating']); print(r['report'])
    g.screenshot(path='/tmp/report.png'); b.close()
    assert not errs and not r['bad'], 'broken screens'
    assert len(r['lost']) < .08 * sum(v['seen'] for v in r['log'].values()), 'too many tickets unsolved'
