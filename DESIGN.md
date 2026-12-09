---
name: "ISPAE 2027 Keralam"
description: "High-impact Keralam cultural editorial theatre for the 10th ISPAE Biennial Meeting 2027, layering monumental condensed Anton typography, a deep crimson-and-gold Kathakali hero, sharp 0px editorial blocks, an 8-column duotone guest ribbon, and an official 7-section delegate registration flow."
colors:
  crimson-top: "#4b0710"
  crimson-mid: "#b8182b"
  crimson-bottom: "#630914"
  crimson-deep: "#47050c"
  crimson-ink: "#1c0306"
  hero-gold: "#ffd65c"
  hero-gold-hover: "#ffe17d"
  coral-red: "#ff4c3b"
  coral-text: "#c62819"
  coral-soft: "#e66a5e"
  acid-chartreuse: "#e3fc38"
  lime-sweep: "#ecfe6c"
  editorial-lime: "#488200"
  inline-lime: "#3f7300"
  faq-lime: "#5c7c00"
  lime-ink: "#172108"
  heritage-gold: "#8b6914"
  cobalt-top: "#335494"
  cobalt-mid: "#3d60a3"
  cobalt-bottom: "#2b4782"
  duotone-olive: "#9ea714"
  duotone-lime: "#6bc413"
  duotone-coral: "#e85c4a"
  duotone-teal: "#2094ad"
  duotone-amber: "#c79a26"
  pure-white: "#ffffff"
  paper-subtle: "#f5f6f7"
  hairline-gray: "#d8dadc"
  ink-border: "#232524"
  charcoal-ink: "#14171a"
  muted-slate: "#555c63"
  charcoal-btn: "#2b2d2c"
typography:
  display:
    fontFamily: "'Anton', sans-serif"
    fontSize: "clamp(78px, 19.5vw, 290px)"
    fontWeight: 400
    lineHeight: 0.86
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "'Anton', sans-serif"
    fontSize: "clamp(46px, 6vw, 84px)"
    fontWeight: 400
    lineHeight: 0.92
    letterSpacing: "-0.015em"
  title:
    fontFamily: "'Anton', sans-serif"
    fontSize: "clamp(32px, 4vw, 52px)"
    fontWeight: 400
    lineHeight: 0.96
    letterSpacing: "normal"
  body:
    fontFamily: "'Manrope', system-ui, -apple-system, sans-serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "normal"
  label:
    fontFamily: "'Manrope', system-ui, -apple-system, sans-serif"
    fontSize: "13px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "0.06em"
rounded:
  none: "0px"
spacing:
  xs: "8px"
  sm: "14px"
  md: "24px"
  lg: "36px"
  xl: "56px"
  section: "84px"
components:
  button-hero-register:
    backgroundColor: "{colors.hero-gold}"
    textColor: "{colors.crimson-ink}"
    rounded: "{rounded.none}"
    padding: "13px 24px"
  button-hero-register-hover:
    backgroundColor: "{colors.hero-gold-hover}"
  button-dark:
    backgroundColor: "{colors.charcoal-btn}"
    textColor: "{colors.pure-white}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "13px 24px"
  button-dark-hover:
    backgroundColor: "#111312"
  button-lime:
    backgroundColor: "{colors.acid-chartreuse}"
    textColor: "{colors.lime-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "12px 22px"
  button-lime-hover:
    backgroundColor: "#d5f128"
  button-outline:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "13px 22px"
  button-outline-hover:
    backgroundColor: "{colors.paper-subtle}"
  chip-badge:
    backgroundColor: "{colors.paper-subtle}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "6px 14px"
  seg-pill:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.muted-slate}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "9px 16px"
  seg-pill-active:
    backgroundColor: "{colors.charcoal-btn}"
    textColor: "{colors.acid-chartreuse}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "9px 16px"
  card-guest:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.acid-chartreuse}"
    rounded: "{rounded.none}"
    padding: "0px"
  card-dyk:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.charcoal-ink}"
    rounded: "{rounded.none}"
    padding: "16px 20px"
  faq-item:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "20px 0px"
  input-field:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.charcoal-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.none}"
    padding: "10px 12px"
  reg-form-card:
    backgroundColor: "{colors.pure-white}"
    textColor: "{colors.charcoal-ink}"
    rounded: "{rounded.none}"
    padding: "32px"
  nav-header-solid:
    backgroundColor: "{colors.crimson-top}"
    textColor: "{colors.hero-gold}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "20px 0px"
---

# Design System: ISPAE 2027 Keralam

## Overview

**Creative North Star: "Keralam Cultural Editorial Theatre"**

ISPAE 2027 Keralam swaps calm botanical SaaS cards for high-impact cultural editorial theatre. The first viewport opens immediately at `t=0ms` on a static full-bleed deep crimson sky gradient (`#4b0710` → `#8e1220` → `#b8182b` → `#720d19` → `#47050c`, backed by a centered radial crimson glow), orchestrated from `App.tsx` via a double-`requestAnimationFrame` `heroReady` state (`[data-hero-ready]`) shared across `Header` and `Hero`. Rather than zooming or clipping the background box at `t=0ms`, the entrance begins with a sequential character-by-character reveal of monumental Hero Gold (`#ffd65c`) `Anton` typography (`I S P A E 2027`, starting at `0.14s` with `+90ms` per character and finishing around `1.08s`), strictly followed at `>= 1.12s` by the full-skirted transparent Kathakali dancer cutout (`public/images/kathakali-hero.png`), bold `800`-weight gold single-row underlined navigation ending in `REGISTER` (`1.15s+`), masked bottom-left and bottom-right venue/host callouts (`1.24s+`, `1.38s+`), mid-right venue copy (`1.32s+`), and a high-contrast `REGISTER NOW` CTA button (`1.44s`) routing to the `contact` registration view. On scroll, passive `--hero-scroll` transforms on `.tana-hero-stage` (`translateY(-40px)` + `scale(0.965)`) hand off directly into Section 2's `[data-reveal="guests"]` "Move to top / scale up" entrance (`translateY(80px) scale(0.93)` → `translateY(0) scale(1)`).

