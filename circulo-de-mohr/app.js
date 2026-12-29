{
const M = Mohr;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (s) => (s === '' || s == null ? NaN : Number(String(s).trim().replace(',', '.')));
const { fmt, F } = M;
const RAD = Math.PI / 180;
const NS = 'http://www.w3.org/2000/svg';

const CAMPOS = ['u', 'conv', 'sx', 'sy', 'sz', 'txy', 'tyz', 'txz', 'th', 'nx', 'ny', 'nz', 'fy'];
const BASE = { u: 'MPa', conv: 'abajo', sx: '-20', sy: '90', sz: '0', txy: '60', tyz: '0', txz: '0', th: '30', nx: '', ny: '', nz: '', fy: '' };
const EJ = {
  hib: { modo: '2d', f: { sx: '-20', sy: '90', txy: '60', th: '30', fy: '' }, nota: 'σx = −20, σy = 90 y τxy = 60 MPa. Sale σ1 = 116,4 MPa con θp1 = 66,3° y σ2 = −46,4 MPa con θp2 = −23,7°. Arrastra el punto X′ por el círculo para ver cómo cambian las tensiones al girar.' },
  torsion: { modo: '2d', f: { sx: '0', sy: '0', txy: '50', th: '0', fy: '' }, nota: 'En la superficie de un eje a torsión solo hay cortante. El círculo está centrado en el origen: σ1 = τ y σ2 = −τ, a 45°. Por eso un material frágil (una tiza) rompe a torsión en hélice a 45°.' },
  uni: { modo: '2d', f: { sx: '100', sy: '0', txy: '0', th: '45', fy: '' }, nota: 'Tracción simple de 100 MPa. El cortante máximo es la mitad, 50 MPa, en planos a 45°: es el plano por el que deslizan los materiales dúctiles en el ensayo de tracción.' },
  eje: { modo: '2d', f: { sx: '120', sy: '0', txy: '-60', th: '0', fy: '275' }, nota: 'Punto de la superficie de un eje con σ = 120 MPa de flexión y τ = 60 MPa de torsión, de acero S275. σVM = √(σ² + 3τ²) = 158,7 MPa y n = 1,73 según von Mises.' },
  dep: { modo: '2d', f: { sx: '50', sy: '100', txy: '0', th: '0', fy: '' }, nota: 'Depósito cilíndrico de pared delgada (p = 2 MPa, r = 500 mm, t = 10 mm): tensión longitudinal pr/2t = 50 MPa y circunferencial pr/t = 100 MPa. El cortante máximo en el plano es solo 25 MPa, pero el absoluto es 50 MPa, fuera del plano: activa los tres círculos.' },
  tri: { modo: '3d', f: { sx: '50', sy: '-20', sz: '30', txy: '40', tyz: '-10', txz: '20', nx: '1', ny: '1', nz: '1', fy: '250' }, nota: 'Tensor completo con las seis componentes. Se resuelve la ecuación característica, se sacan las direcciones principales y se estudia el plano octaédrico n = (1, 1, 1).' },
  tri2: { modo: '3d', f: { sx: '80', sy: '-40', sz: '-30', txy: '25', tyz: '0', txz: '0', nx: '', ny: '', nz: '', fy: '' }, nota: 'Si τxz = τyz = 0, σz ya es principal y las otras dos salen del círculo del plano xy. Aquí σz = −30 MPa queda en medio.' },
};

let state, sol = null, texSrc = '', sel = null, arrastre = false;
// Qué enseña el dibujo en 2D: la construcción por pasos, el giro o todo a la vez (PDF). No es un dato: no se guarda
let ver = 'construir', paso = 0;
const DEF = () => ({ modo: '2d', f: { ...BASE }, op: { c3: false, ang: true, val: true }, vista: 'rot', vista3: 'dado', ej: 'hib' });
const guardar = () => { try { localStorage.setItem('mohr-v1', JSON.stringify(state)); } catch (e) { /* sin almacenamiento */ } };
function cargarEjemplo(n) {
  const e = EJ[n];
  state.modo = e.modo; state.f = { ...BASE, conv: state.f.conv, ...e.f }; state.ej = n;
  if (n === 'dep') state.op.c3 = true;
}
const UN = () => M.UNI[state.f.u] || 'MPa';
const limpio = (x) => String(parseFloat((+x).toFixed(4))).replace('.', ',');

// ---------- formulario ----------
function sincronizar() {
  const f = state.f, d3 = state.modo === '3d';
  document.querySelectorAll('[data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === state.modo)));
  document.querySelectorAll('.c3').forEach((e) => (e.hidden = !d3));
  document.querySelectorAll('.c2').forEach((e) => (e.hidden = d3));
  for (const k of CAMPOS) { const el = $(k); if (el && document.activeElement !== el) el.value = f[k] ?? ''; }
  if (document.activeElement !== $('txy3')) $('txy3').value = f.txy ?? '';
  const t = num(f.th); $('thr').value = isFinite(t) ? Math.max(-90, Math.min(90, t)) : 0;
  $('o-c3').checked = state.op.c3; $('o-ang').checked = state.op.ang; $('o-val').checked = state.op.val;
  const u = UN();
  for (const k of ['sx', 'sy', 'sz', 'txy', 'txy3', 'tyz', 'txz']) $(k).previousElementSibling.textContent = k.replace('3', '').replace(/^s/, 'σ').replace(/^t/, 'τ') + ' (' + u + ')';
  $('fy').previousElementSibling.textContent = 'Límite elástico fy (' + u + ')';
  $('mas-res').textContent = u + (f.fy ? ' · fy = ' + String(f.fy).replace('.', ',') : '');
  $('nota-ej').textContent = state.ej && EJ[state.ej] ? EJ[state.ej].nota : '';
}

function calcular() {
  const f = state.f;
  const c = { u: f.u, conv: f.conv, sx: num(f.sx), sy: num(f.sy), txy: num(f.txy), fy: num(f.fy) };
  if (state.modo === '2d') { c.th = f.th === '' ? 0 : num(f.th); sol = isFinite(c.th) ? M.plano(c) : { err: 'θ debe ser un número (en grados).' }; }
  else {
    Object.assign(c, { sz: num(f.sz), tyz: num(f.tyz), txz: num(f.txz) });
    const n = [f.nx, f.ny, f.nz];
    if (n.some((s) => s !== '')) c.n = n.map((s) => (s === '' ? 0 : num(s)));
    sol = M.triaxial(c);
  }
  if (sol.err) { $('error').textContent = sol.err; $('error').hidden = false; sol = null; }
  else $('error').hidden = true;
  guardar();
  pintar();
}

function pintar() {
  pintarKpis(); pintarTabla(); pintarPasos(); pintarVista(); pintarGuia(); dibujarTodo();
  $('avisos').textContent = sol ? sol.avisos.join(' ') : '';
}

// ---------- resultados ----------
function pintarKpis() {
  if (!sol) { $('kpis').innerHTML = ''; $('resumen').innerHTML = ''; return; }
  const u = `<i> ${esc(UN())}</i>`;
  const k = (v, t, cl = '') => `<div class="kpi ${cl}"><small>${t}</small><b>${v}</b></div>`;
  let h = '';
  if (sol.tipo === '2d') {
    h += k(F(sol.s1) + u, 'Tensión principal mayor, σ<sub>1</sub>', 'ac') + k(F(sol.s2) + u, 'Tensión principal menor, σ<sub>2</sub>') + k(fmt(sol.tp1, 2) + '<i>°</i>', 'Giro hasta σ<sub>1</sub>, θ<sub>p1</sub>');
    h += k(F(sol.R) + u, 'Cortante máximo' + (sol.fuera ? ' en el plano' : '') + ', τ<sub>máx</sub>');
    if (sol.fuera) h += k(F(sol.tabs) + u, 'Cortante máximo absoluto', 'mal');
  } else {
    h += k(F(sol.s1) + u, 'Principal mayor, σ<sub>1</sub>', 'ac') + k(F(sol.s2) + u, 'Principal intermedia, σ<sub>2</sub>') + k(F(sol.s3) + u, 'Principal menor, σ<sub>3</sub>') + k(F(sol.tabs) + u, 'Cortante máximo, τ<sub>máx</sub>');
  }
  h += k(F(sol.vm) + u, 'Tensión de von Mises');
  if (isFinite(sol.nvm)) h += k(fmt(sol.nvm, 2), 'Seguridad n, von Mises (Tresca ' + fmt(sol.ntr, 2) + ')', sol.nvm < 1 ? 'mal' : '');
  $('kpis').innerHTML = h;
  $('resumen').innerHTML = resumen();
}
// Lo que significan los números, en una frase
function resumen() {
  const s = sol, u = esc(UN()), q = (v) => `<b>${F(v)} ${u}</b>`, cero = (v) => Math.abs(v) <= 1e-9 * Math.max(Math.abs(s.s1), Math.abs(s.s2), 1e-9);
  if (s.tipo !== '2d') return `En este punto, las tensiones normales van de ${q(s.s3)} a ${q(s.s1)}, según la dirección en que se mire. El cortante llega como mucho a ${q(s.tabs)}.`;
  if (s.hid) return `La tensión es ${q(s.m)} en todas las direcciones y no hay cortante en ninguna: el círculo se queda en un punto.`;
  const cara = (t) => (Math.abs(t) < 0.05 ? 'en la propia cara x' : Math.abs(Math.abs(t) - 90) < 0.05 ? 'en la propia cara y' : `en la cara girada <b>${fmt(t, 1)}°</b>`);
  const may = cero(s.s1) ? 'No hay tracción en ninguna dirección' : s.s1 > 0 ? `La mayor tracción es de ${q(s.s1)}, ${cara(s.tp1)}` : `En todas las direcciones hay compresión; la más suave es de ${q(-s.s1)}`;
  const men = cero(s.s2) ? 'En la cara perpendicular la tensión es nula' : s.s2 < 0 ? `La mayor compresión es de ${q(-s.s2)}, ${cara(s.tp2)}` : `En la cara perpendicular la tracción baja a ${q(s.s2)}`;
  return `${may}. ${men}. El cortante en el plano llega como mucho a ${q(s.R)}, a 45° de esas caras.`;
}

// ---------- construcción por pasos y giro ----------
const PASOS = [
  { t: 'La cara x es un punto', f: (s, u) => `Cada cara del elemento se dibuja como un punto: hacia los lados su tensión normal $\\sigma$ y en vertical su cortante $\\tau$. La <span class="r">cara x</span> tiene $\\sigma_x = ${L(s.sx)}$ y $\\tau_{xy} = ${L(s.txy)}$ ${u}, así que es el punto <span class="r">X</span>.` },
  { t: 'La cara y es otro punto', f: (s, u) => `La <span class="o">cara y</span> tiene $\\sigma_y = ${L(s.sy)}$ ${u} y el mismo cortante con el signo cambiado, $${L(-s.txy)}$. Es el punto <span class="o">Y</span>. Siempre queda al otro lado del eje.` },
  { t: 'Une X con Y: ahí está el centro', f: (s, u) => `La línea corta el eje horizontal justo en la mitad, el centro del círculo: $$C = \\frac{\\sigma_x + \\sigma_y}{2} = \\frac{${L(s.sx)} + ${Lp(s.sy)}}{2} = ${L(s.m)}\\;\\text{${u}}$$` },
  { t: 'Abre el compás hasta X', f: (s, u) => `El radio es la distancia del centro a <span class="r">X</span>, la hipotenusa del triángulo gris: $$R = \\sqrt{(\\sigma_x - C)^2 + \\tau_{xy}^2} = \\sqrt{${Lp(s.sx - s.m)}^2 + ${Lp(s.txy)}^2} = ${L(s.R)}\\;\\text{${u}}$$ Los demás puntos del círculo son las otras caras posibles del elemento.` },
  { t: 'Los extremos son las tensiones principales', f: (s, u) => `Donde el círculo corta el eje no hay cortante. A la derecha está la tensión mayor y a la izquierda la menor: $$\\sigma_1 = C + R = ${L(s.s1)} \\qquad \\sigma_2 = C - R = ${L(s.s2)}\\;\\text{${u}}$$` },
  { t: 'Cuánto hay que girar el elemento', f: (s) => `En el círculo, de <span class="r">X</span> a $\\sigma_1$ hay $${L(Math.abs(2 * s.tp1), 1)}^\\circ$. El elemento gira la mitad: $$\\theta_{p1} = \\frac{${L(2 * s.tp1, 1)}^\\circ}{2} = ${L(s.tp1, 1)}^\\circ$$ ${Math.abs(s.tp1) < 0.05 ? 'Es cero: la cara x ya es principal.' : `Míralo girado en sentido ${s.tp1 > 0 ? 'antihorario' : 'horario'}: solo quedan tensiones normales.`}` },
  { t: 'El cortante máximo está arriba y abajo', f: (s, u) => `En los puntos <span class="t">más alto y más bajo</span> el cortante vale lo mismo que el radio, $\\tau_{\\text{máx}} = R = ${L(s.R)}$ ${u}. En el círculo están a 90° de las principales; en el elemento, a 45°.` },
];
const FUERA = { t: 'Cuidado: hay un cortante mayor fuera del plano', f: (s, u) => `Como $\\sigma_1$ y $\\sigma_2$ no tienen signos contrarios, la tercera tensión principal, $\\sigma_z = 0$, también cuenta. El círculo grande de trazos da el máximo de verdad: $$\\tau_{\\text{abs}} = \\frac{\\sigma_{\\text{máx}} - \\sigma_{\\text{mín}}}{2} = ${L(s.tabs)}\\;\\text{${u}}$$` };
function L(v, d) { return (d === undefined ? F(v) : fmt(v, d)).replace(',', '{,}').replace('−', '-'); }
function Lp(v) { return v < 0 ? `(${L(v)})` : L(v); }
const pasosGuia = () => (sol && sol.tipo === '2d' && sol.fuera ? [...PASOS, FUERA] : PASOS);
// texto con $fórmula$ y $$fórmula aparte$$; el resto es HTML propio
const conTex = (h) => h.replace(/\$\$([^$]+)\$\$|\$([^$]+)\$/g, (_, a, b) => (window.katex ? `${a ? '<span class="aparte">' : ''}${katex.renderToString((a ? '\\displaystyle ' : '') + (a || b), { throwOnError: false })}${a ? '</span>' : ''}` : esc(a || b)));
function pintarGuia() {
  const d2 = state.modo === '2d', P = pasosGuia(), u = esc(UN());
  $('guiado').hidden = !d2 || !sol;
  if (!d2 || !sol) return;
  document.querySelectorAll('[data-ver]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ver === ver)));
  const con = ver === 'construir' && !sol.hid;
  $('ver').hidden = sol.hid; $('pasitos').hidden = $('g-nav').hidden = !con; $('g-giro').hidden = con || sol.hid;
  if (sol.hid) { $('expl').innerHTML = '<h3>El círculo es un punto</h3><p>Las dos tensiones normales son iguales y no hay cortante, así que al girar el elemento no cambia nada.</p>'; return; }
  if (con) {
    paso = Math.max(0, Math.min(P.length - 1, paso));
    if ($('pasitos').childElementCount !== P.length) $('pasitos').innerHTML = P.map((_, i) => `<button type="button" data-paso="${i}">${i + 1}</button>`).join('');
    [...$('pasitos').children].forEach((b, i) => { b.className = i < paso ? 'hecho' : ''; b.title = P[i].t; b.setAttribute('aria-label', `Paso ${i + 1}: ${P[i].t}`); if (i === paso) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $('expl').innerHTML = `<h3>${paso + 1}. ${P[paso].t}</h3><p>${conTex(P[paso].f(sol, u))}</p>`;
    $('p-ant').setAttribute('aria-disabled', String(paso === 0));
    $('p-sig').textContent = paso === P.length - 1 ? 'Ahora gíralo tú' : 'Siguiente';
  } else {
    const r = sol.rot, q = Math.abs(r.txy) < 1e-6 * Math.max(sol.R, 1e-9) ? 'No hay cortante: es una cara principal.' : Math.abs(Math.abs(r.txy) - sol.R) < 1e-4 * sol.R ? 'El cortante es el máximo del plano.' : '';
    $('expl').innerHTML = `<h3>Cara girada ${fmt(sol.th, 1)}°</h3><p>${conTex(`El elemento gira $\\theta = ${L(sol.th, 1)}^\\circ$ y el punto <span class="b">X′</span> recorre el doble en el círculo, $2\\theta = ${L(2 * sol.th, 1)}^\\circ$. En esa cara hay $\\sigma_{x'} = ${L(r.sx)}$ y $\\tau_{x'y'} = ${L(r.txy)}$ ${u}. ${q}`)}</p>`;
  }
}
function irA(v, p) { ver = v; if (p !== undefined) paso = p; pintarGuia(); pintarLeyenda(); dibujarTodo(); }

const COL = { x: 'var(--red)', y: 'var(--ora)', p: 'var(--ink)', s: 'var(--teal)', r: 'var(--blue)', n: 'var(--ora)' };
function filas2d() {
  const s = sol, r = s.rot, th = s.th;
  const L = [
    { k: 'x', n: 'Cara x (punto X)', th: 0, s: s.sx, t: s.txy },
    { k: 'y', n: 'Cara y (punto Y)', th: 90, s: s.sy, t: -s.txy },
    { k: 'p', n: 'Principal σ₁', th: s.tp1, s: s.s1, t: 0 },
    { k: 'p', n: 'Principal σ₂', th: s.tp2, s: s.s2, t: 0 },
    { k: 's', n: 'Cortante máximo +', th: s.ts1, s: s.m, t: s.R },
    { k: 's', n: 'Cortante máximo −', th: s.ts2, s: s.m, t: -s.R },
  ];
  if (Math.abs(th) > 1e-12) L.push({ k: 'r', n: 'Cara x′ (girada θ)', th, s: r.sx, t: r.txy }, { k: 'r', n: 'Cara y′', th: M.n90(th + 90), s: r.sy, t: -r.txy });
  return L;
}
function pintarTabla() {
  const t = $('tab');
  if (!sol) { t.innerHTML = ''; return; }
  const u = esc(UN());
  if (sol.tipo === '2d') {
    $('t-tab').textContent = 'Planos';
    $('h-tab').textContent = 'Pulsa una fila para girar el elemento a ese plano. τ es el cortante en esa cara, con el convenio del elemento girado.';
    const th0 = sol.th;
    t.innerHTML = `<thead><tr><th>Plano</th><th>θ (°)</th><th>σ (${u})</th><th>τ (${u})</th></tr></thead><tbody>` + filas2d().map((f) =>
      `<tr data-th="${f.th}" class="${Math.abs(M.n90(f.th) - M.n90(th0)) < 1e-6 && f.k !== 'y' ? 'sel' : ''}"><td><i style="background:${COL[f.k]}"></i>${esc(f.n)}</td><td>${fmt(f.th, 2)}</td><td>${F(f.s)}</td><td>${F(f.t)}</td></tr>`).join('') + '</tbody>';
  } else {
    $('t-tab').textContent = 'Direcciones principales';
    $('h-tab').textContent = 'Cosenos directores l, m, n de cada dirección principal (cosenos de los ángulos con x, y, z).';
    const rows = sol.eig.map((e, i) => ({ n: `σ${'₁₂₃'[i]}`, s: e.v, t: 0, v: e.n, c: ['var(--red)', 'var(--ink)', 'var(--blue)'][i] }));
    if (sol.nTau) rows.push({ n: 'τ máx. absoluto', s: sol.C[2].c, t: sol.tabs, v: sol.nTau, c: 'var(--teal)' });
    if (sol.pl) rows.push({ n: 'Plano n', s: sol.pl.sn, t: sol.pl.tn, v: sol.pl.n, c: 'var(--ora)' });
    t.innerHTML = `<thead><tr><th>Dirección</th><th>σ (${u})</th><th>τ (${u})</th><th>l</th><th>m</th><th>n</th></tr></thead><tbody>` + rows.map((r) =>
      `<tr><td><i style="background:${r.c}"></i>${r.n}</td><td>${F(r.s)}</td><td>${F(r.t)}</td>${r.v.map((x) => `<td>${fmt(x, 4)}</td>`).join('')}</tr>`).join('') + '</tbody>';
  }
}
function inline(s) {
  return s.split('$').map((seg, k) => (k % 2 ? (window.katex ? katex.renderToString(seg, { throwOnError: false }) : esc(seg)) : esc(seg))).join('');
}
function pintarPasos() {
  if (!sol) { $('pasos').innerHTML = ''; texSrc = ''; return; }
  const K = window.katex;
  $('pasos').innerHTML = sol.pasos.map((s) => `<h4>${esc(s.t)}</h4>` + s.b.map((b) => b.p ? `<p>${inline(b.p)}</p>` : `<div class="eq">${K ? K.renderToString(b.eq, { displayMode: true, throwOnError: false }) : esc(b.eq)}</div>`).join('')).join('');
  texSrc = M.latex(sol, sol.tipo === '2d' ? 'Círculo de Mohr: tensión plana' : 'Círculo de Mohr: estado triaxial');
  $('tex-src').value = texSrc;
}
function pintarVista() {
  document.querySelector('.figs').classList.toggle('una', state.modo === '3d');
  if (state.modo === '3d') $('vista').innerHTML = [['dado', 'Tensiones dadas'], ['pr', 'Direcciones principales']].map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === state.vista3}">${t}</button>`).join('');
  $('t-mohr').textContent = state.modo === '2d' ? 'Círculo de Mohr' : 'Círculos de Mohr';
  pintarLeyenda();
}
function pintarLeyenda() {
  const g = ver !== 'construir';
  $('leg').innerHTML = state.modo === '2d'
    ? '<span class="lr">Cara x</span><span class="lo">Cara y</span>' + (g || paso >= 4 ? '<span class="ld">Principales</span>' : '') + (g || paso >= 6 ? '<span class="lt">Cortante máximo</span>' : '') + (g ? '<span class="lb">Caras giradas θ</span>' : '')
    : '<span class="lr">σ₁</span><span class="ld">σ₂</span><span class="lb">σ₃</span><span class="lt">τ máx. absoluto</span><span class="lo">Plano n</span>';
}

// ---------- SVG ----------
function el(tag, at, txt) {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (txt != null) e.textContent = txt;
  return e;
}
function ticks(lo, hi, n) {
  const span = hi - lo || 1, raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw)));
  const st = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => span / s <= n) || 10 * p;
  const out = []; for (let v = Math.ceil(lo / st) * st; v <= hi + 1e-9 * st; v += st) out.push(Math.abs(v) < st * 1e-9 ? 0 : v);
  return out;
}
function flecha(g, x1, y1, x2, y2, col, w = 2) {
  const L = Math.hypot(x2 - x1, y2 - y1); if (L < 3) return;
  const ux = (x2 - x1) / L, uy = (y2 - y1) / L, a = Math.min(8, L * 0.45);
  g.append(el('line', { x1, y1, x2: x2 - ux * a * 0.6, y2: y2 - uy * a * 0.6, stroke: col, 'stroke-width': w }));
  g.append(el('path', { d: `M${x2},${y2} L${x2 - ux * a - uy * a * 0.45},${y2 - uy * a + ux * a * 0.45} L${x2 - ux * a + uy * a * 0.45},${y2 - uy * a - ux * a * 0.45} Z`, fill: col }));
}
function texto(g, x, y, s, at = {}) {
  const t = el('text', { x, y, ...at }, s);
  g.append(t); return t;
}
// texto con fondo para que se lea encima de las líneas
function etiqueta(g, x, y, s, at = {}) {
  const t = texto(g, x, y, s, { 'paint-order': 'stroke', stroke: 'var(--bg)', 'stroke-width': 4, 'stroke-linejoin': 'round', ...at });
  return t;
}

let geo = null; // geometría del círculo para leer el puntero
function dibujarTodo() { dibujarMohr(); dibujarElemento(); }

function dibujarMohr() {
  const svg = $('sv-mohr');
  svg.innerHTML = '';
  if (!sol) { svg.setAttribute('height', 0); return; }
  const W = Math.max(280, svg.clientWidth || 600);
  const d2 = sol.tipo === '2d';
  const con = d2 && ver === 'construir' && !sol.hid, n = con ? paso : 99, c3 = !d2 || (con ? n >= 7 : state.op.c3);
  const sg = d2 && state.f.conv !== 'arriba' ? 1 : -1; // +τ hacia abajo en pantalla
  // extensión en datos
  const pts = d2 ? [sol.s1, sol.s2, 0, sol.sx, sol.sy] : [sol.s1, sol.s3, 0];
  let lo = Math.min(...pts), hi = Math.max(...pts);
  let te = d2 ? Math.max(sol.R, c3 || con ? sol.tabs : 0) : sol.tabs;
  const span0 = Math.max(hi - lo, 2 * te, 1e-9 + Math.max(Math.abs(lo), Math.abs(hi)) * 0.5, 1e-9);
  if (hi - lo < span0) { const mid = (hi + lo) / 2; lo = mid - span0 / 2; hi = mid + span0 / 2; }
  if (te < span0 * 0.15) te = span0 * 0.15;
  const pad = 40, padx = Math.min(88, W * 0.2);
  let k = (W - 2 * padx) / (hi - lo);
  let H = 2 * te * k + 2 * pad;
  const Hmax = Math.min(520, W * 0.8);
  if (H > Hmax) { H = Hmax; k = (H - 2 * pad) / (2 * te); }
  H = Math.max(240, H);
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const mid = (lo + hi) / 2;
  const X = (s) => W / 2 + (s - mid) * k;
  const Y = (t) => H / 2 + sg * t * k;
  geo = { X, Y, k, sg, W, H, mid };
  const g = el('g', {}); svg.append(g);

  // rejilla y ejes
  const sLo = mid - (W / 2) / k, sHi = mid + (W / 2) / k, tLim = (H / 2) / k;
  const tk = ticks(sLo + 8 / k, sHi - 8 / k, Math.max(3, Math.floor(W / 80)));
  const ttk = ticks(-tLim + 10 / k, tLim - 10 / k, Math.max(3, Math.floor(H / 70)));
  for (const v of tk) { g.append(el('line', { x1: X(v), x2: X(v), y1: 0, y2: H, stroke: 'var(--line)' })); }
  for (const v of ttk) { g.append(el('line', { x1: 0, x2: W, y1: Y(v), y2: Y(v), stroke: 'var(--line)' })); }
  const x0 = X(0), y0 = Y(0);
  g.append(el('line', { x1: 0, x2: W, y1: y0, y2: y0, stroke: 'var(--grey)', 'stroke-width': 1.2 }));
  if (x0 > 0 && x0 < W) g.append(el('line', { x1: x0, x2: x0, y1: 0, y2: H, stroke: 'var(--grey)', 'stroke-width': 1.2 }));
  for (const v of tk) if (Math.abs(X(v) - x0) > 2 || x0 < 0 || x0 > W) texto(g, X(v), H - 6, F2(v), { 'text-anchor': 'middle', fill: 'var(--grey)', style: 'fill:var(--grey);font-size:11px' });
  if (d2) { const yb = 14; texto(g, W - 6, sg > 0 ? yb : H - 22, 'tracción →', { 'text-anchor': 'end', style: 'fill:var(--grey);font-size:12px' }); texto(g, 6, sg > 0 ? yb : H - 22, '← compresión', { style: 'fill:var(--grey);font-size:12px' }); }
  const xt = x0 > 0 && x0 < W ? x0 : 4;
  for (const v of ttk) if (Math.abs(v) > 1e-12 && (sg > 0 ? Y(v) < H - 30 : Y(v) > 30)) texto(g, xt + 4, Y(v) + 4, F2(v), { style: 'fill:var(--grey);font-size:11px' });
  texto(g, W - 6, y0 - 6, `σ (${UN()})`, { 'text-anchor': 'end', style: 'font-weight:700' });
  texto(g, xt + 6, sg > 0 ? H - 6 : 14, d2 ? `τ positivo ${sg > 0 ? '↓' : '↑'}` : 'τ', { style: 'font-weight:700' });

  const circ = (c, r, at) => g.append(el('circle', { cx: X(c), cy: Y(0), r: Math.max(0.5, r * k), fill: 'none', ...at }));
  const punto = (s, t, col, r = 5) => g.append(el('circle', { cx: X(s), cy: Y(t), r, fill: col, stroke: 'var(--bg)', 'stroke-width': 1.5 }));
  const arco = (s0, s1, rr, col, lab) => { // ángulos en pantalla (grados, antihorario visual)
    if (Math.abs(s1 - s0) < 0.5) return;
    const cx = X(d2 ? sol.m : 0), cy = Y(0);
    const P = (a) => [cx + rr * Math.cos(a * RAD), cy - rr * Math.sin(a * RAD)];
    const [ax, ay] = P(s0), [bx, by] = P(s1);
    const large = Math.abs(s1 - s0) > 180 ? 1 : 0, sweep = s1 > s0 ? 0 : 1;
    g.append(el('path', { d: `M${ax},${ay} A${rr},${rr} 0 ${large} ${sweep} ${bx},${by}`, fill: 'none', stroke: col, 'stroke-width': 1.5 }));
    const [mx, my] = P((s0 + s1) / 2);
    const [ex, ey] = P(s1); const tg = (s1 > s0 ? 1 : -1);
    const ta = (s1 + tg * -6) * RAD;
    flecha(g, cx + rr * Math.cos(ta), cy - rr * Math.sin(ta), ex, ey, col, 1.5);
    etiqueta(g, mx + (mx - cx) * 0.25, my + (my - cy) * 0.25 + 4, lab, { 'text-anchor': 'middle', style: `fill:${col};font-weight:700` });
  };

  if (d2) {
    const s = sol;
    if (c3 && !s.hid) {
      const [a, b, cc] = s.pr;
      circ((a + cc) / 2, (a - cc) / 2, { stroke: 'var(--grey)', 'stroke-dasharray': '5 4' });
      circ((a + b) / 2, (a - b) / 2, { stroke: 'var(--grey)', 'stroke-dasharray': '5 4' });
      circ((b + cc) / 2, (b - cc) / 2, { stroke: 'var(--grey)', 'stroke-dasharray': '5 4' });
      if (s.fuera) punto((a + cc) / 2, -sg * s.tabs, 'var(--teal)', 3.5);
    }
    if (n >= 3) circ(s.m, s.R, { stroke: 'var(--ink)', 'stroke-width': 2.2 });
    else circ(s.m, s.R, { stroke: 'var(--line)', 'stroke-width': 2 }); // el círculo que se va a construir, apenas insinuado
    const linea = (s1, t1, s2, t2, at) => g.append(el('line', { x1: X(s1), y1: Y(t1), x2: X(s2), y2: Y(t2), ...at }));
    const lab = (sv, tv, txt, col) => {
      const dx = X(sv) - X(s.m), dy = Y(tv) - Y(0), Lg = Math.hypot(dx, dy) || 1;
      etiqueta(g, X(sv) + dx / Lg * 12, Y(tv) + dy / Lg * 12 + 4, txt, { 'text-anchor': dx >= 0 ? 'start' : 'end', style: `fill:${col};font-weight:700` });
    };
    // coordenadas de X y de Y sobre los ejes
    const cotas = (sv, tv, col) => {
      const at = { stroke: col, 'stroke-width': 1.5, 'stroke-dasharray': '4 3' };
      linea(sv, tv, sv, 0, at); if (x0 > 0 && x0 < W) linea(sv, tv, 0, tv, at);
      if (Math.abs(tv) > s.R * 0.08) etiqueta(g, X(sv), Y(0) + (Y(tv) > Y(0) ? -7 : 16), `σ = ${F(sv)}`, { 'text-anchor': 'middle', style: `fill:${col};font-weight:700` });
      if (Math.abs(sv) * k > 34 && Math.abs(tv) > 1e-12) etiqueta(g, (X(sv) + x0) / 2, Y(tv) + (Y(tv) > Y(0) ? 16 : -7), `τ = ${F(tv)}`, { 'text-anchor': 'middle', style: `fill:${col};font-weight:700` });
      else if (Math.abs(tv) > 1e-12) etiqueta(g, X(sv) + 10, (Y(tv) + Y(0)) / 2, `τ = ${F(tv)}`, { style: `fill:${col};font-weight:700` });
    };
    if (n === 0) cotas(s.sx, s.txy, 'var(--red)');
    if (n === 1) cotas(s.sy, -s.txy, 'var(--ora)');
    // diámetro XY
    if (n >= 2) linea(s.sx, s.txy, s.sy, -s.txy, { stroke: 'var(--grey)', 'stroke-width': n === 2 ? 2.4 : 1.5 });
    if (n === 3) { // triángulo del radio
      g.append(el('path', { d: `M${X(s.m)},${Y(0)} L${X(s.sx)},${Y(0)} L${X(s.sx)},${Y(s.txy)} Z`, fill: 'var(--line)', 'fill-opacity': 0.7, stroke: 'var(--grey)' }));
      linea(s.m, 0, s.sx, s.txy, { stroke: 'var(--red)', 'stroke-width': 3 });
      etiqueta(g, (X(s.m) + X(s.sx)) / 2 + 12, (Y(0) + Y(s.txy)) / 2, `R = ${F(s.R)}`, { style: 'fill:var(--red);font-weight:700' });
    }
    const rot = !con && Math.abs(s.th) > 1e-12;
    if (rot) linea(s.rot.sx, s.rot.txy, s.rot.sy, -s.rot.txy, { stroke: 'var(--blue)', 'stroke-width': 1.8 });
    // ángulos (en pantalla, desde el eje σ+)
    const angP = (sv, tv) => Math.atan2(-(Y(tv) - Y(0)), X(sv) - X(s.m)) / RAD;
    if ((state.op.ang || n === 5) && !s.hid) {
      const aX = angP(s.sx, s.txy);
      if (n === 5 || ver === 'todo') arco(aX, aX + sg * 2 * s.tp1, Math.min(s.R * k * 0.4, 60), 'var(--ink)', `2θp1 = ${fmt(2 * s.tp1, 1)}°`);
      if (rot) arco(aX, aX + sg * 2 * s.th, Math.min(s.R * k * 0.55, 80), 'var(--blue)', `2θ = ${fmt(2 * s.th, 1)}°`);
    }
    // puntos
    if (n >= 2) {
      punto(s.m, 0, n === 2 ? 'var(--ink)' : 'var(--grey)', n === 2 ? 6 : 3);
      etiqueta(g, X(s.m), Y(0) + (sg > 0 ? -9 : 18), n === 2 ? `C = ${F(s.m)}` : 'C', { 'text-anchor': 'middle', style: n === 2 ? 'font-weight:700' : 'fill:var(--grey)' });
    }
    if (n >= 6 && !s.hid) {
      const rr = n === 6 ? 7 : 4;
      punto(s.m, s.R, 'var(--teal)', rr); punto(s.m, -s.R, 'var(--teal)', rr);
      etiqueta(g, X(s.m) + 7, Y(-sg * s.R) - 8, `τmáx = ${F(s.R)}`, { style: 'fill:var(--teal);font-weight:700' });
    }
    if (n >= 4) {
      const rr = n === 4 || n === 5 ? 7 : 5;
      punto(s.s1, 0, 'var(--ink)', rr); if (n !== 5) punto(s.s2, 0, 'var(--ink)', rr);
      etiqueta(g, X(s.s1) + 8, Y(0) + 18, `σ1 = ${F(s.s1)}`, { style: 'font-weight:700' });
      etiqueta(g, X(s.s2) - 8, Y(0) + 18, `σ2 = ${F(s.s2)}`, { 'text-anchor': 'end', style: 'font-weight:700' });
    }
    punto(s.sx, s.txy, 'var(--red)', n === 0 ? 8 : 6); lab(s.sx, s.txy, 'X', 'var(--red)');
    if (n >= 1) { punto(s.sy, -s.txy, 'var(--ora)', n === 1 ? 8 : 6); lab(s.sy, -s.txy, 'Y', 'var(--ora)'); }
    if (n === 7) { const pr = s.pr; punto((pr[0] + pr[2]) / 2, -sg * s.tabs, 'var(--teal)', 7); etiqueta(g, X((pr[0] + pr[2]) / 2) + 9, Y(-sg * s.tabs) - 8, `τabs = ${F(s.tabs)}`, { style: 'fill:var(--teal);font-weight:700' }); }
    if (rot || ver === 'girar') { punto(s.rot.sy, -s.rot.txy, 'var(--blue)', 5); punto(s.rot.sx, s.rot.txy, 'var(--blue)', 9); if (rot) { lab(s.rot.sx, s.rot.txy, 'X′', 'var(--blue)'); lab(s.rot.sy, -s.rot.txy, 'Y′', 'var(--blue)'); } }
    if (sel) punto(sel.s, sel.t, 'var(--ora)', 6);
  } else {
    const s = sol;
    const [c12, c23, c13] = s.C;
    const fondo = el('g', {});
    fondo.append(el('circle', { cx: X(c13.c), cy: Y(0), r: c13.r * k, fill: 'var(--dome)', stroke: 'none' }));
    fondo.append(el('circle', { cx: X(c12.c), cy: Y(0), r: c12.r * k, fill: 'var(--bg)', stroke: 'none' }));
    fondo.append(el('circle', { cx: X(c23.c), cy: Y(0), r: c23.r * k, fill: 'var(--bg)', stroke: 'none' }));
    g.insertBefore(fondo, g.firstChild);
    for (const cc of s.C) circ(cc.c, cc.r, { stroke: 'var(--ink)', 'stroke-width': 1.8 });
    const cols = ['var(--red)', 'var(--ink)', 'var(--blue)'];
    s.pr.forEach((v, i) => { punto(v, 0, cols[i]); etiqueta(g, X(v), Y(0) + 18 + (i === 1 ? 14 : 0), `σ${'₁₂₃'[i]} = ${F(v)}`, { 'text-anchor': i === 0 ? 'start' : i === 2 ? 'end' : 'middle', style: `fill:${cols[i]};font-weight:700` }); });
    punto(c13.c, s.tabs, 'var(--teal)', 4.5);
    etiqueta(g, X(c13.c) + 8, Y(s.tabs) - 4, `τmáx = ${F(s.tabs)}`, { style: 'fill:var(--teal);font-weight:600' });
    s.caras.forEach((c, i) => { punto(c.s, c.t, 'var(--grey)', 3.5); etiqueta(g, X(c.s) + 6, Y(c.t) - 5, ['x', 'y', 'z'][i], { style: 'fill:var(--grey)' }); });
    if (s.pl) { punto(s.pl.sn, s.pl.tn, 'var(--ora)', 5.5); etiqueta(g, X(s.pl.sn) + 8, Y(s.pl.tn) + 4, 'n', { style: 'fill:var(--ora);font-weight:700' }); }
    if (sel) punto(sel.s, sel.t, 'var(--ora)', 4);
  }
  g.append(el('g', { class: 'hov' }));
}
const F2 = (v) => { const a = Math.abs(v); return a >= 1e4 ? fmt(v, 0) : String(parseFloat(v.toPrecision(4))).replace('.', ','); };

// ---------- elemento ----------
function dibujarElemento() {
  const svg = $('sv-el');
  svg.innerHTML = '';
  if (!sol) { svg.setAttribute('height', 0); return; }
  const W = Math.max(280, svg.clientWidth || 400);
  if (sol.tipo === '2d') return elemento2d(svg, W);
  return elemento3d(svg, W);
}
function elemento2d(svg, W) {
  const s = sol, con = ver === 'construir' && !s.hid;
  const sm = Math.max(1e-12, Math.abs(s.sx), Math.abs(s.sy), Math.abs(s.txy), Math.abs(s.s1), Math.abs(s.s2), s.R);
  const orig = { sx: s.sx, sy: s.sy, txy: s.txy };
  if (ver === 'todo') { // informe: el original y el girado, uno al lado del otro
    const H = Math.round(Math.min(340, Math.max(220, W * 0.62))), cw = W / 2;
    svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    dibujarCuadro(svg, cw / 2, H / 2 + 8, cw, H, 0, orig, sm, 'Original, θ = 0°', 0);
    svg.append(el('line', { x1: cw, x2: cw, y1: 10, y2: H - 10, stroke: 'var(--line)' }));
    dibujarCuadro(svg, cw + cw / 2, H / 2 + 8, cw, H, s.th, s.rot, sm, `Girado, θ = ${fmt(s.th, 1)}°`, 0);
    return;
  }
  const lado = innerWidth >= 1000 && geo, H = Math.round(lado ? Math.max(280, geo.H) : Math.min(300, Math.max(230, W * 0.62)));
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const th = con ? (paso === 5 ? s.tp1 : paso === 6 ? s.ts1 : 0) : s.th;
  const tit = con ? (paso === 5 ? `Girado ${fmt(th, 1)}°: principales` : paso === 6 ? `Girado ${fmt(th, 1)}°: cortante máximo` : 'El elemento, sin girar') : `Girado θ = ${fmt(th, 1)}°`;
  dibujarCuadro(svg, W / 2, H / 2 + 10, W, H, th, Math.abs(th) > 1e-9 ? M.girar(s.sx, s.sy, s.txy, th) : orig, sm, tit, 0,
    { foco: con ? ['x', 'y'][paso] : '', nombres: con && paso === 5 ? ['σ1', 'σ2'] : null, limpio: con && paso === 5, sombra: true });
}
function dibujarCuadro(svg, cx, cy, cw, H, th, st, sm, tit, y0, op = {}) {
  const g = el('g', {}); svg.append(g);
  const h = Math.min(cw, H) * 0.17, Lm = Math.min(cw, H) * 0.2;
  texto(g, cx, y0 + 18, tit, { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
  // ejes x, y de referencia
  const ax = Math.min(cw, H) * 0.44;
  g.append(el('line', { x1: cx, y1: cy, x2: cx + ax, y2: cy, stroke: 'var(--line)', 'stroke-width': 1 }));
  const recto = Math.abs(th) <= 1e-9; // sin girar, los nombres de las tensiones ya dicen cuál es cada eje
  g.append(el('line', { x1: cx, y1: cy, x2: cx, y2: cy - ax, stroke: 'var(--line)', 'stroke-width': 1 }));
  if (!recto) texto(g, cx + ax + 2, cy + 4, 'x', { style: 'fill:var(--grey)' });
  if (!recto) texto(g, cx - 5, cy - ax + 16, 'y', { style: 'fill:var(--grey)', 'text-anchor': 'end' });
  const c = Math.cos(th * RAD), s = Math.sin(th * RAD);
  const P = (u, w) => [cx + u * c - w * s, cy - (u * s + w * c)]; // coordenadas locales x', y' → pantalla
  const D = (u, w) => [u * c - w * s, -(u * s + w * c)];
  const girado = Math.abs(th) > 1e-9, no = op.nombres || (girado ? ['σx′', 'σy′'] : ['σx', 'σy']), apaga = (cara) => (op.foco && op.foco !== cara ? 0.25 : 1);
  if (girado && op.sombra) g.append(el('rect', { x: cx - h, y: cy - h, width: 2 * h, height: 2 * h, fill: 'none', stroke: 'var(--grey)', 'stroke-dasharray': '4 4' }));
  const esq = [P(-h, -h), P(h, -h), P(h, h), P(-h, h)];
  g.append(el('polygon', { points: esq.map((p) => p.join(',')).join(' '), fill: 'var(--soft)', stroke: 'var(--ink)', 'stroke-width': 1.8 }));
  // la cara x y la cara y llevan el color de su punto en el círculo
  [[P(h, -h), P(h, h), girado ? 'var(--blue)' : 'var(--red)', 'x'], [P(-h, h), P(h, h), girado ? 'var(--blue)' : 'var(--ora)', 'y']].forEach(([a, b, col, q]) => {
    if (!girado || q === 'x') g.append(el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: col, 'stroke-width': op.foco === q ? 7 : 4, opacity: apaga(q) }));
  });
  if (girado) {
    const [ex, ey] = P(ax * 0.98, 0);
    flecha(g, cx, cy, ex, ey, 'var(--blue)', 1.2);
    if (!op.nombres) texto(g, ex + 3, ey - 3, "x′", { style: 'fill:var(--blue);font-weight:700' });
    // arco θ
    const r = h * 0.55, a0 = 0, a1 = th;
    g.append(el('path', { d: `M${cx + r},${cy} A${r},${r} 0 0 ${th > 0 ? 0 : 1} ${cx + r * Math.cos(a1 * RAD)},${cy - r * Math.sin(a1 * RAD)}`, fill: 'none', stroke: 'var(--blue)', 'stroke-width': 1.2 }));
    void a0;
  }
  const len = (v) => (Math.abs(v) < sm * 1e-6 ? 0 : 10 + (Lm - 10) * Math.abs(v) / sm);
  const val = state.op.val;
  // normales: caras +x', -x', +y', -y'
  const caras = [[1, 0, st.sx], [-1, 0, st.sx], [0, 1, st.sy], [0, -1, st.sy]];
  caras.forEach(([nu, nw, sv], i) => {
    const L = len(sv); if (!L) return;
    const f = el('g', { opacity: apaga(i < 2 ? 'x' : 'y') }); g.append(f);
    const [fx, fy] = P(nu * (h + 3), nw * (h + 3)), [dx, dy] = D(nu, nw);
    const col = 'var(--ink)';
    if (sv > 0) flecha(f, fx + dx * 9, fy + dy * 9, fx + dx * (9 + L), fy + dy * (9 + L), col, 2.4);
    else flecha(f, fx + dx * (9 + L), fy + dy * (9 + L), fx + dx * 9, fy + dy * 9, col, 2.4);
    if (val && (i === 0 || i === 2)) {
      const tx = fx + dx * (L + 18), ty = fy + dy * (L + 18);
      const txt = `${no[i ? 1 : 0]} = ${F(sv)}`, an = txt.length * 7.2, dcha = dx > 0.6, tope = cx + cw / 2 - an - 2;
      etiqueta(f, dcha ? Math.min(tx, tope) : Math.max(cx - cw / 2 + an / 2, Math.min(cx + cw / 2 - an / 2, tx)), ty + (dcha && tx > tope ? 20 : 4), txt, { 'text-anchor': dcha ? 'start' : 'middle', style: 'font-weight:700;font-size:13px' });
    }
  });
  // cortantes: cara +x' hacia +y', -x' hacia -y', +y' hacia +x', -y' hacia -x' (si τ > 0)
  const t = st.txy, Lt = len(t) ? Math.min(1.6 * h, 8 + (1.6 * h - 8) * Math.abs(t) / sm) : 0;
  if (Lt) {
    const sh = [[1, 0, 0, 1], [-1, 0, 0, -1], [0, 1, 1, 0], [0, -1, -1, 0]];
    sh.forEach(([nu, nw, du, dw], i) => {
      const off = h + 9;
      const [mx, my] = P(nu * off, nw * off), [dx, dy] = D(du * Math.sign(t), dw * Math.sign(t));
      flecha(op.foco ? g.appendChild(el('g', { opacity: apaga(i < 2 ? 'x' : 'y') })) : g, mx - dx * Lt / 2, my - dy * Lt / 2, mx + dx * Lt / 2, my + dy * Lt / 2, 'var(--teal)', 2.2);
      if (val && i === 0) {
        // en la esquina de la cara x más alejada del rótulo de σx′
        const [tx, ty] = P(off + 10, girado ? -h * 0.95 : (Math.sign(t) || 1) * h * 0.85);
        etiqueta(g, tx, ty + (girado ? 10 : 4), (girado ? 'τ = ' : 'τxy = ') + F(t), { style: 'fill:var(--teal);font-weight:700;font-size:13px', opacity: apaga('x'), 'text-anchor': girado && D(1, 0)[1] > 0.5 ? 'end' : 'start' });
      }
    });
  }
}
function elemento3d(svg, W) {
  const s = sol, H = Math.round(Math.min(420, Math.max(300, W * 0.75)));
  svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const g = el('g', {}); svg.append(g);
  const cx = W / 2, cy = H / 2 + 14, sc = Math.min(W * 0.8, H) * 0.3;
  // proyección oblicua: x hacia abajo a la izquierda, y a la derecha, z arriba
  const ex = [-0.62, 0.42], ey = [1, 0], ez = [0, -1];
  const P = (x, y, z) => [cx + sc * (x * ex[0] + y * ey[0] + z * ez[0]), cy + sc * (x * ex[1] + y * ey[1] + z * ez[1])];
  const D = (x, y, z) => { const a = [x * ex[0] + y * ey[0] + z * ez[0], x * ex[1] + y * ey[1] + z * ez[1]]; const L = Math.hypot(...a) || 1; return [a[0] / L, a[1] / L]; };
  if (state.vista3 === 'pr') {
    texto(g, W / 2, 18, 'Direcciones principales', { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
    const A = 1.5;
    [['x', [A, 0, 0]], ['y', [0, A, 0]], ['z', [0, 0, A]]].forEach(([n, v]) => {
      const [x2, y2] = P(...v); flecha(g, cx, cy, x2, y2, 'var(--grey)', 1); texto(g, x2 + 4, y2 + 4, n, { style: 'fill:var(--grey)' });
    });
    const cols = ['var(--red)', 'var(--ink)', 'var(--blue)'];
    s.eig.forEach((e, i) => {
      const [x2, y2] = P(...e.n.map((x) => x * 1.25));
      const [x1, y1] = P(...e.n.map((x) => -x * 1.25));
      g.append(el('line', { x1, y1, x2: cx, y2: cy, stroke: cols[i], 'stroke-width': 1.4, 'stroke-dasharray': '4 3' }));
      flecha(g, cx, cy, x2, y2, cols[i], 2.4);
      etiqueta(g, x2 + 5, y2 - 4, `σ${'₁₂₃'[i]} = ${F(e.v)}`, { style: `fill:${cols[i]};font-weight:700` });
    });
    texto(g, 8, H - 10, 'Las líneas discontinuas son el sentido opuesto (misma dirección).', { style: 'fill:var(--grey);font-size:11px' });
    return;
  }
  texto(g, W / 2, 18, 'Tensiones en las caras visibles', { 'text-anchor': 'middle', style: 'font-weight:700;font-size:13px' });
  const h = 0.5;
  const V = (a, b, c) => P(a * h, b * h, c * h);
  const cara = (pts, f) => g.append(el('polygon', { points: pts.map((p) => V(...p).join(',')).join(' '), fill: f, stroke: 'var(--ink)', 'stroke-width': 1.6 }));
  cara([[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]], 'var(--soft)');
  cara([[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], 'var(--soft)');
  cara([[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], 'var(--soft)');
  const T = s.T, sm = Math.max(1e-12, ...T.flat().map(Math.abs));
  const Lm = 1.0;
  const len = (v) => (Math.abs(v) < sm * 1e-6 ? 0 : 0.3 + (Lm - 0.3) * Math.abs(v) / sm);
  const val = state.op.val;
  const ejes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const nom = ['x', 'y', 'z'];
  for (let i = 0; i < 3; i++) {
    const c0 = ejes[i].map((x) => x * h);
    for (let j = 0; j < 3; j++) {
      const v = T[i][j], L = len(v); if (!L) continue;
      const d = ejes[j].map((x) => x * Math.sign(v) * L);
      let a, b;
      if (i === j) { // normal: sale si tracción, entra si compresión
        const base = ejes[i].map((x) => x * (h + 0.04));
        if (v > 0) { a = base; b = base.map((x, k) => x + d[k]); }
        else { a = base.map((x, k) => x - d[k]); b = base; }
        const [x1, y1] = P(...a), [x2, y2] = P(...b);
        const col = v > 0 ? 'var(--red)' : 'var(--blue)';
        flecha(g, x1, y1, x2, y2, col, 2);
        if (val) { const tip = v > 0 ? [x2, y2] : [x1, y1]; const dd = D(...ejes[i]); etiqueta(g, tip[0] + dd[0] * 10, tip[1] + dd[1] * 10 + 4, `σ${nom[i]} ${F(v)}`, { 'text-anchor': dd[0] < -0.3 ? 'end' : dd[0] > 0.3 ? 'start' : 'middle', style: `fill:${col};font-weight:600;font-size:11px` }); }
      } else { // cortante, sobre la cara, centrado y algo desplazado según j
        const off = ejes.find((_, k) => k !== i && k !== j).map((x) => x * h * 0.45);
        a = c0.map((x, k) => x + off[k] - d[k] / 2); b = c0.map((x, k) => x + off[k] + d[k] / 2);
        const [x1, y1] = P(...a), [x2, y2] = P(...b);
        flecha(g, x1, y1, x2, y2, 'var(--teal)', 1.8);
        if (val) etiqueta(g, x2 + 4, y2 + (y2 > y1 ? 12 : -4), `τ${nom[i]}${nom[j]} ${F(v)}`, { style: 'fill:var(--teal);font-weight:600;font-size:11px' });
      }
    }
  }
  const [ox, oy] = [24, H - 24];
  [['x', ex], ['y', ey], ['z', ez]].forEach(([n, e]) => { flecha(g, ox, oy, ox + e[0] * 26, oy + e[1] * 26, 'var(--grey)', 1); texto(g, ox + e[0] * 32 - 3, oy + e[1] * 32 + 4, n, { style: 'fill:var(--grey)' }); });
}

// ---------- lectura y arrastre en el círculo ----------
function thDesde(ev) {
  if (!sol || sol.tipo !== '2d' || !geo || sol.hid) return null;
  const r = $('sv-mohr').getBoundingClientRect();
  const sx = (ev.clientX - r.left) * geo.W / r.width, sy = (ev.clientY - r.top) * geo.H / r.height;
  const ds = (sx - geo.X(sol.m)) / geo.k, dt = (sy - geo.Y(0)) / (geo.k * geo.sg);
  return M.n90(sol.tp1 + 0.5 * Math.atan2(-dt, ds) / RAD);
}
function leer(ev) {
  const lect = $('lect');
  if (!sol || !geo) return;
  const r = $('sv-mohr').getBoundingClientRect();
  const px = (ev.clientX - r.left) * geo.W / r.width, py = (ev.clientY - r.top) * geo.H / r.height;
  const hov = $('sv-mohr').querySelector('.hov'); if (!hov) return;
  hov.innerHTML = '';
  const u = esc(UN());
  if (sol.tipo === '2d') {
    if (sol.hid) { lect.hidden = true; return; }
    let th = thDesde(ev);
    if (arrastre) th = Math.round(th * 2) / 2;
    const st = M.girar(sol.sx, sol.sy, sol.txy, th);
    hov.append(el('line', { x1: geo.X(sol.m), y1: geo.Y(0), x2: geo.X(st.sx), y2: geo.Y(st.txy), stroke: 'var(--grey)', 'stroke-dasharray': '4 3' }));
    hov.append(el('circle', { cx: geo.X(st.sx), cy: geo.Y(st.txy), r: 5, fill: 'var(--grey)' }));
    lect.innerHTML = `<b>θ = ${fmt(th, 1)}°</b><br>σ<sub>x′</sub> = ${F(st.sx)} ${u}<br>τ<sub>x′y′</sub> = ${F(st.txy)} ${u}<br>σ<sub>y′</sub> = ${F(st.sy)} ${u}<br><span style="color:var(--grey)">${arrastre ? 'Suelta para fijar θ' : 'Pulsa o arrastra para girar'}</span>`;
  } else {
    const s = (px - geo.W / 2) / geo.k + geo.mid, t = -(py - geo.H / 2) / (geo.k * geo.sg);
    lect.innerHTML = `σ = ${F(s)} ${u}<br>τ = ${F(Math.abs(t))} ${u}`;
  }
  lect.hidden = false;
}
const svM = $('sv-mohr');
svM.addEventListener('pointermove', (ev) => { leer(ev); if (arrastre) fijarTh(thDesde(ev)); });
svM.addEventListener('pointerleave', () => { if (!arrastre) { $('lect').hidden = true; const h = svM.querySelector('.hov'); if (h) h.innerHTML = ''; } });
// Con el dedo solo se arrastra desde el punto X′: el resto del dibujo deja desplazar la página
function cercaDeX(ev) {
  if (!sol || sol.tipo !== '2d' || sol.hid || !geo) return false;
  const r = svM.getBoundingClientRect();
  return Math.hypot((ev.clientX - r.left) * geo.W / r.width - geo.X(sol.rot.sx), (ev.clientY - r.top) * geo.H / r.height - geo.Y(sol.rot.txy)) < 32;
}
svM.addEventListener('touchstart', (ev) => { if (ev.touches.length === 1 && cercaDeX(ev.touches[0])) ev.preventDefault(); }, { passive: false });
svM.addEventListener('click', (ev) => { if (ev.pointerType === 'touch') { fijarTh(thDesde(ev)); $('lect').hidden = true; } });
svM.addEventListener('pointerdown', (ev) => {
  if (!sol || sol.tipo !== '2d' || sol.hid) return;
  if (ev.pointerType === 'touch' && !cercaDeX(ev)) return;
  arrastre = true; try { svM.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura */ }
  fijarTh(thDesde(ev)); leer(ev);
});
const soltar = () => { if (arrastre) { arrastre = false; $('lect').hidden = true; } };
svM.addEventListener('pointerup', soltar); svM.addEventListener('pointercancel', soltar);
function fijarTh(th, exacto) {
  if (th == null || !isFinite(th)) return;
  if (!exacto) th = Math.round(th * 2) / 2;
  const cambia = ver !== 'girar'; ver = 'girar';
  const nuevo = limpio(th);
  if (nuevo === state.f.th) { if (cambia) irA('girar'); return; }
  state.f.th = nuevo; state.ej = '';
  $('th').value = nuevo; $('thr').value = th; $('nota-ej').textContent = '';
  calcular();
}

// ---------- eventos ----------
document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
  state.modo = b.dataset.modo; state.ej = ''; sel = null; sincronizar(); calcular();
}));
for (const k of CAMPOS) {
  const e = $(k);
  e.addEventListener(e.tagName === 'SELECT' ? 'change' : 'input', () => {
    state.f[k] = e.value; state.ej = '';
    if (k === 'th') { const t = num(e.value); if (isFinite(t)) $('thr').value = Math.max(-90, Math.min(90, t)); }
    if (e.tagName === 'SELECT') sincronizar(); else $('nota-ej').textContent = '';
    calcular();
  });
}
$('txy3').addEventListener('input', (ev) => { state.f.txy = ev.target.value; state.ej = ''; $('nota-ej').textContent = ''; calcular(); });
$('ver').addEventListener('click', (ev) => { const b = ev.target.closest('[data-ver]'); if (b) irA(b.dataset.ver); });
$('pasitos').addEventListener('click', (ev) => { const b = ev.target.closest('[data-paso]'); if (b) irA('construir', +b.dataset.paso); });
$('p-ant').addEventListener('click', () => { if (paso > 0) irA('construir', paso - 1); });
$('p-sig').addEventListener('click', () => { if (paso < pasosGuia().length - 1) irA('construir', paso + 1); else { irA('girar'); $('thr').focus({ preventScroll: true }); } });
$('g-giro').addEventListener('click', (ev) => { const b = ev.target.closest('[data-ir]'); if (b && sol) fijarTh(b.dataset.ir === 'p' ? sol.tp1 : b.dataset.ir === 's' ? sol.ts1 : 0, true); });
$('thr').addEventListener('input', (ev) => { state.f.th = limpio(+ev.target.value); state.ej = ''; $('th').value = state.f.th; calcular(); });
$('ej').addEventListener('change', (ev) => { if (!ev.target.value) return; const n = ev.target.value; X.cambiar(() => { cargarEjemplo(n); sel = null; sincronizar(); calcular(); }, true); ev.target.value = ''; });
for (const k of ['c3', 'ang', 'val']) $('o-' + k).addEventListener('change', (ev) => { state.op[k] = ev.target.checked; guardar(); dibujarTodo(); });
$('vista').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-v]'); if (!b) return;
  state.vista3 = b.dataset.v;
  guardar(); pintarVista(); dibujarElemento();
});
$('tab').addEventListener('click', (ev) => {
  const tr = ev.target.closest('tr[data-th]'); if (!tr) return;
  fijarTh(+tr.dataset.th, true);
});
$('copiar-tex').addEventListener('click', async (ev) => {
  ev.preventDefault(); ev.stopPropagation();
  const b = ev.currentTarget;
  try { await navigator.clipboard.writeText(texSrc); b.textContent = 'Copiado'; setTimeout(() => (b.textContent = 'Copiar LaTeX'), 1500); }
  catch (e) { const t = $('tex-src'); t.hidden = false; t.focus(); t.select(); b.textContent = 'Selecciona y copia'; }
});
const ro = new ResizeObserver(() => dibujarTodo());
ro.observe(svM);

