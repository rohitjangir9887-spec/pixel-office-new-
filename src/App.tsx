import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onLeave, type Business } from "../shared/business.ts";
import type { Language, OfficeEvent, PublicOffice } from "../shared/types.ts";
import { api, useOfficeStream } from "./api.ts";
import { BusinessOffice, IndiaClock } from "./components/BusinessOffice.tsx";
import { ChatPanel } from "./components/ChatPanel.tsx";
import { type PendingPermission, PermissionModal } from "./components/PermissionModal.tsx";
import { ProvidersEditor } from "./components/ProvidersEditor.tsx";
import { TeamEditor } from "./components/TeamEditor.tsx";
import { LanguageContext, useText } from "./language.ts";
import { OfficeEngine } from "./office/engine.ts";
import { OfficeCanvas } from "./office/OfficeCanvas.tsx";
import { type Run, reduceRuns } from "./runs.ts";

type Tab = "office" | "business" | "team" | "models";

export function App() {
  const engine = useMemo(() => new OfficeEngine(), []);
  const [office, setOffice] = useState<PublicOffice | null>(null);
  const hasOffice = useRef(false);
  const [bootError, setBootError] = useState(false);
  const [bootAttempt, setBootAttempt] = useState(0);
  const [business, setBusiness] = useState<Business | null>(null);
  const revision = useRef(0);
  const refreshBusiness = useCallback(() => {
    const request = ++revision.current;
    void api.business().then((result) => {
      if (request === revision.current) setBusiness(result);
    }).catch(() => {});
  }, []);
  const [runs, setRuns] = useState<Run[]>([]);
  const [target, setTarget] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("office");
  const [editLayout, setEditLayout] = useState(false);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<PendingPermission[]>([]);
  const [looks, setLooks] = useState<Record<string, { status: "drawing" | "done" | "error"; error?: string }>>({});

  const onEvent = useCallback((event: OfficeEvent) => {
    engine.handle(event);
    if (event.type === "office") {
      hasOffice.current = true;
      setOffice(event.office);
      setTarget((current) => current && event.office.agents.some((agent) => agent.id === current) ? current : null);
      refreshBusiness();
    }
    if (event.type === "business_changed") refreshBusiness();
    if (event.type === "permission_request") setPending((requests) => [...requests.filter((request) => request.callId !== event.callId), event]);
    if (event.type === "permission_resolved") setPending((requests) => requests.filter((request) => request.callId !== event.callId));
    if (event.type === "look_progress") setLooks((looks) => ({ ...looks, [event.agentId]: { status: event.status, error: event.error } }));
    setRuns((current) => reduceRuns(current, event));
  }, [engine, refreshBusiness]);
  const live = useOfficeStream(onEvent);
  const language = office?.settings?.language ?? "hi";

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    const timer = window.setTimeout(() => controller.abort(), 8000);
    void api.office(controller.signal).then((snapshot) => {
      if (!controller.signal.aborted && !hasOffice.current) onEvent({ type: "office", office: snapshot });
    }).catch(() => {
      if (!disposed && !hasOffice.current) setBootError(true);
    }).finally(() => window.clearTimeout(timer));
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [bootAttempt, onEvent]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = office?.name ?? "Pixel Office";
  }, [language, office?.name]);

  if (!office) return <div className="boot"><div className="boot-box">
    <b>Pixel Office</b>
    {bootError ? <>
      <span>Termux में सर्वर चालू रखें। Keep the server running in Termux.</span>
      <button onClick={() => { setBootError(false); setBootAttempt((attempt) => attempt + 1); }}>फिर कोशिश करें / Retry</button>
    </> : <span>ऑफिस से जुड़ रहे हैं… Connecting to the office…</span>}
  </div></div>;

  const working = runs.some((run) => !run.done);
  const unread = business?.tasks.filter((task) => task.status === "done" && !task.openedAt).length ?? 0;
  const guard = business && !onLeave(business.leaves) ? business.employees.find((person) => person.guard && !onLeave(business.leaves, person.id)) : undefined;

  return (
    <LanguageContext.Provider value={language}>
      <div className="app">
        <OfficeHeader office={office} live={live} tab={tab} setTab={setTab} unread={unread} onLanguage={(value) => {
          setError("");
          void api.saveSettings({ language: value }).catch((err: Error) => setError(err.message));
        }} />
        {error && <p className="error app-error" role="alert">{error}</p>}
        <datalist id="nim-models">{models.map((model) => <option key={model} value={model} />)}</datalist>
        {tab === "office" && (
          <main className="main">
            <OfficeStage
              office={office} engine={engine} target={target} setTarget={setTarget} busy={working}
              editLayout={editLayout} setEditLayout={setEditLayout} unread={unread}
              boss={business?.boss} guard={guard?.name} onDesk={() => { setOpenTaskId(null); setTab("business"); }}
              onError={setError}
            />
            <ChatPanel office={office} runs={runs} target={target} setTarget={setTarget} busy={working} onSend={async (text) => { await api.send(text, target); }} />
          </main>
        )}
        {tab === "business" && (business
          ? <BusinessOffice office={office} data={business} openTaskId={openTaskId} setOpenTaskId={setOpenTaskId}
            onSaved={(name) => {
              if (name) setOffice((current) => current && { ...current, name });
              if (!live) refreshBusiness();
            }}
          />
          : <button className="ghost" onClick={refreshBusiness}>↻ Reload / दोबारा लोड करें</button>)}
        {tab === "team" && <TeamEditor office={office} looks={looks} />}
        {tab === "models" && <ProvidersEditor office={office} models={models} setModels={setModels} />}
        {pending.length > 0 && (
          <PermissionModal office={office} request={pending[0]} queued={pending.length - 1} onDecide={(decision) => {
            const request = pending[0];
            void api.permission(request.callId, decision).catch((err: Error) => setError(err.message));
          }} />
        )}
      </div>
    </LanguageContext.Provider>
  );
}

