"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase";

export type ServiceRow = {
  id: string;
  name: string;
  category: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
  deposit_cents: number;
  image_urls: string[];
  image_keys: string[];
  is_active: boolean;
  online_booking_enabled: boolean;
  requires_approval: boolean;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  processing_time_minutes: number;
  finishing_time_minutes: number;
  requires_intake: boolean;
  is_addon: boolean;
  price_is_from: boolean;
  created_at: string;
  // Joined (client-side merge in getServices):
  staff_ids: string[];
  addon_ids: string[];
};

export type ServiceInput = {
  name: string;
  category: string;
  description: string;
  duration_minutes: number;
  price_cents: number;
  deposit_cents: number;
  online_booking_enabled: boolean;
  requires_approval: boolean;
  buffer_before_minutes: number;
  buffer_after_minutes: number;
  processing_time_minutes: number;
  finishing_time_minutes: number;
  requires_intake: boolean;
  is_addon: boolean;
  price_is_from: boolean;
};

const SERVICE_COLUMNS =
  "id, name, category, description, duration_minutes, price_cents, deposit_cents, image_urls, image_keys, is_active, online_booking_enabled, requires_approval, buffer_before_minutes, buffer_after_minutes, processing_time_minutes, finishing_time_minutes, requires_intake, is_addon, price_is_from, created_at";

function toRow(input: ServiceInput) {
  return {
    name: input.name.trim(),
    category: input.category.trim() || "Other",
    description: input.description.trim() || null,
    duration_minutes: input.duration_minutes,
    price_cents: input.price_cents,
    deposit_cents: input.deposit_cents,
    online_booking_enabled: input.online_booking_enabled,
    requires_approval: input.requires_approval,
    buffer_before_minutes: Math.max(0, input.buffer_before_minutes | 0),
    buffer_after_minutes: Math.max(0, input.buffer_after_minutes | 0),
    processing_time_minutes: Math.max(0, input.processing_time_minutes | 0),
    finishing_time_minutes: Math.max(0, input.finishing_time_minutes | 0),
    requires_intake: input.requires_intake,
    is_addon: input.is_addon,
    price_is_from: input.price_is_from,
  };
}

export async function getServices() {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const [servicesRes, linkRes, addonRes] = await Promise.all([
    supabase.from("services").select(SERVICE_COLUMNS).order("sort_order", { nullsFirst: false }).order("name"),
    supabase.from("staff_services").select("service_id, staff_id"),
    supabase.from("service_addons").select("service_id, addon_service_id"),
  ]);

  const staffByService = new Map<string, string[]>();
  for (const l of (linkRes.data ?? []) as { service_id: string; staff_id: string }[]) {
    const arr = staffByService.get(l.service_id) ?? [];
    arr.push(l.staff_id);
    staffByService.set(l.service_id, arr);
  }
  const addonsByService = new Map<string, string[]>();
  for (const l of (addonRes.data ?? []) as { service_id: string; addon_service_id: string }[]) {
    const arr = addonsByService.get(l.service_id) ?? [];
    arr.push(l.addon_service_id);
    addonsByService.set(l.service_id, arr);
  }

  const data = ((servicesRes.data ?? []) as unknown as Omit<ServiceRow, "staff_ids" | "addon_ids">[]).map(
    (s) => ({
      ...s,
      staff_ids: staffByService.get(s.id) ?? [],
      addon_ids: addonsByService.get(s.id) ?? [],
    })
  ) as ServiceRow[];

  return { data, error: servicesRes.error?.message ?? null };
}

export async function createService(input: ServiceInput) {
  await requireAdmin();
  if (!input.name.trim()) return { error: "Name is required." };
  const supabase = supabaseAdmin();
  const { data, error } = await supabase
    .from("services")
    .insert([toRow(input)])
    .select("id")
    .single();
  if (error || !data) return { error: error?.message ?? "Failed to create service." };
  revalidatePath("/admin/services");
  revalidatePath("/book");
  return { success: true, id: (data as { id: string }).id };
}

export async function updateService(id: string, input: ServiceInput) {
  await requireAdmin();
  if (!input.name.trim()) return { error: "Name is required." };
  const supabase = supabaseAdmin();
  const { error } = await supabase.from("services").update(toRow(input)).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/services");
  revalidatePath("/book");
  return { success: true };
}

