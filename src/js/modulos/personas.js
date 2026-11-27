/*
 * Intranet ABIES — Módulo «Personas» (solo la Administración): altas, papeles,
 * bajas, enlaces nuevos, tokens de GitHub, departamentos y la clave de
 * recuperación.
 *
 * Todo pasa por WA.Sesion.admin, que cambia accesos.json en GitHub
 * (datos/administracion.js hace las cuentas de llaves y tokens).
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc, P = WA.Permisos;
  var NOMBRE_REPO = {
    lectura: "Lectura (todos los repositorios, solo leer)", llaves: "datos-llaves", comun: "datos-comun", socios: "datos-socios",
    tesoreria: "datos-tesoreria", actividades: "datos-actividades", gobierno: "datos-gobierno", buzon: "datos-buzon (formulario de la web)",
  };

  var trabajando = false;
  /** Una operación de Administración, con aviso de lo que pasa y sin dos a la vez. */
  async function hacer(texto, f) {
    if (trabajando) return null;
    trabajando = true;
    UI.aviso(texto);
    try { return await f(); }
    catch (e) { console.error(e); UI.aviso(e.message || String(e), "error"); return null; }
    finally { trabajando = false; }
  }

  /** Los papeles en un formulario: una casilla por papel y, para Coordinación, los departamentos. */
  function camposPapeles(papeles, departamentos) {
    papeles = papeles || [];
    var tiene = function (papel, dep) { return papeles.some(function (x) { return x.papel === papel && (dep === undefined || x.departamento === dep); }); };
    return '<fieldset class="grupo-opciones"><legend>Papeles en la junta</legend>' +
      P.PAPELES.filter(function (x) { return x !== "Coordinación"; }).map(function (x) {
        return '<label class="opcion"><input type="checkbox" name="papel:' + esc(x) + '"' + (tiene(x) ? " checked" : "") + "><span>" + esc(x) + "</span></label>";
      }).join("") + "</fieldset>" +
      '<fieldset class="grupo-opciones"><legend>Coordina el departamento de</legend>' + departamentos.map(function (d) {
        return '<label class="opcion"><input type="checkbox" name="dep:' + esc(d) + '"' + (tiene("Coordinación", d) ? " checked" : "") + "><span>" + esc(d) + "</span></label>";
      }).join("") + "</fieldset>";
  }
  function leerPapeles(d) {
    var r = [];
    Object.keys(d).forEach(function (k) {
      if (!d[k]) return;
      if (k.indexOf("papel:") === 0) r.push({ papel: k.slice(6) });
      if (k.indexOf("dep:") === 0) r.push({ papel: "Coordinación", departamento: k.slice(4) });
    });
    return r;
  }
  function resumenAcceso(papeles, admin) {
    var d = P.de({ papeles: papeles, admin: admin });
    return "Lee: " + d.lee.map(WA.Compartimentos.nombre).join(", ") + ". Edita: " + (d.edita.length ? d.edita.map(P.nombreSeccion).join(", ") : "nada (solo ve)") + ".";
  }

  async function formularioPersona(p) {
    var nueva = !p, deps = WA.Sesion.admin.departamentos();
    var r = await UI.dialogo({
      titulo: nueva ? "Dar de alta" : "Editar a " + p.nombre,
      contenido: '<form class="formulario" novalidate><div class="rejilla">' +
        (nueva ? UI.campo({ nombre: "usuario", etiqueta: "Usuario", requerido: true, ayuda: "Minúsculas, sin espacios ni tildes: con él entra.", atributos: 'autocapitalize="off" autocomplete="off"' }) : "") +
        UI.campo({ nombre: "nombre", etiqueta: "Nombre", valor: p ? p.nombre : "", requerido: true }) +
        UI.campo({ nombre: "email", etiqueta: "Correo", tipo: "email", valor: p ? p.email : "", ayuda: "Para los avisos por correo (más adelante)." }) +
        "</div>" + camposPapeles(p ? p.papeles : [], deps) +
        '<label class="opcion"><input type="checkbox" name="admin"' + (p && p.admin ? " checked" : "") + "><span>En la Administración (da de alta, reparte llaves y tokens)</span></label>" +
        '<p class="campo-ayuda" id="pe-resumen"></p></form>',
      botones: [{ texto: "Cancelar", valor: "cancelar" }, { texto: nueva ? "Dar de alta" : "Guardar", valor: "enviar", estilo: "btn-primario" }],
      alAbrir: function (d) {
        var form = d.querySelector("form"), res = d.querySelector("#pe-resumen");
        var pinta = function () { var x = UI.leerFormulario(form); res.textContent = resumenAcceso(leerPapeles(x), x.admin); };
        form.addEventListener("change", pinta);
        pinta();
      },
      validar: function (form) {
        var d = UI.leerFormulario(form), ok = true;
        if (nueva) { UI.marcarError(form, "usuario", d.usuario ? "" : "Pon un usuario."); ok = ok && !!d.usuario; }
        UI.marcarError(form, "nombre", d.nombre ? "" : "Pon el nombre."); ok = ok && !!d.nombre;
        return ok;
      },
    });
    if (r.valor !== "enviar") return null;
    return { usuario: r.datos.usuario, nombre: r.datos.nombre, email: r.datos.email, papeles: leerPapeles(r.datos), admin: !!r.datos.admin };
  }

  function ensenarEnlace(x, titulo) {
    return UI.dialogo({
      titulo: titulo || "Enlace de alta",
      contenido: WA.Entrada.htmlEnlace(x) + '<p class="detalle">Con el enlace y el PIN pone su contraseña. Hasta entonces, sale como «pendiente».</p>',
      botones: [{ texto: "Copiar el enlace", valor: "copiar" }, { texto: "Hecho", valor: "ok", estilo: "btn-primario" }],
    }).then(function (r) { if (r.valor === "copiar") { WA.Entrada.copiar(x.enlace); return ensenarEnlace(x, titulo); } });
  }

  async function alta() {
    var o = await formularioPersona(null);
    if (!o) return;
    var x = await hacer("Creando sus llaves…", function () { return WA.Sesion.admin.alta(o); });
    if (x) { await ensenarEnlace(x, "Alta de " + o.nombre); WA.App.repintar(); }
  }
  async function editar(p) {
    var o = await formularioPersona(p);
    if (!o) return;
    var e = await hacer("Guardando…", function () { return WA.Sesion.admin.cambiar(p.usuario, o); });
    if (e) {
      UI.aviso(e.rotadas && e.rotadas.length ? "Guardado. Han cambiado las llaves de " + e.rotadas.map(WA.Compartimentos.nombre).join(", ") + ": se vuelven a cifrar solas." : "Guardado.");
      WA.App.repintar();
    }
  }
  async function baja(p) {
    var ok = await UI.confirmar("<p><strong>" + esc(p.nombre) + "</strong> deja de poder entrar y de abrir lo que se guarde a partir de ahora. " +
      "Las llaves que tenía cambian. Su ficha queda en el directorio, como baja.</p><p>Después, cambia en GitHub los tokens que tenía (aparecen marcados en Tokens).</p>",
      { titulo: "Dar de baja", aceptar: "Dar de baja", peligro: true, html: true });
    if (!ok) return;
    var e = await hacer("Cambiando llaves…", function () { return WA.Sesion.admin.baja(p.usuario); });
    if (e) { UI.aviso(p.nombre + " ya no tiene acceso."); WA.App.repintar(); }
  }
  async function reiniciar(p) {
    var ok = await UI.confirmar("Se crea un enlace nuevo para " + p.nombre + ". Su contraseña de ahora deja de valer en cuanto lo uses; sus datos no se pierden.",
      { titulo: "Enlace nuevo", aceptar: "Crear enlace" });
    if (!ok) return;
    var x = await hacer("Creando el enlace…", function () { return WA.Sesion.admin.reiniciar(p.usuario); });
    if (x) { await ensenarEnlace(x, "Enlace nuevo para " + p.nombre); WA.App.repintar(); }
  }

  async function token(repo) {
    var r = await UI.dialogo({
      titulo: "Token de " + NOMBRE_REPO[repo],
      contenido: "<p>" + (repo === "lectura"
        ? "Fine-grained, de la cuenta de servicio de ABIES, con <b>Contents: Read-only</b> sobre todos los repositorios de datos."
        : "Fine-grained, de la cuenta de servicio de ABIES, con <b>Contents: Read and write</b> solo sobre <code>" + esc(NOMBRE_REPO[repo]) + "</code>.") +
        " Se guarda cifrado para quien le toca; nadie lo ve en claro.</p>" +
        '<form class="formulario" novalidate>' + UI.campo({ nombre: "token", etiqueta: "Token", tipo: "password", requerido: true, ancho: "completo", atributos: 'autocomplete="off"' }) + "</form>",
      botones: [{ texto: "Cancelar", valor: "cancelar" }, { texto: "Guardar", valor: "enviar", estilo: "btn-primario" }],
    });
    if (r.valor !== "enviar" || !r.datos.token) return;
    var e = await hacer("Repartiendo el token…", async function () {
      await WA.GitHub.acceso(r.datos.token, repo === "lectura" ? "llaves" : repo);
      return WA.Sesion.admin.cambiarToken(repo, r.datos.token);
    });
    if (e) { UI.aviso("Token guardado."); WA.App.repintar(); }
  }

  async function departamentos() {
    var r = await UI.dialogo({
      titulo: "Departamentos",
      contenido: '<form class="formulario" novalidate>' + UI.campo({ nombre: "lista", etiqueta: "Uno por línea", tipo: "textarea", filas: 6, ancho: "completo",
        valor: WA.Sesion.admin.departamentos().join("\n") }) + "</form>",
      botones: [{ texto: "Cancelar", valor: "cancelar" }, { texto: "Guardar", valor: "enviar", estilo: "btn-primario" }],
    });
    if (r.valor !== "enviar") return;
    var e = await hacer("Guardando…", function () { return WA.Sesion.admin.ponerDepartamentos(r.datos.lista.split(/\n+/)); });
    if (e) WA.App.repintar();
  }

  async function recuperacion() {
    var ok = await UI.confirmar("Se crea una clave de recuperación nueva. La de ahora deja de abrir lo que se guarde a partir de ahora. Guárdala fuera de la intranet.",
      { titulo: "Clave de recuperación nueva", aceptar: "Crear" });
    if (!ok) return;
    var codigo = await hacer("Creando la clave…", function () { return WA.Sesion.admin.nuevaRecuperacion(); });
    if (codigo) await WA.Entrada.ensenarRecuperacion(codigo);
  }

  async function pintar(cont) {
    if (WA.Sesion.modo === "demostración") {
      cont.innerHTML = '<h1>Personas</h1><section class="tarjeta"><p class="detalle">En la demostración no se da de alta a nadie.</p></section>';
      return;
    }
    var A = WA.Sesion.admin;
    var gente = A.personas(), tokens = A.tokens();
    var activos = gente.filter(function (p) { return p.activo; }), bajas = gente.filter(function (p) { return !p.activo; });
    var rotar = tokens.filter(function (t) { return t.rotar || !t.puesto; });
    cont.innerHTML = "<h1>Personas</h1>" +
      '<p class="intro">Quién entra en la intranet, con qué papeles, y las llaves y los tokens que lo hacen posible.</p>' +
      '<div class="acciones"><button type="button" class="btn btn-primario" id="pe-alta">Dar de alta</button>' +
      '<button type="button" class="btn btn-secundario" id="pe-deps">Departamentos</button></div>' +
      (rotar.length ? '<section class="tarjeta tarjeta-alerta"><h2>Tokens por revisar</h2><p>' + rotar.map(function (t) {
        return esc(NOMBRE_REPO[t.repo]) + (t.puesto ? " (lo tenía alguien que ya no debe: cámbialo en GitHub)" : " (falta)");
      }).join("; ") + '.</p><p class="detalle">Créalo nuevo en GitHub, pégalo abajo y borra el de antes.</p></section>' : "") +
      '<section class="tarjeta"><h2>Con acceso</h2><ul class="lista-personas">' + activos.map(function (p) {
        return '<li><span class="avatar" aria-hidden="true">' + esc(WA.App.iniciales(p.nombre)) + "</span><div><strong>" + esc(p.nombre) + "</strong> <span class=\"etiqueta\">" + esc(p.usuario) + "</span>" +
          (p.pendiente ? ' <span class="etiqueta estado-neutro">pendiente de entrar</span>' : "") + (p.admin ? ' <span class="etiqueta">Administración</span>' : "") +
          '<span class="detalle">' + esc(P.textoPapeles(Object.assign({}, p, { admin: false }))) + " · " + esc(resumenAcceso(p.papeles, p.admin)) + "</span></div>" +
          '<div class="acciones"><button type="button" class="btn btn-secundario" data-editar="' + esc(p.usuario) + '">Editar</button>' +
          '<button type="button" class="btn btn-secundario" data-reiniciar="' + esc(p.usuario) + '">Enlace nuevo</button>' +
          (p.usuario !== WA.Sesion.usuario.id ? '<button type="button" class="btn btn-peligro" data-baja="' + esc(p.usuario) + '">Baja</button>' : "") + "</div></li>";
      }).join("") + "</ul></section>" +
      (bajas.length ? '<section class="tarjeta"><h2>Bajas</h2><ul class="lista-personas">' + bajas.map(function (p) {
        return "<li><div><strong>" + esc(p.nombre) + '</strong><span class="detalle">' + esc(p.usuario) + (p.baja ? " · baja el " + esc(WA.Fechas.corta(p.baja.slice(0, 10))) : "") + "</span></div></li>";
      }).join("") + "</ul></section>" : "") +
      '<section class="tarjeta"><h2>Tokens de GitHub</h2><p class="detalle">Los de la cuenta de servicio de ABIES. Cada uno va cifrado para quien lo necesita.</p><div class="filas">' +
      tokens.map(function (t) {
        return '<div class="fila"><div class="fila-texto"><b>' + esc(NOMBRE_REPO[t.repo]) + "</b><span>" +
          (t.puesto ? "Puesto el " + esc(WA.Fechas.corta(String(t.fecha).slice(0, 10))) + (t.rotar ? " · <strong>cámbialo</strong>" : "") : "Falta") +
          '</span></div><div class="fila-control"><button type="button" class="btn btn-secundario" data-token="' + esc(t.repo) + '">' + (t.puesto ? "Cambiar" : "Poner") + "</button></div></div>";
      }).join("") + "</div></section>" +
      '<section class="tarjeta"><h2>Clave de recuperación</h2><p class="detalle">Abre todo si nadie de la Administración puede entrar. Si crees que alguien más la ha visto, crea una nueva.</p>' +
      '<div class="acciones"><button type="button" class="btn btn-secundario" id="pe-rec">Crear una nueva</button></div></section>';

    var por = function (u) { return gente.filter(function (p) { return p.usuario === u; })[0]; };
    cont.querySelector("#pe-alta").addEventListener("click", alta);
    cont.querySelector("#pe-deps").addEventListener("click", departamentos);
    cont.querySelector("#pe-rec").addEventListener("click", recuperacion);
    cont.querySelectorAll("[data-editar]").forEach(function (b) { b.addEventListener("click", function () { editar(por(b.getAttribute("data-editar"))); }); });
    cont.querySelectorAll("[data-reiniciar]").forEach(function (b) { b.addEventListener("click", function () { reiniciar(por(b.getAttribute("data-reiniciar"))); }); });
    cont.querySelectorAll("[data-baja]").forEach(function (b) { b.addEventListener("click", function () { baja(por(b.getAttribute("data-baja"))); }); });
    cont.querySelectorAll("[data-token]").forEach(function (b) { b.addEventListener("click", function () { token(b.getAttribute("data-token")); }); });
    // ¿Alguien pendiente ya entró? Se mira por detrás.
    A.revisarPendientes().then(function (n) { if (n) WA.App.repintar(); }).catch(function (e) { console.warn(e); });
  }

  WA.App.registrar({
    id: "personas", titulo: "Personas", orden: 87, pintar: pintar, soloAdmin: true,
    icono: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/><path d="M19 3v4M17 5h4"/>',
  });
})(typeof self !== "undefined" ? self : this);
