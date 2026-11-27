/*
 * Intranet ABIES — En qué entorno se está y dónde vive cada cosa.
 *
 * Producción es la página publicada (GitHub Pages de la cuenta de Alberto, que
 * es de quien es el código). Los DATOS van en la organización de GitHub de
 * ABIES, en repositorios privados:
 *
 *   datos-llaves   accesos.json: quién tiene qué llave y qué token (solo lo escribe la Administración)
 *   datos-comun    lo común (cifrado) y el llavero de cada persona (personas/<usuario>.json)
 *   datos-socios   los socios, sus cuotas y las solicitudes, cifrados
 *   datos-buzon    lo que llega cifrado del formulario de alta de la web
 *
 * Cualquier otra dirección (localhost…) es desarrollo, y en desarrollo nada
 * habla con GitHub: tools/dev/servidor.py hace de GitHub con datos de prueba.
 */
(function (raiz) {
  "use strict";
  var WA = (raiz.WA = raiz.WA || {});

  // ── Lo que hay que poner cuando exista la organización de ABIES ──────────
  var PRODUCCION = "acasadovadillo.github.io";   // dónde se publica la página
  // Dónde van los datos. De momento, para probar de verdad, en la cuenta de
  // Alberto; cuando exista la organización de ABIES, se cambia aquí.
  var ORGANIZACION = "acasadovadillo";

  var prod = location.hostname === PRODUCCION;

  WA.Entorno = {
    prod: prod,
    nombre: prod ? "produccion" : "desarrollo",
    api: prod ? "https://api.github.com" : location.origin + "/__dev/api",
    organizacion: prod ? ORGANIZACION : "dev",
    /** El repositorio de cada cosa: «llaves», «comun», «socios»… */
    repo: function (id) {
      var nombre = "datos-" + id;
      return prod ? { owner: ORGANIZACION, repo: nombre, branch: "main" } : { owner: "dev", repo: nombre + "-dev", branch: "main" };
    },
    /** Lo de este dispositivo va con este prefijo (la página comparte dirección con otras apps de la misma cuenta). */
    prefijo: "abies_intranet_",
  };

  if (!prod && typeof document !== "undefined") {
    document.documentElement.setAttribute("data-entorno", "desarrollo");
    document.addEventListener("DOMContentLoaded", function () {
      var b = document.createElement("div");
      b.className = "banda-entorno";
      b.textContent = "DESARROLLO · datos de prueba";
      document.body.appendChild(b);
    });
  }
})(typeof self !== "undefined" ? self : this);
