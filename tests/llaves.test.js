const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../src/js/datos/llaves.js");

const RAPIDO = { iter: 1000 };   // en las pruebas, sin las 600.000 iteraciones

test("el llavero se abre con su contraseña y con ninguna otra", async () => {
  const r = await L.crearPersona("laura", "una contraseña larga", RAPIDO);
  assert.ok(L.esLlavero(r.llavero));
  const texto = JSON.stringify(r.llavero);
  assert.ok(!texto.includes("una contraseña larga"));
  assert.ok(!/"d":/.test(texto), "la privada no va en claro");
  const a = await L.abrirPersona(r.llavero, "una contraseña larga");
  assert.ok(L.igual(a.maestra, r.maestra));
  assert.equal(a.kid, r.llavero.par.kid);
  await assert.rejects(() => L.abrirPersona(r.llavero, "otra"), (e) => e.codigo === "CONTRASENA");
});

test("cambiar la contraseña: la vieja deja de abrir y la provisional desaparece", async () => {
  const r = await L.crearPersona("laura", "provisional", Object.assign({ provisional: true }, RAPIDO));
  assert.ok(r.llavero.provisional);
  const nuevo = await L.cambiarSecreto(r.llavero, r.maestra, "la mía", RAPIDO);
  assert.equal(nuevo.provisional, null);
  await assert.rejects(() => L.abrirPersona(nuevo, "provisional"));
  const a = await L.abrirPersona(nuevo, "la mía");
  assert.equal(a.kid, r.llavero.par.kid, "el par no cambia");
});

test("una llave envuelta solo la abre su destinatario", async () => {
  const ana = await L.crearPersona("ana", "a", RAPIDO);
  const luis = await L.crearPersona("luis", "l", RAPIDO);
  let acc = L.accesosVacios();
  acc.personas.ana = { kid: ana.llavero.par.kid, publica: ana.llavero.par.publica, activo: true };
  acc.personas.luis = { kid: luis.llavero.par.kid, publica: luis.llavero.par.publica, activo: true };
  const r = await L.nuevaLlave(acc, "socios", ["ana"]);
  acc = r.accesos;
  const deAna = await L.abrirLlave(acc, "socios", "ana", ana.privada);
  assert.ok(L.igual(deAna.actual.bytes, r.llave));
  assert.equal(await L.abrirLlave(acc, "socios", "luis", luis.privada), null);
  // Con la privada de otro, aunque se haga pasar por ana, no se abre
  assert.equal(await L.abrirLlave(acc, "socios", "ana", luis.privada), null);
  acc = await L.entregarLlave(acc, "socios", deAna.actual, ["luis"]);
  const deLuis = await L.abrirLlave(acc, "socios", "luis", luis.privada);
  assert.ok(L.igual(deLuis.actual.bytes, r.llave));
});

test("al rotar, quien sigue abre lo de antes y lo de después; quien se va, nada de después", async () => {
  const ana = await L.crearPersona("ana", "a", RAPIDO);
  const luis = await L.crearPersona("luis", "l", RAPIDO);
  let acc = L.accesosVacios();
  acc.personas.ana = { kid: ana.llavero.par.kid, publica: ana.llavero.par.publica, activo: true };
  acc.personas.luis = { kid: luis.llavero.par.kid, publica: luis.llavero.par.publica, activo: true };
  const r1 = await L.nuevaLlave(acc, "socios", ["ana", "luis"]);
  acc = r1.accesos;
  const v1 = await L.abrirLlave(acc, "socios", "ana", ana.privada);
  const antes = await L.cifrarTrozo("socios", { socios: ["viejo"] }, v1.actual);
  const r2 = await L.nuevaLlave(acc, "socios", ["ana"], v1.todas);
  acc = r2.accesos;
  const v2 = await L.abrirLlave(acc, "socios", "ana", ana.privada);
  const despues = await L.cifrarTrozo("socios", { socios: ["nuevo"] }, v2.actual);
  assert.deepEqual((await L.descifrarTrozo(antes, v2)).socios, ["viejo"], "ana abre lo de antes");
  assert.deepEqual((await L.descifrarTrozo(despues, v2)).socios, ["nuevo"]);
  assert.equal(await L.abrirLlave(acc, "socios", "luis", luis.privada), null, "luis ya no tiene la llave");
  await assert.rejects(() => L.descifrarTrozo(despues, v1), (e) => e.codigo === "CONTRASENA", "con la llave vieja no se abre lo nuevo");
});