/** Replace the set of stylists who perform this service. */
export async function setServiceStaff(serviceId: string, staffIds: string[]) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error: delErr } = await supabase
    .from("staff_services")
    .delete()
    .eq("service_id", serviceId);
  if (delErr) return { error: delErr.message };
  if (staffIds.length) {
    const { error } = await supabase
      .from("staff_services")
      .insert(staffIds.map((staff_id) => ({ staff_id, service_id: serviceId })));
    if (error) return { error: error.message };
  }
  revalidatePath("/admin/services");
  revalidatePath("/book");
  return { success: true };
}

/** Replace the set of add-on services offered with this service. */
export async function setServiceAddons(serviceId: string, addonServiceIds: string[]) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error: delErr } = await supabase
    .from("service_addons")
    .delete()
    .eq("service_id", serviceId);
  if (delErr) return { error: delErr.message };
  const clean = addonServiceIds.filter((a) => a !== serviceId);
  if (clean.length) {
    const { error } = await supabase
      .from("service_addons")
      .insert(clean.map((addon_service_id) => ({ service_id: serviceId, addon_service_id })));
    if (error) return { error: error.message };
  }
  revalidatePath("/admin/services");
  revalidatePath("/book");
  return { success: true };
}

export async function toggleServiceActive(id: string, is_active: boolean) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { error } = await supabase
    .from("services")
    .update({ is_active })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/services");
  return { success: true };
}

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

/** Uploads an image to the `services` bucket and appends it to the service. */
export async function uploadServiceImage(serviceId: string, formData: FormData) {
  await requireAdmin();
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "No file provided." };
  if (!IMAGE_TYPES.includes(file.type)) return { error: "Please upload an image file." };
  if (file.size > 5 * 1024 * 1024) return { error: "Image must be under 5MB." };

  const supabase = supabaseAdmin();
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const key = `${serviceId}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("services")
    .upload(key, file, { contentType: file.type, upsert: false });
  if (uploadError) return { error: "Upload failed. Try again." };

  const { data: pub } = supabase.storage.from("services").getPublicUrl(key);
  const url = pub.publicUrl;

  const result = await addServiceImage(serviceId, url, key);
  if (result.error) return { error: result.error };
  return { url, key };
}

export async function addServiceImage(serviceId: string, url: string, key: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  const { data } = await supabase
    .from("services")
    .select("image_urls, image_keys")
    .eq("id", serviceId)
    .single();
  if (!data) return { error: "Service not found." };
  const current = data as { image_urls: string[]; image_keys: string[] };
  const { error } = await supabase
    .from("services")
    .update({
      image_urls: [...(current.image_urls ?? []), url],
      image_keys: [...(current.image_keys ?? []), key],
    })
    .eq("id", serviceId);
  if (error) return { error: error.message };
  revalidatePath("/admin/services");
  return { success: true };
}

export async function removeServiceImage(serviceId: string, imageKey: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  // Delete from storage bucket
  await supabase.storage.from("services").remove([imageKey]);
  // Remove key + url from service arrays
  const { data } = await supabase
    .from("services")
    .select("image_urls, image_keys")
    .eq("id", serviceId)
    .single();
  if (!data) return { error: "Service not found." };
  const current = data as { image_urls: string[]; image_keys: string[] };
  const keys = current.image_keys ?? [];
  const urls = current.image_urls ?? [];
  const idx = keys.indexOf(imageKey);
  const newKeys = [...keys];
  const newUrls = [...urls];
  if (idx !== -1) {
    newKeys.splice(idx, 1);
    newUrls.splice(idx, 1);
  }
  const { error } = await supabase
    .from("services")
    .update({ image_urls: newUrls, image_keys: newKeys })
    .eq("id", serviceId);
  if (error) return { error: error.message };
  revalidatePath("/admin/services");
  return { success: true };
}

export async function deleteService(id: string) {
  await requireAdmin();
  const supabase = supabaseAdmin();
  // Delete all images from storage first
  const { data } = await supabase
    .from("services")
    .select("image_keys")
    .eq("id", id)
    .single();
  if (data) {
    const keys = (data as { image_keys: string[] }).image_keys ?? [];
    if (keys.length) await supabase.storage.from("services").remove(keys);
  }
  const { error } = await supabase.from("services").delete().eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/admin/services");
  return { success: true };
}
