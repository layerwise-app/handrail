/** Photos that ship with the sample, in public/photos. Credits are in the README. */
export type Photo = {
  width: number;
  height: number;
  /** Widths saved as public/photos/name-width.webp. */
  sizes: number[];
  alt: string;
};

export const photos: Record<string, Photo | undefined> = {
  'tap-single': {
    width: 1440,
    height: 1080,
    sizes: [480, 960, 1440],
    alt: 'Brushed steel kitchen tap with 1 fixed spout and a small lever'
  },
  'tap-pull-down': {
    width: 1440,
    height: 1080,
    sizes: [480, 960, 1440],
    alt: 'Kitchen tap with a spring neck and a sprayer that pulls down'
  },
  'tap-two-handle': {
    width: 1440,
    height: 1080,
    sizes: [480, 960, 1440],
    alt: 'Tap with a separate handle on each side of the spout'
  },
  'tap-wall': {
    width: 1440,
    height: 1080,
    sizes: [480, 960, 1440],
    alt: 'Brass tap mounted on a tiled wall above a basin'
  },
  'fill-glass': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'A person fills a glass at the kitchen tap with 1 hand on the lever'
  },
  'running-water': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'Clear water running from the end of a steel spout'
  },
  'shutoff-valve': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'Brass shutoff valve with its short red handle in line with the pipe'
  },
  'phone-kitchen': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'A person in a kitchen looks at the phone in their hands'
  },
  'aerators': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: '2 tap aerators side by side, 1 with a metal mesh and 1 with a plastic grid'
  },
  'glass-clear': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'Hand holding a glass of clear water against a white background'
  },
  'coin-cell': {
    width: 960,
    height: 640,
    sizes: [480, 960],
    alt: 'A round coin battery lying flat, printed side up'
  },
  'tape-measure': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'Tape measure pulled out over a wooden surface'
  },
  'drip': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'A single stream of water leaving the aerator of a tap'
  },
  'fill-bottle': {
    width: 1440,
    height: 960,
    sizes: [480, 960, 1440],
    alt: 'Hand holding a glass bottle under a kitchen tap by a window'
  }
};
