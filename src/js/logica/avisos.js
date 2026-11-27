/*
 * Intranet ABIES — Avisos: lo que alguien tiene que ver o hacer (sin interfaz:
 * tests/avisos.test.js).
 *
 * Un aviso va para unas personas (sus usuarios) y cada una lo marca como leído
 * por su cuenta. Se guardan en «comun» (todos lo leen y escriben), así que el
 * texto no lleva datos delicados: dice qué ha pasado y enlaza adonde está.
 *
 * AVISO: { id, fecha, para: [usuario], de, texto, enlace ("#/socios/…"), tipo, leidoPor: { usuario: fecha } }
 *
 * Más adelante, el cartero (Google Apps Script) mandará además un correo con
 * cada aviso nuevo (docs/00_Requisitos_y_propuesta_intranet.md, §7.4).
 */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Avisos = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var normal = function (t) { return String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); };

  /**
   * A quién va: los usuarios dados y quien tenga alguno de esos papeles
   * (p. ej. «Tesorería» también llega a Vicetesorería si se pide «Tesorería»
   * y «Vicetesorería»). personas: las del directorio, activas.
   */
  function destinatarios(personas, o) {
    var usuarios = (o && o.usuarios) || [], papeles = ((o && o.papeles) || []).map(normal);
    var r = [];
    (personas || []).forEach(function (p) {
      if (p.activo === false) return;
      var si = usuarios.indexOf(p.usuario) >= 0 || (p.papeles || []).some(function (x) { return papeles.indexOf(normal(x.papel || x)) >= 0; }) ||
        (papeles.indexOf("administracion") >= 0 && p.admin);
      if (si && r.indexOf(p.usuario) < 0) r.push(p.usuario);
    });
    return r;
  }

  /** Un aviso nuevo (sin id: lo pone el repositorio). */
  function nuevo(o, ahora) {
    var para = (o.para || []).filter(function (x, i, l) { return x && l.indexOf(x) === i; });
    if (!para.length) throw new Error("El aviso no va para nadie.");
    var texto = String(o.texto || "").trim();
    if (!texto) throw new Error("Escribe el aviso.");
    return { fecha: ahora || new Date().toISOString(), para: para, de: o.de || "", texto: texto.slice(0, 500),
      enlace: /^#\//.test(o.enlace || "") ? o.enlace : "", tipo: o.tipo || "mensaje", leidoPor: {} };
  }

  var leido = function (a, usuario) { return !!(a.leidoPor && a.leidoPor[usuario]); };

  /** Los de una persona, del más nuevo al más viejo. */
  function paraMi(avisos, usuario) {
    return (avisos || []).filter(function (a) { return (a.para || []).indexOf(usuario) >= 0; })
      .sort(function (x, y) { return String(y.fecha).localeCompare(String(x.fecha)); });
  }
  function noLeidos(avisos, usuario) { return paraMi(avisos, usuario).filter(function (a) { return !leido(a, usuario); }); }

  /** El mismo aviso, marcado como leído por esa persona. */
  function marcarLeido(a, usuario, ahora) {
    var leidoPor = Object.assign({}, a.leidoPor || {});
    leidoPor[usuario] = ahora || new Date().toISOString();
    return Object.assign({}, a, { leidoPor: leidoPor });
  }

  return { destinatarios: destinatarios, nuevo: nuevo, paraMi: paraMi, noLeidos: noLeidos, leido: leido, marcarLeido: marcarLeido };
});
