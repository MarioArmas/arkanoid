# SPEC 02 — Destello al golpear y puntos flotantes al romper

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-12-02
> **Objetivo:** Mejorar la destrucción de ladrillos con un destello blanco en cada golpe que no rompe y un texto `+60` que sube y se desvanece al romper un ladrillo.

## Por qué existe esta spec

SPEC 01 ya rompe los ladrillos con la animación de explosión del spritesheet. Pero un ladrillo de color necesita 5 golpes y los 4 primeros solo cambian el cuadro de grieta, un cambio sutil. Al romperse, los puntos ganados no se ven hasta mirar el HUD.

Esta spec añade dos efectos visuales sobre lo que ya existe. No cambia la mecánica de golpes, la puntuación ni la explosión.

## Alcance

**Entra:**

- Destello blanco semitransparente sobre el ladrillo en cada golpe que **no** lo rompe, incluidos los grises. Dura 80 ms y su alfa baja de 0.7 a 0.
- Un golpe nuevo sobre un ladrillo que ya destella reinicia su destello.
- Texto flotante `+60` (`POINTS.hit + POINTS.break`) al romper un ladrillo. Aparece centrado en el ladrillo, sube 30 px y su alfa baja de 1 a 0 en 700 ms.
- Texto blanco en `bold 14px monospace`.
- Los dos efectos se congelan en Pausa, igual que las explosiones.
- Los dos efectos terminan de animarse en Game Over y Victoria, igual que las explosiones.
- Una partida nueva borra los textos flotantes que queden y crea los ladrillos sin destello.
- Todos los cambios van en `game.js`.

**Fuera de alcance (para futuras specs):**

- Cambiar `EXPLOSION_DURATION` (se queda en 150 ms) o los cuadros de `EXPLOSION_FRAMES`.
- Partículas o escombros al romper.
- Sacudida de pantalla.
- Texto flotante en los golpes que no rompen (`+10`).
- Destello en el golpe que rompe el ladrillo.
- Texto coloreado según el ladrillo.
- Cambios en sonidos, puntuación o número de golpes.

## Modelo de datos

Constantes nuevas en `game.js`:

```js
const FLASH_DURATION = 80;        // ms
const FLASH_ALPHA = 0.7;          // alfa inicial del destello
const POPUP_DURATION = 700;       // ms
const POPUP_RISE = 30;            // px que sube el texto en toda su vida
const POPUP_FONT = 'bold 14px monospace';
```

Campo nuevo en cada ladrillo de `state.bricks`:

```js
{ x, y, color, maxHits, hits, alive, flash: 0 } // flash = ms de destello restantes
```

Colección nueva en `state`:

```js
state.popups = [ /* { x, y, text, t } */ ]; // x, y = centro del ladrillo roto; t = ms transcurridos
```

Convenciones:

- `flash` cuenta hacia atrás. Un golpe sin rotura lo pone a `FLASH_DURATION`. El alfa dibujado es `FLASH_ALPHA * flash / FLASH_DURATION`.
- `popups[i].t` cuenta hacia arriba, igual que `explosions[i].t`. El texto se dibuja en `y - POPUP_RISE * t / POPUP_DURATION` con alfa `1 - t / POPUP_DURATION`.
- El texto es `` `+${POINTS.hit + POINTS.break}` ``. Si cambian los puntos, el texto cambia solo.
- El destello solo se dibuja en ladrillos vivos.

## Plan de implementación

