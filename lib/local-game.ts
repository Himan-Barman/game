import { restoreLudoState, type LudoState } from './ludo';
export type LocalMode = 'local' | 'computer';
const key = (mode: LocalMode) => `broplay-match:${mode}`;
type StorageAccess = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function loadLocalGame(mode: LocalMode, storage: StorageAccess): { state:LudoState; deadline:number|null } | null {
  const raw = storage.getItem(key(mode));
  if (!raw) return null;
  const saved = JSON.parse(raw);
  if (saved?.schema !== 1 || saved.mode !== mode || (saved.deadline !== null && !Number.isFinite(saved.deadline))) throw new Error('Invalid saved game');
  return { state:restoreLudoState(saved.state), deadline:saved.deadline };
}
export function saveLocalGame(mode: LocalMode, state: LudoState, deadline: number | null, storage: StorageAccess) {
  storage.setItem(key(mode), JSON.stringify({ schema:1, mode, state, deadline }));
}
export function clearLocalGame(mode: LocalMode, storage: StorageAccess) { storage.removeItem(key(mode)); }
