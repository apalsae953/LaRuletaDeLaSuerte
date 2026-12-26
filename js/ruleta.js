// Dibujo y giro de la ruleta (SVG). También calcula dónde cae cada tiro según la fuerza.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  const NS = 'http://www.w3.org/2000/svg';
  const R = 600;
  const FONDO_LETRAS = 345; // lo que ocupa hacia dentro la palabra más larga
  const COLOR_CIFRAS = [['#16973c', '#fff'], ['#de1f26', '#fff'], ['#7d2b93', '#fff'], ['#1263c6', '#fff'], ['#fbc403', '#1a1130']];
  const ASPECTO = {
    quiebra: ['#0a0a0c', '#fff', ['QUIEBRA']], pierde: ['#fff', '#0a0a0c', ['PIERDE', 'TURNO']], doy: ['#8fdcff', '#d0107e', ['SE LO', 'DOY']],
    comodin: ['#16227a', '#fff', ['COMODÍN']], premio: ['#f7930d', '#fff', ['PREMIO']], ayuda: ['url(#degAyuda)', '#fff', ['AYUDA', 'FINAL']],
    doble: ['#74c92f', '#fff', ['DOBLE', 'LETRA']], robo: ['#cf0f1d', '#fff', ['ME LO', 'QUEDO']], vocales: ['#f2521b', '#fff', ['TODAS LAS', 'VOCALES']],
    empiezo: ['#0c1d4d', '#ffd91f', ['EMPIEZO', 'YO']], gran1: ['#1a76c4', '#fff', ['GRAN']], gran2: ['#0f9ea0', '#fff', ['PREMIO']],
    expres: ['#e3131f', '#fff', ['EXPRÉS']], bote: ['url(#degBote)', '#1a1130', ['BOTE']],
    x2: ['#16973c', '#fff', ['X2']], cero: ['#23306e', '#fff', ['0€']], medio: ['#de1f26', '#fff', ['1/2']], mil: ['#e3131f', '#fff', ['1000€']],
  };
  // Gajos partidos en tres.
  const PARTIDOS = { triple: ['x2', 'cero', 'medio'], mil: ['quiebra', 'mil', 'quiebra'] };
  // Ángulo de la flecha de cada atril, medido desde arriba en sentido horario.
  const FLECHAS = [210, 180, 150];
  const MINIMO = 180; // recorrido mínimo de un tiro, en grados
  const TOPE = 2.2; // hasta cuántas veces el error puede desviarse un tiro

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
      // Las letras se apilan hacia el borde y se leen desde los atriles, como en el programa.
      // El tamaño sale de la palabra más larga, para que cada gajo quede lleno.
      const largo = Math.max(1, ...lineas.map((l) => l.length));
      const paso = Math.min(ancho < 10 ? 62 : lineas.length > 1 ? 60 : 80, FONDO_LETRAS / largo);
      lineas.forEach((linea, col) => {
        const lado = lineas.length === 1 ? 0 : (col === 0 ? 1 : -1) * ancho * 0.23;
        // Crecen hacia fuera, igual que el gajo, y todas las palabras acaban en el borde.
        let r = R - 18;
        for (let i = linea.length - 1, k = 0; i >= 0; i--, k++) {
          const alto = paso * (1.16 - (0.32 * k) / Math.max(1, largo - 1));
          const [x, y] = polar(lado, r - alto / 2);
          const cabe = (((ancho * Math.PI) / 180) * (r - alto / 2)) / lineas.length / 0.8;
          crear('text', { transform: `translate(${x} ${y}) rotate(${180 + lado})`, 'font-size': Math.min(alto * 1.24, cabe), 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g).textContent = linea[i];
          r -= alto;
        }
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
      crear('circle', { r: 165, fill: '#241a78', stroke: '#d9a521', 'stroke-width': 10 }, this.svg);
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
        else if (PARTIDOS[g.tipo]) PARTIDOS[g.tipo].forEach((t, k) => this.gajo(centro + (k - 1) * 5, 5, ...ASPECTO[t], this.svg));
        else {
          // Lo que valen los premios va en el reverso: no se sabe hasta levantarlos.
          this.gajo(centro, 15, ...ASPECTO[g.tipo === 'gran' ? 'gran' + g.mitad : g.tipo], this.svg);
        }
      });
      this.remate(24);
    }
    // Ruleta de los sobres de la final.
    dibujarSobres(n, bote) {
      this.base();
      const ancho = 360 / n;
      const tonos = ['#1263c6', '#de1f26', '#fbc403'];
      for (let i = 0; i < n; i++) {
        // El bote va a la vista para que se sepa qué se juega; el resto son sobres cerrados.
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
    // Como en el programa, hay que dar al menos media vuelta: ni el tiro más flojo, con la peor
    // suerte, cae en los gajos de al lado. La fuerza (de 0 a 1) añade hasta una vuelta más.
    recorrido(fuerza, error) { return MINIMO + TOPE * error + 1 + 360 * fuerza; }

    // Del tiro sale el gajo: la fuerza orienta, pero manda la suerte.
    calcular({ fuerza, jugador, total = 24, error, azar = Math.random }) {
      const ancho = 360 / total;
      const normal = Math.sqrt(-2 * Math.log(1 - azar())) * Math.cos(2 * Math.PI * azar());
      const desvio = Math.max(-TOPE, Math.min(TOPE, normal)) * error;
      const meta = this.angulo + this.recorrido(fuerza, error) + desvio;
      const local = (((FLECHAS[jugador] - meta) % 360) + 360) % 360;
      const indice = Math.round(local / ancho) % total;
      // Distancia al centro del gajo. Nunca se para justo en una raya.
      let resto = local - Math.round(local / ancho) * ancho;
      const limites = total === 24 ? [-7.5, -2.5, 2.5, 7.5] : [-ancho / 2, ancho / 2];
      let ajuste = 0;
      for (const l of limites) if (Math.abs(resto - l) < 0.7) ajuste = (resto >= l ? l + 0.7 : l - 0.7) - resto;
      resto += ajuste;
      return { indice, sub: resto < -2.5 ? 0 : resto > 2.5 ? 2 : 1, giro: this.recorrido(fuerza, error) + desvio - ajuste };
    }

    // Gira en sentido horario los grados pedidos, frenando poco a poco.
    rodar(giro, total = 24, alTic = () => {}) {
      const ancho = 360 / total;
      const desde = this.angulo;
      const suave = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const tramo = suave ? giro % 360 : giro;
      const dura = suave ? 700 : 2900 + giro * 3.4;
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

  Object.assign(RDS, { Ruleta, ASPECTO, FLECHAS, onda });
})(typeof window !== 'undefined' ? window : globalThis);
