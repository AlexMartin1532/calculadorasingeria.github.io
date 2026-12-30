// Generado desde /punto-funcionamiento-bomba/bombas.js con herramientas/idiomas: no editar a mano
// Punto de funcionamiento de una bomba centrífuga y comprobación de cavitación (NPSH).
// Sin DOM: ajusta las curvas, resuelve la instalación y escribe la resolución paso a paso en LaTeX.
// Se puede cargar en Node para probar. El caudal se maneja en la unidad elegida; las alturas, en metros.
(function (g) {
  const X = String.raw;
  const G = 9.81;

  // ---------- formato ----------
  function fmt(x, d) {
    if (!isFinite(x)) return '—';
    let s = x.toFixed(d);
    if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
    return s.replace('.', '.');
  }
  function fsig(x, n) {
    if (!isFinite(x)) return '—';
    const a = Math.abs(x);
    if (a < 1e-12) return '0';
    return fmt(x, Math.min(9, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
  }
  const F = (x) => (Math.abs(x) < 1e-9 ? '0' : Math.abs(x) < 1 ? fmt(x, 3) : Math.abs(x) < 100 ? fmt(x, 2) : fsig(x, 4));
  const lx = (s) => s.replace(/,/g, '{,}').replace('—', '\\text{—}');
  const L = (x) => lx(F(x));
  const Lp = (x) => (x < 0 ? '(' + L(x) + ')' : L(x));
  // coeficientes: 5 cifras y notación científica si son muy pequeños
  function Lk(x) {
    if (x === 0 || Math.abs(x) >= 1e-3) return lx(String(fsig(x, 5)).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, ''));
    const e = Math.floor(Math.log10(Math.abs(x)));
    return lx(fmt(x / 10 ** e, 3)) + ' \\cdot 10^{' + e + '}';
  }
  const Lkp = (x) => (x < 0 ? '(' + Lk(x) + ')' : Lk(x));
  const Lkq = (x) => (x < 0 || Lk(x).includes('^') ? '(' + Lk(x) + ')' : Lk(x)); // para elevar a una potencia
  // polinomio en Q sin los términos nulos: [[coef, 'Q'], …]
  function poli(t) {
    const v = t.filter(([c]) => c !== 0);
    if (!v.length) return '0';
    return v.map(([c, m], i) => (i ? (c < 0 ? ' - ' : ' + ') : c < 0 ? '-' : '') + Lk(Math.abs(c)) + (m ? '\\,' + m : '')).join('');
  }

  const UNI = {
    m3h: { f: 1 / 3600, t: 'm³/h', x: '\\mathrm{m^3/h}' },
    ls: { f: 1e-3, t: 'L/s', x: '\\mathrm{L/s}' },
    lmin: { f: 1 / 60000, t: 'L/min', x: '\\mathrm{L/min}' },
    m3s: { f: 1, t: 'm³/s', x: '\\mathrm{m^3/s}' },
  };

  // ---------- agua líquida ----------
  // Presión de saturación, IAPWS-IF97 región 4 (kPa)
  function pvAgua(T) {
    const n = [1167.0521452767, -724213.16703206, -17.073846940092, 12020.82470247, -3232555.0322333, 14.91510861353, -4823.2657361591, 405113.40542057, -0.23855557567849, 650.17534844798];
    const k = T + 273.15, th = k + n[8] / (k - n[9]);
    const a = th * th + n[0] * th + n[1], b = n[2] * th * th + n[3] * th + n[4], c = n[5] * th * th + n[6] * th + n[7];
    return 1000 * (2 * c / (-b + Math.sqrt(b * b - 4 * a * c))) ** 4;
  }
  // Densidad a presión atmosférica, Kell 1975 (kg/m³)
  const rhoAgua = (T) => (999.83952 + 16.945176 * T - 7.9870401e-3 * T ** 2 - 46.170461e-6 * T ** 3 + 105.56302e-9 * T ** 4 - 280.54253e-12 * T ** 5) / (1 + 16.87985e-3 * T);
  // Viscosidad dinámica a 0,1 MPa, IAPWS 2008 (Pa·s)
  const muAgua = (T) => { const t = (T + 273.15) / 300; return 1e-6 * (280.68 * t ** -1.9 + 511.45 * t ** -7.7 + 61.131 * t ** -19.6 + 0.45903 * t ** -40); };
  const patmAlt = (z) => 101.325 * (1 - 2.25577e-5 * z) ** 5.25588;

  // ---------- rozamiento ----------
  function fDarcy(Re, rr) {
    if (!(Re > 0)) return 0;
    if (Re < 2300) return 64 / Re;
    let x = -2 * Math.log10(rr / 3.7 + 5.74 / Re ** 0.9);
    for (let i = 0; i < 40; i++) { const y = -2 * Math.log10(rr / 3.7 + 2.51 * x / Re); if (Math.abs(y - x) < 1e-13) { x = y; break; } x = y; }
    return 1 / (x * x);
  }

  // ---------- mínimos cuadrados ----------
  function lineal(M, b) { // Gauss con pivote
    const n = b.length, A = M.map((r, i) => [...r, b[i]]);
    for (let i = 0; i < n; i++) {
      let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
      [A[i], A[p]] = [A[p], A[i]];
      if (Math.abs(A[i][i]) < 1e-14) return null;
      for (let k = i + 1; k < n; k++) { const m = A[k][i] / A[i][i]; for (let j = i; j <= n; j++) A[k][j] -= m * A[i][j]; }
    }
    const x = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) { x[i] = A[i][n]; for (let j = i + 1; j < n; j++) x[i] -= A[i][j] * x[j]; x[i] /= A[i][i]; }
    return x;
  }
  // Ajusta y = Σ c_k·q^(e_k). Se normaliza q para no perder cifras.
  function ajustar(P, ex) {
    const qm = Math.max(...P.map((p) => p[0])) || 1;
    const M = ex.map((a) => ex.map((b) => P.reduce((s, p) => s + (p[0] / qm) ** (a + b), 0)));
    const v = ex.map((a) => P.reduce((s, p) => s + p[1] * (p[0] / qm) ** a, 0));
    const c = lineal(M, v); if (!c) return null;
    const co = c.map((x, i) => { const y = x / qm ** ex[i]; return Math.abs(x) < 1e-9 * Math.max(...c.map(Math.abs)) ? 0 : y; });
    const med = P.reduce((s, p) => s + p[1], 0) / P.length;
    let se = 0, st = 0, em = 0;
    for (const p of P) { const e = p[1] - co.reduce((s, k, i) => s + k * p[0] ** ex[i], 0); se += e * e; st += (p[1] - med) ** 2; em = Math.max(em, Math.abs(e)); }
    return { c: co, r2: st > 0 ? 1 - se / st : 1, em };
  }

  function secciones() {
    const pasos = [];
    let sec = null;
    return { pasos, P: (t) => { sec = { t, b: [] }; pasos.push(sec); }, p: (s) => sec.b.push({ p: s }), eq: (s) => sec.b.push({ eq: s }) };
  }

  const ok = (x) => typeof x === 'number' && isFinite(x);
  const o = (x, d) => (ok(x) ? x : d);

  // Raíz de fn entre a y b, con signos distintos
  function biseca(fn, a, b) {
    const sa = Math.sign(fn(a));
    for (let i = 0; i < 100; i++) { const m = (a + b) / 2; if (Math.sign(fn(m)) === sa) a = m; else b = m; }
    return (a + b) / 2;
  }

  function resolver(c) {
    const un = UNI[c.uq] || UNI.m3h, u = un.f, U = '\\,' + un.x;
    const S = secciones(), avisos = [];
    const err = (e) => ({ err: e });

    // ===== lectura de datos =====
    const pts = [];
    let A, B = 0, C, rend = null, npr = null, aj = {};
    if (c.modo === 'ec') {
      A = c.A; B = o(c.B, 0); C = c.C;
      if (!ok(A) || !ok(C)) return err('Enter at least the coefficients A and C of the pump curve.');
      if (ok(c.D) && ok(c.E)) rend = [c.D, c.E];
      else if (ok(c.D) || ok(c.E)) return err('The efficiency requires both coefficients, D and E.');
      if (ok(c.Fn) || ok(c.Gn)) npr = [o(c.Fn, 0), o(c.Gn, 0)];
    } else {
      for (const p of c.pts || []) {
        if (![p.q, p.h, p.e, p.n].some(ok)) continue;
        if (!ok(p.q)) return err('There is a row in the table without a flow rate.');
        if (p.q < 0) return err('The flow rate in the table cannot be negative.');
        pts.push(p);
      }
      pts.sort((a, b) => a.q - b.q);
      const col = (k) => pts.filter((p) => ok(p[k])).map((p) => [p.q, p[k]]);
      const dist = (P) => new Set(P.map((p) => p[0])).size;
      const ph = col('h'), pe = col('e').filter((p) => p[0] > 0), pn = col('n');
      if (dist(ph) < 2) return err('The table needs at least two points with different flow rates and heads.');
      aj.tres = c.ajuste !== '2' && dist(ph) >= 3;
      aj.h = ajustar(ph, aj.tres ? [0, 1, 2] : [0, 2]);
      if (!aj.h) return err('A curve cannot be fitted to those points.');
      [A, B, C] = aj.tres ? aj.h.c : [aj.h.c[0], 0, aj.h.c[1]];
      aj.ph = ph;
      if (dist(pe) >= 2) { aj.e = ajustar(pe, [1, 2]); if (aj.e) rend = aj.e.c; aj.pe = pe; }
      else if (pe.length) avisos.push('With a single efficiency point the η curve cannot be drawn.');
      if (dist(pn) >= 2) { aj.n = ajustar(pn, [0, 2]); if (aj.n) npr = aj.n.c; aj.pn = pn; }
      else if (pn.length) avisos.push('With a single required NPSH point its curve cannot be drawn.');
      const hm = Math.max(...ph.map((p) => p[1]));
      if (aj.h.em > 0.05 * hm) avisos.push(`The fitted curve is up to ${F(aj.h.em)} m away from the points: check the table.`);
    }
    if (!(A > 0)) return err('The shutoff head of the pump (at zero flow) must be positive.');
    if (!(C < 0 || (B < 0 && C >= 0))) return err('The pump head must decrease as the flow rate increases. Check the curve (the coefficient of Q² is usually negative).');

    const a = (ok(c.n1) && ok(c.n2)) ? c.n2 / c.n1 : 1;
    if ((ok(c.n1) && !(c.n1 > 0)) || (ok(c.n2) && !(c.n2 > 0))) return err('The rotational speeds must be positive.');
    if (ok(c.n2) && !ok(c.n1)) return err('To change the rotational speed you need to know the speed at which the curve is given (n₁).');
    const asoc = ['serie', 'par'].includes(c.asoc) ? c.asoc : 'una';
    const nb = asoc === 'una' ? 1 : c.nb;
    if (!(Number.isInteger(nb) && nb >= 1 && nb <= 20)) return err('The number of pumps must be an integer between 1 and 20.');
    const ns = asoc === 'serie' ? nb : 1, np = asoc === 'par' ? nb : 1;

    if (!ok(c.hg)) return err('Enter the static head Hg of the system.');
    if (!ok(c.ha)) return err('Enter the suction lift Ha (negative if the pump is below the tank).');

    // fluido
    let rho, nu, pv;
    if (c.fluido === 'otro') {
      rho = c.rho; nu = ok(c.nu) ? c.nu * 1e-6 : NaN; pv = c.pv;
      if (!(rho > 0)) return err('Enter the density of the fluid.');
      if (!(pv >= 0)) return err('Enter the vapor pressure of the fluid (absolute).');
      if (c.perd === 'cole' && !(nu > 0)) return err('Calculating f requires the kinematic viscosity of the fluid.');
    } else {
      if (!(c.T >= 0 && c.T <= 100)) return err('The water temperature must be between 0 and 100 °C.');
      rho = rhoAgua(c.T); pv = pvAgua(c.T); nu = muAgua(c.T) / rho;
    }
    let patm = c.patm;
    if (c.pmodo === 'alt') {
      if (!(c.alt >= -500 && c.alt <= 9000)) return err('The altitude must be between −500 and 9000 m.');
      patm = patmAlt(c.alt);
    }
    if (!(patm > 0)) return err('Enter the atmospheric pressure (absolute).');
    const p1 = o(c.p1, 0), p2 = o(c.p2, 0);
    if (p1 + patm < 0 || p2 + patm < 0) return err('The absolute pressure of a tank cannot be negative.');
    const gam = rho * G / 1000; // kN/m³ = kPa/m
    const mar = o(c.margen, 0);
    if (mar < 0) return err('The safety margin cannot be negative.');

    // pérdidas: K(Q) en m por (unidad de caudal)²
    const perd = ['k', 'f', 'cole'].includes(c.perd) ? c.perd : 'k';
    let tub = null;
    if (perd === 'k') {
      if (!(c.K >= 0)) return err('Enter the coefficient K of the system (h = K·Q²).');
      if (!(o(c.Ka, 0) >= 0)) return err('The suction coefficient Ka cannot be negative.');
      if (o(c.Ka, 0) > c.K) return err('Ka is the part of K corresponding to the suction side: it cannot be greater than K.');
    } else {
      const t = (D, l, k, f, n) => {
        if (!(D > 0)) return `Enter the diameter of the ${n} pipe.`;
        if (!(l >= 0)) return `Enter the length of the ${n} pipe.`;
        if (!(o(k, 0) >= 0)) return `The sum of the ${n} coefficients k cannot be negative.`;
        if (perd === 'f' && !(f > 0)) return `Enter the ${n} friction factor f.`;
        const d = D / 1000;
        return { D: d, l, k: o(k, 0), f, cv: 4 * u / (Math.PI * d * d), base: 8 * u * u / (Math.PI ** 2 * G * d ** 4) };
      };
      const ta = t(c.da, c.la, c.ka, c.fa, 'suction'), ti = t(c.di, c.li, c.ki, c.fi, 'discharge');
      if (typeof ta === 'string') return err(ta);
      if (typeof ti === 'string') return err(ti);
      const eps = o(c.eps, 0) / 1000;
      if (perd === 'cole' && (eps < 0 || eps / Math.min(ta.D, ti.D) > 0.05)) return err('The roughness ε must be between 0 and 5% of the diameter.');
      tub = { a: ta, i: ti, eps };
    }
    const fT = (t, Q) => (perd === 'f' ? t.f : fDarcy(t.cv * Q * t.D / nu, tub.eps / t.D));
    const kT = (t, f) => t.base * (f * t.l / t.D + t.k);
    const Kas = (Q) => (tub ? kT(tub.a, fT(tub.a, Q)) : o(c.Ka, 0));
    const Ktot = (Q) => (tub ? kT(tub.a, fT(tub.a, Q)) + kT(tub.i, fT(tub.i, Q)) : c.K);

    // ===== curvas =====
    const Hp = (p2 - p1) / gam, Hs = c.hg + Hp;
    const A1 = a * a * A, B1 = a * B, C1 = C;                       // una bomba a n₂
    const At = ns * A1, Bt = ns * B1 / np, Ct = ns * C1 / (np * np); // conjunto
    const h1 = (q) => A1 + B1 * q + C1 * q * q;
    const h0 = (q) => A + B * q + C * q * q;
    const hb = (Q) => At + Bt * Q + Ct * Q * Q;
    const hi = (Q) => Hs + (Q > 0 ? Ktot(Q) * Q * Q : 0);
    const eta = rend ? (Q) => { const q = Q / np / a; return rend[0] * q + rend[1] * q * q; } : null;
    const nr = npr ? (Q) => { const q = Q / np; return a * a * npr[0] + npr[1] * q * q; } : null;
    const nd0 = (p1 + patm - pv) / gam - c.ha;
    const nd = (Q) => nd0 - (Q > 0 ? Kas(Q) * Q * Q : 0);
    // caudal en que la altura del conjunto se anula (o deja de bajar)
    let Qz;
    if (Ct === 0) Qz = -At / Bt;
    else { const dis = Bt * Bt - 4 * Ct * At; Qz = Ct < 0 ? (-Bt - Math.sqrt(dis)) / (2 * Ct) : dis >= 0 ? (-Bt - Math.sqrt(dis)) / (2 * Ct) : -Bt / (2 * Ct); }

    // ===== punto de funcionamiento =====
    const dif = (Q) => hb(Q) - hi(Q);
    if (dif(Qz) > 0) return err('The system curve lies below the pump curve over its whole range: the system has very little resistance or the liquid flows down by gravity. Check Hg and the losses.');
    const N = 1500, cortes = [];
    for (let i = N; i > 0; i--) {
      const x1 = Qz * (i - 1) / N, x2 = Qz * i / N;
      if (dif(x2) <= 0 && dif(x1) > 0) cortes.push(biseca(dif, x1, x2)); else if (dif(x2) > 0 && dif(x1) <= 0) cortes.push(biseca(dif, x1, x2));
    }
    const base = { hb, hi, h0, h1, eta, nr, nd, Qz, Hs, A, B, C, At, Bt, Ct, a, ns, np, nb, asoc, pts, un, patm, pv, rho, nu, gam, uq: c.uq, ha: c.ha, hg: c.hg, p1, p2, mar };
    if (!cortes.length || !(cortes[0] > Qz * 1e-6)) {
      const Hm = Bt > 0 && Ct < 0 ? At - Bt * Bt / (4 * Ct) : At;
      return { ...base, cod: 'altura', err: `The pump cannot move the liquid: it gives at most ${F(Hm)} m and the system requires ${F(Hs)} m just to overcome the static head and the pressure difference. ${ns === 1 ? 'Try pumps in series, a higher speed or another pump.' : 'More head is needed.'}` };
    }
    const Q = cortes[0], H = hi(Q), K = Ktot(Q), Ka = Kas(Q);
    if (cortes.length > 1) avisos.push('The curves intersect at two points because the pump curve rises at first. The one with the lower flow rate is unstable; the one with the higher flow rate is used.');

    // ----- 1. datos
    S.P('Fluid data');
    if (c.fluido === 'otro') S.eq(X`\rho = ${L(rho)}\,\mathrm{kg/m^3}, \qquad p_v = ${L(pv)}\,\mathrm{kPa}${ok(nu) ? X`, \qquad \nu = ${Lk(nu)}\,\mathrm{m^2/s}` : ''}`);
    else {
      S.p(`Properties of liquid water at $${Lk(c.T)}\\,{}^\\circ\\mathrm{C}$, which in an exam are read from the tables:`);
      S.eq(X`\rho = ${lx(fmt(rho, 1))}\,\mathrm{kg/m^3}, \qquad p_v = ${L(pv)}\,\mathrm{kPa}, \qquad \nu = ${Lk(nu)}\,\mathrm{m^2/s}`);
    }
    S.eq(X`\gamma = \rho g = \frac{${lx(fmt(rho, 1))} \cdot 9.81}{1000} = ${L(gam)}\,\mathrm{kN/m^3}`);
    if (c.pmodo === 'alt') {
      S.p(`Atmospheric pressure drops with altitude. With the standard atmosphere at $${Lk(c.alt)}\\,\\mathrm{m}$:`);
      S.eq(X`p_{atm} = 101.325\left(1 - 2.25577 \cdot 10^{-5}\,z\right)^{5.25588} = ${L(patm)}\,\mathrm{kPa}`);
    }

    // ----- 2. curva de la bomba
    const QT = 'Q', polH = (x, y, z) => poli([[x, ''], [y, QT], [z, QT + '^2']]);
    S.P('Pump characteristic curve');
    if (c.modo === 'ec') S.eq(X`H_B = ${polH(A, B, C)} \qquad (H\ \text{in m},\ Q\ \text{in}${U})`);
    else {
      const ph = aj.ph, n = ph.length, sm = (e, y) => ph.reduce((s, p) => s + p[0] ** e * (y ? p[1] : 1), 0);
      const forma = aj.tres ? 'H_B = A + B\\,Q + C\\,Q^2' : 'H_B = A + C\\,Q^2';
      if (n === (aj.tres ? 3 : 2)) {
        S.p(`Find a parabola $${forma}$ through the ${n} points in the table. Each point gives an equation:`);
        S.eq(X`\left\{\begin{aligned}${ph.map((p) => aj.tres ? X`A + ${Lk(p[0])}\,B + ${Lk(p[0] ** 2)}\,C &= ${Lk(p[1])}` : X`A + ${Lk(p[0] ** 2)}\,C &= ${Lk(p[1])}`).join('\\\\ ')}\end{aligned}\right.`);
      } else {
        S.p(`$${forma}$ is fitted to the ${n} points by least squares. The normal equations come from adding powers of $Q$ and products with $H$:`);
        const ex = aj.tres ? [0, 1, 2] : [0, 2], vr = aj.tres ? ['A', 'B', 'C'] : ['A', 'C'];
        const sumaT = (e) => (e === 0 ? 'n' : e === 1 ? '\\sum Q' : `\\sum Q^${e}`), sumaH = (e) => (e === 0 ? '\\sum H' : e === 1 ? '\\sum Q H' : '\\sum Q^2 H');
        S.eq(X`\left\{\begin{aligned}${ex.map((r) => ex.map((s, j) => sumaT(r + s) + '\\,' + vr[j]).join(' + ') + ' &= ' + sumaH(r)).join('\\\\ ')}\end{aligned}\right.`);
        S.eq(X`\left\{\begin{aligned}${ex.map((r) => ex.map((s, j) => Lk(sm(r + s)) + '\\,' + vr[j]).join(' + ') + ' &= ' + Lk(sm(r, 1))).join('\\\\ ')}\end{aligned}\right.`);
      }
      S.p('The solution of the system is:');
      S.eq(X`H_B = ${polH(A, B, C)} \qquad (H\ \text{in m},\ Q\ \text{in}${U})`);
      if (n > (aj.tres ? 3 : 2)) S.p(aj.h.em < 5e-4 ? 'The curve passes exactly through all the points.' : `The fit has $R^2 = ${lx(fmt(aj.h.r2, 4))}$ and is at most $${L(aj.h.em)}\\,\\mathrm{m}$ away from the points.`);
    }
    if (rend) {
      S.p(c.modo === 'ec' ? 'Pump efficiency:' : 'The same is done with the efficiency, using a parabola through the origin, $\\eta = D\\,Q + E\\,Q^2$ (with no flow there is no useful power):');
      S.eq(X`\eta = ${poli([[rend[0], QT], [rend[1], QT + '^2']])} \qquad (\eta\ \text{in \%})`);
    }
    if (npr) {
      S.p(c.modo === 'ec' ? 'NPSH required by the pump:' : 'And with the required NPSH, $NPSH_r = F + G\\,Q^2$:');
      S.eq(X`NPSH_r = ${poli([[npr[0], ''], [npr[1], QT + '^2']])} \qquad (\text{in m})`);
    }

    // ----- 3. velocidad
    if (a !== 1) {
      S.P('Change of rotational speed');
      S.p('Affinity laws: going from $n_1$ to $n_2$, the flow rate changes with the speed ratio, the head with its square and the power with its cube.');
      S.eq(X`\alpha = \frac{n_2}{n_1} = \frac{${Lk(c.n2)}}{${Lk(c.n1)}} = ${lx(fmt(a, 4))}, \qquad \frac{Q_2}{Q_1} = \alpha, \qquad \frac{H_2}{H_1} = \alpha^2`);
      S.p('Substituting $Q_1 = Q/\\alpha$ and $H_1 = H/\\alpha^2$ into the original curve, the constant term is multiplied by $\\alpha^2$, the linear one by $\\alpha$ and the quadratic one does not change:');
      S.eq(X`H_{B,2} = \alpha^2 A + \alpha B\,Q + C\,Q^2 = ${polH(A1, B1, C1)}`);
      if (rend || npr) S.p(`${rend ? 'The efficiency is the same at similar points: $\\eta_2(Q) = \\eta_1(Q/\\alpha)$. ' : ''}${npr ? 'The required NPSH uses the same law as the head, which is an approximation.' : ''}`);
    }
    // ----- 4. asociación
    if (nb > 1) {
      S.P(asoc === 'serie' ? `Arrangement of ${nb} pumps in series` : `Arrangement of ${nb} pumps in parallel`);
      if (asoc === 'serie') {
        S.p('In series, the same flow passes through all of them and the heads add up:');
        S.eq(X`H_{B,s} = ${nb}\,H_B(Q) = ${polH(At, Bt, Ct)}`);
      } else {
        S.p(`In parallel, they all give the same head and the flow rates add up. Each pump moves $Q/${nb}$:`);
        S.eq(X`H_{B,p} = H_B\!\left(\frac{Q}{${nb}}\right) = ${polH(At, Bt, Ct)}`);
      }
    }

    // ----- 5. instalación
    S.P('System curve');
    S.p('Bernoulli between the free surfaces of the two tanks (negligible velocity) gives the head the pump has to provide: the elevation difference, the pressure difference and the losses.');
    S.eq(X`H_I = H_g + \frac{p_2 - p_1}{\gamma} + h_{a} + h_{i} = H_{st} + K\,Q^2`);
    if (Hp !== 0) S.eq(X`H_{st} = ${Lk(c.hg)} + \frac{${Lk(p2)} - ${Lkp(p1)}}{${L(gam)}} = ${L(Hs)}\,\mathrm{m}`);
    else S.eq(X`H_{st} = H_g = ${Lk(Hs)}\,\mathrm{m}`);
    let iter = null;
    if (perd === 'k') {
      S.p('The losses are given:');
    } else {
      S.p('Losses of each section with Darcy-Weisbach. They are written as a function of the flow rate with $v = 4Q/(\\pi D^2)$:');
      S.eq(X`h = \left(f\,\frac{L}{D} + \sum k\right)\frac{v^2}{2g} = \underbrace{\frac{8}{\pi^2 g D^4}\left(f\,\frac{L}{D} + \sum k\right)}_{K}\,Q^2`);
      if (perd === 'cole') {
        S.p('$f$ depends on the Reynolds number and therefore on the flow rate, which is not known yet. Iterate: assume $f$, calculate $K$, intersect with the pump curve, and with that flow rate recalculate $f$ with Colebrook (or $f = 64/Re$ if $Re < 2300$):');
        S.eq(X`Re = \frac{v D}{\nu}, \qquad \frac{1}{\sqrt{f}} = -2\log_{10}\left(\frac{\varepsilon/D}{3.7} + \frac{2.51}{Re\sqrt{f}}\right)`);
        // iteraciones como a mano, empezando con turbulencia completa
        const corta = (k) => { const x = Ct - k, y = Bt, z = At - Hs; if (x === 0) return -z / y; const d = y * y - 4 * x * z; return d < 0 ? NaN : (-y - Math.sqrt(d)) / (2 * x); };
        const f0 = (t) => (tub.eps > 0 ? 1 / (2 * Math.log10(3.7 * t.D / tub.eps)) ** 2 : 0.02);
        let fa = f0(tub.a), fi = f0(tub.i); iter = [];
        for (let i = 0; i < 60; i++) {
          const k = kT(tub.a, fa) + kT(tub.i, fi), q = corta(k);
          if (!(q > 0)) { iter = null; break; }
          const ra = tub.a.cv * q * tub.a.D / nu, ri = tub.i.cv * q * tub.i.D / nu;
          iter.push({ fa, fi, k, q, ra, ri });
          const ga = fDarcy(ra, tub.eps / tub.a.D), gi = fDarcy(ri, tub.eps / tub.i.D);
          if (Math.abs(ga - fa) < 1e-7 && Math.abs(gi - fi) < 1e-7) break;
          fa = ga; fi = gi;
        }
        if (iter && Math.abs(iter[iter.length - 1].q / Q - 1) > 1e-4) iter = null;
        if (iter) {
          // se muestran hasta que el caudal ya no cambia en cuatro cifras
          let m = iter.findIndex((x) => Math.abs(x.q / Q - 1) < 2e-4); m = Math.min(Math.max(m + 1, 2), 6, iter.length);
          const fs = iter.slice(0, m);
          S.p(tub.eps > 0 ? 'The first $f$ is that of complete turbulence ($Re \\to \\infty$). The subscript $a$ is suction and $i$ discharge:' : 'To start, take $f = 0.02$. The subscript $a$ is suction and $i$ discharge:');
          S.eq(X`\begin{array}{c|cc|c|c|cc} \text{It.} & f_a & f_i & K & Q\ (${un.x}) & Re_a & Re_i \\ \hline ${fs.map((x, i) => [i + 1, lx(fmt(x.fa, 5)), lx(fmt(x.fi, 5)), Lk(x.k), L(x.q), lx(fmt(x.ra, 0)), lx(fmt(x.ri, 0))].join(' & ')).join('\\\\ ')} \end{array}`);
        } else S.p('Here the iteration by hand does not converge (some section is in the transition from laminar to turbulent), so the intersection is found by bisection.');
        const re = [tub.a.cv * Q * tub.a.D / nu, tub.i.cv * Q * tub.i.D / nu];
        if (re.some((r) => r >= 2300 && r < 4000)) avisos.push('Some section is in the transition zone (2300 < Re < 4000): there the friction factor is not very reliable.');
        S.p('With the friction factors at the intersection point:');
      }
      const tr = (n, t) => { const f = fT(t, Q); return X`K_${n} = \frac{8}{\pi^2 \cdot 9.81 \cdot ${Lkq(t.D)}^4}\left(${lx(fmt(f, 5).replace(/0+$/, ''))} \cdot \frac{${Lk(t.l)}}{${Lk(t.D)}} + ${Lk(t.k)}\right)${u === 1 ? '' : X`\cdot\left(${Lk(u)}\right)^2`} = ${Lk(kT(t, f))}`; };
      S.eq(tr('a', tub.a));
      S.eq(tr('i', tub.i));
      if (u !== 1) S.p(`The last factor converts $Q$ from $${un.x}$ to $\\mathrm{m^3/s}$, so that $${un.x}$ can be used throughout the solution.`);
      S.eq(X`K = K_a + K_i = ${Lk(Ka)} + ${Lk(K - Ka)} = ${Lk(K)}`);
    }
    S.eq(X`H_I = ${poli([[Hs, ''], [K, QT + '^2']])} \qquad (H\ \text{in m},\ Q\ \text{in}${U})`);

    // ----- 6. corte
    S.P('Operating point');
    S.p('The pump works where the head it gives equals the head the system requires, $H_B = H_I$:');
    S.eq(X`${polH(At, Bt, Ct)} = ${poli([[Hs, ''], [K, QT + '^2']])}`);
    const qa = K - Ct, qb = -Bt, qc = Hs - At;
    if (qb === 0) S.eq(X`Q = \sqrt{\frac{${Lk(At)} - ${Lkp(Hs)}}{${Lk(K)} + ${Lk(-Ct)}}} = ${L(Q)}${U}`);
    else {
      S.eq(X`${poli([[qa, QT + '^2'], [qb, QT], [qc, '']])} = 0`);
      if (qa !== 0) S.eq(X`Q = \frac{${Lk(-qb)} + \sqrt{${Lkq(qb)}^2 - 4 \cdot ${Lkp(qa)} \cdot ${Lkp(qc)}}}{2 \cdot ${Lkp(qa)}} = ${L(Q)}${U}`);
      else S.eq(X`Q = ${L(Q)}${U}`);
    }
    S.eq(X`H = ${Lk(Hs)} + ${Lk(K)} \cdot ${L(Q)}^2 = ${L(H)}\,\mathrm{m}`);
    S.p(`Check with the other curve: $H_B(${L(Q)}) = ${L(hb(Q))}\\,\\mathrm{m}$.`);
    const q1 = Q / np, Hu = H / ns;
    if (nb > 1) S.p(asoc === 'serie' ? `Each pump moves the $${L(Q)}${U}$ and gives $${L(H)}/${nb} = ${L(Hu)}\\,\\mathrm{m}$.` : `Each pump moves $${L(Q)}/${nb} = ${L(q1)}${U}$ and gives the $${L(H)}\\,\\mathrm{m}$.`);
    // comparación con una sola bomba
    let sola = null;
    if (nb > 1) {
      const d1 = (x) => h1(x) - hi(x);
      const z = Qz / np;
      if (d1(0) > 0 && d1(z) < 0) sola = biseca(d1, 0, z);
      if (sola) S.p(`A single pump in this system would move $${L(sola)}${U}$. With ${nb} the flow rate is $${lx(fmt(Q / sola, 2))}$ times larger, not ${nb}, because the losses grow with $Q^2$.`);
      else S.p('A single pump could not overcome the static head of this system.');
    }
    let extra = false;
    if (pts.length) {
      const qs = aj.ph.map((p) => p[0]), q0 = q1 / a;
      if (q0 > Math.max(...qs) * 1.001 || q0 < Math.min(...qs) * 0.999) extra = true;
      if (extra) avisos.push('The operating point falls outside the flow rates in the table: the curve is extrapolated.');
    }

    // ----- 7. potencia
    const Pu = gam * Q * u * H; // kW
    let et = eta ? eta(Q) : NaN, Pe = NaN, qbep = NaN, ebep = NaN;
    if (rend && rend[1] < 0 && rend[0] > 0) { qbep = -rend[0] / (2 * rend[1]) * a * np; ebep = -(rend[0] ** 2) / (4 * rend[1]); }
    if (ok(et) && (et <= 0 || et > 100)) { avisos.push(`The efficiency curve gives η = ${F(et)}% at the operating point, which is not possible: the shaft power is not calculated.`); et = NaN; }
    S.P(ok(et) ? 'Efficiency and power' : 'Power');
    S.p('Hydraulic power, the one received by the liquid:');
    S.eq(X`P_h = \gamma\,Q\,H = ${L(gam)} \cdot ${Lk(+(Q * u).toPrecision(5))} \cdot ${L(H)} = ${L(Pu)}\,\mathrm{kW}`);
    if (ok(et)) {
      Pe = Pu / (et / 100);
      const qe = q1 / a;
      S.p(`Efficiency at that point${np > 1 || a !== 1 ? `, entering the original curve with $Q_1 = ${L(qe)}${U}$${np > 1 ? ' (flow rate of each pump' + (a !== 1 ? ' divided by $\\alpha$' : '') + ')' : ''}` : ''}:`);
      S.eq(X`\eta = ${Lk(rend[0])} \cdot ${L(qe)} ${rend[1] < 0 ? '-' : '+'} ${Lk(Math.abs(rend[1]))} \cdot ${L(qe)}^2 = ${lx(fmt(et, 1))}\,\%`);
      S.p(nb > 1 ? 'Shaft power, adding all the pumps:' : 'Power to be supplied to the shaft:');
      S.eq(X`P_e = \frac{P_h}{\eta} = \frac{${L(Pu)}}{${lx(fmt(et / 100, 3))}} = ${L(Pe)}\,\mathrm{kW}${nb > 1 ? X` \quad\Rightarrow\quad ${L(Pe / nb)}\,\mathrm{kW}\ \text{per pump}` : ''}`);
      if (ok(qbep)) {
        S.p(`The maximum efficiency of the curve is $${lx(fmt(ebep, 1))}\\,\\%$, at $${L(qbep)}${U}$. The pump works at $${lx(fmt(100 * Q / qbep, 0))}\\,\\%$ of that flow rate.`);
        if (Q / qbep < 0.7 || Q / qbep > 1.2) avisos.push(`The pump works at ${fmt(100 * Q / qbep, 0)}% of its best efficiency flow rate. It is usual to stay between 70 and 120%.`);
      }
    }

    // ----- 8. cavitación
    const ha = Ka * Q * Q, NPd = nd(Q), NPr = nr ? nr(Q) : NaN;
    S.P('Cavitation check (NPSH)');
    S.p('The liquid cavitates if its pressure drops to the vapor pressure at the pump inlet. The available NPSH is the pressure head left over above $p_v$ at the suction side, and it depends only on the system:');
    S.eq(X`NPSH_a = \frac{p_1 + p_{atm} - p_v}{\gamma} - H_a - h_a`);
    S.p(`$H_a = ${Lk(c.ha)}\\,\\mathrm{m}$ is the height of the pump above the level of the suction tank${c.ha < 0 ? ' (negative: the pump is below it, with flooded suction)' : ''}, and $h_a$ the losses of the suction pipe:`);
    S.eq(X`h_a = K_a\,Q^2 = ${Lk(Ka)} \cdot ${L(Q)}^2 = ${L(ha)}\,\mathrm{m}`);
    S.eq(X`NPSH_a = \frac{${p1 ? Lk(p1) + ' + ' : ''}${L(patm)} - ${L(pv)}}{${L(gam)}} - ${Lkp(c.ha)} - ${L(ha)} = ${L(NPd)}\,\mathrm{m}`);
    if (np > 1) S.p('Pumps in parallel are assumed to share the suction pipe, so $h_a$ is calculated with the total flow rate.');
    if (ns > 1) S.p('In series the first pump governs, since it is the one drawing from the tank.');
    if (perd === 'k' && !ok(c.Ka)) avisos.push('You have not given Ka: the available NPSH is calculated without suction losses, on the unsafe side.');
    if (tub) {
      const v = tub.a.cv * Q, pe = (NPd - v * v / (2 * G)) * gam + pv;
      S.p('Pressure at the suction flange, the one a gauge would show there (negative if there is a vacuum):');
      S.eq(X`p_e = \left(NPSH_a - \frac{v_a^2}{2g}\right)\gamma + p_v - p_{atm} = \left(${L(NPd)} - \frac{${L(v)}^2}{2 \cdot 9.81}\right) \cdot ${L(gam)} + ${L(pv)} - ${L(patm)} = ${L(pe - patm)}\,\mathrm{kPa}`);
    }
    if (NPd < 0) avisos.push('The available NPSH is negative: the liquid would boil before reaching the pump and this system cannot work like this.');
    let estado = 'sin', hmax = NaN, Qlim = NaN;
    if (nr) {
      const q0 = q1;
      S.p(`NPSH required by the pump${a !== 1 ? ' at the new speed' : ''}${np > 1 ? ', with the flow rate of each one' : ''}:`);
      S.eq(X`NPSH_r = ${poli([[a * a * npr[0], '']])} ${npr[1] < 0 ? '-' : '+'} ${Lk(Math.abs(npr[1]))} \cdot ${L(q0)}^2 = ${L(NPr)}\,\mathrm{m}`);
      const mg = NPd - NPr;
      estado = mg < 0 ? 'cavita' : mg < mar ? 'justo' : 'bien';
      if (estado === 'cavita') { S.eq(X`NPSH_a = ${L(NPd)}\,\mathrm{m} \;<\; NPSH_r = ${L(NPr)}\,\mathrm{m}`); S.p('**The pump cavitates.** The calculated operating point is not real: with cavitation, the head and the flow rate drop and the impeller is damaged.'); }
      else if (estado === 'justo') { S.eq(X`NPSH_a - NPSH_r = ${L(NPd)} - ${L(NPr)} = ${L(mg)}\,\mathrm{m} \;<\; ${Lk(mar)}\,\mathrm{m}`); S.p(`It does not cavitate, but it does not reach the safety margin of $${Lk(mar)}\\,\\mathrm{m}$.`); }
      else { S.eq(X`NPSH_a - NPSH_r = ${L(NPd)} - ${L(NPr)} = ${L(mg)}\,\mathrm{m} \;\ge\; ${Lk(mar)}\,\mathrm{m} \;\checkmark`); S.p('**The pump does not cavitate**, and the required safety margin is met.'); }
      hmax = c.ha + mg - mar;
      S.p(`Maximum suction lift with this flow rate${mar ? ', leaving the margin' : ''}. Solve for $H_a$ with $NPSH_a = NPSH_r${mar ? ' + ' + Lk(mar) : ''}$:`);
      S.eq(X`H_{a,\text{max}} = \frac{p_1 + p_{atm} - p_v}{\gamma} - h_a - NPSH_r${mar ? ' - ' + Lk(mar) : ''} = ${L(hmax)}\,\mathrm{m}`);
      if (hmax < 0) S.p(`It is negative: the pump must be at least $${L(-hmax)}\\,\\mathrm{m}$ below the level of the tank.`);
      // caudal a partir del cual cavitaría
      const dn = (x) => nd(x) - nr(x);
      if (dn(0) > 0 && dn(Qz) < 0) { Qlim = biseca(dn, 0, Qz); S.p(`The curves $NPSH_a$ and $NPSH_r$ intersect at $${L(Qlim)}${U}$: above that flow rate, the pump cavitates in this system.`); }
    } else S.p('Without the pump\'s required NPSH it is not possible to know whether it cavitates: add it to the data (it is in the catalog).');

    // ----- 9. regulación
    let reg = null;
    if (ok(c.qd)) {
      const qd = c.qd;
      if (!(qd > 0)) avisos.push('The desired flow rate must be positive.');
      else {
        const hI = hi(qd), hB = hb(qd), kd = Ktot(qd);
        reg = { q: qd, hI, hB };
        S.P(`How to get ${fsig(qd, 5).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, '')} ${un.t}`);
        S.p('Head required by the system at that flow rate:');
        S.eq(X`H_I = ${Lk(Hs)} + ${Lk(kd)} \cdot ${Lk(qd)}^2 = ${L(hI)}\,\mathrm{m}`);
        // a) válvula
        if (qd <= Q * (1 + 1e-9) && hB - hI >= -1e-9) {
          reg.hv = Math.max(0, hB - hI); reg.kv = reg.hv / qd ** 2;
          S.p('**a) Closing a valve on the discharge side.** The pump stays on its curve and the valve uses up the excess head:');
          S.eq(X`h_v = H_B - H_I = ${L(hB)} - ${L(hI)} = ${L(reg.hv)}\,\mathrm{m} \quad\Rightarrow\quad K_v = \frac{h_v}{Q^2} = ${Lk(reg.kv)}`);
          const e = eta ? eta(qd) : NaN;
          if (e > 0 && e <= 100) { reg.ev = e; reg.pv = gam * qd * u * hB / (e / 100); S.eq(X`\eta = ${lx(fmt(e, 1))}\,\%, \qquad P_e = \frac{\gamma\,Q\,H_B}{\eta} = ${L(reg.pv)}\,\mathrm{kW}`); }
        } else S.p('**a) It cannot be done with a valve:** it can only reduce the flow rate, and the one requested is higher than that of the operating point.');
        // b) velocidad: parábola de puntos semejantes
        if (hI > 0) {
          const m = hI / qd ** 2, x = Ct - m;
          const dis = Bt * Bt - 4 * x * At, qh = x === 0 ? -At / Bt : (-Bt - Math.sqrt(dis)) / (2 * x);
          if (qh > 0 && isFinite(qh)) {
            const r = qd / qh; reg.r = r; reg.qh = qh;
            S.p(`**b) Changing the rotational speed.** The affinity laws only relate points on the same parabola $H = m\\,Q^2$, so they cannot be applied between the operating point and the new one (a typical mistake when there is static head). Draw the parabola through the desired point and intersect it with the current curve:`);
            S.eq(X`m = \frac{${L(hI)}}{${Lk(qd)}^2} = ${Lk(m)} \quad\Rightarrow\quad ${polH(At, Bt, Ct)} = ${Lk(m)}\,Q^2 \quad\Rightarrow\quad Q_h = ${L(qh)}${U}`);
            const nn = ok(c.n2) ? c.n2 : c.n1;
            if (ok(nn)) { reg.n = nn * r; S.eq(X`n' = n\,\frac{Q'}{Q_h} = ${Lk(nn)} \cdot \frac{${Lk(qd)}}{${L(qh)}} = ${lx(fmt(reg.n, 0))}\,\mathrm{rpm}`); }
            else S.eq(X`\frac{n'}{n} = \frac{Q'}{Q_h} = \frac{${Lk(qd)}}{${L(qh)}} = ${lx(fmt(r, 3))}`);
            const e = eta ? eta(qh) : NaN;
            if (e > 0 && e <= 100) { reg.en = e; reg.pn = gam * qd * u * hI / (e / 100); S.p('The efficiency is that of the similar point $Q_h$:'); S.eq(X`\eta = ${lx(fmt(e, 1))}\,\%, \qquad P_e = \frac{\gamma\,Q\,H_I}{\eta} = ${L(reg.pn)}\,\mathrm{kW}`); }
            if (ok(reg.pv) && ok(reg.pn) && reg.pv > reg.pn) S.p(`Changing the speed uses $${L(reg.pv - reg.pn)}\\,\\mathrm{kW}$ less than the valve ($${lx(fmt(100 * (1 - reg.pn / reg.pv), 0))}\\,\\%$ less).`);
            if (r > 1.2) avisos.push('The desired flow rate would require raising the speed by more than 20%: check that the manufacturer allows it.');
          }
        }
      }
    }

    return { ...base, Q, H, K, Ka, q1, Hu, Pu, Pe, et, qbep, ebep, NPd, NPr, estado, hmax, Qlim, perdidas: K * Q * Q, hasp: ha, sola, reg, iter, tub, extra, pasos: S.pasos, avisos,
      va: tub ? tub.a.cv * Q : NaN, vi: tub ? tub.i.cv * Q : NaN };
  }

  // ---------- elección entre varias bombas ----------
  // lista: [{ n: nombre, sol }]. Descarta las que no valen y, de las demás, toma la de mayor rendimiento.
  function elegir(lista, qmin, uq, mar) {
    const un = UNI[uq] || UNI.m3h, pide = ok(qmin) && qmin > 0;
    const r = lista.map(({ n, sol }) => {
      const m = [];
      if (sol.err) m.push(sol.cod === 'altura' ? 'Does not reach the head' : 'Incomplete data');
      else {
        if (pide && sol.Q < qmin * (1 - 1e-9)) m.push('Does not reach the minimum flow rate');
        if (sol.extra) m.push('Outside its curve');
        if (sol.estado === 'cavita') m.push('Cavitates');
        else if (sol.estado === 'justo') m.push('Too little NPSH margin');
        else if (sol.estado === 'sin') m.push('Its NPSH is missing');
      }
      return { n, sol, motivos: m, vale: !m.length };
    });
    const val = r.map((x, i) => i).filter((i) => r[i].vale), eta = (i) => (ok(r[i].sol.et) ? r[i].sol.et : -1);
    // a igual rendimiento, la que menos potencia pide
    val.sort((a, b) => (Math.abs(eta(a) - eta(b)) > 0.05 ? eta(b) - eta(a) : (r[a].sol.Pe || 0) - (r[b].sol.Pe || 0)));
    const mejor = val.length ? val[0] : -1, S = secciones();
    S.P('Choice of the pump');
    S.p('The operating point of each pump is calculated in the same system. A pump is suitable if it meets all of these conditions:');
    S.p(`1) It overcomes the head of the system. ${pide ? `2) It moves at least $${Lk(qmin)}\\,${un.x}$. 3)` : '2)'} It works within the flow rates in its catalog. ${pide ? '4)' : '3)'} It does not cavitate: $NPSH_a - NPSH_r \\ge ${Lk(mar)}\\,\\mathrm{m}$.`);
    const v = (x, t) => (ok(x) ? t : '\\text{—}');
    S.eq(X`\begin{array}{l|cccc|l} \text{Pump} & Q\ (${un.x}) & H\ (\text{m}) & \eta\ (\%) & NPSH_a - NPSH_r\ (\text{m}) & \\\\ \hline ${r.map((x) => [`\\text{${x.n}}`, v(x.sol.Q, L(x.sol.Q)), v(x.sol.H, L(x.sol.H)), v(x.sol.et, lx(fmt(x.sol.et, 1))), v(x.sol.NPd - x.sol.NPr, L(x.sol.NPd - x.sol.NPr)), `\\text{${x.vale ? 'Suitable' : x.motivos.join(', ')}}`].join(' & ')).join('\\\\ ')} \end{array}`);
    let nota = '';
    if (mejor < 0) S.p('None meets all the conditions.');
    else {
      const b = r[mejor];
      const solo = val.length === 1;
      S.p(solo ? `Only **${b.n}** is suitable.` : ok(b.sol.et) ? `${val.length} are suitable. The one with the highest efficiency at its operating point is **${b.n}**, with $\\eta = ${lx(fmt(b.sol.et, 1))}\\,\\%$.` : `${val.length} are suitable, but without their efficiency curves they cannot be compared. **${b.n}** is shown.`);
      const men = val.filter((i) => ok(r[i].sol.Pe)).sort((a, c) => r[a].sol.Pe - r[c].sol.Pe)[0];
      if (men != null && men !== mejor && ok(b.sol.Pe) && r[men].sol.Pe < b.sol.Pe * 0.995) {
        const frase = (x, y) => `${r[men].n} has a lower efficiency, but uses less power (${x} versus ${y}) because it works at another flow rate and another head.`;
        const p1 = F(r[men].sol.Pe), p2 = F(b.sol.Pe);
        nota = frase(p1 + ' kW', p2 + ' kW');
        S.p(frase(`$${lx(p1)}\\,\\mathrm{kW}$`, `$${lx(p2)}\\,\\mathrm{kW}$`));
      }
    }
    return { r, mejor, validas: val, nota, paso: S.pasos[0] };
  }

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', ''];
    const txt = (s) => s.replace(/³/g, '$^3$').replace(/%/g, '\\%');
    for (const s of sol.pasos) {
      out.push('\\section*{' + txt(s.t) + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.split('$').map((t, i) => (i % 2 ? t : t.replace(/%/g, '\\%'))).join('$').replace(/\*\*(.+?)\*\*/g, '\\textbf{$1}') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Bombas = { resolver, elegir, latex, fmt, fsig, F, UNI, pvAgua, rhoAgua, muAgua, patmAlt, fDarcy, ajustar };
})(typeof window !== 'undefined' ? window : globalThis);
