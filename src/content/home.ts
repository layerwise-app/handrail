/*
 * The drawing on the home page. Each part leads to an article. A part whose
 * article isn't published is left out.
 */
export const homeDrawing = {
  drawing: 'under-sink',
  alt: 'Cutaway drawing of a sink cabinet with the tap, the sensor, the valve, 2 hoses, the filter unit, and the leak probe',
  parts: [
    { part: 'tap', label: 'Tap', does: 'Which one do I have?', path: '/help/which-tap-do-i-have' },
    { part: 'sensor', label: 'Tap Sensor', does: 'Fit it, or pair it', path: '/help/fit-the-tap-sensor' },
    { part: 'inlet', label: 'Hoses', does: 'Connect them', path: '/help/connect-the-hoses' },
    { part: 'unit', label: 'Filter unit', does: 'Change the cartridge', path: '/help/replace-the-main-cartridge' },
    { part: 'valve', label: 'Water valve', does: 'Water is slow', path: '/help/slow-water-flow' },
    { part: 'probe', label: 'Leak probe', does: 'Something is wet', path: '/help/leaks-and-drips' }
  ]
};
