// The Kubernetes plugin's tab on Deck's phone app (the `Mobile` export), drawn with Deck's phone kit: the cluster and
// namespace (each a tap to choose another, kept in the plugin's prefs as the PC tab keeps them, so either side opens on
// the last one looked at), the pods' health, then every
// kind, each a screen of its objects, each object a screen of its own (MobileObject.tsx). Everything is kubectl run on
// the PC, read again every few seconds (poll.ts) where the PC watches. A shell, port-forwards, editing YAML and Helm
// are the PC's.
import { createContext, useContext, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Check, ShipWheel, Layers } from "lucide-react";
import { Group, Row, Sheet, Stack, useNav } from "../../shim/mobile.js";
import { KINDS, args, objKey, podSummary, statusTone, type Kind, type Obj, type Tone } from "../kube";
import { kubectlJson, loadContexts, loadPrefs, savePrefs, type Context, type Prefs } from "../run";
import { MobileObject } from "./MobileObject";
import { usePoll } from "./poll";

export const TONE: Record<Tone, string> = { green: "#4ade80", amber: "#fbbf24", red: "#f87171", blue: "#60a5fa", muted: "var(--text-muted)" };

interface Where { context: string; ns: string }
const Ctx = createContext<Where>({ context: "", ns: "" });
export const useWhere = () => useContext(Ctx);

/** An object's row: its name, what the PC's table shows beside it, and its state in its colour. */
function ObjRow({ kind, o, now }: { kind: Kind; o: Obj; now: number }) {
  const nav = useNav();
  const { ns } = useWhere();
  const status = kind.columns.find((c) => c.status);
  const s = status?.get(o, now) ?? "";
  const note = kind.columns.filter((c) => !c.status).map((c) => `${c.title === "Age" ? "" : c.title + " "}${c.get(o, now)}`).filter((t) => t.trim()).join(" · ");
  return <Row label={o.metadata.name} note={(kind.namespaced && !ns ? o.metadata.namespace + " · " : "") + note}
    right={s ? <span className="shrink-0 text-[12.5px] font-medium" style={{ color: TONE[statusTone(s)] }}>{s}</span> : undefined}
    onClick={() => nav.push(<MobileObject kind={kind} o={o} />, o.metadata.name)} />;
}

function KindScreen({ kind }: { kind: Kind }) {
  const { context, ns } = useWhere();
  const { data, error } = usePoll(() => kubectlJson(args.list(context, kind.resource, kind.namespaced, ns)), [context, ns, kind.resource]);
  const now = Date.now();
  const rows = (data?.items ?? []).slice().sort((a, b) => a.metadata.name.localeCompare(b.metadata.name));
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      {error && <p className="mx-5 mt-3 select-text text-[13px] text-red-400">{error}</p>}
      {!data && !error ? <p className="px-5 py-5 text-[14px] text-text-muted">Reading…</p>
        : data && !rows.length ? <p className="px-5 py-5 text-[14px] text-text-muted">None {kind.namespaced && ns ? `in ${ns}` : "here"}.</p>
        : rows.length > 0 && <Group title={`${rows.length} ${kind.label.toLowerCase()}`}>{rows.map((o) => <ObjRow key={objKey(o)} kind={kind} o={o} now={now} />)}</Group>}
    </div>
  );
}

