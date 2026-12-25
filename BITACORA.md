# Bitácora: La ruleta de la suerte en familia

## 1. Qué es
Juego web para tres atriles que reproduce el concurso de Antena 3. HTML, CSS y JavaScript sin dependencias ni compilación.
- Arrancar en una pantalla: doble clic en `index.html`.
- Arrancar con tele y móviles: doble clic en `Jugar en la tele.bat`, o `node servidor.js` (con `--local` solo atiende a este ordenador; es la configuración `ruleta` de `.claude/launch.json`).
- Probar: `node --test "test/*.test.js"` (con comillas y comodín; pasar la carpeta falla en Node 22 en Windows).
- Robot de interfaz: cargar `test/robot-navegador.js` en la página y ejecutar `await robot({ programa: 'completo' })`.

## 2. Mapa
- `index.html`: portada, plató y diálogo de reglas.
- `css/estilo.css`: todo deriva de `--w` (ancho del plató). Al final, los ajustes para móvil vertical, pequeño y apaisado.
- `js/panel.js`: reparte la frase en las 52 casillas (12, 14, 14, 12) y normaliza letras.
- `js/frases-base.js`: banco local de unas 730 frases.
- `js/generador.js`: frases al azar por combinación (unas 21.000).
- `js/frases.js`: fuentes de internet, filtro familiar (`VETADAS`) e historial para no repetir.
- `js/motor.js`: reglas como máquina de fases; no toca la pantalla, emite eventos.
- `js/maquina.js`: jugadores automáticos.
- `js/ruleta.js`: dibujo SVG, puntería (`apuntar`, `calcular`, `onda`) y giro. `js/sonido.js`: WebAudio sin archivos.
- `js/app.js`: interfaz; anima la cola de eventos del motor. `RDS.app` es la puerta que usa la tele.
- `servidor.js`: servidor de casa sin dependencias; archivos y mensajes por sala (EventSource y POST).
- `js/tele.js`: sala con QR, asientos, permisos y envío del estado a cada móvil. `js/enlace.js`: conexión. `js/qr.js`: generador de QR.
- `movil.html`, `js/movil.js`, `css/movil.css`: el mando, en la ruta `/m`. La tele usa `/tele`.
- `test/`: pruebas de frases, motor, tiro y servidor, más el robot.

## 3. Decisiones y convenciones
- Comentarios en español y ningún emoticono.
- Scripts clásicos sobre el objeto global `RDS`, no módulos: así funciona con doble clic.
- Frases: Wikiquote (refranes y citas) y Wikidata (cine y canciones), sin clave. Si no hay red, banco local y generador.
- Cine: solo películas con más de 13 ediciones de Wikipedia, para evitar títulos desconocidos.
- Canciones: solo títulos e intérpretes, nunca letras (derechos de autor).
- `localStorage`: `rds.usadas` (historial), `rds.reserva`, `rds.ajustes`.
- Reglas contrastadas con Wikipedia y prensa: vocal 50 euros, solo cobra quien resuelve, quiebra conserva comodín y gajos de ayuda, final con R, S, F, Y, O más tres consonantes y una vocal en 10 segundos.
- Tiro: se mantiene pulsado y una marca recorre la ruleta. Error de 11 grados en la normal y 20 en la final: apuntando bien se acierta cerca de la mitad de las veces.
- En la final, el coche es el gajo dorado del bote y va a la vista; el resto son sobres cerrados.
- Tele: la partida vive en la tele y el móvil es un mando. El móvil envía cuánto tiempo se pulsó, para que la red no estropee la puntería.
- La solución solo se envía a quien juzga, nunca a quien resuelve (salvo si hay un único móvil).
- CSS con `--dvh` y respaldo en `vh`, por las teles antiguas.
- Dos modos: escribir la solución o de viva voz con un presentador que valida.

## 4. Estado actual
- Funciona el programa corto (7 pruebas) y el completo (11), hasta el reparto final.
- Verificado: 38 pruebas; programas enteros en una pantalla (1366x625, 844x390, 390x700) y con tele y uno, dos o tres móviles simulados, con recargas y de viva voz.
- Sin probar: una tele y móviles reales. Windows puede bloquear la entrada de los móviles si el wifi figura como red pública o no se permite Node.js.
- A 360x640 el teclado invade 4 px de la ruleta; no afecta al juego.
- No incluidos: paneles patrocinados ni secciones musicales con audio.
- La consulta de canciones a Wikidata tarda unos 10 segundos; se carga en segundo plano.

## 5. Próximos pasos
- Probar con la tele y los móviles de casa.
- Publicarlo en internet, para no depender del ordenador. `servidor.js` guarda las salas en memoria: necesita un alojamiento con proceso continuo.

## 6. Historial
- 2026-12-25: ruleta entera al lanzar, tiro con puntería, bote visible en la final y modo tele con móviles de mando.
- 2026-12-25: primera versión completa del juego.
