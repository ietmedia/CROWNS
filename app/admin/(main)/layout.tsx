export const dynamic = "force-dynamic";

import { auth } from "@clerk/nextjs/server";
import { Figtree } from "next/font/google";
import { redirect } from "next/navigation";
import { getIsAdmin } from "@/lib/current-user";
import AdminTopNav from "@/components/layout/AdminTopNav";

// Close match for the typeface Ashley is used to in Vagaro.
const figtree = Figtree({ subsets: ["latin"], variable: "--font-admin", display: "swap" });

export default async function AdminMainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/admin/login");
  }

  if (!(await getIsAdmin())) {
    // Redirect to the site root, not /admin/login: the login page bounces any
    // active Clerk session straight back here, which would loop.
    redirect("/");
  }

  return (
    <div className={`${figtree.variable} admin-light flex flex-col min-h-screen`}>
      <AdminTopNav />
      <main className="flex-1 mx-2 mb-2 p-4 sm:p-6 rounded-2xl bg-surface text-text-primary min-w-0">
        {children}
      </main>
    </div>
  );
}