function Home({ contexts, where, setWhere }: { contexts: Context[]; where: Where; setWhere: (w: Where) => void }) {
  const nav = useNav();
  const [picking, setPicking] = useState<"context" | "ns" | null>(null);
  const nss = usePoll(where.context ? () => kubectlJson(args.namespaces(where.context)) : null, [where.context], 15000);
  const pods = usePoll(where.context ? () => kubectlJson(args.list(where.context, "pods", true, where.ns)) : null, [where.context, where.ns]);
  const sum = pods.data ? podSummary(pods.data.items) : null;
  const ctxName = contexts.find((c) => c.key === where.context)?.name ?? where.context;
  const groups = [...new Set(KINDS.map((k) => k.group))];
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      <Group>
        <Row icon={<ShipWheel size={19} />} label="Cluster" value={ctxName || "None"} onClick={() => setPicking("context")} />
        <Row icon={<Layers size={19} />} label="Namespace" value={where.ns || "All"} onClick={() => setPicking("ns")} />
      </Group>
      {pods.error && <p className="mx-5 mt-3 select-text text-[13px] text-red-400">{pods.error}</p>}
      {sum && (
        <div className="mx-4 mt-4 flex gap-2">
          {(["green", "amber", "red", "blue"] as Tone[]).map((t) => (
            <button key={t} onClick={() => nav.push(<KindScreen kind={KINDS[0]} />, "Pods")} className="flex-1 rounded-[12px] bg-panel px-3 py-2.5 text-left">
              <div className="text-[20px] font-semibold tabular-nums" style={{ color: TONE[t] }}>{sum[t] ?? 0}</div>
              <div className="text-[12px] text-text-muted">{t === "green" ? "Running" : t === "amber" ? "Starting" : t === "red" ? "Failing" : "Done"}</div>
            </button>
          ))}
        </div>
      )}
      {groups.map((g) => (
        <Group key={g} title={g}>
          {KINDS.filter((k) => k.group === g).map((k) => <Row key={k.resource} label={k.label} onClick={() => nav.push(<KindScreen kind={k} />, k.label)} />)}
        </Group>
      ))}
      <AnimatePresence>
        {picking === "context" && (
          <Sheet title="Cluster" onClose={() => setPicking(null)}>
            <div className="pb-[max(16px,env(safe-area-inset-bottom))]"><Group>
              {contexts.map((c) => <Row key={c.key} label={c.name} note={c.server} chevron={false} right={c.key === where.context ? <Check size={18} style={{ color: "var(--accent)" }} /> : undefined}
                onClick={() => { setPicking(null); setWhere({ context: c.key, ns: c.namespace }); }} />)}
            </Group></div>
          </Sheet>
        )}
        {picking === "ns" && (
          <Sheet title="Namespace" onClose={() => setPicking(null)} className="max-h-[80%]">
            <div className="min-h-0 overflow-y-auto pb-[max(16px,env(safe-area-inset-bottom))]"><Group>
              {[{ metadata: { name: "" } } as Obj, ...(nss.data?.items ?? [])].map((n) => (
                <Row key={n.metadata.name || "all"} label={n.metadata.name || "All namespaces"} chevron={false}
                  right={n.metadata.name === where.ns ? <Check size={18} style={{ color: "var(--accent)" }} /> : undefined}
                  onClick={() => { setPicking(null); setWhere({ ...where, ns: n.metadata.name }); }} />
              ))}
            </Group></div>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Mobile(_: { cwd: string; paneId?: string }) {
  const [contexts, setContexts] = useState<Context[] | null>(null);
  const [where, setWhere] = useState<Where>({ context: "", ns: "" });
  const [prefs, setPrefs] = useState<Prefs>({ context: "", namespaces: {} });
  const [error, setError] = useState("");
  const choose = (w: Where) => {
    setWhere(w);
    const next = { context: w.context, namespaces: { ...prefs.namespaces, [w.context]: w.ns } };
    setPrefs(next);
    savePrefs(next);
  };
  // Where the PC tab was left (its prefs), else the kubeconfig's current context.
  useEffect(() => {
    Promise.all([loadContexts(), loadPrefs()]).then(([{ current, contexts: cs }, p]) => {
      setContexts(cs);
      setPrefs(p);
      const key = cs.some((c) => c.key === p.context) ? p.context : current || cs[0]?.key || "";
      setWhere({ context: key, ns: p.namespaces[key] ?? cs.find((c) => c.key === key)?.namespace ?? "" });
    }, (e) => setError(String((e as Error)?.message ?? e)));
  }, []);
  if (error) return <p className="px-4 py-4 text-[14px] text-text-muted">Could not read the clusters: {error}</p>;
  if (!contexts) return <p className="px-4 py-4 text-[14px] text-text-muted">Reading the clusters…</p>;
  if (!contexts.length) return <p className="px-4 py-4 text-[14px] text-text-muted">No cluster here yet. Add one on the PC.</p>;
  return (
    <div className="flex h-full min-h-0 flex-col bg-app text-text-primary">
      <Ctx.Provider value={where}><Stack root={<Home contexts={contexts} where={where} setWhere={choose} />} /></Ctx.Provider>
    </div>
  );
}
