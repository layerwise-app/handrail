import { createContext, useContext, useState } from 'react';
import { photos } from '~/content/photos';
import { uploadPicture } from '~/studio/picture';
import type { MediaInfo } from '~/server/public';
import { AssetContext, Picture } from '../reader/Figure';
import { Dialog, messageOf, useOp, useStudio } from './context';

/** Tells the editor about an upload, so it can show it right away. */
export const MediaContext = createContext<(id: string, info: MediaInfo) => void>(() => {});

export function PicturePicker({
  onPick,
  onClose
}: {
  onPick: (picture: { src: string; alt: string }) => void;
  onClose: () => void;
}) {
  const { isDemo } = useStudio();
  const { drawings, media } = useContext(AssetContext);
  const addMedia = useContext(MediaContext);
  const uploads = useOp('listMedia');
  const [error, setError] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isOver, setIsOver] = useState(false);

  const send = async (file?: File) => {
    if (!file) return;
    if (isDemo) return setError('This is the demo, so pictures can’t be added. Choose a drawing or photo below.');
    setError('');
    setIsSending(true);
    try {
      const { id, ...info } = await uploadPicture(file);
      addMedia(id, info);
      onPick({ src: `media:${id}`, alt: '' });
    } catch (failure) {
      setError(messageOf(failure));
      setIsSending(false);
    }
  };

  const Choice = ({ src, alt, label }: { src: string; alt: string; label: string }) => (
    <button type='button' className='st-pick' onClick={() => onPick({ src, alt })}>
      <Picture figure={{ type: 'figure', id: '', src, alt: '', callouts: [] }} sizes='12rem' />
      <span>{label}</span>
    </button>
  );

  return (
    <Dialog title='Choose a picture' onClose={onClose} isWide>
      <label
        className='st-drop'
        data-over={isOver || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setIsOver(true);
        }}
        onDragLeave={() => setIsOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsOver(false);
          void send(event.dataTransfer.files[0]);
        }}
      >
        <input
          type='file'
          accept='image/jpeg,image/png,image/webp,image/svg+xml'
          className='sr-only'
          disabled={isSending}
          onChange={(event) => void send(event.target.files?.[0])}
        />
        <strong>{isSending ? 'Resizing and saving…' : 'Upload a picture'}</strong>
        <span>JPEG, PNG, WebP, or SVG, up to 10 MB. Drop it here or click.</span>
      </label>
      {error ? (
        <p className='error' role='alert'>
          {error}
        </p>
      ) : null}
      {uploads.data?.length ? (
        <section>
          <h3>Uploaded</h3>
          <AssetContext
            value={{
              drawings,
              media: {
                ...media,
                ...Object.fromEntries(uploads.data.map(({ id, ...info }) => [id, info]))
              }
            }}
          >
            <div className='st-picks'>
              {uploads.data.map(({ id, name, ...info }) => (
                <div key={id} onClickCapture={() => addMedia(id, info)}>
                  <Choice src={`media:${id}`} alt='' label={name} />
                </div>
              ))}
            </div>
          </AssetContext>
        </section>
      ) : null}
      <section>
        <h3>Drawings</h3>
        <div className='st-picks'>
          {Object.entries(drawings).map(([name, drawing]) => (
            <Choice key={name} src={`drawing:${name}`} alt={drawing.title} label={drawing.title} />
          ))}
        </div>
      </section>
      <section>
        <h3>Photos</h3>
        <div className='st-picks'>
          {Object.entries(photos).map(([name, photo]) =>
            photo ? <Choice key={name} src={`photo:${name}`} alt={photo.alt} label={photo.alt} /> : null
          )}
        </div>
      </section>
    </Dialog>
  );
}
