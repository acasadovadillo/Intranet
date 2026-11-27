const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/js/datos/llaves.js");
const A = require("../src/js/datos/administracion.js");

const RAPIDO = { iter: 1000 };
const TOKENS = { lectura: "t-lectura", comun: "t-comun", socios: "t-socios", buzon: "t-buzon", llaves: "t-llaves" };

async function intranet() {
  return A.crearIntranet({ usuario: "Alberto", nombre: "Alberto", email: "a@abies.es", contrasena: "admin", papeles: [{ papel: "Presidencia" }], tokens: TOKENS }, RAPIDO);
}
/** Lo que abre alguien con su enlace de alta. */
async function entra(estado, alta) {
  const p = await L.abrirPersona(alta.llavero, A.secretoAlta(alta.codigo, alta.pin));
  return A.abrir(estado.accesos, alta.usuario, p.privada);
}

test("crear la intranet: la Administración lo abre todo y tiene todos los tokens", async () => {
  const r = await intranet();
  assert.match(r.recuperacion, /^[0-9A-Z-]{39}$/);
  const yo = await L.abrirPersona(r.llavero, "admin");
  const abierto = await A.abrir(r.estado.accesos, "alberto", yo.privada);
  assert.deepEqual(Object.keys(abierto.llaves).sort(), ["comun", "socios"]);
  assert.deepEqual(Object.keys(abierto.tokens).sort(), Object.keys(TOKENS).sort());
  assert.equal(abierto.directorio.personas.alberto.nombre, "Alberto");
  assert.ok(!JSON.stringify(r.estado.accesos).includes("a@abies.es"), "el directorio va cifrado");
  assert.ok(!JSON.stringify(r.estado.accesos).includes("t-socios"), "los tokens van cifrados");
});

test("alta de alguien de Tesorería: lee y escribe socios, y recoge el buzón", async () => {
  const r = await intranet();
  const alta = await A.alta(r.estado, { usuario: "luis", nombre: "Luis", papeles: [{ papel: "Tesorería" }] }, RAPIDO);
  assert.match(alta.pin, /^\d{6}$/);
  assert.ok(alta.llavero.provisional);
  const suyo = await entra(alta.estado, alta);
  assert.deepEqual(Object.keys(suyo.llaves).sort(), ["comun", "socios"]);
  assert.deepEqual(Object.keys(suyo.tokens).sort(), ["buzon", "comun", "lectura", "socios"]);
  assert.equal(alta.estado.accesos.personas.luis.pendiente, true);
  const otroPin = alta.pin === "000000" ? "111111" : "000000";
  await assert.rejects(() => L.abrirPersona(alta.llavero, A.secretoAlta(alta.codigo, otroPin)), "con otro PIN no se abre");
});

test("alguien sin papel solo tiene lo común", async () => {
  const r = await intranet();
  const alta = await A.alta(r.estado, { usuario: "nadie", nombre: "Nadie", papeles: [] }, RAPIDO);
  const suyo = await entra(alta.estado, alta);
  assert.deepEqual(Object.keys(suyo.llaves), ["comun"]);
  assert.deepEqual(Object.keys(suyo.tokens).sort(), ["comun", "lectura"]);
});

test("no se repite un usuario y hace falta nombre", async () => {
  const r = await intranet();
  await assert.rejects(() => A.alta(r.estado, { usuario: "alberto", nombre: "Otro" }, RAPIDO), (e) => e.codigo === "USUARIO");
  await assert.rejects(() => A.alta(r.estado, { usuario: "x y", nombre: "" }, RAPIDO));
});

test("cambiar papeles: si pierde socios, la llave de socios rota y la nueva no la abre", async () => {
  const r = await intranet();
  const alta = await A.alta(r.estado, { usuario: "sara", nombre: "Sara", papeles: [{ papel: "Secretaría" }] }, RAPIDO);
  const antes = await entra(alta.estado, alta);
  assert.ok(antes.llaves.socios && antes.tokens.socios);
  const e2 = await A.cambiar(alta.estado, "sara", { papeles: [] });
  assert.ok(e2.rotadas.includes("socios"));
  const despues = await entra(e2, alta);
  assert.equal(despues.llaves.socios, undefined, "ya no tiene la llave de socios");
  assert.equal(despues.tokens.socios, undefined, "ni el token");
  assert.equal(e2.accesos.tokens.socios.rotar, true, "hay que cambiar el token de socios en GitHub");
  const yo = await L.abrirPersona(r.llavero, "admin");
  const admin = await A.abrir(e2.accesos, "alberto", yo.privada);
  const viejo = await L.cifrarTrozo("socios", { x: 1 }, antes.llaves.socios.actual);
  assert.deepEqual(await L.descifrarTrozo(viejo, admin.llaves.socios), { x: 1 }, "la Administración sigue abriendo lo de antes");
});

