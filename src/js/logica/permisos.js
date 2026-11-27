/*
 * Intranet ABIES — Papeles y permisos (sin interfaz: tests/permisos.test.js).
 *
 * Cada persona tiene uno o varios PAPELES de la junta (Presidencia,
 * Secretaría, Tesorería…), y se suman. De ellos sale:
 *
 *   lee      los compartimentos cuya llave recibe (datos/compartimentos.js):
 *            sin llave no hay forma de leerlos, lo hace cumplir el cifrado;
 *   escribe  los compartimentos en los que puede guardar (recibe su token de
 *            GitHub): sin token, GitHub no deja escribir;
 *   edita    las secciones que puede modificar: esto lo hace cumplir la
 *            aplicación (el repositorio rechaza el resto).
 *
 *   Secretaría   lleva los socios: fichas, altas (su visto bueno) y bajas
 *   Tesorería    lleva las cuotas: cobros, renovaciones, remesas (y el visto bueno del pago)
 *   Presidencia  ve los socios y edita los datos de la asociación
 *   Vocalía      ve los socios
 *
 * La ADMINISTRACIÓN (normalmente Presidencia) es aparte: da de alta y de baja
 * a quien entra, reparte llaves y tokens y es la única que escribe en el
 * repositorio de las llaves.
 */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Permisos = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** Secciones que se pueden modificar. El id es el del módulo (#/socios…). */
  var SECCIONES = [
    ["asociacion", "Datos de la asociación"],
    ["socios", "Socios"],
    ["cuotas", "Cuotas"],
  ];
  var IDS = SECCIONES.map(function (s) { return s[0]; });

  /** El compartimento en el que escribe cada sección. */
  var COMPARTIMENTO = { asociacion: "comun", socios: "socios", cuotas: "socios" };

  var PAPELES = ["Presidencia", "Vicepresidencia", "Secretaría", "Tesorería", "Vicetesorería", "Vocalía"];
  var TODOS = ["comun", "socios"];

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
    if (p.indexOf("vicepresiden") === 0 || p.indexOf("presiden") === 0) return { lee: ["comun", "socios"], escribe: ["comun"], edita: ["asociacion"] };
    if (p.indexOf("secretar") === 0) return { lee: ["comun", "socios"], escribe: ["comun", "socios"], edita: ["asociacion", "socios"] };
    if (p.indexOf("tesor") === 0 || p.indexOf("vicetesor") === 0) return { lee: ["comun", "socios"], escribe: ["comun", "socios"], edita: ["cuotas"] };
    if (p.indexOf("vocal") === 0) return { lee: ["comun", "socios"], escribe: ["comun"], edita: [] };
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

  /** Un papel en texto. */
  function textoPapel(p) {
    if (!p) return "";
    return typeof p === "string" ? p : p.papel;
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
    if (c.indexOf("secretar") === 0) return ["asociacion", "socios"];
    if (c.indexOf("tesor") === 0 || c.indexOf("vicetesor") === 0) return ["cuotas"];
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

  return { SECCIONES: SECCIONES, IDS: IDS, COMPARTIMENTO: COMPARTIMENTO, PAPELES: PAPELES, TODOS: TODOS,
    CARGOS: CARGOS, CARGO_ADMIN: CARGO_ADMIN, NOMBRE_ADMIN: NOMBRE_ADMIN,
    normalizar: normalizar, plantilla: plantilla, de: de, textoPapel: textoPapel, textoPapeles: textoPapeles,
    porDefecto: porDefecto, puedeEditar: puedeEditar, nombreSeccion: nombreSeccion };
});
