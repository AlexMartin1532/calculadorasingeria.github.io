// Generado desde /ciclo-rankine/rankine.js con herramientas/idiomas: no editar a mano
// Ciclo Rankine: simple, con recalentamiento y con regeneración (hasta tres calentadores).
// Sin DOM: resuelve estados, fracciones de extracción, balances y la resolución paso a paso en LaTeX.
// Unidades internas: p en MPa, T en K, h en kJ/kg. Propiedades del agua: IAPWS-IF97 (if97.js).
(function (g) {
  const W = g.IF97 || require('../tablas-vapor-agua/if97.js');
  const X = String.raw, C0 = 273.15;
  const KP = { kPa: 1000, bar: 10, MPa: 1 }; // unidades por MPa
  const TIPOS = { ab: 'open', cv: 'closed, cascaded drain', cb: 'closed, pumped drain' };
  const NOMBRES = { simple: 'Simple Rankine', recal: 'Rankine with reheat', regen: 'Regenerative Rankine', ambos: 'Rankine with reheat and regeneration' };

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
    return fmt(x, Math.min(9, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
  }
  const corto = (x, n = 5) => fsig(x, n).replace(/([.,]\d*?)0+$/, '$1').replace(/[.,]$/, '');
  const lx = (s) => s.replace(/,/g, '{,}');
  const H = (x) => lx(fmt(x, 2)), S = (x) => lx(fmt(x, 4)), Vv = (x) => lx(fsig(x, 5)), Fr = (x) => lx(fmt(x, 4));
  const kJ = X`\,\mathrm{kJ/kg}`, kJK = X`\,\mathrm{kJ/(kg\,K)}`, m3 = X`\,\mathrm{m^3/kg}`;
  const pct = (x) => lx(fmt(100 * x, 2)) + X`\,\%`;
  const igual = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(a, b);

  // ---------- estados ----------
  function satL(p) { const s = W.satP(p); return { ...s.L, T: s.T, p, x: 0 }; }
  function satV(p) { const s = W.satP(p); return { ...s.V, T: s.T, p, x: 1 }; }
  const ph = (p, h) => W.pY(p, 'h', h);

  // Comprueba los datos y devuelve un mensaje de error o ''
  function revisar(c) {
    const pmin = W.psat(C0 + 1), fp = (p) => corto(p * KP[c.up], 4) + ' ' + c.up;
    const ft = (T) => fmt(c.tu === 'C' ? T - C0 : T, 1) + (c.tu === 'C' ? ' °C' : ' K');
    const temp = (T, p, nom) => {
      if (!isFinite(T)) return `Enter the ${nom} temperature.`;
      if (T > W.Tmax + 1e-6) return `The ${nom} temperature cannot exceed 800 °C, the limit of the tables.`;
      if (p < W.pc && T <= W.Tsat(p) + 1e-6) return `The ${nom} temperature must be higher than the saturation temperature at ${fp(p)}, which is ${ft(W.Tsat(p))}. Otherwise the steam is not superheated.`;
      if (p >= W.pc && T <= W.Tc) return `At ${fp(p)} (supercritical pressure) the ${nom} temperature must exceed the critical one, ${ft(W.Tc)}.`;
      return '';
    };
    if (!(c.pcond > 0)) return c.condT ? 'Enter a condenser temperature between 1 °C and the critical one (374 °C).' : 'Enter the condenser pressure.';
    if (!(c.pcal > 0)) return 'Enter the boiler pressure.';
    if (c.pcond < pmin) return 'The condenser pressure is too low: the water would freeze.';
    if (c.pcond >= W.pc) return 'The condenser pressure must be lower than the critical pressure (22.06 MPa).';
    if (c.pcal > W.pmax) return 'The boiler pressure cannot exceed 100 MPa.';
    if (c.pcal <= c.pcond) return 'The boiler pressure must be higher than the condenser pressure.';
    if (c.sat && c.pcal >= W.pc) return 'Above the critical pressure there is no saturated vapor: give the turbine inlet temperature.';
    if (!c.sat) { const e = temp(c.Tcal, c.pcal, 'turbine inlet'); if (e) return e; }
    if (!(c.etat > 0 && c.etat <= 1) || !(c.etab > 0 && c.etab <= 1)) return 'The turbine and pump efficiencies must be between 0 and 100%.';
    if (c.recal) {
      if (!(c.recal.p > c.pcond && c.recal.p < c.pcal)) return 'The reheat pressure must be between that of the condenser and that of the boiler.';
      const e = temp(c.recal.T, c.recal.p, 'reheat'); if (e) return e;
    }
    const v = [];
    for (const k of c.cal || []) {
      if (!(k.p > c.pcond && k.p < c.pcal)) return 'Each extraction pressure must be between that of the condenser and that of the boiler.';
      if (k.p >= W.pc) return 'The extraction pressure must be lower than the critical pressure (22.06 MPa).';
      if (v.some((q) => igual(q, k.p))) return 'There are two heaters with the same extraction pressure: use different pressures.';
      if (k.tipo !== 'ab' && !(k.dtt >= 0 && k.dtt < 60)) return 'The terminal difference of a closed heater must be between 0 and 60 °C.';
      v.push(k.p);
    }
    return '';
  }

  // ---------- resolución ----------
  function resolver(c) {
    const err = revisar(c);
    if (err) return { err };
    const pasos = [], est = [], ideales = [], avisos = [], proc = [];
    let sec;
    const P = (t) => { sec = { t, b: [] }; pasos.push(sec); };
    const txt = (s) => sec.b.push({ p: s }), eq = (s) => sec.b.push({ eq: s });
    const up = c.up, celsius = c.tu === 'C';
    const pu = (p) => corto(p * KP[up]), LP = (p) => lx(pu(p)) + X`\,\mathrm{${up}}`, kPa = (p) => lx(corto(p * 1000, 6));
    const Tn = (T) => lx(fmt(celsius ? T - C0 : T, 2)), TU = celsius ? X`\,{}^\circ\mathrm{C}` : X`\,\mathrm{K}`, LT = (T) => Tn(T) + TU;
    const nuevo = (o, desc) => { const e = { ...o, n: String(est.length + 1), desc }; est.push(e); return e; };
    const cal = (c.cal || []).slice().sort((a, b) => a.p - b.p).map((k) => ({ ...k })); // de menor a mayor presión
    const N = cal.length;

    P('Data and assumptions');
    txt(`${NOMBRES[c.recal ? (N ? 'ambos' : 'recal') : (N ? 'regen' : 'simple')]} at steady flow. Kinetic and potential energy and pressure losses are neglected: the boiler, the condenser and the heaters work at constant pressure. Water leaves the condenser as saturated liquid.`);
    eq(X`p_{\text{boiler}} = ${LP(c.pcal)}, \qquad p_{\text{condenser}} = ${LP(c.pcond)}, \qquad \eta_t = ${lx(corto(100 * c.etat))}\,\%, \qquad \eta_b = ${lx(corto(100 * c.etab))}\,\%`);
    if (c.condT) txt(`The condenser pressure is the saturation pressure at $${LT(W.Tsat(c.pcond))}$.`);
    if (N) txt('The calculations are per kilogram of steam leaving the boiler. In each extraction a fraction $y$ of that kilogram is taken out, which is found at the end with the energy balance of its heater.');

    // ----- línea de agua: del condensador a la caldera -----
    const bombas = [];
    const datosSat = (p, e, campos) => {
      txt(`From the saturated water table, saturated liquid ($x = 0$) at $${LP(p)}$ ($T_{\\text{sat}} = ${LT(e.T)}$):`);
      eq(campos.map((k) => ({ h: X`h_{${e.n}} = h_f = ${H(e.h)}${kJ}`, v: X`v_{${e.n}} = v_f = ${Vv(e.v)}${m3}`, s: X`s_{${e.n}} = s_f = ${S(e.s)}${kJK}` })[k]).join(X`, \qquad `));
    };
    const bombear = (a, p2, desc, nom) => {
      const ws = a.v * (p2 - a.p) * 1000, w = ws / c.etab, b = nuevo(ph(p2, a.h + w), desc);
      const B = { nom, a, b, w }; bombas.push(B);
      txt(`${nom}: the liquid barely changes volume, so the work is $v\\,\\Delta p$${c.etab < 1 ? ', divided by the pump efficiency' : ''} (with $p$ in kPa the result is in kJ/kg):`);
      const dif = X`(${kPa(p2)} - ${kPa(a.p)})`;
      eq(c.etab < 1 ? X`w_{b,${a.n}} = \frac{v_{${a.n}}\,(p_{${b.n}} - p_{${a.n}})}{\eta_b} = \frac{${Vv(a.v)} \cdot ${dif}}{${lx(corto(c.etab, 4))}} = ${H(w)}${kJ}` : X`w_{b,${a.n}} = v_{${a.n}}\,(p_{${b.n}} - p_{${a.n}}) = ${Vv(a.v)} \cdot ${dif} = ${H(w)}${kJ}`);
      eq(X`h_{${b.n}} = h_{${a.n}} + w_{b,${a.n}} = ${H(a.h)} + ${H(w)} = ${H(b.h)}${kJ}`);
      return b;
    };
    const siguiente = (i) => { const k = cal.slice(i).find((q) => q.tipo === 'ab'); return k ? k.p : c.pcal; };
    const varias = cal.some((k) => k.tipo !== 'cv');
    let nb = 0;
    const nomBomba = () => (varias ? `Pump ${++nb}` : 'Pump');
    P('Condenser outlet and pump');
    const e1 = nuevo(satL(c.pcond), 'Condenser outlet');
    datosSat(c.pcond, e1, ['h', 'v']);
    let cur = bombear(e1, siguiente(0), 'Pump outlet', nomBomba());
    const drenajes = [];
    for (let i = 0; i < N; i++) {
      const k = cal[i], ptr = siguiente(i + (k.tipo === 'ab' ? 1 : 0));
      k.nom = N > 1 ? `Heater ${i + 1}` : 'Heater';
      k.i = i;
      k.ent = cur;
      P(`${k.nom}: ${TIPOS[k.tipo]}, a ${pu(k.p)} ${up}`);
      if (k.tipo === 'ab') {
        k.sal = nuevo(satL(k.p), `Outlet of ${k.nom.toLowerCase()}`);
        if (k.ent.T >= k.sal.T) return { err: `The water already reaches ${k.nom.toLowerCase()} hotter than its saturation temperature: raise its extraction pressure.` };
        txt('In an open heater the extracted steam mixes with the water, and the mixture leaves as saturated liquid at the extraction pressure.');
        datosSat(k.p, k.sal, ['h', 'v']);
        cur = bombear(k.sal, ptr, 'Pump outlet', nomBomba());
      } else {
        const Ts = W.Tsat(k.p), To = Ts - k.dtt;
        if (To <= k.ent.T + 0.01) return { err: `The water already reaches ${fmt(celsius ? k.ent.T - C0 : k.ent.T, 1)} ${celsius ? '°C' : 'K'}, so ${k.nom.toLowerCase()} cannot heat it: raise its extraction pressure or reduce the terminal difference.` };
        k.agua = nuevo({ ...W.pt(To, ptr), p: ptr }, `Water at the outlet of ${k.nom.toLowerCase()}`);
        txt(`In a closed heater the streams do not mix. The water stays at $${LP(ptr)}$ and leaves at the saturation temperature of the extracted steam, $T_{\\text{sat}} = ${LT(Ts)}$${k.dtt > 0 ? `, minus the terminal difference of $${lx(corto(k.dtt))}\\,{}^\\circ\\mathrm{C}$` : ''}:`);
        eq(X`T_{${k.agua.n}} = ${LT(To)}, \quad p_{${k.agua.n}} = ${LP(ptr)} \;\Rightarrow\; h_{${k.agua.n}} = ${H(k.agua.h)}${kJ}`);
        const hf = W.satT(To).L.h;
        txt(`It is compressed liquid. If your table does not include it, the usual approximation is $h \\approx h_f(T) = ${H(hf)}${kJ}$, very similar.`);
        k.sal = k.agua;
        if (k.tipo === 'cb') { k.mez = k.sal = nuevo({ T: To, p: ptr, h: k.agua.h, s: k.agua.s, v: k.agua.v }, 'Mixing of the water with the pumped drain'); }
        cur = k.sal;
        drenajes.push(k);
      }
    }
    const eCal = cur; // entrada a la caldera

    // ----- turbina -----
    const HF = (e) => (e.x > 0 && e.x < 1 ? 'wet steam' : e.x === 1 ? 'saturated steam' : 'superheated steam');
    const filasT = (p, T) => {
      const Tm = p < W.pc ? W.Tsat(p) : C0 + 400;
      let a = C0 + Math.floor((T - C0) / 50 + 1e-9) * 50;
      if (a <= Tm + 1e-6) { if (p >= W.pc) return null; a = Tm; }
      const b = Math.min(W.Tmax, C0 + (Math.floor((T - C0) / 50 + 1e-9) + 1) * 50);
      if (b <= Tm || b <= a) return null;
      const f = (t) => (p < W.pc && Math.abs(t - Tm) < 1e-6 ? satV(p) : W.pt(t, p));
      return [f(a), f(b)];
    };
    const tab = (filas) => X`\begin{array}{r|rr} T\,(${celsius ? X`{}^\circ\mathrm{C}` : X`\mathrm{K}`}) & h & s\\\hline ` + filas.map((f) => (f.neg ? X`\mathbf{${Tn(f.T)}} & \mathbf{${H(f.h)}} & \mathbf{${S(f.s)}}` : X`${Tn(f.T)} & ${H(f.h)} & ${S(f.s)}`)).join(X`\\ `) + X`\end{array}`;
    const vivo = (e) => { // vapor sobrecalentado con p y T conocidas
      txt(`From the superheated steam table at $${LP(e.p)}$ and $${LT(e.T)}$:`);
      const f = filasT(e.p, e.T);
      if (f && Math.abs(f[0].T - e.T) > 0.01 && Math.abs(f[1].T - e.T) > 0.01) {
        const r = (e.T - f[0].T) / (f[1].T - f[0].T);
        eq(tab([f[0], { T: e.T, h: f[0].h + r * (f[1].h - f[0].h), s: f[0].s + r * (f[1].s - f[0].s), neg: 1 }, f[1]]));
        txt('The row in bold has been interpolated. The calculator continues with the exact values:');
      }
      eq(X`h_{${e.n}} = ${H(e.h)}${kJ}, \qquad s_{${e.n}} = ${S(e.s)}${kJK}`);
    };
    // expansión desde «a» hasta p, con el rendimiento de la turbina
    const expandir = (a, p, desc) => {
      const id = { ...W.pY(p, 's', a.s) }, real = c.etat < 1;
      const h = a.h - c.etat * (a.h - id.h), e = nuevo(real ? ph(p, h) : id, desc);
      const n = real ? e.n + 's' : e.n;
      if (real) { id.n = n; id.desc = 'Isentropic expansion'; ideales.push(id); e.ideal = id; }
      const st = W.satP(p);
      txt(`$${a.n} \\to ${e.n}$, down to $${LP(p)}$. ${real ? 'First, the ideal expansion' : 'Isentropic expansion'}: $s_{${n}} = s_{${a.n}} = ${S(a.s)}${kJK}$.`);
      const tex = (x) => X`x_{${x.n || n}}`;
      if (id.x > 0 && id.x < 1) {
        const L = st.L, V = st.V;
        txt(`At that pressure $s_f = ${S(L.s)}$ and $s_g = ${S(V.s)}$. The entropy lies between the two, so it is wet steam:`);
        eq(X`x_{${n}} = \frac{s_{${n}} - s_f}{s_g - s_f} = \frac{${S(a.s)} - ${S(L.s)}}{${S(V.s)} - ${S(L.s)}} = ${Fr(id.x)}`);
        eq(X`h_{${n}} = h_f + x_{${n}}\,h_{fg} = ${H(L.h)} + ${Fr(id.x)} \cdot ${H(V.h - L.h)} = ${H(id.h)}${kJ}`);
      } else {
        txt(st ? `At that pressure $s_g = ${S(st.V.s)}$, lower than $s_{${n}}$, so it is still superheated steam. Look up the entropy in the table:` : 'At that supercritical pressure, look up the entropy in the table:');
        const f = filasT(p, id.T);
        if (f) {
          const r = (a.s - f[0].s) / (f[1].s - f[0].s), hi = f[0].h + r * (f[1].h - f[0].h);
          eq(tab([f[0], { T: f[0].T + r * (f[1].T - f[0].T), h: hi, s: a.s, neg: 1 }, f[1]]));
          eq(X`h_{${n}} = ${H(f[0].h)} + \frac{${S(a.s)} - ${S(f[0].s)}}{${S(f[1].s)} - ${S(f[0].s)}} \cdot (${H(f[1].h)} - ${H(f[0].h)}) = ${H(hi)}${kJ}`);
          txt(`Exact value, used from here on: $h_{${n}} = ${H(id.h)}${kJ}$ and $T_{${n}} = ${LT(id.T)}$.`);
        } else eq(X`T_{${n}} = ${LT(id.T)}, \qquad h_{${n}} = ${H(id.h)}${kJ}`);
      }
      if (real) {
        txt('With the isentropic efficiency of the turbine:');
        eq(X`h_{${e.n}} = h_{${a.n}} - \eta_t\,(h_{${a.n}} - h_{${n}}) = ${H(a.h)} - ${lx(corto(c.etat, 4))} \cdot (${H(a.h)} - ${H(id.h)}) = ${H(e.h)}${kJ}`);
        if (e.x > 0 && e.x < 1) eq(X`x_{${e.n}} = \frac{h_{${e.n}} - h_f}{h_{fg}} = \frac{${H(e.h)} - ${H(st.L.h)}}{${H(st.V.h - st.L.h)}} = ${Fr(e.x)}, \qquad s_{${e.n}} = ${S(e.s)}${kJK}`);
        else eq(X`T_{${e.n}} = ${LT(e.T)}, \qquad s_{${e.n}} = ${S(e.s)}${kJK}`);
      }
      return e;
    };
    P(c.recal ? 'High-pressure turbine' : 'Turbine');
    const eT = nuevo(c.sat ? satV(c.pcal) : { ...W.pt(c.Tcal, c.pcal), p: c.pcal }, 'Turbine inlet');
    if (c.sat) { txt(`Saturated vapor ($x = 1$) at $${LP(c.pcal)}$ ($T_{\\text{sat}} = ${LT(eT.T)}$):`); eq(X`h_{${eT.n}} = h_g = ${H(eT.h)}${kJ}, \qquad s_{${eT.n}} = s_g = ${S(eT.s)}${kJK}`); }
    else vivo(eT);
    const etapas = [];
    const desc = cal.slice().reverse(); // de mayor a menor presión
    // según el convenio, el rendimiento se aplica desde la entrada de la turbina o tramo a tramo
    const desde = (et) => (c.porTramos && et.ptos.length ? et.ptos[et.ptos.length - 1] : et.ent);
    const extraer = (k, et) => { k.ext = expandir(desde(et), k.p, `Extraction to ${k.nom.toLowerCase()}`); et.ptos.push(k.ext); };
    let e1t = { ent: eT, ptos: [] }; etapas.push(e1t);
    let rIn = null, rOut = null;
    if (c.recal) {
      for (const k of desc) if (k.p > c.recal.p && !igual(k.p, c.recal.p)) extraer(k, e1t);
      rIn = expandir(desde(e1t), c.recal.p, 'High-pressure turbine outlet'); e1t.ptos.push(rIn);
      const m = desc.find((k) => igual(k.p, c.recal.p));
      if (m) { m.ext = rIn; txt(`The extraction to ${m.nom.toLowerCase()} is taken at this same point, before reheating.`); }
      P('Reheat and low-pressure turbine');
      rOut = nuevo({ ...W.pt(c.recal.T, c.recal.p), p: c.recal.p }, 'Reheater outlet');
      txt(`The steam returns to the boiler and is reheated at constant pressure, $p_{${rOut.n}} = p_{${rIn.n}} = ${LP(c.recal.p)}$.`);
      vivo(rOut);
      e1t = { ent: rOut, ptos: [] }; etapas.push(e1t);
    }
    for (const k of desc) if (!k.ext) extraer(k, e1t);
    const eC = expandir(desde(e1t), c.pcond, 'Condenser inlet'); e1t.ptos.push(eC);
    if (c.etat < 1 && N) txt(c.porTramos ? 'The isentropic efficiency is applied to each section: from the inlet to the extraction, from one extraction to the next and from the last one to the condenser.' : 'The isentropic efficiency is always applied from the inlet of each turbine, also for the extractions.');

    // ----- drenajes de los calentadores cerrados -----
    if (drenajes.length) {
      P(drenajes.length > 1 ? 'Drains of the closed heaters' : 'Drain of the closed heater');
      for (const k of drenajes.slice().reverse()) {
        k.dren = nuevo(satL(k.p), `Drain of ${k.nom.toLowerCase()}`); k.dren.esDren = true;
        txt(`${k.nom}: the extracted steam condenses and leaves as saturated liquid at $${LP(k.p)}$.`);
        eq(X`h_{${k.dren.n}} = h_f = ${H(k.dren.h)}${kJ}` + (k.tipo === 'cb' ? X`, \qquad v_{${k.dren.n}} = v_f = ${Vv(k.dren.v)}${m3}` : ''));
        if (k.tipo === 'cv') {
          const baja = k.i > 0 ? cal[k.i - 1] : null, pb = baja ? baja.p : c.pcond;
          k.destino = baja;
          k.valv = nuevo(ph(pb, k.dren.h), 'Valve outlet');
          txt(`It passes through a valve to ${baja ? '' + baja.nom.toLowerCase() : 'the condenser'}, at $${LP(pb)}$. In a valve the enthalpy does not change:`);
          eq(X`h_{${k.valv.n}} = h_{${k.dren.n}} = ${H(k.valv.h)}${kJ}`);
        } else { k.bom = bombear(k.dren, k.agua.p, 'Pumped drain', nomBomba()); }
      }
    }

    // ----- fracciones de extracción -----
    let yD = 0, vD = null; // drenaje que acaba en el condensador
    let Fcond = 1;
    for (let it = 0; it < 80 && N; it++) {
      let F = 1, D = 0, hD = 0, cambio = 0;
      vD = null;
      for (const k of desc) {
        const he = k.ext.h, hi = k.ent.h;
        k.F = F; k.D = D; k.hD = hD;
        if (k.tipo === 'ab') { k.y = (F * (k.sal.h - hi) - D * (hD - hi)) / (he - hi); F -= k.y + D; D = 0; }
        else if (k.tipo === 'cv') { k.y = (F * (k.agua.h - hi) - D * (hD - k.dren.h)) / (he - k.dren.h); D += k.y; hD = k.dren.h; vD = k; }
        else {
          const dh = k.agua.h - hi;
          k.y = ((F - D) * dh - D * (hD - k.dren.h)) / (he - k.dren.h + dh);
          const hm = ((F - k.y - D) * k.agua.h + (k.y + D) * k.bom.h) / F;
          cambio = Math.max(cambio, Math.abs(hm - k.mez.h)); k.mez.h = hm;
          F -= k.y + D; D = 0;
        }
        k.Fi = F; k.Do = D;
      }
      yD = D; Fcond = F;
      if (cambio < 1e-10) break;
    }
    if (!yD) vD = null;
    for (const k of cal) if (k.mez) Object.assign(k.mez, ph(k.mez.p, k.mez.h));
    if (cal.some((k) => !(k.y > 1e-9)) || Fcond - yD <= 0.02) return { err: 'With these extraction pressures the heater balances have no meaningful solution. Try spacing them further apart.' };
    const Y = (k) => `y_{${k.ext.n}}`;
    if (N) {
      P(N > 1 ? 'Heater balances: extraction fractions' : 'Heater balance: extraction fraction');
      txt(`The heaters are adiabatic: the energy entering with the streams equals the energy leaving.${N > 1 ? ' Start with the highest-pressure one, because the water leaving it is what goes to the boiler (1 kg).' : ''}`);
      let quita = [], cae = [];
      const FS = () => (quita.length ? '(1 - ' + quita.join(' - ') + ')' : '1'), DS = () => (cae.length > 1 ? '(' + cae.join(' + ') + ')' : cae[0]);
      const por = (f, r) => (f === '1' ? r : f + X`\,` + r), porN = (f, r) => (Math.abs(f - 1) < 1e-12 ? r : Fr(f) + X` \cdot ` + r);
      const circular = cal.some((k) => k.tipo === 'cv' && k.i > 0 && cal[k.i - 1].tipo === 'cb');
      // con el agua mezclada de un calentador inferior, h de entrada depende de su fracción
      for (const k of desc) {
        const y = Y(k), h = (e) => `h_{${e.n}}`, i = k.ent, hayD = k.D > 0, F = FS(), d = hayD ? DS() : '', vs = hayD ? cal[k.i + 1].valv : null;
        txt(`<b>${k.nom}</b> (${TIPOS[k.tipo]}).${hayD ? ` The drain falling from ${cal[k.i + 1].nom.toLowerCase()}, state ${vs.n}, also enters.` : ''}${i === (k.i > 0 && cal[k.i - 1].mez) ? ` The water enters with the enthalpy of the mixture, $h_{${i.n}} = ${H(i.h)}${kJ}$, which is justified in ${cal[k.i - 1].nom.toLowerCase()}${circular ? ': the two balances are solved together' : ''}.` : ''}`);
        if (k.tipo === 'ab') {
          const o = k.sal, resto = `(${[F === '1' ? '1' : F.slice(1, -1), y].concat(cae).join(' - ')})`;
          eq(X`${y}\,${h(k.ext)}${hayD ? ` + ${d}\\,${h(vs)}` : ''} + ${resto}\,${h(i)} = ${por(F, h(o))}`);
          eq(X`${y} = \frac{${por(F, `(${h(o)} - ${h(i)})`)}${hayD ? ` - ${d}\\,(${h(vs)} - ${h(i)})` : ''}}{${h(k.ext)} - ${h(i)}} = \frac{${porN(k.F, `(${H(o.h)} - ${H(i.h)})`)}${hayD ? X` - ${Fr(k.D)} \cdot (${H(vs.h)} - ${H(i.h)})` : ''}}{${H(k.ext.h)} - ${H(i.h)}} = ${Fr(k.y)}`);
          quita = quita.concat([y], cae); cae = [];
        } else if (k.tipo === 'cv') {
          const o = k.agua;
          eq(X`${y}\,(${h(k.ext)} - ${h(k.dren)})${hayD ? ` + ${d}\\,(${h(vs)} - ${h(k.dren)})` : ''} = ${por(F, `(${h(o)} - ${h(i)})`)}`);
          eq(X`${y} = \frac{${porN(k.F, `(${H(o.h)} - ${H(i.h)})`)}${hayD ? X` - ${Fr(k.D)} \cdot (${H(vs.h)} - ${H(k.dren.h)})` : ''}}{${H(k.ext.h)} - ${H(k.dren.h)}} = ${Fr(k.y)}`);
          cae = cae.concat([y]);
        } else {
          const o = k.agua, resto = `(${[F === '1' ? '1' : F.slice(1, -1), y].concat(cae).join(' - ')})`, dh = o.h - i.h;
          eq(X`${y}\,(${h(k.ext)} - ${h(k.dren)})${hayD ? ` + ${d}\\,(${h(vs)} - ${h(k.dren)})` : ''} = ${resto}\,(${h(o)} - ${h(i)})`);
          eq(X`${y} = \frac{${porN(k.F - k.D, `(${H(o.h)} - ${H(i.h)})`)}${hayD ? X` - ${Fr(k.D)} \cdot (${H(vs.h)} - ${H(k.dren.h)})` : ''}}{(${H(k.ext.h)} - ${H(k.dren.h)}) + (${H(o.h)} - ${H(i.h)})} = ${Fr(k.y)}`);
          txt(`The pumped drain (${k.bom.n}) mixes with the water (${o.n}):`);
          const a = k.Fi / k.F, b = 1 - a;
          eq(X`h_{${k.mez.n}} = ${k.F < 1 ? X`\frac{${Fr(k.Fi)}\,h_{${o.n}} + ${Fr(k.F - k.Fi)}\,h_{${k.bom.n}}}{${Fr(k.F)}}` : X`${resto}\,h_{${o.n}} + ${hayD ? `(${[y].concat(cae).join(' + ')})` : y}\,h_{${k.bom.n}}`} = ${Fr(a)} \cdot ${H(o.h)} + ${Fr(b)} \cdot ${H(k.bom.h)} = ${H(k.mez.h)}${kJ}`);
          quita = quita.concat([y], cae); cae = [];
        }
      }
    }

    // ----- caudales por kg de vapor de la caldera -----
    for (const B of bombas) B.m = 1;
    const mAgua = (e) => { // caudal de la línea de agua en cada estado
      let F = Fcond; for (const k of cal) { if (e === k.ent) return F; if (e === k.agua) return k.Fi; F = k.F; if (e === k.sal) return F; } return F;
    };
    e1.m = Fcond;
    for (const e of est) { if (e === eT) break; if (e !== e1) e.m = mAgua(e); }
    let f = 1;
    const tramos = [];
    for (const et of etapas) {
      let ant = et.ent; ant.m = f;
      for (const q of et.ptos) {
        tramos.push({ a: ant, b: q, m: f });
        const k = cal.find((z) => z.ext === q);
        q.m = k && q !== rIn ? k.y : f;
        if (k) f -= k.y;
        ant = q;
      }
    }
    for (const k of drenajes) { const m = k.D + k.y; k.dren.m = m; if (k.valv) k.valv.m = m; if (k.bom) k.bom.m = m; }
    for (const B of bombas) B.m = B.a.m;
    const mR = rOut ? rOut.m : 0, mC = eC.m;

    // ----- balance -----
    const wt = tramos.reduce((a, t) => a + t.m * (t.a.h - t.b.h), 0), wb = bombas.reduce((a, b) => a + b.m * b.w, 0);
    const q1 = eT.h - eCal.h, qr = rOut ? mR * (rOut.h - rIn.h) : 0, qin = q1 + qr;
    const qout = mC * (eC.h - e1.h) + (vD ? yD * (vD.valv.h - e1.h) : 0), wnet = wt - wb;
    const hh = (e) => `h_{${e.n}}`;
    // coeficiente simbólico de cada tramo
    const sum = (arr) => arr.join(' + ');
    P('Turbine and pump work');
    if (N) txt('Each section of the turbine is multiplied by the steam fraction that passes through it.');
    let quedan = [];
    const coef = () => (quedan.length ? `(1 - ${quedan.join(' - ')})\\,` : '');
    const sym = [], nu = [];
    tramos.forEach((t) => {
      sym.push(X`${coef()}(${hh(t.a)} - ${hh(t.b)})`);
      nu.push(X`${quedan.length ? Fr(t.m) + X` \cdot ` : ''}(${H(t.a.h)} - ${H(t.b.h)})`);
      const k = cal.find((z) => z.ext === t.b); if (k) quedan.push(Y(k));
    });
    eq(X`w_t = ${sum(sym)}`);
    eq(X`w_t = ${sum(nu)} = ${H(wt)}${kJ}`);
    if (bombas.length > 1 || bombas[0].m < 1) {
      eq(X`w_b = ${sum(bombas.map((b) => X`${Math.abs(b.m - 1) < 1e-12 ? '' : Fr(b.m) + X`\cdot `}w_{b,${b.a.n}}`))} = ${sum(bombas.map((b) => (Math.abs(b.m - 1) < 1e-12 ? '' : Fr(b.m) + X` \cdot `) + H(b.w)))} = ${H(wb)}${kJ}`);
    } else eq(X`w_b = w_{b,1} = ${H(wb)}${kJ}`);
    eq(X`w_{\text{net}} = w_t - w_b = ${H(wt)} - ${H(wb)} = ${H(wnet)}${kJ}`);
    P('Heat supplied and heat rejected');
    const cR = coef.call(null); // solo para símbolos del condensador
    const yR = cal.filter((k) => rIn && (k.p > c.recal.p || k.ext === rIn)).sort((a, b) => b.p - a.p).map(Y);
    eq(X`q_{\text{in}} = (${hh(eT)} - ${hh(eCal)})${rOut ? X` + ${yR.length ? `(1 - ${yR.join(' - ')})\\,` : ''}(${hh(rOut)} - ${hh(rIn)})` : ''} = (${H(eT.h)} - ${H(eCal.h)})${rOut ? X` + ${yR.length ? Fr(mR) + X` \cdot ` : ''}(${H(rOut.h)} - ${H(rIn.h)})` : ''} = ${H(qin)}${kJ}`);
    eq(X`q_{\text{out}} = ${cR}(${hh(eC)} - ${hh(e1)})${vD ? X` + ${Fr(yD)}\,(${hh(vD.valv)} - ${hh(e1)})` : ''} = ${N ? Fr(mC) + X` \cdot ` : ''}(${H(eC.h)} - ${H(e1.h)})${vD ? X` + ${Fr(yD)} \cdot (${H(vD.valv.h)} - ${H(e1.h)})` : ''} = ${H(qout)}${kJ}`);
    if (vD) txt('The turbine steam and the heater drains both reach the condenser, and both reject heat.');
    txt(`Check with the first law: $q_{\\text{in}} - q_{\\text{out}} = ${H(qin)} - ${H(qout)} = ${H(qin - qout)}${kJ}$, equal to $w_{\\text{net}}$.`);
    const res = { eta: wnet / qin, wt, wb, wnet, qin, qout, q1, qr, rbw: wb / wt, x: eC.x, xe: 3600 / wnet };
    const Tmax = Math.max(eT.T, rOut ? rOut.T : 0);
    res.Tmax = Tmax; res.etaC = 1 - e1.T / Tmax;
    let grave = '';
    if (wnet <= 0) grave = 'The net work is negative: the pumps consume more than the turbine delivers. Check the data.';
    P('Efficiency');
    eq(X`\eta = \frac{w_{\text{net}}}{q_{\text{in}}} = \frac{${H(wnet)}}{${H(qin)}} = ${pct(res.eta)}`);
    eq(X`r_{bw} = \frac{w_b}{w_t} = \frac{${H(wb)}}{${H(wt)}} = ${pct(res.rbw)}` + (wnet > 0 ? X`, \qquad \text{specific steam consumption} = \frac{3600}{w_{\text{net}}} = ${lx(fmt(res.xe, 3))}\,\mathrm{kg/(kW\,h)}` : ''));
    txt(`A Carnot cycle between the maximum temperature ($${LT(Tmax)}$) and that of the condenser ($${LT(e1.T)}$) would have $\\eta = ${pct(res.etaC)}$ (with temperatures in kelvins).`);
    if (wnet > 0 && (c.mdot > 0 || c.Wn > 0)) {
      P('Flow rate and powers');
      if (c.Wn > 0) { res.mdot = c.Wn / wnet; eq(X`\dot m = \frac{\dot W_{\text{net}}}{w_{\text{net}}} = \frac{${lx(corto(c.Wn, 6))}\,\mathrm{kW}}{${H(wnet)}${kJ}} = ${lx(fsig(res.mdot, 5))}\,\mathrm{kg/s}`); }
      else { res.mdot = c.mdot; eq(X`\dot W_{\text{net}} = \dot m\,w_{\text{net}} = ${lx(corto(c.mdot))} \cdot ${H(wnet)} = ${lx(fsig(c.mdot * wnet, 5))}\,\mathrm{kW}`); }
      res.Wn = res.mdot * wnet; res.Qin = res.mdot * qin; res.Qout = res.mdot * qout;
      eq(X`\dot Q_{\text{in}} = \dot m\,q_{\text{in}} = ${lx(fsig(res.Qin, 5))}\,\mathrm{kW}, \qquad \dot Q_{\text{out}} = \dot m\,q_{\text{out}} = ${lx(fsig(res.Qout, 5))}\,\mathrm{kW}`);
      if (c.dTw > 0) {
        res.mw = res.Qout / (4.18 * c.dTw);
        txt(`The condenser cooling water heats up by $${lx(corto(c.dTw))}\\,{}^\\circ\\mathrm{C}$, with $c = 4.18${kJK}$:`);
        eq(X`\dot m_{\text{cw}} = \frac{\dot Q_{\text{out}}}{c\,\Delta T} = \frac{${lx(fsig(res.Qout, 5))}}{4.18 \cdot ${lx(corto(c.dTw))}} = ${lx(fsig(res.mw, 5))}\,\mathrm{kg/s}`);
      }
    }

    // ----- procesos (para la tabla y los diagramas) -----
    const pr = (nom, a, b, m, q, w, col, linea) => proc.push({ nom, a, b, m, q, w, col, linea });
    for (const B of bombas) pr(B.nom, B.a, B.b, B.m, 0, -B.m * B.w, 'ink', 'recta');
    pr('Boiler', eCal, eT, 1, q1, 0, 'red', 'p');
    for (const t of tramos) pr(c.recal ? (etapas[0].ptos.includes(t.b) ? 'High-pressure turbine' : 'Low-pressure turbine') : 'Turbine', t.a, t.b, t.m, 0, t.m * (t.a.h - t.b.h), 'ink', c.etat < 1 ? 'real' : 'recta');
    if (rOut) pr('Reheater', rIn, rOut, mR, qr, 0, 'red', 'p');
    pr('Condenser', eC, e1, mC, -mC * (eC.h - e1.h), 0, 'blue', 'p');
    if (vD) pr('Condenser (drain)', vD.valv, e1, yD, -yD * (vD.valv.h - e1.h), 0, 'blue', 'p');
    const interno = [];
    for (const k of cal) {
      if (k.agua) { interno.push({ a: k.ent, b: k.agua, linea: 'p' }, { a: k.ext, b: k.dren, linea: 'p' }); if (k.valv) interno.push({ a: k.dren, b: k.valv, linea: 'valv' }); }
      else interno.push({ a: k.ent, b: k.sal, linea: 'p' }, { a: k.ext, b: k.sal, linea: 'p' });
    }
    if (eC.x < 0.88 && eC.x > 0) avisos.push(`The steam leaves the turbine with quality ${fmt(eC.x, 3)}. Below about 0.88 the droplets erode the blades${c.recal ? '' : '; reheat prevents it'}.`);
    if (rIn && rIn.x < 0.88 && rIn.x > 0) avisos.push(`The steam leaves the high-pressure turbine with quality ${fmt(rIn.x, 3)}, too wet: raise the reheat pressure.`);
    if (!(eC.x > 0 && eC.x < 1)) avisos.push('The steam reaches the condenser still superheated.');
    if (Math.abs(wnet - (qin - qout)) > 1e-5 * qin) avisos.push('Warning: the balance does not close; check the data.');
    return { est, ideales, proc, interno, cal, bombas, etapas, eCal, eT, e1, eC, rIn, rOut, vD, res, pasos, avisos, grave };
  }

  // El mismo problema sin recalentar, sin regenerar o sin ninguna de las dos cosas
  function comparar(c) {
    const op = [['Simple', { ...c, recal: null, cal: [] }]];
    if (c.recal) op.push(['With reheat', { ...c, cal: [] }]);
    if (c.cal && c.cal.length) op.push(['With regeneration', { ...c, recal: null }]);
    if (c.recal && c.cal && c.cal.length) op.push(['With both', c]);
    return op.length < 2 ? [] : op.map(([n, k]) => { const s = resolver(k); return s.err ? null : { n, ...s.res }; }).filter(Boolean);
  }

  // ---------- trayectorias en el diagrama T-s ----------
  function isobara(p, a, b, n = 24) {
    if (a.h > b.h) return isobara(p, b, a, n).reverse();
    const pts = [{ T: a.T, s: a.s }], tramo = (T0, T1) => { for (let i = 1; i < n; i++) { const o = W.pt(T0 + (T1 - T0) * i / n, p); if (o) pts.push({ T: o.T, s: o.s }); } };
    const st = p < W.pc ? W.satP(p) : null;
    if (!st) tramo(a.T, b.T);
    else {
      const hum = (e) => e.h >= st.L.h - 1e-6 && e.h <= st.V.h + 1e-6;
      if (a.h < st.L.h - 1e-6) { tramo(a.T, Math.min(st.T - 1e-6, b.T)); if (b.h > st.L.h) pts.push({ T: st.T, s: st.L.s }); }
      if (b.h > st.V.h + 1e-6) { if (hum(a) || a.h < st.L.h) pts.push({ T: st.T, s: st.V.s }); tramo(Math.max(st.T + 1e-6, a.T), b.T); }
    }
    pts.push({ T: b.T, s: b.s });
    return pts;
  }
  const trayectoria = (q) => (q.linea === 'p' ? isobara(q.a.p, q.a, q.b) : [q.a, q.b]);

  // Líneas de fondo del diagrama, las mismas que en las tablas de vapor
  const P_VER = [0.001, 0.01, 0.1, 0.5, 1, 2, 5, 10, W.pc, 50, 100];
  const H_VER = [500, 1000, 1500, 2000, 2500, 3000, 3500, 4000];
  const V_VER = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
  const T_FONDO = [];
  for (let T = 273.16; T < 620; T += 5) T_FONDO.push(T);
  for (let T = 620; T < 700; T += 1) T_FONDO.push(T);
  for (let T = 700; T <= W.Tmax + 1e-9; T += 5) T_FONDO.push(T);
  function isobaraEntera(p) {
    const pts = [], sat = p < W.pc && p >= W.psat(273.16) ? W.satP(p) : null;
    const add = (o) => { if (o) pts.push({ s: o.s, T: o.T, h: o.h, v: o.v }); };
    for (const T of T_FONDO) if (!sat || T < sat.T - 1e-6) add(W.pt(T, p));
    if (sat) { add(sat.L); add(sat.V); for (const T of T_FONDO) if (T > sat.T + 1e-6) add(W.pt(T, p)); }
    return pts;
  }
  function cruces(fam, key, c) { // une los puntos en los que cada isóbara vale c
    const out = [];
    for (const l of fam) for (let i = 0; i < l.length - 1; i++) {
      const a = l[i], b = l[i + 1];
      if ((a[key] - c) * (b[key] - c) <= 0 && a[key] !== b[key]) { const t = (c - a[key]) / (b[key] - a[key]); out.push({ s: a.s + t * (b.s - a.s), T: a.T + t * (b.T - a.T) }); break; }
    }
    return out;
  }
  let fondo = null;
  function lineas() {
    if (fondo) return fondo;
    const ps = [W.pc];
    for (let i = 0; i <= 60; i++) ps.push(1e-4 * 10 ** (i / 10));
    const fam = ps.sort((a, b) => b - a).map(isobaraEntera);
    fondo = { p: P_VER.map((p) => ({ c: p, pts: isobaraEntera(p) })), h: H_VER.map((h) => ({ c: h, pts: cruces(fam, 'h', h) })), v: V_VER.map((v) => ({ c: v, pts: cruces(fam, 'v', v) })) };
    return fondo;
  }

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const plano = (t) => t.replace(/(^|[^\\])%/g, '$1\\%').replace(/→/g, '$\\to$').replace(/°C/g, '$^\\circ$C');
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath}', '\\begin{document}', ''];
    for (const s of sol.pasos) {
      out.push('\\section*{' + plano(s.t) + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.replace(/<b>(.*?)<\/b>/g, '\\textbf{$1}').split('$').map((t, i) => (i % 2 ? t : plano(t))).join('$') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Rankine = { resolver, comparar, trayectoria, isobaraEntera, lineas, latex, fmt, fsig, corto, NOMBRES, TIPOS, KP };
  if (typeof module !== 'undefined' && module.exports) module.exports = g.Rankine;
})(typeof window !== 'undefined' ? window : globalThis);
