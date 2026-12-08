# SPEC 03 — Niveles infinitos generados por código

> **Estado:** Aprobado
> **Depende de:** SPEC 01, SPEC 02
> **Fecha:** 2026-12-08
> **Objetivo:** Sustituir el muro fijo y la Victoria por una secuencia infinita de niveles cuyo muro se genera con una semilla por número de nivel, con pantalla "Nivel superado" y una vida extra por nivel.

## Por qué existe esta spec

SPEC 01 tiene un único muro fijo (`ROW_COLORS` + `GRAY_CELLS`). Al romperlo la partida termina en Victoria.

Esta spec convierte el juego en una secuencia infinita de niveles. Cada muro sale de un catálogo de formas, y la semilla del número de nivel decide forma, alto, colores y grises. Así el nivel N es siempre el mismo muro y el jugador puede aprendérselo, pero dos niveles nunca se parecen por obligación.

La dificultad no sube con el nivel. La bola, los golpes por ladrillo y la puntuación siguen como en SPEC 01.

## Alcance

**Entra:**

- Un generador pseudoaleatorio con semilla (`makeRng`, algoritmo mulberry32) en `game.js`.
- Un catálogo de 6 formas de muro: `full`, `pyramid`, `checker`, `diamond`, `stripes` y `columns`.
- La función `generateWall(level)`, que sustituye a `buildBricks`. Todos los niveles, incluido el 1, se generan.
- Muros de 10 columnas y de 4 a 8 filas según la semilla, con huecos según la forma. La primera fila sigue en `WALL_TOP` (y = 80).
- Un color al azar por fila entre los 6 colores de ladrillo, distinto del de la fila de arriba.
- Entre 2 y 6 ladrillos grises por muro, colocados en pares simétricos.
- Todos los muros son simétricos respecto al centro horizontal.
- `state.level`, que empieza en 1 en cada partida nueva.
- El modo `'levelclear'` sustituye a `'victory'`. Al vaciar el muro aparece el overlay "¡NIVEL N SUPERADO!" y se espera a Espacio o clic.
- Superar un nivel suma 1 vida, hasta un máximo de 5 (`MAX_LIVES`). El overlay muestra "+1 vida" solo si se sumó.
- Al empezar el nivel siguiente se genera su muro, la paleta vuelve al centro, la bola queda pegada a ella y se vacían explosiones y popups.
- Game Over muestra también el nivel alcanzado.
- El HUD muestra `NIVEL N` centrado y reserva sitio para 5 iconos de vida.
- Todos los cambios van en `game.js`.

**Fuera de alcance (para futuras specs):**

- Dificultad creciente: velocidad de la bola, golpes por ladrillo o paleta más corta.
- Bonus de puntos por superar un nivel.
- Récords o persistencia del nivel alcanzado (localStorage).
- Elegir nivel o empezar desde un nivel concreto.
- Ladrillos indestructibles o la fila de madera/muro del spritesheet.
- Más formas en el catálogo o formas no simétricas.
- Animación o transición entre niveles más allá del overlay.

## Modelo de datos

Constantes nuevas en `game.js`:

```js
const MAX_LIVES = 5;
const WALL_ROWS_MIN = 4, WALL_ROWS_MAX = 8;
const GRAY_PAIRS_MIN = 1, GRAY_PAIRS_MAX = 3;  // 2–6 grises
const BRICK_COLORS = [ 'red', 'cyan', 'green', 'magenta', 'yellow', 'hotpink' ];

// Cada forma decide si la celda está ocupada.
// row = fila (0 arriba), m = Math.min(col, 9 - col) (0 = borde, 4 = centro), rows = filas del muro.
// Usar m en vez de col garantiza que el muro es simétrico.
const PATTERNS = {
  full:    ( row, m, rows ) => true,
  pyramid: ( row, m, rows ) => m >= 4 - row,
  checker: ( row, m, rows ) => ( row + m ) % 2 === 0,
  diamond: ( row, m, rows ) => m >= Math.round( Math.abs( row - ( rows - 1 ) / 2 ) * 5 / ( rows / 2 ) ),
  stripes: ( row, m, rows ) => row % 2 === 0,
  columns: ( row, m, rows ) => m % 3 !== 2,
};
const PATTERN_NAMES = Object.keys( PATTERNS );
```

Se eliminan `ROW_COLORS`, `GRAY_CELLS`, `isGrayCell` y `buildBricks`.

Cambios en `state`:

```js
const state = {
  mode: 'start',    // 'start' | 'playing' | 'paused' | 'gameover' | 'levelclear'
  level: 1,
  lifeGained: false, // true si el último nivel superado sumó una vida
  // ...el resto igual que en SPEC 01 y SPEC 02
};
```

Funciones nuevas:

