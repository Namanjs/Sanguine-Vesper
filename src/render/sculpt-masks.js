// Hand-directed 1:1 native pixel focal sculptures compiled onto SculptGrid (fig.G.tone).
// Zero sprite sheets, zero imported images: every character's focal anatomy (craniums, hinged jaws,
// brows, blindfolds, visors, beard locks, medallions, iron cages) is authored row-by-row using the
// game's local material ramps with external-only '_' contours for seamless anatomical fusion.
//
// Universal ramp glyph legend (shared across buildToneMap):
//   k = hard INK crevice/outline    _ = external-only INK (writes only on empty cells)   ! = carve empty
//   R_BONE   (0..5): j o O i I P     R_FUR    (0..4): z Z x X ^     R_HIDE   (1..5): h H f F V
//   R_COAT   (0..5): 0 c C d D e     R_STEEL  (1..6): a s S m M W   R_LEATHER(1..5): l L u U v
//   R_BRASS  (1..5): q g G Y y       R_WINE   (0..4): w r R b B     R_SKIN   (0..4): n N t T p
//   Emissive / Eye:  @ (crimson/ember)  * (white-hot / bright eye)  E (gold/amber glow)
import { compileSculptMask, makeToneMap } from './sculpt.js'

export function buildToneMap(fig, refs) {
  const spec = {}
  if (refs.bone)    spec['joOiIP'] = [refs.bone,    [0, 1, 2, 3, 4, 5]]
  if (refs.fur)     spec['zZxX^']  = [refs.fur,     [0, 1, 2, 3, 4]]
  if (refs.hide)    spec['hHfFV']  = [refs.hide,    [1, 2, 3, 4, 5]]
  if (refs.coat)    spec['0cCdDe'] = [refs.coat,    [0, 1, 2, 3, 4, 5]]
  if (refs.steel)   spec['asSmMW'] = [refs.steel,   [1, 2, 3, 4, 5, 6]]
  if (refs.leather) spec['lLuUv']  = [refs.leather, [1, 2, 3, 4, 5]]
  if (refs.brass)   spec['qgGYy']  = [refs.brass,   [1, 2, 3, 4, 5]]
  if (refs.wine)    spec['wrRbB']  = [refs.wine,    [0, 1, 2, 3, 4]]
  if (refs.skin)    spec['nNtTp']  = [refs.skin,    [0, 1, 2, 3, 4]]
  if (refs.ember)   spec['@']      = [refs.ember,   0]
  if (refs.hot)     spec['*']      = [refs.hot,     0]
  if (refs.eye)     spec['E']      = [refs.eye,     0]
  return makeToneMap(fig, spec)
}

// =================================================================================================
// 1. BOSS 1: ANTLERED CLERIC — Prominent Elk Cranium (43x21) + Separately Hinged Mobile Jaw (28x10)
// Thick knobby coronet burrs with brass wire clamp, sculpted overhanging supraorbital ridge,
// cracked temporal bone, hollow eye orbit with sunken glowing ember, zygomatic arch, long sloping
// cervid nasal bridge, broken dark nasal septum & cavity, and jagged maxillary bone fangs.
// =================================================================================================
export const MASK_CLERIC_SKULL = compileSculptMask([
  '........___..____..........................',
  '......._oIi__oOIP_.........................',
  '......_jOiIPkoOIiP_........................',
  '....._joOIiPkoOiIPi__......................',
  '...._kqGGYygkqGYyGYGq_.....................',
  '..._jokqqgqkkkqqggqkiI___..................',
  '.._joOiiIIIIPPPPPIIiiIiIP___...............',
  '.._jOiiIkkOOiiIIPPPPPPIIiiIP___............',
  '._joOikkjOiiIIPPPIIPPPPPIIiiiIP___.........',
  '._jOikkjOiiIPPPiOOiIIPPPPPIIiiIIP___.......',
  '_joOikOiiIkkkkkkkjOOiiIIPPPPPPIIiiiIP__....',
  '_jOijkOiiikkk@@*kkkjOOiIIIPPPkkkIIiiIPP_...',
  '_jOijkoOikkk@@@@kkkkjOiiIIPPkkjkkIiIPkIP_..',
  '.joOjkOiiikkk@@kkkkjOOiiIIPPkkjkkkIIkkIP_..',
  '.jOijkOiiiikkkkkkkjOOiIIPPPPkkkkkkIIIkIP_..',
  '..oOjkjOiiiiIIPPPIIiiIIPPiiOOOOiPPPPPIIk_..',
  '.._OjkjjOOiiIIIIIIIIIiOOOOojjjoOiiIIOOjk_..',
  '..._kkjjjOOOOOOOOOoooojjjkkPkPkkIPkIPkkP_..',
  '...._kkjjjoooooojjjkkkkk...kPk.kPk.kPk.k...',
  '......kkkjjjjjjjkkk........k...k...k.......',
], 13, 14)

