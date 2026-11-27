/*
 * Agora — Forma de los datos (esquema) y migraciones.
 *
 * Todos los datos de una asociación son UN documento JSON:
 *
 *   {
 *     app: "webkit_asociaciones",
 *     esquema: 7,                 ← versión de esta forma; sube cuando cambia
 *     meta: { creado, modificado, ultimaCopia, cambiosDesdeCopia },
 *     asociacion: { nombre, siglas, nif, domicilio: {…por partes…}, ... },   ← un objeto suelto
 *     config: { tiposSocio, cuentas, siguienteNumeroSocio, ... },
 *     socios: [ { id, numero, nombre, ... } ],   ← colecciones: listas de registros
 *     cuotas: [...], remesas: [...], solicitudes: [...], avisos: [...]  (ver logica/)
 *     documentos   fichas de los adjuntos (justificantes); los bytes van cifrados aparte
 *     ... (desde la v13, solo lo de socios)
 *   }
 *
 * Reglas para todo registro de una colección:
 *   · id        texto único (nunca se reutiliza)
 *   · creado / modificado   marca de tiempo ISO
 *   · importes en CÉNTIMOS enteros, fechas «aaaa-mm-dd» (ver dinero.js y fechas.js)
 *
 * CUANDO CAMBIE LA FORMA (p. ej. la Fase 2 añade «socios»):
 *   1. sube VERSION,
 *   2. añade una función a MIGRACIONES que lleve un documento de la versión
 *      anterior a la nueva (sin perder nada),
 *   3. añade un test en tests/esquema.test.js.
 * Así, una copia de seguridad antigua siempre se puede abrir con la versión nueva.
 *
 * Historial: v1 (fase 1) · v2 domicilio por partes y sin «fines» · v3 socios, cuotas y remesas (fase 2)
 *            · v4 tesorería, facturas, IVA, anticipos, proyectos y presupuestos (fase 3)
 *            · v5 actividades e inscripciones; zona horaria para el calendario (fase 4)
 *            · v6 actas, órganos, obligaciones, documentos adjuntos (fase 5)
 *            · v7 textos de la memoria anual; partida del modelo ESFL en cada categoría (fase 6)
 *            · v8 registro de cambios (quién, cuándo, qué) y firma creadoPor / modificadoPor (fase 7a)
 *            · v9 «borrados» y meta.cambios, para mezclar las versiones de cada miembro de la junta (ver datos/mezcla.js)
 *            · v10 convocatorias de asambleas y reuniones (ver logica/convocatorias.js).
 *            · v11 solicitudes de admisión de socios (ver logica/admisiones.js).
 *            · v12 avisos de la intranet (ver logica/avisos.js).
 *            · v13 solo socios: fuera tesorería, actividades, actas, obligaciones y junta
 *              (la intranet se centra en la base de datos de socios y sus cuotas).
 */
