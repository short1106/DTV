export interface KontoZustand {
  access: string;
  refresh: string;
  exp: number;
  user: { id: string; email: string; name: string };
  keys: { enc: string; idk: string };
}
export interface TresorEintrag {
  kind: string;
  natural: string;
  obj: unknown;
  deleted?: boolean;
}
export interface TresorZeile {
  kind: string;
  id: string;
  obj: unknown;
  deleted: boolean;
  srv: string;
}
export interface AppStatus {
  what?: string;
  detail?: string;
  room?: string;
  off?: boolean;
}
export interface Freund {
  id: string;
  name: string;
  color: string | null;
  role: string | null;
  status: 'pending' | 'accepted';
  dir: 'in' | 'out';
  apps: { app: string; state: AppStatus; at: string }[];
}
export interface Konto {
  readonly user: KontoZustand['user'] | null;
  readonly signedIn: boolean;
  export(): KontoZustand | null;
  signUp(email: string, pw: string, name: string): Promise<{ user?: KontoZustand['user']; confirm?: boolean }>;
  signIn(email: string, pw: string): Promise<{ user: KontoZustand['user'] }>;
  signOut(): Promise<void>;
  putMany(items: TresorEintrag[]): Promise<void>;
  pull(since?: string): Promise<TresorZeile[]>;
  friends(): Promise<{ code: string; now: string; friends: Freund[] }>;
  addFriend(code: string): Promise<{ ok: boolean; status?: 'pending' | 'accepted'; name?: string; error?: string }>;
  acceptFriend(id: string): Promise<unknown>;
  removeFriend(id: string): Promise<unknown>;
  setStatus(state: AppStatus): Promise<unknown>;
  clearStatus(): Promise<unknown>;
  rest(method: string, path: string, o?: { body?: unknown; prefer?: string }): Promise<unknown>;
}
export function createKonto(o: { url: string; key: string; app: string; state?: KontoZustand | null }): Konto;
export function deriveKeys(email: string, pw: string): Promise<{ authPw: string; enc: string; idk: string }>;
export function recId(keys: { enc: string; idk: string }, kind: string, natural: string): Promise<string>;
