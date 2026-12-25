/** The sections a new project starts with. After the first run, they're in the database. */
export const sampleSections = [
  { id: 'start-here', kind: 'help', title: 'Start here', summary: 'What you have, how it works, and whether it fits.' },
  { id: 'installation', kind: 'help', title: 'Installation', summary: 'Mount it, connect it, and flush it. About 40 minutes.' },
  { id: 'app', kind: 'help', title: 'The app', summary: 'Set up, pair, share, and choose your messages.' },
  { id: 'filters', kind: 'help', title: 'Filters and care', summary: 'What to change, when, and how to keep it clean.' },
  { id: 'troubleshooting', kind: 'help', title: 'Troubleshooting', summary: 'Lights, leaks, slow water, and lost connections.' },
  { id: 'orders', kind: 'help', title: 'Orders and warranty', summary: 'Parts, shipping, returns, and repairs.' },
  { id: 'developers', kind: 'developer', title: 'Developer guide', summary: 'The local API: read the filter and water use from your own network.' }
] as const;

/** Words customers use for the same thing. Each group is a row in the studio. */
export const sampleSynonyms: string[][] = [
  ['tap', 'faucet', 'spigot'],
  ['filter', 'cartridge'],
  ['cabinet', 'cupboard'],
  ['light', 'ring', 'led', 'lamp'],
  ['blinking', 'flashing', 'pulsing'],
  ['amber', 'orange', 'yellow'],
  ['refund', 'money back'],
  ['return', 'send back'],
  ['wifi', 'internet', 'network'],
  ['hose', 'pipe', 'tube'],
  ['valve', 'shutoff', 'stopcock'],
  ['slow', 'low pressure', 'weak', 'trickle'],
  ['leak', 'drip', 'puddle'],
  ['install', 'fit', 'mount', 'attach'],
  ['uninstall', 'remove', 'take out'],
  ['battery', 'cell'],
  ['notifications', 'messages', 'alerts'],
  ['delivery', 'shipping'],
  ['cloudy', 'milky', 'white water'],
  ['guarantee', 'warranty'],
  ['household', 'family']
];