// ---------- informe en PDF, enlace y copia de los datos ----------
const valida = (d) => !!(d && d.f && typeof d.f === 'object' && ['2d', '3d'].includes(d.modo) && CAMPOS.every((k) => d.f[k] === undefined || typeof d.f[k] === 'string')
  && (d.f.u === undefined || M.UNI[d.f.u]) && ['abajo', 'arriba', undefined].includes(d.f.conv));
Informe.boton($('acciones'), () => {
  if (!sol) return 'Corrige los datos antes de exportar.';
  const f = state.f, u = esc(UN()), d3 = sol.tipo === '3d' || state.modo === '3d', v = (k) => esc(String(f[k]).replace('.', ','));
  const filas = [['Estado', d3 ? 'Triaxial (3D)' : 'Tensión plana'],
    ['Tensiones', (d3 ? ['sx', 'sy', 'sz', 'txy', 'tyz', 'txz'] : ['sx', 'sy', 'txy']).map((k) => `${k[0] === 's' ? 'σ' : 'τ'}<sub>${k.slice(1)}</sub> = ${v(k)} ${u}`).join(' · ')]];
  if (!d3) filas.push(['Giro', `θ = ${v('th') || '0'}° (antihorario)`]);
  else if (f.nx || f.ny || f.nz) filas.push(['Plano n', `(${['nx', 'ny', 'nz'].map((k) => v(k) || '0').join('; ')})`]);
  if (f.fy) filas.push(['Límite elástico', `f<sub>y</sub> = ${v('fy')} ${u}`]);
  return {
    titulo: 'Círculo de Mohr', nombre: `mohr-${state.modo}`, pie: 'la calculadora del círculo de Mohr', filas,
    kpis: [$('kpis')], tablas: [[$('t-tab').textContent, $('tab')]],
    figuras: [[() => entero(svM), $('t-mohr').textContent], [() => entero($('sv-el')), 'Elemento']], tituloFiguras: 'Dibujos',
    pasos: [['Resolución paso a paso', $('pasos')]],
  };
});
// Para el informe se dibuja todo a la vez, aunque en pantalla se esté en un paso de la construcción
function entero(sv) {
  const v = ver; ver = 'todo';
  try { dibujarTodo(); return Informe.dibujo(sv, 600); } finally { ver = v; dibujarTodo(); }
}
const X = Extras.iniciar({ clave: 'mohr-v1', barra: $('acciones'), estado: () => state, valido: valida, poner: (d) => { sel = null; start(d); }, huella: (d) => ({ modo: d.modo, f: d.f }) });

