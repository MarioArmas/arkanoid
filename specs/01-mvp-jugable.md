# SPEC 01 — MVP jugable de Arkanoid

> **Estado:** Implementado
> **Depende de:** —
> **Fecha:** 2026-12-01
> **Objetivo:** Un nivel jugable en el navegador con paleta, bola, muro de ladrillos que se agrietan con cada golpe, puntos, 3 vidas y pantallas de inicio, pausa, Game Over y Victoria.

## Por qué existe esta spec

El repositorio solo contiene assets (`assets/spritesheet-breakout.png`, `assets/spritesheet.js`, dos sonidos). Esta spec define la primera versión jugable sobre la que se construirán las siguientes.

El spritesheet trae 5 cuadros de grieta progresiva por color. Por eso el MVP usa ladrillos de varios golpes en vez de ladrillos de un golpe.

## Alcance

**Entra:**

- `index.html`, `style.css` y `game.js` en la raíz, sin dependencias ni módulos ES (funciona abriendo `index.html` con doble clic).
- Canvas de 480×640 centrado en la página.
- Paleta controlada con teclado (← → y A/D) y con el ratón (sigue la X del cursor).
- Bola pegada a la paleta hasta lanzarla con Espacio o clic.
- Rebote en paredes laterales, techo, paleta y ladrillos.
- Ángulo de rebote en la paleta según el punto de impacto (centro vertical, extremos hasta 60°), con velocidad constante.
- Muro de 6 filas × 10 columnas con ladrillos de color de 5 golpes y ladrillos grises de 2 golpes.
- Cada golpe avanza el cuadro de grieta del sprite y al romperse se reproduce la animación de explosión.
- Puntuación: 10 por golpe y 50 extra al romper un ladrillo.
- 3 vidas. Perder la bola resta una vida y la devuelve a la paleta.
- Estados: Inicio, Jugando, Pausa (P/Esc), Game Over y Victoria. Todos se dibujan en el canvas.
- HUD con puntos y vidas.
- Sonidos `ball-bounce.mp3` y `break-sound.mp3`.
- Añadir `DAMAGE_FRAMES` a `assets/spritesheet.js`.

**Fuera de alcance (para futuras specs):**

- Varios niveles o niveles encadenados.
- Power-ups.
- Récords o persistencia (localStorage).
- Controles táctiles y adaptación a móvil.
- Ladrillos indestructibles y la fila de madera/muro (`sy` 272) del spritesheet.
- Aceleración progresiva de la bola.
- Corregir los nombres de color de `SPRITES.blocks` que no coinciden con el color visible.

## Modelo de datos

Añadido en `assets/spritesheet.js`, sin modificar lo existente:

```js
// Cuadro N = estado tras N golpes recibidos.
const DAMAGE_FRAMES = {
  red:     [ { sx: 32, sy: 176, sw: 32, sh: 16 }, /* sx 64, 96, 128, 160 */ ],
  cyan:    [ /* sy 192, sx 32..160 */ ],
  green:   [ /* sy 208 */ ],
  magenta: [ /* sy 224 */ ],
  yellow:  [ /* sy 240 */ ],
  hotpink: [ /* sy 256 */ ],
  gray:    [ { sx: 32, sy: 288, sw: 32, sh: 16 }, { sx: 64, sy: 288, sw: 32, sh: 16 } ],
};
```

En `game.js`:

```js
const W = 480, H = 640;
const HUD_H = 40;                 // franja superior para puntos y vidas
const BRICK_W = 48, BRICK_H = 24; // 32×16 escalado ×1.5
const WALL_TOP = 80;              // Y de la primera fila
const PADDLE_W = 108, PADDLE_H = 9, PADDLE_Y = 600;
const BALL_SIZE = 12;
const BALL_SPEED = 360;           // px/s
const PADDLE_SPEED = 480;         // px/s con teclado
const MAX_BOUNCE_ANGLE = Math.PI / 3; // 60°
const HITS = { color: 5, gray: 2 };
const POINTS = { hit: 10, break: 50 };

// Fila por color, de arriba a abajo. 'gray' sustituye celdas concretas.
const ROW_COLORS = [ 'red', 'cyan', 'green', 'magenta', 'yellow', 'hotpink' ];
const GRAY_CELLS = [ [1, 0], [1, 9], [3, 0], [3, 9] ]; // [fila, columna]

const state = {
  mode: 'start',       // 'start' | 'playing' | 'paused' | 'gameover' | 'victory'
  score: 0,
  lives: 3,
  paddle: { x, y, w, h },
  ball: { x, y, vx, vy, stuck: true },
  bricks: [ /* { x, y, color, maxHits, hits, alive } */ ],
  explosions: [ /* { x, y, color, t } */ ],
  input: { left: false, right: false, mouseX: null },
};
```

