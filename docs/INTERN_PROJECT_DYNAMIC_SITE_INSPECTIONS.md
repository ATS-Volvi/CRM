# Project Brief: Multi-Service Dynamic Site Inspection Platform

**Organization:** FACE Contracting (Kingdom of Saudi Arabia)  
**Repository:** Create your **own new Git repository** (standalone project — you will **not** have direct access to our main CRM repo)  
**Duration:** 3 Weeks  
**Goal:** Build a clean, working, well-documented prototype that can later be evaluated and integrated into our CRM.

---

## 1. About FACE Contracting & The Business Problem

FACE Contracting is a Saudi industrial services company based in Jubail, Eastern Province, operating across **6 core service divisions**:

1. **Industrial Services** *(e.g., high-pressure water jetting, tank cleaning, refinery shutdowns)*
2. **Waste Management & Recycling** *(sewage, general, and hazardous waste)*
3. **Heavy Equipment Rentals** *(e.g., cranes, excavators, boom lifts)*
4. **Utility Services** *(e.g., temporary power, water distribution)*
5. **Temporary Construction Facilities (TCF)** *(e.g., portable cabins, site offices, fencing)*
6. **Camp, Catering & Facility Management** *(e.g., accommodation blocks, kitchen & utility readiness)*

### The Problem
Our existing Site Inspection flow was built **only for Waste Management** — it assumes every inspection only captures `SEWAGE`, `GENERAL`, or `HAZARDOUS` waste streams, dumping facilities, haulage distances, and estimated diesel burn.

When a sales lead comes in for any of the other 5 divisions, inspectors have no structured way to record division-specific safety checks, technical measurements, or required photo tags.

### Your Objective
Design and build a **standalone, template-driven Multi-Service Site Inspection web app** (desktop + mobile-responsive) where Operations Managers / Admins can create reusable inspection templates per service division, and Field Inspectors can execute them — **including full support for Waste Management alongside the other 5 divisions**.

---

## 2. How Our Site Inspection Flow Works (Domain Context)

In our CRM pipeline, a **Site Inspection** is a mandatory technical gate before a sales lead can move forward:

```text
Lead: NEW ──► CONTACTED ──► [SITE INSPECTION GATE] ──► QUALIFIED ──► DEAL ──► QUOTATION
```

Your standalone app should model this exact workflow and role separation:

### 2.1 User Roles & Permissions

| Role | What They Can Do | Restrictions |
| :--- | :--- | :--- |
| **`site_manager`** *(Field Inspector)* | Accept/decline assigned inspections, schedule visits, check in at site gate, fill out inspection form, upload tagged photos, save drafts, pause SLA (`waiting-on-client`), request more time, submit for review. | Sees **only** their own assigned (or unassigned) inspections. **Cannot** approve inspections. Cannot edit another inspector's work. |
| **`ops_manager`** / **`admin`** | Build & publish inspection templates, view all inspections, reassign inspectors, review submitted inspections (`APPROVE` or `REQUEST_CHANGES` with mandatory comment), approve/reject more-time requests, override due dates. | Read-only on inspector form answers & photo uploads. **Self-approval is strictly forbidden** (cannot approve an inspection assigned to yourself). |
| **`sales_rep`** *(optional demo role)* | Request a new site inspection for a client lead by selecting one or more service divisions/templates, and view status & final report. | Read-only on inspection answers & photos. Cannot approve. |

### 2.2 Inspection Status State Machine
```text
REQUESTED ──(accept / save draft)──► DRAFT ◄──(resume / pause)──► WAITING_ON_CLIENT
                                       │
                                    (submit)
                                       ▼
                                   SUBMITTED
                                  /         \
                   (request changes)      (approve)
                         ▼                    ▼
                CHANGES_REQUESTED         APPROVED (Gate Unlocked!)
                         │
                     (resubmit)
                         └──► SUBMITTED

(Any status) ──(cancel)──► CANCELLED
```
* **Editable by inspector:** `REQUESTED`, `DRAFT`, `CHANGES_REQUESTED`.
* **Revision tracking:** Every `REQUEST_CHANGES` increments a `revision` counter and records reviewer comments.

### 2.3 Common Rules for Every Inspection
Regardless of which service division is selected, every inspection requires:
1. Operations Base / depot selected (e.g., *Jubail*, *Jafurah*, *Yanbu*, *Riyadh*).
2. Site GPS coordinates (`latitude`, `longitude`).
3. Inspection date/time (`auditAt`).
4. Client organization & site representative name (and optional phone).
5. Mobilization distance (`km`) — straight-line via **Haversine formula** ($R = 6371\text{ km}$), with road distance estimate (`× 1.3`) or driving route API (e.g., OSRM).
6. At least **1 photo attachment** (supports tags/captions; extract EXIF GPS if available).
7. Inspector accuracy confirmation checkbox (`accepted = true`).

