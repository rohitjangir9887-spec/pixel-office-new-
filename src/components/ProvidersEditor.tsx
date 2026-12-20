import { useEffect, useState } from "react";
import type { PublicOffice } from "../../shared/types.ts";
import { api } from "../api.ts";
import { useText } from "../language.ts";

export function ProvidersEditor({ office, models, setModels }: {
  office: PublicOffice;
  models: string[];
  setModels: (models: string[]) => void;
}) {
  const t = useText();
  const [key, setKey] = useState("");
  const settings = office.settings;
  const [automatic, setAutomatic] = useState(settings?.automaticModels ?? false);
  const [backup1, setBackup1] = useState(settings?.fallbackModels?.[0]?.model ?? "");
  const [backup2, setBackup2] = useState(settings?.fallbackModels?.[1]?.model ?? "");
  const [reviews, setReviews] = useState(settings?.reviewCount ?? 0);
  const [workspace, setWorkspace] = useState(settings?.workspace ?? "");
  const [imageModel, setImageModel] = useState(settings?.imageModel ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const configured = office.providers.some((p) => p.id === "nvidia" && p.hasKey);

  useEffect(() => {
    setAutomatic(settings?.automaticModels ?? false);
    setBackup1(settings?.fallbackModels?.[0]?.model ?? "");
    setBackup2(settings?.fallbackModels?.[1]?.model ?? "");
    setReviews(settings?.reviewCount ?? 0);
    setWorkspace(settings?.workspace ?? "");
    setImageModel(settings?.imageModel ?? "");
  }, [settings?.automaticModels, settings?.fallbackModels?.[0]?.model, settings?.fallbackModels?.[1]?.model, settings?.reviewCount, settings?.workspace, settings?.imageModel]);

  const submit = async (action: () => Promise<unknown>, success: string) => {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await action();
      setMessage(success);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="editor">
      <div className="editor-head">
        <div>
          <h2>NVIDIA NIM</h2>
          <p>{t("NVIDIA Build से मॉडल और API की लें। उपलब्ध मॉडल और उपयोग की सीमा आपके NVIDIA खाते पर निर्भर हैं।", "Get models and an API key from NVIDIA Build. Availability and usage limits depend on your NVIDIA account.")}</p>
        </div>
        <a href="https://build.nvidia.com/explore/discover" target="_blank" rel="noreferrer">NVIDIA Build ↗</a>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {message && <p role="status">{message}</p>}
      <div className="cards">
        <form className="provider settings" onSubmit={(event) => {
          event.preventDefault();
          void submit(async () => {
            await api.updateProvider("nvidia", { apiKey: key });
            setKey("");
            setModels([]);
          }, t("NVIDIA API की सेव हुई।", "NVIDIA API key saved."));
        }}>
          <h3>{t("API कनेक्शन", "API connection")}</h3>
          <span className={configured ? "status ok" : "status off"}>{configured ? t("API की मौजूद है", "API key configured") : t("API की चाहिए", "API key required")}</span>
          <label>
            {t("NVIDIA API की", "NVIDIA API key")}
            <input type="password" value={key} onChange={(event) => setKey(event.target.value)} placeholder="nvapi-…" autoComplete="off" required />
          </label>
          <div className="card-actions">
            <button disabled={busy || !key.trim()}>{t("API की सेव करें", "Save API key")}</button>
            <button className="ghost" type="button" disabled={busy} onClick={() => void submit(async () => {
              setModels(await api.models());
            }, t("NVIDIA की मॉडल सूची लोड हुई।", "NVIDIA model list loaded."))}>{t("मॉडल सूची लोड करें", "Load model list")}</button>
          </div>
          {!!models.length && <small>{models.length} {t("मॉडल मिले", "models available")}</small>}
        </form>
        <form className="provider settings" onSubmit={(event) => {
          event.preventDefault();
          void submit(() => api.saveSettings({
            automaticModels: automatic,
            fallbackModels: [backup1, backup2].map((model) => model.trim()).filter(Boolean).map((model) => ({ model, providerId: "nvidia" })),
            reviewCount: automatic ? reviews : 0,
            workspace,
            imageProviderId: imageModel.trim() ? "nvidia" : "",
            imageModel,
          }), t("मॉडल सेटिंग सेव हुई।", "Model settings saved."));
        }}>
          <h3>{t("ऑटोमैटिक मॉडल और समीक्षा", "Automatic models and review")}</h3>
          <label className="check">
            <input type="checkbox" checked={automatic} onChange={(event) => setAutomatic(event.target.checked)} />
            {t("मॉडल फ़ेल हो तो क्रम से बैकअप आज़माएँ", "Try backup models in order when a model fails")}
          </label>
          <div className="row2">
            <label>{t("पहला बैकअप मॉडल", "First backup model")}<input list="nim-models" value={backup1} onChange={(event) => setBackup1(event.target.value)} /></label>
            <label>{t("दूसरा बैकअप मॉडल", "Second backup model")}<input list="nim-models" value={backup2} onChange={(event) => setBackup2(event.target.value)} /></label>
          </div>
          <label>
            {t("हर उत्तर की समीक्षा करने वाले अलग मॉडल", "Separate models to review each answer")}
            <select disabled={!automatic} value={reviews} onChange={(event) => setReviews(Number(event.target.value))}>
              <option value={0}>{t("कोई समीक्षा नहीं", "No reviews")}</option>
              <option value={1}>1</option>
              <option value={2}>2</option>
            </select>
          </label>
          <small className="hint">{t("टीम में हर एजेंट का मुख्य मॉडल चुनें। अलग मॉडल उपलब्ध होने पर समीक्षा फ़ाइल में दिखेगी।", "Choose each agent’s primary model under Team. Reviews from available separate models appear in the file.")}</small>
          <details>
            <summary>{t("एजेंट की फ़ाइल और तस्वीर सेटिंग", "Agent file and image settings")}</summary>
            <label>{t("एजेंट का कार्य फ़ोल्डर", "Agent workspace folder")}<input value={workspace} onChange={(event) => setWorkspace(event.target.value)} /></label>
            <label>{t("तस्वीर बनाने वाला NIM मॉडल", "NIM image generation model")}<input value={imageModel} onChange={(event) => setImageModel(event.target.value)} /></label>
          </details>
          <div><button disabled={busy}>{t("सेटिंग सेव करें", "Save settings")}</button></div>
        </form>
      </div>
    </main>
  );
}
