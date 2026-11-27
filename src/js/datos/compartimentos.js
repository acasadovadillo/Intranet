/*
 * Intranet ABIES — Compartimentos: qué parte de los datos va en cada sitio
 * (sin interfaz: tests/compartimentos.test.js).
 *
 * Los datos de la asociación son UN documento en memoria (el de siempre de
 * Agora: socios, cuotas, actividades…), pero en GitHub se guardan PARTIDOS:
 * un trozo por compartimento, cada uno en su repositorio privado y cifrado con
 * su propia llave. Quien no tiene la llave de un compartimento no lo lee, y
 * quien no tiene su token no puede escribir en él.
 *
 *   comun        asociación, configuración, junta y avisos     (todos)
 *   socios       socios, cuotas, remesas y solicitudes de alta
 *   tesoreria    movimientos, facturas, anticipos, proyectos y subvenciones
 *   actividades  actividades con sus inscripciones
 *   gobierno     actas, convocatorias, obligaciones y documentos generales
 *
 * Los adjuntos («documentos») van con lo que adjuntan: los de una actividad, en
 * actividades; los de un proyecto, en tesorería; los demás, en gobierno. El
 * registro de cambios se parte igual: cada apunte va con lo que cambió.
 * Las marcas de borrado (solo ids y fechas) van en todos.
 *
 *   partir(doc)    → { comun: trozo, socios: trozo, … }
 *   juntar(trozos) → documento completo (lo que falte, vacío)
 *
 * juntar(partir(doc)) devuelve los mismos datos que doc.
 */