- `makeRng(seed)` devuelve una función que produce números en [0, 1). Usa el algoritmo mulberry32.
- `generateWall(level)` devuelve el array de ladrillos con el mismo formato que en SPEC 02: `{ x, y, color, maxHits, hits, alive, flash: 0 }`.
- `startNextLevel()` sube `state.level`, genera el muro y deja la bola pegada a la paleta.

Convenciones:

- La semilla de un nivel sale de su número: `makeRng(Math.imul(level, 2654435761))`. Multiplicar por esa constante separa semillas consecutivas.
- `generateWall` consume el generador siempre en este orden: forma, número de filas, color de cada fila (de arriba abajo) y pares grises. Si se cambia el orden, cambian todos los niveles.
- Forma: `PATTERN_NAMES[Math.floor(rng() * PATTERN_NAMES.length)]`. Dos niveles seguidos pueden tener la misma forma.
- Filas: un entero entre `WALL_ROWS_MIN` y `WALL_ROWS_MAX`, ambos incluidos.
- Color de fila: uno de `BRICK_COLORS` distinto del de la fila anterior.
- Grises: se elige un número de pares entre `GRAY_PAIRS_MIN` y `GRAY_PAIRS_MAX`. Cada par es una celda ocupada de la mitad izquierda (`col` ≤ 4) sin repetir, más su espejo `9 - col`. Los dos pasan a `color: 'gray'` y `maxHits: HITS.gray`.
- La posición de cada ladrillo es `x = col * BRICK_W` e `y = WALL_TOP + row * BRICK_H`, como en SPEC 01.
- Con 8 filas el muro acaba en y = 272, lejos de la paleta (y = 600).

## Plan de implementación

1. Añadir `MAX_LIVES`, `WALL_ROWS_MIN`, `WALL_ROWS_MAX`, `GRAY_PAIRS_MIN`, `GRAY_PAIRS_MAX`, `BRICK_COLORS`, `PATTERNS`, `PATTERN_NAMES` y `makeRng`. Todavía no se usan. Prueba manual: `makeRng(3)()` devuelve el mismo número tras recargar la página, y `PATTERNS.pyramid(0, 4, 6)` es `true` en la consola.
2. Escribir `generateWall(level)` siguiendo las convenciones y usarla en lugar de `buildBricks`, tanto en `newGame` como en la inicialización, con nivel 1. Eliminar `ROW_COLORS`, `GRAY_CELLS`, `isGrayCell` y `buildBricks`. Al vaciar el muro el juego sigue yendo a Victoria. Prueba manual: el muro del nivel 1 es idéntico tras recargar, y `generateWall(2)` devuelve un muro distinto en la consola.
3. Añadir `state.level` y `state.lifeGained`, y sustituir el modo `'victory'` por `'levelclear'`. Al vaciar el muro: modo `'levelclear'`, `lives = Math.min(MAX_LIVES, lives + 1)` y `lifeGained` según si subió. Añadir `startNextLevel()`, que sube el nivel, genera el muro, vacía explosiones y popups, centra la paleta y pega la bola. Espacio o clic en `'levelclear'` llama a `startNextLevel()`. `newGame` pone `level = 1`. Prueba manual: al vaciar el nivel 1 aparece el overlay y Espacio lleva al nivel 2 con un muro distinto.
4. Overlays y HUD. El overlay de `'levelclear'` muestra "¡NIVEL N SUPERADO!", `Puntos: X`, "+1 vida" (solo si `lifeGained`) y "Espacio o clic para el nivel N+1". Game Over añade `Nivel: N`. El HUD muestra `NIVEL N` centrado, y el bloque de vidas reserva sitio para `MAX_LIVES` iconos. Prueba manual: con 5 vidas, la etiqueta "VIDAS" no se solapa con el texto del nivel.

## Criterios de aceptación

- [ ] Al empezar una partida el HUD muestra `NIVEL 1`.
- [ ] El muro del nivel 1 es idéntico en dos partidas distintas y tras recargar la página.
- [ ] El muro del nivel N es idéntico cada vez que se llega a él.
- [ ] Cada muro tiene entre 4 y 8 filas y 10 columnas, y su primera fila empieza en y = 80.
- [ ] Cada muro es simétrico respecto al centro horizontal, incluidos los grises.
- [ ] Cada muro tiene entre 2 y 6 ladrillos grises, siempre en número par.
- [ ] Dos filas seguidas de un mismo muro nunca tienen el mismo color.
- [ ] Entre los niveles 1 a 10 aparecen al menos 3 formas distintas del catálogo.
- [ ] Al romper el último ladrillo aparece "¡NIVEL N SUPERADO!" con los puntos, y la bola deja de moverse.
- [ ] El `+60` y la explosión del último ladrillo terminan de animarse sobre el overlay de nivel superado.
- [ ] Con menos de 5 vidas, superar un nivel suma 1 vida y el overlay muestra "+1 vida".
- [ ] Con 5 vidas, superar un nivel no suma vida y el overlay no muestra "+1 vida".
- [ ] Espacio o clic en el overlay empieza el nivel siguiente: muro nuevo, paleta centrada, bola pegada, mismos puntos y sin popups ni explosiones.
- [ ] El HUD muestra el nivel actual y hasta 5 iconos de vida sin solaparse con otros textos.
- [ ] Game Over muestra los puntos y el nivel alcanzado.
- [ ] Desde Game Over, Espacio o clic empieza una partida nueva en el nivel 1 con 0 puntos y 3 vidas.
- [ ] La pantalla de Victoria ya no aparece nunca.
- [ ] La bola, los golpes, la puntuación, los sonidos, los destellos y los popups se comportan igual que en SPEC 01 y SPEC 02.
- [ ] No hay errores en la consola.

