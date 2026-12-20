// A small 5250-style display: 24 rows x 80 columns, input fields, a free-moving cursor.
// Rows and columns count from 1, like the real thing.
(function (G) {
  const ROWS = 24, COLS = 80;
  const T = { fields: [], hots: [], r: 1, c: 1, ins: false, fresh: false, lock: '', oia: '', onKey() {}, onSound() {}, onMove() {} };
  let ch, at, el, rowEls, curEl, oiaEl;

  T.mount = (root) => {
    el = root; el.innerHTML = '<div class="rows"></div><div class="cur"></div><div class="oia"></div>';
    const box = el.querySelector('.rows'); curEl = el.querySelector('.cur'); oiaEl = el.querySelector('.oia');
    rowEls = Array.from({ length: ROWS }, () => box.appendChild(document.createElement('div')));
    box.addEventListener('pointerdown', e => {
      const b = box.getBoundingClientRect(), r = Math.min(ROWS, Math.max(1, 1 + Math.floor((e.clientY - b.top) / b.height * ROWS))), c = Math.min(COLS, Math.max(1, 1 + Math.floor((e.clientX - b.left) / b.width * COLS)));
      T.down = { r, c, x: e.clientX, y: e.clientY };
    });
    box.addEventListener('click', e => { if (T.down && Math.hypot(e.clientX - T.down.x, e.clientY - T.down.y) < 12) T.tap(T.down.r, T.down.c); });
  };
  T.clear = () => { ch = Array.from({ length: ROWS + 1 }, () => Array(COLS + 1).fill(' ')); at = Array.from({ length: ROWS + 1 }, () => Array(COLS + 1).fill('g')); T.fields = []; T.hots = []; };
  // Colour letters: g green, w white, t turquoise, y yellow, p pink, r red, b blue. Capital R adds reverse image.
  T.put = (r, c, s, a = 'g', hot) => {
    s = String(s); for (let i = 0; i < s.length && c + i <= COLS; i++) if (c + i > 0) { ch[r][c + i] = s[i]; at[r][c + i] = a; }
    if (hot) T.hots.push({ r, c, n: s.length, f: hot });
  };
  T.right = (r, c, s, a, hot) => T.put(r, c - String(s).length + 1, s, a, hot);
  T.mid = (r, s, a) => T.put(r, 1 + Math.floor((COLS - s.length) / 2), s, a);
  // kind: '' any text, 'num' digits, 'pin' digits that never show, 'amt' digits and a point, 'date' mm/dd/yy
  T.field = (id, r, c, len, val = '', kind = '') => {
    const f = { id, r, c, len, kind, v: Array(len).fill(' ') };
    if (kind === 'date') { len = f.len = 8; f.v = [...'  /  /  ']; }
    T.fields.push(f); T.set(id, val); return f;
  };
  T.set = (id, val) => { const f = T.fields.find(x => x.id === id); if (f) { const s = String(val == null ? '' : val); if (f.kind === 'date') f.v = s ? [...s.padEnd(8).slice(0, 8)] : [...'  /  /  ']; else f.v = [...s.slice(0, f.len).padEnd(f.len)]; } };
  T.vals = () => Object.fromEntries(T.fields.map(f => [f.id, f.kind === 'date' && !f.v.join('').replace(/[/ ]/g, '') ? '' : f.v.join('').trimEnd().trimStart()]));
  const on = () => T.fields.find(f => f.r === T.r && T.c >= f.c && T.c < f.c + f.len);
  const order = () => T.fields.slice().sort((a, b) => a.r - b.r || a.c - b.c);
  T.go = (r, c) => { T.r = r; T.c = c; T.fresh = false; };
  T.focus = id => { const f = T.fields.find(x => x.id === id) || order()[0]; if (f) { T.r = f.r; T.c = f.c; T.fresh = true; } };
  T.on = on;
  T.next = (d = 1) => {
    const o = order(); if (!o.length) return;
    const f = on(), pos = T.r * 100 + T.c;
    let n;
    if (d > 0) n = o.find(x => x.r * 100 + x.c > pos) || o[0];
    else if (f && pos > f.r * 100 + f.c) n = f;
    else n = o.slice().reverse().find(x => x.r * 100 + x.c < pos) || o[o.length - 1];
    T.r = n.r; T.c = n.c; T.fresh = true;
  };
  function inhibit(msg) { T.lock = msg; T.onSound('err'); }
  function type(k) {
    const f = on();
    if (!f) return inhibit('CURSOR IN PROTECTED AREA OF DISPLAY');
    k = f.id === 'note' ? k : k.toUpperCase();
    if (f.kind === 'date') { if (k === '/' || k === '-') return; if (!/\d/.test(k)) return inhibit('TYPE DATES AS MMDDYY'); }
    else if ((f.kind === 'num' || f.kind === 'pin') && !/[\d]/.test(k)) return inhibit('FIELD REQUIRES NUMERIC CHARACTERS');
    else if (f.kind === 'amt' && !/[\d.]/.test(k)) { if (k === '$' || k === ',') return; return inhibit('FIELD REQUIRES NUMERIC CHARACTERS'); }
    let i = T.c - f.c;
    if (T.fresh && i === 0) f.v = f.kind === 'date' ? [...'  /  /  '] : Array(f.len).fill(' ');
    T.fresh = false;
    if (f.kind === 'date' && (i === 2 || i === 5)) { i++; T.c++; }
    if (T.ins && f.kind !== 'date') { if (f.v[f.len - 1] !== ' ') return inhibit('NO ROOM TO INSERT'); f.v.splice(i, 0, k); f.v.length = f.len; } else f.v[i] = k;
    T.c++; i++;
    if (f.kind === 'date' && (i === 2 || i === 5)) T.c++;
    if (i >= f.len) { if (T.fields.length > 1) T.next(); else T.c = f.c + f.len - 1; }
    T.onSound('key');
  }
  // Returns true when the key was used.
  T.key = (k, shift) => {
    if (T.lock) { T.lock = ''; if (k === 'Escape') { T.paint(); return true; } }
    const f = on();
    if (/^F\d+$|^Enter$|^Page|^Escape$/.test(k)) { T.onKey(k === 'Escape' ? 'F12' : k); return true; }
    if (k === 'Tab') T.next(shift ? -1 : 1), T.onSound('key');
    else if (k === 'FieldExit') { if (f) { const i = T.fresh ? 0 : T.c - f.c; f.v = f.kind === 'date' ? (i ? f.v : [...'  /  /  ']) : f.v.map((x, j) => j >= i ? ' ' : x); T.next(); T.onSound('key'); } }
    else if (k === 'ArrowLeft') T.c = T.c > 1 ? T.c - 1 : COLS, T.fresh = false;
    else if (k === 'ArrowRight') T.c = T.c < COLS ? T.c + 1 : 1, T.fresh = false;
    else if (k === 'ArrowUp' || k === 'ArrowDown') { T.r = (T.r - 1 + (k === 'ArrowUp' ? ROWS - 1 : 1)) % ROWS + 1; T.fresh = !!on() && on().c === T.c; }
    else if (k === 'Home') T.focus();
    else if (k === 'End') { if (f) { T.c = Math.min(f.c + f.len - 1, f.c + f.v.join('').trimEnd().length); T.fresh = false; } }
    else if (k === 'Insert') T.ins = !T.ins;
    else if (k === 'Delete') { if (f && f.kind !== 'date') { f.v.splice(T.c - f.c, 1); f.v.push(' '); } else if (f) f.v[T.c - f.c] = f.v[T.c - f.c] === '/' ? '/' : ' '; }
    else if (k === 'Backspace') {
      if (f && T.fresh) { f.v = f.kind === 'date' ? [...'  /  /  '] : Array(f.len).fill(' '); T.fresh = false; }
      else if (f && T.c > f.c) { T.c--; const i = T.c - f.c; if (f.kind === 'date') { if (f.v[i] === '/') T.c--; f.v[T.c - f.c] = ' '; } else { f.v.splice(i, 1); f.v.push(' '); } }
      else if (f) { // at the start of a field: step back into the one before it
        const o = order(), p = o[o.indexOf(f) - 1]; if (p) { const n = p.v.join('').trimEnd().length; T.r = p.r; T.c = p.c + Math.min(p.len - 1, n); T.fresh = false; }
      }
      T.onSound('key');
    }
    else if (k.length === 1) type(k);
    else return false;
    T.paint(); return true;
  };
  T.tap = (r, c) => {
    T.lock = '';
    const h = T.hots.find(h => h.r === r && c >= h.c && c < h.c + h.n);
    if (h) { T.r = r; T.c = c; T.onSound('key'); h.f(); return; }
    T.go(r, c); const f = on(); if (f) { T.c = f.c; T.fresh = true; }
    T.onSound('key'); T.paint(); if (T.onTap) T.onTap(r, c);
  };
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  T.paint = () => {
    const C = ch.map(a => a.slice()), A = at.map(a => a.slice());
    for (const f of T.fields) f.v.forEach((x, i) => { C[f.r][f.c + i] = f.kind === 'pin' ? ' ' : x; A[f.r][f.c + i] = (f.a || 'g') + 'U'; });
    for (const h of T.hots) for (let i = 0; i < h.n; i++) if (!A[h.r][h.c + i].includes('H')) A[h.r][h.c + i] += 'H';
    if (T.lock) { const s = ' ' + T.lock + ' '; for (let i = 0; i < COLS; i++) { C[22][1 + i] = s[i] || ' '; A[22][1 + i] = i < s.length ? 'wR' : 'g'; } }
    for (let r = 1; r <= ROWS; r++) {
      let h = '', i = 1;
      while (i <= COLS) { let j = i; while (j <= COLS && A[r][j] === A[r][i]) j++; h += `<span class="${[...A[r][i]].join(' ')}">${esc(C[r].slice(i, j).join(''))}</span>`; i = j; }
      if (rowEls[r - 1]._h !== h) rowEls[r - 1].innerHTML = rowEls[r - 1]._h = h;
    }
    curEl.style.transform = `translate(calc(var(--cw) * ${T.c - 1}), calc(var(--lh) * ${T.r - 1}))`; curEl.classList.toggle('ins', T.ins);
    curEl.style.animation = 'none'; void curEl.offsetWidth; curEl.style.animation = '';
    oiaEl.innerHTML = `<span>MW</span><span>${T.lock ? '<b>X II</b>' : ''}</span><span>${T.ins ? '^' : ''}</span><span>${esc(T.oia)}</span><span>${String(T.r).padStart(2, '0')}/${String(T.c).padStart(3, '0')}</span>`;
    T.onMove();
  };
  T.text = () => ch.slice(1).map((row, r) => { const a = row.slice(1); for (const f of T.fields) if (f.r === r + 1 && f.kind !== 'pin') f.v.forEach((x, i) => { a[f.c - 1 + i] = x; }); return a.join(''); }).join('\n');
  T.cellAttr = (r, c) => at[r][c];
  G.TERM = T;
})(globalThis);
