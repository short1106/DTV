import type { ReactNode } from 'react';

export function Seite({ titel, rechts, children }: { titel: string; rechts?: ReactNode; children: ReactNode }) {
  return (
    <div className="h-full overflow-y-auto overscroll-contain px-1 pb-6">
      <header className="mb-6 flex min-h-[2.75rem] items-center justify-between gap-4">
        <h1 className="text-3xl font-extrabold tracking-tight">{titel}</h1>
        {rechts}
      </header>
      {children}
    </div>
  );
}