Below the hero, the canvas shifts abruptly to pure white paper (`#ffffff`) and sharp `0px` rectangular structure across `84px` vertical section bands with enlarged `18px` body typography (`15.5px`–`20px` across editorial paragraphs). A root-level `useSectionReveal(view)` hook (`IntersectionObserver` paired with an above-the-fold scroll fallback across all routes) orchestrates clip-path wipes and staggered entrances through an 8-column margin-to-margin duotone guest portrait ribbon (`repeat(8, minmax(0, 1fr))`), an auto-advancing `6000ms` 5-track spotlight showcase with a vertical side progress bar (`.tana-spotlight-progress-col`), a full-width dark search banner with live autocomplete, a leadership quote and Hotel Udayasamudra event split, `grid-template-rows` FAQ accordions, and a Solytes-inspired 4-column directory footer (`public/images/footer-keralam-backwaters.jpg`) anchored by a floating white pill action bar. On the `REGISTER` route (`ContactPage` / `ContactSection`), delegates complete an Official 7-Section ISPAE 2027 Registration Form with KAPE Axis Bank details and UTR confirmation.

The system explicitly rejects calm rounded-pill content cards, outer presentation frames or zoom/clip-path boxes wrapping the hero at initial load, and unbadged mixing of 2026 Ahmedabad reference schedules with confirmed 2027 Kovalam and Poovar commitments.

**Key Characteristics:**
- Static full-bleed Crimson & Gold hero (`#4b0710`–`#b8182b`–`#47050c` with `#ffd65c` wordmark, overlays, and `REGISTER NOW` CTA) governed by `App.tsx` double-rAF `heroReady` choreography (`I S P A E 2027` sequential reveal `0.14s`–`1.08s`, followed at `>= 1.12s` by dancer, header nav, callouts, and CTA) and scroll-linked `.tana-hero-stage` `--hero-scroll` scaling into Section 2's `[data-reveal="guests"]` move-to-top / scale-up reveal.
- Bold `800`-weight Hero Gold navigation (`clamp(15px, 1.25vw, 18px)`, `0.06em` uppercase, underlined, ending in `REGISTER`) across both the overlay home header and sticky `#4b0710` subpage header, backed by self-hosted `@fontsource/manrope/800.css`.
- Enlarged `18px` body base (`line-height: 1.65`) and generous editorial paragraph scale (`19px` guests intro, `18.5px` spotlight copy, `20px` leadership quote, `18px` event lead, `17.5px` event sub-copy, `17px` FAQ answers, `15.5px` DYK & footer blurb) paired with single-weight (`400`) condensed uppercase `Anton` display statements.
- High-contrast multi-surface accent system: Hero Gold (`#ffd65c` / `#ffe17d`) and Crimson Ink (`#1c0306`, `14.11:1` CTA contrast) on crimson surfaces; Acid Chartreuse (`#e3fc38` and `--lime-sweep` `#ecfe6c` on dark surfaces and guest hover overlays, stepping to `#488200`/`#3f7300`/`#5c7c00` on white) balanced against Coral Red (`#ff4c3b` display / `#c62819` body accents) and Heritage Gold (`#8b6914`).
- Strict `0px` sharp square corners across buttons, cards, badges, inputs, 7-section registration fieldsets, modals, and portrait frames bounded by `1px` hairlines, paired with an 8-column `mix-blend-mode: multiply` duotone portrait ribbon (`@media (hover: none)` touch fallback), surface-aware `:focus-visible` rings (`#ffd65c`, `#e3fc38`, `#630914`), and the `6000ms` auto-advancing Spotlight progress rail.

## Colors

A theatrical crimson-and-gold opening paired with daylight white editorial pages, electric chartreuse and coral-red section accents, duotone portrait washes, and crisp neutral inks.

### Primary
- **Crimson Top** (`#4b0710`): Upper stop of the static full-bleed hero gradient, `.tana-hero` resting background, and sticky solid subpage header background (`.tana-header.is-solid`).
- **Crimson Mid** (`#b8182b`): Midpoint stop (`54%`) of the diagonal hero crimson gradient behind the Kathakali silhouette.
- **Crimson Bottom** (`#630914`): Lower crimson accent used for the solid mobile hero bottom metadata strip (`.tana-hero-overlays` at `<= 760px`), footer wordmark and icon hover state, registration form banner/selected choice accents, `.form-field` focus borders, and global light-surface keyboard `:focus-visible` ring (`--ring`).
- **Crimson Deep** (`#47050c`): Deepest bottom-right stop (`100%`) of the hero diagonal gradient.
- **Crimson Ink** (`#1c0306`): Deep burgundy-black ink paired with Hero Gold (`#ffd65c`) on `.tana-hero-register-btn` (`REGISTER NOW`, `14.11:1` WCAG contrast) and selected registration choice labels.
- **Hero Gold** (`#ffd65c`): Monumental hero `ISPAE 2027` wordmark, corner hero headlines and venue overlays, desktop `.tana-nav-link` labels and underlines (`rgba(255, 214, 92, 0.68)`), mobile `.tana-mobile-bar` wordmark and menu button (`rgba(255, 214, 92, 0.14)` fill / `0.44` border), `.tana-hero-register-btn` fill and `2px` border, and header/hero `:focus-visible` focus rings.
- **Hero Gold Hover** (`#ffe17d`): Hover and active state highlight for `.tana-nav-link` text and underline, and hover fill/border for `.tana-hero-register-btn:hover`.
- **Coral Red** (`#ff4c3b`): Monumental `Anton` display titles for `INVITED GUESTS`, `FROM OUR / ORGANISING LEADERSHIP`, `DID YOU KNOW?`, subpage `h1` heroes, active drawer labels, and text carets.
- **Coral Text** (`#c62819`): Contrast-adjusted crimson-coral used for smaller inline body highlights, session timestamps, inline links, poster action links, and subpage metadata sublines on white.
- **Coral Soft** (`#e66a5e`): Delicate `1px` border stroke framing the `Did You Know?` editorial callout box.

