/**
 * Everything a team changes to make this help center its own: names, colors,
 * fonts, links, limits, and which parts are on. Content lives in the studio.
 */
export const config = {
  /** The product the help is about. Shown in the header, titles, and emails. */
  product: 'Tidewell',
  siteName: 'Tidewell Help',
  description:
    'Answers for the Tidewell water filter, its tap sensor, and the phone app: setup, light patterns, filters, repairs, and orders.',
  /** Your own domain, such as https://help.example.com. Empty uses the address each visitor opened. */
  url: '',

  /** 1 signal color on warm paper. Text pairs keep at least 4.5:1 contrast. */
  colors: {
    light: {
      paper: '#faf6ee',
      raised: '#fffdf8',
      sunk: '#f1ebdf',
      ink: '#1c1a16',
      quiet: '#645e52',
      line: '#d9d1c1',
      signal: '#00736c',
      signalSoft: '#d3ebe5',
      onSignal: '#ffffff'
    },
    dark: {
      paper: '#171613',
      raised: '#201e1a',
      sunk: '#100f0d',
      ink: '#eee8db',
      quiet: '#aaa292',
      line: '#3a362e',
      signal: '#4fcabe',
      signalSoft: '#12403c',
      onSignal: '#06201d'
    }
  },

  /** Families declared in src/styles/fonts.css. The files are in src/assets/fonts. */
  fonts: {
    heading: "'Besley', 'Besley Fallback', Georgia, serif",
    text: "'Atkinson Next', 'Atkinson Fallback', Verdana, sans-serif",
    code: "'Atkinson Mono', ui-monospace, Menlo, monospace"
  },

  links: {
    /** Extra links in the footer, such as your shop. */
    footer: [] as { label: string; href: string }[]
  },

  /** Turn a part off and its pages, links, and feeds are gone. */
  parts: {
    developers: true,
    changelog: true,
    contact: true,
    demo: true
  },

  limits: {
    /** Emails a day, counted in the database. Messages are saved past it. */
    emailsPerDay: 100,
    /** Forms and searches 1 visitor can send in an hour. */
    messagesPerHour: 5,
    feedbackPerHour: 30,
    searchesPerHour: 240,
    inviteDays: 7,
    pictureBytes: 10 * 1024 * 1024
  },

  support: {
    hours: 'Monday to Friday, 8 a.m. to 6 p.m. Central Time',
    reply: '1 business day',
    /** Beside the contact form, for whoever can't wait for an answer. */
    urgent: {
      question: 'Water on the floor?',
      label: 'Stop the leak first',
      href: '/help/leaks-and-drips'
    }
  },

  /** Searches that match are never saved, along with anything like an email address. */
  orderNumber: /\bTW[\s-]?\d{4,}\b/i,

  /** The date format used on every page. */
  locale: 'en-US'
} as const;

/**
 * Addresses only the server reads. They're apart from `config` so they never
 * reach a reader's browser; don't import `team` in a component.
 */
export const team = {
  /**
   * Owners sign in with a code sent to these addresses. Sign-up is closed to
   * everyone else; owners invite writers from the studio.
   */
  ownerEmails: ['owner@example.com'] as string[],

  /** Who gets an email when a reader sends a message. Empty means every owner above. */
  messageEmails: [] as string[]
};

export type Config = typeof config;
export type ThemeColors = Record<keyof Config['colors']['light'], string>;

const colorVars = (colors: ThemeColors) =>
  Object.entries(colors)
    .map(
      ([name, value]) =>
        `--${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}:${value}`
    )
    .join(';');

/** The config's colors and fonts as CSS variables; design-system.css reads them. */
export const themeCss = `:root{${colorVars(config.colors.light)};--font-display:${config.fonts.heading};--font-body:${config.fonts.text};--font-code:${config.fonts.code}}.dark{${colorVars(config.colors.dark)}}`;