## Decisiones

- **Sí:** niveles infinitos. El usuario pidió un ciclo infinito con variación.
- **No:** un número fijo de niveles (3 o 5) con Victoria al final.
- **Sí:** muros generados por código a partir de un catálogo de formas. Da variedad con formas reconocibles.
- **No:** celdas totalmente al azar. Producen muros sin forma o casi vacíos.
- **No:** mapas de texto hechos a mano. No dan variación infinita.
- **Sí:** semilla derivada del número de nivel. El nivel N es siempre el mismo muro y se puede aprender.
- **No:** `Math.random()` en cada partida.
- **Sí:** mulberry32 como generador. Son pocas líneas, no tiene dependencias y es determinista.
- **Sí:** solo la semilla elige la forma. Dos niveles seguidos pueden repetir forma con otro alto, otros colores y otros grises.
- **No:** evitar repetir la forma del nivel anterior ni rotar las formas en un orden fijo.
- **Sí:** el nivel 1 también se genera. Todos los niveles siguen la misma regla.
- **No:** conservar el muro de SPEC 01 como nivel 1.
- **Sí:** de 4 a 8 filas según la semilla. Varía también la duración de cada nivel.
- **Sí:** muros simétricos, con formas definidas sobre `m = min(col, 9 - col)`. Quedan equilibrados y los grises se pueden poner en pares espejo.
- **Sí:** de 2 a 6 grises en pares simétricos.
- **No:** un número fijo de grises, ni muros sin grises.
- **Sí:** un color al azar por fila, distinto del de arriba.
- **No:** color al azar por ladrillo (demasiado caótico) ni rotar `ROW_COLORS`.
- **Sí:** la dificultad no cambia entre niveles. La variación viene solo del muro.
- **No:** subir la velocidad de la bola, que además aumentaría el riesgo de efecto túnel, ni cambiar los golpes por ladrillo.
- **Sí:** se conservan puntos y vidas, más 1 vida por nivel hasta 5.
- **No:** vidas sin límite, porque no caben en el HUD.
- **No:** bonus de puntos por nivel.
- **Sí:** `'levelclear'` sustituye a `'victory'`. El nombre describe el estado real.
- **No:** reutilizar `'victory'` cambiando solo el texto.
- **Sí:** pantalla "NIVEL N SUPERADO" que espera a Espacio o clic. El jugador decide cuándo sigue, como en Inicio.
- **No:** paso automático tras unos segundos, ni cambiar de nivel sin pantalla.
- **Sí:** al empezar un nivel la paleta se centra, igual que en `newGame`. Todos los niveles empiezan igual.
- **Sí:** "+1 vida" solo aparece si realmente se sumó. No se anuncia una vida que no se recibe.

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Cambiar el orden en que `generateWall` consume el generador cambia todos los niveles | El orden está fijado en las convenciones (forma, filas, colores, grises) y se documenta con un comentario en el código. |
| mulberry32 da secuencias parecidas con semillas consecutivas pequeñas (1, 2, 3…) | La semilla se mezcla con `Math.imul(level, 2654435761)` antes de pasarla a `makeRng`. Esa fórmula no se cambia después. |
| Un muro con muy pocos ladrillos hace el nivel trivial | El caso mínimo (`stripes` o `checker` con 4 filas) tiene 20 ladrillos. |
| No hay celdas suficientes en la mitad izquierda para los pares grises | El caso mínimo tiene 10 celdas ocupadas en la mitad izquierda y se necesitan como mucho 3. |
| Con 5 vidas, el texto del nivel se solapa con "VIDAS" | El bloque de vidas se calcula con `MAX_LIVES` y empieza hacia x = 319. El texto del nivel va centrado en x = 240 y ocupa unos 90 px. |
| Los criterios de SPEC 01 y SPEC 02 que mencionan Victoria dejan de aplicar | Es intencionado. Esta spec sustituye Victoria por nivel superado. |

## Lo que **no** entra en esta spec

- Dificultad creciente entre niveles.
- Bonus de puntos por nivel.
- Récords o persistencia.
- Selección de nivel.
- Ladrillos indestructibles o la fila de madera/muro.
- Formas nuevas o no simétricas.
- Transiciones animadas entre niveles.

Cada una de estas cosas, si llega, irá en su propia spec.
