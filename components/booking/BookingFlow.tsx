"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import Step1Services from "@/components/booking/Step1Services";
import StepAddons from "@/components/booking/StepAddons";
import Step2Staff from "@/components/booking/Step2Staff";
import Step3DateTime from "@/components/booking/Step3DateTime";
import Step4Confirm from "@/components/booking/Step4Confirm";
import { getServiceAddons, getStaffForService } from "@/actions/booking-data";
import type { Service, Staff } from "@/types";

type StepId = "service" | "extras" | "staff" | "time" | "confirm";

const LABELS: Record<StepId, string> = {
  service: "Service",
  extras: "Extras",
  staff: "Stylist",
  time: "Time",
  confirm: "Confirm",
};

export default function BookingFlow({
  services,
  initialCategory,
  savedPhone,
}: {
  services: Service[];
  initialCategory?: string;
  savedPhone: string;
}) {
  const [step, setStep] = useState<StepId>("service");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [addons, setAddons] = useState<Service[]>([]);
  const [chosenIds, setChosenIds] = useState<string[]>([]);
  const [team, setTeam] = useState<Staff[]>([]);
  const [staffIdChoice, setStaffIdChoice] = useState("any"); // specific uuid or 'any'
  const [startTime, setStartTime] = useState<string | null>(null);
  const [openCategory, setOpenCategory] = useState<string | null>(initialCategory ?? null);

  const top = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else top.current?.scrollIntoView();
  }, [step]);

  // Extras only when the service has some; the stylist question only when there's a choice.
  const steps: StepId[] = [
    "service",
    ...(!service || addons.length > 0 ? (["extras"] as const) : []),
    ...(team.length > 1 ? (["staff"] as const) : []),
    "time",
    "confirm",
  ];
  const current = steps.indexOf(step);
  const go = (offset: 1 | -1) => setStep(steps[current + offset]);

  async function chooseService(next: Service) {
    setLoadingId(next.id);
    const [nextAddons, nextTeam] = await Promise.all([
      getServiceAddons(next.id),
      getStaffForService(next.id),
    ]);
    setLoadingId(null);
    setService(next);
    setAddons(nextAddons);
    setChosenIds([]);
    setTeam(nextTeam);
    setStaffIdChoice(nextTeam.length === 1 ? nextTeam[0].id : "any");
    setStartTime(null);
    setStep(nextAddons.length > 0 ? "extras" : nextTeam.length > 1 ? "staff" : "time");
  }

  const chosen = addons.filter((a) => chosenIds.includes(a.id));

  return (
    <div ref={top} className="pt-24 pb-16 px-6 max-w-4xl mx-auto">
      <ol className="flex items-start justify-center mb-12">
        {steps.map((id, i) => {
          const isActive = i === current;
          const isDone = i < current;
          return (
            <li key={id} className="flex items-start" aria-current={isActive ? "step" : undefined}>
              {i > 0 && (
                <div
                  className={`w-5 sm:w-14 h-px mx-1 sm:mx-2 mt-4 ${
                    i <= current ? "bg-border-gold" : "bg-border-light"
                  }`}
                />
              )}
              <div className="flex flex-col items-center w-12">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium ${
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : isDone
                        ? "bg-accent/30 text-gold border border-border-gold"
                        : "bg-surface-card text-text-muted border border-border-light"
                  }`}
                >
                  {isDone ? "✓" : i + 1}
                </div>
                <span
                  className={`text-xs mt-1.5 font-medium ${
                    isActive ? "text-gold" : isDone ? "text-text-secondary" : "text-text-muted"
                  }`}
                >
                  {LABELS[id]}
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      <motion.div
        key={step}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        {step === "service" && (
          <Step1Services
            services={services}
            openCategory={openCategory}
            onOpenCategory={setOpenCategory}
            loadingId={loadingId}
            onSelect={chooseService}
          />
        )}
        {step === "extras" && service && (
          <StepAddons
            service={service}
            addons={addons}
            chosenIds={chosenIds}
            onChange={setChosenIds}
            onContinue={() => go(1)}
            onBack={() => go(-1)}
          />
        )}
        {step === "staff" && service && (
          <Step2Staff
            service={service}
            staff={team}
            onSelect={(choice) => {
              setStaffIdChoice(choice);
              go(1);
            }}
            onBack={() => go(-1)}
          />
        )}
        {step === "time" && service && (
          <Step3DateTime
            service={service}
            staffIdChoice={staffIdChoice}
            addonIds={chosenIds}
            onSelect={(start) => {
              setStartTime(start);
              go(1);
            }}
            onBack={() => go(-1)}
          />
        )}
        {step === "confirm" && service && startTime && (
          <Step4Confirm
            service={service}
            addons={chosen}
            staff={team.find((s) => s.id === staffIdChoice) ?? null}
            staffIdChoice={staffIdChoice}
            startTime={startTime}
            savedPhone={savedPhone}
            onBack={() => go(-1)}
          />
        )}
      </motion.div>
    </div>
  );
}
