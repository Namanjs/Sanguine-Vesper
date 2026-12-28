# Sanguine Vesper

A single-player Gothic hunt for keyboard and mouse. The game runs locally in a WebGL2 browser. It uses the bundled PixelCore renderer, procedural pixel art, and an original Web Audio score. Both Cinzel typefaces are local. No installation or network request is required to play the standalone edition.

## Play

With Node 22 or later, run the following in this directory.

```sh
npm start
```

Open [localhost on port 8659](http://localhost:8659/). **Enter** begins the hunt. Audio starts on the first keyboard or pointer gesture. The title screen and pause menu contain the Hunter’s Guide, sound controls, fullscreen and a reduced-motion setting. Use the same browser and URL when returning to a save. The local file and the server have separate browser storage.

| Action | Control |
| --- | --- |
| Walk and face an opponent | A / D or ← / → |
| Quickstep through an attack | Shift, Space or K |
| Light attack, combo or visceral | J or left mouse |
| Heavy attack, hold to charge | L, X or Shift + left mouse |
| Jump / duck / drop through ledge | W / S / S + W |
| Weapon technique | S + J or S + left mouse |
| Fire Paper / Music Box | T / G |
| Transform / lunging transformation | E or Tab |
| Cycle weapons | V |
| Saw Cleaver / Greatblade | 1 / 2 |
| Chain Flail / Church Hammer / Twin Blades | 5 / 6 / 7 |
| Pistol / two-handed guard | U or right mouse |
| Blood vial | Q |
| Exchange 23 health for five bullets | C |
| Throw a Molotov | R |
| Lantern, lever, shortcut, bloodstain, ladder | F |
| Ascend or descend at the ladder | W / S or ↑ / ↓ |
| Menu navigation | Arrow keys, Enter and Esc |
| Pause / resume | Esc |

### Finding your way

Press **Esc** to see the Pilgrim’s Chart, inventory, technique list, bestiary and remembrances. The red diamond on the chart follows the Hunter. A defeated enemy adds a field note and a tally to the bestiary. Visit a lantern and enter the **Sacristy** to forge your weapons up to +5 and change armor.

Look above the riflemen for a rooftop route, a garment and a winch. The aqueduct has a second mechanism high at its eastern end. Unlock each from above with **F**. After the bridge, climb above the second lantern for an optional fight with the Iron Inquisitor.

Speak twice at the red window in Central Alley. Return after defeating Valen, before entering the final fight, to decide what becomes of the music box. Your answer changes the epilogue.

### Beyond the five doors

An illuminated door with a Roman numeral marks each interior. Stand at its foot and press **F**. The left door returns to the district. The right door leads deeper once the guardians and mechanism are dealt with. Find **Relics & inscriptions** under **Esc → Pilgrim’s chart** for hints and relic effects.

| Door | Where to look | What to watch for |
| --- | --- | --- |
| I | The first wooden balcony in Central Alley | Rising water and the drain wheel |
| II | Below the long iron walkway in the Aqueduct | A cracked wall of skulls |
| III | Under the ledge on the bridge approach | Pendulums and the brake |
| IV | Past Valen’s graves | Red briars, pale lilies and a hidden apothecary |
| V | Before the Nave | Three star dials and a sealed relic |

At the apothecary, hold **S** and press **F** to browse, then release **S** and press **F** to buy. At a lantern choose **Sacristy → Weapon disciplines**. Each weapon has two paths. Buying a rank in one locks the other. The two ranks cost 450 and 1,100 echoes.

### Surviving the first hunt

Keep moving right from the first lantern. Use the folded cleaver for bleed and the extended cleaver for reach. Each wound gives you four seconds to recover orange health by attacking. Transform during a swing to lunge or retreat. Dodge timing depends on weapon weight. Duck or jump over bullets.

Fire on the gold star, or time a two-handed guard just before impact. Evade red crosses. A crimson diamond marks a kneeling enemy. Face them at close range and press Light to execute.

Hold Down and strike to use your current technique. Vein Cut restores rally health, Crook pulls staggered infantry close, Parting Point ends in a retreat, and Vesper Bell sends waves in both directions.

Jump right from the high balcony above the alley and left from the crypt catwalk to reach the two votive bells. Ring each with F to earn runes and link the passage. At a lit bell, hold S and press F to challenge its keeper. Defeat the Groom of Ash for 25% more cleaver bleed or the Salt Sexton for 20% more greatblade posture damage. These upgrades carry into later cycles. Bind up to two runes at a lantern.

The gate by Lantern I opens from the far side. Pass the pyre and descend the ladder at the end of the street. Cross the lower crypt, climb the far ladder and operate the lever just beyond it. Press F at either open gate to traverse it. On the bridge, concentrate stagger damage to break the Cleric’s arm. Defeating it lights Lantern II. The tombstones beyond it can intercept shots, and Valen’s beast form can smash them.

Resting refills supplies, restores health, respawns ordinary foes and opens the Hunter’s Dream. Spend echoes to raise maximum health, stamina, melee damage or pistol and visceral damage. Lanterns, the shortcut, boss victories, purchases and death update the local save. Return to your bloodstain before dying again to recover your echoes. The ending unlocks a harder cycle that carries over your levels and echoes, plus a three-fight Boss Rush with separate progress.

With the PixelCore skill installed, `npm run build` creates `dist/Sanguine-Vesper.html` for offline play. Open it directly in a WebGL2 browser.

## Reproducible checks

`npm test` exercises the combat and progression rules, then drives an autopilot from the alley to the victory screen. The [demonstration](http://localhost:8659/?demo=1) uses ordinary combat inputs and does not write a save. There is no invincibility, instant damage or boss skip in the pilot.

The developer capture tools require PixelCore, Chrome, Node 22+ and ffmpeg for video. Run the server in another terminal first. Set PX_GPU to a supported Chrome backend for the machine. The tested Linux configuration uses Vulkan.

```sh
export PIXELCORE="$(realpath "$HOME/.gemini/config/skills/pixelcore")"
export PX_PORT=8659 PX_GPU=vulkan
npm run build
node "$PIXELCORE/scripts/shot.mjs" index.html --params play=1 --step 60 --strict --hud --page --viewport 1536x864 --out shots/opening.png
node "$PIXELCORE/scripts/rigid.mjs" index.html --params play=1 --nofx
node "$PIXELCORE/scripts/harness.mjs" run tests/play.json --strict
node "$PIXELCORE/scripts/harness.mjs" run tests/death.json --strict
node "$PIXELCORE/scripts/harness.mjs" run tests/performance.json --strict
node tests/gallery.mjs
node "$PIXELCORE/scripts/harness.mjs" run tests/gallery.json --strict
node tests/reel.mjs
```

The full-run video uses one live page capture per 1/60 second of game time and the same events rendered through OfflineAudioContext. The performance test measures actual animation frames separately. The HUD and engraved typography are a DOM overlay. Use the page captures to include them. Capture tools write local files under `shots` and `captures`.

### Project layout

- `main.js` owns the scene, controls, storage, camera and menus.
- `hunt.js` implements the fixed-tick state machine. `pilot.js` is the demonstration controller.
- `city.js` bakes the planes and materials. `figures.js` poses the characters. `stage.js` handles light sources, wind, contact, weather, mirrors and impact effects.
- `engine/gfx/passes/clusters.js` adds a colour grouping step after PixelCore’s palette lookup. It selects existing palette entries while protecting depth boundaries.
- `audio.js` synthesizes the entire score, ambience and effects.
- `fonts` includes the Cinzel and Cinzel Decorative OFL licenses.
