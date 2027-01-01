"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { getCurrentUser, requireAdmin } from "@/lib/current-user";

export type GiftCard = {
  id: string;
  code: string;
  amount_cents: number;
  balance_cents: number;
  purchased_by: string | null;
  recipient_email: string | null;
  message: string | null;
  expires_at: string | null;
  created_at: string;
};

// ─── Client ──────────────────────────────────────────────────────────────────

export async function getMyGiftCards() {
  const supabase = supabaseAdmin();
  const user = await getCurrentUser();
  if (!user) return { data: [] };

  const { data } = await supabase
    .from("gift_cards")
    .select("id, code, amount_cents, balance_cents, recipient_email, message, expires_at, created_at")
    .eq("purchased_by", user.id)
    .order("created_at", { ascending: false });

  return { data: (data ?? []) as GiftCard[] };
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function getAllGiftCards(filters: { search?: string } = {}) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  let query = supabase
    .from("gift_cards")
    .select("id, code, amount_cents, balance_cents, purchased_by, recipient_email, message, expires_at, created_at, clients(id, full_name)")
    .order("created_at", { ascending: false })
    .limit(50);

  if (filters.search) {
    query = query.ilike("code", `%${filters.search}%`);
  }

  const { data } = await query;
  return {
    data: (data ?? []) as unknown as Array<GiftCard & {
      clients: { id: string; full_name: string } | null;
    }>,
  };
}

export async function adjustGiftCardBalance(id: string, newBalance: number) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("gift_cards")
    .update({ balance_cents: Math.max(0, newBalance) })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/gift-cards");
  return { success: true };
}
