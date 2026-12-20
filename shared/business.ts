export interface Customer {
  id: string;
  name: string;
  contact: string;
  notes: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  guard: boolean;
}

export interface ModelActivity {
  model: string;
  phase: "work" | "routing" | "review";
  status: "trying" | "failed" | "done";
}

export interface Task {
  id: string;
  title: string;
  brief: string;
  assigneeId: string;
  assigneeName: string;
  assigneeKind: "ai" | "employee";
  customerId?: string;
  shareNotes: boolean;
  status: "queued" | "working" | "done" | "failed";
  createdAt: number;
  runId?: string;
  completedAt?: number;
  openedAt?: number;
  result?: string;
  error?: string;
  activity: ModelActivity[];
  reviews: { model: string; text: string }[];
}

export interface Leave {
  id: string;
  personId?: string;
  name: string;
  kind: "sick" | "holiday";
  from: string;
  to: string;
}

export interface Car {
  id: string;
  name: string;
  plate: string;
}

export interface Trip {
  id: string;
  carId: string;
  purpose: string;
  from: string;
  to: string;
}

export interface MenuItem {
  id: string;
  name: string;
  price: number;
  active: boolean;
}

export interface LedgerEntry {
  id: string;
  kind: "funds" | "income" | "salary" | "cafe";
  label: string;
  amount: number;
  reference?: string;
  createdAt: number;
}

export interface Business {
  boss: string;
  customers: Customer[];
  employees: Employee[];
  tasks: Task[];
  leaves: Leave[];
  cars: Car[];
  trips: Trip[];
  menu: MenuItem[];
  ledger: LedgerEntry[];
}

export function balanceOf(ledger: LedgerEntry[]): number {
  return ledger.reduce((sum, entry) => sum + (entry.kind === "salary" || entry.kind === "cafe" ? -entry.amount : entry.amount), 0);
}

export function indiaDate(time = Date.now()): string {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(time);
  const part = (type: "year" | "month" | "day") => parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function onLeave(leaves: Leave[], personId?: string, day = indiaDate()): boolean {
  return leaves.some((leave) => leave.personId === personId && leave.from <= day && day <= leave.to);
}
