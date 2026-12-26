// Motor de reglas del concurso. No toca la pantalla: cambia de fase y emite eventos.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});

  const PRECIO_VOCAL = 50;
  const PREMIO_VELOCIDAD = 100;
  const PREMIO_CRONO = 300;
  const PREMIO_PREGUNTA = 200;
  const PREMIO_ENIGMA = 300;
  const INICIO_DECRECIENTE = 2000;
  const BOTE_INICIAL = 1000;
  const CONSOLACION = 100;
  const LETRAS_FINAL = ['R', 'S', 'F', 'Y', 'O'];

  const NOMBRES = {
    comodin: 'Comodín', premio: 'Premio', ayuda: 'Ayuda final', doble: 'Doble letra', robo: 'Me lo quedo',
    vocales: 'Todas las vocales', empiezo: 'Empiezo yo', gran: 'Gran premio', expres: 'Exprés', bote: 'Bote',
    super: 'Supercomodín', quiebra: 'Quiebra', pierde: 'Pierde turno', doy: 'Se lo doy', x2: 'X2', cero: '0 €', medio: '1/2',
  };
  const PREMIOS = [
    ['Una cena para toda la familia', 150], ['Una escapada rural', 400], ['Un patinete eléctrico', 350], ['Una cafetera', 200],
    ['Un lote de libros', 150], ['Una bicicleta', 450], ['Un robot de cocina', 500], ['Entradas para el teatro', 180],
    ['Un jamón ibérico', 300], ['Un día de balneario', 250], ['Una tableta', 350], ['Un karaoke', 200],
  ];
  const GRANDES = [['Un crucero por el Mediterráneo', 2000], ['Un viaje a Canarias', 1500], ['Una semana en la nieve', 1800], ['Un viaje a París', 1500]];

  // Los 24 gajos fijos: dos quiebras y dos pierde turno en extremos opuestos.
  const FIJOS = ['quiebra', 100, 50, 150, 75, 200, 'pierde', 25, 100, 'doy', 150, 50, 'quiebra', 75, 150, 100, 200, 25, 'pierde', 75, 'triple', 150, 50, 100];
  // Gajos que van encima y se levantan al caer en ellos.
  const ENCIMA = { 2: 'comodin', 4: 'premio', 7: 'ayuda', 11: 'doble', 13: 'robo', 17: 'vocales', 22: 'empiezo' };
  const HUECO_PREMIO = 4;
  const HUECOS_GRAN = [14, 15];
  const HUECO_EXPRES = 19;
  const HUECO_BOTE = 19;
  const HUECO_MIL = 21; // quiebra, 1.000 € y quiebra, pegado al 1/2 para que cueste más

  const PROGRAMAS = {
    corto: [
      { tipo: 'velocidad', variante: 'normal' }, { tipo: 'ruleta', variante: 'normal' },
      { tipo: 'velocidad', variante: 'palabra' }, { tipo: 'ruleta', variante: 'oculta', especiales: true },
      { tipo: 'crono' }, { tipo: 'ruleta', variante: 'bote' }, { tipo: 'final' },
    ],
    completo: [
      { tipo: 'velocidad', variante: 'normal' }, { tipo: 'ruleta', variante: 'normal' },
      { tipo: 'velocidad', variante: 'palabra' }, { tipo: 'ruleta', variante: 'oculta' },
      { tipo: 'crono' }, { tipo: 'ruleta', variante: 'pregunta', especiales: true },
      { tipo: 'velocidad', variante: 'decreciente' }, { tipo: 'ruleta', variante: 'eliges', especiales: true },
      { tipo: 'velocidad', variante: 'multiple' }, { tipo: 'ruleta', variante: 'bote' }, { tipo: 'final' },
    ],
  };
  const TITULOS = {
    normal: 'Prueba de velocidad', palabra: 'Panel de la palabra', decreciente: 'Prueba de velocidad decreciente',
    triple: 'Triple prueba de velocidad', enigma: 'Prueba de velocidad enigmática',
  };
  const TITULOS_RULETA = { normal: 'Panel temático', oculta: 'Panel de la letra oculta', pregunta: 'Panel con pregunta', eliges: 'Panel tú eliges', bote: 'Panel con bote' };
  const SOBRES = [1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000, 6000, 7000, 8000, 'coche'];

  // Los premios se nombran en mitad de una frase, sin perder las mayúsculas de los lugares.
  const minuscula = (t) => t[0].toLowerCase() + t.slice(1);

  class Motor {
    constructor({ jugadores, frases, programa = 'corto', azar = Math.random, alEmitir = () => {} }) {
      this.azar = azar;
      this.frases = frases;
      this.emitir = (tipo, datos = {}) => alEmitir(tipo, datos);
      this.jugadores = jugadores.map((j, i) => ({ nombre: j.nombre, maquina: !!j.maquina, indice: i, total: 0, marcador: 0, gajos: [], coche: false }));
      this.rondas = PROGRAMAS[programa].map((r) => ({ ...r }));
      this.ronda = -1;
      this.turno = 0;
      this.salida = 0; // quién abre el siguiente panel
      this.fase = 'inicio';
      this.panel = null;
      this.ruleta = FIJOS.map((g, i) => ({
        base: typeof g === 'number' ? { tipo: 'cifra', valor: g } : { tipo: g },
        encima: ENCIMA[i] ? this.crearGajo(ENCIMA[i]) : null,
      }));
      this.granRetirado = false;
      this.expresRetirado = false;
    }

    // ---------- Utilidades ----------
    entero(n) { return Math.floor(this.azar() * n); }
    crearGajo(tipo) {
      if (tipo === 'premio') { const [nombre, valor] = PREMIOS[this.entero(PREMIOS.length)]; return { tipo, nombre, valor }; }
      return { tipo };
    }
    get rondaActual() { return this.rondas[this.ronda]; }
    get actual() { return this.jugadores[this.turno]; }
    siguiente(i) { return (i + 1) % this.jugadores.length; }
    tiene(j, tipo) { return this.jugadores[j].gajos.some((g) => g.tipo === tipo); }
    gastar(j, tipo) {
      const l = this.jugadores[j].gajos;
      const i = l.findIndex((g) => g.tipo === tipo);
      return i < 0 ? null : l.splice(i, 1)[0];
    }
    exigir(...fases) {
      if (!fases.includes(this.fase)) throw new Error(`Acción no válida en la fase ${this.fase}`);
    }
    aviso(texto, tono = '') {
      // Los miles, con punto, igual que en los marcadores.
      this.mensaje = texto.replace(/(\d)(\d{3}) €/g, '$1.$2 €');
      this.emitir('aviso', { texto: this.mensaje, tono });
    }
    ocultas(filtro = () => true) { return this.panel.celdas.filter((c) => c.tipo === 'letra' && !c.visible && filtro(c.base)); }
    get quedanConsonantes() { return this.ocultas((b) => !RDS.VOCALES.includes(b)).length > 0; }
    get quedanVocales() { return this.ocultas((b) => RDS.VOCALES.includes(b)).length > 0; }
    get proporcion() {
      const t = this.panel.celdas.filter((c) => c.tipo === 'letra');
      return t.filter((c) => c.visible).length / t.length;
    }

    ponerPanel(frase) {
      const celdas = RDS.componer(frase.texto);
      if (!celdas) throw new Error('La frase no cabe en el panel: ' + frase.texto);
      this.panel = { ...frase, celdas, dichas: [], resuelto: false, oculta: null };
      this.ultima = null;
      this.opcionBote = false;
      this.emitir('panel', {});
    }
    // Descubre una letra en todas sus casillas y devuelve cuántas había.
    descubrir(letra) {
      const celdas = this.ocultas((b) => b === letra);
      celdas.forEach((c) => { c.visible = true; });
      if (!this.panel.dichas.includes(letra)) this.panel.dichas.push(letra);
      if (celdas.length) this.emitir('letras', { letra, indices: celdas.map((c) => this.panel.celdas.indexOf(c)) });
      const o = this.panel.oculta;
      if (o && o.letra === letra && o.jugador === null && celdas.length) {
        o.jugador = this.turno;
        celdas.forEach((c) => { c.verde = true; });
        this.emitir('oculta', { jugador: this.turno, letra });
      }
      return celdas.length;
    }
    descubrirJuntas(letras) {
      const celdas = this.ocultas((b) => letras.includes(b));
      celdas.forEach((c) => { c.visible = true; });
      for (const l of letras) if (!this.panel.dichas.includes(l)) this.panel.dichas.push(l);
      if (celdas.length) this.emitir('letras', { juntas: true, indices: celdas.map((c) => this.panel.celdas.indexOf(c)) });
    }
    descubrirTodo() {
      const celdas = this.ocultas();
      celdas.forEach((c) => { c.visible = true; });
      this.panel.resuelto = true;
      this.emitir('resuelto', { indices: celdas.map((c) => this.panel.celdas.indexOf(c)) });
    }
    ingresar(j, cantidad, { alBote = false } = {}) {
      this.jugadores[j].marcador += cantidad;
      if (alBote && this.rondaActual.variante === 'bote') this.bote += cantidad;
      this.emitir('dinero', { jugador: j, cantidad });
    }

    // ---------- Avance del programa ----------
    siguienteRonda() {
      this.exigir('inicio', 'finPanel');
      this.ronda++;
      const r = this.rondaActual;
      if (r.tipo === 'final' && !this.prepararFinal()) return;
      if (r.tipo === 'velocidad') this.prepararVelocidad(r);
      if (r.tipo === 'crono') this.prepararCrono(r);
      if (r.tipo === 'ruleta') this.prepararRuleta(r);
    }

    // ---------- Pruebas de velocidad ----------
    prepararVelocidad(r) {
      if (r.variante === 'multiple') r.variante = this.azar() < 0.5 ? 'triple' : 'enigma';
      r.titulo = r.desempate ? 'Panel de desempate' : TITULOS[r.variante];
      r.participantes = r.participantes || this.jugadores.map((j) => j.indice);
      r.ganados = [];
      if (r.variante === 'enigma') { r.enigma = this.frases.pedir('enigma'); r.parte = 0; }
      if (r.variante === 'triple') { r.lote = [0, 1, 2].map(() => this.frases.pedir('musica')); r.parte = 0; }
      this.panelVelocidad();
    }
    panelVelocidad() {
      const r = this.rondaActual;
      let f;
      if (r.variante === 'enigma') f = { texto: r.enigma.pistas[r.parte], pista: r.enigma.pregunta, categoria: `Enigma, pista ${r.parte + 1} de 3` };
      else if (r.variante === 'triple') f = { ...r.lote[r.parte], categoria: `Canción ${r.parte + 1} de 3` };
      else f = this.frases.pedir({ palabra: 'palabra', decreciente: 'celebre' }[r.variante] || 'velocidad');
      this.ponerPanel(f);
      // Solo quedan fuera quienes no juegan un desempate; fallar no quita el pulsador.
      r.fallos = this.jugadores.map(() => 0);
      r.bloqueados = this.jugadores.map((j) => j.indice).filter((i) => !r.participantes.includes(i));
      r.valor = r.variante === 'decreciente' ? INICIO_DECRECIENTE : PREMIO_VELOCIDAD;
      const orden = this.panel.celdas.map((c, i) => [c, i]).filter(([c]) => c.tipo === 'letra').map(([, i]) => i);
      for (let i = orden.length - 1; i > 0; i--) { const k = this.entero(i + 1); [orden[i], orden[k]] = [orden[k], orden[i]]; }
      r.orden = orden;
      r.vuelta = 0;
      this.fase = 'preparados';
      this.aviso('Atentos al pulsador. El primero que lo sepa, que pulse.');
    }
    empezarVelocidad() { this.exigir('preparados'); this.fase = 'velocidad'; }
    // Descubre la siguiente letra. En el panel de la palabra la letra solo se asoma y desaparece.
    destaparSiguiente() {
      this.exigir('velocidad');
      const r = this.rondaActual;
      if (r.variante === 'palabra') {
        if (r.vuelta >= r.orden.length * 3) { this.nadieResuelve(); return null; }
        const indice = r.orden[r.vuelta++ % r.orden.length];
        this.emitir('destello', { indice });
        return indice;
      }
      if (r.vuelta >= r.orden.length) { this.nadieResuelve(); return null; }
      const indice = r.orden[r.vuelta++];
      this.panel.celdas[indice].visible = true;
      if (r.variante === 'decreciente') r.valor = Math.round((INICIO_DECRECIENTE * (1 - r.vuelta / r.orden.length)) / 10) * 10;
      this.emitir('destape', { indice });
      return indice;
    }
    pulsar(j) {
      if (this.fase !== 'velocidad' || this.rondaActual.bloqueados.includes(j) || !this.ocultas().length) return false;
      this.turno = j;
      this.emitir('pulsador', { jugador: j });
      this.iniciarResolucion();
      return true;
    }
    nadieResuelve() {
      const r = this.rondaActual;
      this.descubrirTodo();
      if (r.variante === 'triple' || r.variante === 'enigma') { r.ganados.push(-1); return this.otraParte('Nadie lo ha sacado.'); }
      this.salida = this.siguiente(this.salida);
      this.aviso(r.desempate ? 'Nadie lo ha sacado: hay que repetir el desempate.' : `Nadie lo ha sacado. Empieza ${this.jugadores[this.salida].nombre}.`);
      this.fase = 'finPanel';
    }
    resuelveVelocidad() {
      const r = this.rondaActual;
      const j = this.turno;
      this.descubrirTodo();
      this.jugadores[j].total += r.valor;
      this.salida = j;
      r.ganados.push(j);
      this.emitir('ganador', { jugador: j, cantidad: r.valor });
      if (r.variante === 'enigma') {
        this.fase = 'enigma';
        this.opciones = r.enigma.opciones;
        return this.aviso(`${this.actual.nombre} suma ${r.valor} €. Por ${PREMIO_ENIGMA} € más: ${r.enigma.pregunta}`);
      }
      if (r.variante === 'triple') return this.otraParte(`${this.actual.nombre} suma ${r.valor} €.`);
      this.aviso(`${this.actual.nombre} suma ${r.valor} €${r.desempate ? ' y deshace el empate.' : ' y abre el siguiente panel.'}`);
      this.fase = 'finPanel';
    }
    otraParte(texto) {
      const r = this.rondaActual;
      if (r.parte < 2) { this.fase = 'finParte'; return this.aviso(texto + ' Vamos con el siguiente.'); }
      if (r.variante === 'triple' && r.ganados[0] >= 0 && r.ganados.every((g) => g === r.ganados[0])) {
        this.jugadores[r.ganados[0]].total += 300;
        this.emitir('ganador', { jugador: r.ganados[0], cantidad: 300 });
        texto += ' Pleno de tres: se duplica el premio.';
      }
      if (r.ganados[2] === -1) this.salida = this.siguiente(this.salida);
      if (r.variante === 'enigma') texto += ` Era: ${r.enigma.respuesta}.`;
      this.fase = 'finPanel';
      this.aviso(texto + ` Empieza ${this.jugadores[this.salida].nombre}.`);
    }
    continuarParte() { this.exigir('finParte'); this.rondaActual.parte++; this.panelVelocidad(); }
    responderEnigma(opcion) {
      this.exigir('enigma');
      const r = this.rondaActual;
      if (opcion !== r.enigma.respuesta) {
        this.emitir('fallo', {});
        return this.otraParte('No es esa la respuesta.');
      }
      this.actual.total += PREMIO_ENIGMA;
      this.emitir('ganador', { jugador: this.turno, cantidad: PREMIO_ENIGMA });
      this.aviso(`Correcto: ${opcion}. ${PREMIO_ENIGMA} € más para ${this.actual.nombre}.`);
      this.fase = 'finPanel';
    }

    // ---------- Panel con crono ----------
    prepararCrono(r) {
      r.titulo = 'Panel con crono';
      this.ponerPanel(this.frases.pedir('normal'));
      this.abrirPanel();
    }

    // ---------- Paneles con ruleta ----------
    prepararRuleta(r) {
      r.titulo = TITULOS_RULETA[r.variante];
      const hueco = (i) => this.ruleta[i];
      // El premio vuelve a la ruleta si nadie se lo ha llevado.
      if (!hueco(HUECO_PREMIO).encima && !this.premioEntregado) hueco(HUECO_PREMIO).encima = this.crearGajo('premio');
      if (r.especiales) {
        if (!this.granPuesto) {
          this.granPuesto = true;
          const [nombre, valor] = GRANDES[this.entero(GRANDES.length)];
          HUECOS_GRAN.forEach((i, k) => { hueco(i).encima = { tipo: 'gran', mitad: k + 1, nombre, valor }; });
        }
        if (!this.expresRetirado) hueco(HUECO_EXPRES).encima = { tipo: 'expres' };
        hueco(HUECO_MIL).encima = { tipo: 'mil' };
      }
      if (r.variante === 'bote') {
        this.bote = BOTE_INICIAL;
        hueco(HUECO_BOTE).encima = { tipo: 'bote' };
      }
      this.emitir('ruleta', {});
      if (r.variante === 'eliges') {
        const a = this.frases.pedir('normal');
        const b = this.frases.pedir('normal', { evitar: a.categoria });
        r.opciones = [a, b];
        this.ponerPanelVacio();
        return this.abrirPanel();
      }
      this.ponerPanel(this.frases.pedir({ pregunta: 'pregunta', bote: 'comida' }[r.variante] || 'normal'));
      if (r.variante === 'oculta') {
        // Siempre una consonante: las vocales se compran, no se aciertan.
        const letras = [...new Set(this.panel.celdas.filter((c) => c.tipo === 'letra' && RDS.CONSONANTES.includes(c.base)).map((c) => c.base))];
        this.panel.oculta = { letra: letras[this.entero(letras.length)], jugador: null };
      }
      this.abrirPanel();
    }
    ponerPanelVacio() {
      this.panel = { texto: '', pista: 'Elige el tema del panel', categoria: 'Tú eliges', dichas: [], celdas: RDS.componer('.').map((c) => ({ ...c, tipo: 'vacia', caracter: '' })), oculta: null };
      this.emitir('panel', {});
    }
    // Antes de jugar: quien tenga «Empiezo yo» puede quitarle la salida a otro.
    abrirPanel() {
      this.turno = this.salida;
      this.abridor = this.salida;
      this.candidatos = this.jugadores.filter((j) => j.indice !== this.salida && this.tiene(j.indice, 'empiezo')).map((j) => j.indice);
      if (this.candidatos.length) { this.fase = 'empiezo'; return this.aviso('Alguien puede usar «Empiezo yo».'); }
      this.trasAbrir();
    }
    usarEmpiezo(j) {
      this.exigir('empiezo');
      if (j !== null && j !== undefined) {
        this.gastar(j, 'empiezo');
        this.turno = this.abridor = j;
        this.emitir('gajo', { jugador: j, tipo: 'empiezo' });
      }
      this.trasAbrir();
    }
    trasAbrir() {
      if (this.rondaActual.variante === 'eliges' && !this.panel.texto) {
        this.fase = 'elegir';
        return this.aviso(`${this.actual.nombre}, ¿qué panel prefieres?`);
      }
      if (this.rondaActual.tipo === 'crono') {
        this.fase = 'preparados';
        return this.aviso('Dos minutos. Una letra por turno y sin ruleta. Resolverlo vale 300 €.');
      }
      this.entrarTurno(`Turno de ${this.actual.nombre}.`);
    }
    elegirTema(i) {
      this.exigir('elegir');
      this.ponerPanel(this.rondaActual.opciones[i]);
      this.entrarTurno(`Turno de ${this.actual.nombre}.`);
    }
    empezarCrono() { this.exigir('preparados'); this.fase = 'crono'; this.aviso(`${this.actual.nombre}, di una letra.`); }

    entrarTurno(texto) {
      this.fase = 'turno';
      if (!this.ocultas().length) return this.panelGanado();
      const n = this.actual.nombre;
      if (texto) return this.aviso(texto);
      if (!this.quedanConsonantes) return this.aviso(`${n}, ya no quedan consonantes: compra vocal o resuelve.`);
      this.aviso(`Turno de ${n}.`);
    }
    get puedeTirar() { return this.fase === 'turno' && this.quedanConsonantes; }
    get puedeComprar() { return ['turno', 'expres'].includes(this.fase) && this.actual.marcador >= PRECIO_VOCAL && this.quedanVocales; }

    gajoDe(i, sub = 0) {
      const h = this.ruleta[i];
      // El de los 1.000 € no se levanta: está entre dos quiebras y se queda en la ruleta.
      if (h.encima && h.encima.tipo === 'mil') return sub === 1 ? { tipo: 'cifra', valor: 1000 } : { tipo: 'quiebra' };
      if (h.encima) return h.encima;
      if (h.base.tipo === 'triple') return { tipo: ['x2', 'cero', 'medio'][sub] };
      return h.base;
    }
    // El destino lo decide la fuerza del tiro; sin destino, cae al azar.
    tirar(hueco = this.entero(this.ruleta.length), sub = this.entero(3)) {
      this.exigir('turno');
      if (!this.quedanConsonantes) throw new Error('No quedan consonantes');
      if (!this.ruleta[hueco]) throw new Error('Ese gajo no existe');
      this.ultima = null;
      this.opcionBote = false;
      this.tirada = { hueco, sub, gajo: this.gajoDe(hueco, sub) };
      this.fase = 'tirando';
      return this.tirada;
    }
    aterrizar() {
      this.exigir('tirando');
      const g = this.tirada.gajo;
      const n = this.actual.nombre;
      this.emitir('aterriza', { gajo: g });
      if (g.tipo === 'quiebra') { this.quebrar(); return this.perderTurno(`Quiebra. ${n} se queda a cero.`); }
      if (g.tipo === 'pierde') return this.perderTurno('Pierde turno.');
      if (g.tipo === 'doy') {
        if (!this.actual.marcador && !this.actual.gajos.length) return this.entrarTurno(`«Se lo doy», pero ${n} no tiene nada que dar. Sigue jugando.`);
        this.fase = 'dar';
        return this.aviso(`«Se lo doy». ${n}, ¿a quién le entregas tu dinero y tus gajos?`);
      }
      this.fase = 'consonante';
      const textos = {
        cifra: `Por ${g.valor} €, di una consonante.`, cero: 'Por cero euros, di una consonante.',
        x2: 'X2: acierta una consonante y doblas tu marcador.', medio: '1/2: si aciertas, tu marcador se queda en la mitad.',
        expres: 'Exprés. Di una consonante y decide si afrontas el reto.', bote: 'El gajo del bote. Acierta una consonante y resuelve.',
      };
      if (g.tipo === 'premio') textos.premio = 'Premio: acierta una consonante y descubre qué esconde.';
      if (g.tipo === 'gran') textos.gran = 'Media parte del gran premio. Acierta una consonante y te la llevas.';
      this.aviso(textos[g.tipo] || `${NOMBRES[g.tipo]}: acierta una consonante y te lo llevas.`);
    }

    decirConsonante(letra) {
      this.exigir('consonante', 'doble', 'expres', 'crono');
      if (!RDS.CONSONANTES.includes(letra)) throw new Error('No es una consonante: ' + letra);
      const fase = this.fase;
      if (fase === 'crono') return this.letraCrono(letra);
      if (this.panel.dichas.includes(letra)) return this.falloLetra(`La ${letra} ya estaba dicha.`);
      const n = this.descubrir(letra);
      if (!n) { this.emitir('fallo', { letra }); return this.falloLetra(`No hay ninguna ${letra}.`); }
      const hay = n === 1 ? `Hay una ${letra}.` : `Hay ${n} ${letra}.`;
      if (fase === 'expres') {
        this.ingresar(this.turno, PRECIO_VOCAL * n);
        if (!this.ocultas().length) return this.panelGanado();
        return this.aviso(hay + ' Sigue, que corre el tiempo.');
      }
      this.cobrar(this.tirada.gajo, n, hay, fase === 'doble');
    }
    falloLetra(texto) {
      if (this.fase === 'expres') { this.quebrar(); return this.perderTurno(texto + ' Quiebra en el Exprés.'); }
      this.perderTurno(texto);
    }
    cobrar(g, n, hay, esDoble) {
      const j = this.actual;
      let texto = hay;
      if (g.tipo === 'cifra') { this.ingresar(this.turno, g.valor * n, { alBote: true }); texto += ` ${g.valor * n} € al marcador.`; }
      else if (g.tipo === 'x2') { this.ingresar(this.turno, j.marcador); texto += ' Marcador doblado.'; }
      else if (g.tipo === 'medio') { this.ingresar(this.turno, -Math.floor(j.marcador / 2)); texto += ' Marcador a la mitad.'; }
      else if (g.tipo === 'bote') { this.opcionBote = true; texto += ` Resuelve ahora y te llevas el bote de ${this.bote} €.`; }
      else if (g.tipo === 'expres' && this.ocultas().length) {
        this.fase = 'ofertaExpres';
        return this.aviso(`${hay} ¿Afrontas el Exprés? 45 segundos, cada consonante a 50 € y sin fallar.`);
      } else if (!['cero', 'expres'].includes(g.tipo) && !esDoble) {
        this.ruleta[this.tirada.hueco].encima = null;
        j.gajos.push(g);
        this.emitir('levanta', { jugador: this.turno, gajo: g });
        texto += g.tipo === 'premio' ? ` Premio: ${minuscula(g.nombre)}, ${g.valor} €. Lo cobras si resuelves.` : g.tipo === 'gran' ? (j.gajos.filter((x) => x.tipo === 'gran').length === 2 ? ` Ya tienes las dos mitades: ${g.valor} € más si resuelves.` : ` Media parte del gran premio: ${minuscula(g.nombre)}, ${g.valor} €. Falta la otra mitad y resolver.`) : ` Te llevas «${NOMBRES[g.tipo]}».`;
      }
      this.ultima = g;
      this.entrarTurno(texto + (this.quedanConsonantes ? '' : ' Ya no quedan consonantes.'));
    }

    comprarVocal(letra) {
      this.exigir('turno', 'expres');
      if (!RDS.VOCALES.includes(letra)) throw new Error('No es una vocal: ' + letra);
      if (this.panel.dichas.includes(letra)) return this.falloLetra(`La ${letra} ya estaba dicha.`);
      if (this.actual.marcador < PRECIO_VOCAL) throw new Error('No hay dinero para comprar una vocal');
      this.ultima = null;
      this.ingresar(this.turno, -PRECIO_VOCAL);
      const n = this.descubrir(letra);
      if (!n) { this.emitir('fallo', { letra }); return this.falloLetra(`No hay ninguna ${letra}.`); }
      const texto = n === 1 ? `Hay una ${letra}.` : `Hay ${n} ${letra}.`;
      if (!this.ocultas().length) return this.panelGanado();
      if (this.fase === 'expres') return this.aviso(texto + ' Sigue, que corre el tiempo.');
      this.entrarTurno(texto + (this.quedanVocales ? '' : ' Ya no quedan vocales.'));
    }

    letraCrono(letra) {
      this.exigir('crono');
      if (this.rondaActual.dicha) throw new Error('En el crono solo se dice una letra por turno');
      const repetida = this.panel.dichas.includes(letra);
      const n = repetida ? 0 : this.descubrir(letra);
      if (!n) this.emitir('fallo', { letra });
      if (!this.ocultas().length) return this.panelGanado();
      const previo = repetida ? `La ${letra} ya estaba dicha.` : n ? `Hay ${n === 1 ? 'una' : n} ${letra}.` : `No hay ${letra}.`;
      if (!n) return this.pasarCrono(previo);
      // Solo quien acierta la letra puede resolver antes de que pase el turno.
      this.rondaActual.dicha = true;
      this.aviso(`${previo} ${this.actual.nombre}, ¿resuelves?`);
    }
    // Ya ha dicho su letra y no quiere resolver.
    pasoCrono() {
      this.exigir('crono');
      if (!this.rondaActual.dicha) throw new Error('Antes de pasar hay que decir una letra');
      this.pasarCrono();
    }
    // El turno pasa tras la letra y la ocasión de resolver, un fallo o el silencio.
    pasarCrono(previo = '') {
      this.rondaActual.dicha = false;
      if (this.rondaActual.ultima) return this.tiempoAgotado();
      this.turno = this.siguiente(this.turno);
      this.emitir('turno', { jugador: this.turno });
      this.aviso(`${previo} Letra para ${this.actual.nombre}.`.trim());
    }
    sinLetra() { this.exigir('crono'); this.pasarCrono(this.rondaActual.dicha ? '' : `${this.actual.nombre} se queda sin tiempo.`); }
    // El crono llega a cero: quien tiene el turno conserva su tiempo para una última jugada.
    ultimaCrono() {
      this.exigir('crono');
      this.rondaActual.ultima = true;
      this.aviso(`Se acabó el crono. Última oportunidad para ${this.actual.nombre}: ${this.rondaActual.dicha ? 'resuelve' : 'resuelve o di una letra'}.`);
    }

    // ---------- Gajos en la mano ----------
    // Qué puede usar ahora mismo un jugador, para que la pantalla lo resalte.
    usables(j = this.turno) {
      if (j !== this.turno) return [];
      const r = [];
      const t = (x) => this.tiene(j, x);
      if (['turno', 'expres', 'crono'].includes(this.fase) && t('vocales') && this.quedanVocales) r.push('vocales');
      if (this.fase === 'turno' && this.ultima) {
        const valeDoble = ['x2', 'medio'].includes(this.ultima.tipo) || (this.ultima.tipo === 'cifra' && this.ultima.valor > 0);
        if (valeDoble && this.quedanConsonantes) { if (t('doble')) r.push('doble'); if (t('super')) r.push('super'); }
        if (t('robo') && this.jugadores.some((x) => x.indice !== j && (x.marcador || x.gajos.length))) r.push('robo');
      }
      return r;
    }
    usarGajo(tipo) {
      if (!this.usables().includes(tipo)) throw new Error('Ahora no se puede usar ' + tipo);
      if (tipo === 'robo') { this.fase = 'robar'; return this.aviso(`«Me lo quedo». ${this.actual.nombre}, ¿a quién se lo quitas todo?`); }
      this.gastar(this.turno, tipo);
      this.emitir('gajo', { jugador: this.turno, tipo });
      if (tipo === 'vocales') {
        // Salen todas de golpe, no una detrás de otra.
        this.descubrirJuntas(RDS.VOCALES);
        if (!this.ocultas().length) return this.panelGanado();
        if (this.fase === 'turno') return this.entrarTurno('Todas las vocales a la vista.');
        return this.aviso('Todas las vocales a la vista.');
      }
      this.fase = 'doble';
      this.tirada = { ...this.tirada, gajo: this.ultima };
      this.aviso(this.ultima.tipo === 'cifra' ? `Doble letra: otra consonante por ${this.ultima.valor} €.` : 'Doble letra: di otra consonante.');
    }
    robarA(v) {
      this.exigir('robar');
      if (v === null) return this.entrarTurno();
      this.gastar(this.turno, 'robo');
      const victima = this.jugadores[v];
      const botin = victima.marcador;
      this.actual.marcador += botin;
      this.actual.gajos.push(...victima.gajos);
      victima.marcador = 0;
      victima.gajos = [];
      this.emitir('traspaso', { de: v, a: this.turno, cantidad: botin });
      this.entrarTurno(`${this.actual.nombre} se queda con todo lo de ${victima.nombre}.`);
    }
    darA(d) {
      this.exigir('dar');
      if (d === this.turno) throw new Error('Hay que dárselo a otro concursante');
      const destino = this.jugadores[d];
      const cantidad = this.actual.marcador;
      destino.marcador += cantidad;
      destino.gajos.push(...this.actual.gajos);
      this.actual.marcador = 0;
      this.actual.gajos = [];
      this.emitir('traspaso', { de: this.turno, a: d, cantidad });
      this.entrarTurno(`Todo para ${destino.nombre}. ${this.actual.nombre} conserva el turno.`);
    }

    // ---------- Exprés ----------
    decidirExpres(acepta) {
      this.exigir('ofertaExpres');
      if (!acepta) return this.entrarTurno('Sin Exprés. Sigue el juego.');
      this.ruleta[this.tirada.hueco].encima = null;
      this.expresRetirado = true;
      this.ultima = null;
      this.fase = 'expres';
      this.emitir('expres', {});
      this.aviso('Exprés en marcha: consonantes a 50 €, vocales de pago y ni un fallo.');
    }

    // ---------- Perder el turno ----------
    quebrar() {
      const j = this.actual;
      j.marcador = 0;
      j.gajos = j.gajos.filter((g) => g.tipo !== 'premio');
      // Con las dos mitades fuera de la ruleta, el gran premio sí es vulnerable.
      if (this.mitadesFuera() === 2 && this.tiene(this.turno, 'gran')) this.retirarGran();
      this.emitir('quiebra', { jugador: this.turno });
    }
    mitadesFuera() { return this.jugadores.reduce((s, j) => s + j.gajos.filter((g) => g.tipo === 'gran').length, 0); }
    retirarGran() { this.jugadores.forEach((j) => { j.gajos = j.gajos.filter((g) => g.tipo !== 'gran'); }); }

    perderTurno(motivo) {
      this.opcionBote = false;
      this.ultima = null;
      this.emitir('pierde', { jugador: this.turno, motivo });
      const salvavidas = ['comodin', 'super'].filter((t) => this.tiene(this.turno, t));
      if (salvavidas.length) {
        this.fase = 'comodin';
        this.salvavidas = salvavidas[0];
        this.motivo = motivo;
        return this.aviso(`${motivo} ¿Usas el ${NOMBRES[salvavidas[0]].toLowerCase()} para conservar el turno?`);
      }
      this.pasarTurno(motivo);
    }
    decidirComodin(usa) {
      this.exigir('comodin');
      if (!usa) return this.pasarTurno(this.motivo);
      this.gastar(this.turno, this.salvavidas);
      this.emitir('gajo', { jugador: this.turno, tipo: this.salvavidas });
      this.entrarTurno(`Comodín usado. ${this.actual.nombre} sigue jugando.`);
    }
    pasarTurno(motivo = '') {
      this.turno = this.siguiente(this.turno);
      this.emitir('turno', { jugador: this.turno });
      this.entrarTurno(`${motivo} Turno de ${this.actual.nombre}.`.trim());
    }
    // Paso voluntario, solo cuando no se puede seguir tirando.
    rendirse() {
      this.exigir('turno');
      this.perderTurno(`${this.actual.nombre} pasa.`);
    }

    // Se agota el reloj de la fase en curso.
    tiempoAgotado() {
      switch (this.fase) {
        case 'consonante': case 'doble': case 'turno': return this.perderTurno('Se acabó el tiempo.');
        case 'expres': this.quebrar(); return this.perderTurno('Se acabó el Exprés: quiebra.');
        case 'crono':
          this.descubrirTodo();
          this.salida = this.siguiente(this.abridor);
          this.fase = 'finPanel';
          return this.aviso(`Tiempo. Nadie se lleva el crono. Empieza ${this.jugadores[this.salida].nombre}.`);
        case 'escribiendo': return this.resultado(false);
        case 'finalReloj': return this.cerrarFinal(false);
        default: return undefined;
      }
    }

    // ---------- Resolver ----------
    iniciarResolucion() {
      this.exigir('turno', 'velocidad', 'expres', 'crono', 'finalReloj');
      this.previa = this.fase;
      this.fase = 'escribiendo';
      this.aviso(`${this.actual.nombre} va a resolver.`);
    }
    resolver(texto) {
      this.exigir('escribiendo');
      return this.resultado(RDS.soloLetras(texto) === RDS.soloLetras(this.panel.texto));
    }
    resultado(acierto) {
      this.exigir('escribiendo');
      const previa = this.previa;
      this.fase = previa;
      const r = this.rondaActual;
      if (!acierto) this.emitir('fallo', {});
      if (r.tipo === 'final') {
        if (acierto) this.cerrarFinal(true);
        else this.aviso('No es eso. Sigue pensando.');
        return acierto;
      }
      if (r.tipo === 'velocidad') {
        if (acierto) this.resuelveVelocidad();
        else {
          r.fallos[this.turno]++;
          this.aviso(`${this.actual.nombre} falla. Siguen las letras: puede volver a pulsar cualquiera.`);
        }
        return acierto;
      }
      if (acierto) { this.panelGanado(); return true; }
      if (previa === 'expres') { this.quebrar(); this.perderTurno('No es correcto. Quiebra en el Exprés.'); }
      else if (previa === 'crono') this.pasarCrono('No es correcto.');
      else this.perderTurno('No es correcto.');
      return false;
    }
    panelGanado() {
      const r = this.rondaActual;
      const j = this.actual;
      this.descubrirTodo();
      if (r.tipo === 'crono') {
        j.total += PREMIO_CRONO;
        this.salida = this.turno;
        this.emitir('ganador', { jugador: this.turno, cantidad: PREMIO_CRONO });
        this.fase = 'finPanel';
        return this.aviso(`${j.nombre} se lleva ${PREMIO_CRONO} € y abre el siguiente panel.`);
      }
      let extra = '';
      let suma = j.marcador;
      const premio = this.gastar(this.turno, 'premio');
      if (premio) { suma += premio.valor; this.premioEntregado = true; extra += ` Se lleva ${minuscula(premio.nombre)} (${premio.valor} €).`; }
      const mitades = j.gajos.filter((g) => g.tipo === 'gran');
      if (mitades.length === 2) { suma += mitades[0].valor; extra += ` Gran premio: ${minuscula(mitades[0].nombre)} (${mitades[0].valor} €).`; this.retirarGran(); }
      if (this.opcionBote) { suma += this.bote; extra += ` Y el bote de ${this.bote} €.`; this.boteGanado = true; }
      const o = this.panel.oculta;
      if (o && o.jugador === this.turno) { j.gajos.push({ tipo: 'super' }); extra += ' Encontró la letra oculta: gana el supercomodín.'; }
      j.total += suma;
      // El dinero del panel solo lo conserva quien resuelve.
      this.jugadores.forEach((x) => { x.marcador = 0; x.gajos = x.gajos.filter((g) => g.tipo !== 'premio'); });
      if (this.jugadores.some((x) => x.gajos.filter((g) => g.tipo === 'gran').length === 2)) this.retirarGran();
      // El Exprés y los 1.000 € se retiran antes del último panel con ruleta.
      const quedan = this.rondas.slice(this.ronda + 1).filter((x) => x.tipo === 'ruleta').length;
      if (quedan <= 1) this.ruleta.forEach((h) => { if (h.encima && ['expres', 'mil'].includes(h.encima.tipo)) h.encima = null; });
      this.salida = this.siguiente(this.turno);
      this.emitir('ganador', { jugador: this.turno, cantidad: suma });
      const texto = `${j.nombre} resuelve y gana ${suma} €.${extra}`;
      if (r.variante === 'pregunta') {
        this.fase = 'pregunta';
        this.opciones = this.panel.opciones;
        return this.aviso(`${texto} Por ${PREMIO_PREGUNTA} € más, ¿cuál es la respuesta?`);
      }
      this.fase = 'finPanel';
      this.aviso(texto);
    }
    responderPregunta(opcion) {
      this.exigir('pregunta');
      const ok = opcion === this.panel.respuesta;
      if (ok) { this.actual.total += PREMIO_PREGUNTA; this.emitir('ganador', { jugador: this.turno, cantidad: PREMIO_PREGUNTA }); } else this.emitir('fallo', {});
      this.fase = 'finPanel';
      this.aviso(ok ? `Correcto: ${opcion}. ${PREMIO_PREGUNTA} € más.` : `La respuesta era: ${this.panel.respuesta}.`);
      return ok;
    }

    // ---------- Ruleta final ----------
    // Devuelve falso si antes hay que deshacer un empate.
    prepararFinal() {
      const mejor = Math.max(...this.jugadores.map((j) => j.total));
      const empatados = this.jugadores.filter((j) => j.total === mejor).map((j) => j.indice);
      if (empatados.length > 1) {
        this.rondas.splice(this.ronda, 0, { tipo: 'velocidad', variante: 'palabra', desempate: true, participantes: empatados });
        this.prepararVelocidad(this.rondaActual);
        return false;
      }
      const r = this.rondaActual;
      this.turno = empatados[0];
      r.titulo = 'Ruleta final';
      const barajar = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const k = this.entero(i + 1); [a[i], a[k]] = [a[k], a[i]]; } return a; };
      this.final = {
        jugador: this.turno, sobres: barajar(SOBRES), sobre: null, consonantes: 3, vocales: 1, segundos: 10,
        ayudas: this.actual.gajos.filter((g) => g.tipo === 'ayuda' || g.tipo === 'super').length,
        sobresAyuda: barajar(['consonante', 'vocal', 'segundos']), abiertas: [], pedidas: [], ganado: false,
      };
      this.ponerPanel(this.frases.pedir('final'));
      if (this.final.ayudas) {
        this.fase = 'finalAyuda';
        this.aviso(`${this.actual.nombre} llega a la final con ${this.final.ayudas === 1 ? 'una ayuda' : 'dos ayudas'}. Elige sobre de color.`);
      } else this.pasarARuletaFinal();
      return true;
    }
    elegirAyuda(i) {
      this.exigir('finalAyuda');
      const f = this.final;
      if (f.abiertas.includes(i)) throw new Error('Ese sobre ya está abierto');
      f.abiertas.push(i);
      const tipo = f.sobresAyuda[i];
      if (tipo === 'consonante') f.consonantes++;
      if (tipo === 'vocal') f.vocales++;
      if (tipo === 'segundos') f.segundos += 5;
      this.emitir('ayuda', { indice: i, tipo });
      const texto = { consonante: 'Una consonante extra.', vocal: 'Una vocal extra.', segundos: 'Cinco segundos extra.' }[tipo];
      if (--f.ayudas > 0) return this.aviso(texto + ' Elige otro sobre.');
      this.pasarARuletaFinal(texto);
    }
    pasarARuletaFinal(previo = '') {
      this.fase = 'finalRuleta';
      this.aviso(`${previo} ${this.actual.nombre}, gira la ruleta. El gajo dorado es el bote: el coche.`.trim());
    }
    girarFinal(indice = this.entero(this.final.sobres.length)) {
      this.exigir('finalRuleta');
      if (!this.final.sobres[indice]) throw new Error('Ese sobre no existe');
      this.final.sobre = indice;
      this.fase = 'finalGirando';
      return this.final.sobre;
    }
    aterrizarFinal() {
      this.exigir('finalGirando');
      LETRAS_FINAL.forEach((l) => this.descubrir(l));
      this.fase = 'finalLetras';
      const f = this.final;
      this.pedirLetraFinal(`${f.sobres[f.sobre] === 'coche' ? 'Has cazado el bote: juegas por el coche.' : 'Sobre cerrado hasta el final.'} De regalo: R, S, F, Y, O.`);
    }
    pedirLetraFinal(previo = '') {
      const f = this.final;
      const partes = [];
      if (f.consonantes) partes.push(f.consonantes === 1 ? 'una consonante' : f.consonantes + ' consonantes');
      if (f.vocales) partes.push(f.vocales === 1 ? 'una vocal' : f.vocales + ' vocales');
      this.aviso(`${previo} Elige ${partes.join(' y ')}.`.trim());
    }
    decirLetraFinal(letra) {
      this.exigir('finalLetras');
      const f = this.final;
      const clase = RDS.VOCALES.includes(letra) ? 'vocales' : 'consonantes';
      if (!f[clase] || this.panel.dichas.includes(letra) || f.pedidas.includes(letra)) return false;
      f[clase]--;
      f.pedidas.push(letra);
      this.emitir('pedida', { letra });
      if (f.consonantes || f.vocales) { this.pedirLetraFinal(); return true; }
      f.pedidas.forEach((l) => this.descubrir(l));
      this.fase = 'finalReloj';
      if (!this.ocultas().length) { this.cerrarFinal(true); return true; }
      this.aviso(`${f.segundos} segundos. Pulsa resolver en cuanto lo sepas.`);
      return true;
    }
    cerrarFinal(gana) {
      const f = this.final;
      f.ganado = gana;
      f.premio = f.sobres[f.sobre];
      this.descubrirTodo();
      if (gana) {
        if (f.premio === 'coche') this.actual.coche = true;
        else this.actual.total += f.premio;
      }
      // Premio de consolación para quien acaba sin nada.
      this.jugadores.forEach((j) => { if (!j.total && !j.coche) { j.total = CONSOLACION; j.consolacion = true; } });
      this.fase = 'finPrograma';
      const que = f.premio === 'coche' ? 'el coche' : `${f.premio} €`;
      this.aviso(`${gana ? 'Conseguido.' : 'Se acabó.'} ${f.premio === 'coche' ? `El bote era ${que}.` : `En el sobre había ${que}.`}`);
      this.emitir('finPrograma', { gana, premio: f.premio });
    }
  }

  Object.assign(RDS, { Motor, NOMBRES, SOBRES, PRECIO_VOCAL });
})(typeof window !== 'undefined' ? window : globalThis);
