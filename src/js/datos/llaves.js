/*
 * Intranet ABIES — Llaves: el llavero de cada persona, la llave de cada
 * compartimento y los tokens de GitHub (sin interfaz: tests/llaves.test.js).
 *
 * Es la pieza que hace que cada uno lea solo lo suyo. Funciona en el navegador
 * y en Node ≥ 20 (Web Crypto, sin librerías).
 *
 * ── El llavero de una persona (datos-comun/personas/<usuario>.json) ─────────
 *   · una CLAVE MAESTRA aleatoria (256 bits), envuelta con su contraseña
 *     (PBKDF2-SHA256, 600.000 iteraciones → AES-256-GCM);
 *   · su PAR de claves ECDH P-256: la pública en claro, la privada cifrada con
 *     una clave que sale de la maestra.
 *   Cambiar la contraseña solo vuelve a envolver la maestra. Al dar de alta a
 *   alguien, su llavero se crea con una contraseña PROVISIONAL (el enlace de
 *   alta + un PIN), que la persona cambia al entrar la primera vez.
 *
 * ── Los accesos (datos-llaves/accesos.json, solo lo escribe la Administración)
 *   personas[usuario] = { kid, publica, admin, activo, lee, escribe, alta }
 *   llaves[compartimento] = [{ id, version, creado, para: { usuario: caja }, anteriores }]
 *   tokens[repo] = { version, para: { usuario: caja }, rotar }
 *   recuperacion = { kid, publica, privada }   (la privada, con la clave de recuperación)
 *   buzones.socios = { kid, publica, privada, anteriores }   el BUZÓN de socios (ver abajo)
 *   directorio = nombres, correos y papeles, cifrados con la llave de «comun»
 *
 *   Cada «caja» es una llave (o un token) envuelta para la pública de una
 *   persona: ECDH con una clave de un solo uso y HKDF → AES-256-GCM. Solo su
 *   privada la abre. Quien administra no necesita la contraseña de nadie.
 *   «@recuperacion» es un destino más: con la clave de recuperación de la
 *   asociación se abre todo.
 *
 *   Una llave puede tener varias VERSIONES: la actual es la de versión más alta.
 *   Al ROTAR (alguien deja de tener acceso), la nueva lleva dentro las de antes
 *   («anteriores», cifradas con ella): quien sigue puede abrir lo guardado antes;
 *   quien se fue no abre nada guardado después.
 */
