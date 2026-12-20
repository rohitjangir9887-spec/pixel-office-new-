import { randomUUID } from "node:crypto";
import { readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { balanceOf, onLeave, type Business, type LedgerEntry, type Task } from "../shared/business.ts";
import type { Office } from "../shared/types.ts";

export class BusinessError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const emptyBusiness: Business = {
  boss: "", customers: [], employees: [], tasks: [], leaves: [], cars: [], trips: [], menu: [], ledger: [],
};

export class BusinessStore {
  private pending: Promise<void> = Promise.resolve();

  private constructor(private file: string, private state: Business) {}

  static async open(dir: string) {
    const file = join(dir, "business.json");
    const data = await readFile(file, "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    const store = new BusinessStore(file, data ? JSON.parse(data) as Business : structuredClone(emptyBusiness));
    if (store.state.tasks.some((task) => task.status === "working")) {
      await store.update((draft) => {
        for (const task of draft.tasks) {
          if (task.status !== "working") continue;
          task.status = "failed";
          task.error = "Server restarted. Start this task again when ready.";
        }
      });
    }
    return store;
  }

  get data(): Readonly<Business> {
    return this.state;
  }

  update<T>(mutate: (draft: Business) => T): Promise<T> {
    const operation = this.pending.then(async () => {
      const draft = structuredClone(this.state);
      const result = mutate(draft);
      const tmp = `${this.file}.${randomUUID()}.tmp`;
      try {
        await writeFile(tmp, JSON.stringify(draft, null, 2) + "\n", { mode: 0o600 });
        await rename(tmp, this.file);
      } finally {
        await unlink(tmp).catch(() => {});
      }
      this.state = draft;
      return result;
    });
    this.pending = operation.then(() => {}, () => {});
    return operation;
  }

  settled() {
    return this.pending;
  }
}

function field(body: Record<string, unknown>, key: string, max = 200, required = true): string {
  const input = body[key] ?? "";
  if (typeof input !== "string" || input.trim().length > max || (required && !input.trim())) {
    throw new BusinessError(400, `Invalid field: ${key}`);
  }
  return input.trim();
}

function amount(body: Record<string, unknown>, free = false): number {
  const value = body.amount;
  if (typeof value !== "number" || !Number.isInteger(value) || value < (free ? 0 : 1) || value > 100_000_000_000) {
    throw new BusinessError(400, "Enter a valid rupee amount (stored in paise).");
  }
  return value;
}

function find<T extends { id: string }>(list: T[], id: string): T {
  const item = list.find((row) => row.id === id);
  if (!item) throw new BusinessError(404, "Record not found.");
  return item;
}

function dates(body: Record<string, unknown>) {
  const date = (key: string) => {
    const value = field(body, key, 10);
    const time = Date.parse(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) {
      throw new BusinessError(400, "Enter a valid calendar date.");
    }
    return value;
  };
  const from = date("from");
  const to = date("to");
  if (from > to) throw new BusinessError(400, "The end date must follow the start date.");
  return { from, to };
}

export function taskById(data: Business, body: Record<string, unknown>): Task {
  return find(data.tasks, field(body, "id"));
}

export function changeBusiness(data: Business, office: Office, body: Record<string, unknown>) {
  const id = randomUUID();
  switch (body.action) {
    case "boss":
      data.boss = field(body, "name");
      break;
    case "customer": {
      const record = { id, name: field(body, "name"), contact: field(body, "contact", 300, false), notes: field(body, "notes", 8000, false) };
      const existing = field(body, "id", 200, false);
      if (existing) Object.assign(find(data.customers, existing), { ...record, id: existing });
      else data.customers.push(record);
      break;
    }
    case "employee":
      data.employees.push({ id, name: field(body, "name"), role: field(body, "role"), guard: body.guard === true });
      break;
    case "guard": {
      const employee = find(data.employees, field(body, "id"));
      employee.guard = !employee.guard;
      break;
    }
    case "task": {
      const assigneeId = field(body, "assigneeId");
      const agent = office.agents.find((row) => row.id === assigneeId);
      const person = agent ?? find(data.employees, assigneeId);
      const customerId = field(body, "customerId", 200, false) || undefined;
      if (customerId) find(data.customers, customerId);
      data.tasks.unshift({
        id, title: field(body, "title"), brief: field(body, "brief", 8000), assigneeId, assigneeName: person.name,
        assigneeKind: agent ? "ai" : "employee", customerId, shareNotes: !!agent && !!customerId && body.shareNotes === true,
        status: "queued", createdAt: Date.now(), activity: [], reviews: [],
      });
      break;
    }
    case "complete": {
      const task = taskById(data, body);
      if (task.assigneeKind !== "employee" || task.status !== "queued") throw new BusinessError(409, "This task cannot be completed manually.");
      task.result = field(body, "result", 50_000);
      task.status = "done";
      task.completedAt = Date.now();
      break;
    }
    case "open": {
      const task = taskById(data, body);
      if (task.status !== "done") throw new BusinessError(409, "The file is still in progress.");
      task.openedAt ??= Date.now();
      break;
    }
    case "leave": {
      if (body.kind !== "sick" && body.kind !== "holiday") throw new BusinessError(400, "Choose a leave type.");
      const personId = field(body, "personId", 200, false) || undefined;
      const person = personId ? find([...office.agents, ...data.employees], personId) : null;
      data.leaves.push({ id, personId, kind: body.kind, name: person?.name ?? data.boss ?? "", ...dates(body) });
      break;
    }
    case "cancelLeave":
      data.leaves = data.leaves.filter((row) => row.id !== find(data.leaves, field(body, "id")).id);
      break;
    case "car":
      data.cars.push({ id, name: field(body, "name"), plate: field(body, "plate") });
      break;
    case "trip": {
      const carId = find(data.cars, field(body, "carId")).id;
      const range = dates(body);
      if (data.trips.some((trip) => trip.carId === carId && trip.from <= range.to && range.from <= trip.to)) {
        throw new BusinessError(409, "That car already has a booking during these dates.");
      }
      data.trips.push({ id, carId, purpose: field(body, "purpose", 500), ...range });
      break;
    }
    case "menu":
      data.menu.push({ id, name: field(body, "name"), price: amount(body, true), active: true });
      break;
    case "menuUpdate": {
      const item = find(data.menu, field(body, "id"));
      item.price = amount(body, true);
      item.active = body.active === true;
      break;
    }
    case "ledger": {
      const kind = body.kind;
      if (kind !== "funds" && kind !== "income" && kind !== "salary") throw new BusinessError(400, "Choose a ledger entry type.");
      const reference = field(body, "reference", 200, kind === "salary") || undefined;
      if (reference && data.ledger.some((entry) => entry.kind === kind && entry.reference === reference)) {
        throw new BusinessError(409, "That payment reference was already recorded.");
      }
      const employee = kind === "salary" ? find(data.employees, field(body, "employeeId")) : null;
      data.ledger.unshift({ id, kind, label: employee?.name ?? field(body, "name"), amount: amount(body), reference, createdAt: Date.now() });
      break;
    }
    case "order": {
      const item = find(data.menu, field(body, "id"));
      if (!item.active) throw new BusinessError(409, "This menu item is unavailable.");
      if (item.price > 0 && item.price > balanceOf(data.ledger)) throw new BusinessError(409, "The office ledger balance is too low.");
      const entry: LedgerEntry = { id, kind: "cafe", label: item.name, amount: item.price, createdAt: Date.now() };
      data.ledger.unshift(entry);
      break;
    }
    default:
      throw new BusinessError(400, "Unknown office action.");
  }
}

export function assertAvailable(data: Pick<Business, "leaves">, id: string) {
  if (onLeave(data.leaves, id) || onLeave(data.leaves)) throw new BusinessError(409, "The assigned agent is on leave or the office is closed.");
}
