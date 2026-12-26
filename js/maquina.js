// Concursante automático: juega con lo que se ve en el panel, con un punto de intuición.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  // Frecuencia aproximada de las letras en castellano.
  const PESO = { E: 13, A: 12, O: 9, S: 8, R: 7, N: 7, I: 6, D: 6, L: 5, C: 5, T: 5, U: 4, M: 3, P: 3, B: 1.5, G: 1.2, V: 1, Y: 1, Q: 1, H: 0.8, F: 0.8, Z: 0.5, J: 0.5, Ñ: 0.3, X: 0.2, K: 0.05, W: 0.05 };

  class Maquina {
    constructor(motor) { this.m = motor; this.umbrales = new Map(); }

    // Cada máquina «ve» el panel cuando hay suficientes letras; varía en cada panel.
    umbral(j) {
      const clave = this.m.panel.texto + j;
      if (!this.umbrales.has(clave)) this.umbrales.set(clave, 0.55 + this.m.azar() * 0.35);
      return this.umbrales.get(clave);
    }
    letra(candidatas) {
      const m = this.m;
      const libres = [...candidatas].filter((l) => !m.panel.dichas.includes(l) && !(m.final && m.final.pedidas.includes(l)));
      const presentes = libres.filter((l) => m.ocultas((b) => b === l).length);
      // Cuantas más letras se ven, más fácil es deducir una que está.
      const lista = presentes.length && m.azar() < 0.35 + m.proporcion * 0.7 ? presentes : libres;
      let r = m.azar() * lista.reduce((s, l) => s + PESO[l], 0);
      return lista.find((l) => (r -= PESO[l]) <= 0) || lista[0];
    }
    rival() {
      const m = this.m;
      const valor = (x) => x.marcador + x.gajos.length * 60;
      return m.jugadores.filter((x) => x.indice !== m.turno).sort((a, b) => valor(b) - valor(a));
    }
    // ¿Se lanza a pulsar en la prueba de velocidad?
    quierePulsar(j) {
      const r = this.m.rondaActual;
      const visto = r.vuelta / r.orden.length;
      const parte = r.variante === 'palabra' ? visto * 0.45 : visto;
      // Tras fallar espera a ver más letras, para no acaparar el pulsador.
      return parte > this.umbral(j) + r.fallos[j] * 0.15 && this.m.azar() < 0.4;
    }
    acierta() { return this.m.azar() < 0.9; }

    // Ejecuta la acción que toca. Devuelve el nombre de la acción para que la pantalla la anime.
    decidir() {
      const m = this.m;
      const j = m.turno;
      switch (m.fase) {
        case 'turno': {
          const u = m.usables();
          const sabe = m.proporcion > this.umbral(j);
          if (u.includes('robo') && this.rival()[0].marcador >= 150) return ['usar', 'robo'];
          if ((u.includes('doble') || u.includes('super')) && m.ultima.tipo === 'cifra' && m.ultima.valor >= 100 && m.proporcion > 0.3) return ['usar', u.includes('doble') ? 'doble' : 'super'];
          if (m.opcionBote && m.proporcion > this.umbral(j) - 0.15) return ['resolver'];
          if (sabe && (!m.puedeTirar || m.actual.marcador >= 250 || m.proporcion > 0.85)) return ['resolver'];
          if (u.includes('vocales') && m.proporcion < 0.5) return ['usar', 'vocales'];
          if (m.puedeComprar && (!m.puedeTirar || (m.actual.marcador >= 100 && m.azar() < 0.4))) return ['vocal', this.letra(RDS.VOCALES)];
          return m.puedeTirar ? ['tirar'] : ['resolver'];
        }
        case 'consonante': case 'doble': return ['consonante', this.letra(RDS.CONSONANTES)];
        case 'expres':
          if (m.proporcion > this.umbral(j) - 0.1 || !m.quedanConsonantes) return ['resolver'];
          return ['consonante', this.letra(RDS.CONSONANTES)];
        case 'crono':
          if (m.proporcion > this.umbral(j)) return ['resolver'];
          if (m.rondaActual.dicha) return ['paso'];
          return ['letra', this.letra(m.quedanConsonantes ? RDS.CONSONANTES + (m.quedanVocales ? RDS.VOCALES : '') : RDS.VOCALES)];
        case 'ofertaExpres': return ['expres', m.proporcion > 0.45];
        case 'comodin': return ['comodin', true];
        case 'dar': return ['dar', this.rival().slice(-1)[0].indice];
        case 'robar': return ['robar', this.rival()[0].indice];
        case 'elegir': return ['tema', m.entero(2)];
        case 'pregunta': return ['pregunta', m.azar() < 0.7 ? m.panel.respuesta : m.opciones[0]];
        case 'enigma': return ['enigma', m.azar() < 0.35 + 0.25 * m.rondaActual.parte ? m.rondaActual.enigma.respuesta : m.opciones[0]];
        case 'finalAyuda': return ['ayuda', [0, 1, 2].find((i) => !m.final.abiertas.includes(i))];
        case 'finalRuleta': return ['girarFinal'];
        case 'finalLetras': return ['letraFinal', this.letra(m.final.consonantes ? RDS.CONSONANTES : RDS.VOCALES)];
        case 'finalReloj': return m.proporcion > 0.45 ? ['resolver'] : ['rendirse'];
        default: return null;
      }
    }
  }
  RDS.Maquina = Maquina;
})(typeof window !== 'undefined' ? window : globalThis);
