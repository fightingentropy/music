import type { Song } from './music.ts'

export type PianoKey = { midi: number; hand: 'left' | 'right'; finger: number; name: string }
export type PianoHit = { beat: number; keys: PianoKey[]; duration: number; velocity: number }
export type PianoChord = { keys: PianoKey[]; tip: string }

// Spell each voicing explicitly, so the same key can be D♯ in B and E♭ in Cm.
// The left hand plays a single root. The right hand starts in A3–G4 and ascends.
const octave: Record<string, number> = {
  A: 57, 'B♭': 58, B: 59, C: 60, 'C♯': 61, D: 62, 'D♯': 63, 'E♭': 63,
  E: 64, F: 65, 'F♯': 66, G: 67, 'G♯': 68, 'A♭': 68,
}
const leftFinger = { A: 5, B: 4, C: 4, D: 3, E: 2, F: 2, G: 1 }

function shape(root: keyof typeof leftFinger, notes: string, fingers: string, tip: string): PianoChord {
  const keys: PianoKey[] = [
    { midi: octave[root] - 12, hand: 'left', finger: leftFinger[root], name: root },
  ]
  for (const [i, name] of notes.split(' ').entries()) {
    const midi = octave[name] + (octave[name] <= keys[i].midi ? 12 : 0)
    keys.push({ midi, hand: 'right', finger: Number(fingers[i]), name })
  }
  return { keys, tip }
}

export const pianoChords: Record<string, PianoChord> = {
  A: shape('A', 'A C♯ E', '135', 'Play A with both hands an octave apart. Reach the black C♯ with your right middle finger.'),
  B: shape('B', 'B D♯ F♯', '135', 'Move your right hand slightly forward so the third and fifth fingers can reach both black keys.'),
  C: shape('C', 'C E G', '135', 'Rest your right thumb on middle C. Skip one white key between each pair of notes.'),
  D: shape('D', 'D F♯ A', '135', 'Center your right middle finger on F♯ and let the thumb and little finger settle on D and A.'),
  E: shape('E', 'E G♯ B', '135', 'Find G♯ in the middle of the three black keys. Land your right thumb on E.'),
  F: shape('F', 'F A C', '135', 'Keep the right wrist level as your little finger reaches the C above middle C.'),
  G: shape('G', 'G B D', '135', 'Find the two Gs with your thumbs. Play B and D with right fingers three and five.'),
  Am: shape('A', 'A C E', '135', 'Place your right middle finger on middle C. Hold the low A with your left little finger.'),
  Bm: shape('B', 'B D F♯', '135', 'Move your right hand forward enough for your little finger to rest on F♯.'),
  Cm: shape('C', 'C E♭ G', '135', 'Keep the outer notes of C major in place. Move the middle finger down from E to E♭.'),
  Dm: shape('D', 'D F A', '135', 'Place right fingers one, three and five on D, F and A. Keep all three notes even.'),
  Em: shape('E', 'E G B', '135', 'Start with your left index finger on E. Play E, G and B softly with the right hand.'),
  Fm: shape('F', 'F A♭ C', '135', 'Curve your right middle finger over A♭ and relax the two outer fingers on F and C.'),
  Gm: shape('G', 'G B♭ D', '135', 'Anchor both thumbs on G. Your right middle finger plays B♭ just to the left of B.'),
  A7: shape('A', 'A C♯ E G', '1235', 'Reach C♯ with your right index finger and keep the little finger light on G.'),
  B7: shape('B', 'B D♯ F♯ A', '1235', 'Find D♯ and F♯ with your right index and middle fingers before adding B and A.'),
  C7: shape('C', 'C E G B♭', '1235', 'Bring the right hand forward to reach B♭ with your little finger without twisting the wrist.'),
  D7: shape('D', 'D F♯ A C', '1235', 'Use your right index finger on F♯. Listen for the pull of the high C toward B in G major.'),
  E7: shape('E', 'E G♯ B D', '1235', 'Set your right index finger on G♯ first, then spread the other fingers to E, B and D.'),
  F7: shape('F', 'F A C E♭', '1235', 'Give the right little finger room to play E♭ by sliding your hand toward the black keys.'),
  G7: shape('G', 'F G B D', '1245', 'Keep G in the bass. Put your right thumb on F just below G for a close move from G major.'),
  Am7: shape('A', 'A C E G', '1235', 'Let the right index finger take middle C to free your little finger for the top G.'),
  Em7: shape('E', 'E G B D', '1235', 'Spread right fingers one, two, three and five across alternate white keys from E.'),
  Cmaj7: shape('C', 'C E G B', '1235', 'Reach B with a relaxed little finger and keep the bass C quieter than the upper notes.'),
  Fmaj7: shape('F', 'F A C E', '1235', 'Play the right hand slowly from F up to E. Then sound all four notes together.'),
  Asus2: shape('A', 'A B E', '125', 'Place your right thumb and index finger side by side on A and B. Stretch gently to E.'),
  Asus4: shape('A', 'A D E', '145', 'Keep the right ring and little fingers close on D and E while your thumb plays A.'),
  Dsus2: shape('D', 'D E A', '125', 'Keep D and A steady. Release E and play F♯ with your right middle finger to hear D major.'),
  Dsus4: shape('D', 'D G A', '145', 'Play G with the right ring finger, then try resolving it to F♯ with the middle finger.'),
  Cadd9: shape('C', 'C D E G', '1235', 'Group C, D and E under the first three right fingers. Play G with your little finger.'),
}