function OfficeHeader({ office, live, tab, setTab, unread, onLanguage }: {
  office: PublicOffice; live: boolean; tab: Tab; setTab: (tab: Tab) => void; unread: number; onLanguage: (language: Language) => void;
}) {
  const t = useText();
  const tabs: [Tab, string, string][] = [
    ["office", "▣", t("ऑफिस", "Office", "Oficina")], ["business", "▦", t("प्रबंधन", "Manage", "Gestión")],
    ["team", "◉", t("AI टीम", "AI team", "Equipo IA")], ["models", "◇", t("मॉडल", "Models", "Modelos")],
  ];
  return (
    <header className="top">
      <div className="brand">
        <div className="logo" aria-hidden="true">▦</div>
        <div className="brand-info">
          <b title={office.name}>{office.name}</b>
          <span className={`live ${live ? "" : "off"}`}>{live ? t("जुड़ा है", "Online", "En línea") : t("ऑफ़लाइन", "Offline", "Desconectado")}</span>
        </div>
      </div>
      <nav className="primary-nav" aria-label={t("मुख्य मेनू", "Main menu", "Menú principal")}>
        {tabs.map(([id, icon, name]) => (
          <button key={id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
            <span className="nav-icon" aria-hidden="true">{icon}</span>
            <span>{name}</span>
            {id === "business" && unread > 0 && <em className="nav-count">{unread}</em>}
          </button>
        ))}
      </nav>
      <div className="header-tools">
        <IndiaClock />
        <select aria-label="भाषा / Language" value={office.settings?.language ?? "hi"} onChange={(event) => onLanguage(event.target.value as Language)}>
          <option value="hi">हिंदी</option><option value="en">English</option><option value="es">Español</option>
        </select>
      </div>
    </header>
  );
}

function OfficeStage({ office, engine, target, setTarget, busy, editLayout, setEditLayout, unread, boss, guard, onDesk, onError }: {
  office: PublicOffice; engine: OfficeEngine; target: string | null; setTarget: (target: string | null) => void;
  busy: boolean; editLayout: boolean; setEditLayout: (editing: boolean) => void; unread: number;
  boss?: string; guard?: string; onDesk: () => void; onError: (message: string) => void;
}) {
  const t = useText();
  return <section className="panel stage">
    <header className="panel-head">
      <span><i className={`dot ${busy ? "on" : ""}`} /> {t("ऑफिस", "Office", "Oficina")}</span>
      <div className="stage-actions">
        {target && <button className="ghost" onClick={() => setTarget(null)}>{office.agents.find((agent) => agent.id === target)?.name} ✕</button>}
        <button className={`ghost ${editLayout ? "on" : ""}`} onClick={() => setEditLayout(!editLayout)}>{editLayout ? t("✓ हो गया", "✓ Done", "✓ Listo") : t("डेस्क बदलें", "Edit desks", "Escritorios")}</button>
      </div>
    </header>
    <OfficeCanvas engine={engine} office={office} target={target} onPick={setTarget} editLayout={editLayout}
      onLayout={(layout) => void api.saveLayout(layout).catch((err: Error) => onError(err.message))}
      boss={boss} guard={guard} unread={unread} onDesk={onDesk}
    />
    <footer className="stage-foot">
      <button className="ghost" onClick={onDesk}>📁 {t("बॉस की मेज़", "Boss desk", "Mesa del jefe")} {unread > 0 && `(${unread})`}</button>
      <span>{guard ? `🛡 ${guard}` : t("गेट पर गार्ड उपलब्ध नहीं", "No guard on duty", "Sin guardia de turno")}</span>
    </footer>
  </section>;
}
