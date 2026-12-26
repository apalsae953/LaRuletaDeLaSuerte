// Pruebas de las reglas del concurso, una por una, y simulación de programas completos.
const test = require('node:test');
const assert = require('node:assert');
for (const f of ['panel', 'frases-base', 'generador', 'frases', 'motor', 'maquina']) require('../js/' + f + '.js');
const RDS = globalThis.RDS;

const FRASE = { texto: 'La casa de Ana', pista: 'x', categoria: 'y' }; // L1 C1 S1 D1 N1, A6 E1
function crear({ rondas = [{ tipo: 'ruleta', variante: 'normal' }, { tipo: 'ruleta', variante: 'normal' }], frase = FRASE, azar = () => 0 } = {}) {
  const eventos = [];
  const m = new RDS.Motor({
    jugadores: [{ nombre: 'Azul' }, { nombre: 'Rojo' }, { nombre: 'Amarillo' }], azar, alEmitir: (t, d) => eventos.push([t, d]),
    frases: { pedir: (t) => (t === 'pregunta' ? { ...frase, respuesta: 'Sí', opciones: ['Sí', 'No'] } : t === 'enigma' ? { pregunta: '¿?', respuesta: 'B', opciones: ['A', 'B', 'C'], pistas: ['uno', 'dos', 'tres'] } : { ...frase }) },
  });
  m.rondas = rondas; m.eventos = eventos;
  m.siguienteRonda();
  return m;
}
// Fuerza la caída en un gajo concreto.
function caer(m, tipo, valor) {
  m.tirar();
  const i = m.ruleta.findIndex((h) => (h.encima ? h.encima.tipo === tipo : h.base.tipo === tipo && (!valor || h.base.valor === valor)));
  const sub = { x2: 0, cero: 1, medio: 2 }[tipo];
  if (sub !== undefined) m.tirada = { hueco: 20, sub, gajo: m.gajoDe(20, sub) };
  else { assert.ok(i >= 0, 'no está ' + tipo); m.tirada = { hueco: i, sub: 0, gajo: m.gajoDe(i) }; }
  m.aterrizar();
}
const resolver = (m, t = m.panel.texto) => { m.iniciarResolucion(); return m.resolver(t); };

