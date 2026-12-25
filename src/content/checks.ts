/**
 * Short interactive checks. An article shows one with `:::check name`.
 * Without JavaScript, and in the .md version, every outcome is listed instead.
 */
export type CheckOption = {
  id: string;
  label: string;
  hint?: string;
  /** A photo from src/content/photos.ts that shows the choice. */
  photo?: string;
};

export type CheckOutcome = {
  /** Answers that lead here. Questions left out can have any answer. */
  when: Record<string, string>;
  title: string;
  text: string;
  link?: { href: string; label: string };
};

export type Check = {
  title: string;
  intro: string;
  questions: { id: string; label: string; options: CheckOption[] }[];
  /** The first match wins. */
  outcomes: CheckOutcome[];
};

export const checks: Record<string, Check | undefined> = {
  'which-tap': {
    title: 'Which tap do I have?',
    intro: 'Pick the photo closest to yours to see where the Tap Sensor goes.',
    questions: [
      {
        id: 'tap',
        label: 'My tap looks like this',
        options: [
          {
            id: 'single',
            label: '1 handle, fixed spout',
            hint: 'The spout may swing, but it doesn’t pull out.',
            photo: 'tap-single'
          },
          {
            id: 'pull',
            label: 'Pull-down sprayer',
            hint: 'The end of the spout comes off on a hose.',
            photo: 'tap-pull-down'
          },
          {
            id: 'two',
            label: '2 handles',
            hint: 'Hot on the left, cold on the right.',
            photo: 'tap-two-handle'
          },
          {
            id: 'wall',
            label: 'Mounted on the wall',
            hint: 'The pipes come out of the wall, not the counter.',
            photo: 'tap-wall'
          }
        ]
      }
    ],
    outcomes: [
      {
        when: { tap: 'single' },
        title: 'Clip the sensor to the neck, 2 inches above the base',
        text: 'Any neck between 0.7 and 1.4 inches wide works. Use the thick liner for necks under 1 inch and the thin liner for wider ones.',
        link: {
          href: '/help/fit-the-tap-sensor',
          label: 'Fit the Tap Sensor'
        }
      },
      {
        when: { tap: 'pull' },
        title: 'Clip the sensor to the fixed neck, never the sprayer',
        text: 'The sprayer has to slide freely. Leave 1 inch between the sensor and the joint where the sprayer docks.',
        link: {
          href: '/help/fit-the-tap-sensor',
          label: 'Fit the Tap Sensor'
        }
      },
      {
        when: { tap: 'two' },
        title: 'Clip the sensor to the spout, on the side of the cold handle',
        text: 'Tidewell filters cold water only, so the light answers the cold handle.',
        link: {
          href: '/help/fit-the-tap-sensor',
          label: 'Fit the Tap Sensor'
        }
      },
      {
        when: { tap: 'wall' },
        title: 'Tidewell doesn’t fit this tap',
        text: 'The filter unit connects to the cold water valve under the sink, and a wall tap has none. You can return Tidewell within 60 days.',
        link: { href: '/help/return-something', label: 'Return something' }
      }
    ]
  },
  'will-it-fit': {
    title: 'Will Tidewell fit under my sink?',
    intro: 'Take 3 measurements inside the cabinet, then answer below.',
    questions: [
      {
        id: 'height',
        label: 'Free height on the side or back wall',
        options: [
          { id: 'tall', label: '18 inches or more' },
          { id: 'middle', label: '15 to 18 inches' },
          { id: 'short', label: 'Less than 15 inches' }
        ]
      },
      {
        id: 'width',
        label: 'Free width',
        options: [
          { id: 'ok', label: '7 inches or more' },
          { id: 'narrow', label: 'Less than 7 inches' }
        ]
      },
      {
        id: 'outlet',
        label: 'A power outlet within 6 feet',
        options: [
          { id: 'yes', label: 'Yes' },
          { id: 'no', label: 'No' }
        ]
      }
    ],
    outcomes: [
      {
        when: { width: 'narrow' },
        title: 'It won’t fit upright on this wall',
        text: 'The filter unit is 5.1 inches wide and needs 7 inches to turn the housing. Try the other side wall, or the back wall behind the drain.',
        link: { href: '/help/before-you-install', label: 'Measure again' }
      },
      {
        when: { height: 'short' },
        title: 'There isn’t enough height',
        text: 'The filter unit is 14.2 inches tall and has to hang upright. A cabinet beside the sink also works, as long as both 24-inch hoses reach.',
        link: { href: '/help/connect-the-hoses', label: 'See how far the hoses reach' }
      },
      {
        when: { height: 'middle', outlet: 'yes' },
        title: 'It fits, with less room to change the filter',
        text: 'With under 18 inches, unhook the filter unit from its bracket before you change the main cartridge.',
        link: {
          href: '/help/install-the-filter-unit',
          label: 'Install the filter unit'
        }
      },
      {
        when: { outlet: 'no' },
        title: 'It fits, but it needs power',
        text: 'The adapter cable is 6 feet long. Without power the water is still filtered, but the leak shutoff, the light, and the app don’t work.',
        link: { href: '/help/before-you-install', label: 'Plan for power' }
      },
      {
        when: { height: 'tall', width: 'ok', outlet: 'yes' },
        title: 'It fits',
        text: 'You have room to install Tidewell and to change the filter in place.',
        link: {
          href: '/help/install-the-filter-unit',
          label: 'Install the filter unit'
        }
      }
    ]
  },
  'filter-life': {
    title: 'How long will my main cartridge last?',
    intro:
      'Main cartridge TW-C1 lasts 12 months or 800 gallons, whichever comes first.',
    questions: [
      {
        id: 'people',
        label: 'People at home',
        options: [
          { id: 'few', label: '1 or 2' },
          { id: 'some', label: '3 or 4' },
          { id: 'many', label: '5 or 6' }
        ]
      },
      {
        id: 'use',
        label: 'We use cold water from this tap for',
        options: [
          { id: 'drink', label: 'Drinking' },
          { id: 'cook', label: 'Drinking and cooking' }
        ]
      }
    ],
    outcomes: [
      {
        when: { people: 'few' },
        title: 'The full 12 months',
        text: 'You’ll use fewer than 800 gallons in a year, so time runs out first.'
      },
      {
        when: { people: 'some', use: 'drink' },
        title: 'The full 12 months',
        text: '4 people drink about 2 gallons a day, or 730 gallons a year.'
      },
      {
        when: { people: 'some', use: 'cook' },
        title: 'About 8 months',
        text: '4 people use a little over 3 gallons a day for drinking and cooking.'
      },
      {
        when: { people: 'many', use: 'drink' },
        title: 'About 9 months',
        text: '6 people drink about 3 gallons a day.'
      },
      {
        when: { people: 'many', use: 'cook' },
        title: 'About 5 months',
        text: '6 people use close to 5 gallons a day for drinking and cooking. Keep a spare cartridge at home.'
      }
    ]
  }
};

export function findOutcome(check: Check, answers: Record<string, string>) {
  if (check.questions.some((question) => !answers[question.id])) return null;
  return (
    check.outcomes.find((outcome) =>
      Object.entries(outcome.when).every(([id, value]) => answers[id] === value)
    ) ?? null
  );
}

/** "3 or 4 people…" as a sentence, for places without the interactive version. */
export function describeWhen(check: Check, outcome: CheckOutcome): string {
  return Object.entries(outcome.when)
    .map(([id, value]) => {
      const question = check.questions.find((item) => item.id === id)!;
      const option = question.options.find((item) => item.id === value)!;
      return `${question.label}: ${option.label}`;
    })
    .join('; ');
}
