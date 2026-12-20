import { useText } from "../language.ts";
import { useEffect } from "react";
import type { OfficeEvent, PermissionDecision, PublicOffice } from "../../shared/types.ts";

export type PendingPermission = Extract<OfficeEvent, { type: "permission_request" }>;

const TOOL_LABEL = {
  list_dir: ["फ़ोल्डर देखना", "List directory", "Mirar una carpeta"],
  read_file: ["फ़ाइल पढ़ना", "Read a file", "Leer un archivo"],
  search: ["फ़ाइलों में खोजना", "Search files", "Buscar en archivos"],
  write_file: ["फ़ाइल लिखना", "Write a file", "Escribir un archivo"],
  edit_file: ["फ़ाइल बदलना", "Edit a file", "Editar un archivo"],
  run_command: ["कमांड चलाना", "Run a command", "Correr un comando"],
} as const;

function detail(req: PendingPermission): string {
  const a = req.args;
  if (req.name === "run_command") return `$ ${String(a.command ?? "")}${a.cwd ? `\n(en ${String(a.cwd)})` : ""}`;
  if (req.name === "write_file") return `${String(a.path ?? "")}\n\n${String(a.content ?? "").slice(0, 1200)}`;
  if (req.name === "edit_file") return `${String(a.path ?? "")}\n\n- ${String(a.old_string ?? "").slice(0, 500)}\n+ ${String(a.new_string ?? "").slice(0, 500)}`;
  return JSON.stringify(a, null, 2);
}

export function PermissionModal({
  office,
  request,
  queued,
  onDecide,
}: {
  office: PublicOffice;
  request: PendingPermission;
  queued: number;
  onDecide: (d: PermissionDecision) => void;
}) {
  const t = useText();
  const [hi, en, es] = TOOL_LABEL[request.name];
  const agent = office.agents.find((a) => a.id === request.agentId);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDecide("deny");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDecide]);

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="perm-title">
      <div className="modal" style={{ ["--c" as string]: agent?.appearance.shirt ?? "#9b7bf2" }}>
        <div className="modal-head">
          <span className="lock">🔐</span>
          <div>
            <h3 id="perm-title">
              {agent?.name ?? t("एजेंट", "Agent", "Agente")} · {t(hi, en, es)}
            </h3>
            <small>{request.summary}</small>
          </div>
        </div>
        <pre className="modal-detail">{detail(request)}</pre>
        <p className="modal-note">
          {t("यह आपके डिवाइस पर आपकी अनुमति से चलेगा। कार्य फ़ोल्डर", "This runs with your device permissions. Workspace", "Se ejecuta en tu PC con tus permisos. Carpeta de trabajo")} <code>{office.settings?.workspace ?? "~"}</code>
          {queued > 0 && <> · {queued} {t("और अनुमति अनुरोध", "more requests waiting", "pedido(s) más en espera")}</>}
        </p>
        <div className="modal-actions">
          <button className="ghost danger" onClick={() => onDecide("deny")}>
            {t("मना करें", "Deny", "Denegar")}
          </button>
          <span className="spacer" />
          <button className="ghost" onClick={() => onDecide("always")}>
            {t("इस सत्र में अनुमति दें", "Allow for this session", "Permitir durante esta sesión")}
          </button>
          <button autoFocus onClick={() => onDecide("allow")}>
            {t("एक बार अनुमति दें", "Allow once", "Permitir")}
          </button>
        </div>
      </div>
    </div>
  );
}