test('la ruleta tiene 24 gajos, dos quiebras y dos pierde turno', () => {
  const m = crear();
  assert.equal(m.ruleta.length, 24);
  for (const t of ['quiebra', 'pierde']) assert.equal(m.ruleta.filter((h) => h.base.tipo === t).length, 2);
  assert.deepEqual(m.ruleta.map((h) => h.encima && h.encima.tipo).filter(Boolean).sort(), ['ayuda', 'comodin', 'doble', 'empiezo', 'premio', 'robo', 'vocales']);
  m.ruleta.forEach((h) => { if (h.encima) assert.equal(h.base.tipo, 'cifra'); });
});
test('la consonante paga la cifra por cada aparición y se conserva el turno', () => {
  const m = crear({ frase: { ...FRASE, texto: 'Mimar momias' } });
  caer(m, 'cifra', 100); m.decirConsonante('M');
  assert.equal(m.actual.marcador, 400); assert.equal(m.turno, 0); assert.equal(m.fase, 'turno');
});
test('fallar o repetir consonante hace perder el turno', () => {
  const m = crear();
  caer(m, 'cifra', 100); m.decirConsonante('Z'); assert.equal(m.turno, 1);
  caer(m, 'cifra', 100); m.decirConsonante('Z'); assert.equal(m.turno, 2);
});
test('comprar vocal cuesta 50 en total; fallar pierde dinero y turno; repetir solo el turno', () => {
  const m = crear(); m.actual.marcador = 200;
  m.comprarVocal('A'); assert.equal(m.actual.marcador, 150); assert.equal(m.turno, 0);
  m.comprarVocal('U'); assert.equal(m.jugadores[0].marcador, 100); assert.equal(m.turno, 1);
  assert.throws(() => m.comprarVocal('E'));
  m.actual.marcador = 80; m.comprarVocal('A'); assert.equal(m.jugadores[1].marcador, 80); assert.equal(m.turno, 2);
});
test('quiebra vacía el marcador y quita el premio, pero no otros gajos', () => {
  const m = crear(); m.actual.marcador = 500; m.actual.gajos = [{ tipo: 'premio', valor: 100, nombre: 'p' }, { tipo: 'doble' }];
  caer(m, 'quiebra');
  assert.equal(m.jugadores[0].marcador, 0); assert.deepEqual(m.jugadores[0].gajos, [{ tipo: 'doble' }]); assert.equal(m.turno, 1);
});
test('el comodín salva el turno, y tras quiebra se sigue desde cero', () => {
  const m = crear(); m.actual.marcador = 500; m.actual.gajos = [{ tipo: 'comodin' }];
  caer(m, 'quiebra'); assert.equal(m.fase, 'comodin'); m.decidirComodin(true);
  assert.equal(m.turno, 0); assert.equal(m.actual.marcador, 0); assert.equal(m.actual.gajos.length, 0);
  m.actual.gajos = [{ tipo: 'comodin' }]; caer(m, 'pierde'); m.decidirComodin(false);
  assert.equal(m.turno, 1); assert.equal(m.jugadores[0].gajos.length, 1);
});
test('un gajo especial se levanta al acertar, no da dinero y deja ver la cifra de debajo', () => {
  const m = crear(); caer(m, 'comodin'); const h = m.tirada.hueco; m.decirConsonante('S');
  assert.equal(m.actual.marcador, 0); assert.equal(m.actual.gajos[0].tipo, 'comodin'); assert.equal(m.ruleta[h].encima, null); assert.equal(m.gajoDe(h).valor, 50);
});
test('si se falla la consonante, el gajo se queda en la ruleta', () => {
  const m = crear(); caer(m, 'robo'); m.decirConsonante('Z');
  assert.ok(m.ruleta.some((h) => h.encima && h.encima.tipo === 'robo')); assert.equal(m.turno, 1);
});
test('X2, cero y 1/2', () => {
  const m = crear(); m.actual.marcador = 300;
  caer(m, 'x2'); m.decirConsonante('S'); assert.equal(m.actual.marcador, 600);
  caer(m, 'cero'); m.decirConsonante('C'); assert.equal(m.actual.marcador, 600);
  caer(m, 'medio'); m.decirConsonante('N'); assert.equal(m.actual.marcador, 300);
});
test('doble letra repite la cifra y solo vale tras acertar', () => {
  const m = crear(); m.actual.gajos = [{ tipo: 'doble' }];
  assert.deepEqual(m.usables(), []);
  caer(m, 'cifra', 150); m.decirConsonante('S'); assert.deepEqual(m.usables(), ['doble']);
  m.usarGajo('doble'); m.decirConsonante('C'); assert.equal(m.actual.marcador, 300); assert.equal(m.actual.gajos.length, 0);
});
test('me lo quedo arrebata dinero y gajos tras una consonante', () => {
  const m = crear(); m.actual.gajos = [{ tipo: 'robo' }]; m.jugadores[1].marcador = 400; m.jugadores[1].gajos = [{ tipo: 'ayuda' }];
  assert.deepEqual(m.usables(), []);
  caer(m, 'cifra', 100); m.decirConsonante('S'); m.usarGajo('robo'); m.robarA(1);
  assert.equal(m.actual.marcador, 500); assert.deepEqual(m.actual.gajos, [{ tipo: 'ayuda' }]); assert.equal(m.jugadores[1].marcador, 0); assert.equal(m.fase, 'turno');
});
test('se lo doy entrega todo, sin consonante y sin perder el turno', () => {
  const m = crear(); m.actual.marcador = 250; m.actual.gajos = [{ tipo: 'comodin' }];
  caer(m, 'doy'); assert.equal(m.fase, 'dar'); m.darA(2);
  assert.equal(m.jugadores[2].marcador, 250); assert.equal(m.jugadores[2].gajos.length, 1); assert.equal(m.turno, 0); assert.equal(m.fase, 'turno');
});
test('todas las vocales es gratis', () => {
  const m = crear(); m.actual.gajos = [{ tipo: 'vocales' }]; m.usarGajo('vocales');
  assert.equal(m.quedanVocales, false); assert.equal(m.actual.marcador, 0); assert.equal(m.turno, 0);
});
test('solo quien resuelve conserva el dinero, y el premio suma su valor', () => {
  const m = crear(); m.actual.marcador = 300; m.jugadores[1].marcador = 900; m.actual.gajos = [{ tipo: 'premio', valor: 200, nombre: 'Algo' }];
  assert.ok(resolver(m, 'la casa de ana'));
  assert.deepEqual(m.jugadores.map((j) => j.total), [500, 0, 0]); assert.equal(m.jugadores[1].marcador, 0); assert.equal(m.salida, 1);
});
test('fallar al resolver pierde el turno', () => { const m = crear(); assert.equal(resolver(m, 'la cama de ana'), false); assert.equal(m.turno, 1); });
test('empiezo yo cambia quién abre el panel', () => {
  const m = crear(); m.jugadores[2].gajos = [{ tipo: 'empiezo' }]; resolver(m); m.siguienteRonda();
  assert.equal(m.fase, 'empiezo'); assert.deepEqual(m.candidatos, [2]); m.usarEmpiezo(2); assert.equal(m.turno, 2); assert.equal(m.jugadores[2].gajos.length, 0);
});
test('exprés: aceptar, sumar 50 por letra y quebrar al fallar', () => {
  const r = [{ tipo: 'ruleta', variante: 'normal', especiales: true }, { tipo: 'ruleta', variante: 'bote' }];
  let m = crear({ rondas: r }); m.actual.marcador = 200; caer(m, 'expres'); m.decirConsonante('S'); assert.equal(m.actual.marcador, 200);
  m.decidirExpres(true); m.decirConsonante('C'); assert.equal(m.actual.marcador, 250); m.decirConsonante('Z');
  assert.equal(m.jugadores[0].marcador, 0); assert.equal(m.turno, 1); assert.ok(!m.ruleta.some((h) => h.encima && h.encima.tipo === 'expres'));
  m = crear({ rondas: r }); caer(m, 'expres'); m.decirConsonante('S'); m.decidirExpres(false); assert.equal(m.fase, 'turno');
  resolver(m); m.siguienteRonda(); assert.ok(!m.ruleta.some((h) => h.encima && h.encima.tipo === 'expres')); assert.ok(m.ruleta.some((h) => h.encima && h.encima.tipo === 'bote'));
});
test('bote: crece con las tiradas y solo se gana resolviendo tras caer en su gajo', () => {
  const r = [{ tipo: 'ruleta', variante: 'bote' }];
  let m = crear({ rondas: r }); caer(m, 'cifra', 100); m.decirConsonante('S'); assert.equal(m.bote, 1100);
  caer(m, 'bote'); m.decirConsonante('C'); assert.ok(resolver(m)); assert.equal(m.jugadores[0].total, 1200);
  m = crear({ rondas: r }); caer(m, 'bote'); m.decirConsonante('C'); caer(m, 'cifra', 100); m.decirConsonante('S'); resolver(m); assert.equal(m.jugadores[0].total, 100);
});
test('gran premio: una mitad resiste la quiebra, las dos no; con ambas se gana', () => {
  const r = [{ tipo: 'ruleta', variante: 'normal', especiales: true }];
  let m = crear({ rondas: r }); caer(m, 'gran'); m.decirConsonante('S'); caer(m, 'quiebra'); assert.ok(m.tiene(0, 'gran'));
  m = crear({ rondas: r }); caer(m, 'gran'); m.decirConsonante('S'); caer(m, 'gran'); m.decirConsonante('C'); assert.equal(m.mitadesFuera(), 2);
  resolver(m); assert.equal(m.jugadores[0].total, 2000);
  m = crear({ rondas: r }); caer(m, 'gran'); m.decirConsonante('S'); caer(m, 'gran'); m.decirConsonante('C'); caer(m, 'quiebra'); assert.equal(m.mitadesFuera(), 0);
});
test('letra oculta: quien la dice y resuelve gana el supercomodín', () => {
  const m = crear({ rondas: [{ tipo: 'ruleta', variante: 'oculta' }] }); assert.equal(m.panel.oculta.letra, 'L');
  caer(m, 'cifra', 100); m.decirConsonante('L'); assert.ok(m.panel.celdas.some((c) => c.verde)); resolver(m); assert.ok(m.tiene(0, 'super'));
});
test('panel con pregunta da 200 más', () => { const m = crear({ rondas: [{ tipo: 'ruleta', variante: 'pregunta' }] }); resolver(m); assert.equal(m.fase, 'pregunta'); m.responderPregunta('Sí'); assert.equal(m.jugadores[0].total, 200); });
test('crono: una letra por turno, 300 al resolver, y si se acaba abre el siguiente', () => {
  let m = crear({ rondas: [{ tipo: 'crono' }] }); m.empezarCrono(); m.letraCrono('S'); m.pasoCrono(); assert.equal(m.turno, 1); m.letraCrono('A'); m.pasoCrono(); assert.equal(m.turno, 2); resolver(m); assert.equal(m.jugadores[2].total, 300); assert.equal(m.salida, 2);
  m = crear({ rondas: [{ tipo: 'crono' }] }); m.empezarCrono(); m.tiempoAgotado(); assert.equal(m.salida, 1); assert.equal(m.fase, 'finPanel');
});
test('velocidad: 100 al acertar; quien falla puede volver a pulsar; decreciente baja', () => {
  let m = crear({ rondas: [{ tipo: 'velocidad', variante: 'normal' }] }); m.empezarVelocidad(); m.destaparSiguiente(); m.pulsar(1); m.resolver('mal'); assert.equal(m.fase, 'velocidad'); for (let k = 0; k < 5; k++) { assert.equal(m.pulsar(1), true); m.resolver('mal'); }
  m.pulsar(2); assert.ok(m.resolver('La casa de Ana')); assert.equal(m.jugadores[2].total, 100); assert.equal(m.salida, 2);
  m = crear({ rondas: [{ tipo: 'velocidad', variante: 'decreciente' }] }); m.empezarVelocidad(); const v = m.rondaActual.valor; m.destaparSiguiente(); assert.equal(v, 2000); assert.ok(m.rondaActual.valor < 2000);
});
test('triple prueba: ganar las tres vale 600', () => {
  const m = crear({ rondas: [{ tipo: 'velocidad', variante: 'triple' }] });
  for (let i = 0; i < 3; i++) { m.empezarVelocidad(); m.pulsar(0); m.resolver(m.panel.texto); if (i < 2) m.continuarParte(); }
  assert.equal(m.jugadores[0].total, 600); assert.equal(m.fase, 'finPanel');
});
test('enigma: 100 por panel y 300 por la respuesta', () => {
  const m = crear({ rondas: [{ tipo: 'velocidad', variante: 'enigma' }] }); m.empezarVelocidad(); m.pulsar(0); m.resolver('uno'); m.responderEnigma('A'); assert.equal(m.fase, 'finParte');
  m.continuarParte(); m.empezarVelocidad(); m.pulsar(1); m.resolver('dos'); m.responderEnigma('B'); assert.deepEqual(m.jugadores.map((j) => j.total), [100, 400, 0]); assert.equal(m.fase, 'finPanel');
});
test('final: empate se deshace, ayudas suman, letras de regalo y consolación', () => {
  const m = crear({ rondas: [{ tipo: 'final' }] }); assert.ok(m.rondaActual.desempate); m.empezarVelocidad(); m.pulsar(1); m.resolver(m.panel.texto);
  m.jugadores[1].gajos = [{ tipo: 'ayuda' }, { tipo: 'super' }]; m.siguienteRonda(); assert.equal(m.fase, 'finalAyuda'); assert.equal(m.turno, 1);
  m.elegirAyuda(0); m.elegirAyuda(1); m.girarFinal(); m.aterrizarFinal(); assert.ok(m.panel.dichas.includes('R'));
  assert.equal(m.final.consonantes + m.final.vocales + (m.final.segundos - 10) / 5, 6);
  for (const l of 'BCDGAEIU') if (m.fase === 'finalLetras') m.decirLetraFinal(l);
  assert.equal(m.fase, 'finalReloj'); resolver(m, 'mal'); assert.equal(m.fase, 'finalReloj'); assert.ok(resolver(m)); assert.equal(m.fase, 'finPrograma');
  assert.ok(m.jugadores[1].total > 100 || m.jugadores[1].coche); assert.equal(m.jugadores[0].total, 100);
});

