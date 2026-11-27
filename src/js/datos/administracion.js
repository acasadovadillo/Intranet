/*
 * Intranet ABIES — Administración: crear la intranet, dar de alta y de baja,
 * cambiar papeles y repartir llaves y tokens (sin interfaz:
 * tests/administracion.test.js).
 *
 * Trabaja sobre un ESTADO con lo que quien administra tiene abierto:
 *   { accesos, llaves: { comp: { actual, todas } }, tokens: { repo: texto }, directorio }
 * y devuelve uno nuevo (no toca el que recibe). Quien lo usa sube después
 * accesos.json (y el llavero de quien se da de alta) a GitHub.
 *
 * La regla de todo es reconciliar(): a partir de quién está y de sus papeles
 * (logica/permisos.js), cada persona tiene que tener la llave de lo que lee y
 * el token de lo que escribe, y nadie más. Si alguien tiene una llave que ya no
 * le toca, esa llave ROTA: la nueva va solo para quien sigue, con las de antes
 * dentro. Un token no se puede «rotar» desde aquí (lo crea GitHub): se le quita
 * a quien sobra y queda marcado para cambiarlo en GitHub («rotar»).
 *
 * Los tokens: «lectura» (solo lee todos los repositorios de datos; lo tienen
 * todos), uno por compartimento (escribir en su repositorio), «buzon» (borrar
 * del buzón lo ya recogido: quien escribe en socios) y «llaves» (escribir
 * accesos.json: solo la Administración).
 *
 * El BUZÓN de socios (Llaves.crearBuzon) sale de aquí también: se crea con la
 * llave de socios y se rehace cuando esa llave rota.
 */
