import { useEffect, useState } from "react";
import type { Agent, Appearance, PublicOffice } from "../../shared/types.ts";
import { useText } from "../language.ts";
import { api } from "../api.ts";
import { PALETTES, randomAppearance } from "../office/sprites.ts";
import { SpritePreview } from "./SpritePreview.tsx";

const ACCESSORIES: NonNullable<Appearance["accessory"]>[] = ["none", "glasses", "headphones"];
const STYLE_LABEL: Record<Appearance["hairStyle"], string> = {
  short: "corto",
  long: "largo",
  bun: "rodete",
  cap: "gorra",
  curly: "rulos",
  bald: "pelado",
};
const ACC_LABEL = { none: ["कोई नहीं", "None", "nada"], glasses: ["चश्मा", "Glasses", "anteojos"], headphones: ["हेडफ़ोन", "Headphones", "auriculares"] } as const;
const STYLE_HI = { short: "छोटे", long: "लंबे", bun: "जूड़ा", cap: "टोपी", curly: "घुँघराले", bald: "बिना बाल" };

function Swatches({ colors, value, onPick }: { colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button key={c} className={c === value ? "on" : ""} style={{ background: c }} onClick={() => onPick(c)} aria-label={c} />
      ))}
      <input type="color" value={value} onChange={(e) => onPick(e.target.value)} />
    </div>
  );
}

export type LookProgress = Record<string, { status: "drawing" | "done" | "error"; error?: string }>;

function LookPanel({ agent, office, progress, onError }: { agent: Agent; office: PublicOffice; progress?: LookProgress[string]; onError: (m: string) => void }) {
  const t = useText();
  const [desc, setDesc] = useState(agent.look?.description ?? "");
  const drawing = progress?.status === "drawing";
  const canDraw = !!office.settings?.imageProviderId && !!office.settings?.imageModel;
  return (
    <div className="look-panel">
      <label>
        {t("AI से तस्वीर बनाएँ · रूप का वर्णन करें", "Draw with AI · describe the appearance", "Dibujar con IA: describí cómo se ve")}
        <textarea
          rows={2}
          value={desc}
          placeholder={t("जैसे लंबे बाल और हरी जैकेट", "Example: long hair and a green jacket", "Ejemplo: pelo largo y buzo verde")}
          onChange={(e) => setDesc(e.target.value)}
        />
      </label>
      <div className="card-actions">
        <button
          disabled={!desc.trim() || drawing || !canDraw}
          title={canDraw ? "" : t("मॉडल सेटिंग में तस्वीर का मॉडल चुनें", "Choose an image model in Models", "Elegí un modelo de imágenes")}
          onClick={async () => {
            try {
              await api.drawLook(agent.id, desc.trim());
            } catch (e) {
              onError((e as Error).message);
            }
          }}
        >
          {drawing ? t("तस्वीर बन रही है…", "Drawing…", "Dibujando…") : agent.look ? t("🎨 फिर बनाएँ", "🎨 Redraw", "🎨 Redibujar") : t("🎨 AI से बनाएँ", "🎨 Draw with AI", "🎨 Dibujar con IA")}
        </button>
        {agent.look && !drawing && (
          <button
            className="ghost"
            onClick={async () => {
              try {
                await api.deleteLook(agent.id);
              } catch (e) {
                onError((e as Error).message);
              }
            }}
          >
            {t("पिक्सेल रूप वापस लाएँ", "Restore pixel appearance", "Volver al pixel simple")}
          </button>
        )}
        {!canDraw && <small className="hint">{t("पहले मॉडल सेटिंग में तस्वीर बनाने वाला मॉडल चुनें।", "Choose an image model in Models first.", "Falta elegir el modelo de imágenes en 🔌 Modelos → Ajustes.")}</small>}
        {progress?.status === "error" && <small className="error">{t("तस्वीर नहीं बन सकी ·", "Image generation failed ·", "No se pudo dibujar:")} {progress.error}</small>}
      </div>
    </div>
  );
}

