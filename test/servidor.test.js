// Pruebas del servidor de casa: archivos permitidos y mensajes entre la tele y un móvil.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const servidor = require('../servidor.js');

test('servidor: sirve solo el juego y reparte los mensajes de la sala', async (t) => {
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  const puerto = servidor.address().port;
  const abiertas = [];
  t.after(() => { abiertas.forEach((q) => q.destroy()); servidor.close(); });
  const pedir = (path, method = 'GET', cuerpo) => new Promise((r, mal) => { const q = http.request({ port: puerto, host: '127.0.0.1', path, method }, (s) => { let d = ''; s.on('data', (x) => { d += x; }); s.on('end', () => r({ estado: s.statusCode, d })); }); q.on('error', mal); q.end(cuerpo); });
  for (const p of ['/', '/tele', '/m', '/js/app.js', '/css/movil.css']) assert.equal((await pedir(p)).estado, 200, p);
  for (const p of ['/servidor.js', '/BITACORA.md', '/.claude/launch.json', '/../servidor.js', '/js/..%2fservidor.js', '/js/%2e%2e/servidor.js', '/test/motor.test.js', '/%']) assert.notEqual((await pedir(p)).estado, 200, p);
  const oir = (quien) => new Promise((r) => { const lista = []; const q = http.get({ port: puerto, host: '127.0.0.1', path: `/api/sala/ABCD/${quien}` }, (s) => { s.on('data', (x) => { for (const m of String(x).matchAll(/data: (.*)/g)) lista.push(JSON.parse(m[1])); }); s.on('error', () => {}); r(lista); }); q.on('error', () => {}); abiertas.push(q); });
  const pausa = () => new Promise((r) => setTimeout(r, 60));
  const tele = await oir('tele'); const movil = await oir('movil1'); await pausa();
  assert.deepEqual(tele, [{ de: 'sala', entra: 'movil1' }]); assert.deepEqual(movil, [{ de: 'sala', tele: true }]);
  assert.deepEqual(JSON.parse((await pedir('/api/red')).d).salas, ['ABCD']);
  await pedir('/api/sala/ABCD/movil1', 'POST', JSON.stringify({ para: 'tele', datos: { tipo: 'cargar' } })); await pausa();
  assert.deepEqual(tele.at(-1), { de: 'movil1', datos: { tipo: 'cargar' } });
  assert.equal((await pedir('/api/sala/ABCD/movil1', 'POST', 'nada')).estado, 400);
  assert.equal((await pedir('/api/sala/ZZZZ/movil1', 'POST', '{"para":"tele"}')).estado, 404);
  abiertas[1].destroy(); await pausa();
  assert.deepEqual(tele.at(-1), { de: 'sala', sale: 'movil1' });
});
