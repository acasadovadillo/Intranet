/*
 * Intranet ABIES — Módulo «Inicio»: el resumen de la base de datos de socios.
 *
 * Arriba, tus avisos sin leer y lo que falta por preparar (solo lo que puedes
 * hacer tú). Después: socios activos, altas y bajas del año, solicitudes de
 * alta pendientes, cuotas del año (cobrado y pendiente), deuda y la evolución
 * de los socios.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc, F = WA.Fechas, D = WA.Dinero, S = WA.Socios, C = WA.Cuotas, A = WA.Admisiones;
  var euros = function (c) { return esc(D.formatear(c)); };

  function tarjeta(id, titulo, cuerpo, enlace, clase) {
    return '<section class="tarjeta' + (clase ? " " + clase : "") + '" aria-labelledby="t-' + id + '"><h3 id="t-' + id + '">' + titulo + "</h3>" + cuerpo +
      (enlace ? '<a class="enlace-flecha" href="' + enlace[0] + '">' + enlace[1] + "</a>" : "") + "</section>";
  }

  /** Socios activos a fin de cada uno de los últimos 12 meses (el de este mes, hoy). */
  function serieSocios(socios, hoy) {
    var a = +hoy.slice(0, 4), m = +hoy.slice(5, 7), r = [];
    for (var k = 11; k >= 0; k--) {
      var fin = F.aISO(new Date(a, m - k, 0));
      if (fin > hoy) fin = hoy;
      r.push({ fecha: fin, valor: socios.filter(function (s) { return S.activoEn(s, fin); }).length });
    }
    return r;
  }

  async function pintar(cont, datos) {
    var hoy = F.hoy(), anio = hoy.slice(0, 4);
    var r = await Promise.all([datos.leer("asociacion"), datos.leer("config"), datos.listar("socios"), datos.listar("cuotas"), datos.listar("solicitudes"), datos.listar("avisos")]);
    var a = r[0], config = r[1], socios = r[2].map(S.completar), cuotas = r[3], solicitudes = r[4], avisos = r[5];
    var ve = WA.Sesion.puedeVer, edita = WA.Sesion.puedeEditar, u = WA.Sesion.usuario;

    // ── Tus avisos ──
    var sinLeer = WA.Avisos.noLeidos(avisos, u.id);
    var avisosHtml = sinLeer.length ? '<section class="tarjeta tarjeta-destacada" aria-labelledby="t-avisos"><h2 id="t-avisos">Tienes ' + sinLeer.length +
      (sinLeer.length === 1 ? " aviso sin leer" : " avisos sin leer") + '</h2><ul class="lista-pasos">' + sinLeer.slice(0, 3).map(function (x) {
        return "<li>" + (x.enlace ? '<a href="' + esc(x.enlace) + '">' + esc(x.texto) + "</a>" : esc(x.texto)) + (x.de ? ' <span class="detalle">· ' + esc(x.de) + "</span>" : "") + "</li>";
      }).join("") + '</ul><a class="enlace-flecha" href="#/avisos">Ver todos</a></section>' : "";

    // ── Para empezar (solo lo que puede hacer quien ha entrado) ──
    var pendientes = [];
    if (edita("asociacion") && (!a.nombre || !a.nif)) pendientes.push('<a href="#/asociacion">Rellena el nombre y el NIF de la asociación</a>');
    if (edita("cuotas") && !(config.tiposSocio || []).some(function (t) { return t.cuota > 0; })) pendientes.push('<a href="#/cuotas/tipos">Pon el importe de la cuota de socio</a>');
    if (edita("cuotas") && socios.some(function (s) { return s.formaPago === "Domiciliación"; }) && !a.identificadorAcreedor) pendientes.push('<a href="#/asociacion">Pon el identificador de acreedor SEPA para cobrar las domiciliaciones</a>');
    if (WA.Sesion.esAdmin && !socios.length) pendientes.push('<a href="#/ajustes/seguridad">Trae los socios de Agora (Ajustes › Seguridad › Traer una copia)</a>');

    var bloques = "";
    if (ve("socios")) {
      var activos = socios.filter(function (s) { return S.activoEn(s, hoy); });
      var altas = socios.filter(function (s) { return String(s.fechaAlta).slice(0, 4) === anio; }).length;
      var bajas = socios.filter(function (s) { return String(s.fechaBaja).slice(0, 4) === anio; }).length;
      var pend = solicitudes.filter(function (x) { return x.estado === "pendiente"; });
      var faltaMio = pend.filter(function (x) {
        var f = A.faltan(x);
        return (edita("socios") && f.indexOf("secretaria") >= 0) || (edita("cuotas") && f.indexOf("tesoreria") >= 0);
      }).length;
      var anioCuotas = C.resumen(cuotas.filter(function (q) { return String(q.periodo).slice(0, 4) === anio; }));
      var deuda = C.deudores(cuotas).reduce(function (t, d) { return t + d.total; }, 0);
      var tipos = config.tiposSocio || [];
      var porEmitir = 0;
      try {
        var t0 = tipos.filter(function (t) { return t.activo !== false && t.cuota > 0; })[0];
        if (t0) porEmitir = C.generar({ periodo: C.periodoDeFecha(t0.periodicidad || "anual", hoy).clave, socios: activos, tipos: tipos, cuotas: cuotas }).nuevas.length;
      } catch (e) { porEmitir = 0; }

      bloques = '<div class="rejilla-tarjetas">' +
        tarjeta("socios", "Socios", '<p><span class="cifra">' + activos.length + "</span> " + (activos.length === 1 ? "activo" : "activos") + "</p>" +
          '<p class="detalle">En ' + anio + ": " + altas + (altas === 1 ? " alta" : " altas") + " y " + bajas + (bajas === 1 ? " baja" : " bajas") + "</p>", ["#/socios", "Ver socios"]) +
        tarjeta("adm", "Solicitudes de alta", '<p><span class="cifra">' + pend.length + "</span> " + (pend.length === 1 ? "pendiente" : "pendientes") + "</p>" +
          (faltaMio ? '<p class="detalle"><strong>' + faltaMio + (faltaMio === 1 ? " espera" : " esperan") + " tu visto bueno.</strong></p>" : '<p class="detalle">Llegan solas desde el formulario de la web.</p>'),
          ["#/socios/admisiones", "Ver solicitudes"], faltaMio ? "tarjeta-alerta" : "") +
        tarjeta("cuotas", "Cuotas de " + anio, anioCuotas.emitido
          ? "<p>Cobrado</p>" + WA.Graficas.barra(anioCuotas.cobrado, anioCuotas.emitido, { titulo: "Cuotas cobradas", texto: D.formatear(anioCuotas.cobrado) + " de " + D.formatear(anioCuotas.emitido) }) +
            (anioCuotas.pendiente ? '<p class="detalle">Faltan ' + euros(anioCuotas.pendiente) + "</p>" : "")
          : '<p class="detalle">Aún no se han emitido las cuotas de ' + anio + ".</p>", ["#/cuotas", "Ver cuotas"]) +
        tarjeta("renovar", "Renovaciones", '<p><span class="cifra">' + porEmitir + "</span> " + (porEmitir === 1 ? "socio sin" : "socios sin") + " la cuota de este periodo</p>" +
          '<p class="detalle">Se emiten de una vez en Cuotas; las domiciliadas se cobran con una remesa SEPA.</p>', ["#/cuotas", "Emitir cuotas"]) +
        tarjeta("deuda", "Deuda de cuotas", '<p><span class="cifra">' + euros(deuda) + "</span></p>" +
          '<p class="detalle">Todo lo pendiente, de cualquier año.</p>', ["#/cuotas/impagados", "Ver impagados"]) +
        '<section class="tarjeta tarjeta-ancha" aria-labelledby="t-gsocios"><h3 id="t-gsocios">Socios activos (últimos 12 meses)</h3>' +
        WA.Graficas.lineas(serieSocios(socios, hoy), { titulo: "Socios activos a fin de mes", desdeCero: true }) + "</section>" +
        "</div>";
    }

    cont.innerHTML =
      "<h1>" + esc(a.nombre || "Socios de ABIES") + "</h1>" +
      '<p class="intro">La base de datos de socios: altas desde la web, bajas y renovaciones de las cuotas.</p>' +
      avisosHtml +
      (pendientes.length ? '<section class="tarjeta tarjeta-destacada" aria-labelledby="t-pend"><h2 id="t-pend">Para empezar</h2><ul class="lista-pasos">' +
        pendientes.map(function (x) { return "<li>" + x + "</li>"; }).join("") + "</ul></section>" : "") +
      (bloques || '<section class="tarjeta"><p class="detalle">Con tu papel no ves los socios. Si lo necesitas, pídeselo a la Administración.</p></section>');
  }

  WA.App.registrar({
    id: "inicio", titulo: "Inicio", orden: 0, pintar: pintar,
    icono: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5 10v10h14V10"/>',
  });
})(typeof self !== "undefined" ? self : this);
