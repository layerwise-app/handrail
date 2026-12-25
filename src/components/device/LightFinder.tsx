import { useState } from 'react';
import {
  colorNames,
  findPattern,
  lightColors,
  lightRhythms,
  rhythmHints,
  rhythmNames,
  type LightColor,
  type LightRhythm
} from '~/content/lights';
import { SmartLink } from '../reader/Inline';
import { Lamp, Sensor, Trace } from './Light';

/** Set the light to match yours, and the fix is underneath. */
export function LightFinder({ headingLevel = 3 }: { headingLevel?: 2 | 3 }) {
  const [color, setColor] = useState<LightColor | 'off'>('amber');
  const [rhythm, setRhythm] = useState<LightRhythm>('slow');
  const pattern = findPattern(color, rhythm);
  const Heading = `h${headingLevel}` as const;
  const shown = color === 'off' ? 'steady' : rhythm;
  return (
    <div className='finder'>
      <div className='finder-stage'>
        {/* A new key restarts the blink, so every part of it stays in step. */}
        <Sensor key={`${color}-${shown}`} color={color} rhythm={shown} />
      </div>
      <fieldset>
        <legend>Color</legend>
        <div className='choices'>
          {[...lightColors, 'off' as const].map((value) => (
            <label key={value} className='choice'>
              <input
                type='radio'
                name='light-color'
                value={value}
                checked={color === value}
                onChange={() => setColor(value)}
              />
              <Lamp color={value} rhythm='steady' />
              {colorNames[value]}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Blinking</legend>
        <div className='choices'>
          {lightRhythms.map((value) => (
            <label key={value} className='choice' title={rhythmHints[value]}>
              <input
                type='radio'
                name='light-rhythm'
                value={value}
                checked={rhythm === value}
                disabled={color === 'off'}
                onChange={() => setRhythm(value)}
              />
              {rhythmNames[value]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className='finder-answer' aria-live='polite'>
        <div className='flex items-center gap-3 text-[0.9375rem] text-muted-foreground'>
          <Trace color={color} rhythm={shown} />
          {color === 'off' ? 'Stays off' : rhythmHints[rhythm]}
        </div>
        <Heading className='mt-2 text-xl leading-snug'>{pattern.meaning}</Heading>
        <p>{pattern.action}</p>
        <SmartLink href={`/help/${pattern.article}`} className='link font-semibold'>
          {pattern.linkLabel}
        </SmartLink>
      </div>
      <noscript>
        <p className='mt-2'>
          Choosing needs JavaScript.{' '}
          <a className='link' href='/help/light-patterns'>
            Read the table of every light instead
          </a>
          .
        </p>
      </noscript>
    </div>
  );
}
