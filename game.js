const W = 480, H = 640;
const PADDLE_W = 108, PADDLE_H = 9, PADDLE_Y = 600;
const PADDLE_SPEED = 480;         // px/s con teclado
const HUD_H = 40;                 // franja superior para puntos y vidas
const BALL_SIZE = 12;
const BALL_SPEED = 360;           // px/s
const MAX_BOUNCE_ANGLE = Math.PI / 3; // 60° respecto a la vertical
const BRICK_W = 48, BRICK_H = 24; // 32×16 escalado ×1.5
const WALL_TOP = 80;              // Y de la primera fila
const WALL_COLS = 10;
const HITS = { color: 5, gray: 2 };
const POINTS = { hit: 10, break: 50 };
const START_LIVES = 3;
const MAX_LIVES = 5;

// ---------- Generación de niveles ----------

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

// Generador pseudoaleatorio con semilla (mulberry32). Devuelve números en [0, 1).
function makeRng( seed ) {
  let a = seed >>> 0;
  return function () {
    a = ( a + 0x6D2B79F5 ) >>> 0;
    let t = a;
    t = Math.imul( t ^ ( t >>> 15 ), t | 1 );
    t ^= t + Math.imul( t ^ ( t >>> 7 ), t | 61 );
    return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;
  };
}

const MAX_DT = 1 / 30;            // s, evita saltos tras cambiar de pestaña

const FLASH_DURATION = 80;        // ms
const FLASH_ALPHA = 0.7;          // alfa inicial del destello
const POPUP_DURATION = 700;       // ms
const POPUP_RISE = 30;            // px que sube el texto en toda su vida
const POPUP_FONT = 'bold 14px monospace';

const canvas = document.getElementById( 'game' );
const ctx = canvas.getContext( '2d' );
ctx.imageSmoothingEnabled = false;

const state = {
  mode: 'start',    // 'start' | 'playing' | 'paused' | 'gameover' | 'levelclear'
  level: 1,
  lifeGained: false, // true si el último nivel superado sumó una vida
  score: 0,
  lives: START_LIVES,
  paddle: { x: ( W - PADDLE_W ) / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H },
  ball: { x: 0, y: 0, vx: 0, vy: 0, stuck: true },
  bricks: [],
  explosions: [],   // { x, y, color, t } con t en ms
  popups: [],       // { x, y, text, t } con x, y = centro del ladrillo roto y t en ms
  input: { left: false, right: false, mouseX: null },
};

// ---------- Sonido ----------

const SOUNDS = {
  bounce: new Audio( 'assets/sounds/ball-bounce.mp3' ),
  break: new Audio( 'assets/sounds/break-sound.mp3' ),
};

// Reinicia currentTime para permitir solapamiento rápido; los fallos de play() se ignoran.
function playSound( name ) {
  const snd = SOUNDS[ name ];
  try {
    snd.currentTime = 0;
    const p = snd.play();
    if ( p && p.catch ) p.catch( () => {} );
  } catch ( e ) { /* audio no disponible */ }
}

// ---------- Muro ----------

// Entero al azar entre min y max, ambos incluidos.
function randInt( rng, min, max ) {
  return min + Math.floor( rng() * ( max - min + 1 ) );
}

// Genera el muro del nivel. La semilla depende solo del número de nivel,
// así que el nivel N es siempre el mismo muro.
// IMPORTANTE: el generador se consume siempre en este orden: forma, filas,
// color de cada fila (de arriba abajo) y pares grises. Cambiar el orden
// cambia todos los niveles.
function generateWall( level ) {
  const rng = makeRng( Math.imul( level, 2654435761 ) );

  const pattern = PATTERNS[ PATTERN_NAMES[ Math.floor( rng() * PATTERN_NAMES.length ) ] ];
  const rows = randInt( rng, WALL_ROWS_MIN, WALL_ROWS_MAX );

  const rowColors = [];
  for ( let row = 0; row < rows; row++ ) {
    const options = BRICK_COLORS.filter( c => c !== rowColors[ row - 1 ] );
    rowColors.push( options[ Math.floor( rng() * options.length ) ] );
  }

  const bricks = [];
  for ( let row = 0; row < rows; row++ ) {
    for ( let col = 0; col < WALL_COLS; col++ ) {
      if ( !pattern( row, Math.min( col, WALL_COLS - 1 - col ), rows ) ) continue;
      bricks.push( {
        x: col * BRICK_W,
        y: WALL_TOP + row * BRICK_H,
        color: rowColors[ row ],
        maxHits: HITS.color,
        hits: 0,
        alive: true,
        flash: 0,       // ms de destello restantes
        row, col,
      } );
    }
  }

  // Pares grises: una celda ocupada de la mitad izquierda y su espejo.
  const leftHalf = bricks.filter( br => br.col <= 4 );
  const pairs = randInt( rng, GRAY_PAIRS_MIN, GRAY_PAIRS_MAX );
  for ( let i = 0; i < pairs && leftHalf.length > 0; i++ ) {
    const [ left ] = leftHalf.splice( Math.floor( rng() * leftHalf.length ), 1 );
    const right = bricks.find( br => br.row === left.row && br.col === WALL_COLS - 1 - left.col );
    for ( const br of [ left, right ] ) {
      br.color = 'gray';
      br.maxHits = HITS.gray;
    }
  }

  for ( const br of bricks ) { delete br.row; delete br.col; }
  return bricks;
}