(function (raiz, fabrica) {
  var Esquema = typeof require === "function" ? require("./esquema.js") : raiz.WA.Esquema;
  var modulo = fabrica(Esquema);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Compartimentos = modulo;
})(typeof self !== "undefined" ? self : this, function (Esquema) {
  "use strict";

  var LISTA = [
    { id: "comun", nombre: "Común", descripcion: "La asociación, la configuración, la junta y los avisos. Lo tienen todos." },
    { id: "socios", nombre: "Socios", descripcion: "Fichas de socios, cuotas, remesas y solicitudes de alta." },
    { id: "tesoreria", nombre: "Tesorería", descripcion: "Movimientos, facturas, anticipos, presupuestos y subvenciones." },
    { id: "actividades", nombre: "Actividades", descripcion: "Actividades y eventos, con sus inscripciones." },
    { id: "gobierno", nombre: "Gobierno", descripcion: "Actas, convocatorias, obligaciones y documentos de la asociación." },
  ];
  var IDS = LISTA.map(function (c) { return c.id; });

  /** De quién es cada colección. «documentos» y «registro» se reparten aparte. */
  var DE_COLECCION = {
    junta: "comun", avisos: "comun",
    socios: "socios", cuotas: "socios", remesas: "socios", solicitudes: "socios",
    movimientos: "tesoreria", facturas: "tesoreria", anticipos: "tesoreria", proyectos: "tesoreria",
    actividades: "actividades",
    actas: "gobierno", convocatorias: "gobierno", obligaciones: "gobierno",
  };
  var OBJETOS = { asociacion: "comun", config: "comun" };

  /** El compartimento que hay que poder leer para ver cada sección (#/modulo). */
  var DE_MODULO = {
    asociacion: "comun",
    socios: "socios", cuotas: "socios",
    tesoreria: "tesoreria", facturas: "tesoreria", iva: "tesoreria", proyectos: "tesoreria",
    actividades: "actividades",
    actas: "gobierno", obligaciones: "gobierno", documentos: "gobierno",
  };

  /** Dónde va un adjunto, según lo que adjunta. */
  var DE_VINCULO = { actividad: "actividades", proyecto: "tesoreria", factura: "tesoreria", movimiento: "tesoreria", anticipo: "tesoreria",
    acta: "gobierno", convocatoria: "gobierno", socio: "socios", solicitud: "socios" };
  function deDocumento(d) {
    var vs = (d && d.vinculos) || [];
    for (var i = 0; i < vs.length; i++) if (DE_VINCULO[vs[i].tipo]) return DE_VINCULO[vs[i].tipo];
    return "gobierno";
  }

  /** Dónde va un apunte del registro: con lo que cambió. */
  function deApunte(a, docs) {
    if (a.donde === "documentos" && a.registroId && docs[a.registroId]) return docs[a.registroId];
    return DE_COLECCION[a.donde] || OBJETOS[a.donde] || DE_MODULO[a.donde] || (a.donde === "documentos" ? "gobierno" : "comun");
  }

  var copiar = function (x) { return JSON.parse(JSON.stringify(x)); };

  /** Las colecciones que guarda un compartimento (sin documentos ni registro). */
  function coleccionesDe(id) {
    return Object.keys(DE_COLECCION).filter(function (c) { return DE_COLECCION[c] === id; });
  }

  function trozoVacio(doc, id) {
    var cambios = {};
    Object.keys((doc.meta && doc.meta.cambios) || {}).forEach(function (k) {
      if (OBJETOS[k.split(".")[0]] === id) cambios[k] = doc.meta.cambios[k];
    });
    return {
      app: doc.app, esquema: doc.esquema, compartimento: id,
      meta: { creado: doc.meta.creado, modificado: doc.meta.modificado, cambios: cambios },
      borrados: copiar(doc.borrados || {}),
      documentos: [], registro: [],
    };
  }

  /** El documento, partido en un trozo por compartimento. */
  function partir(doc) {
    doc = Esquema.migrar(doc);
    var trozos = {};
    IDS.forEach(function (id) {
      var t = trozoVacio(doc, id);
      coleccionesDe(id).forEach(function (c) { t[c] = copiar(doc[c] || []); });
      Object.keys(OBJETOS).forEach(function (k) { if (OBJETOS[k] === id) t[k] = copiar(doc[k]); });
      trozos[id] = t;
    });
    var dondeDoc = {};
    (doc.documentos || []).forEach(function (d) {
      var id = deDocumento(d);
      dondeDoc[d.id] = id;
      trozos[id].documentos.push(copiar(d));
    });
    (doc.registro || []).forEach(function (a) { trozos[deApunte(a, dondeDoc)].registro.push(copiar(a)); });
    return trozos;
  }

  /**
   * Junta los trozos que se tengan en un documento completo. De un
   * compartimento que no está (no se tiene su llave), sus colecciones quedan
   * vacías: así se ve, y nunca se sube (ver datos/nube.js).
   */
  function juntar(trozos) {
    var doc = Esquema.documentoVacio();
    var ids = IDS.filter(function (id) { return trozos && trozos[id]; });
    var creado = null, modificado = "", cambios = {}, borrados = {};
    ids.forEach(function (id) {
      var t = trozos[id];
      var m = t.meta || {};
      if (m.creado && (!creado || String(m.creado) < String(creado))) creado = m.creado;
      if (String(m.modificado || "") > modificado) modificado = m.modificado;
      Object.keys(m.cambios || {}).forEach(function (k) { if (!cambios[k] || String(m.cambios[k]) > String(cambios[k])) cambios[k] = m.cambios[k]; });
      Object.keys(t.borrados || {}).forEach(function (k) { if (!borrados[k] || String(t.borrados[k]) > String(borrados[k])) borrados[k] = t.borrados[k]; });
      coleccionesDe(id).forEach(function (c) { if (Array.isArray(t[c])) doc[c] = copiar(t[c]); });
      Object.keys(OBJETOS).forEach(function (k) { if (OBJETOS[k] === id && t[k]) doc[k] = copiar(t[k]); });
      doc.documentos = doc.documentos.concat(copiar(t.documentos || []));
      doc.registro = doc.registro.concat(copiar(t.registro || []));
    });
    if (creado) doc.meta.creado = creado;
    if (modificado) doc.meta.modificado = modificado;
    doc.meta.cambios = cambios;
    doc.borrados = borrados;
    doc.registro.sort(function (x, y) { return String(x.fecha) < String(y.fecha) ? -1 : String(x.fecha) > String(y.fecha) ? 1 : (x.id < y.id ? -1 : 1); });
    // El número de socio nunca se repite, aunque el contador (en común) vaya por detrás de los socios
    var maxNum = doc.socios.reduce(function (m, s) { return Math.max(m, +s.numero || 0); }, 0);
    doc.config.siguienteNumeroSocio = Math.max(+doc.config.siguienteNumeroSocio || 1, maxNum + 1);
    return Esquema.migrar(doc);
  }

  function nombre(id) {
    var c = LISTA.filter(function (x) { return x.id === id; })[0];
    return c ? c.nombre : id;
  }

  return { LISTA: LISTA, IDS: IDS, DE_COLECCION: DE_COLECCION, DE_MODULO: DE_MODULO, OBJETOS: OBJETOS,
    partir: partir, juntar: juntar, deDocumento: deDocumento, coleccionesDe: coleccionesDe, nombre: nombre };
});
