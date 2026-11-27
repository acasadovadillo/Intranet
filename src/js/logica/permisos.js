/*
 * Intranet ABIES — Papeles y permisos (sin interfaz: tests/permisos.test.js).
 *
 * Cada persona tiene uno o varios PAPELES (Presidencia, Secretaría, Tesorería…,
 * o Coordinación de un departamento), y los papeles se suman. De ellos sale:
 *
 *   lee      los compartimentos cuya llave recibe (datos/compartimentos.js):
 *            sin llave no hay forma de leerlos, lo hace cumplir el cifrado;
 *   escribe  los compartimentos en los que puede guardar (recibe su token de
 *            GitHub): sin token, GitHub no deja escribir;
 *   edita    las secciones que puede modificar dentro de lo que escribe: esto
 *            lo hace cumplir la aplicación (el repositorio rechaza el resto).
 *
 * La ADMINISTRACIÓN (normalmente Presidencia) es aparte: da de alta y de baja,
 * reparte llaves y tokens y es la única que escribe en el repositorio de las
 * llaves.
 *
 * Una persona sin papeles solo lee lo común. Los permisos de cada papel son una
 * propuesta (docs/00_Requisitos_y_propuesta_intranet.md, §4): la junta los valida.
 */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Permisos = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** Secciones que se pueden modificar. El id es el del módulo (#/socios…). */
  var SECCIONES = [
    ["asociacion", "Asociación y junta"],
    ["socios", "Socios"],
    ["cuotas", "Cuotas"],
    ["actividades", "Actividades"],
    ["tesoreria", "Tesorería"],
    ["facturas", "Facturas"],
    ["iva", "IVA"],
    ["proyectos", "Presupuestos y subvenciones"],
    ["actas", "Actas"],
    ["obligaciones", "Obligaciones"],
    ["documentos", "Documentos"],
    ["informes", "Informes (textos de la memoria)"],
  ];
  var IDS = SECCIONES.map(function (s) { return s[0]; });

  /** El compartimento en el que escribe cada sección. */
  var COMPARTIMENTO = {
    asociacion: "comun", socios: "socios", cuotas: "socios", actividades: "actividades",
    tesoreria: "tesoreria", facturas: "tesoreria", iva: "tesoreria", proyectos: "tesoreria",
    actas: "gobierno", obligaciones: "gobierno", documentos: "gobierno", informes: "comun",
  };

  var PAPELES = ["Presidencia", "Vicepresidencia", "Secretaría", "Tesorería", "Vicetesorería", "Vocalía", "Coordinación"];
  var DEPARTAMENTOS = ["Actividades y eventos", "Investigación", "Comunicación y redes", "Materiales"];
  var TODOS = ["comun", "socios", "tesoreria", "actividades", "gobierno"];

  // Nombres de antes (los usan la copia de la app anterior y su demostración)
  var CARGOS = PAPELES;
  var CARGO_ADMIN = "Administración";
  var NOMBRE_ADMIN = "ABIES";

  /** «  Tesorería » → «tesoreria»: sin tildes, minúsculas, espacios simples. */
  function normalizar(texto) {
    return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
  }

  /** Lo que da un papel: { lee, escribe, edita }. */
  function plantilla(papel) {
    var p = normalizar(papel && papel.papel !== undefined ? papel.papel : papel);
    if (p.indexOf("vicepresiden") === 0 || p.indexOf("presiden") === 0) {
      return { lee: TODOS.slice(), escribe: ["comun", "gobierno", "actividades"],
        edita: ["asociacion", "actividades", "actas", "obligaciones", "documentos", "informes"] };
    }
    if (p.indexOf("secretar") === 0) {
      return { lee: ["comun", "socios", "actividades", "gobierno"], escribe: ["comun", "socios", "gobierno"],
        edita: ["asociacion", "socios", "actas", "obligaciones", "documentos", "informes"] };
    }
    if (p.indexOf("tesor") === 0 || p.indexOf("vicetesor") === 0) {
      return { lee: ["comun", "socios", "tesoreria", "actividades", "gobierno"], escribe: ["comun", "socios", "tesoreria"],
        edita: ["cuotas", "tesoreria", "facturas", "iva", "proyectos"] };
    }
    if (p.indexOf("vocal") === 0) {
      return { lee: ["comun", "actividades", "gobierno"], escribe: ["comun", "actividades"], edita: ["actividades"] };
    }
    if (p.indexOf("coordina") === 0) {
      return { lee: ["comun", "actividades"], escribe: ["comun", "actividades"], edita: ["actividades"] };
    }
    return { lee: ["comun"], escribe: ["comun"], edita: [] };
  }

  var unir = function (a, b) { b.forEach(function (x) { if (a.indexOf(x) < 0) a.push(x); }); return a; };
  var enOrden = function (lista, orden) { return orden.filter(function (x) { return lista.indexOf(x) >= 0; }); };

  /**
   * Lo que suman todos los papeles de una persona. Siempre lee y escribe lo
   * común (el directorio, los avisos). Quien administra lee todo (reparte las
   * llaves) pero edita solo lo de sus papeles.
   */
  function de(persona) {
    var r = { lee: ["comun"], escribe: ["comun"], edita: [] };
    ((persona && persona.papeles) || []).forEach(function (p) {
      var t = plantilla(p);
      unir(r.lee, t.lee); unir(r.escribe, t.escribe); unir(r.edita, t.edita);
    });
    if (persona && persona.admin) unir(r.lee, TODOS);
    r.escribe = r.escribe.filter(function (c) { return r.lee.indexOf(c) >= 0; });
    return { lee: enOrden(r.lee, TODOS), escribe: enOrden(r.escribe, TODOS), edita: enOrden(r.edita, IDS) };
  }

  /** Un papel en texto: «Coordinación · Materiales». */
  function textoPapel(p) {
    if (!p) return "";
    if (typeof p === "string") return p;
    return p.papel + (p.departamento ? " · " + p.departamento : "");
  }
  /** Todos sus papeles en texto, o «Sin papel». */
  function textoPapeles(persona) {
    var ps = (persona && persona.papeles) || [];
    return ps.length ? ps.map(textoPapel).join(", ") : (persona && persona.admin ? "Administración" : "Sin papel");
  }

  /**
   * Secciones que editaba un cargo en la app de antes («ve todo, edita lo
   * suyo»). Solo para abrir sus copias (datos/cuentas.js, datos/traer.js).
   */
  function porDefecto(cargo, rol) {
    if (rol === "admin") return IDS.slice();
    var c = normalizar(cargo);
    if (c.indexOf("vicepresiden") === 0 || c.indexOf("presiden") === 0) return IDS.slice();
    if (c.indexOf("secretar") === 0) return ["asociacion", "socios", "actas", "obligaciones", "documentos", "informes"];
    if (c.indexOf("tesor") === 0 || c.indexOf("vicetesor") === 0) return ["cuotas", "tesoreria", "facturas", "iva", "proyectos"];
    if (c.indexOf("vocal") === 0) return ["actividades"];
    return [];
  }

  /**
   * ¿Puede este usuario modificar datos estando en este módulo? Los módulos
   * que no son una sección de datos (inicio, ajustes, avisos…) tienen su propia
   * comprobación. El usuario es el de la sesión ({ rol, permisos, escribe }).
   */
  function puedeEditar(usuario, modulo) {
    if (!usuario) return false;
    if (IDS.indexOf(modulo) < 0) return true;
    if ((usuario.permisos || []).indexOf(modulo) < 0) return usuario.rol === "admin" && !usuario.escribe;
    return !usuario.escribe || usuario.escribe.indexOf(COMPARTIMENTO[modulo]) >= 0;
  }

  function nombreSeccion(id) {
    var s = SECCIONES.filter(function (x) { return x[0] === id; })[0];
    return s ? s[1] : id;
  }

  return { SECCIONES: SECCIONES, IDS: IDS, COMPARTIMENTO: COMPARTIMENTO, PAPELES: PAPELES, DEPARTAMENTOS: DEPARTAMENTOS, TODOS: TODOS,
    CARGOS: CARGOS, CARGO_ADMIN: CARGO_ADMIN, NOMBRE_ADMIN: NOMBRE_ADMIN,
    normalizar: normalizar, plantilla: plantilla, de: de, textoPapel: textoPapel, textoPapeles: textoPapeles,
    porDefecto: porDefecto, puedeEditar: puedeEditar, nombreSeccion: nombreSeccion };
});
