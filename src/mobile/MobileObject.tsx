// One object on the phone: what the PC's table says of it, its images and labels, then what can be done to it from a
// phone (logs, restart, scale, run a cron job now, suspend it, delete), each asking first where the PC does, and its
// YAML to read. Read again every few seconds (poll.ts), so a restart or a scale shows as it happens.
import { useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { FileCode, Pause, Play, RotateCw, Scale, ScrollText, Trash2 } from "lucide-react";
import { Button, Group, Row, Sheet, toast, useNav } from "../../shim/mobile.js";
import { args, kindActions, podContainers, statusTone, type Kind, type Obj } from "../kube";
import { kubectl, kubectlJson } from "../run";
import { TONE, useWhere } from "./Mobile";
import { usePoll } from "./poll";

type Ask = { title: string; body: string; label: string; danger?: boolean; run: () => Promise<unknown>; done: string } | { scale: true };
const errText = (e: unknown) => String((e as Error)?.message ?? e);

function Pre({ text }: { text: string }) {
  return <pre className="mx-4 mt-3 select-text whitespace-pre-wrap break-all rounded-[10px] bg-panel p-3 font-mono text-[11.5px] leading-[1.5] text-text-secondary">{text}</pre>;
}

/** The last lines of a container's log, read again every few seconds; the previous run's, after a crash. */
function LogsScreen({ o }: { o: Obj }) {
  const { context } = useWhere();
  const containers = podContainers(o).filter((c) => !c.init);
  const [c, setC] = useState(containers[0]?.name ?? "");
  const [previous, setPrevious] = useState(false);
  const ns = o.metadata.namespace ?? "";
  const { data, error } = usePoll(() => kubectl(args.logs(context, o.metadata.name, ns, c, { follow: false, previous, tail: 300, timestamps: false })),
    [context, o.metadata.name, c, previous], 3000);
  // The newest lines are the ones wanted: kept in view as they arrive, unless the log was scrolled up to read.
  const box = useRef<HTMLDivElement>(null), pinned = useRef(true);
  useLayoutEffect(() => { const el = box.current; if (el && pinned.current) el.scrollTop = el.scrollHeight; }, [data]);
  return (
    <div ref={box} onScroll={(e) => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }} className="min-h-0 flex-1 overflow-y-auto pb-8">
      <div className="mx-4 mt-3 flex flex-wrap gap-1.5">
        {containers.length > 1 && containers.map((x) => (
          <button key={x.name} onClick={() => setC(x.name)} className={"h-8 rounded-full px-3 text-[12.5px] " + (x.name === c ? "bg-card text-text-primary" : "text-text-muted")}>{x.name}</button>
        ))}
        <button onClick={() => setPrevious(!previous)} className={"h-8 rounded-full px-3 text-[12.5px] " + (previous ? "bg-card text-text-primary" : "text-text-muted")}>Previous run</button>
      </div>
      {error && <p className="mx-5 mt-3 select-text text-[13px] text-red-400">{error}</p>}
      {data !== null && <Pre text={data || "(nothing logged)"} />}
    </div>
  );
}

function YamlScreen({ kind, o }: { kind: Kind; o: Obj }) {
  const { context } = useWhere();
  const { data, error } = usePoll(() => kubectl(args.get(context, kind.resource, o.metadata.name, o.metadata.namespace, "yaml")), [context, o.metadata.name], 30000);
  return <div className="min-h-0 flex-1 overflow-y-auto pb-8">{error && <p className="mx-5 mt-3 text-[13px] text-red-400">{error}</p>}{data !== null && <Pre text={data} />}</div>;
}

