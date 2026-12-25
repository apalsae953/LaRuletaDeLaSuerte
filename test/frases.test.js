// Pruebas del panel, el banco local, el generador y la garantía de no repetir.
const test = require('node:test');
const assert = require('node:assert');
for (const f of ['panel', 'frases-base', 'generador', 'frases']) require('../js/' + f + '.js');
const RDS = globalThis.RDS;
const B = RDS.base_;

test('todas las frases del banco caben en el panel', () => {
  const todas = [
    ...Object.values(B.tematicos).flat().map((x) => x[1]), ...B.refranes, ...B.expresiones, ...B.peliculas,
    ...B.canciones.map((x) => x[1]), ...B.celebres.map((x) => x[1]), ...B.enigmas.flatMap((e) => e.pistas),
    ...Object.values(B.palabras).flatMap((x) => x.split(',')), ...B.preguntas.map((x) => x[0]), ...B.verdaderoFalso.map((x) => x[0]),
    ...B.capitales.map((x) => `¿Cuál es la capital de ${x[0]}?`), ...B.obras.map((x) => `¿Quién es el autor de ${x[0]}?`),
  ];
  assert.deepEqual(todas.filter((t) => !RDS.componer(t)), []);
  console.log('frases locales:', todas.length, 'combinaciones generadas:', RDS.generador.combinaciones());
});

test('el panel tiene 52 casillas y conserva el texto', () => {
  const c = RDS.componer('Más vale pájaro en mano que ciento volando.');
  assert.equal(c.length, 52);
  assert.equal(c.map((x) => x.caracter).join(''), 'MÁSVALEPÁJAROENMANOQUECIENTOVOLANDO');
  assert.equal(RDS.componer('A'.repeat(15)), null);
  assert.equal(RDS.base('Ü') + RDS.base('ñ') + RDS.base('á'), 'UÑA');
});

test('no se repite ninguna frase en cien programas seguidos sin conexión', () => {
  const m = new Map();
  const almacen = { getItem: (k) => m.get(k) || null, setItem: (k, v) => m.set(k, v) };
  const vistas = new Set();
  let repetidas = 0;
  for (let p = 0; p < 100; p++) {
    const f = new RDS.Frases({ almacen }); // cada programa relee el historial guardado
    for (const t of ['velocidad', 'comida']) {
      const x = f.pedir(t); const k = RDS.soloLetras(x.texto);
      if (vistas.has(k)) repetidas++;
      vistas.add(k);
      assert.ok(x.pista && x.categoria);
    }
  }
  assert.ok(repetidas === 0, 'repetidas: ' + repetidas);
});

test('los paneles temáticos duran más de treinta programas sin internet', () => {
  const f = new RDS.Frases({});
  const vistas = new Set();
  for (let i = 0; i < 130; i++) { const k = RDS.soloLetras(f.pedir('normal').texto); assert.ok(!vistas.has(k), 'repetida en ' + i); vistas.add(k); }
});

test('las preguntas traen siempre la respuesta entre las opciones', () => {
  const f = new RDS.Frases({});
  for (let i = 0; i < 300; i++) {
    const p = f.pedir('pregunta');
    assert.ok(p.opciones.includes(p.respuesta), JSON.stringify(p));
    assert.equal(new Set(p.opciones).size, p.opciones.length);
    const e = f.pedir('enigma');
    assert.ok(e.opciones.includes(e.respuesta) && e.opciones.length === 3);
  }
});

test('el filtro familiar y la limpieza de Wikiquote funcionan', () => {
  assert.equal(RDS.limpiarWiki('* «Caballo grande, ande o no ande».<ref name="x">{{Harv|a}} [http://b]</ref>'), 'Caballo grande, ande o no ande');
  assert.equal(RDS.limpiarWiki('* La [[amistad|Amistad]] es [[oro]].'), 'La Amistad es oro');
  assert.ok(!RDS.apta('Madre piadosa hace hija mierdosa', 10, 46));
  assert.ok(RDS.apta('Caballo grande, ande o no ande', 10, 46));
});
