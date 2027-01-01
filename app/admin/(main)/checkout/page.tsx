import { getCheckoutPage } from "@/actions/checkout";
import { getMemberships } from "@/actions/memberships";
import { getPackages } from "@/actions/shop";
import CheckoutForm from "@/components/admin/CheckoutForm";
import PaymentsList from "@/components/admin/PaymentsList";

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; item?: string }>;
}) {
  const { kind, item } = await searchParams;
  const [{ payments, error, cardReady, emailReady }, packages, { data: plans }] = await Promise.all([
    getCheckoutPage(),
    getPackages(),
    getMemberships(),
  ]);

  return (
    <div className="max-w-5xl">
      <div className="mb-6">
        <h1 className="font-display text-4xl text-text-primary mb-1">Checkout</h1>
        <p className="text-text-muted text-sm">Take payment for a package, membership, gift card or anything else.</p>
      </div>

      {!cardReady && (
        <p role="status" className="rounded-xl border border-warning/40 bg-warning/10 text-text-primary text-sm px-4 py-3 mb-6">
          Card payments turn on once the Stripe sign-up is finished. You can record cash and other payments now.
        </p>
      )}

      <CheckoutForm
        // A new link from another page starts a fresh form.
        key={`${kind ?? ""}-${item ?? ""}`}
        packages={packages.map(({ id, name, price_cents }) => ({ id, name, price_cents }))}
        plans={plans
          .filter((p) => p.is_active)
          .map(({ id, name, price_cents, billing_interval }) => ({ id, name, price_cents, billing_interval }))}
        cardReady={cardReady}
        emailReady={emailReady}
        startKind={kind}
        startItem={item}
      />

      <h2 className="font-display text-2xl text-text-primary mt-10 mb-3">Recent payments</h2>
      {error ? (
        <p className="text-error text-sm">Payments didn&rsquo;t load. Refresh the page to try again.</p>
      ) : (
        <PaymentsList payments={payments} emailReady={emailReady} />
      )}
    </div>
  );
}
