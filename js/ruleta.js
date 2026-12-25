// Dibujo y giro de la ruleta (SVG). También calcula dónde cae cada tiro según la fuerza.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  const NS = 'http://www.w3.org/2000/svg';
  const R = 600;
  const COLOR_CIFRAS = [['#16973c', '#fff'], ['#de1f26', '#fff'], ['#7d2b93', '#fff'], ['#1263c6', '#fff'], ['#fbc403', '#1a1130']];
  const ASPECTO = {
    quiebra: ['#0a0a0c', '#fff', ['QUIEBRA']], pierde: ['#fff', '#0a0a0c', ['PIERDE', 'TURNO']], doy: ['#8fdcff', '#d0107e', ['SE LO', 'DOY']],
    comodin: ['#16227a', '#fff', ['COMODÍN']], premio: ['#f7930d', '#fff', ['PREMIO']], ayuda: ['url(#degAyuda)', '#fff', ['AYUDA', 'FINAL']],
    doble: ['#74c92f', '#fff', ['DOBLE', 'LETRA']], robo: ['#cf0f1d', '#fff', ['ME LO', 'QUEDO']], vocales: ['#f2521b', '#fff', ['TODAS LAS', 'VOCALES']],
    empiezo: ['#0c1d4d', '#ffd91f', ['EMPIEZO', 'YO']], gran1: ['#1a76c4', '#fff', ['GRAN']], gran2: ['#0f9ea0', '#fff', ['PREMIO']],
    expres: ['#e3131f', '#fff', ['EXPRÉS']], bote: ['url(#degBote)', '#1a1130', ['BOTE']],
    x2: ['#16973c', '#fff', ['X2']], cero: ['#23306e', '#fff', ['0€']], medio: ['#de1f26', '#fff', ['1/2']],
  };
  // Ángulo de la flecha de cada atril, medido desde arriba en sentido horario.
  const FLECHAS = [210, 180, 150];

  function crear(etiqueta, atributos, padre) {
    const e = document.createElementNS(NS, etiqueta);
    for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
    if (padre) padre.appendChild(e);
    return e;
  }
  function polar(ang, r) { const a = (ang * Math.PI) / 180; return [Math.sin(a) * r, -Math.cos(a) * r]; }

  class Ruleta {
    constructor(svg) {
      this.svg = svg;
      this.angulo = 0;
      svg.setAttribute('viewBox', `${-R - 14} ${-R - 14} ${2 * R + 28} ${2 * R + 28}`);
    }
    gajo(centro, ancho, fondo, tinta, lineas, padre) {
      const [x1, y1] = polar(centro - ancho / 2, R);
      const [x2, y2] = polar(centro + ancho / 2, R);
      crear('path', { d: `M0 0L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z`, fill: fondo, stroke: '#f4e6b0', 'stroke-width': 2.5 }, padre);
      const g = crear('g', { transform: `rotate(${centro})`, fill: tinta }, padre);
      const corto = lineas.length === 1 && lineas[0].length <= 4;
      const estrecho = ancho < 10;
      const paso = estrecho ? 46 : corto ? 47 : lineas.length > 1 ? 25 : 28;
      const cuerpo = estrecho ? 40 : corto ? 56 : lineas.length > 1 ? 32 : 40;
      // Las letras se apilan hacia el borde y se leen desde los atriles, como en el programa.
      lineas.forEach((linea, col) => {
        const x = lineas.length === 1 ? 0 : col === 0 ? 27 : -27;
        [...linea].forEach((c, i) => {
          const r = R - 40 - (linea.length - 1 - i) * paso;
          const t = crear('text', { x: 0, y: 0, transform: `translate(${x} ${-r}) rotate(180)`, 'font-size': cuerpo, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
          t.textContent = c;
        });
      });
    }
    base() {
      this.svg.textContent = '';
      const defs = crear('defs', {}, this.svg);
      const deg = (id, c1, c2, c3) => {
        const l = crear('radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: 0, cy: 0, r: R }, defs);
        [[0.55, c1], [0.78, c2], [1, c3]].forEach(([o, c]) => crear('stop', { offset: o, 'stop-color': c }, l));
      };
      deg('degAyuda', '#1f7ad1', '#a03fae', '#ec3f96');
      deg('degBote', '#c98a00', '#ffe37a', '#f2b600');
      crear('circle', { r: R + 12, fill: '#d9a521' }, this.svg);
    }
    remate(n) {
      // Pivotes del borde y buje central.
      for (let i = 0; i < n; i++) { const [x, y] = polar((i + 0.5) * (360 / n), R - 6); crear('circle', { cx: x, cy: y, r: 6, fill: '#fff6d2', stroke: '#8a6200', 'stroke-width': 1.5 }, this.svg); }
      crear('circle', { r: 190, fill: '#241a78', stroke: '#d9a521', 'stroke-width': 10 }, this.svg);
      this.pasos = n;
    }
    dibujar(huecos) {
      this.base();
      let cifra = 0;
      huecos.forEach((h, i) => {
        const centro = i * 15;
        const color = h.base.tipo === 'cifra' ? COLOR_CIFRAS[cifra++ % COLOR_CIFRAS.length] : null;
        const g = h.encima || h.base;
        if (g.tipo === 'cifra') this.gajo(centro, 15, color[0], color[1], [g.valor + '€'], this.svg);
        else if (g.tipo === 'triple') ['x2', 'cero', 'medio'].forEach((t, k) => this.gajo(centro + (k - 1) * 5, 5, ...ASPECTO[t], this.svg));
        else this.gajo(centro, 15, ...ASPECTO[g.tipo === 'gran' ? 'gran' + g.mitad : g.tipo], this.svg);
      });
      this.remate(24);
    }
    // Ruleta de los sobres de la final.
    dibujarSobres(n, bote) {
      this.base();
      const ancho = 360 / n;
      const tonos = ['#1263c6', '#de1f26', '#fbc403'];
      for (let i = 0; i < n; i++) {
        // El bote va a la vista para poder apuntarle; el resto son sobres cerrados.
        if (i === bote) { this.gajo(i * ancho, ancho, 'url(#degBote)', '#1a1130', ['BOTE'], this.svg); continue; }
        this.gajo(i * ancho, ancho, i === n - 1 ? '#7d2b93' : tonos[i % 3], '#fff', [], this.svg);
        const g = crear('g', { transform: `rotate(${i * ancho}) translate(0 ${-R + 95}) rotate(180)` }, this.svg);
        crear('rect', { x: -62, y: -40, width: 124, height: 80, rx: 6, fill: '#fffdf3', stroke: '#b98a12', 'stroke-width': 3 }, g);
        crear('path', { d: 'M-62 -38L0 14L62 -38', fill: 'none', stroke: '#b98a12', 'stroke-width': 3 }, g);
      }
      this.remate(n);
    }
    poner(a) { this.angulo = a; this.svg.style.transform = `rotate(${a}deg)`; }

    // ---------- Tiro ----------
    // La fuerza (de 0 a 1) alarga el recorrido hasta una vuelta más, así que decide dónde cae.
    recorrido(fuerza, vueltas = 2) { return 360 * (vueltas + fuerza); }

    // Marca la zona donde caería el tiro si se soltase ahora.
    apuntar({ fuerza, jugador, error }) {
      if (!this.mira || !this.mira.isConnected) {
        const arco = (grados) => {
          const [x1, y1] = polar(-grados, R + 4); const [x2, y2] = polar(grados, R + 4);
          const [x3, y3] = polar(grados, 200); const [x4, y4] = polar(-grados, 200);
          return `M${x1} ${y1}A${R + 4} ${R + 4} 0 0 1 ${x2} ${y2}L${x3} ${y3}A200 200 0 0 0 ${x4} ${y4}Z`;
        };
        this.mira = crear('g', {}, this.svg);
        crear('path', { d: arco(error), fill: '#fff', 'fill-opacity': 0.28, stroke: '#0d0738', 'stroke-width': 18, 'stroke-linejoin': 'round' }, this.mira);
        crear('path', { d: arco(error), fill: 'none', stroke: '#fff', 'stroke-width': 9, 'stroke-linejoin': 'round' }, this.mira);
      }
      this.mira.setAttribute('transform', `rotate(${FLECHAS[jugador] - this.angulo - this.recorrido(fuerza)})`);
    }
    quitarMira() { if (this.mira) this.mira.remove(); this.mira = null; }

    // Del tiro sale el gajo: puntería más un poco de suerte.
    calcular({ fuerza, jugador, total = 24, error, azar = Math.random }) {
      const ancho = 360 / total;
      const normal = Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
      const desvio = Math.max(-2.2, Math.min(2.2, normal)) * error;
      const meta = this.angulo + this.recorrido(fuerza) + desvio;
      const local = (((FLECHAS[jugador] - meta) % 360) + 360) % 360;
      const indice = Math.round(local / ancho) % total;
      // Distancia al centro del gajo. Nunca se para justo en una raya.
      let resto = local - Math.round(local / ancho) * ancho;
      const limites = total === 24 ? [-7.5, -2.5, 2.5, 7.5] : [-ancho / 2, ancho / 2];
      let ajuste = 0;
      for (const l of limites) if (Math.abs(resto - l) < 0.7) ajuste = (resto >= l ? l + 0.7 : l - 0.7) - resto;
      resto += ajuste;
      return { indice, sub: resto < -2.5 ? 0 : resto > 2.5 ? 2 : 1, giro: this.recorrido(fuerza) + desvio - ajuste };
    }

    // Gira en sentido horario los grados pedidos, frenando poco a poco.
    rodar(giro, total = 24, alTic = () => {}) {
      const ancho = 360 / total;
      const desde = this.angulo;
      const suave = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const tramo = suave ? giro % 360 : giro;
      const dura = suave ? 700 : 2600 + giro * 2.4;
      return new Promise((listo) => {
        const inicio = performance.now();
        let marca = Math.floor(desde / ancho);
        let cerrado = false;
        const fin = () => { if (cerrado) return; cerrado = true; this.poner((desde + giro) % 360); listo(); };
        // Red de seguridad por si la pestaña está en segundo plano y no hay fotogramas.
        setTimeout(fin, dura + 250);
        const cuadro = (ahora) => {
          if (cerrado) return;
          const t = Math.max(0, Math.min(1, (ahora - inicio) / dura));
          const a = desde + tramo * (1 - (1 - t) ** 3);
          this.svg.style.transform = `rotate(${a}deg)`;
          const m = Math.floor(a / ancho);
          if (m !== marca) { marca = m; alTic(); }
          if (t < 1) requestAnimationFrame(cuadro); else fin();
        };
        requestAnimationFrame(cuadro);
      });
    }
  }
  // Mientras se mantiene pulsado, la fuerza sube y baja sin parar.
  function onda(ms, periodo) { const u = (ms / periodo) % 2; return u <= 1 ? u : 2 - u; }

  Object.assign(RDS, { Ruleta, ASPECTO, onda });
})(typeof window !== 'undefined' ? window : globalThis);
