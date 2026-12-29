// Generado desde /calculadora-engranajes/engranajes.js con herramientas/idiomas: no editar a mano
// Engranajes: par cilíndrico recto o helicoidal.
// Sin DOM: calcula geometría, cinemática, fuerzas y resistencia, con la resolución en LaTeX.
// Se puede cargar en Node para probar. Longitudes en mm, fuerzas en N, pares en N·m, tensiones en MPa.
(function (g) {
  const X = String.raw;
  const RAD = Math.PI / 180, PI = Math.PI;

  // ---------- formato ----------
  function fmt(x, d) {
    if (!isFinite(x)) return '—';
    const s = x.toFixed(d);
    return (/^-0(\.0*)?$/.test(s) ? s.slice(1) : s).replace('.', '.');
  }
  // hasta d decimales, sin ceros de relleno
  const N = (x, d = 3) => { const s = fmt(x, d); return /[.,]/.test(s) ? s.replace(/[.,]?0+$/, '') : s; };
  // fuerzas, pares y tensiones: decimales según el tamaño
  const F = (x) => { const a = Math.abs(x); return N(x, a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : 4); };
  const lx = (s) => s.replace(/,/g, '{,}');
  const L = (x, d) => lx(N(x, d));
  const Lp = (x, d) => (x < 0 && N(x, d) !== '0' ? '(' + L(x, d) + ')' : L(x, d));
  const LF = (x) => lx(F(x));
  const LFp = (x) => (x < 0 ? '(' + LF(x) + ')' : LF(x));
  const La = (rad, d = 3) => L(rad / RAD, d) + '^\\circ';

  const inv = (a) => Math.tan(a) - a;
  function invInversa(v) { // ángulo cuya involuta vale v
    let a = Math.min(1.2, Math.cbrt(3 * v));
    for (let i = 0; i < 60; i++) { const t = Math.tan(a), d = (t - a - v) / (t * t); a -= d; if (Math.abs(d) < 1e-14) break; }
    return a;
  }
  const entero = (x) => Number.isInteger(x);

  // Límites σHlim y σFlim: rectas A·dureza + B de ISO 6336-5, calidad MQ, para la dureza indicada
  const MAT = {
    c45n: { n: 'C45 normalized (190 HB)', sh: 380, sf: 155, E: 206000 },
    c45t: { n: 'C45 quenched and tempered (210 HV)', sh: 554, sf: 213, E: 206000 },
    cr300: { n: '42CrMo4 quenched and tempered (300 HV)', sh: 767, sf: 314, E: 206000 },
    cr560: { n: '42CrMo4 induction hardened (560 HV)', sh: 1185, sf: 367, E: 206000 },
    cem: { n: '20MnCr5 case-hardened (60 HRC)', sh: 1500, sf: 425, E: 206000 },
    gjs: { n: 'Ductile cast iron (250 HB)', sh: 570, sf: 206, E: 173000 },
    gjl: { n: 'Gray cast iron (200 HB)', sh: 339, sf: 59, E: 118000 },
  };
  const MODULOS = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25];

  // Factor de velocidad: función de la velocidad tangencial en m/s según el acabado del diente
  const KV = {
    fund: { n: 'Cast', f: (v) => (3.05 + v) / 3.05, t: ['\\frac{3.05 + v}{3.05}', (v) => `\\frac{3.05 + ${v}}{3.05}`] },
    fresa: { n: 'Cut or milled', f: (v) => (6.1 + v) / 6.1, t: ['\\frac{6.1 + v}{6.1}', (v) => `\\frac{6.1 + ${v}}{6.1}`] },
    madre: { n: 'Hobbed or shaped', f: (v) => (3.56 + Math.sqrt(v)) / 3.56, t: ['\\frac{3.56 + \\sqrt{v}}{3.56}', (v) => `\\frac{3.56 + \\sqrt{${v}}}{3.56}`] },
    rect: { n: 'Shaved or ground', f: (v) => Math.sqrt((5.56 + Math.sqrt(v)) / 5.56), t: ['\\sqrt{\\frac{5.56 + \\sqrt{v}}{5.56}}', (v) => `\\sqrt{\\frac{5.56 + \\sqrt{${v}}}{5.56}}`] },
  };

  // Factor de forma de Lewis Y (α = 20°, altura completa)
  const LEWIS = [[12, .245], [13, .261], [14, .277], [15, .290], [16, .296], [17, .303], [18, .309], [19, .314], [20, .322], [21, .328], [22, .331], [24, .337], [26, .346], [28, .353], [30, .359], [34, .371], [38, .384], [43, .397], [50, .409], [60, .422], [75, .435], [100, .447], [150, .460], [300, .472]];
  function yLewis(z) {
    if (z < 12) return NaN;
    if (z >= 300) return 0.472 + (0.485 - 0.472) * (1 - 300 / z);
    const i = LEWIS.findIndex((p) => p[0] > z), [a, ya] = LEWIS[i - 1], [b, yb] = LEWIS[i];
    return ya + (yb - ya) * (z - a) / (b - a);
  }

  // Factores de forma YFa y de concentración de tensiones YSa con la carga en la cabeza (método C de ISO 6336-3).
  // Cremallera de referencia ISO 53 A: hfP = 1,25·m y ρfP = 0,38·m. zn, dan: diente recto equivalente; todo dividido entre mn.
  function formaISO(zn, x, an, dan) {
    const hf = 1.25, rf = 0.38, c = Math.cos(an);
    const E = PI / 4 - hf * Math.tan(an) - (1 - Math.sin(an)) * rf / c;
    const G = rf - hf + x, H = 2 / zn * (PI / 2 - E) - PI / 3;
    let th = PI / 6;
    for (let i = 0; i < 100; i++) { const s = Math.tan(th), d = (2 * G / zn * s - H - th) / (2 * G / zn * (1 + s * s) - 1); th -= d; if (Math.abs(d) < 1e-13) break; }
    const sF = zn * Math.sin(PI / 3 - th) + Math.sqrt(3) * (G / Math.cos(th) - rf);
    const rF = rf + 2 * G * G / (Math.cos(th) * (zn * Math.cos(th) ** 2 - 2 * G));
    const aa = Math.acos(zn * c / dan);
    const ga = (PI / 2 + 2 * x * Math.tan(an)) / zn + inv(an) - inv(aa), aF = aa - ga;
    const hF = 0.5 * ((Math.cos(ga) - Math.sin(ga) * Math.tan(aF)) * dan - zn * Math.cos(PI / 3 - th) - G / Math.cos(th) + rf);
    const YF = 6 * hF * Math.cos(aF) / (sF * sF * c);
    const La = sF / hF, qs = sF / (2 * rF);
    return { YF, YS: (1.2 + 0.13 * La) * Math.pow(qs, 1 / (1.21 + 2.3 / La)), sF, hF, rF, qs };
  }

  function secciones() {
    const pasos = [];
    let sec = null;
    return { pasos, P: (t) => { sec = { t, b: [] }; pasos.push(sec); }, p: (s) => sec.b.push({ p: s }), eq: (s) => sec.b.push({ eq: s }) };
  }

  // ---------- par de engranajes: números ----------
  function nucleo(c) {
    const { m, z1, z2 } = c, an = c.alfa * RAD, be = c.beta * RAD, x = [c.x1, c.x2], z = [z1, z2];
    const cb = Math.cos(be), mt = m / cb, at = Math.atan(Math.tan(an) / cb), bb = Math.atan(Math.tan(be) * Math.cos(at));
    const d = z.map((k) => k * mt), db = d.map((k) => k * Math.cos(at)), a = (d[0] + d[1]) / 2;
    const sx = x[0] + x[1], iv = inv(at) + 2 * sx / (z1 + z2) * Math.tan(an);
    if (iv <= 0) return { err: 'The sum of profile shifts x₁ + x₂ is too negative: the teeth do not mesh.' };
    const aw = Math.abs(sx) < 1e-12 ? at : invInversa(iv);
    const A = a * Math.cos(at) / Math.cos(aw), y = (A - a) / m, k = Math.abs(sx) < 1e-12 ? 0 : sx - y;
    const dw = db.map((q) => q / Math.cos(aw));
    const da = d.map((q, i) => q + 2 * m * (1 + x[i] - k)), df = d.map((q, i) => q - 2 * m * (1.25 - x[i]));
    if (df[0] <= 0 || df[1] <= 0 || da[0] <= db[0] || da[1] <= db[1]) return { err: 'With that number of teeth and that profile shift no usable tooth is left. Increase z or x.' };
    const psi = z.map((q, i) => (PI / 2 + 2 * x[i] * Math.tan(an)) / q); // semiángulo del diente en el diámetro primitivo
    const sa = da.map((q, i) => q * (psi[i] + inv(at) - inv(Math.acos(db[i] / q)))); // espesor en la cabeza
    if (sa[0] <= 0 || sa[1] <= 0) return { err: `The teeth ${sa[0] <= 0 ? 'of the pinion' : 'of the gear'} come out pointed (zero thickness at the tip). Reduce the profile shift x.` };
    const pbt = PI * mt * Math.cos(at), T12 = A * Math.sin(aw);
    const ga = da.map((q, i) => Math.sqrt((q * q - db[i] * db[i]) / 4)); // de T a la cabeza, sobre la línea de engrane
    const interf = [ga[1] > T12 + 1e-9, ga[0] > T12 + 1e-9]; // [pie del piñón, pie de la rueda]
    const gan = ga.map((q) => Math.min(q, T12)), gal = gan[0] + gan[1] - T12, ea = gal / pbt;
    const zmin = 2 * cb / Math.sin(at) ** 2, xmin = z.map((q) => 1 - q / zmin), soc = z.map((q, i) => x[i] < xmin[i] - 0.02);
    const r = { m, z, x, an, be, cb, mt, at, bb, d, db, a, sx, iv, aw, A, y, k, dw, da, df, psi, sa, pbt, T12, ga, interf, gan, gal, ea, zmin, xmin, soc, u: z2 / z1 };
    if (!(ea > 0)) return { err: 'With this data the teeth never touch (zero contact ratio).' };
    const b = c.b;
    if (!(b > 0)) return r;
    r.b = b; r.eb = b * Math.sin(be) / (PI * m);
    if (!(c.n1 > 0) || !(c.pot > 0)) return r;
    const w1 = c.n1 * 2 * PI / 60;
    r.n = [c.n1, c.n1 / r.u]; r.w = [w1, w1 / r.u];
    r.T1 = c.modoP === 'T' ? c.pot : c.pot * 1000 / w1; r.P1 = r.T1 * w1; r.eta = c.eta;
    r.T2 = r.T1 * r.u * c.eta; r.P2 = r.P1 * c.eta;
    r.v = PI * dw[0] * c.n1 / 60000;
    r.Ft = 2000 * r.T1 / dw[0]; r.Fr = r.Ft * Math.tan(aw); r.Ft0 = 2000 * r.T1 / d[0]; r.Fa = r.Ft0 * Math.tan(be);
    r.Fn = Math.hypot(r.Ft, r.Fr, r.Fa);
    // resistencia
    r.Kv = c.kv === 'manual' ? c.kvn : KV[c.kv].f(r.v);
    r.K = c.ka * r.Kv * c.kb;
    r.met = c.met;
    const zv = z.map((q) => (c.met === 'lewis' ? q / cb ** 3 : q / (Math.cos(bb) ** 2 * cb)));
    r.zv = zv;
    if (c.met === 'lewis') {
      r.Y = zv.map(yLewis);
      r.sF = r.Y.map((Y) => r.K * r.Ft0 / (b * m * Y));
      r.lF = c.mat.map((q) => q.sf);
    } else {
      r.ean = ea / Math.cos(bb) ** 2; r.Ye = 0.25 + 0.75 / Math.max(1, r.ean);
      r.Yb = 1 - Math.min(1, r.eb) * Math.min(30, c.beta) / 120;
      r.form = zv.map((q, i) => formaISO(q, x[i], an, q + (da[i] - d[i]) / m));
      r.sF = r.form.map((f) => r.K * r.Ft0 / (b * m) * f.YF * f.YS * r.Ye * r.Yb);
      r.lF = c.mat.map((q) => 2 * q.sf);
    }
    r.SF = r.sF.map((s, i) => r.lF[i] / s);
    const nu = 0.3;
    r.ZE = Math.sqrt(1 / (PI * ((1 - nu * nu) / c.mat[0].E + (1 - nu * nu) / c.mat[1].E)));
    r.ZH = Math.sqrt(2 * Math.cos(bb) * Math.cos(aw) / (Math.cos(at) ** 2 * Math.sin(aw)));
    const q = Math.min(1, r.eb);
    r.Ze = c.met === 'lewis' ? 1 : Math.sqrt(Math.max(1 / 3, (4 - ea) / 3) * (1 - q) + q / ea);
    r.Zb = c.met === 'lewis' ? 1 : 1 / Math.sqrt(cb);
    r.sH = r.ZE * r.ZH * r.Ze * r.Zb * Math.sqrt(r.K * r.Ft0 / (b * d[0]) * (r.u + 1) / r.u);
    r.SH = c.mat.map((k2) => k2.sh / r.sH);
    r.ok = Math.min(...r.SF) >= c.sfm && Math.min(...r.SH) >= c.shm;
    return r;
  }

  // ---------- par de engranajes: comprobaciones y paso a paso ----------
  function par(c) {
    if (!(c.m > 0) || c.m > 100) return { err: 'The module must be a number between 0 and 100 mm.' };
    if (![c.z1, c.z2].every((q) => entero(q) && q >= 5 && q <= 400)) return { err: 'The numbers of teeth must be integers between 5 and 400.' };
    if (!(c.alfa >= 10 && c.alfa <= 30)) return { err: 'The pressure angle must be between 10° and 30°. The usual value is 20°.' };
    if (!(c.beta >= 0 && c.beta <= 45)) return { err: 'The helix angle must be between 0° (spur teeth) and 45°.' };
    if (![c.x1, c.x2].every((q) => Math.abs(q) <= 1.5)) return { err: 'The profile shift coefficients x must be between −1.5 and 1.5.' };
    if (!(c.b > 0)) return { err: 'The face width b must be greater than zero.' };
    const res = Number.isFinite(c.pot) && c.pot !== 0 || Number.isFinite(c.n1) && c.n1 !== 0;
    if (res) {
      if (!(c.n1 > 0) || !(c.pot > 0)) return { err: 'The forces require the speed n₁ and the power or the torque, both greater than zero. Leave both empty if you only want the geometry.' };
      if (!(c.eta > 0 && c.eta <= 1)) return { err: 'The efficiency must be between 0 and 1 (for example 0.98).' };
      if (!(c.ka >= 1) || !(c.kb >= 1) || (c.kv === 'manual' && !(c.kvn >= 1))) return { err: 'The K factors must be numbers equal to or greater than 1.' };
      if (!c.mat.every((q) => q.sf > 0 && q.sh > 0 && q.E > 0)) return { err: 'Fill in σFlim, σHlim and E of the custom material.' };
      if (!(c.sfm > 0) || !(c.shm > 0)) return { err: 'The minimum safety factors must be greater than zero.' };
      if (c.met === 'lewis' && (c.alfa !== 20 || c.x1 !== 0 || c.x2 !== 0)) return { err: 'The Lewis table is for α = 20° and teeth without profile shift (x = 0). For other values use the simplified ISO 6336 method.' };
      if (c.met === 'lewis' && Math.min(c.z1, c.z2) / Math.cos(c.beta * RAD) ** 3 < 12) return { err: 'The Lewis table starts at 12 teeth. For fewer, use the simplified ISO 6336 method.' };
    }
    const r = nucleo(c);
    if (r.err) return r;
    const S = secciones(), av = [], hel = c.beta > 0, corr = Math.abs(c.x1) + Math.abs(c.x2) > 0, { z, x, m } = r;
    const [z1, z2] = z, mm = '\\,\\mathrm{mm}', sub = hel ? 't' : '';
    const dos = (f) => S.eq(X`\begin{aligned}${f(0, 1)}\\ ${f(1, 2)}\end{aligned}`);

    S.P('Data and gear ratio');
    S.eq(X`m${hel ? '_n' : ''} = ${L(m)}${mm}, \qquad z_1 = ${z1}, \qquad z_2 = ${z2}, \qquad \alpha${hel ? '_n' : ''} = ${L(c.alfa)}^\circ${hel ? X`, \qquad \beta = ${L(c.beta)}^\circ` : ''}, \qquad b = ${L(c.b)}${mm}`);
    S.p('The pinion (1) is the driver and the gear (2) is the driven one. Both must have the same module and the same pressure angle in order to mesh.');
    S.eq(X`i = \frac{n_1}{n_2} = \frac{z_2}{z_1} = \frac{${z2}}{${z1}} = ${L(r.u)}`);
    S.p(r.u > 1 ? 'Since $i > 1$, the pair is a reducer: the gear turns more slowly, with more torque and in the opposite direction to the pinion.' : r.u < 1 ? 'Since $i < 1$, the pair is a speed increaser: the gear turns faster, with less torque and in the opposite direction.' : 'With $i = 1$ only the direction of rotation is reversed.');

    if (hel) {
      S.P('From the normal plane to the transverse plane');
      S.p('In a helical tooth the tool sets the module and the pressure angle in the plane normal to the tooth. The diameters are calculated in the transverse plane, perpendicular to the shaft.');
      S.eq(X`m_t = \frac{m_n}{\cos\beta} = \frac{${L(m)}}{\cos ${L(c.beta)}^\circ} = ${L(r.mt, 4)}${mm}`);
      S.eq(X`\tan\alpha_t = \frac{\tan\alpha_n}{\cos\beta} = \frac{\tan ${L(c.alfa)}^\circ}{\cos ${L(c.beta)}^\circ} = ${L(Math.tan(r.at), 4)} \;\Rightarrow\; \alpha_t = ${La(r.at)}`);
      S.eq(X`\tan\beta_b = \tan\beta\,\cos\alpha_t \;\Rightarrow\; \beta_b = ${La(r.bb)}`);
    }

    S.P('Pitch diameters, base diameters and pitch');
    dos((i, n) => X`d_${n} &= m${hel ? '_t' : ''}\, z_${n} = ${L(r.mt, 4)} \cdot ${z[i]} = ${L(r.d[i])}${mm}`);
    S.p('The tooth profile is the involute of the base circle:');
    dos((i, n) => X`d_{b${n}} &= d_${n}\cos\alpha${hel ? '_t' : ''} = ${L(r.d[i])} \cdot \cos ${La(r.at)} = ${L(r.db[i])}${mm}`);
    S.eq(X`p${hel ? '_t' : ''} = \pi m${hel ? '_t' : ''} = ${L(PI * r.mt)}${mm}, \qquad p_{b${sub}} = p${hel ? '_t' : ''}\cos\alpha${hel ? '_t' : ''} = ${L(r.pbt)}${mm}`);

    S.P('Center distance');
    S.eq(X`a = \frac{d_1 + d_2}{2} = \frac{${L(r.d[0])} + ${L(r.d[1])}}{2} = ${L(r.a)}${mm}`);
    const w = hel ? 'wt' : 'w';
    if (corr && Math.abs(r.sx) < 1e-12) S.p(`The profile shifts are equal and opposite ($x_1 + x_2 = 0$), so the center distance and the pressure angle do not change.`);
    else if (corr) {
      S.p(`The teeth are corrected: the tool has been shifted $x_1 m = ${L(x[0] * m)}$ mm and $x_2 m = ${L(x[1] * m)}$ mm. To mesh without backlash, the operating pressure angle satisfies:`);
      S.eq(X`\operatorname{inv}\alpha_{${w}} = \operatorname{inv}\alpha${hel ? '_t' : ''} + 2\,\frac{x_1 + x_2}{z_1 + z_2}\tan\alpha${hel ? '_n' : ''} = ${L(inv(r.at), 6)} + 2 \cdot \frac{${L(r.sx)}}{${z1 + z2}} \cdot ${L(Math.tan(r.an), 4)} = ${L(r.iv, 6)}`);
      S.p(`with $\\operatorname{inv}\\alpha = \\tan\\alpha - \\alpha$ (in radians). It is solved by trial and error or with a table: $\\alpha_{${w}} = ${La(r.aw)}$.`);
      S.eq(X`a_w = a\,\frac{\cos\alpha${hel ? '_t' : ''}}{\cos\alpha_{${w}}} = ${L(r.a)} \cdot \frac{\cos ${La(r.at)}}{\cos ${La(r.aw)}} = ${L(r.A)}${mm}`);
      dos((i, n) => X`d_{w${n}} &= \frac{d_{b${n}}}{\cos\alpha_{${w}}} = ${L(r.dw[i])}${mm}`);
    }

    S.P('Tip, root and tooth depth');
    if (corr && Math.abs(r.sx) > 1e-12) {
      S.p('To keep the bottom clearance the tip is trimmed slightly:');
      S.eq(X`k = x_1 + x_2 - \frac{a_w - a}{m${hel ? '_n' : ''}} = ${L(r.sx)} - \frac{${L(r.A)} - ${L(r.a)}}{${L(m)}} = ${L(r.k, 4)}`);
    }
    const M = hel ? 'm_n' : 'm';
    const kk = Math.abs(r.k) > 1e-12;
    dos((i, n) => corr ? X`d_{a${n}} &= d_${n} + 2${M}(1 + x_${n}${kk ? ' - k' : ''}) = ${L(r.d[i])} + 2 \cdot ${L(m)} \cdot (1 + ${Lp(x[i])}${kk ? ' - ' + Lp(r.k, 4) : ''}) = ${L(r.da[i])}${mm}`
      : X`d_{a${n}} &= d_${n} + 2${M} = ${L(r.d[i])} + 2 \cdot ${L(m)} = ${L(r.da[i])}${mm}`);
    dos((i, n) => corr ? X`d_{f${n}} &= d_${n} - 2${M}(1.25 - x_${n}) = ${L(r.d[i])} - 2 \cdot ${L(m)} \cdot (1.25 - ${Lp(x[i])}) = ${L(r.df[i])}${mm}`
      : X`d_{f${n}} &= d_${n} - 2.5${M} = ${L(r.d[i])} - 2.5 \cdot ${L(m)} = ${L(r.df[i])}${mm}`);
    S.eq(X`h = \frac{d_{a1} - d_{f1}}{2} = ${L((r.da[0] - r.df[0]) / 2)}${mm}`);

    S.P('Undercut and interference');
    S.p('With fewer teeth than the minimum, the rack tool cuts into the root of the tooth (undercut) and weakens it:');
    S.eq(X`z_{\text{min}} = \frac{2${hel ? '\\cos\\beta' : ''}}{\sin^2\alpha${hel ? '_t' : ''}} = \frac{2${hel ? X` \cdot \cos ${L(c.beta)}^\circ` : ''}}{\sin^2 ${La(r.at)}} = ${L(r.zmin, 2)}`);
    if (r.soc[0] || r.soc[1] || corr) dos((i, n) => X`x_{\text{min},${n}} &= 1 - \frac{z_${n}}{z_{\text{min}}} = 1 - \frac{${z[i]}}{${L(r.zmin, 2)}} = ${L(r.xmin[i])} ${x[i] >= r.xmin[i] ? '\\le' : '>'} x_${n} = ${L(x[i])}`);
    const quien = ['of the pinion', 'of the gear'].filter((_, i) => r.soc[i]);
    S.p(quien.length ? `There is undercut in the teeth ${quien.join(' and ')}. It is avoided with more teeth or with a profile shift $x \\geq x_{\\text{min}}$.` : 'Neither gear has undercut (one tooth fewer than the theoretical minimum is accepted).');
    S.p(`There is operating interference if the tip of one gear goes beyond the point where the line of action touches the base circle of the other. The limit is $T_1T_2 = a${corr ? '_w' : ''}\\sin\\alpha${hel || corr ? `_{${corr ? w : 't'}}` : ''} = ${L(r.T12)}$ mm:`);
    dos((i, n) => X`\sqrt{r_{a${n}}^2 - r_{b${n}}^2} &= ${L(r.ga[i])}${mm} ${r.ga[i] <= r.T12 + 1e-9 ? '\\le' : '>'} ${L(r.T12)}${mm}`);
    if (r.interf[0] || r.interf[1]) S.p(`There is interference: the tip ${r.interf[0] ? 'of the gear hits the root of the pinion' : 'of the pinion hits the root of the gear'}.`);

    S.P('Contact ratio');
    S.p('It is the average number of tooth pairs in contact. It must be greater than 1 for the rotation to be continuous, and at least 1.2 is recommended.');
    S.eq(X`g_\alpha = \sqrt{r_{a1}^2 - r_{b1}^2} + \sqrt{r_{a2}^2 - r_{b2}^2} - T_1T_2 = ${L(r.gan[0])} + ${L(r.gan[1])} - ${L(r.T12)} = ${L(r.gal)}${mm}`);
    if (r.interf[0] || r.interf[1]) S.p('Because of the interference, the square root that goes too far is limited to $T_1T_2$.');
    S.eq(X`\varepsilon_\alpha = \frac{g_\alpha}{p_{b${sub}}} = \frac{${L(r.gal)}}{${L(r.pbt)}} = ${L(r.ea)}`);
    if (hel) S.eq(X`\varepsilon_\beta = \frac{b\sin\beta}{\pi m_n} = \frac{${L(c.b)} \cdot \sin ${L(c.beta)}^\circ}{\pi \cdot ${L(m)}} = ${L(r.eb)}, \qquad \varepsilon_\gamma = \varepsilon_\alpha + \varepsilon_\beta = ${L(r.ea + r.eb)}`);

    if (r.soc[0] || r.soc[1]) av.push(`There is undercut in ${r.soc[0] && r.soc[1] ? 'both gears' : r.soc[0] ? 'the pinion' : 'the gear'}: use x ≥ ${fmt(Math.ceil(100 * Math.max(...r.xmin.map((q, i) => (r.soc[i] ? q : -9)))) / 100, 2)} or more teeth.`);
    if (r.interf[0] || r.interf[1]) av.push('There is interference between the tip of one gear and the root of the other.');
    if (r.ea < 1.2 && !(hel && r.ea + r.eb >= 1.2)) av.push(r.ea < 1 ? 'The contact ratio is less than 1: the rotation would not be continuous.' : 'The contact ratio is less than 1.2: the mesh may be noisy.');
    r.sa.forEach((q, i) => { if (q * r.cb < 0.2 * m) av.push(`The tip ${i ? 'of the gear' : 'of the pinion'} is very thin (${N(q)} mm): reduce x${i ? '₂' : '₁'}.`); });
    if (c.b / m < 6 || c.b / m > 16) av.push(`The face width is ${N(c.b / m, 1)} times the module. The usual range is 8 to 14 times.`);

    if (r.T1) {
      S.P('Speeds, torque and power');
      S.eq(X`n_2 = \frac{n_1}{i} = \frac{${L(r.n[0])}}{${L(r.u)}} = ${L(r.n[1], 2)}\,\mathrm{rpm}, \qquad \omega_1 = \frac{2\pi n_1}{60} = ${L(r.w[0], 2)}\,\mathrm{rad/s}`);
      S.eq(c.modoP === 'T' ? X`P_1 = T_1\,\omega_1 = ${LF(r.T1)} \cdot ${L(r.w[0], 2)} = ${LF(r.P1)}\,\mathrm{W} = ${L(r.P1 / 1000)}\,\mathrm{kW}` : X`T_1 = \frac{P_1}{\omega_1} = \frac{${LF(r.P1)}}{${L(r.w[0], 2)}} = ${LF(r.T1)}\,\mathrm{N\,m}`);
      S.eq(X`T_2 = T_1\, i\,\eta = ${LF(r.T1)} \cdot ${L(r.u)} \cdot ${L(c.eta)} = ${LF(r.T2)}\,\mathrm{N\,m}`);
      const dd = corr ? 'd_{w1}' : 'd_1';
      S.eq(X`v = \frac{\pi\, ${dd}\, n_1}{60\,000} = \frac{\pi \cdot ${L(r.dw[0])} \cdot ${L(r.n[0])}}{60\,000} = ${L(r.v)}\,\mathrm{m/s}`);

      S.P('Tooth forces');
      S.p('They are calculated at the pitch point. The tangential one transmits the torque, the radial one tends to push the shafts apart' + (hel ? ' and the axial one must be taken by the bearings.' : '. Spur gears have no axial force.'));
      S.eq(X`F_t = \frac{2T_1}{${dd}} = \frac{2 \cdot ${LF(r.T1)} \cdot 1000}{${L(r.dw[0])}} = ${LF(r.Ft)}\,\mathrm{N}`);
      const aa = hel ? (corr ? '_{wt}' : '_t') : corr ? '_w' : '';
      S.eq(X`F_r = F_t\tan\alpha${aa} = ${LF(r.Ft)} \cdot \tan ${La(r.aw)} = ${LF(r.Fr)}\,\mathrm{N}`);
      if (hel) S.eq(corr ? X`F_a = \frac{2T_1}{d_1}\tan\beta = ${LF(r.Ft0)} \cdot \tan ${L(c.beta)}^\circ = ${LF(r.Fa)}\,\mathrm{N}` : X`F_a = F_t\tan\beta = ${LF(r.Ft)} \cdot \tan ${L(c.beta)}^\circ = ${LF(r.Fa)}\,\mathrm{N}`);
      S.eq(X`F_n = \sqrt{F_t^2 + F_r^2${hel ? ' + F_a^2' : ''}} = ${LF(r.Fn)}\,\mathrm{N}`);
      S.p('The gear receives the same forces in the opposite direction.');

      S.P('Load factors');
      if (c.kv === 'manual') S.p(`You entered the dynamic factor yourself: $K_v = ${L(r.Kv)}$.`);
      else {
        S.p(`The dynamic factor accounts for impacts between teeth. With the finish “${KV[c.kv].n.toLowerCase()}” and $v$ in m/s:`);
        S.eq(X`K_v = ${KV[c.kv].t[0]} = ${KV[c.kv].t[1](L(r.v))} = ${L(r.Kv)}`);
      }
      S.eq(X`K = K_A\,K_v\,K_\beta = ${L(c.ka)} \cdot ${L(r.Kv)} \cdot ${L(c.kb)} = ${L(r.K)}`);
      S.p('$K_A$ is the application factor (shocks from the motor and the machine) and $K_\\beta$ the uneven load distribution across the face width.');

      const Fr0 = corr ? "F_t'" : 'F_t';
      const notaF = corr ? ` For corrected teeth the standard uses the force at the reference pitch diameter, $F_t' = 2T_1/d_1 = ${LF(r.Ft0)}$ N.` : '';
      if (c.met === 'lewis') {
        S.P('Bending at the root: Lewis equation');
        S.p('The tooth is treated as a cantilever beam of uniform strength. $Y$ is the Lewis form factor for $\\alpha = 20^\\circ$ and full depth, interpolated in the table.' + (hel ? ' For helical teeth the table is entered with the virtual number of teeth $z_v = z/\\cos^3\\beta$.' : ''));
        if (hel) dos((i, n) => X`z_{v${n}} &= \frac{${z[i]}}{\cos^3 ${L(c.beta)}^\circ} = ${L(r.zv[i], 2)}`);
        S.eq(X`Y_1 = ${L(r.Y[0], 4)}, \qquad Y_2 = ${L(r.Y[1], 4)}`);
        dos((i, n) => X`\sigma_{F${n}} &= \frac{K\,F_t}{b\,${M}\,Y_${n}} = \frac{${L(r.K)} \cdot ${LF(r.Ft0)}}{${L(c.b)} \cdot ${L(m)} \cdot ${L(r.Y[i], 4)}} = ${LF(r.sF[i])}\,\mathrm{MPa}`);
        dos((i, n) => X`S_{F${n}} &= \frac{\sigma_{F\text{lim}${n}}}{\sigma_{F${n}}} = \frac{${LF(r.lF[i])}}{${LF(r.sF[i])}} = ${L(r.SF[i], 2)} ${r.SF[i] >= c.sfm ? '\\ge' : '<'} ${L(c.sfm)}`);
      } else {
        S.P('Bending at the root: simplified ISO 6336');
        S.p('The load is assumed at the tip of the tooth. $Y_{Fa}$ depends on the shape of the tooth, $Y_{Sa}$ on the stress concentration at the root, $Y_\\varepsilon$ on the contact ratio' + (hel ? ' and $Y_\\beta$ on the helix.' : '.') + notaF);
        if (hel) dos((i, n) => X`z_{n${n}} &= \frac{z_${n}}{\cos^2\beta_b\,\cos\beta} = ${L(r.zv[i], 2)}`);
        dos((i, n) => X`Y_{Fa${n}} &= ${L(r.form[i].YF)}, \quad Y_{Sa${n}} = ${L(r.form[i].YS)}`);
        S.eq(hel ? X`Y_\varepsilon = 0.25 + \frac{0.75\cos^2\beta_b}{\varepsilon_\alpha} = ${L(r.Ye)}, \qquad Y_\beta = 1 - \varepsilon_\beta\,\frac{\beta}{120^\circ} = ${L(r.Yb)}` : X`Y_\varepsilon = 0.25 + \frac{0.75}{\varepsilon_\alpha} = 0.25 + \frac{0.75}{${L(r.ea)}} = ${L(r.Ye)}`);
        if (hel && (r.eb > 1 || c.beta > 30)) S.p('In $Y_\\beta$ at most $\\varepsilon_\\beta = 1$ and $\\beta = 30^\\circ$ are used.');
        const yb = hel ? 'Y_\\beta' : '', ybn = hel ? ' \\cdot ' + L(r.Yb) : '';
        dos((i, n) => X`\sigma_{F${n}} &= \frac{K\,${Fr0}}{b\,${M}}\,Y_{Fa${n}}Y_{Sa${n}}Y_{\varepsilon}${yb} = \frac{${L(r.K)} \cdot ${LF(r.Ft0)}}{${L(c.b)} \cdot ${L(m)}} \cdot ${L(r.form[i].YF)} \cdot ${L(r.form[i].YS)} \cdot ${L(r.Ye)}${ybn} = ${LF(r.sF[i])}\,\mathrm{MPa}`);
        S.p('The limit of the material is multiplied by $Y_{ST} = 2$, because the standard measures it on test gears that already have stress concentration:');
        dos((i, n) => X`S_{F${n}} &= \frac{2\,\sigma_{F\text{lim}${n}}}{\sigma_{F${n}}} = \frac{2 \cdot ${LF(c.mat[i].sf)}}{${LF(r.sF[i])}} = ${L(r.SF[i], 2)} ${r.SF[i] >= c.sfm ? '\\ge' : '<'} ${L(c.sfm)}`);
      }

      S.P('Contact pressure (Hertz)');
      S.p('The flanks touch like two cylinders. If the pressure is too high, pitting appears. The stress is the same on both gears.' + (c.met === 'iso' ? '' : ' Here it is calculated at the pitch point.'));
      const iguales = c.mat[0].E === c.mat[1].E;
      S.eq(X`Z_E = \sqrt{\frac{1}{\pi\left(\frac{1-\nu^2}{E_1} + \frac{1-\nu^2}{E_2}\right)}} = ${L(r.ZE, 1)}\,\sqrt{\mathrm{MPa}}`);
      S.p(iguales ? `with $E_1 = E_2 = ${L(c.mat[0].E / 1000)}$ GPa and $\\nu = 0.3$.` : `with $E_1 = ${L(c.mat[0].E / 1000)}$ GPa, $E_2 = ${L(c.mat[1].E / 1000)}$ GPa and $\\nu = 0.3$.`);
      S.eq(hel ? X`Z_H = \sqrt{\frac{2\cos\beta_b\cos\alpha_{wt}}{\cos^2\alpha_t\,\sin\alpha_{wt}}} = ${L(r.ZH)}` : corr ? X`Z_H = \sqrt{\frac{2\cos\alpha_w}{\cos^2\alpha\,\sin\alpha_w}} = ${L(r.ZH)}` : X`Z_H = \sqrt{\frac{2}{\sin\alpha\,\cos\alpha}} = ${L(r.ZH)}`);
      let extra = '', extran = '';
      if (c.met === 'iso') {
        extra = 'Z_{\\varepsilon}' + (hel ? 'Z_\\beta' : ''); extran = ` \\cdot ${L(r.Ze)}` + (hel ? ` \\cdot ${L(r.Zb)}` : '');
        S.eq(!hel ? X`Z_\varepsilon = \sqrt{\frac{4 - \varepsilon_\alpha}{3}} = ${L(r.Ze)}` : (r.eb < 1 ? X`Z_\varepsilon = \sqrt{\frac{4 - \varepsilon_\alpha}{3}(1 - \varepsilon_\beta) + \frac{\varepsilon_\beta}{\varepsilon_\alpha}} = ${L(r.Ze)}` : X`Z_\varepsilon = \sqrt{\frac{1}{\varepsilon_\alpha}} = ${L(r.Ze)}`) + X`, \qquad Z_\beta = \frac{1}{\sqrt{\cos\beta}} = ${L(r.Zb)}`);
      }
      S.eq(X`\sigma_H = Z_E Z_H ${extra}\sqrt{\frac{K\,${Fr0}}{b\,d_1}\cdot\frac{i+1}{i}} = ${L(r.ZE, 1)} \cdot ${L(r.ZH)}${extran} \cdot \sqrt{\frac{${L(r.K)} \cdot ${LF(r.Ft0)}}{${L(c.b)} \cdot ${L(r.d[0])}}\cdot\frac{${L(r.u)}+1}{${L(r.u)}}} = ${LF(r.sH)}\,\mathrm{MPa}`);
      dos((i, n) => X`S_{H${n}} &= \frac{\sigma_{H\text{lim}${n}}}{\sigma_H} = \frac{${LF(c.mat[i].sh)}}{${LF(r.sH)}} = ${L(r.SH[i], 2)} ${r.SH[i] >= c.shm ? '\\ge' : '<'} ${L(c.shm)}`);
      const mF = Math.min(...r.SF) / c.sfm, mH = Math.min(...r.SH) / c.shm;
      S.p(r.ok ? 'The pair passes in bending and in contact pressure.' : `The pair fails in ${mF < 1 && mH < 1 ? 'bending and in contact pressure' : mF < 1 ? 'bending' : 'contact pressure'}. See the module table, or change the face width or the material.`);

      // módulos normalizados con la misma proporción b/m
      const psi = c.b / m;
      const filas = MODULOS.map((q) => { const s = nucleo({ ...c, m: q, b: psi * q }); return { m: q, b: psi * q, d1: s.d[0], a: s.A, SF: Math.min(...s.SF), SH: Math.min(...s.SH), ok: s.ok }; });
      const k = filas.findIndex((q) => q.ok);
      r.mrec = k < 0 ? null : filas[k];
      const centro = k < 0 ? filas.length - 1 : k, ini = Math.max(0, Math.min(centro - 2, filas.length - 5));
      r.modulos = filas.slice(ini, ini + 5);
      S.P('Required module');
      S.p(`The calculation is repeated with the standard modules, keeping the teeth, the torque, the speeds and the ratio $b/${M} = ${L(psi, 2)}$.`);
      if (k > 0) S.p(`With $${M} = ${L(filas[k - 1].m)}$ mm the result is $S_F = ${L(filas[k - 1].SF, 2)}$ and $S_H = ${L(filas[k - 1].SH, 2)}$: it fails.`);
      S.p(k < 0 ? 'No module up to 25 mm passes. Another material or another ratio is needed.' : `With $${M} = ${L(filas[k].m)}$ mm the result is $S_F = ${L(filas[k].SF, 2)}$ and $S_H = ${L(filas[k].SH, 2)}$: it is the smallest module that satisfies $S_F \\geq ${L(c.sfm)}$ and $S_H \\geq ${L(c.shm)}$.`);
      if (r.v > 20) av.push(`The tangential speed (${N(r.v, 1)} m/s) is very high for this simplified calculation.`);
    }
    return Object.assign(r, { tipo: 'par', pasos: S.pasos, avisos: av, c });
  }

  // ---------- contorno del diente (para dibujar) ----------
  // Puntos [r, ángulo] de medio diente, del pie a la cabeza, con el diente centrado en ángulo 0
  function perfil(o) {
    const { ra, rf, rb, psi, at } = o, h = (r) => psi + inv(at) - (r > rb ? inv(Math.acos(rb / r)) : 0);
    const r0 = Math.max(rb, rf), p = [], n = 7;
    if (rf < rb) p.push([rf, h(rb)]);
    for (let i = 0; i <= n; i++) { const r = r0 + (ra - r0) * (i / n) ** 1.4; p.push([r, Math.max(0, h(r))]); }
    return p;
  }
  // Contorno completo como lista de puntos cartesianos (y hacia arriba)
  function contorno(z, o, desde = 0, hasta = z) {
    const p = perfil(o), out = [], paso = 2 * PI / z, pt = (r, a) => out.push([r * Math.cos(a), r * Math.sin(a)]);
    for (let k = desde; k < hasta; k++) {
      const c = k * paso;
      for (const [r, h] of p) pt(r, c - h);
      pt(o.ra, c);
      for (let i = p.length - 1; i >= 0; i--) pt(p[i][0], c + p[i][1]);
      pt(o.rf, c + paso / 2);
    }
    return out;
  }
  const estandar = (z, m, interior) => ({ at: 20 * RAD, rb: z * m * Math.cos(20 * RAD) / 2, psi: PI / 2 / z, ra: z * m / 2 + (interior ? 1.25 : 1) * m, rf: z * m / 2 - (interior ? 1 : 1.25) * m });

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', ''];
    for (const s of sol.pasos) {
      out.push('\\section*{' + s.t + '}');
      for (const b of s.b) out.push(b.p ? b.p.split('$').map((t, i) => (i % 2 ? t : t.replace(/(^|[^\\])%/g, '$1\\%'))).join('$') + '\n' : '\\[ ' + b.eq + ' \\]\n');
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Engranajes = { par, nucleo, formaISO, yLewis, inv, invInversa, contorno, estandar, latex, fmt, N, F, MAT, KV, MODULOS };
})(typeof window !== 'undefined' ? window : globalThis);