Convenciones:

- Coordenadas con origen arriba a la izquierda.
- Velocidades en px/s, multiplicadas por el delta time de cada frame (limitado a 1/30 s para evitar saltos tras cambiar de pestaña).
- El cuadro de un ladrillo vivo es `DAMAGE_FRAMES[color][hits]`.
- Un ladrillo muere cuando `hits === maxHits`. Ya no colisiona y se añade una explosión.
- La explosión recorre los 4 cuadros de `EXPLOSION_FRAMES[color]` en `EXPLOSION_DURATION` ms en total. El gris usa la explosión roja que ya tiene asignada.

## Plan de implementación

1. Crear `index.html` con el canvas 480×640, `style.css` (fondo oscuro, canvas centrado, `image-rendering: pixelated`) y `game.js`, que llama a `loadSpritesheet` y dibuja el fondo. Prueba manual: abrir `index.html` sin errores en la consola.
2. Añadir `DAMAGE_FRAMES` a `assets/spritesheet.js`. Prueba manual: `DAMAGE_FRAMES.red.length === 5` y `DAMAGE_FRAMES.gray.length === 2` en la consola.
3. Bucle con `requestAnimationFrame` y delta time. Dibujar la paleta y moverla con teclado y ratón, limitada a los bordes del canvas.
4. Bola pegada a la paleta, lanzamiento con Espacio o clic y rebote en paredes y techo. Si cae por abajo, vuelve a la paleta.
5. Rebote en la paleta con ángulo según el punto de impacto y velocidad constante.
6. Generar y dibujar el muro de 6×10 a partir de `ROW_COLORS` y `GRAY_CELLS` usando `DAMAGE_FRAMES`.
7. Colisión bola-ladrillo (AABB, invirtiendo el eje de menor penetración, un ladrillo por frame). Avanzar `hits`, cambiar el cuadro, matar el ladrillo al llegar a `maxHits` y animar la explosión.
8. Puntos (10 por golpe, +50 al romper), vidas (3, una menos al caer la bola) y HUD en la franja superior.
9. Máquina de estados: Inicio → Jugando ⇄ Pausa (P/Esc) → Game Over (0 vidas) o Victoria (sin ladrillos vivos). Espacio o clic en Inicio, Game Over y Victoria arranca una partida nueva.
10. Sonidos: `ball-bounce.mp3` al rebotar en la paleta, las paredes o un ladrillo que no se rompe, y `break-sound.mp3` al romper un ladrillo. Cada reproducción reinicia `currentTime` para permitir solapamiento rápido. Los fallos de `play()` se ignoran.

## Criterios de aceptación

