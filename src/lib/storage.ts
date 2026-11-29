/** localStorage that never throws (private browsing, blocked storage, server render). */
export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Save a value, and say whether it was saved.
 *
 * Storage can refuse: private browsing, blocked site data, or a quota that a large restore can
 * reach on its own. Swallowing that silently meant a caller had no way to tell a save from a
 * loss, and the one place it mattered went on to report success for data that was already gone.
 */
export function writeJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
