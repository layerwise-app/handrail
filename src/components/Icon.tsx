/** The few icons that do a job, drawn with the same pen as the drawings. */
const icons = {
  search: 'M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM15.4 15.4L21 21',
  link: 'M10 14a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7L12.4 6M14 10a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7l1.2-1.3',
  menu: 'M4 7h16M4 12h16M4 17h10',
  close: 'M5 5l14 14M19 5L5 19',
  zoom: 'M4 10V4h6M20 14v6h-6M4 4l7 7M20 20l-7-7',
  warning: 'M12 3.5L22 20.5H2L12 3.5zM12 10v5M12 17.6v.4',
  sun: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z',
  drag: 'M8 5v.01M8 12v.01M8 19v.01M16 5v.01M16 12v.01M16 19v.01',
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  check: 'M4.5 12.5l5 5 10-11',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6'
} as const;

export type IconName = keyof typeof icons;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox='0 0 24 24'
      width='20'
      height='20'
      fill='none'
      stroke='currentColor'
      strokeWidth={name === 'drag' ? 3 : 1.75}
      strokeLinecap='round'
      strokeLinejoin='round'
      aria-hidden='true'
    >
      <path d={icons[name]} />
    </svg>
  );
}

/** The mark in the header: a handrail going down 3 steps. */
export function Mark() {
  return (
    <svg viewBox='0 0 32 32' aria-hidden='true'>
      <path d='M1 19h9v4h9v4h12v4H1z' fill='currentColor' />
      <path
        d='M5.5 19V6H9l18.5 11v10'
        fill='none'
        stroke='var(--signal)'
        strokeWidth='3.4'
        strokeLinejoin='round'
      />
    </svg>
  );
}
