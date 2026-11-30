# HealthOS — Landing Page Design Specification (Google Stitch Ready)

> **Platform Scope:** Desktop & Responsive Website (`HealthOS` Web Platform).
> **Product Positioning:** **HealthOS** — The Family Care & Emergency Response OS (free-launch, institutional-grade SaaS aesthetic).
> **Designed For:** Direct ingestion by **Google Stitch** and modern UI design/code assistants.

---

## 1. Visual Philosophy & What Must Change
The landing page must project the trust, clarity, and craft of a **multi-million-dollar health SaaS**, completely departing from dark-screen prototypes and translucent glassmorphism:

- **NO dark-screen hero or obsidian backgrounds:** Default strictly to **bright daylight clinical white (`#FFFFFF`)**, soft warm-cool **surface bands (`#F8FAFC`, `#F0FDFA`, `#FFF1F2`, `#EFF6FF`)**, and crisp **1px architectural borders (`#E2E8F0`)**.
- **NO "liquid glass" / heavy backdrop-blur blobs:** Replace floating blurred glass boxes with **solid, grounded, structured Bento cards**, clean elevation shadows, subtle hairline dividers, and intentional visual anchors.
- **ZERO empty gaps or floating dead whitespace:** Use tight, intentional vertical rhythm (`64px–88px` section spacing, balanced 12-column grid alignment, data-rich right-column visual frames, and full-width tinted structural bands so every viewport feels complete and purposeful).
- **Rich Color & Authentic Imagery:** Pair high-contrast multi-color functional coding (Teal, Crimson, Cobalt Blue, Violet, Emerald, Amber) with warm, human healthcare photography (`/images/workflow-family.jpg`, `/images/workflow-clinic.jpg`, `/images/avatar-rahim.jpg`) — never sterile dark neon glows.

---

## 2. Design Tokens (Color, Typography & Layout Grid)

### Color Palette (Solid Multi-Color Bright SaaS)
| Role | Hex | Usage |
| :--- | :--- | :--- |
| **Page Canvas** | `#FFFFFF` | Primary crisp background |
| **Alternating Band** | `#F8FAFC` | Soft slate section contrast band |
| **Hero Subtle Tint** | `#F0FDFA` -> `#FFFFFF` | Ultra-light warm clinical teal wash at top fold |
| **Card Surface** | `#FFFFFF` | Crisp solid cards with `1px solid #E2E8F0` border |
| **Primary Brand (Clinical Teal)** | `#0D9488` (`hover #0F766E`) | Primary CTAs, Health ID badges, verified states |
| **Emergency & Blood (Vibrant Crimson)** | `#E11D48` (`soft #FFF1F2`) | SOS trigger preview, urgent blood badges, 999 indicators |
| **Clinical Data / Places (Cobalt Blue)** | `#2563EB` (`soft #EFF6FF`) | Google Places Care Finder, vitals telemetry, clinic cards |
| **Family Circle (Warm Indigo-Violet)** | `#7C3AED` (`soft #F5F3FF`) | Family check-in status, connected household cards |
| **Verified / Safe (Emerald)** | `#059669` (`soft #ECFDF5`) | "I'm Okay Today" badges, Open Now pharmacies, PII protection |
| **Medication Warning (Amber)** | `#D97706` (`soft #FFFBEB`) | Interaction / allergy alert highlights |
| **Primary Ink** | `#0F172A` | Headlines and high-contrast numbers |
| **Secondary Body Ink** | `#475569` | Body paragraphs and UI captions |
| **Muted Meta Ink** | `#64748B` | Micro-labels and timestamps |

### Typography
- **Display & Headings:** `Plus Jakarta Sans` or `SF Pro Display` (`font-weight: 700–800`, tight `-0.025em` tracking)
- **Body & UI Controls:** `Inter` (`font-size: 15px–18px` body, clean `1.55` line height)
- **Telemetry / Clinical Metrics / Codes:** `JetBrains Mono` / `ui-monospace` (`tabular-nums` for Blood Groups, BP `120/80`, distances `0.8 km`, timestamps)

### Grid & Spacing Architecture
- **Max Container Width:** `1280px` (`max-w-7xl`), horizontal gutter `24px–32px`.
- **12-Column Responsive Desktop Grid:** Crisp `20px–24px` gaps; zero orphaned narrow boxes.
- **Border Radii:** Outer section containers `20px`, Bento cards `16px`, buttons/inputs `10px`, status pills `9999px`.
- **Surface Elevation:** Subtle architectural shadows (`0 1px 2px rgba(15,23,42,0.04), 0 12px 32px -12px rgba(15,23,42,0.08)`), never blurred glow smears.

