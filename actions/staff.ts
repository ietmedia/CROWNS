"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase";

export type WeeklyHours = Record<string, [string, string][]>;

export type StaffRow = {
  id: string;
  name: string;
  role: string;
  bio: string | null;
  avatar_url: string | null;
  commission_rate: number;
  is_active: boolean;
  working_hours: WeeklyHours;
  created_at: string;
};

export async function getStaff() {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("staff")
    .select(
      "id, name, role, bio, avatar_url, commission_rate, is_active, working_hours, created_at"
    )
    .order("name");
  return { data: (data ?? []) as unknown as StaffRow[], error: error?.message ?? null };
}

/** Replace a stylist's weekly working hours. `hours` is keyed by JS weekday. */
export async function setStaffHours(id: string, hours: WeeklyHours) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("staff")
    .update({ working_hours: hours })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/staff");
  revalidatePath("/admin/calendar");
  revalidatePath("/book");
  return { success: true };
}

export async function createStaff(input: {
  name: string;
  role: string;
  bio: string;
  commission_rate: number;
}) {
  await requireAdmin();
  if (!input.name.trim()) return { error: "Name is required." };
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("staff")
    .insert([
      {
        name: input.name.trim(),
        role: input.role,
        bio: input.bio.trim() || null,
        commission_rate: input.commission_rate,
      },
    ])
    .select("id")
    .single();
  if (error || !data) return { error: error?.message ?? "Failed to add staff." };
  revalidatePath("/admin/staff");
  return { success: true, id: (data as { id: string }).id };
}

export async function updateStaff(
  id: string,
  input: {
    name: string;
    role: string;
    bio: string;
    commission_rate: number;
  }
) {
  await requireAdmin();
  if (!input.name.trim()) return { error: "Name is required." };
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("staff")
    .update({
      name: input.name.trim(),
      role: input.role,
      bio: input.bio.trim() || null,
      commission_rate: input.commission_rate,
    })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/staff");
  return { success: true };
}

export async function toggleStaffActive(id: string, is_active: boolean) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("staff")
    .update({ is_active })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/staff");
  return { success: true };
}

export async function updateStaffAvatar(id: string, avatar_url: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("staff")
    .update({ avatar_url })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/staff");
  return { success: true };
}

const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

/** Uploads an avatar to the `avatars` bucket and sets it on the staff row. */
export async function uploadStaffAvatar(id: string, formData: FormData) {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "No file provided." };
  if (!AVATAR_TYPES.includes(file.type)) return { error: "Please upload an image file." };
  if (file.size > 5 * 1024 * 1024) return { error: "Image must be under 5MB." };

  const supabase = supabaseAdmin();
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const key = `${id}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(key, file, { contentType: file.type, upsert: false });
  if (uploadError) return { error: "Upload failed. Try again." };

  const { data: pub } = supabase.storage.from("avatars").getPublicUrl(key);
  const url = pub.publicUrl;

  const result = await updateStaffAvatar(id, url);
  if (result.error) return { error: result.error };
  return { url };
}