export const MASK_CLERIC_JAW = compileSculptMask([
  '.....kk........k...k...k....',
  '....kjOk..k...kPk.kPk.kPk...',
  '...kjOOkkwrrkkIPkkIPkkIPk_..',
  '..kjOOikwwrrkkOOiIIPPIIOjk_.',
  '.kjOOiikwwrkkjOOiiIIIIOOjk_.',
  '.kjOiiikkkjjjOOOOiiiiOOjjk_.',
  '..kjjOOjjjooooOOOOOOOOjjk_..',
  '...kkjjjjoooooooooooojjk_...',
  '.....kkkkkjjjjjjjjjjkkk_....',
  '..........kkkkkkkkkk........',
], 5, 3)

// =================================================================================================
// 2. BOSS 2 PHASE 2: FATHER VALEN BEAST — Expressive Lupine Cranium (45x24) + Hinged Jaw (28x10)
// Taller pointed swept tufted wolf ears, full high rounded furry brow dome, crisp slipped
// bloodstained ivory blindfold with dark crease, fierce deep predator eye, sharp concave
// brow-to-muzzle stop, dark wet dog nose, snarling crimson gums & staggered ivory canines!
// =================================================================================================
export const MASK_WOLF_HEAD = compileSculptMask([
  '....__.......................................',
  '..._zX_.........__...........................',
  '..._zZX_......._zX_..........................',
  '.._zZZX^_....._zZZX_.........................',
  '.._zZZZX^_..._zZZZX^_........................',
  '.__zZZkZX^_._zZZkZZX^___.....................',
  '._zzZZkZZX^_zZZZkZZXX^^^___..................',
  '._zzZZZZZZkxZZZZZZZXXXX^^^^__................',
  '._zZZZZZZwRZZZZZkoOIIPPPIIoX^_...............',
  '_zZZZZZZZwrZZZZkoOIIPPPPPIIoZx_..............',
  '_zZZZZZZZZXXZZkoOIrRRPPPPPIIoZx__............',
  '_zZZZZZZZXXXZkOIrRRbPPPPPIIooZxXX___.........',
  '_zZZZZZZZXXXZkkORRRkkkkkoOIIHHfFFVVV___......',
  '_zZZZZZZXXXXZkkkkkk@@*kkooIHfFkHffFVVV__.....',
  '_zZZZZZXXXXZZkzkk@@@@*kkkkHffFkHffFFVk0c_....',
  '.zZZZZZXXXZZZzzZZkkkkkkkkHHfffHHffFFkk00k_...',
  '.zZZZZXXXZZZzzZZZZHffffHHHffHHfHHwwrRkkkk_...',
  '..zZZXXXXZZZzzZZZHHHHfffHHwwrrRRRRRbRRRrk_...',
  '.._zZXXXZZZzzZZZkkwwrrrrrRRbRkPkkPkPkPkPPk...',
  '..._zZZZzzZZZkkwwwrrrrrkkk...kPk.k.k.k.kPk...',
  '...._zZZzzZZkk...............k.........kPk...',
  '....._zZzzZk.............................k...',
], 16, 17)

