// Strings always run from low E (0) to high e (5). A muted string uses fret -1.
// In 6/8 a beat is a dotted quarter. Other meters use a quarter-note pulse.
export type Chord = {
  name: string
  fullName: string
  frets: number[]
  fingers: number[]
  tip: string
}
export type Hit = { beat: number; string: number; fret: number; velocity: number }
export type Bar<Note = Hit> = { chord: string; hits: Note[] }
export type Song<Note = Hit> = {
  id: string
  title: string
  artist: string
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced'
  key: string
  bpm: number
  meter: string
  beats: number
  sections: { name: string; start: number }[]
  bars: Bar<Note>[]
}

// Compact six-string diagrams. Repeated fingers indicate a barre.
const shapes = [
  ['A', 'A major', 'x02220', '001230', 'Fit three fingertips in the second fret and leave the high E clear.'],
  ['B', 'B major', 'x24442', '012341', 'Barre from the A string at fret two. Stack the other fingers at fret four.'],
  ['C', 'C major', 'x32010', '032010', 'Curl the first finger so the open high E rings. Start the strum on A.'],
  ['D', 'D major', 'xx0232', '000132', 'Strum from the open D string. Keep a small gap under your palm.'],
  ['E', 'E major', '022100', '023100', 'Keep your first finger tall on the G string so the B string rings.'],
  ['F', 'F major', 'xx3211', '003211', 'Flatten your index across the two thinnest strings. Start on the D string.'],
  ['G', 'G major', '320003', '210003', 'Keep the middle three strings open and listen for both outer G notes.'],
  ['Am', 'A minor', 'x02210', '002310', 'Arch your fingers to keep the high E clear. Start on the open A string.'],
  ['Bm', 'B minor', 'x24432', '013421', 'Barre five strings at fret two and keep the thumb behind the neck.'],
  ['Cm', 'C minor', 'x35543', '013421', 'Move the B minor shape up one fret. Keep the low E silent.'],
  ['Dm', 'D minor', 'xx0231', '000231', 'Land your index just behind fret one on the high E. Pick from D.'],
  ['Em', 'E minor', '022000', '023000', 'Let all six strings ring. Keep your ring finger clear of the open G.'],
  ['Fm', 'F minor', '133111', '134111', 'Roll your index slightly onto its side so the top three strings ring.'],
  ['Gm', 'G minor', '355333', '134111', 'Barre at fret three. Pick each string slowly to check for buzzing.'],
  ['A7', 'A dominant 7', 'x02020', '002030', 'Make an arch with your two fingertips and let the open G sound.'],
  ['B7', 'B dominant 7', 'x21202', '021304', 'Keep the B string open between your third and fourth fingers.'],
  ['C7', 'C dominant 7', 'x32310', '032410', 'Start with C major and add the little finger on the G string at fret three.'],
  ['D7', 'D dominant 7', 'xx0212', '000213', 'Place the index on the B string first, then add the outer two fingers.'],
  ['E7', 'E dominant 7', '020100', '020100', 'Lift the ring finger from E major so the open D can ring.'],
  ['F7', 'F dominant 7', '131211', '131211', 'Let the index hold the D string at fret one. Check it with a single pluck.'],
  ['G7', 'G dominant 7', '320001', '320001', 'Reach back to the first fret of the high E while holding the two bass notes.'],
  ['Am7', 'A minor 7', 'x02010', '002010', 'Lift your ring finger from A minor to let the open G ring.'],
  ['Em7', 'E minor 7', '022030', '012040', 'Keep the high E open when you add your little finger to the B string.'],
  ['Cmaj7', 'C major 7', 'x32000', '032000', 'From C major, release the index and check all three open treble strings.'],
  ['Fmaj7', 'F major 7', 'xx3210', '003210', 'Curve your index on the B string so the open E rings above it.'],
  ['Asus2', 'A suspended 2', 'x02200', '001200', 'Leave the two thinnest strings open. Begin on the A string.'],
  ['Asus4', 'A suspended 4', 'x02230', '001230', 'Move the ring finger up one fret from A major and keep the high E clear.'],
  ['Dsus2', 'D suspended 2', 'xx0230', '000130', 'Start from D major and lift the middle finger from the high E.'],
  ['Dsus4', 'D suspended 4', 'xx0233', '000134', 'Add the little finger to fret three on the high E, then resolve to D.'],
  ['Cadd9', 'C add 9', 'x32033', '021034', 'Plant fingers three and four on the two thinnest strings at fret three.'],
]

