import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | Crowns Enchanted",
  description: "What Crowns Enchanted collects, why, and who can see it.",
};

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "What we collect",
    body: [
      "Your name, email address and phone number, when you create an account or book.",
      "Your appointments, and the answers you choose to give on our hair and health form, such as allergies or scalp concerns.",
      "A record of your payments. Card details go straight to Stripe, our payment company. We never see or store your full card number.",
    ],
  },
  {
    title: "If you sign in with Google",
    body: [
      "Google shares your name, email address and profile picture with us. We use them only to create your account and sign you in. We cannot see your Google password, your Gmail or your contacts.",
    ],
  },
  {
    title: "How we use it",
    body: [
      "To book and manage your appointments, prepare for your visit, take payments, and contact you about your appointments and the salon.",
      "We do not sell your information, and we do not use information from Google for advertising.",
    ],
  },
  {
    title: "Who can see it",
    body: [
      "The salon, and the companies that run this site for us: Clerk (accounts and sign-in), Supabase (storage), Vercel (website), Stripe (payments) and Resend (email). They may use it only to provide their service to us. We may also share information if the law requires it.",
    ],
  },
  {
    title: "Cookies",
    body: ["We use cookies to keep you signed in and to keep the site secure."],
  },
  {
    title: "Your choices",
    body: [
      "You can ask to see, correct or delete your information at any time. We may keep records that the law requires, such as payment records.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-background px-6 py-16">
      <div className="max-w-2xl mx-auto">
        <Link href="/" className="font-display text-2xl text-gradient-gold">
          Crowns Enchanted
        </Link>
        <h1 className="font-display text-4xl text-text-primary mt-10 mb-2">Privacy Policy</h1>
        <p className="text-text-muted text-sm mb-10">Last updated January 1, 2027</p>
        {SECTIONS.map(({ title, body }) => (
          <section key={title} className="mb-8">
            <h2 className="font-display text-xl text-text-primary mb-3">{title}</h2>
            {body.map((p) => (
              <p key={p} className="text-text-secondary leading-relaxed mb-3">{p}</p>
            ))}
          </section>
        ))}
        <section>
          <h2 className="font-display text-xl text-text-primary mb-3">Contact us</h2>
          <p className="text-text-secondary leading-relaxed">
            Crowns Enchanted, 2900 Delk Road SE, Suite 17, Marietta, GA 30067.{" "}
            <a href="tel:470-495-8894" className="text-gold">470-495-8894</a> or{" "}
            <a href="mailto:Info@crownsenchanted.com" className="text-gold">Info@crownsenchanted.com</a>.
          </p>
        </section>
      </div>
    </main>
  );
}
