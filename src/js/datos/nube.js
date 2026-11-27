/*
 * Intranet ABIES — Guardar en GitHub y traer lo de los demás, por compartimentos.
 *
 * Lo de la asociación se guarda en dos sitios, siempre cifrado:
 *
 *   1. En este dispositivo (IndexedDB, datos/boveda.js), en cuanto cambia algo,
 *      cifrado con una clave que sale de la contraseña de quien entra.
 *   2. En GitHub, unos segundos después (autoguardado), al pulsar Guardar o ⌘S:
 *      el documento se PARTE (datos/compartimentos.js) y cada trozo va a su
 *      repositorio (datos-<compartimento>/datos.enc), cifrado con su llave.
 *
 * Solo se trae lo que se puede leer (se tiene su llave) y solo se sube lo que
 * se puede escribir (lo dicen los papeles y hace falta su token). Si otro
 * guardó entre medias, GitHub rechaza la escritura: se trae lo suyo, se MEZCLA
 * registro a registro (datos/mezcla.js) y se vuelve a intentar.
 *
 * Los adjuntos van en el repositorio de su compartimento (adjuntos/<id>.enc).
 * Cada vez que se sincroniza se mira también accesos.json: si la Administración
 * ha cambiado algo (una llave que rota, un papel nuevo), la sesión lo recoge.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA;
  var G = function () { return WA.GitHub; };
  var C = function () { return WA.Compartimentos; };

  var S = {
    ctx: null,        // { doc(), reemplazar(doc), clave (la de este dispositivo), alAccesos(accesos, sha) }
    p: null,          // { usuario, nombre, lee, escribe, llaves, tokens }
    sha: {}, subido: {}, llaveRemota: {}, shaAccesos: null,
    estado: "local", error: null, virgen: false, gen: 0,
  };

  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* lleno o bloqueado */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } },
  };
  var k = function (n) { return WA.Entorno.prefijo + "nube:" + S.p.usuario + ":" + n; };
  var leerJSON = function (n, def) { try { var v = JSON.parse(ls.get(k(n))); return v == null ? def : v; } catch (e) { return def; } };
  var ponerJSON = function (n, v) { ls.set(k(n), JSON.stringify(v)); };

  /** Una huella rápida de un texto (FNV-1a), para saber si un trozo cambió desde que se subió. */
  function huella(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return s.length.toString(36) + "." + h.toString(36);
  }

  /** ¿No hay nada en este trozo? (ni registros, ni apuntes, ni adjuntos) */
  function vacio(t) {
    return Object.keys(t).every(function (k) {
      if (k === "asociacion" || k === "config") return false;
      return !Array.isArray(t[k]) || !t[k].length;
    });
  }

  /** La huella de un trozo, sin la fecha de «modificado» del documento entero (cambia con cualquier cosa). */
  function huellaTrozo(t) {
    var m = t.meta || {};
    return huella(JSON.stringify(Object.assign({}, t, { meta: { creado: m.creado, cambios: m.cambios } })));
  }

  // ── Qué se lee y qué se escribe ───────────────────────────────────────────
  var lectura = function () { return S.p && S.p.tokens.lectura; };
  function seLee() { return S.p ? S.p.lee.filter(function (c) { return S.p.llaves[c]; }) : []; }
  function seEscribe() { return S.p ? S.p.escribe.filter(function (c) { return S.p.llaves[c] && S.p.tokens[c]; }) : []; }

  // ── Lo pendiente ──────────────────────────────────────────────────────────
  function listaAdjuntos() {
    var l = leerJSON("adjuntos", null);
    return l && Array.isArray(l.subir) && Array.isArray(l.borrar) ? l : { subir: [], borrar: [] };
  }
  function ponerLista(l) { if (!l.subir.length && !l.borrar.length) ls.del(k("adjuntos")); else ponerJSON("adjuntos", l); }
  function pendiente() {
    if (!S.p) return false;
    var l = listaAdjuntos();
    return ls.get(k("pendiente")) === "1" || l.subir.length > 0 || l.borrar.length > 0;
  }
  var autoguardado = function () { return !S.p || ls.get(k("auto")) !== "0"; };
  /** ¿Hay algo en GitHub cifrado con una llave que ya rotó? Quien puede escribir lo vuelve a cifrar. */
  function hayQueRecifrar() {
    return seEscribe().some(function (c) { return S.llaveRemota[c] && S.llaveRemota[c] !== S.p.llaves[c].actual.id; });
  }

  // ── El estado (el pie de la barra lateral) ────────────────────────────────
  function estado(e, error) {
    S.estado = e;
    S.error = error || null;
    if (WA.App && WA.App.pintarEstado) WA.App.pintarEstado();
    if (WA.App && /ajustes\/sincronizacion/.test(location.hash) && !document.querySelector("dialog[open]")) WA.App.repintar();
  }
  function textoEstado() {
    switch (S.estado) {
      case "ok": return "Todo guardado y subido a GitHub, cifrado.";
      case "subiendo": return "Sincronizando con GitHub…";
      case "pendiente": return autoguardado()
        ? "Guardado en este dispositivo. Se subirá a GitHub en cuanto haya conexión."
        : "Guardado en este dispositivo. Súbelo con Guardar o ⌘S.";
      case "local": return "Sin conexión con GitHub: lo de aquí se queda en este dispositivo hasta que la haya.";
      case "auth": return S.error || "Un token de GitHub no vale: avisa a la Administración.";
      default: return S.error || "No se ha podido sincronizar con GitHub.";
    }
  }
  function errorSync(e) {
    console.error(e);
    if (e.code === "AUTH") return estado("auth", e.message);
    if (e.code === "CONTRASENA" || e.codigo === "CONTRASENA") return estado("error", e.message);
    if (!navigator.onLine || e instanceof TypeError) return estado("pendiente");
    estado("error", e.message || String(e));
  }

  // ── Traer ─────────────────────────────────────────────────────────────────
  /** accesos.json: si ha cambiado, la sesión vuelve a abrir sus llaves. */
  async function traerAccesos() {
    var res = await G().leer(lectura(), "llaves", G().ACCESOS);
    if (!res || res.sha === S.shaAccesos) return;
    S.shaAccesos = res.sha;
    await S.ctx.alAccesos(JSON.parse(res.texto), res.sha);
  }

  /** Lo de cada compartimento que se lee, mezclado con lo de aquí. */
  async function traer() {
    var actual = S.ctx.doc(), partes = C().partir(actual), cambio = false, quitados = [];
    var lee = seLee();
    for (var i = 0; i < lee.length; i++) {
      var comp = lee[i];
      var res = await G().leer(lectura(), comp, G().DATOS);
      if (!res) { S.sha[comp] = null; continue; }
      var bloque = JSON.parse(res.texto);
      S.llaveRemota[comp] = bloque.llave;   // aunque no haya cambiado: por si su llave rotó
      if (res.sha === S.sha[comp]) continue;
      var remoto = await WA.Llaves.descifrarTrozo(bloque, S.p.llaves[comp]);
      var mezcla = S.virgen ? WA.Esquema.migrar(remoto) : WA.Mezcla.mezclar(partes[comp], remoto);
      quitados = quitados.concat(WA.Mezcla.borradosNuevos(partes[comp], remoto));
      partes[comp] = C().partir(mezcla)[comp];
      S.sha[comp] = res.sha;
      S.llaveRemota[comp] = bloque.llave;
      // Lo que se acaba de traer ya está en GitHub: no hace falta volver a subirlo
      if (huellaTrozo(C().partir(remoto)[comp]) === huellaTrozo(partes[comp])) S.subido[comp] = huellaTrozo(partes[comp]);
      cambio = true;
    }
    ponerJSON("sha", S.sha);
    ponerJSON("subido", S.subido);
    ponerJSON("llaveRemota", S.llaveRemota);
    S.virgen = false;
    if (!cambio) return;
    var trozos = {};
    lee.forEach(function (c) { trozos[c] = partes[c]; });
    var nuevo = C().juntar(trozos);
    if (JSON.stringify(nuevo) !== JSON.stringify(WA.Esquema.migrar(actual))) await S.ctx.reemplazar(nuevo);
    for (var j = 0; j < quitados.length; j++) await WA.Boveda.borrarArchivo(quitados[j]).catch(function () {});
  }

  // ── Subir ─────────────────────────────────────────────────────────────────
  var tSubida = null, subiendo = null, otraVez = false;
  function programarSubida(ms) { clearTimeout(tSubida); tSubida = setTimeout(subir, ms); }

  /** Un cambio guardado en este dispositivo: queda pendiente y, con autoguardado, se sube en unos segundos. */
  function cambio() {
    if (!S.ctx) return;
    S.virgen = false;
    ls.set(k("pendiente"), "1");
    if (!lectura()) estado("local");
    else if (autoguardado()) programarSubida(4000);
    else estado("pendiente");
  }

  var mensaje = function (comp) { return "Intranet ABIES (" + comp + "): cambios de " + (S.p.nombre || S.p.usuario); };

  async function subirTrozos() {
    for (var intento = 0; ; intento++) {
      var partes = C().partir(S.ctx.doc()), escribe = seEscribe();
      try {
        for (var i = 0; i < escribe.length; i++) {
          var comp = escribe[i], h = huellaTrozo(partes[comp]), llave = S.p.llaves[comp].actual;
          if (h === S.subido[comp] && (S.llaveRemota[comp] || llave.id) === llave.id) continue;
          // Un compartimento sin nada, que nunca se subió, no se sube (no hace falta su token)
          if (!S.sha[comp] && vacio(partes[comp])) continue;
          var bloque = await WA.Llaves.cifrarTrozo(comp, partes[comp], llave);
          S.sha[comp] = await G().escribir(S.p.tokens[comp], comp, G().DATOS, JSON.stringify(bloque), S.sha[comp], mensaje(comp));
          S.subido[comp] = h;
          S.llaveRemota[comp] = llave.id;
          ponerJSON("sha", S.sha);
          ponerJSON("subido", S.subido);
          ponerJSON("llaveRemota", S.llaveRemota);
        }
        return;
      } catch (e) {
        // Otro guardó antes: se trae lo suyo, se mezcla y se reintenta
        if (e.code !== "CONFLICT" || intento >= 3) throw e;
        await traer();
      }
    }
  }

  /** El compartimento de un adjunto, por su ficha. */
  function compartimentoDe(id) {
    var d = (S.ctx.doc().documentos || []).filter(function (x) { return x.id === id; })[0];
    return d ? C().deDocumento(d) : null;
  }

  async function subirAdjuntos() {
    var l = listaAdjuntos();
    var siguen = { subir: [], borrar: [] };
    for (var i = 0; i < l.subir.length; i++) {
      var id = l.subir[i], comp = compartimentoDe(id);
      if (!comp) continue;   // ya no está la ficha
      if (!S.p.tokens[comp] || !S.p.llaves[comp]) { siguen.subir.push(id); continue; }
      var r = await WA.Boveda.leerArchivo(id);
      if (r) {
        var bytes = await WA.Cripto.descifrarBytes(r, { clave: S.ctx.clave });
        var bloque = await WA.Llaves.cifrarBytes(bytes, S.p.llaves[comp].actual);
        await G().sustituir(S.p.tokens[comp], lectura(), comp, G().adjunto(id), JSON.stringify(bloque), "Intranet ABIES: adjunto");
      }
    }
    for (var j = 0; j < l.borrar.length; j++) {
      var b = l.borrar[j];
      if (!S.p.tokens[b.comp]) { siguen.borrar.push(b); continue; }
      await G().borrar(S.p.tokens[b.comp], b.comp, G().adjunto(b.id), "Intranet ABIES: quitar adjunto", lectura());
    }
    // Lo que se añadió mientras tanto, también
    var ahora = listaAdjuntos();
    ahora.subir.forEach(function (x) { if (l.subir.indexOf(x) < 0 && siguen.subir.indexOf(x) < 0) siguen.subir.push(x); });
    ahora.borrar.forEach(function (x) { if (!l.borrar.some(function (y) { return y.id === x.id; })) siguen.borrar.push(x); });
    ponerLista(siguen);
  }

  async function subir() {
    clearTimeout(tSubida);
    if (!S.ctx) return;
    if (!lectura()) return estado("local");
    if (!navigator.onLine) return estado("pendiente");
    if (subiendo) { otraVez = true; return subiendo; }
    var gen = S.gen;
    subiendo = (async function () {
      estado("subiendo");
      try {
        ls.del(k("pendiente"));
        await subirAdjuntos();
        await subirTrozos();
        if (gen !== S.gen) return;
        estado(pendiente() ? "pendiente" : "ok");
      } catch (e) {
        if (gen === S.gen) { ls.set(k("pendiente"), "1"); errorSync(e); }
      }
    })();
    try { await subiendo; } finally {
      subiendo = null;
      if (gen === S.gen && (otraVez || pendiente())) {
        otraVez = false;
        if (S.estado === "pendiente" && autoguardado()) programarSubida(1500);
      }
    }
  }

  var ultimaSync = 0;
  async function sincronizar(o) {
    if (!S.ctx || !lectura()) return;
    if (!(o && o.forzar) && Date.now() - ultimaSync < 20000) return;
    if (!navigator.onLine) return estado("pendiente");
    ultimaSync = Date.now();
    var gen = S.gen;
    try {
      estado("subiendo");
      await traerAccesos();
      if (gen !== S.gen) return;
      await traer();
      if (gen !== S.gen) return;
      // Lo que llegó por el formulario de la web (si toca recogerlo)
      if (S.ctx.recoger) { try { await S.ctx.recoger(); } catch (e) { console.warn("No se ha podido recoger el buzón:", e); } }
      if (gen !== S.gen) return;
      if (pendiente() || hayQueRecifrar()) await subir();
      else estado("ok");
    } catch (e) {
      if (gen === S.gen) errorSync(e);
    }
  }

  // ── Adjuntos de otros: se bajan al abrirlos ───────────────────────────────
  async function descargarAdjunto(id) {
    var comp = compartimentoDe(id);
    if (!lectura() || !comp || !S.p.llaves[comp]) return null;
    var res = await G().leer(lectura(), comp, G().adjunto(id));
    if (!res) return null;
    var bytes = await WA.Llaves.descifrarBytes(JSON.parse(res.texto), S.p.llaves[comp]);
    await WA.Boveda.escribirArchivo(id, await WA.Cripto.cifrarBytes(bytes, { clave: S.ctx.clave }));
    return bytes;
  }
  function adjuntoNuevo(id) {
    var l = listaAdjuntos();
    if (l.subir.indexOf(id) < 0) l.subir.push(id);
    l.borrar = l.borrar.filter(function (x) { return x.id !== id; });
    ponerLista(l);
  }
  function adjuntoBorrado(id, ficha) {
    var l = listaAdjuntos();
    l.subir = l.subir.filter(function (x) { return x !== id; });
    var comp = ficha ? C().deDocumento(ficha) : compartimentoDe(id);
    if (comp && !l.borrar.some(function (x) { return x.id === id; })) l.borrar.push({ id: id, comp: comp });
    ponerLista(l);
  }

  // ── Entrar y salir ────────────────────────────────────────────────────────
  /**
   * Entrar: la sesión ya ha abierto lo de este dispositivo. Se trae lo de
   * GitHub y se mezcla. p = { usuario, nombre, lee, escribe, llaves, tokens }.
   */
  async function entrar(p, ctx, o) {
    S.gen++;
    clearTimeout(tSubida);
    S.p = p;
    S.ctx = ctx;
    S.virgen = !!(o && o.nuevo);
    S.sha = leerJSON("sha", {});
    S.subido = leerJSON("subido", {});
    S.llaveRemota = leerJSON("llaveRemota", {});
    S.shaAccesos = (o && o.shaAccesos) || null;
    ultimaSync = 0;
    if (!lectura()) estado("local");
    else sincronizar({ forzar: true });
  }
  /** La Administración cambió algo: llaves y tokens nuevos, sin salir. */
  function actualizar(p) {
    S.p = p;
    if (pendiente() || hayQueRecifrar()) programarSubida(500);
  }
  function salir() {
    S.gen++;
    clearTimeout(tSubida);
    S.ctx = null; S.p = null;
  }

  function ponerAutoguardado(v) {
    if (v) ls.del(k("auto")); else ls.set(k("auto"), "0");
    if (v && pendiente()) subir();
  }
  async function subirAhora() {
    if (lectura() && pendiente()) await subir();
    return S.estado;
  }

  raiz.addEventListener("online", function () { if (S.ctx) sincronizar({ forzar: true }); });
  document.addEventListener("visibilitychange", function () {
    if (!S.ctx) return;
    if (document.visibilityState === "hidden") { if (pendiente() && autoguardado()) subir(); }
    else sincronizar();
  });

  WA.Nube = {
    get estado() { return S.estado; },
    get error() { return S.error; },
    get token() { return !!lectura(); },
    /** Qué se lee y qué se escribe, para Ajustes › Sincronización. */
    compartimentos: function () {
      var lee = seLee(), esc = seEscribe();
      return WA.Compartimentos.IDS.map(function (c) {
        return { id: c, nombre: WA.Compartimentos.nombre(c), repo: G().nombre(c), lee: lee.indexOf(c) >= 0, escribe: esc.indexOf(c) >= 0,
          quiereEscribir: !!(S.p && S.p.escribe.indexOf(c) >= 0) };
      });
    },
    entrar: entrar, actualizar: actualizar, salir: salir, cambio: cambio, sincronizar: sincronizar, subir: subir, subirAhora: subirAhora,
    pendiente: pendiente, textoEstado: textoEstado, autoguardado: autoguardado, ponerAutoguardado: ponerAutoguardado,
    descargarAdjunto: descargarAdjunto, adjuntoNuevo: adjuntoNuevo, adjuntoBorrado: adjuntoBorrado, huella: huella,
  };
})(typeof self !== "undefined" ? self : this);