test('trescientos programas completos jugados por máquinas terminan sin errores', () => {
  const acciones = {}; let pasosMax = 0; const totales = [];
  for (let p = 0; p < 300; p++) {
    let s = p + 1; const azar = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
    const m = new RDS.Motor({ jugadores: ['A', 'B', 'C'].map((nombre) => ({ nombre, maquina: true })), programa: p % 2 ? 'corto' : 'completo', azar, frases: new RDS.Frases({ azar }) });
    const ia = new RDS.Maquina(m); let pasos = 0;
    while (m.fase !== 'finPrograma') {
      assert.ok(++pasos < 3000, 'bucle en ' + m.fase);
      m.jugadores.forEach((j) => assert.ok(j.marcador >= 0 && Number.isInteger(j.marcador)));
      if (['inicio', 'finPanel'].includes(m.fase)) { m.siguienteRonda(); continue; }
      if (m.fase === 'finParte') { m.continuarParte(); continue; }
      if (m.fase === 'preparados') { m.rondaActual.tipo === 'crono' ? m.empezarCrono() : m.empezarVelocidad(); continue; }
      if (m.fase === 'velocidad') { m.destaparSiguiente(); if (m.fase === 'velocidad') { const q = [0, 1, 2].find((j) => !m.rondaActual.bloqueados.includes(j) && ia.quierePulsar(j)); if (q !== undefined) m.pulsar(q); } continue; }
      if (m.fase === 'escribiendo') { m.resultado(ia.acierta()); continue; }
      if (m.fase === 'empiezo') { m.usarEmpiezo(m.candidatos[0]); continue; }
      if (m.fase === 'tirando') { m.aterrizar(); continue; }
      if (m.fase === 'finalGirando') { m.aterrizarFinal(); continue; }
      const [a, x] = ia.decidir(); acciones[a] = (acciones[a] || 0) + 1;
      ({ tirar: () => m.tirar(), consonante: () => m.decirConsonante(x), vocal: () => m.comprarVocal(x), letra: () => m.letraCrono(x), paso: () => m.pasoCrono(), usar: () => m.usarGajo(x), resolver: () => m.iniciarResolucion(), expres: () => m.decidirExpres(x), comodin: () => m.decidirComodin(x), dar: () => m.darA(x), robar: () => m.robarA(x), tema: () => m.elegirTema(x), pregunta: () => m.responderPregunta(x), enigma: () => m.responderEnigma(x), ayuda: () => m.elegirAyuda(x), girarFinal: () => m.girarFinal(), letraFinal: () => m.decirLetraFinal(x), rendirse: () => m.tiempoAgotado() })[a]();
    }
    pasosMax = Math.max(pasosMax, pasos); totales.push(Math.max(...m.jugadores.map((j) => j.total)));
  }
  console.log('pasos max', pasosMax, 'ganador medio', Math.round(totales.reduce((a, b) => a + b) / totales.length), JSON.stringify(acciones));
});

