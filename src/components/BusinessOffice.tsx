import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { balanceOf, indiaDate, onLeave, type Business, type MenuItem, type Task } from "../../shared/business.ts";
import type { PublicOffice } from "../../shared/types.ts";
import { api } from "../api.ts";
import { useText } from "../language.ts";
import { Markdown } from "./Markdown.tsx";

type Section = "desk" | "tasks" | "customers" | "people" | "aura" | "cafe" | "calendar";
type Action = (fields: Record<string, unknown>) => Promise<boolean>;

const inr = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);

export function IndiaClock() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <time dateTime={new Date(now).toISOString()}>{new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "medium" }).format(now)} IST</time>;
}

function Field({ name, label, value, optional = false, area = false, type = "text" }: {
  name: string; label: string; value?: string; optional?: boolean; area?: boolean; type?: string;
}) {
  return <label>{label}{area
    ? <textarea name={name} defaultValue={value} required={!optional} rows={3} />
    : <input name={name} type={type} defaultValue={value} required={!optional} {...(type === "number" ? { min: 0, step: "0.01", inputMode: "decimal" as const } : {})} />}
  </label>;
}

function Form({ action, send, children, label, extra }: {
  action: string; send: Action; children: ReactNode; label: string; extra?: Record<string, unknown>;
}) {
  const [saving, setSaving] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    setSaving(true);
    try {
      if (await send({
        ...fields, action, ...extra,
        ...(fields.amount === undefined ? {} : { amount: Math.round(Number(fields.amount) * 100) }),
        ...(fields.shareNotes === "on" ? { shareNotes: true } : {}),
        ...(fields.active === "on" ? { active: true } : {}),
      })) form.reset();
    } finally {
      setSaving(false);
    }
  };
  return <form className="business-form" onSubmit={(event) => void submit(event)}>{children}<div><button disabled={saving}>{label}</button></div></form>;
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return <article className="provider settings business-box"><h3>{title}</h3>{children}</article>;
}

function MenuPrice({ item, send }: { item: MenuItem; send: Action }) {
  const t = useText();
  return <Form key={`${item.price}-${item.active}`} action="menuUpdate" send={send} extra={{ id: item.id }} label={t("सेव करें", "Save")}>
    <Field name="amount" label={t("कीमत ₹", "Price ₹")} type="number" value={String(item.price / 100)} />
    <label className="check"><input type="checkbox" name="active" defaultChecked={item.active} />{t("उपलब्ध", "Available")}</label>
  </Form>;
}

