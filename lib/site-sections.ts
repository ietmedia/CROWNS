import "server-only";
import { supabaseAdmin } from "@/lib/supabase";

export type SiteSections = { shop: boolean; concierge: boolean };

/** Which optional customer pages are ready, so menus never link to an empty one. */
export async function getSiteSections(): Promise<SiteSections> {
  const { data } = await supabaseAdmin()
    .from("shop_products")
    .select("id")
    .eq("is_active", true)
    .neq("category", "package")
    .limit(1);
  return { shop: Boolean(data?.length), concierge: Boolean(process.env.ANTHROPIC_API_KEY) };
}