### Secondary
- **Acid Chartreuse** (`#e3fc38`): Dark search banner display titles, guest card hover/touch name and role highlights (`.tana-guest-hover-name`, `.tana-guest-hover-role`), active track card numbers, active segmented filter text (`.seg-pill.is-active`), primary `.btn-lime` fills, dark search banner `:focus-visible` outlines, and text selection backgrounds.
- **Lime Sweep** (`#ecfe6c`): High-luminance pale chartreuse token (`--lime-sweep`) defined in `src/styles/tokens.css` for kinetic sweep highlights and electric lime edge accents over dark surfaces.
- **Editorial Lime** (`#488200`): Darker readable green reserved for large `Anton` Spotlight track headlines, vertical/horizontal progress bar fills (`.tana-spotlight-progress-fill`), inline highlight gradient anchor, and highlight list check icons on white paper.
- **Inline Lime** (`#3f7300`): Deep forest-lime emphasis inside Spotlight narrative paragraphs, `.tana-sub-stack-pill`, active progress index numbers, and registration confirmation check icons on `#ffffff`.
- **FAQ Lime** (`#5c7c00`): Display headline tone for the oversized `FREQUENT QUESTIONS` anchor on pure white.
- **Lime Ink** (`#172108`): Deep olive-black ink paired strictly with Acid Chartreuse button fills and text selection highlights.
- **Heritage Gold** (`#8b6914`): Warm ochre-gold display accent reserved for the `WHAT'S THE EVENT` editorial subhead.
- **Cobalt Top** (`#335494`): Legacy system token retained in `src/styles/tokens.css` (superseded in the hero by `--crimson-top` and on form focus borders by `--crimson-bottom`).
- **Cobalt Mid** (`#3d60a3`): Legacy sky-gradient token retained in `src/styles/tokens.css` (superseded in the hero by `--crimson-mid`).
- **Cobalt Bottom** (`#2b4782`): Legacy sky-gradient token retained in `src/styles/tokens.css` (superseded in the hero by `--crimson-bottom`).

### Tertiary
- **Duotone Olive** (`#9ea714`): `multiply` portrait tint for Card 1 in the 8-column guest ribbon.
- **Duotone Lime** (`#6bc413`): `multiply` portrait tint for Cards 2 and 8 in the 8-column guest ribbon and end stop of the `.tana-inline-lime` underline sweep.
- **Duotone Coral** (`#e85c4a`): `multiply` portrait tint for Cards 3 and 5 in the 8-column guest ribbon.
- **Duotone Teal** (`#2094ad`): `multiply` portrait tint for Cards 4 and 6 in the 8-column guest ribbon.
- **Duotone Amber** (`#c79a26`): `multiply` portrait tint for Card 7 in the 8-column guest ribbon.

### Neutral
- **Pure White** (`#ffffff`): Primary editorial canvas (`--background` / `--surface`), resting schedule cards, portrait cards, outline buttons, form fields, registration fieldsets, floating autocomplete dropdown, modal cards, and mobile drawer panel.
- **Paper Subtle** (`#f5f6f7`): Recessed neutral tint for `pill-badge` contexts, `roster-chip` faculty directory tiles, `is-break` schedule rows, bank details/confirmation panels, quote switchers, and outline button hover states.
- **Hairline Gray** (`#d8dadc`): Standard `1px` border framing cards, inputs, schedule rows, drawer items, progress track rails, and event insets.
- **Ink Border** (`#232524`): High-contrast `1px` border framing outline CTAs, floating search results, registration form card (`.reg-form-card`), form confirmation boxes, and centered dialogs.
- **Charcoal Ink** (`#14171a`): Primary body ink, dark search banner fallback background, and scrollbar thumb hover state.
- **Muted Slate** (`#555c63`): Secondary body prose, subpage lead copy, FAQ answers, inactive segmented tabs, and footer colophon text.
- **Charcoal Button** (`#2b2d2c`): Solid dark charcoal fill for `.tana-dark-cta`, active `.tana-track-card`, active quote switcher tabs, and active segmented filter tabs.

### Named Rules
**The High-Luminance Contrast Split Rule.** Hero Gold (`#ffd65c` / `#ffe17d`) commands dark crimson hero and header surfaces (paired with `#1c0306` Crimson Ink at `14.11:1` on button fills), electric Acid Chartreuse (`#e3fc38`) and `--lime-sweep` (`#ecfe6c`) command dark search, guest hover scrims, and active filter surfaces, and bright Coral Red (`#ff4c3b`) drives monumental white-paper headings, while white-ground small text and inline highlights step down automatically to `#488200`/`#3f7300`/`#5c7c00` and `#c62819` so copy remains legible.

**The Multiply Duotone Portrait Rule.** Landing guest portraits render as high-contrast grayscale (`brightness(1.18) contrast(1.08)`) under a `0.78`-opacity `mix-blend-mode: multiply` tint from the 5 duotone washes, clearing completely (`opacity: 0`) to full photographic color beneath a dark top/bottom scrim with solid `#e3fc38` role and `Anton` name overlays on `:hover`, `:focus-visible`, or `@media (hover: none)` touch devices.

## Typography

**Display Font:** `Anton` (with `sans-serif`; self-hosted `@fontsource/anton/400.css`)
**Body Font:** `Manrope` (with `system-ui, -apple-system, sans-serif`; self-hosted `@fontsource/manrope/{400,500,600,700,800}.css` imported in `src/main.tsx`)

**Character:** Theatrical vertical density meets enlarged editorial readability. Single-weight ultra-condensed `Anton` creates poster-scale architectural drama across the hero wordmark, hero `REGISTER NOW` CTA, and section anchors, while geometric `Manrope` scales from bold `800`-weight gold header links down to comfortable `15.5px`–`20px` editorial paragraphs (`18px` body base) and `13px`–`14px` clinical schedules and metadata.

