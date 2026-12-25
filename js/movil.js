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
  let espectador = false; // mira la partida sin atril
  let pulso = null; // instante en que se empezó a mantener pulsado

  function mostrar(id) { for (const x of ['entrar', 'espera', 'sentarse', 'mando']) $(x).hidden = x !== id; }
  function enviar(tipo, datos = {}) { if (enlace) enlace.enviar('tele', { tipo, ...datos }); }
  function vibrar(ms) { if (navigator.vibrate) navigator.vibrate(ms); }

  // ---------- Entrar ----------
  async function arrancar() {
    let sala = (new URLSearchParams(location.search).get('sala') || '').toUpperCase();
    if (!/^[A-Z]{4}$/.test(sala)) {
      const casa = await RDS.buscarCasa();
      if (casa && casa.salas.length === 1) [sala] = casa.salas;
    }
    if (/^[A-Z]{4}$/.test(sala)) conectar(sala); else mostrar('entrar');
  }
  $('formCodigo').addEventListener('submit', (e) => { e.preventDefault(); conectar($('codigo').value.toUpperCase()); });
  async function conectar(sala) {
    mostrar('espera');
    const opciones = {
      sala, quien,
      alRecibir: (m) => {
        if (m.de === 'sala') { hayTele = m.tele; if (!hayTele) esperar(`Esperando a la tele. Comprueba que tiene el juego abierto y que su código es ${sala}.`); else huella = ''; return; }
        if (m.de !== 'tele' || (ultimo && m.datos.rev <= ultimo.rev && m.datos.rev > ultimo.rev - 500)) return;
        ultimo = m.datos;
        pintar();
      },
      alEstado: (bien) => { if (!bien) esperar('Se ha perdido la conexión. Reintentando...'); },
      alFallar: () => esperar('Este navegador no permite conectar con la tele. Prueba con Chrome o Safari.'),
    };
    try { enlace = await RDS.enlazar(await RDS.buscarCasa(), opciones); } catch {
      esperar('No se ha podido conectar. Comprueba internet; se vuelve a intentar enseguida.');
      setTimeout(() => conectar(sala), 4000);
    }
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
    nombre.addEventListener('input', () => { tocado = true; if (nombre.value && !marca.checked) { marca.checked = true; sentar(); } });
    nombre.addEventListener('change', sentar);
    $('sitios').append(d);
  });
  let tocado = false;
  $('nombrePresento').value = guardado(localStorage, 'rds.nombrePresenta') || '';
  $('presento').addEventListener('change', () => { tocado = true; sentar(); if ($('presento').checked) $('nombrePresento').focus(); });
  $('nombrePresento').addEventListener('input', () => { tocado = true; if ($('nombrePresento').value && !$('presento').checked) { $('presento').checked = true; sentar(); } });
  $('nombrePresento').addEventListener('change', sentar);
  const elegidos = () => [0, 1, 2].filter((i) => $('sitio' + i).checked);
  function sentar() {
    // Con el programa en marcha no se salta al mando hasta confirmar.
    if (ultimo && ultimo.juego.enJuego) cambiando = true;
    const nombres = [0, 1, 2].map((i) => $('nombre' + i).value.trim());
    guardado(localStorage, 'rds.nombresMando', JSON.stringify(nombres));
    const nombrePresenta = $('nombrePresento').value.trim();
    guardado(localStorage, 'rds.nombrePresenta', nombrePresenta);
    enviar('sentar', { atriles: elegidos(), nombres, presenta: $('presento').checked, nombrePresenta });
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
    const { sala, mios, juego, presento } = ultimo;
    mostrar('sentarse');
    COLORES.forEach((c, i) => {
      if (!tocado) $('sitio' + i).checked = mios.includes(i);
      const s = $('sitio' + i).nextElementSibling;
      const otro = sala.atriles[i].ocupado && !mios.includes(i);
      s.textContent = `Atril ${c}` + (otro ? `: ya lo lleva ${sala.atriles[i].nombre || POR_DEFECTO[i]}` : '');
      $('sitio' + i).closest('.sitio').classList.toggle('ajeno', otro);
      if (otro && tocado && !mios.includes(i)) $('sitio' + i).checked = false;
    });
    const otroPresenta = !!sala.presenta && !presento;
    if (!tocado || otroPresenta) $('presento').checked = presento;
    $('textoPresento').textContent = otroPresenta ? `Presentar: ya lo hace ${sala.presenta}` : 'Presentar el programa';
    $('sitioPresenta').classList.toggle('ajeno', otroPresenta);
    const f = $('formSitio').elements;
    for (const k of ['programa', 'modo', 'ritmo']) f[k].value = sala.ajustes[k];
    document.querySelector('.ajustes-mando').hidden = juego.enJuego;
    $('ajusteModo').hidden = !!sala.presenta;
    $('botonSentar').textContent = juego.enJuego ? (mios.length || presento ? 'Volver al juego' : 'Mirar sin jugar') : 'Empezar el programa';
    $('botonSentar').disabled = !juego.enJuego && !sala.atriles.some((a) => a.ocupado);
    $('ayudaSitio').textContent = juego.enJuego ? 'El atril que dejes lo seguirá la máquina.' : presento ? 'Marca también los atriles de quien no tenga móvil: los llevarás tú. Los libres los lleva la máquina.' : 'Marca uno o varios. Los que queden libres los lleva la máquina.';
  }

  // ---------- Mando ----------
  // Tras pulsar, el teclado sale donde estaba el pulsador: los toques que sobran no cuentan.
  let sobran = false;
  let guardia = 0;
  let topeGuardia = 0;
  function ponerGuardia() {
    guardia = performance.now() + 600;
    topeGuardia = guardia + 1500;
    $('mando').classList.add('guardia');
    const quitar = () => { const queda = guardia - performance.now(); if (queda > 0) setTimeout(quitar, queda); else $('mando').classList.remove('guardia'); };
    quitar();
  }
  $('mando').addEventListener('pointerdown', () => { if (performance.now() < guardia) guardia = Math.min(performance.now() + 400, topeGuardia); }, true);
  $('mando').addEventListener('click', (e) => { if (performance.now() < guardia && !e.target.closest('#cambiar')) { e.stopPropagation(); e.preventDefault(); } }, true);
  // Mantener el dedo no abre el menú de copiar.
  document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input')) e.preventDefault(); });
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
    if (!j.enJuego || cambiando || (!ultimo.mios.length && !espectador && !ultimo.presento)) return void pintarSitios();
    if ($('mando').hidden) { mostrar('mando'); RDS.mantenerDespierto(); }
    const mio = ultimo.mios.includes(j.turno);
    const activo = !j.colectiva && j.fase !== 'velocidad';
    document.body.className = 'mando ' + (activo && mio ? COLORES[j.turno] + ' mi-turno' : '');
    $('progreso').textContent = j.progreso;
    $('reloj').hidden = !j.reloj;
    $('reloj').textContent = j.reloj;
    $('reloj').classList.toggle('apura', j.apura);
    $('relojLetra').hidden = !j.relojLetra;
    $('relojLetra').textContent = j.relojLetra;
    $('relojLetra').classList.toggle('apura', j.apuraLetra);
    // Solo se rehace lo que se pulsa si ha cambiado: así no se pierde un toque a medias.
    const nueva = JSON.stringify([j.acciones, j.teclado, j.jugadores, j.mensaje, j.linea, j.solucion, j.chuleta, ultimo.presento, j.fase, j.turno, j.ocupado, !!j.tiro, ultimo.mios]);
    if (nueva === huella) return;
    huella = nueva;
    const enTurno = activo && mio && !j.jugadores[j.turno].maquina;
    if (enTurno && !pintar.era) vibrar([60, 60, 60]);
    pintar.era = enTurno;

    const caja = $('marcadores');
    caja.textContent = '';
    // Quien presenta ve los tres marcadores.
    caja.classList.toggle('todos', ultimo.presento);
    (ultimo.presento ? [0, 1, 2] : ultimo.mios).forEach((i) => {
      const x = j.jugadores[i];
      const d = document.createElement('div');
      d.className = `atril ${COLORES[i]}${activo && i === j.turno ? ' activo' : ''}`;
      const linea = (clase, texto) => { const s = document.createElement('span'); s.className = clase; s.textContent = texto; d.append(s); };
      linea('nombre', x.nombre); linea('marcador', x.marcador); linea('total', 'Total ' + x.total);
      const g = document.createElement('span');
      g.className = 'gajos';
      const vistos = new Set();
      x.gajos.forEach((q) => {
        const vale = q.usable && !vistos.has(q.tipo) && ultimo.mios.includes(i);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ficha' + (vale ? ' usable' : '');
        b.style.setProperty('--fondo', q.fondo);
        b.style.setProperty('--tintaf', q.tinta);
        b.textContent = q.texto;
        if (vale) b.addEventListener('click', () => enviar('gajo', { gajo: q.tipo })); else b.disabled = true;
        vistos.add(q.tipo);
        g.append(b);
      });
      d.append(g);
      caja.append(d);
    });

    $('mensaje').textContent = !activo || mio || j.voz || j.mensaje.includes(j.jugadores[j.turno].nombre) ? j.mensaje : `Turno de ${j.jugadores[j.turno].nombre}. ${j.mensaje}`;
    if (j.voz && mio && !j.acciones.length && !j.ocupado) $('mensaje').textContent = 'Di la solución en voz alta.';
    $('linea').hidden = !j.linea;
    $('linea').textContent = j.linea;

    const ch = ultimo.presento && j.chuleta;
    $('chuleta').hidden = !(ch && ch.solucion);
    if (ch) {
      $('chuletaPista').textContent = `${j.categoria}. ${j.pista}`;
      $('chuletaSolucion').textContent = ch.solucion;
      $('chuletaRespuesta').textContent = ch.respuesta ? `Respuesta: ${ch.respuesta}` : '';
    }

    // Pulsadores de la prueba de velocidad.
    const p = $('pulsadores');
    if (!p.hidden && j.fase === 'escribiendo') sobran = true;
    if (sobran && !j.ocupado) { sobran = false; if (j.fase === 'escribiendo') ponerGuardia(); }
    p.hidden = j.fase !== 'velocidad' || !ultimo.mios.length;
    p.textContent = '';
    if (!p.hidden) {
      ultimo.mios.forEach((i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `pulsador ${COLORES[i]}`;
        // Liso: el color dice de quién es.
        b.setAttribute('aria-label', `Pulsador de ${j.jugadores[i].nombre}`);
        b.disabled = j.jugadores[i].bloqueado;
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
