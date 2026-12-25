/**
 * Every light the Tap Sensor shows. The light finder, the table in "What the
 * light is telling you", search, and the tests all read this list.
 */
export const lightColors = ['blue', 'white', 'amber', 'red'] as const;
export const lightRhythms = ['steady', 'slow', 'fast'] as const;

export type LightColor = (typeof lightColors)[number];
export type LightRhythm = (typeof lightRhythms)[number];

export type LightPattern = {
  id: string;
  color: LightColor | 'off';
  rhythm: LightRhythm;
  /** What the light is saying, in a few words. */
  meaning: string;
  /** What to do about it, in 1 or 2 sentences. */
  action: string;
  /** The article that fixes it, and the line to open it at. */
  article: string;
  anchor?: string;
  linkLabel: string;
};

export const colorNames: Record<LightColor | 'off', string> = {
  blue: 'Blue',
  white: 'White',
  amber: 'Amber',
  red: 'Red',
  off: 'No light'
};

export const rhythmNames: Record<LightRhythm, string> = {
  steady: 'Steady',
  slow: 'Slow blink',
  fast: 'Fast blink'
};

export const rhythmHints: Record<LightRhythm, string> = {
  steady: 'Stays on',
  slow: 'Once every 2 seconds',
  fast: '2 times a second'
};

/** Lamp colors. They match the real light, so they stay the same in both themes. */
export const lampColors: Record<LightColor, string> = {
  blue: '#2f7de1',
  white: '#ffffff',
  amber: '#f0a020',
  red: '#d8362a'
};

export const lightPatterns: LightPattern[] = [
  {
    id: 'blue-steady',
    color: 'blue',
    rhythm: 'steady',
    meaning: 'Filtered water is running',
    action: 'Nothing to do. The light goes off 3 seconds after you close the tap.',
    article: 'how-tidewell-works',
    linkLabel: 'See how Tidewell works'
  },
  {
    id: 'blue-slow',
    color: 'blue',
    rhythm: 'slow',
    meaning: 'Ready to pair',
    action: 'Open the app within 3 minutes and follow the steps on screen.',
    article: 'pair-the-tap-sensor',
    linkLabel: 'Pair the Tap Sensor'
  },
  {
    id: 'blue-fast',
    color: 'blue',
    rhythm: 'fast',
    meaning: 'Updating its software',
    action: 'Wait up to 10 minutes. Leave the filter unit plugged in.',
    article: 'update-the-software',
    linkLabel: 'What happens in an update'
  },
  {
    id: 'white-steady',
    color: 'white',
    rhythm: 'steady',
    meaning: 'Starting up',
    action: 'Wait 20 seconds. The light goes off when Tidewell is ready.',
    article: 'set-up-the-app',
    linkLabel: 'Set up the app'
  },
  {
    id: 'white-slow',
    color: 'white',
    rhythm: 'slow',
    meaning: 'Flushing a new filter',
    action: 'Let the cold water run for 5 minutes, until the light goes off.',
    article: 'flush-a-new-filter',
    linkLabel: 'Flush a new filter'
  },
  {
    id: 'white-fast',
    color: 'white',
    rhythm: 'fast',
    meaning: 'Resetting to factory settings',
    action: 'Wait 40 seconds, then pair the sensor again.',
    article: 'factory-reset',
    linkLabel: 'What a factory reset does'
  },
  {
    id: 'amber-steady',
    color: 'amber',
    rhythm: 'steady',
    meaning: 'Filter below 10%',
    action: 'Order main cartridge TW-C1. You have about 80 gallons left.',
    article: 'when-to-change-your-filter',
    linkLabel: 'When to change your filter'
  },
  {
    id: 'amber-slow',
    color: 'amber',
    rhythm: 'slow',
    meaning: 'Filter used up',
    action: 'Replace main cartridge TW-C1 now. It takes about 10 minutes.',
    article: 'replace-the-main-cartridge',
    linkLabel: 'Replace the main cartridge'
  },
  {
    id: 'amber-fast',
    color: 'amber',
    rhythm: 'fast',
    meaning: 'Sensor battery low',
    action: 'Change the CR2032 battery within 14 days.',
    article: 'replace-the-sensor-battery',
    linkLabel: 'Replace the sensor battery'
  },
  {
    id: 'red-steady',
    color: 'red',
    rhythm: 'steady',
    meaning: 'Sensor can’t reach the filter unit',
    action: 'Check that the filter unit is plugged in and within 30 feet.',
    article: 'sensor-not-connecting',
    linkLabel: 'Reconnect the sensor'
  },
  {
    id: 'red-slow',
    color: 'red',
    rhythm: 'slow',
    meaning: 'No Wi-Fi',
    action: 'Your water is still filtered. Reconnect the filter unit to Wi-Fi.',
    article: 'wifi-keeps-dropping',
    linkLabel: 'Fix the Wi-Fi connection'
  },
  {
    id: 'red-fast',
    color: 'red',
    rhythm: 'fast',
    meaning: 'Leak found, water shut off',
    action: 'Close the cold water valve under the sink, then look for the leak.',
    article: 'leaks-and-drips',
    linkLabel: 'Stop a leak'
  },
  {
    id: 'off',
    color: 'off',
    rhythm: 'steady',
    meaning: 'Resting, or the battery is flat',
    action:
      'No light is normal while the tap is closed. If water is running and the light stays off, change the CR2032 battery.',
    article: 'replace-the-sensor-battery',
    linkLabel: 'Replace the sensor battery'
  }
];

export const findPattern = (color: LightColor | 'off', rhythm: LightRhythm) =>
  lightPatterns.find(
    (pattern) =>
      pattern.color === color && (color === 'off' || pattern.rhythm === rhythm)
  )!;

export const patternLabel = (pattern: LightPattern) =>
  pattern.color === 'off'
    ? 'No light'
    : `${colorNames[pattern.color]}, ${rhythmNames[pattern.rhythm].toLowerCase()}`;
