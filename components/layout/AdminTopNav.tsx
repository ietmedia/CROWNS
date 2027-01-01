"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";

type Item = { href: string; label: string };
type Menu = { label: string; href: string; items?: Item[] };

/** Same order and wording Ashley knows from Vagaro's top bar. */
const MENUS: Menu[] = [
  { label: "Home", href: "/admin/dashboard" },
  {
    label: "Calendar",
    href: "/admin/calendar",
    items: [
      { href: "/admin/calendar?view=day", label: "Today" },
      { href: "/admin/calendar?view=week", label: "This Week" },
      { href: "/admin/calendar?view=month", label: "This Month" },
      { href: "/admin/bookings", label: "All Appointments" },
    ],
  },
  { label: "Checkout", href: "/admin/checkout" },
  {
    label: "Customers",
    href: "/admin/clients",
    items: [
      { href: "/admin/clients", label: "Customers List" },
      { href: "/admin/reviews", label: "Reviews Management" },
      { href: "/admin/memberships", label: "Memberships & Packages" },
      { href: "/admin/gift-cards", label: "Gift Cards" },
    ],
  },
  { label: "Marketing", href: "/admin/campaigns" },
  { label: "Reports", href: "/admin/reports" },
  {
    label: "Settings",
    href: "/admin/settings",
    items: [
      { href: "/admin/settings", label: "All Settings" },
      { href: "/admin/services", label: "Service Menu" },
      { href: "/admin/staff", label: "Employees" },
    ],
  },
  {
    label: "More",
    href: "/admin/inventory",
    items: [
      { href: "/admin/inventory", label: "Inventory" },
      { href: "/admin/payroll", label: "Payroll" },
      { href: "/admin/shop", label: "Shop" },
    ],
  },
];

const pathOf = (href: string) => href.split("?")[0];

export default function AdminTopNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const matches = (href: string) =>
    pathname === pathOf(href) || pathname.startsWith(pathOf(href) + "/");
  const isActive = (m: Menu) =>
    matches(m.href) || (m.items ?? []).some((i) => matches(i.href));

  function closeAll() {
    setOpen(null);
    setMobileOpen(false);
  }

  const topLink = (active: boolean) =>
    `block px-3 py-2 rounded-lg text-sm font-medium text-[#fff] transition-colors ${
      active ? "bg-[#ffffff40]" : "hover:bg-[#ffffff26]"
    }`;

  return (
    <header className="relative z-40 flex items-center gap-1 px-4 h-[52px] shrink-0">
      <button
        type="button"
        className="lg:hidden px-3 py-2 rounded-lg text-sm font-medium text-[#fff] hover:bg-[#ffffff26]"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((o) => !o)}
      >
        ☰ Menu
      </button>

      <nav className="hidden lg:flex items-center gap-1" aria-label="Admin">
        {MENUS.map((m) => (
          <div
            key={m.label}
            className="relative"
            onMouseEnter={() => setOpen(m.label)}
            onMouseLeave={() => setOpen(null)}
            onFocus={() => setOpen(m.label)}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setOpen(null);
            }}
          >
            <Link href={m.href} onClick={closeAll} className={topLink(isActive(m))}>
              {m.label}
            </Link>
            {m.items && open === m.label && (
              <div className="absolute left-0 top-full pt-1">
                <div className="bg-surface border border-border rounded-lg shadow-lg py-2 min-w-[190px]">
                  {m.items.map((i) => (
                    <Link
                      key={i.href}
                      href={i.href}
                      onClick={closeAll}
                      className="block px-4 py-2 text-sm text-text-primary hover:bg-surface-elevated"
                    >
                      {i.label}
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </nav>

      {mobileOpen && (
        <nav
          aria-label="Admin"
          className="lg:hidden absolute left-3 right-3 top-full bg-surface border border-border rounded-xl shadow-lg p-3 max-h-[75vh] overflow-y-auto"
        >
          {MENUS.map((m) => (
            <div key={m.label} className="py-1">
              <Link
                href={m.href}
                onClick={closeAll}
                className="block px-3 py-2 text-sm font-semibold text-text-primary"
              >
                {m.label}
              </Link>
              {m.items?.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={closeAll}
                  className="block pl-6 pr-3 py-2 text-sm text-text-secondary"
                >
                  {i.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      )}

      <div className="ml-auto flex items-center gap-1">
        <Link href="/?preview=1" className="px-3 py-2 rounded-lg text-sm font-medium text-[#fff] hover:bg-[#ffffff26]">
          View website
        </Link>
        <SignOutButton redirectUrl="/">
          <button
            type="button"
            className="px-3 py-2 rounded-lg text-sm font-medium text-[#fff] hover:bg-[#ffffff26]"
          >
            Sign Out
          </button>
        </SignOutButton>
      </div>
    </header>
  );
}
