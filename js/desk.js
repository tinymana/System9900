// Everything that is not the terminal: the phone, the papers, sound, the on-screen keys.
(function (G) {
  const T = G.TERM, M = G.SIM, D = G.DATA, A = G.APP, $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pref = { get(k, d) { try { return localStorage.getItem('system9900.' + k) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('system9900.' + k, v); } catch (e) { /* private window */ } } };
  const coarse = matchMedia('(pointer:coarse)').matches;
  let showDone = null, timer = 0, seen = new Set();

  // ---- sound, all made on the spot ---------------------------------------
  let ac, surf, mode = pref.get('sound', 'on');
  function audio() { if (mode === 'off') return null; if (!ac) { const C = G.AudioContext || G.webkitAudioContext; if (!C) return null; ac = new C(); } if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac; }
  function noise(len, freq, q, vol, at = 0) { const a = audio(); if (!a) return; const n = a.sampleRate * len | 0, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol; s.connect(f).connect(g).connect(a.destination); s.start(a.currentTime + at); }
  function tone(freq, at, len, vol, type = 'sine') { const a = audio(); if (!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at; o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + .02); }
  const SND = {
    key() { noise(.03, 2300 + Math.random() * 900, 1.1, .5); noise(.05, 420, 1.4, .35, .004); },
    enter() { noise(.04, 1500, 1, .6); noise(.09, 240, 1.5, .8, .006); },
    err() { tone(310, 0, .16, .07, 'square'); },
    phone() { for (const t of [0, .42]) for (let i = 0; i < 8; i++) { tone(1330, t + i * .042, .05, .035, 'triangle'); tone(1070, t + .02 + i * .042, .05, .035, 'triangle'); } },
    fax() { tone(1100, 0, .28, .03); tone(2100, .34, .4, .025); },
    counter() { tone(2640, 0, .9, .07); tone(5280, 0, .4, .02); },
    note() { noise(.12, 3200, .7, .22); },
    done() { noise(.07, 300, 1.2, 1); tone(880, .07, .14, .05); tone(1318, .16, .3, .05); },
    lost() { tone(350, 0, .5, .04); tone(440, 0, .5, .04); },
    pc() { noise(.08, 260, 1.2, .9); tone(988, 1, .12, .05, 'square'); [392, 523, 659, 784].forEach((f, i) => tone(f, 1.5 + i * .13, 1.1, .035, 'triangle')); },
    audit() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .1, .35, .05)); },
  };
  const play = k => { if (mode !== 'off' && SND[k]) SND[k](); };
  function sea() {
    if (surf) { surf.stop(); surf = null; } if (mode !== 'surf') return; const a = audio(); if (!a) return;
    const n = a.sampleRate * 8, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3; }
    for (let i = 0; i < 8000; i++) { const k = i / 8000; d[n - 8000 + i] = d[n - 8000 + i] * (1 - k) + d[i] * k; }
    surf = a.createBufferSource(); surf.buffer = b; surf.loop = true; const g = a.createGain(), o = a.createOscillator(), og = a.createGain(), f = a.createBiquadFilter(); f.frequency.value = 900; g.gain.value = .1; o.frequency.value = .11; og.gain.value = .07; o.connect(og).connect(g.gain); surf.connect(f).connect(g).connect(a.destination); o.start(); surf.start();
  }
  function soundLabel() { $('#bSound').textContent = 'Sound: ' + { on: 'on', surf: 'on, with surf', off: 'off' }[mode]; }
  A.onSound = T.onSound = play;

  // ---- people ------------------------------------------------------------
  function face(cv, name) {
    let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; const n = k => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8) % k; };
    const x = cv.getContext('2d'); cv.width = cv.height = 16; const p = (c, a, b, w, t) => { x.fillStyle = c; x.fillRect(a, b, w, t); };
    const skin = ['#f3c9a5', '#e0a77e', '#c68656', '#99603a', '#6f4327'][n(5)], hair = ['#2a1c14', '#5b3a21', '#a8752f', '#d9c08a', '#b9b5ae', '#8f3b1f'][n(6)], shirt = ['#e8553f', '#2d8f94', '#f0b429', '#5a6fb5', '#7fae5a', '#c45c9b'][n(6)], style = n(5);
    p(shirt, 2, 13, 12, 3); p(shirt, 3, 12, 10, 1); p(skin, 6, 11, 4, 2); p(skin, 4, 4, 8, 8); p(skin, 3, 7, 10, 2);
    if (style === 0) { p(hair, 4, 2, 8, 2); p(hair, 3, 3, 1, 4); p(hair, 12, 3, 1, 4); } else if (style === 1) { p(hair, 3, 2, 10, 3); p(hair, 2, 4, 2, 8); p(hair, 12, 4, 2, 8); } else if (style === 2) { p(hair, 3, 6, 1, 3); p(hair, 12, 6, 1, 3); } else if (style === 3) { p(hair, 3, 1, 10, 4); p(hair, 2, 2, 2, 5); p(hair, 12, 2, 2, 5); p(hair, 5, 0, 6, 1); } else { p(shirt, 3, 2, 10, 2); p(shirt, 2, 4, 12, 1); }
    p('#20180f', 5, 7, 1, 1); p('#20180f', 10, 7, 1, 1); if (n(3) === 0) { p('#20180f', 4, 6, 3, 1); p('#20180f', 9, 6, 3, 1); p('#20180f', 7, 7, 2, 1); } if (n(4) === 0 && style !== 1) p(hair, 5, 9, 6, 1); p('#8c3b2c', 6, 10, 4, 1);
  }
  const nice = t => t.via === 'fax' ? D.REFER[t.co] + (t.kind === 'DEPOSIT' ? ' deposit report' : ' inbounds') : t.title ? t.title : t.via === 'note' ? 'Note from ' + (t.sig || 'Dale') : M.nm(t.who);
  const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  const multi = () => M.S && Object.keys(M.S.resorts).length > 1;

  function card(t, end) {
    const at = multi() ? `<span>at ${t.code}, ${M.clock(t.at)}</span>` : `<span>${M.clock(t.at)}</span>`, huh = !end && t.why && t.why !== '?' ? `<p class="huh">${esc(t.why)}</p>` : '';
    const tail = end ? `<p class="time">${t.ok ? esc(end) + '<br>' + (t.secs < 3600 ? mmss(t.secs) : '') + (t.record ? ', your fastest yet' : '') + (t.neat ? '<br>Complete file, +$15' : '') : esc(end)}</p><div class="stamp ${t.ok ? '' : 'lost'}">${t.ok ? 'DONE' : t.full ? 'FULL' : 'LOST'}</div>` : '';
    if (t.via === 'fax') { const dep = t.kind === 'DEPOSIT', dl = o => Object.entries(o).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('');
      return `<div class="slip fax"><h2><span>${D.REFER[t.co]} ${dep ? 'DEPOSIT REPORT' : 'INBOUND GUESTS'} ${t.code}</span><span>${M.fmt(M.S.day)}</span></h2><p class="faxp">${dep ? 'These owners gave us their week. No guest yet.' : 'These weeks now have a guest.'}</p>${t.list.map((g, i) => `<dl class="${t.ok === true || (t.ok && t.ok[i]) ? 'ok' : ''}">${dl(dep ? { OWNER: g.last, ACCT: g.acct, START: M.fmt(g.arr), NIGHTS: g.n, TYPE: g.utype } : { START: M.fmt(g.arr), NIGHTS: g.n, TYPE: g.utype, 'FROM ACCT': g.acct, CONF: g.conf, LAST: g.last, FIRST: g.first, PHONE: g.phone })}</dl>`).join('')}${huh}${tail}</div>`; }
    if (t.via === 'note') return `<div class="slip note"><p class="msg">${esc(t.text)}</p>${t.kind === 'BULKBANK' ? `<ol class="bank">${t.list.map((g, i) => `<li class="${t.ok === true || (t.ok && t.ok[i]) ? 'ok' : ''}">${M.fmt(g.arr)} &nbsp;7 nts &nbsp;${g.utype} &nbsp;room ${g.unit}${g.no ? ' &nbsp;(' + g.no + ')' : ''}</li>`).join('')}</ol>` : ''}<p class="sig">${t.title && !t.by ? '' : t.by ? esc(t.by) : t.sig ? esc(t.sig) : D.DALE[t.id % D.DALE.length]}${multi() ? ' (' + t.code + ')' : ''}</p>${huh}${tail}</div>`;
    return `<div class="slip ${t.via}">${t.via === 'phone' ? '<h2>Telephone message</h2>' : ''}<div class="who"><canvas data-n="${esc(t.who.last + t.who.first)}"></canvas><div><b>${esc(t.who.last)}, ${esc(t.who.first)}</b>${at}</div></div><p class="msg">${esc(t.text)}</p>${t.d ? `<p class="info">${esc(t.d.addr)}<br>${esc(t.d.city)}<br>${esc(t.d.phone)}${t.d.email ? '<br>' + esc(t.d.email) : ''}<br>${t.d.ct} ending ${t.d.c4}, exp ${t.d.cx}</p>` : ''}${huh}${tail}</div>`;
  }
  function render() {
    const S = M.S, box = $('#card'), L = $('#lines');
    if (!S || A.scr === 'SIGN') { L.innerHTML = '<p>The phone is quiet.</p>'; box.innerHTML = `<div class="slip memo"><h2>To: new front desk</h2><p class="msg">Guests call, fax and walk up. Their messages land here. You fix everything on the terminal.</p><p class="msg">Try to give every stay one room from the first night to the last.</p><p class="msg">The clock only moves when you press Enter, so think as long as you like.</p></div>`; return; }
    if (!S.tickets.some(t => t.id === S.sel)) S.sel = (S.tickets.find(t => !t.crew) || S.tickets[0] || {}).id || 0;
    L.innerHTML = S.tickets.map(t => `<button type="button" data-id="${t.id}" aria-current="${t.id === S.sel && !showDone}" class="${seen.has(t.id) || t.id === S.sel ? '' : 'new'} ${t.due && t.due - S.min < 45 ? 'hot' : ''}"><i></i><b>${esc(nice(t))}</b><small>${t.crew ? esc(t.crew) + ' working' : t.due ? (t.due - S.min < 45 ? 'losing patience' : 'on hold') : t.via === 'counter' ? 'at the counter' : t.via === 'fax' ? 'fax' : 'desk'}</small></button>`).join('') || '<p>No one is waiting. F9 runs the clock to the next call.</p>';
    const t = S.tickets.find(t => t.id === S.sel);
    if (showDone) box.innerHTML = card(showDone.t, showDone.text);
    else if (t) { seen.add(t.id); const open = !S.best[t.kind]; box.innerHTML = (t.crew ? `<p class="crewing">${esc(t.crew)} is working on this one. <button type="button" class="back">Take it back</button></p>` : '') + card(t) + `<details class="how" ${open ? 'open' : ''}><summary>How to do this</summary><ol>${D.HOW[t.kind].map(x => `<li>${esc(x)}</li>`).join('')}</ol></details>` + (M.CANSAYNO.includes(t.kind) ? `<button type="button" class="no">${t.via === 'note' ? 'Say it can\'t be done' : 'Tell them no'}</button>` : ''); }
    else { const ex = M.exceptions(M.R()).length; box.innerHTML = `<div class="slip memo"><h2>${S.min >= M.CLOSE ? 'The desk is closed' : 'All caught up'}</h2><p class="msg">${S.min >= M.CLOSE ? 'Menu 15 runs the night audit and starts tomorrow.' : 'F9 runs the clock to the next call.'}</p>${ex ? `<p class="msg">Menu 9 still lists ${ex} ${ex > 1 ? 'exceptions' : 'exception'} at ${S.cur}.</p>` : ''}</div>`; }
    box.querySelectorAll('canvas').forEach(c => face(c, c.dataset.n));
  }
  A.onHost = () => {
    machine();
    const S = M.S; if (S) {
      const ev = S.events.splice(0), fin = ev.filter(e => e.k === 'done' || e.k === 'lost').pop();
      if (fin && S.last) { showDone = { t: { ...S.last }, text: fin.text }; clearTimeout(timer); timer = setTimeout(() => { showDone = null; render(); }, 2600); play(fin.k); }
      const cr = ev.filter(e => e.k === 'crew').pop(); if (cr) $('#ticker').textContent = cr.text;
      const inc = ev.filter(e => ['phone', 'fax', 'note', 'counter'].includes(e.k)).pop(); if (inc) setTimeout(() => play(inc.k), fin ? 500 : 120);
      const say = (fin ? fin.text + ' ' : '') + (A.msg ? A.msg[0] : ''); if (say) $('#live').textContent = say;
    }
    render(); pad();
  };
  $('#lines').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; M.S.sel = +b.dataset.id; showDone = null; clearTimeout(timer); b.blur(); render(); if (A.scr === 'MSGS') A.draw(); });
  $('#card').addEventListener('click', e => { if (e.target.closest('.back')) { const t = M.S.tickets.find(t => t.id === M.S.sel); if (t) { M.takeBack(t); A.save(); render(); } return; } if (e.target.closest('.no')) { const t = M.S.tickets.find(t => t.id === M.S.sel); if (t) { M.decline(t); A.save(); A.draw(T.vals()); A.onHost(); } return; } if (showDone) { showDone = null; clearTimeout(timer); render(); } if (e.target.closest('summary')) e.target.closest('summary').blur(); });

  // ---- fitting the glass -------------------------------------------------
  let zoom = false;
  const slim = () => innerWidth <= 1020, side = () => innerWidth >= 600 && innerHeight < 480; // side: a phone held sideways
  function fit() {
    const tube = $('.tube'), cs = getComputedStyle(tube), px = parseFloat(cs.paddingLeft) * 2, w = tube.clientWidth - px, W = innerWidth, H = innerHeight, keys = !$('#pad').hidden && slim(), below = !$('#pad').hidden && !side() ? $('#pad').offsetHeight : 0;
    const full = !slim() ? H - 140 - below : W >= 600 ? H - below - (keys ? 46 : 120) : H - below - 190, room = full - $('.winbar').offsetHeight; // what the 25 lines may use
    let fs = w / 80 / .54, k = W < 600 ? 1.42 : 1.26;
    if (fs * k * 25.3 > room) { k = Math.max(W < 600 ? 1.2 : 1.1, room / 25.3 / fs); if (W >= 600 && fs * k * 25.3 > room) fs = Math.max(8, room / 25.3 / k); }
    tube.style.maxHeight = ''; if (zoom && W < 600) { tube.style.maxHeight = Math.max(200, fs * k * 25.3 + px) + 'px'; fs *= 1.75; k = 1.25; }
    const st = $('#term').style; st.setProperty('--fs', fs + 'px'); st.setProperty('--cw', fs * .54 + 'px'); st.setProperty('--lh', Math.round(fs * k * 2) / 2 + 'px');
    follow();
  }
  function follow() { const tube = $('.tube'); if (!tube.classList.contains('zoom')) return; const st = $('#term').style, cw = parseFloat(st.getPropertyValue('--cw')), lh = parseFloat(st.getPropertyValue('--lh')); tube.scrollLeft = (T.c - 1) * cw - tube.clientWidth * .45; tube.scrollTop = (T.r - 1) * lh - tube.clientHeight * .6; }
  T.onMove = follow;
  addEventListener('resize', () => { place(); fit(); });

  // ---- keys --------------------------------------------------------------
  T.onKey = k => A.key(k);
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'F11' || $('#colors').open) return;
    if (e.target.closest && e.target.closest('button,summary') && (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab')) return;
    const k = e.code === 'NumpadAdd' ? 'FieldExit' : e.key;
    if (T.key(k, e.shiftKey)) e.preventDefault();
  });
  const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  function pad() {
    const p = $('#pad'); if (p.hidden) return; const m = A.keys(), b = (k, l, c = '') => `<button type="button" data-k="${esc(k)}" class="${c}">${esc(l)}</button>`;
    p.innerHTML = `<div class="f">${Object.keys(m).sort((x, y) => x.slice(1) - y.slice(1)).map(k => b(k, k + ' ' + m[k][0])).join('')}${A.c.rows && A.c.n > A.c.rows ? b('PageUp', 'Page up') + b('PageDown', 'Page down') : ''}</div>` +
      ROWS.map((r, i) => `<div>${i === 3 ? b('Tab', 'Tab', 'wide') : ''}${[...r].map(x => b(x, x)).join('')}${i === 3 ? b('Backspace', 'Del', 'wide') : ''}</div>`).join('') + `<div>${b('ArrowLeft', '◄')}${b('ArrowUp', '▲')}${b('ArrowDown', '▼')}${b('ArrowRight', '►')}${b('.', '.')}${b(' ', 'Space', 'wide')}${b('Enter', 'Enter', 'go')}</div>`;
  }
  let rep = 0; const stop = () => { clearTimeout(rep); clearInterval(rep); };
  $('#pad').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b || b.parentNode.className === 'f') return; e.preventDefault(); const k = b.dataset.k; T.key(k); if (navigator.vibrate) navigator.vibrate(6); if (/Arrow|Backspace/.test(k)) { stop(); rep = setTimeout(() => { rep = setInterval(() => T.key(k), 70); }, 380); } });
  $('#pad').addEventListener('click', e => { const b = e.target.closest('button'); if (b && (b.parentNode.className === 'f' || e.detail === 0)) T.key(b.dataset.k); if (b) b.blur(); });
  for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, stop);

  function setPad(on) { $('#pad').hidden = !on; document.body.classList.toggle('keys', on); place(); $('#bKeys').setAttribute('aria-pressed', on); pad(); fit(); }
  function place() { (document.body.classList.contains('keys') && slim() ? $('.desk') : $('.crt')).append($('.chin')); }
  $('#bKeys').onclick = e => { const on = $('#pad').hidden; setPad(on); pref.set('pad', on ? 'on' : 'off'); e.currentTarget.blur(); };
  $('#bZoom').onclick = e => { zoom = !zoom; $('.tube').classList.toggle('zoom', zoom); e.currentTarget.textContent = zoom ? 'Fit' : 'Zoom'; fit(); e.currentTarget.blur(); };
  // Display colors: any background, any font color. The other colors shift until they read on that background.
  const PRE = [['Green screen', '#060a08', '#3fe06a'], ['Blue', '#143a86', '#7cf07a'], ['Amber', '#140b02', '#ffb52e', 1], ['White on blue', '#0a2a9c', '#ffffff', 1], ['Black on white', '#ffffff', '#111111'], ['Gray', '#c3c3bd', '#101a4c'], ['Plum', '#3a1740', '#ffd1f2'], ['Beach', '#0c5a5e', '#ffe9b8']];
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = a => '#' + a.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  const lum = h => { const a = rgb(h).map(v => (v /= 255) <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return a[0] * .2126 + a[1] * .7152 + a[2] * .0722; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  function readable(c, bg) { const to = contrast('#ffffff', bg) > contrast('#000000', bg) ? 255 : 0; for (let k = 0; k <= 1; k += .05) { const h = hex(rgb(c).map(v => v + (to - v) * k)); if (contrast(h, bg) >= 4.5) return h; } return to ? '#ffffff' : '#000000'; }
  let look = { bg: PRE[0][1], fg: PRE[0][2], one: false };
  function color(n) {
    look = n; const st = document.body.style, base = { w: contrast('#ffffff', n.bg) > 4.5 ? '#f3f6ef' : '#1c1c1c', t: '#62dfe2', y: '#f4e15c', p: '#ff9bd4', b: '#86a9ff' };
    st.setProperty('--glass', n.bg); st.setProperty('--g', n.fg); st.setProperty('--r', readable('#ff6152', n.bg));
    for (const k in base) st.setProperty('--' + k, n.one ? n.fg : readable(base[k], n.bg));
    document.body.classList.toggle('midbg', rgb(n.bg).every(v => v > 85 && v < 170)); // where an inverted cursor would vanish
    $('#cBg').value = n.bg; $('#cFg').value = n.fg; $('#cOne').checked = !!n.one;
    $('#cWarn').textContent = contrast(n.bg, n.fg) < 2.5 ? 'These two are close. The text will be hard to read.' : '';
    document.querySelectorAll('#presets button').forEach((b, i) => b.setAttribute('aria-pressed', PRE[i][1] === n.bg && PRE[i][2] === n.fg && !!PRE[i][3] === !!n.one));
  }
  const pickColor = n => { color(n); pref.set('colors', JSON.stringify(n)); };
  $('#presets').innerHTML = PRE.map(([n, bg, fg]) => `<button type="button" style="background:${bg};color:${fg}">${n}</button>`).join('');
  $('#presets').onclick = e => { const b = e.target.closest('button'); if (!b) return; const p = PRE[[...b.parentNode.children].indexOf(b)]; pickColor({ bg: p[1], fg: p[2], one: !!p[3] }); };
  for (const id of ['#cBg', '#cFg', '#cOne']) $(id).addEventListener('input', () => pickColor({ bg: $('#cBg').value, fg: $('#cFg').value, one: $('#cOne').checked }));
  $('#bColor').onclick = e => { e.currentTarget.blur(); $('#colors').showModal(); };
  $('#cClose').onclick = () => $('#colors').close();
  $('#colors').addEventListener('click', e => { if (e.target.id === 'colors') e.target.close(); });
  $('#colors').addEventListener('close', () => { if (document.activeElement) document.activeElement.blur(); });
  // The old terminal is green and has no color setup. The PC comes later and unlocks it.
  let now = '';
  function machine() {
    const s = M.S || A.saved(), kind = !s || s.pc === false ? 'terminal' : s.pc === true ? 'pc' : 'early'; // early: games saved before the PC existed
    if (kind === now) return;
    const moved = now && now !== 'pc' && kind === 'pc' && A.scr === 'NEWPC'; now = kind;
    document.body.classList.toggle('pc', kind === 'pc'); $('#bColor').hidden = kind === 'terminal';
    color(kind === 'terminal' ? { bg: PRE[0][1], fg: PRE[0][2], one: false } : moved && !pref.get('colors', '') ? { bg: PRE[1][1], fg: PRE[1][2], one: false } : savedLook());
    if (moved) { if (!pref.get('colors', '')) pref.set('colors', JSON.stringify(look)); const c = $('.crt').classList; c.add('swap'); setTimeout(() => { c.remove('swap'); if (A.scr === 'NEWPC' && !$('#colors').open) $('#colors').showModal(); }, 1900); }
    fit();
  }
  function savedLook() { try { const c = JSON.parse(pref.get('colors', '')); if (/^#[0-9a-f]{6}$/i.test(c.bg) && /^#[0-9a-f]{6}$/i.test(c.fg)) return c; } catch (e) { /* none saved */ } const p = PRE[pref.get('color', 'green') === 'blue' ? 1 : 0]; return { bg: p[1], fg: p[2], one: false }; }
  $('#bSound').onclick = e => { mode = { on: 'surf', surf: 'off', off: 'on' }[mode]; pref.set('sound', mode); soundLabel(); sea(); play('enter'); e.currentTarget.blur(); };
  addEventListener('pointerdown', () => { if (mode === 'surf' && !surf) sea(); }, { once: true });

  soundLabel();
  A.hasSave = !!A.saved(); if (A.hasSave) A.user = A.saved().user || 'DESK';
  T.mount($('#term')); A.draw(); setPad(pref.get('pad', coarse ? 'on' : 'off') === 'on'); machine(); fit(); render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})(globalThis);
