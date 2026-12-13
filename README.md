# Fretline

[Open Fretline](https://learn.erlin.org/music/) to practise a song on
guitar or piano. Switch instruments halfway through a bar and the other
part picks up where you left off.

## Practise a section

1. Pick a song and press **Space** to start playing.
2. Choose a section, press **L** to loop it and slow the tempo down.
3. Pause and use the arrow keys to step through the part one chord at a time.

On **Guitar**, tap a string or fret to hear a note. Open **Tabs** to see the
fret numbers. You can flip the diagrams in Settings if you play left-handed.

On **Piano**, open **Piano roll** to see how long to hold each note. Blue is
the left hand and orange is the right. Turn either hand off to play that
part yourself. **Key map** shows which computer keys play each note.

The **Tuner** can play a reference pitch or listen through your microphone.
It checks pitch in the browser. Your favourites and practice settings stay
on this device.

## Shortcuts

| Key | Action |
| --- | --- |
| Space | Play or pause |
| ← / → | Previous or next chord, or step through the detailed view |
| M | Toggle the metronome with Key map off |
| L | Toggle the section loop |
| F | Toggle focus mode with Key map off |
| Escape | Exit focus mode |

## Run locally

Use Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open the address Vite prints. Run `npm test` to check playback and timing,
or `npm run build` to build the site in `dist/`.

See the [development notes](DEVELOPMENT.md) for the arrangements, sample
credits and how the app fits into the Learn site.
