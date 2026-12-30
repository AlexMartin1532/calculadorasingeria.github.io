// Genera la web en otros idiomas a partir de las páginas en español y de un diccionario.
//   node generar.js            escribe las páginas y avisa de los textos que faltan
//   node generar.js --faltan   además, los lista todos con su número
//   node generar.js --comprobar no escribe nada; falla si algo está sin traducir o sin regenerar
// Cada idioma tiene su carpeta: <idioma>/idioma.json (direcciones y ajustes) y un diccionario por página.
const fs = require('fs'), path = require('path'), acorn = require('acorn');
const RAIZ = path.join(__dirname, '../..'), WEB = 'https://calculadorasingenieria.com/';
const COMPROBAR = process.argv.includes('--comprobar'), LISTAR = process.argv.includes('--faltan');
const leer = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
let cambios = [];
function escribir(f, s) {
  const p = path.join(RAIZ, f);
  if (fs.existsSync(p) && fs.readFileSync(p, 'utf8') === s) return;
  cambios.push(f);
  if (!COMPROBAR) { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); }
}

const idiomas = fs.readdirSync(__dirname).filter((d) => fs.existsSync(path.join(__dirname, d, 'idioma.json')))
  .map((d) => ({ id: d, ...JSON.parse(fs.readFileSync(path.join(__dirname, d, 'idioma.json'), 'utf8')) }));

