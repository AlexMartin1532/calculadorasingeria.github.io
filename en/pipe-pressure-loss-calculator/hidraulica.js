// Generado desde /perdidas-de-carga-tuberias/hidraulica.js con herramientas/idiomas: no editar a mano
// Pérdidas de carga en tuberías de sección circular: Darcy-Weisbach, Colebrook-White y pérdidas singulares.
// Sin DOM: resuelve los tres problemas típicos (pérdida, caudal y diámetro) y la resolución
// paso a paso en LaTeX. Se puede cargar en Node para probar. Todo en unidades del SI.
(function (g) {
  const X = String.raw;
  const G = 9.81, RE_LAM = 2300, RE_TUR = 4000;

  // ---------- formato ----------
  // n cifras significativas sin ceros finales; potencia de 10 si es muy grande o muy pequeño
  function partes(x, n = 4) {
    if (!isFinite(x)) return ['—'];
    if (x === 0) return ['0'];
    const [m, e] = x.toExponential(n - 1).split('e'), ex = +e;
    if (ex >= 6 || ex < -3) return [String(+m).replace('.', '.'), ex];
    return [String(+x.toPrecision(n)).replace('.', '.')];
  }
  const fmt = (x, n) => { const [m, e] = partes(x, n); return e === undefined ? m : m + '·10' + String(e).replace(/[-\d]/g, (c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[c] || '⁻'); };
  const T = (x, n) => { const [m, e] = partes(x, n); return m.replace(',', '.') + (e === undefined ? '' : X`\cdot 10^{${e}}`); };
  const Tp = (x, n) => (x < 0 ? '(' + T(x, n) + ')' : T(x, n));
  // presión con la unidad que se lee mejor
  const uniP = (p) => { const a = Math.abs(p); return a >= 1e6 ? [1e6, 'MPa'] : a >= 1e3 ? [1e3, 'kPa'] : [1, 'Pa']; };
  const presion = (p) => { const [k, u] = uniP(p); return fmt(p / k) + ' ' + u; };
  const TP = (p) => { const [k, u] = uniP(p); return T(p / k) + X`\ \mathrm{${u}}`; };
  const TPa = (p) => (Math.abs(p) < 1e3 ? TP(p) : T(p, 5) + X`\ \mathrm{Pa} = ` + TP(p));
  const pot = (w) => (Math.abs(w) >= 1e3 ? [w / 1e3, 'kW'] : [w, 'W']);

  // ---------- fluidos ----------
  // Agua a 1 atm: densidad de Kell (1975) y viscosidad de la correlación simplificada de IAPWS (SR6-08); 0 a 100 °C
  function agua(t) {
    const rho = (999.83952 + 16.945176 * t - 7.9870401e-3 * t ** 2 - 46.170461e-6 * t ** 3 + 105.56302e-9 * t ** 4 - 280.54253e-12 * t ** 5) / (1 + 16.87985e-3 * t);
    const r = (t + 273.15) / 300;
    return { rho, mu: 1e-6 * (280.68 * r ** -1.9 + 511.45 * r ** -7.7 + 61.131 * r ** -19.6 + 0.45903 * r ** -40) };
  }
  // Aire seco a 1 atm: gas ideal y ley de Sutherland; -50 a 300 °C
  function aire(t) {
    const K = t + 273.15;
    return { rho: 101325 / (287.05 * K), mu: 1.716e-5 * (K / 273.15) ** 1.5 * (273.15 + 110.4) / (K + 110.4) };
  }
  const FLUIDOS = {
    agua: { n: 'Water', t: [0, 100], f: agua },
    aire: { n: 'Air at 1 atm', t: [-50, 300], f: aire },
    aceite: { n: 'SAE 30 oil at 20 °C', rho: 891, mu: 0.29 },
    glicerina: { n: 'Glycerin at 20 °C', rho: 1260, mu: 1.49 },
    gasolina: { n: 'Gasoline at 20 °C', rho: 680, mu: 2.92e-4 },
    queroseno: { n: 'Kerosene at 20 °C', rho: 804, mu: 1.92e-3 },
    etanol: { n: 'Ethanol at 20 °C', rho: 789, mu: 1.2e-3 },
    mercurio: { n: 'Mercury at 20 °C', rho: 13550, mu: 1.56e-3 },
    otro: { n: 'Other fluid' },
  };
  // Rugosidad absoluta de tubos nuevos, en mm
  const MATERIALES = {
    acero: ['Commercial steel or wrought iron', 0.045], galv: ['Galvanized iron', 0.15], fund: ['Cast iron', 0.26], fundasf: ['Asphalted cast iron', 0.12],
    pvc: ['PVC, PE or copper (drawn tubing)', 0.0015], liso: ['Smooth (glass)', 0], horm: ['Smooth concrete (0.3 to 3)', 0.3], rem: ['Riveted steel (0.9 to 9)', 0.9], otro: ['Other roughness', null],
  };
  const ACCESORIOS = {
    ent: ['Sharp-edged entrance', 0.5], entred: ['Rounded entrance', 0.04], entsal: ['Reentrant entrance (the pipe protrudes)', 0.8], sal: ['Discharge into a tank', 1],
    c90r: ['90° elbow, threaded', 1.5], c90b: ['90° elbow, flanged', 0.3], c90lr: ['90° long radius elbow, threaded', 0.7], c90lb: ['90° long radius elbow, flanged', 0.2], c45r: ['45° elbow, threaded', 0.4], c45b: ['45° long radius elbow, flanged', 0.2], c180r: ['180° return bend, threaded', 1.5], c180b: ['180° return bend, flanged', 0.2],
    tpr: ['Threaded tee, line flow', 0.9], tdr: ['Threaded tee, branch flow', 2], tpb: ['Flanged tee, line flow', 0.2], tdb: ['Flanged tee, branch flow', 1], uni: ['Threaded union', 0.08],
    vc: ['Gate valve, open', 0.15], vc14: ['Gate valve, ¼ closed', 0.26], vc12: ['Gate valve, ½ closed', 2.1], vc34: ['Gate valve, ¾ closed', 17], vg: ['Globe valve, open', 10], va: ['Angle valve, open', 2], vb: ['Ball valve, open', 0.05], vb13: ['Ball valve, ⅓ closed', 5.5], vr: ['Swing check valve', 2],
    otro: ['Other fitting (own K)', null],
  };
  // Tubos comerciales: [nombre, diámetro exterior, espesor] en mm
  const TUBOS = {
    acero: ['EN 10255 steel, medium series', [['DN 15', 21.3, 2.6], ['DN 20', 26.9, 2.6], ['DN 25', 33.7, 3.2], ['DN 32', 42.4, 3.2], ['DN 40', 48.3, 3.2], ['DN 50', 60.3, 3.6], ['DN 65', 76.1, 3.6], ['DN 80', 88.9, 4], ['DN 100', 114.3, 4.5], ['DN 125', 139.7, 5], ['DN 150', 165.1, 5]]],
    pvc: ['PVC pressure pipe PN 10', [['50 × 2,4', 50, 2.4], ['63 × 3,0', 63, 3], ['75 × 3,6', 75, 3.6], ['90 × 4,3', 90, 4.3], ['110 × 4,2', 110, 4.2], ['125 × 4,8', 125, 4.8], ['160 × 6,2', 160, 6.2], ['200 × 7,7', 200, 7.7], ['250 × 9,6', 250, 9.6], ['315 × 12,1', 315, 12.1]]],
  };
  const interior = (t) => +(t[1] - 2 * t[2]).toFixed(1);

  // ---------- factor de fricción (Darcy) ----------
  const ladoCole = (rr, Re, f) => (1 / (-2 * Math.log10(rr / 3.7 + 2.51 / (Re * Math.sqrt(f))))) ** 2;
  function colebrook(Re, rr) { // Newton en x = 1/√f
    let x = 1 / Math.sqrt(haaland(Re, rr));
    for (let i = 0; i < 50; i++) {
      const a = rr / 3.7 + 2.51 * x / Re, d = (x + 2 * Math.log10(a)) / (1 + 2 * 2.51 / (Re * a * Math.LN10));
      x -= d;
      if (Math.abs(d) < 1e-14 * x) break;
    }
    return 1 / (x * x);
  }
  const haaland = (Re, rr) => (-1.8 * Math.log10((rr / 3.7) ** 1.11 + 6.9 / Re)) ** -2;
  const swamee = (Re, rr) => 0.25 / Math.log10(rr / 3.7 + 5.74 / Re ** 0.9) ** 2;
  const rugoso = (rr) => (rr > 0 ? (-2 * Math.log10(rr / 3.7)) ** -2 : NaN);
  const METODOS = { colebrook: ['Colebrook-White', colebrook], haaland: ['Haaland', haaland], swamee: ['Swamee-Jain', swamee] };
  const friccion = (Re, rr, m = 'colebrook') => (Re < RE_LAM ? 64 / Re : METODOS[m][1](Re, rr));
  // Rugosidad relativa que da f a ese Re (para leer el diagrama)
  const rugDe = (Re, f) => 3.7 * (10 ** (-1 / (2 * Math.sqrt(f))) - 2.51 / (Re * Math.sqrt(f)));

  // ---------- estado con Q y D conocidos ----------
  function estado(c, Q, D) {
    const nu = c.mu / c.rho, A = Math.PI * D * D / 4, V = Q / A, Re = V * D / nu, rr = c.eps / D, f = friccion(Re, rr, c.metodo);
    const hv = V * V / (2 * G), hf = f * c.L / D * hv, hs = c.K * hv, h = hf + hs;
    return { Q, D, A, V, nu, Re, rr, f, hv, hf, hs, h, dpL: c.rho * G * h, dp: c.rho * G * (h + c.dz), P: c.rho * G * Q * h };
  }
  // Raíz de fn creciente en escala logarítmica
  function biseccion(fn, a, b) {
    let x = Math.log(a), y = Math.log(b);
    for (let i = 0; i < 200 && y - x > 1e-15; i++) { const m = (x + y) / 2; if (fn(Math.exp(m)) > 0) y = m; else x = m; }
    return Math.exp((x + y) / 2);
  }

  function resolver(d) {
    const c = { metodo: 'colebrook', dz: 0, acc: [], ...d };
    const pos = (v) => isFinite(v) && v > 0;
    if (!pos(c.rho) || !pos(c.mu)) return { err: 'The density and viscosity of the fluid must be numbers greater than zero.' };
    if (!pos(c.L)) return { err: 'The pipe length must be a number greater than zero.' };
    if (!(c.eps >= 0) || !isFinite(c.eps)) return { err: 'The roughness must be a number equal to or greater than zero.' };
    if (!isFinite(c.dz)) return { err: 'The elevation change must be a number (0 if the pipe is horizontal).' };
    if (c.modo !== 'd' && !pos(c.D)) return { err: 'The inside diameter must be a number greater than zero.' };
    if (c.modo !== 'q' && !pos(c.Q) && !(c.modo === 'h' && pos(c.V))) return { err: 'The flow rate must be a number greater than zero.' };
    if (c.modo !== 'd' && c.eps >= c.D / 2) return { err: 'The roughness is too large for that diameter. Check that it is in millimeters.' };
    for (const a of c.acc) {
      if (!(a.n >= 0) || !isFinite(a.n) || a.n % 1) return { err: 'The number of fittings must be an integer: 0, 1, 2…' };
      if (!(a.k >= 0) || !isFinite(a.k)) return { err: 'The coefficient K of each fitting must be a number equal to or greater than zero.' };
    }
    c.acc = c.acc.filter((a) => a.n > 0);
    c.K = c.acc.reduce((s, a) => s + a.n * a.k, 0);
    let hd = null;
    if (c.modo !== 'h') {
      if (c.dpDato !== undefined) {
        if (!isFinite(c.dpDato)) return { err: 'The available pressure drop must be a number.' };
        hd = c.dpDato / (c.rho * G) - c.dz;
        if (!(hd > 0)) return { err: `With a pressure drop of ${presion(c.dpDato)} and an elevation change of ${fmt(c.dz)} m there is no energy left to overcome friction: the fluid does not flow toward point 2.` };
      } else {
        hd = c.hDato;
        if (!pos(hd)) return { err: 'The available head loss must be a number greater than zero.' };
      }
    }
    let e, iter = null, salto = false;
    const nu = c.mu / c.rho;
    if (c.modo === 'h') {
      e = estado(c, pos(c.Q) ? c.Q : c.V * Math.PI * c.D ** 2 / 4, c.D);
    } else if (c.modo === 'q') {
      const A = Math.PI * c.D ** 2 / 4;
      const V = biseccion((v) => estado(c, v * A, c.D).h - hd, 1e-12, 1e6);
      e = estado(c, V * A, c.D);
      iter = iterar(c.eps > 0 ? rugoso(c.eps / c.D) : 0.02, (f) => { const v = Math.sqrt(2 * G * hd / (f * c.L / c.D + c.K)); const Re = v * c.D / nu; return { x: v, Re, rr: c.eps / c.D, f: friccion(Re, c.eps / c.D, c.metodo) }; });
    } else {
      const lim = Math.max(1e-7, c.eps * 2.01);
      if (estado(c, c.Q, lim).h < hd) return { err: 'With this data the diameter is smaller than the roughness itself. Check the units.' };
      const D = 1 / biseccion((i) => estado(c, c.Q, 1 / i).h - hd, 1e-4, 1 / lim);
      e = estado(c, c.Q, D);
      const dDe = (f) => { let D = 0.1; for (let i = 0; i < 300; i++) { const n = (8 * c.Q ** 2 / (Math.PI ** 2 * G * hd) * (f * c.L + c.K * D)) ** 0.2; if (Math.abs(n - D) < 1e-14 * n) { D = n; break; } D = n; } return D; };
      iter = iterar(0.02, (f) => { const D = dDe(f), Re = 4 * c.Q / (Math.PI * D * nu), rr = c.eps / D; return { x: D, Re, rr, f: friccion(Re, rr, c.metodo) }; });
    }
    if (hd !== null && Math.abs(e.h / hd - 1) > 1e-6) salto = true; // entre laminar y turbulento h da un salto
    if (iter && (salto || Math.abs(iter[iter.length - 1].x / (c.modo === 'q' ? e.V : e.D) - 1) > 1e-3)) iter = null;

    const reg = e.Re < RE_LAM ? 'lam' : e.Re < RE_TUR ? 'tra' : 'tur';
    const s = { ...e, c, modo: c.modo, reg, hd, iter, salto, K: c.K, avisos: [], Leq: c.K * e.D / e.f };
    s.comp = reg === 'lam' ? [['Laminar, 64/Re', 64 / e.Re]] : [
      ['Colebrook-White', colebrook(e.Re, e.rr)], ['Haaland', haaland(e.Re, e.rr)], ['Swamee-Jain', swamee(e.Re, e.rr)],
      ...(e.rr < 1e-6 && e.Re < 1e5 ? [['Blasius (smooth pipe)', 0.316 / e.Re ** 0.25]] : []), ...(e.rr > 0 ? [['Fully rough (Re → ∞)', rugoso(e.rr)]] : [])];
    if (c.modo === 'd' && TUBOS[c.serie]) {
      const t = TUBOS[c.serie][1].find((x) => interior(x) / 1000 >= e.D);
      if (t) { const di = interior(t); s.com = { serie: TUBOS[c.serie][0], n: t[0], di, e: estado(c, c.Q, di / 1000) }; }
      else s.avisos.push(`The required diameter is larger than that of the largest pipe in the “${TUBOS[c.serie][0]}” series of this calculator.`);
    }
    avisar(s);
    pasos(s);
    return s;
  }
  function iterar(f0, fn) {
    const it = []; let f = f0;
    for (let i = 0; i < 40; i++) {
      const r = fn(f); it.push({ f0: f, ...r });
      if (Math.abs(r.f / f - 1) < 3e-5) break;
      f = r.f;
    }
    return it.length > 12 ? [...it.slice(0, 11), it[it.length - 1]] : it;
  }
  function avisar(s) {
    const c = s.c, a = s.avisos, gas = c.rho < 50;
    if (s.salto) a.push('The value falls exactly in the jump between laminar and turbulent flow: there is no unique solution. The limit, Re = 2300, is shown.');
    else if (s.reg === 'tra') a.push('Re is between 2300 and 4000 (transition): the flow is unstable and f is not well defined. The turbulent flow formula is used, which gives a larger loss and is on the safe side.');
    if (s.reg === 'lam' && s.K > 0) a.push('In laminar flow the K coefficients in the tables are less reliable, because they are measured in turbulent flow.');
    if (s.rr > 0.05) a.push('The relative roughness exceeds 0.05, the limit of the Moody chart.');
    if (!gas && s.V > 3) a.push(`The velocity (${fmt(s.V, 3)} m/s) is high for a liquid: it is usually limited to about 3 m/s to avoid noise, erosion and water hammer.`);
    if (gas && s.V > 100) a.push('At that velocity the gas can no longer be treated as incompressible (Mach number above 0.3).');
    else if (gas && s.dpL > 0.1 * 101325) a.push('The loss exceeds 10% of atmospheric pressure: if the gas is at a similar pressure, the density changes along the pipe and the incompressible calculation is no longer valid.');
  }

  // ---------- resolución paso a paso ----------
  function pasos(s) {
    const c = s.c, P = [], u = (x) => X`\ \mathrm{${x}}`;
    let b;
    const S = (t) => { b = []; P.push({ t, b }); }, p = (t) => b.push({ p: t }), q = (t) => b.push({ eq: t });
    const m2 = u('m^2'), ms = u('m/s'), m = u('m'), q3 = u('m^3/s');
    const vel = () => { S('Mean velocity'); q(X`A = \frac{\pi D^2}{4} = \frac{\pi \cdot ${T(s.D)}^2}{4} = ${T(s.A)}${m2}`); if (c.Q > 0) q(X`V = \frac{Q}{A} = \frac{${T(s.Q)}}{${T(s.A)}} = ${T(s.V)}${ms}`); else q(X`V = ${T(s.V)}${ms} \quad\Rightarrow\quad Q = V A = ${T(s.V)} \cdot ${T(s.A)} = ${T(s.Q)}${q3}`); };
    const reynolds = () => {
      S('Reynolds number');
      q(X`Re = \frac{V D}{\nu} = \frac{${T(s.V)} \cdot ${T(s.D)}}{${T(s.nu)}} = ${T(s.Re)}`);
      p(s.reg === 'lam' ? '$Re < 2300$: laminar flow. The roughness has no effect.' : s.reg === 'tra' ? '$2300 < Re < 4000$: transition zone. $f$ is taken as in turbulent flow, on the safe side.' : '$Re > 4000$: turbulent flow. The relative roughness is needed.');
      if (s.reg !== 'lam') q(X`\frac{\varepsilon}{D} = \frac{${T(c.eps * 1000)}}{${T(s.D * 1000)}} = ${T(s.rr)}`);
    };
    const factor = () => {
      S('Friction factor');
      if (s.reg === 'lam') { q(X`f = \frac{64}{Re} = \frac{64}{${T(s.Re)}} = ${T(s.f)}`); return; }
      if (c.metodo === 'haaland') { q(X`\frac{1}{\sqrt{f}} = -1.8\log_{10}\left[\left(\frac{\varepsilon/D}{3.7}\right)^{1.11} + \frac{6.9}{Re}\right] = -1.8\log_{10}\left[\left(\frac{${T(s.rr)}}{3.7}\right)^{1.11} + \frac{6.9}{${T(s.Re)}}\right] = ${T(1 / Math.sqrt(s.f))}`); q(`f = ${T(s.f)}`); return; }
      if (c.metodo === 'swamee') { q(X`f = \frac{0.25}{\left[\log_{10}\left(\frac{\varepsilon/D}{3.7} + \frac{5.74}{Re^{0.9}}\right)\right]^2} = \frac{0.25}{\left[\log_{10}\left(\frac{${T(s.rr)}}{3.7} + \frac{5.74}{(${T(s.Re)})^{0.9}}\right)\right]^2} = ${T(s.f)}`); return; }
      p('The Colebrook-White equation is used. Since $f$ appears on both sides, it is solved by iteration:');
      q(X`\frac{1}{\sqrt{f}} = -2\log_{10}\left(\frac{\varepsilon/D}{3.7} + \frac{2.51}{Re\sqrt{f}}\right)`);
      const fr = s.rr > 0 ? rugoso(s.rr) : 0.02, F = [fr];
      for (let i = 0; i < 12; i++) { const n = ladoCole(s.rr, s.Re, F[i]); F.push(n); if (T(n) === T(F[i])) break; }
      if (s.rr > 0) { p('First value: that of a fully rough pipe, without the $Re$ term.'); q(X`f_0 = \left[-2\log_{10}\left(\frac{${T(s.rr)}}{3.7}\right)\right]^{-2} = ${T(fr)}`); }
      else { p('The pipe is smooth, so start with a typical value.'); q('f_0 = 0.02'); }
      q(X`\frac{1}{\sqrt{f_1}} = -2\log_{10}\left(\frac{${T(s.rr)}}{3.7} + \frac{2.51}{${T(s.Re)}\sqrt{${T(fr)}}}\right) = ${T(1 / Math.sqrt(F[1]))} \quad\Rightarrow\quad f_1 = ${T(F[1])}`);
      if (F.length > 2) q(F.slice(2).map((f, i) => `f_{${i + 2}} = ${T(f)}`).join(X`,\quad `));
      p(`The value no longer changes: $f = ${T(s.f)}$. It is the same one read from the Moody chart.`);
    };
    const perdidas = (comprobar) => {
      S(comprobar ? 'Check of the head loss' : 'Major loss (Darcy-Weisbach)');
      q(X`h_f = f\,\frac{L}{D}\,\frac{V^2}{2g} = ${T(s.f)} \cdot \frac{${T(c.L)}}{${T(s.D)}} \cdot \frac{${T(s.V)}^2}{2 \cdot 9.81} = ${T(s.hf)}${m}`);
      if (!comprobar) S('Minor losses (fittings)');
      if (s.K > 0) {
        q(X`\sum K = ${c.acc.map((a) => (a.n === 1 ? T(a.k) : a.n + X` \cdot ` + T(a.k))).join(' + ')}${c.acc.length > 1 || c.acc[0].n > 1 ? ' = ' + T(s.K) : ''}`);
        q(X`h_s = \sum K\,\frac{V^2}{2g} = ${T(s.K)} \cdot \frac{${T(s.V)}^2}{2 \cdot 9.81} = ${T(s.hs)}${m}`);
        if (!comprobar) { p('It is equivalent to lengthening the straight pipe by:'); q(X`L_{eq} = \frac{\sum K\, D}{f} = \frac{${T(s.K)} \cdot ${T(s.D)}}{${T(s.f)}} = ${T(s.Leq)}${m}`); }
      } else if (!comprobar) p('There are no fittings: $h_s = 0$.');
      if (!comprobar) S('Total head loss');
      q(X`h_L = h_f + h_s = ${T(s.hf)} + ${T(s.hs)} = ${T(s.h)}${m}`);
      if (comprobar && !s.salto) p('It matches the available loss.');
    };
    const presiones = () => {
      S('Pressure drop and power');
      q(X`\Delta p_L = \rho g h_L = ${T(c.rho)} \cdot 9.81 \cdot ${T(s.h)} = ${TPa(s.dpL)}`);
      if (c.dz) {
        p('With the same pipe diameter at both ends, $V_1 = V_2$ and the energy equation between 1 and 2 becomes:');
        q(X`p_1 - p_2 = \rho g\,(h_L + z_2 - z_1) = ${T(c.rho)} \cdot 9.81 \cdot (${T(s.h)} ${c.dz < 0 ? '-' : '+'} ${T(Math.abs(c.dz))}) = ${TPa(s.dp)}`);
      }
      const [w, un] = pot(s.P);
      p('Power lost through friction:');
      q(X`P = \rho g Q h_L = ${T(c.rho)} \cdot 9.81 \cdot ${T(s.Q)} \cdot ${T(s.h)} = ${T(w)}${u(un)}`);
    };

    S('Data in SI units');
    q(X`\rho = ${T(c.rho)}${u('kg/m^3')}, \qquad \mu = ${T(c.mu)}${u('Pa\\cdot s')}, \qquad \nu = \frac{\mu}{\rho} = ${T(s.nu)}${u('m^2/s')}`);
    q([c.modo !== 'd' && `D = ${T(c.D)}${m}`, `L = ${T(c.L)}${m}`, X`\varepsilon = ${T(c.eps * 1000)}${u('mm')}`, c.modo !== 'q' && c.Q > 0 && `Q = ${T(c.Q)}${q3}`, c.dz && `z_2 - z_1 = ${T(c.dz)}${m}`].filter(Boolean).join(X`, \qquad `));
    if (c.modo === 'h') { vel(); reynolds(); factor(); perdidas(); presiones(); s.pasos = P; return; }

    S('Available head loss');
    if (c.dpDato !== undefined) {
      p('From the energy equation between 1 and 2, with $V_1 = V_2$:');
      q(X`h_L = \frac{p_1 - p_2}{\rho g} - (z_2 - z_1) = \frac{${T(c.dpDato, 5)}}{${T(c.rho)} \cdot 9.81} - ${Tp(c.dz)} = ${T(s.hd)}${m}`);
    } else q(`h_L = ${T(s.hd)}${m}`);
    const kk = s.K > 0;
    if (kk) q(X`\sum K = ${c.acc.map((a) => (a.n === 1 ? T(a.k) : a.n + X` \cdot ` + T(a.k))).join(' + ')} = ${T(s.K)}`);
    if (c.modo === 'q') {
      S('Velocity as a function of f');
      q(X`h_L = \left(f\,\frac{L}{D}${kk ? X` + \sum K` : ''}\right)\frac{V^2}{2g} \quad\Rightarrow\quad V = \sqrt{\frac{2 g h_L}{f\,\frac{L}{D}${kk ? X` + \sum K` : ''}}}`);
      q(X`V = \sqrt{\frac{2 \cdot 9.81 \cdot ${T(s.hd)}}{${T(c.L / c.D)}\,f${kk ? ' + ' + T(s.K) : ''}}}`);
    } else {
      S('Diameter as a function of f');
      p('Substitute $V = 4Q/(\\pi D^2)$ into the head loss and solve for $D$:');
      q(X`h_L = \left(f\,\frac{L}{D}${kk ? X` + \sum K` : ''}\right)\frac{8 Q^2}{\pi^2 g D^4} \quad\Rightarrow\quad D = \left[\frac{8 Q^2}{\pi^2 g h_L}\left(f L${kk ? X` + \sum K\, D` : ''}\right)\right]^{1/5}`);
      if (kk) p('With fittings $D$ also appears on the right: it is found by repeating the calculation with the last $D$ until it no longer changes.');
      q(X`Re = \frac{4Q}{\pi D \nu} = \frac{4 \cdot ${T(c.Q)}}{\pi \cdot ${T(s.nu)} \cdot D}`);
    }
    S('Iteration');
    if (s.iter) {
      const lam = s.iter.some((i) => i.Re < RE_LAM), d3 = c.modo === 'd';
      p(`$f$ depends on $Re$, and $Re$ depends on ${d3 ? '$D$' : '$V$'}, which is unknown. Assume $f$, calculate ${d3 ? '$D$' : '$V$'} and $Re$, and get a new $f$ with ${METODOS[c.metodo][0]}${lam ? ' (or $64/Re$ if $Re < 2300$)' : ''}. Repeat until they match${!d3 && c.eps > 0 ? '. The first $f$ is the fully rough pipe value' : ''}.`);
      q(X`\begin{array}{c|cccc} i & f & ${d3 ? X`D\ (\mathrm{mm})` : X`V\ (\mathrm{m/s})`} & Re & f_{\text{new}} \\ \hline ${s.iter.map((r, i) => `${i === s.iter.length - 1 && s.iter.length === 12 ? X`\cdots` : i + 1} & ${T(r.f0)} & ${T(d3 ? r.x * 1000 : r.x)} & ${T(r.Re)} & ${T(r.f)}`).join(X` \\ `)} \end{array}`);
    } else p('Iterating with $f$ does not reach a stable value, so it is solved by bisection: values are tried until the calculated loss equals the available one.');
    S('Result');
    if (c.modo === 'q') { q(X`V = ${T(s.V)}${ms}, \qquad Re = ${T(s.Re)}, \qquad f = ${T(s.f)}`); q(X`Q = V\,\frac{\pi D^2}{4} = ${T(s.V)} \cdot \frac{\pi \cdot ${T(s.D)}^2}{4} = ${T(s.Q)}${q3} = ${T(s.Q * 1000)}${u('L/s')}`); }
    else {
      q(X`D = ${T(s.D)}${m} = ${T(s.D * 1000)}${u('mm')}, \qquad Re = ${T(s.Re)}, \qquad f = ${T(s.f)}`);
      q(X`V = \frac{4Q}{\pi D^2} = \frac{4 \cdot ${T(s.Q)}}{\pi \cdot ${T(s.D)}^2} = ${T(s.V)}${ms}`);
    }
    perdidas(true);
    if (s.com) {
      const t = s.com;
      S('Commercial pipe');
      p(`The pipe must be equal to or larger than the calculated one. In the “${t.serie}” series the next one is ${t.n}, with an inside diameter of ${fmt(t.di)} mm:`);
      q(X`V = ${T(t.e.V)}${ms}, \qquad Re = ${T(t.e.Re)}, \qquad f = ${T(t.e.f)}, \qquad h_L = ${T(t.e.h)}${m} \le ${T(s.hd)}${m}`);
    }
    presiones();
    s.pasos = P;
  }

  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb,textcomp}', '\\begin{document}', ''];
    const txt = (t) => t.replace(/×/g, '$\\times$').replace(/(^|[^\\])%/g, '$1\\%');
    for (const s of sol.pasos) {
      out.push('\\section*{' + s.t + '}');
      for (const b of s.b) out.push(b.p ? b.p.split('$').map((t, i) => (i % 2 ? t : txt(t))).join('$') + '\n' : '\\[ ' + b.eq + ' \\]\n');
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Hidraulica = { resolver, estado, colebrook, haaland, swamee, rugoso, friccion, rugDe, agua, aire, latex, fmt, presion, pot, interior, FLUIDOS, MATERIALES, ACCESORIOS, TUBOS, METODOS, G, RE_LAM, RE_TUR };
})(typeof window !== 'undefined' ? window : globalThis);
