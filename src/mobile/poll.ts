// A kubectl read on the phone, run again every few seconds while the app is in front. The phone's frame hears no
// events, so the PC's live `kubectl get --watch` (run.ts useWatch) cannot reach it; a short poll of one-shot calls,
// relayed to the PC like every other, stands in. A result equal to the last keeps the old one (no re-render).
import { useEffect, useRef, useState } from "react";

/** kubectl's last word on a failure: a cluster that does not answer prints the same complaint several times first. */
export const lastLine = (e: unknown) => String((e as Error)?.message ?? e).trim().split(/\r?\n/).filter(Boolean).pop() ?? "";

export function usePoll<T>(read: (() => Promise<T>) | null, deps: unknown[], every = 4000) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const latest = useRef(read);
  latest.current = read;
  const last = useRef("");
  const tick = async () => {
    const f = latest.current;
    if (!f || document.hidden) return;
    try {
      const v = await f();
      const text = JSON.stringify(v);
      if (text !== last.current) { last.current = text; setData(v); }
      setError("");
    } catch (e) { setError(lastLine(e)); }
  };
  useEffect(() => {
    setData(null); setError(""); last.current = "";
    if (!read) return;
    void tick();
    const t = setInterval(() => void tick(), every);
    return () => clearInterval(t);
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, again: () => void tick() };
}
