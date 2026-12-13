# Fretline

A guitar and piano practice app built with React, TypeScript, Vite and the Web Audio API. Samples, textures, arrangements and fonts are served locally. The browser saves your instrument, last song, favorites, volume and label preferences.

## Run

Use Node.js 24 or newer. Run `npm ci` followed by `npm run dev`. Open the local URL printed by Vite. Run `npm test` for the music and playback checks and `npm run build` to produce the static site in `dist/`. Use `npm run preview` to serve that build.

## Learn homepage and deployment

The [Learn homepage](https://learn.erlin.org/) links to [Greek](https://learn.erlin.org/greek/) and [Music](https://learn.erlin.org/music/). Edit the collection in `learn/`. The shared build uses this project and the existing built Greek reader at `../greek/site` with both voice packs present. Run `node ../greek/tools/build.mjs` first if the reader content changed.

- `npm run build:learn` creates `dist-learn/` with both apps, their assets and the homepage. Preview it with `wrangler dev --assets dist-learn --local --port 8789`.
- `npm run deploy:learn -- --dry-run` checks the combined upload with the Cloudflare CLI from the sibling Greek project. Use `npm run deploy:learn` to publish the whole site through the existing `greek-library` Worker. Deploying either app by itself would remove the other pages.

## Practice

Choose **Guitar** or **Piano** in the top bar. Both instruments share the same six songs, keys, chords, section boundaries and tempos. You can switch during playback without losing your place. Each instrument plays a custom accompaniment. Stand by Me is in G for easier open chords.

- Select **Songs** to browse or search the library. Tap the heart to save a favorite.
- Press **Play** to follow the highlighted notes. Choose a section, turn on **Loop** and reduce playback speed to repeat a tricky passage.
- Tap a chord diagram to hear the chord. In **Tabs** or **Piano roll**, use the skip buttons to move one musical event at a time. Notes struck together play together.
- Select **Chords** to explore the 30 shapes and playing tips for the current instrument.

### Guitar

Tap any string or fret to play it. In Fingers mode, 1–4 mean index through little finger. Rings mark open strings and × marks muted strings. In Tabs, 0 means open and positive numbers are fret positions. Tap a tab number to hear that note. Left-handed diagrams are available in Settings.

Use **Tuner** for reference pitches or opt into microphone tuning on localhost or HTTPS. Pitch analysis happens locally.

### Piano

Play the 49 keys from C2 through C6 by mouse or touch. Swipe sideways to reach the outer keys on a small screen. Finger numbers run from thumb (1) to little finger (5). Blue marks the left-hand bass and orange marks the right-hand chord. Use **Left hand** or **Right hand** to turn a part off, then tap it again to restore both hands.

- **Piano roll** shows note durations and hand colors. Tap any note while paused to hear it alone.
- **Sustain** holds the accompaniment through each bar and lets manually played notes ring after release.
- **Key map** shows computer-key labels for A2 through E5. Play the lower white keys with Z through M and the upper white keys with Q through ]. The row above each plays the black keys. For the opening A minor chord, try Z with Q, E and T.

## Shortcuts

| Key | Action |
| --- | --- |
| Space | Play or pause |
| ← / → | Previous or next chord, or step through the detailed view |
| M | Toggle the metronome when Key map is off |
| L | Toggle the section loop |
| F | Toggle focus mode when Key map is off |
| Escape | Exit focus mode |

## Music and assets

[Song charts and guitar parts](src/music.ts) use low E through high E string order. [Piano arrangements](src/pianoMusic.ts) include voiced chords, finger numbers, durations and hand assignments. [Playback timing](src/timing.ts) tracks fractional bars across both views.

See the [steel-string guitar credits](public/guitar/CREDITS.txt), [Steinway grand piano credits](public/piano/CREDITS.txt) and [artwork prompts](ARTWORK.md). Both instruments use locally bundled CC0 recordings with a synthesized fallback while samples load.
