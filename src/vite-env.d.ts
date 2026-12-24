interface ImportMetaEnv {
  /** Nur für Tests: Adresse eines Supabase-Nachbaus statt des echten Dulidan-Kontos */
  readonly VITE_DULIDAN_URL?: string;
}

/** Version aus package.json, beim Bauen eingesetzt */
declare const __APP_VERSION__: string;