test("los tokens van envueltos para cada uno", async () => {
  const ana = await L.crearPersona("ana", "a", RAPIDO);
  const luis = await L.crearPersona("luis", "l", RAPIDO);
  let acc = L.accesosVacios();
  acc.personas.ana = { kid: ana.llavero.par.kid, publica: ana.llavero.par.publica, activo: true };
  acc.personas.luis = { kid: luis.llavero.par.kid, publica: luis.llavero.par.publica, activo: true };
  acc = await L.ponerToken(acc, "socios", "github_pat_secreto", ["ana"]);
  assert.ok(!JSON.stringify(acc).includes("github_pat_secreto"));
  assert.deepEqual(await L.abrirTokens(acc, "ana", ana.privada), { socios: "github_pat_secreto" });
  assert.deepEqual(await L.abrirTokens(acc, "luis", luis.privada), {});
  acc = await L.repartirToken(acc, "socios", "github_pat_secreto", ["luis"]);
  assert.deepEqual(await L.abrirTokens(acc, "luis", luis.privada), { socios: "github_pat_secreto" });
  assert.equal(acc.tokens.socios.rotar, true, "a ana se le quitó: hay que cambiarlo en GitHub");
});

test("la clave de recuperación abre su par", async () => {
  const codigo = L.nuevaRecuperacion();
  assert.match(codigo, /^[0-9A-Z]{4}(-[0-9A-Z]{4}){7}$/);
  const acc = L.accesosVacios();
  acc.recuperacion = await L.parRecuperacion(codigo, RAPIDO);
  const p = await L.abrirRecuperacion(acc, codigo.toLowerCase().replace(/-/g, " "));
  assert.equal(p.kid, acc.recuperacion.kid);
  await assert.rejects(() => L.abrirRecuperacion(acc, L.nuevaRecuperacion()));
});

test("los adjuntos se cifran con la llave de su compartimento", async () => {
  const llave = { id: "v1", bytes: L.aleatorio(32) };
  const b = await L.cifrarBytes(new Uint8Array([1, 2, 3]), llave);
  assert.equal(b.llave, "v1");
  assert.deepEqual([...(await L.descifrarBytes(b, { actual: llave, todas: [llave] }))], [1, 2, 3]);
});

test("el buzón: un sobre cerrado con la pública solo lo abre quien tiene la llave de socios", async () => {
  const socios = { id: "s1", bytes: L.aleatorio(32) };
  const buzon = await L.crearBuzon(socios);
  assert.ok(!JSON.stringify(buzon).includes('"d"'), "la privada no va en claro");
  const sobre = await L.cerrarSobre({ nombre: "Ana", dni: "12345678Z" }, { kid: buzon.kid, publica: buzon.publica });
  assert.ok(!JSON.stringify(sobre).includes("Ana"));
  const privadas = await L.abrirBuzon(buzon, { actual: socios, todas: [socios] });
  assert.deepEqual(await L.abrirSobre(sobre, privadas), { nombre: "Ana", dni: "12345678Z" });
  const otra = { id: "x", bytes: L.aleatorio(32) };
  await assert.rejects(() => L.abrirBuzon(buzon, { actual: otra, todas: [otra] }), "sin la llave de socios no se abre");
});

test("al rehacer el buzón, los sobres de antes se siguen abriendo", async () => {
  const v1 = { id: "s1", bytes: L.aleatorio(32) }, v2 = { id: "s2", bytes: L.aleatorio(32) };
  const b1 = await L.crearBuzon(v1);
  const viejo = await L.cerrarSobre({ n: 1 }, b1);
  const b2 = await L.rehacerBuzon(b1, { actual: v1, todas: [v1] }, v2);
  assert.notEqual(b2.kid, b1.kid, "par nuevo");
  const nuevo = await L.cerrarSobre({ n: 2 }, b2);
  const privadas = await L.abrirBuzon(b2, { actual: v2, todas: [v2, v1] });
  assert.deepEqual(await L.abrirSobre(viejo, privadas), { n: 1 });
  assert.deepEqual(await L.abrirSobre(nuevo, privadas), { n: 2 });
  await assert.rejects(() => L.abrirBuzon(b2, { actual: v1, todas: [v1] }), "con la llave vieja no se abre el buzón nuevo");
});
