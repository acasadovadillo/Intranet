#!/usr/bin/env python3
"""
Intranet ABIES — servidor de DESARROLLO.

Sirve la intranet en http://localhost:4600 y hace de GitHub para ella, sin salir
de este ordenador (adaptado del de SweetSuite):

  /__dev/api/repos/<owner>/<repo>                   el repositorio: si el token llega, y si puede escribir
  /__dev/api/repos/<owner>/<repo>/contents/<ruta>  como la API de contenidos (GET, PUT y DELETE;
                                                    GET de una carpeta, su lista)
  /__dev/cartero                                    hace del cartero (tools/cartero/Codigo.gs):
                                                    GET ?que=clave y POST de un sobre al buzón

Los repositorios son carpetas de dev-data/ (que git ignora), todos privados:
  datos-llaves-dev, datos-comun-dev, datos-socios-dev, datos-tesoreria-dev,
  datos-actividades-dev, datos-gobierno-dev, datos-buzon-dev

Los tokens imitan los fine-grained de GitHub, para probar los permisos:
  dev            lee y escribe en todos
  dev-lectura    solo lee (todos)
  dev-<id>       lee y escribe solo en datos-<id>-dev (p. ej. dev-socios, dev-llaves)
  malo           no vale (401)
Un token con forma de real (ghp_…, github_pat_…) se rechaza.

Imita lo que importa de GitHub: sin acceso, 404 (como en un privado); el sha de
git; y los 401, 403, 409 y 422 de una escritura mal hecha.

  python3 tools/dev/servidor.py               arranca en 127.0.0.1:4600
  python3 tools/dev/servidor.py --red         también desde la wifi (el móvil)
  python3 tools/dev/servidor.py --reiniciar   borra dev-data/ y empieza de cero
"""
import argparse
import base64
import hashlib
import json
import os
import posixpath
import shutil
import sys
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
DATOS = os.path.join(RAIZ, "dev-data")
PUERTO = 4600
LIMITE_API = 1024 * 1024
REPOS = ("llaves", "comun", "socios", "tesoreria", "actividades", "gobierno", "buzon")
PERMITIDOS = {"/", "/index.html", "/manifest.json"}
PREFIJOS = ("/src/", "/img/", "/formulario/")
MAX_SOBRE = 7 * 1024 * 1024
TOKENS_REALES = ("github_pat_", "ghp_", "gho_", "ghs_", "ghu_", "ghr_")


def crear_repositorios():
    for r in REPOS:
        os.makedirs(os.path.join(DATOS, f"datos-{r}-dev"), exist_ok=True)


def permisos(token, repo):
    """(lee, escribe) de un token sobre un repositorio."""
    if not token or token == "malo" or token.startswith(TOKENS_REALES):
        return (False, False)
    if token == "dev":
        return (True, True)
    if token == "dev-lectura":
        return (True, False)
    if token.startswith("dev-"):
        propio = f"datos-{token[4:]}-dev"
        return (repo == propio, repo == propio)
    return (False, False)


def ruta_datos(repo, ruta):
    if ".." in str(ruta).replace("\\", "/").split("/"):
        raise ValueError("ruta no válida")
    limpia = posixpath.normpath("/" + ruta).lstrip("/")
    if not limpia or not repo or "/" in repo or repo.startswith(".") or not repo.lower().endswith("-dev"):
        raise ValueError("ruta no válida")
    final = os.path.abspath(os.path.join(DATOS, repo, limpia))
    if not final.startswith(os.path.abspath(DATOS) + os.sep):
        raise ValueError("ruta fuera de dev-data")
    return final


def sha_git(datos):
    return hashlib.sha1(b"blob %d\0" % len(datos) + datos).hexdigest()


def apuntar(repo, ruta, mensaje, n):
    with open(os.path.join(DATOS, ".historial.log"), "a", encoding="utf-8") as f:
        f.write(f"{datetime.now(timezone.utc).isoformat(timespec='seconds')}  {repo}/{ruta}  {n} bytes  {mensaje}\n")


