// Generado desde /calculadora-vigas/engine.js con herramientas/idiomas: no editar a mano
// Motor de cálculo de vigas isostáticas e hiperestáticas, también continuas y con rótulas. Sin DOM.
// Cargas: P puntual, q uniforme, t trapezoidal (q1 en a, q2 en b) y M momento.
// Convenios: P y q positivas hacia abajo; momentos aplicados positivos antihorarios;
// flector positivo = tracción en la fibra inferior; cortante = fuerzas a la izquierda (arriba +).
(function (root) {
  const EPS = 1e-9;

  // d decimales; si al redondear se perdería precisión (valores pequeños), 3 cifras significativas
  function fmt(v, d = 2) {
    if (Math.abs(v) < 1e-9) v = 0;
    let s = v.toFixed(d);
    if (v && Math.abs(+s - v) > 0.005 * Math.abs(v)) s = v.toFixed(Math.min(12, Math.max(d, 2 - Math.floor(Math.log10(Math.abs(v))))));
    if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
    return s.replace('.', '.');
  }
  // Números y signos en LaTeX (coma decimal como {,})
  const t = (v, d = 2) => fmt(v, d).replace(',', '.');
  const sg = (v, d) => (v < 0 ? '- ' + t(-v, d) : '+ ' + t(v, d));
  // Cifras significativas, sin ceros finales (coeficientes de las integrales)
  function tsig(v, n = 5) {
    if (Math.abs(v) < 1e-9) return '0';
    const dec = Math.min(10, Math.max(0, n - 1 - Math.floor(Math.log10(Math.abs(v)))));
    let s = v.toFixed(dec);
    if (s.includes('.')) s = s.replace(/\.?0+$/, '');
    return s.replace('.', '.');
  }
  // Suma de términos [coeficiente, símbolo] en LaTeX
  function suma(terminos) {
    const tz = terminos.filter(([c]) => Math.abs(c) >= 1e-9);
    return tz.map(([c, x], i) => {
      const a = tsig(Math.abs(c)), k = x && a === '1' ? x : a + (x ? '\\,' + x : '');
      return (c < 0 ? (i ? '- ' : '-') : i ? '+ ' : '') + k;
    }).join(' ') || '0';
  }
  const kN = '\\,\\text{kN}', kNm = '\\,\\text{kN}\\cdot\\text{m}', m_ = '\\,\\text{m}';

  function validar(v) {
    const errores = [];
    const num = (n) => typeof n === 'number' && isFinite(n);
    if (!['biapoyada', 'voladizo', 'empapoyada', 'biempotrada', 'general'].includes(v.tipo)) errores.push('Invalid beam type.');
    if (!num(v.L) || v.L <= 0) {
      errores.push('The length L must be a number greater than 0.');
      return errores;
    }
    if (v.tipo === 'biapoyada') {
      const xA = v.xA ?? 0, xB = v.xB ?? v.L;
      if (!num(xA) || !num(xB)) errores.push('The position of a support is missing.');
      else if (xA < 0 || xB > v.L || xA >= xB) errores.push(`The supports must satisfy 0 ≤ x<sub>A</sub> < x<sub>B</sub> ≤ L (${fmt(v.L)} m).`);
    }
    if (v.tipo === 'empapoyada') {
      const xE = v.lado === 'der' ? v.L : 0, xB = v.xB ?? (v.lado === 'der' ? 0 : v.L);
      if (!num(xB) || xB < 0 || xB > v.L) errores.push(`Roller support B must be between 0 and L (${fmt(v.L)} m).`);
      else if (Math.abs(xB - xE) < 1e-9 * v.L) errores.push('Roller support B cannot be at the fixed end.');
    }
    if (v.tipo === 'general') {
      const ap = v.apoyos || [], ro = v.rotulas || [], eps = 1e-6 * v.L;
      if (!ap.length) errores.push('Add at least one support.');
      ap.forEach((a, i) => {
        if (!['fijo', 'movil', 'empotr'].includes(a.t)) errores.push(`Support ${i + 1}: invalid type.`);
        else if (!num(a.x) || a.x < 0 || a.x > v.L) errores.push(`Support ${i + 1}: position x must be between 0 and L (${fmt(v.L)} m).`);
        else if (a.t === 'empotr' && a.x > eps && a.x < v.L - eps) errores.push(`Support ${i + 1}: a fixed support can only be at an end of the beam (x = 0 or x = L).`);
        else if (ap.some((o, j) => j < i && Math.abs(o.x - a.x) < eps)) errores.push(`Support ${i + 1}: there is already another support at that point.`);
      });
      ro.forEach((x, i) => {
        if (!num(x) || x <= eps || x >= v.L - eps) errores.push(`Hinge ${i + 1}: it must be between the ends of the beam, not at them.`);
        else if (ro.some((o, j) => j < i && Math.abs(o - x) < eps)) errores.push(`Hinge ${i + 1}: there is already another hinge at that point.`);
        else if ((v.cargas || []).some((c) => c.tipo === 'M' && Math.abs(c.x - x) < eps)) errores.push(`Hinge ${i + 1}: there is a moment applied exactly at the hinge. Move it slightly to the left or to the right to show which side it acts on.`);
      });
      if (!errores.length && !ap.some((a) => a.t !== 'movil') && (v.cargas || []).some((c) => c.tipo === 'P' && c.P && num(c.ang) && Math.abs(c.ang - 90) > 1e-9)) errores.push('There are inclined loads and all the supports are rollers: nothing holds the beam horizontally. Add a pinned support.');
    }
    if (v.fy !== undefined && (!num(v.fy) || v.fy <= 0)) errores.push('The yield strength f<sub>y</sub> must be a number greater than 0.');
    if (v.gM !== undefined && (!num(v.gM) || v.gM < 1)) errores.push('The partial factor γ<sub>M</sub> must be a number greater than or equal to 1.');
    (v.cargas || []).forEach((c, i) => {
      const n = `Load ${i + 1}`;
      if (c.tipo === 'P' || c.tipo === 'M') {
        const val = c.tipo === 'P' ? c.P : c.M;
        if (!num(val) || !num(c.x)) errores.push(`${n}: a value is missing or is not a number.`);
        else if (c.x < 0 || c.x > v.L) errores.push(`${n}: position x must be between 0 and L (${fmt(v.L)} m).`);
        else if (c.tipo === 'P' && c.ang !== undefined && (!num(c.ang) || c.ang < 0 || c.ang > 180)) errores.push(`${n}: the angle must be between 0° and 180°.`);
      } else if (c.tipo === 'q' || c.tipo === 't') {
        if (!(c.tipo === 'q' ? num(c.q) : num(c.q1) && num(c.q2)) || !num(c.a) || !num(c.b)) errores.push(`${n}: a value is missing or is not a number.`);
        else if (c.a < 0 || c.b > v.L || c.a >= c.b) errores.push(`${n}: the loaded length must satisfy 0 ≤ start < end ≤ L (${fmt(v.L)} m).`);
      } else errores.push(`${n}: invalid load type.`);
    });
    return errores;
  }

  // Carga repartida c a la izquierda de x: fuerza total y momento respecto a x
  const qV = (c, x) => { const u = Math.min(x, c.b) - c.a; return x > c.a ? c.q1 * u + (c.k * u * u) / 2 : 0; };
  const qM = (c, x) => {
    if (x <= c.a) return 0;
    const u = Math.min(x, c.b) - c.a, s = x - c.a;
    return c.q1 * (u * s - (u * u) / 2) + c.k * ((u * u * s) / 2 - u ** 3 / 3);
  };
  // Raíces de c0 + c1·x + c2·x² dentro de (a, b)
  function raices([c0, c1, c2 = 0], a, b) {
    let r = [];
    if (Math.abs(c2) > 1e-12) {
      const d = c1 * c1 - 4 * c2 * c0;
      if (d > 0) { const q = -(c1 + (c1 < 0 ? -1 : 1) * Math.sqrt(d)) / 2; r = [q / c2, ...(q ? [c0 / q] : [])]; }
    } else if (Math.abs(c1) > 1e-12) r = [-c0 / c1];
    return r.filter((x) => x > a + 1e-9 && x < b - 1e-9).sort((u, v) => u - v);
  }
  const int1 = (c) => [0, ...c.map((v, k) => v / (k + 1))]; // primitiva de un polinomio
  const pol = (c, x) => c.reduceRight((s, v) => s * x + v, 0);

  // Eliminación de Gauss con pivotaje parcial; null si algún pivote no llega a tol (sistema singular)
  function gauss(A, b, tol = 0) {
    const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) {
      let p = c;
      for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < tol) return null;
      [M[c], M[p]] = [M[p], M[c]];
      for (let r = 0; r < n; r++) {
        if (r === c) continue;
        const f = M[r][c] / M[c][c];
        for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map((r, i) => r[n] / r[i]);
  }

  function resolver(viga) {
    const errores = validar(viga);
    if (errores.length) return { ok: false, errores };
    const { tipo, L } = viga;
    const lado = viga.lado === 'der' ? 'der' : 'izq';
    let hiper = tipo === 'empapoyada' || tipo === 'biempotrada', grado = tipo === 'empapoyada' ? 1 : tipo === 'biempotrada' ? 2 : 0;
    const xA = tipo === 'general' ? Math.min(...viga.apoyos.map((a) => a.x)) : tipo === 'biapoyada' ? (viga.xA ?? 0) : tipo === 'biempotrada' ? 0 : lado === 'izq' ? 0 : L;
    const xB = tipo === 'biapoyada' ? (viga.xB ?? L) : tipo === 'biempotrada' ? L : tipo === 'empapoyada' ? (viga.xB ?? (lado === 'der' ? 0 : L)) : null;
    // Apoyos: fijo (articulación), movil (rodillo) o empotr (empotramiento)
    const general = tipo === 'general', LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const rotulas = general ? (viga.rotulas || []).slice().sort((a, b) => a - b) : [];
    const apoyos = general ? viga.apoyos.slice().sort((a, b) => a.x - b.x).map((a, i) => ({ n: LETRAS[i] || 'Z' + i, x: a.x, t: a.t }))
      : tipo === 'biapoyada' ? [{ n: 'A', x: xA, t: 'fijo' }, { n: 'B', x: xB, t: 'movil' }]
      : tipo === 'voladizo' ? [{ n: 'A', x: xA, t: 'empotr' }]
      : tipo === 'empapoyada' ? [{ n: 'A', x: xA, t: 'empotr' }, { n: 'B', x: xB, t: 'movil' }]
      : [{ n: 'A', x: 0, t: 'empotr' }, { n: 'B', x: L, t: 'empotr' }];
    const cargas = viga.cargas || [];
    const rad = Math.PI / 180;
    const P = cargas.filter((c) => c.tipo === 'P').map((c) => {
      const ang = c.ang ?? 90;
      const s = Math.abs(ang - 90) < 1e-12 ? 1 : Math.sin(ang * rad);
      const co = Math.abs(ang - 90) < 1e-12 ? 0 : Math.cos(ang * rad);
      return { ...c, ang, Pv: c.P * s, Ph: c.P * co };
    });
    const Q = cargas.filter((c) => c.tipo === 'q' || c.tipo === 't').map((c) => {
      const q1 = c.tipo === 'q' ? c.q : c.q1, q2 = c.tipo === 'q' ? c.q : c.q2, l = c.b - c.a;
      // Resultantes: un rectángulo, un triángulo o los dos (trapecio)
      const res = [];
      if (Math.abs(q1 - q2) < 1e-12) res.push({ R: q1 * l, xc: (c.a + c.b) / 2, f: 'rect', q: q1 });
      else if (!q2) res.push({ R: (q1 * l) / 2, xc: c.a + l / 3, f: 'tri1', q: q1 });
      else {
        if (q1) res.push({ R: q1 * l, xc: (c.a + c.b) / 2, f: 'rect', q: q1 });
        res.push({ R: ((q2 - q1) * l) / 2, xc: c.a + (2 * l) / 3, f: 'tri2', q: q2 - q1 });
      }
      return { a: c.a, b: c.b, l, q1, q2, k: (q2 - q1) / l, res };
    });
    const QR = Q.flatMap((c) => c.res);
    const Ms = cargas.filter((c) => c.tipo === 'M');
    const pasos = [];

    // 1. Descomposición y resultantes
    pasos.push('<h4>1. Inclined and distributed loads</h4>');
    const incl = P.filter((c) => Math.abs(c.ang - 90) > 1e-12);
    incl.forEach((c) => {
      pasos.push(`Load of $${t(c.P)}${kN}$ at $${t(c.ang, 1)}^\\circ$, applied at $x = ${t(c.x)}${m_}$:`);
      pasos.push(`$$P_y = P\\sin\\theta = ${t(c.P)}\\cdot\\sin${t(c.ang, 1)}^\\circ = \\mathbf{${t(c.Pv)}}${kN} \\qquad P_x = P\\cos\\theta = ${t(c.P)}\\cdot\\cos${t(c.ang, 1)}^\\circ = \\mathbf{${t(c.Ph)}}${kN}$$`);
    });
    Q.forEach((c) => {
      const uni = c.q1 === c.q2, tri = !uni && (!c.q1 || !c.q2), tramo = `between $x = ${t(c.a)}$ and $x = ${t(c.b)}${m_}$`;
      pasos.push(uni ? `Distributed load of $${t(c.q1)}\\,\\text{kN/m}$ ${tramo}:`
        : `${tri ? 'Triangular' : 'Trapezoidal'} load from $${t(c.q1)}$ to $${t(c.q2)}\\,\\text{kN/m}$ ${tramo}${tri ? '. Its resultant is the area of the triangle and acts at its centroid, at one third of the base from the larger side:' : '. It is split into a rectangle of value $q_1$ and a triangle of value $q_2 - q_1$:'}`);
      c.res.forEach((r, i) => {
        const nom = c.res.length > 1 ? `R_${i + 1}` : 'R';
        pasos.push(r.f === 'rect' ? `$$${nom} = q${uni ? '' : '_1'}\\,(b - a) = ${t(r.q)}\\cdot ${t(c.l)} = \\mathbf{${t(r.R)}}${kN} \\quad\\text{applied at } x = \\tfrac{a+b}{2} = ${t(r.xc)}${m_}$$`
          : `$$${nom} = \\tfrac{1}{2}\\,${r.f === 'tri1' ? 'q_1' : tri ? 'q_2' : '(q_2 - q_1)'}\\,(b - a) = \\tfrac{1}{2}\\cdot ${r.q < 0 ? `(${t(r.q)})` : t(r.q)}\\cdot ${t(c.l)} = \\mathbf{${t(r.R)}}${kN} \\quad\\text{applied at } x = a + \\tfrac{${r.f === 'tri1' ? 1 : 2}}{3}(b - a) = ${t(r.xc)}${m_}$$`);
      });
    });
    if (!incl.length && !Q.length) pasos.push('There are no inclined or distributed loads: all the loads are vertical point loads.');

    // 2. Reacciones
    const sumF = P.reduce((s, c) => s + c.Pv, 0) + QR.reduce((s, c) => s + c.R, 0);
    const sumMom = P.reduce((s, c) => s + c.Pv * (c.x - xA), 0) + QR.reduce((s, c) => s + c.R * (c.xc - xA), 0) - Ms.reduce((s, c) => s + c.M, 0);
    const sumH = P.reduce((s, c) => s + c.Ph, 0);
    const H = Math.abs(sumH) < 1e-12 ? 0 : -sumH;
    let RA, RB = 0, MA = 0;
    const brazo = (d) => (d < 0 ? `(${t(d)})` : t(d));
    const terminos = [
      ...P.map((c) => `${t(c.Pv)}\\cdot ${brazo(c.x - xA)}`),
      ...QR.map((c) => `${t(c.R)}\\cdot ${brazo(c.xc - xA)}`),
    ];
    const termM = Ms.map((c) => ` ${c.M >= 0 ? '+' : '-'} ${t(Math.abs(c.M))}`).join('');
    const listaF = [...P.map((c) => t(c.Pv)), ...QR.map((c) => t(c.R))].join(' + ') || '0';

    let MB = 0, HB = 0, Hr = H, saltos = [], th0 = null, y0 = null;
    let reacG = null; // reacciones de la viga continua o con rótulas
    if (tipo === 'biapoyada') {
      pasos.push('<h4>2. Reactions (equilibrium)</h4>');
      const d = xB - xA;
      RB = sumMom / d;
      RA = sumF - RB;
      pasos.push(`Pinned support A at $x = ${t(xA)}${m_}$, roller support B at $x = ${t(xB)}${m_}$. Moments about A, counterclockwise positive:`);
      pasos.push(`$$\\sum M_A = 0:\\quad R_B\\cdot ${t(d)} - \\left(${terminos.join(' + ') || '0'}\\right)${termM} = 0 \\;\\Rightarrow\\; R_B = \\frac{${t(sumMom, 3)}}{${t(d)}} = \\mathbf{${t(RB)}}${kN}$$`);
      pasos.push(`$$\\sum F_y = 0:\\quad R_A + R_B = ${listaF} = ${t(sumF)} \\;\\Rightarrow\\; R_A = ${t(sumF)} - ${brazo(RB)} = \\mathbf{${t(RA)}}${kN}$$`);
    } else if (tipo === 'voladizo') {
      pasos.push('<h4>2. Reactions (equilibrium)</h4>');
      RA = sumF;
      MA = sumMom;
      pasos.push(`Fixed support A at the ${lado === 'izq' ? 'left' : 'right'} end ($x = ${t(xA)}${m_}$). Moments about A, counterclockwise positive:`);
      pasos.push(`$$\\sum F_y = 0:\\quad R_A = ${listaF} = \\mathbf{${t(RA)}}${kN}$$`);
      pasos.push(`$$\\sum M_A = 0:\\quad M_A - \\left(${terminos.join(' + ') || '0'}\\right)${termM} = 0 \\;\\Rightarrow\\; M_A = \\mathbf{${t(MA)}}${kNm} \\;\\text{(${MA >= 0 ? 'counterclockwise' : 'clockwise'})}$$`);
    } else if (general) {
      const h = resolverHiper();
      if (!h) {
        const nR = apoyos.reduce((s, a) => s + (a.t === 'empotr' ? 2 : 1), 0);
        return { ok: false, errores: [nR < 2 + rotulas.length ? `The beam is a mechanism: it has ${nR} ${nR === 1 ? 'reaction' : 'reactions'} (vertical forces and moments) and needs at least ${2 + rotulas.length}${rotulas.length ? ', two plus one for each hinge' : ''}. Add supports or remove hinges.` : 'The beam is a mechanism: it has enough supports, but some part can rotate or move. Change the position of a hinge or a support.'] };
      }
      reacG = apoyos.map((a) => ({ ...a, R: h.R['R' + a.n], M: h.R['M' + a.n] || 0, H: 0 }));
      RA = reacG[0].R; MA = reacG[0].M;
    } else {
      const h = resolverHiper();
      RA = h.R.RA; MA = h.R.MA || 0; RB = h.R.RB; MB = h.R.MB || 0;
    }
    if (sumH || (general && P.some((c) => Math.abs(c.Ph) > 1e-12))) {
      if (general) horizontales();
      else if (tipo === 'biempotrada') {
        // Axil hiperestático: alargamiento total nulo, ∫N dx = 0 con EA constante
        Hr = -P.reduce((s, c) => s + c.Ph * (L - c.x), 0) / L;
        if (Math.abs(Hr) < 1e-12) Hr = 0;
        HB = -sumH - Hr;
        if (Math.abs(HB) < 1e-12) HB = 0;
        pasos.push('Horizontally there are two unknowns (H<sub>A</sub>, H<sub>B</sub>) and one equation. Since the two fixed ends prevent the beam from stretching, with constant EA the total elongation is zero: $\\int_0^L N\\,dx = 0$.');
        pasos.push(`$$\\int_0^L N\\,dx = -H_A L - \\sum P_{x,i}\\,(L - x_i) = 0 \\;\\Rightarrow\\; H_A = \\mathbf{${t(Hr)}}${kN} \\qquad \\sum F_x = 0 \\;\\Rightarrow\\; H_B = \\mathbf{${t(HB)}}${kN}$$`);
      } else pasos.push(`$$\\sum F_x = 0:\\quad H_A ${sg(sumH)} = 0 \\;\\Rightarrow\\; H_A = \\mathbf{${t(H)}}${kN} \\;\\text{(${H >= 0 ? 'to the right' : 'to the left'})}$$`);
    }
    if (general ? reacG.some((a) => a.R < -EPS) : RA < -EPS || RB < -EPS) pasos.push('A negative vertical reaction means that it acts downward.');

    // Reacciones horizontales de la viga continua: una por apoyo fijo o empotramiento
    function horizontales() {
      const F = reacG.filter((a) => a.t !== 'movil');
      const Ph = (a, b) => P.filter((c) => c.x > a - 1e-12 && c.x < b);
      if (F.length === 1) {
        F[0].H = -sumH;
        pasos.push(`$$\\sum F_x = 0:\\quad H_${F[0].n} ${sg(sumH)} = 0 \\;\\Rightarrow\\; H_${F[0].n} = \\mathbf{${t(-sumH)}}${kN}$$`);
        return;
      }
      // Entre dos apoyos fijos seguidos el alargamiento es nulo: ∫N dx = 0 con EA constante
      const izqN = -P.filter((c) => c.x < F[0].x).reduce((s, c) => s + c.Ph, 0);
      let Nant = izqN;
      const ecs = [];
      F.forEach((a, i) => {
        const b = F[i + 1];
        const Nd = b ? Ph(a.x, b.x).reduce((s, c) => s + c.Ph * (b.x - c.x), 0) / (b.x - a.x) : Ph(a.x, Infinity).reduce((s, c) => s + c.Ph, 0);
        a.H = Nant - Nd; // N salta −H al pasar por el apoyo
        if (Math.abs(a.H) < 1e-12) a.H = 0;
        Nant = b ? Nd - Ph(a.x, b.x).reduce((s, c) => s + c.Ph, 0) : 0;
        if (b) ecs.push(`N_{${a.n}^+} &= \\frac{\\sum P_{x,i}\\,(x_${b.n} - x_i)}{x_${b.n} - x_${a.n}} = ${t(Nd)}${kN}`);
      });
      pasos.push(`Horizontally there are ${F.length} reactions and one equation. Between two consecutive pinned supports the beam cannot stretch, so with constant EA $\\int N\\,dx = 0$ in that part. This gives the axial force just to the right of the first of the two:`);
      pasos.push(`$$\\begin{aligned}${ecs.join('\\\\ ')}\\end{aligned}$$`);
      pasos.push(`Each reaction is the difference between the axial forces on the two sides of the support: $${F.map((a) => `H_${a.n} = \\mathbf{${t(a.H)}}${kN}`).join(',\\; ')}$.`);
    }

    // Viga hiperestática: equilibrio + compatibilidad (método de la doble integración).
    // También resuelve la viga continua o con rótulas, isostática o no; null si es un mecanismo.
    function resolverHiper() {
      const xs0 = [0, L, ...apoyos.map((a) => a.x), ...rotulas, ...P.map((c) => c.x), ...Ms.map((c) => c.x), ...Q.flatMap((c) => [c.a, c.b])];
      const cortes = [...new Set(xs0.map((x) => +x.toFixed(9)))].sort((a, b) => a - b);
      // Flector de las cargas solas (corte por la izquierda)
      const M0 = (x) => {
        let m = 0;
        P.forEach((c) => { if (c.x < x) m -= c.Pv * (x - c.x); });
        Q.forEach((c) => { m -= qM(c, x); });
        Ms.forEach((c) => { if (c.x < x) m -= c.M; });
        return m;
      };
      // ∫0^X f(s) ds por Gauss de 3 puntos en cada subtramo (exacto hasta grado 5 y sin evaluar en los saltos)
      const integra = (f, X) => {
        let r = 0;
        const pts = [...cortes.filter((x) => x > 0 && x < X), X];
        let a = 0;
        for (const b of pts) {
          if (b - a > 1e-12) { const c = (a + b) / 2, d = ((b - a) / 2) * Math.sqrt(0.6); r += ((b - a) / 18) * (5 * f(c - d) + 8 * f(c) + 5 * f(c + d)); }
          a = b;
        }
        return r;
      };
      const I1c = (X) => integra(M0, X), I2c = (X) => integra((s) => (X - s) * M0(s), X);
      // Incógnitas: reacciones verticales, momentos de empotramiento, EIθ0 y EIy0
      const inc = [];
      apoyos.forEach((a) => {
        inc.push({ k: 'R' + a.n, tex: `R_${a.n}`, x: a.x, f: 1 });
        if (a.t === 'empotr') inc.push({ k: 'M' + a.n, tex: `M_${a.n}`, x: a.x, f: 0 });
      });
      inc.push({ k: 'th0', tex: 'EI\\theta_0' }, { k: 'y0', tex: 'EIy_0' });
      // En cada rótula el giro da un salto Δθ
      rotulas.forEach((x, i) => inc.push({ k: 'd' + i, tex: rotulas.length > 1 ? `EI\\Delta\\theta_${i + 1}` : 'EI\\Delta\\theta', x, salto: true }));
      const n = inc.length;
      // Contribución de una reacción a ∫M (I1) y a ∫(X−s)M (I2)
      const I1j = (u, X) => { if (u.k === 'th0') return 1; if (u.k === 'y0') return 0; if (u.salto) return X > u.x ? 1 : 0; const d = Math.max(0, X - u.x); return u.f ? d * d / 2 : -d; };
      const I2j = (u, X) => { if (u.k === 'th0') return X; if (u.k === 'y0') return 1; if (u.salto) return Math.max(0, X - u.x); const d = Math.max(0, X - u.x); return u.f ? d ** 3 / 6 : -(d * d) / 2; };
      const filas = [];
      const sumMom0 = P.reduce((s, c) => s + c.Pv * c.x, 0) + QR.reduce((s, c) => s + c.R * c.xc, 0) - Ms.reduce((s, c) => s + c.M, 0);
      filas.push({ c: inc.map((u) => (u.f === 1 ? 1 : 0)), b: sumF, nom: '{\\textstyle\\sum} F_y = 0' });
      filas.push({ c: inc.map((u) => (u.f === 1 ? u.x : u.f === 0 ? 1 : 0)), b: sumMom0, nom: '{\\textstyle\\sum} M_{x=0} = 0' });
      rotulas.forEach((h) => filas.push({ c: inc.map((u) => (u.f === 1 ? Math.max(0, h - u.x) : u.f === 0 && u.x < h ? -1 : 0)), b: -M0(h), nom: `M(${t(h)}) = 0`, rot: true }));
      const nEq = 2 + rotulas.length;
      apoyos.forEach((a) => {
        filas.push({ c: inc.map((u) => I2j(u, a.x)), b: -I2c(a.x), nom: `y(${t(a.x)}) = 0`, int: I2c(a.x), tipo: 'y', x: a.x });
        if (a.t === 'empotr') filas.push({ c: inc.map((u) => I1j(u, a.x)), b: -I1c(a.x), nom: `\\theta(${t(a.x)}) = 0`, int: I1c(a.x), tipo: 'th', x: a.x });
      });
      let sol;
      if (general) {
        // longitudes en unidades de L para que la prueba de mecanismo no dependa de la escala
        const esc = inc.map((u) => (u.f === 1 ? 1 : u.k === 'y0' ? L ** 3 : u.f === 0 ? L : L * L));
        const A = filas.map((f) => f.c.map((v, i) => v * esc[i])), fila = A.map((r) => Math.max(...r.map(Math.abs)));
        if (fila.some((m) => !m)) return null;
        sol = gauss(A.map((r, i) => r.map((v) => v / fila[i])), filas.map((f, i) => f.b / fila[i]), 1e-9);
        if (!sol) return null;
        sol = sol.map((v, i) => v * esc[i]);
      } else sol = gauss(filas.map((f) => f.c), filas.map((f) => f.b));
      const R = {};
      inc.forEach((u, i) => { R[u.k] = Math.abs(sol[i]) < 1e-10 ? 0 : sol[i]; });

      const ap = apoyos.map((a) => (a.t === 'empotr' ? `fixed support ${a.n} at $x = ${t(a.x)}${m_}$` : `roller support ${a.n} at $x = ${t(a.x)}${m_}$`)).join(' and ');
      const nR = inc.length - 2 - rotulas.length;
      if (general) {
        th0 = R.th0; y0 = R.y0; grado = nR - nEq; hiper = grado > 0;
        saltos = rotulas.map((x, i) => ({ x, d: R['d' + i] }));
        const rotTxt = rotulas.length ? ` and ${rotulas.length > 1 ? 'hinges' : 'a hinge'} at ${rotulas.map((x) => `$x = ${t(x)}${m_}$`).join(' and ')}` : '';
        const apTxt = apoyos.map((a) => `${a.t === 'empotr' ? 'fixed support' : a.t === 'fijo' ? 'pinned support' : 'roller support'} ${a.n} at $x = ${t(a.x)}${m_}$`).join(', ');
        pasos.push(`<h4>2. Reactions (${hiper ? 'statically indeterminate' : 'statically determinate'} beam)</h4>`);
        pasos.push(`Beam with ${apTxt}${rotTxt}. Unknowns: ${nR} vertical reactions and moments (${inc.slice(0, nR).map((u) => '$' + u.tex + '$').join(', ')}). Equations: 2 from equilibrium${rotulas.length ? ` and ${rotulas.length} more, because a hinge does not transmit moment` : ''}. ${hiper ? `<b>Degree of static indeterminacy ${grado}</b>: the missing equations come from the deflected shape (double integration method).` : 'There are as many as unknowns: it is <b>statically determinate</b>.'}`);
      } else {
      pasos.push('<h4>2. Reactions (statically indeterminate beam)</h4>');
      pasos.push(`Beam with ${ap}. There are ${nR} vertical reactions and moments (${inc.slice(0, nR).map((u) => '$' + u.tex + '$').join(', ')}) and only 2 equilibrium equations: <b>degree of static indeterminacy ${nR - 2}</b>. The missing equations come from the deflected shape (double integration method).`);
      }
      const lin = (c, b) => {
        const tz = [];
        c.forEach((v, i) => {
          if (Math.abs(v) < 1e-12) return;
          const coef = Math.abs(Math.abs(v) - 1) < 1e-12 ? '' : t(Math.abs(v)) + '\\,';
          tz.push(`${v < 0 ? '-' : tz.length ? '+' : ''} ${coef}${inc[i].tex}`);
        });
        return `${tz.join(' ') || '0'} = ${t(b)}`;
      };
      pasos.push('Equilibrium (moments about the left end $x = 0$, counterclockwise positive):');
      pasos.push(`$$\\begin{aligned}${filas.slice(0, 2).map((f) => `${f.nom}:&\\quad ${lin(f.c, f.b)}`).join('\\\\ ')}\\end{aligned}$$`);
      if (rotulas.length) {
        pasos.push(`Zero moment at ${rotulas.length > 1 ? 'each hinge' : 'the hinge'}: only what is to its left counts (reactions on the left-hand side, loads on the right-hand side).`);
        pasos.push(`$$\\begin{aligned}${filas.slice(2, nEq).map((f) => `${f.nom}:&\\quad ${lin(f.c, f.b)}`).join('\\\\ ')}\\end{aligned}$$`);
      }
      const verRes = () => {
        const lista = inc.slice(0, nR).map((u) => `${u.tex} &= \\mathbf{${t(R[u.k])}}${u.f ? kN : kNm}`);
        pasos.push(`$$\\begin{aligned}${lista.join('\\\\ ')}\\end{aligned}$$`);
      };
      if (general && !hiper) {
        pasos.push(`Solving the system of ${nEq} equations:`);
        verRes();
        momentosTxt();
        return { R };
      }
      const termsR = inc.slice(0, nR).filter((u) => u.x < L - 1e-12).map((u) => (u.f ? `+ ${u.tex}\\,${u.x ? `(x - ${t(u.x)})` : 'x'}` : `- ${u.tex}`));
      pasos.push(`Bending moment equation cutting from the left, with $M_0(x)$ the bending moment produced by the loads alone${apoyos.some((a) => a.x > 1e-12 && a.x < L - 1e-12) ? ' (each reaction counts from its position onward)' : ''}:`);
      pasos.push(`$$M(x) = M_0(x) ${termsR.join(' ')}$$`);
      pasos.push('Integrating $EI\\,y\'\' = M(x)$ twice from $x = 0$:');
      pasos.push('$$\\begin{aligned}EI\\,\\theta(X) &= EI\\theta_0 + \\int_0^X M\\,dx\\\\ EI\\,y(X) &= EIy_0 + EI\\theta_0\\,X + \\int_0^X (X - x)\\,M(x)\\,dx\\end{aligned}$$');
      if (rotulas.length) pasos.push(`At ${rotulas.length > 1 ? 'each hinge' : 'the hinge'} the rotation jumps by $\\Delta\\theta$: to its right, $\\Delta\\theta$ is added to the rotation and $\\Delta\\theta\\,(X - x_r)$ to the deflection.`);
      const cond = filas.slice(nEq);
      const ints = cond.filter((f) => f.x > 1e-12);
      if (ints.length) {
        pasos.push('Integrals of the loads:');
        pasos.push(`$$\\begin{aligned}${ints.map((f) => (f.tipo === 'y' ? `\\int_0^{${t(f.x)}}(${t(f.x)} - x)\\,M_0\\,dx &= ${t(f.int)}` : `\\int_0^{${t(f.x)}} M_0\\,dx &= ${t(f.int)}`)).join('\\\\ ')}\\end{aligned}$$`);
      }
      pasos.push('Boundary conditions at the supports:');
      pasos.push(`$$\\begin{aligned}${cond.map((f) => `${f.nom}:&\\quad ${lin(f.c, f.b)}`).join('\\\\ ')}\\end{aligned}$$`);
      const res = inc.slice(0, nR).map((u) => `${u.tex} = \\mathbf{${t(R[u.k])}}${u.f ? kN : kNm}`);
      pasos.push(`Solving the system of ${n} equations:`);
      if (general) verRes(); else pasos.push(`$$${res.join('\\qquad ')}$$`);
      momentosTxt();
      return { R };
      function momentosTxt() {
      const mom = inc.slice(0, nR).filter((u) => !u.f);
      if (mom.length) pasos.push(`Fixed-end moments, positive counterclockwise: ${mom.map((u) => `$${u.tex}$ is ${R[u.k] >= 0 ? 'counterclockwise' : 'clockwise'}`).join(', ')}.`);
      }
    }

    // Fuerzas concentradas verticales (hacia arriba +) y momentos (antihorario +) que actúan sobre la viga
    const fuerzas = [...(general ? reacG.map((a) => ({ x: a.x, F: a.R })) : [{ x: xA, F: RA }]), ...P.map((c) => ({ x: c.x, F: -c.Pv }))];
    if (xB !== null) fuerzas.push({ x: xB, F: RB });
    const momentos = [...Ms.map((c) => ({ x: c.x, M: c.M })), ...(general ? reacG.map((a) => ({ x: a.x, M: a.M })) : [{ x: xA, M: MA }])];
    if (tipo === 'biempotrada') momentos.push({ x: xB, M: MB });
    const horiz = [...(general ? reacG.map((a) => ({ x: a.x, F: a.H })) : [{ x: xA, F: Hr }]), ...P.map((c) => ({ x: c.x, F: c.Ph }))];

    // Esfuerzos internos: equilibrio del trozo a la izquierda de x
    const izq = (xf, x) => xf < x || (x <= 0 && xf <= 0);
    function V(x) {
      let v = 0;
      fuerzas.forEach((f) => { if (izq(f.x, x)) v += f.F; });
      Q.forEach((c) => { v -= qV(c, x); });
      return v;
    }
    function M(x) {
      let m = 0;
      fuerzas.forEach((f) => { if (izq(f.x, x)) m += f.F * (x - f.x); });
      Q.forEach((c) => { m -= qM(c, x); });
      momentos.forEach((c) => { if (izq(c.x, x)) m -= c.M; });
      return m;
    }
    function N(x) {
      let n = 0;
      horiz.forEach((f) => { if (izq(f.x, x)) n -= f.F; });
      return Math.abs(n) < 1e-12 ? 0 : n;
    }

    // 3. Tramos
    const puntos = [0, L, xA, ...(xB !== null ? [xB] : []), ...(general ? apoyos.map((a) => a.x) : []), ...rotulas, ...P.map((c) => c.x), ...Ms.map((c) => c.x), ...Q.flatMap((c) => [c.a, c.b])];
    const xs = [...new Set(puntos.map((x) => +x.toFixed(9)))].sort((a, b) => a - b);
    const tramos = [];
    pasos.push('<h4>3. Shear force and bending moment by segment</h4>');
    pasos.push('The beam is cut at $x$ and the equilibrium of the left part is written.');
    for (let i = 0; i < xs.length - 1; i++) {
      const x1 = xs[i], x2 = xs[i + 1];
      const xm = (x1 + x2) / 2;
      // carga repartida del tramo: w(x) = w0 + w1·x
      const act = Q.filter((c) => c.a <= xm && xm <= c.b);
      const w1 = act.reduce((s, c) => s + c.k, 0), w0 = act.reduce((s, c) => s + c.q1 - c.k * c.a, 0), w = w0 + w1 * xm;
      const hayQ = act.length > 0, lineal = Math.abs(w1) > 1e-12;
      const Vp = [0, -w0, -w1 / 2]; Vp[0] = V(xm) - pol(Vp, xm);
      const Mp = [0, Vp[0], -w0 / 2, -w1 / 6]; Mp[0] = M(xm) - pol(Mp, xm);
      const Nt = N(xm);
      tramos.push({ x1, x2, V: Vp, M: Mp, N: Nt });
      const poli = (c) => {
        let r = '';
        c.forEach((v, k) => { if (Math.abs(v) > 1e-12) r += (r ? sg(v) : t(v)) + (k ? '\\,x' + (k > 1 ? `^${k}` : '') : '') + ' '; });
        return r.trim() || '0';
      };
      pasos.push(`<b>Segment ${i + 1}:</b> $${t(x1)} < x < ${t(x2)}${m_}$${!hayQ ? '' : lineal ? `, with distributed load $q(x) = ${poli([w0, w1])}\\,\\text{kN/m}$` : w ? `, with distributed load $${t(w)}\\,\\text{kN/m}$` : ''}`);
      pasos.push(`$$\\begin{aligned}${sumH || (general && P.some((c) => Math.abs(c.Ph) > 1e-12)) ? `N(x) &= ${t(Nt)}${kN}\\;\\text{(${Nt > 0 ? 'tension' : Nt < 0 ? 'compression' : 'zero'})}\\\\ ` : ''}V(x) &= ${poli(Vp)}${kN} &\\quad V(${t(x1)}^+) &= ${t(pol(Vp, x1))}, & V(${t(x2)}^-) &= ${t(pol(Vp, x2))}\\\\ M(x) &= ${poli(Mp)}${kNm} &\\quad M(${t(x1)}^+) &= ${t(pol(Mp, x1))}, & M(${t(x2)}^-) &= ${t(pol(Mp, x2))}\\end{aligned}$$`);
      if (hayQ) raices(Vp, x1, x2).forEach((x0) => {
        const wx = w0 + w1 * x0;
        pasos.push(`$$V(x_0) = 0 \\;\\Rightarrow\\; ${lineal ? `${poli(Vp)} = 0 \\;\\Rightarrow\\; x_0 = ${t(x0)}` : `x_0 = \\frac{${t(Vp[0])}}{${t(w)}} = ${t(x0)}`}${m_} \\;\\Rightarrow\\; M(x_0) = ${t(pol(Mp, x0))}${kNm}${Math.abs(wx) > 1e-9 ? ` \\;\\text{(local ${wx > 0 ? 'maximum' : 'minimum'})}` : ''}$$`);
      });
    }

    // 4. Máximos (malla + valores a ambos lados de los puntos singulares)
    const NM = 2000;
    const muestras = [];
    for (let i = 0; i <= NM; i++) muestras.push((L * i) / NM);
    xs.forEach((x) => { muestras.push(Math.max(0, x - 1e-9), Math.min(L, x + 1e-9)); });
    // en estos puntos están los máximos de M (V = 0) y los de V bajo carga triangular (q = 0)
    tramos.forEach((t) => { muestras.push(...raices(t.V, t.x1, t.x2), ...raices([t.V[1], 2 * t.V[2]], t.x1, t.x2)); });
    let Mmax = { valor: 0, x: 0 }, Vmax = { valor: 0, x: 0 };
    const Meval = (x) => (x <= 0 ? M(1e-12) : M(x));
    const Veval = (x) => (x <= 0 ? V(1e-12) : V(x));
    muestras.forEach((x) => {
      const m = Meval(x), v = Veval(x);
      if (Math.abs(m) > Math.abs(Mmax.valor) + 1e-9) Mmax = { valor: m, x };
      if (Math.abs(v) > Math.abs(Vmax.valor) + 1e-9) Vmax = { valor: v, x };
    });
    if (Math.abs(Mmax.valor) < 1e-9) Mmax.valor = 0;
    Mmax.x = +Mmax.x.toFixed(6); Vmax.x = +Vmax.x.toFixed(6);
    pasos.push('<h4>4. Results</h4>');
    pasos.push(`$$M_{\\text{max}} = \\mathbf{${t(Mmax.valor)}}${kNm} \\;\\text{at } x = ${t(Mmax.x)}${m_} \\qquad V_{\\text{max}} = \\mathbf{${t(Vmax.valor)}}${kN} \\;\\text{at } x = ${t(Vmax.x)}${m_}$$`);

    // 5. Flecha: y'' = M/EI, integración exacta por tramos
    let nh = 5;
    if (Array.isArray(viga.pasosSeccion) && viga.pasosSeccion.length) {
      pasos.push(`<h4>${nh++}. Section${viga.nombreSeccion ? ': ' + viga.nombreSeccion : ''}</h4>`);
      viga.pasosSeccion.forEach((p) => pasos.push(p));
    }
    let flecha = null, y = null;
    const E = viga.E, I = viga.I;
    if (typeof E === 'number' && typeof I === 'number' && E > 0 && I > 0) {
      const EI = E * 1e6 * I * 1e-8; // kN·m²
      // Integración exacta tramo a tramo: en cada tramo M(x) es un polinomio
      const ini = [];
      const salto = (x) => saltos.reduce((s, r) => s + (Math.abs(r.x - x) < 1e-8 ? r.d / EI : 0), 0);
      let thc = 0, yc = 0;
      const prim = (tr) => {
        return [(x) => pol(int1(tr.M), x) / EI, (x) => pol(int1(int1(tr.M)), x) / EI];
      };
      tramos.forEach((tr) => {
        thc += salto(tr.x1);
        ini.push({ th: thc, y: yc });
        const [P1, P2] = prim(tr), d = tr.x2 - tr.x1;
        yc = yc + thc * d + P2(tr.x2) - P2(tr.x1) - P1(tr.x1) * d;
        thc = thc + P1(tr.x2) - P1(tr.x1);
      });
      const exacta = (x) => {
        let i = tramos.findIndex((tr) => x <= tr.x2 + 1e-12);
        if (i < 0) i = tramos.length - 1;
        const tr = tramos[i], [P1, P2] = prim(tr), d = x - tr.x1;
        return [ini[i].th + P1(x) - P1(tr.x1), ini[i].y + ini[i].th * d + P2(x) - P2(tr.x1) - P1(tr.x1) * d];
      };
      // Constantes de integración globales: giro C1 y desplazamiento C0 que cumplen las condiciones de apoyo
      let C0, C1;
      const [tA, yA] = exacta(xA);
      if (general) { C1 = th0 / EI; C0 = y0 / EI; }
      else if (tipo === 'biapoyada') {
        C1 = -(exacta(xB)[1] - yA) / (xB - xA); C0 = -yA - C1 * xA;
      } else { C1 = -tA; C0 = -yA - C1 * xA; }
      const giro = (x) => exacta(x)[0] + C1;
      const flex = (x) => exacta(x)[1] + C0 + C1 * x;
      // Constantes de cada tramo en EI·y' y EI·y, con x medida desde el extremo izquierdo
      const cte = tramos.map((tr, k) => {
        const [P1, P2] = prim(tr);
        return { a: EI * (ini[k].th + C1 - P1(tr.x1)), b: EI * (ini[k].y - ini[k].th * tr.x1 - P2(tr.x1) + P1(tr.x1) * tr.x1 + C0) };
      });
      // La flecha máxima está en un extremo de la viga, en una rótula o donde y' = 0. Los límites de tramo se
      // añaden aparte: si y' = 0 cae justo en uno, la búsqueda por cambio de signo puede no verlo
      const cand = [0, L, ...rotulas, ...tramos.map((tr) => tr.x2)];
      tramos.forEach((tr) => {
        const m = 60, dx = (tr.x2 - tr.x1) / m;
        for (let q = 0; q < m; q++) {
          // el giro salta en las rótulas: se evalúa dentro del tramo
          let a = tr.x1 + q * dx + (q ? 0 : dx * 1e-7), b = tr.x1 + (q + 1) * dx, fa = giro(a);
          const fb = giro(b);
          if (Math.abs(fa) < 1e-15) { cand.push(a); continue; }
          if (fa * fb >= 0) continue;
          for (let it = 0; it < 60; it++) { const c = (a + b) / 2, fc = giro(c); if (fa * fc <= 0) b = c; else { a = c; fa = fc; } }
          cand.push((a + b) / 2);
        }
      });
      const xf = cand.reduce((m, x) => (Math.abs(flex(x)) > Math.abs(flex(m)) * (1 + 1e-9) + 1e-15 ? x : m), cand[0]);
      flecha = { valor_mm: flex(xf) * 1000, x: xf };
      if (Math.abs(flecha.valor_mm) < 1e-9) flecha.valor_mm = 0;
      y = (x) => flex(x) * 1000;

      pasos.push(`<h4>${nh++}. Deflection</h4>`);
      pasos.push(`$$EI = ${t(E, 0)}\\cdot 10^{6}\\,\\tfrac{\\text{kN}}{\\text{m}^2}\\cdot ${t(I, 1)}\\cdot 10^{-8}\\,\\text{m}^4 = ${t(EI, 1)}\\,\\text{kN}\\cdot\\text{m}^2$$`);
      if (!flecha.valor_mm) pasos.push('The bending moment is zero along the whole beam, so there is no deflection.');
      else pasosFlecha(cte, xf, EI);
      pasos.push(`$$|y|_{\\text{max}} = \\mathbf{${t(Math.abs(flecha.valor_mm), 3)}}\\,\\text{mm} \\;\\text{${flecha.valor_mm < 0 ? 'downward' : flecha.valor_mm > 0 ? 'upward' : ''} at } x = ${t(flecha.x)}${m_} $$`);

      // Flecha relativa de cada vano o voladizo: la peor manda
      const xa = apoyos.map((a) => a.x).sort((a, b) => a - b), vanos = [];
      if (xa[0] > 1e-9) vanos.push({ a: 0, b: xa[0], vol: true });
      for (let i = 0; i < xa.length - 1; i++) vanos.push({ a: xa[i], b: xa[i + 1], vol: false });
      if (xa[xa.length - 1] < L - 1e-9) vanos.push({ a: xa[xa.length - 1], b: L, vol: true });
      vanos.forEach((v) => {
        v.x = cand.filter((x) => x >= v.a - 1e-9 && x <= v.b + 1e-9).reduce((m, x) => (Math.abs(flex(x)) > Math.abs(flex(m)) ? x : m), v.a);
        v.mm = Math.abs(flex(v.x)) * 1000; v.luz = (v.vol ? 2 : 1) * (v.b - v.a); v.rel = v.mm / (v.luz * 1000);
      });
      const peor = vanos.reduce((m, v) => (v.rel > m.rel * (1 + 1e-9) ? v : m), vanos[0]);
      flecha.luz = peor.luz; flecha.rel = peor.rel; flecha.vano = peor;
      if (viga.lim > 0 && flecha.valor_mm) {
        const adm = (peor.luz * 1000) / viga.lim, cumple = peor.mm <= adm * (1 + 1e-9);
        flecha.adm = { lim: viga.lim, mm: adm, cumple };
        pasos.push(`<h4>${nh++}. Deflection check</h4>`);
        pasos.push(`${vanos.length > 1 ? `Of the ${vanos.length} spans and overhangs, the most critical one goes from $x = ${t(peor.a)}$ to $x = ${t(peor.b)}${m_}$. ` : ''}${peor.vol ? 'It is a cantilever or overhang, so the span is taken as twice its length, as in the Spanish building code (CTE DB-SE)' : 'The span is the distance between supports'}: $L_v = ${t(peor.luz)}${m_}$.`);
        pasos.push(`$$y_{\\text{allow}} = \\frac{L_v}{${viga.lim}} = \\frac{${t(peor.luz * 1000, 0)}}{${viga.lim}} = ${t(adm)}\\,\\text{mm} \\qquad |y| = ${t(peor.mm)}\\,\\text{mm} ${cumple ? '\\le' : '>'} y_{\\text{allow}} \\;\\Rightarrow\\; \\textbf{${cumple ? 'PASSES' : 'FAILS'}}$$`);
        pasos.push(`The deflection is $L_v/${Math.round(1 / peor.rel)}$.`);
      }
    }

    // Doble integración escrita tramo a tramo: primitivas, condiciones y constantes
    function pasosFlecha(cte, xf, EI) {
      const nt = tramos.length, Ci = (k) => `C_{${2 * k + 1}}`, Di = (k) => `C_{${2 * k + 2}}`;
      // términos de una primitiva, de mayor a menor grado
      const term = (c) => c.map((v, k) => [v, k > 1 ? `x^${k}` : k ? 'x' : '']).slice(1).reverse();
      const p1 = (tr) => term(int1(tr.M)), p2 = (tr) => term(int1(int1(tr.M)));
      const v1 = (k, x) => pol(int1(tramos[k].M), x), v2 = (k, x) => pol(int1(int1(tramos[k].M)), x);
      const mas = (txt, c) => (txt === '0' ? c : `${txt} + ${c}`);
      // expresión numérica de EI·y' y EI·y en x para el tramo k, con sus constantes como incógnitas
      const e1 = (k, x) => suma([[v1(k, x), ''], [1, Ci(k)]]);
      const e2 = (k, x) => suma([[v2(k, x), ''], [x, Ci(k)], [1, Di(k)]]);
      const donde = (x) => Math.max(0, tramos.findIndex((tr) => x <= tr.x2 + 1e-9));
      const X = (x) => tsig(x, 6);

      pasos.push(`The deflection curve equation is integrated twice${nt > 1 ? ', segment by segment,' : ''} with the $M(x)$ equation from step 3. Each integration adds a constant${nt > 1 ? ': two per segment' : ''}.`);
      pasos.push("$$EI\\,y'' = M(x) \\qquad EI\\,y' = \\int M\\,dx + C_1 \\qquad EI\\,y = \\iint M\\,dx\\,dx + C_1\\,x + C_2$$");
      tramos.forEach((tr, k) => {
        if (nt > 1) pasos.push(`<b>Segment ${k + 1}:</b> $${t(tr.x1)} < x < ${t(tr.x2)}${m_}$`);
        pasos.push(`$$\\begin{aligned}EI\\,y' &= ${mas(suma(p1(tr)), Ci(k))}\\\\ EI\\,y &= ${mas(suma(p2(tr)), `${Ci(k)}\\,x + ${Di(k)}`)}\\end{aligned}$$`);
      });

      const kA = donde(xA), cond = [];
      if (general) apoyos.forEach((a) => {
        const k = donde(a.x);
        if (a.t === 'empotr') cond.push(`y'(${X(a.x)}) = 0:&\\quad ${e1(k, a.x)} = 0`);
        cond.push(`y(${X(a.x)}) = 0:&\\quad ${e2(k, a.x)} = 0`);
      });
      else {
        cond.push(`y(${X(xA)}) = 0:&\\quad ${e2(kA, xA)} = 0`);
        if (tipo === 'biapoyada') { const kB = donde(xB); cond.push(`y(${X(xB)}) = 0:&\\quad ${e2(kB, xB)} = 0`); }
        else cond.unshift(`y'(${X(xA)}) = 0:&\\quad ${e1(kA, xA)} = 0`);
      }
      pasos.push(general ? `Boundary conditions: the deflection is zero at each support${apoyos.some((a) => a.t === 'empotr') ? ', and so is the rotation at each fixed end' : ''}.` : tipo === 'biapoyada' ? 'Boundary conditions: the deflection is zero at both supports.' : 'Boundary conditions: at fixed end A the rotation and the deflection are zero.');
      pasos.push(`$$\\begin{aligned}${cond.join('\\\\ ')}\\end{aligned}$$`);
      if (general && hiper) pasos.push(`${grado} extra ${grado > 1 ? 'conditions' : 'condition'} (already used in step 2 to find the reactions), so ${grado > 1 ? 'they hold automatically' : 'it holds automatically'}.`);
      else if (hiper) pasos.push('The conditions at the other supports were already used in step 2 to find the reactions, so they hold automatically.');
      if (nt > 1) {
        pasos.push('Continuity conditions: where two segments meet, the rotation and the deflection have the same value on both sides.' + (rotulas.length ? ' At a hinge only the deflection is continuous: the rotation can be different on each side.' : ''));
        const esRot = (x) => rotulas.some((h) => Math.abs(h - x) < 1e-8);
        pasos.push(`$$\\begin{aligned}${tramos.slice(0, -1).map((tr, k) => `x = ${X(tr.x2)}:&\\quad ${esRot(tr.x2) ? '' : `${e1(k, tr.x2)} = ${e1(k + 1, tr.x2)}\\\\ &\\quad `}${e2(k, tr.x2)} = ${e2(k + 1, tr.x2)}`).join('\\\\ ')}\\end{aligned}$$`);
      }
      pasos.push(`${general && hiper ? `They give the ${2 * nt} constants` : `There are ${2 * nt} equations with ${2 * nt} constants`} (odd ones in $\\text{kN}\\cdot\\text{m}^2$ and even ones in $\\text{kN}\\cdot\\text{m}^3$):`);
      pasos.push(`$$\\begin{aligned}${cte.map((c, k) => `${Ci(k)} &= ${tsig(c.a)} & ${Di(k)} &= ${tsig(c.b)}`).join('\\\\ ')}\\end{aligned}$$`);

      const k = donde(xf), tr = tramos[k], c = cte[k], val = (flecha.valor_mm / 1000) * EI;
      const enRot = rotulas.some((h) => Math.abs(h - xf) < 1e-9), extremo = (xf <= 1e-9 || xf >= L - 1e-9), sitios = `at an end of the beam${rotulas.length ? ', at a hinge' : ''} or at a point where $y' = 0$`;
      if (extremo || enRot) pasos.push(`The maximum deflection is ${sitios}. Here the largest is the one ${enRot ? 'at the hinge' : 'at the end'} $x = ${t(xf)}${m_}$:`);
      else {
        pasos.push(`The maximum deflection is ${sitios}. Here the largest is at the point of segment ${k + 1} with zero rotation:`);
        pasos.push(`$$EI\\,y' = ${suma([...p1(tr), [c.a, '']])} = 0 \\;\\Rightarrow\\; x = ${t(xf, 3)}${m_}$$`);
      }
      pasos.push(`$$EI\\,y(${t(xf, 3)}) = ${suma([...p2(tr), [c.a, 'x'], [c.b, '']])} = ${tsig(val)}\\,\\text{kN}\\cdot\\text{m}^3$$`);
      pasos.push(`$$y = \\frac{${tsig(val)}}{${t(EI, 1)}} = ${tsig(val / EI, 4)}${m_}$$`);
    }

    const hayAxil = general ? P.some((c) => Math.abs(c.Ph) > 1e-12) : !!sumH;
    // Tensión normal: axil y flexión en la fibra superior e inferior de cada sección
    let sigma = null;
    const hayN = hayAxil, sinArea = hayN && !(viga.A > 0);
    if (typeof viga.W === 'number' && viga.W > 0) {
      const conN = hayN && viga.A > 0;
      const ymax = Math.max(viga.ySup || 0, viga.yInf || 0);
      // módulo resistente de cada fibra, en cm³ (sección simétrica si no se dan las distancias)
      const Ws = ymax ? (viga.W * ymax) / viga.ySup : viga.W, Wi = ymax ? (viga.W * ymax) / viga.yInf : viga.W;
      if (conN) {
        muestras.forEach((x) => {
          const n = N(Math.max(x, 1e-12)), m = Meval(x), sn = (n * 10) / viga.A;
          [['top', -1, Ws], ['bottom', 1, Wi]].forEach(([fibra, sgn, Wf]) => {
            const v = sn + (sgn * m * 1e3) / Wf;
            if (!sigma || Math.abs(v) > Math.abs(sigma.conSigno) + 1e-9) sigma = { valor: Math.abs(v), conSigno: v, x: +x.toFixed(6), fibra, sgn, Wf, N: n, M: m, sn, sm: (sgn * m * 1e3) / Wf, conAxil: true };
          });
        });
        pasos.push(`<h4>${nh++}. Maximum normal stress (axial force and bending)</h4>`);
        pasos.push('The inclined loads produce an axial force, so in each section the axial stress, which is uniform, is added to the bending stress, which has opposite signs in the two extreme fibers (tension positive):');
        pasos.push(`$$\\sigma = \\frac{N}{A} \\pm \\frac{M}{W}$$`);
        pasos.push(`The largest in absolute value is at $x = ${t(sigma.x)}${m_}$, in the ${sigma.fibra} fiber, with $N = ${t(sigma.N)}${kN}$ and $M = ${t(sigma.M)}${kNm}$${Math.abs(Ws - Wi) > 1e-6 * viga.W ? ` ($W$ of that fiber)` : ''}:`);
        pasos.push(`$$\\sigma = \\frac{${t(sigma.N)}\\cdot 10^{3}\\,\\text{N}}{${t(viga.A)}\\cdot 10^{2}\\,\\text{mm}^2} ${sigma.sgn < 0 ? '-' : '+'} \\frac{${sigma.M < 0 ? `(${t(sigma.M)})` : t(sigma.M)}\\cdot 10^{6}\\,\\text{N}\\cdot\\text{mm}}{${t(sigma.Wf, 1)}\\cdot 10^{3}\\,\\text{mm}^3} = ${t(sigma.sn, 1)} ${sg(sigma.sm, 1)} = ${t(sigma.conSigno, 1)}\\,\\text{MPa}$$`);
        pasos.push(`$$\\sigma_{\\text{max}} = \\mathbf{${t(sigma.valor, 1)}}\\,\\text{MPa} \\;\\text{(${sigma.conSigno < 0 ? 'compression' : 'tension'})}$$`);
        if (Math.abs(sigma.sn) < 1e-9 && Math.abs(Ws - Wi) < 1e-6 * viga.W) pasos.push('There is no axial force in that section, so the other fiber has the same stress with the opposite sign.');
      } else {
        sigma = { valor: (Math.abs(Mmax.valor) * 1e3) / viga.W, x: Mmax.x };
        pasos.push(`<h4>${nh++}. Maximum bending stress</h4>`);
        pasos.push(`$$\\sigma_{\\text{max}} = \\frac{|M|_{\\text{max}}}{W} = \\frac{${t(Math.abs(Mmax.valor))}\\cdot 10^{6}\\,\\text{N}\\cdot\\text{mm}}{${t(viga.W, 1)}\\cdot 10^{3}\\,\\text{mm}^3} = \\mathbf{${t(sigma.valor, 1)}}\\,\\text{MPa} \\;\\text{at } x = ${t(Mmax.x)}${m_}$$`);
        if (sinArea) pasos.push('<b>The axial stress is missing.</b> There are inclined loads, but the area of the section is not known: enter it to add $N/A$ and be able to check the beam.');
      }
    }
    // Tensión cortante máxima (Collignon-Zhuravski): τ = V·S / (I·b)
    let tau = null;
    if (viga.S > 0 && viga.bw > 0 && I > 0) {
      const Va = Math.abs(Vmax.valor);
      tau = { valor: (Va * viga.S * 100) / (I * viga.bw), x: Vmax.x };
      pasos.push(`<h4>${nh++}. Maximum shear stress</h4>`);
      pasos.push(`Shear formula (Zhuravskii), ${viga.puntoTau || 'at the neutral axis'}: $S$ is the first moment of area of the part of the section on one side of that point and $b$ is the width joining it to the rest. ${viga.pasoS || ''}`);
      pasos.push(`$$\\tau_{\\text{max}} = \\frac{|V|_{\\text{max}}\\,S}{I\\,b} = \\frac{${t(Va)}\\cdot 10^{3}\\,\\text{N}\\cdot ${t(viga.S, 1)}\\cdot 10^{3}\\,\\text{mm}^3}{${t(I, 1)}\\cdot 10^{4}\\,\\text{mm}^4\\cdot ${t(viga.bw, 1)}\\,\\text{mm}} = \\mathbf{${t(tau.valor, 1)}}\\,\\text{MPa} \\;\\text{at } x = ${t(tau.x)}${m_}$$`);
    }
    let comprobacion = null;
    if (sigma && !sinArea && typeof viga.fy === 'number' && viga.fy > 0) {
      const fy = viga.fy, gM = viga.gM ?? 1, fyd = fy / gM, eta = sigma.valor / fyd, cumple = eta <= 1 + 1e-9;
      comprobacion = { fy, gM, fyd, eta, n: sigma.valor > 0 ? fy / sigma.valor : Infinity, cumple };
      pasos.push(`<h4>${nh++}. Check against the yield strength</h4>`);
      pasos.push(`${viga.nombreMaterial ? viga.nombreMaterial + ': ' : ''}yield strength $f_y = ${t(fy, 0)}\\,\\text{MPa}$, partial factor $\\gamma_M = ${t(gM)}$. Elastic check of the farthest fiber:`);
      pasos.push(`$$f_{yd} = \\frac{f_y}{\\gamma_M} = \\frac{${t(fy, 0)}}{${t(gM)}} = ${t(fyd, 1)}\\,\\text{MPa} \\qquad \\eta = \\frac{\\sigma_{\\text{max}}}{f_{yd}} = \\frac{${t(sigma.valor, 1)}}{${t(fyd, 1)}} = \\mathbf{${t(eta * 100, 1)}\\,\\%}$$`);
      pasos.push(`$$\\sigma_{\\text{max}} = ${t(sigma.valor, 1)}\\,\\text{MPa} ${cumple ? '\\le' : '>'} f_{yd} = ${t(fyd, 1)}\\,\\text{MPa} \\;\\Rightarrow\\; \\textbf{${cumple ? 'PASSES' : 'FAILS'}} \\qquad n = \\frac{f_y}{\\sigma_{\\text{max}}} = ${sigma.valor > 0 ? t(fy / sigma.valor) : '\\infty'}$$`);
      if (tau) {
        const fv = viga.fv > 0 ? viga.fv / gM : fyd / Math.sqrt(3);
        Object.assign(tau, { adm: fv, eta: tau.valor / fv, cumple: tau.valor <= fv * (1 + 1e-9) });
        pasos.push(viga.fv > 0 ? `Shear, with the characteristic shear strength of the timber $f_{v,k} = ${t(viga.fv, 1)}\\,\\text{MPa}$:` : 'Shear, with the von Mises criterion (in pure shear the material yields at $f_y/\\sqrt{3}$):');
        pasos.push(`$$\\tau_{Rd} = ${viga.fv > 0 ? `\\frac{f_{v,k}}{\\gamma_M}` : '\\frac{f_{yd}}{\\sqrt{3}}'} = ${t(fv, 1)}\\,\\text{MPa} \\qquad \\tau_{\\text{max}} = ${t(tau.valor, 1)}\\,\\text{MPa} ${tau.cumple ? '\\le' : '>'} \\tau_{Rd} \\;\\Rightarrow\\; \\textbf{${tau.cumple ? 'PASSES' : 'FAILS'}}$$`);
      }
      pasos.push('The loads are used as entered. For an ultimate limit state check to the Eurocodes or the Spanish CTE, factor them first (1.35 for permanent and 1.50 for variable loads). ' + (tau ? `Normal stress and shear stress are checked separately: they are not combined at the same point${viga.fv > 0 ? ', $k_{mod}$ and $k_{cr}$ are not applied' : ''}, and buckling and lateral-torsional buckling are not considered.` : 'Only the normal stress is checked: shear, buckling and lateral-torsional buckling are not included.'));
    }
    return { ok: true, sigma, tau, comprobacion, apoyos, rotulas, reac: reacG, hiper, grado, tipo, L, xA, xB, lado, reacciones: { RA, RB, MA, MB, H: Hr, HB }, tramos, V, M, N, hayAxil, Mmax, Vmax, flecha, y, puntos: xs, pasos, fmt };
  }

  const api = { resolver, fmt, pol };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Vigas = api;
})(this);