- [ ] Abrir `index.html` con doble clic (file://) carga el juego sin errores en la consola.
- [ ] Al cargar se muestra la pantalla de Inicio. Espacio o clic empieza la partida.
- [ ] ← → y A/D mueven la paleta. Mover el ratón sobre el canvas la mueve a la X del cursor.
- [ ] La paleta nunca sale del canvas.
- [ ] La bola sigue a la paleta hasta pulsar Espacio o hacer clic.
- [ ] La bola rebota en las paredes laterales y en el techo.
- [ ] Golpear el centro de la paleta lanza la bola casi vertical. Golpear un extremo la lanza con unos 60°.
- [ ] La velocidad de la bola es la misma antes y después de cualquier rebote.
- [ ] El muro tiene 60 ladrillos: 56 de color y 4 grises en las posiciones de `GRAY_CELLS`.
- [ ] Un ladrillo de color se rompe al 5.º golpe y muestra un cuadro de grieta distinto tras cada uno de los 4 golpes anteriores.
- [ ] Un ladrillo gris pasa a piedra oscura al 1.er golpe y se rompe al 2.º.
- [ ] Al romperse un ladrillo se ve la animación de explosión y la bola ya no rebota en ese hueco.
- [ ] Cada golpe a un ladrillo suma 10 puntos, y romperlo suma 50 más (un ladrillo de color completo = 100).
- [ ] Al perder la bola se resta una vida y la bola vuelve pegada a la paleta.
- [ ] Al perder la 3.ª vida aparece Game Over con la puntuación.
- [ ] Al romper todos los ladrillos aparece Victoria con la puntuación.
- [ ] P o Esc pausan y reanudan. En pausa no se mueve nada.
- [ ] Desde Game Over o Victoria, Espacio o clic empieza una partida nueva con 0 puntos, 3 vidas y el muro completo.
- [ ] Suena `ball-bounce.mp3` en los rebotes y `break-sound.mp3` al romper un ladrillo.
- [ ] El HUD muestra siempre los puntos y las vidas actuales.

## Decisiones

- **Sí:** teclado + ratón. Cubre escritorio sin el trabajo de escalado de los eventos táctiles.
- **No:** controles táctiles. Van en otra spec.
- **Sí:** `index.html` + `style.css` + `game.js` con scripts clásicos. Los módulos ES no cargan con file://.
- **No:** todo en `index.html` (difícil de mantener) ni `src/` con módulos (exige servidor).
- **Sí:** 5 golpes por ladrillo de color, uno por cuadro de grieta del spritesheet. Lo pidió el usuario y aprovecha el arte disponible.
- **No:** golpes variables por fila. Se descartó a favor de un valor uniforme.
- **Sí:** gris de 2 golpes (claro → oscuro). Son los dos cuadros que tiene el spritesheet.
- **No:** gris indestructible. Se descartó porque el usuario prefirió usarlo como ladrillo rompible.
- **Sí:** gris con la explosión roja ya definida en `EXPLOSION_FRAMES.gray`. No existe arte de explosión gris.
- **Sí:** `DAMAGE_FRAMES` en `assets/spritesheet.js`. Así todas las coordenadas del sheet están en un solo sitio, igual que `EXPLOSION_FRAMES`.
- **No:** calcular los cuadros en `game.js`. Repartiría el conocimiento del sheet entre dos archivos.
- **Sí:** saque con la bola pegada a la paleta y Espacio/clic. Ese gesto también desbloquea el audio del navegador.
- **No:** saque automático con cuenta atrás.
- **Sí:** muro 6×10 con ladrillos de 48×24 (escala ×1.5) en un canvas de 480×640. Las 10 columnas ocupan exactamente el ancho.
- **Sí:** 10 puntos por golpe + 50 al romper. Recompensa cada impacto en ladrillos de muchos golpes.
- **Sí:** ángulo según el punto de impacto con velocidad fija. Permite apuntar sin añadir dificultad creciente.
- **No:** aceleración de la bola ni rebote especular simple.
- **Sí:** la paleta se dibuja a 108×9 escalando el sprite de 162×14. El tamaño original ocupa un tercio del canvas.
- **Sí:** movimiento con delta time limitado a 1/30 s. La velocidad no depende de la tasa de refresco del monitor.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| La bola atraviesa un ladrillo o la paleta en frames largos (efecto túnel) | Delta limitado a 1/30 s. A 360 px/s, la bola avanza 12 px como máximo por frame, menos que el alto de un ladrillo (24 px). |
| La bola se queda en un bucle horizontal casi infinito | El rebote en la paleta impone un ángulo de 60° como máximo respecto a la vertical. |
| El navegador bloquea el audio antes de la interacción | El primer sonido llega después de Espacio/clic. Los rechazos de `play()` se capturan y se ignoran. |
| Golpear dos ladrillos en el mismo frame invierte la velocidad dos veces | Se procesa un solo ladrillo por frame. |
| Los nombres de color de `SPRITES.blocks` no coinciden con el color visible | No afecta al juego. Se documenta y su corrección queda fuera de esta spec. |

## Lo que **no** entra en esta spec

- Varios niveles.
- Power-ups.
- Récords o persistencia.
- Controles táctiles o versión móvil.
- Ladrillos indestructibles y la fila de madera/muro del spritesheet.
- Aceleración de la bola.
- Renombrar los colores de `SPRITES.blocks`.

Cada una de estas cosas, si llega, irá en su propia spec.