function AgentCard({ agent, office, progress, onError }: { agent: Agent; office: PublicOffice; progress?: LookProgress[string]; onError: (m: string) => void }) {
  const t = useText();
  const [draft, setDraft] = useState(agent);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(agent), [agent]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(agent);
  const set = <K extends keyof Agent>(k: K, v: Agent[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const look = (k: keyof Appearance, v: string) => setDraft((d) => ({ ...d, appearance: { ...d.appearance, [k]: v } }));

  const save = async () => {
    setSaving(true);
    try {
      await api.updateAgent(agent.id, draft);
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <article className="agent-card" style={{ ["--c" as string]: draft.appearance.shirt }}>
      <div className="agent-look">
        <SpritePreview agent={draft} scale={4} />
        {!agent.look && (
          <button className="ghost" onClick={() => set("appearance", randomAppearance(`${draft.name}-${Date.now()}`))}>
            {t("🎲 नया रूप", "🎲 Random look", "🎲 otro look")}
          </button>
        )}
      </div>
      <div className="agent-fields">
        <div className="row2">
          <label>
            {t("नाम", "Name", "Nombre")}
            <input value={draft.name} onChange={(e) => set("name", e.target.value)} />
          </label>
          <label>
            {t("पद", "Role", "Rol")}
            <input value={draft.role} onChange={(e) => set("role", e.target.value)} />
          </label>
        </div>
        <label>
          {t("AI निर्देश (काम, जानकारी और बोलने का तरीका)", "AI instructions (work, knowledge and tone)", "Prompt (cómo trabaja, qué sabe, cómo habla)")}
          <textarea rows={4} value={draft.prompt} onChange={(e) => set("prompt", e.target.value)} />
        </label>
        <div className="row2">
          <label>
            {t("मॉडल", "Model", "Modelo")}
            <input list="nim-models" value={draft.model} placeholder={t("NVIDIA Build का मॉडल ID", "Model ID from NVIDIA Build", "ID de modelo de NVIDIA Build")} onChange={(e) => set("model", e.target.value)} />
          </label>
          <label>
            {t("डेस्क", "Desk", "Escritorio")}
            <select value={draft.seat} onChange={(e) => set("seat", Number(e.target.value))}>
              {office.layout.seats.map((_, i) => {
                const who = office.agents.find((a) => a.seat === i && a.id !== agent.id);
                return (
                  <option key={i} value={i}>
                    #{i + 1} {who ? `(${who.name})` : ""}
                  </option>
                );
              })}
            </select>
          </label>
        </div>
        <label className="check pc-toggle">
          <input type="checkbox" checked={!!draft.tools} onChange={(e) => set("tools", e.target.checked)} />
          {t("🖥 डिवाइस पर फ़ाइल पढ़ने दें। लिखने या कमांड चलाने के लिए अनुमति ली जाएगी।", "🖥 Allow this agent to read files. Writes and commands require approval.", "🖥 Puede usar la PC (leer, escribir y correr comandos; te pide permiso)")}
        </label>
        <details open={!!agent.look || progress?.status === "drawing"}>
          <summary>{t("रूप-रंग", "Appearance", "Apariencia")} · {agent.look ? "AI" : t("पिक्सेल", "Pixel", "Píxel")}</summary>
          <LookPanel agent={agent} office={office} progress={progress} onError={onError} />
          <div className="looks">
            <span>{t("त्वचा", "Skin", "Piel")}</span>
            <Swatches colors={PALETTES.SKINS} value={draft.appearance.skin} onPick={(c) => look("skin", c)} />
            <span>{t("बाल", "Hair", "Pelo")}</span>
            <Swatches colors={PALETTES.HAIRS} value={draft.appearance.hair} onPick={(c) => look("hair", c)} />
            <span>{t("कमीज़", "Shirt", "Remera")}</span>
            <Swatches colors={PALETTES.SHIRTS} value={draft.appearance.shirt} onPick={(c) => look("shirt", c)} />
            <span>{t("पैंट", "Pants", "Pantalón")}</span>
            <Swatches colors={PALETTES.PANTS} value={draft.appearance.pants} onPick={(c) => look("pants", c)} />
            <span>{t("केश शैली", "Hair style", "Peinado")}</span>
            <div className="chips">
              {PALETTES.STYLES.map((s) => (
                <button key={s} className={draft.appearance.hairStyle === s ? "on" : ""} onClick={() => look("hairStyle", s)}>
                  {t(STYLE_HI[s], s, STYLE_LABEL[s])}
                </button>
              ))}
            </div>
            <span>{t("एक्सेसरी", "Accessory", "Extra")}</span>
            <div className="chips">
              {ACCESSORIES.map((s) => (
                <button key={s} className={(draft.appearance.accessory ?? "none") === s ? "on" : ""} onClick={() => look("accessory", s)}>
                  {t(ACC_LABEL[s][0], ACC_LABEL[s][1], ACC_LABEL[s][2])}
                </button>
              ))}
            </div>
          </div>
        </details>
        <div className="card-actions">
          <label className="check">
            <input type="checkbox" checked={!!draft.lead} onChange={(e) => set("lead", e.target.checked)} /> {t("★ टीम लीड (काम बाँटता है)", "★ Team lead (assigns work)", "★ Líder (reparte las tareas)")}
          </label>
          <span className="spacer" />
          <button
            className="ghost danger"
            onClick={async () => {
              try {
                await api.deleteAgent(agent.id);
              } catch (e) {
                onError((e as Error).message);
              }
            }}
          >
            {t("एजेंट हटाएँ", "Remove agent", "Despedir")}
          </button>
          <button className="ghost" disabled={!dirty} onClick={() => setDraft(agent)}>
            {t("बदलाव वापस लें", "Undo changes", "Deshacer")}
          </button>
          <button disabled={!dirty || saving} onClick={() => void save()}>
            {saving ? t("सेव हो रहा है…", "Saving…", "Guardando…") : t("सेव करें", "Save", "Guardar")}
          </button>
        </div>
      </div>
    </article>
  );
}

export function TeamEditor({ office, looks }: { office: PublicOffice; looks: LookProgress }) {
  const t = useText();
  const [error, setError] = useState<string | null>(null);
  const [hiring, setHiring] = useState(false);
  const [saving, setSaving] = useState(false);
  const lead = office.agents.find((agent) => agent.lead);

  return (
    <main className="editor">
      <div className="editor-head">
        <div>
          <h2>{t("AI टीम", "AI team", "Equipo IA")}</h2>
          <p>{t("काम देने के लिए एजेंट का नाम, पद और NVIDIA मॉडल चुनें।", "Give each agent a name, role and NVIDIA model.", "Elegí un nombre, un rol y un modelo NVIDIA.")}</p>
        </div>
        <button onClick={() => setHiring(!hiring)}>{hiring ? t("बंद करें", "Close", "Cerrar") : t("+ AI एजेंट रखें", "+ Hire AI agent", "+ Sumar agente")}</button>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      <div className="cards">
        {hiring && <form className="provider settings" onSubmit={async (event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const name = String(fields.get("name")).trim();
          const role = String(fields.get("role")).trim();
          const model = String(fields.get("model")).trim();
          if (!name || !role || !model) {
            setError(t("नाम, पद और मॉडल भरें।", "Enter a name, role and model.", "Ingresá nombre, rol y modelo."));
            return;
          }
          setSaving(true);
          setError(null);
          try {
            await api.createAgent({ name, role, model, prompt: String(fields.get("prompt")).trim(), appearance: randomAppearance(name) });
            setHiring(false);
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setSaving(false);
          }
        }}>
          <div className="row3">
            <label>{t("नाम", "Name", "Nombre")}<input name="name" maxLength={120} required /></label>
            <label>{t("पद", "Role", "Rol")}<input name="role" maxLength={200} required /></label>
            <label>{t("NVIDIA मॉडल", "NVIDIA model", "Modelo NVIDIA")}<input name="model" list="nim-models" defaultValue={lead?.model} required /></label>
          </div>
          <label>{t("AI निर्देश", "AI instructions", "Instrucciones de IA")}<textarea name="prompt" rows={3} /></label>
          <div><button disabled={saving}>{t("एजेंट रखें", "Hire agent", "Sumar agente")}</button></div>
        </form>}
        {office.agents.map((agent) => <AgentCard key={agent.id} agent={agent} office={office} progress={looks[agent.id]} onError={setError} />)}
      </div>
    </main>
  );
}
