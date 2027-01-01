import ClientNavbar from "@/components/layout/ClientNavbar";
import BookingFlow from "@/components/booking/BookingFlow";
import { getActiveServices } from "@/actions/booking-data";
import { getMyProfile } from "@/actions/profile";
import { getSiteSections } from "@/lib/site-sections";

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const [{ category }, services, sections, profile] = await Promise.all([
    searchParams,
    getActiveServices(),
    getSiteSections(),
    getMyProfile(),
  ]);

  return (
    <div className="min-h-screen bg-background">
      <ClientNavbar sections={sections} />
      <BookingFlow services={services} initialCategory={category} savedPhone={profile?.phone ?? ""} />
    </div>
  );
}
