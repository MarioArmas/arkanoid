# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A browser-playable Arkanoid/Breakout-style game built with plain HTML, CSS and JavaScript — **zero dependencies** (no npm, no bundler, no frameworks). The README (in Spanish) states the game is not yet implemented; only assets exist so far. Keep user-facing text consistent with the project's Spanish README unless told otherwise.

## Running

There is no build, lint or test tooling. Open `index.html` in a browser, or serve the folder statically (e.g. `python -m http.server`) if audio/asset loading misbehaves under `file://`.

## Assets and the sprite API

`assets/spritesheet.js` is a plain script (no modules) that defines globals the game code is expected to use:

- `loadSpritesheet(cb)` — loads `assets/spritesheet-breakout.png` into an offscreen canvas and calls `cb` once ready. The image path is **relative to the HTML page**, so the page that includes this script must live at the repo root.
- `drawSprite(ctx, name, x, y, w, h)` — draws a named sprite: `'paddle'`, `'ball'`, or `'block_<color>'` where color is one of `gray, red, yellow, cyan, magenta, hotpink, green` (keys of `SPRITES.blocks`).
- `drawFrame(ctx, frame, x, y, w, h)` — draws a raw `{sx, sy, sw, sh}` frame; used for brick-break animations via `EXPLOSION_FRAMES[color][i]` (4 frames per color) over `EXPLOSION_DURATION` ms. Note `gray` explosion frames reuse the red ones.
- Source sizes: paddle 162×14, ball 16×16, blocks 32×16.

Both draw functions silently no-op until the spritesheet has loaded, so start the game loop from the `loadSpritesheet` callback.

Sounds: `assets/sounds/ball-bounce.mp3` and `assets/sounds/break-sound.mp3` (load with `new Audio(...)`; browsers require a user gesture before playback).

Ignore the `.DS_Store` files in `assets/`.
