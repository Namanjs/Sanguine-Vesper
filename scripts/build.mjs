import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const builder = [
  process.env.PIXELCORE,
  join(homedir(), '.agents/skills/pixelcore'),
  join(homedir(), '.gemini/config/skills/pixelcore'),
].filter(Boolean).map(root => join(root, 'scripts/build-single.mjs')).find(existsSync)

if (!builder) throw new Error('Set PIXELCORE to your PixelCore skill directory.')

const output = 'dist/Sanguine-Vesper.html'
mkdirSync('dist', { recursive: true })
execFileSync(process.execPath, [builder, 'index.html', '--out', output], { stdio: 'inherit' })

// PixelCore inlines the stylesheet. Resolve its font URLs relative to assets/.
let page = readFileSync(output, 'utf8').replace(/<link rel="preload" href="assets\/fonts\/[^>]*>/g, '')
for (const name of ['ornate', 'cinzel']) {
  const url = `fonts/${name}.ttf`
  const data = readFileSync(join('assets', url)).toString('base64')
  page = page.replaceAll(url, `data:font/ttf;base64,${data}`)
}

const licenses = ['cinzel', 'cinzeldecorative']
  .map(name => readFileSync(`assets/fonts/${name}-OFL.txt`, 'utf8'))
  .join('\n')
page = page.replace('</body>', () => `<script type="text/plain" id="font-licenses">${licenses}</script>\n</body>`)
writeFileSync(output, page)
