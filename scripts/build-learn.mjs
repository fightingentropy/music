import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { build } from 'vite'

const root = resolve(import.meta.dirname, '..')
const reader = resolve(root, '../greek/site')
const output = join(root, 'dist-learn')
const greek = join(output, 'greek')
const html = readFileSync(join(reader, 'index.html'), 'utf8')
if (!html.includes('<link rel="canonical" href="https://learn.erlin.org/greek/">')) {
  throw new Error('Rebuild the Greek reader with node ../greek/tools/build.mjs before staging Learn.')
}

// Books and the word indexes load on demand. The reader build lists their
// current files and every referenced recording and illustration.
const assets = JSON.parse(readFileSync(join(reader, 'data/assets.json'), 'utf8'))
if (assets.some(file => !/^(?:img\/[\w/-]+\.webp|img\/placeholder\.svg|sounds\/page-turn\.mp3|audio\/[\w/-]+\.mp4|data\/web\/[\w-]+\.[a-f0-9]{12}\.json)$/.test(file))) {
  throw new Error('Unexpected path in the Greek asset list.')
}
const pictures = assets.filter(file => file.endsWith('.webp'))
const voices = assets.filter(file => file.endsWith('.mp4'))
if (!pictures.length || !voices.includes('audio/alphabet.mp4') || !voices.includes('audio/theos/alphabet.mp4')) {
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

for (const file of [...assets, 'favicon.ico', 'apple-touch-icon.png', 'icons', 'site.webmanifest']) {
  cpSync(join(reader, file), join(greek, file), { recursive: true })
}
// Tabs opened before the move to lesson packs still use these numbered files.
for (const dir of ['audio', 'audio/theos']) {
  for (const file of readdirSync(join(reader, dir))) {
    if (/^w-\d+\.mp4$/.test(file)) cpSync(join(reader, dir, file), join(greek, dir, file))
  }
}

// The reader owns its canonical URL and uses relative asset paths.
// Add the link back to Learn only in the shared build.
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
  .replace('</style>', readerStyle + '</style>')
  .replace('<a class="h-brand"', back + '<a class="h-brand"')
writeFileSync(join(greek, 'index.html'), readerPage)
console.log('Staged Greek with', pictures.length, 'illustrations and', voices.length, 'recordings.')

await build({ root, base: '/music/', build: { outDir: join(output, 'music') } })
