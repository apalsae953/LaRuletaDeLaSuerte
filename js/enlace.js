// Conexión con la sala: recibe por un canal abierto (EventSource) y envía con peticiones sueltas.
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
    enviar(para, datos) {
      return fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ para, datos: { ...datos, n: ++this.n } }) }).then((r) => r.ok, () => false);
    }
    cerrar() { this.canal.close(); }
  }
  RDS.Enlace = Enlace;
})();
