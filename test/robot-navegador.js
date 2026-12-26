// Robot para la consola del navegador: juega un programa entero pulsando los botones reales
// a cámara rápida y anota errores y desbordes. Uso: await robot({ programa: 'completo' })
window.robot = async function ({ programa = 'corto', modo = 'escribir', maquinas = [false, false, false], prisa = 40, tope = 50000 } = {}) {
  const st = window.setTimeout.bind(window);
  const si = window.setInterval.bind(window);
  const dormir = (ms) => new Promise((r) => st(r, ms));
  const errores = [];
  const consola = console.error;
  console.error = (...a) => { errores.push(a.map((x) => (x && x.stack) || String(x)).join(' ')); };
  window.setTimeout = (f, t, ...a) => st(f, (t || 0) / prisa, ...a);
  window.setInterval = (f, t, ...a) => si(f, (t || 0) / Math.min(prisa, 6), ...a);
  const form = document.getElementById('formulario').elements;
  form.programa.value = programa; form.modo.value = modo;
  maquinas.forEach((m, i) => { document.getElementById('maquina' + i).checked = m; });
  document.querySelector('#formulario .principal').click();
  const boton = (t) => [...document.querySelectorAll('#acciones button')].find((b) => !b.disabled && b.textContent.startsWith(t));
  const tecla = (l) => [...document.querySelectorAll('.tecla')].find((b) => b.textContent === l && !b.disabled);
  const m = RDS.partida;
  const ia = new RDS.Maquina(m);
  const fases = {};
  const desborde = {};
  const inicio = performance.now();
  let atasco = 0;
  let previa = '';
  while (m.fase !== 'finPrograma' && performance.now() - inicio < tope && atasco < 900) {
    await dormir(6);
    const huella = m.fase + m.ronda + m.turno + m.panel?.dichas.length + JSON.stringify(m.jugadores) + (m.final?.pedidas.length || 0) + (m.rondaActual?.vuelta || 0) + (m.rondaActual?.parte || 0);
    atasco = huella === previa ? atasco + 1 : 0;
    previa = huella;
    if (document.getElementById('plato').classList.contains('ocupado')) continue;
    fases[m.fase] = (fases[m.fase] || 0) + 1;
    const c = document.getElementById('mandos');
    const sobra = Math.max(...[...c.children].filter((x) => !x.hidden).map((x) => x.getBoundingClientRect().bottom)) - c.getBoundingClientRect().bottom;
    const a = document.getElementById('atriles').getBoundingClientRect().bottom - innerHeight;
    if (sobra > 3 || a > 1) desborde[m.fase] = Math.round(Math.max(sobra, a, desborde[m.fase] || 0));
    if (['preparados', 'finPanel', 'finParte'].includes(m.fase)) { document.querySelector('#acciones .principal')?.click(); continue; }
    if (m.fase === 'velocidad') {
      const j = m.jugadores.find((x) => !x.maquina && !m.rondaActual.bloqueados.includes(x.indice) && Math.random() < 0.02);
      if (j) document.getElementById('atriles').children[j.indice].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      continue;
    }
    if (m.fase === 'empiezo') { boton('Empieza')?.click(); continue; }
    if (m.actual.maquina) continue;
    if (m.fase === 'escribiendo') {
      const bien = ia.acierta();
      if (modo === 'voz') { boton(bien ? 'Correcto' : 'Incorrecto')?.click(); continue; }
      const faltan = m.panel.celdas.filter((x) => x.tipo === 'letra' && !x.visible);
      for (const x of faltan) { const l = bien ? x.base : 'W'; tecla(l)?.click(); }
      continue;
    }
    if (document.getElementById('plato').classList.contains('lanzando')) {
      const b = document.getElementById('botonLanzar');
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await dormir(30 + Math.random() * 90); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      continue;
    }
    const paso = ia.decidir();
    if (!paso) continue;
    const [q, x] = paso;
    const dar = () => boton(m.jugadores[x].nombre);
    const el = { tirar: () => boton('Tirar'), consonante: () => tecla(x), vocal: () => tecla(x), letra: () => tecla(x), letraFinal: () => tecla(x), resolver: () => boton('Resolver'), rendirse: () => boton('Resolver'), paso: () => boton('Paso'),
      usar: () => document.querySelector(`.ficha.usable[data-tipo="${x}"]`), expres: () => boton(x ? 'Afrontar' : 'No, sigo'), comodin: () => boton('Usar'), dar, robar: dar,
      tema: () => boton(m.rondaActual.opciones[x].categoria), pregunta: () => boton(x), enigma: () => boton(x), ayuda: () => boton('Sobre'), girarFinal: () => boton('Girar') }[q]();
    if (el) el.click(); else errores.push(`sin botón para ${q} ${x} en ${m.fase}`);
  }
  await dormir(300);
  window.setTimeout = st; window.setInterval = si; console.error = consola;
  return { fase: m.fase, ronda: m.ronda, segundos: Math.round((performance.now() - inicio) / 1000), errores: [...new Set(errores)].slice(0, 6), desborde, fases, totales: m.jugadores.map((j) => j.total + (j.coche ? '+coche' : '')) };
};