### Hierarchy
- **Display** (`400`, `clamp(78px, 19.5vw, 290px)` hero / `clamp(64px, 9.2vw, 136px)` guests / `clamp(50px, 8.6vw, 128px)` search banner / `clamp(58px, 7.6vw, 114px)` FAQ, `0.86`–`0.88`, `-0.02em`, uppercase): Edge-to-edge hero wordmark (`ISPAE 2027` split into sequential character spans) and full-width landing section titles (`INVITED GUESTS`, `UNCOVER EVERY SESSION`, `FREQUENT QUESTIONS`).
- **Headline** (`400`, `clamp(46px, 6vw, 84px)` subpage `h1` & `.tana-coral-over` / `clamp(44px, 5.4vw, 76px)` spotlight title, `0.88`–`0.92`, `-0.015em` to `normal`, uppercase): Spotlight track titles, quote section framing (`FROM OUR / ORGANISING LEADERSHIP`), and subpage hero headings.
- **Title** (`400`, `clamp(32px, 4vw, 52px)` `.section-h2` & `clamp(38px, 4.2vw, 58px)` `WHAT'S THE EVENT` / `clamp(32px, 3.6vw, 48px)` registration banner / `32px` footer wordmark / `26px` `DID YOU KNOW?` / `20px` registration legend, `0.92`–`1.0`, uppercase): Sub-section headings, hero corner callouts (`clamp(32px, 3.8vw, 56px)` bottom-left, `clamp(30px, 3.6vw, 54px)` bottom-right, `clamp(18px, 1.55vw, 22px)` mid-right venue text), `.tana-hero-register-btn` (`clamp(18px, 1.5vw, 22px)`), and guest hover names (`clamp(16px, 1.35vw, 22px)`).
- **Body** (`400`, `18px` body base `1.65` / `20px` `.tana-quote-body` `1.6` / `19px` `.tana-guests-intro` `1.56` / `18.5px` `.tana-spotlight-copy` `1.66` / `18px` `.tana-event-lead` `1.62` & `.subpage-hero p` `1.66` & `.tana-faq-trigger` `700` / `17.5px` `.tana-event-sub` `1.64` / `17px` `.tana-faq-answer` `1.64` / `15.5px` `.tana-dyk-box p` `1.58` & `.tana-footer-blurb` `1.62` / `14px` schedule & footer links): Enlarged editorial narrative prose, leadership quotes, FAQ answers, and clinical timetable descriptions.
- **Label** (`700`–`800`, `clamp(15px, 1.25vw, 18px)` `800` header nav `.tana-nav-link` / `13px` `700` `.btn-lime`, `.btn-outline`, `.tana-spotlight-subline`, `.tana-faq-flyer-link` / `12px` `700` `.tana-dark-cta`, `.tana-outline-cta`, `.pill-badge`, `.meta-subline`, `.reg-bank-dl dt`, `1.25`, `0.04em`–`0.08em`, uppercase): Top navigation links, action buttons, edition badges, and metadata sublines.

### Named Rules
**The Monumental Single-Weight Display Rule.** `Anton` display headings remain permanently at `font-weight: 400`, `text-transform: uppercase`, tight line-height (`0.86`–`0.96`), and negative tracking (`-0.015em` to `-0.02em`) on oversized headlines; hierarchy is driven by extreme scale rather than bold weight variations.

**The Enlarged Editorial Copy Rule.** Body prose sets an `18px` (`1.65` line-height) baseline across the app, stepping up to `18.5px`–`20px` for spotlight narratives, guest intros, leadership quotes, and event leads, and never dropping below `15.5px` on compact callout boxes (`.tana-dyk-box p`) or footer blurbs (`.tana-footer-blurb`).

**The Tabular Schedule Rule.** Scientific session timestamps (`.session-time`) and `.tabular` data elements (including bank account numbers and IFSC codes in `.reg-bank-dl` and Spotlight progress indices) enforce `font-variant-numeric: tabular-nums` so multi-session timetable grids and numeric identifiers align cleanly without jitter.

## Layout

Content aligns inside `.tana-shell` (`min(1320px, calc(100% - 64px))` on desktop, tightening to `calc(100% - 32px)` at `760px` and below) with `84px` desktop section padding (`52px` on mobile). The home hero spans `100svh` (`min-height: 660px`, `max-height: 920px`) with an absolute single-row top navigation overlay (`z-index: 40`), stacking from the `ISPAE 2027` background wordmark (`z-index: 1`) through the centered `public/images/kathakali-hero.png` dancer (`z-index: 2`) and lower crimson legibility scrim (`::after`, `z-index: 3`) up to corner venue/host callouts and the mid-right `REGISTER NOW` CTA (`z-index: 4`, `pointer-events: auto` on `.tana-hero-mid-right`). As the user scrolls past the hero, `.tana-hero-stage` scales down (`translateY(calc(var(--hero-scroll, 0) * -40px)) scale(calc(1 - var(--hero-scroll, 0) * 0.035))`) while Section 2 (`[data-reveal="guests"]`) rises and scales into place (`translateY(80px) scale(0.93)` → `translateY(0) scale(1)`). Subpages wrap in `<main key={view} className="view-enter">` (`0.34s var(--ease-out)`) below a sticky solid `#4b0710` (`--crimson-top`) header bar (`border-bottom: 1px solid rgba(255, 214, 92, 0.24)`) above a `1.15fr 0.85fr` `.subpage-hero-grid` split (`44px` top, `36px` bottom).

Down the home page, sections alternate distinct grid geometries and mount `data-reveal` hooks managed centrally from `App.tsx` via `useSectionReveal(view)`:
- **Invited Guests (`tana-guests-grid`, `data-reveal="guests"`):** Margin-to-margin 8-column compact portrait ribbon (`repeat(8, minmax(0, 1fr))`, `12px` gap) beneath a flex header pairing `INVITED GUESTS` with a `48ch` `19px` intro lead.
- **Scientific Spotlight (`tana-track-strip` + `tana-spotlight-stage`, `data-reveal="spotlight"`):** A 5-column horizontal track selector strip (`repeat(5, minmax(0, 1fr))`, `12px` gap) above a `1fr 1fr 24px` stage (`32px` gap) pairing a `16 / 10` feature photo, `18.5px` copy + `tana-dyk-box` + CTA buttons, and a `24px` vertical side progress column (`.tana-spotlight-progress-col`) tracking the `6000ms` auto-advance cycle.
- **Search Banner (`tana-search-banner`, `data-reveal="banner"`):** Full-shell `520px`-min dark container (`28px 34px` padding) structuring monumental top text, offset mid-right text, and a `200px minmax(0, 540px) 1fr` bottom search bar row.
- **Leadership Quote & Event (`tana-experience-grid`, `data-reveal="experience"`):** `0.92fr 1.08fr` (`56px` gap) placing overlapping coral display typography across an `82%` `4:5` portrait frame beside a `20px` quote switcher and a `200px 1fr` event inset split (`18px` lead, `17.5px` sub-copy).
- **FAQ (`tana-faq-grid`, `data-reveal="faq"`):** `1.05fr 0.95fr` (`56px` gap) pairing border-divided `grid-template-rows` accordions (`17px` answers) above `FREQUENT QUESTIONS` with a sticky (`top: 96px`) `3:4` vertical flyer panel.
- **Registration (`ContactPage` / `ContactSection`):** `.reg-form-card` (`32px` padding) structuring 7 numbered `<fieldset>` groups (`form-grid-3` 3-col, `form-grid-2` 2-col, `reg-category-grid` 3-col, `reg-bank-dl` 2-col, and `reg-summary-grid` 2-col on submit) above a 3-column secretariat directory (`auto-fit, minmax(260px, 1fr)`).
- **Footer (`tana-footer`, `data-reveal="footer"`):** `1.35fr 1fr 1fr 1fr` (`36px` gap) 4-column directory (`ISPAE 2027` + `15.5px` blurb, `Explore`, `Congress`, `Connect`) overlapping `.tana-footer-scenic` (`public/images/footer-keralam-backwaters.jpg`, `clamp(290px, 31vw, 430px)`) and a floating white `.tana-footer-pill` action bar.

