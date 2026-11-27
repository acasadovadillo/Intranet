/*
 * Intranet ABIES — Sesión: entrar, guardar, administrar y salir.
 *
 * Une las piezas: Llaves (el llavero y las llaves de cada compartimento),
 * Administracion (altas, bajas, papeles), Compartimentos (partir los datos),
 * Bóveda (lo guardado en este dispositivo), Nube (GitHub) y Repositorio (la
 * puerta que usan los módulos, la de siempre de Agora).
 *
 * Estados:
 *   · cerrada       no hay datos en memoria; se ve la entrada
 *   · abierta       alguien ha entrado; cada cambio se cifra, se guarda aquí y se sube
 *   · demostración  datos y personas inventados en memoria; NADA se guarda
 *
 * Cómo se entra:
 *   · la primera vez en un dispositivo, con el ENLACE DE ALTA que da la
 *     Administración (y el PIN, que se dice aparte): se pone la contraseña;
 *   · en otro dispositivo, con el enlace de «Abrir en otro dispositivo» y la contraseña;
 *   · después, con el usuario y la contraseña (el llavero queda aquí, cifrado).
 *
 * En este dispositivo se guarda, por persona: su llavero (no se abre sin la
 * contraseña), el token de lectura cifrado con su clave, una copia de
 * accesos.json y los datos que puede leer, cifrados (IndexedDB). Las llaves
 * y los tokens abiertos viven SOLO en memoria; al bloquear, se sueltan.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA;
  var L = function () { return WA.Llaves; };
  var A = function () { return WA.Administracion; };
  var G = function () { return WA.GitHub; };
  var P = function () { return WA.Permisos; };

  var estado = { modo: "cerrada", doc: null, repo: null, yo: null, abierto: null, persona: null, permisos: null, shaAccesos: null };
  var oyentes = [];
  var cola = Promise.resolve();   // los guardados van en fila: nunca dos a la vez
  var pendientes = 0;

  var fallo = function (msg, codigo) { var e = new Error(msg); e.codigo = codigo; e.code = codigo; return e; };
  function avisar() { oyentes.forEach(function (f) { try { f(estado.modo); } catch (e) { console.error(e); } }); }

  // ── Lo de este dispositivo ──────────────────────────────────────────────
  var ls = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* lleno o bloqueado */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* nada */ } },
  };
  var K = function (n) { return WA.Entorno.prefijo + n; };
  function perfiles() { try { var l = JSON.parse(ls.get(K("perfiles"))); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
  function leerPerfil(u) { try { return JSON.parse(ls.get(K("perfil:" + u))); } catch (e) { return null; } }
  function guardarPerfil(u, p) {
    ls.set(K("perfil:" + u), JSON.stringify(p));
    var l = perfiles().filter(function (x) { return x !== u; });
    l.unshift(u);
    ls.set(K("perfiles"), JSON.stringify(l));
  }
  function olvidarPerfil(u) {
    ls.del(K("perfil:" + u));
    ls.set(K("perfiles"), JSON.stringify(perfiles().filter(function (x) { return x !== u; })));
  }

  // ── Guardar ─────────────────────────────────────────────────────────────
  function persistir(soloLocal) {
    if (estado.modo !== "abierta") return Promise.resolve();
    var yo = estado.yo;
    pendientes++;
    cola = cola.then(function () {
      return WA.Cripto.cifrarConClave(estado.doc, { clave: yo.clave }).then(WA.Boveda.escribir);
    }).then(function () {
      if (soloLocal !== true) WA.Nube.cambio();
    }).catch(function (e) {
      console.error(e);
      WA.UI && WA.UI.aviso("No se ha podido guardar en este dispositivo: " + (e.message || e), "error");
    }).then(function () { pendientes--; avisar(); });
    return cola;
  }

  /** Los bytes de los adjuntos: cifrados aquí con la clave de la persona, y en GitHub con la de su compartimento. */
  function archivosCifrados() {
    return {
      guardar: async function (id, bytes) {
        await WA.Boveda.escribirArchivo(id, await WA.Cripto.cifrarBytes(bytes, { clave: estado.yo.clave }));
        WA.Nube.adjuntoNuevo(id);
      },
      leer: async function (id) {
        var r = await WA.Boveda.leerArchivo(id);
        if (r) return WA.Cripto.descifrarBytes(r, { clave: estado.yo.clave });
        return WA.Nube.descargarAdjunto(id);
      },
      borrar: async function (id, ficha) {
        await WA.Boveda.borrarArchivo(id);
        WA.Nube.adjuntoBorrado(id, ficha);
      },
    };
  }

  // ── Quién ha entrado y qué puede ────────────────────────────────────────
  function usuarioPublico() {
    var p = estado.persona, d = estado.permisos;
    if (!p) return null;
    return { id: p.usuario, usuario: p.usuario, nombre: p.nombre, email: p.email, papeles: p.papeles, admin: !!p.admin,
      cargo: P().textoPapeles(p), rol: p.admin ? "admin" : "cargo", permisos: d.edita, lee: d.lee, escribe: d.escribe };
  }
  function puedeEditar(modulo) { return P().puedeEditar(usuarioPublico(), modulo); }
  function puedeVer(modulo) {
    if (!estado.persona) return false;
    if (modulo === "personas") return !!estado.persona.admin;
    var comp = WA.Compartimentos.DE_MODULO[modulo];
    return !comp || (estado.permisos.lee.indexOf(comp) >= 0 && !!estado.abierto.llaves[comp]);
  }
  var seccion = null, sistema = 0;
  function moduloAbierto() { return seccion || (WA.App && WA.App.moduloActual ? WA.App.moduloActual() : ""); }
  /**
   * ¿Se puede escribir esto aquí? Los avisos, siempre; lo demás, según el
   * compartimento (si no se escribe en él, nunca) y la sección abierta. Lo que
   * hace la propia intranet (recoger el buzón, dar de alta tras los dos vistos
   * buenos) va «como sistema»: basta con escribir en el compartimento.
   */
  function permitido(donde) {
    if (donde === "avisos") return true;
    var comp = WA.Compartimentos.DE_COLECCION[donde] || WA.Compartimentos.OBJETOS[donde];
    if (comp && estado.permisos.escribe.indexOf(comp) < 0) return false;
    if (sistema > 0) return true;
    return puedeEditar(moduloAbierto());
  }
  async function comoSistema(f) { sistema++; try { return await f(); } finally { sistema--; } }
  async function comoSeccion(modulo, f) { var antes = seccion; seccion = modulo; try { return await f(); } finally { seccion = antes; } }
  var firma = function () { var u = usuarioPublico(); return u ? u.nombre + " · " + u.cargo : ""; };

  function abrirCon(doc, modo, archivos) {
    estado.doc = doc;
    estado.modo = modo;
    estado.repo = WA.Repositorio.crearRepositorio(doc, modo === "abierta" ? persistir : null, null,
      archivos || (modo === "abierta" ? archivosCifrados() : WA.Repositorio.archivosEnMemoria()),
      {
        autor: function () { var x = usuarioPublico(); return x ? { id: x.id, texto: firma() } : null; },
        permitido: permitido,
      });
    avisar();
  }

  /** Lo de GitHub, ya mezclado, pasa a ser el documento abierto (en el sitio: los módulos tienen el mismo objeto). */
  async function reemplazar(abierto, otro) {
    if (estado.doc !== abierto || estado.modo !== "abierta") return;
    Object.keys(abierto).forEach(function (k) { delete abierto[k]; });
    Object.assign(abierto, otro);
    await persistir(true);
    if (WA.App && !document.querySelector("dialog[open]")) await WA.App.repintar();
  }

  /** Lo que la Nube necesita saber de quien ha entrado. */
  function paraNube() {
    return { usuario: estado.persona.usuario, nombre: estado.persona.nombre, lee: estado.permisos.lee, escribe: estado.permisos.escribe,
      llaves: estado.abierto.llaves, tokens: estado.abierto.tokens };
  }

  /** Abre los accesos con la privada de quien entra: llaves, tokens, directorio y sus papeles. */
  async function abrirAccesos(accesos) {
    var u = estado.yo.usuario;
    var a = accesos.personas && accesos.personas[u];
    if (!a || a.activo === false) throw fallo("La Administración te ha dado de baja de la intranet.", "BAJA");
    if (a.kid !== estado.yo.privada.kid) throw fallo("Tu acceso ha cambiado: entra con el enlace nuevo que te dé la Administración.", "REINICIADO");
    var abierto = await A().abrir(accesos, u, estado.yo.privada);
    var persona = A().persona({ accesos: accesos, directorio: abierto.directorio }, u);
    abierto.buzon = null;
    if (abierto.llaves.socios && accesos.buzones && accesos.buzones.socios) {
      try { abierto.buzon = await L().abrirBuzon(accesos.buzones.socios, abierto.llaves.socios); } catch (e) { console.warn("El buzón de socios no se abre:", e); }
    }
    return { abierto: abierto, persona: persona, permisos: P().de(persona) };
  }

  /** La Administración ha cambiado accesos.json: se recogen las llaves nuevas sin salir. */
  async function alAccesos(accesos, sha) {
    if (estado.modo !== "abierta") return;
    var r;
    try { r = await abrirAccesos(accesos); } catch (e) {
      if (e.codigo === "BAJA" || e.codigo === "REINICIADO") {
        WA.UI && WA.UI.aviso(e.message, "error");
        await Sesion.bloquear();
        return;
      }
      throw e;
    }
    var perdio = estado.permisos.lee.filter(function (c) { return r.permisos.lee.indexOf(c) < 0 || !r.abierto.llaves[c]; });
    estado.abierto = r.abierto;
    estado.persona = r.persona;
    estado.permisos = r.permisos;
    estado.shaAccesos = sha;
    var perfil = leerPerfil(estado.yo.usuario);
    if (perfil) { perfil.accesos = accesos; perfil.shaAccesos = sha; guardarPerfil(estado.yo.usuario, perfil); }
    WA.Nube.actualizar(paraNube());
    // Lo que ya no puede leer, fuera de este dispositivo
    if (perdio.length) {
      var trozos = WA.Compartimentos.partir(estado.doc), quedan = {};
      r.permisos.lee.forEach(function (c) { if (r.abierto.llaves[c]) quedan[c] = trozos[c]; });
      await reemplazar(estado.doc, WA.Compartimentos.juntar(quedan));
    }
    avisar();
    if (WA.App) { WA.App.pintarMenu(); if (!document.querySelector("dialog[open]")) WA.App.repintar(); }
  }

  // ── El buzón de socios: lo que llega del formulario de la web ───────────
  /**
   * Recoge las solicitudes que esperan en datos-buzon/socios/. Lo hace quien
   * escribe en socios (Secretaría, Tesorería). Cada sobre se abre con la
   * privada del buzón y pasa a ser una solicitud pendiente, con su
   * justificante adjunto. El sobre se borra del buzón cuando la solicitud ya
   * está resuelta y guardada en GitHub (hasta entonces, no se pierde nada).
   * Devuelve cuántas llegaron nuevas.
   */
  var recogiendo = null;
  async function recogerBuzon() {
    if (recogiendo) return recogiendo;
    recogiendo = (async function () {
      if (estado.modo !== "abierta" || !estado.abierto.buzon || estado.permisos.escribe.indexOf("socios") < 0) return 0;
      var t = estado.abierto.tokens, datos = estado.repo;
      var lista = (await G().listar(t.lectura, "buzon", G().CARPETA_SOCIOS)).filter(function (x) { return /\.enc$/.test(x.name); });
      if (!lista.length) return 0;
      var doc = estado.doc, nuevas = [];
      for (var i = 0; i < lista.length; i++) {
        var f = lista[i], base = f.name.replace(/\.enc$/, ""), id = "web-" + base;
        var ya = (doc.solicitudes || []).filter(function (x) { return x.id === id; })[0];
        if (ya || (doc.borrados && doc.borrados[id])) {
          // Resuelta (o borrada) y ya en GitHub: el sobre sobra
          var resuelta = !ya || ya.estado !== "pendiente";
          if (resuelta && t.buzon && !WA.Nube.pendiente()) {
            try { await G().borrar(t.buzon, "buzon", f.path, "Intranet ABIES: solicitud ya recogida", t.lectura); } catch (e) { console.warn(e); }
          }
          continue;
        }
        var res = await G().leer(t.lectura, "buzon", f.path);
        if (!res) continue;
        var carta;
        try { carta = await L().abrirSobre(JSON.parse(res.texto), estado.abierto.buzon); }
        catch (e) { console.warn("Un sobre del buzón no se abre:", f.name, e); continue; }
        nuevas.push({ id: id, base: base, archivo: f.path, carta: carta });
      }
      if (!nuevas.length) return 0;
      await comoSistema(async function () {
        for (var j = 0; j < nuevas.length; j++) {
          var n = nuevas[j], c = n.carta || {}, just = c.justificante, justId = "";
          if (just && just.datos) {
            justId = "just-" + n.base;
            var bytes = WA.Cripto.desdeBase64(just.datos);
            await datos.guardarArchivo({ id: justId, nombre: just.nombre || "Justificante de pago", tipoMime: just.tipo || "application/octet-stream",
              categoria: "Justificante", fecha: String(c.enviada || "").slice(0, 10), descripcion: "Justificante de la solicitud de alta",
              vinculos: [{ tipo: "solicitud", id: n.id }] }, bytes);
          }
          var sol = WA.Admisiones.desdeFormulario(c.datos, { id: n.id, archivo: n.archivo, recibida: c.enviada, justificanteId: justId });
          await datos.guardar("solicitudes", sol);
          var para = WA.Avisos.destinatarios(Sesion.directorio(), { papeles: ["Secretaría", "Tesorería", "Vicetesorería"] });
          if (para.length) {
            await datos.guardar("avisos", Object.assign(WA.Avisos.nuevo({ para: para, de: "Formulario de la web", tipo: "solicitud",
              texto: "Nueva solicitud de socio: " + [sol.nombre, sol.apellidos].join(" ").trim() + ". Falta el visto bueno de Secretaría y de Tesorería.",
              enlace: "#/socios/admisiones" }), { id: "aviso-" + n.id }));
          }
        }
      });
      return nuevas.length;
    })();
    try { return await recogiendo; } finally { recogiendo = null; }
  }

  /** La clave pública del buzón, donde la lee el formulario de la web (datos-buzon/clave-publica.json). */
  async function publicarClaveBuzon(accesos, tokens) {
    var b = accesos.buzones && accesos.buzones.socios;
    if (!b || !tokens.buzon) return false;
    var ya = await G().leer(tokens.lectura, "buzon", G().CLAVE_BUZON).catch(function () { return null; });
    if (ya) { try { if (JSON.parse(ya.texto).kid === b.kid) return false; } catch (e) { /* se reescribe */ } }
    var publico = { v: 1, tipo: "abies-clave-buzon", buzon: "socios", kid: b.kid, publica: b.publica, creado: b.creado };
    await G().sustituir(tokens.buzon, tokens.lectura, "buzon", G().CLAVE_BUZON, JSON.stringify(publico, null, 1), "Intranet ABIES: clave pública del buzón de socios");
    return true;
  }

  /**
   * Entrar con el llavero ya abierto (yo) y unos accesos. Abre lo de este
   * dispositivo (o empieza vacío), y la Nube trae lo de GitHub.
   */
  async function entrarCon(yo, accesos, shaAccesos, tokenLectura) {
    estado.yo = yo;
    var r = await abrirAccesos(accesos);
    if (!r.abierto.tokens.lectura && tokenLectura) r.abierto.tokens.lectura = tokenLectura;
    estado.abierto = r.abierto;
    estado.persona = r.persona;
    estado.permisos = r.permisos;
    estado.shaAccesos = shaAccesos;
    WA.Boveda.usar("abies:" + yo.usuario);
    var bloque = await WA.Boveda.leer(), doc = null;
    if (bloque && bloque.v === 2) {
      try { doc = await WA.Cripto.descifrarConClave(bloque, { clave: yo.clave }); } catch (e) { doc = null; }
    }
    var nuevo = !doc;
    doc = WA.Esquema.migrar(doc || WA.Esquema.documentoVacio());
    var lectura = r.abierto.tokens.lectura || tokenLectura;
    guardarPerfil(yo.usuario, {
      usuario: yo.usuario, nombre: r.persona.nombre, llavero: yo.llavero,
      lectura: lectura ? await L().cifrarDato(yo.clave, lectura) : null,
      accesos: accesos, shaAccesos: shaAccesos,
    });
    abrirCon(doc, "abierta");
    await persistir(true);
    WA.Boveda.pedirPersistencia();
    var abierto = estado.doc;
    await WA.Nube.entrar(paraNube(), {
      doc: function () { return estado.doc; },
      clave: yo.clave,
      reemplazar: function (otro) { return reemplazar(abierto, otro); },
      alAccesos: alAccesos,
      recoger: recogerBuzon,
    }, { nuevo: nuevo, shaAccesos: shaAccesos });
  }

  async function yoDe(usuario, llavero, abierto) {
    return { usuario: usuario, llavero: llavero, maestra: abierto.maestra, privada: abierto.privada, clave: await L().claveLocal(abierto.maestra) };
  }
  async function leerAccesos(token) {
    var res = await G().leer(token, "llaves", G().ACCESOS);
    if (!res) return null;
    var a = JSON.parse(res.texto);
    if (!L().esAccesos(a)) throw fallo("accesos.json no es de la intranet.", "ACCESOS");
    return { accesos: a, sha: res.sha };
  }
  var b64url = function (obj) { return btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  var deB64url = function (s) {
    s = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return JSON.parse(decodeURIComponent(escape(atob(s))));
  };
  var base = function () { return location.origin + location.pathname; };

  // ── La Administración ───────────────────────────────────────────────────
  /**
   * Hace una operación sobre accesos.json: lo trae de GitHub (lo último), lo
   * abre, aplica op y lo sube. Si otro lo cambió entre medias, vuelve a empezar.
   * op(estadoAdmin) → estado nuevo, o { estado, llavero, usuario } si hay que
   * subir también el llavero de alguien.
   */
  async function operar(op, mensaje) {
    exigirAdmin();
    var t = estado.abierto.tokens;
    if (!t.llaves) throw fallo("Falta el token de «llaves»: ponlo en Administración › Tokens.", "TOKEN");
    if (!t.comun) throw fallo("Falta el token de «comun»: ponlo en Administración › Tokens.", "TOKEN");
    for (var i = 0; ; i++) {
      var actual = await leerAccesos(t.lectura);
      if (!actual) throw fallo("No se encuentra accesos.json en GitHub.", "ACCESOS");
      var adm = await A().abrir(actual.accesos, estado.yo.usuario, estado.yo.privada);
      var r = await op(adm), nuevo = r.estado || r;
      // El llavero primero: si falla, accesos.json no apunta a un par que no existe
      if (r.llavero) await G().sustituir(t.comun, t.lectura, "comun", G().llavero(r.usuario), JSON.stringify(r.llavero, null, 1), mensaje + " (llavero)");
      try {
        var sha = await G().escribir(t.llaves, "llaves", G().ACCESOS, JSON.stringify(nuevo.accesos, null, 1), actual.sha, mensaje);
        await alAccesos(nuevo.accesos, sha);
        try { await publicarClaveBuzon(nuevo.accesos, estado.abierto.tokens); } catch (e) { console.warn("No se ha podido publicar la clave del buzón:", e); }
        WA.Nube.sincronizar({ forzar: true });
        return r;
      } catch (e) {
        if (e.code !== "CONFLICT" || i >= 2) throw e;
      }
    }
  }
  function exigirAbierta() { if (estado.modo !== "abierta") throw fallo("No hay una sesión abierta.", "SESION"); }
  function exigirAdmin() { exigirAbierta(); if (!estado.persona.admin) throw fallo("Esto lo hace la Administración.", "PERMISO"); }
  function estadoAdmin() { return { accesos: estado.abierto.accesos, llaves: estado.abierto.llaves, tokens: estado.abierto.tokens, directorio: estado.abierto.directorio }; }
  function enlaceAlta(usuario, codigo) { return base() + "#alta=" + b64url({ u: usuario, c: codigo, t: estado.abierto.tokens.lectura }); }

  var Admin = {
    personas: function () { return A().personas(estadoAdmin()); },
    departamentos: function () { return (estado.abierto.directorio.departamentos || P().DEPARTAMENTOS).slice(); },
    tokens: function () { return A().revisarTokens(estadoAdmin()); },
    alta: async function (o) {
      var r = await operar(function (adm) { return A().alta(adm, o); }, "Alta de " + (o.nombre || o.usuario));
      return { usuario: r.usuario, enlace: enlaceAlta(r.usuario, r.codigo), pin: r.pin, dias: A().DIAS_ENLACE };
    },
    cambiar: function (usuario, o) { return operar(function (adm) { return A().cambiar(adm, usuario, o); }, "Cambios de " + usuario); },
    baja: function (usuario) { return operar(function (adm) { return A().baja(adm, usuario); }, "Baja de " + usuario); },
    reiniciar: async function (usuario) {
      var r = await operar(function (adm) { return A().reiniciar(adm, usuario); }, "Enlace nuevo para " + usuario);
      return { usuario: usuario, enlace: enlaceAlta(usuario, r.codigo), pin: r.pin, dias: A().DIAS_ENLACE };
    },
    cambiarToken: function (repo, token) { return operar(function (adm) { return A().cambiarToken(adm, repo, token); }, "Token de " + repo); },
    ponerDepartamentos: function (lista) { return operar(function (adm) { return A().ponerDepartamentos(adm, lista); }, "Departamentos"); },
    nuevaRecuperacion: async function () {
      var codigo = null;
      await operar(async function (adm) { var r = await A().nuevaRecuperacion(adm); codigo = r.recuperacion; return r.estado; }, "Clave de recuperación nueva");
      return codigo;
    },
    /** Quien estaba pendiente y ya entró (su llavero ya no es provisional): deja de estarlo. */
    revisarPendientes: async function () {
      var t = estado.abierto.tokens, ya = [];
      var pend = Admin.personas().filter(function (p) { return p.activo && p.pendiente; });
      for (var i = 0; i < pend.length; i++) {
        var res = await G().leer(t.lectura, "comun", G().llavero(pend[i].usuario)).catch(function () { return null; });
        if (res && !JSON.parse(res.texto).provisional) ya.push(pend[i].usuario);
      }
      if (!ya.length || !t.llaves) return 0;
      await operar(function (adm) { return ya.reduce(function (e, u) { return A().activada(e, u); }, adm); }, "Ya han entrado: " + ya.join(", "));
      return ya.length;
    },
  };

  // ── Demostración ────────────────────────────────────────────────────────
  var DEMO = [
    { usuario: "lucia", nombre: "Lucía Ficticia", papeles: [{ papel: "Presidencia" }], admin: true },
    { usuario: "carmen", nombre: "Carmen Demo", papeles: [{ papel: "Secretaría" }] },
    { usuario: "javier", nombre: "Javier Supuesto", papeles: [{ papel: "Tesorería" }] },
    { usuario: "nora", nombre: "Nora Imaginaria", papeles: [{ papel: "Coordinación", departamento: "Actividades y eventos" }] },
  ];

  var Sesion = {
    get modo() { return estado.modo; },
    get datos() { return estado.repo; },
    /** Quien ha entrado (sin claves): { id, nombre, cargo, papeles, rol, permisos, lee, escribe, admin }. */
    get usuario() { return usuarioPublico(); },
    get firma() { return firma(); },
    get esAdmin() { return !!(estado.persona && estado.persona.admin); },
    puedeEditar: puedeEditar,
    puedeVer: puedeVer,
    hayGuardadosPendientes: function () { return pendientes > 0; },
    alCambiar: function (f) { oyentes.push(f); },
    esperar: function () { return cola; },
    admin: Admin,
    comoSistema: comoSistema,
    comoSeccion: comoSeccion,
    recogerBuzon: function () { return recogerBuzon(); },

    /** El directorio: quién está, con sus papeles y su correo. */
    directorio: function () {
      if (!estado.abierto) return [];
      return A().personas({ accesos: estado.abierto.accesos, directorio: estado.abierto.directorio }).filter(function (p) { return p.activo; });
    },

    // ── Entrar ──
    perfiles: function () { return perfiles().map(function (u) { var p = leerPerfil(u); return { usuario: u, nombre: (p && p.nombre) || u }; }); },
    olvidarPerfil: olvidarPerfil,

    /** Con usuario y contraseña, en un dispositivo donde ya se entró. */
    entrar: async function (usuario, contrasena) {
      var perfil = leerPerfil(usuario);
      if (!perfil || !perfil.llavero) throw fallo("En este dispositivo no hay nadie con ese usuario. Entra con tu enlace.", "PERFIL");
      var abierto = await L().abrirPersona(perfil.llavero, contrasena);
      var yo = await yoDe(usuario, perfil.llavero, abierto);
      var lectura = perfil.lectura ? await L().descifrarDato(yo.clave, perfil.lectura) : null;
      var accesos = perfil.accesos, sha = perfil.shaAccesos || null;
      if (lectura && navigator.onLine) {
        try {
          // El llavero de GitHub manda si es más nuevo (cambió la contraseña en otro dispositivo)
          var remoto = await G().leer(lectura, "comun", G().llavero(usuario));
          if (remoto) {
            var ll = JSON.parse(remoto.texto);
            if (ll.actualizado > perfil.llavero.actualizado) {
              try { yo = await yoDe(usuario, ll, await L().abrirPersona(ll, contrasena)); } catch (e) { /* otra contraseña: vale la de aquí */ }
            }
          }
          var r = await leerAccesos(lectura);
          if (r) { accesos = r.accesos; sha = r.sha; }
        } catch (e) { console.warn("Sin GitHub al entrar: se usa lo de este dispositivo.", e); }
      }
      if (!accesos) throw fallo("No se pueden leer los accesos de la intranet. Revisa la conexión.", "ACCESOS");
      await entrarCon(yo, accesos, sha, lectura);
    },

    /** Lee un enlace de alta («#alta=…») o de otro dispositivo («#dispositivo=…»). */
    leerEnlace: function (texto) {
      var m = String(texto || "").match(/#(alta|dispositivo)=([A-Za-z0-9_-]+)/);
      if (!m) return null;
      try {
        var d = deB64url(m[2]);
        if (!d.u || !d.t || (m[1] === "alta" && !d.c)) return null;
        return { tipo: m[1], usuario: d.u, codigo: d.c || null, lectura: d.t };
      } catch (e) { return null; }
    },

    /** Quién es el enlace (para saludar antes de pedir nada). */
    consultarEnlace: async function (enlace) {
      var res = await G().leer(enlace.lectura, "comun", G().llavero(enlace.usuario));
      if (!res) throw fallo("No hay ningún alta con este enlace. Pide uno nuevo a la Administración.", "ENLACE");
      var ll = JSON.parse(res.texto);
      var caducado = !!(ll.provisional && ll.provisional.caduca && ll.provisional.caduca < new Date().toISOString());
      return { usuario: enlace.usuario, provisional: !!ll.provisional, caducado: caducado, llavero: ll };
    },

    /** El enlace de alta + el PIN: se pone la contraseña y se entra. */
    activar: async function (enlace, pin, nueva) {
      if (String(nueva || "").length < 10) throw fallo("La contraseña tiene que tener al menos 10 caracteres.", "CORTA");
      var c = await Sesion.consultarEnlace(enlace);
      if (!c.provisional) throw fallo("Este enlace ya se usó. Entra con tu contraseña, o pide uno nuevo a la Administración.", "USADO");
      if (c.caducado) throw fallo("El enlace ha caducado. Pide uno nuevo a la Administración.", "CADUCADO");
      var abierto;
      try { abierto = await L().abrirPersona(c.llavero, A().secretoAlta(enlace.codigo, pin)); }
      catch (e) { throw fallo("El PIN no es correcto.", "PIN"); }
      var r = await leerAccesos(enlace.lectura);
      if (!r) throw fallo("No se encuentra la intranet.", "ACCESOS");
      var tokens = (await A().abrir(r.accesos, enlace.usuario, abierto.privada)).tokens;
      if (!tokens.comun) throw fallo("Tu alta aún no tiene el token de «comun». Avisa a la Administración.", "TOKEN");
      var llavero = await L().cambiarSecreto(c.llavero, abierto.maestra, nueva);
      await G().sustituir(tokens.comun, enlace.lectura, "comun", G().llavero(enlace.usuario), JSON.stringify(llavero, null, 1), "Alta de " + enlace.usuario + ": contraseña puesta");
      await entrarCon(await yoDe(enlace.usuario, llavero, abierto), r.accesos, r.sha, enlace.lectura);
    },

    /** En otro dispositivo: el enlace (con el token de lectura) y la contraseña. */
    anadirDispositivo: async function (enlace, contrasena) {
      var c = await Sesion.consultarEnlace(enlace);
      if (c.provisional) throw fallo("Tu alta aún está por activar: usa el enlace de alta y el PIN.", "PROVISIONAL");
      var abierto = await L().abrirPersona(c.llavero, contrasena);
      var r = await leerAccesos(enlace.lectura);
      if (!r) throw fallo("No se encuentra la intranet.", "ACCESOS");
      await entrarCon(await yoDe(enlace.usuario, c.llavero, abierto), r.accesos, r.sha, enlace.lectura);
    },

    /** ¿Hay ya una intranet en GitHub? (para la primera vez) */
    hayIntranet: async function (lectura) {
      await G().acceso(lectura, "llaves");
      return !!(await leerAccesos(lectura));
    },

    /**
     * La primera vez: crea la intranet vacía y entra como Administración.
     * o = { usuario, nombre, email, contrasena, papeles, tokens: { lectura, comun, socios, …, llaves } }
     * Devuelve la clave de recuperación (se enseña una vez).
     */
    crearIntranet: async function (o) {
      var t = o.tokens || {};
      if (!t.lectura || !t.llaves || !t.comun) throw fallo("Hacen falta al menos los tokens de lectura, «llaves» y «comun».", "TOKEN");
      if (String(o.contrasena || "").length < 10) throw fallo("La contraseña tiene que tener al menos 10 caracteres.", "CORTA");
      if (await Sesion.hayIntranet(t.lectura)) throw fallo("Ya hay una intranet en GitHub: entra con tu enlace.", "YA");
      var r = await A().crearIntranet(o);
      await G().sustituir(t.comun, t.lectura, "comun", G().llavero(r.llavero.usuario), JSON.stringify(r.llavero, null, 1), "Intranet creada (llavero)");
      var sha = await G().escribir(t.llaves, "llaves", G().ACCESOS, JSON.stringify(r.estado.accesos, null, 1), null, "Intranet creada");
      try { await publicarClaveBuzon(r.estado.accesos, t); } catch (e) { console.warn("No se ha podido publicar la clave del buzón:", e); }
      var usuario = r.llavero.usuario;
      await entrarCon(await yoDe(usuario, r.llavero, { maestra: r.maestra, privada: r.privada }), r.estado.accesos, sha, t.lectura);
      return r.recuperacion;
    },

    /**
     * Con la clave de recuperación de la asociación (si nadie de la
     * Administración puede entrar): da un enlace nuevo a quien se elija.
     */
    recuperar: async function (lectura, codigo) {
      var r = await leerAccesos(lectura);
      if (!r) throw fallo("No se encuentra la intranet.", "ACCESOS");
      var priv = await L().abrirRecuperacion(r.accesos, codigo);
      var adm = await A().abrir(r.accesos, L().RECUPERACION, priv);
      return {
        personas: A().personas(adm).filter(function (p) { return p.activo; }),
        reiniciar: async function (usuario) {
          var x = await A().reiniciar(adm, usuario);
          await G().sustituir(adm.tokens.comun, lectura, "comun", G().llavero(usuario), JSON.stringify(x.llavero, null, 1), "Recuperación: enlace nuevo para " + usuario);
          await G().escribir(adm.tokens.llaves, "llaves", G().ACCESOS, JSON.stringify(x.estado.accesos, null, 1), r.sha, "Recuperación: enlace nuevo para " + usuario);
          return { usuario: usuario, enlace: base() + "#alta=" + b64url({ u: usuario, c: x.codigo, t: lectura }), pin: x.pin, dias: A().DIAS_ENLACE };
        },
      };
    },

    // ── Mi cuenta ──
    cambiarMiContrasena: async function (actual, nueva) {
      exigirAbierta();
      if (String(nueva || "").length < 10) throw fallo("La contraseña nueva tiene que tener al menos 10 caracteres.", "CORTA");
      var abierto;
      try { abierto = await L().abrirPersona(estado.yo.llavero, actual); } catch (e) { throw fallo("La contraseña actual no es correcta.", "CONTRASENA"); }
      var llavero = await L().cambiarSecreto(estado.yo.llavero, abierto.maestra, nueva);
      var t = estado.abierto.tokens;
      await G().sustituir(t.comun, t.lectura, "comun", G().llavero(estado.yo.usuario), JSON.stringify(llavero, null, 1), "Contraseña nueva de " + estado.yo.usuario);
      estado.yo.llavero = llavero;
      var perfil = leerPerfil(estado.yo.usuario);
      if (perfil) { perfil.llavero = llavero; guardarPerfil(estado.yo.usuario, perfil); }
    },
    /** Un enlace para entrar en otro dispositivo (con tu contraseña). */
    enlaceDispositivo: function () {
      exigirAbierta();
      return base() + "#dispositivo=" + b64url({ u: estado.yo.usuario, t: estado.abierto.tokens.lectura });
    },

    /**
     * Trae una copia (de Agora o de la app de antes, datos/traer.js) y la junta
     * con lo de ahora. Solo la Administración. Lo que no pueda leer quien la
     * trae no se queda: se reparte entre los compartimentos al subir.
     */
    traerCopia: async function (lectura, o) {
      exigirAdmin();
      var abierta = await WA.Traer.abrir(lectura, o);
      await cola;
      for (var i = 0; i < abierta.adjuntos.length; i++) {
        var id = abierta.adjuntos[i][0];
        await WA.Boveda.escribirArchivo(id, await WA.Cripto.cifrarBytes(abierta.adjuntos[i][1], { clave: estado.yo.clave }));
        WA.Nube.adjuntoNuevo(id);
      }
      var doc = estado.doc, mezcla = WA.Traer.aplicar(doc, abierta.doc);
      Object.keys(doc).forEach(function (k) { delete doc[k]; });
      Object.assign(doc, mezcla);
      var socios = abierta.doc.socios.length;
      await estado.repo.anotar("alta", "config", "Copia traída: " + socios + (socios === 1 ? " socio" : " socios") +
        " y " + abierta.adjuntos.length + (abierta.adjuntos.length === 1 ? " adjunto" : " adjuntos"));
      return { socios: socios, archivos: abierta.adjuntos.length, faltan: abierta.faltan };
    },

    /** Demostración: datos y personas inventados, sin guardar nada. */
    demostracion: function (usuario) {
      var p = DEMO.filter(function (x) { return x.usuario === usuario; })[0] || DEMO[0];
      estado.yo = null;
      estado.persona = Object.assign({ email: "", activo: true }, p);
      estado.permisos = P().de(estado.persona);
      var llaves = {};
      WA.Compartimentos.IDS.forEach(function (c) { if (estado.permisos.lee.indexOf(c) >= 0) llaves[c] = true; });
      estado.abierto = { accesos: { personas: {} }, llaves: llaves, tokens: {}, directorio: { personas: {}, departamentos: P().DEPARTAMENTOS } };
      var trozos = WA.Compartimentos.partir(WA.Demo.documentoDemo()), quedan = {};
      Object.keys(llaves).forEach(function (c) { quedan[c] = trozos[c]; });
      abrirCon(WA.Compartimentos.juntar(quedan), "demostración", WA.Repositorio.archivosEnMemoria(WA.Demo.archivosDemo()));
    },
    personasDemo: function () { return DEMO.map(function (p) { return { usuario: p.usuario, nombre: p.nombre, cargo: P().textoPapeles(p) }; }); },

    /** Bloquea: suelta datos, llaves y tokens de la memoria. Lo guardado sigue cifrado. */
    bloquear: async function () {
      await cola;
      if (estado.modo === "abierta" && WA.Nube.pendiente() && navigator.onLine) { try { await WA.Nube.subirAhora(); } catch (e) { /* se subirá al volver */ } }
      WA.Nube.salir();
      estado.doc = null; estado.repo = null; estado.yo = null; estado.abierto = null; estado.persona = null; estado.permisos = null;
      estado.modo = "cerrada";
      avisar();
    },
  };

  WA.Sesion = Sesion;
})(typeof self !== "undefined" ? self : this);
