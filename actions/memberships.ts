"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase";
import { getCurrentUser, requireAdmin } from "@/lib/current-user";
import { stopSubscription } from "@/lib/payments";

export type Membership = {
  id: string;
  name: string;
  slug: string;
  description: string;
  price_cents: number;
  billing_interval: string;
  features: string[];
  stripe_price_id: string | null;
  is_active: boolean;
  created_at: string;
};

export type ClientMembership = {
  id: string;
  client_id: string;
  membership_id: string | null;
  plan_name: string | null;
  stripe_subscription_id: string | null;
  status: string;
  started_at: string;
  next_billing_date: string | null;
  memberships: Membership | null;
};

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function getMemberships() {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("memberships")
    .select("id, name, slug, description, price_cents, billing_interval, features, stripe_price_id, is_active, created_at")
    .order("price_cents");
  return { data: (data ?? []) as unknown as Membership[], error: error?.message ?? null };
}

export async function createMembership(input: {
  name: string;
  slug: string;
  description: string;
  price_cents: number;
  billing_interval: string;
  features: string[];
  stripe_price_id: string;
}) {
  await requireAdmin();
  if (!input.name.trim()) return { error: "Name is required." };
  if (!input.slug.trim()) return { error: "Slug is required." };
  const supabase = supabaseAdmin();
  const { error } = await supabase.from("memberships").insert([
    {
      name: input.name.trim(),
      slug: input.slug.trim().toLowerCase().replace(/\s+/g, "-"),
      description: input.description.trim(),
      price_cents: input.price_cents,
      billing_interval: input.billing_interval,
      features: input.features.filter(Boolean),
      stripe_price_id: input.stripe_price_id.trim() || null,
    },
  ]);
  if (error) return { error: error.message };
  revalidatePath("/admin/memberships");
  return { success: true };
}

export async function updateMembership(id: string, input: {
  name: string;
  description: string;
  price_cents: number;
  billing_interval: string;
  features: string[];
  stripe_price_id: string;
}) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase.from("memberships").update({
    name: input.name.trim(),
    description: input.description.trim(),
    price_cents: input.price_cents,
    billing_interval: input.billing_interval,
    features: input.features.filter(Boolean),
    stripe_price_id: input.stripe_price_id.trim() || null,
  }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/memberships");
  return { success: true };
}

export async function toggleMembershipActive(id: string, is_active: boolean) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("memberships")
    .update({ is_active })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/memberships");
  return { success: true };
}

export async function getAdminClientMemberships() {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("client_memberships")
    .select("id, client_id, membership_id, plan_name, price_cents, billing_interval, stripe_subscription_id, status, started_at, next_billing_date, memberships(id, name, price_cents), clients(id, full_name, email)")
    .order("started_at", { ascending: false })
    .limit(50);
  return { data: (data ?? []) as unknown as Array<{
    id: string;
    client_id: string;
    plan_name: string | null;
    price_cents: number | null;
    billing_interval: string | null;
    stripe_subscription_id: string | null;
    status: string;
    started_at: string;
    next_billing_date: string | null;
    memberships: { id: string; name: string; price_cents: number } | null;
    clients: { id: string; full_name: string; email: string } | null;
  }>, error: error?.message ?? null };
}

/** Ends a membership and, when a card is being charged for it, stops the charges first. */
async function endMembership(id: string, clientId?: string) {
  const supabase = supabaseAdmin();
  let find = supabase.from("client_memberships").select("id, stripe_subscription_id").eq("id", id);
  if (clientId) find = find.eq("client_id", clientId);
  const { data } = await find.maybeSingle();
  if (!data) return { error: "That membership wasn't found." };
  if (!(await stopSubscription(data.stripe_subscription_id))) {
    return { error: `The card charges didn't stop, so nothing was cancelled. Please try again${clientId ? " or call 470-495-8894" : ""}.` };
  }
  const { error } = await supabase
    .from("client_memberships")
    .update({ status: "cancelled", next_billing_date: null })
    .eq("id", id);
  return error ? { error: error.message } : { success: true };
}

export async function cancelClientMembership(id: string) {
  await requireAdmin();
  const result = await endMembership(id);
  revalidatePath("/admin/memberships");
  return result;
}

// ─── Client ───────────────────────────────────────────────────────────────────

export async function getMyMembership() {
  const supabase = supabaseAdmin();
  const user = await getCurrentUser();
  if (!user) return { data: null, error: "Not authenticated." };

  const { data, error } = await supabase
    .from("client_memberships")
    .select("id, membership_id, plan_name, stripe_subscription_id, status, started_at, next_billing_date, memberships(id, name, slug, description, price_cents, billing_interval, features)")
    .eq("client_id", user.id)
    .in("status", ["active", "past_due"])
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return { data: data as unknown as ClientMembership | null, error: error?.message ?? null };
}

export async function cancelMyMembership(id: string) {
  const user = await getCurrentUser();
  if (!user) return { error: "Not authenticated." };
  const result = await endMembership(id, user.id);
  revalidatePath("/my-membership");
  return result;
}
