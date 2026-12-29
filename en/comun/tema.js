// Generado desde /comun/tema.js con herramientas/idiomas: no editar a mano
// Tema claro por defecto; el botón de la esquina superior cambia a oscuro y se recuerda.
(function () {
  var r = document.documentElement, t = 'light';
  try { t = localStorage.getItem('tema') || 'light'; } catch (_) {}
  r.dataset.theme = t;
  // ayudas de teclado y lectores de pantalla, en todas las páginas
  // y cabecera, ejemplos y navegación de las calculadoras
  var base = document.currentScript.src;
  ['accesible.js', 'interfaz.js'].forEach(function (f) { var a = document.createElement('script'); a.src = new URL(f, base); document.head.appendChild(a); });
  function boton() {
    var bar = document.querySelector('.sitebar .wrap');
    if (!bar || bar.querySelector('.tema')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'tema';
    function pinta() {
      var osc = r.dataset.theme === 'dark';
      b.innerHTML = osc ? '<span aria-hidden="true">☀</span><span class="tx"> Light</span>' : '<span aria-hidden="true">☾</span><span class="tx"> Dark</span>';
      b.setAttribute('aria-label', osc ? 'Switch to light mode' : 'Switch to dark mode');
    }
    b.addEventListener('click', function () {
      r.dataset.theme = r.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('tema', r.dataset.theme); } catch (_) {}
      pinta();
    });
    pinta(); bar.appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boton); else boton();
})();
