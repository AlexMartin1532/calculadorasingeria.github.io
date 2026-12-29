// Generado desde /ciclos-otto-diesel-brayton/ciclos.js con herramientas/idiomas: no editar a mano
// Ciclos de aire estándar: Otto, Diesel, mixto (Sabathé) y Brayton.
// Sin DOM: resuelve estados, procesos, balance y la resolución paso a paso en LaTeX.
(function (g) {
  const A = g.Aire;
  const X = String.raw;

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
    if (a === 0) return '0';
    return fmt(x, Math.min(8, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
  }
  const fr = (x) => fsig(x, 5).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, '');
  const lx = (s) => s.replace(/,/g, '{,}');
  const N = {
    T: (x) => fmt(x, 2), p: (x) => (Math.abs(x) >= 1000 ? fmt(x, 1) : fmt(x, 2)), v: (x) => fsig(x, 5),
    u: (x) => fmt(x, 2), h: (x) => fmt(x, 2), q: (x) => fmt(x, 2), s: (x) => fmt(x, 4), s0: (x) => fmt(x, 5),
    r: (x) => fsig(x, 5), vr: (x) => fsig(x, 5), Pr: (x) => fsig(x, 5), k: (x) => fmt(x, 4), c: (x) => fmt(x, 4),
  };
  const L = (k, x) => lx(N[k](x));
  const UL = { T: X`\,\mathrm{K}`, p: X`\,\mathrm{kPa}`, v: X`\,\mathrm{m^3/kg}`, u: X`\,\mathrm{kJ/kg}`, h: X`\,\mathrm{kJ/kg}`, q: X`\,\mathrm{kJ/kg}`, s: X`\,\mathrm{kJ/(kg\,K)}`, s0: X`\,\mathrm{kJ/(kg\,K)}`, c: X`\,\mathrm{kJ/(kg\,K)}` };
  const LV = (k, x) => L(k, x) + (UL[k] || '');
  const pct = (x) => fmt(100 * x, 2) + ' %';
  const lpct = (x) => lx(fmt(100 * x, 2)) + X`\,\%`;

  const NOMBRES = { otto: 'Otto', diesel: 'Diesel', mixto: 'dual (Sabathé)', brayton: 'Brayton' };

  // ---------- trayectorias para dibujar ----------
  function trayectoria(m, a, b, linea, n = 48) {
    const pts = [];
    const R = m.R;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      let T, p, v;
      if (linea === 'v') { v = a.v; T = a.T + f * (b.T - a.T); p = R * T / v; }
      else if (linea === 'p') { p = a.p; T = a.T + f * (b.T - a.T); v = R * T / p; }
      else if (linea === 's') { T = a.T + f * (b.T - a.T); v = a.v * m.vr(T) / m.vr(a.T); p = R * T / v; }
      else { // politrópica que une los extremos (proceso real, solo indicativo)
        const nn = Math.log(b.p / a.p) / Math.log(a.v / b.v);
        v = a.v * Math.pow(b.v / a.v, f); p = a.p * Math.pow(a.v / v, nn); T = p * v / R;
        if (!isFinite(T)) { p = a.p + f * (b.p - a.p); v = a.v + f * (b.v - a.v); T = p * v / R; }
      }
      pts.push({ T, p, v, s: m.s(T, p) });
    }
    return pts;
  }

  // ---------- resolución ----------
  function resolver(c) {
    const V = c.modelo !== 'const';
    if (!V && !(c.k > 1 && c.k < 2)) return { err: 'k must be between 1 and 2 (1.4 for air).' };
    const m = V ? A.variable() : A.constante(c.k);
    const R = m.R;
    const est = [], proc = [], pasos = [], avisos = [];
    const cerrado = c.ciclo !== 'brayton';
    let sec;
    const P = (t) => { sec = { t, b: [] }; pasos.push(sec); return sec; };
    const txt = (s) => sec.b.push({ p: s });
    const eq = (s) => sec.b.push({ eq: s });
    const nE = (n) => n; // nombre del estado
    const malo = (msg) => ({ err: msg });

    if (!(c.p1 > 0)) return malo('The initial pressure must be positive.');
    if (!(c.T1 > 0)) return malo('The initial temperature must be above 0 K.');
    if (V && (c.T1 < 200 || c.T1 > 3000)) return malo('With variable cp, T must be between 200 K and 3000 K.');

    const fueraRango = (T) => V && !(T >= m.Tmin && T <= m.Tmax);
    const nuevo = (n, T, p, extra) => {
      const e = Object.assign(m.estado(T, p), { n }, extra || {});
      if (V) { e.s0 = m.s0(T); e.vr = m.vr(T); e.Pr = m.Pr(T); }
      return e;
    };

    // ----- tablas (solo cp variable) -----
    const colN = { u: 'u', h: 'h', vr: 'v_r', Pr: 'P_r', s0: X`s^\circ` };
    const colF = { u: 'u', h: 'h', vr: 'vr', Pr: 'Pr', s0: 's0' };
    const fila = (T, cols) => cols.map((k) => L(k === 's0' ? 's0' : k === 'vr' ? 'vr' : k === 'Pr' ? 'Pr' : 'u', m[colF[k]](T))).join(' & ');
    function arr(cols, rows) {
      return X`\begin{array}{r|` + 'r'.repeat(cols.length) + X`}T\,(\mathrm{K}) & ` + cols.map((k) => colN[k]).join(' & ') + X`\\\hline ` + rows.join(X`\\ `) + X`\end{array}`;
    }
    // lectura directa de la tabla a una T conocida
    function tablaT(n, T, cols) {
      const [a, b] = A.filas(T);
      if (Math.abs(T - a) < 1e-6) {
        txt(`From the ideal-gas air table, in the row $T = ${L('T', T).replace('.00', '')}\\,\\mathrm{K}$:`);
        eq(arr(cols, [lx(String(a)) + ' & ' + fila(a, cols)]));
        return;
      }
      const f = (T - a) / (b - a);
      const interp = cols.map((k) => { const ya = m[colF[k]](a), yb = m[colF[k]](b); return ya + f * (yb - ya); });
      txt(`From the air table, interpolating between the rows for ${a} K and ${b} K for $T_{${n}} = ${LV('T', T)}$:`);
      eq(arr(cols, [String(a) + ' & ' + fila(a, cols), X`\mathbf{` + L('T', T) + '} & ' + cols.map((k, i) => X`\mathbf{` + L(k === 'u' || k === 'h' ? 'u' : k, interp[i]) + '}').join(' & '), String(b) + ' & ' + fila(b, cols)]));
      eq(X`y = y_a + \frac{T - T_a}{T_b - T_a}\,(y_b - y_a), \qquad \frac{T - T_a}{T_b - T_a} = \frac{` + L('T', T) + ' - ' + a + '}{' + b + ' - ' + a + '} = ' + lx(fmt(f, 4)));
      const err = Math.max(...cols.map((k, i) => Math.abs(interp[i] / m[colF[k]](T) - 1)));
      if (err > 2e-4) txt(`The calculator continues with the exact values from the formula (${cols.map((k) => `$${colN[k]} = ${L(k === 'h' ? 'u' : k, m[colF[k]](T))}$`).join(', ')}); linear interpolation is off by ${fmt(err * 100, 2)}%.`);
    }
    // búsqueda inversa: dato el valor y de la columna k, obtener T
    function tablaInv(n, k, y, T, cols) {
      const [a, b] = A.filas(T);
      const ya = m[colF[k]](a), yb = m[colF[k]](b);
      const f = (y - ya) / (yb - ya), Ti = a + f * (b - a);
      const otras = cols.filter((c2) => c2 !== k);
      const todas = [k].concat(otras);
      txt(`Look in the table for the row with $${colN[k]} = ${L(k, y)}$: it is between ${a} K and ${b} K.`);
      eq(arr(todas, [String(a) + ' & ' + fila(a, todas), X`\mathbf{` + L('T', Ti) + '} & ' + todas.map((c2) => { const v1 = m[colF[c2]](a), v2 = m[colF[c2]](b); return X`\mathbf{` + L(c2 === 'h' ? 'u' : c2, v1 + f * (v2 - v1)) + '}'; }).join(' & '), String(b) + ' & ' + fila(b, todas)]));
      const ck = colN[k];
      eq(X`T_{${n}} = T_a + \frac{${ck} - {${ck}}_{a}}{{${ck}}_{b} - {${ck}}_{a}}\,(T_b - T_a) = ${a} + \frac{${L(k, y)} - ${L(k, ya)}}{${L(k, yb)} - ${L(k, ya)}}\,(${b} - ${a}) = ${LV('T', Ti)}`);
      if (Math.abs(Ti - T) > 0.05) txt(`Exact value from the formula: $T_{${n}} = ${LV('T', T)}$ (the calculator continues with this one).`);
      if (otras.length) txt(`And at that temperature: ${otras.map((c2) => `${"$"}{${colN[c2]}}_{${n}} = ${L(c2 === 'h' ? 'u' : c2, m[colF[c2]](T))}$`).join(', ')}.`);
    }

    // ----- datos y modelo -----
    P('Data and model');
    txt(`Air-standard ${NOMBRES[c.ciclo]} cycle: the air is an ideal gas, the processes are internally reversible${c.ciclo === 'brayton' && (c.etac < 1 || c.etat < 1) ? ' except the compression and the expansion, which have an isentropic efficiency' : ''}; combustion is replaced by heat added from outside.`);
    eq(X`R = \frac{\bar R}{M} = \frac{8.3145}{28.97} = 0.2870\,\mathrm{kJ/(kg\,K)}`);
    if (!V) {
      txt(`Cold-air standard: constant specific heats, those at 25 °C.`);
      eq(X`k = ${L('k', c.k)}, \qquad c_v = \frac{R}{k-1} = ${LV('c', m.cvc)}, \qquad c_p = k\,c_v = ${LV('c', m.cpc)}`);
    } else {
      txt('Specific heats that vary with temperature: the properties are read from the ideal-gas air table (like A-17 in Çengel), with $h$, $u$, $s^\\circ$ and the relative pressures and volumes $P_r$ and $v_r$ for the isentropic processes.');
      eq(X`\text{isentropic: } \frac{P_{r2}}{P_{r1}} = \frac{p_2}{p_1}, \qquad \frac{v_{r2}}{v_{r1}} = \frac{v_2}{v_1}`);
    }

    // ----- estado 1 -----
    const e1 = nuevo('1', c.T1, c.p1);
    est.push(e1);
    P('State 1');
    txt(cerrado ? 'Start of compression (bottom dead center).' : 'Compressor inlet (ambient air).');
    eq(X`v_1 = \frac{R\,T_1}{p_1} = \frac{0.287 \cdot ${L('T', e1.T)}}{${L('p', e1.p)}} = ${LV('v', e1.v)}`);
    if (V) tablaT('1', e1.T, cerrado ? ['u', 'vr'] : ['h', 'Pr']);
    else eq(cerrado ? X`u_1 = c_v\,T_1 = ${L('c', m.cvc)} \cdot ${L('T', e1.T)} = ${LV('u', e1.u)}` : X`h_1 = c_p\,T_1 = ${L('c', m.cpc)} \cdot ${L('T', e1.T)} = ${LV('h', e1.h)}`);

    // ----- procesos tipo -----
    function isenV(a, ratio, n, titulo) { // v_b = v_a * ratio
      P(titulo);
      const vb = a.v * ratio;
      let Tb;
      if (V) {
        const vrb = a.vr * ratio;
        Tb = m.T_vr(vrb);
        if (!isFinite(Tb)) return null;
        eq(X`v_{r${n}} = v_{r${a.n}}\,\frac{v_${n}}{v_${a.n}} = ${L('vr', a.vr)} \cdot ${lx(fr(ratio, 5))} = ${L('vr', vrb)}`);
        tablaInv(n, 'vr', vrb, Tb, ['u', 'h']);
        const pb = a.p * (a.v / vb) * (Tb / a.T);
        eq(X`p_${n} = p_${a.n}\,\frac{v_${a.n}}{v_${n}}\,\frac{T_${n}}{T_${a.n}} = ${L('p', a.p)} \cdot ${lx(fr(a.v / vb, 5))} \cdot \frac{${L('T', Tb)}}{${L('T', a.T)}} = ${LV('p', pb)}`);
        const e = nuevo(n, Tb, pb);
        eq(X`v_${n} = ${LV('v', e.v)}`);
        return e;
      }
      const k = c.k;
      Tb = a.T * Math.pow(1 / ratio, k - 1);
      const pb = a.p * Math.pow(1 / ratio, k);
      eq(X`T_${n} = T_${a.n} \left(\frac{v_${a.n}}{v_${n}}\right)^{k-1} = ${L('T', a.T)} \cdot ${lx(fr(1 / ratio, 5))}^{${lx(fmt(k - 1, 3))}} = ${LV('T', Tb)}`);
      eq(X`p_${n} = p_${a.n} \left(\frac{v_${a.n}}{v_${n}}\right)^{k} = ${L('p', a.p)} \cdot ${lx(fr(1 / ratio, 5))}^{${lx(fmt(k, 3))}} = ${LV('p', pb)}`);
      const e = nuevo(n, Tb, pb);
      eq(X`v_${n} = ${LV('v', e.v)}, \qquad u_${n} = c_v\,T_${n} = ${LV('u', e.u)}, \qquad h_${n} = c_p\,T_${n} = ${LV('h', e.h)}`);
      return e;
    }
    function calorV(a, spec, n, titulo) { // spec: {q} o {T}
      P(titulo);
      let Tb;
      if (spec.q != null) {
        if (V) {
          const ub = a.u + spec.q; Tb = m.T_u(ub);
          eq(X`q_{${a.n}${n}} = u_${n} - u_${a.n} \;\Rightarrow\; u_${n} = ${L('u', a.u)} + ${L('q', spec.q)} = ${LV('u', ub)}`);
          if (!isFinite(Tb)) return null;
          tablaInv(n, 'u', ub, Tb, ['h', 'vr']);
        } else {
          Tb = a.T + spec.q / m.cvc;
          eq(X`q_{${a.n}${n}} = c_v\,(T_${n} - T_${a.n}) \;\Rightarrow\; T_${n} = ${L('T', a.T)} + \frac{${L('q', spec.q)}}{${L('c', m.cvc)}} = ${LV('T', Tb)}`);
        }
      } else {
        Tb = spec.T;
        if (spec.txt) eq(spec.txt);
        if (V) tablaT(n, Tb, ['u', 'h', 'vr']);
      }
      const pb = a.p * Tb / a.T;
      eq(X`v_${n} = v_${a.n} = ${LV('v', a.v)}, \qquad p_${n} = p_${a.n}\,\frac{T_${n}}{T_${a.n}} = ${L('p', a.p)} \cdot \frac{${L('T', Tb)}}{${L('T', a.T)}} = ${LV('p', pb)}`);
      const e = nuevo(n, Tb, pb);
      if (!V) eq(X`u_${n} = c_v\,T_${n} = ${LV('u', e.u)}, \qquad h_${n} = c_p\,T_${n} = ${LV('h', e.h)}`);
      return e;
    }
    function calorP(a, spec, n, titulo, ciclo) { // spec: {q} o {T}
      P(titulo);
      let Tb;
      if (spec.q != null) {
        if (V) {
          const hb = a.h + spec.q; Tb = m.T_h(hb);
          eq(X`q_{${a.n}${n}} = h_${n} - h_${a.n} \;\Rightarrow\; h_${n} = ${L('h', a.h)} + ${L('q', spec.q)} = ${LV('h', hb)}`);
          if (!isFinite(Tb)) return null;
          tablaInv(n, 'h', hb, Tb, ciclo ? ['vr', 'u'] : ['Pr']);
        } else {
          Tb = a.T + spec.q / m.cpc;
          eq(X`q_{${a.n}${n}} = c_p\,(T_${n} - T_${a.n}) \;\Rightarrow\; T_${n} = ${L('T', a.T)} + \frac{${L('q', spec.q)}}{${L('c', m.cpc)}} = ${LV('T', Tb)}`);
        }
      } else {
        Tb = spec.T;
        if (spec.txt) eq(spec.txt);
        if (V) tablaT(n, Tb, ciclo ? ['h', 'u', 'vr'] : ['h', 'Pr']);
      }
      const e = nuevo(n, Tb, a.p);
      eq(X`p_${n} = p_${a.n} = ${LV('p', a.p)}, \qquad v_${n} = v_${a.n}\,\frac{T_${n}}{T_${a.n}} = ${L('v', a.v)} \cdot \frac{${L('T', Tb)}}{${L('T', a.T)}} = ${LV('v', e.v)}`);
      if (!V) eq(ciclo ? X`h_${n} = c_p\,T_${n} = ${LV('h', e.h)}, \qquad u_${n} = c_v\,T_${n} = ${LV('u', e.u)}` : X`h_${n} = c_p\,T_${n} = ${LV('h', e.h)}`);
      return e;
    }
    function isenP(a, pb, n, ideal) { // isoentrópico hasta pb; n puede ser "2s"
      const rp = pb / a.p;
      const sub = n.replace('s', ',s');
      let Tb;
      if (V) {
        const Prb = a.Pr * rp; Tb = m.T_Pr(Prb);
        eq(X`P_{r${sub}} = P_{r${a.n}}\,\frac{p_{${sub}}}{p_${a.n}} = ${L('Pr', a.Pr)} \cdot ${lx(fr(rp, 5))} = ${L('Pr', Prb)}`);
        if (!isFinite(Tb)) return null;
        tablaInv(sub, 'Pr', Prb, Tb, ['h']);
      } else {
        const k = c.k;
        Tb = a.T * Math.pow(rp, (k - 1) / k);
        eq(X`T_{${sub}} = T_${a.n} \left(\frac{p_{${sub}}}{p_${a.n}}\right)^{(k-1)/k} = ${L('T', a.T)} \cdot ${lx(fr(rp, 5))}^{${lx(fmt((k - 1) / k, 4))}} = ${LV('T', Tb)}`);
        eq(X`h_{${sub}} = c_p\,T_{${sub}} = ${LV('h', m.h(Tb))}`);
      }
      return nuevo(n, Tb, pb, ideal ? { ideal: true } : {});
    }
    const lin = (a, b, linea, nombre, extra) => proc.push(Object.assign({ a, b, linea, nombre }, extra || {}));

    // =============== CICLOS CERRADOS ===============
    if (cerrado) {
      const r = c.r;
      if (!(r > 1)) return malo('The compression ratio r must be greater than 1.');
      const e2 = isenV(e1, 1 / r, '2', 'Process 1→2: isentropic compression');
      if (!e2 || fueraRango(e2.T)) return malo('The temperature after compression is out of range (200 to 3000 K).');
      sec.b.splice(0, 0, { p: `The air is compressed to $v_2 = v_1/r$, with $r = ${lx(fr(r, 5))}$:` }, { eq: X`v_2 = \frac{v_1}{r} = \frac{${L('v', e1.v)}}{${lx(fr(r, 5))}} = ${LV('v', e1.v / r)}` });
      est.push(e2); lin(0, 1, 's', 'Isentropic compression');
      let eA; // fin del aporte de calor
      if (c.ciclo === 'otto') {
        let spec;
        if (c.modoQ === 'q') { if (!(c.q > 0)) return malo('The heat input must be positive.'); spec = { q: c.q }; }
        else if (c.modoQ === 'T3') { if (!(c.T3 > e2.T)) return malo(`T₃ must be greater than T₂ = ${fmt(e2.T, 1)} K.`); spec = { T: c.T3 }; }
        else { if (!(c.rpv > 1)) return malo('The pressure ratio p₃/p₂ must be greater than 1.'); spec = { T: e2.T * c.rpv, txt: X`T_3 = T_2\,\frac{p_3}{p_2} = ${L('T', e2.T)} \cdot ${lx(fr(c.rpv, 5))} = ${LV('T', e2.T * c.rpv)}` }; }
        if (spec.T && fueraRango(spec.T)) return malo('T₃ is out of range (200 to 3000 K).');
        eA = calorV(e2, spec, '3', 'Process 2→3: heat addition at constant volume (combustion)');
        if (!eA || fueraRango(eA.T)) return malo('The maximum temperature is outside the range of the calculator (3000 K).');
        est.push(eA); lin(1, 2, 'v', 'Heat addition at constant v');
      } else if (c.ciclo === 'diesel') {
        let spec;
        if (c.modoQ === 'q') { if (!(c.q > 0)) return malo('The heat input must be positive.'); spec = { q: c.q }; }
        else if (c.modoQ === 'T3') { if (!(c.T3 > e2.T)) return malo(`T₃ must be greater than T₂ = ${fmt(e2.T, 1)} K.`); spec = { T: c.T3 }; }
        else { if (!(c.rc > 1)) return malo('The cutoff ratio rc must be greater than 1.'); if (!(c.rc < r)) return malo('The cutoff ratio rc must be less than r.'); spec = { T: e2.T * c.rc, txt: X`T_3 = T_2\,\frac{v_3}{v_2} = T_2\,r_c = ${L('T', e2.T)} \cdot ${lx(fr(c.rc, 5))} = ${LV('T', e2.T * c.rc)}` }; }
        if (spec.T && fueraRango(spec.T)) return malo('T₃ is out of range (200 to 3000 K).');
        eA = calorP(e2, spec, '3', 'Process 2→3: heat addition at constant pressure (injection and combustion)', true);
        if (!eA || fueraRango(eA.T)) return malo('The maximum temperature is outside the range of the calculator (3000 K).');
        if (!(eA.v < e1.v)) return malo('With that heat input the volume after combustion exceeds the initial one (rc ≥ r): reduce the heat or the maximum temperature.');
        txt(`Cutoff ratio: $r_c = v_3/v_2 = ${lx(fr(eA.v / e2.v, 5))}$.`);
        est.push(eA); lin(1, 2, 'p', 'Heat addition at constant p');
      } else {
        let a3, b4;
        if (c.modoQ === 'pT') {
          if (!(c.pmax >= e2.p)) return malo(`The maximum pressure must be at least p₂ = ${fmt(e2.p, 1)} kPa.`);
          a3 = c.pmax / e2.p;
          if (!(c.Tmax >= e2.T * a3)) return malo(`The maximum temperature must be at least T₃ = ${fmt(e2.T * a3, 1)} K.`);
          b4 = c.Tmax / (e2.T * a3);
        } else {
          a3 = c.alfa; b4 = c.beta;
          if (!(a3 >= 1)) return malo('The pressure ratio α = p₃/p₂ must be at least 1.');
          if (!(b4 >= 1)) return malo('The cutoff ratio β = v₄/v₃ must be at least 1.');
        }
        if (!(b4 < r)) return malo('The cutoff ratio β must be less than r.');
        const T3 = e2.T * a3;
        if (fueraRango(T3) || fueraRango(T3 * b4)) return malo('The maximum temperature is out of range (200 to 3000 K).');
        const e3 = calorV(e2, { T: T3, txt: X`\alpha = \frac{p_3}{p_2} = ${lx(fr(a3, 5))}, \qquad T_3 = \alpha\,T_2 = ${L('T', e2.T)} \cdot ${lx(fr(a3, 5))} = ${LV('T', T3)}` }, '3', 'Process 2→3: heat addition at constant volume');
        est.push(e3); lin(1, 2, 'v', 'Heat addition at constant v');
        eA = calorP(e3, { T: T3 * b4, txt: X`\beta = \frac{v_4}{v_3} = ${lx(fr(b4, 5))}, \qquad T_4 = \beta\,T_3 = ${L('T', T3)} \cdot ${lx(fr(b4, 5))} = ${LV('T', T3 * b4)}` }, '4', 'Process 3→4: heat addition at constant pressure', true);
        est.push(eA); lin(2, 3, 'p', 'Heat addition at constant p');
      }
      const ne = String(est.length + 1);
      const eE = isenV(eA, e1.v / eA.v, ne, `Process ${eA.n}→${ne}: isentropic expansion (power stroke)`);
      if (!eE || fueraRango(eE.T)) return malo('The temperature at the end of the expansion is out of range (200 to 3000 K).');
      sec.b.splice(0, 0, { p: `The piston returns to bottom dead center: $v_{${ne}} = v_1 = ${LV('v', e1.v)}$.` });
      est.push(eE); lin(est.length - 2, est.length - 1, 's', 'Isentropic expansion');
      P(`Process ${ne}→1: heat rejection at constant volume`);
      txt('The exhaust opens: in the air-standard cycle this is equivalent to cooling the air at constant volume to state 1.');
      lin(est.length - 1, 0, 'v', 'Heat rejection at constant v');
    } else {
      // =============== BRAYTON ===============
      const rp = c.rp, ec = c.etac, et = c.etat, eps = c.eps || 0;
      if (!(rp > 1)) return malo('The pressure ratio rp must be greater than 1.');
      if (!(ec > 0 && ec <= 1) || !(et > 0 && et <= 1)) return malo('The isentropic efficiencies must be between 0 and 100%.');
      if (!(eps >= 0 && eps <= 1)) return malo('The regenerator effectiveness must be between 0 and 100%.');
      if (!(c.T3 > c.T1)) return malo('The turbine inlet temperature must be greater than T₁.');
      if (fueraRango(c.T3)) return malo('The turbine inlet temperature is out of range (200 to 3000 K).');
      const p2 = c.p1 * rp;
      const reg = eps > 0;
      const nT = reg ? ['1', '2', '3', '4', '5', '6'] : ['1', '2', '3', '4'];
      const iT3 = reg ? 3 : 2;
      // compresor
      P('Process 1→2: compression in the compressor');
      txt(`The compressor raises the pressure to $p_2 = r_p\\,p_1 = ${lx(fr(rp, 5))} \\cdot ${L('p', c.p1)} = ${LV('p', p2)}$.`);
      const e2s = ec < 1 ? isenP(e1, p2, '2s', true) : null;
      let e2;
      if (ec < 1) {
        if (!e2s) return malo('Out of range in the compression.');
        const h2 = e1.h + (e2s.h - e1.h) / ec;
        txt(`With isentropic efficiency $\\eta_c = ${lpct(ec)}$ the real compressor needs more work:`);
        eq(X`\eta_c = \frac{h_{2,s} - h_1}{h_2 - h_1} \;\Rightarrow\; h_2 = h_1 + \frac{h_{2,s} - h_1}{\eta_c} = ${L('h', e1.h)} + \frac{${L('h', e2s.h)} - ${L('h', e1.h)}}{${lx(fmt(ec, 3))}} = ${LV('h', h2)}`);
        const T2 = m.T_h(h2);
        if (V) tablaInv('2', 'h', h2, T2, []); else eq(X`T_2 = \frac{h_2}{c_p} = ${LV('T', T2)}`);
        e2 = nuevo('2', T2, p2);
      } else {
        e2 = isenP(e1, p2, '2', false);
        if (!e2) return malo('Out of range in the compression.');
      }
      if (fueraRango(e2.T)) return malo('The temperature after the compressor is out of range.');
      if (!(c.T3 > e2.T)) return malo(`The turbine inlet temperature must be greater than the compressor outlet temperature (${fmt(e2.T, 1)} K).`);
      // turbina (se calcula antes del regenerador)
      const e3 = nuevo(nT[iT3], c.T3, p2);
      const n3 = nT[iT3], n4 = nT[iT3 + 1];
      const secComb = P(`State ${n3}: turbine inlet`);
      txt(`The combustion chamber works at constant pressure (no pressure losses): $p_{${n3}} = p_2 = ${LV('p', p2)}$ and $T_{${n3}} = ${LV('T', c.T3)}$.`);
      if (V) tablaT(n3, c.T3, ['h', 'Pr']); else eq(X`h_{${n3}} = c_p\,T_{${n3}} = ${LV('h', e3.h)}`);
      P(`Process ${n3}→${n4}: expansion in the turbine`);
      txt(`The turbine expands the air to ambient pressure, $p_{${n4}} = p_1 = ${LV('p', c.p1)}$.`);
      const e4s = isenP(e3, c.p1, et < 1 ? n4 + 's' : n4, et < 1);
      if (!e4s || fueraRango(e4s.T)) return malo('Out of range in the expansion.');
      let e4;
      if (et < 1) {
        const h4 = e3.h - et * (e3.h - e4s.h);
        txt(`With isentropic efficiency $\\eta_t = ${lpct(et)}$ the real turbine gives less work:`);
        eq(X`\eta_t = \frac{h_{${n3}} - h_{${n4}}}{h_{${n3}} - h_{${n4},s}} \;\Rightarrow\; h_{${n4}} = ${L('h', e3.h)} - ${lx(fmt(et, 3))}\,(${L('h', e3.h)} - ${L('h', e4s.h)}) = ${LV('h', h4)}`);
        const T4 = m.T_h(h4);
        if (V) tablaInv(n4, 'h', h4, T4, []); else eq(X`T_{${n4}} = \frac{h_{${n4}}}{c_p} = ${LV('T', T4)}`);
        e4 = nuevo(n4, T4, c.p1);
      } else { e4 = Object.assign({}, e4s, { n: n4, ideal: false }); }
      est.push(e2);
      if (reg) {
        if (!(e4.T > e2.T)) return malo(`Regeneration is not possible: the air leaves the turbine at ${fmt(e4.T, 1)} K, colder than at the compressor outlet (${fmt(e2.T, 1)} K). Set the effectiveness to 0, reduce rp or raise the turbine inlet temperature.`);
        P('Regenerator');
        txt(`The hot exhaust gas (state ${n4}) heats the air leaving the compressor (state 2) before the combustion chamber. With effectiveness $\\varepsilon = ${lpct(eps)}$:`);
        const h3r = e2.h + eps * (e4.h - e2.h);
        eq(X`\varepsilon = \frac{h_3 - h_2}{h_{${n4}} - h_2} \;\Rightarrow\; h_3 = ${L('h', e2.h)} + ${lx(fmt(eps, 3))}\,(${L('h', e4.h)} - ${L('h', e2.h)}) = ${LV('h', h3r)}`);
        const h6 = e4.h - (h3r - e2.h);
        txt('The heat gained by the cold air is lost by the exhaust gas:');
        eq(X`h_6 = h_{${n4}} - (h_3 - h_2) = ${L('h', e4.h)} - (${L('h', h3r)} - ${L('h', e2.h)}) = ${LV('h', h6)}`);
        const T3r = m.T_h(h3r), T6 = m.T_h(h6);
        if (V) { tablaInv('3', 'h', h3r, T3r, []); tablaInv('6', 'h', h6, T6, []); }
        else eq(X`T_3 = \frac{h_3}{c_p} = ${LV('T', T3r)}, \qquad T_6 = \frac{h_6}{c_p} = ${LV('T', T6)}`);
        const er3 = nuevo('3', T3r, p2), e6 = nuevo('6', T6, c.p1);
        est.push(er3, e3, e4, e6);
        lin(0, 1, ec < 1 ? 'poli' : 's', ec < 1 ? 'Compressor (real)' : 'Isentropic compressor', { flujo: 'comp' });
        lin(1, 2, 'p', 'Regenerator, cold side', { interno: true });
        lin(2, 3, 'p', 'Combustion chamber');
        lin(3, 4, et < 1 ? 'poli' : 's', et < 1 ? 'Turbine (real)' : 'Isentropic turbine', { flujo: 'turb' });
        lin(4, 5, 'p', 'Regenerator, hot side', { interno: true });
        lin(5, 0, 'p', 'Exhaust to the atmosphere (heat rejection at constant p)', { abierto: true });
      } else {
        est.push(e3, e4);
        lin(0, 1, ec < 1 ? 'poli' : 's', ec < 1 ? 'Compressor (real)' : 'Isentropic compressor', { flujo: 'comp' });
        lin(1, 2, 'p', 'Combustion chamber');
        lin(2, 3, et < 1 ? 'poli' : 's', et < 1 ? 'Turbine (real)' : 'Isentropic turbine', { flujo: 'turb' });
        lin(3, 0, 'p', 'Exhaust to the atmosphere (heat rejection at constant p)', { abierto: true });
      }
      // mover la sección de la turbina detrás del regenerador queda más claro en el orden físico
      void secComb;
      if (e2s) e2s.n = '2s';
      if (et < 1) e4s.n = n4 + 's';
      est.ideales = [e2s, et < 1 ? e4s : null].filter(Boolean);
      est.ideales.forEach((e) => { e.ideal = true; });
    }

    // ----- calor y trabajo de cada proceso -----
    P('Heat and work of each process');
    txt(cerrado ? 'Closed system (the mass of air in the cylinder), per unit mass: $q - w = u_b - u_a$. In isentropic processes $q = 0$; at constant volume $w = 0$; at constant pressure $w = p\\,(v_b - v_a)$ and $q = h_b - h_a$. Convention: $q > 0$ heat in and $w > 0$ work out.'
      : 'Each device is a steady-flow control volume, with no kinetic or potential energy: $q - w = h_{\\text{out}} - h_{\\text{in}}$. Compressor and turbine are adiabatic ($q = 0$); combustion chamber, regenerator and exhaust do no work ($w = 0$). Convention: $q > 0$ heat in and $w > 0$ work out.');
    for (const pr of proc) {
      const a = est[pr.a], b = est[pr.b];
      const ab = a.n + b.n;
      let q, w, d;
      if (cerrado) {
        d = b.u - a.u;
        if (pr.linea === 's') { q = 0; w = -d; eq(X`q_{${ab}} = 0, \qquad w_{${ab}} = u_${a.n} - u_${b.n} = ${L('u', a.u)} - ${L('u', b.u)} = ${LV('q', w)}`); }
        else if (pr.linea === 'v') { w = 0; q = d; eq(X`w_{${ab}} = 0, \qquad q_{${ab}} = u_${b.n} - u_${a.n} = ${L('u', b.u)} - ${L('u', a.u)} = ${LV('q', q)}`); }
        else { w = a.p * (b.v - a.v); q = b.h - a.h; eq(X`w_{${ab}} = p\,(v_${b.n} - v_${a.n}) = ${L('p', a.p)}\,(${L('v', b.v)} - ${L('v', a.v)}) = ${LV('q', w)}, \qquad q_{${ab}} = h_${b.n} - h_${a.n} = ${L('h', b.h)} - ${L('h', a.h)} = ${LV('q', q)}`); }
      } else {
        d = b.h - a.h;
        if (pr.flujo) { q = 0; w = -d; eq(X`${pr.flujo === 'comp' ? X`w_c = h_2 - h_1` : X`w_t = h_{${a.n}} - h_{${b.n}}`} = ${pr.flujo === 'comp' ? L('h', b.h) + ' - ' + L('h', a.h) : L('h', a.h) + ' - ' + L('h', b.h)} = ${LV('q', Math.abs(d))}`); }
        else { w = 0; q = d; eq(X`q_{${ab}} = h_{${b.n}} - h_{${a.n}} = ${L('h', b.h)} - ${L('h', a.h)} = ${LV('q', q)}${pr.interno ? X`\quad (\text{internal})` : ''}`); }
      }
      Object.assign(pr, { q, w, d });
    }
    if (cerrado && !V) {
      txt('With constant $c_v$ it can also be written $q = c_v\\,\\Delta T$ at constant volume and $q = c_p\\,\\Delta T$ at constant pressure.');
    }

    // ----- balance -----
    const ext = proc.filter((p) => !p.interno);
    const qin = ext.filter((p) => p.q > 0).reduce((s, p) => s + p.q, 0);
    const qout = -ext.filter((p) => p.q < 0).reduce((s, p) => s + p.q, 0);
    const wnet = proc.reduce((s, p) => s + p.w, 0);
    const eta = wnet / qin;
    const Ts = est.map((e) => e.T);
    const Tmax = Math.max(...Ts), Tmin = Math.min(...Ts), pmax = Math.max(...est.map((e) => e.p));
    const etaC = 1 - Tmin / Tmax;
    const res = { qin, qout, wnet, eta, etaC, Tmax, Tmin, pmax };
    P('Cycle efficiency');
    eq(X`q_{\text{in}} = ${lx(fmt(qin, 2))}\,\mathrm{kJ/kg}, \qquad q_{\text{out}} = ${lx(fmt(qout, 2))}\,\mathrm{kJ/kg}`);
    eq(X`w_{\text{net}} = q_{\text{in}} - q_{\text{out}} = ${lx(fmt(qin, 2))} - ${lx(fmt(qout, 2))} = ${LV('q', wnet)}`);
    eq(X`\eta = \frac{w_{\text{net}}}{q_{\text{in}}} = \frac{${L('q', wnet)}}{${L('q', qin)}} = ${lx(fmt(eta, 4))} = ${lpct(eta)}`);
    // fórmulas de aire frío
    const k0 = V ? 1.4 : c.k;
    let etaF = null, fTex = '';
    if (c.ciclo === 'otto') { etaF = 1 - Math.pow(c.r, 1 - k0); fTex = X`\eta_{\text{Otto}} = 1 - \frac{1}{r^{k-1}} = 1 - \frac{1}{${lx(fr(c.r, 5))}^{${lx(fmt(k0 - 1, 3))}}}`; }
    else if (c.ciclo === 'diesel') {
      const rc = est[2].v / est[1].v;
      etaF = 1 - Math.pow(c.r, 1 - k0) * (Math.pow(rc, k0) - 1) / (k0 * (rc - 1));
      fTex = X`\eta_{\text{Diesel}} = 1 - \frac{1}{r^{k-1}}\,\frac{r_c^{\,k} - 1}{k\,(r_c - 1)} = 1 - \frac{1}{${lx(fr(c.r, 5))}^{${lx(fmt(k0 - 1, 3))}}}\,\frac{${lx(fr(rc, 4))}^{${lx(fmt(k0, 3))}} - 1}{${lx(fmt(k0, 3))}\,(${lx(fr(rc, 4))} - 1)}`;
      res.rc = rc;
    } else if (c.ciclo === 'mixto') {
      const al = est[2].p / est[1].p, be = est[3].v / est[2].v;
      const den = (al - 1) + k0 * al * (be - 1);
      if (den > 0) {
        etaF = 1 - (al * Math.pow(be, k0) - 1) / (Math.pow(c.r, k0 - 1) * den);
        fTex = X`\eta_{\text{dual}} = 1 - \frac{\alpha\,\beta^{k} - 1}{r^{k-1}\,[(\alpha - 1) + k\,\alpha\,(\beta - 1)]} = 1 - \frac{${lx(fr(al))} \cdot ${lx(fr(be))}^{${lx(fmt(k0, 3))}} - 1}{${lx(fr(c.r))}^{${lx(fmt(k0 - 1, 3))}}\,[(${lx(fr(al))} - 1) + ${lx(fmt(k0, 3))} \cdot ${lx(fr(al))}\,(${lx(fr(be))} - 1)]}`;
      }
      res.alfa = al; res.beta = be;
    } else if (c.etac >= 1 && c.etat >= 1) {
      if (!(c.eps > 0)) { etaF = 1 - Math.pow(c.rp, -(k0 - 1) / k0); fTex = X`\eta_{\text{Brayton}} = 1 - \frac{1}{r_p^{(k-1)/k}} = 1 - \frac{1}{${lx(fr(c.rp, 5))}^{${lx(fmt((k0 - 1) / k0, 4))}}}`; }
      else if (c.eps >= 1) { etaF = 1 - (c.T1 / c.T3) * Math.pow(c.rp, (k0 - 1) / k0); fTex = X`\eta_{\text{regen}} = 1 - \frac{T_1}{T_{\max}}\,r_p^{(k-1)/k} = 1 - \frac{${L('T', c.T1)}}{${L('T', c.T3)}}\,${lx(fr(c.rp, 5))}^{${lx(fmt((k0 - 1) / k0, 4))}}`; }
    }
    if (etaF != null) {
      res.etaF = etaF;
      if (!V) {
        txt('With constant specific heats the efficiency also comes from the formula of the cycle:');
        eq(fTex + X` = ${lpct(etaF)}`);
      } else {
        txt('For comparison, with the cold-air standard assumption ($k = 1.4$) the formula of the cycle would give:');
        eq(fTex + X` = ${lpct(etaF)}`);
        txt(`With variable specific heats the result is ${pct(eta)}: ${eta < etaF ? 'less' : 'more'}, because at high temperature $k$ drops (${fmt(m.k(Tmax), 3)} at ${fmt(Tmax, 0)} K) and the air heats up less in the compression and cools down less in the expansion.`);
      }
    }
    eq(X`\eta_{\text{Carnot}} = 1 - \frac{T_{\min}}{T_{\max}} = 1 - \frac{${L('T', Tmin)}}{${L('T', Tmax)}} = ${lpct(etaC)}`);
    txt('No cycle between those two temperatures can exceed the Carnot efficiency; air cycles fall below it because heat does not enter or leave at constant temperature.');

    if (cerrado) {
      const vmin = est[1].v;
      res.pme = wnet / (e1.v - vmin);
      P('Mean effective pressure');
      txt('It is the constant pressure that, acting during the whole stroke, would give the same net work. It is used to compare engines of different sizes.');
      eq(X`\mathrm{MEP} = \frac{w_{\text{net}}}{v_1 - v_2} = \frac{${L('q', wnet)}}{${L('v', e1.v)} - ${L('v', vmin)}} = ${LV('p', res.pme)}`);
      if (c.Vd > 0) {
        const Vd = c.Vd * 1e-6, V1 = Vd * c.r / (c.r - 1), mc = c.p1 * V1 / (R * c.T1);
        const tiempos = c.tiempos === 2 ? 2 : 4;
        const cps = (c.rpm > 0 ? c.rpm / 60 : 0) / (tiempos / 2);
        res.masa = mc; res.Wciclo = mc * wnet; res.pot = res.Wciclo * cps;
        P('Mass of air and power');
        txt(`Total displacement $V_d = ${lx(fmt(c.Vd, 0))}\\,\\mathrm{cm^3}$. The maximum volume is that of the displacement plus that of the combustion chamber:`);
        eq(X`V_1 = V_d\,\frac{r}{r - 1} = ${lx(fr(Vd, 4))} \cdot \frac{${lx(fr(c.r, 5))}}{${lx(fr(c.r - 1, 5))}} = ${lx(fr(V1, 5))}\,\mathrm{m^3}, \qquad m = \frac{p_1\,V_1}{R\,T_1} = ${lx(fr(mc, 5))}\,\mathrm{kg}`);
        eq(X`W_{\text{cycle}} = m\,w_{\text{net}} = ${lx(fr(mc, 5))} \cdot ${L('q', wnet)} = ${lx(fr(res.Wciclo, 5))}\,\mathrm{kJ}`);
        if (c.rpm > 0) eq(X`\dot W = W_{\text{cycle}}\,\frac{n}{60 \cdot ${tiempos / 2}} = ${lx(fr(res.Wciclo, 5))} \cdot \frac{${lx(fmt(c.rpm, 0))}}{${60 * tiempos / 2}} = ${lx(fr(res.pot, 5))}\,\mathrm{kW}`);
        if (c.rpm > 0) txt(`In a ${tiempos}-stroke engine there is one cycle every ${tiempos === 4 ? 'two revolutions' : 'revolution'} of the crankshaft. This is the power of the theoretical cycle; that of a real engine is considerably lower.`);
      }
    } else {
      const wc = -proc.find((p) => p.flujo === 'comp').w, wt = proc.find((p) => p.flujo === 'turb').w;
      res.wc = wc; res.wt = wt; res.rbw = wc / wt;
      P('Back work ratio');
      txt('Fraction of the turbine work taken by the compressor (back work ratio). In gas turbines it is large, often 40 to 60%.');
      eq(X`r_{bw} = \frac{w_c}{w_t} = \frac{${L('q', wc)}}{${L('q', wt)}} = ${lpct(res.rbw)}`);
      if (c.mdot > 0) {
        res.Wn = c.mdot * wnet; res.Qin = c.mdot * qin;
        P('Powers');
        eq(X`\dot W_{\text{net}} = \dot m\,w_{\text{net}} = ${lx(fr(c.mdot, 5))} \cdot ${L('q', wnet)} = ${lx(fr(res.Wn, 5))}\,\mathrm{kW}, \qquad \dot Q_{\text{in}} = \dot m\,q_{\text{in}} = ${lx(fr(res.Qin, 5))}\,\mathrm{kW}`);
      }
      if (est.ideales && est.ideales.length) avisos.push('The real compressor and turbine processes are drawn dashed: only their ends are known. The hollow points are the ideal isentropic states.');
    }
    let grave = '';
    if (wnet <= 0) {
      grave = cerrado ? 'The net work is negative: check the data.' : 'The net work is negative: the compressor consumes more work than the turbine delivers, so this gas turbine cannot work as an engine. Raise the efficiencies or the turbine inlet temperature, or reduce rp.';
      P('Careful');
      txt(grave);
    }
    const ideales = est.ideales || [];
    delete est.ideales;
    if (Math.abs(wnet - (qin - qout)) > 1e-6 * Math.max(1, qin)) avisos.push('Warning: the balance does not close; check the data.');
    return { m, est, ideales, proc, res, pasos, avisos, cerrado, V, grave };
  }

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath}', '\\begin{document}', ''];
    for (const s of sol.pasos) {
      out.push('\\section*{' + s.t.replace('→', '$\\to$') + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.replace(/<[^>]+>/g, '').split('$').map((t, i) => (i % 2 ? t : t.replace(/(^|[^\\])%/g, '$1\\%').replace(/→/g, '$\\to$'))).join('$') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Ciclos = { resolver, trayectoria, latex, fmt, fsig, NOMBRES };
})(typeof window !== 'undefined' ? window : globalThis);