(function (raiz, fabrica) {
  var dep = typeof require === "function"
    ? { L: require("./llaves.js"), P: require("../logica/permisos.js") }
    : { L: raiz.WA.Llaves, P: raiz.WA.Permisos };
  var modulo = fabrica(dep.L, dep.P);
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Administracion = modulo;
})(typeof self !== "undefined" ? self : this, function (L, P) {
  "use strict";

  var REC = L.RECUPERACION;
  var REPOS = ["lectura"].concat(P.TODOS, ["buzon", "llaves"]);
  var DIAS_ENLACE = 14;
  var fallo = function (msg, codigo) { var e = new Error(msg); e.codigo = codigo; return e; };
  var copiar = function (x) { return JSON.parse(JSON.stringify(x)); };
  var ahora = function () { return new Date().toISOString(); };

  function normalizarUsuario(u) {
    return String(u || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/[^a-z0-9._-]+/g, "");
  }
  function validarUsuario(u) {
    if (!/^[a-z0-9][a-z0-9._-]{1,30}$/.test(u)) throw fallo("El usuario va en minúsculas, sin espacios ni tildes (p. ej. «laura» o «laura.g»).", "USUARIO");
  }

  /** Quién es una persona, juntando accesos y directorio. */
  function persona(estado, usuario) {
    var a = estado.accesos.personas[usuario];
    if (!a) return null;
    var d = (estado.directorio.personas || {})[usuario] || {};
    return { usuario: usuario, nombre: d.nombre || usuario, email: d.email || "", papeles: d.papeles || [], admin: !!a.admin,
      activo: a.activo !== false, alta: a.alta || d.alta || "", baja: d.baja || "", pendiente: !!a.pendiente };
  }
  function personas(estado) {
    return Object.keys(estado.accesos.personas).map(function (u) { return persona(estado, u); })
      .sort(function (x, y) { return (y.activo - x.activo) || String(x.nombre).localeCompare(String(y.nombre), "es"); });
  }

  /**
   * Los tokens que le tocan a una persona. La Administración los guarda todos
   * para poder dárselos a quien entre (lee todo igualmente); con ellos no edita
   * más de lo que le dan sus papeles: lo que sube lo decide P.de(p).escribe.
   */
  function tokensDe(p) {
    if (p.admin) return REPOS.slice();
    var esc = P.de(p).escribe;
    return ["lectura"].concat(esc, esc.indexOf("socios") >= 0 ? ["buzon"] : []);
  }

  /** Cada uno, la llave de lo que lee y el token de lo que escribe; nadie más. */
  async function reconciliar(estado) {
    var e = { accesos: copiar(estado.accesos), llaves: Object.assign({}, estado.llaves), tokens: Object.assign({}, estado.tokens), directorio: copiar(estado.directorio) };
    var activos = personas(e).filter(function (p) { return p.activo; });
    var rotadas = [];
    for (var i = 0; i < P.TODOS.length; i++) {
      var comp = P.TODOS[i];
      var deben = activos.filter(function (p) { return P.de(p).lee.indexOf(comp) >= 0; }).map(function (p) { return p.usuario; }).concat([REC]);
      var tienen = L.conLlave(e.accesos, comp);
      var sobran = tienen.filter(function (x) { return deben.indexOf(x) < 0; });
      if (!e.llaves[comp]) throw fallo("No tienes la llave de " + comp + ": no puedes repartirla.", "LLAVE");
      if (sobran.length) {
        var r = await L.nuevaLlave(e.accesos, comp, deben, e.llaves[comp].todas);
        e.accesos = r.accesos;
        var nueva = { id: r.id, bytes: r.llave };
        e.llaves[comp] = { actual: nueva, todas: [nueva].concat(e.llaves[comp].todas) };
        rotadas.push(comp);
      } else {
        e.accesos = await L.entregarLlave(e.accesos, comp, e.llaves[comp].actual, deben);
      }
    }
    // El buzón de socios: se crea la primera vez y se rehace si su llave rotó
    e.accesos.buzones = Object.assign({}, e.accesos.buzones);
    var bz = e.accesos.buzones.socios;
    if (!bz) e.accesos.buzones.socios = await L.crearBuzon(e.llaves.socios.actual);
    else if (bz.privada.llave !== e.llaves.socios.actual.id) e.accesos.buzones.socios = await L.rehacerBuzon(bz, e.llaves.socios, e.llaves.socios.actual);
    for (var j = 0; j < REPOS.length; j++) {
      var repo = REPOS[j];
      if (!e.accesos.tokens[repo] || e.tokens[repo] == null) continue;
      var conT = activos.filter(function (p) { return tokensDe(p).indexOf(repo) >= 0; }).map(function (p) { return p.usuario; }).concat([REC]);
      e.accesos = await L.repartirToken(e.accesos, repo, e.tokens[repo], conT);
    }
    // Lo que puede cada uno, en claro, para que la app sepa qué intentar (lo que manda son las llaves)
    Object.keys(e.accesos.personas).forEach(function (u) {
      var p = persona(e, u), d = P.de(p);
      e.accesos.personas[u].lee = p.activo ? d.lee : [];
      e.accesos.personas[u].escribe = p.activo ? d.escribe : [];
    });
    e.accesos.directorio = await L.cifrarDirectorio(e.directorio, e.llaves.comun.actual);
    e.rotadas = rotadas;
    return e;
  }

  /**
   * La primera vez: la intranet vacía, con quien la crea como Administración.
   * o = { usuario, nombre, email, papeles, contrasena, tokens: { repo: texto }, departamentos }
   * Devuelve { estado, llavero, recuperacion, maestra, privada }.
   */
  async function crearIntranet(o, opciones) {
    var usuario = normalizarUsuario(o.usuario);
    validarUsuario(usuario);
    var yo = await L.crearPersona(usuario, o.contrasena, opciones);
    var recuperacion = L.nuevaRecuperacion();
    var accesos = L.accesosVacios();
    accesos.recuperacion = await L.parRecuperacion(recuperacion, opciones);
    accesos.personas[usuario] = { kid: yo.llavero.par.kid, publica: yo.llavero.par.publica, admin: true, activo: true, alta: ahora() };
    var llaves = {};
    for (var i = 0; i < P.TODOS.length; i++) {
      var r = await L.nuevaLlave(accesos, P.TODOS[i], [usuario, REC]);
      accesos = r.accesos;
      var l = { id: r.id, bytes: r.llave };
      llaves[P.TODOS[i]] = { actual: l, todas: [l] };
    }
    var tokens = {};
    for (var j = 0; j < REPOS.length; j++) {
      var t = o.tokens && o.tokens[REPOS[j]];
      if (!t) continue;
      tokens[REPOS[j]] = String(t).trim();
      accesos = await L.ponerToken(accesos, REPOS[j], tokens[REPOS[j]], [usuario, REC]);
    }
    var directorio = { departamentos: (o.departamentos || P.DEPARTAMENTOS).slice(), personas: {} };
    directorio.personas[usuario] = { nombre: String(o.nombre || usuario).trim(), email: String(o.email || "").trim(), papeles: o.papeles || [{ papel: "Presidencia" }], alta: ahora() };
    var estado = await reconciliar({ accesos: accesos, llaves: llaves, tokens: tokens, directorio: directorio });
    return { estado: estado, llavero: yo.llavero, recuperacion: recuperacion, maestra: yo.maestra, privada: yo.privada };
  }

  // El enlace de alta: un código largo (va en el enlace) y un PIN (se dice aparte)
  function codigoAlta() { return L.aB64(L.aleatorio(15)).replace(/[+/=]/g, "x"); }
  function pinAlta() {
    var n = L.aleatorio(4), v = ((n[0] << 24) | (n[1] << 16) | (n[2] << 8) | n[3]) >>> 0;
    return String(v % 1000000).padStart(6, "0");
  }
  var secretoAlta = function (codigo, pin) { return String(codigo) + "·" + String(pin).replace(/\D/g, ""); };
  function caduca() { var d = new Date(); d.setDate(d.getDate() + DIAS_ENLACE); return d.toISOString(); }

  async function llaveroProvisional(usuario, opciones) {
    var codigo = codigoAlta(), pin = pinAlta();
    var r = await L.crearPersona(usuario, secretoAlta(codigo, pin), Object.assign({ provisional: true, caduca: caduca() }, opciones));
    return { llavero: r.llavero, codigo: codigo, pin: pin };
  }

  /**
   * Da de alta a una persona: su llavero provisional y sus llaves y tokens.
   * o = { usuario, nombre, email, papeles, admin }. Devuelve { estado, llavero, codigo, pin }.
   */
  async function alta(estado, o, opciones) {
    var usuario = normalizarUsuario(o.usuario);
    validarUsuario(usuario);
    var ya = estado.accesos.personas[usuario];
    if (ya && ya.activo !== false) throw fallo("Ya hay alguien con el usuario «" + usuario + "».", "USUARIO");
    if (!String(o.nombre || "").trim()) throw fallo("Falta el nombre.", "NOMBRE");
    var nuevo = await llaveroProvisional(usuario, opciones);
    var e = { accesos: copiar(estado.accesos), llaves: estado.llaves, tokens: estado.tokens, directorio: copiar(estado.directorio) };
    e.accesos.personas[usuario] = { kid: nuevo.llavero.par.kid, publica: nuevo.llavero.par.publica, admin: !!o.admin, activo: true, alta: ahora(), pendiente: true };
    e.directorio.personas[usuario] = { nombre: String(o.nombre).trim(), email: String(o.email || "").trim(), papeles: o.papeles || [], alta: ahora() };
    return { estado: await reconciliar(e), llavero: nuevo.llavero, codigo: nuevo.codigo, pin: nuevo.pin, usuario: usuario };
  }

  /** Cambia nombre, correo, papeles o si administra. Si pierde acceso a algo, esa llave rota. */
  async function cambiar(estado, usuario, o) {
    var a = estado.accesos.personas[usuario];
    if (!a || a.activo === false) throw fallo("Esa persona no está dada de alta.", "USUARIO");
    var e = { accesos: copiar(estado.accesos), llaves: estado.llaves, tokens: estado.tokens, directorio: copiar(estado.directorio) };
    var d = e.directorio.personas[usuario] = Object.assign({}, e.directorio.personas[usuario]);
    if (o.nombre != null) d.nombre = String(o.nombre).trim();
    if (o.email != null) d.email = String(o.email).trim();
    if (o.papeles) d.papeles = o.papeles;
    if (o.admin != null) {
      var admins = personas(estado).filter(function (p) { return p.activo && p.admin && p.usuario !== usuario; });
      if (!o.admin && !admins.length) throw fallo("Tiene que quedar al menos una persona en la Administración.", "ADMIN");
      e.accesos.personas[usuario].admin = !!o.admin;
    }
    return reconciliar(e);
  }

  /** Baja: deja de tener llaves y tokens; las suyas rotan. Su ficha queda en el directorio. */
  async function baja(estado, usuario) {
    var a = estado.accesos.personas[usuario];
    if (!a || a.activo === false) throw fallo("Esa persona no está dada de alta.", "USUARIO");
    var otros = personas(estado).filter(function (p) { return p.activo && p.admin && p.usuario !== usuario; });
    if (a.admin && !otros.length) throw fallo("Es la única persona en la Administración: antes, da la Administración a otra.", "ADMIN");
    var e = { accesos: copiar(estado.accesos), llaves: estado.llaves, tokens: estado.tokens, directorio: copiar(estado.directorio) };
    e.accesos.personas[usuario] = { activo: false, alta: a.alta, admin: false, baja: ahora() };
    e.directorio.personas[usuario] = Object.assign({}, e.directorio.personas[usuario], { baja: ahora() });
    return reconciliar(e);
  }

  /** Un enlace nuevo (olvidó la contraseña, o cambia de todo): par nuevo, mismas llaves. */
  async function reiniciar(estado, usuario, opciones) {
    var a = estado.accesos.personas[usuario];
    if (!a || a.activo === false) throw fallo("Esa persona no está dada de alta.", "USUARIO");
    var nuevo = await llaveroProvisional(usuario, opciones);
    var e = { accesos: copiar(estado.accesos), llaves: estado.llaves, tokens: estado.tokens, directorio: estado.directorio };
    e.accesos.personas[usuario] = Object.assign({}, a, { kid: nuevo.llavero.par.kid, publica: nuevo.llavero.par.publica, pendiente: true });
    return { estado: await reconciliar(e), llavero: nuevo.llavero, codigo: nuevo.codigo, pin: nuevo.pin, usuario: usuario };
  }

  /** La persona ya entró con su contraseña: deja de estar pendiente. */
  function activada(estado, usuario) {
    var e = { accesos: copiar(estado.accesos), llaves: estado.llaves, tokens: estado.tokens, directorio: estado.directorio };
    if (e.accesos.personas[usuario]) delete e.accesos.personas[usuario].pendiente;
    return e;
  }

  /** Pone o cambia un token (el de GitHub, ya creado allí). */
  async function cambiarToken(estado, repo, token) {
    if (REPOS.indexOf(repo) < 0) throw fallo("Repositorio desconocido: " + repo, "REPO");
    token = String(token || "").trim();
    if (!token) throw fallo("Pega el token.", "TOKEN");
    var e = { accesos: copiar(estado.accesos), llaves: estado.llaves, tokens: Object.assign({}, estado.tokens), directorio: estado.directorio };
    e.accesos = await L.ponerToken(e.accesos, repo, token, [REC]);
    e.tokens[repo] = token;
    return reconciliar(e);
  }

  /** Cambia los departamentos. */
  async function ponerDepartamentos(estado, lista) {
    var e = { accesos: estado.accesos, llaves: estado.llaves, tokens: estado.tokens, directorio: copiar(estado.directorio) };
    e.directorio.departamentos = (lista || []).map(function (x) { return String(x).trim(); }).filter(Boolean);
    return reconciliar(e);
  }

  /** Una clave de recuperación nueva (la de antes deja de abrir lo que venga después). */
  async function nuevaRecuperacion(estado, opciones) {
    var codigo = L.nuevaRecuperacion();
    var e = { accesos: copiar(estado.accesos), llaves: estado.llaves, tokens: estado.tokens, directorio: estado.directorio };
    e.accesos.recuperacion = await L.parRecuperacion(codigo, opciones);
    return { estado: await reconciliar(e), recuperacion: codigo };
  }

  /** Lo que alguien abre de los accesos: llaves, tokens y directorio. */
  async function abrir(accesos, quien, privada) {
    var llaves = {};
    for (var i = 0; i < P.TODOS.length; i++) {
      var l = await L.abrirLlave(accesos, P.TODOS[i], quien, privada);
      if (l) llaves[P.TODOS[i]] = l;
    }
    var directorio = llaves.comun ? await L.abrirDirectorio(accesos, llaves.comun) : { personas: {}, departamentos: [] };
    return { accesos: accesos, llaves: llaves, tokens: await L.abrirTokens(accesos, quien, privada), directorio: directorio };
  }

  /** ¿Le falta algún token a la Administración, o hay que cambiar alguno en GitHub? */
  function revisarTokens(estado) {
    return REPOS.map(function (r) {
      var t = estado.accesos.tokens[r];
      return { repo: r, puesto: !!t, rotar: !!(t && t.rotar), fecha: t ? t.puesto : "" };
    });
  }

  return { REPOS: REPOS, DIAS_ENLACE: DIAS_ENLACE, normalizarUsuario: normalizarUsuario, persona: persona, personas: personas, tokensDe: tokensDe,
    reconciliar: reconciliar, crearIntranet: crearIntranet, alta: alta, cambiar: cambiar, baja: baja, reiniciar: reiniciar, activada: activada,
    cambiarToken: cambiarToken, ponerDepartamentos: ponerDepartamentos, nuevaRecuperacion: nuevaRecuperacion, abrir: abrir,
    revisarTokens: revisarTokens, secretoAlta: secretoAlta };
});
