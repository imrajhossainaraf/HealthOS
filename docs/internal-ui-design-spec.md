# HealthOS — Internal Web Application UI Design Specification (Google Stitch Ready)

> **Platform Scope:** Desktop & Responsive SaaS Web App (`/dashboard`, `/emergency`, `/sos`, `/hospitals`, `/docs`, `/profile`, `/family`, `/community`, `/account`, `/ai-assistant`).
> **Product Goal:** Deliver an **institutional-grade, multi-million-dollar SaaS internal workspace** that is calm, clinical, multi-color-coded, solid, tightly structured, and free of empty gaps or liquid glassmorphism.
> **Designed For:** Direct ingestion by **Google Stitch** to generate production-grade screen mockups.

---

## 1. Core Design System Principles (Web SaaS App)

- **Solid Crisp Architecture (No Liquid Glass / No Dark Void):**
  - Global workspace canvas: `#F8FAFC` (soft clinical slate-white).
  - Primary content cards, sidebars, drawers, and data tables: solid `#FFFFFF` with crisp `1px solid #E2E8F0` borders (`border-radius: 14px`) and subtle micro-elevation (`0 1px 3px rgba(15,23,42,0.04)`).
  - Header bands and grouped sub-panels use light solid color washes (`#F0FDFA`, `#FFF1F2`, `#EFF6FF`, `#F5F3FF`, `#ECFDF5`) so each domain is unmistakably recognizable at a glance.
- **Zero UI Gaps / Balanced Information Density:**
  - Use a consistent **12-column responsive CSS grid** inside the main workspace (`max-w-[1360px]`, `gap-5` = `20px`).
  - Left/Right asymmetric columns (`7 cols` primary + `5 cols` secondary OR `8 cols` + `4 cols`) with matched heights and structured empty-state cards (clear guided actions rather than blank boxes).
- **Color-Coded Clinical Semantics:**
  - **Clinical Teal (`#0D9488` / `#F0FDFA`):** Navigation active state, Care Vault save actions, medication completion.
  - **Emergency Crimson (`#E11D48` / `#FFF1F2`):** Instant SOS button, critical BP/vital risk flags, compatible blood requests.
  - **Telemetry Cobalt Blue (`#2563EB` / `#EFF6FF`):** Clinical vitals charts, clinic listings, 24h doctor summary links.
  - **Family Violet (`#7C3AED` / `#F5F3FF`):** Active Care Member Switcher, Care Circle seats, daily check-in status.
  - **Safety Amber (`#D97706` / `#FFFBEB`):** Drug interaction warnings, donation cooldown timers.
  - **Verified Emerald (`#059669` / `#ECFDF5`):** Live socket status, "I'm Okay Today" confirmation, open pharmacies.

---

## 2. Persistent Web App Shell (`AppShell`)

### Left Fixed Navigation Sidebar (`256px` wide, solid `#FFFFFF`, `1px solid #E2E8F0` right border)
1. **Brand Bar (`56px`):** Teal HeartPulse mark + `HealthOS` + subtle `FREE LAUNCH` green pill.
2. **Active Care Member Switcher Card (`#F5F3FF` subtle violet border panel):**
   - Header: `CARE CONTEXT` + `Manage ->`
   - Dropdown with avatar initials + relation badge: e.g., `Rahim Uddin (Myself)` / `Ayesha Begum (Mother)`.
3. **Color-Coded Workspace Navigation (Lucide 18px icons, crisp 10px spacing):**
   - `Today` (`/dashboard`) — Active Teal pill fill (`#F0FDFA`, `#0D9488` text & left indicator bar)
   - `Emergency` (`/emergency`) — Crimson indicator dot when live alerts exist
   - `Care Finder` (`/hospitals`)
   - `Care Vault` (`/docs`)
   - `Health ID` (`/profile`)
   - `Family` (`/family`)
   - `Blood Network` (`/community`)
   - Divider hairline -> Secondary utilities: `Live Alerts` (with numeric crimson pill), `Incident Log`, `Ask AI Copilot` (`⌘K` keycap).
