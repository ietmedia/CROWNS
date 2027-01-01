import Link from "next/link";
import { getMemberships, getAdminClientMemberships } from "@/actions/memberships";
import { getPackages } from "@/actions/shop";
import PackagesAdmin from "@/components/admin/PackagesAdmin";
import MembersList from "@/components/admin/MembersList";
import MembershipsAdmin from "@/components/admin/MembershipsAdmin";

export default async function MembershipsAdminPage() {
  const [{ data: memberships }, { data: subscribers }, packages] = await Promise.all([
    getMemberships(),
    getAdminClientMemberships(),
    getPackages(),
  ]);

  const activeCount = subscribers.filter((s) => s.status !== "cancelled").length;

  return (
    <div className="max-w-5xl">
      <div className="mb-8">
        <h1 className="font-display text-4xl text-text-primary mb-1">Memberships &amp; Packages</h1>
        <p className="text-text-muted text-sm">
          Customers see that these are available and customized in person, never the prices.
        </p>
      </div>

      <PackagesAdmin packages={packages} />

      <div className="flex items-center justify-between gap-4">
        <h2 className="font-display text-2xl text-text-primary">Memberships</h2>
        <Link href="/admin/checkout?kind=membership" className="text-gold text-sm font-medium">
          Start a membership
        </Link>
      </div>
      <p className="text-text-muted text-sm mb-3">
        {memberships.length} saved · {activeCount} active {activeCount === 1 ? "member" : "members"}
      </p>
      <MembershipsAdmin initialMemberships={memberships} />

      {subscribers.length > 0 && (
        <>
          <h2 className="font-display text-2xl text-text-primary mt-8 mb-3">Members</h2>
          <MembersList members={subscribers} />
        </>
      )}
    </div>
  );
}
