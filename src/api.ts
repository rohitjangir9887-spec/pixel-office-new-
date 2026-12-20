import type { Business } from "../shared/business.ts";
import { useEffect, useRef, useState } from "react";
import type { Agent, Layout, OfficeEvent, PermissionDecision, Provider, PublicOffice, Settings } from "../shared/types.ts";

async function call<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    method,
    signal,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data: unknown = await res.json().catch(() => undefined);
  if (!res.ok) throw new Error((data as { error?: string } | null | undefined)?.error ?? `HTTP ${res.status}`);
  if (data === undefined) throw new Error("The server returned an invalid response.");
  return data as T;
}

export const api = {
  business: () => call<Business>("GET", "/api/business"),
  changeBusiness: (data: Record<string, unknown>) => call<unknown>("POST", "/api/business", data),
  rename: (name: string) => call<{ name: string }>("PUT", "/api/office", { name }),
  models: () => call<string[]>("GET", "/api/models"),
  office: (signal?: AbortSignal) => call<PublicOffice>("GET", "/api/office", undefined, signal),
  createAgent: (a: Partial<Agent>) => call<Agent>("POST", "/api/agents", a),
  updateAgent: (id: string, a: Partial<Agent>) => call<Agent>("PUT", `/api/agents/${id}`, a),
  deleteAgent: (id: string) => call<unknown>("DELETE", `/api/agents/${id}`),
  createProvider: (p: Partial<Provider>) => call<unknown>("POST", "/api/providers", p),
  updateProvider: (id: string, p: Partial<Provider>) => call<unknown>("PUT", `/api/providers/${id}`, p),
  deleteProvider: (id: string) => call<unknown>("DELETE", `/api/providers/${id}`),
  saveLayout: (l: Layout) => call<unknown>("PUT", "/api/layout", l),
  send: (text: string, target: string | null) => call<{ runId: string }>("POST", "/api/message", { text, target }),
  reset: (agentId?: string) => call<unknown>("POST", "/api/reset", { agentId }),
  permission: (callId: string, decision: PermissionDecision) => call<unknown>("POST", "/api/permission", { callId, decision }),
  saveSettings: (s: Partial<Settings>) => call<unknown>("PUT", "/api/settings", s),
  drawLook: (id: string, description: string) => call<unknown>("POST", `/api/agents/${id}/look`, { description }),
  deleteLook: (id: string) => call<unknown>("DELETE", `/api/agents/${id}/look`),
};

export function useOfficeStream(onEvent: (ev: OfficeEvent) => void) {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onEvent);
  handler.current = onEvent;
  useEffect(() => {
    const es = new EventSource("/api/events");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (m) => {
      try {
        handler.current(JSON.parse(m.data) as OfficeEvent);
      } catch {
        return;
      }
    };
    return () => es.close();
  }, []);
  return connected;
}
