import { type ReactNode, useEffect, useId, useRef } from 'react';
import { useZurueck } from '../lib/navigation';

/** Natives <dialog>: Fokusfalle und Inert-Hintergrund bringt der Browser mit. */
export function Dialog({ titel, schliessen, children }: { titel: string; schliessen: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titelId = useId();
  useZurueck(schliessen);
  useEffect(() => {
    const dialog = ref.current;
    const vorher = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (vorher instanceof HTMLElement && vorher.isConnected) vorher.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titelId}
      onCancel={(e) => {
        e.preventDefault();
        schliessen();
      }}
      onClick={(e) => {
        if (e.target === ref.current) schliessen();
      }}
      className="rein m-auto w-[min(30rem,90vw)] rounded-3xl bg-flaeche p-0 text-text"
    >
      <div className="p-6">
        <h2 id={titelId} className="mb-4 text-2xl font-extrabold">
          {titel}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
