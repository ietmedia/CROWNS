"use client";

import { useRef, useState, useTransition } from "react";
import { searchClients } from "@/actions/admin";
import { createCharge, type ChargeInput } from "@/actions/checkout";
import PaymentLink from "@/components/admin/PaymentLink";
import { KIND_LABEL, METHOD_LABEL, type PaymentKind, type PaymentMethod } from "@/lib/payment-types";

type Client = { id: string; full_name: string; email: string; phone: string | null };
type Saved = { id: string; name: string; price_cents: number; billing_interval?: string };

const KINDS = Object.keys(KIND_LABEL) as PaymentKind[];
const input =
  "mt-1 w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm focus:outline-none focus:ring-1 focus:ring-gold";
const label = "block text-text-secondary text-xs";
const pill = (on: boolean) =>
  `px-4 py-1.5 rounded-full text-xs font-medium border transition-colors ${
    on ? "bg-accent text-accent-foreground border-accent" : "border-border-light text-text-secondary hover:border-gold"
  }`;
const dollars = (cents: number) => (cents / 100).toFixed(2);

export default function CheckoutForm({
  packages,
  plans,
  cardReady,
  emailReady,
  startKind,
  startItem,
}: {
  packages: Saved[];
  plans: Saved[];
  cardReady: boolean;
  emailReady: boolean;
  startKind?: string;
  startItem?: string;
}) {
  const firstKind = KINDS.find((k) => k === startKind) ?? "package";
  const firstItem = (firstKind === "membership" ? plans : packages).find((i) => i.id === startItem);

  const [kind, setKind] = useState<PaymentKind>(firstKind);
  const [itemId, setItemId] = useState(firstItem?.id ?? "");
  const [description, setDescription] = useState(firstItem?.name ?? "");
  const [amount, setAmount] = useState(firstItem ? dollars(firstItem.price_cents) : "");
  const [interval, setBillingInterval] = useState(firstItem?.billing_interval ?? "monthly");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [message, setMessage] = useState("");
  const [method, setMethod] = useState<PaymentMethod>(cardReady ? "card" : "cash");

  const [client, setClient] = useState<Client | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Client[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef("");

  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ id: string; link: string | null; canEmail: boolean } | null>(null);
  const [isPending, startTransition] = useTransition();

  const saved = kind === "package" ? packages : kind === "membership" ? plans : [];

  function pickKind(next: PaymentKind) {
    setKind(next);
    setItemId("");
    setDescription("");
    setAmount("");
    if (next !== "gift_card" && method === "free") setMethod(cardReady ? "card" : "cash");
  }

  function pickItem(id: string) {
    const item = saved.find((s) => s.id === id);
    setItemId(id);
    setDescription(item?.name ?? "");
    setAmount(item ? dollars(item.price_cents) : "");
    if (item?.billing_interval) setBillingInterval(item.billing_interval);
  }

  function search(q: string) {
    setQuery(q);
    latest.current = q;
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) return setResults(null);
    timer.current = setTimeout(async () => {
      const found = await searchClients(q);
      if (latest.current === q) setResults(found);
    }, 250);
  }

  function pickClient(c: Client) {
    setClient(c);
    setEmail(c.email ?? "");
    setResults(null);
    setQuery("");
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const data: ChargeInput = {
      clientId: isNew ? null : (client?.id ?? null),
      name: isNew ? name : "",
      email: isNew || client ? email : "",
      kind,
      description,
      amountCents: Math.round(parseFloat(amount || "0") * 100),
      interval,
      membershipId: kind === "membership" && itemId ? itemId : null,
      recipientEmail,
      message,
      method,
    };
    startTransition(async () => {
      const result = await createCharge(data);
      if ("error" in result) setError(result.error);
      else setDone({ ...result, canEmail: emailReady && Boolean(data.email) });
    });
  }

  function startOver() {
    setDone(null);
    setClient(null);
    setName("");
    setEmail("");
    setRecipientEmail("");
    setMessage("");
    pickKind(kind);
  }

  if (done) {
    return (
      <div role="status" className="glass rounded-2xl p-6">
        <h2 className="text-text-primary font-medium text-lg">{done.link ? "Payment link is ready" : "Payment saved"}</h2>
        {done.link ? (
          <>
            <p className="text-text-secondary text-sm mt-1 mb-4">
              Open it here for the client to pay now, or send it to them. It shows as paid below once they pay.
            </p>
            <PaymentLink id={done.id} link={done.link} canEmail={done.canEmail} />
          </>
        ) : (
          <p className="text-text-secondary text-sm mt-1">
            {kind === "gift_card" ? "The gift card code is in the list below." : "It's in the list below."}
          </p>
        )}
        <button type="button" onClick={startOver} className="mt-5 text-gold text-sm font-medium">
          Take another payment
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="glass rounded-2xl p-5 sm:p-6 space-y-6">
      <fieldset>
        <legend className="text-text-primary text-sm font-medium mb-2">What is it for?</legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => pickKind(k)} className={pill(kind === k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-4 mt-4">
          {saved.length > 0 && (
            <label className={label}>
              {kind === "package" ? "Package" : "Membership plan"}
              <select className={input} value={itemId} onChange={(e) => pickItem(e.target.value)}>
                <option value="">Custom</option>
                {saved.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind !== "gift_card" && (
            <label className={label}>
              Name on the receipt
              <input
                className={input}
                required
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          )}
          <label className={label}>
            {kind === "membership" ? "Price each time ($)" : "Amount ($)"}
            <input
              className={input}
              type="number"
              inputMode="decimal"
              required
              min={1}
              max={10000}
              step={0.01}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          {kind === "membership" && (
            <label className={label}>
              Charged
              <select className={input} value={interval} onChange={(e) => setBillingInterval(e.target.value)}>
                <option value="monthly">Every month</option>
                <option value="quarterly">Every 3 months</option>
              </select>
            </label>
          )}
          {kind === "gift_card" && (
            <>
              <label className={label}>
                Email the gift card to (optional)
                <input className={input} type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Message (optional)
                <input className={input} maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
              </label>
            </>
          )}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-text-primary text-sm font-medium mb-2">Who is paying?</legend>
        <div className="flex flex-wrap gap-2 mb-4">
          <button type="button" aria-pressed={!isNew} onClick={() => { setIsNew(false); setEmail(client?.email ?? ""); }} className={pill(!isNew)}>
            A client
          </button>
          <button type="button" aria-pressed={isNew} onClick={() => { setIsNew(true); setEmail(""); }} className={pill(isNew)}>
            Someone new
          </button>
        </div>
        {isNew || client ? (
          <div className="grid sm:grid-cols-2 gap-4">
            {isNew ? (
              <label className={label}>
                Name
                <input className={input} required value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            ) : (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border-gold px-3 py-2">
                <div className="min-w-0">
                  <p className="text-text-primary text-sm font-medium truncate">{client?.full_name}</p>
                  <p className="text-text-muted text-xs">{client?.phone ?? "No phone saved"}</p>
                </div>
                <button type="button" onClick={() => { setClient(null); setEmail(""); }} className="text-gold text-xs font-medium py-1">
                  Change
                </button>
              </div>
            )}
            <label className={label}>
              Email for the receipt{kind === "membership" && isNew ? "" : " (optional)"}
              <input
                className={input}
                type="email"
                required={kind === "membership" && isNew}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
          </div>
        ) : (
          <div className="relative sm:max-w-md">
            <input
              className={input}
              aria-label="Find a client"
              placeholder="Search by name, email or phone"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {results && (
              <div className="absolute z-10 mt-1 w-full bg-surface rounded-lg border border-border-light overflow-hidden shadow-lg">
                {results.length === 0 && <p className="px-3 py-2.5 text-text-muted text-sm">No one found.</p>}
                {results.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => pickClient(c)}
                    className="block w-full text-left px-3 py-2.5 hover:bg-surface-elevated"
                  >
                    <span className="block text-text-primary text-sm">{c.full_name}</span>
                    <span className="block text-text-muted text-xs">{[c.email, c.phone].filter(Boolean).join(" · ")}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="text-text-primary text-sm font-medium mb-2">How are they paying?</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(METHOD_LABEL) as PaymentMethod[])
            .filter((m) => (m !== "card" || cardReady) && (m !== "free" || kind === "gift_card"))
            .map((m) => (
              <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)} className={pill(method === m)}>
                {METHOD_LABEL[m]}
              </button>
            ))}
        </div>
        {kind === "membership" && (
          <p className="text-text-muted text-xs mt-3">
            {method === "card"
              ? "Their card is charged today and again each time, until you or the client cancels."
              : "Nothing is charged on its own. Record each new payment on the Memberships page."}
          </p>
        )}
      </fieldset>

      {error && (
        <p role="alert" className="text-error text-sm">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        className="bg-accent text-accent-foreground rounded-full px-6 py-2.5 text-sm font-medium hover:bg-gold-light transition-colors disabled:opacity-50"
      >
        {isPending ? "Saving…" : method === "card" ? "Make payment link" : "Save payment"}
      </button>
    </form>
  );
}
