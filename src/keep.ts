// What the view was showing, kept in memory across a remount. Deck unmounts a tab that is not in
// view, so state held only in React would reset each time the tab is switched away from and back.
// Memory only: a fresh start (or a plugin reload) begins clean.
import { useCallback, useState, type Dispatch, type SetStateAction } from "react";

export const kept = new Map<string, unknown>();

/**
 * useState whose value outlives the component, under `key`. A key that changes while mounted (a
 * cluster, a namespace, an object) switches to that key's value, or `init` if it has none.
 */
export function useKept<T>(key: string, init: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const read = () => (kept.has(key) ? kept.get(key) as T : init instanceof Function ? init() : init);
  const [s, setS] = useState(() => ({ key, v: read() }));
  let cur = s;
  if (s.key !== key) { cur = { key, v: read() }; setS(cur); }
  const set = useCallback<Dispatch<SetStateAction<T>>>((u) => setS((p) => {
    const v = u instanceof Function ? u(p.v) : u;
    kept.set(p.key, v);
    return { key: p.key, v };
  }), []);
  return [cur.v, set];
}
