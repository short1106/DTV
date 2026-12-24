import { type FormEvent, useEffect, useState } from 'react';
import { Auswahl, Schalter } from '../komponenten/Auswahl';
import { Testbildroehre } from '../komponenten/Bild';
import { Seite } from '../komponenten/Seite';
import type { Freund } from '../konto/dulidan-konto.js';
import { freundAktion, freundHinzufuegen, gleicheKontoAb, ladeFreunde, meldeAb, meldeAn, useKonto } from '../konto/konto';
import { istNativ } from '../lib/nativ';
import { setzeEinstellungen, useApp } from '../store';

export function Anmeldung() {
  const [neu, setNeu] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [passwort, setPasswort] = useState('');
  const [wiederholt, setWiederholt] = useState('');
  const [merken, setMerken] = useState(false);
  const [laeuft, setLaeuft] = useState(false);
  const [text, setText] = useState<{ fehler: boolean; text: string } | null>(null);

  const absenden = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const problem = !/^\S+@\S+\.\S+$/.test(email.trim())
      ? 'Gib eine gültige E-Mail-Adresse ein.'
      : passwort.length < 8
        ? 'Das Passwort braucht mindestens 8 Zeichen.'
        : neu && passwort !== wiederholt
          ? 'Die beiden Passwörter sind verschieden.'
          : neu && !name.trim()
            ? 'Gib einen Namen ein. Deine Freunde sehen ihn.'
            : null;
    if (problem) return setText({ fehler: true, text: problem });
    setText(null);
    setLaeuft(true);
    const r = await meldeAn({ email, passwort, merken, ...(neu ? { name: name.trim() } : {}) });
    setLaeuft(false);
    if (r.art === 'fehler') setText({ fehler: true, text: r.text });
    if (r.art === 'bestaetigen') {
      setNeu(false);
      setText({ fehler: false, text: 'Fast fertig: Tippe auf den Link in der Bestätigungs-Mail und melde dich dann hier an.' });
    }
  };

  return (
    <div className="grid items-start gap-8 md:grid-cols-2 md:gap-12">
      <form onSubmit={(e) => void absenden(e)} noValidate className="flex flex-col gap-3 rounded-3xl bg-flaeche p-5">
        <div role="group" aria-label="Anmelden oder registrieren" className="flex gap-2">
          <button type="button" data-start aria-pressed={!neu} className="knopf flex-1" onClick={() => setNeu(false)}>
            Anmelden
          </button>
          <button type="button" aria-pressed={neu} className="knopf flex-1" onClick={() => setNeu(true)}>
            Registrieren
          </button>
        </div>
        {neu && (
          <label>
            <span className="mb-1 block font-semibold">Name</span>
            <input className="eingabe" autoComplete="nickname" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          <span className="mb-1 block font-semibold">E-Mail</span>
          <input
            className="eingabe"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          <span className="mb-1 block font-semibold">Passwort</span>
          <input
            className="eingabe"
            type="password"
            autoComplete={neu ? 'new-password' : 'current-password'}
            value={passwort}
            onChange={(e) => setPasswort(e.target.value)}
          />
        </label>
        {neu && (
          <>
            <label>
              <span className="mb-1 block font-semibold">Passwort wiederholen</span>
              <input
                className="eingabe"
                type="password"
                autoComplete="new-password"
                value={wiederholt}
                onChange={(e) => setWiederholt(e.target.value)}
              />
            </label>
            <p className="rounded-lg bg-grund p-3 text-sm text-warnung">
              Passwort vergessen = gespeicherte Daten weg. Dein Passwort ist der Schlüssel zu deinen Daten, niemand kann es zurücksetzen.
            </p>
          </>
        )}
        {!istNativ && (
          <Schalter
            titel="Auf diesem Gerät angemeldet bleiben"
            hinweis="Legt deine Anmeldung samt Schlüssel im Browser ab. Nur auf eigenen Geräten einschalten."
            an={merken}
            setze={setMerken}
          />
        )}
        <button type="submit" className="knopf knopf-haupt" disabled={laeuft}>
          {laeuft ? 'Schlüssel wird geschmiedet …' : neu ? 'Registrieren' : 'Anmelden'}
        </button>
        {text && (
          <p role={text.fehler ? 'alert' : 'status'} className={text.fehler ? 'text-fehler' : 'text-akzent'}>
            {text.text}
          </p>
        )}
      </form>
      <div className="max-w-prose">
        <Testbildroehre className="mx-auto mb-6 w-max text-[min(0.8vw,3.2px)] md:text-[min(0.36vw,0.6vh)]" />
        <h2 className="text-3xl font-extrabold">Ein Dulidan-Konto für alles</h2>
        <p className="mt-2 text-leise">
          Melde dich mit denselben Daten an wie in Dulidan Web, Music oder Works. Favoriten, Verlauf und Quellen sind dann auf Handy, PC und
          Fernseher gleich.
        </p>
        <p className="mt-3 text-leise">
          Alles wird auf deinem Gerät verschlüsselt, bevor es hochgeladen wird. Importierte Dateien und Einstellungen bleiben auf dem Gerät.
        </p>
        <p className="mt-3 text-leise">
          Für Dulidan TV ist ein Konto nötig. Lege dir mit „Registrieren“ in einer Minute eines an – danach bist du überall angemeldet.
        </p>
      </div>
    </div>
  );
}

function Rolle({ rolle }: { rolle: string | null }) {
  if (!rolle) return null;
  return rolle === 'dev' ? (
    <span className="rounded bg-gradient-to-r from-[#7af3ff] via-[#ff7ae6] to-[#ffe27a] px-2 py-0.5 text-sm font-extrabold text-grund">DEV</span>
  ) : (
    <span className="rounded bg-linie px-2 py-0.5 text-sm font-bold">{rolle === 'admin' ? 'Admin' : 'Tester'}</span>
  );
}

function Avatar({ name, className }: { name: string; className: string }) {
  const initialen = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-full bg-akzent-tief font-bold text-akzent ${className}`}>
      {initialen || '?'}
    </span>
  );
}

const APP_NAMEN: Record<string, string> = { web: 'Dulidan Web', music: 'Dulidan Music', works: 'Dulidan Works', tv: 'Dulidan TV' };

function statusText(freund: Freund, serverZeit: number): string | null {
  const online = freund.apps.filter((a) => !a.state.off && serverZeit - Date.parse(a.at) < 180_000);
  const app = online.find((a) => a.state.what) ?? online[0];
  if (!app) return null;
  const wo = APP_NAMEN[app.app] ?? app.app;
  return app.state.what ? `${app.state.what} ${app.state.detail ?? ''} in ${wo}`.replace(/\s+/g, ' ') : `online in ${wo}`;
}

function FreundZeile({ freund, serverZeit }: { freund: Freund; serverZeit: number }) {
  const status = statusText(freund, serverZeit);
  const offen = freund.status === 'pending';
  return (
    <li className="flex flex-wrap items-center gap-3 py-2">
      <Avatar name={freund.name} className="h-10 w-10" />
      <span className="min-w-0 flex-1 basis-40">
        <span className="flex items-center gap-2 font-semibold">
          <span className="truncate">{freund.name || 'Ohne Namen'}</span>
          <Rolle rolle={freund.role} />
        </span>
        <span className={`block truncate text-sm ${status ? 'text-akzent' : 'text-leise'}`}>
          {offen ? (freund.dir === 'in' ? 'möchte mit dir befreundet sein' : 'Anfrage gesendet') : (status ?? 'offline')}
        </span>
      </span>
      {offen && freund.dir === 'in' && (
        <button type="button" className="knopf knopf-haupt" onClick={() => void freundAktion(freund.id, 'annehmen')}>
          Annehmen
        </button>
      )}
      <button type="button" className="knopf" onClick={() => void freundAktion(freund.id, 'entfernen')}>
        {offen ? (freund.dir === 'in' ? 'Ablehnen' : 'Zurückziehen') : 'Entfernen'}
      </button>
    </li>
  );
}

function Profil() {
  const konto = useKonto();
  const sichtbarkeit = useApp((z) => z.einstellungen.sichtbarkeit);
  const [code, setCode] = useState('');
  const [antwort, setAntwort] = useState<{ ok: boolean; text: string } | null>(null);
  const { nutzer, abgleich } = konto;

  useEffect(() => {
    void ladeFreunde();
    const uhr = setInterval(() => void ladeFreunde(), 30_000);
    return () => clearInterval(uhr);
  }, []);

  if (!nutzer) return null;
  const hinzufuegen = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!code.trim()) return;
    const r = await freundHinzufuegen(code.trim());
    setAntwort(r);
    if (r.ok) setCode('');
  };

  return (
    <div className="grid max-w-5xl items-start gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-6">
        <section aria-label="Profil" className="rounded-3xl bg-flaeche p-5">
          <div className="flex items-center gap-4">
            <Avatar name={nutzer.name || nutzer.email} className="h-16 w-16 text-2xl" />
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-2xl font-extrabold">
                <span className="truncate">{nutzer.name || 'Dulidan-Konto'}</span>
                <Rolle rolle={konto.rolle} />
              </p>
              <p className="truncate text-leise">{nutzer.email}</p>
            </div>
          </div>
          <p role="status" className={`mt-4 text-sm ${abgleich.fehler ? 'text-fehler' : 'text-leise'}`}>
            {abgleich.laeuft
              ? 'Wird abgeglichen …'
              : (abgleich.fehler ??
                (abgleich.zuletzt ? `Abgeglichen um ${new Date(abgleich.zuletzt).toLocaleTimeString('de', { timeStyle: 'short' })} Uhr` : ''))}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="knopf" disabled={abgleich.laeuft} onClick={() => void gleicheKontoAb()}>
              Jetzt abgleichen
            </button>
            <button type="button" className="knopf" onClick={() => void meldeAb()}>
              Abmelden
            </button>
          </div>
        </section>
        <section aria-label="Sichtbarkeit" className="rounded-3xl bg-flaeche px-5 py-2">
          <Auswahl
            titel="Was Freunde von dir sehen"
            wert={sichtbarkeit}
            optionen={[
              ['unsichtbar', 'Unsichtbar'],
              ['online', 'Online'],
              ['alles', 'Auch was ich schaue'],
            ]}
            setze={(s) => setzeEinstellungen({ sichtbarkeit: s })}
          />
        </section>
      </div>
      <section aria-labelledby="freunde" className="rounded-3xl bg-flaeche p-5">
        <h2 id="freunde" className="text-2xl font-extrabold">
          Freunde
        </h2>
        {konto.code && (
          <p className="mt-1 text-leise">
            Dein Freundescode:{' '}
            <strong className="select-all tracking-wider text-text">
              {konto.code.slice(0, 4)}-{konto.code.slice(4)}
            </strong>
          </p>
        )}
        <form onSubmit={(e) => void hinzufuegen(e)} className="mt-3 flex gap-2">
          <input
            className="eingabe min-w-0 flex-1 uppercase placeholder:normal-case"
            value={code}
            maxLength={9}
            onChange={(e) => setCode(e.target.value)}
            aria-label="Freundescode"
            placeholder="Code, z. B. ABCD-2345"
            autoComplete="off"
          />
          <button type="submit" className="knopf">
            Anfragen
          </button>
        </form>
        {antwort && (
          <p role="status" className={`mt-2 text-sm ${antwort.ok ? 'text-akzent' : 'text-fehler'}`}>
            {antwort.text}
          </p>
        )}
        {konto.freunde.length ? (
          <ul className="mt-3 divide-y divide-linie">
            {konto.freunde.map((f) => (
              <FreundZeile key={f.id} freund={f} serverZeit={konto.serverZeit} />
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-leise">Noch keine Freunde. Tauscht eure Codes aus, dann seht ihr euch in allen Dulidan-Apps.</p>
        )}
      </section>
    </div>
  );
}

export function Konto() {
  const { bereit, nutzer } = useKonto();
  return <Seite titel="Dulidan-Konto">{bereit && (nutzer ? <Profil /> : <Anmeldung />)}</Seite>;
}
