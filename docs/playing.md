# Hunter’s guide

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

Fire on the gold star, or time a two-handed guard just before impact. Evade red crosses. A hollow diamond marks a kneeling enemy. Close in and face them. When the diamond fills with crimson and the wings appear, press Light to execute.

Hold Down and strike (`S + J` / `S + LMB`) to use your current weapon technique. Every weapon has a distinct art in both stances (press **Esc → Weapon techniques** for full costs and details):

- **Saw Cleaver:** *Vein cut* (18 SP, rally heal & bleed) · *Crook* (24 SP, hooks lighter foes close)
- **Greatblade:** *Parting point* (20 SP, piercing thrust & retreat) · *Vesper bell* (40 SP, armored dual shockwave)
- **Chain Flail:** *Censer lash* (20 SP, cracks shields & posture) · *Chain sweep* (25 SP, wide crowd whip)
- **Church Hammer:** *Sanctum strike* (22 SP, guard-breaking crush) · *Bell toll* (42 SP, armored earthshaker slam)
- **Twin Blades:** *Mercy lunge* (16 SP, armor-piercing thrust) · *Crimson flurry* (18 SP, rapid bleed & rally rush)

Connect a gamepad at any time to switch HUD prompts automatically to controller labels.

Jump right from the high balcony above the alley and left from the crypt catwalk to reach the two votive bells. Ring each with F to earn runes and link the passage. At a lit bell, hold S and press F to challenge its keeper. Defeat the Groom of Ash for 25% more cleaver bleed or the Salt Sexton for 20% more greatblade posture damage. These upgrades carry into later cycles. Bind up to two runes at a lantern.

The gate by Lantern I opens from the far side. Pass the pyre and descend the ladder at the end of the street. Cross the lower crypt, climb the far ladder and operate the lever just beyond it. Press F at either open gate to traverse it. On the bridge, concentrate stagger damage to break the Cleric’s arm. Defeating it lights Lantern II. The tombstones beyond it can intercept shots, and Valen’s beast form can smash them.

Resting refills supplies, restores health, respawns ordinary foes and opens the Hunter’s Dream. Spend echoes to raise maximum health, stamina, melee damage or pistol and visceral damage. Progress saves automatically as a local guest (mirrored to IndexedDB and flushed on pause or tab close), recording play time, deaths, boss clears and Boss Rush rank. Selecting **New Hunt** asks for confirmation before replacing an active save, and **Settings → Copy / Import Guest Save Code** lets you back up or transfer a hunt with a portable `SV1.` code. Return to your bloodstain before dying again to recover your echoes. The ending unlocks a harder cycle that carries over your levels and echoes, plus a three-fight Boss Rush with separate progress.

With the PixelCore skill installed, `npm run build` creates `dist/Sanguine-Vesper.html` for offline play. Open it directly in a WebGL2 browser.
