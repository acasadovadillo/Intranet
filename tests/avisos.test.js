const test = require("node:test");
const assert = require("node:assert/strict");
const Av = require("../src/js/logica/avisos.js");

const PERSONAS = [
  { usuario: "ana", papeles: [{ papel: "Secretaría" }], activo: true },
  { usuario: "luis", papeles: [{ papel: "Tesorería" }], activo: true },
  { usuario: "eva", papeles: [{ papel: "Vicetesorería" }], activo: true },
  { usuario: "olga", papeles: [{ papel: "Tesorería" }], activo: false },
  { usuario: "alberto", papeles: [{ papel: "Presidencia" }], admin: true, activo: true },
];

test("destinatarios por papel y por usuario, sin repetir ni contar bajas", () => {
  assert.deepEqual(Av.destinatarios(PERSONAS, { papeles: ["Tesorería", "Vicetesorería"] }), ["luis", "eva"]);
  assert.deepEqual(Av.destinatarios(PERSONAS, { papeles: ["Secretaría"], usuarios: ["ana", "alberto"] }), ["ana", "alberto"]);
  assert.deepEqual(Av.destinatarios(PERSONAS, { papeles: ["Administración"] }), ["alberto"]);
});

test("un aviso va para alguien y lleva texto", () => {
  assert.throws(() => Av.nuevo({ para: [], texto: "hola" }));
  assert.throws(() => Av.nuevo({ para: ["ana"], texto: "  " }));
  const a = Av.nuevo({ para: ["ana", "ana", "luis"], texto: "Nueva solicitud", enlace: "#/socios", de: "Alberto" }, "2026-11-27T10:00:00Z");
  assert.deepEqual(a.para, ["ana", "luis"]);
  assert.equal(a.enlace, "#/socios");
  assert.equal(Av.nuevo({ para: ["ana"], texto: "x", enlace: "https://otro.sitio" }).enlace, "", "solo enlaces de dentro");
});

test("cada uno lee los suyos y los marca por su cuenta", () => {
  const avisos = [
    Object.assign(Av.nuevo({ para: ["ana", "luis"], texto: "uno" }, "2026-11-01T00:00:00Z"), { id: "1" }),
    Object.assign(Av.nuevo({ para: ["luis"], texto: "dos" }, "2026-11-02T00:00:00Z"), { id: "2" }),
  ];
  assert.deepEqual(Av.paraMi(avisos, "luis").map((a) => a.id), ["2", "1"]);
  assert.deepEqual(Av.paraMi(avisos, "ana").map((a) => a.id), ["1"]);
  avisos[0] = Av.marcarLeido(avisos[0], "ana", "2026-11-03T00:00:00Z");
  assert.equal(Av.noLeidos(avisos, "ana").length, 0);
  assert.equal(Av.noLeidos(avisos, "luis").length, 2, "que ana lo lea no lo marca para luis");
});