export const MASK_WOLF_JAW = compileSculptMask([
  '.....kk.......k...k....k....',
  '....kzZk.....kPk.kPk..kPk...',
  '...kzZZkwrrkkIPkkIPkk.kPPk_.',
  '..kzZZZkwrRRkkHHHHffHHkIPk_.',
  '.kzZZZZkwwrkkZZHHfffHHfHjk_.',
  '.kzZZZZZkkkkzzZZZHHHHffHjk_.',
  '..kzzZZZZZzzzzZZZZHHHHHjk_..',
  '...kkzzzzZzzzzzZZZZZZZjk_...',
  '.....kkkkkzzzzzzzzzzzkk_....',
  '..........kkkkkkkkkkk.......',
], 5, 3)

// =================================================================================================
// 3. BOSS 2 PHASE 1: FATHER VALEN HUMAN — Lean Sharp 3/4 Profile Blindfolded Duelist (36x28)
// Aristocratic lean 3/4 profile facing RIGHT (+x): dipping pointed inquisitor hat throwing deep
// brow shadow, weathered ash-linen blindfold with diagonal fold creases & subtle dark temple
// blood seepage, lean shadowed cheek + projecting aquiline nose, and tapered grizzled beard!
// =================================================================================================
export const MASK_VALEN_HEAD = compileSculptMask([
  '.........._______...................',
  '........__0cCdDDe_..................',
  '......._0cCCdDDdDC_.................',
  '......_0cCCdDdCCCc0_................',
  '......_0cCCdDdCCCc0c_...............',
  '....._0cCCkqgGYgk00c_...............',
  '...._0cCCkkqGkkGkk00c___............',
  '..._00kwwrRgGGYggRRrwk00____........',
  '.__0cCkkwwrRRRRRRRRrwk0cCdDD___.....',
  '_0cCCdDDdCCCCccccccccCCCCddDDDdc___..',
  '_0cCCdDDdCCCCCCCCCCCCCCCCCCdddDDDDc_.',
  '_kkkkkkkkkkk0000000000000000kkkkkkkk_',
  '........._kzZ00kkkkkkkkkkkkk_.......',
  '........._kzZkjoOIIiioOIIPik_.......',
  '........_kzZZkjoOiiOkoOIwriPk_......',
  '........_kzZZkjjOOiikoOwrOIPk_......',
  '........._kzZkkjjooOiiOOiiOk_.......',
  '........._kzZkkkkkkkkkkkkkkk_.......',
  '........._kzZknnNNtTTpTppTpk_.......',
  '........._kzZknnNNtTTtttTTpNk_......',
  '........._kzZxknnNNtTkkkkNNk_.......',
  '.........._kzZxknnNNtTTtnNNk_.......',
  '.........._kzZZxOzZZxxnNZzk_........',
  '..........._kzZZxOiZZxOxOZk_........',
  '............_kzZxoOZZxoZxoZk_.......',
  '............._kzzxOzzxOzOzk_........',
  '.............._kzZkkzZkzkk_.........',
  '..............._kk..kk.kk_..........',
], 15, 22)

// Iconic Broken Sun Medallion (11x11) — identical emblem carried from Human Valen to Beast Valen!
export const MASK_SUN_MEDALLION = compileSculptMask([
  '.....k.....',
  '....kYk....',
  '.k..kGk.k..',
  '..kkGGYyk..',
  '..kGkkGYkk.',
  '...k..kGYk.',
  '..kGkkGYkk.',
  '..kqGGYyk..',
  '.k..kGk.k..',
  '....kgk....',
  '.....k.....',
], 5, 5)

