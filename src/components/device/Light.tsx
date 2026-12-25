import {
  lampColors,
  type LightColor,
  type LightRhythm
} from '~/content/lights';

const lampStyle = (color: LightColor | 'off') =>
  ({ '--lamp': color === 'off' ? 'transparent' : lampColors[color] }) as React.CSSProperties;

const blinkClass = (rhythm: LightRhythm) =>
  rhythm === 'steady' ? undefined : `blink-${rhythm}`;

/** A small round lamp that blinks like the real one. */
export function Lamp({ color, rhythm }: { color: LightColor | 'off'; rhythm: LightRhythm }) {
  return (
    <span className='lamp' style={lampStyle(color)} aria-hidden='true'>
      <i className={blinkClass(rhythm)} />
    </span>
  );
}

/** 4 seconds of the light as a strip: filled while it's on. It reads without color or motion. */
export function Trace({ color, rhythm }: { color: LightColor | 'off'; rhythm: LightRhythm }) {
  const bars: [number, number][] =
    color === 'off'
      ? []
      : rhythm === 'steady'
        ? [[0, 120]]
        : rhythm === 'slow'
          ? [
              [0, 30],
              [60, 30]
            ]
          : Array.from({ length: 8 }, (_, i) => [i * 15, 7.5]);
  return (
    <svg className='trace' style={lampStyle(color)} viewBox='-0.5 -0.5 121 12' aria-hidden='true'>
      <line x1='0' x2='120' y1='11' y2='11' />
      {bars.map(([x, width]) => (
        <rect key={x} x={x} y='1' width={width} height='10' />
      ))}
    </svg>
  );
}

/** The Tap Sensor on its tap, with the ring lit. */
export function Sensor({ color, rhythm }: { color: LightColor | 'off'; rhythm: LightRhythm }) {
  return (
    <svg
      viewBox='0 0 420 260'
      className='drawing'
      role='img'
      aria-label='The Tap Sensor on the neck of a tap'
      style={lampStyle(color)}
    >
      <path className='f' d='M176 262V-10H244V262Z' />
      <path className='h' d='M226 0V260M233 0V260M239 0V260' />
      <path className='f' d='M128 92h-16q-11 0-11 11v50q0 11 11 11h16zM292 92h16q11 0 11 11v50q0 11-11 11h-16z' />
      <path className='d' d='M113 108v40M307 108v40' />
      <rect className='f' x='124' y='34' width='172' height='190' rx='42' />
      <path className='h' d='M262 54V204M271 58V200M279 64V194M286 74V184' />
      <circle className='f' cx='210' cy='112' r='54' />
      <circle
        cx='210'
        cy='112'
        r='45'
        fill='none'
        stroke='var(--lamp)'
        strokeWidth='16'
        className={blinkClass(rhythm)}
      />
      <circle className='l' cx='210' cy='112' r='54' />
      <circle className='f' cx='210' cy='112' r='36' />
      <rect className='s' x='182' y='184' width='56' height='20' rx='10' />
      <path className='d' d='M40 236h44M336 236h44' />
    </svg>
  );
}