Two responsive breakpoints govern adaptation:
- **Tablet (`<= 1024px`):** Guest ribbon shifts from `8` columns to `4` (`repeat(4, minmax(0, 1fr))`); `.tana-track-strip` shifts from `5` columns to `2`; spotlight stage, experience, FAQ, footer columns, subpage-hero, `form-grid-3`, `reg-category-grid`, `reg-bank-dl`, and `reg-summary-grid` collapse to `1fr`; `.tana-spotlight-progress-col` flips horizontally (`flex-direction: row`, `4px` high track, `@keyframes spotlight-progress-fill-x`); and `.tana-faq-right` releases sticky positioning to `static`.
- **Mobile (`<= 760px`):** Shell gutters tighten to `16px`; desktop nav hides in favor of `.tana-mobile-bar` (`ISPAE 2027 · KERALAM` in `25px` Hero Gold `Anton` + `42px` gold-tinted menu button opening a `380px` slide-over white drawer); hero disables `--hero-scroll` transforms (`transform: none`), sizes `.tana-hero-wordmark` to `clamp(54px, 16.5vw, 110px)` (`-14vw` bottom margin) and `.tana-hero-dancer` to `min(94vw, 390px)`, and stacks `.tana-hero-overlays` below the dancer as a solid `#630914` (`--crimson-bottom`) metadata strip (`border-top: 1px solid rgba(255, 214, 92, 0.24)`) showing `22px` corner headlines plus a full-width `.tana-hero-mid-right` (`order: 3`) with `16px` venue text and full-width `18px` `REGISTER NOW` CTA; guest ribbon shifts to `2` columns (`repeat(2, minmax(0, 1fr))`); `.tana-track-strip`, event inset, search bottom row, `form-grid-2`, and session rows collapse to `1fr`; and `.tana-footer-pill` switches to `border-radius: 16px` stacked layout.

## Elevation & Depth

This is a **flat-paper, selective-overlay** system. At rest, editorial cards, schedule rows, portrait tiles, callout boxes, registration fieldsets, and accordions carry zero surface drop shadow—separated strictly by `#ffffff` versus `#f5f6f7` surface shifts and crisp `1px` borders (`#d8dadc`, `#232524`, or `#e66a5e`). Elevation is reserved exclusively for floating popovers, centered modal dialogs, frosted dark search inputs (`backdrop-filter: blur(8px)`), the floating scenic footer pill, hover depth on the hero `REGISTER NOW` CTA, and atmospheric legibility depth on the hero Kathakali layer.

### Shadow Vocabulary
- **Floating Surface Depth (`--shadow-float`):** (`box-shadow: 0 20px 50px rgba(15, 20, 26, 0.16)`) Separates the live `.tana-search-results` autocomplete dropdown and centered `.modal-card` lightboxes from underlying content.
- **Footer Pill Depth:** (`box-shadow: 0 14px 34px rgba(15, 20, 26, 0.14)`) Floats `.tana-footer-pill` cleanly over the panoramic Kerala backwaters footer image.
- **Hero Cutout Depth:** (`filter: drop-shadow(0 18px 36px rgba(32, 3, 8, 0.34))`) Grounds the transparent `kathakali-hero.png` dancer cutout in front of the monumental Hero Gold wordmark on the crimson gradient.
- **Hero CTA Hover Depth:** (`box-shadow: 0 12px 26px rgba(18, 2, 5, 0.36)`) Lifts `.tana-hero-register-btn:hover` cleanly off the crimson gradient and lower scrim.
- **Hero Bottom Scrim & Callout Legibility Shadow:** (`.tana-hero-stage::after` `linear-gradient(180deg, rgba(45, 4, 10, 0) 60%, rgba(36, 3, 8, 0.36) 100%)` paired with `text-shadow: 0 2px 18px rgba(32, 3, 8, 0.45)` on corner headings, `0 2px 14px rgba(32, 3, 8, 0.48)` on mid-right venue copy, and `0 2px 12px rgba(0, 0, 0, 0.78)` on guest hover names) Preserves crisp readability where display type crosses imagery or gradient edges.

### Named Rules
**The Flat-Paper, Floating-Overlay Rule.** Inline cards, portrait grids, schedule rows, registration fieldsets, and containers sit flush (`0` box-shadow) with `1px` structural hairlines; `--shadow-float` and backdrop blur appear only on floating search popovers, modals, the frosted banner search field, and the floating footer pill, with hover lift shadows restricted to the hero `REGISTER NOW` CTA.

## Shapes

Form language is **sharp and orthogonal (`0px`)** across every editorial block, button, badge, segmented filter, portrait card, callout box, registration fieldset, input field, mobile drawer, and dialog modal. The sole intentional exception is the Solytes-inspired floating footer action bar (`.tana-footer-pill`, `999px` on desktop / `16px` on mobile) and its `50%` circular icon buttons floating over the panoramic backwaters photograph.

Geometry comes from strict `aspect-ratio` framing, editorial layering, and clip-path wipe masks driven by `src/styles/tokens.css` motion curves (`--ease-out: cubic-bezier(0.22, 1, 0.36, 1)`, `--ease-wipe: cubic-bezier(0.76, 0, 0.24, 1)`) and timing scale (`--dur-fast: 240ms`, `--dur-medium: 540ms`, `--dur-reveal: 760ms`):
- **Aspect Ratios:** `4 / 4.8` on the 8-column landing duotone guest ribbon cards; `3 / 4` on the FAQ vertical flyer panel; `16 / 10` on the Spotlight feature frame and venue & event inset frames; `4 / 5` on the testimonial portrait frame; and `1 / 1` on subpage faculty cards.
- **Kathakali Hero Cutout & Clip-Path Masks:** `public/images/kathakali-hero.png` (`853×1024`, full yellow/green pleated skirt) rises inside the full-height crimson hero stage without an enclosing box wipe. Rectangular `clip-path: inset(...)` masks and `.tana-line-mask` (`overflow: hidden`) cleanly reveal lower-page portrait ribbons, search banners, headlines, and FAQ posters without rounded clipping.
- **Portrait Hover Scrims:** Duotone guest cards reveal `.tana-guest-hover-scrim` (`rgba(10, 14, 18, 0.78)` top → `0.08` middle → `0.88` bottom) on hover, focus, or `@media (hover: none)` touch devices so `#e3fc38` role and name labels remain crisp over full-color portraits.

