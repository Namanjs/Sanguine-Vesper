# Development

Run commands from the repository root.

## Offline build

Install the PixelCore skill or set `PIXELCORE` to its directory. Run `npm run build` to create `dist/Sanguine-Vesper.html`. Open it directly in a WebGL2 browser. The standalone game keeps a separate save from the local server. The bundled engine is sufficient for `npm start` and `npm test`.

## Verification

`npm test` exercises the combat, district, tactics, storage and progression rules, then drives an autopilot from the alley to the victory screen. Run `npm run perf` to benchmark fixed-timestep simulation and real headless WebGL2 frame times. For isolated attack-by-attack combat testing, hitboxes, frame stepping, and boss checks, see the [Combat Lab](lab.md) (`?lab=1`). The [demonstration](http://localhost:8659/?demo=1) uses ordinary combat inputs and does not write a save. There is no invincibility, instant damage or boss skip in the pilot.

The developer capture tools require PixelCore, Chrome, Node 22+ and ffmpeg for video. Run the server in another terminal first. Set PX_GPU to a supported Chrome backend for the machine. The tested Linux configuration uses Vulkan.

```sh
export PIXELCORE="$(realpath "$HOME/.gemini/config/skills/pixelcore")"
export PX_PORT=8659 PX_GPU=vulkan
npm run build
node "$PIXELCORE/scripts/shot.mjs" index.html --params play=1 --step 60 --strict --hud --page --viewport 1536x864 --out shots/opening.png
node "$PIXELCORE/scripts/rigid.mjs" index.html --params play=1 --nofx
node "$PIXELCORE/scripts/harness.mjs" run tests/browser/play.json --strict
node "$PIXELCORE/scripts/harness.mjs" run tests/browser/death.json --strict
node "$PIXELCORE/scripts/harness.mjs" run tests/browser/performance.json --strict
node scripts/capture/gallery.mjs
node "$PIXELCORE/scripts/harness.mjs" run tests/browser/gallery.json --strict
node scripts/capture/reel.mjs
```

The full-run video uses one live page capture per 1/60 second of game time and the same events rendered through OfflineAudioContext. The performance test measures actual animation frames separately. The HUD and engraved typography are a DOM overlay. Use the page captures to include them. Capture tools write local files under `shots` and `captures`.
