// Conexión entre la tele y los móviles. Hay dos caminos con el mismo manejo:
// - Enlace: a través del servidor de casa (servidor.js), sin salir a internet.
// - EnlaceDirecto: en la web publicada, de aparato a aparato (WebRTC). El servicio público de
//   PeerJS solo los presenta; después, la partida viaja directamente entre ellos.
(function () {
  const RDS = (window.RDS = window.RDS || {});
  class Enlace {
    constructor({ sala, quien, alRecibir, alEstado = () => {} }) {
      this.url = `/api/sala/${sala}/${quien}`;
      this.n = 0;
      this.canal = new EventSource(this.url);
      this.canal.onopen = () => alEstado(true);
      this.canal.onerror = () => alEstado(false);
      this.canal.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } alRecibir(m); };
    }
    get abierto() { return this.canal.readyState === 1; }
    enviar(para, datos) {
      fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ para, datos: { ...datos, n: ++this.n } }) }).catch(() => {});
    }
    cerrar() { this.canal.close(); }
  }

  const LATIDO = 3000; // cada cuánto se saluda para saber que el otro sigue ahí
  const SILENCIO = 11000; // sin noticias durante este tiempo, se da por perdido
  const MAXIMO = 12; // móviles por sala
  const nombreDe = (sala) => `rds-sala-${sala.toLowerCase()}`;
  class EnlaceDirecto {
    constructor({ sala, quien, alRecibir, alEstado = () => {}, alFallar = () => {} }) {
      Object.assign(this, { sala, quien, alRecibir, alEstado, alFallar });
      this.esTele = quien === 'tele';
      this.gente = new Map(); // con quién se habla -> conexión
      this.n = 0;
      this.abierto = false;
      this.cerrado = false;
      this.intentos = 0;
      this.pulso = setInterval(() => this.latir(), LATIDO);
      this.alSalir = () => { if (this.peer) this.peer.destroy(); };
      this.alVolver = () => { if (!document.hidden) this.comprobar(); };
      window.addEventListener('pagehide', this.alSalir);
      document.addEventListener('visibilitychange', this.alVolver);
      this.abrir();
    }
    abrir() {
      if (this.cerrado) return;
      clearTimeout(this.reloj);
      this.reloj = null;
      const peer = (this.peer = this.esTele ? new window.Peer(nombreDe(this.sala), { debug: 0 }) : new window.Peer({ debug: 0 }));
      const vigente = () => !this.cerrado && this.peer === peer;
      peer.on('open', () => {
        if (!vigente()) return;
        this.intentos = 0;
        if (this.esTele) this.estado(true); else this.llamar();
      });
      peer.on('connection', (c) => { if (vigente() && this.esTele) this.acoger(c); });
      // Si se cae el servicio que presenta, los móviles ya conectados siguen jugando.
      peer.on('disconnected', () => setTimeout(() => { if (vigente() && !peer.destroyed && peer.disconnected) peer.reconnect(); }, 2000));
      peer.on('error', (e) => { if (vigente()) this.fallo(e.type); });
      if (!this.esTele) this.limite = setTimeout(() => { if (vigente() && !this.abierto) this.reintentar(0); }, 15000);
    }
    fallo(tipo) {
      if (tipo === 'browser-incompatible') return this.alFallar('navegador');
      if (tipo === 'unavailable-id') {
        // Tras recargar la tele, su nombre tarda un poco en quedar libre.
        if (++this.intentos > 5) return this.alFallar('ocupada');
        return this.reintentar(2000);
      }
      if (tipo === 'peer-unavailable') { this.alRecibir({ de: 'sala', tele: false }); return this.reintentar(3000); }
      if (this.esTele && this.abierto) return undefined;
      this.estado(false);
      return this.reintentar(3000);
    }
    estado(bien) { this.abierto = bien; this.alEstado(bien); }
    reintentar(ms) {
      if (this.cerrado || this.reloj) return;
      clearTimeout(this.limite);
      this.reloj = setTimeout(() => {
        const viejo = this.peer;
        this.peer = null;
        this.gente.clear();
        if (viejo) viejo.destroy();
        this.abrir();
      }, ms);
    }
    // El móvil llama a la tele.
    llamar() {
      const c = this.peer.connect(nombreDe(this.sala), { reliable: true, serialization: 'json', metadata: { quien: this.quien } });
      c.on('open', () => {
        c.visto = Date.now();
        this.gente.set('tele', c);
        this.estado(true);
        this.alRecibir({ de: 'sala', tele: true });
      });
      c.on('data', (d) => this.llega('tele', c, d));
      c.on('close', () => this.perder('tele', c));
    }
    // La tele recibe a un móvil.
    acoger(c) {
      const quien = String((c.metadata && c.metadata.quien) || '');
      if (!/^m[a-z0-9]{4,19}$/.test(quien) || (!this.gente.has(quien) && this.gente.size >= MAXIMO)) return c.close();
      c.on('open', () => {
        const antes = this.gente.get(quien);
        c.visto = Date.now();
        this.gente.set(quien, c);
        if (antes && antes !== c) antes.close();
        this.alRecibir({ de: 'sala', entra: quien });
      });
      c.on('data', (d) => this.llega(quien, c, d));
      c.on('close', () => this.perder(quien, c));
      return undefined;
    }
    llega(quien, c, d) {
      c.visto = Date.now();
      if (d && d.datos && this.gente.get(quien) === c) this.alRecibir({ de: quien, datos: d.datos });
    }
    perder(quien, c) {
      if (this.cerrado || this.gente.get(quien) !== c) return;
      this.gente.delete(quien);
      if (this.esTele) return this.alRecibir({ de: 'sala', sale: quien });
      this.estado(false);
      return this.reintentar(1000);
    }
    latir() {
      this.gente.forEach((c, quien) => {
        if (Date.now() - c.visto > SILENCIO) { this.perder(quien, c); c.close(); } else if (c.open) c.send({ latido: 1 });
      });
    }
    // Al encender otra vez la pantalla del móvil, se mira si la conexión sigue viva.
    comprobar() {
      const c = this.gente.get('tele');
      if (this.esTele || !c) return;
      const antes = c.visto;
      if (c.open) c.send({ latido: 1 });
      setTimeout(() => { if (c.visto === antes) this.perder('tele', c); }, LATIDO + 500);
    }
    enviar(para, datos) {
      const c = this.gente.get(para);
      if (c && c.open) c.send({ datos: { ...datos, n: ++this.n } });
    }
    cerrar() {
      this.cerrado = true;
      clearInterval(this.pulso);
      clearTimeout(this.reloj);
      clearTimeout(this.limite);
      window.removeEventListener('pagehide', this.alSalir);
      document.removeEventListener('visibilitychange', this.alVolver);
      if (this.peer) this.peer.destroy();
    }
  }

  // Datos del servidor de casa, o null si se juega desde la web publicada.
  async function buscarCasa() {
    if (location.protocol === 'https:' || !/^(localhost|\d+(\.\d+){3})$/.test(location.hostname)) return null;
    try { const r = await fetch('/api/red'); return r.ok ? await r.json() : null; } catch { return null; }
  }
  // La librería solo se descarga si hace falta.
  function cargarPeer() {
    if (window.Peer) return Promise.resolve();
    return new Promise((bien, mal) => {
      const s = document.createElement('script');
      s.src = '/js/lib/peerjs.min.js';
      s.onload = bien;
      s.onerror = () => { s.remove(); mal(new Error('No se pudo cargar la conexión')); };
      document.head.append(s);
    });
  }
  async function enlazar(casa, opciones) {
    if (casa) return new Enlace(opciones);
    await cargarPeer();
    return new EnlaceDirecto(opciones);
  }
  // Evita que la pantalla se apague a mitad de partida, si el aparato lo permite.
  let candado = null;
  let despierto = false;
  async function pedirCandado() {
    if (!despierto || candado || document.hidden || !navigator.wakeLock) return;
    try { candado = await navigator.wakeLock.request('screen'); candado.addEventListener('release', () => { candado = null; }); } catch { candado = null; }
  }
  document.addEventListener('visibilitychange', pedirCandado);
  function mantenerDespierto() { despierto = true; pedirCandado(); }

  Object.assign(RDS, { buscarCasa, enlazar, mantenerDespierto });
})();
