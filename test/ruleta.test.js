// Pruebas del tiro: que caiga donde marca la flecha y que la puntería sirva, pero no lo sea todo.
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
test('sin apuntar salen todos los gajos por igual', () => {
  const cuenta = new Array(24).fill(0); const r = crear(37);
  for (let k = 0; k < 48000; k++) cuenta[r.calcular({ fuerza: Math.random(), jugador: 1, error: 11 }).indice]++;
  assert.ok(Math.min(...cuenta) > 1700 && Math.max(...cuenta) < 2300, cuenta.join());
});
test('apuntar ayuda mucho, pero no asegura el gajo', () => {
  // Reflejos de unos 45 milésimas al soltar.
  const probar = (total, error, periodo) => {
    let dentro = 0; const n = 20000; const ancho = 360 / total;
    for (let k = 0; k < n; k++) {
      const r = crear(Math.random() * 360); const meta = k % total; const jugador = k % 3;
      const ideal = ((((FLECHAS[jugador] - meta * ancho - r.angulo) % 360) + 360) % 360) / 360;
      const pulso = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()) * 45;
      if (r.calcular({ fuerza: onda(Math.abs(ideal * periodo + pulso), periodo), jugador, total, error }).indice === meta) dentro++;
    }
    return dentro / n;
  };
  const normal = probar(24, 11, 3400); const final = probar(13, 20, 2400);
  console.log(`acierto apuntando: ${(normal * 100).toFixed(0)} % en la ruleta y ${(final * 100).toFixed(0)} % en la final`);
  assert.ok(normal > 0.35 && normal < 0.6); assert.ok(final > 0.35 && final < 0.6);
});
test('la fuerza sube y baja en vaivén', () => { assert.equal(onda(0, 100), 0); assert.equal(onda(100, 100), 1); assert.equal(onda(150, 100), 0.5); assert.equal(onda(200, 100), 0); });
