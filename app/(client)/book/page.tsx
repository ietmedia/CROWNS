import ClientNavbar from "@/components/layout/ClientNavbar";
import BookingFlow from "@/components/booking/BookingFlow";
import { getActiveServices } from "@/actions/booking-data";
import { getSiteSections } from "@/lib/site-sections";

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const [{ category }, services, sections] = await Promise.all([
    searchParams,
    getActiveServices(),
    getSiteSections(),
  ]);

  return (
    <div className="min-h-screen bg-background">
      <ClientNavbar sections={sections} />
      <BookingFlow services={services} initialCategory={category} />
    </div>
  );
}
