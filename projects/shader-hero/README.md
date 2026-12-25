# Shader hero

Live: https://flyrank-frontend-shader-hero.vercel.app
Shader source: index.html (the script with id="frag")

## How it works
- Each pixel knows its position and reacts to the mouse.
- Two sine waves move over time and glow softly.
- Teal and purple on navy, with grain for texture.

Uniforms used: u_time, u_resolution, u_mouse.

## Fallback and performance
Reduced-motion users get one still frame, a CSS gradient shows without WebGL, pixel ratio is capped at 1.5, and animation pauses when the tab is hidden.