4. **Bottom Pinned Emergency & Profile Dock:**
   - Full-width solid Crimson button (`#E11D48`): **Emergency SOS**.
   - User account chip (`Account & Security` link + quick Sign Out icon).

### Sticky Top Utility Bar (`56px` height, solid `#FFFFFF`, `1px solid #E2E8F0` bottom border)
- **Left:** Workspace title + breadcrumb context pill (`Viewing: Myself · Blood O+`).
- **Right:**
  - `EN / বাংলা` compact segmented toggle
  - Live Network indicator chip (`Green dot · Live Connected`)
  - Outline Teal button (`Sparkles` icon): `Ask AI Copilot` (opens crisp `400px` solid white right slide-over drawer)

---

## 3. Screen-by-Screen UI Blueprints (All 7 Workspaces + Dedicated SOS Web Mode)

### Screen 1: `Today` Command Center (`/dashboard`)
- **Top Action Strip (`100%` width crisp white header card):**
  - Date + Active Member name + Blood Group `O+` & BMI pill.
  - Right CTA trio: Solid Emerald/Teal **`I'm Okay Today`** check-in button, Crisp bordered **`Share 24h Doctor Summary`** button, Secondary **`Ask AI`**.
- **Conditional Alert Banner (when network SOS or critical vitals exist):** Full-width `#FFF1F2` crimson bar with `Respond Now` button.
- **KPI Summary Row (4 tight equal-width stat cards across 12 cols):**
  1. `Medications Today` (`3 / 4 Taken · 75%` + progress bar)
  2. `Latest Blood Pressure` (`124/80 mmHg` + green `Normal` tag)
  3. `Blood Sugar` (`6.2 mmol/L` + `Fasting` pill)
  4. `Care Circle Status` (`3 Connected · All Checked In`)
- **Main Split Grid (`7 cols` left / `5 cols` right):**
  - **Left Column:**
    1. **Today's Medication Checklist Card:** Tabular rows with large checkboxes, medicine name, dosage (`500mg`), timing pill (`Morning · After meal`), and `Taken / Due` status pill.
    2. **Clinical Vitals Quick Log + Trend Chart Card:** Top mini-cards (`Latest BP` & `Latest Sugar`), crisp 2-line SVG trend graph (Crimson systolic + Teal diastolic curves), and inline horizontal quick-add form.
  - **Right Column:**
    1. **Care Circle Check-In Feed:** Compact member rows with avatar badge, relation, last check-in timestamp, status pill (`Okay` green / `Unwell` amber / `Needs Help` crimson), plus `Feeling Unwell` / `Request Help` buttons.
    2. **Quick Workspace Launcher Grid (2x3 solid color-coded tiles):** `Care Finder`, `Care Vault`, `Health ID`, `Blood Network`, `Family Circle`, `Emergency SOS`.

### Screen 2: `Emergency` & Instant All-Recipient SOS (`/emergency` + `/sos` Shortcut Web View)
- **Left Column (`5 cols`, Crimson-Framed Control Card):**
  - Emergency Reason selector chips (`Accident`, `Chest Pain`, `Breathing`, `Unconscious`, `Other`).
  - Giant, tactile **SOS Trigger Control** (`180px` solid `#E11D48` circle with outer safety ring):
    - Shows **"Press for 3s Countdown -> Alerts Everyone Immediately"** (Family/Guardians even 10–100 km away + Saved Emergency Contacts + Nearby Responders notified **simultaneously** with distance badges so local responders still dispatch even if a distant guardian accepts).
  - Dedicated compact banner linking to the **Installable 1-Tap SOS Shortcut View (`/sos`)** — ultra-minimal single-button emergency web mode.
  - Prominent bottom **Call National Dispatch 999** button.
