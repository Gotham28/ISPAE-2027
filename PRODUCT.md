# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Vite + React (TypeScript multi-view web application across Home, Scientific Programme, Workshops, Faculty & Committee, Venues & Travel, About & Flyers, and Contact & Registration)

## Users

Pediatric endocrinologists, pediatricians, clinical fellows and trainees (PET programme), researchers, international/national faculty, sponsors, and organising committee members preparing to attend or present at the **10th ISPAE Biennial Meeting 2027** in Keralam.

## Product Purpose

Serve as the official conference portal for the **10th ISPAE Biennial Meeting 2027** (15–17 October 2027 at Hotel Udayasamudra, Kovalam, Thiruvananthapuram, Keralam) and its preceding **PET Programme** (Pediatric Endocrinology Training programme, 12–15 October 2027 at Poovar Island Resort, Poovar), hosted by **KAPE & IAP TVM** under the **Indian Society for Pediatric and Adolescent Endocrinology (ISPAE)**. Combines Kerala cultural festival theatre and scenic backwaters identity with searchable `ispae2026.com` academic schedules, faculty rosters, and workshop curricula.

## Positioning

Marries ultra-condensed monumental `Anton` display typography and a rich radial-and-linear crimson gradient + temple-gold opening with the transparent Kathakali dancer centerpiece (`kathakali-hero.png`), compact 4×2 color-tinted hover-reveal guest portraits, rich generated clinical/Kerala venue imagery (`public/images/generated/*.jpg`, `public/images/hotel-udayasamudra.jpg`), and a Solytes-inspired Kerala backwaters scenic footer (`public/images/footer-keralam-backwaters.jpg`) alongside real `ispae2026.com` schedules, workshops, and 106 alphabetical speakers labeled truthfully as 2026 reference benchmarks pending 2027 specifics.

## Operating Context

Delegates visit on desktop and mobile to confirm 2027 dates and coastal venues (Kovalam & Poovar), tap the primary **REGISTER NOW** CTA in the hero or **REGISTER** in the top navigation, preview the 8-column invited guest & patron ribbon, explore 5 auto-advancing visual scientific spotlight tracks, search sessions and faculty, read leadership quotes and FAQs, and look up a registration they already made (new registration is built but switched off).

## Capabilities and Constraints

- **Hero Theatre:** Edge-to-edge full-bleed crimson gradient (`#4b0710` → `#8e1220` → `#b8182b` → `#720d19` → `#47050c`), static from initial load (`t = 0`), revealing sequential `I S P A E 2027` characters one by one in `#ffd65c` before revealing bold `Manrope 800` underlined top nav links (ending in **REGISTER**), centered transparent **Kathakali dancer PNG** (`public/images/kathakali-hero.png`), `WELCOME TO KERALAM · 15–17 OCT 2027`, `HOTEL UDAYASAMUDRA, KOVALAM · PET AT POOVAR`, bold **REGISTER NOW** button (`#ffd65c` surface / `#1c0306` text routing to the Registration page), and `HOSTED BY KAPE & IAP TVM`, with a scroll-linked `.tana-hero-stage` `--hero-scroll` transition into Section 2.
- **Invited Guests Ribbon:** Margin-to-margin 8-column compact row (`repeat(8, minmax(0, 1fr))`, `4 / 4.8` cards) of all 8 verified portraits from `ispae2026.com`; rests in monochrome `multiply` duotone and reveals natural full color on hover/focus with a dark scrim, top role label, and solid legible `#e3fc38` condensed name overlay (`@media (hover: none)` keeps role and name visible on touch screens).
- **Scientific Spotlight & Editorial Sections:** Uses 8 bespoke photorealistic editorial images (`public/images/generated/spotlight-1.jpg`–`5.jpg`, `banner-search.jpg`, `testimonial-portrait.jpg`, `faq-vertical.jpg`) across a `6000ms` auto-advancing 5-track spotlight (pauses on hover/focus, with a vertical side progress bar), the verified twilight photograph of **Hotel Udayasamudra** (`public/images/hotel-udayasamudra.jpg`) in Section 5 and Venues, and the panoramic Kerala backwaters landscape (`public/images/footer-keralam-backwaters.jpg`) in a Solytes-style 4-column footer with a floating white pill action bar.
- **Registration status page:** Accessible via the `REGISTER` nav route (`ContactPage`). Built and tested, and closed by its switch in `src/config/event.ts`: delegates can only look up a registration they already made, with its reference and email. The form for new registrations, online payment and receipts stay off until the organisers approve fees and payment.
- **Abstracts:** The submission portal, faculty review and coordinator desk are built and closed by their switch. The guidelines are published as a draft with provisional dates, because the Scientific Committee has not approved them in writing.
- **Association logos:** All six associations have agreed, so all six are shown on the home page. A logo is hidden if its association is not marked as confirmed.
- **Trip planner:** Plans days around the meeting, PET, both, or neither.
- Unannounced 2027 details (tariffs, registration links, 2027 speaker roster) remain truthfully labeled `2026 Reference` (`2027 TBA`).

