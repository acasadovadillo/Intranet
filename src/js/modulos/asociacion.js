/*
 * Intranet ABIES — Módulo «Asociación»: los datos de la entidad.
 *
 * El nombre, el NIF, la cuenta y el identificador de acreedor SEPA: los
 * necesitan los recibos y las remesas de las cuotas domiciliadas.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA, UI = WA.UI, esc = UI.esc, F = WA.Fechas, V = WA.Validar;

  // ── Datos de la asociación ───────────────────────────────────────────────
  function formularioAsociacion(a) {
    var d = a.domicilio || {};
    return '<form id="f-asociacion" class="formulario" novalidate>' +
      '<fieldset><legend>Identificación</legend><div class="rejilla">' +
      UI.campo({ nombre: "nombre", etiqueta: "Nombre completo", valor: a.nombre, requerido: true, ancho: "completo", ayuda: "Tal y como figura en los estatutos." }) +
      UI.campo({ nombre: "siglas", etiqueta: "Siglas o nombre corto", valor: a.siglas }) +
      UI.campo({ nombre: "nif", etiqueta: "NIF de la asociación", valor: a.nif, ayuda: "Antes llamado CIF. Suele empezar por G.", atributos: 'autocapitalize="characters"' }) +
      UI.campo({ nombre: "registro", etiqueta: "Registro donde está inscrita", valor: a.registro, ayuda: "Nacional o de tu comunidad autónoma." }) +
      UI.campo({ nombre: "numeroRegistro", etiqueta: "Número de inscripción", valor: a.numeroRegistro }) +
      UI.campo({ nombre: "fechaConstitucion", etiqueta: "Fecha de constitución", tipo: "date", valor: a.fechaConstitucion }) +
      "</div></fieldset>" +
      WA.FormDireccion.campos(d, { leyenda: "Domicilio social" }) +
      '<fieldset><legend>Contacto y banco</legend><div class="rejilla">' +
      UI.campo({ nombre: "email", etiqueta: "Correo", tipo: "email", valor: a.email, atributos: 'autocomplete="email"' }) +
      UI.campo({ nombre: "telefono", etiqueta: "Teléfono", tipo: "tel", valor: a.telefono }) +
      UI.campo({ nombre: "web", etiqueta: "Web", tipo: "url", valor: a.web, ayuda: "Con https://" }) +
      UI.campo({ nombre: "iban", etiqueta: "IBAN de la cuenta", valor: a.iban, ayuda: "Se usará para las remesas de cuotas.", atributos: 'autocapitalize="characters"' }) +
      UI.campo({ nombre: "bic", etiqueta: "BIC del banco", valor: a.bic, ayuda: "Opcional. Ocho u once letras y cifras.", atributos: 'autocapitalize="characters"' }) +
      UI.campo({ nombre: "identificadorAcreedor", etiqueta: "Identificador de acreedor SEPA", valor: a.identificadorAcreedor, atributos: 'autocapitalize="characters"',
        ayuda: "Para cobrar las cuotas domiciliadas con una remesa. Te lo da el banco al contratar el servicio" +
          (a.nif ? "; con vuestro NIF y el sufijo 000 sería " + WA.Sepa.identificadorAcreedor(a.nif) + "." : ".") }) +
      "</div></fieldset>" +
      '<div class="acciones"><button type="submit" class="btn btn-primario">Guardar datos</button></div></form>';
  }

  /** Devuelve los avisos de formato (no impiden guardar). */
  function revisar(form, datos) {
    var avisos = 0;
    function comprobar(nombre, resultado) {
      var m = datos[nombre] && !resultado.valido ? resultado.mensaje : "";
      UI.marcarError(form, nombre, m);
      if (m) avisos++;
    }
    UI.marcarError(form, "nombre", datos.nombre ? "" : "El nombre es obligatorio.");
    if (datos.nif) comprobar("nif", V.nifEntidad(datos.nif)); else UI.marcarError(form, "nif", "");
    if (datos.iban) comprobar("iban", V.iban(datos.iban)); else UI.marcarError(form, "iban", "");
    if (datos.identificadorAcreedor) comprobar("identificadorAcreedor", WA.Sepa.validarIdentificador(datos.identificadorAcreedor));
    else UI.marcarError(form, "identificadorAcreedor", "");
    if (datos.email) comprobar("email", V.email(datos.email)); else UI.marcarError(form, "email", "");
    avisos += WA.FormDireccion.revisar(form, datos);
    return avisos;
  }

  async function pintar(cont, datos) {
    var a = await datos.leer("asociacion");
    cont.innerHTML =
      "<h1>Asociación</h1>" +
      '<p class="intro">Los datos de la entidad. Los usan los recibos y las remesas de las cuotas domiciliadas.</p>' +
      '<section class="tarjeta" aria-labelledby="t-datos"><h2 id="t-datos">Datos de la asociación</h2>' + formularioAsociacion(a) + "</section>";

    var form = cont.querySelector("#f-asociacion");

    WA.FormDireccion.conectar(form);
    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var d = UI.leerFormulario(form);
      var avisos = revisar(form, d);
      if (!d.nombre) { form.elements.nombre.focus(); return; }
      await datos.escribir("asociacion", Object.assign(a, {
        nombre: d.nombre, siglas: d.siglas, nif: V.normalizar(d.nif), registro: d.registro,
        numeroRegistro: d.numeroRegistro, fechaConstitucion: d.fechaConstitucion,
        domicilio: WA.FormDireccion.leer(d),
        email: d.email, telefono: d.telefono, web: d.web, iban: V.normalizar(d.iban),
        bic: V.normalizar(d.bic), identificadorAcreedor: V.normalizar(d.identificadorAcreedor),
      }));
      UI.aviso(avisos ? "Guardado. Revisa los campos marcados: puede haber algún error al copiarlos." : "Datos guardados.", avisos ? "info" : "ok");
    });

  }

  WA.App.registrar({
    id: "asociacion", titulo: "Asociación", orden: 30, pintar: pintar,
    icono: '<path d="M3 21h18"/><path d="M5 21V10l7-5 7 5v11"/><path d="M9 21v-6h6v6"/>',
  });
})(typeof self !== "undefined" ? self : this);
