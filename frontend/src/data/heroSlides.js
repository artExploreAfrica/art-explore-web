// The home page's hero slides. `bg` is the default photo; an admin can replace it
// on the Homepage hero page. The ids match HERO_SLIDE_IDS in the backend
// (src/validators/heroSlide.validator.ts).
//
// Headline: three lines. `accent` is set in Instrument Serif Italic at
// the end of the third line.
export const SLIDES = [
  {
    id: "discover",
    eyebrow: "01 — Lagos Art District",
    lines: ["Discover", "Art & Cultural", "Spaces"],
    accent: "in Lagos",
    desc: "From the landmark institutions of Victoria Island to the raw creative energy of Yaba — every gallery, studio and exhibition space, mapped and ready to explore.",
    cta: [
      { label: "Open Map", to: "/map", solid: true },
      { label: "Browse Spaces", to: "/galleries", solid: false, arrow: true },
    ],
    bg: "/images/hero/quintessence.jpg",
    bgPos: "50% 40%",
  },
  {
    id: "wunika",
    eyebrow: "02 — Featured Space",
    lines: ["Featured Space", "Wunika", ""],
    accent: "in Lagos",
    desc: "Contemporary art, craft and culture — Wunika's creative studio is an unmissable destination at the heart of Lagos.",
    cta: [
      { label: "Visit Space", to: "/galleries", solid: true },
      { label: "All Spaces", to: "/galleries", solid: false, arrow: true },
    ],
    bg: "/images/hero/smo.jpg",
    bgPos: "50% 55%",
  },
  {
    id: "biennial",
    eyebrow: "03 — Now Showing",
    lines: ["Go Check Out", "The Biennial", ""],
    accent: "at Eko Atlantic",
    desc: "The Lagos Biennial brings together artists from across Africa and the diaspora at a landmark pavilion on Eko Atlantic, Victoria Island.",
    cta: [
      { label: "Find Out More", to: "/galleries", solid: true },
      { label: "Browse Spaces", to: "/galleries", solid: false, arrow: true },
    ],
    bg: "/images/hero/tiwani.webp",
    bgPos: "50% 50%",
  },
  {
    id: "tags",
    eyebrow: "04 — Browse by Category",
    // lines, desc and cta are filled in from the tag picked for this visit
    bg: "/images/hero/ko-art-space.webp",
    bgPos: "50% 45%",
  },
];