// ---------- Entrada ----------

const LEFT_KEYS = [ 'ArrowLeft', 'KeyA' ];
const RIGHT_KEYS = [ 'ArrowRight', 'KeyD' ];

window.addEventListener( 'keydown', e => {
  if ( LEFT_KEYS.includes( e.code ) ) { state.input.left = true; e.preventDefault(); }
  if ( RIGHT_KEYS.includes( e.code ) ) { state.input.right = true; e.preventDefault(); }
  if ( e.code === 'Space' ) { onAction(); e.preventDefault(); }
  if ( ( e.code === 'KeyP' || e.code === 'Escape' ) && !e.repeat ) togglePause();
} );

window.addEventListener( 'keyup', e => {
  if ( LEFT_KEYS.includes( e.code ) ) state.input.left = false;
  if ( RIGHT_KEYS.includes( e.code ) ) state.input.right = false;
} );

canvas.addEventListener( 'mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  state.input.mouseX = ( e.clientX - rect.left ) * ( W / rect.width );
} );

canvas.addEventListener( 'click', () => onAction() );

// Espacio o clic: empieza partida en Inicio/Game Over, pasa de nivel en Nivel superado
// y lanza la bola al jugar.
function onAction() {
  if ( state.mode === 'playing' ) launchBall();
  else if ( state.mode === 'levelclear' ) startNextLevel();
  else if ( state.mode === 'start' || state.mode === 'gameover' ) newGame();
}

function togglePause() {
  if ( state.mode === 'playing' ) state.mode = 'paused';
  else if ( state.mode === 'paused' ) state.mode = 'playing';
}

// ---------- Partida ----------

function newGame() {
  state.score = 0;
  state.lives = START_LIVES;
  state.level = 1;
  state.lifeGained = false;
  state.bricks = generateWall( state.level );
  state.explosions = [];
  state.popups = [];
  state.paddle.x = ( W - PADDLE_W ) / 2;
  stickBallToPaddle();
  state.mode = 'playing';
}

// Muro vacío: +1 vida (hasta MAX_LIVES) y se espera a Espacio/clic para seguir.
function clearLevel() {
  const before = state.lives;
  state.lives = Math.min( MAX_LIVES, state.lives + 1 );
  state.lifeGained = state.lives > before;
  state.mode = 'levelclear';
}

// Conserva puntos y vidas; muro nuevo, paleta centrada y bola pegada.
function startNextLevel() {
  state.level++;
  state.bricks = generateWall( state.level );
  state.explosions = [];
  state.popups = [];
  state.paddle.x = ( W - PADDLE_W ) / 2;
  stickBallToPaddle();
  state.mode = 'playing';
}

// ---------- Actualización ----------

function updatePaddle( dt ) {
  const p = state.paddle;
  const input = state.input;

  if ( input.mouseX !== null ) {
    p.x = input.mouseX - p.w / 2;
    input.mouseX = null;
  }

  const dir = ( input.right ? 1 : 0 ) - ( input.left ? 1 : 0 );
  p.x += dir * PADDLE_SPEED * dt;

  p.x = Math.max( 0, Math.min( W - p.w, p.x ) );
}

function stickBallToPaddle() {
  const b = state.ball;
  const p = state.paddle;
  b.stuck = true;
  b.vx = 0;
  b.vy = 0;
  b.x = p.x + ( p.w - BALL_SIZE ) / 2;
  b.y = p.y - BALL_SIZE;
}

function launchBall() {
  const b = state.ball;
  if ( !b.stuck ) return;
  b.stuck = false;
  b.vx = 0;
  b.vy = -BALL_SPEED;
}

