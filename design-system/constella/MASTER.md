# Constella — Design System (MASTER, v6 "The Observatory")

> v6 supersedes everything below. Chosen 2026-12-11 after studying 20+ of the owner's own SDP42 projects (OHMEN,
> FleetPulse, OpsDesk, Vyapar, Grip Guild, Elevate, stadium portfolio, guestexperience, driftward, isacaps, parallel,
> agentx, east-coast-freight-desk…). Their shared level: one creative north star that is the product, the brand and the
> UI; named rules; signature instrument components; a cinematic 3D landing; grotesk display + italic serif accents.

## Creative North Star: "Every partner is a star."
CNL's partner network is a night sky and Constella is the observatory.
- **Brightness (magnitude)** = 12-month spend. **Spectrum** = the partner's division mix.
- **Absorption lines** (dark gaps in the spectrum) = divisions the partner buys elsewhere: the wallet gap.
- **A constellation** = a solution: products joined into one integrated offer.
- **Morning brief** = three stars worth your time today. **Impact twin** = the sky before and after.

## Colour
| Token | Hex | Role |
|---|---|---|
| sky / void | `#070918` / `#05061a` | ground |
| dome / dome-2 / dome-3 | `#0e1128` / `#151a38` / `#1c2246` | surfaces (opaque; no glass on content) |
| star | `#ece4d6` | text (starlight ivory) |
| dust | `#aba6bc` | secondary text (≥ 7:1 on sky) |
| **polaris** | `#f6c66b` | the one accent: primary action, focus, "the thing you are looking at" |
| ice | `#8fb8ff` | selection, info, synthetic-data badge |
| good / caution / alert | `#5fddb8` / `#ffb45e` / `#ff6b7a` | state |

**Stellar classes (divisions):** EB `#7c9bff` · HON `#f6c66b` · FMSG `#ff8a65` · FMCT `#c39bff` · SVC `#5fddb8`.

Implementation note: Tailwind's `white` is re-pointed to the dome surface and `ink` to starlight, so `bg-white`
is a panel and `text-ink` is ivory everywhere.

## Type
Instrument Sans (UI + display, 600, −0.045em at display sizes) · **Instrument Serif italic** for one accent word per
heading (page titles accent their last word in polaris) · JetBrains Mono for every figure, ID and label.

## Named rules
- **The Starlight Rule.** Only data glows (stars, status dots, the active nav star). Panels never glow.
- **The Spectrum Rule.** Division colours appear only for divisions.
- **No grids, no glass on content, no stripes.** Texture is star dust only (body::before, drifting, off under reduced motion).
- **Honest data.** Synthetic/illustrative badges stay on every screen; neutral wording (never "fraud").

## Motion
Focus-pull reveals (blur 6px → 0, rise 18px, 0.7s expo-out) on every card; page titles rise word by word; route change
is a focus pull; nav active state is a sprung polaris pill; counts roll up when seen; ZoomPan on diagrams; Lenis +
GSAP only on the landing. `MotionConfig reducedMotion="user"` everywhere.

---

# Constella — Design System (MASTER, v4 "Night Atlas · Stone & Gold")

> v4 supersedes v3 below. Chosen after user feedback (no grids, no Bauhaus/retro, no glass prism, "realistic").
> Palette from UI UX Pro Max `--domain color` row **Luxury/Premium Brand** (premium black + gold accent),
> anchored to CNL's yellow logo.

- **Landing**: one realistic 3D object — a night-side globe facing India with gold partner-city lights and
  routing arcs; scroll zooms orbit → India → Pune (three chapters, sticky stage, smooth camera damping).
- **App**: warm stone canvas `#F7F5F1`, ink `#1C1917`, warm-black sidebar, gold accent `#A16207` (text) /
  `#F5B700` (fills). Division inks are muted and realistic: EB slate `#3E5C76`, Brands gold `#C99A2E`,
  Gadgets terracotta `#C2553D`, Consumer plum `#6B4E71`, Annuity sage `#3F7D5C`.
- **3D in-app**: account-twin disc stack, product-universe graph. **Every metric card carries a
  "How this is calculated & why it matters" panel.**
- Type: DM Sans (Premium Sans pairing) + JetBrains Mono for figures.

---

# Constella — Design System (MASTER, v3 "Liquid Glass Prism")

Chosen by the user from three skill-backed options (v1 paper atlas and v2 Bauhaus were rejected as
common/retro). Sources: UI UX Pro Max `--domain style` rows **Liquid Glass** and **Spatial UI (VisionOS)**,
typography pairing **Premium Sans (DM Sans)**.

## Metaphor
A partner is white light. CNL's divisions are the spectrum. Today the prism *splits* the partner into five
separate beams (silos). Constella *recombines* them: on scroll the beams fold back into one white beam — the
integrated solution. Small glass shards drifting in the scene are individual SKUs.

| Division | Spectrum colour |
|---|---|
| EB — Enterprise Business | `#3B6BFF` |
| HON — Licensed & Own Brands (Honeywell, AT&T, WOZOYO) | `#F5B700` (CNL logo gold) |
| FMSG — social-media gadgets & drones | `#FF4D6D` |
| FMCT — consumer tech & AI workstations | `#8B5CF6` |
| SVC — services & annuity | `#10B981` |

## Materials (skill: Spatial UI variables)
- Page: pearl `#F5F6FA` with 3–5 slow, large, blurred colour fields (the light the glass refracts). No grids, no lines.
- **Glass (navigation, controls, overlays only)**: `rgba(255,255,255,.42)`, `backdrop-filter: blur(28px) saturate(180%)`,
  1px inner highlight `rgba(255,255,255,.75)`, iridescent hairline edge, radius 24px, shadow `0 8px 32px rgba(14,18,32,.10)`.
- **Content layer (cards, tables, charts)**: near-opaque `rgba(255,255,255,.82)`, blur 12px, radius 20px — the skill says
  keep content on a separate, legible layer.
- `@media (prefers-reduced-transparency: reduce)` → opaque white panels.

## Type
- DM Sans variable — display 600–700, tracking −0.035em, sentence case; body 16px / 1.55.
- JetBrains Mono for figures and labels (tabular numbers).
- Ink `#0E1220`, secondary `#5B6275` (≥ 7:1 on pearl).

## Motion
- Landing: GSAP ScrollTrigger pin + scrub drives the prism stage (split → converge → white beam). SplitText-style
  word rises; fluid morph transitions (skill: "fluid morph transitions"). 600–900 ms `expo.out`.
- App: 150–250 ms, scale-on-focus 1.02, no scroll-jacking.
- Reduced motion → static final states.

## Do not
Retro/Bauhaus geometry, hard offset shadows, dark grid backgrounds, neon-on-black, purple-pink AI gradients as
backgrounds, glass on dense text.