test("baja: deja de abrir lo nuevo y su ficha queda en el directorio", async () => {
  const r = await intranet();
  const alta = await A.alta(r.estado, { usuario: "luis", nombre: "Luis", papeles: [{ papel: "Tesorería" }] }, RAPIDO);
  const e2 = await A.baja(alta.estado, "luis");
  assert.ok(e2.rotadas.includes("socios") && e2.rotadas.includes("comun"));
  const despues = await entra(e2, alta);
  assert.deepEqual(despues.llaves, {});
  assert.deepEqual(despues.tokens, {});
  const yo = await L.abrirPersona(r.llavero, "admin");
  const admin = await A.abrir(e2.accesos, "alberto", yo.privada);
  assert.ok(admin.directorio.personas.luis.baja);
  assert.equal(A.personas(Object.assign({}, e2, { directorio: admin.directorio })).filter((p) => p.activo).length, 1);
});

test("siempre queda alguien en la Administración", async () => {
  const r = await intranet();
  await assert.rejects(() => A.baja(r.estado, "alberto"), (e) => e.codigo === "ADMIN");
  await assert.rejects(() => A.cambiar(r.estado, "alberto", { admin: false }), (e) => e.codigo === "ADMIN");
});

test("un enlace nuevo: par nuevo con las mismas llaves; el enlace de antes ya no sirve", async () => {
  const r = await intranet();
  const alta = await A.alta(r.estado, { usuario: "eva", nombre: "Eva", papeles: [{ papel: "Secretaría" }] }, RAPIDO);
  const otra = await A.reiniciar(alta.estado, "eva", RAPIDO);
  assert.ok((await entra(otra.estado, otra)).llaves.socios);
  assert.deepEqual((await entra(otra.estado, alta)).llaves, {}, "la privada de antes ya no abre nada");
});

test("con la clave de recuperación se abre todo", async () => {
  const r = await intranet();
  const priv = await L.abrirRecuperacion(r.estado.accesos, r.recuperacion);
  const rec = await A.abrir(r.estado.accesos, L.RECUPERACION, priv);
  assert.equal(Object.keys(rec.llaves).length, 2);
  assert.equal(rec.tokens.llaves, "t-llaves");
});

test("cambiar un token: llega a quien le toca", async () => {
  const r = await intranet();
  const alta = await A.alta(r.estado, { usuario: "sara", nombre: "Sara", papeles: [{ papel: "Secretaría" }] }, RAPIDO);
  const e2 = await A.cambiarToken(alta.estado, "socios", "t-socios-2");
  assert.equal((await entra(e2, alta)).tokens.socios, "t-socios-2");
  assert.equal(A.revisarTokens(e2).find((t) => t.repo === "socios").rotar, false);
});

test("el buzón de socios se crea con la intranet y se rehace si la llave de socios rota", async () => {
  const r = await intranet();
  const b1 = r.estado.accesos.buzones.socios;
  assert.ok(b1 && b1.kid && b1.publica);
  const alta = await A.alta(r.estado, { usuario: "sara", nombre: "Sara", papeles: [{ papel: "Secretaría" }] }, RAPIDO);
  assert.equal(alta.estado.accesos.buzones.socios.kid, b1.kid, "sin rotar, el mismo");
  assert.ok((await entra(alta.estado, alta)).tokens.buzon, "quien escribe en socios recoge el buzón");
  const e2 = await A.baja(alta.estado, "sara");
  assert.notEqual(e2.accesos.buzones.socios.kid, b1.kid, "rotó socios: buzón nuevo");
  const voc = await A.alta(e2, { usuario: "nora", nombre: "Nora", papeles: [{ papel: "Vocalía" }] }, RAPIDO);
  const suyo = await entra(voc.estado, voc);
  assert.ok(suyo.llaves.socios, "Vocalía ve los socios");
  assert.equal(suyo.tokens.buzon, undefined, "pero no recoge el buzón");
});
