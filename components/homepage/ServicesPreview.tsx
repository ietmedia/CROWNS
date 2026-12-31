"use client";

import { useRef } from "react";
import { motion, useInView } from "framer-motion";
import Link from "next/link";
import type { ServiceGroup } from "@/lib/service-groups";
import { formatCents } from "@/lib/utils";
import type { Service } from "@/types";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.05 } },
};

const item = {
  hidden: { opacity: 0, y: 40 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6 } },
};

export default function ServicesPreview({ groups }: { groups: ServiceGroup<Service>[] }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-100px" });

  return (
    <section
      ref={ref}
      className="relative py-32 px-6"
      style={{ background: "#1A1A2E" }}
    >
      <div className="max-w-6xl mx-auto">
        {/* Heading */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={inView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.8 }}
          className="text-center mb-20"
        >
          <p
            className="text-xs uppercase tracking-widest mb-6"
            style={{ color: "#D4A017" }}
          >
            What We Offer
          </p>
          <h2
            className="font-display"
            style={{
              fontSize: "clamp(2.5rem, 5vw, 4.5rem)",
              color: "#FDF8F0",
            }}
          >
            Heal from the{" "}
            <span className="text-gradient-gold italic">Root</span>
          </h2>
        </motion.div>

        {/* Service cards */}
        <motion.div
          variants={container}
          initial="hidden"
          animate={inView ? "show" : "hidden"}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4"
        >
          {groups.map((g) => {
            const prices = g.services.map((s) => s.price_cents).filter((c) => c > 0);
            return (
              <motion.div key={g.category} variants={item}>
                <Link
                  href={`/book?category=${encodeURIComponent(g.category)}`}
                  className="glass rounded-2xl px-6 py-5 h-full flex items-center justify-between gap-4 hover:border-border-gold transition-colors"
                >
                  <span className="font-display text-xl" style={{ color: "#FDF8F0" }}>
                    {g.label}
                  </span>
                  {prices.length > 0 && (
                    <span className="shrink-0 text-sm" style={{ color: "#D4A017" }}>
                      From {formatCents(Math.min(...prices))}
                    </span>
                  )}
                </Link>
              </motion.div>
            );
          })}
        </motion.div>

        {/* View all CTA */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={inView ? { opacity: 1 } : {}}
          transition={{ duration: 0.8, delay: 0.8 }}
          className="text-center mt-16"
        >
          <Link href="/book">
            <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.97 }}
              className="glass px-10 py-4 rounded-full text-sm tracking-widest uppercase transition-all"
              style={{ color: "#D4A017" }}
            >
              Book a Service →
            </motion.button>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
