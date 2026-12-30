// Generado desde /comun/interfaz.js con herramientas/idiomas: no editar a mano
// Cabecera y navegación comunes a las calculadoras (lo carga tema.js):
// botones de ayuda, ejemplos a la vista y saltos entre partes en el móvil.
(function () {
  var $ = function (id) { return document.getElementById(id); };

  // «Cómo se usa» y «Glosario» abren su bloque debajo de la cabecera
  function ayuda() {
    var bs = [].slice.call(document.querySelectorAll('[data-abre]'));
    bs.forEach(function (b) {
      var d = $(b.dataset.abre);
      if (!d) { b.hidden = true; return; }
      var pinta = function () { b.setAttribute('aria-expanded', String(d.open)); };
      b.addEventListener('click', function () {
        var abrir = !d.open;
        bs.forEach(function (o) { var x = $(o.dataset.abre); if (x) x.open = false; });
        d.open = abrir;
      });
      d.addEventListener('toggle', function () {
        pinta();
        // si se cierra desde el propio bloque, el foco no se pierde
        if (!d.open && d.contains(document.activeElement)) b.focus();
      });
      d.querySelector('summary').addEventListener('click', function () { if (d.open) setTimeout(function () { b.focus(); }); });
      if (location.hash === '#' + d.id) d.open = true;
      pinta();
    });
  }

  // Cada opción de la lista de ejemplos, como un botón
  function ejemplos() {
    var sel = $('ej'), caja = $('ejemplos');
    if (!sel || !caja) return;
    var firma = '', activo = ''; // el último pulsado, hasta que se toca algún dato
    function hacer() {
      var ops = [].filter.call(sel.options, function (o) { return o.value; });
      var f = ops.map(function (o) { return o.value + o.text; }).join('|');
      if (f === firma) return;
      firma = f; caja.textContent = '';
      caja.setAttribute('role', 'group'); caja.setAttribute('aria-label', 'Examples');
      var t = document.createElement('span'); t.textContent = 'Examples'; caja.appendChild(t);
      ops.forEach(function (o) {
        var b = document.createElement('button');
        b.type = 'button'; b.dataset.ej = o.value; b.textContent = o.text;
        b.addEventListener('click', function () {
          sel.value = activo = o.value;
          sel.dispatchEvent(new Event('input', { bubbles: true }));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          marcar();
        });
        caja.appendChild(b);
      });
    }
    function marcar() {
      hacer();
      [].forEach.call(caja.querySelectorAll('button'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.ej === (sel.value || activo))); });
    }
    marcar();
    new MutationObserver(marcar).observe(sel, { childList: true, subtree: true });
    var soltar = function (e) {
      var t = e.target;
      if (!e.isTrusted || !t.closest || t.closest('#ejemplos')) return;
      if (e.type === 'input' ? t.closest('#datos') : e.type === 'keydown' ? (e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key) : t.closest('#datos button,.hist button,#probar,.volver')) activo = '';
    };
    ['input', 'click', 'keydown'].forEach(function (e) { document.addEventListener(e, soltar, true); });
    // la página cambia la lista por su cuenta (al editar un dato, deshacer o abrir un enlace)
    ['input', 'change', 'click', 'keyup'].forEach(function (e) { document.addEventListener(e, function () { setTimeout(marcar); }); });
    setTimeout(marcar, 300);
  }

  function saltos() {
    var nav = document.querySelector('.saltos');
    if (!nav) return;
    var l = [].slice.call(nav.querySelectorAll('a')), suave = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    nav.addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (!a) return;
      var d = document.querySelector(a.getAttribute('href')); if (!d) return;
      e.preventDefault(); // sin tocar la dirección: el «#p=…» de los enlaces compartidos usa el mismo sitio
      if (d.tagName === 'DETAILS') d.open = true;
      d.scrollIntoView({ behavior: suave, block: 'start' });
      if (!d.hasAttribute('tabindex')) d.tabIndex = -1;
      d.focus({ preventScroll: true });
    });
    var pend = false;
    function ver() {
      pend = false;
      if (!nav.offsetParent && getComputedStyle(nav).display === 'none') return;
      var mejor = null, y0 = -1e9;
      l.forEach(function (a) {
        var d = document.querySelector(a.getAttribute('href')); if (!d) return;
        var y = d.getBoundingClientRect().top;
        if (y < innerHeight * 0.35 && y > y0) { y0 = y; mejor = a; }
      });
      l.forEach(function (a) { if (a === mejor) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    }
    addEventListener('scroll', function () { if (!pend) { pend = true; requestAnimationFrame(ver); } }, { passive: true });
    ver();
  }

  function empezar() { ayuda(); ejemplos(); saltos(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', empezar); else empezar();
})();
