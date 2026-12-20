import { useEffect, useRef, useState } from "react";
import type { PublicOffice } from "../../shared/types.ts";
import { type Run, type Step, entryText } from "../runs.ts";
import { useText } from "../language.ts";
import { Markdown } from "./Markdown.tsx";

interface Props {
  office: PublicOffice;
  runs: Run[];
  target: string | null;
  setTarget: (id: string | null) => void;
  onSend: (text: string) => Promise<void>;
  busy: boolean;
}

export function ChatPanel({ office, runs, target, setTarget, onSend, busy }: Props) {
  const t = useText();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const byId = new Map(office.agents.map((a) => [a.id, a]));
  const lead = office.agents.find((a) => a.lead);

  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [runs]);

  const submit = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(t);
      setText("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="panel chat">
      <header className="panel-head">
        <span>{t("बातचीत", "Conversation", "Conversación")}</span>
        <small>{busy && "● "}{runs.length} {t("अनुरोध", "requests", "pedidos")}</small>
      </header>
      <div className="log" ref={log}>
        {!runs.length && (
          <div className="empty">
            {office.agents.length
              ? t("टीम को लिखें या किसी एजेंट को चुनकर सीधे काम दें।", "Write to the team or select a specific agent.", "Escribile al equipo o elegí un agente.")
              : t("मॉडल में NVIDIA API की जोड़ें और AI टीम में अपना पहला एजेंट रखें।", "Add your NVIDIA API key in Models and hire your first agent in AI Team.", "Agregá tu clave NVIDIA y creá tu primer agente.")}
          </div>
        )}
        {runs.map((r) => (
          <div key={r.id} className="run">
            <div className="msg user">
              <span className="who">{t("आप", "You", "Vos")} → {r.target ? byId.get(r.target)?.name ?? "?" : t("टीम", "Team", "equipo")}</span>
              <p>{r.text}</p>
            </div>
            {r.routing && !r.note && lead && (
              <div className="route">
                <span style={{ color: lead.appearance.shirt }}>{lead.name}</span> {t("काम बाँट रहा है…", "is assigning work…", "está viendo a quién le toca…")}
              </div>
            )}
            {r.note && (
              <div className="route">
                <span style={{ color: lead?.appearance.shirt }}>{lead?.name}</span>: {r.note}
              </div>
            )}
            {r.entries.map((e) => {
              const a = byId.get(e.agentId);
              return (
                <div key={e.agentId} className={`msg agent ${e.status}`} style={{ ["--c" as string]: a?.appearance.shirt ?? "#999" }}>
                  <span className="who">
                    {a?.name ?? "?"} <em>{a?.role}</em>
                    {e.status === "working" && <i className="pulse" />}
                    {e.status === "done" && <small>{e.tokens} tok</small>}
                  </span>
                  {e.from && <div className="task">📄 {e.task}</div>}
                  {e.steps.map((st, i) => (
                    <StepView key={i} step={st} />
                  ))}
                  {!entryText(e) && !e.steps.length && <p>{e.status === "working" ? "…" : ""}</p>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="composer">
        <div className="targets">
          <button className={!target ? "on" : ""} onClick={() => setTarget(null)}>
            {t("टीम", "Team", "Equipo")}
          </button>
          {office.agents.map((a) => (
            <button
              key={a.id}
              className={target === a.id ? "on" : ""}
              style={{ ["--c" as string]: a.appearance.shirt }}
              onClick={() => setTarget(a.id)}
            >
              {a.name}
            </button>
          ))}
        </div>
        <div className="input-row">
          <textarea
            value={text}
            aria-label={t("संदेश", "Message", "Mensaje")}
            placeholder={target ? t(`${byId.get(target)?.name} को संदेश…`, `Message ${byId.get(target)?.name}…`, `Mensaje para ${byId.get(target)?.name}…`) : t("टीम को काम बताएँ…", "Give the team a task…", "¿Qué necesitás?")}
            disabled={!office.agents.length}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
            }}
            rows={2}
          />
          <button className="send" disabled={!text.trim() || sending || !office.agents.length} onClick={() => void submit()}>
            {sending ? "…" : t("भेजें", "Send", "Enviar")}
          </button>
        </div>
        {error && <div className="error">{error}</div>}
      </div>
    </section>
  );
}

const STATE_ICON = { running: "⏳", asking: "🔐", ok: "✓", error: "✕", denied: "⛔" };

function StepView({ step }: { step: Step }) {
  const t = useText();
  if (step.kind === "text") return step.text.trim() ? <Markdown text={step.text} /> : null;
  if (step.kind === "review") return <details className="tool"><summary>{t("मॉडल समीक्षा", "Model review", "Revisión")} · {step.model}</summary><Markdown text={step.text} /></details>;
  return (
    <details className={`tool ${step.state}`}>
      <summary>
        <span className="tool-icon">{STATE_ICON[step.state]}</span>
        <code>{step.name}</code> <span className="tool-sum">{step.summary}</span>
        {step.state === "asking" && <em>{t(" अनुमति चाहिए", " waiting for approval", " esperando tu permiso")}</em>}
        {step.state === "denied" && <em>{t(" अनुमति नहीं मिली", " denied", " denegado")}</em>}
      </summary>
      {step.output && <pre>{step.output}</pre>}
    </details>
  );
}