class Manejador(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=RAIZ, **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        sys.stderr.write("  %s\n" % (fmt % args))

    def _json(self, codigo, obj):
        cuerpo = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def _bytes(self, codigo, datos, tipo="text/plain; charset=utf-8"):
        self.send_response(codigo)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def _token(self):
        t = self.headers.get("Authorization") or ""
        for p in ("Bearer ", "token "):
            t = t.replace(p, "")
        return t.strip()

    def _api(self):
        partes = unquote(urlparse(self.path).path).split("/")
        if len(partes) < 8 or partes[3] != "repos" or partes[6] != "contents":
            return None
        return partes[5], "/".join(partes[7:])

    def _sin_permiso(self, escribir):
        t = self._token()
        if not t:
            return self._json(401 if escribir else 404, {"message": "Requires authentication" if escribir else "Not Found"})
        if t == "malo":
            return self._json(401, {"message": "Bad credentials"})
        if t.startswith(TOKENS_REALES):
            return self._json(403, {"message": "En desarrollo valen los tokens «dev…», no uno real."})
        return self._json(403 if escribir else 404, {"message": "Resource not accessible by personal access token" if escribir else "Not Found"})

    def do_GET(self):
        p = unquote(urlparse(self.path).path)
        if p.startswith("/__dev/api/"):
            partes = p.split("/")
            if len(partes) == 6 and partes[3] == "repos":
                repo = partes[5]
                lee, escribe = permisos(self._token(), repo)
                if not lee:
                    return self._sin_permiso(False)
                return self._json(200, {"name": repo, "full_name": f"{partes[4]}/{repo}", "private": True,
                                        "permissions": {"pull": True, "push": escribe}})
            dest = self._api()
            if not dest:
                return self._json(404, {"message": "Not Found"})
            repo, ruta = dest
            if not permisos(self._token(), repo)[0]:
                return self._sin_permiso(False)
            try:
                f = ruta_datos(repo, ruta)
            except ValueError:
                return self._json(400, {"message": "ruta no válida"})
            if os.path.isdir(f):
                lista = []
                for nombre in sorted(os.listdir(f)):
                    c = os.path.join(f, nombre)
                    if nombre.startswith(".") or nombre.endswith(".tmp"):
                        continue
                    es_dir = os.path.isdir(c)
                    d = b"" if es_dir else open(c, "rb").read()
                    lista.append({"name": nombre, "path": ruta.rstrip("/") + "/" + nombre, "sha": "" if es_dir else sha_git(d),
                                  "size": len(d), "type": "dir" if es_dir else "file"})
                return self._json(200, lista)
            if not os.path.isfile(f):
                return self._json(404, {"message": "Not Found"})
            datos = open(f, "rb").read()
            if "application/vnd.github.raw" in (self.headers.get("Accept") or ""):
                return self._bytes(200, datos, "application/octet-stream")
            grande = len(datos) > LIMITE_API
            return self._json(200, {"name": os.path.basename(f), "path": ruta, "sha": sha_git(datos),
                                    "size": len(datos), "encoding": "none" if grande else "base64",
                                    "content": "" if grande else base64.b64encode(datos).decode()})
        if p == "/__dev/cartero":
            return self._cartero_get()
        if p in PERMITIDOS or p.startswith(PREFIJOS):
            if ".." in p.split("/") or "/tools/" in p:
                return self._bytes(404, b"404: Not Found")
            return super().do_GET()
        return self._bytes(404, b"404: Not Found")

    def do_HEAD(self):
        return self.do_GET()

    # ── El cartero (lo que en producción hace Google Apps Script) ──
    def _cartero_get(self):
        f = os.path.join(DATOS, "datos-buzon-dev", "clave-publica.json")
        if not os.path.isfile(f):
            return self._json(200, {"ok": False, "error": "No hay clave del buzón: entra antes en la intranet con la Administración."})
        c = json.load(open(f, encoding="utf-8"))
        return self._json(200, {"ok": True, "kid": c.get("kid"), "publica": c.get("publica")})

    def _cartero_post(self):
        largo = int(self.headers.get("Content-Length") or 0)
        if not largo or largo > MAX_SOBRE:
            return self._json(200, {"ok": False, "error": "Envío vacío o demasiado grande."})
        try:
            cuerpo = json.loads(self.rfile.read(largo))
        except json.JSONDecodeError:
            return self._json(200, {"ok": False, "error": "El envío no tiene la forma esperada."})
        if cuerpo.get("web"):
            return self._json(200, {"ok": True})
        s = cuerpo.get("sobre") or {}
        bien = s.get("tipo") == "abies-sobre" and s.get("v") == 1 and all(isinstance(s.get(k), str) for k in ("kid", "ct", "iv", "sal")) and isinstance(s.get("epk"), dict)
        if not bien:
            return self._json(200, {"ok": False, "error": "El envío no tiene la forma esperada."})
        clave = os.path.join(DATOS, "datos-buzon-dev", "clave-publica.json")
        if not os.path.isfile(clave) or json.load(open(clave, encoding="utf-8")).get("kid") != s["kid"]:
            return self._json(200, {"ok": False, "error": "La clave ha cambiado: recarga la página y vuelve a enviarlo."})
        ident = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S") + "-" + hashlib.sha1(os.urandom(8)).hexdigest()[:8]
        limpio = {"v": 1, "tipo": "abies-sobre", "kid": s["kid"], "epk": {k: s["epk"].get(k) for k in ("kty", "crv", "x", "y")}, "sal": s["sal"], "iv": s["iv"], "ct": s["ct"]}
        destino = os.path.join(DATOS, "datos-buzon-dev", "socios", ident + ".enc")
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        datos = json.dumps(limpio).encode("utf-8")
        with open(destino, "wb") as out:
            out.write(datos)
        apuntar("datos-buzon-dev", "socios/" + ident + ".enc", "Cartero: solicitud de socio " + ident, len(datos))
        sys.stderr.write("  [cartero] CORREO: «ABIES · Nueva solicitud de socio» (sin datos personales)\n")
        return self._json(200, {"ok": True, "id": ident})

    def _cuerpo(self):
        largo = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(largo) or b"{}")

    def do_POST(self):
        if unquote(urlparse(self.path).path) == "/__dev/cartero":
            return self._cartero_post()
        return self._json(404, {"message": "Not Found"})

    def do_PUT(self):
        dest = self._api() if unquote(urlparse(self.path).path).startswith("/__dev/api/") else None
        if not dest:
            return self._json(404, {"message": "Not Found"})
        repo, ruta = dest
        if not permisos(self._token(), repo)[1]:
            return self._sin_permiso(True)
        try:
            f = ruta_datos(repo, ruta)
            cuerpo = self._cuerpo()
            nuevo = base64.b64decode(cuerpo.get("content", ""))
        except (ValueError, json.JSONDecodeError):
            return self._json(400, {"message": "petición no válida"})
        existe = os.path.isfile(f)
        if existe:
            actual = sha_git(open(f, "rb").read())
            if not cuerpo.get("sha"):
                return self._json(422, {"message": "\"sha\" wasn't supplied."})
            if cuerpo["sha"] != actual:
                return self._json(409, {"message": f"{ruta} does not match {cuerpo['sha']}"})
        os.makedirs(os.path.dirname(f), exist_ok=True)
        tmp = f + ".tmp"
        with open(tmp, "wb") as out:
            out.write(nuevo)
        os.replace(tmp, f)
        apuntar(repo, ruta, cuerpo.get("message", ""), len(nuevo))
        return self._json(200 if existe else 201, {
            "content": {"name": os.path.basename(f), "path": ruta, "sha": sha_git(nuevo)},
            "commit": {"message": cuerpo.get("message", "")},
        })

    def do_DELETE(self):
        dest = self._api() if unquote(urlparse(self.path).path).startswith("/__dev/api/") else None
        if not dest:
            return self._json(404, {"message": "Not Found"})
        repo, ruta = dest
        if not permisos(self._token(), repo)[1]:
            return self._sin_permiso(True)
        try:
            f = ruta_datos(repo, ruta)
            cuerpo = self._cuerpo()
        except (ValueError, json.JSONDecodeError):
            return self._json(400, {"message": "petición no válida"})
        if not os.path.isfile(f):
            return self._json(404, {"message": "Not Found"})
        if cuerpo.get("sha") != sha_git(open(f, "rb").read()):
            return self._json(409, {"message": f"{ruta} does not match {cuerpo.get('sha')}"})
        os.remove(f)
        apuntar(repo, ruta, cuerpo.get("message", ""), 0)
        return self._json(200, {"content": None, "commit": {"message": cuerpo.get("message", "")}})


def main():
    ap = argparse.ArgumentParser(description="Servidor de desarrollo de la intranet de ABIES")
    ap.add_argument("--red", action="store_true", help="escuchar también en la wifi (para el móvil)")
    ap.add_argument("--puerto", type=int, default=PUERTO)
    ap.add_argument("--reiniciar", action="store_true", help="borrar dev-data/ y empezar de cero")
    ap.add_argument("--datos", help="otra carpeta en vez de dev-data/")
    args = ap.parse_args()

    global DATOS
    if args.datos:
        DATOS = os.path.abspath(args.datos)
    if args.reiniciar and os.path.isdir(DATOS):
        shutil.rmtree(DATOS)
    os.makedirs(DATOS, exist_ok=True)
    crear_repositorios()

    host = "0.0.0.0" if args.red else "127.0.0.1"
    srv = ThreadingHTTPServer((host, args.puerto), Manejador)
    print(f"Intranet ABIES · DESARROLLO en http://localhost:{args.puerto}" + ("  (también en la wifi)" if args.red else ""))
    print(f"  datos: {DATOS}")
    print("  tokens: «dev» (todo), «dev-lectura» (solo leer), «dev-<repo>» (solo ese), «malo»")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