test('premio y gran premio son un secreto hasta que se levanta su gajo', () => {
  const m = crear({ rondas: [{ tipo: 'ruleta', variante: 'normal', especiales: true }] });
  const avisos = () => m.eventos.filter(([t]) => t === 'aviso').map(([, d]) => d.texto).join(' ');
  for (const [tipo, letra] of [['premio', 'S'], ['gran', 'C']]) {
    const g = m.ruleta.find((h) => h.encima && h.encima.tipo === tipo).encima;
    const valor = g.valor >= 1000 ? `${Math.floor(g.valor / 1000)}.${String(g.valor % 1000).padStart(3, '0')} €` : `${g.valor} €`;
    const nombre = g.nombre.slice(1);
    caer(m, tipo);
    assert.ok(!avisos().includes(nombre) && !avisos().includes(valor), 'se ha contado antes de tiempo');
    m.decirConsonante(letra);
    assert.ok(avisos().includes(nombre) && avisos().includes(valor), 'no se ha descubierto al levantarlo');
  }
});
test('con una sola mitad no se cobra el gran premio', () => {
  const m = crear({ rondas: [{ tipo: 'ruleta', variante: 'normal', especiales: true }] });
  caer(m, 'gran'); m.decirConsonante('S'); resolver(m); assert.equal(m.jugadores[0].total, 0);
});
test('todas las vocales salen en un único destape', () => {
  const m = crear({ frase: { ...FRASE, texto: 'Murciélago y pie' } }); m.actual.gajos = [{ tipo: 'vocales' }]; m.eventos.length = 0; m.usarGajo('vocales');
  const letras = m.eventos.filter(([t]) => t === 'letras');
  assert.equal(letras.length, 1); assert.ok(letras[0][1].juntas); assert.equal(letras[0][1].indices.length, 7); assert.equal(m.quedanVocales, false);
});
test('el gajo de 1.000 € va entre dos quiebras, no se levanta y no está en el último panel', () => {
  const m = crear({ rondas: [{ tipo: 'ruleta', variante: 'normal', especiales: true }, { tipo: 'ruleta', variante: 'bote' }] });
  const i = m.ruleta.findIndex((h) => h.encima && h.encima.tipo === 'mil');
  assert.deepEqual([0, 1, 2].map((s) => m.gajoDe(i, s).tipo), ['quiebra', 'cifra', 'quiebra']);
  m.tirar(i, 1); m.aterrizar(); m.decirConsonante('S'); assert.equal(m.actual.marcador, 1000); assert.equal(m.ruleta[i].encima.tipo, 'mil');
  m.tirar(i, 0); m.aterrizar(); assert.equal(m.jugadores[0].marcador, 0); assert.equal(m.turno, 1);
  resolver(m); m.siguienteRonda(); assert.ok(!m.ruleta.some((h) => h.encima && h.encima.tipo === 'mil'));
});

