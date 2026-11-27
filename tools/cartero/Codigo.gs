/**
 * Intranet ABIES — EL CARTERO (Google Apps Script, en la cuenta de Google de ABIES).
 *
 * Hace de intermediario entre el formulario de alta de la web y GitHub, porque
 * el token de GitHub no puede ir en una página pública. Lo que recibe ya viene
 * CIFRADO desde el navegador de quien rellena el formulario: el cartero no
 * puede leerlo, solo lo deja en el buzón.
 *
 *   GET  ?que=clave   devuelve la clave pública del buzón (datos-buzon/clave-publica.json)
 *   POST {sobre, web} deja el sobre en datos-buzon/socios/<fecha>-<id>.enc y avisa por correo
 *
 * Propiedades del script (Configuración del proyecto › Propiedades del script):
 *   GITHUB_TOKEN   fine-grained, Contents: Read and write SOLO sobre datos-buzon
 *   GITHUB_OWNER   la organización de GitHub de ABIES
 *   GITHUB_REPO    datos-buzon
 *   AVISAR         correos a los que avisar, separados por comas (Secretaría, Tesorería)
 *   INTRANET       la dirección de la intranet, para el enlace del correo
 *
 * Cómo se despliega: tools/cartero/LEEME.md.
 */

var MAX_SOBRE = 7 * 1024 * 1024;   // el formulario limita el justificante a 4 MB (más lo que crece al cifrarlo)
var MAX_POR_HORA = 30;              // freno contra envíos masivos

function propiedad_(nombre) {
  var v = PropertiesService.getScriptProperties().getProperty(nombre);
  if (!v) throw new Error("Falta la propiedad " + nombre + " del cartero.");
  return v;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function github_(metodo, ruta, cuerpo) {
  var url = "https://api.github.com/repos/" + propiedad_("GITHUB_OWNER") + "/" + propiedad_("GITHUB_REPO") + "/contents/" + ruta;
  var o = {
    method: metodo, muteHttpExceptions: true, contentType: "application/json",
    headers: { Authorization: "Bearer " + propiedad_("GITHUB_TOKEN"), Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
  };
  if (cuerpo) o.payload = JSON.stringify(cuerpo);
  return UrlFetchApp.fetch(url, o);
}

/** La clave pública del buzón (la publica la intranet; se guarda 10 minutos). */
function clavePublica_() {
  var cache = CacheService.getScriptCache(), guardada = cache.get("clave");
  if (guardada) return JSON.parse(guardada);
  var r = github_("get", "clave-publica.json");
  if (r.getResponseCode() !== 200) throw new Error("No se encuentra la clave del buzón (" + r.getResponseCode() + ").");
  var j = JSON.parse(r.getContentText());
  var texto = Utilities.newBlob(Utilities.base64Decode(j.content.replace(/\s/g, ""))).getDataAsString();
  var clave = JSON.parse(texto);
  cache.put("clave", JSON.stringify(clave), 600);
  return clave;
}

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.que === "clave") {
      var c = clavePublica_();
      return json_({ ok: true, kid: c.kid, publica: c.publica });
    }
    return json_({ ok: true, cartero: "ABIES" });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  try {
    var texto = e && e.postData ? e.postData.contents : "";
    if (!texto || texto.length > MAX_SOBRE) return json_({ ok: false, error: "Envío vacío o demasiado grande." });
    var cuerpo = JSON.parse(texto);
    // La trampa para robots: una persona la deja vacía. Al robot se le dice que sí.
    if (cuerpo.web) return json_({ ok: true });
    var s = cuerpo.sobre;
    var bien = s && s.tipo === "abies-sobre" && s.v === 1 && typeof s.kid === "string" && typeof s.ct === "string" && typeof s.iv === "string" &&
      s.epk && typeof s.epk.x === "string" && typeof s.sal === "string";
    if (!bien) return json_({ ok: false, error: "El envío no tiene la forma esperada." });
    // Que vaya cerrado para el buzón de ahora
    if (s.kid !== clavePublica_().kid) return json_({ ok: false, error: "La clave ha cambiado: recarga la página y vuelve a enviarlo." });
    // Freno: como mucho MAX_POR_HORA envíos por hora
    var cache = CacheService.getScriptCache(), hora = "n-" + Utilities.formatDate(new Date(), "UTC", "yyyyMMddHH");
    var n = Number(cache.get(hora) || 0);
    if (n >= MAX_POR_HORA) return json_({ ok: false, error: "Hay demasiados envíos ahora mismo. Inténtalo en un rato." });
    cache.put(hora, String(n + 1), 3700);

    var limpio = { v: 1, tipo: "abies-sobre", kid: s.kid, epk: { kty: s.epk.kty, crv: s.epk.crv, x: s.epk.x, y: s.epk.y }, sal: s.sal, iv: s.iv, ct: s.ct };
    var id = Utilities.formatDate(new Date(), "UTC", "yyyyMMdd-HHmmss") + "-" + Utilities.getUuid().slice(0, 8);
    var r = github_("put", "socios/" + id + ".enc", {
      message: "Cartero: solicitud de socio " + id,
      content: Utilities.base64Encode(JSON.stringify(limpio), Utilities.Charset.UTF_8),
    });
    if (r.getResponseCode() !== 201) throw new Error("GitHub respondió " + r.getResponseCode());
    avisar_();
    return json_({ ok: true, id: id });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: "No se ha podido guardar. Inténtalo de nuevo en un rato." });
  }
}

/** El correo: sin datos personales, solo que hay algo nuevo. */
function avisar_() {
  var para = PropertiesService.getScriptProperties().getProperty("AVISAR");
  if (!para) return;
  var intranet = PropertiesService.getScriptProperties().getProperty("INTRANET") || "";
  MailApp.sendEmail({
    to: para,
    subject: "ABIES · Nueva solicitud de socio",
    body: "Ha llegado una solicitud de alta desde la web.\n\n" +
      "Está cifrada: se ve en la intranet, en Socios › Admisiones. Falta el visto bueno de Secretaría (datos) y el de Tesorería (pago).\n\n" +
      (intranet ? intranet + "#/socios/admisiones\n\n" : "") +
      "— El cartero de ABIES",
  });
}

/** Para probarlo desde el editor: ¿llega a GitHub y lee la clave? */
function probar() {
  CacheService.getScriptCache().remove("clave");
  Logger.log(JSON.stringify(clavePublica_()));
}
