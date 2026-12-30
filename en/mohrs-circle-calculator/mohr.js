// Generado desde /circulo-de-mohr/mohr.js con herramientas/idiomas: no editar a mano
// Círculo de Mohr: tensión plana y estado triaxial (3D).
// Sin DOM: resuelve tensiones principales, cortantes máximos, giros, criterios de fallo
// y la resolución paso a paso en LaTeX. Se puede cargar en Node para probar.
(function (g) {
  const X = String.raw;
  const RAD = Math.PI / 180;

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
    return fmt(x, Math.min(8, Math.max(0, n - 1 - Math.floor(Math.log10(a)))));
  }
  // tensión: 2 decimales hasta 10 000, luego enteros con 5 cifras significativas
  const F = (x) => (Math.abs(x) >= 1e5 ? fsig(x, 5) : Math.abs(x) < 0.1 && Math.abs(x) > 1e-9 ? fsig(x, 3) : fmt(x, 2));
  const Fa = (x) => fmt(x, 2); // ángulos
  const Fc = (x) => fmt(x, 4); // cosenos y adimensionales
  const lx = (s) => s.replace(/,/g, '{,}');
  const L = (x) => lx(F(x));
  const Lp = (x) => (x < 0 && F(x) !== '0.00' ? '(' + L(x) + ')' : L(x)); // con paréntesis si es negativo
  const La = (x) => lx(Fa(x)) + '^\\circ';
  const Lap = (x) => (x < 0 ? '(' + La(x) + ')' : La(x));
  const Lc = (x) => lx(Fc(x));
  const Lcp = (x) => (x < 0 ? '(' + Lc(x) + ')' : Lc(x));

  const UNI = { MPa: 'MPa', kPa: 'kPa', GPa: 'GPa', ksi: 'ksi', psi: 'psi', kgcm: 'kgf/cm²' };
  const UNI_TEX = { MPa: '\\mathrm{MPa}', kPa: '\\mathrm{kPa}', GPa: '\\mathrm{GPa}', ksi: '\\mathrm{ksi}', psi: '\\mathrm{psi}', kgcm: '\\mathrm{kgf/cm^2}' };

  // giro de 2θ normalizado a (-90°, 90°]
  const n90 = (t) => { let r = ((t + 90) % 180 + 180) % 180 - 90; if (r <= -90 + 1e-12) r += 180; return Math.abs(r) < 1e-12 ? 0 : r; };

  // ---------- transformación en el plano ----------
  function girar(sx, sy, txy, th) {
    const c = Math.cos(2 * th * RAD), s = Math.sin(2 * th * RAD), m = (sx + sy) / 2, a = (sx - sy) / 2;
    return { sx: m + a * c + txy * s, sy: m - a * c - txy * s, txy: -a * s + txy * c };
  }

  function secciones() {
    const pasos = [];
    let sec = null;
    return {
      pasos,
      P: (t) => { sec = { t, b: [] }; pasos.push(sec); },
      p: (s) => sec.b.push({ p: s }),
      eq: (s) => sec.b.push({ eq: s }),
    };
  }

  function criterios(S, pr, c, U, extraVM) {
    const [s1, s2, s3] = pr;
    const vm = Math.sqrt(((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2) / 2);
    const tr = s1 - s3;
    S.P('Failure criteria: Tresca and von Mises');
    S.p('They compare the state of stress with the tensile test. Tresca (maximum shear) says that the material yields when $\\tau_{\\text{max,abs}}$ reaches $f_y/2$, that is, when $\\sigma_{\\text{max}} - \\sigma_{\\text{min}} = f_y$. Von Mises (distortion energy) uses the equivalent stress $\\sigma_{VM}$. For ductile materials von Mises fits the tests better; Tresca is somewhat more conservative.');
    S.eq(X`\sigma_{\text{Tresca}} = \sigma_{\text{max}} - \sigma_{\text{min}} = ${L(s1)} - ${Lp(s3)} = ${L(tr)}\,${U}`);
    S.eq(X`\sigma_{VM} = \sqrt{\tfrac{1}{2}\left[(\sigma_1 - \sigma_2)^2 + (\sigma_2 - \sigma_3)^2 + (\sigma_3 - \sigma_1)^2\right]} = \sqrt{\tfrac{1}{2}\left[(${L(s1)} - ${Lp(s2)})^2 + (${L(s2)} - ${Lp(s3)})^2 + (${L(s3)} - ${Lp(s1)})^2\right]} = ${L(vm)}\,${U}`);
    if (extraVM) S.eq(extraVM(vm));
    let nvm = NaN, ntr = NaN;
    if (c.fy > 0) {
      nvm = c.fy / vm; ntr = c.fy / tr;
      S.p(`With the yield strength $f_y = ${L(c.fy)}\\,${U}$, the safety factor against yielding is $n = f_y/\\sigma_{\\text{eq}}$ (it passes if $n \\geq 1$, or if it exceeds the value required by your code):`);
      S.eq(X`n_{\text{Tresca}} = \frac{f_y}{\sigma_{\text{Tresca}}} = \frac{${L(c.fy)}}{${L(tr)}} = ${isFinite(ntr) ? lx(fmt(ntr, 3)) : '\\infty'}, \qquad n_{VM} = \frac{f_y}{\sigma_{VM}} = \frac{${L(c.fy)}}{${L(vm)}} = ${isFinite(nvm) ? lx(fmt(nvm, 3)) : '\\infty'}`);
      S.p(nvm >= 1 && ntr >= 1 ? 'Both criteria say that the point works in the elastic range.' : nvm >= 1 ? 'Von Mises says it holds, but Tresca, which is more conservative, says it does not.' : 'The point yields according to both criteria.');
    }
    return { vm, tr, nvm, ntr };
  }

  // ---------- tensión plana ----------
  function plano(c) {
    const { sx, sy, txy } = c;
    const th = isFinite(c.th) ? c.th : 0;
    if (![sx, sy, txy].every(isFinite)) return { err: 'Enter σx, σy and τxy as numbers.' };
    const U = UNI_TEX[c.u] || UNI_TEX.MPa;
    const abajo = c.conv !== 'arriba';
    const S = secciones(), avisos = [];
    const m = (sx + sy) / 2, a = (sx - sy) / 2, R = Math.hypot(a, txy);
    const esc = Math.max(1e-9, Math.abs(sx), Math.abs(sy), Math.abs(txy));
    const hid = R <= 1e-10 * esc;
    const s1 = m + R, s2 = m - R;
    const tp1 = hid ? 0 : n90(0.5 * Math.atan2(txy, a) / RAD);
    const tp2 = n90(tp1 + 90);
    const ts1 = n90(tp1 - 45), ts2 = n90(ts1 + 90);
    const rot = girar(sx, sy, txy, th);

    // --- 1. datos
    S.P('Data and sign convention');
    S.p('$\\sigma > 0$ is tension and $\\sigma < 0$ compression. $\\tau_{xy} > 0$ if on the face with normal $+x$ it acts toward $+y$ (and on the $+y$ face toward $+x$). The angles $\\theta$ are measured from the $x$ axis, positive counterclockwise.');
    S.eq(X`\sigma_x = ${L(sx)}\,${U}, \qquad \sigma_y = ${L(sy)}\,${U}, \qquad \tau_{xy} = ${L(txy)}\,${U}`);

    // --- 2. centro y radio
    S.P('Center and radius of the circle');
    S.eq(X`C = \sigma_{\text{avg}} = \frac{\sigma_x + \sigma_y}{2} = \frac{${L(sx)} + ${Lp(sy)}}{2} = ${L(m)}\,${U}`);
    S.eq(X`R = \sqrt{\left(\frac{\sigma_x - \sigma_y}{2}\right)^2 + \tau_{xy}^2} = \sqrt{\left(\frac{${L(sx)} - ${Lp(sy)}}{2}\right)^2 + ${Lp(txy)}^2} = \sqrt{${Lp(a)}^2 + ${Lp(txy)}^2} = ${L(R)}\,${U}`);
    S.p(`The circle passes through the point $X(\\sigma_x,\\ \\tau_{xy}) = (${L(sx)},\\ ${L(txy)})$, which represents the $x$ face, and through $Y(\\sigma_y,\\ -\\tau_{xy}) = (${L(sy)},\\ ${L(-txy)})$, the $y$ face. They are at the ends of a diameter because the $x$ and $y$ faces form $90^\\circ$ and angles are doubled on the circle.`);
    S.p(abajo
      ? 'The $\\tau$ axis is drawn positive downward (convention of Hibbeler, Gere and Beer): this way, rotating the element by an angle $\\theta$ counterclockwise is equivalent to rotating the radius by $2\\theta$ also counterclockwise.'
      : 'The $\\tau$ axis is drawn positive upward: with this convention, rotating the element by an angle $\\theta$ counterclockwise is equivalent to rotating the radius by $2\\theta$ clockwise.');

    // --- 3. principales
    S.P('Principal stresses');
    if (hid) {
      S.p('$R = 0$: the circle reduces to a point. It is a hydrostatic state in the plane: all directions are principal and there is no shear on any plane.');
      S.eq(X`\sigma_1 = \sigma_2 = C = ${L(m)}\,${U}`);
    } else {
      S.p('They are the points where the circle crosses the $\\sigma$ axis ($\\tau = 0$):');
      S.eq(X`\sigma_{1,2} = C \pm R = ${L(m)} \pm ${L(R)} \quad\Rightarrow\quad \sigma_1 = ${L(s1)}\,${U}, \qquad \sigma_2 = ${L(s2)}\,${U}`);
      if (Math.abs(a) < 1e-12 * esc) S.eq(X`\tan 2\theta_p = \frac{2\tau_{xy}}{\sigma_x - \sigma_y} = \frac{2 \cdot ${Lp(txy)}}{0} \;\Rightarrow\; 2\theta_p = \pm 90^\circ`);
      else S.eq(X`\tan 2\theta_p = \frac{2\tau_{xy}}{\sigma_x - \sigma_y} = \frac{2 \cdot ${Lp(txy)}}{${L(sx)} - ${Lp(sy)}} = ${lx(fsig(txy / a, 5))}`);
      S.p(`The tangent alone does not say which principal stress each angle leads to. Looking at the signs of the numerator (${txy >= 0 ? 'positive' : 'negative'}) and the denominator (${a >= 0 ? 'positive' : 'negative'}), as $\\operatorname{atan2}$ does, the angle that takes the $x$ face to $\\sigma_1$ is:`);
      S.eq(X`2\theta_{p1} = ${La(2 * tp1)} \quad\Rightarrow\quad \theta_{p1} = ${La(tp1)}, \qquad \theta_{p2} = \theta_{p1} ${tp2 > tp1 ? '+' : '-'} 90^\circ = ${La(tp2)}`);
      S.p(`On the circle, the radius $CX$ forms $2\\theta_{p1} = ${La(Math.abs(2 * tp1))}$ with the positive $\\sigma$ axis. Check with the transformation equation:`);
      const c2 = Math.cos(2 * tp1 * RAD), s2t = Math.sin(2 * tp1 * RAD);
      S.eq(X`\sigma_{x'}(\theta_{p1}) = \frac{\sigma_x + \sigma_y}{2} + \frac{\sigma_x - \sigma_y}{2}\cos 2\theta + \tau_{xy}\sin 2\theta = ${L(m)} + ${Lp(a)} \cdot ${Lcp(c2)} + ${Lp(txy)} \cdot ${Lcp(s2t)} = ${L(s1)}\,${U} = \sigma_1 \;\checkmark`);
      S.p('On the principal planes the shear stress is zero.');
    }
    S.eq(X`\text{Invariant: } \sigma_x + \sigma_y = ${L(sx + sy)} = \sigma_1 + \sigma_2 = ${L(s1 + s2)}\,${U}`);

    // --- 4. cortante máximo en el plano
    S.P('Maximum in-plane shear stress');
    S.p('They are the highest and lowest points of the circle: the shear stress is $\\pm R$ and the normal stress is $C$.');
    S.eq(X`\tau_{\text{max}} = R = ${L(R)}\,${U}, \qquad \sigma' = C = ${L(m)}\,${U}`);
    if (!hid) {
      S.p('The planes of maximum shear form $45^\\circ$ with the principal ones (on the circle, $90^\\circ$):');
      S.eq(X`\theta_{s} = \theta_{p1} - 45^\circ = ${La(n90(tp1 - 45))} \;(\tau_{x'y'} = +R), \qquad \theta_{s} + 90^\circ = ${La(ts2)} \;(\tau_{x'y'} = -R)`);
    }

    // --- 5. giro θ
    if (Math.abs(th) > 1e-12) {
      const c2 = Math.cos(2 * th * RAD), s2t = Math.sin(2 * th * RAD);
      S.P(X`Element rotated θ = ${Fa(th)}°`);
      S.p(`Transformation equations with $\\theta = ${La(th)}$, $2\\theta = ${La(2 * th)}$, $\\cos 2\\theta = ${Lc(c2)}$ and $\\sin 2\\theta = ${Lc(s2t)}$:`);
      S.eq(X`\sigma_{x'} = \frac{\sigma_x + \sigma_y}{2} + \frac{\sigma_x - \sigma_y}{2}\cos 2\theta + \tau_{xy}\sin 2\theta = ${L(m)} + ${Lp(a)} \cdot ${Lcp(c2)} + ${Lp(txy)} \cdot ${Lcp(s2t)} = ${L(rot.sx)}\,${U}`);
      S.eq(X`\sigma_{y'} = \frac{\sigma_x + \sigma_y}{2} - \frac{\sigma_x - \sigma_y}{2}\cos 2\theta - \tau_{xy}\sin 2\theta = ${L(m)} - ${Lp(a)} \cdot ${Lcp(c2)} - ${Lp(txy)} \cdot ${Lcp(s2t)} = ${L(rot.sy)}\,${U}`);
      S.eq(X`\tau_{x'y'} = -\frac{\sigma_x - \sigma_y}{2}\sin 2\theta + \tau_{xy}\cos 2\theta = -${Lp(a)} \cdot ${Lcp(s2t)} + ${Lp(txy)} \cdot ${Lcp(c2)} = ${L(rot.txy)}\,${U}`);
      if (!hid) {
        const d = 2 * (th - tp1);
        S.p(`With the circle: rotate the radius $CX$ by an angle $2\\theta = ${La(Math.abs(2 * th))}$ ${(th > 0) === abajo ? 'counterclockwise' : 'clockwise'} to reach $X'$. Since $X$ was at $2\\theta_{p1}$ from $\\sigma_1$, the radius $CX'$ ends up at $2(\\theta - \\theta_{p1}) = ${La(d)}$ from $\\sigma_1$:`);
        S.eq(X`\sigma_{x'} = C + R\cos 2(\theta - \theta_{p1}) = ${L(m)} + ${L(R)} \cdot ${Lcp(Math.cos(d * RAD))} = ${L(rot.sx)}, \qquad \tau_{x'y'} = -R\sin 2(\theta - \theta_{p1}) = -${L(R)} \cdot ${Lcp(Math.sin(d * RAD))} = ${L(rot.txy)}`);
      }
      S.p(`The point $Y'$, diametrically opposite, gives the $y'$ face: $(${L(rot.sy)},\\ ${L(-rot.txy)})$. Check: $\\sigma_{x'} + \\sigma_{y'} = ${L(rot.sx + rot.sy)} = \\sigma_x + \\sigma_y$.`);
    }

    // --- 6. cortante máximo absoluto
    const pr = [s1, s2, 0].sort((u, v) => v - u);
    const tabs = (pr[0] - pr[2]) / 2;
    S.P('Absolute maximum shear stress (3D)');
    S.p('In plane stress $\\sigma_z = 0$ is also a principal stress. It must be taken into account: if $\\sigma_1$ and $\\sigma_2$ have the same sign, the absolute maximum shear stress is not in the $xy$ plane but on a plane at $45^\\circ$ to the $z$ axis. Sorting the three:');
    S.eq(X`\sigma_{\text{max}} = ${L(pr[0])}, \quad \sigma_{\text{int}} = ${L(pr[1])}, \quad \sigma_{\text{min}} = ${L(pr[2])}\,${U}`);
    S.eq(X`\tau_{\text{max,abs}} = \frac{\sigma_{\text{max}} - \sigma_{\text{min}}}{2} = \frac{${L(pr[0])} - ${Lp(pr[2])}}{2} = ${L(tabs)}\,${U}`);
    const fuera = tabs > R * (1 + 1e-9) + 1e-12;
    S.p(fuera
      ? `It is larger than the maximum in-plane shear stress ($${L(R)}\\,${U}$): the large circle, which passes through $\\sigma_z = 0$, governs.`
      : 'It equals the maximum in-plane shear stress, because $\\sigma_1$ and $\\sigma_2$ have opposite signs (or one of them is zero).');
    if (fuera) avisos.push('The absolute maximum shear stress is outside the xy plane (σ1 and σ2 have the same sign and σz = 0 is the smallest or largest principal stress).');

    // --- 7. criterios
    const cr = criterios(S, pr, c, U, () => X`\text{In plane stress also: } \sigma_{VM} = \sqrt{\sigma_x^2 - \sigma_x\sigma_y + \sigma_y^2 + 3\tau_{xy}^2} = \sqrt{${Lp(sx)}^2 - ${Lp(sx)} \cdot ${Lp(sy)} + ${Lp(sy)}^2 + 3 \cdot ${Lp(txy)}^2}`);

    return {
      tipo: '2d', sx, sy, txy, th, m, a, R, s1, s2, tp1, tp2, ts1, ts2, rot, hid, pr, tabs, fuera,
      vm: cr.vm, tr: cr.tr, nvm: cr.nvm, ntr: cr.ntr, pasos: S.pasos, avisos,
    };
  }

  // ---------- autovalores (Jacobi) ----------
  function jacobi(A0) {
    const a = A0.map((r) => r.slice());
    const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const esc = Math.max(1e-300, ...a.flat().map(Math.abs));
    for (let it = 0; it < 60; it++) {
      const off = a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2;
      if (off <= (1e-30 * esc) ** 2 * 1e10 || off === 0) break;
      for (let p = 0; p < 2; p++) for (let q = p + 1; q < 3; q++) {
        if (Math.abs(a[p][q]) < 1e-300) continue;
        const t0 = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = (t0 >= 0 ? 1 : -1) / (Math.abs(t0) + Math.sqrt(t0 * t0 + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 3; k++) { const kp = a[k][p], kq = a[k][q]; a[k][p] = c * kp - s * kq; a[k][q] = s * kp + c * kq; }
        for (let k = 0; k < 3; k++) { const pk = a[p][k], qk = a[q][k]; a[p][k] = c * pk - s * qk; a[q][k] = s * pk + c * qk; }
        for (let k = 0; k < 3; k++) { const kp = V[k][p], kq = V[k][q]; V[k][p] = c * kp - s * kq; V[k][q] = s * kp + c * kq; }
      }
    }
    const r = [0, 1, 2].map((i) => ({ v: a[i][i], n: [V[0][i], V[1][i], V[2][i]] }));
    r.sort((u, w) => w.v - u.v);
    for (const e of r) { // signo: la mayor componente positiva
      let k = 0; for (let j = 1; j < 3; j++) if (Math.abs(e.n[j]) > Math.abs(e.n[k]) + 1e-9) k = j;
      if (e.n[k] < 0) e.n = e.n.map((x) => -x);
      e.n = e.n.map((x) => (Math.abs(x) < 1e-12 ? 0 : x));
    }
    return r;
  }

  // ---------- estado triaxial ----------
  function triaxial(c) {
    const { sx, sy, sz, txy, tyz, txz } = c;
    if (![sx, sy, sz, txy, tyz, txz].every(isFinite)) return { err: 'Enter the six components of the tensor as numbers.' };
    const U = UNI_TEX[c.u] || UNI_TEX.MPa;
    const S = secciones(), avisos = [];
    const T = [[sx, txy, txz], [txy, sy, tyz], [txz, tyz, sz]];
    const esc = Math.max(1e-9, ...T.flat().map(Math.abs));
    const I1 = sx + sy + sz;
    const I2 = sx * sy + sy * sz + sz * sx - txy * txy - tyz * tyz - txz * txz;
    const I3 = sx * sy * sz + 2 * txy * tyz * txz - sx * tyz * tyz - sy * txz * txz - sz * txy * txy;
    const eig = jacobi(T);
    const pr = eig.map((e) => e.v);
    const [s1, s2, s3] = pr;

    S.P('Data and sign convention');
    S.p('$\\sigma > 0$ is tension. $\\tau_{ij} > 0$ if on the face with normal $+i$ it acts toward $+j$. The stress tensor is symmetric ($\\tau_{xy} = \\tau_{yx}$, etc.):');
    S.eq(X`[\sigma] = \begin{pmatrix} \sigma_x & \tau_{xy} & \tau_{xz} \\ \tau_{xy} & \sigma_y & \tau_{yz} \\ \tau_{xz} & \tau_{yz} & \sigma_z \end{pmatrix} = \begin{pmatrix} ${L(sx)} & ${L(txy)} & ${L(txz)} \\ ${L(txy)} & ${L(sy)} & ${L(tyz)} \\ ${L(txz)} & ${L(tyz)} & ${L(sz)} \end{pmatrix}\,${U}`);

    S.P('Invariants');
    S.p('The principal stresses are the eigenvalues of the tensor: the values of $\\sigma$ for which there is a direction $\\mathbf{n}$ with $[\\sigma]\\,\\mathbf{n} = \\sigma\\,\\mathbf{n}$ (normal stress only, no shear). They come from $\\det([\\sigma] - \\sigma I) = 0$, which is written with the three invariants:');
    S.eq(X`I_1 = \sigma_x + \sigma_y + \sigma_z = ${L(sx)} + ${Lp(sy)} + ${Lp(sz)} = ${L(I1)}\,${U}`);
    S.eq(X`I_2 = \sigma_x\sigma_y + \sigma_y\sigma_z + \sigma_z\sigma_x - \tau_{xy}^2 - \tau_{yz}^2 - \tau_{xz}^2 = ${lx(fsig(I2, 6))}\,${U}^2`);
    S.eq(X`I_3 = \det[\sigma] = \sigma_x\sigma_y\sigma_z + 2\tau_{xy}\tau_{yz}\tau_{xz} - \sigma_x\tau_{yz}^2 - \sigma_y\tau_{xz}^2 - \sigma_z\tau_{xy}^2 = ${lx(fsig(I3, 6))}\,${U}^3`);

    S.P('Characteristic equation and principal stresses');
    S.eq(X`\sigma^3 - I_1\,\sigma^2 + I_2\,\sigma - I_3 = 0 \quad\Rightarrow\quad \sigma^3 - ${Lp(I1)}\,\sigma^2 + ${lx(fsig(I2, 6)).replace(/^-(.*)$/, '($&)')}\,\sigma - ${lx(fsig(I3, 6)).replace(/^-(.*)$/, '($&)')} = 0`);
    const J2 = (I1 * I1 - 3 * I2) / 3;
    const J3 = (2 * I1 ** 3 - 9 * I1 * I2 + 27 * I3) / 27;
    const hid = J2 <= 1e-12 * esc * esc;
    if (hid) {
      S.p('$J_2 = 0$: hydrostatic state. The three roots are equal, all directions are principal and there is no shear on any plane.');
      S.eq(X`\sigma_1 = \sigma_2 = \sigma_3 = \frac{I_1}{3} = ${L(I1 / 3)}\,${U}`);
    } else {
      const k3 = Math.max(-1, Math.min(1, (3 * Math.sqrt(3) / 2) * J3 / J2 ** 1.5));
      const al = Math.acos(k3) / 3;
      const rr = 2 * Math.sqrt(J2 / 3);
      S.p('The three roots are real (the tensor is symmetric). They can be found with a calculator or with the trigonometric method, which avoids trial and error:');
      S.eq(X`\sigma_m = \frac{I_1}{3} = ${L(I1 / 3)}, \qquad J_2 = \frac{I_1^2 - 3I_2}{3} = ${lx(fsig(J2, 6))}, \qquad J_3 = \frac{2I_1^3 - 9I_1 I_2 + 27 I_3}{27} = ${lx(fsig(J3, 6))}`);
      S.eq(X`\cos 3\alpha = \frac{3\sqrt{3}}{2}\,\frac{J_3}{J_2^{3/2}} = ${Lc(k3)} \quad\Rightarrow\quad \alpha = ${La(al / RAD)}, \qquad 2\sqrt{J_2/3} = ${L(rr)}`);
      S.eq(X`\sigma_1 = \sigma_m + 2\sqrt{J_2/3}\,\cos\alpha = ${L(I1 / 3)} + ${L(rr)} \cdot ${Lc(Math.cos(al))} = ${L(s1)}\,${U}`);
      S.eq(X`\sigma_2 = \sigma_m + 2\sqrt{J_2/3}\,\cos(\alpha - 120^\circ) = ${L(s2)}\,${U}, \qquad \sigma_3 = \sigma_m + 2\sqrt{J_2/3}\,\cos(\alpha + 120^\circ) = ${L(s3)}\,${U}`);
    }
    S.eq(X`\text{Check: } \sigma_1 + \sigma_2 + \sigma_3 = ${L(s1 + s2 + s3)} = I_1 \;\checkmark`);

    // direcciones
    S.P('Principal directions');
    const igual = (u, v) => Math.abs(u - v) <= 1e-7 * esc;
    if (hid) S.p('Any direction is principal.');
    else {
      S.p('For each $\\sigma_i$, solve $([\\sigma] - \\sigma_i I)\\,\\mathbf{n}_i = 0$ with $l^2 + m^2 + n^2 = 1$. The three equations are not independent: two of them and the unit length condition are enough. $l$, $m$ and $n$ are the direction cosines (cosines of the angles with $x$, $y$ and $z$).');
      eig.forEach((e, i) => {
        const rep = eig.some((o, j) => j !== i && igual(o.v, e.v));
        const M = T.map((r, k) => r.map((x, j) => (k === j ? x - e.v : x)));
        S.eq(X`\sigma_${i + 1} = ${L(e.v)}: \quad \begin{pmatrix} ${M.map((r) => r.map(L).join(' & ')).join(' \\\\ ')} \end{pmatrix}\begin{pmatrix} l \\ m \\ n \end{pmatrix} = 0 \;\Rightarrow\; \mathbf{n}_${i + 1} = \pm(${e.n.map(Lc).join(',\\ ')})`);
        const ang = e.n.map((x) => Math.acos(Math.max(-1, Math.min(1, x))) / RAD);
        S.p(`Angles of $\\mathbf{n}_${i + 1}$ with the axes: $${ang.map((x, j) => ['x', 'y', 'z'][j] + ':\\ ' + La(x)).join(',\\quad ')}$.` + (rep ? ' This principal stress is repeated: any direction in the plane formed by the repeated directions is also principal.' : ''));
      });
    }

    // círculos
    const C = [[s1, s2], [s2, s3], [s1, s3]].map(([u, v]) => ({ c: (u + v) / 2, r: (u - v) / 2 }));
    const tabs = (s1 - s3) / 2;
    S.P('Mohr\'s circles and absolute maximum shear stress');
    S.p('Each pair of principal stresses defines a circle. Any plane through the point has its pair $(\\sigma_n, \\tau_n)$ inside the large circle and outside the two small ones (shaded region).');
    S.eq(X`C_{12} = \frac{\sigma_1 + \sigma_2}{2} = ${L(C[0].c)},\ R_{12} = \frac{\sigma_1 - \sigma_2}{2} = ${L(C[0].r)} \qquad C_{23} = ${L(C[1].c)},\ R_{23} = ${L(C[1].r)} \qquad C_{13} = ${L(C[2].c)},\ R_{13} = ${L(C[2].r)}`);
    S.eq(X`\tau_{\text{max,abs}} = R_{13} = \frac{\sigma_1 - \sigma_3}{2} = \frac{${L(s1)} - ${Lp(s3)}}{2} = ${L(tabs)}\,${U}`);
    let nTau = null;
    if (!hid) {
      const n1 = eig[0].n, n3 = eig[2].n;
      nTau = [0, 1, 2].map((k) => (n1[k] + n3[k]) / Math.SQRT2);
      S.p(`It acts on the planes that form $45^\\circ$ with the directions of $\\sigma_1$ and $\\sigma_3$: normal $\\mathbf{n} = (\\mathbf{n}_1 \\pm \\mathbf{n}_3)/\\sqrt{2}$, for example $(${nTau.map(Lc).join(',\\ ')})$. On them the normal stress is $C_{13} = ${L(C[2].c)}\\,${U}$.`);
    }

    // plano oblicuo
    let pl = null;
    if (c.n && c.n.every(isFinite) && Math.hypot(...c.n) > 0) {
      const nn = Math.hypot(...c.n), n = c.n.map((x) => x / nn);
      const t = T.map((r) => r[0] * n[0] + r[1] * n[1] + r[2] * n[2]);
      const sn = t[0] * n[0] + t[1] * n[1] + t[2] * n[2];
      const tt = Math.hypot(...t), tn = Math.sqrt(Math.max(0, tt * tt - sn * sn));
      pl = { n, t, sn, tn, tt };
      S.P('Stresses on the plane with normal n');
      S.eq(X`\mathbf{n} = \frac{(${c.n.map((x) => lx(fsig(x, 5))).join(',\\ ')})}{${lx(fsig(nn, 5))}} = (${n.map(Lc).join(',\\ ')})`);
      S.eq(X`\mathbf{t} = [\sigma]\,\mathbf{n} = (${t.map(L).join(',\\ ')})\,${U}, \qquad |\mathbf{t}| = ${L(tt)}\,${U}`);
      S.eq(X`\sigma_n = \mathbf{t}\cdot\mathbf{n} = ${t.map((x, k) => Lp(x) + ' \\cdot ' + Lcp(n[k])).join(' + ')} = ${L(sn)}\,${U}`);
      S.eq(X`\tau_n = \sqrt{|\mathbf{t}|^2 - \sigma_n^2} = \sqrt{${L(tt)}^2 - ${Lp(sn)}^2} = ${L(tn)}\,${U}`);
      S.p('The point $(\\sigma_n, \\tau_n)$ falls inside the shaded region of the diagram.');
    }

    const cr = criterios(S, pr, c, U, () => X`\text{With the components: } \sigma_{VM} = \sqrt{\tfrac{1}{2}\left[(\sigma_x - \sigma_y)^2 + (\sigma_y - \sigma_z)^2 + (\sigma_z - \sigma_x)^2\right] + 3\left(\tau_{xy}^2 + \tau_{yz}^2 + \tau_{xz}^2\right)}`);

    // caras x, y, z como puntos del diagrama
    const caras = [0, 1, 2].map((i) => ({ s: T[i][i], t: Math.hypot(...T[i].filter((_, j) => j !== i)) }));
    return { tipo: '3d', T, I1, I2, I3, pr, eig, s1, s2, s3, C, tabs, nTau, hid, pl, caras, vm: cr.vm, tr: cr.tr, nvm: cr.nvm, ntr: cr.ntr, pasos: S.pasos, avisos };
  }

  // ---------- LaTeX completo para copiar ----------
  function latex(sol, titulo) {
    const out = ['% ' + titulo, '\\documentclass{article}', '\\usepackage[utf8]{inputenc}', '\\usepackage[spanish]{babel}', '\\usepackage{amsmath,amssymb}', '\\begin{document}', ''];
    const txt = (s) => s.replace(/θ/g, '$\\theta$').replace(/→/g, '$\\to$');
    for (const s of sol.pasos) {
      out.push('\\section*{' + txt(s.t) + '}');
      for (const b of s.b) {
        if (b.p) out.push(b.p.split('$').map((t, i) => (i % 2 ? t : t.replace(/(^|[^\\])%/g, '$1\\%'))).join('$') + '\n');
        else out.push('\\[ ' + b.eq + ' \\]\n');
      }
    }
    out.push('\\end{document}');
    return out.join('\n');
  }

  g.Mohr = { plano, triaxial, girar, jacobi, latex, fmt, fsig, F, n90, UNI };
})(typeof window !== 'undefined' ? window : globalThis);
