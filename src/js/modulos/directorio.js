/*
 * Intranet ABIES — Módulo «Directorio»: quién es quién en la intranet.
 *
 * Lo ven todos. Sale de accesos.json (el directorio va cifrado con la llave de
 * «comun»), así que solo lo cambia la Administración.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc, P = WA.Permisos;

  async function pintar(cont) {
    var gente = WA.Sesion.directorio(), demo = WA.Sesion.modo === "demostración";
    var deps = {};
    gente.forEach(function (p) {
      (p.papeles || []).forEach(function (x) { if (x.departamento) (deps[x.departamento] = deps[x.departamento] || []).push(p); });
    });
    var junta = gente.filter(function (p) { return (p.papeles || []).some(function (x) { return x.papel !== "Coordinación"; }); });
    var fila = function (p) {
      return "<li><span class=\"avatar\" aria-hidden=\"true\">" + esc(WA.App.iniciales(p.nombre)) + "</span><div><strong>" + esc(p.nombre) + "</strong>" +
        '<span class="detalle">' + esc(P.textoPapeles(p)) + (p.email ? ' · <a href="mailto:' + esc(p.email) + '">' + esc(p.email) + "</a>" : "") + "</span></div></li>";
    };
    cont.innerHTML = "<h1>Directorio</h1>" +
      '<p class="intro">Quién tiene cuenta en la intranet y con qué papel. Lo mantiene la Administración.</p>' +
      (demo ? '<section class="tarjeta"><p class="detalle">En la demostración no hay directorio.</p></section>' :
        '<section class="tarjeta"><h2>Junta directiva</h2>' + (junta.length ? '<ul class="lista-personas">' + junta.map(fila).join("") + "</ul>" : '<p class="detalle">Nadie todavía.</p>') + "</section>" +
        Object.keys(deps).sort().map(function (d) {
          return '<section class="tarjeta"><h2>' + esc(d) + '</h2><ul class="lista-personas">' + deps[d].map(fila).join("") + "</ul></section>";
        }).join(""));
  }

  WA.App.registrar({
    id: "directorio", titulo: "Directorio", orden: 2, pintar: pintar,
    icono: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  });
})(typeof self !== "undefined" ? self : this);
