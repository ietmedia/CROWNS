"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  SignInButton,
  SignUpButton,
  Show,
  UserButton,
} from "@clerk/nextjs";
import type { SiteSections } from "@/lib/site-sections";

const linksFor = (sections: SiteSections) => [
  { href: "/book", label: "Book" },
  { href: "/my-appointments", label: "My Appointments" },
  ...(sections.shop ? [{ href: "/shop", label: "Shop" }] : []),
  { href: "/my-membership", label: "Memberships" },
];

export default function ClientNavbar({ sections }: { sections: SiteSections }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const links = linksFor(sections);
  const isCurrent = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-16 glass border-b border-border">
      <div className="max-w-6xl mx-auto px-6 h-full flex items-center justify-between">
        {/* Logo */}
        <Link href="/">
          <span className="font-display text-xl font-medium text-gradient-gold tracking-wide">
            Crowns Enchanted
          </span>
        </Link>

        {/* Nav links — desktop */}
        <nav className="hidden md:flex items-center gap-8">
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={`text-sm transition-colors ${
                isCurrent(href)
                  ? "text-gold font-medium"
                  : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-4">
          {sections.concierge && (
            <Link
              href="/concierge"
              className="hidden sm:flex border border-border-gold text-gold rounded-full px-4 py-2 text-xs font-medium tracking-wide hover:glass-gold transition-all duration-300"
            >
              Crown Concierge
            </Link>
          )}

          <Show when="signed-out">
            <SignInButton mode="redirect">
              <button className="hidden sm:block text-sm text-text-secondary hover:text-text-primary transition-colors">
                Sign In
              </button>
            </SignInButton>
            <SignUpButton mode="redirect" forceRedirectUrl="/book">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.97 }}
                className="whitespace-nowrap bg-accent text-accent-foreground rounded-full px-5 py-2 text-sm font-medium hover:bg-gold-light transition-all duration-300"
              >
                Book Now
              </motion.button>
            </SignUpButton>
          </Show>

          <Show when="signed-in">
            <UserButton
              appearance={{
                elements: {
                  avatarBox: "w-8 h-8",
                },
              }}
            />
            <Link href="/book">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.97 }}
                className="whitespace-nowrap bg-accent text-accent-foreground rounded-full px-5 py-2 text-sm font-medium hover:bg-gold-light transition-all duration-300"
              >
                Book Now
              </motion.button>
            </Link>
          </Show>

          <button
            type="button"
            className="md:hidden p-2 -mr-2 text-text-primary text-xl leading-none"
            aria-label="Menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? "✕" : "☰"}
          </button>
        </div>
      </div>

      {/* Nav links: phone */}
      {menuOpen && (
        <nav className="md:hidden bg-surface border-b border-border px-6 py-3">
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className={`block py-3 text-base ${isCurrent(href) ? "text-gold font-medium" : "text-text-primary"}`}
            >
              {label}
            </Link>
          ))}
          {sections.concierge && (
            <Link href="/concierge" className="block py-3 text-base text-text-primary">
              Crown Concierge
            </Link>
          )}
          <Show when="signed-out">
            <Link href="/sign-in" className="block py-3 text-base text-text-primary">
              Sign In
            </Link>
          </Show>
        </nav>
      )}
    </header>
  );
}
