/*
 * Agora — Admisiones: las solicitudes de alta de socios (sin interfaz:
 * tests/admisiones.test.js).
 *
 * Quien quiere ser socio lo pide; la junta lo estudia y lo admite o no. Al
 * admitirlo se le da de alta como socio, con su número y la fecha del acuerdo.
 *
 * SOLICITUD:
 *   { id, fecha (en que se pidió), nombre, apellidos, tipoDocumento, documento,
 *     fechaNacimiento, email, telefono, tipoSocioId, presentadoPor, notas,
 *     estado: "pendiente" | "admitida" | "rechazada",
 *     fechaResolucion, acuerdo (dónde y cómo se decidió: «Junta del 12/03»),
 *     motivo (si se rechaza), socioId (el socio que salió de ella) }
 *
 * Desde la intranet, una solicitud se admite con DOS VISTOS BUENOS, en
 * cualquier orden, como se hacía en el Excel de socios:
 *   · Secretaría: los datos están completos y bien, ha aceptado la protección
 *     de datos y no era socio ya;
 *   · Tesorería: el pago ha llegado y coincide con el justificante.
 * Con los dos, es socio (admitir). Cualquiera de las dos puede no admitirla.
 *   vistos: { secretaria: { por, fecha, notas }, tesoreria: { por, fecha, notas, pago: { fecha, forma, referencia } } }
 *
 * Las que llegan del formulario de la web (desdeFormulario) traen además:
 *   origen: { tipo: "web", archivo, recibida }, localidad, intereses,
 *   expectativas, consentimientos, tutor (si es menor), iban, titularCuenta,
 *   mandatoFecha, justificanteId (el adjunto con el justificante de pago).
 *
 * El procedimiento (quién admite, si hace falta aval, plazos) lo fijan los
 * estatutos: verificar con ellos.
 */
