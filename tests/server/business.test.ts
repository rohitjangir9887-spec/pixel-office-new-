import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { balanceOf, indiaDate, type Business } from "../../shared/business.ts";
import type { Agent, PublicOffice } from "../../shared/types.ts";
import { startServer, type RunningServer } from "../../server/index.ts";
import { defaultOffice, NVIDIA_BASE } from "../../server/store.ts";
import { EventLog } from "./helpers.ts";

let app: RunningServer;
let dir: string;

async function call<T = unknown>(path: string, method = "GET", data?: unknown) {
  const response = await fetch(app.url + "/api/" + path, {
    method,
    headers: data === undefined ? undefined : { "content-type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  return { status: response.status, data: await response.json() as T };
}

const change = (action: string, fields: Record<string, unknown> = {}) => call("business", "POST", { action, ...fields });
const state = async () => (await call<Business>("business")).data;

async function agent(name = "रेखा") {
  return (await call<Agent>("agents", "POST", { name, role: "लेखक", model: "primary" })).data;
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "pixel-business-"));
  app = await startServer({ port: 0, dataDir: dir });
});

afterEach(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
  vi.unstubAllGlobals();
});

describe("NVIDIA office", () => {
  it("opens empty, restricts providers, saves the company and keeps API keys private", async () => {
    const first = (await call<PublicOffice>("office")).data;
    expect(first.agents).toEqual([]);
    expect(first.providers.map((provider) => provider.id)).toEqual(["nvidia"]);
    expect(first.settings?.language).toBe("hi");
    expect(await state()).toMatchObject({ customers: [], tasks: [], employees: [], ledger: [] });
    expect((await call("providers", "POST", { name: "Other", kind: "openai" })).status).toBe(403);
    expect((await call("providers/nvidia", "DELETE")).status).toBe(403);
    await call("providers/nvidia", "PUT", { baseUrl: "https://example.org/v1", apiKey: "test-key" });
    await call("office", "PUT", { name: "मेरी कंपनी" });
    await call("settings", "PUT", { language: "en" });
    const updated = (await call<PublicOffice>("office")).data;
    expect(updated).toMatchObject({ name: "मेरी कंपनी", settings: { language: "en" }, providers: [{ hasKey: true, baseUrl: NVIDIA_BASE }] });
    expect(JSON.stringify(updated)).not.toContain("test-key");
  });

  it("moves an existing office off old endpoints and retains the team and workspace", async () => {
    await app.close();
    const legacy = defaultOffice();
    legacy.name = "Existing office";
    legacy.settings!.autoApprove = true;
    await writeFile(join(dir, "office.json"), JSON.stringify(legacy));
    app = await startServer({ port: 0, dataDir: dir });
    const office = (await call<PublicOffice>("office")).data;
    expect(office.name).toBe("Existing office");
    expect(office.agents).toHaveLength(legacy.agents.length);
    expect(office.agents.every((member) => member.providerId === "nvidia" && !member.model)).toBe(true);
    expect(office.settings).toMatchObject({ realOnly: true, autoApprove: false, workspace: legacy.settings!.workspace });
  });

  it("fails over across three NIM IDs, requests Hindi and saves independent reviews and delivery", async () => {
    const nativeFetch = globalThis.fetch;
    const prompt: { model: string; messages: { role: string; content: string }[] }[] = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (!url.startsWith(NVIDIA_BASE)) return nativeFetch(url, init);
      expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-key");
      if (url.endsWith("/models")) return Response.json({ data: [{ id: "primary" }, { id: "backup1" }, { id: "backup2" }] });
      const request = JSON.parse(String(init?.body));
      prompt.push(request);
      if (prompt.length < 3) return new Response("Unavailable", { status: 503 });
      const content = prompt.length === 3 ? "काम पूरा।" : "फ़ाइल की समीक्षा हुई।";
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`);
    });
    await call("providers/nvidia", "PUT", { apiKey: "test-key" });
    expect((await call("models")).data).toEqual(["backup1", "backup2", "primary"]);
    const worker = await agent();
    await call("settings", "PUT", {
      automaticModels: true, reviewCount: 2,
      fallbackModels: [{ providerId: "nvidia", model: "backup1" }, { providerId: "nvidia", model: "backup2" }],
    });
    await change("customer", { name: "Customer", contact: "private-contact", notes: "approved context" });
    const customer = (await state()).customers[0];
    await change("task", { title: "लेखन", brief: "रिपोर्ट लिखो", assigneeId: worker.id, customerId: customer.id, shareNotes: true });
    const task = (await state()).tasks[0];
    const events = new EventLog(app.url);
    try {
      await events.ready;
      expect((await change("start", { id: task.id })).status).toBe(202);
      await events.waitFor("file_delivered", (event) => event.agentId === worker.id);
      expect(prompt.map((request) => request.model)).toEqual(["primary", "backup1", "backup2", "primary", "backup1"]);
      const submitted = JSON.stringify(prompt);
      expect(submitted).toContain("Hindi");
      expect(submitted).toContain("approved context");
      expect(submitted).not.toContain("private-contact");
      expect(events.events.find((event) => event.type === "run_start")).toMatchObject({ text: "लेखन" });
      expect((await state()).tasks[0]).toMatchObject({ status: "done", result: "काम पूरा।", reviews: [{ model: "primary" }, { model: "backup1" }] });
      expect((await change("start", { id: task.id })).status).toBe(409);
      await change("open", { id: task.id });
    } finally {
      events.close();
    }
    await app.close();
    app = await startServer({ port: 0, dataDir: dir });
    expect((await state()).tasks[0]).toMatchObject({ status: "done", openedAt: expect.any(Number) });
  });

  it("keeps human assignments and customer edits attached to their own records", async () => {
    await change("employee", { name: "अजय", role: "Accountant" });
    await change("employee", { name: "अनु", role: "Security", guard: true });
    await change("customer", { name: "Customer", contact: "old", notes: "Notes" });
    const before = await state();
    const [employee, guard] = before.employees;
    const customer = before.customers[0];
    await change("customer", { id: customer.id, name: customer.name, contact: "new" });
    await change("task", { title: "Income report", brief: "Check invoices", assigneeId: employee.id, customerId: customer.id });
    await change("task", { title: "Gate report", brief: "Check register", assigneeId: guard.id });
    const [gateTask, incomeTask] = (await state()).tasks;
    expect(incomeTask.assigneeName).toBe(employee.name);
    expect(gateTask.assigneeName).toBe(guard.name);
    expect((await change("start", { id: incomeTask.id })).status).toBe(409);
    await change("complete", { id: incomeTask.id, result: "Report from the accountant" });
    expect((await state()).tasks.map((task) => task.status)).toEqual(["queued", "done"]);
    expect((await state()).customers).toMatchObject([{ id: customer.id, contact: "new" }]);
  });

  it("records earnings, salary references and only affordable café orders", async () => {
    await change("employee", { name: "Staff", role: "Staff" });
    await change("ledger", { kind: "income", name: "Invoice", amount: 10_000 });
    const employeeId = (await state()).employees[0].id;
    const salary = { kind: "salary", employeeId, reference: "UPI-REF", amount: 4_000 };
    expect((await change("ledger", salary)).status).toBe(200);
    expect((await change("ledger", salary)).status).toBe(409);
    await change("menu", { name: "Food", amount: 4_000 });
    await change("menu", { name: "Water", amount: 0 });
    const [food, water] = (await state()).menu;
    const orders = await Promise.all([change("order", { id: food.id }), change("order", { id: food.id })]);
    expect(orders.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await change("order", { id: water.id })).status).toBe(200);
    expect(balanceOf((await state()).ledger)).toBe(2_000);
  });

  it("enforces leave dates in IST and prevents overlapping car bookings", async () => {
    expect(indiaDate(Date.parse("2026-01-01T19:00:00Z"))).toBe("2026-01-02");
    const worker = await agent();
    const today = indiaDate();
    await change("task", { title: "Work", brief: "Do work", assigneeId: worker.id });
    expect((await change("leave", { personId: worker.id, kind: "sick", from: today, to: today })).status).toBe(200);
    expect((await change("start", { id: (await state()).tasks[0].id })).status).toBe(409);
    expect((await change("leave", { kind: "holiday", from: "2026-02-30", to: "2026-03-01" })).status).toBe(400);
    await change("car", { name: "Office car", plate: "RJ01" });
    const carId = (await state()).cars[0].id;
    const dates = { carId, purpose: "Customer visit", from: today, to: today };
    expect((await change("trip", dates)).status).toBe(200);
    expect((await change("trip", dates)).status).toBe(409);
  });

  it("allows interrupted AI work to be retried after restart", async () => {
    const worker = await agent();
    await change("task", { title: "Interrupted work", brief: "Do work", assigneeId: worker.id });
    await app.close();
    const file = join(dir, "business.json");
    const data = JSON.parse(await readFile(file, "utf8")) as Business;
    data.tasks[0].status = "working";
    await writeFile(file, JSON.stringify(data));
    app = await startServer({ port: 0, dataDir: dir });
    expect((await state()).tasks[0]).toMatchObject({ status: "failed", error: expect.stringContaining("restarted") });
  });
});
