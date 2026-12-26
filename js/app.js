// Interfaz: pinta el estado del motor, anima sus eventos y lleva los relojes.
(function () {
  const RDS = window.RDS;
  const $ = (id) => document.getElementById(id);
  const espera = (ms) => new Promise((r) => setTimeout(r, ms));
  const COLORES = ['azul', 'rojo', 'amarillo'];
  const TECLAS_PULSADOR = ['Q', 'B', 'P'];
  const ALFABETO = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  const SEGUNDOS_TURNO = 30;
  const SEGUNDOS_EXPRES = 45;
  const SEGUNDOS_CRONO = 120;
  // Tiempo propio de cada jugador en el crono y para decir la solución en voz alta.
  const SEGUNDOS_LETRA = { reloj: 10, calma: 20 };
  // Tras acertar su letra, lo que tiene para decidir si resuelve.
  const SEGUNDOS_DECIDIR = { reloj: 6, calma: 12 };
  const SEGUNDOS_VOZ = { reloj: 20, calma: 40 };
  const euros = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' €';

  const almacen = (() => { try { localStorage.setItem('rds.prueba', '1'); return localStorage; } catch { return null; } })();
  const frases = new RDS.Frases({ almacen });
  const ruleta = new RDS.Ruleta($('ruleta'));
  let motor = null;
  let maquina = null;
  let ajustes = {};
  let cola = [];
  let ocupado = false;
  let pidiendoVocal = false;
  let escrito = null; // letras tecleadas al resolver: índice de casilla -> letra
  let errata = -1; // casilla con la letra equivocada
  let automata = null;
  let partida = 0; // invalida lo pendiente al salir de una partida

  // La tele se apunta aquí para reenviar cada cambio a los móviles.
  let alCambiar = null;
  function avisar() { if (alCambiar) alCambiar(); }

  // ---------- Portada ----------
  const titulo = document.querySelector('.titulo');
  let orden = 0;
  for (const linea of ['LA RULETA', 'DE LA SUERTE']) {
    const fila = document.createElement('div');
    for (const c of linea) {
      const s = document.createElement('span');
      s.textContent = c.trim();
      s.className = c === ' ' ? 'hueco' : '';
      s.style.setProperty('--i', orden++);
      fila.append(s);
    }
    titulo.append(fila);
  }
  try {
    const previo = JSON.parse(almacen.getItem('rds.ajustes')) || {};
    (previo.nombres || []).forEach((n, i) => { $('nombre' + i).value = n; });
    (previo.maquinas || []).forEach((m, i) => { $('maquina' + i).checked = m; });
    for (const k of ['programa', 'modo', 'ritmo']) if (previo[k]) $('formulario').elements[k].value = previo[k];
  } catch { /* primera visita */ }

  const contar = (n) => { $('estadoFrases').textContent = `${euros(n).replace(' €', '')} frases nuevas de internet preparadas.`; };
  if (frases.disponibles) contar(frases.disponibles);
  frases.cargar(contar).then((n) => {
    if (n) contar(n);
    else $('estadoFrases').textContent = 'Sin conexión: se jugará con las frases guardadas y las que inventa el juego.';
  });

  $('formulario').addEventListener('submit', (e) => {
    e.preventDefault();
    const el = $('formulario').elements;
    const nombres = [0, 1, 2].map((i) => $('nombre' + i).value.trim());
    const maquinas = [0, 1, 2].map((i) => $('maquina' + i).checked);
    ajustes = { programa: el.programa.value, modo: el.modo.value, ritmo: el.ritmo.value };
    if (almacen) almacen.setItem('rds.ajustes', JSON.stringify({ nombres, maquinas, ...ajustes }));
    const jugadores = nombres.map((n, i) => ({ nombre: n || ['Azul', 'Rojo', 'Amarillo'][i], maquina: maquinas[i] }));
    empezar(jugadores);
  });

  function empezar(jugadores) {
    partida++;
    cola = [];
    ocupado = false;
    motor = new RDS.Motor({ jugadores, frases, programa: ajustes.programa, alEmitir: (tipo, datos) => cola.push({ tipo, ...datos }) });
    maquina = new RDS.Maquina(motor);
    window.RDS.partida = motor;
    $('portada').hidden = true;
    $('plato').hidden = false;
    document.body.classList.add('en-plato');
    ruleta.dibujar(motor.ruleta);
    ruleta.poner(Math.random() * 360);
    RDS.sonido.tocar('gana');
    actuar(() => motor.siguienteRonda());
  }
  function salir() {
    partida++;
    detenerTodo();
    cerrarTiro();
    motor = null;
    $('plato').hidden = true;
    $('portada').hidden = false;
    document.body.classList.remove('en-plato');
    avisar();
    frases.cargar(contar);
  }
  $('botonSalir').addEventListener('click', () => {
    if (motor.fase === 'finPrograma' || confirm('¿Salir del programa? Se pierde la partida en curso.')) salir();
  });
  $('botonSonido').addEventListener('click', (e) => e.currentTarget.setAttribute('aria-pressed', RDS.sonido.alternar()));

  // ---------- Reglas ----------
  const EXPLICACION = {
    quiebra: 'Pierdes el turno, el dinero del panel y el premio.', pierde: 'Pasa el turno al siguiente.',
    doy: 'Entregas tu dinero y tus gajos al rival que elijas. Conservas el turno.', x2: 'Doblas tu marcador.', medio: 'Tu marcador se queda en la mitad.',
    comodin: 'Evita perder el turno una vez. Tras una quiebra, sigues, pero desde cero.', premio: 'Esconde un regalo: al levantarlo se descubre qué es y cuánto vale. Se cobra solo si resuelves ese panel; hasta entonces no se puede gastar.',
    ayuda: 'Un sobre de color en la final: consonante, vocal o cinco segundos extra.', doble: 'Tras acertar, otra consonante por la misma cifra.',
    robo: 'Tras acertar una consonante, quitas a un rival su dinero y todos sus gajos.', vocales: 'Descubre todas las vocales gratis.',
    empiezo: 'Te deja abrir un panel que no te tocaba.', gran1: 'Son dos gajos y hacen falta los dos: levanta ambos y resuelve ese panel. Media parte sola no vale nada. Lo que esconde se descubre al levantar la primera.',
    mil: 'Un gajo partido en tres: 1.000 € en el centro y una quiebra a cada lado. No se levanta.',
    expres: 'Tras acertar, 45 segundos para resolver sin ruleta. Un fallo es quiebra.', bote: 'Acierta consonante y resuelve para llevarte el bote.',
  };
  for (const [tipo, texto] of Object.entries(EXPLICACION)) {
    const li = document.createElement('li');
    li.append(ficha({ tipo: tipo.replace('1', ''), mitad: 1 }), ' ' + texto);
    $('listaGajos').append(li);
  }
  document.querySelectorAll('[data-reglas]').forEach((b) => b.addEventListener('click', () => { reloj.pausar(); relojLetra.pausar(); $('reglas').showModal(); }));
  $('reglas').addEventListener('close', () => { if (motor && !ocupado) { reloj.seguir(); relojLetra.seguir(); } });

  // Nombres cortos para que quepan muchos gajos en el atril.
  const CORTOS = { vocales: 'Vocales', doble: 'Doble', ayuda: 'Ayuda', robo: 'Me lo quedo', super: 'Supercomodín', gran: 'Gran premio', empiezo: 'Empiezo yo', comodin: 'Comodín', premio: 'Premio' };
  function nombreFicha(g) {
    if (g.tipo === 'premio') return `Premio ${euros(g.valor)}`;
    if (g.tipo === 'gran') return `Medio gran premio ${euros(g.valor)}`;
    return CORTOS[g.tipo];
  }
  function ficha(g) {
    const [fondo, tinta, lineas] = RDS.ASPECTO[g.tipo === 'gran' ? 'gran' + g.mitad : g.tipo] || ['#6a1fd0', '#fff', ['SUPERCOMODÍN']];
    const s = document.createElement('button');
    s.type = 'button';
    s.className = 'ficha';
    s.tabIndex = -1;
    s.dataset.tipo = g.tipo;
    const planos = { 'url(#degAyuda)': 'linear-gradient(#ec3f96,#1f7ad1)', 'url(#degBote)': 'linear-gradient(#ffe37a,#e0a100)' };
    s.style.setProperty('--fondo', planos[fondo] || fondo);
    s.style.setProperty('--tintaf', tinta);
    s.textContent = g.tipo === 'gran' ? 'GRAN PREMIO' : lineas.join(' ');
    return s;
  }

  // ---------- Relojes ----------
  const crearReloj = (id, rotulo = '') => ({
    clave: null, resta: 0, id: null, alAgotar: null, rotulo,
    // Con la misma clave el reloj continúa; con otra, empieza de nuevo.
    usar(clave, segundos, alAgotar) {
      if (this.clave !== clave) { this.clave = clave; this.resta = segundos; }
      this.alAgotar = alAgotar;
      this.seguir();
    },
    seguir() {
      this.pausar();
      if (!this.clave) return;
      this.pintar();
      this.id = setInterval(() => {
        this.resta--;
        this.pintar();
        if (this.resta <= 5 && this.resta > 0) RDS.sonido.tocar('segundo');
        if (this.resta <= 0) { const f = this.alAgotar; this.quitar(); f(); }
      }, 1000);
    },
    pausar() { clearInterval(this.id); this.id = null; },
    quitar() { this.pausar(); this.clave = null; $(id).hidden = true; },
    pintar() {
      const o = $(id);
      o.hidden = false;
      o.textContent = this.rotulo + (this.resta >= 60 ? `${Math.floor(this.resta / 60)}:${String(this.resta % 60).padStart(2, '0')}` : this.resta + ' s');
      o.classList.toggle('apura', this.resta <= 5);
      avisar();
    },
  });
  const reloj = crearReloj('indicador');
  // El crono lleva dos: el general y el de la letra de cada jugador.
  const relojLetra = crearReloj('relojLetra', 'Letra ');
  let bucle = null;
  // Reloj general aparcado mientras se escribe (crono, exprés y final).
  let aparcado = null;
  function detenerTodo() {
    reloj.quitar();
    relojLetra.quitar();
    aparcado = null;
    clearTimeout(bucle); bucle = null;
    clearTimeout(automata); automata = null;
  }

  // ---------- Ejecutar una acción y animar lo que ha pasado ----------
  async function actuar(accion) {
    if (ocupado || !motor) return;
    if (tiro && !tiro.soltado) cerrarTiro();
    const mia = partida;
    ocupado = true;
    pidiendoVocal = false;
    clearTimeout(automata);
    clearTimeout(bucle);
    reloj.pausar();
    relojLetra.pausar();
    cola = [];
    $('plato').classList.add('ocupado');
    avisar();
    try {
      await accion();
      await reproducir(mia);
    } catch (e) { console.error(e); }
    if (mia !== partida) return;
    $('plato').classList.remove('ocupado');
    ocupado = false;
    pintar();
  }

  async function reproducir(mia) {
    while (cola.length) {
      const e = cola.shift();
      if (mia !== partida) return;
      switch (e.tipo) {
        case 'panel': pintarPanel(); pintarPista(); break;
        case 'aviso': $('mensaje').textContent = e.texto; break;
        case 'letras': if (e.juntas) await revelarJuntas(e.indices); else await revelar(e.indices, ['crono', 'expres'].includes(motor.fase) ? 90 : 230); break;
        case 'resuelto': RDS.sonido.tocar('destape'); await revelar(e.indices, 25, true); break;
        case 'destape': pintarCasilla(e.indice, true); RDS.sonido.tocar('destape'); break;
        case 'oculta': $('mensaje').textContent = `La ${e.letra} era la letra oculta. Resuelve y ganas el supercomodín.`; RDS.sonido.tocar('gajo'); await espera(1300); break;
        case 'dinero': flotar(e.jugador, e.cantidad); if (e.cantidad > 0) RDS.sonido.tocar('dinero'); break;
        case 'fallo': RDS.sonido.tocar('fallo'); await espera(350); break;
        case 'pierde': $('mensaje').textContent = e.motivo; await espera(900); break;
        case 'quiebra': RDS.sonido.tocar('quiebra'); sacudir(); pintarAtriles(); break;
        case 'levanta': ruleta.dibujar(motor.ruleta); RDS.sonido.tocar('gajo'); pintarAtriles(); break;
        case 'gajo': case 'traspaso': RDS.sonido.tocar('gajo'); pintarAtriles(); break;
        case 'expres': case 'ruleta': ruleta.dibujar(motor.ruleta); break;
        case 'ganador': RDS.sonido.tocar('gana'); flotar(e.jugador, e.cantidad); confeti(26); break;
        case 'finPrograma': if (e.gana) { RDS.sonido.tocar('gana'); confeti(110); } break;
        default: break;
      }
    }
  }
  async function revelar(indices, ritmo, seguido = false) {
    if (!seguido) {
      // Como en el programa: primero se iluminan todas y luego se giran una a una.
      for (const i of indices) { $('panel').querySelector(`[data-i="${i}"]`).classList.add('encendida'); RDS.sonido.tocar('letra'); await espera(ritmo); }
      await espera(ritmo);
    }
    for (const i of indices) { pintarCasilla(i, true); await espera(ritmo * 0.7); }
  }
  // Todas las vocales: se iluminan y se giran a la vez.
  async function revelarJuntas(indices) {
    for (const i of indices) $('panel').querySelector(`[data-i="${i}"]`).classList.add('encendida');
    RDS.sonido.tocar('letra');
    await espera(700);
    RDS.sonido.tocar('destape');
    for (const i of indices) pintarCasilla(i, true);
    await espera(500);
  }
  function sacudir() {
    const p = $('plato');
    p.classList.remove('quiebra');
    void p.offsetWidth;
    p.classList.add('quiebra');
  }
  function flotar(j, cantidad) {
    const a = $('atriles').children[j];
    if (!a || !cantidad) return;
    const s = document.createElement('span');
    s.className = 'flota';
    s.textContent = (cantidad > 0 ? '+' : '-') + euros(Math.abs(cantidad));
    a.append(s);
    setTimeout(() => s.remove(), 1200);
  }
  function confeti(n) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.className = 'confeti';
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = ['#1f74e8', '#e3222b', '#ffcf14', '#fff', '#2fd05a'][i % 5];
      document.body.append(p);
      p.animate([{ transform: 'none' }, { transform: `translate(${(Math.random() - 0.5) * 160}px, 105vh) rotate(${Math.random() * 900}deg)` }],
        { duration: 1700 + Math.random() * 1500, delay: Math.random() * 500, easing: 'cubic-bezier(.3,.2,.7,1)', fill: 'backwards' });
      setTimeout(() => p.remove(), 3800);
    }
  }

  // ---------- Pintar ----------
  function pintar() {
    if (!motor) return;
    pintarAtriles();
    pintarPista();
    pintarProgreso();
    $('mensaje').textContent = motor.mensaje || '';
    pintarFlechas();
    pintarAcciones();
    pintarTeclado();
    programar();
    avisar();
  }
  function pintarProgreso() {
    const r = motor.rondaActual;
    $('progreso').textContent = `${motor.ronda + 1} de ${motor.rondas.length}: ${r.titulo}`;
  }
  function pintarPista() {
    $('categoria').textContent = motor.panel.categoria;
    $('textoPista').textContent = motor.panel.pista;
    const r = motor.rondaActual;
    const o = $('valor');
    o.hidden = !(r.variante === 'bote' || r.variante === 'decreciente');
    if (r.variante === 'bote') o.textContent = 'Bote ' + euros(motor.bote);
    if (r.variante === 'decreciente') o.textContent = euros(r.valor);
  }
  function pintarPanel() {
    const p = $('panel');
    p.textContent = '';
    escrito = null;
    errata = -1;
    let i = 0;
    RDS.FILAS.forEach((ancho) => {
      const fila = document.createElement('div');
      fila.className = 'fila';
      for (let c = 0; c < ancho; c++) {
        const d = document.createElement('div');
        d.className = 'casilla';
        d.dataset.i = i++;
        fila.append(d);
      }
      p.append(fila);
    });
    motor.panel.celdas.forEach((_, k) => pintarCasilla(k));
  }
  function pintarCasilla(i, nueva = false) {
    const c = motor.panel.celdas[i];
    const d = $('panel').querySelector(`[data-i="${i}"]`);
    d.className = 'casilla ' + (c.tipo === 'vacia' ? '' : c.tipo);
    if (c.verde && !motor.panel.resuelto) d.classList.add('verde');
    if (nueva) d.classList.add('nueva');
    d.textContent = c.visible ? c.caracter : '';
    if (escrito && !c.visible && c.tipo === 'letra') {
      d.textContent = escrito.get(i) || '';
      d.classList.toggle('escrita', escrito.has(i));
      d.classList.toggle('errata', i === errata);
      d.classList.toggle('cursor', errata < 0 && i === hueco());
    }
  }
  function pintarFlechas() {
    const colectivo = ['preparados', 'velocidad', 'finPanel', 'finParte', 'finPrograma'].includes(motor.fase) && motor.rondaActual.tipo !== 'final';
    document.querySelectorAll('.flecha').forEach((f, i) => f.classList.toggle('activa', !colectivo && i === motor.turno));
  }
  // Con móviles de mando, o jugando en uno, los pulsadores no llevan letras.
  const conTeclado = () => !alCambiar && matchMedia('(hover: hover) and (pointer: fine)').matches;
  function pintarAtriles() {
    const caja = $('atriles');
    const f = motor.fase;
    const enVelocidad = f === 'velocidad' || (f === 'preparados' && motor.rondaActual.tipo === 'velocidad');
    const sinTurno = enVelocidad || ['finPanel', 'finParte', 'finPrograma'].includes(f);
    const usables = motor.actual.maquina ? [] : motor.usables();
    motor.jugadores.forEach((j, i) => {
      let a = caja.children[i];
      if (!a) {
        a = document.createElement('div');
        a.addEventListener('pointerdown', () => pulsar(i));
        caja.append(a);
      }
      const bloqueado = enVelocidad && motor.rondaActual.bloqueados.includes(i);
      a.className = `atril ${COLORES[i]}${i !== 1 ? ' lateral' : ''}`;
      if (!sinTurno) a.classList.add(i === motor.turno ? 'activo' : 'inactivo');
      if (bloqueado) a.classList.add('inactivo');
      if (enVelocidad && !bloqueado && !j.maquina) a.classList.add('pulsable');
      const flotantes = [...a.querySelectorAll('.flota')];
      a.textContent = '';
      const linea = (clase, texto) => { const s = document.createElement('span'); s.className = clase; s.textContent = texto; a.append(s); };
      linea('nombre', j.nombre);
      // En velocidad el atril es el pulsador: con teclado dice su tecla; en el móvil va liso.
      if (!enVelocidad) linea('marcador', euros(j.marcador));
      else if (conTeclado() && !j.maquina) linea('marcador', 'Tecla ' + TECLAS_PULSADOR[i]);
      linea('total', 'Total ' + euros(j.total) + (j.coche ? ' y coche' : ''));
      const g = document.createElement('span');
      g.className = 'gajos';
      j.gajos.forEach((x) => {
        const b = ficha(x);
        b.textContent = nombreFicha(x);
        b.title = RDS.NOMBRES[x.tipo] + (x.nombre ? `: ${x.nombre}, ${euros(x.valor)} si resuelve` : '');
        if (i === motor.turno && usables.includes(x.tipo) && !g.querySelector(`.usable[data-tipo="${x.tipo}"]`)) {
          b.classList.add('usable');
          b.tabIndex = 0;
          b.addEventListener('click', () => actuar(() => motor.usarGajo(x.tipo)));
        }
        g.append(b);
      });
      a.append(g, ...flotantes);
    });
  }

  function boton(texto, alPulsar, { principal = false, nota = '', clase = '', jugador = null } = {}) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `boton ${principal ? 'principal' : ''} ${clase}`;
    b.textContent = texto;
    if (jugador !== null) b.dataset.jugador = jugador;
    if (nota) { const s = document.createElement('small'); s.textContent = nota; b.append(s); }
    b.addEventListener('click', alPulsar);
    $('acciones').append(b);
    return b;
  }
  function pintarAcciones() {
    const m = motor;
    const caja = $('acciones');
    caja.textContent = '';
    const rivales = () => m.jugadores.filter((j) => j.indice !== m.turno);
    if (m.fase === 'preparados') return void boton(m.rondaActual.tipo === 'crono' ? 'Arranca el crono' : 'Que salgan las letras', arrancar, { principal: true });
    if (m.fase === 'finPanel') {
      const s = m.rondas[m.ronda + 1];
      return void boton(s && s.tipo === 'final' ? 'A la ruleta final' : 'Siguiente panel', () => { detenerTodo(); actuar(() => { m.siguienteRonda(); if (m.rondaActual.tipo === 'final') ruleta.dibujarSobres(m.final.sobres.length, m.final.sobres.indexOf('coche')); }); }, { principal: true });
    }
    if (m.fase === 'finParte') return void boton('Siguiente panel', () => actuar(() => m.continuarParte()), { principal: true });
    if (m.fase === 'finPrograma') return void pintarPodio();
    if (m.fase === 'empiezo') {
      const humanos = m.candidatos.filter((i) => !m.jugadores[i].maquina);
      if (!humanos.length) return undefined;
      humanos.forEach((i) => boton(`Empieza ${m.jugadores[i].nombre}`, () => actuar(() => m.usarEmpiezo(i)), { clase: COLORES[i], jugador: i }));
      return void boton('Nadie lo usa', () => actuar(() => m.usarEmpiezo(null)));
    }
    if (m.actual.maquina) return undefined;
    switch (m.fase) {
      case 'turno':
        if (m.puedeTirar) boton('Tirar de la ruleta', tirar, { principal: true });
        if (m.quedanVocales) {
          boton('Comprar vocal', () => { pidiendoVocal = !pidiendoVocal; pintarTeclado(); avisar(); }, { nota: m.puedeComprar ? 'Cuesta 50 €' : 'Hacen falta 50 €' }).disabled = !m.puedeComprar;
        }
        boton('Resolver', empezarAResolver, { principal: !m.puedeTirar });
        if (!m.puedeTirar && !m.puedeComprar) boton('Paso', () => actuar(() => m.rendirse()));
        break;
      case 'expres': case 'crono': case 'finalReloj':
        boton('Resolver', empezarAResolver, { principal: true });
        if (m.fase === 'crono' && m.rondaActual.dicha) boton('Paso', () => actuar(() => m.pasoCrono()));
        break;
      case 'dar': case 'robar':
        rivales().forEach((j) => boton(j.nombre, () => actuar(() => (m.fase === 'dar' ? m.darA(j.indice) : m.robarA(j.indice))), { clase: COLORES[j.indice], nota: `${euros(j.marcador)}${j.gajos.length ? `, ${j.gajos.length} gajo${j.gajos.length > 1 ? 's' : ''}` : ''}` }));
        if (m.fase === 'robar') boton('Mejor no', () => actuar(() => m.robarA(null)));
        break;
      case 'ofertaExpres':
        boton('Afrontar el Exprés', () => actuar(() => m.decidirExpres(true)), { principal: true });
        boton('No, sigo tirando', () => actuar(() => m.decidirExpres(false)));
        break;
      case 'comodin':
        boton('Usar comodín', () => actuar(() => m.decidirComodin(true)), { principal: true });
        boton('Guardarlo', () => actuar(() => m.decidirComodin(false)));
        break;
      case 'elegir': m.rondaActual.opciones.forEach((o, i) => boton(o.categoria, () => actuar(() => m.elegirTema(i)), { principal: true })); break;
      case 'pregunta': m.opciones.forEach((o) => boton(o, () => actuar(() => m.responderPregunta(o)))); break;
      case 'enigma': m.opciones.forEach((o) => boton(o, () => actuar(() => m.responderEnigma(o)))); break;
      case 'finalAyuda':
        COLORES.forEach((c, i) => { boton(m.final.abiertas.includes(i) ? 'Abierto' : 'Sobre ' + c, () => actuar(() => m.elegirAyuda(i)), { clase: 'sobre ' + c }).disabled = m.final.abiertas.includes(i); });
        break;
      case 'finalRuleta': boton('Girar la ruleta final', girarFinal, { principal: true }); break;
      case 'escribiendo':
        if (ajustes.modo === 'voz') {
          const ver = boton('Mantén pulsado para ver la solución', () => {}, { nota: 'Solo el presentador', clase: 'secreto' });
          const texto = ver.firstChild.textContent;
          const mostrar = (e) => { e.preventDefault(); ver.firstChild.textContent = RDS.limpiar(m.panel.texto); };
          const ocultar = () => { ver.firstChild.textContent = texto; };
          ver.addEventListener('pointerdown', mostrar);
          ['pointerup', 'pointerleave', 'pointercancel'].forEach((x) => ver.addEventListener(x, ocultar));
          boton('Correcto', () => cerrarResolucion(true), { principal: true });
          boton('Incorrecto', () => cerrarResolucion(false));
        }
        break;
      default: break;
    }
    return undefined;
  }
  function pintarPodio() {
    const orden = [...motor.jugadores].sort((a, b) => b.total + (b.coche ? 1e5 : 0) - a.total - (a.coche ? 1e5 : 0));
    const p = document.createElement('ol');
    p.className = 'podio';
    orden.forEach((j, i) => {
      const li = document.createElement('li');
      li.className = COLORES[j.indice];
      const nombre = document.createElement('span');
      nombre.textContent = `${i + 1}. ${j.nombre}`;
      const total = document.createElement('b');
      total.textContent = euros(j.total);
      li.append(nombre, total);
      const extra = j.coche ? 'y un coche' : j.consolacion ? 'de consolación' : '';
      if (extra) li.append(extra);
      p.append(li);
    });
    $('acciones').append(p);
    const datos = motor.jugadores.map((j) => ({ nombre: j.nombre, maquina: j.maquina }));
    boton('Otro programa', () => { detenerTodo(); frases.cargar(); empezar(datos); }, { principal: true });
    boton('Volver al inicio', salir);
  }

  // ---------- Teclado de letras ----------
  const teclas = new Map();
  for (const l of ALFABETO) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tecla' + (RDS.VOCALES.includes(l) ? ' vocal' : '');
    b.textContent = l;
    b.addEventListener('click', () => letra(l));
    teclas.set(l, b);
    $('teclado').append(b);
  }
  // ¿Se puede decir esta letra ahora mismo?
  function admite(l) {
    const m = motor;
    if (!m || ocupado) return false;
    if (m.fase === 'escribiendo') return !m.actual.maquina && ajustes.modo === 'escribir';
    if (m.actual.maquina || m.panel.dichas.includes(l)) return false;
    const vocal = RDS.VOCALES.includes(l);
    switch (m.fase) {
      case 'turno': return vocal && m.puedeComprar;
      case 'consonante': case 'doble': return !vocal;
      case 'expres': return !vocal || m.puedeComprar;
      case 'crono': return !m.rondaActual.dicha;
      case 'finalLetras': return !m.final.pedidas.includes(l) && (vocal ? m.final.vocales > 0 : m.final.consonantes > 0);
      default: return false;
    }
  }
  function pintarTeclado() {
    const escribiendo = motor.fase === 'escribiendo';
    const util = !(['finPanel', 'finParte', 'finPrograma', 'preparados', 'velocidad', 'pregunta', 'enigma', 'elegir', 'empiezo', 'finalAyuda', 'finalRuleta'].includes(motor.fase)
      || (escribiendo && ajustes.modo === 'voz'));
    $('teclado').hidden = !util;
    $('plato').classList.toggle('en-turno', motor.fase === 'turno');
    // Mientras no haga falta decir una letra, el sitio del teclado es para la ruleta.
    $('plato').classList.toggle('gran-ruleta', !util || motor.actual.maquina || (motor.fase === 'turno' && !pidiendoVocal) || document.documentElement.classList.contains('tele'));
    $('teclado').classList.toggle('vocales', pidiendoVocal);
    teclas.forEach((b, l) => {
      b.disabled = !admite(l);
      b.classList.toggle('dicha', !escribiendo && (motor.panel.dichas.includes(l) || !!(motor.final && motor.final.pedidas.includes(l))));
    });
  }
  function letra(l) {
    if (!admite(l)) return;
    const m = motor;
    if (m.fase === 'escribiendo') return teclear(l);
    const vocal = RDS.VOCALES.includes(l);
    actuar(() => {
      if (m.fase === 'crono') return m.letraCrono(l);
      if (m.fase === 'finalLetras') return m.decirLetraFinal(l);
      return vocal ? m.comprarVocal(l) : m.decirConsonante(l);
    });
  }

  // ---------- Ruleta: se ve entera, se coge fuerza y se suelta ----------
  // La fuerza orienta el tiro, pero no se enseña dónde caerá: vaivén (ms) e imprecisión (grados).
  const TIRO = { normal: { total: 24, periodo: 2600, error: 45 }, final: { periodo: 2400, error: 45 } };
  let tiro = null;
  function tirar() { abrirTiro(false); }
  function girarFinal() { abrirTiro(true); }
  function abrirTiro(final) {
    if (ocupado || !motor || tiro) return;
    tiro = { ...(final ? { ...TIRO.final, total: motor.final.sobres.length } : TIRO.normal), final, jugador: motor.turno, fuerza: 0, cargando: false, soltado: false };
    const deMaquina = motor.actual.maquina;
    $('lanzador').hidden = false;
    $('lanzador').className = 'lanzador ' + COLORES[motor.turno];
    $('botonLanzar').hidden = deMaquina;
    $('botonVolver').hidden = deMaquina || final;
    $('fuerza').style.transform = 'scaleX(0)';
    textoTiro(deMaquina ? `Tira ${motor.actual.nombre}.` : `${motor.actual.nombre}, mantén pulsado${alCambiar ? ' en el móvil' : ''}. ${final ? 'El gajo dorado es el bote. ' : ''}Suelta con la fuerza que quieras.`);
    pintarFlechas();
    encuadrar();
    $('plato').classList.add('lanzando');
    avisar();
    if (deMaquina) {
      const mio = tiro;
      setTimeout(() => { if (tiro === mio) cargar(); }, 700);
      setTimeout(() => { if (tiro === mio) soltar(); }, 1100 + Math.random() * 1700);
    } else $('botonLanzar').focus({ preventScroll: true });
  }
  function textoTiro(t) { $('lanzTexto').textContent = t; }
  function marcar() {
    $('fuerza').style.transform = `scaleX(${tiro.fuerza})`;
  }
  function cargar() {
    if (!tiro || tiro.cargando || tiro.soltado) return;
    const mio = tiro;
    mio.cargando = true;
    mio.inicio = performance.now();
    $('lanzador').classList.add('cargando');
    const cuadro = () => {
      if (tiro !== mio || mio.soltado) return;
      mio.fuerza = RDS.onda(performance.now() - mio.inicio, mio.periodo);
      marcar();
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  }
  // Desde el móvil llega cuánto tiempo se mantuvo pulsado: así la red no estropea la puntería.
  function soltar(ms) {
    if (!tiro || tiro.soltado || (!tiro.cargando && ms === undefined)) return;
    lanzar(RDS.onda(ms === undefined ? performance.now() - tiro.inicio : ms, tiro.periodo));
  }
  function lanzar(fuerza) {
    const mio = tiro;
    const m = motor;
    mio.fuerza = fuerza;
    mio.soltado = true;
    marcar();
    $('botonLanzar').hidden = true;
    $('botonVolver').hidden = true;
    actuar(async () => {
      const d = ruleta.calcular(mio);
      const gajo = mio.final ? { tipo: m.final.sobres[m.girarFinal(d.indice)] === 'coche' ? 'bote' : 'sobre' } : m.tirar(d.indice, d.sub).gajo;
      textoTiro('Gira la ruleta...');
      avisar();
      await espera(260);
      await ruleta.rodar(d.giro, mio.total, () => RDS.sonido.tocar('clic'));
      if (motor !== m) return;
      textoTiro(gajo.tipo === 'cifra' ? euros(gajo.valor) : gajo.tipo === 'sobre' ? 'Sobre cerrado' : RDS.NOMBRES[gajo.tipo]);
      $('lanzador').classList.add('resultado');
      acercar(mio.jugador);
      if (gajo.tipo === 'bote') { RDS.sonido.tocar('gana'); confeti(40); }
      await espera(1900);
      if (motor !== m) return;
      cerrarTiro();
      await espera(420);
      if (motor !== m) return;
      if (mio.final) m.aterrizarFinal(); else m.aterrizar();
    });
  }
  function cerrarTiro() {
    if (!tiro) return;
    tiro = null;
    $('plato').classList.remove('lanzando');
    $('lanzador').hidden = true;
    avisar();
  }
  // Lleva el disco desde el foso hasta el centro, al tamaño en que cabe entero con sus flechas.
  function encuadrar() {
    const foso = $('foso').getBoundingClientRect();
    const lado = $('disco').offsetWidth;
    const [an, al] = [document.documentElement.clientWidth, innerHeight];
    const tumbado = an > al;
    const barra = tumbado ? Math.min(Math.max(an * 0.27, 230), 520) : 0;
    const pie = tumbado ? 0 : Math.max(al * 0.25, 186);
    // El conjunto mide de alto 1,06 veces el disco porque las flechas sobresalen por abajo.
    const visto = Math.min((al - pie - 10) / 1.06, an - barra - 8);
    const cx = tumbado ? (an - barra) / 2 : an / 2;
    const cy = (al - pie - visto * 1.06) / 2 + visto / 2;
    const x0 = foso.left + foso.width / 2;
    const y0 = foso.bottom - lado * 0.5205;
    const p = $('plato').style;
    p.setProperty('--dx', cx - x0 + 'px');
    p.setProperty('--dy', cy - y0 + 'px');
    p.setProperty('--escala', visto / lado);
    p.setProperty('--ladeo', '0deg');
    plano = { x: cx - x0, y: cy - y0, alto: tumbado ? al : al - pie, medio: cy, visto, lado };
    const l = $('lanzador').style;
    if (tumbado) { l.left = cx + visto / 2 + 'px'; l.right = '0'; l.top = '0'; l.height = al + 'px'; } else { l.left = '0'; l.right = '0'; l.top = al - pie + 'px'; l.height = pie + 'px'; }
  }
  let plano = null;
  // Al parar, la cámara se acerca al gajo que señala la flecha y lo pone derecho.
  function acercar(jugador) {
    const zoom = 2.1;
    const p = $('plato').style;
    p.setProperty('--dx', plano.x + 'px');
    p.setProperty('--dy', plano.y + plano.alto / 2 - plano.medio - plano.visto * zoom * 0.385 + 'px');
    p.setProperty('--ladeo', 180 - RDS.FLECHAS[jugador] + 'deg');
    p.setProperty('--escala', (plano.visto / plano.lado) * zoom);
  }
  window.addEventListener('resize', () => { if (tiro) { encuadrar(); if ($('lanzador').classList.contains('resultado')) acercar(tiro.jugador); } });
  // Se puede coger fuerza con el botón o agarrando la propia ruleta.
  for (const id of ['botonLanzar', 'disco']) {
    $(id).addEventListener('pointerdown', (e) => {
      if (!tiro || tiro.soltado || motor.actual.maquina) return;
      e.preventDefault();
      if (e.pointerId !== undefined) { try { $(id).setPointerCapture(e.pointerId); } catch { /* evento simulado */ } }
      cargar();
    });
    ['pointerup', 'pointercancel'].forEach((t) => $(id).addEventListener(t, () => { if (tiro && !motor.actual.maquina) soltar(); }));
    $(id).addEventListener('contextmenu', (e) => e.preventDefault());
  }
  $('botonVolver').addEventListener('click', () => { cerrarTiro(); pintar(); });
  document.addEventListener('keydown', (e) => {
    if (!tiro || motor.actual.maquina || (e.key !== ' ' && e.key !== 'Enter') || document.activeElement === $('botonVolver')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) cargar();
  });
  document.addEventListener('keyup', (e) => { if (tiro && !motor.actual.maquina && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); soltar(); } });

  // ---------- Pruebas de velocidad ----------
  function arrancar() {
    if (motor.rondaActual.tipo === 'crono') return actuar(() => motor.empezarCrono());
    return actuar(() => motor.empezarVelocidad());
  }
  function pasoVelocidad() {
    if (ocupado || !motor || motor.fase !== 'velocidad') return;
    const palabra = motor.rondaActual.variante === 'palabra';
    cola = [];
    const i = motor.destaparSiguiente();
    if (i === null) { const resto = cola; actuar(() => { cola = resto; }); return; }
    cola = [];
    if (palabra) {
      const d = $('panel').querySelector(`[data-i="${i}"]`);
      d.textContent = motor.panel.celdas[i].caracter;
      d.classList.add('nueva');
      setTimeout(() => { if (motor && !motor.panel.celdas[i].visible && !escrito) { d.textContent = ''; d.classList.remove('nueva'); } }, 750);
    } else pintarCasilla(i, true);
    RDS.sonido.tocar('destape');
    pintarPista();
    const lanzado = motor.jugadores.find((j) => j.maquina && !motor.rondaActual.bloqueados.includes(j.indice) && maquina.quierePulsar(j.indice));
    if (lanzado) { bucle = setTimeout(() => pulsar(lanzado.indice, true), 350); return; }
    // Antes de la última letra se deja un rato más para pulsar.
    bucle = setTimeout(pasoVelocidad, palabra ? 900 : motor.ocultas().length === 1 ? 4000 : 1000);
  }
  let pulsoPendiente = null; // quien pulsa mientras se anima algo no pierde el toque
  let guardia = 0; // hasta cuándo se ignoran las teclas que sobran de aporrear el pulsador
  let topeGuardia = 0;
  function pulsar(j, esMaquina = false) {
    if (!motor || motor.fase !== 'velocidad' || motor.jugadores[j].maquina !== esMaquina) return;
    if (motor.rondaActual.bloqueados.includes(j) || !motor.ocultas().length) return;
    if (ocupado) { if (!esMaquina && pulsoPendiente === null) pulsoPendiente = j; return; }
    RDS.sonido.tocar('pulsador');
    actuar(() => { motor.pulsar(j); prepararEscritura(); }).then(() => { guardia = performance.now() + 600; topeGuardia = guardia + 1500; });
  }

  // ---------- Resolver ----------
  function empezarAResolver() {
    aparcado = ['crono', 'expres', 'finalReloj'].includes(motor.fase) ? { clave: reloj.clave, resta: reloj.resta } : null;
    actuar(() => { motor.iniciarResolucion(); prepararEscritura(); });
  }
  function prepararEscritura() {
    escrito = motor.actual.maquina || ajustes.modo === 'voz' ? null : new Map();
    motor.panel.celdas.forEach((_, i) => pintarCasilla(i));
  }
  const huecos = () => motor.panel.celdas.map((c, i) => i).filter((i) => motor.panel.celdas[i].tipo === 'letra' && !motor.panel.celdas[i].visible);
  function hueco() { const i = huecos().find((k) => !escrito.has(k)); return i === undefined ? -1 : i; }
  function teclear(l) {
    const i = hueco();
    if (i < 0) return;
    escrito.set(i, l);
    if (l !== motor.panel.celdas[i].base) return void equivocarse(i, l);
    huecos().forEach((k) => pintarCasilla(k));
    avisar();
    if (hueco() < 0) {
      const texto = motor.panel.celdas.map((c, k) => (c.tipo === 'vacia' ? '' : c.visible ? c.caracter : escrito.get(k))).join('');
      cerrarResolucion(texto);
    }
  }
  // Una letra mal puesta es un fallo al momento: se enseña en rojo y se acaba el intento.
  const CASTIGO_FINAL = 3; // segundos que cuesta fallar en la final
  function equivocarse(i, l) {
    errata = i;
    actuar(async () => {
      const m = motor;
      huecos().forEach((k) => pintarCasilla(k));
      $('mensaje').textContent = `Error: la ${l} no va ahí.`;
      RDS.sonido.tocar('fallo');
      avisar();
      await espera(1300);
      if (motor !== m) return;
      escrito = null;
      errata = -1;
      m.resultado(false);
      cola = cola.filter((e) => e.tipo !== 'fallo'); // ya ha sonado
      m.panel.celdas.forEach((_, k) => pintarCasilla(k));
      restaurarReloj();
      if (m.fase === 'finalReloj') {
        reloj.resta -= CASTIGO_FINAL;
        if (reloj.resta <= 0) { reloj.quitar(); m.tiempoAgotado(); }
      }
    });
  }
  function cerrarResolucion(valor) {
    actuar(() => {
      escrito = null;
      if (typeof valor === 'string') motor.resolver(valor); else motor.resultado(valor);
      if (!motor.panel.resuelto) motor.panel.celdas.forEach((_, i) => pintarCasilla(i));
      restaurarReloj();
    });
  }
  // Tras escribir, el reloj general sigue por donde iba.
  function restaurarReloj() {
    reloj.quitar();
    if (aparcado) { reloj.clave = aparcado.clave; reloj.resta = aparcado.resta; aparcado = null; }
  }

  // ---------- Relojes y máquinas según la fase ----------
  function programar() {
    const m = motor;
    const f = m.fase;
    // Si el tiempo se acaba con la ruleta ya en la mano, sale el tiro tal y como esté.
    const agotar = () => (tiro ? lanzar(tiro.fuerza) : actuar(() => { m.tiempoAgotado(); }));
    if (f === 'expres') reloj.usar('expres' + m.ronda, SEGUNDOS_EXPRES, agotar);
    else if (f === 'crono') {
      if (m.rondaActual.ultima) reloj.quitar();
      else reloj.usar('crono' + m.ronda, SEGUNDOS_CRONO, () => actuar(() => m.ultimaCrono()));
    }
    else if (f === 'finalReloj') reloj.usar('final', m.final.segundos, agotar);
    else if (f === 'escribiendo' && !m.actual.maquina && ajustes.modo === 'escribir') {
      const segundos = Math.round(ajustes.ritmo === 'calma' ? 25 + huecos().length * 3 : 15 + huecos().length * 1.5);
      reloj.usar('escribir', segundos, () => cerrarResolucion(false));
    } else if (f === 'escribiendo' && !m.actual.maquina) {
      // En voz alta decide quien juzga; al llegar a cero solo se avisa.
      reloj.usar('voz', SEGUNDOS_VOZ[ajustes.ritmo], () => {
        $('mensaje').textContent = `Tiempo. ¿Ha acertado ${m.actual.nombre}?`;
        RDS.sonido.tocar('fallo');
        avisar();
      });
    } else if (['turno', 'consonante', 'doble'].includes(f) && ajustes.ritmo === 'reloj' && !m.actual.maquina) {
      reloj.usar(`jugada${contadorJugadas++}`, SEGUNDOS_TURNO, agotar);
    } else reloj.quitar();
    if (f === 'crono' && !m.actual.maquina) {
      const { dicha, ultima } = m.rondaActual;
      relojLetra.rotulo = dicha ? 'Resolver ' : 'Letra ';
      relojLetra.usar(`letra${m.ronda}-${m.turno}-${!!ultima}-${!!dicha}`, (dicha ? SEGUNDOS_DECIDIR : SEGUNDOS_LETRA)[ajustes.ritmo], () => actuar(() => m.sinLetra()));
    }
    else relojLetra.quitar();
    pintarPista();
    const pendiente = pulsoPendiente;
    pulsoPendiente = null;
    if (f === 'velocidad') {
      if (pendiente !== null) bucle = setTimeout(() => pulsar(pendiente), 0);
      else bucle = setTimeout(pasoVelocidad, 700);
      return;
    }
    if (f === 'empiezo') {
      if (m.candidatos.every((i) => m.jugadores[i].maquina)) automata = setTimeout(() => actuar(() => m.usarEmpiezo(m.candidatos[0])), 1200);
      return;
    }
    if (['preparados', 'finPanel', 'finParte', 'finPrograma'].includes(f) || !m.actual.maquina) return;
    automata = setTimeout(jugarMaquina, f === 'escribiendo' ? 1500 : f === 'crono' && m.rondaActual.dicha ? 500 : 1100);
  }
  let contadorJugadas = 0;
  function jugarMaquina() {
    if (!motor || ocupado) return;
    const m = motor;
    if (m.fase === 'escribiendo') return void cerrarResolucion(maquina.acierta());
    const paso = maquina.decidir();
    if (!paso) return;
    const [accion, x] = paso;
    if (accion === 'tirar') return void tirar();
    if (accion === 'girarFinal') return void girarFinal();
    if (accion === 'resolver') return void empezarAResolver();
    if (accion === 'rendirse') return; // espera a que se agote el reloj
    const hacer = {
      consonante: () => m.decirConsonante(x), vocal: () => m.comprarVocal(x), letra: () => m.letraCrono(x), paso: () => m.pasoCrono(), usar: () => m.usarGajo(x),
      expres: () => m.decidirExpres(x), comodin: () => m.decidirComodin(x), dar: () => m.darA(x), robar: () => m.robarA(x), tema: () => m.elegirTema(x),
      pregunta: () => m.responderPregunta(x), enigma: () => m.responderEnigma(x), ayuda: () => m.elegirAyuda(x), letraFinal: () => m.decirLetraFinal(x),
    };
    actuar(async () => {
      if (typeof x === 'string' && x.length === 1) { $('mensaje').textContent = `${m.actual.nombre} dice: la ${x}.`; await espera(700); }
      hacer[accion]();
    });
  }

  // ---------- Teclado físico ----------
  document.addEventListener('keydown', (e) => {
    if (!motor || tiro || $('reglas').open || e.ctrlKey || e.altKey || e.metaKey || $('plato').hidden) return;
    if (performance.now() < guardia) { guardia = Math.min(performance.now() + 400, topeGuardia); return; }
    if (e.repeat) return;
    const t = e.key.toUpperCase();
    if (motor.fase === 'velocidad') {
      const j = TECLAS_PULSADOR.indexOf(t);
      if (j >= 0) pulsar(j);
      return;
    }
    if (t === 'ENTER' || t === ' ') {
      if (document.activeElement && document.activeElement.closest('button')) return;
      const b = $('acciones').querySelector('.principal');
      if (b && !ocupado && motor.fase !== 'escribiendo') { e.preventDefault(); b.click(); }
      return;
    }
    if (t.length !== 1 || !RDS.esLetra(t)) return;
    const l = RDS.base(t);
    // En el turno, una vocal del teclado físico solo se compra si antes se pide comprar.
    if (motor.fase === 'turno' && !pidiendoVocal) return;
    letra(l);
  });
  // ---------- Puerta para la tele: qué se ve y qué se puede hacer ----------
  const COLECTIVAS = ['preparados', 'finPanel', 'finParte', 'finPrograma'];
  // Resumen de la partida para pintar los mandos de los móviles.
  function estado() {
    if (!motor || !motor.panel) return { enJuego: false };
    const m = motor;
    const f = m.fase;
    const parado = ocupado || !!(tiro && tiro.soltado);
    const usables = parado || tiro || m.actual.maquina ? [] : m.usables();
    const escribiendo = f === 'escribiendo';
    const voz = escribiendo && ajustes.modo === 'voz';
    return {
      enJuego: true, fase: f, ocupado: parado, turno: m.turno, colectiva: COLECTIVAS.includes(f), voz,
      mensaje: $('mensaje').textContent, progreso: $('progreso').textContent, categoria: m.panel.categoria, pista: m.panel.pista,
      reloj: $('indicador').hidden ? '' : $('indicador').textContent, apura: $('indicador').classList.contains('apura'),
      relojLetra: $('relojLetra').hidden ? '' : $('relojLetra').textContent, apuraLetra: $('relojLetra').classList.contains('apura'),
      jugadores: m.jugadores.map((j, i) => ({
        nombre: j.nombre, maquina: j.maquina, marcador: euros(j.marcador), total: euros(j.total) + (j.coche ? ' y coche' : ''),
        bloqueado: f === 'velocidad' && m.rondaActual.bloqueados.includes(i),
        gajos: j.gajos.map((g) => { const x = ficha(g); return { tipo: g.tipo, texto: nombreFicha(g), fondo: x.style.getPropertyValue('--fondo'), tinta: x.style.getPropertyValue('--tintaf'), usable: i === m.turno && usables.includes(g.tipo) }; }),
      })),
      acciones: parado || tiro ? [] : [...$('acciones').querySelectorAll('button:not(.secreto)')].map((b) => ({
        texto: b.firstChild.textContent, nota: b.querySelector('small') ? b.querySelector('small').textContent : '', clase: b.className, apagado: b.disabled, jugador: b.dataset.jugador === undefined ? null : Number(b.dataset.jugador),
      })),
      teclado: $('teclado').hidden || tiro ? null : { vocales: pidiendoVocal, admitidas: ALFABETO.split('').filter(admite).join(''), dichas: escribiendo ? '' : ALFABETO.split('').filter((l) => m.panel.dichas.includes(l) || (m.final && m.final.pedidas.includes(l))).join('') },
      tiro: tiro && !tiro.soltado ? { periodo: tiro.periodo, final: tiro.final } : null,
      linea: escribiendo && !voz && escrito ? RDS.lineaPanel(m.panel.celdas, escrito) : '',
      solucion: voz ? RDS.limpiar(m.panel.texto) : '',
      // Chuleta de quien presenta: la tele solo se la manda a esa persona.
      chuleta: { solucion: m.panel.texto ? RDS.limpiar(m.panel.texto) : '', respuesta: f === 'enigma' ? m.rondaActual.enigma.respuesta : f === 'pregunta' ? m.panel.respuesta : '' },
    };
  }
  RDS.app = {
    estado,
    alCambiar(f) { alCambiar = f; },
    empezar(jugadores, nuevos) { ajustes = nuevos; detenerTodo(); cerrarTiro(); empezar(jugadores); },
    // Se comprueba el texto por si el botón ya no es el que se veía en el móvil.
    accion(i, texto) { const b = $('acciones').querySelectorAll('button:not(.secreto)')[i]; if (b && !ocupado && !tiro && !b.disabled && b.firstChild.textContent === texto) b.click(); },
    // Se puede pasar a viva voz (o volver a escribir) con el programa en marcha.
    modo(nuevo) {
      if (ajustes.modo === nuevo) return;
      ajustes.modo = nuevo;
      if (!motor) return;
      if (motor.fase === 'escribiendo') prepararEscritura();
      if (!ocupado) pintar();
    },
    letra(l) { if (teclas.has(l) && !tiro) letra(l); },
    pulsar(j) { pulsar(j); },
    gajo(tipo) { if (motor && !ocupado && !tiro && motor.usables().includes(tipo)) actuar(() => motor.usarGajo(tipo)); },
    cargar() { if (tiro && !motor.actual.maquina) cargar(); },
    soltar(ms) { if (tiro && !motor.actual.maquina) soltar(ms); },
    volver() { if (tiro && !tiro.soltado && !tiro.final) { cerrarTiro(); pintar(); } },
    // Un móvil coge o suelta un atril con el programa ya en marcha.
    relevo(i, { nombre, maquina: automatico }) {
      if (!motor) return;
      const j = motor.jugadores[i];
      if (nombre) j.nombre = nombre;
      const cambia = j.maquina !== automatico;
      j.maquina = automatico;
      if (!ocupado && !tiro) { if (cambia) { clearTimeout(automata); clearTimeout(bucle); pintar(); } else { pintarAtriles(); avisar(); } }
    },
  };

  window.addEventListener('beforeunload', (e) => { if (motor && motor.fase !== 'finPrograma') e.preventDefault(); });
})();