## Brand Commitments

- **Visual Direction:** Deep crimson & gold hero stage (`#4b0710`–`#b8182b`–`#47050c` + `#ffd65c`), pure `#ffffff` editorial canvas, electric chartreuse-lime (`#e3fc38`, `#3f7300`, `#488200`, `#5c7c00`), coral-red (`#ff4c3b` display / `#c62819` body ink), condensed uppercase `Anton` display headings paired with `Manrope` (`400`–`800`), transparent full-skirted Kathakali hero cutout, duotone hover portrait grid, and Kerala backwaters panoramic footer.
- **Preserved User Assets:** Full-skirted Kathakali PNG cutout (`public/images/kathakali-hero.png`), Hotel Udayasamudra venue photo (`public/images/hotel-udayasamudra.jpg`), panoramic Kerala backwaters scenic illustration (`public/images/footer-keralam-backwaters.jpg`), and official 2027 Keralam announcement poster (`public/images/ispae-2027-poster.jpg`).

## Evidence on Hand

- Transparent Kathakali PNG cutout (`public/images/kathakali-hero.png`, 853×1024 RGBA).
- Verified user photos (`public/images/hotel-udayasamudra.jpg`, `public/images/footer-keralam-backwaters.jpg`, `public/images/ispae-2027-poster.jpg`).
- Downloaded portraits of 5 patrons/advisors/leads and 3 international faculty, plus 8 generated editorial photographs under `public/images/generated/`.
- Full extracted text from `https://ispae2026.com/` (Day 1 & Day 2 Scientific Programme, Workshops 1–3, 106 alphabetical faculty names, Hyatt tariff benchmark, 7 travel PDFs, 2 brochure PDFs, and secretariat contact details).

## Product Principles

1. **Reference-faithful cultural theatre:** Deliver crisp crimson-and-gold layered typography, sequential character choreography, and Solytes-style panoramic closing without wireframe placeholders.
2. **Real guest & venue photography:** Showcase all 8 verified ISPAE portraits, Hotel Udayasamudra Kovalam, Poovar backwaters, and bespoke coastal auditorium visuals.
3. **Truthful edition transparency:** Distinguish confirmed 2027 Keralam dates and Kovalam/Poovar venues from `ispae2026.com` reference schedules, faculty, and tariffs.
4. **Functional conference depth:** Keep all search inputs, spotlight track rails, FAQ accordions, welcome message switchers, modals, and subpage views genuinely interactive.

## Accessibility & Inclusion

Keyboard-accessible bold underlined nav links, high-contrast `:focus-visible` outlines tuned per background surface (`#ffd65c` on crimson hero/header, `#e3fc38` on dark search banner, `--ring` `#630914` on light surfaces), accessible accordion controls, modals, `prefers-reduced-motion` safeguards, and WCAG AA contrast across all text and badges.
