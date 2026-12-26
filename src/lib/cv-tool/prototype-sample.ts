export type PrototypeKeyword = {
  text: string;
  priority: 1 | 2;
};

export const PROTOTYPE_KEYWORDS: PrototypeKeyword[] = [
  { text: "product design", priority: 1 },
  { text: "design direction", priority: 1 },
  { text: "design system", priority: 1 },
  { text: "critiques", priority: 1 },
  { text: "career framework", priority: 1 },
  { text: "B2B SaaS", priority: 1 },
  { text: "AI-powered", priority: 1 },
  { text: "stakeholders", priority: 1 },
  { text: "design judgment", priority: 1 },
  { text: "Retail or commerce", priority: 2 },
];

export const PROTOTYPE_JD = `Senior Manager, Product Design @ Lightspeed Commerce, Inc.

Location: Melbourne. Other locations: Sydney. Hybrid.

## About the role

We're looking for a Senior Manager, Product Design to join our Retail Core & Inventory design.

This role covers the core of commerce: managing products and stock across locations, buying and receiving goods, getting new merchants up and running, and helping them grow with the platform, on web and mobile. It sits at the centre of a complex, multi-product commerce platform, so the experiences we design here shape how merchants feel about everything else Lightspeed offers.

You'll set the design direction for Retail Core & Inventory and manage a team of 8 product designers, from mid-level to Senior and Staff. You'll work with the Product and Engineering leaders for the group to decide what we build and why. Design quality, craft and how AI changes the way we work are focus areas right now.

## What you'll be doing

- Set the design direction. Own the design vision for Retail Core & Inventory and tie it to merchant needs and business goals.
- Shape strategy with Product and Engineering. Work with Product and Engineering leads on problem framing, priorities and the roadmap.
- Align across the platform. Make the case for shared patterns and evolving our design system.
- Set and raise the quality bar. Run regular critiques and design reviews so the work keeps getting better.
- Grow the team. Assess designers against a career framework, set clear goals and give regular, specific feedback.

## What you need to bring

- Significant experience working in product design, including managing product designers across levels.
- A portfolio that shows your own design judgment and the work of teams you've led.
- Experience assessing designers against a career framework and growing them.
- Experience designing and shipping AI-powered features or products in B2B SaaS.
- Experience leading design on a complex, multi-product platform and aligning with adjacent teams and senior stakeholders.
- Experience designing data-heavy operational workflows across web and mobile. Retail or commerce experience is a strong plus.
`;

export const PROTOTYPE_TOPICS = [
  {
    slug: "keywords",
    name: "Keywords",
    summary: "Compare Side rail with five alternative keyword layouts on one page.",
  },
] as const;

export type PrototypeTopicSlug = (typeof PROTOTYPE_TOPICS)[number]["slug"];

export const KEYWORD_PROTOTYPES = [
  {
    slug: "side-rail",
    name: "Side rail",
    summary: "A narrow keyword rail stays beside the job description, so the reading column stays wide.",
  },
  {
    slug: "brief-stack",
    name: "Brief stack",
    summary: "The left column stacks a short job brief, a numbered keyword list, and the job description as plain reading text.",
  },
  {
    slug: "quote-board",
    name: "Quote board",
    summary: "The keyword panel is a board of quoted job-description lines, and the job description itself uses underlined keywords.",
  },
  {
    slug: "ink-panel",
    name: "Ink panel",
    summary: "The keyword panel is a dark ink column, and the job description stays on paper with the role title set apart.",
  },
  {
    slug: "bottom-dock",
    name: "Bottom dock",
    summary: "The job description fills the left column, and the keyword panel stays docked along the bottom.",
  },
  {
    slug: "section-nest",
    name: "Section nest",
    summary: "Each job-description section is its own card, with the keywords from that section nested inside it.",
  },
] as const;

export const REMOVED_KEYWORD_LAYOUTS = [
  "chip-strip",
  "priority-tabs",
  "reading-margin",
  "ledger",
] as const;

export type KeywordPrototypeSlug = (typeof KEYWORD_PROTOTYPES)[number]["slug"];
