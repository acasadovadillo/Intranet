/*
 * Intranet ABIES — Módulo «Ajustes»: mi cuenta, apariencia, sincronización, seguridad y privacidad.
 *
 * Con la estructura de los Ajustes de Ironrack y Solvento: la lista de
 * secciones a la izquierda y la tarjeta de la elegida a la derecha, en filas.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc;

  // Las secciones de Ajustes, como en Ironrack y Solvento: una lista a la
  // izquierda y, a la derecha, la tarjeta de la elegida (#/ajustes/apariencia).
  var SECCIONES = [
    { id: "cuenta", titulo: "Mi cuenta", sub: "Con quién has entrado, qué puedes ver y modificar, y tu contraseña." },
    { id: "apariencia", titulo: "Apariencia", sub: "El tema de este ordenador y tu color de acento." },
    { id: "sincronizacion", titulo: "Sincronización", sub: "Los datos cifrados de la asociación en GitHub, partidos por compartimentos." },
    { id: "seguridad", titulo: "Seguridad", sub: "Bloquear, este dispositivo y traer datos de antes." },
    { id: "privacidad", titulo: "Privacidad", sub: "Dónde están los datos y buenas prácticas con los de los socios." },
    { id: "acerca", titulo: "Acerca de", sub: "La versión y la autoría de la aplicación." },
  ];
  var MARCA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

  function fila(titulo, texto, control, clase) {
    return '<div class="fila' + (clase ? " " + clase : "") + '"><div class="fila-texto"><b>' + titulo + "</b>" + (texto ? "<span>" + texto + "</span>" : "") +
      '</div><div class="fila-control">' + control + "</div></div>";
  }

  function cuenta(u) {
    if (!u) return "";
    var demo = WA.Sesion.modo === "demostración";
    var nombres = function (l) { return l.map(WA.Compartimentos.nombre).join(", "); };
    return '<div class="filas">' +
      fila(esc(u.nombre), esc(u.cargo) + (u.admin ? " · Administración" : ""), '<span class="avatar" aria-hidden="true" style="width:28px;height:28px;font-size:11px">' + esc(WA.App.iniciales(u.nombre)) + "</span>") +
      fila("Puedes leer", esc(nombres(u.lee)) + ". Lo demás no llega a este dispositivo: no tienes su llave.", "", "apilar") +
      fila("Puedes modificar", esc(u.permisos.length ? u.permisos.map(WA.Permisos.nombreSeccion).join(", ") : "Nada: solo ves") + ". Avisos y tus ajustes, siempre.", "", "apilar") +
      fila("Tus papeles", "Los pone la Administración. Si cambian, pídeselo.", "", "apilar") +
      (demo ? "" :
        fila("Contraseña", "Abre tu llavero. Si la olvidas, la Administración te da un enlace nuevo.", '<button type="button" class="btn btn-secundario" id="a-contrasena">Cambiar</button>') +
        fila("Otro dispositivo", "Un enlace para entrar desde otro ordenador o el móvil con tu contraseña.", '<button type="button" class="btn btn-secundario" id="a-dispositivo">Crear enlace</button>')) +
      "</div>";
  }

  async function cambiarContrasena() {
    var d = null;
    await UI.dialogo({
      titulo: "Cambiar la contraseña",
      contenido: '<form class="formulario" novalidate>' +
        UI.campo({ nombre: "actual", etiqueta: "Contraseña actual", tipo: "password", requerido: true, atributos: 'autocomplete="current-password"' }) +
        UI.campo({ nombre: "nueva", etiqueta: "Contraseña nueva", tipo: "password", requerido: true, ayuda: "Al menos 10 caracteres.", atributos: 'autocomplete="new-password"' }) +
        UI.campo({ nombre: "repite", etiqueta: "Repítela", tipo: "password", requerido: true, atributos: 'autocomplete="new-password"' }) + "</form>",
      botones: [{ texto: "Cancelar", valor: "cancelar" }, { texto: "Cambiar", valor: "enviar", estilo: "btn-primario" }],
      alAbrir: function (x) { d = x; },
      validar: function (form) {
        var v = UI.leerFormulario(form);
        UI.marcarError(form, "repite", v.nueva === v.repite ? "" : "No coincide.");
        if (v.nueva !== v.repite) return false;
        var btn = d.querySelector('[data-valor="enviar"]');
        btn.disabled = true;
        WA.Sesion.cambiarMiContrasena(v.actual, v.nueva).then(function () {
          UI.aviso("Contraseña cambiada.");
          d.querySelector('.dialogo-botones [data-valor="cancelar"]').click();
        }).catch(function (e) {
          UI.marcarError(form, e.codigo === "CONTRASENA" ? "actual" : "nueva", e.message);
          btn.disabled = false;
        });
        return false;
      },
    });
  }

  function enlaceDispositivo() {
    var enlace = WA.Sesion.enlaceDispositivo();
    UI.dialogo({
      titulo: "Abrir en otro dispositivo",
      contenido: "<p>Abre este enlace en el otro dispositivo y entra con tu contraseña. Es solo tuyo: sin tu contraseña no abre nada, pero no lo compartas.</p>" +
        '<textarea class="enlace-alta" rows="3" readonly aria-label="Enlace">' + esc(enlace) + "</textarea>",
      botones: [{ texto: "Copiar", valor: "copiar" }, { texto: "Hecho", valor: "ok", estilo: "btn-primario" }],
    }).then(function (r) { if (r.valor === "copiar") WA.Entrada.copiar(enlace); });
  }

  function apariencia(tema, acento) {
    var radio = function (valor, texto) {
      return '<label class="opcion"><input type="radio" name="tema" value="' + valor + '"' + (tema === valor ? " checked" : "") + "><span>" + texto + "</span></label>";
    };
    var propio = acento && !WA.Tema.ACENTOS.some(function (x) { return x.color === acento; });
    var muestra = function (color, nombre, elegida) {
      return '<button type="button" class="muestra' + (elegida ? " elegida" : "") + '" style="--c:' + (color || "var(--abies)") + '" data-acento="' + (color || "") +
        '" aria-pressed="' + elegida + '" title="' + nombre + '" aria-label="' + nombre + '">' + (elegida ? MARCA : "") + "</button>";
    };
    return "<h3>Tema</h3>" +
      '<div class="filas">' + fila("Tema", "Es de este ordenador: cada uno elige el suyo.",
        '<fieldset class="grupo-opciones segmentado"><legend class="sr">Tema</legend>' + radio("auto", "Sistema") + radio("claro", "Claro") + radio("oscuro", "Oscuro") + "</fieldset>", "apilar") + "</div>" +
      "<h3>Color de acento</h3>" +
      '<div class="filas"><div class="muestras" role="group" aria-label="Color de acento">' +
      muestra("", "ABIES (el de siempre)", !acento) +
      WA.Tema.ACENTOS.map(function (x) { return muestra(x.color, x.nombre, x.color === acento); }).join("") +
      '<label class="muestra' + (propio ? " elegida" : "") + '" style="--c:' + (propio ? acento : "conic-gradient(#ff5c5c, #f6b94b, #50c99c, #599cf3, #a78bf7, #ff5c5c)") + '" title="Otro color">' +
      (propio ? MARCA : "") + '<input type="color" id="a-acento-propio" value="' + (propio ? acento : "#3fb0a0") + '" aria-label="Otro color"></label>' +
      "</div></div>" +
      '<p class="campo-ayuda">El acento es tuyo: va con tu usuario en los datos cifrados. La pantalla de acceso sale siempre en el verde de ABIES.</p>';
  }

  function sincronizacion() {
    var N = WA.Nube, G = WA.GitHub, hay = N.token;
    if (WA.Sesion.modo === "demostración") return '<p class="detalle">En la demostración no se guarda nada.</p>';
    return '<div class="filas">' +
      fila("Estado", esc(N.textoEstado()), "", "apilar") +
      N.compartimentos().map(function (c) {
        var que = c.escribe ? "Lees y guardas" : c.lee ? (c.quiereEscribir ? "Lees; para guardar falta su token (avisa a la Administración)" : "Solo lees") : "No tienes su llave";
        return fila(esc(c.nombre), esc(que), "<code>" + esc(c.repo) + "</code>", "apilar");
      }).join("") +
      fila("Autoguardado", "Cada cambio se sube solo a GitHub unos segundos después.",
        '<input type="checkbox" class="conmutador" id="a-auto" aria-label="Autoguardado"' + (N.autoguardado() ? " checked" : "") + (hay ? "" : " disabled") + ">") +
      fila("Guardar ahora", "Sube lo que haya sin subir. También con ⌘S / Ctrl+S o pulsando el estado de abajo.",
        '<button type="button" class="btn btn-secundario" id="a-guardar"' + (hay ? "" : " disabled") + ">Guardar</button>") +
      fila("Sincronizar ahora", "Trae lo que haya guardado el resto y sube lo de aquí.",
        '<button type="button" class="btn btn-secundario" id="a-sincronizar"' + (hay ? "" : " disabled") + ">Sincronizar</button>") +
      "</div>" +
      '<p class="campo-ayuda">GitHub solo ve texto cifrado: cada compartimento, con su llave. Los adjuntos van en el repositorio de su compartimento, en <code>adjuntos/</code>.</p>' +
      (G.DEV ? '<p class="campo-ayuda">Entorno de desarrollo: GitHub es el servidor local, con datos de prueba.</p>' : "");
  }

  function seguridad() {
    var demo = WA.Sesion.modo === "demostración";
    return '<div class="filas">' +
      fila("Bloquear", "Vuelve a la entrada; tus datos se quedan aquí, cifrados. También se bloquea sola tras 15 minutos sin usarla.",
        '<button type="button" class="btn btn-secundario" id="a-bloquear">Bloquear</button>') +
      (demo ? "" : fila("Olvidar este dispositivo", "Para un ordenador prestado: borra de aquí tu llavero y los datos. En GitHub no se toca nada.",
        '<button type="button" class="btn btn-peligro" id="a-olvidar">Olvidar</button>')) +
      "</div>" +
      (WA.Sesion.esAdmin && !demo ? "<h3>Datos de antes</h3>" + '<div class="filas">' +
        fila("Traer una copia", "Un archivo .json de Agora (SweetSuite) o de «ABIES · Gestión». Se junta con lo que ya haya; nada se borra. " +
          "Cada cosa va a su compartimento al subir, y solo la ve quien tenga su llave.",
          '<button type="button" class="btn btn-secundario" id="a-traer">Elegir copia…</button>') + "</div>" : "");
  }

  async function olvidar() {
    var ok = await UI.confirmar("Se borran de este dispositivo tu llavero, tus datos y lo pendiente de subir. Si hay cambios sin subir, se perderán. Para volver a entrar aquí hará falta el enlace de otro dispositivo.",
      { titulo: "Olvidar este dispositivo", aceptar: "Olvidar", peligro: true });
    if (!ok) return;
    var u = WA.Sesion.usuario;
    await WA.Sesion.bloquear();
    await WA.Boveda.borrar();
    await WA.Boveda.borrarArchivos();
    WA.Sesion.olvidarPerfil(u.id);
    Object.keys(localStorage).forEach(function (k) { if (k.indexOf(WA.Entorno.prefijo + "nube:" + u.id + ":") === 0) localStorage.removeItem(k); });
    if (WA.Entrada) WA.Entrada.pintar();
  }

  /** Traer una copia: elegir el archivo, pedir lo de entonces y juntarla. */
  async function traerCopia() {
    var archivo = await UI.elegirArchivo(".json,application/json");
    if (!archivo) return;
    var lectura;
    try { lectura = WA.Copia.leer(archivo.texto); } catch (e) { UI.aviso(e.message, "error"); return; }
    var pide = WA.Traer.quePide(lectura);
    var fecha = lectura.creada ? " del " + esc(WA.Fechas.corta(lectura.creada.slice(0, 10))) : "";
    var clave = function (nombre, etiqueta) {
      return UI.campo({ nombre: nombre, etiqueta: etiqueta, tipo: "password", requerido: true, atributos: 'autocomplete="off"' });
    };
    var campos = pide === "usuario"
      ? "<p>Copia de ABIES" + fecha + ". Ábrela con <strong>tu</strong> nombre, cargo y contraseñas de la app de antes.</p>" +
        '<form class="formulario" novalidate><div class="rejilla">' + UI.campo({ nombre: "nombre", etiqueta: "Nombre", requerido: true }) +
        UI.campo({ nombre: "cargo", etiqueta: "Cargo", requerido: true }) + "</div>" +
        clave("contrasena", "Contraseña personal") + clave("contrasenaArchivo", "Contraseña del archivo") + "</form>"
      : pide === "contrasena"
        ? "<p>Copia cifrada" + fecha + ", con una sola contraseña.</p>" + '<form class="formulario" novalidate>' + clave("contrasenaCopia", "Contraseña de la copia") + "</form>"
        : "<p>Copia <strong>sin cifrar</strong>" + fecha + ". Cuando termines, bórrala: lleva los datos de los socios en claro.</p><form class=\"formulario\" novalidate></form>";
    var d = null, hecho = null;
    await UI.dialogo({
      titulo: "Traer una copia",
      contenido: campos + '<p class="campo-ayuda">Los registros se juntan con los que ya haya; nada se borra. Los usuarios de entonces no se traen: quién entra lo dice la Administración.</p>',
      botones: [{ texto: "Cancelar", valor: "cancelar" }, { texto: "Traer", valor: "enviar", estilo: "btn-primario" }],
      alAbrir: function (dlg) { d = dlg; },
      validar: function (form) {
        var btn = d.querySelector('[data-valor="enviar"]'), error = d.querySelector(".traer-error");
        if (!error) { error = document.createElement("p"); error.setAttribute("role", "status"); form.appendChild(error); }
        error.className = "campo-ayuda traer-error";
        error.textContent = "Abriendo la copia…";
        btn.disabled = true;
        WA.Sesion.traerCopia(lectura, UI.leerFormulario(form)).then(function (r) {
          hecho = r;
          d.querySelector('.dialogo-botones [data-valor="cancelar"]').click();
        }).catch(function (e) {
          error.className = "campo-error traer-error";
          error.textContent = e.codigo === "ACCESO" ? "No se abre: revisa el nombre, el cargo y las dos contraseñas de entonces."
            : e.codigo === "CONTRASENA" ? "La contraseña de la copia no es correcta." : (e.message || String(e));
          btn.disabled = false;
        });
        return false;
      },
    });
    if (!hecho) return;
    UI.aviso("Copia traída: " + hecho.socios + (hecho.socios === 1 ? " socio" : " socios") + " y " + hecho.archivos +
      (hecho.archivos === 1 ? " adjunto" : " adjuntos") + (hecho.faltan ? ". Faltan " + hecho.faltan + " adjuntos que no venían en la copia." : "."));
    location.hash = "#/inicio";
  }

  function privacidad() {
    return "<p>La intranet <strong>solo habla con GitHub</strong>: ni analítica ni otros servidores. Lo que sube va cifrado por compartimentos, cada uno con su llave, y solo lo abre quien la tiene.</p>" +
      "<p>Aun así, la asociación es responsable de los datos personales de sus socios. Algunas buenas prácticas:</p><ul class=\"lista\">" +
      "<li>Cada persona, con su propia cuenta: así queda registrado quién hace cada cambio. Cuando alguien deja la junta o su departamento, la Administración le da de baja.</li>" +
      "<li>Contraseñas largas. El enlace de alta y su PIN, siempre por canales distintos.</li>" +
      "<li>Las copias sin cifrar, bórralas en cuanto termines.</li>" +
      "<li>Recoge solo los datos que necesitas e informa a los socios de para qué se usan.</li>" +
      "<li>Cuando alguien se da de baja, revisa cuánto tiempo debes conservar sus datos.</li>" +
      "</ul>" +
      '<p class="detalle">Estas recomendaciones son orientativas y no son asesoramiento legal. Las obligaciones concretas del RGPD y de la LOPDGDD para tu asociación (registro de actividades de tratamiento, información a los socios, plazos de conservación) conviene verificarlas con asesoría o con la guía de la Agencia Española de Protección de Datos.</p>';
  }

  function acerca() {
    return '<div class="filas">' + fila("Intranet ABIES", "Hecha a partir de Agora. © 2026 Alberto Casado Vadillo. Todos los derechos reservados; ABIES la usa con licencia.",
      '<code id="a-version">' + esc(raiz.WA_VERSION || "desarrollo") + "</code>") + "</div>";
  }

  async function pintar(cont, datos, ruta) {
    var sec = SECCIONES.find(function (x) { return x.id === (ruta && ruta[0]); }) || SECCIONES[0];
    var u = WA.Sesion.usuario;
    var cuerpo = sec.id === "cuenta" ? cuenta(u)
      : sec.id === "apariencia" ? apariencia(WA.Tema.actual(), await WA.App.acentoGuardado())
      : sec.id === "sincronizacion" ? sincronizacion()
      : sec.id === "seguridad" ? seguridad()
      : sec.id === "privacidad" ? privacidad() : acerca();
    cont.innerHTML =
      '<h1>Ajustes</h1><p class="intro">Tu cuenta, cómo se ve la intranet y dónde se guarda.</p>' +
      '<div class="aj-layout"><nav class="aj-nav" aria-label="Secciones de Ajustes">' +
      SECCIONES.map(function (x) {
        return '<a class="aj-tab" href="#/ajustes/' + x.id + '"' + (x === sec ? ' aria-current="page"' : "") + ">" + x.titulo + "</a>";
      }).join("") + "</nav>" +
      '<section class="aj-body" aria-labelledby="aj-titulo"><h2 id="aj-titulo">' + sec.titulo + "</h2><p>" + sec.sub + "</p>" + cuerpo + "</section></div>" +
      '<p class="version-pie">Intranet ABIES ' + esc(raiz.WA_VERSION || "desarrollo") + "</p>";

    // En el móvil las secciones son una fila que se desliza: que se vea la elegida
    var activa = cont.querySelector(".aj-tab[aria-current]");
    if (activa && activa.scrollIntoView && window.matchMedia("(max-width: 720px)").matches) activa.scrollIntoView({ block: "nearest", inline: "center" });

    cont.querySelectorAll('input[name="tema"]').forEach(function (r) {
      r.addEventListener("change", function () { WA.Tema.poner(r.value); });
    });
    var elegir = async function (color) {
      try {
        await WA.App.ponerAcento(color);
        await WA.App.repintar();
        UI.aviso("Color de acento guardado.");
      } catch (e) { UI.aviso(e.message, "error"); }
    };
    cont.querySelectorAll("button[data-acento]").forEach(function (b) {
      b.addEventListener("click", function () { elegir(b.getAttribute("data-acento")); });
    });
    var propio = cont.querySelector("#a-acento-propio");
    if (propio) propio.addEventListener("change", function () { elegir(propio.value); });
    var ba = cont.querySelector("#a-auto");
    var bg = cont.querySelector("#a-guardar"), bs = cont.querySelector("#a-sincronizar");
    if (ba) ba.addEventListener("change", function () {
      WA.Nube.ponerAutoguardado(ba.checked);
      UI.aviso(ba.checked ? "Autoguardado encendido." : "Autoguardado apagado: sube con Guardar o ⌘S.");
    });
    if (bg) bg.addEventListener("click", function () { WA.App.guardarAhora().then(function () { return WA.App.repintar(); }); });
    if (bs) bs.addEventListener("click", async function () {
      bs.disabled = true;
      await WA.Nube.sincronizar({ forzar: true });
      UI.aviso(WA.Nube.estado === "ok" ? "Al día con GitHub." : WA.Nube.textoEstado(), WA.Nube.estado === "ok" ? "" : "error");
      await WA.App.repintar();
    });
    var on = function (id, f) { var b = cont.querySelector(id); if (b) b.addEventListener("click", f); };
    on("#a-traer", traerCopia);
    on("#a-contrasena", cambiarContrasena);
    on("#a-dispositivo", enlaceDispositivo);
    on("#a-olvidar", olvidar);
    on("#a-bloquear", function () { WA.Sesion.bloquear(); });
  }

  WA.App.registrar({
    id: "ajustes", titulo: "Ajustes", orden: 100, pintar: pintar,
    icono: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  });
})(typeof self !== "undefined" ? self : this);
