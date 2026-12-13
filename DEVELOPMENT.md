# Developing Fretline

## Learn homepage and deployment

The [Learn homepage](https://learn.erlin.org/) links to [Greek](https://learn.erlin.org/greek/) and [Music](https://learn.erlin.org/music/). Edit the collection in `learn/`. The shared build uses this project and the existing built Greek reader at `../greek/site` with both voice packs present. Run `node ../greek/tools/build.mjs` first if the reader content changed.

- `npm run build:learn` creates `dist-learn/` with both apps, their assets and the homepage. Preview it with `wrangler dev --assets dist-learn --local --port 8789`.
- `npm run deploy:learn -- --dry-run` checks the combined upload with the Cloudflare CLI from the sibling Greek project. Use `npm run deploy:learn` to publish the whole site through the existing `greek-library` Worker. Deploying either app by itself would remove the other pages.

## Music and assets

[Song charts and guitar parts](src/music.ts) use low E through high E string order. [Piano arrangements](src/pianoMusic.ts) include voiced chords, finger numbers, durations and hand assignments. [Playback timing](src/timing.ts) tracks fractional bars across both views.

See the [steel-string guitar credits](public/guitar/CREDITS.txt), [Steinway grand piano credits](public/piano/CREDITS.txt) and [artwork prompts](ARTWORK.md). Both instruments use locally bundled CC0 recordings with a synthesized fallback while samples load.