// =================================================================================================
// Hunter half-mask. The swept cheek plate sits beneath the eye, with
// a brass pivot at the temple and a folded ridge tapering to the chin.
export const MASK_HUNTER_HEAD = compileSculptMask([
  '..aSSskkkkkkk....',
  '.aSmSaaktNNNtk...',
  '.sMSsakaakkktk...',
  'asmsaNtkNkEEyk...',
  'sMSsaNakkkknsMk..',
  'SssakgYSsSmMsMWk.',
  'saSkYgkasSssSmMWk',
  'asakkgmSkagssSMk.',
  'sakkkaassGYasSmk.',
  'ak..kkkaSsgaSmk..',
  '......kkSssSMk...',
  '........kaSmk....',
  '..........kk.....',
], 7, 8)

// A chased gold spur follows the hollow of the cheek. The brighter
// steel is confined to the sloping nose and the turned lower edge.
export const MASK_HUNTER_PORTRAIT_HEAD = compileSculptMask([
  '......aassSSaakkkkkkkkkkkkkkk.......',
  '.....asSSmmSssakkkkkknnnnNnk........',
  '....asSmmSSaaSakknnnNNNNNNtk........',
  '....smmSSsaaSsaknNNttttttNTk........',
  '...aSMmSsasmsaknNNnkkkkkkknk........',
  '...sMmssasSSaknnNNkknnnnkkTk........',
  '..aSmsaasmsaknNtnNnkkkaYEEyk........',
  '..sMSaasSSakNttTtnnnkkkggNaMk.......',
  '.aSSsaSmmakNTnnNkkkkkkkkkaaSMk......',
  '.sMsasmSsakTnNkkssSmMMMWWMmSMWk.....',
  'aSsaSMmsaskTkkgGgsSmSSSSsmmSmMWk....',
  'sMsaSssaskaagGYYGgkSssaassmMsmMWk...',
  'sSasmSsakakgYykqYGgkaasSSssMmSmMWk..',
  'SsamSssasakgYGbkgGqksSmGSSssMmsmMWk.',
  'sasMssasakaqGGYggqksSmSYGassmMmsmMWk',
  'asSsasssakakqggqksSmSGYyYGasSmMmMWk.',
  'aSsasmSaakakkkaasmSsskgYGkasSmMMk...',
  'SaasSssakkakkaasSsaasSkYqkasSmMk....',
  'aasmSsakkakkaakasssSMsaGkassSMk.....',
  'asSssakkak.kkaakkasSmssgkassSMk.....',
  'aSssakkak....kkaakasSsaqkasSMk......',
  'ssaakkak.......kkaassMsassmMk.......',
  'sakk.ak..........kkaasMSsSMk........',
  'ak..ak.............kkasSmMk.........',
  '...k.................kkasmk.........',
  '.......................kkk..........',
], 16, 18)

// 5. ALL FOUR STREET HUNTSMEN — Individually Authored Blasphemous-Calibre 1:1 Focal Heads!
// =================================================================================================

// 5A. TORCHBEARER: Crooked tattered burlap penitent cowl leaning forward, wrought-iron circlet
// with 3 asymmetric melted tallow candles & wax drips, deeply shadowed sunken hollow face!
export const MASK_TORCH_HEAD = compileSculptMask([
  '.........._E_.........',
  '........._@*E_........',
  '...._E_.._@@*_........',
  '..._@*E_.._k_...._E_..',
  '..._@@*_._oIP_.._@*E_.',
  '...._k_.._jIP_.._@@*_.',
  '..._jIP_._oIP_..._k_..',
  '..._oIP_._oIP_.._jIP_.',
  '.._koIPk_koIPk._koIP_.',
  '._kaSmMWkaSmMWkaSmMWk_',
  '._kqGGYygqGGYygqGGYgk_',
  '_klLLuUULuIPuULlLuUlk_',
  '_klLLuUUuLloIPuLllUlk_',
  '_klLLuUUllLkoIkkkkkkk_',
  '_klLLuUllLkk0000kk00k_',
  '.klLLuUllkk00kjOikE*k_',
  '.klLLuUllkk00kjOkk@@k_',
  '..klLLullkk00kjoOiiPk_',
  '...klLLulkk00kjoOiIPk_',
  '....kllLlkk00kjjOOijk_',
  '.....klllkk00kkjOOjk_.',
  '......kkkk.kkkkkkk_...',
], 11, 20)