### 2.4 Existing Waste Management Calculations *(Must Be Supported as One Template/Module)*
* Active waste streams (`SEWAGE`, `GENERAL`, `HAZARDOUS`), each with approved disposal facility, haulage distance (`km`), road condition (`Good` / `Fair` / `Poor`), and estimated volume.
* **Single complete cycle distance:**
  $$KM_{\text{cycle}} = 2 \times \left(\text{mobilizationKm} + \sum_{i \in \text{active}} \text{distanceKm}_i\right)$$
* **Estimated diesel fuel burn:**
  $$L_{\text{fuel}} = KM_{\text{cycle}} \times 0.40 \text{ L/km}$$

### 2.5 SLA Tracking *(Business Hours: `Asia/Riyadh` UTC+3, Sun–Thu 08:00–17:00)*
* Track key milestones: **Accept** (4h), **Schedule** (24h), **Submit** (24h urgent / 48h normal / 5 working days low), **Review** (24h).
* Show RAG status: `ON_TRACK`, `AT_RISK` (≥80% elapsed), `OVERDUE`, `PAUSED` (`WAITING_ON_CLIENT`), `COMPLETED`.
* **Pause / Resume rule:** When resumed from `WAITING_ON_CLIENT`, shift future due dates forward by the paused duration.

---

## 3. Core Features You Need to Build

### Feature 1: Dynamic Inspection Template Builder *(Admin / Ops Manager)*
* Create, edit, clone, publish, version, and activate/deactivate **Templates** per service division (`WASTE_MANAGEMENT`, `INDUSTRIAL_SERVICES`, `HEAVY_EQUIPMENT`, `UTILITY_SERVICES`, `TCF`, `CAMP_CATERING`).
* Organize templates into **Sections** containing ordered **Fields** with types:
  * Short Text & Long Text
  * Number *(with optional SI unit: `m`, `m²`, `m³`, `t`, `kW`, `bar`, `L`)*
  * Single Select & Multi-Select
  * Yes / No Checklist Toggle
  * Date / Time
  * GPS Coordinate Pin
  * Required Photo Tag *(e.g., "Gate Entry", "Outrigger Pad Area")*
* Support **required vs. optional** fields and **conditional visibility** *(e.g., show `Permit Type` only when `Confined Space Entry = Yes`)*.

### Feature 2: Template Versioning & Safe Historical Data
* **Immutable published versions:** When a template is published, lock that version (`v1`, `v2`, ...).
* **Snapshot on inspection creation:** Link every inspection to the exact `templateVersionId` active when it was created. Editing a template later must **never** alter completed historical inspections.

### Feature 3: Dynamic Inspection Execution *(Desktop + Mobile-Responsive)*
* **Request Inspection Form:** Select a client lead + one (or more) Service Division Templates + priority + optional location hint.
* **Inspector Workspace:** Dynamically render the sections, fields, conditional rules, and required photo tags from the inspection's attached template version.
* **Submission Completeness Validator:** Block `submit` until **both** the common rules (Section 2.3) **and** all **visible & required** template fields (plus required photo tags) are satisfied — enforced on **both frontend and backend**.
* **Offline-friendly Drafts (Bonus/Nice-to-Have):** Save drafts locally (`localStorage` / `IndexedDB`) so field inspectors don't lose work when signal drops.

### Feature 4: Approver Review, Audit Trail & Printable Report
* Dedicated review view showing structured answers grouped cleanly by section, photo thumbnails with tags, and `APPROVE` / `REQUEST_CHANGES` controls (enforcing no self-approval).
* Append-only **audit log** recording who created, accepted, edited, paused, submitted, approved, or requested changes (with timestamp & reason).
* Clean **printable / PDF inspection report** rendering metadata, dynamic sections/answers, calculations (for Waste), and photo evidence.

---

## 4. Suggested Sample Templates (Seed Data)

Seed your app with **at least 3 working templates** using clearly labelled **illustrative sample data**:

| Division | Sample Sections & Fields |
| :--- | :--- |
| **Heavy Equipment Rentals** | **Access & Ground:** Gate clearance width (`m`), overhead power lines (`Yes/No`), ground bearing condition (`Good`/`Fair`/`Poor`), outrigger pad area (`m²`). **Required Photos:** Gate entry, lifting pad area. |
| **Temporary Construction Facilities (TCF)** | **Plot Readiness:** Plot dimensions (`m²`), ground leveling required (`Yes/No`), power tie-in available (`Yes/No` → conditional `kW`), water/sewage hookup (`Yes/No`), fencing length (`m`). |
| **Industrial Services** | **HSE & Scope:** Confined space entry (`Yes/No` → conditional `Permit Type`), H2S zone (`Yes/No`), nearest water supply (`m`), shutdown window dates, waste disposal required (`Yes/No`). |
| **Waste Management** *(classic)* | Base mobilization (`km`), active waste streams (`SEWAGE`/`GENERAL`/`HAZARDOUS`), disposal facility, haulage distance (`km`), road condition, cycle km & diesel burn calc. |

