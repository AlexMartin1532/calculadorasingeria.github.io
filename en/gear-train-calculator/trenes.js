// Generado desde /trenes-de-engranajes/trenes.js con herramientas/idiomas: no editar a mano
// Trenes de engranajes: etapas ordinarias y planetarias conectadas entre sí por ejes.
// Cada etapa es una ecuación lineal entre las velocidades de sus ejes, así que valen las cadenas,
// las ramas y los lazos (por ejemplo, un planetario con dos entradas unidas al mismo motor).
// Sin DOM. Necesita ../calculadora-engranajes/engranajes.js (formato). Velocidades en rpm.
(function (g) {
  const X = String.raw, { N, F } = g.Engranajes;
  const lx = (s) => s.replace(/,/g, '{,}');
  const L = (x, d) => lx(N(x, d)), LF = (x) => lx(F(x));
  const Lp = (x, d) => (x < 0 && N(x, d) !== '0' ? `(${L(x, d)})` : L(x, d));
  const ROM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const nE = (e) => `n_{\\mathrm{${ROM[e]}}}`, TE = (e) => `T_{\\mathrm{${ROM[e]}}}`;
  const lista = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  // Resuelve A·x = b. Devuelve { x, libres, mal }
  function lineal(A, b, n) {
    const M = A.map((f, i) => { const e = Math.max(...f.map(Math.abs)) || 1; return [...f.map((v) => v / e), b[i] / e]; }), piv = [];
    let r = 0;
    for (let c = 0; c < n && r < M.length; c++) {
      let p = r; for (let i = r + 1; i < M.length; i++) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      if (Math.abs(M[p][c]) < 1e-10) continue;
      [M[p], M[r]] = [M[r], M[p]];
      const d = M[r][c]; for (let k = c; k <= n; k++) M[r][k] /= d;
      for (let i = 0; i < M.length; i++) if (i !== r && M[i][c]) { const q = M[i][c]; for (let k = c; k <= n; k++) M[i][k] -= q * M[r][k]; }
      piv.push(c); r++;
    }
    const esc = Math.max(1, ...b.map(Math.abs));
    const mal = M.slice(r).some((f) => Math.abs(f[n]) > 1e-8 * esc), x = Array(n).fill(0);
    piv.forEach((c, i) => { x[c] = M[i][n]; });
    return { x, libres: n - r, mal };
  }

  // Términos [eje, coeficiente] de la ecuación de cada etapa; eje 0 = parado
  const terminos = (e) => (e.t === 'plan' ? [[e.s, e.zs], [e.r, e.zr], [e.c, -(e.zs + e.zr)]] : [[e.a, e.za], [e.b, e.t === 'int' ? -e.zb : e.zb]]);
  const moviles = (e) => terminos(e).map((t) => t[0]).filter(Boolean);
  const dist = (e) => e.m * (e.t === 'int' ? e.zb - e.za : e.za + e.zb) / 2;

  function validar(c) {
    if (!c.el.length) return 'Add at least one stage.';
    const ent = (q) => Number.isInteger(q) && q >= 5 && q <= 400;
    for (let j = 0; j < c.el.length; j++) {
      const e = c.el[j], k = `Stage ${j + 1}: `;
      if (!(e.m > 0 && e.m <= 100)) return k + 'the module must be between 0 and 100 mm.';
      if (e.t === 'plan') {
        if (!ent(e.zs) || !ent(e.zr)) return k + 'the teeth must be integers between 5 and 400.';
        if (e.zr - e.zs < 10) return k + 'the ring must have at least 10 teeth more than the sun so that the planets fit.';
        if ((e.zr - e.zs) % 2) return k + `the planets would have ${N((e.zr - e.zs) / 2, 1)} teeth. The difference between ring and sun must be even.`;
        if (!(Number.isInteger(e.N) && e.N >= 1 && e.N <= 8)) return k + 'the number of planets must be an integer between 1 and 8.';
        const mv = moviles(e);
        if (mv.length < 2) return k + 'only one of the three elements of the planetary set can be fixed.';
        if (new Set(mv).size < mv.length) return k + 'two elements of the planetary set are on the same shaft: it would all turn as a block. Use different shafts.';
      } else {
        if (!ent(e.za) || !ent(e.zb)) return k + 'the teeth must be integers between 5 and 400.';
        if (e.a === e.b) return k + 'both gears are on the same shaft. Choose different shafts.';
        if (e.t === 'int' && e.zb < e.za + 8) return k + 'the internal ring needs at least 8 teeth more than the pinion.';
      }
    }
    return '';
  }

  function resolver(c) {
    const err = validar(c); if (err) return { err };
    const { el, ent, sal } = c;
    const ejes = [...new Set(el.flatMap(moviles))].sort((a, b) => a - b), ix = new Map(ejes.map((e, i) => [e, i])), n = ejes.length;
    const nk = c.nk;
    for (const k of nk) {
      if (!ix.has(k.e)) return { err: `You give the speed of shaft ${ROM[k.e]}, but no stage uses that shaft.` };
      if (!Number.isFinite(k.n)) return { err: `Enter the speed of shaft ${ROM[k.e]} in rpm. If you only want the ratio, enter 1.` };
    }
    if (new Set(nk.map((k) => k.e)).size < nk.length) return { err: 'You have given two speeds for the same shaft.' };
    if (!ix.has(ent) || !ix.has(sal)) return { err: 'Choose as input and output shafts that belong to some stage.' };
    const fila = (ts) => { const f = Array(n).fill(0); for (const [e, z] of ts) if (e) f[ix.get(e)] += z; return f; };
    const A = el.map((e) => fila(terminos(e))), cero = A.map(() => 0);
    const gl = lineal(A, cero, n).libres;
    if (!gl) return { err: 'The train is locked: with those connections no shaft can turn. Remove a stage or change a shaft.' };
    const R = lineal([...A, ...nk.map((k) => fila([[k.e, 1]]))], [...cero, ...nk.map((k) => k.n)], n);
    if (R.mal) return { err: 'The known speeds contradict each other. With the current stages, remove one of them.' };
    if (R.libres) return { err: `${gl === 1 ? 'One known speed is missing' : `The train has ${gl} degrees of freedom, so ${gl} independent known speeds are needed`}. Add another one under “Known speeds” or hold one element of a planetary set fixed.`, gl };
    const v = new Map([[0, 0]]); ejes.forEach((e, i) => v.set(e, Math.abs(R.x[i]) < 1e-9 ? 0 : R.x[i]));
    if (ejes.every((e) => v.get(e) === 0)) return { err: 'With those speeds nothing moves.' };

    // numeración de las ruedas: la misma rueda en un eje (mismos dientes y módulo) se cuenta una vez
    const ruedas = [], num = new Map();
    const rueda = (eje, z, m, tipo) => { const k = [eje, z, m, tipo].join(); if (!num.has(k)) { num.set(k, ruedas.length + 1); ruedas.push({ n: ruedas.length + 1, eje, z, m, tipo }); } return num.get(k); };
    const et = el.map((e, j) => {
      const q = { ...e, j };
      if (e.t !== 'plan') Object.assign(q, { ra: rueda(e.a, e.za, e.m, 'ext'), rb: rueda(e.b, e.zb, e.m, e.t), i: (e.t === 'int' ? 1 : -1) * e.zb / e.za, dist: dist(e) });
      else { q.zp = (e.zr - e.zs) / 2; q.np = v.get(e.c) - (v.get(e.s) - v.get(e.c)) * e.zs / q.zp; q.montaje = (e.zs + e.zr) % e.N === 0; q.vecinos = e.N < 2 || (e.zs + q.zp) * Math.sin(Math.PI / e.N) > q.zp + 2; }
      return q;
    });
    const s = { c, et, ejes, v, gl, ruedas, ent, sal, avisos: [], pasos: [] };
    s.i = v.get(sal) ? v.get(ent) / v.get(sal) : NaN;
    s.camino = camino(s);
    redactar(s);
    pares(s);
    avisar(s);
    return s;
  }

  // Etapas que hay que atravesar de la entrada a la salida, si solo hay un recorrido posible
  function camino(s) {
    if (s.gl !== 1 || s.et.some((e) => moviles(e).length !== 2) || s.ejes.length !== s.et.length + 1) return null;
    const de = new Map([[s.ent, null]]), cola = [s.ent];
    while (cola.length) {
      const x = cola.shift();
      for (const e of s.et) { const m = moviles(e); if (!m.includes(x)) continue; const y = m[0] === x ? m[1] : m[0]; if (!de.has(y)) { de.set(y, { x, e }); cola.push(y); } }
    }
    if (!de.has(s.sal)) return null;
    const p = []; for (let y = s.sal; de.get(y); y = de.get(y).x) p.unshift({ e: de.get(y).e, x: de.get(y).x, y });
    return p.every((q) => s.v.get(q.x) && s.v.get(q.y)) ? p : null;
  }

  function redactar(s) {
    let sec; const { et, v, ent, sal, c } = s, U = '\\,\\mathrm{rpm}';
    const P = (t) => { sec = { t, b: [] }; s.pasos.push(sec); }, p = (q) => sec.b.push({ p: q }), eq = (q) => sec.b.push({ eq: q });
    P('Setup');
    p('Shafts are named with Roman numerals and gears with ordinary numbers. Gears on the same shaft turn at the same speed. A positive speed is a counterclockwise rotation ↺ and a negative one, clockwise ↻.');
    p(`Data: ${lista(c.nk.map((k) => `$${nE(k.e)} = ${L(k.n)}$ rpm`))}. ${s.gl === 1 ? 'The train has one degree of freedom: a single speed is enough to know them all.' : `The train has ${s.gl} degrees of freedom, so ${s.gl} speeds are needed.`}`);
    const comun = s.ruedas.filter((r) => r.tipo === 'ext' && et.some((e) => e.ra === r.n) && et.some((e) => e.rb === r.n && e.t === 'ext'));

    const sabe = new Set([0, ...c.nk.map((k) => k.e)]), hechas = new Set();
    const titulo = (e) => `Stage ${e.j + 1}: ` + (e.t === 'plan' ? 'planetary' : e.t === 'int' ? `pinion ${e.ra} with internal ring ${e.rb}` : `gear ${e.ra} with gear ${e.rb}`);
    const planetario = (e, falta) => {
      p(`Planets: $z_p = (z_r - z_s)/2 = (${e.zr} - ${e.zs})/2 = ${e.zp}$ teeth. ${e.N} equally spaced planets can be assembled if $(z_s + z_r)/N$ is an integer: $(${e.zs} + ${e.zr})/${e.N} = ${L((e.zs + e.zr) / e.N, 2)}$, ${e.montaje ? 'yes' : 'no'}.`);
      p('Willis equation, with speeds relative to the carrier:');
      const S = e.s ? nE(e.s) : '0', R = e.r ? nE(e.r) : '0', C = e.c ? nE(e.c) : '0';
      const resta = (a) => (C === '0' ? a : a === '0' ? `-${C}` : `${a} - ${C}`);
      eq(X`\frac{n_{\text{sun}} - n_{\text{car}}}{n_{\text{ring}} - n_{\text{car}}} = \frac{${resta(S)}}{${resta(R)}} = -\frac{z_r}{z_s} = -\frac{${e.zr}}{${e.zs}} = ${L(-e.zr / e.zs, 4)}`);
      if (!e.s || !e.r || !e.c) p(`${!e.s ? 'The sun is fixed' : !e.r ? 'The ring is fixed' : 'The carrier is fixed, so it works as an ordinary train'}.`);
      if (falta == null) return;
      const [vs, vr, vc] = [e.s, e.r, e.c].map((q) => v.get(q)), T = e.zs + e.zr, r = `${L(v.get(falta))}${U}`;
      if (falta === e.c) eq(X`${C} = \frac{z_s\,n_{\text{sun}} + z_r\,n_{\text{ring}}}{z_s + z_r} = \frac{${e.zs} \cdot ${Lp(vs)} + ${e.zr} \cdot ${Lp(vr)}}{${T}} = ${r}`);
      else if (falta === e.s) eq(X`${S} = \frac{(z_s + z_r)\,n_{\text{car}} - z_r\,n_{\text{ring}}}{z_s} = \frac{${T} \cdot ${Lp(vc)} - ${e.zr} \cdot ${Lp(vr)}}{${e.zs}} = ${r}`);
      else eq(X`${R} = \frac{(z_s + z_r)\,n_{\text{car}} - z_s\,n_{\text{sun}}}{z_r} = \frac{${T} \cdot ${Lp(vc)} - ${e.zs} \cdot ${Lp(vs)}}{${e.zr}} = ${r}`);
    };
    const satelites = (e) => eq(X`n_{\text{planet}} = n_{\text{car}} - (n_{\text{sun}} - n_{\text{car}})\,\frac{z_s}{z_p} = ${L(v.get(e.c))} - (${L(v.get(e.s))} - ${Lp(v.get(e.c))}) \cdot \frac{${e.zs}}{${e.zp}} = ${L(e.np)}${U}`);
    const relacion = (e) => eq(X`i_{${e.j + 1}} = \frac{${nE(e.a)}}{${nE(e.b)}} = ${e.t === 'int' ? '+' : '-'}\frac{z_{${e.rb}}}{z_{${e.ra}}} = ${e.t === 'int' ? '' : '-'}\frac{${e.zb}}{${e.za}} = ${L(e.i, 4)}`);
    for (let sigue = true; sigue;) {
      sigue = false;
      for (const e of et) {
        if (hechas.has(e.j)) continue;
        const falta = moviles(e).filter((q) => !sabe.has(q)); if (falta.length > 1) continue;
        hechas.add(e.j); sigue = true; P(titulo(e));
        const f = falta[0];
        if (e.t === 'plan') { planetario(e, f); satelites(e); }
        else {
          p(e.t === 'int' ? 'The mesh is internal: both shafts turn in the same direction ($+$ sign).' : 'The mesh is external: the direction of rotation is reversed ($-$ sign).');
          relacion(e);
          if (f === e.b) eq(X`${nE(e.b)} = \frac{${nE(e.a)}}{i_{${e.j + 1}}} = \frac{${L(v.get(e.a))}}{${L(e.i, 4)}} = ${L(v.get(e.b))}${U}`);
          else if (f === e.a) eq(X`${nE(e.a)} = i_{${e.j + 1}}\,${nE(e.b)} = ${Lp(e.i, 4)} \cdot ${Lp(v.get(e.b))} = ${L(v.get(e.a))}${U}`);
          else p(`Both speeds are already known, and they satisfy the relation.`);
        }
        if (f) sabe.add(f);
      }
    }
    const resto = et.filter((e) => !hechas.has(e.j));
    if (resto.length) {
      for (const e of resto) { P(titulo(e)); if (e.t === 'plan') planetario(e, null); else relacion(e); }
      P('System of equations');
      p('These stages close on each other (there is a loop), so they cannot be solved one by one. They are all written at once:');
      const term = (ts) => ts.filter((t) => t[0]).map(([e, z], i) => `${z < 0 ? '-' : i ? '+' : ''}${Math.abs(z)}\\,${nE(e)}`).join(' ');
      eq(X`\begin{aligned}${resto.map((e) => `${term(terminos(e))} &= 0`).join('\\\\ ')}\end{aligned}`);
      const inc = [...new Set(resto.flatMap(moviles))].filter((q) => !sabe.has(q)).sort((a, b) => a - b);
      const ya = [...new Set(resto.flatMap(moviles))].filter((q) => sabe.has(q));
      if (ya.length) p(`With ${lista(ya.map((q) => `$${nE(q)} = ${L(v.get(q))}$ rpm`))}, the solution is:`);
      eq(X`\begin{aligned}${inc.map((q) => `${nE(q)} &= ${L(v.get(q))}${U}`).join('\\\\ ')}\end{aligned}`);
      for (const e of resto) if (e.t === 'plan') satelites(e);
    }

    P('Ratio between the input and the output');
    if (ent === sal) p('You have chosen the same shaft as input and output.');
    else if (!v.get(sal)) p(`The output shaft ${ROM[sal]} is fixed, so the ratio is not defined.`);
    else {
      const w = s.camino;
      if (w && w.length > 1) {
        const f = w.map((q) => ({ k: q.e.j + 1, r: v.get(q.x) / v.get(q.y) }));
        p('The stages come one after another, so the ratios are multiplied:');
        eq(X`i = \frac{${nE(ent)}}{${nE(sal)}} = ${w.map((q) => `\\frac{${nE(q.x)}}{${nE(q.y)}}`).join(' \\cdot ')} = ${f.map((q) => Lp(q.r, 4)).join(' \\cdot ')} = ${L(s.i, 4)}`);
      } else eq(X`i = \frac{${nE(ent)}}{${nE(sal)}} = \frac{${L(v.get(ent))}}{${L(v.get(sal))}} = ${L(s.i, 4)}`);
      const a = Math.abs(s.i);
      p(`${a > 1 + 1e-9 ? 'The train reduces the speed' : a < 1 - 1e-9 ? 'The train increases the speed' : 'The speed does not change'}, and the output turns in ${s.i > 0 ? 'the same direction as' : 'the opposite direction to'} the input.`);
      if (w && w.every((q) => q.e.t !== 'plan')) { const k = w.filter((q) => q.e.t === 'ext').length; p(`Sign check: ${k === 0 ? 'there are no external meshes' : k === 1 ? 'there is 1 external mesh' : `there are ${k} external meshes`}, so the direction ${k % 2 ? 'is reversed' : 'is kept'}.`); }
    }
    for (const r of comun) {
      const e1 = et.find((e) => e.rb === r.n), e2 = et.find((e) => e.ra === r.n);
      if (s.ruedas.filter((q) => q.eje === r.eje).length === 1) p(`Gear ${r.n} is an idler: it meshes in stages ${lista([e1.j + 1, e2.j + 1].sort())}. Its teeth cancel out when multiplying and it only changes the direction of rotation.`);
    }
    s.P = P; s.p = p; s.eq = eq;
  }

  function pares(s) {
    const { c, v, ent, sal, P, p, eq } = s; delete s.P; delete s.p; delete s.eq;
    s.T = null; if (!Number.isFinite(c.pot) || c.pot === 0) return;
    const no = (t) => s.avisos.push(t);
    if (c.pot < 0) return no('The input power or torque must be positive.');
    if (!(c.eta > 0 && c.eta <= 1)) return no('The efficiency per stage must be between 0 and 1: the torques are not calculated.');
    const ne = v.get(ent); if (!ne || !v.get(sal) || ent === sal) return no('For the torques, the input and output must be different shafts and both moving.');
    const w1 = ne * Math.PI / 30, T1 = c.modoP === 'T' ? c.pot * Math.sign(ne) : c.pot * 1000 / w1, P1 = T1 * w1;
    const T = new Map(), Pw = new Map(), ret = [];
    const intro = () => {
      P('Torques and powers');
      eq(c.modoP === 'T' ? X`P_{\text{in}} = ${TE(ent)}\,\omega_{\mathrm{${ROM[ent]}}} = ${LF(T1)} \cdot ${Lp(w1, 2)} = ${LF(P1)}\,\mathrm{W}` : X`${TE(ent)} = \frac{P}{\omega_{\mathrm{${ROM[ent]}}}} = \frac{${LF(P1)}}{${L(w1, 2)}} = ${LF(T1)}\,\mathrm{N\,m}`);
    };
    if (s.camino) {
      intro();
      p('In each stage the torque is multiplied by its ratio and by the efficiency. The sign gives the direction, as with the speed:');
      T.set(ent, T1); Pw.set(ent, P1);
      const F1 = [];
      for (const q of s.camino) {
        const r = v.get(q.x) / v.get(q.y), t = T.get(q.x) * r * c.eta;
        T.set(q.y, t); Pw.set(q.y, Pw.get(q.x) * c.eta);
        F1.push(X`${TE(q.y)} &= ${TE(q.x)}\,i\,\eta = ${LFp(T.get(q.x))} \cdot ${Lp(r, 4)} \cdot ${L(c.eta)} = ${LF(t)}\,\mathrm{N\,m}`);
        if (q.e.t === 'plan') ret.push([q.e, t - T.get(q.x)]);
      }
      eq(X`\begin{aligned}${F1.join('\\\\ ')}\end{aligned}`);
      for (const [e, t] of ret) p(`In stage ${e.j + 1}, holding ${!e.r ? 'the ring' : !e.s ? 'the sun' : 'the carrier'} requires a holding torque of $${LF(Math.abs(t))}$ N·m.`);
      s.etaT = c.eta ** s.camino.length;
    } else {
      // equilibrio sin pérdidas: T_ext + Σ λ·coeficiente = 0 en cada eje
      const ext = [...new Set([ent, sal, ...c.nk.map((k) => k.e)])], inc = ext.filter((e) => e !== ent), E = s.et.length;
      const A = [], b = [];
      for (const x of s.ejes) {
        const f = Array(E + inc.length).fill(0);
        s.et.forEach((e, j) => { for (const [y, z] of terminos(e)) if (y === x) f[j] += z / 100; });
        if (inc.includes(x)) f[E + inc.indexOf(x)] = 1;
        A.push(f); b.push(x === ent ? -T1 : 0);
      }
      const R = lineal(A, b, E + inc.length);
      if (R.libres || R.mal) return no('The torques cannot be distributed with this data: choose as input a shaft whose speed you know.');
      intro();
      T.set(ent, T1); inc.forEach((e, i) => T.set(e, R.x[E + i])); for (const [e, t] of T) Pw.set(e, t * v.get(e) * Math.PI / 30);
      p('The stages do not come one after another, so the torque equilibrium of each shaft is written without losses. External torques:');
      eq(X`\begin{aligned}${[...T].map(([e, t]) => `${TE(e)} &= ${LF(t)}\\,\\mathrm{N\\,m}, \\quad P = ${LF(Pw.get(e))}\\,\\mathrm{W}`).join('\\\\ ')}\end{aligned}`);
      p('A positive power enters the train and a negative one leaves it.');
      s.sinPerdidas = true;
    }
    s.T = T; s.Pw = Pw;
  }
  const LFp = (x) => (x < 0 ? `(${LF(x)})` : LF(x));

  // Posición de los ejes en el dibujo (mm). Los tres elementos de un planetario comparten centro.
  function colocar(s) {
    const padre = new Map(s.ejes.map((e) => [e, e])), raiz = (e) => (padre.get(e) === e ? e : raiz(padre.get(e)));
    for (const e of s.et) if (e.t === 'plan') { const m = moviles(e); for (const q of m) padre.set(raiz(q), raiz(m[0])); }
    const pos = new Map(), usos = new Map(), pares = s.et.filter((e) => e.t !== 'plan'), mal = [];
    const DIR = { der: 0, arr: 90, izq: 180, aba: -90 }, AUTO = [0, 90, -90, 180, 45, -45];
    const radio = (e) => (e.t === 'int' ? e.zb : Math.max(e.za, e.zb)) * e.m;
    let hechas = new Set();
    for (const semilla of s.ejes) {
      if (pos.has(raiz(semilla))) continue;
      const x0 = pos.size ? Math.max(...[...pos.values()].map((p) => p[0])) + 2.2 * Math.max(...s.et.map((e) => (e.t === 'plan' ? e.zr * e.m / 2 : radio(e) / 2))) : 0;
      pos.set(raiz(semilla), [x0, 0]);
      for (let sigue = true; sigue;) {
        sigue = false;
        for (const e of pares) {
          if (hechas.has(e.j)) continue;
          const ra = raiz(e.a), rb = raiz(e.b), pa = pos.get(ra), pb = pos.get(rb); if (!pa && !pb) continue;
          hechas.add(e.j); sigue = true;
          if (pa && pb) { const d = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]); if (Math.abs(d - e.dist) > 0.01 * e.dist) mal.push({ e, d }); continue; }
          const k = pa ? ra : rb, u = usos.get(k) || 0; usos.set(k, u + 1);
          const ang = (e.dir in DIR ? DIR[e.dir] : AUTO[u % AUTO.length]) * Math.PI / 180, sg = pa ? 1 : e.dir in DIR ? -1 : 1, o = pa || pb;
          pos.set(pa ? rb : ra, [o[0] + sg * e.dist * Math.cos(ang), o[1] + sg * e.dist * Math.sin(ang)]);
        }
      }
    }
    return { pos: new Map(s.ejes.map((e) => [e, pos.get(raiz(e))])), mal };
  }

  function avisar(s) {
    s.sitio = colocar(s);
    for (const { e, d } of s.sitio.mal) s.avisos.push(`Stage ${e.j + 1}: shafts ${ROM[e.a]} and ${ROM[e.b]} end up ${N(d, 2)} mm apart because of the other stages, but these gears require ${N(e.dist, 2)} mm. The speeds are correct, but to assemble it you must change teeth or module.`);
    for (const e of s.et) {
      const k = `Stage ${e.j + 1}: `;
      if (e.t === 'plan') {
        if (!e.montaje) s.avisos.push(k + `${e.N} equally spaced planets cannot be assembled.`);
        if (!e.vecinos) s.avisos.push(k + 'neighboring planets collide. Use fewer planets.');
      } else { const q = Math.max(e.za / e.zb, e.zb / e.za); if (q > 8) s.avisos.push(k + `a ratio of ${N(q, 1)} in a single mesh is very large. It normally does not exceed 6 or 8.`); }
    }
  }

  g.Trenes = { resolver, moviles, terminos, dist, lineal, ROM, lista };
})(typeof window !== 'undefined' ? window : globalThis);
