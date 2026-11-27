const test = require("node:test");
const assert = require("node:assert/strict");
const P = require("../src/js/logica/permisos.js");

test("sin papeles solo se lee y escribe lo común", () => {
  assert.deepEqual(P.de({ papeles: [] }), { lee: ["comun"], escribe: ["comun"], edita: [] });
});

test("cada papel lee lo que necesita", () => {
  const tes = P.de({ papeles: [{ papel: "Tesorería" }] });
  assert.ok(tes.lee.includes("tesoreria") && tes.lee.includes("socios"));
  assert.ok(tes.edita.includes("cuotas") && !tes.edita.includes("socios"), "Tesorería cobra cuotas pero no edita fichas");
  const sec = P.de({ papeles: [{ papel: "Secretaría" }] });
  assert.ok(!sec.lee.includes("tesoreria"), "Secretaría no lee la tesorería");
  assert.ok(sec.edita.includes("socios"));
  const coord = P.de({ papeles: [{ papel: "Coordinación", departamento: "Materiales" }] });
  assert.deepEqual(coord.lee, ["comun", "actividades"]);
  assert.deepEqual(coord.edita, ["actividades"]);
});

test("los papeles se suman", () => {
  const p = P.de({ papeles: [{ papel: "Tesorería" }, { papel: "Coordinación", departamento: "Actividades y eventos" }] });
  assert.ok(p.edita.includes("actividades") && p.edita.includes("tesoreria"));
  assert.ok(p.escribe.includes("actividades"));
});

test("la Administración lee todo, pero edita solo lo de sus papeles", () => {
  const p = P.de({ admin: true, papeles: [{ papel: "Vocalía" }] });
  assert.deepEqual(p.lee, P.TODOS);
  assert.deepEqual(p.edita, ["actividades"]);
  assert.ok(!p.escribe.includes("tesoreria"));
});

test("puede editar: su sección y si escribe en su compartimento", () => {
  const d = P.de({ papeles: [{ papel: "Secretaría" }] });
  const u = { rol: "cargo", permisos: d.edita, escribe: d.escribe };
  assert.equal(P.puedeEditar(u, "socios"), true);
  assert.equal(P.puedeEditar(u, "cuotas"), false);
  assert.equal(P.puedeEditar(u, "tesoreria"), false);
  assert.equal(P.puedeEditar(u, "ajustes"), true, "lo que no es una sección de datos");
  const admin = { rol: "admin", permisos: ["actividades"], escribe: ["comun", "actividades"] };
  assert.equal(P.puedeEditar(admin, "socios"), false, "administrar no da para editar socios");
  assert.equal(P.puedeEditar(null, "socios"), false);
});

test("los papeles en texto", () => {
  assert.equal(P.textoPapeles({ papeles: [{ papel: "Coordinación", departamento: "Materiales" }, { papel: "Vocalía" }] }), "Coordinación · Materiales, Vocalía");
  assert.equal(P.textoPapeles({ papeles: [], admin: true }), "Administración");
});
