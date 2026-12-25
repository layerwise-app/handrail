import { useState } from 'react';
import { checks, describeWhen, findOutcome } from '~/content/checks';
import { photos } from '~/content/photos';
import { SmartLink } from './Inline';

export function CheckView({ id, name }: { id: string; name: string }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const check = checks[name];
  if (!check) return null;
  const outcome = findOutcome(check, answers);
  const isStarted = Object.keys(answers).length > 0;
  return (
    <section className='check' id={id} aria-label={check.title}>
      <h3>{check.title}</h3>
      <p>{check.intro}</p>
      {check.questions.map((question) => {
        const hasPhotos = question.options.some((option) => option.photo);
        return (
          <fieldset key={question.id}>
            <legend className='label'>{question.label}</legend>
            <div className={hasPhotos ? 'photo-choices' : 'choices'}>
              {question.options.map((option) => {
                const photo = option.photo ? photos[option.photo] : undefined;
                return (
                  <label key={option.id} className='choice'>
                    <input
                      type='radio'
                      name={`${id}-${question.id}`}
                      value={option.id}
                      checked={answers[question.id] === option.id}
                      onChange={() =>
                        setAnswers((current) => ({
                          ...current,
                          [question.id]: option.id
                        }))
                      }
                    />
                    {photo ? (
                      <img
                        src={`/photos/${option.photo}-480.webp`}
                        srcSet={photo.sizes
                          .map((size) => `/photos/${option.photo}-${size}.webp ${size}w`)
                          .join(', ')}
                        sizes='(max-width: 56rem) 45vw, 19rem'
                        width={photo.width}
                        height={photo.height}
                        alt={photo.alt}
                        loading='lazy'
                      />
                    ) : null}
                    <span>
                      {option.label}
                      {option.hint ? <small>{option.hint}</small> : null}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
      <div className='check-answer js-only' aria-live='polite'>
        {outcome ? (
          <>
            <p className='font-display text-xl font-semibold'>{outcome.title}</p>
            <p>{outcome.text}</p>
            {outcome.link ? (
              <p>
                <SmartLink href={outcome.link.href}>{outcome.link.label}</SmartLink>
              </p>
            ) : null}
          </>
        ) : (
          <p className='text-muted-foreground'>
            {isStarted ? 'Answer the rest to see the result.' : 'Your answer shows here.'}
          </p>
        )}
      </div>
      <noscript>
        <ul>
          {check.outcomes.map((item) => (
            <li key={item.title + item.text}>
              {describeWhen(check, item)}: <strong>{item.title}.</strong> {item.text}
            </li>
          ))}
        </ul>
      </noscript>
    </section>
  );
}