// Times are in the song's native pulses. Sustained notes can ring under a
// different finger, but release before the same key is struck again.
export function arrangePiano(song: Song): PianoHit[][] {
  let section = 0
  return song.bars.map(({ chord }, index) => {
    if (song.sections[section + 1]?.start === index) section++
    const { name, start } = song.sections[section]
    const bar = index - start
    const chorus = name.startsWith('Chorus')
    const gain = name === 'Outro' ? 0.82 - bar * 0.025 : name === 'Intro' ? 0.87 : chorus ? 1 : 0.94
    const [bass, ...right] = pianoChords[chord].keys
    const low = right[0], high = right[right.length - 1]
    const middle = right.slice(1, -1)
    const hits: PianoHit[] = []
    function play(beat: number, duration: number, velocity: number, ...keys: PianoKey[]) {
      hits.push({ beat, keys, duration, velocity: velocity * gain })
    }

    if (name === 'Ending') {
      play(0, song.beats - 0.08, 0.68, bass, ...right)
      return hits
    }

    switch (song.id) {
      case 'rising-sun':
        // Six eighth notes over two dotted-quarter pulses. Keep the bass down.
        play(0, 1.92, 0.86, bass)
        play(1 / 3, 0.62, 0.65, low)
        play(2 / 3, 0.59, 0.71, ...middle)
        if (name === 'Instrumental' || name === 'Verse 6') play(1, 0.56, 0.81, low, high)
        else play(1, 0.56, 0.85, high)
        play(4 / 3, 0.46, 0.67, ...middle)
        play(5 / 3, 0.3, 0.56, low)
        break

      case 'heavens-door':
        if (chorus) {
          play(0, 0.9, 0.76, bass, ...right)
          play(1, 0.42, 0.65, ...right)
          if (bar % 2) play(1.5, 0.38, 0.54, high)
        } else {
          play(0, 1.88, 0.82, bass)
          play(0.5, 0.86, 0.65, low, ...middle)
          play(1, 0.86, 0.78, high)
          play(1.5, 0.4, 0.55, ...middle)
        }
        break

      case 'stand-by-me':
        // Short right-hand backbeats with syncopated left-hand answers.
        play(0, 0.88, 0.88, bass)
        play(1, 0.36, 0.73, ...right)
        play(1.5, 0.83, 0.79, bass)
        play(2.5, 0.41, 0.82, bass)
        play(3, 0.36, 0.72, ...right)
        if (chorus || bar % 2) play(3.5, 0.35, 0.56, high)
        break

      case 'amazing-grace':
        play(0, 2.86, 0.79, bass)
        if (name === 'Instrumental') {
          play(0.5, 1.41, 0.61, low)
          play(1, 0.91, 0.69, ...middle)
          play(1.5, 0.91, 0.78, high)
          play(2, 0.89, 0.59, low, ...middle)
        } else {
          play(1, 0.85, 0.69, ...right)
          play(2, 0.73, 0.57, ...right)
        }
        break

      case 'let-it-be':
        // Strong two-handed downbeats, with a light pickup into the next bar.
        play(0, 0.92, 0.78, bass, ...right)
        play(1, 0.43, 0.68, ...right)
        if (chorus || bar % 2 === 0) play(1.5, 0.38, 0.58, ...middle, high)
        break

      case 'scarborough-fair': {
        const descending = bar % 2 === 1 || name === 'Interlude'
        const first = descending ? high : low
        const last = descending ? low : high
        play(0, 2.89, 0.77, bass)
        play(0.5, 1.38, 0.65, first)
        play(1, 0.89, 0.62, ...middle)
        play(1.5, 1.28, 0.8, last)
        play(2, 0.79, 0.64, ...middle)
        play(2.5, 0.38, 0.53, first)
        break
      }

      default:
        play(0, song.beats * 0.94, 0.74, bass, ...right)
    }
    return hits
  })
}