- **Right Column (`7 cols`):** Live Interactive Map showing user GPS pulse, nearby responder pins, and live nearby Hospitals with ETA.
- **Bottom Full-Width Row (`12 cols`):** Left `6 cols` **Real Nearby Emergency Care** list; Right `6 cols` **Offline First Aid Quick Reference** accordion grid.

### Screen 3: `Care Finder` (`/hospitals` — Real-Time Google Places Engine)
- **Top Filter Toolbar Card (`#FFFFFF`):** Segmented Tabs (`All Care` | `Hospitals` | `Clinics` | `Medical Stores`), search box, GPS/City geocode bar, radius selector (`3 km`–`25 km`), and `Open Now` toggle.
- **Split Workspace (`5 cols` scrollable rich directory list / `7 cols` full-height interactive map):** Facility cards display photo thumbnail, category badge, star rating, `Open Now` pill, distance badge, address, `Call`, and `Directions`.

### Screen 4: `Care Vault` (`/docs`)
- **Header:** Title + Tab Bar (`Prescriptions & Safety` | `Medical History` | `Vitals Log`) + primary Teal button **`Share 24h Doctor Summary`**.
- **Top Row (`6/6 cols`):** Left **AI Prescription Scanner** (`#F0FDFA` header tint, Rx photo upload + text paste); Right **Medication Safety & Allergy Guard** (`#FFFBEB` amber tint showing `HIGH` allergy alerts and `MODERATE` duplicate-ingredient warnings).
- **Bottom Row (`7/5 cols`):** Structured Prescription Builder + Saved Prescriptions cards.

### Screen 5: `Health ID` (`/profile`)
- **Left Column (`7 cols`):** Clean structured forms (`Identity & Blood Group`, `Guardian`, `Vitals & BMI`, `Allergies & Conditions`, `Vaccinations`, `Emergency Contacts`).
- **Right Sticky Column (`5 cols`):** High-contrast **Emergency Health ID Card** preview (`#0F172A` header + crisp QR body), **`Print Health Card`** + **`Download Lock-Screen PNG`** buttons, **Public QR Privacy & Panic Link Matrix**, and **Recent QR Scan Audit Log**.

### Screen 6: `Family Care Circle` (`/family`) & `Blood Network` (`/community`)
- **Family:** Top **Connected Care Circle** account seats + daily check-in badges + `/invite/[token]` link generator; bottom dependent profiles + Member Card viewer.
- **Blood Network:** Tab switcher (`Urgent Blood Requests` vs `Donor Directory`), bold `[Blood Group]` cards, compatible donor group chips, 1-click **`I Can Donate`** pledge, `/blood/[id]` share card, masked phone reveal, and **90-Day Cooldown** tracking badges.

---

## 4. Ready-to-Paste Google Stitch Prompts (Internal SaaS Screens)

