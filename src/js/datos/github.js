/*
 * Intranet ABIES — Leer y escribir en GitHub (los repositorios privados de datos).
 *
 * La API de contenidos, con el token que toque: el de lectura (todos) para
 * leer, y el de cada compartimento para escribir en él. GitHub solo ve texto
 * cifrado (y los llaveros, que tampoco sirven sin la contraseña).
 *
 * Cada función recibe el id del repositorio («llaves», «comun», «socios»…);
 * dónde está cada uno lo dice WA.Entorno.
 */
(function (raiz) {
  "use strict";
  var WA = raiz.WA;
  var E = function () { return WA.Entorno; };

  var fallo = function (msg, code) { var e = new Error(msg); e.code = code; e.codigo = code; return e; };
  var cabeceras = function (token, accept) {
    return { Accept: accept || "application/vnd.github+json", Authorization: "Bearer " + token, "X-GitHub-Api-Version": "2022-11-28" };
  };
  var base = function (id) { var r = E().repo(id); return E().api + "/repos/" + r.owner + "/" + r.repo; };
  var url = function (id, ruta) { return base(id) + "/contents/" + ruta.split("/").map(encodeURIComponent).join("/"); };
  var nombre = function (id) { return E().repo(id).repo; };
  // UTF-8 ⇄ base64 (lo cifrado es ASCII, pero el mensaje del commit no tiene por qué)
  var b64enc = function (s) { return btoa(unescape(encodeURIComponent(s))); };
  var b64dec = function (b) { return decodeURIComponent(escape(atob(String(b).replace(/\s/g, "")))); };

  /**
   * ¿Llega este token al repositorio? En uno privado, GitHub responde 404 tanto
   * si no existe como si el token no tiene acceso. Devuelve { push } (si puede escribir).
   */
  async function acceso(token, id) {
    var r = await fetch(base(id), { headers: cabeceras(token), cache: "no-store" });
    if (r.status === 401) throw fallo("El token de GitHub no vale o ha caducado.", "AUTH");
    if (r.status === 403 || r.status === 404) throw fallo("El token no da acceso a " + nombre(id) + ".", "AUTH");
    if (!r.ok) throw new Error("GitHub respondió " + r.status);
    var j = await r.json().catch(function () { return {}; });
    return { push: !!(j.permissions && j.permissions.push) };
  }

  /** { sha, texto } o null si el archivo no existe. */
  async function leer(token, id, ruta) {
    var u = url(id, ruta) + "?ref=" + E().repo(id).branch + "&_=" + Date.now();
    var res = await fetch(u, { headers: cabeceras(token), cache: "no-store" });
    if (res.status === 401 || res.status === 403) throw fallo("El token de GitHub no puede leer " + nombre(id) + ".", "AUTH");
    if (res.status === 404) return null;
    if (!res.ok) throw new Error("GitHub GET " + res.status);
    var j = await res.json();
    // Pasado 1 MB, la API da el sha pero no el contenido: se pide en bruto.
    if (j.content) return { sha: j.sha, texto: b64dec(j.content) };
    var bruto = await fetch(u, { headers: cabeceras(token, "application/vnd.github.raw"), cache: "no-store" });
    if (!bruto.ok) throw new Error("GitHub GET raw " + bruto.status);
    return { sha: j.sha, texto: await bruto.text() };
  }

  /** Lo que hay en una carpeta: [{ name, path, sha, size }] (vacía si no existe). */
  async function listar(token, id, ruta) {
    var res = await fetch(url(id, ruta) + "?ref=" + E().repo(id).branch + "&_=" + Date.now(), { headers: cabeceras(token), cache: "no-store" });
    if (res.status === 401 || res.status === 403) throw fallo("El token de GitHub no puede leer " + nombre(id) + ".", "AUTH");
    if (res.status === 404) return [];
    if (!res.ok) throw new Error("GitHub GET " + res.status);
    var j = await res.json();
    return Array.isArray(j) ? j.filter(function (x) { return x.type !== "dir"; }).map(function (x) { return { name: x.name, path: x.path, sha: x.sha, size: x.size }; }) : [];
  }

  /** Escribe (sha = el que había, o null si es nuevo). Devuelve el sha nuevo. */
  async function escribir(token, id, ruta, texto, sha, mensaje) {
    var cuerpo = { message: mensaje || "Intranet ABIES: datos cifrados", content: b64enc(texto), branch: E().repo(id).branch };
    if (sha) cuerpo.sha = sha;
    var res = await fetch(url(id, ruta), {
      method: "PUT",
      headers: Object.assign({ "Content-Type": "application/json" }, cabeceras(token)),
      body: JSON.stringify(cuerpo),
    });
    if (res.status === 409 || res.status === 422) throw fallo("El archivo cambió en GitHub.", "CONFLICT");
    if (res.status === 401 || res.status === 403 || res.status === 404) throw fallo("El token no puede escribir en " + nombre(id) + ".", "AUTH");
    if (!res.ok) throw new Error("GitHub PUT " + res.status);
    return (await res.json()).content.sha;
  }

  /** Escribe sin saber el sha (lo pide antes): para archivos que solo cambia uno. */
  async function sustituir(token, tokenLectura, id, ruta, texto, mensaje) {
    for (var i = 0; ; i++) {
      var ya = await leer(tokenLectura || token, id, ruta);
      try { return await escribir(token, id, ruta, texto, ya && ya.sha, mensaje); }
      catch (e) { if (e.code !== "CONFLICT" || i >= 2) throw e; }
    }
  }

  /** Borra un archivo (si ya no estaba, no pasa nada). */
  async function borrar(token, id, ruta, mensaje, tokenLectura) {
    var actual = await leer(tokenLectura || token, id, ruta);
    if (!actual) return;
    var res = await fetch(url(id, ruta), {
      method: "DELETE",
      headers: Object.assign({ "Content-Type": "application/json" }, cabeceras(token)),
      body: JSON.stringify({ message: mensaje || "Intranet ABIES: quitar un archivo", sha: actual.sha, branch: E().repo(id).branch }),
    });
    if (res.status === 404) return;
    if (res.status === 409 || res.status === 422) throw fallo("El archivo cambió en GitHub.", "CONFLICT");
    if (res.status === 401 || res.status === 403) throw fallo("El token no puede escribir en " + nombre(id) + ".", "AUTH");
    if (!res.ok) throw new Error("GitHub DELETE " + res.status);
  }

  WA.GitHub = {
    get DEV() { return !E().prod; },
    nombre: nombre,
    DATOS: "datos.enc", ACCESOS: "accesos.json",
    llavero: function (usuario) { return "personas/" + usuario + ".json"; },
    adjunto: function (id) { return "adjuntos/" + id + ".enc"; },
    CLAVE_BUZON: "clave-publica.json", CARPETA_SOCIOS: "socios",
    acceso: acceso, leer: leer, listar: listar, escribir: escribir, sustituir: sustituir, borrar: borrar,
  };
})(typeof self !== "undefined" ? self : this);