export const chords: Record<string, Chord> = Object.fromEntries(
  shapes.map(([name, fullName, frets, fingers, tip]) => [name, {
    name, fullName, tip,
    frets: Array.from(frets, fret => fret === 'x' ? -1 : Number(fret)),
    fingers: Array.from(fingers, Number),
  }]),
)

type Pattern = (player: {
  bass: number
  pick: (beat: number, string: number, velocity: number) => void
  sweep: (beat: number, from: number, to: number, velocity: number, span?: number) => void
}, index: number) => void

// Generate the sound and visual cues from the very same fingering.
function playBar(chord: string, pattern: Pattern, index: number, gain: number): Bar {
  const { frets } = chords[chord]
  const bass = frets.findIndex(fret => fret >= 0)
  const hits: Hit[] = []
  const pick = (beat: number, string: number, velocity: number) => {
    hits.push({ beat, string, fret: frets[string], velocity: velocity * gain })
  }
  const sweep = (beat: number, from: number, to: number, velocity: number, span = 0.08) => {
    const steps = Math.abs(to - from)
    for (let i = 0; i <= steps; i++) {
      pick(beat + span * i / steps, from + i * Math.sign(to - from), velocity * (1 - i * 0.05))
    }
  }
  pattern({ bass, pick, sweep }, index)
  return { chord, hits }
}

type Part = [name: string, progression: string, pattern: Pattern, gain?: number]

function arrange(parts: Part[]) {
  const bars: Bar[] = []
  const sections = parts.map(([name, progression, pattern, gain = 1]) => {
    const start = bars.length
    progression.split(' ').forEach((chord, index) => bars.push(playBar(chord, pattern, index, gain)))
    return { name, start }
  })
  return { sections, bars }
}

// Roll toward the treble strings, then rearticulate the high E on the second pulse.
const risingSun: Pattern = ({ bass, pick, sweep }) => {
  pick(0, bass, 0.97)
  sweep(1 / 3, bass + 1, 5, 0.78, 1 / 3)
  pick(1, 5, 0.86)
  pick(4 / 3, 4, 0.7)
  pick(5 / 3, 3, 0.62)
}

const folkStrum: Pattern = ({ bass, pick, sweep }, i) => {
  pick(0, bass, 0.91)
  if (i % 2) sweep(0.5, 5, 3, 0.45)
  sweep(1, bass, 5, 0.78)
  sweep(1.5, 5, 3, 0.52)
}

const ballad: Pattern = ({ bass, sweep, pick }, i) => {
  sweep(0, bass, 4, 0.76, 0.12)
  pick(0.5, 3, 0.54)
  pick(1, i % 2 ? 4 : 5, 0.82)
  pick(1.5, 3, 0.57)
}

const soul: Pattern = ({ bass, pick, sweep }, i) => {
  pick(0, bass, 0.94)
  pick(0.75, bass, 0.66)
  sweep(1, 3, 5, 0.73)
  pick(1.5, bass, 0.86)
  pick(2.5, bass, 0.75)
  sweep(3, 3, 5, 0.69)
  if (i % 2) sweep(3.5, 5, 3, 0.46)
}

const waltz: Pattern = ({ bass, pick, sweep }) => {
  pick(0, bass, 0.94)
  sweep(1, 3, 5, 0.67, 0.12)
  sweep(2, 3, 5, 0.55, 0.1)
}

const fingerstyle: Pattern = ({ bass, pick }) => {
  pick(0, bass, 0.92)
  pick(0.5, 3, 0.61)
  pick(1, 4, 0.72)
  pick(1.5, 5, 0.8)
  pick(2, 4, 0.69)
  pick(2.5, 3, 0.58)
}

const resolve: Pattern = ({ bass, sweep }) => sweep(0, bass, 5, 0.87, 0.3)

const sunIntro = 'Am C D F Am E Am E'
const sunVerse = 'Am C D F Am C E E Am C D F Am E Am C D F Am E Am E'
const heaven = 'G D Am Am G D C C'
const stand = 'G G Em Em C D G G'
const grace = 'G G7 C G G Em D D7 G G7 C G Em D7 G G'
const letItBe = 'C G Am F C G F C'
const letItBeChorus = 'Am G F C C G F C'
const fair = 'Am Am G Am Am C D Am C C Am C Am G Am Am'

