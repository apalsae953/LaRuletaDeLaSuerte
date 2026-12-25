// Modo tele: esta pantalla lleva la partida y los móviles hacen de mando.
(function () {
  const RDS = window.RDS;
  const app = RDS.app;
  const $ = (id) => document.getElementById(id);
  const COLORES = ['azul', 'rojo', 'amarillo'];
  const POR_DEFECTO = ['Azul', 'Rojo', 'Amarillo'];
  const moviles = new Map(); // id -> { atriles, conectado, n }
  const nombres = ['', '', ''];
  let ajustes = { programa: 'corto', modo: 'escribir', ritmo: 'reloj' };
  let enlace = null;
  let pendiente = false;
  let rev = 0;

  const duenyo = (i) => { for (const [id, m] of moviles) if (m.conectado && m.atriles.includes(i)) return id; return null; };
  const sentados = () => [0, 1, 2].filter((i) => duenyo(i) !== null);

  const presentador = () => [...moviles.values()].find((m) => m.conectado && m.presenta) || null;

  // ---------- Entrar y salir de la sala ----------
  let casa = null; // datos del servidor de casa, si lo hay
  let abriendo = false;
  function codigoNuevo() {
    const letras = 'ABCDEFGHJKLMNPRSTUVWXYZ';
    const azar = crypto.getRandomValues(new Uint32Array(4));
    const sala = [...azar].map((n) => letras[n % letras.length]).join('');
    sessionStorage.setItem('rds.sala', sala);
    return sala;
  }
  async function abrirSala() {
    if (enlace || abriendo) return;
    if (location.protocol === 'file:') { $('sinServidor').showModal(); return; }
    abriendo = true;
    casa = await RDS.buscarCasa();
    document.documentElement.classList.add('tele');
    $('portada').hidden = true;
    $('sala').hidden = false;
    $('consejoSala').textContent = casa ? 'Tele y móviles, en la misma wifi. Los atriles libres los lleva la máquina.' : 'Mejor si todos estáis en la misma wifi. Los atriles libres los lleva la máquina.';
    await conectar(sessionStorage.getItem('rds.sala') || codigoNuevo());
    abriendo = false;
    RDS.mantenerDespierto();
    app.alCambiar(cambio);
    pintarSala();
  }
  async function conectar(sala) {
    // Si la partida se abre en el propio ordenador, los móviles necesitan su dirección en la wifi.
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const origen = casa && local && casa.ips.length ? `http://${casa.ips[0]}:${location.port}` : location.origin;
    RDS.dibujarQR($('qr'), `${origen}/m?sala=${sala}`);
    $('direccion').textContent = `${origen.replace(/^https?:\/\//, '')}/m  código ${sala}`;
    $('avisoSala').textContent = 'Preparando la sala...';
    try {
      enlace = await RDS.enlazar(casa, {
        sala, quien: 'tele', alRecibir: recibir,
        alEstado: (bien) => { if (!bien) $('avisoSala').textContent = casa ? 'Se ha perdido la conexión con el ordenador. Reintentando...' : 'Sin conexión a internet. Reintentando...'; else if (enlace) pintarSala(); else setTimeout(pintarSala); },
        alFallar: (motivo) => {
          if (motivo !== 'ocupada') { $('avisoSala').textContent = 'El navegador de esta tele no permite conectar los móviles. Abre el juego en un ordenador y pásalo a la tele por cable.'; return; }
          enlace.cerrar();
          moviles.clear();
          conectar(codigoNuevo());
        },
      });
    } catch {
      $('avisoSala').textContent = 'No se ha podido conectar. Comprueba internet; se vuelve a intentar enseguida.';
      setTimeout(() => { if (!$('sala').hidden && !enlace) conectar(sala); }, 4000);
    }
  }
  function cerrarSala() {
    if (enlace) enlace.cerrar();
    enlace = null;
    moviles.clear();
    app.alCambiar(null);
    document.documentElement.classList.remove('tele');
    $('sala').hidden = true;
    $('portada').hidden = false;
  }

  // ---------- Mensajes de los móviles ----------
  function recibir({ de, entra, sale, datos }) {
    if (de === 'sala') {
      if (entra) { const m = moviles.get(entra) || { atriles: [], n: 0 }; m.conectado = true; m.n = 0; moviles.set(entra, m); }
      if (sale && moviles.has(sale)) moviles.get(sale).conectado = false;
      return cambio();
    }
    const m = moviles.get(de);
    // Los mensajes pueden llegar desordenados: el que se queda atrás ya no cuenta.
    if (!m || !datos || !(datos.n > m.n)) return undefined;
    m.n = datos.n;
    const e = app.estado();
    const suyo = m.atriles.includes(e.turno);
    switch (datos.tipo) {
      case 'sentar': return sentar(de, m, datos);
      case 'ajustes':
        for (const [k, valores] of Object.entries({ programa: ['corto', 'completo'], modo: ['escribir', 'voz'], ritmo: ['reloj', 'calma'] })) if (valores.includes(datos[k])) ajustes[k] = datos[k];
        if (presentador()) ajustes.modo = 'voz';
        return cambio();
      case 'empezar': return e.enJuego ? undefined : empezar();
      case 'accion': {
        const a = e.enJuego && e.acciones[datos.i];
        if (a && permite(m, e, a)) app.accion(datos.i, datos.texto);
        return undefined;
      }
      case 'letra': return e.enJuego && suyo ? app.letra(String(datos.letra)) : undefined;
      case 'pulsar': return m.atriles.includes(datos.atril) ? app.pulsar(datos.atril) : undefined;
      case 'gajo': return e.enJuego && suyo ? app.gajo(String(datos.gajo)) : undefined;
      case 'cargar': return suyo ? app.cargar() : undefined;
      case 'soltar': return suyo && datos.ms >= 0 ? app.soltar(Math.min(Number(datos.ms), 60000)) : undefined;
      case 'volver': return suyo ? app.volver() : undefined;
      default: return undefined;
    }
  }
  function sentar(id, m, { atriles, nombres: nuevos, presenta, nombrePresenta }) {
    const antes = m.atriles;
    m.atriles = [0, 1, 2].filter((i) => Array.isArray(atriles) && atriles.includes(i));
    moviles.forEach((otro, k) => { if (k !== id) otro.atriles = otro.atriles.filter((i) => !m.atriles.includes(i)); });
    m.atriles.forEach((i) => { const n = String((nuevos && nuevos[i]) || '').trim().slice(0, 14); if (n) nombres[i] = n; });
    const antesPresentaba = !!presentador();
    m.presenta = presenta === true;
    m.nombre = String(nombrePresenta || '').trim().slice(0, 14);
    // Solo presenta una persona: la última que lo pide.
    if (m.presenta) moviles.forEach((otro, k) => { if (k !== id) otro.presenta = false; });
    // Al dejar de presentar se vuelve a escribir.
    if (antesPresentaba && !presentador()) fijarModo('escribir');
    if (app.estado().enJuego) {
      m.atriles.forEach((i) => app.relevo(i, { nombre: nombres[i], maquina: false }));
      // El atril que se queda sin nadie lo sigue la máquina.
      antes.filter((i) => !m.atriles.includes(i) && duenyo(i) === null).forEach((i) => app.relevo(i, { maquina: true }));
    }
    cambio();
  }
  // Con presentador siempre se resuelve en voz alta, también si llega a mitad de programa.
  function fijarModo(modo) {
    if (ajustes.modo === modo) return;
    ajustes.modo = modo;
    if (app.estado().enJuego) app.modo(modo);
  }
  function empezar() {
    const hay = sentados();
    if (!hay.length) return;
    if (presentador()) ajustes.modo = 'voz';
    $('sala').hidden = true;
    app.empezar([0, 1, 2].map((i) => ({ nombre: nombres[i] || POR_DEFECTO[i], maquina: !hay.includes(i) })), { ...ajustes });
  }

  // ---------- Quién puede pulsar qué ----------
  // De viva voz juzga quien presenta. Si no hay, quien no esté resolviendo; con un solo móvil, ese mismo.
  function juzga(m, e) {
    const p = presentador();
    if (p) return m === p;
    if (!m.atriles.includes(e.turno)) return true;
    return ![...moviles.values()].some((x) => x.conectado && !x.atriles.includes(e.turno));
  }
  function permite(m, e, a) {
    // Quien presenta da paso a cada panel; si no hay nadie, puede cualquiera.
    if (e.colectiva) return !presentador() || m.presenta;
    if (a.jugador !== null) return m.atriles.includes(a.jugador);
    if (e.fase === 'empiezo') return m.atriles.length > 0;
    if (e.voz) return juzga(m, e);
    return m.atriles.includes(e.turno);
  }

  // ---------- Difusión ----------
  function cambio() {
    if (pendiente || !enlace) return;
    pendiente = true;
    // Se agrupan los cambios seguidos en un solo envío.
    setTimeout(difundir, 25);
  }
  function difundir() {
    pendiente = false;
    if (!enlace) return;
    if (presentador()) fijarModo('voz');
    const e = app.estado();
    if (!e.enJuego) { if (!$('portada').hidden) { $('portada').hidden = true; } $('sala').hidden = false; }
    pintarSala();
    const p = presentador();
    const comun = { rev: ++rev, sala: { ajustes, presenta: p ? p.nombre || 'otra persona' : '', atriles: [0, 1, 2].map((i) => ({ nombre: nombres[i], ocupado: duenyo(i) !== null })) } };
    moviles.forEach((m, id) => {
      if (!m.conectado) return;
      const suyo = { ...e };
      if (e.enJuego) {
        const mando = m.atriles.includes(e.turno);
        suyo.acciones = e.acciones.map((a, i) => ({ ...a, i })).filter((a) => permite(m, e, a));
        if (!mando) { suyo.teclado = null; suyo.tiro = null; suyo.linea = ''; }
        suyo.solucion = e.voz && !m.presenta && juzga(m, e) ? e.solucion : '';
        // La chuleta con la solución solo sale hacia el móvil de quien presenta.
        if (!m.presenta) delete suyo.chuleta;
      }
      enlace.enviar(id, { ...comun, mios: m.atriles, presento: !!m.presenta, juego: suyo });
    });
  }
  function pintarSala() {
    const caja = $('asientos');
    caja.textContent = '';
    COLORES.forEach((c, i) => {
      const d = document.createElement('div');
      const hay = duenyo(i) !== null;
      d.className = `asiento ${c}${hay ? '' : ' libre'}`;
      const n = document.createElement('strong');
      n.textContent = hay ? nombres[i] || POR_DEFECTO[i] : 'Libre';
      const t = document.createElement('span');
      t.textContent = hay ? 'Listo' : 'Lo llevará la máquina';
      d.append(n, t);
      caja.append(d);
    });
    const p = presentador();
    $('presenta').textContent = p ? `Presenta ${p.nombre || 'una persona con su móvil'}` : '';
    if (enlace && enlace.abierto) $('avisoSala').textContent = sentados().length ? 'Cuando estéis todos, pulsad en un móvil «Empezar el programa».' : 'Esperando a los móviles...';
  }

  $('botonTele').addEventListener('click', abrirSala);
  $('salirSala').addEventListener('click', cerrarSala);
  if (/\/tele\/?$/.test(location.pathname)) abrirSala();
})();
