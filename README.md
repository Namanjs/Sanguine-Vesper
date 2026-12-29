# Sanguine Vesper

A single-player Gothic action RPG for WebGL2 browsers. Hunt through five districts, transform weapons mid-combo, and recover lost health by striking back. PixelCore renders the city in layered pixel art. Web Audio synthesizes the score and effects.

## Play locally

With Node.js 22.12 or later, run this from the repository root. No package installation is required.

```sh
npm start
```

Open [localhost:8659](http://localhost:8659/) and press **Enter**. Move with **A / D**, attack with **J**, quickstep with **Space**, and interact with **F**. Press **Esc** for the map and menus. Gamepad prompts switch automatically when a controller is used.

No login or account is required. Every browser automatically starts as a fresh guest and saves progress locally (mirrored to IndexedDB), tracking play time, deaths, boss clears, and Boss Rush rank. Returning players see **Continue**, and **Settings** lets you copy or import a portable `SV1.` Guest Save Code to move a hunt between browsers.

[Controls and progression](docs/playing.md) · [Combat Lab](docs/lab.md) · [Build, test and capture](docs/development.md)

## Development

| Command | Purpose |
| --- | --- |
| `npm start` | Serve the source game locally (open `?lab=1` for the Combat Lab) |
| `npm test` | Run combat, district, tactics, storage and full-campaign checks |
| `npm run perf` | Run headless CPU + WebGL2 GPU frame-time benchmarks |
| `npm run build` | Package a standalone HTML file using the PixelCore build tools |

## Repository layout

| Directory | Contents |
| --- | --- |
| [src](src/) | Game entry point, input, scene lifecycle and save handling |
| [src/game](src/game/) | Combat, enemy tactics, progression, guest storage, Combat Lab and demo controller |
| [src/world](src/world/) | City layout, interiors and lighting plans |
| [src/render](src/render/) | Character art, materials, stage effects and equipment |
| [src/animation](src/animation/) | Hunter, enemy and boss motion |
| [src/ui](src/ui/) | HUD, menus and journal |
| [src/audio](src/audio/) | Procedural score, ambience and effects |
| [assets](assets/) | Stylesheets, Cinzel fonts and their licenses |
| [engine](engine/) | Bundled PixelCore runtime |
| [scripts](scripts/) | Server, packaging, profiling and capture tools |
| [tests](tests/) | Game logic checks and browser scenarios |