// ---------- textos ----------
const ETIQ = /<!--[\s\S]*?-->|<\/?[a-zA-Z](?:"[^"]*"|'[^']*'|[^'">])*>/g;
const ENLINEA = /^<\/?(b|strong|i|em|sub|sup|a|span|small|br|code)\b/i;
const ATRIB = /(\s(?:alt|title|aria-label|placeholder)=")([^"]*)(")/g;

// ¿Queda español en este texto? (para avisar de lo que falta)
function enEspanol(s, esJS) {
  const t = s.replace(ETIQ, ' ').replace(/<\d+>/g, ' ').replace(/\$\{\d+\}/g, ' ').replace(/&\w+;/g, ' ').replace(/\\(?:text|textbf|mathrm|operatorname)\b/g, ' ').replace(/\\[a-zA-Z]+/g, ' ');
  if (!esJS && (/\b(de|en|el|la|es|se|no|al|o|si)\b/.test(t) || /(^|\s)y(\s|$)/.test(s.replace(ETIQ, '')) || /\d,\d/.test(t))) return true;
  const pal = t.match(/[A-Za-zÀ-ÿ]{3,}/g);
  if (!pal) return false;
  if (!esJS) return true;
  if (/[áéíóúñ¿¡«»]/i.test(t)) return true;
  if (/^\s*[.#@/](?=[\w.#/-])|--|\bvar\(|https?:|[a-z-]+:[^\s]|!important/.test(t) && !/\\text/.test(s)) return false;
  const u = t.replace(/\$[^$]*\$/g, ' ');
  return /\b(de|en|la|el|los|las|con|por|para|una?|sin|del|al|no|es|se)\b/.test(u) || /[A-Za-z]{2,} [a-z]{2,}/.test(u) || /(^|[.:]\s)\s*[A-Z][a-z]{2,}/.test(u) || /\\text\{[^}]*[a-z]{3}/.test(s);
}

class Traductor {
  constructor(idi, pagina) {
    this.idi = idi; this.pagina = pagina; this.faltan = []; this.dudas = new Set(); this.usados = new Set();
    const d = (f) => { const p = path.join(__dirname, idi.id, f + '.json'); return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; };
    this.dic = { ...d('comun'), ...d(pagina) };
  }
  auto(s) { for (const [a, b] of this.idi.reglas) s = s.replace(new RegExp(a, 'g'), b); return s; }
  // Un trozo de texto: con su traducción o, si no la hay, con las reglas automáticas
  trozo(s, esJS) {
    const k = s.trim();
    if (!k) return s;
    // «html|palabra»: no se aplica cuando la palabra es una cadena entera de un script, porque ahí es un nombre interno
    if ((!esJS || k !== this.entera) && Object.hasOwn(this.dic, 'html|' + k)) { this.usados.add('html|' + k); return s.replace(k, () => this.dic['html|' + k] ?? k); }
    if (Object.hasOwn(this.dic, k)) { this.usados.add(k); return s.replace(k, () => this.dic[k] ?? k); }
    const a = this.auto(s);
    if (enEspanol(a, esJS)) this.faltan.push(k);
    else if (esJS && /^[^\wÀ-ÿ]*[a-zÀ-ÿ]{2,}[^\wÀ-ÿ]*$/i.test(k.replace(/\$\{\d+\}/g, ''))) this.dudas.add(k);
    return a;
  }
  tex(s) { return this.trozoTex(s); }
  trozoTex(s) {
    if (Object.hasOwn(this.dic, s)) { this.usados.add(s); return this.dic[s] ?? s; }
    return this.auto(s).replace(/\\text\{([^{}]*[A-Za-zÀ-ÿ]{3}[^{}]*)\}/g, (m, t) => /^(max|min|kPa|MPa|GPa|bar|rad|mm|rpm|adm|yd)$/.test(t.trim()) ? m : '\\text{' + this.trozo(t, false) + '}');
  }
  // Texto con etiquetas (página o cadena de un script)
  html(s, esJS) {
    this.entera = s.trim();
    const fijos = [];
    const guardar = (x) => { fijos.push(x); return `\u0001${fijos.length - 1}\u0002`; };
    // fórmulas: se traducen aparte
    s = s.replace(/<(span|div)((?:"[^"]*"|[^">])*?)\sdata-tex="([^"]*)"((?:"[^"]*"|[^">])*)>([\s\S]*?)<\/\1>/g, (m, e, a, tex, b, dentro) => {
      const resp = this.auto(dentro).replace(/(\d),(\d)/g, '$1.$2');
      const pal = enEspanol(resp.replace(/\b(max|min|kPa|MPa|GPa|bar|rad|cos|sin|tan|adm|gal|rpm)\b/g, ''), false);
      return guardar(`<${e}${a} data-tex="${this.tex(tex)}"${b}>${pal ? this.trozo(resp, false) : resp}</${e}>`);
    });
    const piezas = []; let i = 0;
    s.replace(ETIQ, (m, p) => { piezas.push(s.slice(i, p), m); i = p + m.length; }); piezas.push(s.slice(i));
    const attr = (t) => (this.idi.punto ? t.replace(/(\svalue="-?\d+),(\d+")/g, '$1.$2') : t).replace(ATRIB, (m, a, v, z) => a + this.con(v, [], fijos, esJS) + z);
    let sal = '', seg = '', tags = [];
    const cerrar = () => { sal += this.con(seg, tags, fijos, esJS); seg = ''; tags = []; };
    piezas.forEach((p, j) => {
      if (j % 2 === 0) { seg += p; return; }
      const linea = ENLINEA.test(p) && !/class="k"/.test(p);
      const pegado = /^<[a-z]\w*\s/i.test(p) && /<\/\w+>$/.test(seg) || (/^<[a-z]/i.test(p) && /<\/(a|small)>(\n\s*)?$/.test(seg));
      if (!linea) { cerrar(); sal += attr(p); return; }
      if (pegado) cerrar();
      if (/^<\w+\s/.test(p) || /^<br/.test(p)) { tags.push(attr(p)); seg += `<${tags.length - 1}>`; } else seg += p;
    });
    cerrar();
    for (let n = 0; n < 3; n++) sal = sal.replace(/\u0001(\d+)\u0002/g, (m, k) => fijos[+k]);
    return sal;
  }
  // Traduce un trozo que puede llevar etiquetas en línea (<0>) y huecos
  con(seg, tags, fijos, esJS) {
    if (!seg.trim()) return seg.replace(/<(\d+)>/g, (m, k) => tags[+k]);
    // quita las etiquetas que envuelven todo el trozo
    let a = '', z = '', m;
    for (;;) {
      if ((m = /^\s+/.exec(seg))) { a += m[0]; seg = seg.slice(m[0].length); }
      if ((m = /\s+$/.exec(seg))) { z = m[0] + z; seg = seg.slice(0, -m[0].length); }
      const ab = /^<(\d+|[a-z]\w*)>/i.exec(seg);
      if (ab && !/^<br/.test(tags[+ab[1]] || '')) {
        const nombre = /^\d/.test(ab[1]) ? /^<(\w+)/.exec(tags[+ab[1]])[1] : ab[1];
        const fin = seg.indexOf(`</${nombre}>`);
        if (fin >= 0 && fin + nombre.length + 3 === seg.length) { a += ab[0]; z = `</${nombre}>` + z; seg = seg.slice(ab[0].length, fin); continue; }
        if (fin < 0) { a += ab[0]; seg = seg.slice(ab[0].length); continue; }
      }
      const ci = /^<\/\w+>/.exec(seg); if (ci) { a += ci[0]; seg = seg.slice(ci[0].length); continue; }
      const cf = /<\/(\w+)>$/.exec(seg);
      if (cf && !new RegExp(`<${cf[1]}[ >]`).test(seg.replace(/<(\d+)>/g, (q, k) => tags[+k]))) { z = cf[0] + z; seg = seg.slice(0, -cf[0].length); continue; }
      break;
    }
    // numera los huecos y las etiquetas desde 0 dentro del trozo
    const h = [], t = [];
    const k = seg.replace(/\u0001(\d+)\u0002/g, (q) => { h.push(q); return '${' + (h.length - 1) + '}'; }).replace(/<(\d+)>/g, (q, n) => { t.push(tags[+n]); return `<${t.length - 1}>`; });
    const r = this.trozo(k, esJS).replace(/\$\{(\d+)\}/g, (q, n) => h[+n] ?? q).replace(/<(\d+)>/g, (q, n) => t[+n] ?? q);
    const pon = (x) => x.replace(/<(\d+)>/g, (q, n) => tags[+n]);
    return pon(a) + r + pon(z);
  }
  // Un script: solo cambian las cadenas de texto
  js(src) {
    const arbol = acorn.parse(src, { ecmaVersion: 'latest' }), idi = this.idi, yo = this;
    const cita = (v, q) => q + v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\r/g, '\\r').split(q).join('\\' + q) + q;
    const hijos = (n) => { const r = []; for (const k in n) { const v = n[k]; if (Array.isArray(v)) v.forEach((x) => x && x.type && r.push(x)); else if (v && typeof v.type === 'string') r.push(v); } return r.sort((x, y) => x.start - y.start); };
    const lit = (n) => n && n.type === 'Literal' && typeof n.value === 'string' ? n.value : null;
    const copia = (n, esp) => { let s = '', i = n.start; for (const h of hijos(n)) { if (h.start < i) continue; s += src.slice(i, h.start) + (esp && esp.has(h) ? esp.get(h) : gen(h)); i = h.end; } return s + src.slice(i, n.end); };
    function gen(n) {
      if (n.type === 'Literal' && typeof n.value === 'string') {
        if (idi.punto && /^[-−]?\d+,\d+$/.test(n.value)) return cita(n.value.replace(',', '.'), src[n.start]); // datos de los ejemplos
        if (idi.literales && Object.hasOwn(idi.literales, n.value)) return cita(idi.literales[n.value], src[n.start]);
        if (/^[a-z0-9]+-v\d$/.test(n.value)) return cita(n.value + '-' + idi.id, src[n.start]); // datos guardados: aparte en cada idioma
        const t = n.value !== n.value.trim() && Object.hasOwn(yo.dic, n.value) ? yo.dic[n.value] : yo.html(n.value, true); // « y » y similares, con sus espacios
        return t === n.value ? src.slice(n.start, n.end) : cita(t, src[n.start]);
      }
      if (n.type === 'TaggedTemplateExpression') return gen(n.tag) + src.slice(n.tag.end, n.quasi.start) + gen({ ...n.quasi, crudo: true });
      if (n.type === 'TemplateLiteral') {
        const orig = n.quasis.map((q, i) => (n.crudo ? q.value.raw : q.value.cooked) + (i < n.expressions.length ? `\u0003${i}\u0004` : '')).join('');
        // los huecos entran como «fijos» para que se puedan cambiar de orden
        const t = yo.plantilla(orig);
        const ex = n.expressions.map(gen);
        return '`' + (n.crudo ? t : t.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')).replace(/\u0003(\d+)\u0004/g, (m, i) => '${' + ex[+i] + '}') + '`';
      }
      if (n.type === 'CallExpression' && n.callee.property && n.callee.property.name === 'replace' && n.arguments.length === 2 && idi.punto) {
        const [x, y] = n.arguments.map(lit);
        const g = n.arguments[0].regex; // comas de un número ya escrito en LaTeX: en inglés no quedan
        if (g && g.pattern === ',' && y === '{,}') return copia(n, new Map([[n.arguments[1], "'{,}'"]]));
        if (x === '.' && y === ',') return copia(n, new Map([[n.arguments[1], "'.'"]]));
        // al leer un número, «1,000» son mil y no uno
        if (x === ',' && y === '.') return gen(n.callee.object) + ".replace(/^\\s*[-−]?[1-9]\\d{0,2}(,\\d{3})+(?=\\.|\\s*$)/, function (m) { return m.replace(/,/g, ''); }).replace(',', '.')";
      }
      if (n.type === 'Property' && !n.computed && n.key.type === 'Literal') return src.slice(n.start, n.key.end) + src.slice(n.key.end, n.value.start) + gen(n.value);
      return copia(n);
    }
    return src.slice(0, arbol.start) + gen(arbol) + src.slice(arbol.end);
  }
  plantilla(s) {
    // \u0003n\u0004 (huecos del script) se tratan como \u0001 fijos, que ya admite con()
    const h = [];
    const t = this.htmlHuecos(s.replace(/\u0003(\d+)\u0004/g, (m) => { h.push(m); return `\u0005${h.length - 1}\u0006`; }));
    return t.replace(/\u0005(\d+)\u0006/g, (m, i) => h[+i]);
  }
  htmlHuecos(s) {
    const viejo = this.con;
    this.con = (seg, tags, fijos, esJS) => {
      const h = [];
      // cada hueco pasa a ser un fijo temporal
      const base = fijos.length;
      seg = seg.replace(/\u0005\d+\u0006/g, (m) => { h.push(m); fijos.push(m); return `\u0001${base + h.length - 1}\u0002`; });
      return viejo.call(this, seg, tags, fijos, esJS);
    };
    try { return this.html(s, true); } finally { delete this.con; }
  }
}

// ---------- páginas ----------
const DIRS = fs.readdirSync(RAIZ).filter((d) => fs.existsSync(path.join(RAIZ, d, 'index.html')));
function salida(idi, ruta) { // dónde queda en este idioma un archivo de la web en español; null si no se traduce
  const [dir, ...resto] = ruta.split('/');
  if (ruta === '' || ruta === 'index.html') return `${idi.id}/${ruta}`;
  if (/^comun\/vistas\/[^/]+$/.test(ruta)) { const v = `comun/vistas/${idi.id}/${resto[1]}`; return fs.existsSync(path.join(RAIZ, v)) ? v : null; } // capturas con texto
  if (dir === 'comun') return idi.comun.includes(resto.join('/')) ? `${idi.id}/${ruta}` : null;
  if (idi.paginas[dir] && (!resto[0] || /\.js$|^index\.html$/.test(resto[0]))) return `${idi.id}/${idi.paginas[dir]}/${resto.join('/')}`;
  return null;
}
const url = (idi, dir) => WEB + (idi ? salida(idi, dir ? dir + '/' : '') : dir ? dir + '/' : '');
const con = (dir) => idiomas.filter((i) => !dir || i.paginas[dir]);
const relativo = (desde, a) => { let r = path.posix.relative(desde, a) || '.'; if (a.endsWith('/') || a === '') r += '/'; return r; };

// Marcas que relacionan las versiones de una página: hreflang en <head> y el botón de idioma en la barra
function marcas(html, dir, actual) {
  const l = con(dir);
  html = html.replace(/<link rel="alternate" hreflang="[^>]*>\n/g, '').replace(/<a class="idioma"[^>]*>[^<]*<\/a>/g, '');
  if (!l.length) return html;
  const alt = [['es', url(null, dir)], ...l.map((i) => [i.id, url(i, dir)])];
  alt.push(['x-default', url(l.find((i) => i.id === 'en') || null, dir)]);
  html = html.replace(/(<link rel="canonical"[^>]*>\n)/, (m) => m + alt.map(([h, u]) => `<link rel="alternate" hreflang="${h}" href="${u}">\n`).join(''));
  const aqui = actual ? salida(actual, dir ? dir + '/' : '') : dir ? dir + '/' : '';
  const otros = [...(actual ? [['es', 'Español', dir ? dir + '/' : '']] : []), ...l.filter((i) => i !== actual).map((i) => [i.id, i.nombre, salida(i, dir ? dir + '/' : '')])];
  return html.replace(/<\/nav>(?=<\/div><\/div>)/, () => '</nav>' + otros.map(([h, n, r]) => `<a class="idioma" href="${relativo(aqui || '.', r)}" hreflang="${h}" lang="${h}">${n}</a>`).join(''));
}

function traducirPagina(idi, dir, tr) {
  const src = dir ? dir + '/index.html' : 'index.html', dest = salida(idi, src);
  const base = dir ? dir + '/' : '', aqui = path.posix.dirname(dest);
  const guardados = [];
  const guardar = (x) => { guardados.push(x); return `<!--G${guardados.length - 1}-->`; };
  const enlaces = (h) => h.replace(/(<(a|link|script|img)\b(?:"[^"]*"|[^">])*?\s(?:href|src)=")([^"]*)("(?:"[^"]*"|[^">])*>)/g, (m, a, tag, u, z) => {
    if (/^(#|[a-z]+:|\/)/.test(u)) return m;
    const [, r, cola] = /^([^?#]*)(.*)$/.exec(u);
    let abs = path.posix.normalize(base + r).replace(/^\.\/?$/, ''); if (abs === '.') abs = '';
    const s = salida(idi, abs);
    const marca = tag === 'a' && s === null && DIRS.includes(abs.split('/')[0]) ? ' hreflang="es"' : '';
    return a + relativo(aqui, s ?? abs) + cola + z.replace(/"/, () => '"' + marca);
  });
  let h = leer(src);
  h = marcas(h, null, null).replace(/<a class="idioma"[^>]*>[^<]*<\/a>/g, ''); // se ponen al final
  h = h.replace(/<link rel="alternate" hreflang="[^>]*>\n/g, '');
  h = h.replace(/<style>[\s\S]*?<\/style>/g, guardar);
  h = h.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (m, j) => {
    const rec = (v, k) => {
      if (Array.isArray(v)) return v.map((x) => rec(x, k));
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([q, x]) => [q, rec(x, q)]));
      if (typeof v !== 'string' || k[0] === '@' && k !== '@id') return v;
      if (k === 'inLanguage') return idi.id;
      if (v.startsWith(WEB)) { const [, r, c] = /^([^#]*)(.*)$/.exec(v.slice(WEB.length)); const s = c === '#autor' ? null : salida(idi, r); return WEB + (s ?? r) + c; }
      return /^(name|alternateName|description|learningResourceType|about|text|headline)$/.test(k) ? tr.trozo(v, false) : v;
    };
    return guardar(`<script type="application/ld+json">${JSON.stringify(rec(JSON.parse(j), ''))}</script>`);
  });
  h = h.replace(/<script>([\s\S]*?)<\/script>/g, (m, c) => guardar('<script>' + tr.js(c) + '</script>'));
  h = h.replace(/(<meta (?:name="description"|property="og:(?:title|description|image:alt)") content=")([^"]*)"/g, (m, a, t) => a + tr.trozo(t, false) + '"');
  h = h.replace('<html lang="es">', `<html lang="${idi.id}">`).replace('content="es_ES"', `content="${idi.og}"`)
    .replace(/(<link rel="canonical" href="|<meta property="og:url" content=")[^"]*/g, (m, a) => a + url(idi, dir));
  h = h.replace(/(<meta property="og:image" content=")([^"]*)/g, (m, a, u) => { const r = u.slice(WEB.length); return a + WEB + (salida(idi, r) ?? r); });
  h = enlaces(h);
  h = tr.html(h, false);
  h = h.replace(/<!--G(\d+)-->/g, (m, k) => guardados[+k]);
  h = marcas(h, dir, idi).replace('<html ', () => `<!-- Página generada desde /${src} con herramientas/idiomas: no editar a mano -->\n<html `);
  escribir(dest, h);
}

let malos = 0, urls = [];
const orden = ['', ...leer('sitemap.xml').match(/<loc>[^<]*/g).map((x) => x.slice(5 + WEB.length).replace(/\/$/, '')).filter((d) => d && fs.existsSync(path.join(RAIZ, d, 'index.html')) && !idiomas.some((i) => d === i.id || d.startsWith(i.id + '/')))];
for (const idi of idiomas) {
  const lista = [];
  const revisar = (tr, n) => { const f = [...new Set(tr.faltan)]; malos += f.length; lista.push([n, f]); if (process.argv.includes('--dudas')) console.log(n, 'dudas:', [...tr.dudas].join(' | ')); };
  const tc = new Traductor(idi, 'comun');
  for (const f of idi.comun) escribir(`${idi.id}/comun/${f}`, `// Generado desde /comun/${f} con herramientas/idiomas: no editar a mano\n` + tc.js(leer('comun/' + f)));
  revisar(tc, 'comun');
  for (const dir of ['', ...Object.keys(idi.paginas)]) {
    const tr = new Traductor(idi, dir || 'portada');
    traducirPagina(idi, dir, tr);
    if (dir) for (const f of fs.readdirSync(path.join(RAIZ, dir)).filter((x) => /\.js$/.test(x))) escribir(salida(idi, `${dir}/${f}`), `// Generado desde /${dir}/${f} con herramientas/idiomas: no editar a mano\n` + tr.js(leer(`${dir}/${f}`)));
    revisar(tr, dir || 'portada');
  }
  for (const [n, f] of lista) if (f.length) { console.log(`${idi.id} · ${n}: faltan ${f.length} textos`); if (LISTAR) f.forEach((x, i) => console.log(`${i}|${JSON.stringify(x).slice(1, -1)}`)); }
}
for (const dir of ['', ...DIRS]) if (!idiomas.some((i) => i.id === dir)) { const f = dir ? dir + '/index.html' : 'index.html', h = leer(f); if (/rel="canonical"/.test(h) && /class="sitebar"/.test(h)) escribir(f, marcas(h, dir, null)); }
// sitemap: las páginas en español tal como están y, detrás, las de cada idioma con la misma fecha
{
  const es = leer('sitemap.xml').split('\n').filter((l) => !idiomas.some((i) => l.includes(`${WEB}${i.id}/`)));
  const nuevas = idiomas.flatMap((i) => orden.filter((d) => !d || i.paginas[d]).map((d) => es.find((l) => l.includes(`<loc>${url(null, d)}</loc>`)).replace(url(null, d), url(i, d))));
  es.splice(es.findIndex((l) => l.includes('</urlset>')), 0, ...nuevas);
  escribir('sitemap.xml', es.join('\n'));
}
console.log(COMPROBAR ? (cambios.length ? 'Sin regenerar: ' + cambios.join(', ') : 'Todo al día') : `${cambios.length} archivos escritos`);
if (COMPROBAR && (malos || cambios.length)) process.exit(1);
