import ClientNavbar from "@/components/layout/ClientNavbar";
import Footer from "@/components/layout/Footer";
import Hero from "@/components/homepage/Hero";
import ServicesPreview from "@/components/homepage/ServicesPreview";
import HowItWorks from "@/components/homepage/HowItWorks";
import Portfolio from "@/components/homepage/Portfolio";
import Reviews from "@/components/homepage/Reviews";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getIsAdmin } from "@/lib/current-user";
import { groupServices } from "@/lib/service-groups";
import { getSiteSections } from "@/lib/site-sections";
import { getActiveServices } from "@/actions/booking-data";
import { getPublicReviews } from "@/lib/reviews";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ preview?: string }>;
}) {
  // The owner lands in the admin; "View website" there opens this page as a preview.
  const isAdmin = await getIsAdmin();
  if (isAdmin && !(await searchParams).preview) redirect("/admin/dashboard");

  const [reviews, services, sections] = await Promise.all([
    getPublicReviews(),
    getActiveServices(),
    getSiteSections(),
  ]);

  return (
    <main>
      <ClientNavbar sections={sections} />
      <Hero />
      <ServicesPreview groups={groupServices(services)} />
      <HowItWorks />
      <Portfolio />
      <Reviews {...reviews} />
      <Footer sections={sections} />
      {isAdmin && (
        <div className="fixed bottom-4 inset-x-4 z-50 mx-auto max-w-xl flex items-center justify-between gap-4 rounded-full bg-[#ffffff] px-5 py-2.5 text-sm text-[#2B2B2B] shadow-lg">
          <span>This is how customers see your website.</span>
          <Link
            href="/admin/dashboard"
            className="shrink-0 rounded-full bg-[#8F5F96] px-4 py-1.5 font-medium text-[#ffffff]"
          >
            Back to admin
          </Link>
        </div>
      )}
    </main>
  );
}