(function (raiz, fabrica) {
  var dep = typeof require === "function"
    ? { F: require("../nucleo/fechas.js"), S: require("./socios.js"), V: require("../nucleo/validar.js") }
    : { F: raiz.WA.Fechas, S: raiz.WA.Socios, V: raiz.WA.Validar };
  var modulo = fabrica(dep.F, dep.S, dep.V);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Admisiones = modulo;
})(typeof self !== "undefined" ? self : this, function (F, S, V) {
  "use strict";

  var ESTADOS = { pendiente: "Pendiente", admitida: "Admitida", rechazada: "No admitida" };

  function vacia(hoy) {
    return {
      fecha: hoy || F.hoy(), nombre: "", apellidos: "", tipoDocumento: "DNI", documento: "", fechaNacimiento: "",
      email: "", telefono: "", tipoSocioId: "", presentadoPor: "", notas: "",
      estado: "pendiente", fechaResolucion: "", acuerdo: "", motivo: "", socioId: "",
    };
  }

  /** Lo que falta o no vale. Devuelve { campo: mensaje }. */
  function validar(s) {
    var e = {};
    if (!String(s.nombre || "").trim()) e.nombre = "Escribe el nombre.";
    if (!F.esValida(s.fecha)) e.fecha = "La fecha de la solicitud no es válida.";
    if (s.fechaNacimiento && !F.esValida(s.fechaNacimiento)) e.fechaNacimiento = "La fecha de nacimiento no es válida.";
    if (s.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s.email).trim())) e.email = "El correo no parece válido.";
    return e;
  }

  /** ¿Es ya socio, o lo ha pedido antes? (por documento o por correo) */
  function coincidencias(s, socios, solicitudes) {
    var doc = s.documento ? V.normalizar(s.documento) : "", mail = String(s.email || "").trim().toLowerCase();
    var igual = function (o) { return (doc && o.documento && V.normalizar(o.documento) === doc) || (mail && String(o.email || "").trim().toLowerCase() === mail); };
    return {
      socios: (socios || []).filter(function (o) { return igual(o) && !o.fechaBaja; }),
      solicitudes: (solicitudes || []).filter(function (o) { return o.id !== s.id && o.estado === "pendiente" && igual(o); }),
    };
  }

  /**
   * Admitirla: el socio nuevo y la solicitud resuelta.
   * o: { fecha (del acuerdo, que es su alta), acuerdo, socios, contador (config.siguienteNumeroSocio) }
   * Devuelve { socio, solicitud, contador } (el socio sin id: lo pone quien lo guarda).
   */
  function admitir(sol, o) {
    if (sol.estado !== "pendiente") throw new Error("Esta solicitud ya está resuelta.");
    if (!F.esValida(o.fecha)) throw new Error("Indica la fecha en que se admitió.");
    if (o.fecha < sol.fecha) throw new Error("No se puede admitir antes de que se pidiera.");
    var numero = S.siguienteNumero(o.socios, o.contador);
    var intereses = [sol.intereses && sol.intereses.length ? "Le interesa: " + sol.intereses.join(", ") : "", sol.interesesMas, sol.expectativas ? "Qué espera: " + sol.expectativas : ""];
    var socio = S.completar({
      numero: numero, nombre: sol.nombre, apellidos: sol.apellidos, tipoDocumento: sol.tipoDocumento, documento: sol.documento,
      fechaNacimiento: sol.fechaNacimiento, email: sol.email, telefono: sol.telefono, tipoSocioId: sol.tipoSocioId,
      fechaAlta: o.fecha, notas: ["Admitido" + (o.acuerdo ? " en " + o.acuerdo : "") + " (solicitud del " + F.corta(sol.fecha) + ")", sol.notas].concat(intereses).filter(Boolean).join(". "),
    });
    if (sol.localidad) socio.direccion.municipio = sol.localidad;
    if (sol.consentimientos) socio.consentimientos = Object.assign(socio.consentimientos, sol.consentimientos);
    if (sol.tutor) socio.tutor = Object.assign(socio.tutor, sol.tutor);
    if (sol.iban) {
      socio.iban = sol.iban; socio.titularCuenta = sol.titularCuenta || "";
      if (sol.mandatoFecha) { socio.formaPago = "Domiciliación"; socio.mandatoFecha = sol.mandatoFecha; socio.mandatoReferencia = "ABIES-" + String(numero).padStart(5, "0"); }
    }
    var solicitud = Object.assign({}, sol, { estado: "admitida", fechaResolucion: o.fecha, acuerdo: o.acuerdo || "", motivo: "" });
    return { socio: socio, solicitud: solicitud, contador: numero + 1 };
  }

  function rechazar(sol, fecha, motivo, acuerdo) {
    if (sol.estado !== "pendiente") throw new Error("Esta solicitud ya está resuelta.");
    if (!F.esValida(fecha)) throw new Error("Indica la fecha en que se decidió.");
    return Object.assign({}, sol, { estado: "rechazada", fechaResolucion: fecha, motivo: motivo || "", acuerdo: acuerdo || "" });
  }

  /** Volver a dejarla pendiente (una rechazada por error). Una admitida no: ya es socio. */
  function reabrir(sol) {
    if (sol.estado !== "rechazada") throw new Error("Solo se puede reabrir una solicitud rechazada.");
    return Object.assign({}, sol, { estado: "pendiente", fechaResolucion: "", motivo: "", acuerdo: "" });
  }

  // ── Los dos vistos buenos ──────────────────────────────────────────────
  var VISTOS = { secretaria: "Secretaría", tesoreria: "Tesorería" };

  /** Da el visto bueno de Secretaría o de Tesorería. o: { por, fecha, notas, pago (Tesorería) }. */
  function darVisto(sol, quien, o) {
    if (sol.estado !== "pendiente") throw new Error("Esta solicitud ya está resuelta.");
    if (!VISTOS[quien]) throw new Error("Visto bueno desconocido: " + quien);
    if (!F.esValida(o.fecha)) throw new Error("Falta la fecha del visto bueno.");
    if (quien === "tesoreria" && !(o.pago && F.esValida(o.pago.fecha))) throw new Error("Tesorería indica cuándo llegó el pago.");
    if (quien === "secretaria" && !sol.tipoSocioId) throw new Error("Antes, elige el tipo de socio.");
    var vistos = Object.assign({}, sol.vistos || {});
    vistos[quien] = { por: o.por || "", fecha: o.fecha, notas: o.notas || "" };
    if (o.pago) vistos[quien].pago = { fecha: o.pago.fecha, forma: o.pago.forma || "Transferencia", referencia: o.pago.referencia || "" };
    return Object.assign({}, sol, { vistos: vistos });
  }
  function quitarVisto(sol, quien) {
    if (sol.estado !== "pendiente") throw new Error("Esta solicitud ya está resuelta.");
    var vistos = Object.assign({}, sol.vistos || {});
    delete vistos[quien];
    return Object.assign({}, sol, { vistos: vistos });
  }
  /** Los vistos buenos que faltan: ["secretaria", "tesoreria"]. */
  function faltan(sol) { return Object.keys(VISTOS).filter(function (k) { return !(sol.vistos && sol.vistos[k]); }); }
  /** La fecha en que se completaron (la del último visto bueno), o "". */
  function fechaCompleta(sol) {
    if (faltan(sol).length) return "";
    return [sol.vistos.secretaria.fecha, sol.vistos.tesoreria.fecha].sort().pop();
  }

  // ── Del formulario de la web ─────────────────────────────────────────────
  var limpio = function (x, n) { return String(x == null ? "" : x).trim().slice(0, n || 200); };
  /**
   * Una solicitud a partir de lo que mandó el formulario (ya descifrado).
   * f: los datos del formulario; o: { id, archivo, recibida (fecha ISO), justificanteId }.
   */
  function desdeFormulario(f, o) {
    f = f || {};
    var tipoDoc = ["DNI", "NIE", "Pasaporte", "Otro"].indexOf(f.tipoDocumento) >= 0 ? f.tipoDocumento : "DNI";
    var recibida = String(o.recibida || f.enviada || "").slice(0, 10);
    var sol = Object.assign(vacia(F.esValida(recibida) ? recibida : F.hoy()), {
      id: o.id,
      nombre: limpio(f.nombre, 80), apellidos: limpio(f.apellidos, 120), tipoDocumento: tipoDoc,
      documento: tipoDoc === "Pasaporte" || tipoDoc === "Otro" ? limpio(f.documento, 30).toUpperCase() : V.normalizar(limpio(f.documento, 30)),
      fechaNacimiento: F.esValida(f.fechaNacimiento) ? f.fechaNacimiento : "",
      email: limpio(f.email, 120).toLowerCase(), telefono: limpio(f.telefono, 30),
      localidad: limpio(f.localidad, 80),
      intereses: (Array.isArray(f.intereses) ? f.intereses : []).map(function (x) { return limpio(x, 60); }).slice(0, 20),
      interesesMas: limpio(f.interesesMas, 1000), expectativas: limpio(f.expectativas, 2000),
      consentimientos: { proteccionDatos: f.proteccionDatos ? recibida : "", imagen: !!f.imagen, comunicaciones: !!f.comunicaciones },
      tutor: f.tutor && f.tutor.nombre ? { nombre: limpio(f.tutor.nombre, 120), documento: V.normalizar(limpio(f.tutor.documento, 30)),
        telefono: limpio(f.tutor.telefono, 30), email: limpio(f.tutor.email, 120), relacion: limpio(f.tutor.relacion, 40) } : null,
      iban: f.iban ? V.normalizar(limpio(f.iban, 40)) : "", titularCuenta: limpio(f.titularCuenta, 120),
      mandatoFecha: f.iban && f.mandato ? recibida : "",
      origen: { tipo: "web", archivo: o.archivo || "", recibida: o.recibida || "" },
      justificanteId: o.justificanteId || "",
      vistos: {},
    });
    return sol;
  }

  /** Ordenadas: las pendientes primero (las más antiguas antes) y luego lo resuelto, lo último arriba. */
  function ordenar(lista) {
    return (lista || []).slice().sort(function (a, b) {
      var pa = a.estado === "pendiente", pb = b.estado === "pendiente";
      if (pa !== pb) return pa ? -1 : 1;
      return pa ? String(a.fecha).localeCompare(String(b.fecha)) : String(b.fechaResolucion).localeCompare(String(a.fechaResolucion));
    });
  }

  return { ESTADOS: ESTADOS, VISTOS: VISTOS, vacia: vacia, validar: validar, coincidencias: coincidencias, admitir: admitir, rechazar: rechazar, reabrir: reabrir, ordenar: ordenar,
    darVisto: darVisto, quitarVisto: quitarVisto, faltan: faltan, fechaCompleta: fechaCompleta, desdeFormulario: desdeFormulario };
});