// 5B. SAW BUTCHER: Brutal narrow hunched stitched-leather hood, heavy riveted dark-iron sloping
// brow visor over crimson shadow slit, and tapered angular rusted-iron jaw slaughter-muzzle!
export const MASK_SAW_HEAD = compileSculptMask([
  '....._______..........',
  '...__lLuUULl__........',
  '.._lLLuUULlLul__......',
  '.__lLLuUasSmMMWm_.....',
  '_lLLuUuasSmMMWWWM_....',
  '_lLLuUasSmMqgGMWMW_...',
  '_lLLuUasSskkGYkMMWk...',
  '_lLLuUakkkkkkk@@*kk...',
  '.lLLuUakkk000k@@@kk...',
  '.lLLuLkkasSmMMMWMMk...',
  '..lLLlkkasSMkMkMkMk...',
  '...lLLlkkasSkMkMkSk...',
  '....lLlkkasSkMkMkSk...',
  '.....llkkassSkSkSak...',
  '......kkkaassSSssak...',
  '........_kkkaaaakk_...',
  '.........._kkkkkk_....',
], 10, 15)

// 5C. FORK SEXTON: Tall narrow asymmetrical Gothic iron cathedral spire-mitre + gaunt sunken
// cadaverous corpse-priest face framed in black funerary veil & long pointed forked ash beard!
export const MASK_FORK_HEAD = compileSculptMask([
  '........._W_..........',
  '........_sMW_.........',
  '........_aMW_.........',
  '....._M_._aSW_._M_....',
  '...._aMW__aSW__sMW_...',
  '...._aSMk_aGY__aSk_...',
  '...._aSSa_sGYm_aSk_...',
  '..._kaSSasSGYSSaSk_...',
  '..._kqGGYyyYGgGYGk_...',
  '..._k0cCCkqqgkk00k_...',
  '..._k0cCkjoOIIPPPk_...',
  '..._k0cCkjoOkkE*Pk_...',
  '..._k0cCkjOOkk00Pk_...',
  '..._k0cCkjOIIIPPPk_...',
  '....k0cCkjOIkjOOjk_...',
  '...._k0CkzzZxOjjzk_...',
  '...._k0CkzZZxOzZzk_...',
  '....._k0kzZzxOzZzk_...',
  '......_kkzZxoZzZzk_...',
  '......._kzzxOizzzk_...',
  '........_kzxOkzxOk_...',
  '........._kzk.kzk_....',
  '.........._k_.._k_....',
], 10, 19)

// 5D. RIFLEMAN: Tall sweeping steeple-crowned witch-hunter hat dipping steeply over dark shadow
// brow, gleaming brass sniper scope-monocle, and pulled-up crimson/leather plague neckerchief!
export const MASK_RIFLE_HEAD = compileSculptMask([
  '........_______...........',
  '......._0cCdDDe_..........',
  '......_0cCCdDDdc_.........',
  '......_0cCCdDdCC_.........',
  '....._0cCCdDdCC0c_........',
  '....._0cCCqgGYg0c_........',
  '...._0cCCqGYYyG0c_........',
  '...._00kwwrRRRrwk__.......',
  '..__0cCCdDDdCCCCdDD___....',
  '._0cCCdDDdCCCCCCCCCdDD__..',
  '_kkkkkkkkk000000000kkkkkk_',
  '......_k00000000000k_.....',
  '......_k000knNtkqGYk_.....',
  '......_k000knNtqGY*Yk_....',
  '......_k000knNtkqGYk_.....',
  '......_k00kwrrRRRRrRk_....',
  '......._k0kwwrRRRRRrwk_...',
  '........_kkwwrRRbbRRwk_...',
  '........._kkwwrRRRRwk_....',
  '.........._kkwwwrrwk_.....',
  '............_kkkkkk_......',
], 12, 18)

