import Stripe from "stripe";

let _stripe: Stripe | null = null;

export const stripe = new Proxy({} as Stripe, {
  get(_, prop) {
    if (!_stripe) {
      _stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    }
    return (_stripe as unknown as Record<string | symbol, unknown>)[prop];
  },
});

/**
 * Whether cards can be charged. A practice ("test") key on the live site would
 * turn real customers' cards away, so there it counts as not ready.
 */
export function cardPaymentsReady(): boolean {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  if (!key) return false;
  return /^(sk|rk)_live_/.test(key) || process.env.VERCEL_ENV !== "production";
}
