import {readFileSync,writeFileSync,existsSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {homedir} from 'node:os'
const folder=[process.env.PIXELCORE,homedir()+'/.gemini/config/skills/pixelcore',homedir()+'/.agents/skills/pixelcore'].find(p=>p&&existsSync(p+'/scripts/build-single.mjs'))
if(!folder)throw new Error('Set PIXELCORE to your PixelCore skill folder.')
const file='dist/Sanguine-Vesper.html'
execFileSync(process.execPath,[realpathSync(folder)+'/scripts/build-single.mjs','index.html','--out',file],{stdio:'inherit'})
let page=readFileSync(file,'utf8').replace(/<link rel="preload" href="fonts\/[^>]*>/g,'')
for(const name of ['ornate','cinzel']){
 const path='fonts/'+name+'.ttf'
 page=page.replaceAll(path,'data:font/ttf;base64,'+readFileSync(path).toString('base64'))
}
const licenses=['cinzel','cinzeldecorative'].map(name=>readFileSync('fonts/'+name+'-OFL.txt','utf8')).join('\n')
page=page.replace('</body>',()=>'<script type="text/plain" id="font-licenses">'+licenses+'</script>\n</body>')
writeFileSync(file,page)