test('los premios no se pueden gastar y se cobran al resolver', () => {
  const m = crear();
  m.actual.marcador = 0; m.actual.gajos = [{ tipo: 'premio', valor: 450, nombre: 'Una bicicleta' }, { tipo: 'gran', mitad: 1, valor: 1500, nombre: 'V' }, { tipo: 'gran', mitad: 2, valor: 1500, nombre: 'V' }];
  assert.equal(m.puedeComprar, false, 'el premio no sirve para comprar vocales');
  const antes = m.actual.total; const quien = m.turno;
  m.iniciarResolucion(); m.resultado(true);
  assert.equal(m.jugadores[quien].total - antes, 1950);
});

test('la letra oculta siempre es una consonante', () => {
  for (let k = 0; k < 300; k++) {
    const m = crear({ rondas: [{ tipo: 'ruleta', variante: 'oculta' }], azar: Math.random });
    assert.ok(RDS.CONSONANTES.includes(m.panel.oculta.letra), m.panel.oculta.letra);
  }
});
test('crono: quien calla pasa el turno y, con el crono a cero, queda una última jugada', () => {
  let m = crear({ rondas: [{ tipo: 'crono' }] }); m.empezarCrono(); m.sinLetra(); assert.equal(m.turno, 1); assert.equal(m.fase, 'crono');
  m.ultimaCrono(); assert.equal(m.turno, 1); assert.equal(m.fase, 'crono'); resolver(m); assert.equal(m.jugadores[1].total, 300);
  for (const gastar of [(x) => { x.letraCrono('S'); x.pasoCrono(); }, (x) => x.sinLetra(), (x) => resolver(x, 'mal')]) {
    m = crear({ rondas: [{ tipo: 'crono' }] }); m.empezarCrono(); m.ultimaCrono(); gastar(m); assert.equal(m.fase, 'finPanel'); assert.equal(m.jugadores[0].total, 0);
  }
});
test('crono: quien acierta la letra puede resolver; si no está, pasa el turno', () => {
  const crono = () => { const m = crear({ rondas: [{ tipo: 'crono' }] }); m.empezarCrono(); return m; };
  let m = crono(); m.letraCrono('S'); assert.equal(m.turno, 0); assert.equal(m.fase, 'crono');
  assert.throws(() => m.letraCrono('L')); // solo una letra por turno
  resolver(m); assert.equal(m.jugadores[0].total, 300); assert.equal(m.salida, 0);
  m = crono(); m.letraCrono('S'); resolver(m, 'mal'); assert.equal(m.turno, 1); m.letraCrono('L'); assert.equal(m.turno, 1);
  m = crono(); m.letraCrono('S'); m.sinLetra(); assert.equal(m.turno, 1);
  // Letra que no está o que ya estaba dicha: turno del siguiente, sin ocasión de resolver.
  m.letraCrono('Z'); assert.equal(m.turno, 2); assert.throws(() => m.pasoCrono());
  m.letraCrono('S'); assert.equal(m.turno, 0); assert.throws(() => m.pasoCrono());
  assert.throws(() => crono().pasoCrono()); // no se pasa sin haber dicho letra
  // Con el crono a cero también se puede resolver después de la última letra.
  m = crono(); m.ultimaCrono(); m.letraCrono('S'); assert.equal(m.fase, 'crono'); resolver(m); assert.equal(m.jugadores[0].total, 300);
  m = crono(); m.ultimaCrono(); m.letraCrono('Z'); assert.equal(m.fase, 'finPanel'); assert.equal(m.jugadores[0].total, 0);
  // Si llega a cero mientras se lo piensa, conserva la ocasión de resolver.
  m = crono(); m.letraCrono('S'); m.ultimaCrono(); assert.throws(() => m.letraCrono('L')); resolver(m); assert.equal(m.jugadores[0].total, 300);
});
