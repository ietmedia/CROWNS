"use client";

import { useState, useTransition, useRef } from "react";
import {
  type ServiceRow,
  type ServiceInput,
  createService,
  updateService,
  toggleServiceActive,
  deleteService,
  uploadServiceImage,
  removeServiceImage,
  setServiceStaff,
  setServiceAddons,
} from "@/actions/services";
import { categoryLabel, groupServices } from "@/lib/service-groups";

const BLANK_FORM: ServiceInput = {
  name: "",
  category: "",
  description: "",
  duration_minutes: 60,
  price_cents: 0,
  deposit_cents: 0,
  online_booking_enabled: true,
  requires_approval: false,
  buffer_before_minutes: 0,
  buffer_after_minutes: 0,
  processing_time_minutes: 0,
  finishing_time_minutes: 0,
  requires_intake: false,
  is_addon: false,
  price_is_from: false,
};

type FormState = ServiceInput;

const centsToDisplay = (c: number) => (c / 100).toFixed(2);
const displayToCents = (v: string) => Math.round(parseFloat(v || "0") * 100);
const fmt = (c: number) => `$${(c / 100).toFixed(0)}`;

// ─── Service form ────────────────────────────────────────────────────────────

function Num({
  label,
  value,
  onChange,
  step = 5,
  min = 0,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
}) {
  return (
    <div>
      <label className="block text-text-muted text-xs mb-1">{label}</label>
      <input
        type="number"
        min={min}
        step={step}
        value={value}
        onChange={(e) => onChange(parseInt(e.target.value) || 0)}
        className="w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm focus:outline-none focus:ring-1 focus:ring-gold"
      />
    </div>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (b: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-2 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 accent-gold"
      />
      <span>
        <span className="text-text-secondary text-sm">{label}</span>
        {hint && <span className="block text-text-muted text-xs">{hint}</span>}
      </span>
    </label>
  );
}

function ServiceFormFields({
  form,
  categories,
  onChange,
}: {
  form: FormState;
  categories: string[];
  onChange: (k: keyof FormState, v: string | number | boolean) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-text-muted text-xs mb-1">Service Name *</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="e.g. Scalp Rehab"
            className="w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-gold"
          />
        </div>

        <div>
          <label className="block text-text-muted text-xs mb-1">Category</label>
          <input
            type="text"
            list="service-categories"
            value={form.category}
            onChange={(e) => onChange("category", e.target.value)}
            className="w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm focus:outline-none focus:ring-1 focus:ring-gold"
          />
          <datalist id="service-categories">
            {categories.map((c) => (
              <option key={c} value={c}>
                {categoryLabel(c)}
              </option>
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-text-muted text-xs mb-1">Price ($)</label>
            <input
              type="number"
              min={0}
              step={0.01}
              defaultValue={centsToDisplay(form.price_cents)}
              onBlur={(e) => onChange("price_cents", displayToCents(e.target.value))}
              key={`price-${form.price_cents}`}
              className="w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm focus:outline-none focus:ring-1 focus:ring-gold"
            />
          </div>
          <div>
            <label className="block text-text-muted text-xs mb-1">Deposit ($)</label>
            <input
              type="number"
              min={0}
              step={0.01}
              defaultValue={centsToDisplay(form.deposit_cents)}
              onBlur={(e) => onChange("deposit_cents", displayToCents(e.target.value))}
              key={`deposit-${form.deposit_cents}`}
              className="w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm focus:outline-none focus:ring-1 focus:ring-gold"
            />
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-text-muted text-xs mb-1">Description</label>
          <textarea
            value={form.description}
            onChange={(e) => onChange("description", e.target.value)}
            rows={2}
            placeholder="Describe the service…"
            className="w-full bg-surface border border-border-light rounded-lg px-3 py-2 text-text-primary text-sm placeholder:text-text-muted focus:outline-none focus:ring-1 focus:ring-gold resize-none"
          />
        </div>
      </div>

      {/* Timing */}
      <div>
        <p className="text-text-muted text-xs uppercase tracking-widest mb-2">Timing (minutes)</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Num label="Duration" value={form.duration_minutes} step={15}
            onChange={(n) => onChange("duration_minutes", n || 15)} />
          <Num label="Buffer before" value={form.buffer_before_minutes}
            onChange={(n) => onChange("buffer_before_minutes", n)} />
          <Num label="Buffer after" value={form.buffer_after_minutes}
            onChange={(n) => onChange("buffer_after_minutes", n)} />
          <Num label="Processing gap" value={form.processing_time_minutes}
            onChange={(n) => onChange("processing_time_minutes", n)} />
          <Num label="Finishing" value={form.finishing_time_minutes}
            onChange={(n) => onChange("finishing_time_minutes", n)} />
        </div>
        <p className="text-text-muted text-xs mt-1.5">
          Processing gap = time the client is developing/setting and the stylist is free to see someone else.
        </p>
      </div>

      {/* Options */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Toggle label="Show on website" hint="Uncheck to keep it for walk-ins / phone only"
          checked={form.online_booking_enabled}
          onChange={(b) => onChange("online_booking_enabled", b)} />
        <Toggle label="Require my approval" hint="Online requests stay pending until you confirm"
          checked={form.requires_approval}
          onChange={(b) => onChange("requires_approval", b)} />
        <Toggle label="Requires intake form" hint="Client must complete a consultation form first"
          checked={form.requires_intake}
          onChange={(b) => onChange("requires_intake", b)} />
        <Toggle label="This is an add-on" hint="Hidden from the main list; offered with other services"
          checked={form.is_addon}
          onChange={(b) => onChange("is_addon", b)} />
        <Toggle label="Price is a starting point" hint={'Customers see "From" before the price'}
          checked={form.price_is_from}
          onChange={(b) => onChange("price_is_from", b)} />
      </div>
    </div>
  );
}

// ─── Checklists ─────────────────────────────────────────────────────────────

function Checklist({
  title,
  options,
  selected,
  onToggle,
  saving,
  empty,
}: {
  title: string;
  options: { id: string; label: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  saving: boolean;
  empty: string;
}) {
  return (
    <div className="mt-4 pt-4 border-t border-border-light">
      <p className="text-text-muted text-xs uppercase tracking-widest mb-2">
        {title} {saving && <span className="text-gold">saving…</span>}
      </p>
      {options.length === 0 ? (
        <p className="text-text-muted text-xs">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {options.map((o) => {
            const on = selected.includes(o.id);
            return (
              <button
                key={o.id}
                onClick={() => onToggle(o.id)}
                disabled={saving}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors disabled:opacity-50 ${
                  on
                    ? "border-gold text-gold bg-gold/10"
                    : "border-border-light text-text-muted hover:text-text-secondary"
                }`}
              >
                {on ? "✓ " : ""}
                {o.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Gallery uploader (unchanged) ──────────────────────────────────────────────

function GalleryUploader({
  service,
  onUpdate,
}: {
  service: ServiceRow;
  onUpdate: (id: string, urls: string[], keys: string[]) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    const fd = new FormData();
    fd.append("file", file);
    const result = await uploadServiceImage(service.id, fd);
    if (result.error || !result.url || !result.key) {
      setUploadError(result.error ?? "Upload failed. Try again.");
    } else {
      onUpdate(service.id, [...service.image_urls, result.url], [...service.image_keys, result.key]);
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function handleRemove(key: string, idx: number) {
    setRemoving(key);
    const result = await removeServiceImage(service.id, key);
    if (!result.error) {
      const newUrls = [...service.image_urls];
      const newKeys = [...service.image_keys];
      newUrls.splice(idx, 1);
      newKeys.splice(idx, 1);
      onUpdate(service.id, newUrls, newKeys);
    }
    setRemoving(null);
  }

  return (
    <div className="mt-4 pt-4 border-t border-border-light">
      <p className="text-text-muted text-xs uppercase tracking-widest mb-3">Gallery</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {service.image_urls.map((url, i) => (
          <div key={service.image_keys[i] ?? url} className="relative group">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="w-20 h-20 object-cover rounded-lg border border-border-light" />
            <button
              onClick={() => handleRemove(service.image_keys[i], i)}
              disabled={removing === service.image_keys[i]}
              className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/60 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50"
              aria-label="Remove image"
            >
              ×
            </button>
          </div>
        ))}
        <label className="w-20 h-20 rounded-lg border border-dashed border-border-light flex items-center justify-center cursor-pointer hover:border-gold transition-colors">
          {uploading ? (
            <span className="w-4 h-4 border-2 border-gold/30 border-t-gold rounded-full animate-spin" />
          ) : (
            <span className="text-text-muted text-2xl leading-none">+</span>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" onChange={handleUpload} disabled={uploading} />
        </label>
      </div>
      {uploadError && <p className="text-error text-xs">{uploadError}</p>}
    </div>
  );
}

// ─── Main manager ────────────────────────────────────────────────────────────

function inputFromRow(s: ServiceRow): ServiceInput {
  return {
    name: s.name,
    category: s.category,
    description: s.description ?? "",
    duration_minutes: s.duration_minutes,
    price_cents: s.price_cents,
    deposit_cents: s.deposit_cents,
    online_booking_enabled: s.online_booking_enabled,
    requires_approval: s.requires_approval,
    buffer_before_minutes: s.buffer_before_minutes,
    buffer_after_minutes: s.buffer_after_minutes,
    processing_time_minutes: s.processing_time_minutes,
    finishing_time_minutes: s.finishing_time_minutes,
    requires_intake: s.requires_intake,
    is_addon: s.is_addon,
    price_is_from: s.price_is_from,
  };
}

export default function ServicesManager({
  initialServices,
  staff,
}: {
  initialServices: ServiceRow[];
  staff: { id: string; name: string }[];
}) {
  const [services, setServices] = useState<ServiceRow[]>(initialServices);
  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState<FormState>({ ...BLANK_FORM });
  const [addError, setAddError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>({ ...BLANK_FORM });
  const [editError, setEditError] = useState<string | null>(null);
  const [expandedPanel, setExpandedPanel] = useState<{ id: string; panel: "gallery" | "assign" } | null>(null);
  const [savingLinks, setSavingLinks] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<Record<string, string>>({});

  const patchAdd = (k: keyof FormState, v: string | number | boolean) =>
    setAddForm((p) => ({ ...p, [k]: v }));
  const patchEdit = (k: keyof FormState, v: string | number | boolean) =>
    setEditForm((p) => ({ ...p, [k]: v }));

  function handleGalleryUpdate(id: string, urls: string[], keys: string[]) {
    setServices((prev) => prev.map((s) => (s.id === id ? { ...s, image_urls: urls, image_keys: keys } : s)));
  }

  function handleAdd() {
    setAddError(null);
    startTransition(async () => {
      const result = await createService(addForm);
      if (result.error || !result.id) {
        return setAddError(result.error ?? "Failed to create service.");
      }
      setServices((prev) => [
        ...prev,
        {
          ...addForm,
          id: result.id, // real DB id — needed for stylist/add-on assignment
          description: addForm.description || null,
          image_urls: [],
          image_keys: [],
          is_active: true,
          created_at: new Date().toISOString(),
          staff_ids: [],
          addon_ids: [],
        } as ServiceRow,
      ]);
      setAddForm({ ...BLANK_FORM });
      setShowAdd(false);
    });
  }

  function handleEdit(id: string) {
    setEditError(null);
    startTransition(async () => {
      const result = await updateService(id, editForm);
      if (result.error) return setEditError(result.error);
      setServices((prev) =>
        prev.map((s) =>
          s.id === id ? { ...s, ...editForm, description: editForm.description || null } : s
        )
      );
      setEditingId(null);
    });
  }

  function handleToggle(id: string, current: boolean) {
    startTransition(async () => {
      const result = await toggleServiceActive(id, !current);
      if (result.error) return setActionError((p) => ({ ...p, [id]: result.error! }));
      setServices((prev) => prev.map((s) => (s.id === id ? { ...s, is_active: !current } : s)));
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const result = await deleteService(id);
      if (result.error) return setActionError((p) => ({ ...p, [id]: result.error! }));
      setServices((prev) => prev.filter((s) => s.id !== id));
    });
  }

  async function toggleStaff(svc: ServiceRow, staffId: string) {
    const next = svc.staff_ids.includes(staffId)
      ? svc.staff_ids.filter((x) => x !== staffId)
      : [...svc.staff_ids, staffId];
    setServices((prev) => prev.map((s) => (s.id === svc.id ? { ...s, staff_ids: next } : s)));
    setSavingLinks(svc.id);
    const res = await setServiceStaff(svc.id, next);
    if (res.error) setActionError((p) => ({ ...p, [svc.id]: res.error! }));
    setSavingLinks(null);
  }

  async function toggleAddon(svc: ServiceRow, addonId: string) {
    const next = svc.addon_ids.includes(addonId)
      ? svc.addon_ids.filter((x) => x !== addonId)
      : [...svc.addon_ids, addonId];
    setServices((prev) => prev.map((s) => (s.id === svc.id ? { ...s, addon_ids: next } : s)));
    setSavingLinks(svc.id);
    const res = await setServiceAddons(svc.id, next);
    if (res.error) setActionError((p) => ({ ...p, [svc.id]: res.error! }));
    setSavingLinks(null);
  }

  const categories = [...new Set(services.map((s) => s.category))];
  // Archived services sit together at the bottom.
  const groups = groupServices(services.filter((s) => s.is_active));
  const archived = services.filter((s) => !s.is_active);
  if (archived.length) {
    groups.push({ category: "__archived", label: "Archived (hidden from customers)", services: archived });
  }

  const addonOptions = services
    .filter((s) => s.is_addon)
    .map((s) => ({ id: s.id, label: s.name }));

  return (
    <div className="space-y-4">
      {!showAdd ? (
        <button
          onClick={() => setShowAdd(true)}
          className="bg-accent text-accent-foreground rounded-full px-5 py-2.5 text-sm font-medium hover:bg-gold-light transition-colors"
        >
          + Add Service
        </button>
      ) : (
        <div className="glass rounded-2xl p-6">
          <h2 className="text-text-primary font-medium mb-4">New Service</h2>
          <ServiceFormFields categories={categories} form={addForm} onChange={patchAdd} />
          {addError && <p className="text-error text-xs mt-3">{addError}</p>}
          <p className="text-text-muted text-xs mt-3">
            Assign stylists and add-ons after creating it.
          </p>
          <div className="flex items-center gap-3 mt-4">
            <button
              onClick={handleAdd}
              disabled={isPending}
              className="bg-accent text-accent-foreground rounded-lg px-4 py-2 text-sm font-medium hover:bg-gold-light transition-colors disabled:opacity-50"
            >
              {isPending ? "Saving…" : "Create Service"}
            </button>
            <button
              onClick={() => {
                setShowAdd(false);
                setAddError(null);
              }}
              className="text-text-muted text-sm hover:text-text-secondary transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {services.length === 0 && (
        <p className="text-text-muted text-sm text-center py-12">No services yet. Add one above.</p>
      )}

      {groups.map((g) => (
        <details key={g.category} open={g.services.some((s) => s.id === editingId) || undefined}>
          <summary className="cursor-pointer rounded-xl bg-surface-elevated px-5 py-3 text-text-primary font-medium">
            {g.label} <span className="text-text-muted text-sm font-normal">({g.services.length})</span>
          </summary>
          <div className="space-y-4 mt-4">
      {g.services.map((svc) => {
        const zeroStaff =
          !svc.is_addon && svc.online_booking_enabled && svc.staff_ids.length === 0;
        return (
          <div key={svc.id} className={`glass rounded-2xl p-6 ${!svc.is_active ? "opacity-60" : ""}`}>
            {editingId === svc.id ? (
              <>
                <ServiceFormFields categories={categories} form={editForm} onChange={patchEdit} />
                {editError && <p className="text-error text-xs mt-3">{editError}</p>}
                <div className="flex items-center gap-3 mt-4">
                  <button
                    onClick={() => handleEdit(svc.id)}
                    disabled={isPending}
                    className="bg-accent text-accent-foreground rounded-lg px-4 py-2 text-sm font-medium hover:bg-gold-light transition-colors disabled:opacity-50"
                  >
                    {isPending ? "Saving…" : "Save Changes"}
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="text-text-muted text-sm hover:text-text-secondary transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="font-display text-xl text-text-primary">{svc.name}</h3>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-text-muted">
                        {categoryLabel(svc.category)}
                      </span>
                      {svc.is_addon && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-purple-400/15 text-purple-200">
                          Add-on
                        </span>
                      )}
                      {!svc.online_booking_enabled && !svc.is_addon && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-text-muted">
                          Hidden online
                        </span>
                      )}
                      {svc.requires_approval && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-amber-300/15 text-amber-200">
                          Approval
                        </span>
                      )}
                      {!svc.is_active && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-error/15 text-error">
                          Archived
                        </span>
                      )}
                    </div>
                    {svc.description && (
                      <p className="text-text-secondary text-sm mb-2 line-clamp-2">{svc.description}</p>
                    )}
                    <div className="flex items-center gap-4 text-sm text-text-muted flex-wrap">
                      <span>{svc.duration_minutes} min</span>
                      {(svc.buffer_before_minutes > 0 || svc.buffer_after_minutes > 0) && (
                        <span>
                          +{svc.buffer_before_minutes}/{svc.buffer_after_minutes} buffer
                        </span>
                      )}
                      {svc.processing_time_minutes > 0 && (
                        <span>{svc.processing_time_minutes}m processing</span>
                      )}
                      <span className="text-gold font-medium">{fmt(svc.price_cents)}</span>
                      {svc.deposit_cents > 0 && <span>{fmt(svc.deposit_cents)} deposit</span>}
                      {!svc.is_addon && (
                        <span className={zeroStaff ? "text-error" : ""}>
                          {svc.staff_ids.length} stylist{svc.staff_ids.length === 1 ? "" : "s"}
                        </span>
                      )}
                    </div>
                    {zeroStaff && (
                      <p className="text-error text-xs mt-1">
                        No stylists assigned — this service can’t be booked online. Add stylists below.
                      </p>
                    )}
                  </div>

                  {svc.image_urls[0] && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={svc.image_urls[0]}
                      alt=""
                      className="w-16 h-16 object-cover rounded-lg border border-border-light shrink-0"
                    />
                  )}
                </div>

                <div className="flex items-center gap-4 mt-4 pt-4 border-t border-border-light flex-wrap">
                  <button
                    onClick={() => {
                      setEditingId(svc.id);
                      setEditForm(inputFromRow(svc));
                      setEditError(null);
                    }}
                    className="text-text-secondary text-xs hover:text-text-primary transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() =>
                      setExpandedPanel(
                        expandedPanel?.id === svc.id && expandedPanel.panel === "assign"
                          ? null
                          : { id: svc.id, panel: "assign" }
                      )
                    }
                    className="text-text-secondary text-xs hover:text-text-primary transition-colors"
                  >
                    Stylists & add-ons
                  </button>
                  <button
                    onClick={() =>
                      setExpandedPanel(
                        expandedPanel?.id === svc.id && expandedPanel.panel === "gallery"
                          ? null
                          : { id: svc.id, panel: "gallery" }
                      )
                    }
                    className="text-text-secondary text-xs hover:text-text-primary transition-colors"
                  >
                    Gallery ({svc.image_urls.length})
                  </button>
                  <button
                    onClick={() => handleToggle(svc.id, svc.is_active)}
                    disabled={isPending}
                    className="text-text-secondary text-xs hover:text-text-primary transition-colors disabled:opacity-50"
                  >
                    {svc.is_active ? "Archive" : "Restore"}
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Delete "${svc.name}"? This cannot be undone.`)) handleDelete(svc.id);
                    }}
                    disabled={isPending}
                    className="text-error text-xs hover:opacity-80 transition-opacity disabled:opacity-50 ml-auto"
                  >
                    Delete
                  </button>
                </div>

                {actionError[svc.id] && (
                  <p className="text-error text-xs mt-2">{actionError[svc.id]}</p>
                )}

                {expandedPanel?.id === svc.id && expandedPanel.panel === "assign" && (
                  <>
                    <Checklist
                      title="Stylists who perform this"
                      options={staff.map((s) => ({ id: s.id, label: s.name }))}
                      selected={svc.staff_ids}
                      onToggle={(id) => toggleStaff(svc, id)}
                      saving={savingLinks === svc.id}
                      empty="No active staff — add staff first."
                    />
                    {!svc.is_addon && (
                      <Checklist
                        title="Add-ons offered with this service"
                        options={addonOptions.filter((o) => o.id !== svc.id)}
                        selected={svc.addon_ids}
                        onToggle={(id) => toggleAddon(svc, id)}
                        saving={savingLinks === svc.id}
                        empty="Mark a service as an add-on to offer it here."
                      />
                    )}
                  </>
                )}

                {expandedPanel?.id === svc.id && expandedPanel.panel === "gallery" && (
                  <GalleryUploader service={svc} onUpdate={handleGalleryUpdate} />
                )}
              </>
            )}
          </div>
        );
      })}
          </div>
        </details>
      ))}
    </div>
  );
}
