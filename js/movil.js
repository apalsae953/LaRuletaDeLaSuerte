// Mando del móvil: pinta lo que manda la tele y devuelve lo que se pulsa.
(function () {
  const RDS = window.RDS;
  const $ = (id) => document.getElementById(id);
  const COLORES = ['azul', 'rojo', 'amarillo'];
  const POR_DEFECTO = ['Azul', 'Rojo', 'Amarillo'];
  const ALFABETO = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ';
  const guardado = (almacen, clave, valor) => { try { if (valor === undefined) return almacen.getItem(clave); almacen.setItem(clave, valor); } catch { /* sin almacén */ } return null; };
  let quien = guardado(sessionStorage, 'rds.mando');
  if (!quien) { quien = 'm' + Math.random().toString(36).slice(2, 12).padEnd(8, '0'); guardado(sessionStorage, 'rds.mando', quien); }
  let enlace = null;
  let ultimo = null;
  let huella = '';
  let cambiando = false;
  let hayTele = false;
  let espectador = false; // presentador: mira y juzga, pero no lleva atril
  let pulso = null; // instante en que se empezó a mantener pulsado

  function mostrar(id) { for (const x of ['entrar', 'espera', 'sentarse', 'mando']) $(x).hidden = x !== id; }
  function enviar(tipo, datos = {}) { if (enlace) enlace.enviar('tele', { tipo, ...datos }); }
  function vibrar(ms) { if (navigator.vibrate) navigator.vibrate(ms); }

  // ---------- Entrar ----------
  async function arrancar() {
    let sala = (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
    if (!/^[A-Z]{4}$/.test(sala)) {
      try { const r = await (await fetch('/api/red')).json(); if (r.salas.length === 1) [sala] = r.salas; } catch { /* se pide el código */ }
    }
    if (/^[A-Z]{4}$/.test(sala)) conectar(sala); else mostrar('entrar');
  }
  $('formCodigo').addEventListener('submit', (e) => { e.preventDefault(); conectar($('codigo').value.toUpperCase()); });
  function conectar(sala) {
    mostrar('espera');
    enlace = new RDS.Enlace({
      sala, quien,
      alRecibir: (m) => {
        if (m.de === 'sala') { hayTele = m.tele; if (!hayTele) esperar('Esperando a la tele. Comprueba que el juego sigue abierto en ella.'); else huella = ''; return; }
        if (m.de !== 'tele' || (ultimo && m.datos.rev <= ultimo.rev && m.datos.rev > ultimo.rev - 500)) return;
        ultimo = m.datos;
        pintar();
      },
      alEstado: (bien) => { if (!bien) esperar('Se ha perdido la conexión. Reintentando...'); },
    });
  }
  function esperar(texto) { ultimo = null; huella = ''; $('textoEspera').textContent = texto; mostrar('espera'); }

  // ---------- Elegir atril ----------
  const previos = (() => { try { return JSON.parse(guardado(localStorage, 'rds.nombresMando')) || []; } catch { return []; } })();
  COLORES.forEach((c, i) => {
    const d = document.createElement('div');
    d.className = `sitio ${c}`;
    d.innerHTML = '<label><input type="checkbox"><span></span></label><input type="text" maxlength="14">';
    const [marca, nombre] = d.querySelectorAll('input');
    marca.id = 'sitio' + i;
    nombre.id = 'nombre' + i;
    nombre.placeholder = 'Nombre';
    nombre.setAttribute('aria-label', `Nombre del atril ${c}`);
    nombre.value = previos[i] || '';
    marca.addEventListener('change', () => { tocado = true; sentar(); if (marca.checked) nombre.focus(); });
    nombre.addEventListener('input', () => { if (nombre.value && !marca.checked) marca.checked = true; tocado = true; });
    nombre.addEventListener('change', sentar);
    $('sitios').append(d);
  });
  let tocado = false;
  const elegidos = () => [0, 1, 2].filter((i) => $('sitio' + i).checked);
  function sentar() {
    const nombres = [0, 1, 2].map((i) => $('nombre' + i).value.trim());
    guardado(localStorage, 'rds.nombresMando', JSON.stringify(nombres));
    enviar('sentar', { atriles: elegidos(), nombres });
  }
  $('formSitio').addEventListener('change', (e) => { if (e.target.type === 'radio') { const f = $('formSitio').elements; enviar('ajustes', { programa: f.programa.value, modo: f.modo.value, ritmo: f.ritmo.value }); } });
  $('formSitio').addEventListener('submit', (e) => {
    e.preventDefault();
    if (document.activeElement) document.activeElement.blur();
    sentar();
    cambiando = false;
    espectador = !elegidos().length;
    if (ultimo && ultimo.juego.enJuego) return pintar();
    return setTimeout(() => enviar('empezar'), 150);
  });
  $('cambiar').addEventListener('click', () => { cambiando = true; tocado = false; huella = ''; pintar(); });

  function pintarSitios() {
    const { sala, mios, juego } = ultimo;
    mostrar('sentarse');
    COLORES.forEach((c, i) => {
      if (!tocado) $('sitio' + i).checked = mios.includes(i);
      const s = $('sitio' + i).nextElementSibling;
      const otro = sala.atriles[i].ocupado && !mios.includes(i);
      s.textContent = `Atril ${c}` + (otro ? `: ya lo lleva ${sala.atriles[i].nombre || POR_DEFECTO[i]}` : '');
      $('sitio' + i).closest('.sitio').classList.toggle('ajeno', otro);
      if (otro && tocado && !mios.includes(i)) $('sitio' + i).checked = false;
    });
    const f = $('formSitio').elements;
    for (const k of ['programa', 'modo', 'ritmo']) f[k].value = sala.ajustes[k];
    document.querySelector('.ajustes-mando').hidden = juego.enJuego;
    $('botonSentar').textContent = juego.enJuego ? (mios.length ? 'Volver al juego' : 'Mirar sin jugar') : 'Empezar el programa';
    $('botonSentar').disabled = !juego.enJuego && !sala.atriles.some((a) => a.ocupado);
    $('ayudaSitio').textContent = juego.enJuego ? 'El atril que dejes lo seguirá la máquina.' : 'Marca uno o varios. Los que queden libres los lleva la máquina.';
  }

  // ---------- Mando ----------
  const teclas = new Map();
  for (const l of ALFABETO) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tecla' + (RDS.VOCALES.includes(l) ? ' vocal' : '');
    b.textContent = l;
    b.addEventListener('click', () => { vibrar(12); enviar('letra', { letra: l }); });
    teclas.set(l, b);
    $('teclado').append(b);
  }
  function pintar() {
    if (!ultimo) return;
    const j = ultimo.juego;
    if (!j.enJuego || cambiando || (!ultimo.mios.length && !espectador)) return void pintarSitios();
    if ($('mando').hidden) mostrar('mando');
    const mio = ultimo.mios.includes(j.turno);
    const activo = !j.colectiva && j.fase !== 'velocidad';
    document.body.className = 'mando ' + (activo && mio ? COLORES[j.turno] + ' mi-turno' : '');
    $('progreso').textContent = j.progreso;
    $('reloj').hidden = !j.reloj;
    $('reloj').textContent = j.reloj;
    $('reloj').classList.toggle('apura', j.apura);
    // Solo se rehace lo que se pulsa si ha cambiado: así no se pierde un toque a medias.
    const nueva = JSON.stringify([j.acciones, j.teclado, j.jugadores, j.mensaje, j.linea, j.solucion, j.fase, j.turno, j.ocupado, !!j.tiro, ultimo.mios]);
    if (nueva === huella) return;
    huella = nueva;
    const enTurno = activo && mio && !j.jugadores[j.turno].maquina;
    if (enTurno && !pintar.era) vibrar([60, 60, 60]);
    pintar.era = enTurno;

    const caja = $('marcadores');
    caja.textContent = '';
    ultimo.mios.forEach((i) => {
      const x = j.jugadores[i];
      const d = document.createElement('div');
      d.className = `atril ${COLORES[i]}${activo && i === j.turno ? ' activo' : ''}`;
      const linea = (clase, texto) => { const s = document.createElement('span'); s.className = clase; s.textContent = texto; d.append(s); };
      linea('nombre', x.nombre); linea('marcador', x.marcador); linea('total', 'Total ' + x.total);
      const g = document.createElement('span');
      g.className = 'gajos';
      const vistos = new Set();
      x.gajos.forEach((q) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ficha' + (q.usable && !vistos.has(q.tipo) ? ' usable' : '');
        b.style.setProperty('--fondo', q.fondo);
        b.style.setProperty('--tintaf', q.tinta);
        b.textContent = q.texto;
        if (q.usable && !vistos.has(q.tipo)) b.addEventListener('click', () => enviar('gajo', { gajo: q.tipo })); else b.disabled = true;
        vistos.add(q.tipo);
        g.append(b);
      });
      d.append(g);
      caja.append(d);
    });

    $('mensaje').textContent = !activo || mio || j.voz || j.mensaje.includes(j.jugadores[j.turno].nombre) ? j.mensaje : `Turno de ${j.jugadores[j.turno].nombre}. ${j.mensaje}`;
    $('linea').hidden = !j.linea;
    $('linea').textContent = j.linea;

    // Pulsadores de la prueba de velocidad.
    const p = $('pulsadores');
    p.hidden = j.fase !== 'velocidad' || !ultimo.mios.length;
    p.textContent = '';
    if (!p.hidden) {
      ultimo.mios.forEach((i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pulsador ${COLORES[i]}`;
        b.textContent = j.jugadores[i].bloqueado ? 'Ya has fallado' : ultimo.mios.length > 1 ? j.jugadores[i].nombre : 'Lo sé';
        b.disabled = j.jugadores[i].bloqueado || j.ocupado;
        b.addEventListener('pointerdown', () => { vibrar(40); enviar('pulsar', { atril: i }); });
        p.append(b);
      });
    }

    const a = $('acciones');
    a.textContent = '';
    if (j.solucion) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'boton solucion';
      b.textContent = 'Mantén pulsado para ver la solución';
      const texto = b.textContent;
      b.addEventListener('pointerdown', () => { b.textContent = j.solucion; });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, () => { b.textContent = texto; }));
      a.append(b);
    }
    j.acciones.forEach((x) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = x.clase;
      b.textContent = x.texto;
      if (x.nota) { const s = document.createElement('small'); s.textContent = x.nota; b.append(s); }
      b.disabled = x.apagado;
      b.addEventListener('click', () => { vibrar(12); enviar('accion', { i: x.i, texto: x.texto }); });
      a.append(b);
    });

    $('teclado').hidden = !j.teclado || !!j.tiro;
    if (j.teclado) {
      $('teclado').classList.toggle('vocales', j.teclado.vocales);
      teclas.forEach((b, l) => { b.disabled = !j.teclado.admitidas.includes(l); b.classList.toggle('dicha', j.teclado.dichas.includes(l)); });
    }
    if (!j.tiro) pulso = null;
    $('tiro').hidden = !j.tiro;
    $('volver').hidden = !!(j.tiro && j.tiro.final);
    if (j.tiro && pulso === null) $('fuerza').style.transform = 'scaleX(0)';
  }
  // ---------- Tiro ----------
  const L = $('lanzar');
  function fuerza(ms) { const u = (ms / ultimo.juego.tiro.periodo) % 2; return u <= 1 ? u : 2 - u; }
  L.addEventListener('pointerdown', (e) => {
    if (!ultimo || !ultimo.juego.tiro || pulso !== null) return;
    e.preventDefault();
    try { L.setPointerCapture(e.pointerId); } catch { /* evento simulado */ }
    const mio = (pulso = performance.now());
    vibrar(20);
    enviar('cargar');
    const cuadro = () => {
      if (pulso !== mio || !ultimo || !ultimo.juego.tiro) return;
      $('fuerza').style.transform = `scaleX(${fuerza(performance.now() - mio)})`;
      requestAnimationFrame(cuadro);
    };
    requestAnimationFrame(cuadro);
  });
  ['pointerup', 'pointercancel'].forEach((t) => L.addEventListener(t, () => {
    if (pulso === null) return;
    const ms = Math.round(performance.now() - pulso);
    pulso = null;
    vibrar(35);
    enviar('soltar', { ms });
  }));
  L.addEventListener('contextmenu', (e) => e.preventDefault());
  $('volver').addEventListener('click', () => enviar('volver'));

  arrancar();
})();