// =================================================================================================
// 6. SCOURGE HOUND — Properly Proportioned Gaunt Dark-Pelted Lupine Skull (24x13) + Jaw (17x7)
// Sleek dark matted charcoal pelt with scarred exposed pale bone ridges ONLY on brow & muzzle
// bridge, pinned torn ears, feral crimson eye, dark wet nose & curled lips baring sharp fangs!
// =================================================================================================
export const MASK_HOUND_HEAD = compileSculptMask([
  '..__....................',
  '._zX_...__..............',
  '.._zZX__zX_.............',
  '.._zzZZzZZX___..........',
  '._zzZZZZZZXoOIi___......',
  '_zzZZZZZXkoOIIPPiI__....',
  '_zZZZZZXkk@@*kZZoOII__..',
  '.zZZZZXZZk@@@kZZZHHf0k_.',
  '..zZZZXZZkkkkzZZHHff00k.',
  '...zZZZzzZZzZZZwwrRkkPk.',
  '...._zZZzzzZkkwwrRkkPk..',
  '....._zZzzkk.....k..k...',
], 9, 8)

export const MASK_HOUND_JAW = compileSculptMask([
  '..kk...k..k..k...',
  '.kzZk.kPkkPkkPk_.',
  '.kzZZkwkZZHffHjk_',
  '..kzzZZZHHHHHjk_.',
  '...kkzzzzzzzkk_..',
  '......kkkkkkk....',
], 3, 2)

// =================================================================================================
// 7. BRICK EXECUTIONER (TROLL) — Menacing Domed Wrought-Iron Penitent Torture-Cage Helm (26x26)
// Crooked cathedral iron finial, heavy hammered iron dome & thick curved vertical prison bars
// enclosing a pitch-black abyssal interior with ONLY gaunt shadowed brow & fierce recessed eyes!
// =================================================================================================
export const MASK_TROLL_HEAD = compileSculptMask([
  '..........._W_............',
  '.........._aMW_...........',
  '........._qaSMk_..........',
  '.......___qGGYk___........',
  '.....__aSmMMWWMMmSa__.....',
  '...__aSmMMWWWWWWMMmSa__...',
  '.._aSmMka000aSmk000aSmSa_.',
  '._aSmka0000kaSmk0000kaSma_',
  '_aSmMMWWWWWWMMMWWWWWWMmSa_',
  '_kqqgGYYyYGgqqqgGYYyYGgqk_',
  '_kaSmk000kSmk000kSmk00Sak_',
  '_kaSk0000kSk00hHkSk000Sak_',
  '_kaSk00@*kSk00@*kSk000Sak_',
  '_kaSk00@@kSk00@@kSk000Sak_',
  '_kaSk0000kSk0000kSk000Sak_',
  '_kaSk0000kSk00hHkSk000Sak_',
  '_kaSk0000kSk0kjkOkSk00Sak_',
  '_kaSk0000kSk0kkkkkSk00Sak_',
  '_kqGGYyyYGgqqqgGYYyYGgGqk_',
  '_aSmMMWWWWWWMMMWWWWWWMmSa_',
  '._kaSskzzZxkSmkzzZxkssak_.',
  '.._kzzZZxzkzzZxkzzZZxzzk_.',
  '..._kzzZZk.kzzk.kzzZZzk_..',
  '...._kzzk.._kk_.._kzzk_...',
  '....._kk_........._kk_....',
], 13, 21)
