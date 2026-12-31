export const dynamic = "force-dynamic";

import Link from "next/link";
import { getMyMembership, cancelMyMembership } from "@/actions/memberships";
import MembershipPortal from "@/components/client/MembershipPortal";

export default async function MyMembershipPage() {
  const { data: current } = await getMyMembership();

  return (
    <div className="min-h-screen bg-background">
      {/* Simple nav */}
      <header className="border-b border-border px-6 py-4 flex items-center gap-4">
        <Link href="/" className="text-text-muted text-sm hover:text-text-secondary transition-colors">
          ← Home
        </Link>
        <span className="font-display text-lg text-gradient-gold">Crowns Enchanted</span>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12">
        <div className="mb-8">
          <h1 className="font-display text-4xl text-text-primary mb-2">Memberships</h1>
          <p className="text-text-muted">Ongoing care for your crown, planned with Ashley</p>
        </div>

        <MembershipPortal
          currentMembership={current}
          cancelFn={cancelMyMembership}
        />
      </main>
    </div>
  );
}