---

## 5. Suggested Tech Stack (Flexible)

You are free to pick a clean modern stack — here is what aligns closest with our CRM for easy future integration:

* **Frontend:** React + TypeScript + Vite + Tailwind CSS *(mobile-responsive)*
* **Backend:** Node.js + Express + TypeScript (REST API, JWT Bearer auth)
* **Database:** PostgreSQL or SQLite with ORM (Prisma / Sequelize) + migrations & seed script
* **File Storage:** Local disk folder (abstracted behind a small interface so S3/R2 can be swapped in later)
* **Testing:** Jest / Vitest for unit & API tests

---

## 6. Suggested API Structure (Clean REST Contract)

Design clean REST endpoints so our team can evaluate and integrate easily:

* `POST /api/auth/login` — JWT login returning `{ token, user }`
* `GET/POST /api/templates` · `GET/PUT /api/templates/:id` · `POST /api/templates/:id/publish`
* `GET/POST /api/inspections` · `GET/PUT /api/inspections/:id`
* `POST /api/inspections/:id/{accept,decline,schedule,start-visit,submit,review,cancel}`
* `POST /api/inspections/:id/{waiting-on-client,resume,request-more-time,review-more-time}`
* `POST /api/inspections/:id/attachments` · `DELETE /api/inspections/:id/attachments/:attId`
* `GET /api/inspections/:id/completeness` · `GET /api/inspections/:id/audit-logs`

Document your endpoints in `README.md` (or a Swagger/OpenAPI spec).

---

## 7. Design & UX Guidelines

* Clean, professional engineering look — generous spacing, clear hierarchy, mobile-friendly touch targets (`44 px`).
* Show status with **icon + text + color** (never color alone).
* Use `SAR` for currency, SI units with a space (`20 m³`, `5 t`, `15 km`), and tabular numbers in tables/metrics.
* Label all fake/seed data clearly as **"Illustrative sample data"** — do not invent real client names, certifications, or company numbers.

---

## 8. 3-Week Milestones

* **Week 1 — Design & Backend Foundation**
  * **Day 1–2:** Set up your Git repo, finalize tech stack, and read through this brief.
  * **Day 3 (Checkpoint #1):** Share your **ERD + Template JSON schema + API design** for quick review before coding the UI.
  * **Day 4–5:** Auth + RBAC, DB migrations, seed script (demo users + 3–4 sample templates), template versioning APIs, validation engine, and unit tests.
* **Week 2 — Template Builder & Desktop App**
  * Template Builder UI (sections, field types, required toggle, conditional logic, publish new version).
  * Request Inspection modal + dynamic Desktop Inspection Form + Approver Review screen.
  * **Day 10 (Checkpoint #2):** Live demo showing Waste + 1 non-waste division end-to-end.
* **Week 3 — Mobile, Report, Polish & Handover**
  * Mobile-responsive Inspector view + photo upload with required tags (and offline draft save if time permits).
  * Printable / PDF report view + audit trail timeline.
  * Tests covering template versioning (editing v2 does **not** alter v1 inspection), conditional validation, and role restrictions (`site_manager` cannot approve; no self-approval).
  * **Day 15 (Final Handover):** GitHub repo link, clean `README.md` (setup + demo logins + `.env.example`), and a 3–5 minute demo video.

---

## 9. Evaluation Criteria (What "Great" Looks Like)

- [ ] Clean, readable, well-structured codebase in its own Git repository with meaningful commits.
- [ ] One-command local setup documented in `README.md` (with `.env.example` — **never commit real secrets**).
- [ ] Template versioning genuinely works: publishing `v2` never mutates an inspection created with `v1`.
- [ ] Conditional visibility & required-field validation work on **both** frontend and backend.
- [ ] Role boundaries strictly enforced server-side (`403` on unauthorized writes or self-approval).
- [ ] Works smoothly on both **desktop** and **mobile viewport** (`360–430 px` wide).
- [ ] Existing Waste Management calculations (`cycleKm`, `estFuelLitres`) work accurately alongside at least 2 non-waste divisions.
- [ ] Printable / PDF report displays structured responses and photo evidence cleanly.
- [ ] Automated tests pass for core business logic (versioning, validation, RBAC).

---

## 10. Bonus Stretch Goals *(If Finished Early)*

1. **Multi-template inspections** (attach multiple divisions to one site visit).
2. **Suggested quote items** auto-generated from approved inspection answers.
3. **Photo annotation** (draw arrows/circles on a photo before uploading to highlight hazards).
4. **English / Arabic (RTL)** toggle with Arabic field labels per template field.
