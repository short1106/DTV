const PFADE = {
  start: 'M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10',
  sender: 'M4 6h16v11H4zM8.5 20.5h7',
  radio: 'M6 11h14v8.5H4V11l11-5.5M8 15.5h.01M12 15.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  programm: 'M4 6h7M14.5 6H20M4 12h3.5M11 12h9M4 18h10M17.5 18H20',
  bibliothek: 'M4 7.5 7 4h13v12.5M4 7.5V20h13M4 7.5h13v12.5M9.5 11v6l5-3z',
  suche: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 21 21',
  quellen: 'M4 6h16M4 12h16M4 18h9M18 15v6M15 18h6',
  konto: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-4 3.700-6 7.500-6s6.700 2 7.500 6',
  einstellungen: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500v5M9 14.500v5',
  zurueck: 'M15 5l-7 7 7 7',
  play: 'M7 4.500v15l12-7.500z',
  pause: 'M8 5v14M16 5v14',
  ton: 'M4 9.500v5h3.500L13 19V5L7.500 9.500zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  stumm: 'M4 9.500v5h3.500L13 19V5L7.500 9.500zM16.500 9.500l5 5M21.500 9.500l-5 5',
  vollbild: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  fenster: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  stern: 'M12 3.500l2.600 5.500 6 .800-4.400 4.200 1.100 6L12 17.100 6.700 20l1.100-6L3.400 9.800l6-.800z',
  uebersetzer: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M3 12h18M12 3c2.500 2.700 2.500 15.300 0 18M12 3c-2.500 2.700-2.500 15.300 0 18',
} as const;

export type SymbolName = keyof typeof PFADE;

export function Symbol({ name, gefuellt = false, className = 'h-6 w-6' }: { name: SymbolName; gefuellt?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill={gefuellt ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PFADE[name]} />
    </svg>
  );
}
