// Proveedor de frases: mezcla API públicas, generador y banco local, y recuerda
// en el navegador todo lo que ya ha salido para no repetirlo.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  const CLAVE_USADAS = 'rds.usadas';
  const CLAVE_RESERVA = 'rds.reserva';
  const MAX_USADAS = 6000;
  const MAX_RESERVA = 700; // por tipo
  const LIMITE_MS = 25000;

  // Filtro familiar: descarta lo malsonante, lo violento y lo rancio de los refranes antiguos.
  const VETADAS = new RegExp(
    '(put[aoe]|mierd|\\bcul[oa]|coñ|jod[aeio]|cag[aoóu]|\\bme[ae]r?\\b|\\bped[oa]s?\\b|tet[ao]|parir|\\bpare\\b|preñ|cornud|cuern|' +
    'mat(ar|a|an|é|ó)\\b|muert|muer|mor(ir|ía|ta)|asesin|ahorc|sangr|suicid|cadáver|tumba|entierr|sepult|' +
    'mujer|hembra|suegr|viud|donc|moza|casad|marido|ramer|adúlt|virg|sex|desnud|ninf[óo]m|cama\\b|amante|lujur|' +
    'gitan|moro|jud[ií]|negr[oa]|indio|esclav|cojo|tuert|ciego|manco|jorob|enan|borrach|' +
    'diabl|demoni|infier|cura\\b|fraile|monja|pap[ae]\\b|guerra|pistol|droga|hitler|franco\\b|violen|violac|palo\\b|azot)', 'i');

  function apta(texto, min, max) {
    if (texto.length < min || texto.length > max) return false;
    if (/[^A-ZÁÉÍÓÚÜÑa-záéíóúüñ0-9 ,.;:¿?¡!'\-]/.test(texto)) return false;
    if (VETADAS.test(texto)) return false;
    return RDS.componer(texto) !== null;
  }

  // Limpia el wikitexto de una línea de Wikiquote.
  function limpiarWiki(linea) {
    return linea
      .replace(/<ref[^>]*\/>/gi, '').replace(/<ref[\s\S]*?(<\/ref>|$)/gi, '').replace(/<br\s*\/?>/gi, ' ')
      .replace(/\{\{[^}]*\}\}/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
      .replace(/'{2,}/g, '').replace(/^[*:\s]+/, '').replace(/[«»“”"]/g, '').replace(/\s+/g, ' ')
      .trim().replace(/[.;,:]+$/, '').trim();
  }

  async function traer(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(LIMITE_MS) });
    if (!r.ok) throw new Error('Respuesta ' + r.status);
    return r.json();
  }
  async function wikiquote(pagina) {
    const d = await traer('https://es.wikiquote.org/w/api.php?origin=*&format=json&formatversion=2&action=parse&prop=wikitext&page=' + encodeURIComponent(pagina));
    return (d.parse && d.parse.wikitext) || '';
  }
  async function wikidata(consulta) {
    const d = await traer('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(consulta));
    return d.results.bindings.map((b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value])));
  }

  const fuentes = {
    async refran(azar) {
      const letras = 'ABCDEFGHLMNOPQSTUVYZ';
      const dos = [0, 1].map(() => letras[Math.floor(azar() * letras.length)]);
      const texto = (await Promise.all([...new Set(dos)].map((l) => wikiquote(`Refranes en español (${l})`)))).join('\n');
      return texto.split('\n').filter((x) => /^\*[^*]/.test(x)).map(limpiarWiki)
        .filter((t) => apta(t, 18, 46)).map((t) => ({ texto: t, pista: 'Dicho popular', categoria: 'Refrán' }));
    },
    async celebre(azar) {
      const autores = ['Miguel de Cervantes', 'Albert Einstein', 'Oscar Wilde', 'Groucho Marx', 'Séneca', 'Confucio', 'Voltaire',
        'Gandhi', 'Victor Hugo', 'Mark Twain', 'Benjamin Franklin', 'Leonardo da Vinci', 'William Shakespeare', 'Johann Wolfgang von Goethe',
        'Francisco de Quevedo', 'Baltasar Gracián', 'Platón', 'Aristóteles', 'Napoleón Bonaparte', 'Pablo Picasso'];
      const primero = Math.floor(azar() * autores.length);
      const elegidos = [0, 7, 13].map((salto) => autores[(primero + salto) % autores.length]);
      const paginas = await Promise.all(elegidos.map((a) => wikiquote(a).catch(() => '')));
      return elegidos.flatMap((autor, i) => paginas[i].split('\n').filter((x) => /^\*\s*[«“"]/.test(x))
        .map((x) => limpiarWiki((x.match(/[«“"](.+?)[»”"]/) || ['', ''])[1]))
        .filter((t) => apta(t, 18, 46)).map((t) => ({ texto: t, pista: autor, categoria: 'Frase célebre' })));
    },
    async pelicula() {
      const filas = await wikidata('SELECT ?l (MIN(YEAR(?d)) AS ?y) WHERE{ ?f wdt:P495 wd:Q29; wdt:P31 wd:Q11424; wdt:P577 ?d; wikibase:sitelinks ?s; rdfs:label ?l. FILTER(?s>13 && lang(?l)="es")} GROUP BY ?l LIMIT 1500');
      return filas.filter((f) => apta(f.l, 9, 40) && !/\b(the|of|and|in|my|to)\b/i.test(f.l)).map((f) => ({ texto: f.l, pista: `Película estrenada en ${f.y}`, categoria: 'Cine español' }));
    },
    async cancion() {
      const filas = await wikidata('SELECT DISTINCT ?l ?ar WHERE{ ?p wdt:P27 wd:Q29. ?f wdt:P175 ?p; wdt:P407 wd:Q1321; wikibase:sitelinks ?s; wdt:P31 ?t. FILTER(?s>2) VALUES ?t{wd:Q7366 wd:Q134556 wd:Q105543609} ?f rdfs:label ?l. FILTER(lang(?l)="es") ?p rdfs:label ?ar. FILTER(lang(?ar)="es")} LIMIT 1500');
      return filas.filter((f) => apta(f.l, 9, 40) && !/\b(session|remix|vol|the|of|and|you|my|to)\b/i.test(f.l))
        .map((f) => ({ texto: f.l, pista: f.ar, categoria: 'Canción' }));
    },
  };

  class Frases {
    constructor({ almacen = null, azar = Math.random } = {}) {
      this.almacen = almacen;
      this.azar = azar;
      this.usadas = new Set(this.leer(CLAVE_USADAS, []));
      this.reserva = Object.assign({ refran: [], celebre: [], pelicula: [], cancion: [] }, this.leer(CLAVE_RESERVA, {}));
    }
    leer(clave, defecto) {
      try { return JSON.parse(this.almacen.getItem(clave)) || defecto; } catch { return defecto; }
    }
    guardar(clave, valor) {
      try { this.almacen.setItem(clave, JSON.stringify(valor)); } catch { /* sin espacio o sin almacén: se sigue en memoria */ }
    }
    uno(l) { return l[Math.floor(this.azar() * l.length)]; }
    barajar(l) {
      const a = [...l];
      for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.azar() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
      return a;
    }
    nueva(f) { return f && !this.usadas.has(RDS.soloLetras(f.texto)); }
    marcar(f) {
      const k = RDS.soloLetras(f.texto);
      this.usadas.delete(k);
      this.usadas.add(k);
      while (this.usadas.size > MAX_USADAS) this.usadas.delete(this.usadas.values().next().value);
      this.guardar(CLAVE_USADAS, [...this.usadas]);
      return f;
    }
    get disponibles() { return Object.values(this.reserva).flat().filter((f) => this.nueva(f)).length; }

    // Rellena la reserva desde internet. Cada fuente que falle se ignora sin parar el juego.
    async cargar(alAvanzar = () => {}) {
      const pedir = Object.keys(fuentes).filter((t) => this.reserva[t].filter((f) => this.nueva(f)).length < 150);
      await Promise.all(pedir.map(async (tipo) => {
        try {
          const nuevas = this.barajar(await fuentes[tipo](this.azar)).filter((f) => this.nueva(f));
          const vistas = new Set();
          this.reserva[tipo] = [...nuevas, ...this.reserva[tipo]].filter((f) => {
            const k = RDS.soloLetras(f.texto);
            return this.nueva(f) && !vistas.has(k) && vistas.add(k);
          }).slice(0, MAX_RESERVA);
          this.guardar(CLAVE_RESERVA, this.reserva);
          alAvanzar(this.disponibles);
        } catch { /* sin conexión: quedan el banco local y el generador */ }
      }));
      return this.disponibles;
    }

    // Elige la primera frase sin usar entre varias listas; si todas están gastadas, repite la más antigua.
    elegir(candidatas) {
      const mezcla = this.barajar(candidatas);
      const libre = mezcla.find((f) => this.nueva(f) && RDS.componer(f.texto));
      if (libre) return this.marcar(libre);
      const orden = [...this.usadas];
      mezcla.sort((a, b) => orden.indexOf(RDS.soloLetras(a.texto)) - orden.indexOf(RDS.soloLetras(b.texto)));
      return this.marcar(mezcla[0]);
    }
    deReserva(tipo) { return this.reserva[tipo].filter((f) => this.nueva(f)); }
    generada(tipo) {
      let f;
      for (let i = 0; i < 40; i++) { f = RDS.generador.generar(tipo, this.azar); if (this.nueva(f)) break; }
      return this.marcar(f);
    }
    canciones() {
      return RDS.base_.canciones.map(([a, t]) => ({ texto: t, pista: a, categoria: 'Canción' })).filter((f) => RDS.soloLetras(f.texto).length > 7);
    }
    // Prefiere internet la mitad de las veces para dar variedad.
    mezclar(tipo, locales) {
      const red = this.deReserva(tipo);
      const quedan = locales.filter((f) => this.nueva(f));
      return this.elegir(red.length && (!quedan.length || this.azar() < 0.55) ? red : locales);
    }

    pedir(tipo, { evitar = '' } = {}) {
      const B = RDS.base_;
      switch (tipo) {
        case 'musica': {
          return this.mezclar('cancion', this.canciones());
        }
        case 'velocidad': {
          const r = this.azar();
          // Si no quedan canciones por estrenar, mejor un titular nuevo que repetir.
          const quedan = this.deReserva('cancion').length || this.canciones().some((f) => this.nueva(f) && RDS.componer(f.texto));
          if (r < 0.45 && quedan) return this.pedir('musica');
          return this.generada(r < 0.8 ? 'titular' : 'amable');
        }
        case 'palabra': {
          const todas = Object.entries(B.palabras).flatMap(([pista, l]) => l.split(',').map((texto) => ({ texto, pista, categoria: 'Panel de la palabra' })));
          return this.elegir(todas);
        }
        case 'celebre':
          return this.mezclar('celebre', B.celebres.map(([a, t]) => ({ texto: t, pista: a, categoria: 'Frase célebre' })).filter((f) => f.texto.length > 17));
        case 'normal': {
          const refran = evitar !== 'Refrán' && this.azar() < 0.3;
          if (refran) return this.mezclar('refran', B.refranes.map((t) => ({ texto: t, pista: 'Dicho popular', categoria: 'Refrán' })));
          const cats = Object.keys(B.tematicos).filter((c) => c !== evitar);
          // Se prefieren las categorías que aún tienen frases sin estrenar.
          const deCat = (c) => B.tematicos[c].map(([pista, texto]) => ({ texto, pista, categoria: c }));
          const vivas = cats.filter((c) => deCat(c).some((f) => this.nueva(f)));
          if (!vivas.length) return this.mezclar('refran', cats.flatMap(deCat));
          return this.elegir(deCat(this.uno(vivas)));
        }
        case 'comida': return this.generada('comida');
        case 'pregunta': return this.pregunta();
        case 'enigma': {
          const libres = B.enigmas.filter((e) => this.nueva({ texto: e.pistas[0] }));
          const e = this.uno(libres.length ? libres : B.enigmas);
          e.pistas.forEach((texto) => this.marcar({ texto }));
          const otras = this.barajar(B.enigmas.filter((x) => x.grupo === e.grupo && x !== e)).slice(0, 2).map((x) => x.respuesta);
          return { ...e, opciones: this.barajar([e.respuesta, ...otras]) };
        }
        case 'final': {
          const r = this.azar();
          const pelis = B.peliculas.map((t) => ({ texto: t, pista: 'Título de película', categoria: 'Ruleta final' }));
          const expr = B.expresiones.map((t) => ({ texto: t, pista: 'Expresión popular', categoria: 'Ruleta final' }));
          return { ...(r < 0.5 ? this.mezclar('pelicula', pelis) : this.elegir(expr)), categoria: 'Ruleta final' };
        }
        default: throw new Error('Tipo de frase desconocido: ' + tipo);
      }
    }

    pregunta() {
      const B = RDS.base_;
      const r = this.azar();
      const de = (tabla, enunciado, pista) => tabla.map(([a, b]) => ({ texto: enunciado(a), pista, respuesta: b, falsas: tabla }));
      let lista;
      if (r < 0.3) lista = de(B.capitales, (p) => `¿Cuál es la capital de ${p}?`, 'Geografía');
      else if (r < 0.5) lista = de(B.obras, (o) => `¿Quién es el autor de ${o.replace(/^El /, 'el ')}?`.replace('de el ', 'del '), 'Arte y letras');
      else if (r < 0.75) lista = B.preguntas.map(([texto, ok, ...mal]) => ({ texto, pista: 'Cultura general', respuesta: ok, opciones: [ok, ...mal] }));
      else lista = B.verdaderoFalso.map(([texto, v]) => ({ texto, pista: '¿Verdadero o falso?', respuesta: v ? 'Verdadero' : 'Falso', opciones: ['Verdadero', 'Falso'], fijo: true }));
      const f = this.elegir(lista);
      const opciones = f.opciones || [f.respuesta, ...this.barajar(f.falsas.map((x) => x[1]).filter((x) => x !== f.respuesta)).slice(0, 2)];
      return { texto: f.texto, pista: f.pista, categoria: 'Panel con pregunta', respuesta: f.respuesta, opciones: f.fijo ? opciones : this.barajar(opciones) };
    }
  }

  Object.assign(RDS, { Frases, apta, limpiarWiki, fuentesFrases: fuentes });
})(typeof window !== 'undefined' ? window : globalThis);
