/*
 * Intranet ABIES — La entrada: entrar, activar un enlace de alta, abrir en
 * otro dispositivo, crear la intranet (la primera vez) y recuperar el acceso.
 *
 * Se pinta en #acceso mientras la sesión está cerrada (nucleo/app.js).
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc;
  var $ = function (id) { return document.getElementById(id); };
  var REPOS = ["lectura", "llaves", "comun", "socios", "buzon"];
  var NOMBRE_TOKEN = {
    lectura: "Lectura (todos los repositorios de datos, solo leer)",
    llaves: "datos-llaves (escribir)", comun: "datos-comun (escribir)", socios: "datos-socios (escribir)",
    buzon: "datos-buzon (escribir: el formulario de la web)",
  };

  function marco(titulo, sub, cuerpo) {
    var a = $("acceso");
    $("app").hidden = true;
    a.hidden = false;
    a.innerHTML = '<main class="acceso-panel"><div class="acceso-marca">' + WA.Marca.hoja("acceso-hoja") + '<span class="acceso-producto">Intranet ABIES</span></div>' +
      "<h1>" + titulo + "</h1>" + (sub ? '<p class="acceso-sub">' + sub + "</p>" : "") + cuerpo + "</main>";
    var primero = a.querySelector("input:not([type=hidden]), button");
    if (primero) primero.focus();
    return a;
  }
  var campo = function (nombre, etiqueta, tipo, extra) {
    return '<label for="e-' + nombre + '">' + etiqueta + '</label><input id="e-' + nombre + '" name="' + nombre + '" type="' + (tipo || "text") + '" ' + (extra || "") + ">";
  };
  var error = function () { return '<p class="acceso-error" role="alert" id="e-error" hidden></p>'; };
  function ponerError(texto) { var e = $("e-error"); if (e) { e.textContent = texto; e.hidden = !texto; } }
  function ocupado(form, si, texto) {
    var b = form.querySelector('button[type="submit"]');
    if (!b) return;
    if (si) { b.dataset.texto = b.textContent; b.textContent = texto || "Un momento…"; }
    else if (b.dataset.texto) b.textContent = b.dataset.texto;
    b.disabled = !!si;
  }
  var mensajeDe = function (e) { return (e && e.message) || String(e); };
  /** Que el enlace no se quede en la barra de direcciones (lleva el token de lectura). */
  function limpiarDireccion() { if (/#(alta|dispositivo)=/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search + "#/inicio"); }

  // ── Elegir quién entra ──────────────────────────────────────────────────
  function inicio() {
    // Abierta como archivo no hay GitHub (ni de verdad ni el de pruebas): se dice cómo abrirla
    if (location.protocol === "file:") {
      marco("Ábrela con el servidor", "Abierta como archivo, la intranet no puede hablar con GitHub.",
        '<p class="acceso-nota">Para probarla, en una terminal, desde la carpeta de la intranet:</p>' +
        '<p class="clave-recuperacion"><code>python3 tools/dev/servidor.py</code></p>' +
        '<p class="acceso-nota">y abre <strong>http://localhost:4600</strong>. Publicada en GitHub Pages ya no hace falta.</p>');
      return;
    }
    var enlace = WA.Sesion.leerEnlace(location.hash);
    if (enlace) return enlace.tipo === "alta" ? activar(enlace) : dispositivo(enlace);
    var perfiles = WA.Sesion.perfiles();
    if (perfiles.length) return entrar(perfiles);
    bienvenida();
  }

  function entrar(perfiles) {
    var uno = perfiles.length === 1;
    var a = marco("Entrar", "Con tu usuario y tu contraseña.",
      '<form class="acceso-form" id="e-form" novalidate>' +
      (uno ? '<input type="hidden" name="usuario" value="' + esc(perfiles[0].usuario) + '"><p class="acceso-nota">Hola, <strong>' + esc(perfiles[0].nombre) + "</strong>.</p>"
        : '<label for="e-usuario">Quién eres</label><select id="e-usuario" name="usuario">' + perfiles.map(function (p) {
          return '<option value="' + esc(p.usuario) + '">' + esc(p.nombre) + " (" + esc(p.usuario) + ")</option>";
        }).join("") + "</select>") +
      campo("contrasena", "Contraseña", "password", 'autocomplete="current-password" required') + error() +
      '<button type="submit" class="btn btn-primario">Entrar</button></form>' +
      '<div class="acceso-opciones"><button type="button" class="btn btn-secundario" id="e-otro">Entrar con un enlace</button></div>' +
      '<details class="acceso-olvido"><summary>¿Has olvidado la contraseña?</summary><p>Pide a la Administración un enlace nuevo: con él y su PIN pones otra. ' +
      "Tus datos no se pierden: están en GitHub, cifrados.</p></details>" + pie());
    a.querySelector("#e-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = ev.target, d = UI.leerFormulario(f);
      ponerError("");
      ocupado(f, true, "Abriendo…");
      try { await WA.Sesion.entrar(d.usuario, d.contrasena); }
      catch (e) { ponerError(e.codigo === "CONTRASENA" ? "La contraseña no es correcta." : mensajeDe(e)); ocupado(f, false); f.elements.contrasena.select(); }
    });
    a.querySelector("#e-otro").addEventListener("click", pegarEnlace);
    conectarPie(a);
  }

  function bienvenida() {
    var a = marco("Bienvenida", "La intranet de la Asociación de Biodiversidad e Investigación Española.",
      '<div class="acceso-opciones">' +
      '<button type="button" class="btn btn-primario" id="e-enlace">Tengo un enlace de alta<span class="detalle">Te lo da la Administración, con un PIN</span></button>' +
      "</div>" + pie(true));
    a.querySelector("#e-enlace").addEventListener("click", pegarEnlace);
    conectarPie(a);
  }

  /** Lo de abajo: demostración, la primera vez y recuperar. */
  function pie(conCrear) {
    return '<details class="acceso-olvido"><summary>Más opciones</summary><div class="acceso-opciones">' +
      '<button type="button" class="btn btn-secundario" id="e-demo">Ver la demostración<span class="detalle">Datos inventados; no se guarda nada</span></button>' +
      (conCrear !== false ? '<button type="button" class="btn btn-secundario" id="e-crear">Crear la intranet<span class="detalle">Solo la primera vez, quien la administra</span></button>' : "") +
      '<button type="button" class="btn btn-secundario" id="e-recuperar">Clave de recuperación<span class="detalle">Si nadie de la Administración puede entrar</span></button>' +
      "</div></details>";
  }
  function conectarPie(a) {
    var d = a.querySelector("#e-demo"), c = a.querySelector("#e-crear"), r = a.querySelector("#e-recuperar");
    if (d) d.addEventListener("click", demostracion);
    if (c) c.addEventListener("click", crear);
    if (r) r.addEventListener("click", recuperar);
  }

  function volver(a) {
    var b = a.querySelector("#e-volver");
    if (b) b.addEventListener("click", function () { limpiarDireccion(); inicio(); });
  }
  var botonVolver = '<div class="acceso-opciones"><button type="button" class="btn btn-secundario" id="e-volver">Volver</button></div>';

  function pegarEnlace() {
    var a = marco("Tu enlace", "Pega el enlace que te ha dado la Administración (o el de «Abrir en otro dispositivo»).",
      '<form class="acceso-form" id="e-form" novalidate>' + campo("enlace", "Enlace", "url", 'autocomplete="off" required') + error() +
      '<button type="submit" class="btn btn-primario">Seguir</button></form>' + botonVolver);
    a.querySelector("#e-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      var e = WA.Sesion.leerEnlace(ev.target.elements.enlace.value);
      if (!e) { ponerError("Ese enlace no es de la intranet. Cópialo entero."); return; }
      if (e.tipo === "alta") activar(e); else dispositivo(e);
    });
    volver(a);
  }

  // ── Activar el alta: PIN y contraseña nueva ─────────────────────────────
  async function activar(enlace) {
    var a = marco("Tu alta", "Comprobando el enlace…", "");
    var c;
    try { c = await WA.Sesion.consultarEnlace(enlace); }
    catch (e) { marco("Tu alta", "", '<p class="acceso-error" role="alert">' + esc(mensajeDe(e)) + "</p>" + botonVolver); volver($("acceso")); return; }
    if (!c.provisional) {
      a = marco("Tu alta", "", '<p class="acceso-nota">Este enlace ya se usó. Si eres tú, entra con tu contraseña; si no, pide uno nuevo a la Administración.</p>' + botonVolver);
      volver(a); return;
    }
    if (c.caducado) {
      a = marco("Tu alta", "", '<p class="acceso-error" role="alert">El enlace ha caducado. Pide uno nuevo a la Administración.</p>' + botonVolver);
      volver(a); return;
    }
    a = marco("Tu alta", "Usuario: <strong>" + esc(enlace.usuario) + "</strong>. Escribe el PIN que te han dicho y elige tu contraseña.",
      '<form class="acceso-form" id="e-form" novalidate>' +
      campo("pin", "PIN (6 cifras)", "text", 'inputmode="numeric" autocomplete="one-time-code" maxlength="7" required') +
      '<input type="text" name="usuario" value="' + esc(enlace.usuario) + '" autocomplete="username" hidden>' +
      campo("nueva", "Contraseña nueva", "password", 'autocomplete="new-password" minlength="10" required') +
      '<p class="campo-ayuda">Al menos 10 caracteres. Una frase larga es mejor que una palabra rara.</p>' +
      campo("repite", "Repítela", "password", 'autocomplete="new-password" required') + error() +
      '<button type="submit" class="btn btn-primario">Activar y entrar</button></form>' + botonVolver);
    a.querySelector("#e-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = ev.target, d = UI.leerFormulario(f);
      ponerError("");
      if (d.nueva !== d.repite) { ponerError("Las dos contraseñas no coinciden."); return; }
      ocupado(f, true, "Activando…");
      try { await WA.Sesion.activar(enlace, d.pin, d.nueva); limpiarDireccion(); UI.aviso("Bienvenida a la intranet."); }
      catch (e) { ponerError(mensajeDe(e)); ocupado(f, false); }
    });
    volver(a);
  }

  // ── En otro dispositivo: el enlace y la contraseña ──────────────────────
  function dispositivo(enlace) {
    var a = marco("Otro dispositivo", "Usuario: <strong>" + esc(enlace.usuario) + "</strong>. Entra con tu contraseña de siempre.",
      '<form class="acceso-form" id="e-form" novalidate>' +
      '<input type="text" name="usuario" value="' + esc(enlace.usuario) + '" autocomplete="username" hidden>' +
      campo("contrasena", "Contraseña", "password", 'autocomplete="current-password" required') + error() +
      '<button type="submit" class="btn btn-primario">Entrar</button></form>' + botonVolver);
    a.querySelector("#e-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = ev.target;
      ponerError("");
      ocupado(f, true, "Abriendo…");
      try { await WA.Sesion.anadirDispositivo(enlace, f.elements.contrasena.value); limpiarDireccion(); }
      catch (e) { ponerError(e.codigo === "CONTRASENA" ? "La contraseña no es correcta." : mensajeDe(e)); ocupado(f, false); }
    });
    volver(a);
  }

  // ── La primera vez ──────────────────────────────────────────────────────
  function crear() {
    var dev = WA.GitHub.DEV;
    var marca = function (papel, si) {
      return '<label class="casilla"><input type="checkbox" name="papel:' + esc(papel) + '"' + (si ? " checked" : "") + "><span>" + esc(papel) + "</span></label>";
    };
    var a = marco("Crear la intranet", "Solo una vez, quien la vaya a administrar. Después se da de alta a los demás desde dentro.",
      '<form class="acceso-form" id="e-form" novalidate>' +
      campo("usuario", "Tu usuario (minúsculas, sin espacios)", "text", 'autocomplete="username" autocapitalize="off" required') +
      campo("nombre", "Tu nombre", "text", 'autocomplete="name" required') +
      campo("email", "Tu correo", "email", 'autocomplete="email"') +
      '<fieldset class="acceso-grupo"><legend>Tus papeles</legend>' +
      '<p class="campo-ayuda">Puedes tener varios. Para dar tú los dos vistos buenos de las altas, marca Secretaría y Tesorería.</p>' +
      marca("Presidencia", true) + marca("Secretaría", false) + marca("Tesorería", false) + "</fieldset>" +
      campo("contrasena", "Contraseña", "password", 'autocomplete="new-password" minlength="10" required') +
      campo("repite", "Repítela", "password", 'autocomplete="new-password" required') +
      '<fieldset class="acceso-grupo"><legend>Token de GitHub</legend>' +
      '<p class="campo-ayuda">Uno <b>fine-grained</b>, con <b>Contents: Read and write</b> sobre los repositorios <code>datos-*</code>.' + (dev ? " En desarrollo ya está puesto el de prueba." : "") + "</p>" +
      campo("token", "Token", "password", 'autocomplete="off"' + (dev ? ' value="dev"' : "")) +
      '<details class="acceso-olvido"><summary>Un token por repositorio (cuando entre más gente)</summary>' +
      '<p class="campo-ayuda">Más seguro: cada persona recibe solo los tokens de lo que puede escribir. El de lectura, con <b>Contents: Read-only</b> sobre todos; ' +
      "cada uno de los demás, con <b>Read and write</b> solo sobre el suyo. Los que dejes vacíos usan el de arriba. También se cambian después, en Personas.</p>" +
      REPOS.map(function (r) { return campo("t-" + r, NOMBRE_TOKEN[r], "password", 'autocomplete="off"'); }).join("") +
      "</details></fieldset>" + error() +
      '<button type="submit" class="btn btn-primario">Crear</button></form>' + botonVolver);
    a.querySelector("#e-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = ev.target, d = UI.leerFormulario(f);
      ponerError("");
      if (d.contrasena !== d.repite) { ponerError("Las dos contraseñas no coinciden."); return; }
      var papeles = Object.keys(d).filter(function (k) { return k.indexOf("papel:") === 0 && d[k]; }).map(function (k) { return { papel: k.slice(6) }; });
      if (!papeles.length) { ponerError("Marca al menos un papel."); return; }
      var tokens = {};
      REPOS.forEach(function (r) { var t = d["t-" + r] || d.token; if (t) tokens[r] = t; });
      if (!tokens.lectura) { ponerError("Falta el token de GitHub."); return; }
      ocupado(f, true, "Creando las llaves…");
      try {
        var rec = await WA.Sesion.crearIntranet({ usuario: d.usuario, nombre: d.nombre, email: d.email, contrasena: d.contrasena,
          papeles: papeles, tokens: tokens });
        await ensenarRecuperacion(rec);
      } catch (e) { ponerError(mensajeDe(e)); ocupado(f, false); }
    });
    volver(a);
  }

  /** La clave de recuperación se enseña UNA vez. */
  function ensenarRecuperacion(codigo) {
    return UI.dialogo({
      titulo: "La clave de recuperación de ABIES",
      contenido: "<p>Guárdala fuera de la intranet (en papel o en el gestor de contraseñas de la asociación). Con ella se recupera todo si nadie de la Administración puede entrar. " +
        "<strong>No se vuelve a enseñar.</strong></p><p class=\"clave-recuperacion\"><code>" + esc(codigo) + "</code></p>",
      botones: [{ texto: "La he guardado", valor: "ok", estilo: "btn-primario" }],
    });
  }

  // ── Clave de recuperación ───────────────────────────────────────────────
  function recuperar() {
    var a = marco("Recuperar el acceso", "Con la clave de recuperación de la asociación se da un enlace nuevo a quien lo necesite.",
      '<form class="acceso-form" id="e-form" novalidate>' +
      campo("lectura", "Token de lectura de GitHub", "password", 'autocomplete="off" required' + (WA.GitHub.DEV ? ' value="dev-lectura"' : "")) +
      campo("codigo", "Clave de recuperación", "text", 'autocomplete="off" autocapitalize="characters" required') + error() +
      '<button type="submit" class="btn btn-primario">Abrir</button></form>' + botonVolver);
    a.querySelector("#e-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = ev.target, d = UI.leerFormulario(f);
      ponerError("");
      ocupado(f, true, "Abriendo…");
      var r;
      try { r = await WA.Sesion.recuperar(d.lectura, d.codigo); }
      catch (e) { ponerError(mensajeDe(e)); ocupado(f, false); return; }
      elegirQuien(r);
    });
    volver(a);
  }
  function elegirQuien(r) {
    var a = marco("Recuperar el acceso", "¿A quién le das un enlace nuevo? Su contraseña de antes dejará de valer.",
      '<form class="acceso-form" id="e-form" novalidate><label for="e-quien">Persona</label><select id="e-quien" name="quien">' +
      r.personas.map(function (p) { return '<option value="' + esc(p.usuario) + '">' + esc(p.nombre) + " · " + esc(WA.Permisos.textoPapeles(p)) + "</option>"; }).join("") +
      "</select>" + error() + '<button type="submit" class="btn btn-primario">Dar enlace nuevo</button></form>' + botonVolver);
    a.querySelector("#e-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var f = ev.target;
      ocupado(f, true);
      try { var x = await r.reiniciar(f.elements.quien.value); ensenarEnlace(x); }
      catch (e) { ponerError(mensajeDe(e)); ocupado(f, false); }
    });
    volver(a);
  }

  /** El enlace de alta y su PIN, para dárselos a la persona (por separado). */
  function htmlEnlace(x) {
    return "<p>Mándale el <strong>enlace</strong> y dile el <strong>PIN</strong> por otro canal (en persona o por teléfono). Caduca en " + x.dias + " días.</p>" +
      '<label class="campo-ayuda" for="enlace-alta">Enlace</label><textarea id="enlace-alta" class="enlace-alta" rows="3" readonly>' + esc(x.enlace) + "</textarea>" +
      '<p>PIN: <strong class="pin-alta">' + esc(x.pin.replace(/(\d{3})(\d{3})/, "$1 $2")) + "</strong></p>";
  }
  function ensenarEnlace(x) {
    var a = marco("Enlace nuevo", "Para " + esc(x.usuario) + ".", htmlEnlace(x) +
      '<div class="acceso-opciones"><button type="button" class="btn btn-primario" id="e-copiar">Copiar el enlace</button></div>' + botonVolver);
    a.querySelector("#e-copiar").addEventListener("click", function () { copiar(x.enlace); });
    volver(a);
  }
  function copiar(texto) {
    if (navigator.clipboard) navigator.clipboard.writeText(texto).then(function () { UI.aviso("Enlace copiado."); }, function () { UI.aviso("Cópialo a mano.", "error"); });
  }

  // ── Demostración ────────────────────────────────────────────────────────
  function demostracion() {
    var a = marco("Demostración", "Datos inventados; no se guarda nada. Elige con qué papel entras: cada uno ve lo suyo.",
      '<div class="acceso-opciones">' + WA.Sesion.personasDemo().map(function (p) {
        return '<button type="button" class="btn btn-secundario" data-demo="' + esc(p.usuario) + '">' + esc(p.nombre) + '<span class="detalle">' + esc(p.cargo) + "</span></button>";
      }).join("") + "</div>" + botonVolver);
    a.querySelectorAll("[data-demo]").forEach(function (b) {
      b.addEventListener("click", function () { WA.Sesion.demostracion(b.getAttribute("data-demo")); });
    });
    volver(a);
  }

  // Un enlace abierto con la página ya cargada (pegado en la barra de direcciones)
  raiz.addEventListener("hashchange", function () {
    if (WA.Sesion.modo === "cerrada" && /#(alta|dispositivo)=/.test(location.hash)) inicio();
  });

  WA.Entrada = { pintar: inicio, htmlEnlace: htmlEnlace, copiar: copiar, ensenarRecuperacion: ensenarRecuperacion };
})(typeof self !== "undefined" ? self : this);
