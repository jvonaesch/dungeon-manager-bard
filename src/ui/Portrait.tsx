import { useEffect, useRef, useState } from 'react';
import { AppIcon } from './icons';
import { Cover } from './Library';
import type { LibraryItem } from '../providers/spotifyLibrary';

/**
 * The cover as the host's portrait button: a click enlarges it in the host's portrait lightbox styling.
 * (The host's own button isn't part of the extension API, so this reuses its `.portrait` classes.)
 */
export function CoverPortrait({ item }: { item: LibraryItem }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) d.showModal?.();
    if (!open && d.open) d.close?.();
  }, [open]);
  const alt = `Cover of ${item.title}`;
  return (
    <>
      <button
        type="button"
        className="portrait portrait--button bard-collection__portrait"
        title="Enlarge cover"
        aria-label={`Enlarge cover of ${item.title}`}
        onClick={() => item.image && setOpen(true)}
      >
        <Cover item={item} />
      </button>
      {item.image && (
        <dialog
          ref={dialog}
          className="dialog portrait-lightbox"
          aria-label={alt}
          onClose={() => setOpen(false)}
          onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        >
          {open && (
            <>
              <img src={item.image} alt={alt} className="portrait-lightbox__image" />
              <button
                type="button"
                className="icon-button portrait-lightbox__close"
                title="Close"
                aria-label="Close cover"
                onClick={() => setOpen(false)}
              >
                <AppIcon name="close" />
              </button>
            </>
          )}
        </dialog>
      )}
    </>
  );
}