(function (raiz, fabrica) {
  var modulo = fabrica();
  if (typeof module === "object" && module.exports) module.exports = modulo;
  else (raiz.WA = raiz.WA || {}).Llaves = modulo;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var ITER_CONTRASENA = 600000;
  var ITER_RECUPERACION = 20000;   // la clave de recuperación es imposible de adivinar
  var RECUPERACION = "@recuperacion";
  var ECDH = { name: "ECDH", namedCurve: "P-256" };
  var enc = new TextEncoder(), dec = new TextDecoder();
  var sutil = function () { return crypto.subtle; };

  var fallo = function (msg, codigo) { var e = new Error(msg); e.codigo = codigo; e.code = codigo; return e; };
  var aleatorio = function (n) { return crypto.getRandomValues(new Uint8Array(n)); };
  function aB64(bytes) {
    var a = new Uint8Array(bytes), s = "";
    for (var i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function deB64(b64) {
    var s = atob(String(b64 || "")), a = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
    return a;
  }
  var idCorto = function () { return aB64(aleatorio(9)).replace(/[+/=]/g, "x"); };
  var igual = function (a, b) { if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  var ahora = function () { return new Date().toISOString(); };

  // ── Piezas ──────────────────────────────────────────────────────────────
  async function claveDeTexto(texto, sal, iter) {
    var base = await sutil().importKey("raw", enc.encode(texto), "PBKDF2", false, ["deriveKey"]);
    return sutil().deriveKey({ name: "PBKDF2", salt: sal, iterations: iter, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function claveAES(bytes) { return sutil().importKey("raw", bytes, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]); }
  async function cifrar(bytes, clave) {
    var iv = aleatorio(12);
    var ct = await sutil().encrypt({ name: "AES-GCM", iv: iv }, clave, bytes);
    return { iv: aB64(iv), ct: aB64(ct) };
  }
  async function descifrar(caja, clave, mensaje) {
    try { return new Uint8Array(await sutil().decrypt({ name: "AES-GCM", iv: deB64(caja.iv) }, clave, deB64(caja.ct))); }
    catch (e) { throw fallo(mensaje || "No se abre con esa clave.", "CONTRASENA"); }
  }
  async function hmac(clave, texto) {
    var k = await sutil().importKey("raw", clave, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return new Uint8Array(await sutil().sign("HMAC", k, enc.encode(texto)));
  }
  /** Una clave AES que sale de la maestra, para un uso («par», «local»…). */
  async function derivada(maestra, uso) { return claveAES(await hmac(maestra, "ABIES/" + uso)); }

  async function envolverConTexto(bytes, texto, iter) {
    var sal = aleatorio(16);
    var caja = await cifrar(bytes, await claveDeTexto(texto, sal, iter));
    return Object.assign({ kdf: "PBKDF2-SHA256", iter: iter, sal: aB64(sal) }, caja);
  }
  async function desenvolverConTexto(caja, texto, mensaje) {
    return descifrar(caja, await claveDeTexto(texto, deB64(caja.sal), caja.iter), mensaje);
  }

  // ── Pares ECDH y cajas para una pública ─────────────────────────────────
  async function huella(jwk) {
    var b = new Uint8Array(await sutil().digest("SHA-256", enc.encode(jwk.x + "." + jwk.y)));
    return aB64(b.slice(0, 12));
  }
  async function nuevoPar() {
    var k = await sutil().generateKey(ECDH, true, ["deriveBits"]);
    var p = await sutil().exportKey("jwk", k.publicKey);
    var publica = { kty: p.kty, crv: p.crv, x: p.x, y: p.y };
    return { kid: await huella(publica), publica: publica, privadaJwk: await sutil().exportKey("jwk", k.privateKey) };
  }
  async function importarPrivada(jwk, kid) {
    return { kid: kid, clave: await sutil().importKey("jwk", jwk, ECDH, false, ["deriveBits"]) };
  }
  async function claveCompartida(privada, publicaJwk, sal) {
    var pub = await sutil().importKey("jwk", publicaJwk, ECDH, false, []);
    var bits = await sutil().deriveBits({ name: "ECDH", public: pub }, privada, 256);
    var base = await sutil().importKey("raw", bits, "HKDF", false, ["deriveKey"]);
    return sutil().deriveKey({ name: "HKDF", hash: "SHA-256", salt: sal, info: enc.encode("ABIES/caja") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  /** Envuelve unos bytes para un destino { kid, publica }. */
  async function envolverPara(bytes, destino) {
    var efimera = await sutil().generateKey(ECDH, true, ["deriveBits"]);
    var epk = await sutil().exportKey("jwk", efimera.publicKey);
    var sal = aleatorio(16);
    var caja = await cifrar(bytes, await claveCompartida(efimera.privateKey, destino.publica, sal));
    return Object.assign({ kid: destino.kid, epk: { kty: epk.kty, crv: epk.crv, x: epk.x, y: epk.y }, sal: aB64(sal) }, caja);
  }
  async function desenvolverPara(caja, privada) {
    if (caja.kid !== privada.kid) throw fallo("Esta caja es para otra clave.", "CONTRASENA");
    return descifrar(caja, await claveCompartida(privada.clave, caja.epk, deB64(caja.sal)));
  }

  // ── El llavero de una persona ───────────────────────────────────────────
  /**
   * Crea un llavero. secreto: la contraseña (o la provisional del enlace de
   * alta, con provisional: true). Devuelve { llavero, maestra, privada }.
   */
  async function crearPersona(usuario, secreto, o) {
    o = o || {};
    var iter = o.iter || ITER_CONTRASENA;
    var maestra = aleatorio(32);
    var par = await nuevoPar();
    var t = ahora();
    var llavero = {
      v: 1, tipo: "llavero-abies", usuario: usuario, creado: t, actualizado: t,
      provisional: o.provisional ? { caduca: o.caduca || "" } : null,
      contrasena: await envolverConTexto(maestra, secreto, iter),
      par: { kid: par.kid, publica: par.publica, privada: await cifrar(enc.encode(JSON.stringify(par.privadaJwk)), await derivada(maestra, "par")) },
    };
    return { llavero: llavero, maestra: maestra, privada: await importarPrivada(par.privadaJwk, par.kid) };
  }
  var esLlavero = function (x) { return !!x && x.tipo === "llavero-abies" && x.v === 1 && !!x.contrasena && !!x.par; };

  /** Abre un llavero con su contraseña. { maestra, privada, kid, publica, provisional }. */
  async function abrirPersona(llavero, secreto) {
    if (!esLlavero(llavero)) throw fallo("Esto no es un llavero de la intranet.", "LLAVERO");
    var maestra = await desenvolverConTexto(llavero.contrasena, secreto, "La contraseña no es correcta.");
    var jwk = JSON.parse(dec.decode(await descifrar(llavero.par.privada, await derivada(maestra, "par"))));
    return { maestra: maestra, privada: await importarPrivada(jwk, llavero.par.kid), kid: llavero.par.kid, publica: llavero.par.publica,
      provisional: !!llavero.provisional };
  }

  /** Cambia la contraseña (la provisional deja de valer). */
  async function cambiarSecreto(llavero, maestra, nuevo, o) {
    return Object.assign({}, llavero, { contrasena: await envolverConTexto(maestra, nuevo, (o && o.iter) || ITER_CONTRASENA),
      provisional: null, actualizado: ahora() });
  }

  /** La clave con la que se cifra lo que se guarda en este dispositivo. */
  async function claveLocal(maestra) { return derivada(maestra, "local"); }
  async function cifrarDato(clave, obj) { return cifrar(enc.encode(JSON.stringify(obj)), clave); }
  async function descifrarDato(clave, caja) { return JSON.parse(dec.decode(await descifrar(caja, clave))); }

  // ── La clave de recuperación de la asociación ───────────────────────────
  var ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  function nuevaRecuperacion() {
    var b = aleatorio(20), bits = "", s = "";
    b.forEach(function (x) { bits += x.toString(2).padStart(8, "0"); });
    for (var i = 0; i < bits.length; i += 5) s += ALFABETO[parseInt(bits.slice(i, i + 5), 2)];
    return s.match(/.{4}/g).join("-");
  }
  var normalizarRecuperacion = function (s) {
    return String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  };
  async function parRecuperacion(codigo, o) {
    var par = await nuevoPar();
    return { kid: par.kid, publica: par.publica,
      privada: await envolverConTexto(enc.encode(JSON.stringify(par.privadaJwk)), normalizarRecuperacion(codigo), (o && o.iter) || ITER_RECUPERACION) };
  }
  async function abrirRecuperacion(accesos, codigo) {
    var r = accesos && accesos.recuperacion;
    if (!r) throw fallo("La intranet no tiene clave de recuperación.", "SIN_RECUPERACION");
    var jwk = JSON.parse(dec.decode(await desenvolverConTexto(r.privada, normalizarRecuperacion(codigo), "La clave de recuperación no es correcta.")));
    return importarPrivada(jwk, r.kid);
  }

  // ── Los accesos ─────────────────────────────────────────────────────────
  function accesosVacios() {
    return { v: 1, tipo: "accesos-abies", creado: ahora(), actualizado: ahora(), personas: {}, recuperacion: null, llaves: {}, tokens: {}, directorio: null };
  }
  var esAccesos = function (x) { return !!x && x.tipo === "accesos-abies" && x.v === 1; };
  var copiar = function (x) { return JSON.parse(JSON.stringify(x)); };

  /** El destino de una persona o de la recuperación: { kid, publica }. */
  function destino(accesos, id) {
    if (id === RECUPERACION) return accesos.recuperacion;
    var p = accesos.personas[id];
    return p && p.activo !== false ? { kid: p.kid, publica: p.publica } : null;
  }

  var ordenVersiones = function (a, b) { return (b.version - a.version) || (a.id < b.id ? -1 : 1); };
  function versionesDe(accesos, comp) { return ((accesos.llaves && accesos.llaves[comp]) || []).slice().sort(ordenVersiones); }

  /**
   * Una llave nueva para un compartimento, envuelta para esos destinos. Si ya
   * había, es una ROTACIÓN: la nueva lleva dentro las de antes («anteriores»).
   * Devuelve { accesos, llave (bytes), id }.
   */
  async function nuevaLlave(accesos, comp, destinos, deAntes) {
    var a = copiar(accesos);
    var llave = aleatorio(32), vs = versionesDe(a, comp), para = {};
    for (var i = 0; i < destinos.length; i++) {
      var d = destino(a, destinos[i]);
      if (d) para[destinos[i]] = await envolverPara(llave, d);
    }
    var anteriores = null;
    if (deAntes && deAntes.length) {
      anteriores = await cifrar(enc.encode(JSON.stringify(deAntes.map(function (x) { return { id: x.id, llave: aB64(x.bytes) }; }))), await claveAES(llave));
    }
    var v = { id: idCorto(), version: vs.length ? vs[0].version + 1 : 1, creado: ahora(), para: para, anteriores: anteriores };
    a.llaves = Object.assign({}, a.llaves);
    // Solo se guarda la versión nueva: las de antes van dentro de ella
    a.llaves[comp] = [v];
    a.actualizado = ahora();
    return { accesos: a, llave: llave, id: v.id };
  }

  /**
   * Lo que un destino abre de un compartimento: { actual: { id, bytes }, todas: [{ id, bytes }] }
   * o null si no tiene acceso.
   */
  async function abrirLlave(accesos, comp, quien, privada) {
    var v = versionesDe(accesos, comp)[0];
    if (!v || !v.para || !v.para[quien]) return null;
    var bytes;
    try { bytes = await desenvolverPara(v.para[quien], privada); } catch (e) { return null; }
    var todas = [{ id: v.id, bytes: bytes }];
    if (v.anteriores) {
      var lista = JSON.parse(dec.decode(await descifrar(v.anteriores, await claveAES(bytes))));
      lista.forEach(function (x) { todas.push({ id: x.id, bytes: deB64(x.llave) }); });
    }
    return { actual: todas[0], todas: todas };
  }

  /** Da la llave actual (ya abierta) a quien no la tiene. */
  async function entregarLlave(accesos, comp, llave, destinos) {
    var a = copiar(accesos), v = versionesDe(a, comp)[0];
    if (!v) throw fallo("El compartimento " + comp + " no tiene llave.", "LLAVE");
    for (var i = 0; i < destinos.length; i++) {
      var d = destino(a, destinos[i]);
      if (d && (!v.para[destinos[i]] || v.para[destinos[i]].kid !== d.kid)) v.para[destinos[i]] = await envolverPara(llave.bytes || llave, d);
    }
    a.llaves[comp] = [v];
    a.actualizado = ahora();
    return a;
  }
  /** Quién tiene la llave actual de un compartimento. */
  function conLlave(accesos, comp) { var v = versionesDe(accesos, comp)[0]; return v ? Object.keys(v.para || {}) : []; }

  /** Pone (o cambia) un token, envuelto para esos destinos. */
  async function ponerToken(accesos, repo, token, destinos) {
    var a = copiar(accesos), b = enc.encode(String(token)), para = {};
    for (var i = 0; i < destinos.length; i++) {
      var d = destino(a, destinos[i]);
      if (d) para[destinos[i]] = await envolverPara(b, d);
    }
    var antes = a.tokens[repo];
    a.tokens = Object.assign({}, a.tokens);
    a.tokens[repo] = { version: antes ? (antes.version || 1) + 1 : 1, puesto: ahora(), para: para, rotar: false };
    a.actualizado = ahora();
    return a;
  }
  /** Da un token (ya abierto) a más destinos, o se lo quita a quien sobre. */
  async function repartirToken(accesos, repo, token, destinos) {
    var a = copiar(accesos), t = a.tokens[repo];
    if (!t) return a;
    var para = {};
    for (var i = 0; i < destinos.length; i++) {
      var d = destino(a, destinos[i]);
      if (!d) continue;
      para[destinos[i]] = t.para[destinos[i]] && t.para[destinos[i]].kid === d.kid ? t.para[destinos[i]] : await envolverPara(enc.encode(String(token)), d);
    }
    // A quien se le quita, el token ya lo vio: hay que cambiarlo en GitHub
    var quitados = Object.keys(t.para).filter(function (x) { return !para[x]; });
    a.tokens[repo] = Object.assign({}, t, { para: para, rotar: t.rotar || quitados.length > 0 });
    a.actualizado = ahora();
    return a;
  }
  /** Los tokens que abre un destino: { repo: token }. */
  async function abrirTokens(accesos, quien, privada) {
    var r = {};
    var repos = Object.keys(accesos.tokens || {});
    for (var i = 0; i < repos.length; i++) {
      var caja = accesos.tokens[repos[i]].para && accesos.tokens[repos[i]].para[quien];
      if (!caja) continue;
      try { r[repos[i]] = dec.decode(await desenvolverPara(caja, privada)); } catch (e) { /* para otra clave: se rehará */ }
    }
    return r;
  }

  // ── El directorio: nombres, correos y papeles, cifrados con la llave de «comun»
  async function cifrarDirectorio(directorio, llaveComun) {
    return Object.assign({ llave: llaveComun.id }, await cifrar(enc.encode(JSON.stringify(directorio)), await claveAES(llaveComun.bytes)));
  }
  async function abrirDirectorio(accesos, llaves) {
    var caja = accesos.directorio;
    if (!caja || !llaves) return { personas: {}, departamentos: [] };
    var l = llaves.todas.filter(function (x) { return x.id === caja.llave; })[0] || llaves.actual;
    return JSON.parse(dec.decode(await descifrar(caja, await claveAES(l.bytes))));
  }

  // ── Buzones: lo que llega de fuera (el formulario de alta de la web) ────
  /*
   * Un buzón es un par de claves ECDH. La pública se publica (la usa el
   * formulario de la web para cerrar el SOBRE en el navegador de quien lo
   * rellena); la privada va cifrada con la llave del compartimento al que
   * pertenece (socios), así que solo la abre quien lee socios. Si esa llave
   * rota, el buzón se rehace con un par nuevo y los de antes van dentro
   * («anteriores»), para poder abrir los sobres que llegaron antes del cambio.
   *
   * SOBRE: { v: 1, tipo: "abies-sobre", kid, epk, sal, iv, ct } (lo de envolverPara).
   */
  async function crearBuzon(llave, deAntes) {
    var par = await nuevoPar();
    var clave = await claveAES(llave.bytes);
    var anteriores = deAntes && deAntes.length ? Object.assign({ llave: llave.id }, await cifrar(enc.encode(JSON.stringify(deAntes)), clave)) : null;
    return { kid: par.kid, publica: par.publica, creado: ahora(),
      privada: Object.assign({ llave: llave.id }, await cifrar(enc.encode(JSON.stringify(par.privadaJwk)), clave)), anteriores: anteriores };
  }
  /** Las privadas del buzón (la actual y las de antes) como [{ kid, jwk }]. llaves: las del compartimento. */
  async function privadasBuzon(buzon, llaves) {
    var abrir = async function (caja) {
      var l = llaves.todas.filter(function (x) { return x.id === caja.llave; })[0];
      if (!l) throw fallo("El buzón está cifrado con una llave que no tienes.", "CONTRASENA");
      return JSON.parse(dec.decode(await descifrar(caja, await claveAES(l.bytes))));
    };
    var r = [{ kid: buzon.kid, jwk: await abrir(buzon.privada) }];
    if (buzon.anteriores) r = r.concat(await abrir(buzon.anteriores));
    return r;
  }
  /** Rehace el buzón con un par nuevo, cifrado con la llave nueva del compartimento. */
  async function rehacerBuzon(buzon, llavesViejas, llaveNueva) {
    return crearBuzon(llaveNueva, await privadasBuzon(buzon, llavesViejas));
  }
  /** Lo que se necesita para abrir sobres: [{ kid, clave }]. */
  async function abrirBuzon(buzon, llaves) {
    var ps = await privadasBuzon(buzon, llaves), r = [];
    for (var i = 0; i < ps.length; i++) r.push(await importarPrivada(ps[i].jwk, ps[i].kid));
    return r;
  }
  /** Cierra un sobre para la pública de un buzón (lo hace el formulario de la web). */
  async function cerrarSobre(objeto, publico) {
    return Object.assign({ v: 1, tipo: "abies-sobre" }, await envolverPara(enc.encode(JSON.stringify(objeto)), publico));
  }
  /** Abre un sobre con las privadas del buzón. */
  async function abrirSobre(sobre, privadas) {
    if (!sobre || sobre.tipo !== "abies-sobre") throw fallo("Esto no es un sobre de la intranet.", "SOBRE");
    var p = privadas.filter(function (x) { return x.kid === sobre.kid; })[0];
    if (!p) throw fallo("Este sobre se cerró para una llave que no tienes.", "CONTRASENA");
    return JSON.parse(dec.decode(await desenvolverPara(sobre, p)));
  }

  // ── Los datos de un compartimento, cifrados con su llave ─────────────────
  /** { v, tipo, compartimento, llave (id de la versión), iv, ct } */
  async function cifrarTrozo(comp, objeto, llave) {
    return Object.assign({ v: 1, tipo: "abies-compartimento", compartimento: comp, llave: llave.id },
      await cifrar(enc.encode(JSON.stringify(objeto)), await claveAES(llave.bytes)));
  }
  function llaveDe(bloque, llaves) {
    var l = llaves && llaves.todas.filter(function (x) { return x.id === bloque.llave; })[0];
    if (!l) throw fallo("Estos datos están cifrados con una llave que no tienes.", "CONTRASENA");
    return l;
  }
  async function descifrarTrozo(bloque, llaves) {
    return JSON.parse(dec.decode(await descifrar(bloque, await claveAES(llaveDe(bloque, llaves).bytes), "No se han podido descifrar los datos.")));
  }
  async function cifrarBytes(bytes, llave) {
    return Object.assign({ v: 1, tipo: "abies-adjunto", llave: llave.id }, await cifrar(bytes, await claveAES(llave.bytes)));
  }
  async function descifrarBytes(bloque, llaves) {
    return descifrar(bloque, await claveAES(llaveDe(bloque, llaves).bytes), "No se ha podido descifrar el adjunto.");
  }

  return {
    ITER_CONTRASENA: ITER_CONTRASENA, ITER_RECUPERACION: ITER_RECUPERACION, RECUPERACION: RECUPERACION,
    aB64: aB64, deB64: deB64, aleatorio: aleatorio, igual: igual, idCorto: idCorto,
    crearPersona: crearPersona, abrirPersona: abrirPersona, cambiarSecreto: cambiarSecreto, esLlavero: esLlavero,
    claveLocal: claveLocal, cifrarDato: cifrarDato, descifrarDato: descifrarDato,
    nuevaRecuperacion: nuevaRecuperacion, normalizarRecuperacion: normalizarRecuperacion, parRecuperacion: parRecuperacion, abrirRecuperacion: abrirRecuperacion,
    accesosVacios: accesosVacios, esAccesos: esAccesos, destino: destino,
    nuevaLlave: nuevaLlave, abrirLlave: abrirLlave, entregarLlave: entregarLlave, conLlave: conLlave,
    ponerToken: ponerToken, repartirToken: repartirToken, abrirTokens: abrirTokens,
    cifrarDirectorio: cifrarDirectorio, abrirDirectorio: abrirDirectorio,
    cifrarTrozo: cifrarTrozo, descifrarTrozo: descifrarTrozo, cifrarBytes: cifrarBytes, descifrarBytes: descifrarBytes,
    crearBuzon: crearBuzon, rehacerBuzon: rehacerBuzon, abrirBuzon: abrirBuzon, cerrarSobre: cerrarSobre, abrirSobre: abrirSobre,
    envolverPara: envolverPara, desenvolverPara: desenvolverPara,
  };
});