---

## 3. Section-by-Section Page Blueprint (Top to Bottom)

### Section 1: Sticky Top Navigation Bar (`68px` height)
- **Background:** Solid `#FFFFFF` with `1px solid #E2E8F0` bottom hairline.
- **Left:** HealthOS logo mark (Teal HeartPulse icon badge + bold `#0F172A` **"HealthOS"**).
- **Center Links:** `Workflows`, `Emergency SOS`, `Care Finder`, `For Families`, `Organizations`.
- **Right Utility Cluster:**
  - `EN / বাংলা` pill language switcher
  - Secondary outline button: `Emergency 999` (subtle Rose pill badge)
  - Text link: `Sign in`
  - Primary solid Teal button: `Start Free Account` (`#0D9488`, crisp white text)

### Section 2: Split-Column Above-the-Fold Hero (Zero Dead Whitespace)
- **Background:** Crisp `#FFFFFF` transitioning smoothly into a structured `#F0FDFA` / `#EFF6FF` soft geometric backdrop band behind the right product stage.
- **Left Column (`5/12` width):**
  - **Kicker Pill:** Solid `#ECFDF5` chip with green pulse dot: `Free for Families · Real-Time Clinical & Emergency OS`
  - **H1 Headline (`48px–56px` bold `#0F172A`):** *"Your family's complete medical memory — and fastest lifeline in an emergency."*
  - **Subheadline (`18px` `#475569`):** Store prescriptions, monitor daily check-ins, find real-time hospitals & 24h medical stores, and broadcast instant all-recipient SOS alerts when every second counts.
  - **Action Row:**
    - Primary CTA (`#0D9488`): `Create Free Family Account ->`
    - Urgent CTA (`#FFF1F2` border `#FECDD3`, text `#E11D48`): `Open Emergency SOS & 999`
  - **Structured Proof Bar (3-column compact strip directly below CTAs):**
    - `All-Tier Instant SOS` — Alerts family, contacts & nearby responders together
    - `Privacy-First QR` — NID, DOB & address never exposed
    - `Real-Time Google Places` — Live hospitals, clinics & pharmacies

- **Right Column (`7/12` width) — Interactive Layered SaaS Product Showcase Frame:**
  - Crisp browser-style white SaaS card frame (`border: 1px solid #CBD5E1`, grounded studio shadow) showing **one dense, realistic composite HealthOS desktop preview** with **three clickable top tabs** (`Today & Vitals`, `Instant SOS & Responder Map`, `Live Care Finder`):
    - **Active Tab 1 (`Today & Vitals`):** Shows a warm clinical dashboard card with `Rahim Uddin` avatar badge, blood group `O+`, **Today's Medication Checklist (`2/3 Taken`)**, live **BP Trend Sparkline (`124/80 mmHg`)**, and **"I'm Okay Today · Verified 9:14 AM"** badge alongside an anchored **Emergency QR Preview Card** at bottom-right.
    - **Active Tab 2 (`Instant SOS & Map`):** Shows a crisp light street map pin cluster (`1.2 km` nearby responder badges), the **3-second Cancel Countdown -> Simultaneous All-Recipient Broadcast** status banner (Family + Emergency Contacts + Nearby Responders notified together), and 1-tap `999` dial bar.
    - **Active Tab 3 (`Care Finder`):** Shows 3 rich multi-color facility cards side by side: Hospital (`Square Hospital · 1.1 km · Open`), Clinic (`Popular Diagnostic · 0.6 km · 4.7★`), and Medical Store (`Lazz Pharma 24h · 0.4 km · Open Now`).

### Section 3: Full-Width Trust & Capabilities Strip (`#F8FAFC` Solid Band)
- **4-Column Structured Grid (Equal Height Cards, Distinct Top Color Accents):**
  1. **Instant All-User SOS** *(Crimson `#E11D48` accent header)*: Clicking SOS alerts family, emergency contacts, and nearby responders simultaneously after a 3s safety countdown.
  2. **AI Care Vault & Rx Safety** *(Cobalt Blue `#2563EB` accent header)*: Scan prescriptions, catch allergy or duplicate-ingredient conflicts offline, and share 24-hour read-only doctor summaries.
  3. **Live Hospitals, Clinics & Pharmacies** *(Clinical Teal `#0D9488` accent header)*: Powered by real-time Google Places data with open status, live ratings, photos, calling, and directions.
  4. **Compatible Blood Rescue Network** *(Emerald `#059669` + Crimson badge)*: Broadcast urgent requests to compatible, non-cooldown donors with masked phones and shareable rescue cards.

