/*
 * Intranet ABIES — Arranque. Es el ÚLTIMO script: para cuando se ejecuta,
 * todos los módulos ya se han registrado. Con la sesión cerrada, la entrada.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA;
  WA.App.iniciar();
  WA.Entrada.pintar();
})(typeof self !== "undefined" ? self : this);
