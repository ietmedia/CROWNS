export const dynamic = "force-dynamic";

import { redirect } from "next/navigation";
import { getIsAdmin } from "@/lib/current-user";

/**
 * Everything a customer uses. The salon owner never belongs here: she books,
 * checks in and sells from the admin, so these pages send her back to it.
 */
export default async function ClientLayout({ children }: { children: React.ReactNode }) {
  if (await getIsAdmin()) redirect("/admin/dashboard");
  return children;
}
