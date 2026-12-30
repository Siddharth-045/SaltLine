# Saltline

An original, browser-playable coastal sandbox built with TypeScript, Vite, and Three.js. All geometry, textures, interface graphics, and audio are generated locally. No external art or audio assets are required.

## Run

Use Node.js 20.19+ or 22.12+ and a WebGL-capable desktop browser.

~~~sh
npm install
npm run dev
~~~

Open the local URL printed by Vite. For a production build and local preview:

~~~sh
npm run build
npm run preview
~~~

Click the game to capture the mouse. Escape releases it and opens the pause menu. Audio starts after a keyboard or mouse interaction, as required by browser autoplay rules.

## Controls

| Input | On foot | In a vehicle |
| --- | --- | --- |
| WASD / arrow keys | Move | Accelerate, reverse, steer |
| Mouse | Orbit camera | Orbit chase camera |
| Shift | Sprint | |
| Space | Jump | Handbrake and drift |
| Right mouse | Aim | |
| Left mouse | Fire a fictional pulse | |
| R | Reload pulse charges | |
| Q | Toggle cover near a wall or planter | |
| E | Enter a nearby vehicle | Exit |
| T | | Cycle radio stations and off |
| H | | Toggle headlights |
| F3 | Toggle FPS, AI, heat and waypoint overlay | Toggle overlay |
| C | Cycle daylight, golden hour, and night presets | Cycle time of day |
| Escape | Pause / resume | Pause / resume |

Recover the three glowing street caches for cash. Firing pulses or taking vehicles raises heat. Police pursue the last observed position while they have line of sight, and heat fades after a period without observation or new incidents. The radar shows the local grid, vehicles, and the next cache.

## Traffic and pursuit

Ten traffic cars choose connected turns on the shared city grid and brake for nearby traffic and the player. Twenty pedestrians follow sidewalk routes, flee nearby pulse fire and sidewalk traffic, and return to a route when safe. Vehicle impacts produce a short camera shake and pooled dust. Hard turns and handbrake slides leave skid marks. A synthesized siren fades with the nearest patrol's distance.

Heat ranges from 0 to 100. The three star thresholds are 1, 25 and 60. Patrol counts are 1, 3 and 5 respectively. Patrols use the last observed position and street routes, with faster interception and flanking at higher heat. Building occlusion and a 75 m sight range allow heat to decay after five seconds without a sighting. The debug view shows the pursuit state, heat, seconds unseen, active AI count, cyan road lines and amber sidewalk lines.

Configuration lives in `src/ai/heat.ts`, `src/ai/traffic.ts` and `src/ai/pedestrians.ts`. The city and route graph share `src/world/grid.ts`. Traffic and patrol vehicles are pooled, and skid and dust arrays have fixed capacities.

## Structure

~~~text
src/
  engine/     Input, collision helpers, renderer, atmosphere
  world/      Procedural city, waterfront, and collectible caches
  player/     Character model, controller, camera, and pulse effects
  vehicles/   Arcade driving, chassis springs, damage, lights
  ai/         Lane traffic, pedestrian routes, police pursuit
  hud/        Radar, status, activity, pause menu, and styling
  audio/      Web Audio engine tones and original synth stations
  main.ts     Simulation loop and game integration
~~~

## Simulation

The game advances in fixed 1/60-second steps. Render-frame time is clamped to 100 ms, with an accumulator for fixed updates. Movement, collision, heat, traffic, and vehicle physics run in the simulation; the renderer follows the resulting state. The sky and lighting advance on a separate accelerated clock. Procedural textures and seeded world generation are local and deterministic.

## Known limitations

- This is a compact single-player vertical slice. Progress resets on refresh or restart. Buildings have no interiors.
- The city uses simple box colliders and flat terrain. Vehicle collisions and NPC avoidance are approximate. Cover works beside buildings and planters.
- Traffic follows predefined lane loops. Police use a coarse street-grid route and line-of-sight checks against static solids.
- The pulse system uses instantaneous ray hits with short-lived visual tracers. There is no multiplayer or persistent save system.
- Desktop keyboard and mouse are the supported controls. Touch and gamepad controls are not implemented.
- Rendering uses WebGL and may be slower on software graphics adapters. The production bundle includes Three.js and can trigger Vite's large-chunk advisory.
