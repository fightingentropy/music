// Two octaves of the photographed grand. Coordinates are in the original
// 1983 × 793 surface. Measure the keys at their fronts, where the gaps run
// vertically, and give each raised key its own bounds and hit area.
const sourceWidth = 1983
const sourceHeight = 793
const keyTop = 81
const naturals = [65, 191, 318, 447, 581, 715, 849, 979, 1107, 1236, 1367, 1504, 1635, 1772, 1900]
const sharps = [
  [137, 220], [282, 369], [522, 606], [670, 755], [817, 904],
  [1053, 1140], [1205, 1291], [1439, 1525], [1587, 1673], [1738, 1825],
]
const span = naturals[14] - naturals[0]
const endWidth = 130
const total = span * 2 + endWidth
const percent = (portion: number) => portion * 100 + '%'

function material(x: number, width: number, y: number, height: number) {
  // CSS background positions are relative to the space left after sizing.
  return {
    backgroundSize: percent(sourceWidth / width) + ' ' + percent(sourceHeight / height),
    backgroundPosition: percent(x / (sourceWidth - width)) + ' ' + percent(y / (sourceHeight - height)),
  }
}

export const fallboard = {
  ...material(naturals[0], span, 0, keyTop),
  width: percent(span / total),
}

function makeKeyboard() {
  const keys = []
  for (let bank = 0; bank < 2; bank++) {
    const octave = [
      ...naturals.slice(0, -1).map((start, i) => ({ start, end: naturals[i+1], sharp:false })),
      ...sharps.map(([start,end]) => ({start, end, sharp:true})),
    ].sort((a, b) => a.start - b.start)
    for (const {start, end, sharp} of octave) {
      const width = end - start
      keys.push({
        midi: 36 + keys.length,
        sharp,
        bounds: {
          left: percent((bank * span + start - naturals[0]) / total),
          width: percent(width / total),
        },
        surface: material(start, width, keyTop, (sharp ? 491 : 777) - keyTop),
      })
    }
  }

  // C6 is the end key. Mirror the clear half of a C so there's no cut-off C♯.
  keys.push({
    midi: 84, sharp: false,
    bounds: { left: percent(2 * span / total), width: percent(endWidth / total) },
    surface: material(naturals[7], endWidth / 2, keyTop, 777 - keyTop),
  })
  return keys
}

export const pianoLayout = makeKeyboard()