### Section 4: Photo-Rich Bento Workflow Showcase (`#FFFFFF` Canvas)
- **Asymmetric 12-Column Editorial Bento Grid:**
  - **Card A (Large Left, `7 cols`, Warm Violet/Teal Theme):** *Peace of Mind From 100 km Away* — Combines authentic warm family portrait photography (`rounded-xl` right half) with a live UI card overlay showing **Daily Check-Ins ("Mom checked in: I'm Okay")**, medication adherence, and high-BP automatic caregiver alerts.
  - **Card B (Right Top, `5 cols`, Soft Crimson Tint `#FFF1F2`):** *Simultaneous SOS — Zero Delay When Guardians Are Far* — Shows visual diagram: **1-Tap SOS Button -> 3s Cancel Buffer -> Immediate Broadcast to Parents + Emergency Contacts + Nearby Responders within 5 km**.
  - **Card C (Bottom Left, `5 cols`, Soft Blue Tint `#EFF6FF`):** *Privacy-Locked Health ID + Wallpaper Export* — Crisp Health Card UI displaying Blood Group B+, Allergies, and scannable QR code, emphasizing that National ID & home address stay strictly private.
  - **Card D (Bottom Right, `7 cols`, Emerald/Slate Photo Split):** *Real-Time Clinics, Pharmacies & Blood Rescue* — Features real medical clinic/pharmacy photography alongside live Care Finder filter pills (`Hospitals`, `Clinics`, `24h Pharmacies`) and a Blood Compatibility Donor Request card (`A+ Needed · 2 Units · Audited Phone Reveal`).

### Section 5: Bilingual & Data Privacy Callout Band (`#0F172A` Contained Card on White Canvas)
- Highlights **Bilingual `EN / বাংলা` Experience**, **Server-Verified Privacy Controls** (opaque revocable QR tokens, owner scan notifications, confirmation-gated panic links), and **100% Free Launch Access**.

### Section 6: Organizations, Clinics & Campuses Early Access (`#F8FAFC` Band)
- **Left:** *"Deploy HealthOS for your clinic, campus, or workplace"* — Clear multi-tenant benefits.
- **Right:** Solid white bordered form (`Organization Name`, `Type`, `Work Email`, Teal `Request Early Access` button).

### Section 7: Grounded SaaS Footer (`#FFFFFF`, `1px solid #E2E8F0` top border)
- **4-Column Sitemap Footer:** Brand summary + workspace links, legal disclaimer (`Informational only — always consult a qualified physician`), and bold red `Emergency Dispatch: 999` quick-dial link.

---

## 4. Ready-to-Paste Google Stitch Prompts

