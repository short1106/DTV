import type { ReactNode } from 'react';

export function Seite({ titel, rechts, children }: { titel: string; rechts?: ReactNode; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto overscroll-contain -mx-1.5 px-1.5 pb-6">
      <header className="mb-6 flex min-h-[2.75rem] items-center justify-between gap-4">
        <h1 className="rein text-4xl font-extrabold md:text-5xl">{titel}</h1>
        {rechts}
      </header>
      {children}
    </div>
  );
}