export function BusinessOffice({ office, data, openTaskId, setOpenTaskId, onSaved }: {
  office: PublicOffice;
  data: Business;
  openTaskId: string | null;
  setOpenTaskId: (id: string | null) => void;
  onSaved: (companyName?: string) => void;
}) {
  const t = useText();
  const [section, setSection] = useState<Section>("desk");
  const [error, setError] = useState("");
  const [kind, setKind] = useState("income");
  const [employeeRole, setEmployeeRole] = useState("staff");
  const [ordering, setOrdering] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<string | null>(null);
  const personOptions = [...data.employees, ...office.agents];
  const selected = data.tasks.find((task) => task.id === openTaskId);
  const files = data.tasks.filter((task) => task.status === "done");
  const accountant = data.employees.find((employee) => employee.role === "Accountant");
  const guard = !onLeave(data.leaves) && data.employees.find((employee) => employee.guard && !onLeave(data.leaves, employee.id));
  const balance = balanceOf(data.ledger);
  const [activeAssignee, setActiveAssignee] = useState("");
  const activePerson = office.agents.some((person) => person.id === (activeAssignee || personOptions[0]?.id));
  const modelPhases = { work: t("काम", "Work"), routing: t("काम बाँटना", "Routing"), review: t("समीक्षा", "Review") };
  const modelStatuses = { trying: t("कोशिश जारी", "Trying"), failed: t("असफल", "Failed"), done: t("पूरा", "Done") };
  const statuses = {
    queued: t("सौंपा गया", "Assigned"), working: t("काम चल रहा है", "In progress"),
    done: t("पूरा हुआ", "Completed"), failed: t("दोबारा कोशिश करें", "Needs retry"),
  };
  const send: Action = async (payload) => {
    setError("");
    try {
      if (payload.action === "company") {
        const company = await api.rename(String(payload.name));
        onSaved(company.name);
      } else {
        await api.changeBusiness(payload);
        onSaved();
      }
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  };

  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenTaskId(null);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selected, setOpenTaskId]);

  const open = (task: Task) => {
    setOpenTaskId(task.id);
    if (!task.openedAt) void send({ action: "open", id: task.id });
  };

  const sections: [Section, string][] = [
    ["desk", t("बॉस की मेज़", "Boss desk")], ["tasks", t("काम", "Tasks")], ["customers", t("ग्राहक", "Customers")],
    ["people", t("कर्मचारी", "Staff")], ["aura", "Aura"], ["cafe", t("कैफ़े", "Café")], ["calendar", t("छुट्टी और गाड़ी", "Leave and cars")],
  ];

  return (
    <main className="editor business">
      <div className="editor-head"><h2>{office.name}</h2></div>
      <nav className="business-nav" aria-label={t("ऑफिस प्रबंधन", "Office management")}>
        {sections.map(([id, name]) => <button key={id} className={section === id ? "on" : "ghost"} aria-current={section === id ? "page" : undefined} onClick={() => { setSection(id); setError(""); }}>{name}</button>)}
      </nav>
      {error && <p className="error" role="alert">{error}</p>}
      {section === "desk" && <div className="business-grid">
        <Box title={t("कंपनी और बॉस", "Company and boss")}>
          <Form key={office.name} action="company" send={send} label={t("कंपनी का नाम सेव करें", "Save company name")}>
            <Field name="name" label={t("कंपनी का नाम", "Company name")} value={office.name} />
          </Form>
          <Form key={data.boss} action="boss" send={send} label={t("बॉस का नाम सेव करें", "Save boss name")}>
            <Field name="name" label={t("बॉस का नाम", "Boss name")} value={data.boss} />
          </Form>
          <p>{t("गेट पर सुरक्षा", "Gate security")} · {(guard ? guard.name : undefined) ?? t("गार्ड उपलब्ध नहीं", "No guard on duty")}</p>
          {onLeave(data.leaves) && <p>{t("आज ऑफिस बंद है।", "The office is closed today.")}</p>}
        </Box>
        <Box title={t("मेज़ पर आई फ़ाइलें", "Files on the desk")}>
          {!files.length && <p className="hint">{t("पूरा हुआ काम यहाँ आएगा।", "Completed work will arrive here.")}</p>}
          {files.map((task) => <button key={task.id} className="ghost file-link" onClick={() => open(task)}>
            <span className="file-icon" aria-hidden="true">▤</span>
            <span className="file-title">{task.title}<small>{task.assigneeName}</small></span>
            {!task.openedAt && <span className="file-new">{t("नई", "New")}</span>}
          </button>)}
        </Box>
      </div>}
      {section === "tasks" && <div className="business-grid">
        <Box title={t("काम सौंपें", "Assign work")}>
          {personOptions.length > 0 ? <Form action="task" send={send} label={t("काम सौंपें", "Assign task")}>
            <Field name="title" label={t("काम का नाम", "Task title")} />
            <Field name="brief" label={t("निर्देश", "Instructions")} area />
            <label>{t("किसे दें", "Assignee")}<select name="assigneeId" value={activeAssignee || personOptions[0]?.id} onChange={(event) => setActiveAssignee(event.target.value)} required>{personOptions.map((person) => <option key={person.id} value={person.id}>{person.name} · {"providerId" in person ? "AI" : t("कर्मचारी", "Staff")}</option>)}</select></label>
            <label>{t("ग्राहक", "Customer")}<select name="customerId"><option value="">{t("कोई ग्राहक नहीं", "No customer")}</option>{data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}</select></label>
            {activePerson && data.customers.length > 0 && <label className="check"><input name="shareNotes" type="checkbox" />{t("चुने हुए ग्राहक के नोट NVIDIA को भेजें", "Send the selected customer’s notes to NVIDIA")}</label>}
          </Form> : <p>{t("पहले टीम में AI एजेंट या कर्मचारी जोड़ें।", "Add an AI agent or staff member first.")}</p>}
        </Box>
        <Box title={t("काम की स्थिति", "Task status")}>
          {data.tasks.map((task) => <article className="record" key={task.id}>
            <strong>{task.title}</strong><div className="task-meta"><span>{task.assigneeName}</span><span className="task-status" data-status={task.status}>{statuses[task.status]}</span></div>
            {task.error && <span className="error">{task.error}</span>}
            {!!task.activity.length && <details><summary>{t("मॉडल की गतिविधि", "Model activity")}</summary><ul>{task.activity.map((event, index) => <li key={index}>{modelPhases[event.phase]} · {event.model} · {modelStatuses[event.status]}</li>)}</ul></details>}
            {task.status === "done" && <button className="ghost" onClick={() => open(task)}>{t("फ़ाइल खोलें", "Open file")}</button>}
            {task.assigneeKind === "ai" && (task.status === "queued" || task.status === "failed") && <button onClick={() => void send({ action: "start", id: task.id })}>{t("AI से काम शुरू कराएँ", "Start AI task")}</button>}
            {task.assigneeKind === "employee" && task.status === "queued" && <Form action="complete" send={send} extra={{ id: task.id }} label={t("फ़ाइल मेज़ पर भेजें", "Deliver file to desk")}>
              <Field name="result" label={t("काम का नतीजा", "Completed work")} area />
            </Form>}
          </article>)}
        </Box>
      </div>}
      {section === "customers" && <div className="business-grid">
        <Box title={t("ग्राहक जोड़ें", "Add customer")}>
          <Form action="customer" send={send} label={t("ग्राहक सेव करें", "Save customer")}>
            <Field name="name" label={t("नाम", "Name")} /><Field name="contact" label={t("संपर्क", "Contact")} optional />
            <Field name="notes" label={t("नोट्स", "Notes")} optional area />
          </Form>
        </Box>
        <Box title={t("ग्राहक रिकॉर्ड", "Customer records")}>
          {data.customers.map((customer) => <article className="record" key={customer.id}>
            <strong>{customer.name}</strong><span>{customer.contact}</span><p>{customer.notes}</p>
            {editingCustomer === customer.id ? <Form action="customer" extra={{ id: customer.id }} send={async (payload) => {
              if (!await send(payload)) return false;
              setEditingCustomer(null);
              return true;
            }} label={t("सेव करें", "Save")}>
              <Field name="name" label={t("नाम", "Name")} value={customer.name} />
              <Field name="contact" label={t("संपर्क", "Contact")} value={customer.contact} optional />
              <Field name="notes" label={t("नोट्स", "Notes")} value={customer.notes} optional area />
              <button type="button" className="ghost" onClick={() => setEditingCustomer(null)}>{t("रद्द करें", "Cancel")}</button>
            </Form> : <button className="ghost" onClick={() => setEditingCustomer(customer.id)}>{t("बदलें", "Edit")}</button>}
          </article>)}
        </Box>
      </div>}
      {section === "people" && <div className="business-grid">
        <Box title={t("कर्मचारी जोड़ें", "Add staff member")}>
          <Form action="employee" send={send} extra={employeeRole === "staff" ? {} : { role: employeeRole, guard: employeeRole === "Security" }} label={t("कर्मचारी सेव करें", "Save staff member")}>
            <Field name="name" label={t("कर्मचारी का नाम", "Staff name")} />
            <label>{t("पद का प्रकार", "Role type")}<select value={employeeRole} onChange={(event) => setEmployeeRole(event.target.value)}>
              <option value="staff">{t("अन्य पद", "Other role")}</option><option value="Accountant">{t("अकाउंटेंट", "Accountant")}</option><option value="Security">{t("सिक्योरिटी गार्ड", "Security guard")}</option>
            </select></label>
            {employeeRole === "staff" && <Field name="role" label={t("पद", "Role")} />}
          </Form>
        </Box>
        <Box title={t("कर्मचारी रजिस्टर", "Staff register")}>
          {data.employees.map((person) => <article className="record" key={person.id}>
            <strong>{person.name}</strong><span>{person.role} {onLeave(data.leaves, person.id) ? t("· छुट्टी पर", "· On leave") : ""}</span>
            <button className="ghost" onClick={() => void send({ action: "guard", id: person.id })}>{person.guard ? t("गेट की ड्यूटी हटाएँ", "Remove gate duty") : t("गेट पर ड्यूटी दें", "Assign gate duty")}</button>
          </article>)}
        </Box>
      </div>}
      {section === "aura" && <div className="business-grid">
        <Box title={t("Aura कंपनी खाता", "Aura company account")}>
          <strong className="aura-balance">{inr(balance)}</strong>
          <span>{t("कुल दर्ज कमाई", "Recorded earnings")} · {inr(data.ledger.reduce((sum, entry) => sum + (entry.kind === "income" ? entry.amount : 0), 0))}</span>
          <span>{t("अकाउंटेंट", "Accountant")} · {accountant?.name ?? t("तय नहीं", "Unassigned")}</span>
          <p className="hint">{t("बैंक या UPI में हो चुके भुगतान का रेफ़रेंस यहाँ दर्ज करें। कैफ़े के ऑर्डर सीधे इस बही में कटते हैं।", "Enter a reference for salary paid through your bank or UPI. Café orders debit this ledger.")}</p>
          <Form action="ledger" send={send} extra={{ kind }} label={t("लेनदेन दर्ज करें", "Record transaction")}>
            <label>{t("लेनदेन का प्रकार", "Transaction type")}<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="income">{t("कंपनी की कमाई", "Company earnings")}</option><option value="funds">{t("खाते में जमा", "Funds added")}</option><option value="salary">{t("दी गई सैलरी", "Salary paid")}</option></select></label>
            {kind === "salary" ? <label>{t("कर्मचारी", "Employee")}<select name="employeeId" required><option value="">{t("कर्मचारी चुनें", "Choose employee")}</option>{data.employees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label> : <Field name="name" label={t("लेनदेन का विवरण", "Transaction description")} />}
            <Field name="amount" label={t("रकम ₹", "Amount ₹")} type="number" />
            <Field name="reference" label={t("पेमेंट रेफ़रेंस", "Payment reference")} optional={kind !== "salary"} />
          </Form>
        </Box>
        <Box title={t("Aura बही", "Aura ledger")}>
          {data.ledger.map((entry) => <article key={entry.id} className="record">
            <strong>{entry.kind === "salary" || entry.kind === "cafe" ? "−" : "+"}{inr(entry.amount)} · {entry.label}</strong>
            <small>{indiaDate(entry.createdAt)} {entry.reference && `· ${entry.reference}`}</small>
          </article>)}
        </Box>
      </div>}
      {section === "cafe" && <div className="business-grid">
        <Box title={t("कैफ़े मेनू में जोड़ें", "Add to café menu")}>
          <Form action="menu" send={send} label={t("मेनू में सेव करें", "Save menu item")}>
            <Field name="name" label={t("खाने का नाम", "Food name")} />
            <Field name="amount" label={t("कीमत ₹ (मुफ़्त के लिए 0)", "Price ₹ (0 for free)")} type="number" />
          </Form>
        </Box>
        <Box title={t("कैफ़े मेनू", "Café menu")}>
          {data.menu.map((item) => <article key={item.id} className="record">
            <strong>{item.name} · {item.price ? inr(item.price) : t("मुफ़्त", "Free")}</strong>
            <button disabled={!item.active || ordering} onClick={async () => {
              setOrdering(true);
              try { await send({ action: "order", id: item.id }); } finally { setOrdering(false); }
            }}>{t("Aura से ऑर्डर दर्ज करें", "Record order in Aura")}</button>
            <details><summary>{t("कीमत और उपलब्धता बदलें", "Edit price and availability")}</summary><MenuPrice item={item} send={send} /></details>
          </article>)}
        </Box>
      </div>}
      {section === "calendar" && <div className="business-grid">
        <Box title={t("छुट्टी और बीमारी", "Holiday and sick leave")}>
          <Form action="leave" send={send} label={t("छुट्टी सेव करें", "Save leave")}>
            <label>{t("किसकी छुट्टी", "Who is on leave")}<select name="personId"><option value="">{t("पूरा ऑफिस", "Whole office")}</option>{personOptions.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
            <label>{t("छुट्टी का प्रकार", "Leave type")}<select name="kind"><option value="holiday">{t("छुट्टी", "Holiday")}</option><option value="sick">{t("बीमारी", "Sick leave")}</option></select></label>
            <div className="row2"><Field name="from" label={t("से (IST)", "From (IST)")} type="date" /><Field name="to" label={t("तक (IST)", "To (IST)")} type="date" /></div>
          </Form>
          {data.leaves.map((entry) => <article className="record" key={entry.id}><strong>{entry.personId ? entry.name : t("पूरा ऑफिस", "Whole office")}</strong><span>{entry.kind === "sick" ? t("बीमारी", "Sick leave") : t("छुट्टी", "Holiday")} · {entry.from} → {entry.to}</span><button className="ghost" onClick={() => void send({ action: "cancelLeave", id: entry.id })}>{t("छुट्टी रद्द करें", "Cancel leave")}</button></article>)}
        </Box>
        <Box title={t("ऑफिस की गाड़ियाँ", "Office cars")}>
          <Form action="car" send={send} label={t("गाड़ी जोड़ें", "Add car")}><Field name="name" label={t("गाड़ी का नाम", "Car name")} /><Field name="plate" label={t("रजिस्ट्रेशन नंबर", "Registration number")} /></Form>
          {!!data.cars.length && <Form action="trip" send={send} label={t("गाड़ी बुक करें", "Book car")}>
            <label>{t("गाड़ी", "Car")}<select name="carId">{data.cars.map((car) => <option key={car.id} value={car.id}>{car.name} · {car.plate}</option>)}</select></label>
            <Field name="purpose" label={t("यात्रा का काम", "Trip purpose")} />
            <div className="row2"><Field name="from" label={t("से (IST)", "From (IST)")} type="date" /><Field name="to" label={t("तक (IST)", "To (IST)")} type="date" /></div>
          </Form>}
          {data.trips.map((trip) => <article className="record" key={trip.id}><strong>{data.cars.find((car) => car.id === trip.carId)?.name} · {trip.purpose}</strong><span>{trip.from} → {trip.to}</span></article>)}
        </Box>
      </div>}
      {selected && <div className="modal-back" onClick={() => setOpenTaskId(null)}>
        <article className="modal task-file" role="dialog" aria-modal="true" aria-label={selected.title} onClick={(event) => event.stopPropagation()}>
          <header className="editor-head"><h3>📄 {selected.title}</h3><button autoFocus className="ghost" onClick={() => setOpenTaskId(null)}>{t("बंद करें", "Close")}</button></header>
          <span>{selected.assigneeName} · {selected.completedAt && indiaDate(selected.completedAt)}</span>
          <Markdown text={selected.result ?? ""} />
          {selected.reviews.map((review) => <details key={review.model}><summary>{t("समीक्षा", "Review")} · {review.model}</summary><Markdown text={review.text} /></details>)}
        </article>
      </div>}
    </main>
  );
}
