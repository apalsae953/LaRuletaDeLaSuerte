// Efectos de sonido sintetizados: no hace falta ningún archivo de audio.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  let ctx = null;
  let activo = true;

  function nota(frec, inicio, dura, { tipo = 'triangle', vol = 0.14, hasta = null } = {}) {
    const t = ctx.currentTime + inicio;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(frec, t);
    if (hasta) o.frequency.exponentialRampToValueAtTime(hasta, t + dura);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dura + 0.02);
  }
  const efectos = {
    clic: () => nota(1500, 0, 0.03, { tipo: 'square', vol: 0.035 }),
    letra: () => { nota(988, 0, 0.35); nota(1319, 0.05, 0.4, { vol: 0.08 }); },
    destape: () => nota(660, 0, 0.12, { vol: 0.08 }),
    fallo: () => { nota(150, 0, 0.5, { tipo: 'sawtooth', vol: 0.12 }); nota(143, 0, 0.5, { tipo: 'sawtooth', vol: 0.12 }); },
    quiebra: () => { [0, 0.22, 0.44].forEach((d, i) => nota(420 - i * 70, d, 0.25, { tipo: 'sawtooth', vol: 0.1, hasta: 330 - i * 70 })); nota(200, 0.66, 0.9, { tipo: 'sawtooth', vol: 0.12, hasta: 60 }); },
    gajo: () => [784, 988, 1175].forEach((f, i) => nota(f, i * 0.07, 0.25)),
    dinero: () => [1319, 1760].forEach((f, i) => nota(f, i * 0.06, 0.18, { vol: 0.09 })),
    pulsador: () => { nota(523, 0, 0.12, { tipo: 'square', vol: 0.1 }); nota(784, 0.1, 0.25, { tipo: 'square', vol: 0.1 }); },
    gana: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => nota(f, i * 0.11, i === 5 ? 0.7 : 0.2, { vol: 0.15 })),
    segundo: () => nota(880, 0, 0.06, { tipo: 'square', vol: 0.05 }),
  };
  RDS.sonido = {
    tocar(nombre) {
      if (!activo) return;
      try {
        ctx = ctx || new (raiz.AudioContext || raiz.webkitAudioContext)();
        if (ctx.state === 'suspended') ctx.resume();
        efectos[nombre]();
      } catch { /* navegador sin audio */ }
    },
    alternar() { activo = !activo; return activo; },
    get activo() { return activo; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