## Components

Controls feel crisp, immediate, and architectural—using fast color shifts, `1px` subtle vertical hover nudges (`translateY(-1px)`), thickened gold underlines, CSS Grid height accordions, and surface-aware focus rings without bouncy curves.

### Buttons
- **Shape:** Sharp rectangular `0px` edges (`0px` radius).
- **Hero Register CTA (`.tana-hero-register-btn`):** Hero Gold (`#ffd65c`) fill and `2px solid #ffd65c` border with Crimson Ink (`#1c0306`, `14.11:1` contrast) `Anton` (`400`, `clamp(18px, 1.5vw, 22px)`, `line-height: 1`, `0.03em` tracking) uppercase `REGISTER NOW` label + `18px` arrow (`13px 24px` padding), routing to `contact` (Registration); hovers to `#ffe17d` (`--hero-gold-hover`) with `0 12px 26px rgba(18, 2, 5, 0.36)`.
- **Dark Editorial CTA (`.tana-dark-cta`):** Charcoal Button (`#2b2d2c`) fill with Pure White (`#ffffff`) `12px` `700` uppercase (`0.06em` tracking) label and `13px 24px` padding; hovers to `#111312` with `translateY(-1px)`.
- **Acid-Chartreuse Action Button (`.btn-lime`):** Acid Chartreuse (`#e3fc38`) fill with Lime Ink (`#172108`) `13px` `700` uppercase (`0.04em` tracking) label, `1px solid #cce625` border, and `12px 22px` padding (`16px 24px` full-width `.reg-submit-btn`); hovers to `#d5f128` for form submissions and PDF download actions.
- **Sharp Outline Button (`.tana-outline-cta` / `.btn-outline`):** Pure White (`#ffffff`) fill, `1px solid #232524` border, `#14171a` `12px`–`13px` `700` uppercase label, `13px 22px` or `12px 22px` padding; hovers to `#f5f6f7`.

### Chips & Filter Tabs
- **Edition Context Badge (`.pill-badge`):** Sharp `0px` rectangle (`6px 14px` padding) pairing `#f5f6f7` background and `1px solid #d8dadc` stroke with `#14171a` `12px` `700` uppercase (`0.05em` tracking) text for 2027 dates, host credits, and `2026 Reference` tags.
- **Segmented Filter Tabs (`.seg-pill`):** Sharp `0px` toggle (`9px 16px` padding, `1px solid #d8dadc`, `#ffffff` bg, `#555c63` `13px` `600` text) inverting to `#2b2d2c` fill with `#e3fc38` text when `.is-active`.
- **Leadership Quote Switcher (`.tana-quote-switch button`):** Compact `5px 11px` `#f5f6f7` bordered buttons inverting to `#2b2d2c` fill and `#ffffff` text when selected.

### Cards & Containers
- **Corner Style:** Strictly `0px` square corners across every editorial card, fieldset, and container.
- **Duotone Guest Card (`.tana-guest-card`):** `4 / 4.8` borderless image button inside the 8-column margin-to-margin ribbon wiping in via `clip-path: inset(0 0 100% 0)` (`0.68s var(--ease-wipe)` at `75ms` `--item-idx` stagger), rendering `grayscale(100%) brightness(1.18) contrast(1.08)` beneath a `multiply` tint wash (`0.78` opacity). On `:hover`, `:focus-visible`, or `.is-hovered`, the wash clears to `0` (`0.32s var(--ease-out)`), the photo un-grays and zooms to `scale(1.05)` (`0.32s`/`0.45s var(--ease-out)`), and `.tana-guest-hover-scrim` reveals `.tana-guest-hover-role` (`11px` `700` uppercase `#e3fc38`) at top and `.tana-guest-hover-name` (`clamp(16px, 1.35vw, 22px)` `Anton` `#e3fc38`) at bottom. Under `@media (hover: none)`, the scrim, role, and name remain permanently visible at `opacity: 1`.
- **Did-You-Know Callout (`.tana-dyk-box`):** `#ffffff` fill, `1px solid #e66a5e` coral border, `16px 20px` padding, `26px` Coral Red `Anton` heading, and `15.5px` (`1.58` line-height) body copy.
- **Schedule Row & Registration Form Card:** `.session-row` (`20px 24px` padding, `1px solid #d8dadc`, switching to `#f5f6f7` on `.is-break`); `.reg-form-card` (`#ffffff` bg, `1px solid #232524`, `32px` padding) housing 7 `.reg-fieldset` sections (`20px 22px` padding, `1px solid #d8dadc`), `.reg-choice-box` / `.reg-choice-chip` radio tiles (shifting to `#fdf2f3` fill + `#630914` border when `.is-selected`), `.reg-bank-card` (`#f5f6f7` fieldset displaying Axis Bank KAPE account `926010030121515` / IFSC `UTIB0002746`), and `.reg-success-panel` with 4-card summary, `mailto:` secretariat action, and `window.print()` receipt.