export function MobileObject({ kind, o: first }: { kind: Kind; o: Obj }) {
  const { context } = useWhere();
  const nav = useNav();
  const name = first.metadata.name, ns = first.metadata.namespace;
  const live = usePoll(() => kubectlJson<Obj>(args.get(context, kind.resource, name, ns, "json")), [context, name], 4000);
  const o = live.data ?? first;
  const [ask, setAsk] = useState<Ask | null>(null);
  const [replicas, setReplicas] = useState("");
  const now = Date.now();
  const images = [...((o.spec?.template?.spec?.containers ?? o.spec?.containers ?? []) as { name: string; image: string }[])];
  const acts = kindActions(kind.kind);
  const doIt = async (run: () => Promise<unknown>, done: string) => {
    setAsk(null);
    try { await run(); toast(done); live.again(); } catch (e) { toast(errText(e), "error"); }
  };
  const gone = live.error && /NotFound|not found/i.test(live.error);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-8">
      {gone && <p className="mx-5 mt-3 text-[13.5px] text-text-muted">It is gone from the cluster.</p>}
      <Group>
        {kind.namespaced && <Row label="Namespace" value={ns} />}
        {kind.columns.map((col) => {
          const v = col.get(o, now);
          return <Row key={col.title} label={col.title} value={col.status ? <span style={{ color: TONE[statusTone(v)] }}>{v}</span> : v} />;
        })}
      </Group>
      {images.length > 0 && <Group title={images.length === 1 ? "Image" : "Images"}>{images.map((c) => <Row key={c.name} label={c.name} note={c.image} />)}</Group>}
      {Object.keys(o.metadata.labels ?? {}).length > 0 && (
        <Group title="Labels"><div className="flex flex-wrap gap-1.5 p-3">
          {Object.entries(o.metadata.labels ?? {}).map(([k, v]) => <span key={k} className="rounded-[6px] bg-card px-2 py-1 font-mono text-[11.5px] text-text-secondary">{k}={v}</span>)}
        </div></Group>
      )}
      <Group title="Actions">
        {acts.includes("logs") && <Row icon={<ScrollText size={19} />} label="Logs" onClick={() => nav.push(<LogsScreen o={o} />, `Logs · ${name}`)} />}
        {acts.includes("restart") && <Row icon={<RotateCw size={19} />} label="Restart" onClick={() => setAsk({ title: `Restart ${name}?`, body: "Its pods are replaced one by one, the way a new rollout replaces them.", label: "Restart", run: () => kubectl(args.restart(context, kind.resource, name, ns ?? "")), done: `Restarted ${name}` })} />}
        {acts.includes("scale") && <Row icon={<Scale size={19} />} label="Scale" value={String(o.spec?.replicas ?? "")} onClick={() => { setReplicas(String(o.spec?.replicas ?? 1)); setAsk({ scale: true }); }} />}
        {acts.includes("trigger") && <Row icon={<Play size={19} />} label="Run now" onClick={() => setAsk({ title: `Run ${name} now?`, body: "A job is made from it straight away, beside its schedule.", label: "Run it", run: () => kubectl(args.trigger(context, name, ns ?? "", `${name}-manual-${Date.now().toString(36)}`.slice(0, 63))), done: `Started a job from ${name}` })} />}
        {acts.includes("suspend") && <Row icon={o.spec?.suspend ? <Play size={19} /> : <Pause size={19} />} label={o.spec?.suspend ? "Resume" : "Suspend"} onClick={() => void doIt(() => kubectl(args.suspend(context, name, ns ?? "", !o.spec?.suspend)), o.spec?.suspend ? `Resumed ${name}` : `Suspended ${name}`)} />}
        <Row icon={<FileCode size={19} />} label="YAML" onClick={() => nav.push(<YamlScreen kind={kind} o={o} />, `YAML · ${name}`)} />
        <Row icon={<Trash2 size={19} />} label="Delete" danger onClick={() => setAsk({ title: `Delete ${kind.kind.toLowerCase()} ${name}?`, body: ns ? `In namespace ${ns}. This cannot be undone.` : "This cannot be undone.", label: "Delete", danger: true, run: () => kubectl(args.delete(context, kind.resource, name, ns)), done: `Deleted ${name}` })} />
      </Group>
      <AnimatePresence>
        {ask && "scale" in ask && (
          <Sheet title={`Scale ${name}`} onClose={() => setAsk(null)}>
            <form className="flex gap-2 px-4 pb-[max(16px,env(safe-area-inset-bottom))]" onSubmit={(e) => {
              e.preventDefault(); const r = Number(replicas);
              if (Number.isInteger(r) && r >= 0) void doIt(() => kubectl(args.scale(context, kind.resource, name, ns ?? "", r)), `Scaled ${name} to ${r}`);
            }}>
              <input value={replicas} onChange={(e) => setReplicas(e.target.value.replace(/\D/g, ""))} inputMode="numeric" autoFocus aria-label="Replicas"
                className="h-11 min-w-0 flex-1 rounded-[10px] border border-strong bg-app px-3 text-[16px] tabular-nums text-text-primary outline-none" />
              <Button kind="primary" type="submit" disabled={!replicas}>Scale</Button>
            </form>
          </Sheet>
        )}
        {ask && !("scale" in ask) && (
          <Sheet title={ask.title} onClose={() => setAsk(null)}>
            <p className="px-4 pb-3 text-[14px] leading-[1.5] text-text-secondary">{ask.body}</p>
            <div className="flex gap-2 px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
              <Button onClick={() => setAsk(null)} className="flex-1">Cancel</Button>
              <Button kind={ask.danger ? "danger" : "primary"} onClick={() => void doIt(ask.run, ask.done)} className="flex-1">{ask.label}</Button>
            </div>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}
