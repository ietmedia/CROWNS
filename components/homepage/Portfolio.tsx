// Ashley's portfolio, brought over from Vagaro. Photos live in public/portfolio.
const PHOTOS = [
  { file: "crochet-braids", name: "Crochet Braids", position: "object-top" },
  { file: "two-strand-twist", name: "Two Strand Twist" },
  { file: "straight-back-braids", name: "Straight Back Braids" },
  { file: "double-process-color", name: "Double Process Color" },
  { file: "man-bun-braids", name: "Man Bun Braids" },
  { file: "hair-revival", name: "Before & After Hair Revival" },
  { file: "cut-silk-press-style", name: "Cut, Silk Press & Style" },
];

export default function Portfolio() {
  return (
    <section id="portfolio" className="py-32 px-6 bg-background">
      <div className="max-w-6xl mx-auto">
        <h2
          className="font-display text-text-primary text-center mb-14"
          style={{ fontSize: "clamp(2.5rem, 5vw, 4.5rem)" }}
        >
          Ashley&rsquo;s <span className="text-gradient-gold italic">Work</span>
        </h2>

        {/* The first photo is double height (double width on phones), so 7 photos fill the grid. */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {PHOTOS.map((p, i) => (
            <figure
              key={p.file}
              className={`relative overflow-hidden rounded-2xl ${
                i === 0
                  ? "col-span-2 aspect-square lg:col-span-1 lg:row-span-2 lg:aspect-auto"
                  : "aspect-[4/5]"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/portfolio/${p.file}.webp`}
                alt={`${p.name} by Ashley Harris`}
                loading="lazy"
                className={`absolute inset-0 h-full w-full object-cover ${p.position ?? ""}`}
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-10 text-sm text-[#FDF8F0]">
                {p.name}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