function start(d) {
  state = DEF();
  if (!d || !d.f) { try { d = JSON.parse(localStorage.getItem('mohr-v1') || 'null'); } catch (e) { d = null; } if (!valida(d)) d = null; }
  if (d && d.f) Object.assign(state, { modo: d.modo === '3d' ? '3d' : '2d', f: { ...BASE, ...d.f }, op: { ...state.op, ...(d.op || {}) }, vista: d.vista || 'rot', vista3: d.vista3 || 'dado', ej: d.ej || '' });
  else cargarEjemplo('hib');
  // un ejemplo guardado sin tocar no cuenta como datos propios
  const e = EJ[state.ej];
  if (e && e.modo === state.modo && JSON.stringify(state.f) === JSON.stringify({ ...BASE, conv: state.f.conv, ...e.f })) X.marcarEjemplo();
  if (state.f.fy && state.modo === '2d') $('mas').open = true;
  sincronizar(); calcular();
}
window.claude?.hot?.snapshot?.(() => state);
function probarEjemplo() { const e = $('ej'); e.value = 'hib'; e.dispatchEvent(new Event('change')); }
$('probar').addEventListener('click', () => { probarEjemplo(); document.querySelector('.calc').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
if (/[?&]ejemplo\b/.test(location.search)) setTimeout(probarEjemplo, 80);
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
}
