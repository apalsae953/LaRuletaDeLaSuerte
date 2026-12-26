// Pruebas del tiro: que caiga donde marca la flecha y que mande la suerte.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/ruleta.js');
const { Ruleta, onda } = globalThis.RDS;
const crear = (angulo = 0) => { const r = new Ruleta({ setAttribute() {}, style: {} }); r.angulo = angulo; return r; };
const FLECHAS = [210, 180, 150];
const lejos = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

test('el gajo calculado es el que queda bajo la flecha', () => {
  for (const total of [24, 13]) for (let k = 0; k < 6000; k++) {
    const r = crear(Math.random() * 360); const jugador = k % 3;
    const d = r.calcular({ fuerza: Math.random(), jugador, total, error: 12 });
    const parada = r.angulo + d.giro; const ancho = 360 / total;
    assert.ok(d.indice >= 0 && d.indice < total);
    assert.ok(lejos(d.indice * ancho + parada, FLECHAS[jugador]) < ancho / 2 - 0.6, 'fuera del gajo');
    if (total === 24) {
      const centro = lejos(d.indice * 15 + (d.sub - 1) * 5 + parada, FLECHAS[jugador]);
      assert.ok(centro <= 5, 'tercio equivocado');
    }
  }
});
test('todo tiro da al menos media vuelta y nunca cae al lado por flojo', () => {
  let corto = Infinity; let largo = 0;
  for (const total of [24, 13]) for (let k = 0; k < 60000; k++) {
    const { giro } = crear(Math.random() * 360).calcular({ fuerza: k % 2 ? 0 : Math.random(), jugador: k % 3, total, error: 45 });
    corto = Math.min(corto, giro); largo = Math.max(largo, giro);
  }
  console.log(`recorrido: de ${corto.toFixed(0)} a ${largo.toFixed(0)} grados`);
  assert.ok(corto >= 180, 'no llega a media vuelta: ' + corto);
});
test('sin apuntar salen todos los gajos por igual', () => {
  const cuenta = new Array(24).fill(0); const r = crear(37);
  for (let k = 0; k < 48000; k++) cuenta[r.calcular({ fuerza: Math.random(), jugador: 1, error: 11 }).indice]++;
  assert.ok(Math.min(...cuenta) > 1700 && Math.max(...cuenta) < 2300, cuenta.join());
});
test('ni con la fuerza perfecta se asegura el gajo', () => {
  const probar = (total, error) => {
    let dentro = 0; const n = 40000; const ancho = 360 / total;
    for (let k = 0; k < n; k++) {
      const r = crear(Math.random() * 360); const meta = k % total; const jugador = k % 3;
      const ideal = ((((FLECHAS[jugador] - meta * ancho - r.angulo - r.recorrido(0, error)) % 360) + 360) % 360) / 360;
      if (r.calcular({ fuerza: ideal, jugador, total, error }).indice === meta) dentro++;
    }
    return dentro / n;
  };
  const normal = probar(24, 45); const final = probar(13, 45);
  console.log(`acierto con la fuerza perfecta: ${(normal * 100).toFixed(0)} % en la ruleta y ${(final * 100).toFixed(0)} % en la final`);
  assert.ok(normal < 0.18, 'demasiada puntería'); assert.ok(final < 0.3, 'demasiada puntería en la final');
});
test('la fuerza sube y baja en vaivén', () => { assert.equal(onda(0, 100), 0); assert.equal(onda(100, 100), 1); assert.equal(onda(150, 100), 0.5); assert.equal(onda(200, 100), 0); });