### Prompt A — Full Landing Page (Master Prompt for Google Stitch)
```text
Design a modern, ultra-clean, multi-million-dollar healthcare SaaS website landing page for "HealthOS — The Family Care & Emergency Response OS" (web desktop 1440px wide, responsive light theme).

VISUAL STYLE & RULES:
- Strictly bright, daylight-first aesthetic on crisp white (#FFFFFF) and soft slate (#F8FAFC) alternating structural bands. NO dark-mode page background, NO sci-fi neon, NO translucent liquid glassmorphism blur effects.
- Zero empty whitespace gaps: every section uses a tight, purposeful 12-column structured Bento grid with crisp 1px borders (#E2E8F0), solid white surface cards, subtle architectural shadows, and rich multi-color accents anchored in photography and real UI product previews.
- Multi-color functional palette: Primary Clinical Teal (#0D9488), Emergency & Blood Crimson (#E11D48), Clinical Data Cobalt Blue (#2563EB), Family Circle Indigo-Violet (#7C3AED), Verified Emerald (#059669), and sharp Slate-900 typography (#0F172A) using Inter / Plus Jakarta Sans + monospace tabular figures for clinical vitals.

TOP STICKY HEADER (68px white bar with hairline border):
- Left: Teal HeartPulse emblem + bold "HealthOS" wordmark.
- Center links: Workflows, Emergency SOS, Care Finder, For Families, Organizations.
- Right: "EN / বাংলা" pill toggle, crisp "999 Emergency" rose outline button, "Sign in" link, and solid Teal CTA button "Start Free".

ABOVE-THE-FOLD SPLIT HERO:
- Soft clinical teal tint (#F0FDFA) framing the hero container.
- Left column (5 cols): Emerald status badge "Free Family Care & Emergency OS", bold 52px headline "Your family’s medical memory — and fastest lifeline when seconds matter.", crisp subheadline explaining real-time hospital/pharmacy lookup, prescription safety checks, and instant SOS alerts, primary Teal CTA "Create Free Account", secondary Crimson-tinted button "Emergency SOS & 999", plus a tight 3-item proof bar below ("All-User Instant SOS", "Zero-PII QR Health ID", "Live Google Places").
- Right column (7 cols): Grounded white browser-style SaaS dashboard showcase with 3 clickable preview tabs ("Today & Vitals", "Instant SOS Map", "Care Finder"). Show "Today & Vitals" active featuring patient blood group "O+", today's medication checklist (3/4 taken), crisp BP SVG trend chart ("124/80 mmHg"), Care Circle check-in badge ("Rahim verified Okay 9:14 AM"), and an overlapping crisp Smart Medical QR ID mini-card showing allergies in red and "NID & Address Private" shield.

CAPABILITIES STRIP (#F8FAFC band):
- 4 equal-height crisp white cards with top color-coded icon badges:
  1. Crimson badge: "Instant All-Recipient SOS" — alerts family, emergency contacts, and nearby responders simultaneously after a 3s safety countdown.
  2. Blue badge: "AI Care Vault & Rx Safety" — prescription photo scanner, allergy conflict alerts, and 24h doctor summary links.
  3. Teal badge: "Live Hospitals, Clinics & Pharmacies" — real-time Google Places search with open hours, phone & directions.
  4. Violet/Crimson badge: "Compatible Blood Rescue" — 8-group matching, 90-day cooldown tracking, and masked phone reveal.

EDITORIAL WORKFLOW BENTO GRID (with real photography + embedded UI):
- 2-row structured 12-column Bento layout mixing warm human family photography and bright clinic/pharmacy photography with crisp embedded UI cards:
  - Card 1 (7 cols, Violet/Teal tint): Warm South Asian family photo paired with live Family Care Circle status UI showing daily "I'm Okay" check-ins and automated high-BP caregiver alerts.
  - Card 2 (5 cols, Soft Rose tint #FFF1F2): Visual diagram showing 1-Tap SOS Button -> 3s Cancel Timer -> Immediate simultaneous dispatch to Distant Parents (10–100 km) + Emergency Contacts + Local Responders (<5 km).
  - Card 3 (5 cols, Soft Blue tint #EFF6FF): Printable Health Card UI with Blood Group B+, Allergies, and scannable QR code.
  - Card 4 (7 cols, Soft Emerald tint #ECFDF5): Bright modern hospital/pharmacy photo alongside Care Finder filter bar (All / Hospitals / Clinics / Medical Stores) and Urgent A+ Blood Request card with "2 Units Needed · 1-Click Pledge".

BOTTOM SECTIONS:
- Crisp contained privacy & bilingual callout card ("Built for Bangladesh & global diaspora families · Instant EN / বাংলা").
- Clean 2-column "HealthOS for Clinics, Campuses & Organizations" early-access signup section with solid white form card.
- Structured 4-column SaaS footer with clinical safety disclaimer and 999 quick link.
```

### Prompt B — Hero & Bento Visual Polish Variant (Google Stitch Iteration Prompt)
```text
Refine a bright, high-trust healthcare SaaS landing page hero and workflow showcase for "HealthOS" on crisp #FFFFFF white surfaces with vibrant multi-color visual structure (#0D9488 clinical teal, #E11D48 emergency crimson, #2563EB medical blue, #7C3AED family violet). Remove all dark backgrounds and remove all frosted glass blur effects. Replace empty margins with rich Bento cards combining warm clinical photography, interactive-looking Health ID QR cards, medication checklists, real-time Google Places hospital/pharmacy cards with green "Open Now" badges, and a visual diagram showing one-tap SOS alerting family and nearby responders immediately at the same time. Sharp typography, 1px #E2E8F0 borders, institutional fintech/healthtech polish.
```
