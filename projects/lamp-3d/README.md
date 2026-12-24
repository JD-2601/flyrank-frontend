# Desk Lamp Configurator

Live: https://flyrank-frontend-lamp-3d.vercel.app

## What I built
An interactive 3D desk lamp in raw Three.js. You can rotate and zoom it, change its color, switch to a metal finish, and turn the light on or off with a fade.

## Performance note
- Size: 147 kB transferred (686 kB uncompressed), 3 requests, finished in 1.04 s with cache disabled.
- Frame rate: 95 fps, measured in Edge on my laptop.
- No model file: the lamp is built from basic Three.js shapes.
- Three.js is lazy-loaded with a dynamic import, and pixel ratio is capped at 2.
- A static picture is shown for reduced motion, data saver or low memory, with an option to load 3D anyway.

## With more time
- Load a compressed GLB model.
- Add an adjustable lamp arm.
- Stop rendering when nothing is changing, to save battery.
