export type PaymentKind = "package" | "membership" | "gift_card" | "other";
export type PaymentMethod = "card" | "cash" | "other" | "free";
export type PaymentStatus = "pending" | "paid" | "cancelled" | "refunded";

export type Payment = {
  id: string;
  client_id: string | null;
  customer_name: string;
  customer_email: string;
  kind: PaymentKind;
  description: string;
  amount_cents: number;
  refunded_cents: number;
  billing_interval: string | null;
  membership_id: string | null;
  recipient_email: string | null;
  message: string | null;
  method: PaymentMethod;
  status: PaymentStatus;
  stripe_session_id: string | null;
  stripe_subscription_id: string | null;
  paid_at: string | null;
  created_at: string;
};

export const PAYMENT_COLUMNS =
  "id, client_id, customer_name, customer_email, kind, description, amount_cents, refunded_cents, billing_interval, membership_id, recipient_email, message, method, status, stripe_session_id, stripe_subscription_id, paid_at, created_at";

export const KIND_LABEL: Record<PaymentKind, string> = {
  package: "Package",
  membership: "Membership",
  gift_card: "Gift card",
  other: "Something else",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  card: "Card",
  cash: "Cash",
  other: "Zelle, Cash App or other",
  free: "Free, from the salon",
};

export const everyInterval = (interval: string | null) =>
  interval === "quarterly" ? "every 3 months" : "every month";

export const money = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