### Inputs, Focus & Accordions
- **Frosted Search Banner Input (`.tana-banner-input-box`):** Translucent dark fill (`rgba(38, 41, 44, 0.84)`), `backdrop-filter: blur(8px)`, `1px solid rgba(255, 255, 255, 0.22)`, `14px 18px` padding, white input text, and a floating `--shadow-float` `#ffffff` autocomplete listbox (`.tana-search-results`) bounded by `1px solid #232524` popping in via `@keyframes search-pop` (`0.22s var(--ease-out)`).
- **Standard Form & Filter Inputs:** Pure White (`#ffffff`) fill, `1px solid #d8dadc` border, `0px` square corners, `10px 12px` padding (`10px 14px 10px 38px` with left search SVG icon).
- **Surface-Aware `:focus-visible` Rules:**
  - Light canvas controls (`:focus-visible`): `2px solid #630914` (`--ring`, `3px` offset globally; `2px` offset + `--crimson-bottom` border on `.form-field` inputs, selects, and textareas).
  - Crimson Header & Hero (`.tana-header :focus-visible`, `.tana-hero :focus-visible`): shift to `2px solid #ffd65c` (`--hero-gold`, `3px` offset) for high contrast against `#4b0710`–`#47050c` crimson surfaces.
  - Dark Search Banner (`.tana-search-banner :focus-visible`, `.tana-banner-input-box:focus-within`): shift to `2px solid #e3fc38` (`--lime-hero`, `3px` offset globally, `2px` offset + `#e3fc38` border on `.tana-banner-input-box:focus-within` while suppressing the inner `<input>` outline).
  - `#ffffff` Search Autocomplete Dropdown (`.tana-search-results :focus-visible`): restores `2px solid #630914` (`--ring`) with `-2px` inset offset inside the bordered white listbox.
- **CSS Grid FAQ Accordion (`.tana-faq-answer-wrap`):** Smooth height expansion without fixed `max-height` hacks using `grid-template-rows: 0fr` → `1fr` (`0.34s var(--ease-out)`) and `opacity: 0` → `1` (`0.28s ease`) wrapping `.tana-faq-answer-inner { overflow: hidden; }`, while `.tana-faq-icon` rotates `180deg` (`0.28s var(--ease-out)`) and `.tana-faq-answer` renders at `17px` (`1.64` line-height).

### Navigation
- **Desktop Overlay & Subpage Header:** `.tana-header.is-overlay` floats transparently over the crimson home hero (`data-hero-ready='false'` offsets links `translateY(-10px)` at `0` opacity with `transition: none`, revealing them at `calc(1.15s + var(--nav-idx, 0) * 45ms)` over `0.48s var(--ease-out)`), while `.tana-header.is-solid` pins sticky at `top: 0` with `#4b0710` (`--crimson-top`) background and `1px solid rgba(255, 214, 92, 0.24)` bottom border (`20px` vertical inner padding). Single-row `space-between` buttons (`.tana-nav-link` for `HOME`, `PROGRAMME`, `WORKSHOPS`, `FACULTY`, `VENUE`, `ABOUT`, `REGISTER`) render `clamp(15px, 1.25vw, 18px)` `Manrope` `800` uppercase Hero Gold (`#ffd65c`) labels (`6px 2px` padding) with `2px` underlines (`rgba(255, 214, 92, 0.68)`, `5px` offset), brightening to `#ffe17d` (`--hero-gold-hover`) at `3px` thickness on hover or `.is-active`.
- **Mobile Bar & Slide-Over Drawer:** Below `760px`, `.tana-mobile-bar` pairs `#ffd65c` `25px` `Anton` wordmark with a `42px × 42px` gold-tinted square menu button (`rgba(255, 214, 92, 0.14)` fill, `1px solid rgba(255, 214, 92, 0.44)`) fading in at `1.15s` on hero entry and opening a `380px` `#ffffff` drawer (`role="dialog"`) with `24px` `Anton` links, `#ff4c3b` active state, and `Escape`/backdrop dismissal.
- **Panoramic Backwaters Footer (`.tana-footer`):** `1px solid #d8dadc` top border, 4-column directory (`ISPAE 2027` in `32px` `#630914` `Anton` + `15.5px` blurb, `Explore`, `Congress`, `Connect` with `65ms` stagger), `.tana-footer-scenic` white-to-transparent fade over `public/images/footer-keralam-backwaters.jpg`, and `.tana-footer-pill` (`rgba(255, 255, 255, 0.96)`, `backdrop-filter: blur(8px)`) with 3 circular quick-action buttons (`#630914` / `#ffd65c` hover).

### Signature Components
- **App-Managed `heroReady` Sequential Entrance & Hero-to-Guests Scroll Transition (`App.tsx`, `Header.tsx`, `Hero.tsx`):** `App.tsx` owns `heroReady` state (`true` immediately when `prefers-reduced-motion: reduce`), stepping from `'false'` to `'true'` across a nested double `requestAnimationFrame` and passing `data-hero-ready` down to both `<Header>` and `<Hero>`. At `t=0ms` (`[data-hero-ready='false']`), the full-bleed crimson gradient ground renders statically with zero zoom/clip-path expand box and `transition: none` on staged elements. Once `heroReady` flips to `'true'`:
  - `0.14s` (`+90ms * charIdx`, finishing ~`1.08s`): Sequential character-by-character reveal of `ISPAE 2027` (`I S P A E 2 0 2 7`, indices `0..8`) rising `16px` into view (`0.22s`/`0.24s var(--ease-out)`).
  - `>= 1.12s` (strictly after `'7'` displays): `public/images/kathakali-hero.png` (`853×1024`, `clamp(480px, 89vh, 830px)`) rises from `translateY(22%) scale(1.03)` (`1.12s`, `0.65s`/`0.78s var(--ease-out)`), header desktop nav and `.tana-mobile-bar` fade in (`1.15s+`), masked bottom-left `WELCOME TO / KERALAM / 15–17 OCT 2027` lines rise (`1.24s + 95ms * lineIdx`), mid-right `HOTEL UDAYASAMUDRA, / KOVALAM · PET AT POOVAR` slides in (`1.32s + 85ms * lineIdx`), bottom-right `HOSTED BY / KAPE & IAP TVM` rises (`1.38s + 95ms * lineIdx`), and `.tana-hero-register-btn` (`REGISTER NOW`, routing to `contact`) settles in (`1.44s`, `0.48s`/`0.5s var(--ease-out)`).
  - A passive rAF scroll listener in `Hero.tsx` writes normalized `--hero-scroll` (`0..1`) onto `.tana-hero`, translating and scaling `.tana-hero-stage` (`translateY(-40px) scale(0.965)`) alongside wordmark (`42px` / `scale`) and dancer (`26px`) parallax, handing off into Section 2's `[data-reveal="guests"]` move-to-top / scale-up reveal (`translateY(80px) scale(0.93)` → `translateY(0) scale(1)`).