### Master Prompt 1 — Desktop SaaS Workspace (`Today` Dashboard + Sidebar Shell)
```text
Design a flagship, multi-million-dollar healthcare SaaS internal web application screen for "HealthOS — Today Care Command Center" (desktop 1440x900).

AESTHETIC & VISUAL DIRECTION:
- Ultra-clean, bright institutional clinical SaaS UI inspired by Stripe Dashboard, Linear light mode, and One Medical.
- NO dark backgrounds, NO liquid glassmorphism or blurred floating panels. Everything sits on solid crisp white (#FFFFFF) cards over a cool light slate canvas (#F8FAFC) with 1px hairline borders (#E2E8F0) and subtle crisp elevation.
- Zero empty gaps: tight 12-column responsive Bento grid with balanced proportions and rich data clarity.
- Multi-color functional badges: Primary Teal (#0D9488), Emergency Crimson (#E11D48), Telemetry Cobalt Blue (#2563EB), Family Violet (#7C3AED), Verified Emerald (#059669).

PERSISTENT APP SHELL:
- Fixed 256px white left sidebar:
  - Top brand logo (Teal HeartPulse icon + "HealthOS" + "FREE" badge).
  - Subtle Violet-tinted Care Context Switcher dropdown ("Viewing: Rahim Uddin · Myself").
  - Clean Lucide icon navigation links with Teal active highlight on "Today": Today, Emergency, Care Finder, Care Vault, Health ID, Family, Blood Network, divider, Live Alerts (red badge 2), Incident Log, Ask AI Copilot (⌘K).
  - Bottom pinned full-width Crimson "Emergency SOS" button + User account row.
- Slim 56px white sticky topbar: page title "Today", right-side "EN / বাংলা" segmented pill, green dot "Live", outline button "Ask Copilot".

MAIN WORKSPACE CANVAS (12-column grid, 20px gaps, zero dead whitespace):
- Header row: Greeting "Good care day, Rahim", Blood Group O+ badge, right-aligned solid Teal "I'm Okay Today (Checked in 9:14 AM)" button + outline "Share 24h Doctor Summary" button.
- 4-column top KPI metric strip:
  1. Medications Today: 3 of 4 Taken (progress bar)
  2. Latest BP: 124/80 mmHg (Normal green badge)
  3. Blood Sugar: 6.2 mmol/L (Fasting blue badge)
  4. Care Circle: 3 Linked · All Checked In (Violet badge)
- Main split (7 cols left / 5 cols right):
  - Left Card 1 (Today's Medications): Structured checklist rows with checkboxes, "Napa 500mg · Morning · After meal" (Taken badge), "Sergel 20mg · Morning · Before meal" (Taken), "Metformin 500mg · Night · After meal" (Due).
  - Left Card 2 (Clinical Vitals & Trends): Dual-line SVG BP sparkline chart (Crimson systolic line + Teal diastolic line) + clean horizontal quick-log form (Type select, Systolic, Diastolic, Log Vital button).
  - Right Card 1 (Care Circle Status): Live member list ("Mom · Checked in Okay 8:40 AM", "Sarah · Caregiver · Okay") + quick "Feeling Unwell" / "Request Help" buttons.
  - Right Card 2 (2x3 Quick Workspace Grid): Six crisp solid multi-color mini-tiles (Care Finder, Care Vault, Health ID, Blood Network, Family Circle, Emergency SOS).
```

### Master Prompt 2 — Multi-Screen Core Module Showcase (`Care Finder` + `Care Vault Safety` + `Instant SOS`)
```text
Create three cohesive desktop web SaaS screens in the exact same solid bright clinical design system (#F8FAFC canvas, crisp #FFFFFF cards, 1px #E2E8F0 borders, no dark mode, no glassmorphism, multi-color badges) with HealthOS left sidebar:

1. "Care Finder" Screen: Top filter bar with segmented tabs ("All Care", "Hospitals", "Clinics", "Medical Stores"), GPS/City search, Radius (8 km), "Open Now" toggle. Below: 5-column scrollable rich place cards with photo thumbnails, category badges (Red Hospital, Blue Clinic, Green Medical Store), star ratings, "Open Now" pills, distance (0.8 km), "Call" & "Directions" buttons alongside a 7-column bright vector map with color-coded facility pins.

2. "Care Vault & Safety" Screen: Header with "Share 24h Doctor Summary" button and tabs ("Prescriptions & Safety", "Medical History", "Vitals Log"). Top split: Left card "AI Prescription Scanner" with Rx photo upload & text paste extractor; Right card "Medication Safety Check" highlighting a crisp red allergy alert ("Penicillin allergy conflict") and amber alert ("Duplicate Paracetamol: Napa + Ace"). Bottom split: structured prescription builder + saved schedule cards.

3. "Emergency & Instant All-Recipient SOS" Screen: Left 5-col card featuring emergency reason selector, bold tactile crimson SOS trigger button showing "3s safety timer -> notifies Family, Emergency Contacts & Nearby Responders simultaneously", link to 1-tap minimal /sos PWA web view, and "Call 999" dispatch button. Right 7-col live vector responder map + bottom grid with nearby emergency hospitals and color-coded Offline First Aid cards (CPR, Stroke FAST, Choking, Burns).
```
