const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../src/js/logica/permisos.js");

test("sin papeles solo se lee y escribe lo común", () => {
  assert.deepEqual(P.de({ papeles: [] }), { lee: ["comun"], escribe: ["comun"], edita: [] });
});

test("Secretaría lleva los socios; Tesorería, las cuotas", () => {
  const sec = P.de({ papeles: [{ papel: "Secretaría" }] });
  assert.deepEqual(sec.lee, ["comun", "socios"]);
  assert.deepEqual(sec.escribe, ["comun", "socios"]);
  assert.ok(sec.edita.includes("socios") && !sec.edita.includes("cuotas"));
  const tes = P.de({ papeles: [{ papel: "Tesorería" }] });
  assert.ok(tes.escribe.includes("socios"));
  assert.deepEqual(tes.edita, ["cuotas"], "Tesorería cobra cuotas pero no edita fichas");
});

test("Presidencia y Vocalía ven los socios, pero no los modifican", () => {
  const pre = P.de({ papeles: [{ papel: "Presidencia" }] });
  assert.ok(pre.lee.includes("socios"));
  assert.ok(!pre.escribe.includes("socios"));
  assert.deepEqual(pre.edita, ["asociacion"]);
  const voc = P.de({ papeles: [{ papel: "Vocalía" }] });
  assert.ok(voc.lee.includes("socios"));
  assert.deepEqual(voc.edita, []);
});

test("los papeles se suman: Secretaría y Tesorería a la vez dan los dos vistos buenos", () => {
  const p = P.de({ papeles: [{ papel: "Secretaría" }, { papel: "Tesorería" }] });
  assert.ok(p.edita.includes("socios") && p.edita.includes("cuotas"));
});

test("la Administración lee todo, pero edita solo lo de sus papeles", () => {
  const p = P.de({ admin: true, papeles: [] });
  assert.deepEqual(p.lee, P.TODOS);
  assert.deepEqual(p.edita, []);
});

test("puede editar: su sección y si escribe en su compartimento", () => {
  const d = P.de({ papeles: [{ papel: "Secretaría" }] });
  const u = { rol: "cargo", permisos: d.edita, escribe: d.escribe };
  assert.equal(P.puedeEditar(u, "socios"), true);
  assert.equal(P.puedeEditar(u, "cuotas"), false);
  assert.equal(P.puedeEditar(u, "ajustes"), true, "lo que no es una sección de datos");
  const admin = { rol: "admin", permisos: ["asociacion"], escribe: ["comun"] };
  assert.equal(P.puedeEditar(admin, "socios"), false, "administrar no da para editar socios");
  assert.equal(P.puedeEditar(null, "socios"), false);
});

test("los papeles en texto", () => {
  assert.equal(P.textoPapeles({ papeles: [{ papel: "Secretaría" }, { papel: "Tesorería" }] }), "Secretaría, Tesorería");
  assert.equal(P.textoPapeles({ papeles: [], admin: true }), "Administración");
});
