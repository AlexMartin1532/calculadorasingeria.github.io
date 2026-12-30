# Calculadoras de ingeniería paso a paso

Hice varias calculadoras con Claude para ayudarme a resolver varios tipos de problemas en ingeniería mecánica. Creo que quedaron bien así que los subo por si le vienen bien a alguien.
Web de calculadoras de ingeniería en español que explican la resolución paso a paso.
Publicada con GitHub Pages en https://calculadorasingenieria.com/

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `index.html` | Portada con una tarjeta por calculadora |
| `calculadora-vigas/` | Calculadora de vigas (`index.html`, `engine.js`, `secciones.js`) |
| `formulas-vigas/` | Tabla de fórmulas de vigas; cada caso abre la calculadora con sus datos (página sin cálculo) |
| `calculadora-celosias/` | Calculadora de celosías (`index.html`, `truss.js`) |
| `tablas-vapor-agua/` | Tablas de vapor de agua, IAPWS-IF97 (`index.html`, `if97.js`, `app.js`) |
| `ciclo-refrigeracion-r134a/` | Refrigerante R134a (`index.html`, `r134a.js`, `app.js`) |
| `ciclos-otto-diesel-brayton/` | Ciclos de aire Otto, Diesel y Brayton (`index.html`, `aire.js`, `ciclos.js`, `app.js`) |
| `circulo-de-mohr/` | Círculo de Mohr en 2D y 3D (`index.html`, `mohr.js`, `app.js`) |
| `propiedades-de-secciones/` | Secciones compuestas (`index.html`, `compuesta.js`, `app.js`; usa `calculadora-vigas/secciones.js`) |
| `calculadora-engranajes/` | Engranajes rectos y helicoidales (`index.html`, `engranajes.js`, `app.js`) |
| `trenes-de-engranajes/` | Trenes ordinarios y planetarios (`index.html`, `trenes.js`, `app.js`) |
| `vibraciones-un-grado-de-libertad/` | Vibraciones (`index.html`, `vibra.js`, `app.js`) |
| `ciclo-rankine/` | Ciclo Rankine (`index.html`, `rankine.js`, `app.js`) |
| `perdidas-de-carga-tuberias/` | Pérdidas de carga y Moody (`index.html`, `hidraulica.js`, `app.js`) |
| `punto-funcionamiento-bomba/` | Bombas y NPSH (`index.html`, `bombas.js`, `app.js`) |
| `vigas/`, `celosias/`, `vapor/`, `r134a/`, `aire/` | Redirecciones de las direcciones antiguas (no borrar) |
| `comun/` | Estilos de barra y pie (`sitio.css`), modo oscuro (`tema.js`), accesibilidad (`accesible.js`), enlace y deshacer (`extras.js`), PDF (`informe.js`), fórmulas (`teoria.js`, `ecuaciones.js`), fuentes y KaTeX |
| `en/` | Web en inglés. **Generada: no editar a mano** (ver «Otros idiomas») |
| `herramientas/idiomas/` | Generador de las versiones traducidas y sus diccionarios |
| `404.html`, `sitemap.xml`, `robots.txt` | Página de error y archivos para buscadores |

## Añadir una calculadora nueva

1. Crear la carpeta `nombre/` con su `index.html` y sus scripts.
2. En su `<head>`, enlazar `../comun/sitio.css` y `../comun/favicon.svg`, y poner `description` (150 caracteres como mucho), `og:*` y el bloque `application/ld+json` de otra calculadora con sus datos.
3. Copiar la barra superior (`.sitebar`) y el pie (`.sitepie`) de otra calculadora.
4. Añadir su tarjeta en `index.html`, su enlace en el menú de todas las páginas (dentro de su materia) y su URL en `sitemap.xml`.
5. Añadir su clave de `localStorage` (acabada en `-v1`) a la tabla de `legal/index.html`.
6. Regenerar los otros idiomas (abajo).

Todo es HTML, CSS y JavaScript estático: la web en español no se compila.

## Otros idiomas

El español es el original. Las páginas de `en/` salen de las españolas y de los diccionarios de `herramientas/idiomas/en/` (texto en español → texto en inglés), así que el cálculo es el mismo código en todos los idiomas.

Después de cambiar una página o un script en español:

```
cd herramientas/idiomas && npm install   # solo la primera vez
node generar.js --faltan                 # regenera y lista los textos sin traducir
node generar.js --comprobar              # falla si falta algo por traducir o por regenerar
```

- **Traducir otra calculadora:** añadir su carpeta y su dirección en inglés a `paginas` en `en/idioma.json`, ejecutar `--faltan` y escribir las traducciones en `en/<carpeta>.json` (los textos comunes, en `en/comun.json`). `null` deja el texto como está. `${0}` y `<0>` son los huecos y enlaces del original. Mientras no se traduce, los enlaces en inglés llevan a la página española con la marca «(ES)».
- **Palabras que también son nombres internos** (`sal`, `hueco`…): usar la clave `html|palabra`. Se aplica a los textos, pero no a las cadenas de los scripts que son solo esa palabra. Un trozo suelto como `' y '` se traduce con sus espacios en la clave.
- **En los scripts en español:** escribir frases enteras (`cond ? 'Respuesta total' : 'Respuesta libre'`, no pegar trozos) y no decidir nada según un texto visible, porque cambia con el idioma.
- `node generar.js --faltan --dudas` lista además las palabras sueltas de los scripts que no se han traducido, por si alguna se ve en la página.
- **Otro idioma:** crear su carpeta con `idioma.json` y sus diccionarios. El generador pone los `hreflang`, el botón de idioma y el sitemap.
- Capturas con texto: si existe `comun/vistas/<idioma>/<nombre>`, se usa esa.
- En inglés los números llevan punto decimal, `1,000` se lee como mil y los datos guardados usan una clave aparte acabada en `-en`.
