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

## Supercars and contact physics

Cars use original procedural supercar bodies with sculpted wheel arches, aero intakes, alloy wheels, a visible cabin and transparent glazing. Some colors have a rear wing. Police cars retain their roof lights. The designs use the supplied photos as visual references.

Vehicle contacts use oriented chassis bounds, separation and low-restitution impulses. Pedestrians use capsule contacts against the oriented chassis. Contacts run on the fixed simulation step and affect parked cars, traffic, patrols and the player. Run `npm run test:contact` for contact and glazing tests.

Car and wall impacts emit pooled directional sparks, small fragments, a brief flash, dust, camera shake and synthesized crash audio. Human contacts use a softer dust and sound effect. Effects attenuate with distance. Run `npm run test:impact` to check emission, expiry and wall reporting.

## Controls

Press **M** to open the city map. Drag to pan, scroll or use **+ / −** to zoom, and select Center to return to the player. Press **M** or Escape to close it.

## Buildings and home

Ground floors have open doorways and furnished, walkable rooms. Harbor Residence is your home and respawn point. Press **E** near the bed to rest and restore health. Upper floors are exterior scenery.

Run `npm run test:interiors` for doorway and building collision checks.

## Campaign, saves and cheats

**The Missing Tide** follows Alex Vale, 21, as the search for his missing sister Maya leads from Harbor Residence to Veyra Holdings. The opening introduces the blue ledger, Nina at the marina and the photograph at home. Seven chapters follow the trail through markets, islands, offices and the city archive. The first offshore lead takes you to a walkable survey station on the northern island. Story dialogue appears at key stops and after missions.

The campaign contains 105 missions. Follow the map marker and press **E** at each objective. Surveys take three to six seconds while you remain nearby. Deliveries and routes can require multiple stops. Completing a mission awards cash. Press **Enter**, **E** or **Space** to advance dialogue. Use **New story** in the pause menu to restart the campaign after confirming the save replacement.

Progress, pending story dialogue, cash, health, time, pulse style and a safe land position are saved to browser local storage every five seconds and when leaving the page. The game loads that save on the same browser and origin. While boating offshore, the last safe land position is used. Vehicles themselves are not saved. Clearing browser storage removes the save.

Standing near a visible patrol while on foot or in a stopped car can lead to arrest after three seconds. Arrest and death return you home and clear the wanted level. Moving away interrupts the arrest timer.

After all 105 missions, press the **`** key to open the cheat console. Codes are **DAYBREAK**, **NIGHTFALL**, **FULLREST** and **CASHFLOW**. Run `npm run test:campaign` to check campaign progression, save validation and heat reset.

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
| E | Interact with a terminal or bed, or enter a nearby vehicle | Exit |
| M | Open city map | Open city map |
| 1–5 | Select a fictional pulse color style | |
| Backtick | Open cheat console after 100% completion | Open cheat console |
| T | | Cycle radio stations and off |
| H | | Toggle headlights |
| F3 | Toggle FPS, AI, heat and waypoint overlay | Toggle overlay |
| C | Cycle daylight, golden hour, and night presets | Cycle time of day |
| Escape | Pause / resume | Pause / resume |

Follow the current campaign marker for your next objective. Firing pulses or taking vehicles raises heat. Police pursue the last observed position while they have line of sight, and heat fades after a period without observation or new incidents.

## Beaches, islands and boats

The waterfront now has a sloped beach, a marina pier, four walkable islands, and three boats. Follow the marina hint west of the city to reach the first boat. Press **E** near a boat to board, use **W/S** for throttle and **A/D** to steer. Press **E** within 12 m of land or the pier to disembark. Open water cannot be walked across. **T** cycles the radio on boats as well as in cars.

The player and pedestrians use articulated human models. Distant pedestrians use an instanced level of detail. Run `npm run test:coast` for the shoreline and boat smoke tests.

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

- This is a compact single-player sandbox. Campaign objectives reuse the city’s buildings. Only ground floors are accessible. Saves are local to the browser and origin.
- The city uses simple box colliders. Beaches and islands have sampled ground heights. Vehicle contacts use horizontal oriented boxes and discrete fixed steps, with approximate friction and no rigid-body rotation from impacts. NPC avoidance is approximate. Cover works beside buildings and planters.
- Traffic follows predefined lane loops. Police use a coarse street-grid route and line-of-sight checks against static solids.
- The pulse system uses instantaneous ray hits with short-lived visual tracers. There is no multiplayer or cloud save synchronization.
- Desktop keyboard and mouse are the supported controls. Touch and gamepad controls are not implemented.
- Rendering uses WebGL and may be slower on software graphics adapters. The production bundle includes Three.js and can trigger Vite's large-chunk advisory.