// Rebote en la paleta: el ángulo depende del punto de impacto
// (centro = vertical, extremos = MAX_BOUNCE_ANGLE). La velocidad no cambia.
function bounceOffPaddle() {
  const b = state.ball;
  const p = state.paddle;
  if ( b.vy <= 0 ) return;

  const overlaps =
    b.x + BALL_SIZE > p.x && b.x < p.x + p.w &&
    b.y + BALL_SIZE > p.y && b.y < p.y + p.h;
  if ( !overlaps ) return;

  const ballCenter = b.x + BALL_SIZE / 2;
  const paddleCenter = p.x + p.w / 2;
  const offset = Math.max( -1, Math.min( 1, ( ballCenter - paddleCenter ) / ( p.w / 2 ) ) );
  const angle = offset * MAX_BOUNCE_ANGLE;

  b.vx = BALL_SPEED * Math.sin( angle );
  b.vy = -BALL_SPEED * Math.cos( angle );
  b.y = p.y - BALL_SIZE;
  playSound( 'bounce' );
}

// Colisión AABB con un solo ladrillo por frame. Se invierte el eje
// de menor penetración y se saca la bola fuera del ladrillo.
function collideBricks() {
  const b = state.ball;

  for ( const br of state.bricks ) {
    if ( !br.alive ) continue;

    const overlaps =
      b.x + BALL_SIZE > br.x && b.x < br.x + BRICK_W &&
      b.y + BALL_SIZE > br.y && b.y < br.y + BRICK_H;
    if ( !overlaps ) continue;

    const penLeft = b.x + BALL_SIZE - br.x;
    const penRight = br.x + BRICK_W - b.x;
    const penTop = b.y + BALL_SIZE - br.y;
    const penBottom = br.y + BRICK_H - b.y;
    const penX = Math.min( penLeft, penRight );
    const penY = Math.min( penTop, penBottom );

    if ( penX < penY ) {
      if ( penLeft < penRight ) { b.x = br.x - BALL_SIZE; b.vx = -Math.abs( b.vx ); }
      else { b.x = br.x + BRICK_W; b.vx = Math.abs( b.vx ); }
    } else {
      if ( penTop < penBottom ) { b.y = br.y - BALL_SIZE; b.vy = -Math.abs( b.vy ); }
      else { b.y = br.y + BRICK_H; b.vy = Math.abs( b.vy ); }
    }

    hitBrick( br );
    if ( !state.bricks.some( x => x.alive ) ) clearLevel();
    return;
  }
}

function hitBrick( br ) {
  br.hits++;
  state.score += POINTS.hit;
  if ( br.hits >= br.maxHits ) {
    br.alive = false;
    state.score += POINTS.break;
    state.explosions.push( { x: br.x, y: br.y, color: br.color, t: 0 } );
    state.popups.push( {
      x: br.x + BRICK_W / 2,
      y: br.y + BRICK_H / 2,
      text: `+${POINTS.hit + POINTS.break}`,
      t: 0,
    } );
    playSound( 'break' );
  } else {
    br.flash = FLASH_DURATION;
    playSound( 'bounce' );
  }
}

function updateExplosions( dt ) {
  for ( const ex of state.explosions ) ex.t += dt * 1000;
  state.explosions = state.explosions.filter( ex => ex.t < EXPLOSION_DURATION );
}

function updatePopups( dt ) {
  for ( const pp of state.popups ) pp.t += dt * 1000;
  state.popups = state.popups.filter( pp => pp.t < POPUP_DURATION );
}

function updateFlashes( dt ) {
  for ( const br of state.bricks ) {
    if ( br.flash > 0 ) br.flash = Math.max( 0, br.flash - dt * 1000 );
  }
}

function loseLife() {
  state.lives = Math.max( 0, state.lives - 1 );
  stickBallToPaddle();
  if ( state.lives === 0 ) state.mode = 'gameover';
}

function updateBall( dt ) {
  const b = state.ball;

  if ( b.stuck ) {
    stickBallToPaddle();
    return;
  }

  b.x += b.vx * dt;
  b.y += b.vy * dt;

  // Paredes laterales
  if ( b.x < 0 ) { b.x = 0; b.vx = Math.abs( b.vx ); playSound( 'bounce' ); }
  if ( b.x + BALL_SIZE > W ) { b.x = W - BALL_SIZE; b.vx = -Math.abs( b.vx ); playSound( 'bounce' ); }

  // Techo (debajo del HUD)
  if ( b.y < HUD_H ) { b.y = HUD_H; b.vy = Math.abs( b.vy ); playSound( 'bounce' ); }

  // Ladrillos
  collideBricks();

  // Paleta
  bounceOffPaddle();

  // Cae por abajo: se pierde una vida y vuelve a la paleta
  if ( b.y > H ) loseLife();
}

function update( dt ) {
  if ( state.mode === 'paused' ) return;
  if ( state.mode === 'playing' ) {
    updatePaddle( dt );
    updateBall( dt );
  }
  // Explosiones, destellos y popups terminan de animarse también en Game Over/Nivel superado.
  updateExplosions( dt );
  updateFlashes( dt );
  updatePopups( dt );
}

