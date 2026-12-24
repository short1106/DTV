import { type FormEvent, useState } from 'react';
import { fuegeXtreamHinzu } from '../store';
import { Dialog } from './Dialog';

/** Login-Dialog für den EIGENEN Xtream-Abo-Zugang (Host, Benutzer, Passwort). */
export function XtreamDialog({ schliessen }: { schliessen: () => void }) {
  const [host, setHost] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  const absenden = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!host.trim() || !username.trim() || !password) return setFehler('Bitte Host, Benutzer und Passwort ausfüllen.');
    setFehler(null);
    setLaeuft(true);
    const problem = await fuegeXtreamHinzu({ host: host.trim(), username: username.trim(), password });
    setLaeuft(false);
    if (problem) setFehler(problem);
    else schliessen();
  };

  return (
    <Dialog titel="Xtream-Zugang hinzufügen" schliessen={schliessen}>
      <p className="mb-4 text-sm text-leise">
        Für deinen eigenen Abo-Zugang. Host, Benutzer und Passwort stehen in deinen Zugangsdaten. Das Passwort bleibt auf diesem Gerät.
      </p>
      <form onSubmit={(e) => void absenden(e)} noValidate className="flex flex-col gap-3">
        <label>
          <span className="mb-1 block font-semibold">Host</span>
          <input
            className="eingabe"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            placeholder="http://dein-anbieter.tv:8080"
            autoCapitalize="none"
            autoCorrect="off"
            inputMode="url"
          />
        </label>
        <label>
          <span className="mb-1 block font-semibold">Benutzername</span>
          <input className="eingabe" value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoComplete="username" />
        </label>
        <label>
          <span className="mb-1 block font-semibold">Passwort</span>
          <input
            className="eingabe"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
        </label>
        {fehler && (
          <p role="alert" className="text-fehler">
            {fehler}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-3">
          <button type="submit" className="knopf knopf-haupt" disabled={laeuft}>
            {laeuft ? 'Wird geprüft …' : 'Zugang prüfen und laden'}
          </button>
          <button type="button" className="knopf" onClick={schliessen}>
            Abbrechen
          </button>
        </div>
      </form>
    </Dialog>
  );
}
