/*
 * Intranet ABIES — El formulario público de alta de socio.
 *
 * Lo rellena cualquiera desde la web de ABIES (se enlaza o se incrusta con un
 * <iframe>). Todo se cifra AQUÍ, en el navegador de quien lo rellena, con la
 * clave pública del buzón de socios (un sobre cerrado: datos/llaves.js,
 * cerrarSobre). Después se manda al CARTERO (Google Apps Script), que solo lo
 * deja en el repositorio privado datos-buzon de GitHub y avisa por correo.
 * Ni el cartero, ni Google, ni GitHub pueden leerlo: solo la intranet, con la
 * llave de socios.
 *
 * El sobre lleva: { v, tipo: "solicitud-socio", enviada, datos, justificante: { nombre, tipo, datos (base64) } }
 */
(function () {
  "use strict";
  var WA = window.WA;

  // ── Lo que hay que poner al publicarlo ─────────────────────────────────
  var PRODUCCION = "acasadovadillo.github.io";
  /** La dirección del cartero, al desplegarlo en Google Apps Script (tools/cartero/LEEME.md). */
  var CARTERO = "";
  /** Opcional: cuánto es la cuota y adónde se hace la transferencia, para que se vea arriba. */
  var CUOTA = "";
  /** Opcional: el correo de la asociación para ejercer los derechos de protección de datos. */
  var CORREO = "";
  var INTERESES = ["Aves", "Mamíferos", "Anfibios y reptiles", "Peces", "Insectos y otros invertebrados", "Plantas", "Hongos", "Fósiles", "Vida marina", "Ecosistemas"];
  var MAX_ARCHIVO = 4 * 1024 * 1024;

  var dev = location.hostname !== PRODUCCION;
  var cartero = dev ? location.origin + "/__dev/cartero" : CARTERO;
  var $ = function (id) { return document.getElementById(id); };
  var form = $("alta"), clave = null;

  // ── Arranque: la clave pública del buzón ───────────────────────────────
  INTERESES.forEach(function (x) {
    var l = document.createElement("label");
    l.className = "casilla";
    l.innerHTML = '<input type="checkbox" name="interes" value="' + x + '"><span>' + x + "</span>";
    $("intereses").appendChild(l);
  });
  if (CUOTA) { $("cuota").textContent = CUOTA; $("cuota").hidden = false; }
  if (CORREO) { var d = $("derechos"); d.textContent = "escribiendo a "; var a = document.createElement("a"); a.href = "mailto:" + CORREO; a.textContent = CORREO; d.appendChild(a); }

  function noDisponible(e) { if (e) console.error(e); $("no-disponible").hidden = false; form.hidden = true; }
  if (!cartero) noDisponible(new Error("Falta la dirección del cartero (CARTERO en formulario/socio.js)."));
  else {
    fetch(cartero + "?que=clave", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.kid || !j.publica) throw new Error("El cartero no da la clave del buzón.");
      clave = { kid: j.kid, publica: j.publica };
      form.hidden = false;
    }).catch(noDisponible);
  }

  // ── Lo que depende de otra respuesta ────────────────────────────────────
  function edad(fecha) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
    var h = new Date(), n = new Date(fecha + "T00:00:00");
    var e = h.getFullYear() - n.getFullYear();
    if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) e--;
    return e;
  }
  var esMenor = function () { var e = edad(form.fechaNacimiento.value); return e !== null && e < 18; };
  form.fechaNacimiento.addEventListener("change", function () { $("tutor").hidden = !esMenor(); });
  $("domiciliar").addEventListener("change", function () { $("domiciliacion").hidden = !this.checked; });

  // ── Comprobar ───────────────────────────────────────────────────────────
  function marcar(campo, mensaje) {
    var el = form.elements[campo];
    if (el && el.setAttribute) el.setAttribute("aria-invalid", mensaje ? "true" : "false");
    return mensaje ? [mensaje] : [];
  }
  function comprobar() {
    var f = form.elements, e = [];
    var oblig = function (n, texto) { e = e.concat(marcar(n, String(f[n].value || "").trim() ? "" : texto)); };
    oblig("nombre", "Falta el nombre."); oblig("apellidos", "Faltan los apellidos.");
    if (f.tipoDocumento.value === "Pasaporte") oblig("documento", "Falta el número de pasaporte.");
    else e = e.concat(marcar("documento", WA.Validar.nifPersona(f.documento.value).valido ? "" : "El " + f.tipoDocumento.value + " no es correcto."));
    var ed = edad(f.fechaNacimiento.value);
    e = e.concat(marcar("fechaNacimiento", ed !== null && ed >= 0 && ed < 120 ? "" : "La fecha de nacimiento no es válida."));
    oblig("localidad", "Falta tu localidad.");
    e = e.concat(marcar("email", WA.Validar.email(f.email.value).valido ? "" : "El correo no parece válido."));
    oblig("telefono", "Falta el teléfono.");
    if (esMenor()) {
      oblig("tutorNombre", "Falta el nombre de tu madre, padre o tutor.");
      e = e.concat(marcar("tutorDocumento", WA.Validar.nifPersona(f.tutorDocumento.value).valido ? "" : "El DNI o NIE de tu madre, padre o tutor no es correcto."));
      oblig("tutorTelefono", "Falta el teléfono de tu madre, padre o tutor.");
      if (!f.tutorAutoriza.checked) e.push("Falta la autorización de tu madre, padre o tutor.");
    }
    var archivo = f.justificante.files[0];
    if (!archivo) e.push("Falta el justificante de la transferencia.");
    else if (archivo.size > MAX_ARCHIVO) e.push("El justificante ocupa demasiado (máximo 4 MB).");
    if (f.domiciliar.checked) {
      e = e.concat(marcar("iban", WA.Validar.iban(f.iban.value).valido ? "" : "El IBAN no es correcto."));
      oblig("titularCuenta", "Falta el titular de la cuenta.");
      if (!f.mandato.checked) e.push("Para domiciliar, marca la autorización del cargo.");
    }
    if (!f.proteccionDatos.checked) e.push("Falta aceptar la protección de datos.");
    return e;
  }

  function leerArchivo(archivo) {
    return new Promise(function (ok, mal) {
      var r = new FileReader();
      r.onload = function () { ok(new Uint8Array(r.result)); };
      r.onerror = function () { mal(r.error); };
      r.readAsArrayBuffer(archivo);
    });
  }

  // ── Enviar ──────────────────────────────────────────────────────────────
  form.addEventListener("submit", async function (ev) {
    ev.preventDefault();
    var err = $("error"), boton = form.querySelector("button[type=submit]");
    var errores = comprobar();
    if (errores.length) { err.textContent = errores.join(" "); err.hidden = false; err.focus && err.focus(); return; }
    err.hidden = true;
    boton.disabled = true;
    boton.textContent = "Cifrando y enviando…";
    try {
      var f = form.elements, archivo = f.justificante.files[0];
      var t = function (n) { return String(f[n].value || "").trim(); };
      var datos = {
        nombre: t("nombre"), apellidos: t("apellidos"), tipoDocumento: f.tipoDocumento.value, documento: t("documento"),
        fechaNacimiento: f.fechaNacimiento.value, localidad: t("localidad"), email: t("email"), telefono: t("telefono"),
        intereses: Array.prototype.filter.call(form.querySelectorAll('input[name="interes"]'), function (x) { return x.checked; }).map(function (x) { return x.value; }),
        interesesMas: t("interesesMas"), expectativas: t("expectativas"),
        proteccionDatos: f.proteccionDatos.checked, comunicaciones: f.comunicaciones.checked, imagen: f.imagen.checked,
      };
      if (esMenor()) datos.tutor = { nombre: t("tutorNombre"), documento: t("tutorDocumento"), telefono: t("tutorTelefono"), email: t("tutorEmail"), relacion: t("tutorRelacion"), autoriza: true };
      if (f.domiciliar.checked) { datos.iban = t("iban"); datos.titularCuenta = t("titularCuenta"); datos.mandato = f.mandato.checked; }
      var carta = { v: 1, tipo: "solicitud-socio", enviada: new Date().toISOString(), datos: datos,
        justificante: { nombre: archivo.name, tipo: archivo.type || "application/octet-stream", datos: WA.Llaves.aB64(await leerArchivo(archivo)) } };
      var sobre = await WA.Llaves.cerrarSobre(carta, clave);
      // text/plain: así el navegador no pregunta antes (Apps Script no contesta a esa pregunta)
      var r = await fetch(cartero, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ sobre: sobre, web: t("web") }) });
      var j = await r.json().catch(function () { return {}; });
      if (!r.ok || !j.ok) throw new Error(j.error || "No se ha podido enviar.");
      form.hidden = true;
      $("gracias").hidden = false;
      window.scrollTo(0, 0);
    } catch (e) {
      console.error(e);
      err.textContent = "No se ha podido enviar la solicitud: " + (e.message || e) + " Inténtalo de nuevo en un rato.";
      err.hidden = false;
      boton.disabled = false;
      boton.textContent = "Enviar solicitud";
    }
  });
})();
