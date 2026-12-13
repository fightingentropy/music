import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const reader = resolve(root, '../greek/site')
const output = join(root, 'dist-learn')
const greek = join(output, 'greek')
const html = readFileSync(join(reader, 'index.html'), 'utf8')
const manifest = JSON.parse(readFileSync(join(reader, 'site.webmanifest'), 'utf8'))

// The reader embeds all the media references in its JSON. Only copy runtime
// files, never the raw voice indexes, build inputs or other project files.
const pictures = new Set(html.match(/(?<=")img\/[\w/-]+\.webp(?=")/g))
const voices = new Set(html.match(/(?<=")audio\/[\w/-]+\.mp4(?=")/g))
if (!pictures.size || !voices.has('audio/alphabet.mp4') || !voices.has('audio/theos/alphabet.mp4')) {
  throw new Error('The Greek reader needs a complete build with illustrations and both recorded voices.')
}

rmSync(output, { recursive: true, force: true })
cpSync(join(root, 'learn'), output, { recursive: true })
for (const font of ['fraunces', 'inter', 'manrope']) {
  const pkg = join(root, 'node_modules/@fontsource-variable', font)
  cpSync(join(pkg, 'LICENSE'), join(output, 'fonts', font + '-license.txt'))
  if (font === 'manrope') continue // Music bundles its own fonts through Vite.
  for (const style of font === 'fraunces' ? ['normal', 'italic'] : ['normal']) {
    const name = font + (style === 'italic' ? '-italic' : '') + '.woff2'
    cpSync(join(pkg, 'files', font + '-latin-wght-' + style + '.woff2'), join(output, 'fonts', name))
  }
}

for (const file of [...pictures, ...voices, 'img/placeholder.svg', 'sounds/page-turn.mp3', 'favicon.ico', 'apple-touch-icon.png', 'icons']) {
  cpSync(join(reader, file), join(greek, file), { recursive: true })
}

// Leave the original reader usable at its own local server root. Its library,
// audio and page-turn URLs are already relative to the index document.
const back = `<a href="/" class="all-subjects" aria-label="All subjects" title="All subjects">
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
</a>`
const readerStyle = `
  .all-subjects { color: var(--muted); display: grid; place-items: center; width: 32px; height: 38px; margin-left: -8px; flex: none; border-radius: 8px; }
  .all-subjects:hover { color: var(--ink); background: var(--line); }
  .h-top { gap: 6px; }
  .h-brand { margin-right: auto; }
  @media (max-width: 550px) { .h-nav a { padding-inline: 6px; font-size: 14px; } }
  @media (max-width: 465px) { .h-nav .nav-a { display: none; } }
  @media (max-width: 380px) { .h-top { gap: 2px; } .h-brand { font-size: 17px; } }
  @media (max-width: 340px) { .h-brand { font-size: 15px; } .h-nav a { padding-inline: 4px; font-size: 13px; } }
`
const readerPage = html
  .replaceAll('href="/', 'href="/greek/')
  .replaceAll('https://learn.erlin.org/', 'https://learn.erlin.org/greek/')
  .replace('</style>', readerStyle + '</style>\n<link rel="canonical" href="https://learn.erlin.org/greek/">')
  .replace('<a class="h-brand"', back + '<a class="h-brand"')
writeFileSync(join(greek, 'index.html'), readerPage)
manifest.start_url = manifest.scope = '/greek/'
for (const icon of manifest.icons) icon.src = '/greek' + icon.src
writeFileSync(join(greek, 'site.webmanifest'), JSON.stringify(manifest, null, 2))
console.log('Staged Greek with', pictures.size, 'illustrations and', voices.size, 'recordings.')

await build({ root, base: '/music/', build: { outDir: join(output, 'music') } })