(function (raiz, fabrica) {
  var Direccion = typeof require === "function" ? require("../nucleo/direccion.js") : raiz.WA.Direccion;
  var modulo = fabrica(Direccion);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Esquema = modulo;
})(typeof self !== "undefined" ? self : this, function (Direccion) {
  "use strict";

  // El identificador del documento no cambia con el nombre (Agora): así se
  // siguen abriendo los datos y las copias de antes.
  var APP = "webkit_asociaciones";
  var VERSION = 13;

  /** Las colecciones (listas de registros) que existen en esta versión. */
  var COLECCIONES = ["socios", "cuotas", "remesas", "solicitudes", "documentos", "registro", "avisos"];
  /** Lo que había antes de la v13 y ya no se guarda. */
  var QUITADAS = ["junta", "movimientos", "facturas", "anticipos", "proyectos", "actividades", "actas", "obligaciones", "convocatorias"];
  var CONFIG_QUITADA = ["categorias", "iva", "facturacion", "reglas", "presupuestos", "zonaHoraria", "organos", "actas", "memorias", "dineroEnSolvento", "cobrosEnSolvento"];

  /** Cargos habituales de una junta directiva. Los estatutos de cada asociación
   *  pueden llamarlos de otra forma: por eso existe «Otro». */
  var CARGOS = ["Presidencia", "Vicepresidencia", "Secretaría", "Tesorería", "Vicetesorería", "Vocalía", "Otro"];

  function asociacionVacia() {
    return {
      nombre: "", siglas: "", nif: "",
      registro: "",          // dónde está inscrita (registro nacional o autonómico)
      numeroRegistro: "",
      fechaConstitucion: "",
      domicilio: Direccion.vacia(),   // por partes: ver nucleo/direccion.js
      email: "", telefono: "", web: "",
      iban: "",              // cuenta de la asociación (se usará en las remesas de cuotas)
      bic: "",               // el de su banco (opcional en las remesas)
      identificadorAcreedor: "",   // para cobrar remesas SEPA: lo da el banco (ver logica/sepa.js)
    };
  }

  /*
   * Configuración de la asociación (no de este ordenador):
   *   tiposSocio  tipos de socio con su cuota y periodicidad (ver logica/cuotas.js)
   *   cuentas     dónde se cobra: { id, nombre, tipo: "banco" | "caja", iban }
   *   siguienteNumeroSocio  contador: un número de socio nunca se reutiliza
   *   limiteArchivoMB  tamaño máximo de un adjunto (el justificante de pago)
   *   acentos     el color de cada persona (ver nucleo/app.js)
   */
  function configVacia() {
    return {
      tiposSocio: [{ id: "socio", nombre: "Socio", cuota: 0, periodicidad: "anual", activo: true }],
      cuentas: [{ id: "banco", nombre: "Cuenta bancaria", tipo: "banco", iban: "", saldoInicial: 0, fechaSaldoInicial: "" },
        { id: "caja", nombre: "Caja (efectivo)", tipo: "caja", iban: "", saldoInicial: 0, fechaSaldoInicial: "" }],
      siguienteNumeroSocio: 1,
      limiteArchivoMB: 10,
    };
  }

  function documentoVacio(ahora) {
    var t = (ahora || new Date()).toISOString();
    var doc = {
      app: APP,
      esquema: VERSION,
      meta: { creado: t, modificado: t, ultimaCopia: null, cambiosDesdeCopia: 0, cambios: {} },
      asociacion: asociacionVacia(),
      config: configVacia(),
      borrados: {},          // id → cuándo se borró (ver datos/mezcla.js)
    };
    COLECCIONES.forEach(function (c) { doc[c] = []; });
    return doc;
  }

  /*
   * Migraciones: MIGRACIONES[n] lleva un documento de la versión n a la n+1.
   * La 0 existe para documentos sin campo «esquema» (no debería haber, pero
   * así una importación incompleta se rellena en vez de romperse).
   */
  var MIGRACIONES = {
    // 12 → 13: solo socios. Lo demás se quita (sigue en Agora, de donde se trajo).
    12: function (doc) {
      QUITADAS.forEach(function (c) { delete doc[c]; });
      if (doc.config) CONFIG_QUITADA.forEach(function (k) { delete doc.config[k]; });
      doc.esquema = 13;
      return doc;
    },
    // 11 → 12: los avisos de la intranet (quién tiene algo pendiente).
    11: function (doc) {
      if (!Array.isArray(doc.avisos)) doc.avisos = [];
      doc.esquema = 12;
      return doc;
    },
    // 0 → 1: rellena lo que falte con la forma que tenía la versión 1.
    0: function (doc) {
      var base = documentoVacio();
      doc.app = APP;
      doc.meta = Object.assign(base.meta, doc.meta || {});
      doc.asociacion = Object.assign({ nombre: "", siglas: "", nif: "", registro: "", numeroRegistro: "",
        fechaConstitucion: "", email: "", telefono: "", web: "", iban: "", fines: "" }, doc.asociacion || {});
      doc.asociacion.domicilio = Object.assign({ via: "", codigoPostal: "", municipio: "", provincia: "" }, doc.asociacion.domicilio || {});
      if (!Array.isArray(doc.junta)) doc.junta = [];
      doc.esquema = 1;
      return doc;
    },

    // 1 → 2: el domicilio pasa de una línea («via») a ir por partes, y se quitan
    // los «fines» (vendrán de los estatutos adjuntos). Lo que no se consiga
    // repartir de la línea antigua se guarda en «complemento»: no se pierde nada.
    1: function (doc) {
      var viejo = doc.asociacion.domicilio || {};
      var nuevo = Object.assign(Direccion.vacia(), Direccion.desdeTexto(viejo.via));
      nuevo.codigoPostal = String(viejo.codigoPostal || "").trim();
      nuevo.municipio = String(viejo.municipio || "").trim();
      nuevo.provincia = Direccion.normalizarProvincia(viejo.provincia) || String(viejo.provincia || "").trim() ||
        Direccion.provinciaDeCP(nuevo.codigoPostal);
      doc.asociacion.domicilio = nuevo;
      delete doc.asociacion.fines;
      doc.esquema = 2;
      return doc;
    },

    // 2 → 3: llegan los socios y las cuotas (Fase 2).
    2: function (doc) {
      doc.config = Object.assign(configVacia(), doc.config || {});
      ["socios", "cuotas", "remesas"].forEach(function (c) { if (!Array.isArray(doc[c])) doc[c] = []; });
      doc.esquema = 3;
      return doc;
    },

    // 3 → 4: tesorería (Fase 3). Las cuentas que ya había ganan saldo inicial e IBAN.
    3: function (doc) {
      var base = configVacia();
      doc.config = Object.assign(base, doc.config || {});
      doc.config.cuentas = (doc.config.cuentas || []).map(function (c) {
        return Object.assign({ iban: "", saldoInicial: 0, fechaSaldoInicial: "" }, c);
      });
      ["movimientos", "facturas", "anticipos", "proyectos"].forEach(function (c) { if (!Array.isArray(doc[c])) doc[c] = []; });
      doc.esquema = 4;
      return doc;
    },

    // 10 → 11: las admisiones, solicitudes de alta de socios (TESORERIA.md, fase 5).
    10: function (doc) {
      if (!Array.isArray(doc.solicitudes)) doc.solicitudes = [];
      doc.esquema = 11;
      return doc;
    },

    // 9 → 10: convocatorias de asambleas y reuniones (SweetSuite, fase E).
    9: function (doc) {
      if (!Array.isArray(doc.convocatorias)) doc.convocatorias = [];
      doc.esquema = 10;
      return doc;
    },

    // 8 → 9: para mezclar lo que guarda cada uno (SweetSuite, fase B): lo
    // borrado deja marca y se apunta cuándo cambia cada campo suelto.
    8: function (doc) {
      if (!doc.borrados || typeof doc.borrados !== "object") doc.borrados = {};
      doc.meta = doc.meta || {};
      if (!doc.meta.cambios || typeof doc.meta.cambios !== "object") doc.meta.cambios = {};
      doc.esquema = 9;
      return doc;
    },

    // 7 → 8: registro de cambios (Fase 7a, usuarios).
    7: function (doc) {
      if (!Array.isArray(doc.registro)) doc.registro = [];
      doc.esquema = 8;
      return doc;
    },

    // 6 → 7: informes (Fase 6).
    6: function (doc) {
      doc.config = doc.config || {};
      if (!doc.config.memorias || typeof doc.config.memorias !== "object") doc.config.memorias = {};
      doc.esquema = 7;
      return doc;
    },

    // 5 → 6: actas, obligaciones y documentos (Fase 5).
    5: function (doc) {
      ["actas", "obligaciones", "documentos"].forEach(function (c) { if (!Array.isArray(doc[c])) doc[c] = []; });
      doc.config = doc.config || {};
      if (!Array.isArray(doc.config.organos) || !doc.config.organos.length) doc.config.organos = [];
      doc.config.actas = Object.assign({ numeracion: "anual" }, doc.config.actas || {});
      if (!(doc.config.limiteArchivoMB > 0)) doc.config.limiteArchivoMB = 10;
      doc.esquema = 6;
      return doc;
    },

    // 4 → 5: actividades (Fase 4).
    4: function (doc) {
      if (!Array.isArray(doc.actividades)) doc.actividades = [];
      doc.config = Object.assign({ zonaHoraria: "Europe/Madrid" }, doc.config || {});
      doc.esquema = 5;
      return doc;
    },
  };

  /**
   * Lleva cualquier documento a la versión actual. Lanza un error con un
   * mensaje claro si viene de una versión MÁS NUEVA de la aplicación (no se
   * puede adivinar qué significan sus campos nuevos).
   */
  function migrar(doc) {
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) throw new Error("El archivo no contiene datos de una asociación.");
    if (doc.app && doc.app !== APP) throw new Error("Estos datos son de otra aplicación.");
    var copia = JSON.parse(JSON.stringify(doc));
    var v = typeof copia.esquema === "number" ? copia.esquema : 0;
    if (v > VERSION) {
      throw new Error("Estos datos se crearon con una versión más nueva de Agora. Descarga la última versión para abrirlos.");
    }
    while (v < VERSION) {
      copia = MIGRACIONES[v](copia);
      v = copia.esquema;
    }
    return asegurarForma(copia);
  }

  /*
   * Red de seguridad: un documento que dice ser de una versión pero le falta
   * algo (una copia editada a mano, un fallo antiguo) se completa con lo que
   * falte, sin tocar lo que ya tiene. Así nunca falla al guardar por un campo ausente.
   */
  function asegurarForma(doc) {
    var base = documentoVacio();
    doc.app = APP;
    doc.meta = Object.assign(base.meta, doc.meta || {});
    if (!doc.meta.cambios || typeof doc.meta.cambios !== "object") doc.meta.cambios = {};
    if (!doc.borrados || typeof doc.borrados !== "object" || Array.isArray(doc.borrados)) doc.borrados = {};
    doc.asociacion = Object.assign(asociacionVacia(), doc.asociacion || {});
    doc.asociacion.domicilio = Object.assign(Direccion.vacia(), doc.asociacion.domicilio || {});
    doc.config = Object.assign(configVacia(), doc.config || {});
    if (!Array.isArray(doc.config.tiposSocio) || !doc.config.tiposSocio.length) doc.config.tiposSocio = configVacia().tiposSocio;
    if (!Array.isArray(doc.config.cuentas) || !doc.config.cuentas.length) doc.config.cuentas = configVacia().cuentas;
    if (!(doc.config.limiteArchivoMB > 0)) doc.config.limiteArchivoMB = 10;
    COLECCIONES.forEach(function (c) { if (!Array.isArray(doc[c])) doc[c] = []; });
    return doc;
  }

  /** Identificador único para un registro nuevo. */
  function nuevoId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
    return "id-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  return {
    APP: APP, VERSION: VERSION, COLECCIONES: COLECCIONES, CARGOS: CARGOS,
    documentoVacio: documentoVacio, asociacionVacia: asociacionVacia, configVacia: configVacia, direccionVacia: Direccion.vacia,
    migrar: migrar, nuevoId: nuevoId,
  };
});
