import ClientNavbar from "@/components/layout/ClientNavbar";
import Footer from "@/components/layout/Footer";
import Hero from "@/components/homepage/Hero";
import ServicesPreview from "@/components/homepage/ServicesPreview";
import HowItWorks from "@/components/homepage/HowItWorks";
import Reviews from "@/components/homepage/Reviews";
import { getPublicReviews } from "@/lib/reviews";

export const revalidate = 300;

export default async function HomePage() {
  const reviews = await getPublicReviews();

  return (
    <main>
      <ClientNavbar />
      <Hero />
      <ServicesPreview />
      <HowItWorks />
      <Reviews {...reviews} />
      <Footer />
    </main>
  );
}