// ---------- Dibujo ----------

function drawBackground() {
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect( 0, 0, W, H );
}

function drawBricks() {
  for ( const br of state.bricks ) {
    if ( !br.alive ) continue;
    drawFrame( ctx, DAMAGE_FRAMES[ br.color ][ br.hits ], br.x, br.y, BRICK_W, BRICK_H );
    if ( br.flash > 0 ) {
      ctx.globalAlpha = FLASH_ALPHA * br.flash / FLASH_DURATION;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect( br.x, br.y, BRICK_W, BRICK_H );
      ctx.globalAlpha = 1;
    }
  }
}

// Los 4 cuadros de explosión se reparten en EXPLOSION_DURATION ms en total.
function drawExplosions() {
  for ( const ex of state.explosions ) {
    const frames = EXPLOSION_FRAMES[ ex.color ];
    const i = Math.min( frames.length - 1, Math.floor( ex.t / ( EXPLOSION_DURATION / frames.length ) ) );
    drawFrame( ctx, frames[ i ], ex.x, ex.y, BRICK_W, BRICK_H );
  }
}

function drawPopups() {
  ctx.font = POPUP_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  for ( const pp of state.popups ) {
    ctx.globalAlpha = Math.max( 0, 1 - pp.t / POPUP_DURATION );
    ctx.fillText( pp.text, pp.x, pp.y - POPUP_RISE * pp.t / POPUP_DURATION );
  }
  ctx.globalAlpha = 1;
}

function drawHud() {
  ctx.fillStyle = '#10101f';
  ctx.fillRect( 0, 0, W, HUD_H );
  ctx.fillStyle = '#3a3a5c';
  ctx.fillRect( 0, HUD_H - 2, W, 2 );

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText( `PUNTOS ${state.score}`, 12, HUD_H / 2 );
  ctx.textAlign = 'center';
  ctx.fillText( `NIVEL ${state.level}`, W / 2, HUD_H / 2 );
  // Vidas: un sprite de bola por vida. El bloque reserva sitio para MAX_LIVES
  // para que la etiqueta no se desplace al ganar o perder vidas.
  const iconSize = 14, iconGap = 4;
  const iconsX = W - 12 - ( MAX_LIVES * ( iconSize + iconGap ) - iconGap );
  ctx.textAlign = 'right';
  ctx.fillText( 'VIDAS', iconsX - 8, HUD_H / 2 );
  for ( let i = 0; i < state.lives; i++ ) {
    drawSprite( ctx, 'ball', iconsX + i * ( iconSize + iconGap ), ( HUD_H - iconSize ) / 2, iconSize, iconSize );
  }
}

function drawOverlay( title, lines ) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.fillRect( 0, HUD_H, W, H - HUD_H );

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 40px monospace';
  ctx.fillText( title, W / 2, H / 2 - 40 );

  ctx.font = '18px monospace';
  lines.forEach( ( line, i ) => ctx.fillText( line, W / 2, H / 2 + 10 + i * 28 ) );
}

function drawModeOverlay() {
  switch ( state.mode ) {
    case 'start':
      drawOverlay( 'ARKANOID', [ 'Espacio o clic para empezar', '← → / A D o ratón para mover', 'P / Esc para pausar' ] );
      break;
    case 'paused':
      drawOverlay( 'PAUSA', [ 'P / Esc para continuar' ] );
      break;
    case 'gameover':
      drawOverlay( 'GAME OVER', [ `Puntos: ${state.score}`, `Nivel: ${state.level}`, 'Espacio o clic para reiniciar' ] );
      break;
    case 'levelclear':
      drawOverlay( `¡NIVEL ${state.level} SUPERADO!`, [
        `Puntos: ${state.score}`,
        ...( state.lifeGained ? [ '+1 vida' ] : [] ),
        `Espacio o clic para el nivel ${state.level + 1}`,
      ] );
      break;
  }
}

function draw() {
  drawBackground();
  drawBricks();
  drawExplosions();
  const p = state.paddle;
  drawSprite( ctx, 'paddle', p.x, p.y, p.w, p.h );
  const b = state.ball;
  drawSprite( ctx, 'ball', b.x, b.y, BALL_SIZE, BALL_SIZE );
  drawPopups();
  drawHud();
  drawModeOverlay();
}

// ---------- Bucle ----------

let lastTime = null;

function loop( now ) {
  const dt = lastTime === null ? 0 : Math.min( ( now - lastTime ) / 1000, MAX_DT );
  lastTime = now;
  update( dt );
  draw();
  requestAnimationFrame( loop );
}

state.bricks = generateWall( 1 );
stickBallToPaddle();

loadSpritesheet( () => {
  requestAnimationFrame( loop );
} );
