# Combat Lab (`?lab=1`)

Opt-in deterministic combat testing mode built directly on real `Hunt` logic (`src/game/hunt.js`).

## Launching

Open the local server with `?lab=1`:

- `http://localhost:8659/?lab=1`
- Optional query params: `&actor=cleric:p2&attack=cataclysm&dist=72&wpn=1&ext=1&mute=1`

`?lab=1` is completely isolated from normal play, progression, and `localStorage` (`vesper.hunt.3` is never read or overwritten, and settings writes are disabled).

## Controls

Press **F2** to focus the panel, **Tab** to move between controls, and **Esc** to return to the arena. The panel starts collapsed on narrow screens. Select a pistol stance for parries or a two-handed stance for blocks and deflections.

- **Enemy / Boss / Phase selector**: covers all 6 base types (`torch`, `saw`, `fork`, `rifle` street/perch, `dog`, `troll`), all 5 variants (`knight`, `crawler`, `cantor`, `gargoyle`, `ambusher`), miniboss (`Iron Inquisitor`), and all 3 bosses in both phases (`cleric`, `valen`, `malakor`).
- **Attack selector**: scripts every distinct attack individually, including special attacks, boss desperation moves (`cataclysm`, `frenzy`, `choir`), and boss phase transformations (`transform`).
- **Distance / Repeat / Reset / Auto**: exact horizontal distance slider, instant repeat, reset at same distance, and auto-repeat loop.
- **Clock**: Pause (`Esc`), single fixed-step advance (`+1 Frame`), and slow motion (`1x`, `0.5x`, `0.25x`).
- **Weapon & Form**: instant swap across all 5 weapons (`1`, `2`, `5`, `6`, `7`) and both forms.
- **Infinite HP**: keeps player and enemy alive **without** suppressing real hit reactions, hurt stagger, flash, knockback, rally, bleed, hitstop, or damage events. Phase I bosses stay in Phase I under infinite enemy HP; Phase II bosses hold at 45% HP so desperation moves do not auto-arm.
- **Overlay**: true `hunterBox`, `enemyBox`, hero swept blade (`bladeOf`), enemy swept melee volumes (`enemyVolumes`), projectiles, shockwaves, pillars, fires, parry-eligible gold-star timeline bar, frame numbers, hitstop (`freeze`), input buffer (`pending`) and consumption latency, and live `rAF` frame intervals.
- **Timed Scenarios**: repeatable deterministic tests (`idle`, `dodge_fwd`, `dodge_back`, `block`, `deflect`, `jump`, `crouch`, `parry`, `attack_light`, `attack_heavy`) against the selected attack.

## Automated Checks

```sh
# Unit & regression tests (includes vestments.js PI boss-transform regression & lab isolation)
npm test

# Full scripted attack × scenario matrix + parry-window sweep (CPU, ~1s)
node scripts/lab.mjs --matrix-only

# Full matrix + single-browser headless WebGL2 checks, live frame timing & screenshots
node scripts/lab.mjs
```

Evidence outputs are written to `shots/lab/matrix.json`, `shots/lab/browser-report.json`, and `shots/lab/*.png`.
