"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase";

const PRODUCT_COLUMNS =
  "id, name, description, price_cents, category, image_url, stripe_price_id, inventory, is_active, created_at";

export type ShopProduct = {
  id: string;
  name: string;
  description: string | null;
  price_cents: number;
  category: string;
  image_url: string | null;
  stripe_price_id: string | null;
  inventory: number;
  is_active: boolean;
  created_at: string;
};

/** Ashley's packages are priced in person, so only the admin ever sees them. */
export async function getPackages() {
  await requireAdmin();
  const { data } = await supabaseAdmin()
    .from("shop_products")
    .select(PRODUCT_COLUMNS)
    .eq("category", "package")
    .order("name");
  return (data ?? []) as unknown as ShopProduct[];
}

export async function getShopProducts(adminView = false) {
  if (adminView) await requireAdmin();
  const supabase = supabaseAdmin();
  let query = supabase
    .from("shop_products")
    .select(PRODUCT_COLUMNS)
    .neq("category", "package")
    .order("category")
    .order("name");

  if (!adminView) query = query.eq("is_active", true);

  const { data, error } = await query;
  return { data: (data ?? []) as unknown as ShopProduct[], error: error?.message ?? null };
}

export async function createShopProduct(input: {
  name: string;
  description: string;
  price_cents: number;
  category: string;
  stripe_price_id: string;
  inventory: number;
}) {
  await requireAdmin();
  if (!input.name.trim()) return { error: "Name is required." };
  const supabase = supabaseAdmin();
  const { error } = await supabase.from("shop_products").insert([
    {
      name: input.name.trim(),
      description: input.description.trim() || null,
      price_cents: input.price_cents,
      category: input.category,
      stripe_price_id: input.stripe_price_id.trim() || null,
      inventory: input.inventory,
    },
  ]);
  if (error) return { error: error.message };
  revalidatePath("/shop");
  revalidatePath("/admin/shop");
  revalidatePath("/admin/memberships");
  return { success: true };
}

export async function updateShopProduct(id: string, input: {
  name: string;
  description: string;
  price_cents: number;
  category: string;
  stripe_price_id: string;
  inventory: number;
}) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase.from("shop_products").update({
    name: input.name.trim(),
    description: input.description.trim() || null,
    price_cents: input.price_cents,
    category: input.category,
    stripe_price_id: input.stripe_price_id.trim() || null,
    inventory: input.inventory,
  }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/shop");
  revalidatePath("/admin/shop");
  revalidatePath("/admin/memberships");
  return { success: true };
}

export async function toggleShopProductActive(id: string, is_active: boolean) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("shop_products")
    .update({ is_active })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/shop");
  revalidatePath("/admin/shop");
  revalidatePath("/admin/memberships");
  return { success: true };
}
