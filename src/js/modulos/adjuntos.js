/*
 * Intranet ABIES — Adjuntos: abrir un archivo guardado (el justificante de
 * pago de una solicitud de alta), descifrado, sin descargarlo.
 *
 * Los bytes van cifrados aparte (datos/repositorio.js, guardarArchivo) y su
 * ficha, en la colección «documentos».
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc, F = WA.Fechas;

  function tamanoTexto(b) {
    if (!(b >= 0)) return "";
    if (b < 1024) return b + " B";
    if (b < 1048576) return Math.round(b / 1024) + " KB";
    return (b / 1048576).toFixed(1).replace(".", ",") + " MB";
  }

  function adivinarTipo(nombre) {
    var ext = String(nombre).split(".").pop().toLowerCase();
    return { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", txt: "text/plain" }[ext] || "application/octet-stream";
  }

  /** Lo enseña aquí mismo: imágenes, PDF y texto. Lo demás se descarga. */
  async function abrir(datos, ficha, descargar) {
    var bytes;
    try { bytes = await datos.leerArchivo(ficha.id); }
    catch (e) { UI.aviso("No se ha podido abrir: " + (e.message || e), "error"); return; }
    if (!bytes) { UI.aviso("Este archivo aún no está en GitHub: se subirá desde el dispositivo donde se guardó.", "error"); return; }
    var tipo = ficha.tipoMime || adivinarTipo(ficha.nombre);
    var blob = new Blob([bytes], { type: tipo });
    var clase = /^image\//.test(tipo) ? "imagen" : tipo === "application/pdf" ? "pdf" : /^text\/plain/.test(tipo) ? "texto" : "";
    if (descargar || !clase) { UI.descargar(ficha.nombre, blob); return; }
    var url = URL.createObjectURL(blob);
    var vista = clase === "imagen" ? '<img src="' + url + '" alt="' + esc(ficha.nombre) + '">'
      : clase === "pdf" ? '<iframe src="' + url + '" title="' + esc(ficha.nombre) + '"></iframe>'
      : "<pre>" + esc(new TextDecoder().decode(bytes)) + "</pre>";
    var r = await UI.dialogo({
      titulo: ficha.nombre,
      contenido: '<div class="vista-adjunto vista-' + clase + '">' + vista + "</div>" +
        '<p class="detalle">' + esc(ficha.categoria || "") + (ficha.fecha ? " · " + esc(F.corta(ficha.fecha)) : "") + " · " + esc(tamanoTexto(ficha.tamano || bytes.length)) + "</p>",
      botones: [{ texto: "Descargar", valor: "descargar" }, { texto: "Cerrar", valor: "cancelar", estilo: "btn-primario" }],
      alAbrir: function (d) { d.classList.add("dialogo-ancho"); },
    });
    URL.revokeObjectURL(url);
    if (r.valor === "descargar") UI.descargar(ficha.nombre, blob);
  }

  WA.DocsUI = { abrir: abrir, tamanoTexto: tamanoTexto };
})(typeof self !== "undefined" ? self : this);