1. Añadir las constantes y el campo `flash: 0` en `buildBricks`. En `hitBrick`, poner `br.flash = FLASH_DURATION` en la rama sin rotura. Prueba manual: tras un golpe, `state.bricks.find( b => b.flash > 0 )` existe en la consola.
2. Restar el tiempo transcurrido a `flash` de cada ladrillo (mínimo 0) en el mismo punto de `update` donde se actualizan las explosiones. En `drawBricks`, dibujar encima de cada ladrillo vivo con `flash > 0` un rectángulo blanco de `BRICK_W × BRICK_H` con el alfa de las convenciones. Restaurar `globalAlpha` después. Prueba manual: cada golpe sin rotura se ve como un parpadeo blanco.
3. Añadir `popups: []` a `state` y vaciarlo en `newGame`. En `hitBrick`, en la rama de rotura, añadir un popup en el centro del ladrillo. Actualizar `t` y descartar los que lleguen a `POPUP_DURATION`, junto a `updateExplosions`. Prueba manual: `state.popups.length` sube al romper un ladrillo y vuelve a 0 en menos de un segundo.
4. Dibujar los popups en `draw` después de la bola y antes del HUD, con `POPUP_FONT`, alineación centrada y el alfa y la posición de las convenciones. Restaurar `globalAlpha` después. Prueba manual: al romper un ladrillo sube un `+60` que se desvanece.

## Criterios de aceptación

- [ ] Cada golpe a un ladrillo de color que no lo rompe muestra un destello blanco que desaparece en menos de 0,1 s.
- [ ] El primer golpe a un ladrillo gris muestra el mismo destello.
- [ ] El golpe que rompe un ladrillo no muestra destello, solo la explosión de 150 ms.
- [ ] Dos golpes seguidos al mismo ladrillo reinician el destello en vez de acumular dos.
- [ ] Al romper cualquier ladrillo aparece el texto `+60` centrado sobre su posición.
- [ ] El texto sube unos 30 px y se desvanece por completo en unos 0,7 s.
- [ ] Romper dos ladrillos casi a la vez muestra dos textos independientes.
- [ ] En Pausa, destellos y textos quedan congelados y continúan al reanudar.
- [ ] Al romper el último ladrillo, su texto `+60` termina de animarse sobre la pantalla de Victoria.
- [ ] Al empezar una partida nueva no queda ningún texto flotante ni ningún ladrillo destellando.
- [ ] La explosión, la puntuación, el HUD y los sonidos se comportan igual que en SPEC 01.
- [ ] No hay errores en la consola.

## Decisiones

- **Sí:** mejorar la animación existente en vez de rehacer la destrucción. La mecánica de 5 golpes de SPEC 01 se mantiene.
- **Sí:** destello blanco de 80 ms en golpes sin rotura. Hace visible cada uno de los golpes previos a la rotura.
- **No:** destello en el golpe que rompe. Ese golpe ya tiene la explosión.
- **Sí:** texto `+60` solo al romper. Un texto por ladrillo, sin ruido en cada golpe.
- **No:** `+10` en cada golpe ni `+50` solo con el bonus. El `+60` refleja lo que suma ese último golpe.
- **Sí:** texto blanco que sube 30 px y se desvanece en 700 ms. Se lee sobre cualquier color de ladrillo.
- **No:** texto del color del ladrillo.
- **No:** subir `EXPLOSION_DURATION`. El usuario prefirió dejar la explosión en 150 ms.
- **No:** sacudida de pantalla. Con muchas roturas por partida cansa y complica apuntar.
- **No:** partículas o escombros. Se descartaron en esta spec.
- **Sí:** `flash` como campo del ladrillo en vez de una lista aparte. Un golpe nuevo reinicia el contador sin duplicar destellos.
- **Sí:** `popups` como lista en `state`, igual que `explosions`. Sobreviven al ladrillo, que ya está muerto.
- **Sí:** el texto se calcula con `POINTS.hit + POINTS.break`. Si cambian los puntos, el texto no queda desincronizado.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| `globalAlpha` o `font` alterados se filtran al HUD o a los overlays | Restaurar `globalAlpha = 1` tras dibujar destellos y popups. `drawHud` y `drawOverlay` ya fijan su propia fuente y alineación. |
| El texto de la fila superior se mete en el HUD | La fila superior tiene su centro en y = 92. Al subir 30 px llega a y = 62, por debajo del HUD (40 px). |

## Lo que **no** entra en esta spec

- Cambiar la duración o los cuadros de la explosión.
- Partículas o escombros.
- Sacudida de pantalla.
- Texto flotante en golpes sin rotura o coloreado por ladrillo.
- Destello en el golpe que rompe.
- Cambios en sonidos, puntos o golpes.

Cada una de estas cosas, si llega, irá en su propia spec.