// Practice arrangements in open positions. A two-beat bar keeps each chord
// change in the slower ballads independently selectable and loopable.
export const songs: Song[] = [
  {
    id: 'rising-sun', title: 'House of the Rising Sun', artist: 'The Animals',
    difficulty: 'Intermediate', key: 'Am', bpm: 78, meter: '6/8', beats: 2,
    ...arrange([
      ['Intro', sunIntro, risingSun, 0.9],
      ['Verse 1', sunVerse, risingSun, 0.84],
      ['Verse 2', sunVerse, risingSun, 0.93],
      ['Verse 3', sunVerse, risingSun],
      ['Instrumental', sunVerse, risingSun, 0.92],
      ['Verse 4', sunVerse, risingSun, 0.84],
      ['Verse 5', sunVerse, risingSun, 0.94],
      ['Verse 6', sunVerse, risingSun],
      ['Outro', sunIntro, risingSun, 0.77],
      ['Ending', 'Am', resolve],
    ]),
  },
  {
    id: 'heavens-door', title: 'Knockin’ on Heaven’s Door', artist: 'Bob Dylan',
    difficulty: 'Beginner', key: 'G', bpm: 70, meter: '2/4', beats: 2,
    ...arrange([
      ['Intro', heaven, ballad, 0.9],
      ['Verse 1', heaven + ' ' + heaven, folkStrum, 0.87],
      ['Chorus 1', heaven + ' ' + heaven, folkStrum],
      ['Verse 2', heaven + ' ' + heaven, folkStrum, 0.91],
      ['Chorus 2', heaven + ' ' + heaven, folkStrum],
      ['Outro', heaven, ballad, 0.78],
      ['Ending', 'G', resolve],
    ]),
  },
  {
    id: 'stand-by-me', title: 'Stand by Me', artist: 'Ben E. King',
    difficulty: 'Beginner', key: 'G', bpm: 118, meter: '4/4', beats: 4,
    ...arrange([
      ['Intro', stand, soul, 0.8],
      ['Verse 1', stand + ' ' + stand, soul, 0.91],
      ['Chorus 1', stand, soul],
      ['Verse 2', stand + ' ' + stand, soul, 0.91],
      ['Chorus 2', stand, soul],
      ['Instrumental', stand + ' ' + stand, soul, 0.84],
      ['Chorus 3', stand, soul],
      ['Outro', stand, soul, 0.77],
      ['Ending', 'G', resolve],
    ]),
  },
  {
    id: 'amazing-grace', title: 'Amazing Grace', artist: 'Traditional',
    difficulty: 'Beginner', key: 'G', bpm: 84, meter: '3/4', beats: 3,
    ...arrange([
      ['Intro', 'G C G D7', waltz, 0.84],
      ['Verse 1', grace, waltz, 0.9],
      ['Verse 2', grace, waltz],
      ['Instrumental', grace, fingerstyle, 0.87],
      ['Verse 3', grace, waltz],
      ['Outro', 'C G D7 G', waltz, 0.77],
      ['Ending', 'G', resolve],
    ]),
  },
  {
    id: 'let-it-be', title: 'Let It Be', artist: 'The Beatles',
    difficulty: 'Intermediate', key: 'C', bpm: 72, meter: '2/4', beats: 2,
    ...arrange([
      ['Intro', letItBe, ballad, 0.91],
      ['Verse 1', letItBe + ' ' + letItBe, ballad],
      ['Chorus 1', letItBeChorus, folkStrum],
      ['Verse 2', letItBe + ' ' + letItBe, ballad],
      ['Chorus 2', letItBeChorus + ' ' + letItBeChorus, folkStrum],
      ['Instrumental', letItBe + ' ' + letItBe, folkStrum, 0.88],
      ['Verse 3', letItBe + ' ' + letItBe, ballad],
      ['Chorus 3', letItBeChorus + ' ' + letItBeChorus, folkStrum],
      ['Outro', letItBe, ballad, 0.76],
      ['Ending', 'C', resolve],
    ]),
  },
  {
    id: 'scarborough-fair', title: 'Scarborough Fair', artist: 'Traditional',
    difficulty: 'Intermediate', key: 'Am', bpm: 96, meter: '3/4', beats: 3,
    ...arrange([
      ['Intro', 'Am Am G Am', fingerstyle, 0.85],
      ['Verse 1', fair, fingerstyle, 0.92],
      ['Verse 2', fair, fingerstyle],
      ['Interlude', 'C G D Am', waltz, 0.8],
      ['Verse 3', fair, fingerstyle, 0.91],
      ['Verse 4', fair, fingerstyle],
      ['Outro', 'Am Am G Am', fingerstyle, 0.74],
      ['Ending', 'Am', resolve],
    ]),
  },
]
