# Bitácora: La ruleta de la suerte en familia

## 1. Qué es
Juego web para tres atriles que reproduce el concurso de Antena 3. HTML, CSS y JavaScript sin dependencias ni compilación.
- Web: https://ruletasuerte131.vercel.app (`/tele` para la tele, `/m` para los móviles). Vercel publica la rama `main` del repositorio de GitHub.
- Arrancar en una pantalla: doble clic en `index.html`.
- Arrancar con tele y móviles sin internet: doble clic en `Jugar en la tele.bat`, o `node servidor.js` (con `--local` solo atiende a este ordenador; es la configuración `ruleta` de `.claude/launch.json`).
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
- `js/ruleta.js`: dibujo SVG, cálculo del tiro (`calcular`, `onda`) y giro. `js/sonido.js`: WebAudio sin archivos.
- `js/app.js`: interfaz; anima la cola de eventos del motor. `RDS.app` es la puerta que usa la tele.
- `servidor.js`: servidor de casa sin dependencias; archivos y mensajes por sala (EventSource y POST).
- `js/tele.js`: sala con QR, asientos, permisos y envío del estado a cada móvil. `js/enlace.js`: conexión (casa o directa por WebRTC). `js/qr.js`: generador de QR.
- `movil.html`, `js/movil.js`, `css/movil.css`: el mando, en la ruta `/m`. La tele usa `/tele`.
- `js/lib/peerjs.min.js`: PeerJS 1.5.5 (MIT), copiado del paquete npm; solo se carga en la web.
- `vercel.json`: rutas `/tele` y `/m`. `.vercelignore`: lo que no se publica.
- `test/`: pruebas de frases, motor, tiro y servidor, más el robot.

## 3. Decisiones y convenciones
- Comentarios en español y ningún emoticono.
- Scripts clásicos sobre el objeto global `RDS`, no módulos: así funciona con doble clic.
- Frases: Wikiquote (refranes y citas) y Wikidata (cine y canciones), sin clave. Si no hay red, banco local y generador.
- Cine: solo películas con más de 13 ediciones de Wikipedia, para evitar títulos desconocidos.
- Canciones: solo títulos e intérpretes, nunca letras (derechos de autor).
- `localStorage`: `rds.usadas` (historial), `rds.reserva`, `rds.ajustes`.
- Reglas contrastadas con Wikipedia y prensa: vocal 50 euros, solo cobra quien resuelve, quiebra conserva comodín y gajos de ayuda, final con R, S, F, Y, O más tres consonantes y una vocal en 10 segundos.
- Tiro: se mantiene pulsado para coger fuerza. Recorre siempre al menos media vuelta (norma del programa), entre 180 y 738 grados. No se enseña dónde caerá (petición del usuario) y el error es de 45 grados: ni con la fuerza perfecta se pasa del 13 % en la normal y del 24 % en la final.
- Ruleta: lo grande es la ruleta, no las letras (petición del usuario). Con la clase `gran-ruleta` se esconde el teclado mientras no hace falta y la ruleta ocupa el hueco; en la tele también se esconden los botones del turno. `--disco` es su diámetro. Al parar, la cámara se acerca al gajo y lo pone derecho (`acercar` en app.js).
- El recorte de la ruleta va en `body` y no en `html`: si no, en móviles reales ensancha la página y todo sale descentrado. Probar siempre con `isMobile`.
- Gajo de 1.000 € entre dos quiebras: sale con los gajos especiales, no se levanta y se retira antes del último panel.
- En la final, el coche es el gajo dorado del bote y va a la vista; el resto son sobres cerrados.
- Tele: la partida vive en la tele y el móvil es un mando. El móvil envía cuánto tiempo se pulsó, para que la red no estropee la puntería.
- La solución solo se envía a quien juzga, nunca a quien resuelve (salvo si hay un único móvil).
- CSS con `--dvh` y respaldo en `vh`, por las teles antiguas.
- Conexión en la web: de aparato a aparato con WebRTC. El servicio público de PeerJS solo los presenta. Se descartó guardar las salas en funciones de Vercel porque cada conexión puede caer en una máquina distinta.
- Presentador: una persona con su móvil. Ve la solución, da paso a los paneles y juzga. Mientras haya presentador solo se resuelve de viva voz, aunque llegue a mitad de programa. Puede llevar además los atriles de quien no tenga móvil.
- Al resolver escribiendo, la primera letra equivocada es fallo. En la final cuesta 3 segundos, para que no se pueda adivinar letra a letra.
- La letra oculta es siempre consonante. Crono: 2 minutos en total y 10 segundos por jugador (20 sin prisas) para su letra. Tras decirla, esté o no, ese jugador puede resolver o pasar (petición del usuario): 6 segundos (12 sin prisas) y pasa solo. Quien calla pasa el turno y, con el crono a cero, quien lo tiene conserva una última jugada.
- Resolver siempre lleva reloj propio y para el general: escribiendo, según las letras que falten; en voz alta, 20 segundos (40 sin prisas), y al acabarse decide quien juzga.
- Prueba de velocidad: fallar no quita el pulsador (petición del usuario). Los pulsadores van lisos en móviles y con la tele; con teclado y ratón, el atril dice su tecla (Q, B, P). Tras pulsar se ignoran los toques durante 0,6 segundos o más, porque el teclado sale en el mismo sitio y un toque de más contaba como error.
- Premio y gran premio son un secreto hasta que se levanta su gajo (petición del usuario; en el programa va en el reverso). Se cobran solo al resolver, no se pueden gastar antes y el gran premio exige las dos mitades.
- «Todas las vocales» las destapa de golpe (`descubrirJuntas`).
- Dos modos: escribir la solución o de viva voz.

## 4. Estado actual
- Funciona el programa corto (7 pruebas) y el completo (11), hasta el reparto final.
- Verificado: 47 pruebas; programas enteros en una pantalla (844x390, 390x700, 360x640), con el servidor de casa y con conexión directa en local, con presentador, recargas y errores al escribir.
- Publicado el 2026-12-26 y comprobado en la web con tele y móviles simulados: programas enteros, reconexión y tecleo rápido.
- Sin probar: tele y móviles reales, ni la conexión directa entre redes distintas (wifi y datos móviles). En modo casa, Windows puede bloquear la entrada de los móviles si el wifi figura como red pública o no se permite Node.js.
- No incluidos: paneles patrocinados ni secciones musicales con audio.
- La consulta de canciones a Wikidata tarda unos 10 segundos; se carga en segundo plano.

## 5. Próximos pasos
- Probar con la tele y los móviles de casa.
- Tras cada publicación, comprobar `/tele` y `/m` en la web.

## 6. Historial
- 2026-12-26: en el crono, quien dice una letra puede resolver antes de que pase el turno.
- 2026-12-26: ruleta más grande y con primer plano al parar, media vuelta mínima, premios en secreto, vocales a la vez, gajo de 1.000 €, tecla en el pulsador solo con teclado, y arreglado el ancho en móviles y una repetición de frases sin conexión.
- 2026-12-25: se puede pulsar siempre en velocidad, más tiempo para contestar, pulsadores lisos y solo viva voz con presentador.
- 2026-12-25: letra oculta solo consonante, tiempo por jugador en el crono y al resolver.
- 2026-12-25: conexión directa para la web de Vercel, tiro con más azar y sin marca, presentador con su móvil, error al momento al escribir y valor de los premios a la vista.
- 2026-12-25: ruleta entera al lanzar, tiro con puntería, bote visible en la final y modo tele con móviles de mando.
- 2026-12-25: primera versión completa del juego.
