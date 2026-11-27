/*
 * Intranet ABIES — Módulo «Avisos»: lo que te ha llegado y mandar uno.
 *
 * Los avisos se guardan en «comun» (logica/avisos.js). Cualquiera puede mandar
 * uno a una persona o a quienes tengan un papel. Los demás módulos los crean
 * con WA.AvisosUI.enviar(datos, { para, papeles, texto, enlace, tipo }).
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc, Av = WA.Avisos;

  function cuando(iso) {
    var F = WA.Fechas, d = String(iso || "").slice(0, 10);
    return d ? (d === F.hoy() ? "hoy" : F.corta(d)) + " " + String(iso).slice(11, 16) : "";
  }

  /** Manda un aviso. o = { usuarios, papeles, texto, enlace, tipo }. Devuelve a cuántos llegó. */
  async function enviar(datos, o) {
    var para = Av.destinatarios(WA.Sesion.directorio(), { usuarios: o.usuarios, papeles: o.papeles });
    if (!para.length) return 0;
    await datos.guardar("avisos", Av.nuevo({ para: para, texto: o.texto, enlace: o.enlace, tipo: o.tipo, de: WA.Sesion.firma }));
    return para.length;
  }

  async function nuevo(datos) {
    var gente = WA.Sesion.directorio().filter(function (p) { return p.usuario !== WA.Sesion.usuario.id; });
    var papeles = WA.Permisos.PAPELES.concat(["Administración"]);
    var marca = function (nombre, valor, texto) {
      return '<label class="opcion"><input type="checkbox" name="' + nombre + ":" + esc(valor) + '"><span>' + esc(texto) + "</span></label>";
    };
    var r = await UI.dialogo({
      titulo: "Mandar un aviso",
      contenido: '<form class="formulario" novalidate>' +
        '<fieldset class="grupo-opciones"><legend>A quién</legend>' + (gente.length ? gente.map(function (p) {
          return marca("u", p.usuario, p.nombre + " (" + WA.Permisos.textoPapeles(p) + ")");
        }).join("") : '<p class="detalle">Aún no hay nadie más dado de alta.</p>') + "</fieldset>" +
        '<fieldset class="grupo-opciones"><legend>O a quienes tengan el papel</legend>' + papeles.map(function (x) { return marca("p", x, x); }).join("") + "</fieldset>" +
        UI.campo({ nombre: "texto", etiqueta: "Aviso", tipo: "textarea", requerido: true, ancho: "completo",
          ayuda: "Sin datos delicados (DNI, IBAN, salud): di qué pasa y dónde mirarlo." }) +
        UI.campo({ nombre: "enlace", etiqueta: "Enlace dentro de la intranet (opcional)", valor: location.hash.indexOf("#/avisos") === 0 ? "" : location.hash,
          ayuda: "Por ejemplo #/socios/admisiones. Al abrir el aviso se va ahí." }) +
        "</form>",
      botones: [{ texto: "Cancelar", valor: "cancelar" }, { texto: "Mandar", valor: "enviar", estilo: "btn-primario" }],
      validar: function (form) {
        var d = UI.leerFormulario(form);
        var hay = Object.keys(d).some(function (k) { return /^[up]:/.test(k) && d[k]; });
        UI.marcarError(form, "texto", d.texto ? "" : "Escribe el aviso.");
        if (!hay) UI.aviso("Elige a quién va.", "error");
        return !!(hay && d.texto);
      },
    });
    if (r.valor !== "enviar") return;
    var usuarios = [], ps = [];
    Object.keys(r.datos).forEach(function (k) {
      if (!r.datos[k]) return;
      if (k.indexOf("u:") === 0) usuarios.push(k.slice(2));
      if (k.indexOf("p:") === 0) ps.push(k.slice(2));
    });
    var n = await enviar(datos, { usuarios: usuarios, papeles: ps, texto: r.datos.texto, enlace: r.datos.enlace });
    UI.aviso(n ? "Aviso mandado a " + n + (n === 1 ? " persona." : " personas.") : "No hay nadie con esos papeles.", n ? "" : "error");
    WA.App.repintar();
  }

  async function pintar(cont, datos) {
    var u = WA.Sesion.usuario, todos = await datos.listar("avisos");
    var mios = Av.paraMi(todos, u.id), sin = mios.filter(function (a) { return !Av.leido(a, u.id); });
    var demo = WA.Sesion.modo === "demostración";
    cont.innerHTML = "<h1>Avisos</h1>" +
      '<p class="intro">Lo que te llega de la junta y de la intranet. Pronto también por correo.</p>' +
      '<div class="acciones">' + (demo ? "" : '<button type="button" class="btn btn-primario" id="av-nuevo">Mandar un aviso</button>') +
      (sin.length ? '<button type="button" class="btn btn-secundario" id="av-todos">Marcar todos como leídos</button>' : "") + "</div>" +
      (mios.length ? '<ul class="lista-avisos">' + mios.map(function (a) {
        var leido = Av.leido(a, u.id);
        return '<li class="' + (leido ? "leido" : "nuevo") + '"><div><p>' + esc(a.texto) + '</p><p class="detalle">' + esc(cuando(a.fecha)) +
          (a.de ? " · " + esc(a.de) : "") + "</p></div>" +
          '<div class="acciones">' + (a.enlace ? '<a class="btn btn-secundario" href="' + esc(a.enlace) + '" data-abrir="' + esc(a.id) + '">Ir</a>' : "") +
          (leido ? "" : '<button type="button" class="btn btn-secundario" data-leer="' + esc(a.id) + '">Leído</button>') + "</div></li>";
      }).join("") + "</ul>" : '<section class="tarjeta"><p class="detalle">No tienes avisos.</p></section>');

    var leer = async function (id) {
      var a = todos.filter(function (x) { return x.id === id; })[0];
      if (a && !Av.leido(a, u.id)) await datos.guardar("avisos", Av.marcarLeido(a, u.id));
    };
    var bn = cont.querySelector("#av-nuevo");
    if (bn) bn.addEventListener("click", function () { nuevo(datos); });
    var bt = cont.querySelector("#av-todos");
    if (bt) bt.addEventListener("click", async function () {
      await datos.guardarVarios("avisos", sin.map(function (a) { return Av.marcarLeido(a, u.id); }));
      WA.App.repintar();
    });
    cont.querySelectorAll("[data-leer]").forEach(function (b) {
      b.addEventListener("click", async function () { await leer(b.getAttribute("data-leer")); WA.App.repintar(); });
    });
    cont.querySelectorAll("[data-abrir]").forEach(function (b) {
      b.addEventListener("click", function () { leer(b.getAttribute("data-abrir")); });
    });
  }

  WA.AvisosUI = { enviar: enviar };
  WA.App.registrar({
    id: "avisos", titulo: "Avisos", orden: 1, pintar: pintar,
    icono: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  });
})(typeof self !== "undefined" ? self : this);
