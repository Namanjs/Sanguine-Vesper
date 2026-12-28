// Near shoulder and glove cels. Anchor at the rotating shoulder socket and
// knuckle pivot so that the weapon stays on the simulated blade path.
import {compileSprite,stamp,stampRot} from '../render/pixelart.js'
const plate=(rows,x,y)=>compileSprite(rows.trim().split('\n'),x,y)
const set=[
plate(`
......kkgggkk
....kgYyMMMSGk
..ksmMWMmmSSagk
.kgmMMmSSsaaakGk
kGYgmSasgGYYGgqk
.kasGYggqasaqsk
.kWSskaasSmMsk
..ksmWMmmSSak
....kgGggqkk
.....kask`,7,4),
plate(`
.........kkgk
.......kgYmMGk
.....kgYMWMSsk
....gmWMmssagGk
..kgmMSagGYGask
.kYgsGYgaskmMk
.kssggaksSMMk
kSMMaasMMSsk
.kaSmMmSsgk
...ksagGgk
.....kkk`,8,5),
plate(`
........kkgGGkk
.....kkgYmMWMMsk
...kgYmMWMmSsaggk
..gGmmSSsgGYYGask
.kYSsgGYGqaasSsk
kGgggakssSmMMsk
.kasaSMWMMmSak
..kMmmSSsggk
...kaqgGYk
.....kkk`,9,4),
plate(`
....kkggggkk
..kgYMWMMMSmgk
kgYmmSmsssgGYYgk
kGgsgGYYGGgaassk
.kkgqqakssmmMmk
..kaSMWMMmmSak
....ksSssagGgk
......kGYYGk
.......ksak`,8,4),
plate(`
..kkgGYGGkk
.kYMWMmmSSmgk
kgmMSsasSsmmYk
kGgsagGYGgsagGk
.ksgGgasasgYgqk
..kmaSMWMMmsak
...kMmmSSagGk
....kkggGYgk
.......kkk`,7,4)
]
const fists=[`
..kkkkk
.kSmMMMk
kSmMmsUUkk
kssagGULuk
kLsmMSkULk
.kULlksUk
..kulkLk
...kkkk`,`
.kkkkkkk
kSMWWMmsk
kasmSgYUk
ksMSaULUk
kUsSmMskk
.kULksLk
..kkLukk
....kk`,`
...kkkk
..kmWMmk
.kSmSmULk
kasmgaUUk
ksmMmSULk
.kUkssLLk
.kLulkkk
..kkk`].map(v=>compileSprite(v.trim().split('\n'),4,4,true))
export function drawStrike(b,e,x,y,gx,gy,z,mode){
 const f=e.age-e.attack.wind
 const i=f< -6?0:f< -2?1:f<1?2:f<6?3:4
 if(!e.attire||e.attire==='hunter')stamp(b,set[i],x,y,e.d,z-.001,mode)
 stampRot(b,fists[i<2?0:i<4?1:2],gx,gy,e.pose.angle,e.d,z-.006,mode)
}