- **5-Track Auto-Advancing Spotlight & Side Progress Track (`HomePage.tsx`):** Rotates automatically every `6000ms` (`SPOTLIGHT_DURATION_MS = 6000`), pausing on mouse hover (`onMouseEnter`/`onMouseLeave`) or keyboard focus (`onFocusCapture`/`onBlurCapture`), and disabled when `prefers-reduced-motion: reduce` matches. `.tana-spotlight-progress-col` renders `01`..`05` tabular counters flanking a `4px` `.tana-spotlight-progress-track` animated via `@keyframes spotlight-progress-fill` (`scaleY(0->1)`, switching to `scaleX(0->1)` `@keyframes spotlight-progress-fill-x` at `<= 1024px`) with `animation-play-state: paused` on `.is-paused`.
- **Official 7-Section ISPAE 2027 Registration Form (`ContactSection.tsx` / `ContactPage.tsx`):** Reached via the `REGISTER` nav item and hero `REGISTER NOW` CTA, organizing Personal Details, Professional Details, Registration Category (6 radio tiles), ISPAE Membership, Dietary Choice, Official Bank Account (`Kairali Association of Pediatric Endocrinology (KAPE)`, Axis Bank Sreekariyam, A/C `926010030121515`, IFSC `UTIB0002746`), and Payment Confirmation (Amount, UTR No., Date), followed by an interactive summary receipt with `mailto:` and `window.print()` actions.
- **Cross-Route Scroll-Reveal & Reduced-Motion System (`useSectionReveal.ts`):** Invoked in `App.tsx` as `useSectionReveal(view)` across all 7 routes, combining an `IntersectionObserver` (`threshold: 0.08`, `rootMargin: '0px 0px -4% 0px'`) with immediate + passive scroll/resize above-the-fold checks (`rect.top <= window.innerHeight * 0.96`) so fast scroll jumps never leave `[data-reveal]` blocks hidden. When `prefers-reduced-motion: reduce` matches, `App.tsx` sets `heroReady` to `true`, `Hero.tsx` locks `--hero-scroll: 0`, `useSectionReveal` immediately reveals all targets, and CSS drops all transitions/animations to `0.01ms !important`, disables smooth scroll, and forces all stage, char, dancer, CTA, and `[data-reveal]` elements to `opacity: 1 !important; clip-path: none !important; transform: none !important`.

## Do's and Don'ts

### Do:
- **Do** enforce `0px` square geometry across every button, badge, filter tab, card, registration fieldset, input, and modal (reserving pill rounding solely for the scenic `.tana-footer-pill` bar).
- **Do** keep `Anton` display headlines uppercase at weight `400` with tight line-heights (`0.86`–`0.96`), reserving `Manrope` `800` for bold gold header navigation links and `18px` body base (`15.5px`–`20px` editorial copy) for high-legibility reading.
- **Do** preserve the surface-aware color polarity: `#ffd65c` Hero Gold (and `#1c0306` Crimson Ink at `14.11:1` on `REGISTER NOW`) on `#4b0710`–`#47050c` crimson surfaces, `#e3fc38` / `#ecfe6c` / `#ff4c3b` on dark/display theatre and guest hover overlays, and contrast-safe `#488200` / `#3f7300` / `#5c7c00` / `#c62819` on `#ffffff`.
- **Do** keep the `heroReady` double-rAF entrance anchored on a static crimson ground (`transition: none` at `false`), finish the sequential `I S P A E 2027` character reveal (`0.14s` + `90ms` per index) before starting the dancer (`1.12s`), header nav (`1.15s+`), and overlays/CTA (`1.24s`–`1.44s`), and pair `.tana-hero-stage` `--hero-scroll` with Section 2's `[data-reveal="guests"]` move-to-top / scale-up reveal.
- **Do** apply the 5 duotone `mix-blend-mode: multiply` washes over `grayscale(100%) brightness(1.18) contrast(1.08)` portraits in the 8-column guest ribbon, clearing wash opacity to `0` beneath `.tana-guest-hover-scrim` and `#e3fc38` role/name overlays on hover, `:focus-visible`, and `@media (hover: none)`.
- **Do** pause the `6000ms` Spotlight auto-advance on hover/focus (`is-paused` on `.tana-spotlight-progress-fill`) and trigger `[data-reveal]` across all routes via `useSectionReveal(view)` with the `rect.top <= 0.96 * innerHeight` fallback.
- **Do** label imported `ispae2026.com` schedules, workshops, 106-speaker rosters, and stay tariffs explicitly as `2026 Reference` alongside confirmed 2027 Kovalam & Poovar dates and the KAPE Axis Bank registration account (`926010030121515` / `UTIB0002746`).
- **Do** keep `prefers-reduced-motion: reduce` safeguards active across CSS and JS hooks, and enforce surface-aware `:focus-visible` outlines (`#ffd65c` in crimson header & hero, `#e3fc38` in dark search banner + `:focus-within`, and `#630914` `--ring` default and `-2px` inset inside `#ffffff` `.tana-search-results`).

### Don't:
- **Don't** add `border-radius` pills, soft rounded cards, or zoom/clip-path expand boxes around the static full-bleed crimson hero ground at `t=0ms`.
- **Don't** reveal the hero Kathakali dancer, header navigation, overlays, or `REGISTER NOW` CTA before the `I S P A E 2027` character-by-character sequence completes at ~`1.08s`.
- **Don't** place bright `#e3fc38` Acid Chartreuse, `#ecfe6c` Lime Sweep, or pale `#ffd65c` Hero Gold text directly on `#ffffff` backgrounds where contrast fails; always switch to `#488200`, `#3f7300`, `#5c7c00`, `#8b6914`, or `#c62819`.
- **Don't** apply drop shadows to resting editorial cards, schedule rows, registration fieldsets, or guest portraits; keep surface elevation reserved strictly for `--shadow-float` popovers/modals, `.tana-footer-pill`, `.tana-hero-register-btn:hover`, and hero cutout/callout legibility.
- **Don't** hardcode fixed pixel `max-height` values on FAQ accordions or rely solely on `IntersectionObserver` without the above-the-fold scroll fallback.
- **Don't** add eyebrow or kicker labels above `h1` or `h2` headings, replace Lucide SVG icons with emoji/Unicode glyphs, or rely on system fallback display faces instead of self-hosted `Anton` and `Manrope`.
- **Don't** drop the solid `#630914` mobile hero bottom callout bar (with the full-width `REGISTER NOW` CTA) or let hero corner text become unbacked on narrow viewports.
