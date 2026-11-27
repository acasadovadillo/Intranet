const test = require("node:test");
const assert = require("node:assert/strict");
const Esquema = require("../src/js/datos/esquema.js");
const C = require("../src/js/datos/compartimentos.js");
const Mezcla = require("../src/js/datos/mezcla.js");

function docDePrueba() {
  const d = Esquema.documentoVacio(new Date("2026-11-01T10:00:00Z"));
  d.asociacion.nombre = "ABIES";
  d.socios.push({ id: "s1", numero: 1, nombre: "Ana", modificado: "2026-11-02" });
  d.cuotas.push({ id: "c1", socioId: "s1", modificado: "2026-11-02" });
  d.solicitudes.push({ id: "sol1", nombre: "Luis", estado: "pendiente" });
  d.movimientos.push({ id: "m1", importe: 1000 });
  d.actividades.push({ id: "a1", titulo: "Setas" });
  d.actas.push({ id: "ac1", titulo: "Junta" });
  d.avisos.push({ id: "av1", texto: "Hola" });
  d.documentos.push({ id: "d1", nombre: "foto", vinculos: [{ tipo: "actividad", id: "a1" }] });
  d.documentos.push({ id: "d2", nombre: "presupuesto", vinculos: [{ tipo: "proyecto", id: "p1" }] });
  d.documentos.push({ id: "d3", nombre: "estatutos", vinculos: [] });
  d.registro.push({ id: "r1", fecha: "2026-11-02T00:00:00Z", donde: "socios", registroId: "s1", resumen: "Ana" });
  d.registro.push({ id: "r2", fecha: "2026-11-03T00:00:00Z", donde: "documentos", registroId: "d1", resumen: "foto" });
  d.registro.push({ id: "r3", fecha: "2026-11-04T00:00:00Z", donde: "config", resumen: "Configuración" });
  d.borrados = { viejo: "2026-10-01" };
  d.meta.cambios = { "asociacion.nombre": "2026-11-01T11:00:00Z" };
  return d;
}

test("cada colección va a su compartimento, y nada más", () => {
  const t = C.partir(docDePrueba());
  assert.deepEqual(Object.keys(t).sort(), ["actividades", "comun", "gobierno", "socios", "tesoreria"]);
  assert.equal(t.socios.socios[0].nombre, "Ana");
  assert.equal(t.socios.solicitudes.length, 1);
  assert.equal(t.socios.asociacion, undefined, "socios no lleva la asociación");
  assert.equal(t.comun.asociacion.nombre, "ABIES");
  assert.equal(t.comun.socios, undefined, "común no lleva socios");
  assert.equal(t.comun.avisos.length, 1);
  assert.equal(t.tesoreria.movimientos.length, 1);
  assert.equal(t.actividades.actividades[0].titulo, "Setas");
  assert.equal(t.gobierno.actas.length, 1);
  assert.ok(!JSON.stringify(t.actividades).includes("Ana"), "en actividades no hay datos de socios");
});

test("los adjuntos van con lo que adjuntan y el registro con lo que cambió", () => {
  const t = C.partir(docDePrueba());
  assert.deepEqual(t.actividades.documentos.map((d) => d.id), ["d1"]);
  assert.deepEqual(t.tesoreria.documentos.map((d) => d.id), ["d2"]);
  assert.deepEqual(t.gobierno.documentos.map((d) => d.id), ["d3"]);
  assert.deepEqual(t.socios.registro.map((r) => r.id), ["r1"]);
  assert.deepEqual(t.actividades.registro.map((r) => r.id), ["r2"]);
  assert.deepEqual(t.comun.registro.map((r) => r.id), ["r3"]);
  assert.deepEqual(t.comun.meta.cambios, { "asociacion.nombre": "2026-11-01T11:00:00Z" });
  assert.deepEqual(t.socios.meta.cambios, {});
  assert.equal(t.gobierno.borrados.viejo, "2026-10-01", "las marcas de borrado van en todos");
});

test("juntar(partir(doc)) devuelve los mismos datos", () => {
  const d = Esquema.migrar(docDePrueba());
  const j = C.juntar(C.partir(d));
  Esquema.COLECCIONES.forEach((c) => {
    const orden = (l) => l.map((x) => x.id).sort();
    assert.deepEqual(orden(j[c]), orden(d[c]), c);
  });
  assert.equal(j.asociacion.nombre, "ABIES");
  assert.deepEqual(j.borrados, d.borrados);
  assert.equal(j.meta.cambios["asociacion.nombre"], "2026-11-01T11:00:00Z");
});

test("sin un compartimento, sus datos quedan vacíos y lo demás está", () => {
  const t = C.partir(docDePrueba());
  delete t.socios;
  delete t.tesoreria;
  const j = C.juntar(t);
  assert.equal(j.socios.length, 0);
  assert.equal(j.movimientos.length, 0);
  assert.equal(j.actividades.length, 1);
  assert.equal(j.asociacion.nombre, "ABIES");
});

test("el número de socio no se repite aunque el contador vaya por detrás", () => {
  const t = C.partir(docDePrueba());
  t.comun.config.siguienteNumeroSocio = 1;
  t.socios.socios.push({ id: "s2", numero: 7 });
  assert.equal(C.juntar(t).config.siguienteNumeroSocio, 8);
});

test("un trozo se mezcla con otro del mismo compartimento sin perder nada", () => {
  const a = C.partir(docDePrueba()).socios;
  const b = JSON.parse(JSON.stringify(a));
  a.socios.push({ id: "s2", numero: 2, nombre: "Eva", modificado: "2026-11-05" });
  b.socios[0] = Object.assign({}, b.socios[0], { nombre: "Ana María", modificado: "2026-11-06" });
  const m = C.partir(Mezcla.mezclar(a, b)).socios;
  assert.deepEqual(m.socios.map((s) => s.nombre).sort(), ["Ana María", "Eva"]);
});

test("cada sección pide su compartimento", () => {
  assert.equal(C.DE_MODULO.socios, "socios");
  assert.equal(C.DE_MODULO.cuotas, "socios");
  assert.equal(C.DE_MODULO.facturas, "tesoreria");
  assert.equal(C.DE_MODULO.actas, "gobierno");
  assert.equal(C.DE_MODULO.inicio, undefined);
});
