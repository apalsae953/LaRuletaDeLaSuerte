// Servidor de casa, sin dependencias: sirve el juego y pasa mensajes entre la tele y los móviles.
// Uso: node servidor.js   (el puerto se cambia con la variable de entorno PUERTO)
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PUERTO = Number(process.env.PUERTO) || 8123;
// Con --local solo se atiende a este ordenador (para probar).
const ANFITRION = process.argv.includes('--local') ? '127.0.0.1' : '0.0.0.0';
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const RUTAS = { '/': 'index.html', '/tele': 'index.html', '/m': 'movil.html' };
const MAXIMO = 32 * 1024;
const salas = new Map(); // código de sala -> Map(quién -> conexión abierta)

// Dirección de este ordenador en la red de casa; se descartan los adaptadores virtuales.
function direcciones() {
  const lista = [];
  for (const [nombre, redes] of Object.entries(os.networkInterfaces())) {
    for (const r of redes) if (r.family === 'IPv4' && !r.internal && !r.address.startsWith('169.254.')) lista.push({ ip: r.address, virtual: /virtual|vethernet|vmware|vbox|wsl|docker|vpn|tap|tun|tailscale|zerotier/i.test(nombre) });
  }
  return lista.sort((a, b) => a.virtual - b.virtual || b.ip.startsWith('192.168.') - a.ip.startsWith('192.168.')).map((x) => x.ip);
}
function json(res, estado, datos) {
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(datos));
}
function mandar(conexion, datos) { conexion.write(`data: ${JSON.stringify(datos)}\n\n`); }

function escuchar(req, res, sala, quien) {
  if (!salas.has(sala)) {
    if (salas.size >= 50) return json(res, 503, { error: 'Demasiadas salas' });
    salas.set(sala, new Map());
  }
  const gente = salas.get(sala);
  if (!gente.has(quien) && gente.size >= 12) return json(res, 503, { error: 'Sala llena' });
  const anterior = gente.get(quien);
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 1200\n\n');
  gente.set(quien, res);
  if (anterior) anterior.end();
  // Quien llega sabe si la tele está; la tele sabe quién entra y quién sale.
  if (quien === 'tele') gente.forEach((c, id) => { if (id !== 'tele') { mandar(c, { de: 'sala', tele: true }); mandar(res, { de: 'sala', entra: id }); } });
  else { mandar(res, { de: 'sala', tele: gente.has('tele') }); if (gente.has('tele')) mandar(gente.get('tele'), { de: 'sala', entra: quien }); }
  const latido = setInterval(() => res.write(': sigo aquí\n\n'), 15000);
  req.on('close', () => {
    clearInterval(latido);
    if (gente.get(quien) !== res) return;
    gente.delete(quien);
    if (quien === 'tele') gente.forEach((c) => mandar(c, { de: 'sala', tele: false }));
    else if (gente.has('tele')) mandar(gente.get('tele'), { de: 'sala', sale: quien });
    if (!gente.size) salas.delete(sala);
  });
  return undefined;
}
function enviar(req, res, sala, quien) {
  let cuerpo = '';
  let largo = 0;
  req.setEncoding('utf8');
  req.on('data', (t) => { largo += t.length; if (largo > MAXIMO) req.destroy(); else cuerpo += t; });
  req.on('end', () => {
    let m;
    try { m = JSON.parse(cuerpo); } catch { return json(res, 400, { error: 'Mensaje ilegible' }); }
    const destino = salas.get(sala)?.get(String(m && m.para));
    if (!destino) return json(res, 404, { error: 'No está en la sala' });
    mandar(destino, { de: quien, datos: m.datos });
    return json(res, 200, { ok: true });
  });
}
function archivo(res, ruta) {
  const raiz = __dirname;
  const nombre = RUTAS[ruta] || ruta.slice(1);
  // Solo salen la portada, el mando y las carpetas css y js.
  if (!/^(index\.html|movil\.html|(css|js)\/[\w-]+\.(css|js))$/.test(nombre)) return json(res, 404, { error: 'No existe' });
  return fs.readFile(path.join(raiz, nombre), (fallo, datos) => {
    if (fallo) return json(res, 404, { error: 'No existe' });
    res.writeHead(200, { 'Content-Type': `${TIPOS[path.extname(nombre)]}; charset=utf-8`, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    return res.end(datos);
  });
}

const servidor = http.createServer((req, res) => {
  let ruta;
  try { ruta = decodeURIComponent(new URL(req.url, 'http://casa').pathname); } catch { return json(res, 400, { error: 'Dirección ilegible' }); }
  if (ruta === '/api/red') return json(res, 200, { ips: direcciones(), puerto: PUERTO, salas: [...salas].filter(([, g]) => g.has('tele')).map(([c]) => c) });
  const partes = ruta.match(/^\/api\/sala\/([A-Z]{4})\/([a-z0-9]{4,20})$/);
  if (partes && req.method === 'GET') return escuchar(req, res, partes[1], partes[2]);
  if (partes && req.method === 'POST') return enviar(req, res, partes[1], partes[2]);
  if (req.method !== 'GET') return json(res, 405, { error: 'Así no' });
  return archivo(res, ruta);
});
servidor.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `El puerto ${PUERTO} ya está ocupado. Puede que el juego ya esté abierto en otra ventana.` : e.message);
  process.exit(1);
});
if (require.main === module) {
  servidor.listen(PUERTO, ANFITRION, () => {
    const [ip = 'localhost'] = direcciones();
    console.log(`\n  La ruleta de la suerte está en marcha. No cierres esta ventana.\n\n  En la tele:            http://${ip}:${PUERTO}/tele\n  Solo con un móvil:     http://${ip}:${PUERTO}\n  En este ordenador:     http://localhost:${PUERTO}/tele\n\n  Todos los aparatos tienen que estar en la misma wifi.\n  Si un móvil no entra: marca tu wifi como red privada en los ajustes de Windows\n  y permite el acceso de Node.js.\n`);
  });
}
module.exports = servidor;
