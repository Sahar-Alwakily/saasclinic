# QA Audit Report — Waraf Clinic SaaS

**Repository:** `C:\Users\hello\clinic-saas`  
**Audit date:** 2026-11-27  
**Mode:** Read-only inspection and local testing. No application source was modified.  
**Report file:** `QA_AUDIT_REPORT.md` (the only file created by this audit).

---

## Verification legend

| Label | Meaning |
|---|---|
| **VERIFIED — RUNTIME** | Exercised in a running browser/dev server during this audit. |
| **VERIFIED — STATIC** | Confirmed by reading source/config only; not executed. |
| **SUSPECTED** | Code path strongly implies the issue, but no runtime/emulator proof was obtained. |
| **CANNOT VERIFY** | Requires credentials, Firebase emulator, deployed functions, provider accounts, production-like data, or device emulation that was unavailable. |
| **WORKING** | Runtime-tested and behaved as intended. |
| **PARTIALLY WORKING** | Some of the intended behavior was observed, but part is missing/incorrect. |
| **NOT WORKING** | Exercised and failed. |
| **NOT CONNECTED** | UI exists but has no valid handler/API/backend path. |
| **NOT IMPLEMENTED** | No implementation found for the advertised workflow. |

**Safety note:** To avoid touching real data, browser tests used a local Vite server with fake Firebase environment values and database URL `http://127.0.0.1:9000?ns=clinic-saas-audit`. Browser network inspection showed **zero** requests to `firebaseio.com`. Failed long-polling to the fake local RTDB endpoint was expected because no emulator was running. No destructive security tests, live production access, Twilio/Gemini calls, or rule-simulator exploits were performed.

---

## 1. Application Overview

### 1.1 Purpose and business model

Waraf is an Arabic-first SaaS operating system for aesthetic/medical clinics. It combines:

- clinic public storefronts and appointment booking;
- staff appointment operations, waitlist, follow-up/win-back, and fill-ops;
- customer records / EMR-style treatment tracking;
- services, products, orders, branches, staff and team management;
- website/blog/page editor and marketing tools;
- WhatsApp reminders, templates, onboarding and messaging usage;
- Gemini-assisted console chat;
- plans, trials, support impersonation, and platform administration.

The commercial model is SaaS subscriptions/trials. Plan capabilities are stored in `src/config/plans.js`, clinic plan state is read from `clinics/{clinicId}/info`, and upgrade requests are written manually to `platform/requests` rather than through a payment gateway.

### 1.2 Architecture

| Layer | Implementation | Evidence |
|---|---|---|
| Frontend | React 19 + Vite 8 + React Router 7 + Tailwind 4 | `package.json:15-40`, `vite.config.js:5-17`, `src/main.jsx:10-14` |
| Providers | `BrowserRouter → LocaleProvider → AuthProvider → ClinicProvider → Routes` | `src/App.jsx:69-72` |
| Auth | Firebase Auth email/password | `src/APIFirebase/firebase.js:18`, `src/pages/Login.jsx:44`, `src/pages/RegisterClinic.jsx:43` |
| Database | Firebase Realtime Database (RTDB), no Firestore | `src/APIFirebase/firebase.js:19`, `firebase.json:6-8` |
| Backend | Firebase Cloud Functions v2, Node 20, region `us-central1` | `firebase.json:2-5`, `functions/index.js:47`, `src/APIFirebase/firebase.js:20` |
| i18n | `ar`, `he`, `en`, `ru`; RTL for Arabic/Hebrew, LTR for English/Russian | `src/context/LocaleContext.jsx:7-47`, `src/i18n/langs.js:1-11` |
| Integrations | Twilio WhatsApp/SMS, Gemini, Cloudinary, Meta Embedded Signup, Google Fonts, wa.me links | `functions/whatsappOnboarding.js`, `functions/geminiChat.js`, `src/utils/cloudinary.js:1-28`, `src/components/settings/WhatsAppConnectPanel.jsx:14-31`, `index.html:17-20` |
| Tests | Vitest unit tests, Playwright smoke e2e | `package.json:9-11`, `playwright.config.js:1-17`, `e2e/*.spec.js` |

### 1.3 Routes and guards

Router definition: `src/App.jsx:73-123`.

**Public routes** (no `ProtectedApp`): `/` (`:75`), `/register` (`:78`), `/login` (`:79`), `/impersonate/:token` (`:80`), `/book/:clinicId` (`:83`), `/book/:clinicId/service/:serviceId` (`:84`), `/book/:clinicId/branch/:branchId` (`:85`), `/book/:clinicId/manage/:token` (`:86`), `/book/:clinicId/offer/:token` (`:87`), `/group/:clinicId/:offerId` (`:88`), and catch-all redirect (`:122`).

**Protected route wrapper:** `src/App.jsx:91` wraps all dashboard routes with `ProtectedApp` (`src/App.jsx:57-65`):

- loading while auth/clinic state resolves (`:61`);
- redirect to `/login` when no user (`:62`);
- render `SuspendedClinic` when `clinicInfo.isActive === false` and role is not `support` (`:63`);
- otherwise render `DashboardLayout`/`<Outlet />` (`:64`).

**Protected children:** `/dashboard`, `/appointments` and variants, `/ops`, `/customers`, `/website`, `/assistant`, `/winback`, `/marketing`, `/reports`, `/team`, `/billing`, `/support`, `/treatments`, `/services`, `/products`, `/orders`, `/staff`, `/blog`, `/branches`, `/settings` (`src/App.jsx:92-118`). Some are wrapped in `PlanGate cap="..."`, but **there is no route-level role guard** (`VERIFIED — STATIC`).

### 1.4 Roles

| Role | Source / meaning | Evidence |
|---|---|---|
| Public | Landing, login/register, booking, manage links, group offers | `src/App.jsx:75-88` |
| `admin` | Clinic owner/admin created at registration | `src/pages/RegisterClinic.jsx:52-54,74-76` |
| `worker` | Staff member with `category`/`branch` filters | `src/pages/Staff.jsx:83-98`, `src/hooks/useClinicSnapshot.js:32-34` |
| `support` | Synthesized platform support identity from a valid support session | `src/context/AuthContext.jsx:81-99` |
| `superAdmin` | Platform role in DB rules/functions, no client UI | `database.rules.json:27-35`, `functions/whatsappOnboarding.js:101-105` |

Role checks are primarily **client-side** (sidebar visibility, individual handlers). DB rules and callable functions mostly check `meta/users/{uid}.clinicId`, not a trusted role (`VERIFIED — STATIC`).

### 1.5 Data flow

- Firebase config is read from `import.meta.env.VITE_FIREBASE_*` (`src/APIFirebase/firebase.js:6-14`).
- Clinic-scoped paths are built by `ClinicContext` as `clinics/{clinicId}/{subPath}` (`src/context/ClinicContext.jsx:51-58`).
- Realtime listeners feed dashboards, console, notifications, and public pages: `info`, `users`, `appointments`, `customers`, `services`, `scheduleSettings`, `branches`, `waitlist`, `waitlistEvents`, `waitlistOffers`, `winback*`, `blog`, `appointmentSettings`, `orders`, `products`, `messaging`, etc. (`src/hooks/useClinicSnapshot.js:12-74`, `src/components/layout/DashboardLayout.jsx:42-83`, `src/components/layout/NotificationBell.jsx:90-93`).
- Writes go directly to RTDB from many components and from `src/utils/consoleActions.js:5-165`.
- Backend effects (Twilio, Gemini, template approval, wallet usage) go through Cloud Functions (`functions/index.js`, `functions/whatsappOnboarding.js`, `functions/geminiChat.js`).
- Support impersonation writes/reads `platform/supportSessions/{token}` and `platform/auditLog` (`src/context/AuthContext.jsx:74-79,101-134`, `src/pages/SupportAccess.jsx:19-51`).

---

## 2. Overall Quality Assessment

**Honest assessment: not production-ready due to critical authorization/security defects, despite a substantial and often polished feature set.**

Positive observations:

- The public preview storefront and booking wizard are coherent and usable (runtime-verified end-to-end in preview mode).
- Core dashboard structure, role-aware navigation hiding, and many UI workflows exist.
- Unit tests pass (73 tests in 8 files) and the production build succeeds.
- Twilio webhook signature verification uses sorted parameters and constant-time comparison (`functions/twilioSignature.js:4-17`).
- Twilio auth tokens are routed through a callable and encrypted server-side rather than written directly by the client (`src/components/settings/WhatsAppProviderPanel.jsx:48-76`, `functions/index.js:69-95`, `functions/secrets.js:3-30`).
- `clinics/{clinicId}/secrets`, `platform/twilioRoutes`, wallet/usage/error nodes are explicitly protected from client writes (`database.rules.json:88-91,146-158`).

Blocking observations:

- Multiple **P0** authorization flaws allow self-assigned clinic identity/role, public management-token exposure, and client-writable WhatsApp template approval state (`database.rules.json:26-29,115,118,123,159`).
- There are no route-level role guards; workers can likely reach admin routes directly and DB rules grant broad clinic-member write access (`src/App.jsx:91-118`, `database.rules.json:95-113,159`).
- Trial expiry does not disable plan-gated features (`src/config/plans.js:186-191`, `src/components/plan/PlanGate.jsx:22-25`).
- Existing tests are shallow smoke/unit tests; no emulator-backed rules tests, callable auth tests, webhook tests, or authenticated multi-tenant journeys exist.
- Build emits a large-bundle warning: `dist/assets/index-BY4SpPAh.js` is **1,594.18 kB / 450.46 kB gzip** (`npm run build`).
- Lint exits cleanly but reports many warnings (unused variables, impure render calls, `setState` in effects, missing dependencies, fast-refresh warnings).

**What should not be changed:** keep the existing Firebase Auth + RTDB foundation, the Twilio signature/encryption path, the public preview architecture, the current plan model concept, the unit test suite, and the Vite/Vitest/Playwright tooling. The problems are enforcement/testing gaps, not a reason to rebuild these working pieces.

---

## 3. Fully Working Features

All entries below were actually exercised during this audit unless marked otherwise.

### 3.1 Runtime-verified public flows

| Feature | Status | Evidence / notes |
|---|---|---|
| Landing page navigation anchors | **WORKING** | All nav links point to valid anchors/routes; `#demo` changed `location.hash` from `""` to `"#demo"`. |
| Login empty-submit protection | **WORKING** | Native validation prevented submission with empty required email/password. |
| Login password visibility toggle | **WORKING** | Button `aria-label` toggled `show` ↔ `hide`; input type toggled `password` ↔ `text`. |
| Register client validation | **WORKING** | Short password produced `Password must be at least 6 characters`; fields and labels rendered correctly. |
| Public preview service detail page | **WORKING** | `/book/preview-beauty/service/s1` rendered service title, duration, price, description, and policy FAQ. |
| Public preview branch page | **WORKING** | `/book/preview-beauty/branch/b1` rendered branch name/address/phone/hours, WhatsApp link, and services. |
| Public preview booking wizard | **WORKING** | Completed branch → service → date → time → name/phone/policy → success screen (`تم الحجز`). No DB write was attempted in preview mode. |
| Preview cart add | **WORKING** | “أضف للسلة” added product to `localStorage` cart (`cart_preview-beauty`). |
| Preview cart modal and checkout | **WORKING** | Cart icon opened modal, quantity/total shown, delivery details form validated missing fields, completed flow showed `Order received`. |
| Language switch directory/font meta | **WORKING** | Clicking `EN` changed `document.documentElement.dir` from `rtl` to `ltr` and `lang` from `ar` to `en`. |
| No production DB access during tests | **VERIFIED — RUNTIME** | Browser network inspection found 0 `firebaseio.com` requests; only local fake RTDB long-polling attempts. |

### 3.2 Automated checks that passed

| Check | Result |
|---|---|
| `npm test -- --reporter=verbose` | 8 files, **73 tests passed** (Vitest v3.2.7). |
| `npm run build` | Passed; 2,586 modules transformed; warning: chunk >500 kB. |
| `npx playwright test --reporter=line` | **10 passed** in 11.2s against fake-env Vite server on `http://localhost:5173`. |

### 3.3 Static-only positive controls

| Control | Evidence |
|---|---|
| Twilio HMAC signature verification with constant-time comparison | `functions/twilioSignature.js:4-17` |
| Encrypted clinic Twilio secrets, client writes denied | `functions/secrets.js:3-30`, `functions/index.js:69-95`, `database.rules.json:146` |
| `platform/twilioRoutes` client-denied | `database.rules.json:88-91` |
| `patients/{uid}` self-only read/write | `database.rules.json:3-13` |
| Wallet/usage/webhook error nodes write-denied | `database.rules.json:147-158` |

---

## 4. Broken Features

### 4.1 Runtime-verified broken / failed states

| ID | Feature | Status | Evidence | Impact |
|---|---|---|---|---|
| B-R1 | `/book/unknown-clinic` | **NOT WORKING** | Runtime navigation rendered an empty `body` after load. | Unknown/expired/deleted clinics give no explanation or fallback. |
| B-R2 | `/book/preview-beauty/manage/badtoken` | **NOT WORKING** | Stayed on `جاري التحميل...` after 2.5s with no error; `src/pages/ManageAppointment.jsx:18,113`. | Customers with bad management links see an endless spinner. |
| B-R3 | `/book/preview-beauty/offer/badtoken` | **NOT WORKING** | Stayed on `جاري التحميل...`; `src/pages/WaitlistOffer.jsx:13,76`. | Invalid waitlist offers cannot be understood or recovered. |
| B-R4 | `/group/preview-beauty/badoffer` | **NOT WORKING** | Stayed on `جاري التحميل...`; `src/pages/GroupOffer.jsx:14,54`. | Invalid group-offer links fail silently. |
| B-R5 | Landing language switch completeness | **PARTIALLY WORKING** | `EN` changed `html.dir/lang`, but landing body copy remained Arabic and document title remained Arabic (`index.html:14`). | Public localization is misleading: layout switches but content does not. |

### 4.2 Static-verified broken / disconnected implementations

| ID | Feature | Status | Evidence | Impact |
|---|---|---|---|---|
| B-S1 | Topbar search | **PARTIALLY WORKING / NOT CONNECTED** | `src/components/layout/Topbar.jsx:73-89` stores query `q`, then navigates only to `/customers` or `/dashboard`; `q` is discarded. | Search appears to work but cannot filter anything. |
| B-S2 | `/orders` route | **NOT CONNECTED** | Route at `src/App.jsx:114`; no inbound `Link`/`navigate`; orders UI reached via `/products?tab=orders` (`src/components/layout/Sidebar.jsx:57`, `src/pages/Products.jsx:29`). | Order page is only reachable by typing URL. |
| B-S3 | Billing plan capability checks | **PARTIALLY WORKING** | `src/pages/Billing.jsx:8,107,112` imports pure `hasCap(clinicInfo, cap, planConfig)` from `src/config/plans.js` but calls it with two args, ignoring overrides. | Plan override config is ignored in billing UI. |
| B-S4 | Trial expiry enforcement | **PARTIALLY WORKING** | `src/config/plans.js:186-191`, `src/components/layout/DashboardLayout.jsx:128-132` show banner; `src/components/plan/PlanGate.jsx:22-25` calls `hasCap`, which ignores expiry (`src/context/ClinicContext.jsx:61-64`). | Expired trials retain full caps. |
| B-S5 | Console assistant plan gate bypass | **PARTIALLY WORKING** | `ConsoleChat` always mounted at `src/components/layout/DashboardLayout.jsx:140`; `geminiChat` callable has no plan/role gate (`functions/geminiChat.js:35-59`); `/assistant` `PlanGate` only protects the dedicated route (`src/App.jsx:104`). | Starter/expired clinics can still use AI chat from the shell. |
| B-S6 | WhatsApp instruction sending | **NOT CONNECTED / PARTIALLY WORKING** | `src/hooks/useWhatsApp.js:4-31` is an active mock with TODO; used by `src/components/customers/WhatsAppInstructionsModal.jsx:7,27,102-121`. Toast says WhatsApp not connected. | UI suggests sending instructions but only previews/logs. |
| B-S7 | WhatsApp webhook hint | **NOT WORKING** | `src/components/settings/WhatsAppProviderPanel.jsx:37-40,193-197` shows client route `/book/{clinic}/wa-webhook`; deployed function URL is configured via `WHATSAPP_WEBHOOK_URL` (`functions/whatsappOnboarding.js:53-59,634`). | Operators may configure the wrong endpoint. |
| B-S8 | Auto-reply configuration | **NOT IMPLEMENTED** | UI at `src/components/settings/WhatsAppProviderPanel.jsx:174-190`, `src/utils/messaging.js:14-20`; inbound webhook only stores records (`functions/whatsappOnboarding.js:658-675`). | No send path exists for auto-replies. |
| B-S9 | Scheduled `cancel`, `reschedule`, `waitlist`, `followup` reminders | **NOT IMPLEMENTED** | Templates exist (`functions/shared/waReminderTemplates.js:5-55`) and can be approved, but scheduler emits only `confirm`, `reminder_24h`, `reminder_day` (`:226-245`; `functions/index.js:409-434`). | Clinics can approve templates that never fire automatically. |
| B-S10 | Manual Twilio template sending | **NOT WORKING** | `functions/clinicTwilioSend.js:18-28` refuses non-`managedSubaccount`; manual credentials saved at `functions/index.js:138-143` can still approve templates (`functions/index.js:168-171`). | Manual-connect clinics can complete an approval flow that cannot send. |
| B-S11 | Client-side Gemini key UI | **NOT CONNECTED** | `src/utils/geminiKey.js:1-15`, `src/pages/Settings.jsx:200-226`, `src/components/assistant/ConsoleChat.jsx:10,39-43`; callable uses server env at `functions/geminiChat.js:58`. | Users may paste a key that has no effect and is stored in `localStorage`. |
| B-S12 | Missing favicon | **NOT WORKING** | `index.html:14` points to `/vite.svg`; `public/` contains `favicon.svg` and `icons.svg` only. | 404 favicon request; static-verified, not network-checked. |
| B-S13 | Suspension enforcement message | **PARTIALLY WORKING** | `src/App.jsx:50` claims console and booking page unavailable; only `src/pages/PublicBooking.jsx:337` checks `isActive === false`. `ServiceDetails`, `PublicBranch`, `ManageAppointment`, `WaitlistOffer`, `GroupOffer` have no such check. | Suspended clinics may still expose subpages. |

### 4.3 Additional static-verified issues from the business/settings inventory

| ID | Feature / element | Status | Evidence | Impact |
|---|---|---|---|---|
| B-S14 | Staff add/delete handlers | **PARTIALLY WORKING** | `src/pages/Staff.jsx:64-110,115-123` — no `isAdmin`; Auth account created before RTDB writes; delete removes only RTDB entries. | Orphaned usable Auth accounts after failed writes or staff deletion. |
| B-S15 | Temporary password field | **PARTIALLY WORKING** | `src/pages/Staff.jsx:249-250` uses `type="text"`. | Credential visible on screen/shoulder-surfing risk. |
| B-S16 | Branch delete | **PARTIALLY WORKING** | `src/pages/Branches.jsx:59-69` — confirm only, no `isAdmin`. | Workers can likely delete branches if they reach the route. |
| B-S17 | Product order status / mark paid | **PARTIALLY WORKING** | `src/pages/Products.jsx:128-149` — no `isAdmin`; sequential dual writes to clinic and platform paths. | Unauthorized status changes and inconsistent order mirrors. |
| B-S18 | FillOps mutations | **PARTIALLY WORKING** | `src/pages/FillOps.jsx:92-180` — most helpers have no `try/catch`; success toasts may appear even if writes reject. | False success feedback and orphaned side effects. |
| B-S19 | FillOps/TreatmentTracker export | **PARTIALLY WORKING** | `src/pages/FillOps.jsx:182-193`, `src/pages/TreatmentTracker.jsx:153-167` — object URLs not revoked. | Small memory/resource leak per export. |
| B-S20 | Reports loading gate | **SUSPECTED NOT WORKING** | `src/pages/Reports.jsx:45-49,91-93` — `ready` set only in `customers` callback. | If that subscription fails/never fires, page stays loading despite other data. |
| B-S21 | Winback campaign template variable | **SUSPECTED NOT WORKING** | `src/pages/Winback.jsx:226` creates campaign with `name`; `:301` reads `campaign?.title`. | Variable 3 falls back to `زيارة سابقة` instead of campaign name. |
| B-S22 | Winback send status | **SUSPECTED DATA INTEGRITY BUG** | `src/pages/Winback.jsx:305-308` — failed template send still marks message `sent` after `wa.me` fallback. | Reporting overstates successful outreach. |
| B-S23 | Winback `adminApproved` field | **SUSPECTED SECURITY/PROCESS BUG** | `src/pages/Winback.jsx:208,217` — self-declared form field, no trusted admin check. | Unapproved offers can be marked approved by any user reaching the page. |
| B-S24 | Login `next` redirect | **SUSPECTED SECURITY BUG** | `src/pages/Login.jsx:17,27-30` passes query `next` directly to `navigate(next)` without internal-path validation. | Potential client-side open-redirect/route abuse with crafted link. |
| B-S25 | ThemeEditor save | **PARTIALLY WORKING** | `src/editor/ThemeEditor.jsx:70-87` — no explicit `isAdmin` or `hasCap('websitePro')` check. | Workers/starter clinics may publish site changes directly. |
| B-S26 | Hard-coded public nav anchors | **SUSPECTED BROKEN** | `src/engine/SiteChrome.jsx:43-50,293-297,315-319`; editor can hide/remove sections (`src/editor/ThemeEditor.jsx:94-100`). | Nav links can point to missing sections after customization. |
| B-S27 | Draft preview iframe messaging | **SUSPECTED SECURITY BUG** | `src/pages/PublicBooking.jsx:122-130` accepts `clinic-draft` messages with no origin/source check and posts ready state with target `'*'`. | Cross-origin draft injection risk if embedded on untrusted origins. |
| B-S28 | Registration/staff multi-step writes | **PARTIALLY WORKING** | `src/pages/RegisterClinic.jsx:42-110`, `src/pages/Staff.jsx:80-110` — Auth created before RTDB; cleanup incomplete. | Orphaned Auth users and partial clinic state on failure. |
| B-S29 | SupportRequests invalid submit | **PARTIALLY WORKING** | `src/pages/SupportRequests.jsx:44-47` silently returns with no message or disabled state. | User gets no feedback. |
| B-S30 | Website copy URL / clipboard paths | **PARTIALLY WORKING** | `src/pages/Website.jsx:181-185`, `src/editor/StoreIdentityPanel.jsx:49` — no catch, success always toasted. | Silent clipboard failure reported as success. |
| B-S31 | Schedule settings validation | **PARTIALLY WORKING** | `src/components/settings/ScheduleSettingsModal.jsx:158-189,333-339` — no `start < end` check, no visible `isAdmin`. | Invalid schedules can be saved by unauthorized users. |
| B-S32 | Marketing widgets and delete | **PARTIALLY WORKING / NOT CONNECTED** | `src/components/marketing/AbTesting.jsx:6-14`, `BloggerTracking.jsx:5-11,24-37`, `src/pages/Marketing.jsx:156` — static sample data; delete has no confirm/toast/catch. | Misleading metrics and accidental deletions. |
| B-S33 | Landing FAQ affordance | **NOT CONNECTED** | `src/pages/LandingPage.jsx:430-437` — static FAQ rendering; `expand_more` icon at `:434` has no accordion handler. | Looks interactive but does nothing. |

### 4.4 Additional static-verified issues from the booking/customer inventory

| ID | Feature / element | Status | Evidence | Impact |
|---|---|---|---|---|
| B-C1 | Public booking → customer profile linkage | **SUSPECTED NOT LINKED** | `src/pages/PublicBooking.jsx:232-234` writes `phoneNumber`; `src/pages/CustomerProfile.jsx:75` looks for normalized `patientPhone`. | Web bookings may not appear in the customer profile’s Waraf bookings list. |
| B-C2 | Cart total mismatch | **SUSPECTED DATA INTEGRITY BUG** | Display uses `item.price * (item.qty || 1)` (`PublicBooking.jsx:374`), persisted total uses `item.price * item.qty` (`:187`). | Items without `qty` display a nonzero total but persist as zero. |
| B-C3 | Cart restore from `localStorage` | **SUSPECTED NOT WORKING** | `JSON.parse(savedCart)` is unguarded (`PublicBooking.jsx:85-88`). | Corrupt cart JSON can throw during mount and break the public booking render. |
| B-C4 | Publish guards | **PARTIALLY WORKING** | `PublicBooking.jsx:337,347` check `isActive === false` / `websitePublished === false` strictly; `PublicBranch.jsx:40-49`, `ServiceDetails.jsx:60-69`, `GroupOffer.jsx:20-55` have no such check. | Missing flags are treated as published; direct URLs can expose inactive/unpublished subpages. |
| B-C5 | Manage-token expiry | **PARTIALLY WORKING** | `ManageAppointment.jsx:34-39,113-114` treats only missing `appointmentId` as invalid; no expiry field/check. | Old management links may remain usable indefinitely if the token node persists. |
| B-C6 | Manage-appointment reschedule ordering | **SUSPECTED DATA INTEGRITY BUG** | `ManageAppointment.jsx:95-111` claims new slot, releases old slot, then saves; no rollback. | If save fails, new slot stays claimed and old slot is released. |
| B-C7 | Waitlist-offer acceptance ordering | **SUSPECTED DATA INTEGRITY BUG** | `WaitlistOffer.jsx:28-74` takes `vacancyClaims` and claims slot before all later writes; no try/catch/rollback. | Failed later writes can leave a claimed vacancy/slot without a complete booking. |
| B-C8 | Booking wizard submit | **PARTIALLY WORKING** | `src/components/public/BeautyBookingWizard.jsx:188-194,505-513` uses presence-only step gates and has no loading/double-submit guard on `onSubmit`. | Repeated clicks can create duplicates; phone format, future date, and slot availability are not validated in the wizard. |
| B-C9 | Weekly board status/duration mapping | **PARTIALLY WORKING** | `src/components/appointments/WeeklyBoard.jsx:19-22,35-45` uses grey cancelled / teal confirmed and treats `1-12` as hours, `>12` as minutes; Dashboard uses red/green (`Dashboard.jsx:20-30`). | Inconsistent status colors; numeric minute values such as `15` display as 15 hours. |
| B-C10 | Customer form required fields | **PARTIALLY WORKING** | `src/components/customers/CustomerFormModal.jsx:63-67,100-112,131-179` submits from any tab, but `required` inputs exist only on the profile tab. | Medical/ads-tab submission can bypass first-name/phone browser validation. |
| B-C11 | Signature canvas resize | **SUSPECTED NOT WORKING** | `src/components/customers/SignatureCanvas.jsx:10-32,34-40` calls `setup()` again on resize, redrawing `initialValue`. | A newly drawn signature can be overwritten by the old one after a resize. |
| B-C12 | WhatsApp instruction sending | **NOT CONNECTED / MISLEADING** | `src/components/customers/WhatsAppInstructionsModal.jsx:95-121` calls mock `sendTemplate`/`scheduleMessage` (`src/hooks/useWhatsApp.js:4-27`) then always `markAfter()`. | “Schedule only” or failed/mock sends still advance treatment phase; phone is unvalidated at `:105`. |
| B-C13 | Instruction templates keyed by service title | **PARTIALLY WORKING** | `src/components/customers/InstructionsList.jsx:30-33,64,84,98` uses `serviceName` as RTDB key, not service ID. | Renaming a service orphans its stored instruction template. |
| B-C14 | Service save validation | **PARTIALLY WORKING** | `src/pages/Services.jsx:97-114` validates only `form.title`; price/duration/category/specialist are unchecked. | Blank or invalid scheduling/price values can be persisted. |
| B-C15 | Treatment tracker counts/CSV | **PARTIALLY WORKING** | `src/pages/TreatmentTracker.jsx:110-123,153-162,169-172` excludes `done` from `phaseCounts.all` but includes it in `countIn('all')`; CSV labels `currentPhase !== 'after'` as “during treatment”. | “All” count can disagree with rows; completed plans export as active. |
| B-C16 | Appointment contract validation | **PARTIALLY WORKING** | `src/utils/appointmentContract.js:59-64` regex-checks shape and accepts `25:99`, while `normalizeTime()` at `:24-35` rejects invalid bounds. | Contract validation is weaker than the normalizer; invalid values can pass import checks. |
| B-C17 | Slot occupancy source-of-truth conflict | **PARTIALLY WORKING** | `src/utils/clinicInsights.js:256-258` treats every non-cancelled appointment as occupying, including `noshow`; `src/utils/statuses.js:5` and `src/utils/appointmentOps.js:62-69` define `noshow` as gone. | Dashboard occupancy can disagree with slot-lock logic. |
| B-C18 | Console-created appointment slot key | **PARTIALLY WORKING** | `src/utils/consoleActions.js:35-39` locks slots with an empty specialist ID and does not validate future dates (`:35-61`). | Specialist-specific slots may not be protected; invalid dates can be written. |
| B-C19 | Next-appointment date filtering | **PARTIALLY WORKING** | `src/pages/Customers.jsx:197,203-209` uses `new Date().toISOString().slice(0,10)` (UTC) for local comparisons. | “Next appointment” can be off by one day in non-UTC timezones. |
| B-C20 | Schedule slot generation / time parsing | **PARTIALLY WORKING** | `src/utils/scheduleSlots.js:16-24,86-108` coerces values with `Number(...)` without range/hour validation; `src/utils/timeParse.js:20-29,37-64` clamps some invalid hours and returns `[0,0]` on parse failure. | Malformed or non-hourly schedules can produce incorrect/empty slot lists or midnight fallbacks. |

---

## 5. Partially Implemented Features

| Feature | What works | What is missing / incorrect | Status |
|---|---|---|---|
| Support impersonation | Session token in URL/sessionStorage, effective `support` role synthesis, banner and end-session button (`src/context/AuthContext.jsx:74-99,101-134`, `src/pages/SupportAccess.jsx:19-51`, `src/components/layout/DashboardLayout.jsx:122-127`). | Support-session read/write rules conflict (`database.rules.json:65-70` vs client writes); expired session stays effective until dependency change (`AuthContext.jsx:81-99`); support audit writes to `adminAudit` are rule-denied (`dashboardTheme`/`DashboardLayout.jsx:67-69` vs `database.rules.json:144`). | **PARTIALLY WORKING** (static) |
| Plan/trial system | Plan definitions, caps, public plan config, plan gates on selected routes (`src/config/plans.js`, `src/App.jsx`). | No server-side enforcement; plan field writable by clinic members; trial expiry ignored; billing `hasCap` signature wrong. | **PARTIALLY WORKING** (static) |
| WhatsApp onboarding/sending | Callable prepare/complete/OTP/submit flows, encrypted secrets, signature-verified webhooks, scheduled reminders (`functions/whatsappOnboarding.js`, `functions/index.js`). | Dead endpoints; auto-reply absent; wrong webhook hint; manual clinics cannot send; utility notices ignore opt-out; partial onboarding state on errors. | **PARTIALLY WORKING** (static) |
| Gemini assistant | Callable exists; console chat works through local command planner + `geminiChat`; unit tests for local brief/commands (`src/components/assistant/ConsoleChat.jsx`, `src/utils/geminiChat.js`, tests). | Dedicated AI agent endpoint unused; client key UI dead; history unbounded; model availability provider-dependent; no plan gate on shell chat. | **PARTIALLY WORKING** (static + runtime shell not tested) |
| Public storefront/cart | Runtime-verified preview booking, service/branch pages, cart and checkout UI. | Real persistence not tested; unknown clinic and bad token routes have no error states; language content not localized; checkout has no payment integration. | **PARTIALLY WORKING** (runtime + static) |
| Marketing analytics | Cards, targeting, A/B testing, blogger tracking UI (`src/components/marketing/*`). | Some numbers are explicitly sample preview (`src/components/marketing/AbTesting.jsx:14`, `BloggerTracking.jsx:36`); no verified attribution backend. | **PARTIALLY WORKING** (static) |
| Website/page editor | Editor/engine/sections exist and public rendering works in preview (`src/editor/*`, `src/engine/*`, `src/sections/*`). | Authenticated editor persistence not runtime-verified; plan/suspension enforcement incomplete. | **PARTIALLY WORKING** (static + preview runtime) |
| Payments/billing | Plan request flow writes `platform/requests` manually (`src/pages/Billing.jsx:56`). | No payment gateway, invoices, subscription status sync, or automated plan activation. | **PARTIALLY IMPLEMENTED** (static) |
| Support/admin capability split | Support sessions intentionally bypass caps and suspension (`ClinicContext.jsx:61-64`, `ClinicContext.jsx:76`, `App.jsx:63`). | Support therefore inherits admin writes and all plan gates; client checks cannot distinguish owner from support. | **PARTIALLY WORKING** (static) |
| Multi-step registration/staff creation | Auth users are created and RTDB nodes written (`RegisterClinic.jsx:42-103`, `Staff.jsx:80-99`). | Cleanup is incomplete; staff delete leaves Auth account active; writes are not atomic. | **PARTIALLY WORKING** (static) |
| Reports | Reads many RTDB nodes, PDF/print handlers exist (`src/pages/Reports.jsx:43-89`). | Loading gate depends only on `customers` callback; suspected permanent spinner if it fails. | **PARTIALLY WORKING / SUSPECTED** (static) |
| Website editor/site rendering | Section editor, previews, and renderer exist (`src/editor/*`, `src/engine/*`, `src/sections/*`). | Hard-coded nav anchors can diverge from editor-managed sections; ThemeEditor save lacks explicit role/plan gate. | **PARTIALLY WORKING** (static) |
| Public booking → customer linkage | Booking writes an appointment with `phoneNumber`, and customers can be created/edited (`PublicBooking.jsx:232-234`, `Customers.jsx:91-137`). | Profile linkage looks for `patientPhone` (`CustomerProfile.jsx:75`), so web bookings may not appear; cart totals differ between display and persistence. | **PARTIALLY WORKING / SUSPECTED** (static) |
| Appointment operations | Status, cancel, reschedule, waitlist, offer, reminder, and attendance handlers exist (`Appointments.jsx:97-175`, `AppointmentViews.jsx:129-254,774-806`). | Several multi-write paths lack rollback/try-catch; management tokens have no expiry; slot locks and published flags use inconsistent rules. | **PARTIALLY WORKING** (static) |
| Customer care / instructions | Session stamping, treatment phases, owner notes, opt-out, and instruction templates exist (`CustomerProfile.jsx:98-284`, `SessionStampModal.jsx:48-80`, `InstructionsList.jsx:30-98`). | WhatsApp send is a mock that can advance phase; instruction templates are keyed by service title; signature resize can restore old value; some writes have no error handling. | **PARTIALLY WORKING** (static) |
| Scheduling/contract utilities | Slot locking, waitlist ranking, reminder due calculation, status catalogs, and appointment contract exist (`src/utils/appointmentOps.js`, `scheduleSlots.js`, `timeParse.js`, `statuses.js`, `appointmentContract.js`). | Duplicate status lists, UTC/date-level approximations, weak contract validation, empty specialist slot keys, and inconsistent time parsing remain. | **PARTIALLY WORKING** (static) |

---

## 6. Database & Backend Issues

### 6.1 RTDB rule loopholes

All entries are **VERIFIED — STATIC** from `database.rules.json`; live exploitability is **CANNOT VERIFY** because no emulator/rule-simulator/live test was run.

| ID | Severity | Location | Issue |
|---|---|---|---|
| DB-01 | **Critical** | `database.rules.json:26-29` | Users can write their own `meta/users/{uid}` with arbitrary `clinicId` and `role`, unlocking clinic-scoped rules and callables. |
| DB-02 | **Critical** | `database.rules.json:34` | First authenticated UID can self-insert into `meta/superAdmins` when node is empty. |
| DB-03 | **Critical** | `database.rules.json:115,118,123` | `appointments` and `manageTokens` are world-readable; token-preserving appointment write rule permits unauthenticated modification/cancellation. |
| DB-04 | **Critical** | `database.rules.json:159`; `functions/index.js:293-298`; `functions/shared/waReminderTemplates.js:112-120` | `waReminderTemplates` falls under `$other` and is client-writable, allowing forged approval/content binding consumed by the send gate. |
| DB-05 | **High** | `database.rules.json:122-123` | `slotLocks` and `manageTokens` allow unauthenticated creation (`!data.exists()`); slot DoS/token-map injection possible. |
| DB-06 | **High** | `database.rules.json:72-83` | `platform/requests` and `platform/productOrders` can be overwritten by any clinic-linked user; no ownership/append-only check. |
| DB-07 | **High** | `database.rules.json:65-70`; `src/context/AuthContext.jsx:74-78,105,124`; `src/pages/SupportAccess.jsx:32` | Support sessions are readable by any authenticated user with the token, but client writes are denied by rules; impersonation token confidentiality and functional mismatch. |
| DB-08 | **High** | `database.rules.json:124-129,130-139` | `waitlistOffers` can be overwritten; `groupOffers/{oid}/accepts/{key}` has no auth and unvalidated name/phone. |
| DB-09 | **Medium-High** | `database.rules.json:53-64` | `platform/activity`/`platform/auditLog` child writes are allowed for any clinic-linked user; audit rows forgeable. |
| DB-10 | **Medium** | `database.rules.json:15-22` | Public `community/posts`; `.validate` only checks non-empty `body`, allowing arbitrary extra fields and unbounded length. |
| DB-11 | **Medium** | `database.rules.json:104-110` | Reviews are world-readable and staff can overwrite a review with themselves as `authorUid`. |
| DB-12 | **Medium** | `database.rules.json:141` | Public orders are creatable with no validation of `status`, `total`, or `customerId`. |
| DB-13 | **Medium** | `database.rules.json:38-40,93-103` | Clinic registry and staff user records are broadly readable; staff emails/roles/UIDs exposed. |
| DB-14 | **Low-Medium** | `database.rules.json:45-52` | `platform/templates` and `platform/planConfig` are world-readable; likely intentional but should be confirmed. |

Positive controls are listed in section 3.3.

### 6.2 Backend endpoint inventory and gaps

Callable endpoints (all **VERIFIED — STATIC**, runtime **CANNOT VERIFY**):

| Endpoint | Auth/validation summary | Evidence |
|---|---|---|
| `geminiChat` | UID required; clinic override unchecked when caller has no meta record; `question`/`briefText`/`pathname` capped, history messages not capped. | `functions/geminiChat.js:35-59,61-97` |
| `clinicChatAgent` | UID + clinic access; tool execution bound to caller clinic; `cancelAppointment` tool writes DB. No client caller found. | `functions/clinicChatAgent.js:147-165,176-205,299-337` |
| `saveTwilioConnection` | `requireClinic` only, no role check; validates account SID/status; writes encrypted secrets. | `functions/index.js:60-67,108-157` |
| `submitWaReminderTemplate` | `requireClinic`; event catalog + wrap key + Twilio placeholder checks. | `functions/index.js:159-234` |
| `syncWaReminderTemplate` | `requireClinic`; no `eventId` catalog validation. | `functions/index.js:236-270` |
| `sendClinicWaReminder` | `requireClinic`; appointment gate, opt-out, wallet/template/suspension checks. | `functions/index.js:272-407` |
| `prepareWhatsAppConnect` | `requireClinicAdmin`; platform env, E.164, managed-account checks. | `functions/whatsappOnboarding.js:25-51,53-59,88-106,122-177,179-275` |
| `completeWhatsAppOnboarding` | `requireClinicAdmin`; nonce/UID/20-min expiry, sender creation. | `functions/whatsappOnboarding.js:277-417` |
| `syncWhatsAppSender` / `disconnectWhatsApp` | `requireClinicAdmin`; no client callers found. | `functions/whatsappOnboarding.js:419-449,451-484` |
| `adminManageWhatsApp` | `requireSuperAdmin`; actions refresh/suspend/resume; no client caller found. | `functions/whatsappOnboarding.js:486-514` |
| `sendClinicUtilityNotice` | Clinic match, no role check; event limited to `waitlist`/`followup`; **no opt-out check**. | `functions/whatsappOnboarding.js:516-583` |
| `readWhatsAppOtp` / `submitWhatsAppOtp` | `requireClinicAdmin`; OTP decryption returned to caller; read endpoint has no client caller. | `functions/whatsappOnboarding.js:723-735,737-762` |
| `twilioWhatsAppWebhook` | POST only, HMAC signature, route lookup, dedupe, delivery/inbound writes. | `functions/whatsappOnboarding.js:597-677`, `functions/twilioSignature.js:4-17` |
| `twilioSmsOtpWebhook` | POST only, signature verification, OTP extraction/write. | `functions/whatsappOnboarding.js:679-721`, `functions/waPhone.js:1-10` |
| `dispatchWaReminders` | Scheduled every 15 minutes; only three event types emitted. | `functions/index.js:409-434`, `functions/shared/waReminderTemplates.js:226-245` |

Key gaps:

- No client callers for `clinicChatAgent`, `readWhatsAppOtp`, `syncWhatsAppSender`, `disconnectWhatsApp`, `adminManageWhatsApp` (**VERIFIED — STATIC**).
- `clinicChatAgent.cancelAppointment` treats client-supplied `history` plus a single “yes” as confirmation and has no trusted role check (`functions/clinicChatAgent.js:97-101,176-205,299-305`) — **SUSPECTED** exploit without emulator proof.
- `syncWaReminderTemplate` and `sendClinicWaReminder` use unvalidated `eventId` in RTDB paths (`functions/index.js:236-241,260,383-392`).
- No backend/function tests exist; `functions/package.json:9-11` has only `serve`.

### 6.3 Error handling problems

| Severity | Issue | Evidence |
|---|---|---|
| High | `sendClinicUtilityNotice` decrypts secret without try/catch; missing wrap key/corrupt payload causes 500 after idempotency state may be touched. | `functions/whatsappOnboarding.js:543-545,560` |
| High | `readWhatsAppOtp` decrypts without try/catch. | `functions/whatsappOnboarding.js:734` |
| Medium-High | `prepareWhatsAppConnect` creates subaccount/writes secrets before decrypt/webhook configuration; later failure leaves partial onboarding state. | `functions/whatsappOnboarding.js:215-241` |
| Medium | `completeWhatsAppOnboarding` deletes onboarding state before Twilio sender call; transient failure forces restart. | `functions/whatsappOnboarding.js:317-349` |
| Medium | `submitWaReminderTemplate` catch builds `saved` but never writes it; approval status may remain stale. | `functions/index.js:220-232` |
| Medium | `clinicChatAgent` wraps all errors into `{ok:false,error}`, losing `HttpsError` codes. | `functions/clinicChatAgent.js:335-337` |
| Medium | `askGemini` collapses server errors into `RATE`/`API` codes. | `src/utils/geminiChat.js:27-32` |
| Medium-High | `deliverAppointmentReminder` opens `wa.me` on every callable error, including permission/not-found/provider errors. | `src/utils/sendClinicWaReminder.js:17-38` |
| Low-Medium | Webhook signature verifies against DB-stored `webhookUrl` rather than actual request URL. | `functions/whatsappOnboarding.js:634-642` |
| Low | `AuthContext.logout`/`endSupport` silently ignore support-session write errors. | `src/context/AuthContext.jsx:101-134` |
| Low | `useClinicSnapshot` error callback is a no-op, hiding RTDB failures. | `src/hooks/useClinicSnapshot.js:28` |

### 6.4 Data integrity observations

- Multiple components subscribe independently to the same RTDB nodes (`Dashboard`, `useClinicSnapshot`, `NotificationBell`, `DashboardLayout`, `Assistant`, `Marketing`, `Reports`), suspected duplicate listener/connection overhead (`VERIFIED — STATIC`; not measured).
- Direct client writes to platform paths lack transaction/ownership guarantees (`src/utils/supportRequest.js:37-65`, `src/pages/Billing.jsx:56`, `src/utils/consoleActions.js:5-165`).
- `createStaffAuthUser` uses `Date.now()` in the secondary app name; same-millisecond calls could collide (`src/APIFirebase/firebase.js:22-34`) — **SUSPECTED**, low probability.
- Preview mode intentionally avoids DB writes (`src/pages/PublicBooking.jsx:180-184`), so real persistence remains **CANNOT VERIFY** without emulator/credentials.
- Several multi-node writes are sequential rather than atomic: staff creation (`src/pages/Staff.jsx:80-110`), clinic registration (`src/pages/RegisterClinic.jsx:42-110`), product order status/payment (`src/pages/Products.jsx:128-149`), and public checkout/booking counters (`src/pages/PublicBooking.jsx:178-259`). Partial failure can leave inconsistent state (**VERIFIED — STATIC**).
- Winback send failure still records `status: 'sent'` after `wa.me` fallback (`src/pages/Winback.jsx:305-308`), and auto-stop effects write on data changes with only existence checks (`Winback.jsx:145-173`) — **SUSPECTED** data integrity issues.
- Object URLs created for JSON/CSV exports are not revoked (`src/pages/FillOps.jsx:182-193`, `src/pages/TreatmentTracker.jsx:153-167`) — **VERIFIED — STATIC**, low severity resource leak.
- Reports `ready` flag is set only by the `customers` subscription (`src/pages/Reports.jsx:45-49,91-93`) — **SUSPECTED** permanent loading state if that callback errors.
- Public booking writes `phoneNumber` while the profile linkage looks for `patientPhone` (`src/pages/PublicBooking.jsx:232-234`, `src/pages/CustomerProfile.jsx:75`) — **SUSPECTED** broken customer/appointment association.
- Cart display total defaults missing `qty` to `1`, but checkout persistence does not (`PublicBooking.jsx:374` vs `:187`) — **VERIFIED — STATIC** inconsistency.
- Publication checks use strict `=== false`, so missing `isActive`/`websitePublished` fields are treated as published (`PublicBooking.jsx:337,347`) — **VERIFIED — STATIC**.
- Management tokens have no explicit expiry (`ManageAppointment.jsx:34-39,113-114`); reschedule and waitlist acceptance write multiple nodes without rollback (`ManageAppointment.jsx:95-111`, `WaitlistOffer.jsx:28-74`) — **VERIFIED — STATIC**, exploit/impact not runtime-tested.
- Status catalogs are duplicated and conflict: `clinicInsights.js:256-258` counts `noshow` as occupying while `statuses.js:5` and `appointmentOps.js:62-69` treat it as gone — **VERIFIED — STATIC**.
- Appointment contract validation accepts values that `normalizeTime()` rejects (`appointmentContract.js:59-64` vs `:24-35`), and slot generation only emits whole-hour slots (`scheduleSlots.js:86-108`) — **VERIFIED — STATIC**.
- Customer “next appointment” filtering uses UTC date strings for local comparisons (`Customers.jsx:197,203-209`) — **SUSPECTED** off-by-one-day behavior outside UTC.

---

## 7. Security Issues

Severity is based on business impact if exploited. Exploitability in a live project remains **CANNOT VERIFY** where noted.

### 7.1 Critical

| ID | Issue | Evidence | Status |
|---|---|---|---|
| SEC-01 | Self-assigned `clinicId`/`role` in `meta/users/{uid}` gives cross-clinic client access and callable access. | `database.rules.json:26-29`; `functions/index.js:55-67`; `functions/whatsappOnboarding.js:88-99` | Static verified; exploit not executed |
| SEC-02 | First-user `meta/superAdmins` bootstrap allows platform-admin takeover when node empty. | `database.rules.json:34` | Static verified; live state unknown |
| SEC-03 | Public `manageTokens` + public appointment reads + token-preserving write rule allow unauthenticated appointment modification. | `database.rules.json:115,118,123` | Static verified; exploit not executed |
| SEC-04 | Client-writable `waReminderTemplates` under catch-all rule forges Twilio approval/sender binding consumed by send gate. | `database.rules.json:159`; `functions/index.js:293-298` | Static verified; exploit not executed |

### 7.2 High

| ID | Issue | Evidence |
|---|---|---|
| SEC-05 | Unauthenticated creation of `slotLocks`/`manageTokens`. | `database.rules.json:122-123` |
| SEC-06 | Cross-user overwrite of `platform/requests`/`productOrders`. | `database.rules.json:72-83` |
| SEC-07 | Support sessions readable by any authenticated token holder and client writes denied; token URL/sessionStorage handling. | `database.rules.json:65-70`; `src/context/AuthContext.jsx:74-78,105,124` |
| SEC-08 | `waitlistOffers`/`groupOffers.accepts` writable/spammable without proper auth. | `database.rules.json:124-139` |
| SEC-09 | `clinicChatAgent.cancelAppointment` trusts client-supplied confirmation history. | `functions/clinicChatAgent.js:97-101,176-205,299-305` |
| SEC-10 | Manual Twilio save overwrites managed subaccount secrets and lacks a managed-account guard. | `functions/index.js:138-143`; `src/components/settings/WhatsAppProviderPanel.jsx:54-76`; `functions/clinicTwilioSend.js:20-28` |
| SEC-11 | `sendClinicUtilityNotice` has no patient opt-out check. | `functions/whatsappOnboarding.js:527,547-568`; compare `functions/index.js:275-277` |
| SEC-12 | Meta access/app secrets persisted plaintext in RTDB `clinics/{cid}/messaging`. | `src/components/settings/WhatsAppProviderPanel.jsx:147-160,76`; `src/utils/messaging.js:5-13` |
| SEC-13 | `readWhatsAppOtp` returns decrypted OTP to any self-assigned clinic admin and has no UI caller. | `functions/whatsappOnboarding.js:723-735` |
| SEC-14 | Forgeable `platform/auditLog`, `platform/activity`, and waitlist/offer audit rows. | `database.rules.json:53-64` |

### 7.3 Medium / low

| ID | Issue | Evidence |
|---|---|---|
| SEC-15 | Gemini history entries are not length-limited, enabling token/cost inflation. | `functions/geminiChat.js:51-54,61-74` |
| SEC-16 | Gemini clinic override check skipped when caller lacks `meta/users`. | `functions/geminiChat.js:40-49` |
| SEC-17 | `syncWaReminderTemplate`/`sendClinicWaReminder` use unvalidated `eventId` path segments. | `functions/index.js:236-241,260,383-392` |
| SEC-18 | `waWebhookSeen` dedupe path falls under catch-all and is client-writable. | `functions/whatsappOnboarding.js:597-605`; `database.rules.json:159` |
| SEC-19 | `extractOtp` takes first 4–8 digit run anywhere in SMS body. | `functions/waPhone.js:1-4` |
| SEC-20 | `wa.me` fallback opens on callable errors, potentially exposing appointment context outside intended channel. | `src/utils/sendClinicWaReminder.js:22-38` |
| SEC-21 | Meta signup message listener uses `event.origin.endsWith('facebook.com')`. | `src/components/settings/WhatsAppConnectPanel.jsx:116` |
| SEC-22 | Public orders/community posts/reviews accept unvalidated extra fields. | `database.rules.json:15-22,104-110,141` |

### 7.4 Secret exposure risks (values not read or reproduced)

| Issue | Evidence | Status |
|---|---|---|
| `.env.example` correctly removed client Gemini key and documents server-only vars. | `.env.example:9-20,34-39` | Verified static |
| Root `.env`/`.env.local` still contain a `VITE_GEMINI_API_KEY` variable despite `.env.example:9`. | Name-only inspection of local env files | Verified static |
| Root `.env` is not ignored; `.gitignore` ignores `*.local` and `functions/.env` only. | `.gitignore:14-15` | Verified static |
| Gemini key stored in `localStorage` by client UI but functionally dead for callable path. | `src/utils/geminiKey.js:1-15`; `src/pages/Settings.jsx:200-226`; `functions/geminiChat.js:58` | Verified static |
| Cloudinary cloud identifier and unsigned upload preset hard-coded in client. | `src/utils/cloudinary.js:6,10` | Verified static |
| Meta access/app/verify tokens stored plaintext under clinic `messaging`. | `src/components/settings/WhatsAppProviderPanel.jsx:147-160,76`; `database.rules.json:159` | Verified static |
| Twilio Auth Token input is stripped before RTDB write and sent to callable for encryption. | `src/components/settings/WhatsAppProviderPanel.jsx:48-76`; `functions/index.js:69-95` | Positive control |
| Secret wrapping uses AES-256-GCM with random IV/auth tag, but no key version/rotation. | `functions/secrets.js:3-30` | Verified static |

**Recommendation:** rotate any key that may have been exposed. Values were intentionally not inspected/reproduced in this report.

### 7.5 Additional static-verified issues from the business/settings inventory

| ID | Issue | Evidence | Status |
|---|---|---|---|
| SEC-23 | Login `next` query is passed directly to router navigation without internal-path validation. | `src/pages/Login.jsx:17,27-30` | Suspected client-side open redirect/route abuse |
| SEC-24 | Draft preview accepts `clinic-draft` postMessage without origin/source validation and posts ready state to target `'*'`. | `src/pages/PublicBooking.jsx:122-130` | Verified static; exploit not executed |
| SEC-25 | Support sessions inherit `isAdmin` and all `hasCap` bypasses. | `src/context/ClinicContext.jsx:61-64,76`; `src/App.jsx:63` | Verified static; intentional impersonation behavior but broadens impact of token theft |
| SEC-26 | Staff temporary password rendered as plain text. | `src/pages/Staff.jsx:249-250` | Verified static |
| SEC-27 | Staff add/delete and multiple operational handlers have no `isAdmin` check. | `src/pages/Staff.jsx:64-123`, `src/pages/Branches.jsx:59-69`, `src/pages/Products.jsx:128-149`, `src/pages/Marketing.jsx:61-84,156`, `src/pages/Winback.jsx:200-356`, `src/editor/ThemeEditor.jsx:70-87`, `src/components/settings/ScheduleSettingsModal.jsx:158-189` | Verified static |
| SEC-28 | Meta signup origin check uses permissive suffix match. | `src/components/settings/WhatsAppConnectPanel.jsx:115-116` | Verified static |
| SEC-29 | `adminApproved` in winback offers is a client-supplied form field. | `src/pages/Winback.jsx:208,217` | Verified static |
| SEC-30 | Audit writes in SupportAccess are ignored on failure. | `src/pages/SupportAccess.jsx:30-50` | Verified static |
| SEC-31 | Management tokens have no expiry or revocation check in the client page. | `src/pages/ManageAppointment.jsx:34-39,113-114` | Verified static; amplifies SEC-03 |
| SEC-32 | Strict `=== false` publish guards treat missing `isActive`/`websitePublished` fields as published. | `src/pages/PublicBooking.jsx:337,347`; `PublicBranch.jsx:40-49`; `ServiceDetails.jsx:60-69`; `GroupOffer.jsx:20-55` | Verified static |
| SEC-33 | Appointment contract validation is weaker than `normalizeTime()`, accepting invalid times such as `25:99`. | `src/utils/appointmentContract.js:59-64,24-35` | Verified static |
| SEC-34 | Customer form required-field validation can be bypassed by submitting from non-profile tabs. | `src/components/customers/CustomerFormModal.jsx:63-67,100-112,131-179` | Verified static |

---

## 8. UI/UX Issues

| ID | Issue | Status | Evidence / impact |
|---|---|---|---|
| UX-01 | Language switch changes document direction but public content remains Arabic; page title remains Arabic. | **VERIFIED — RUNTIME** | EN click changed `html.dir/lang`, body text stayed Arabic; `index.html:14`. |
| UX-02 | Console forces RTL even when English/Russian selected globally. | **VERIFIED — STATIC** | `src/components/layout/DashboardLayout.jsx:108` hardcodes `dir="rtl"` vs `LocaleContext.jsx:18-20`. |
| UX-03 | Invalid manage/offer/group links show endless `جاري التحميل...`. | **VERIFIED — RUNTIME** | `ManageAppointment.jsx:18,113`, `WaitlistOffer.jsx:13,76`, `GroupOffer.jsx:14,54`. |
| UX-04 | Unknown clinic route is blank. | **VERIFIED — RUNTIME** | `/book/unknown-clinic` body empty. |
| UX-05 | No meta description; `/vite.svg` favicon missing. | **VERIFIED — STATIC** | `index.html:14`; `public/` listing; Lighthouse SEO 0.67. |
| UX-06 | Lighthouse accessibility failures: `button-name`, `color-contrast`, no main landmark. | **VERIFIED — RUNTIME LIGHTHOUSE** | Score 0.81; failures reported on `/book/preview-beauty`. |
| UX-07 | Lighthouse best practices 1.0, SEO 0.67; dev-server `robots.txt` invalid flagged. | **VERIFIED — RUNTIME LIGHTHOUSE** | Lighthouse run on `/book/preview-beauty`. |
| UX-08 | Topbar search silently discards query. | **VERIFIED — STATIC** | `Topbar.jsx:73-89`. |
| UX-09 | Notification links can point to plan-gated pages. | **VERIFIED — STATIC** | `NotificationBell.jsx:48-63` → `/winback`, which is `PlanGate cap="winback"` (`App.jsx:105`). |
| UX-10 | Trial expiry banner overstates/under-enforces behavior. | **VERIFIED — STATIC** | `DashboardLayout.jsx:128-132`, `PlanGate.jsx:22-25`. |
| UX-11 | Support role label shown as operator. | **VERIFIED — STATIC** | `Topbar.jsx:97` labels only `admin` as owner. |
| UX-12 | Theme preference becomes sticky and ignores later OS changes. | **VERIFIED — STATIC** | `index.html:4-12`, `src/main.jsx:8`, `src/utils/dashboardTheme.js:22-24`. |
| UX-13 | Large JS bundle can slow first load. | **VERIFIED — BUILD** | 1,594.18 kB / 450.46 kB gzip; Vite chunk warning. |
| UX-14 | Duplicate realtime listeners may increase renders/connection load. | **SUSPECTED** | Multiple components listen to same nodes; not measured. |
| UX-15 | Mobile/responsive usability cannot be fully verified. | **CANNOT VERIFY** | Available browser tooling has no viewport/device emulation. Static Tailwind classes exist but were not device-tested. |
| UX-16 | Console errors observed were only fake local RTDB 502s; no uncaught app exceptions in tested public flows. | **VERIFIED — RUNTIME** | Browser console/network inspection. |
| UX-17 | Staff temporary password field is unmasked. | **VERIFIED — STATIC** | `src/pages/Staff.jsx:249-250`. |
| UX-18 | SupportRequests invalid submit gives no feedback. | **VERIFIED — STATIC** | `src/pages/SupportRequests.jsx:44-47`. |
| UX-19 | Clipboard failures are silently swallowed or reported as success. | **VERIFIED — STATIC** | `src/pages/Website.jsx:181-185`, `src/pages/Dashboard.jsx:756-762`, `src/editor/StoreIdentityPanel.jsx:49`. |
| UX-20 | Landing FAQ down-arrow suggests expansion but has no accordion handler. | **VERIFIED — STATIC** | `src/pages/LandingPage.jsx:430-437`. |
| UX-21 | Marketing A/B and blogger widgets show fixed sample data in an operational dashboard. | **VERIFIED — STATIC** | `src/components/marketing/AbTesting.jsx:6-14`, `BloggerTracking.jsx:5-11,24-37`. |
| UX-22 | Hard-coded nav anchors can break after editor-managed section changes. | **SUSPECTED** | `src/engine/SiteChrome.jsx:43-50,293-297,315-319`. |
| UX-23 | Login collapses auth config/network/rate-limit errors into “bad credentials”. | **VERIFIED — STATIC** | `src/pages/Login.jsx:45-47`. |
| UX-24 | Weekly board status colors and duration parsing disagree with Dashboard. | **VERIFIED — STATIC** | `src/components/appointments/WeeklyBoard.jsx:19-22,35-45`; `src/pages/Dashboard.jsx:20-30`; `15` is rendered as 15 hours. |
| UX-25 | Booking wizard final submit has no loading/double-submit guard and validates only presence of fields. | **VERIFIED — STATIC** | `src/components/public/BeautyBookingWizard.jsx:188-194,505-513`. |
| UX-26 | Signature canvas resize can overwrite a new drawing with the initial signature. | **SUSPECTED** | `src/components/customers/SignatureCanvas.jsx:10-32,34-40`. |
| UX-27 | Customer form required fields can be bypassed from medical/ads tabs. | **VERIFIED — STATIC** | `src/components/customers/CustomerFormModal.jsx:63-67,100-112,131-179`. |
| UX-28 | Mock WhatsApp instruction send advances treatment phase and does not validate phone. | **VERIFIED — STATIC** | `src/components/customers/WhatsAppInstructionsModal.jsx:95-121,105`; `src/hooks/useWhatsApp.js:4-27`. |
| UX-29 | Treatment tracker “all” count and CSV phase labels can disagree with displayed rows. | **VERIFIED — STATIC** | `src/pages/TreatmentTracker.jsx:110-123,153-162,169-172`. |
| UX-30 | Next-appointment date can be off by one day outside UTC. | **SUSPECTED** | `src/pages/Customers.jsx:197,203-209`. |

No cosmetic-only changes are recommended. The items above affect comprehension, accessibility, discoverability, or failure recovery.

---

## 9. Missing Features

These are genuinely absent or not connected, not merely broken:

1. **Server-enforced role-based access control.** No trusted role checks on dashboard routes or most writes/callables (`src/App.jsx:91-118`, `database.rules.json:95-113`).
2. **Robust public error/empty states** for unknown clinic, invalid manage token, invalid waitlist offer, and invalid group offer (section 4.1).
3. **Real payment/subscription activation.** Upgrade requests are manual records (`src/pages/Billing.jsx:56`); no gateway/invoices/automated plan assignment.
4. **Working WhatsApp auto-reply path.** UI exists; webhook stores inbound only (`functions/whatsappOnboarding.js:658-675`).
5. **Management UI for deployed-but-unused endpoints:** `syncWhatsAppSender`, `disconnectWhatsApp`, `adminManageWhatsApp`, `readWhatsAppOtp`, and `clinicChatAgent`.
6. **Automatic sending for all approved reminder event types** (`cancel`, `reschedule`, `waitlist`, `followup`) or removal of those approval options.
7. **Opt-out enforcement for utility notices** (`sendClinicUtilityNotice`).
8. **Emulator-backed tests** for rules, tenant isolation, callable authorization, webhooks, onboarding, OTP, idempotency, and appointment token flows.
9. **Authenticated end-to-end journey coverage:** register → login → create/edit/delete → refresh persistence → cross-page consistency → role isolation.
10. **Real persistence verification for public booking/orders**; preview mode was tested but real DB writes were not.
11. **Mobile/device responsiveness verification** with viewport emulation.
12. **Full localization of public content** when a non-Arabic language is selected.
13. **Audit log integrity** (server-generated, tamper-resistant) rather than client-writable platform audit rows.
14. **Secrets hygiene:** server-only Gemini/Twilio/Meta secrets, rotation path, and removal of dead client key storage.
15. **Atomic multi-node writes or rollback** for registration, staff creation, product orders, public checkout, and appointment/offer mutations.
16. **Auth-account lifecycle management** when staff are deleted or registration fails; currently Auth users can be orphaned (`src/pages/Staff.jsx:115-123`, `src/pages/RegisterClinic.jsx:106-110`).
17. **Internal-path validation for the login `next` parameter** and explicit origin validation for editor draft `postMessage` (`src/pages/Login.jsx:17,27-30`, `src/pages/PublicBooking.jsx:122-130`).
18. **Trusted approval state for winback offers** instead of a client-supplied `adminApproved` checkbox (`src/pages/Winback.jsx:208,217`).
19. **Dynamic nav targets** derived from editor-managed sections, or hide links whose target section is absent (`src/engine/SiteChrome.jsx:43-50,293-297,315-319`).
20. **Real metrics or clearer demo labeling** for marketing analytics widgets (`AbTesting.jsx:6-14`, `BloggerTracking.jsx:5-11,24-37`).
21. **Management-token expiry/revocation and explicit invalid/expired UI states** (`ManageAppointment.jsx:34-39,113-114`).
22. **Consistent public booking/customer phone linkage and cart quantity normalization** (`PublicBooking.jsx:187,232-234,374`; `CustomerProfile.jsx:75`).
23. **Atomic rollback or server-side orchestration** for reschedule, waitlist acceptance, and checkout/counter updates (`ManageAppointment.jsx:95-111`, `WaitlistOffer.jsx:28-74`, `PublicBooking.jsx:178-259`).
24. **Stable service IDs for instruction templates** instead of display-title keys (`src/components/customers/InstructionsList.jsx:30-33,64,84,98`).
25. **A real WhatsApp instruction send path** or removal of phase-advancing mock behavior (`src/hooks/useWhatsApp.js:4-27`, `WhatsAppInstructionsModal.jsx:102-121`).
26. **Unified status/duration/time validation** across dashboard, weekly board, contract, and slot utilities (`Dashboard.jsx:20-30`, `WeeklyBoard.jsx:19-22,35-45`, `appointmentContract.js:24-35,59-64`, `statuses.js:3-5`).

---

## 10. Improvement Recommendations

### 10.1 High-value fixes (real business/user value)

1. **Trusted authorization boundary first.** Move `clinicId`/`role` assignment out of client-writable `meta/users`; enforce role and tenant checks in RTDB rules and Cloud Functions. This is the single highest-value change before launch.
2. **Protect appointment management tokens.** Remove public read access to `manageTokens`, validate server-side, and add explicit invalid/expired token UI states.
3. **Lock template approval state.** Give `waReminderTemplates`, `waNoticeSent`, `waWebhookSeen`, `messaging`, and delivery nodes explicit rules; never trust client-written approval flags.
4. **Add emulator-based backend tests.** Cover tenant isolation, superadmin bootstrap, support sessions, waitlist/group offers, Twilio signature/webhook dedupe, OTP, wallet deduction, and idempotency.
5. **Add authenticated Playwright journeys.** Seed emulator users for admin/worker/support and verify create/edit/delete/persistence/role isolation.
6. **Make public failures recoverable.** Unknown clinic and bad token pages should show a clear message and a route back to the storefront/login.
7. **Enforce plan/trial server-side.** Keep `PlanGate` for UX, but also enforce caps in callables/rules so expired trials cannot retain capability.
8. **Complete or remove misleading UI.** Either implement WhatsApp auto-reply/sync/disconnect management or hide those controls; fix the webhook hint; remove the dead Gemini key field or wire it to nothing.
9. **Internationalize public content consistently** or clearly mark non-Arabic locales as layout-only beta.
10. **Fix accessibility fundamentals:** accessible button names, contrast, main landmark, meta description, favicon. These have direct SEO and usability value.
11. **Code-split the bundle**, especially editor/themes and rarely used dashboards, to reduce initial load.
12. **Remove dead code** (`src/App.css`, unused exports/imports, stale `_system_extract.txt`) only after the P0/P1 fixes; it is low risk but reduces confusion.
13. **Normalize booking/customer phone keys and cart quantities.** Write the same phone field used by customer linkage and calculate/persist the same total (`PublicBooking.jsx:187,232-234,374`; `CustomerProfile.jsx:75`).
14. **Add token expiry and explicit publish-state handling.** Treat missing publish flags as not published, and add clear invalid/expired states for manage/offer/group links (`ManageAppointment.jsx:34-39,113-114`, `PublicBooking.jsx:337,347`, `GroupOffer.jsx:20-55`).
15. **Make slot-sensitive writes transactional.** Roll back slot claims/vacancy claims when appointment or token updates fail (`ManageAppointment.jsx:95-111`, `WaitlistOffer.jsx:28-74`, `consoleActions.js:35-39`).
16. **Strengthen validation at the contract boundary.** Use `normalizeTime()` rules in `isValidAppointment()`, validate service price/duration/category, and require customer fields on every form tab (`appointmentContract.js:24-35,59-64`, `Services.jsx:97-114`, `CustomerFormModal.jsx:63-67,100-112`).
17. **Fix customer-care data integrity.** Key instructions by stable service ID, do not advance treatment phase for mock/scheduled-only sends, preserve signatures on resize, and clear stale follow-up dates when reverting phase (`InstructionsList.jsx:30-33`, `WhatsAppInstructionsModal.jsx:95-121`, `SignatureCanvas.jsx:34-40`, `CustomerProfile.jsx:214-222`).
18. **Unify status/duration/date semantics.** Share one status catalog, parse durations consistently, use local dates for “next appointment”, and define one time parser policy (`WeeklyBoard.jsx:19-22,35-45`, `clinicInsights.js:256-258`, `Customers.jsx:197`, `timeParse.js:1-3`).

### 10.2 What does not need changing

- Do not rebuild the app from scratch; route/page structure and preview storefront are usable foundations.
- Keep Firebase Auth + RTDB realtime listeners; the problem is authorization rules, not the data model choice.
- Keep Twilio HMAC verification and encrypted server-side secret storage.
- Keep the current public preview/no-write behavior for design previews.
- Keep the existing unit test suite and build tooling; extend them rather than replace them.
- Keep `patients/{uid}` self-only rules and explicit denial of `secrets`/`twilioRoutes` writes.

---

## 11. Testing Coverage

### 11.1 Commands executed

| Command | Result |
|---|---|
| `npm test -- --reporter=verbose` | 8 files, 73 tests passed. |
| `npm run build` | Passed; chunk-size warning (>500 kB). |
| `npm run lint` | Exit 0; many warnings (unused vars, purity, effects, deps, fast refresh). |
| `npx playwright test --reporter=line` | 10 passed against fake-env server on `http://localhost:5173`. |

Existing e2e tests are smoke-only:

- `e2e/auth.spec.js:3-7` — login email/password fields visible.
- `e2e/auth.spec.js:9-12` — login submit button exists.
- `e2e/auth.spec.js:14-17` — register route renders.
- `e2e/auth.spec.js:19-22` — landing page has navigation.
- `e2e/booking.spec.js:3-6`, `:8-11`, `:13-16` — booking/service/manage routes render without crash.
- `e2e/smoke.spec.js:3-6`, `:8-11`, `:13-17` — landing title, login field, booking body visible.

These tests do **not** verify login success, role authorization, DB persistence, backend calls, or appointment writes.

### 11.2 Runtime browser coverage (fake env, no production data)

| Page / route | What was tested | Result |
|---|---|---|
| `/` | Nav links/hrefs, `#demo` anchor, language switch, document dir/lang/body/title | Anchors and hash WORKING; language PARTIALLY WORKING |
| `/login` | Email/password fields, empty submit, password toggle, translated labels after EN | WORKING |
| `/register` | Fields, short-password validation, valid-form submit attempt with fake API key | Validation WORKING; backend auth error expected with fake key |
| `/book/preview-beauty` | Storefront sections, service cards, booking wizard launch, cart add/cart modal/checkout | WORKING in preview |
| `/book/preview-beauty/service/s1` | Service detail render | WORKING |
| `/book/preview-beauty/branch/b1` | Branch detail render | WORKING |
| `/book/unknown-clinic` | Empty/invalid clinic handling | NOT WORKING (blank) |
| `/book/preview-beauty/manage/badtoken` | Invalid token handling | NOT WORKING (stuck loading) |
| `/book/preview-beauty/offer/badtoken` | Invalid offer handling | NOT WORKING (stuck loading) |
| `/group/preview-beauty/badoffer` | Invalid group offer handling | NOT WORKING (stuck loading) |
| `/book/preview-beauty` Lighthouse | Accessibility/best practices/SEO | 0.81 / 1.0 / 0.67 |

### 11.3 Static-only coverage

The following were inspected but **not runtime-verified** because authenticated credentials/emulator/deployed backend were unavailable: all protected dashboard routes and their buttons/forms/modals/tables; role-specific behavior; RTDB persistence; Cloud Function execution; Twilio/Gemini provider calls; webhook receives; support impersonation end-to-end; plan upgrades; real public booking persistence; mobile responsiveness.

Detailed static inventories for booking/customer pages and business/settings/marketing pages are included in **Appendix A** and **Appendix B**.

### 11.4 Explicitly not tested / cannot verify

- Real Firebase Auth login/registration against a valid project.
- Any write to a real RTDB or verification of persistence after refresh.
- Callable function response codes/structures with valid tokens.
- Twilio signature validation with live Twilio requests, OTP delivery, sender creation, template approval, wallet deduction, or delivery webhooks.
- Gemini model responses and cost/rate-limit behavior.
- Cloudinary uploads with real files.
- Meta Embedded Signup with real app credentials.
- Role exploitability in a live project (no destructive tests).
- Mobile/tablet layouts (no viewport emulation).
- Support-session token entropy and real impersonation lifecycle.

---

# Phase 10 — Prioritized Action Plan

## Essential fixes

| ID | Issue | Location | Severity | Business Impact | Recommended Fix |
|---|---|---|---|---|---|
| P0-01 | Self-assigned `clinicId`/`role` in user metadata | `database.rules.json:26-29`; `functions/index.js:55-67`; `functions/whatsappOnboarding.js:88-99` | P0 | Cross-tenant data access and admin escalation | Make `clinicId`/`role` immutable to clients; assign via trusted registration/staff callable; validate role in rules and functions. |
| P0-02 | Superadmin bootstrap takeover | `database.rules.json:34` | P0 | Platform-wide compromise | Remove bootstrap write rule; seed first superadmin out-of-band; require existing superadmin for all writes. |
| P0-03 | Public `manageTokens` + appointment writes | `database.rules.json:115,118,123` | P0 | Unauthorized appointment cancellation/modification, patient data exposure | Remove public read; move management actions behind callable with server-side token verification; add invalid-token UI states. |
| P0-04 | Client-writable WhatsApp template approval | `database.rules.json:159`; `functions/index.js:293-298` | P0 | Forged sender/content approval, phishing/notification abuse | Explicit rules denying client writes; approval state written only by trusted function; verify stored fields server-side. |
| P0-05 | Unauthenticated `slotLocks`/`manageTokens` creation | `database.rules.json:122-123` | P0 | Slot DoS and token-map injection | Require auth/tenant check for writes; use callable with rate limiting. |
| P1-01 | No route-level role guards | `src/App.jsx:91-118`; `database.rules.json:95-113,159` | P1 | Workers can reach admin pages and write clinic data | Add route-level role guard plus server-side authorization; do not rely on sidebar hiding. |
| P1-02 | Plan/trial self-upgrade and expiry ignored | `src/context/ClinicContext.jsx:59-64`; `src/config/plans.js:82,186-191`; `database.rules.json:40,95` | P1 | Revenue loss and unauthorized feature use | Move plan state to server-authoritative node; enforce caps in functions/rules; expire trials. |
| P1-03 | Meta secrets plaintext in RTDB | `src/components/settings/WhatsAppProviderPanel.jsx:147-160,76`; `database.rules.json:159` | P1 | Credential theft | Move to server-side secrets; remove client fields from RTDB; rotate credentials. |
| P1-04 | Stale `VITE_GEMINI_API_KEY` and client localStorage key | `.env.example:9`; `src/utils/geminiKey.js:1-15`; `.gitignore:14-15` | P1 | Accidental key exposure | Remove env entries, ignore root `.env`, delete dead UI/storage path, rotate key. |
| P1-05 | Support session read/write mismatch | `database.rules.json:65-70`; `src/context/AuthContext.jsx:74-78,105,124` | P1 | Support workflow breaks; token confidentiality risk | Align rules with server-managed session lifecycle; restrict reads to support/superadmin; move writes to callable. |
| P1-06 | Cross-user `platform/requests`/`productOrders` writes | `database.rules.json:72-83` | P1 | Order/request tampering | Append-only rules with ownership validation or callable creation. |
| P1-07 | `waitlistOffers`/`groupOffers.accepts` abuse | `database.rules.json:124-139` | P1 | Offer spam and fake acceptances | Add auth/rate limit/validation; server-side acceptance endpoint. |
| P1-08 | Auto-reply/webhook management incomplete | `src/components/settings/WhatsAppProviderPanel.jsx:174-190,37-40`; `functions/whatsappOnboarding.js:658-675` | P1 | Operators configure features that cannot work | Implement or hide controls; show real deployed webhook URL. |
| P1-09 | Manual Twilio clinics can approve unsendable templates | `functions/clinicTwilioSend.js:18-28`; `functions/index.js:138-143,168-171` | P1 | Wasted setup and broken reminder expectations | Block approval for manual accounts or implement sending path. |
| P1-10 | Invalid public links hang or blank | `ManageAppointment.jsx:18,113`; `WaitlistOffer.jsx:13,76`; `GroupOffer.jsx:14,54`; `PublicBooking.jsx` unknown-clinic path | P1 | Customer drop-off and support load | Add timeout/error/empty states and back links; test invalid tokens in e2e. |
| P1-11 | Unauthorized operational mutations | `Staff.jsx:64-123`, `Branches.jsx:59-69`, `Products.jsx:128-149`, `Marketing.jsx:61-84,156`, `Winback.jsx:200-356`, `ThemeEditor.jsx:70-87`, `ScheduleSettingsModal.jsx:158-189`, `CustomerProfile.jsx:141-234` | P1 | Workers/support can alter staff, branches, orders, offers, campaigns, and site content | Enforce role/tenant checks in rules/callables; add route guards. |
| P1-12 | Draft preview unvalidated `postMessage` | `src/pages/PublicBooking.jsx:122-130` | P1 | Cross-origin draft injection risk | Validate `event.origin` and use explicit target origin; sign draft payloads. |
| P1-13 | Login `next` redirect not validated | `src/pages/Login.jsx:17,27-30` | P1 | Client-side open-redirect/route abuse | Allow only same-origin internal paths starting with `/` and no `//`. |
| P1-14 | Meta secrets and client credential storage | `WhatsAppProviderPanel.jsx:151-154`, `src/utils/messaging.js:24-31`, `src/utils/geminiKey.js:1-15` | P1 | Credential theft | Move to server-side secrets; scrub `accessToken`/`appSecret`; remove localStorage key; rotate. |
| P2-01 | Utility notices ignore opt-out | `functions/whatsappOnboarding.js:527,547-568` | P2 | Compliance/complaint risk | Reuse reminder opt-out check before send. |
| P2-02 | `wa.me` fallback on all errors | `src/utils/sendClinicWaReminder.js:17-38` | P2 | Context leakage to wrong channel | Only fall back for explicit provider-unavailable errors; surface auth/validation errors. |
| P2-03 | Gemini/callable error detail loss and unbounded history | `functions/geminiChat.js:51-54,61-74,335-337`; `src/utils/geminiChat.js:27-32` | P2 | Cost spikes and poor diagnostics | Cap each history item; preserve error codes/messages. |
| P2-04 | Topbar search discards query | `src/components/layout/Topbar.jsx:73-89` | P2 | Misleading UX | Pass query to `/customers?q=...` and filter; or remove search until implemented. |
| P2-05 | Billing `hasCap` wrong signature | `src/pages/Billing.jsx:8,107,112` | P2 | Plan overrides ignored | Use context `hasCap(cap)` consistently. |
| P2-06 | Notification links ignore plan gating | `src/components/layout/NotificationBell.jsx:48-63`; `src/App.jsx:105` | P2 | Users land on upgrade wall | Hide/gate links or grant targeted access. |
| P2-07 | Suspension enforcement incomplete on public subpages | `src/App.jsx:50`; `src/pages/PublicBooking.jsx:337` | P2 | Suspended clinic content remains reachable | Centralize `isActive` check for all public clinic pages. |
| P2-08 | Audit logs forgeable | `database.rules.json:53-64` | P2 | Poor incident forensics | Server-generated audit entries only. |
| P2-09 | No backend/emulator tests | `functions/package.json:9-11`; `e2e/*.spec.js` | P2 | Regressions in security-critical flows | Add emulator rules tests and callable integration tests. |
| P2-10 | Accessibility failures | Lighthouse on `/book/preview-beauty` | P2 | Excludes screen-reader users; SEO impact | Add button names, contrast fixes, `<main>` landmark, meta description. |
| P2-11 | Non-atomic multi-node writes | `RegisterClinic.jsx:42-110`, `Staff.jsx:80-110`, `Products.jsx:128-149`, `PublicBooking.jsx:178-259`, `WaitlistOffer.jsx:28-74`, `ManageAppointment.jsx:58-111` | P2 | Partial/orphaned state after failures | Use RTDB transactions or callable orchestration with rollback. |
| P2-12 | Auth account orphaning | `Staff.jsx:115-123`, `RegisterClinic.jsx:106-110` | P2 | Active accounts without valid clinic metadata; access confusion | Delete/disable Auth user on failed registration/staff deletion via admin SDK. |
| P2-13 | Winback campaign field mismatch and false `sent` status | `Winback.jsx:226,301,305-308` | P2 | Wrong template variables and misleading outreach metrics | Use consistent `name`/`title`; only mark sent on confirmed delivery. |
| P2-14 | Client-supplied `adminApproved` | `Winback.jsx:208,217` | P2 | Unapproved offers can be published | Trusted admin approval server-side; remove client field. |
| P2-15 | Reports permanent-loading risk | `src/pages/Reports.jsx:45-49,91-93` | P2 | Reports appear broken when one listener fails | Set ready from all required listeners or handle errors explicitly. |
| P2-16 | Inconsistent error feedback | `Appointments.jsx:120-148`, `FillOps.jsx:101-180`, `SupportRequests.jsx:44-47`, `Website.jsx:181-185`, `Login.jsx:45-47` | P2 | Users get false success or no feedback | Standardize try/catch + toast/error boundaries across handlers. |
| P2-17 | Public booking/customer phone linkage and cart total mismatch | `PublicBooking.jsx:187,232-234,374`; `CustomerProfile.jsx:75` | P2 | Web bookings missing from profiles; zero persisted totals | Write one normalized phone field used by both paths; compute and persist one total. |
| P2-18 | Corrupt cart JSON breaks public render | `src/pages/PublicBooking.jsx:85-88` | P2 | Public storefront can fail to render | Wrap `JSON.parse` in try/catch and fall back to an empty cart. |
| P2-19 | Management token expiry and publish guards | `ManageAppointment.jsx:34-39,113-114`; `PublicBooking.jsx:337,347`; `GroupOffer.jsx:20-55`; `PublicBranch.jsx:40-49`; `ServiceDetails.jsx:60-69` | P2 | Old links remain usable; unpublished content exposed | Add expiry/revocation and treat missing publish flags as unpublished; add invalid/expired states. |
| P2-20 | Reschedule/waitlist slot rollback | `ManageAppointment.jsx:95-111`; `WaitlistOffer.jsx:28-74`; `consoleActions.js:35-39` | P2 | Claimed slots/vacancies without complete appointments | Use RTDB transactions or callable orchestration with rollback; validate future slots and specialist key. |
| P2-21 | Wizard double-submit and required-field bypass | `BeautyBookingWizard.jsx:188-194,505-513`; `CustomerFormModal.jsx:63-67,100-112,131-179` | P2 | Duplicate bookings; incomplete customer records | Add busy/disabled state, server-side validation, and validate required fields on all tabs. |
| P2-22 | Mock instructions advance treatment phase; service-title keys | `WhatsAppInstructionsModal.jsx:95-121,105`; `useWhatsApp.js:4-27`; `InstructionsList.jsx:30-33,64,84,98` | P2 | False care progress; orphaned templates after rename | Wire real send or do not mark phase; key templates by stable service ID; validate phone. |
| P2-23 | Status/duration/count/date inconsistencies | `WeeklyBoard.jsx:19-22,35-45`; `Dashboard.jsx:20-30`; `TreatmentTracker.jsx:110-123,153-162,169-172`; `Customers.jsx:197,203-209` | P2 | Misleading calendar, counts, exports, and next-appointment dates | Share status/duration helpers; use local dates; align count and CSV filters. |
| P2-24 | Weak contract and schedule parsing | `appointmentContract.js:24-35,59-64`; `scheduleSlots.js:16-24,86-108`; `timeParse.js:20-29,37-64`; `Services.jsx:97-114` | P2 | Invalid times/schedules persisted or rendered incorrectly | Reuse `normalizeTime()`, validate ranges and service fields, define one parser policy. |

## Optional enhancements

| ID | Issue | Location | Severity | Business Impact | Recommended Fix |
|---|---|---|---|---|---|
| P3-01 | Large JS bundle | `dist/assets/index-BY4SpPAh.js` 1,594.18 kB | P3 | Slower initial load | Route-level code splitting, lazy editor/themes. |
| P3-02 | Dead code/unused artifacts | `src/App.css`, `plans.js:178`, `LocaleContext.jsx:36`, `ConsoleChat.jsx:10`, `functions/_system_extract.txt` | P3 | Maintenance confusion | Remove after confirming no runtime dependency. |
| P3-03 | Missing favicon `/vite.svg` | `index.html:14` | P3 | Broken asset request | Point to `public/favicon.svg`. |
| P3-04 | Inconsistent document direction in console | `DashboardLayout.jsx:108`; `LocaleContext.jsx:18-20` | P3 | Confusing bilingual UX | Use `dir` from locale context. |
| P3-05 | Sticky OS theme preference | `index.html:4-12`; `dashboardTheme.js:22-24` | P3 | Theme does not follow OS changes | Only persist explicit user choice. |
| P3-06 | Duplicate RTDB listeners | multiple dashboard components | P3 | Possible render/connection overhead | Consolidate shared snapshot hook subscriptions; measure first. |
| P3-07 | `/orders` not linked in UI | `src/App.jsx:114`; `Sidebar.jsx:57` | P3 | Discoverability | Add nav link or remove duplicate route. |
| P3-08 | Support role label says operator | `Topbar.jsx:97` | P3 | Minor role confusion | Label support explicitly. |
| P3-09 | Cloudinary hard-coded cloud/preset | `src/utils/cloudinary.js:6,10` | P3 | Origin-abuse risk / config rigidity | Move to env/signed uploads if practical. |
| P3-10 | `createStaffAuthUser` name collision | `src/APIFirebase/firebase.js:24` | P3 | Rare staff creation failure | Use random suffix instead of `Date.now()` alone. |
| P3-11 | Unmasked temporary password field | `src/pages/Staff.jsx:249-250` | P3 | Shoulder-surfing/credential exposure | Use `type="password"` with reveal toggle. |
| P3-12 | Object URLs not revoked | `FillOps.jsx:182-193`, `TreatmentTracker.jsx:153-167` | P3 | Minor resource leak | `URL.revokeObjectURL()` after download. |
| P3-13 | Static sample data in marketing widgets | `AbTesting.jsx:6-14`, `BloggerTracking.jsx:5-11,24-37` | P3 | Misleading analytics | Wire to real metrics or label as demo prominently. |
| P3-14 | Hard-coded public nav anchors / dead FAQ icon | `SiteChrome.jsx:43-50,293-297,315-319`, `LandingPage.jsx:430-437` | P3 | Broken in-page navigation/false affordance | Derive anchors from sections; implement accordion or remove icon. |
| P3-15 | Dead `AddServiceModal` and duplicate status lists | `src/components/customers/AddServiceModal.jsx:9,75`; `src/utils/appointmentOps.js:6-16` vs `statuses.js:3-5` | P3 | Maintenance confusion; future drift | Remove unused component or wire it deliberately; import one status catalog. |
| P3-16 | Signature canvas resize and stale follow-up date | `SignatureCanvas.jsx:34-40`; `CustomerProfile.jsx:214-222` | P3 | Old signature restored; stale follow-up date remains | Preserve user drawing on resize; clear `followUpDate` when leaving `after`. |
| P3-17 | Unhandled customer note/phase/opt-out writes | `CustomerProfile.jsx:197-223,334-338` | P3 | Silent failures/unhandled rejections | Add try/catch and user-facing errors. |
| P3-18 | Appointment reminder windows are date-level approximations | `src/utils/appointmentOps.js:102-116,161-168` | P3 | Reminder/noshow timing inaccurate for exact appointment times | Parse appointment time instead of anchoring to `T12:00:00`. |

---

## Appendix A — Booking/customer interactive-element inventory

All rows below are **VERIFIED — STATIC** from the read-only booking/customer source audit unless explicitly marked otherwise. No new runtime behavior is claimed here; runtime-tested public flows are recorded in sections 3.1 and 11.2.

### A.1 Shared context and DB/API surface

| Area | Verified behavior | Evidence |
|---|---|---|
| Clinic path | `clinicPath` is derived from `userMeta.clinicId`; it returns `null` until a clinic is known. | `src/context/ClinicContext.jsx:16-18,51-58` |
| Shared subscriptions | `info`, `platform/planConfig`, `platform/templates`. | `src/context/ClinicContext.jsx:31-49` |
| Capability check | `hasCap()` returns `true` for `support`; all other checks are client-side. | `src/context/ClinicContext.jsx:60-64` |
| Main RTDB paths | `appointments`, `customers`, `services`, `branches`, `users`, `scheduleSettings`, `appointmentSettings`, `waitlist`, `waitlistEvents`, `waitlistOffers`, `manageTokens`, `orders`, `products`, `blog`, `winbackMessages`, `staffAttendance`, `appointmentAudit`, `vacancyClaims`, `groupOffers`, `treatments/...`, `platform/templates`, `platform/planConfig`, `platform/productOrders`, `meta/clinics/{cid}`. | Source audit across `src/pages/*` and `src/utils/*` |
| Delivery APIs | `sendClinicWaReminder` and `sendClinicUtilityNotice` callables, plus `wa.me` fallback links. | `src/utils/sendClinicWaReminder.js:17-19,25-35,41-47` |

### A.2 Dashboard and appointment operations

| Element / flow | Handler / DB path | Status / concern | Evidence |
|---|---|---|---|
| Dashboard subscriptions | 11 clinic nodes read with realtime listeners; nodes mapped via `Object.entries(...).map(...)`. | Read-only; subscription failures only clear loading, no error UI. | `src/pages/Dashboard.jsx:65-96` |
| Worker appointment filter | Filters `apt.category === userCategory` client-side. | **PARTIALLY WORKING** — appointments without `category` disappear for workers. | `Dashboard.jsx:72-79` |
| Monthly target save | Writes `appointmentSettings/dashboardBookingTarget` with finite-positive validation and catch. | Handler present; no `isAdmin` check. | `Dashboard.jsx:142-160` |
| Booking-link copy | `navigator.clipboard.writeText` with silent catch. | **PARTIALLY WORKING**. | `Dashboard.jsx:753-767` |
| Dashboard status colors | `cancelled` red, `confirmed` green. | **PARTIALLY WORKING** — differs from WeeklyBoard. | `Dashboard.jsx:20-30` |
| Appointment subscriptions | `appointments`, `scheduleSettings`, `users` (non-admin), `branches`. | Staff filter is client-side only. | `src/pages/Appointments.jsx:40-61` |
| Status/confirm | `patch()` writes status/history; `handleStatus()` optionally sends reminder, with try/catch. | Handler present. | `Appointments.jsx:90-118` |
| Cancel | Writes cancellation metadata, releases slot, pushes vacancy event, sends notice. | **PARTIALLY WORKING** — no try/catch or rollback. | `Appointments.jsx:120-148` |
| Reschedule | Writes new date/time/status and sends reminder. | **PARTIALLY WORKING** — releases old slot but does not claim/validate new slot. | `Appointments.jsx:150-175` |
| Create appointment | `runConsoleAction({ type: 'addAppointment' })`; branch chosen as first named branch. | **PARTIALLY WORKING** — no future-date, availability, duplicate-phone, or specialist validation. | `Appointments.jsx:198-220,203` |
| Detail-panel actions | Confirm/attend/noshow/cancel, manage link, history, WhatsApp, reschedule. | Handlers present; mutation buttons have no visible `isAdmin` gate. | `Appointments.jsx:455-488` |
| Waitlist add/offers/gaps/reminders | `AppointmentViews.jsx` writes `waitlist`, `waitlistOffers`, `waitlistEvents`, `appointmentAudit`, reminder counters/history. | Most handlers lack try/catch; error subscription is a no-op. | `src/pages/appointment/AppointmentViews.jsx:95-254,725-806` |
| Weekly board cards | `AptCard` button groups by date/specialist, computes duration and off-hours hatching. | **PARTIALLY WORKING** — cancelled grey / confirmed teal; `1-12` treated as hours and `>12` as minutes. | `src/components/appointments/WeeklyBoard.jsx:6-31,39-45,61-266` |

### A.3 Public booking, storefront subpages, and token links

| Page / element | Handler / DB path | Status / concern | Evidence |
|---|---|---|---|
| Cart persistence | `localStorage['cart_${clinicId}']`, unguarded `JSON.parse(savedCart)`. | **SUSPECTED NOT WORKING** on corrupt data. | `src/pages/PublicBooking.jsx:85-93` |
| Draft preview messaging | Accepts `clinic-draft` `postMessage` without origin check; posts ready to parent with target `'*'`. | **VERIFIED SECURITY RISK** (also SEC-24). | `PublicBooking.jsx:95-132,122-130` |
| Public subscriptions | `info`, `services`, `products`, `branches`, `blog`, `scheduleSettings`, `users`, `appointments`, `appointmentSettings`, `platform/templates`, `platform/planConfig`. | Read-only data load. | `PublicBooking.jsx:134-176` |
| Checkout | Validates name/phone/address with `alert`; writes `clinics/{cid}/orders`, `platform/productOrders/{key}`, `meta/clinics/{cid}` counters. | Preview/draft short-circuits; sequential multi-write; total uses `item.price * item.qty`. | `PublicBooking.jsx:178-215,187` |
| Booking | Validates branch and policy; claims slot; writes appointment, manage token, and counters. | Writes `phoneNumber` only; no `patientPhone`; sequential multi-write. | `PublicBooking.jsx:217-259,232-234` |
| A/B variant | `reminderVariant` assigned randomly client-side. | **PARTIALLY WORKING** — no verified attribution backend. | `PublicBooking.jsx:247` |
| Preview slots | Synthesizes fixed slots when schedule data is missing in draft/admin preview. | Intentional preview behavior. | `PublicBooking.jsx:315-325` |
| Publish guards | Strict `=== false` checks for `isActive` and `websitePublished`. | **PARTIALLY WORKING** — missing flags treated as published. | `PublicBooking.jsx:337-355` |
| Display total | Uses `item.price * (item.qty || 1)`. | **SUSPECTED** mismatch with persisted checkout total. | `PublicBooking.jsx:374` |
| Beauty booking wizard | Five steps: branch, service, date, time, details/policy; 60-day calendar; `createPortal` modal. | Runtime-verified in preview; static audit found presence-only gates and no double-submit guard. | `src/components/public/BeautyBookingWizard.jsx:11-17,37-133,188-230,505-513` |
| Manage appointment | Reads token map and appointment; confirm/cancel/reschedule buttons. | **PARTIALLY WORKING** — no token expiry; reschedule ordering lacks rollback; no try/catch. | `src/pages/ManageAppointment.jsx:24-42,58-111,132-155` |
| Waitlist offer | Reads offer, validates status/expiry, takes `vacancyClaims`, claims slot, writes appointment/token/waitlist/vacancy. | **SUSPECTED** inconsistent state if later writes fail; no try/catch. | `src/pages/WaitlistOffer.jsx:15-74` |
| Group offer | Reads clinic/offer; validates name and ≥8 phone digits; uses transaction on `accepts/{key}`; try/catch/finally. | **PARTIALLY WORKING** — no publish guard. | `src/pages/GroupOffer.jsx:20-52` |
| Public branch / service detail | Read clinic info, branch/service, optional specialist; build WhatsApp and booking links. | No writes; no `isActive`/`websitePublished` checks. | `src/pages/PublicBranch.jsx:16-54`; `src/pages/ServiceDetails.jsx:23-75` |

### A.4 Customers and care workflow

| Element / flow | Handler / DB path | Status / concern | Evidence |
|---|---|---|---|
| Customers list | Subscribes to `customers` and `appointments`; save/delete validate and catch; search/chips/sort/WhatsApp links. | **PARTIALLY WORKING** — UTC date used for local next-appointment filtering. | `src/pages/Customers.jsx:68-89,91-137,139-152,197,203-209,215-219,282,369` |
| Customer profile linkages | Filters appointments by `customerId` or normalized `patientPhone`. | **SUSPECTED NOT LINKED** — public booking writes `phoneNumber`. | `src/pages/CustomerProfile.jsx:67-80` |
| Session/treatment writes | Creates treatments, pushes sessions, updates customer/treatment; delete/note/phase/owner-note/opt-out modals. | Some handlers catch; note edit, phase change, and opt-out do not. | `CustomerProfile.jsx:98-284,332-343,545-597` |
| Stale follow-up date | Reverting phase to `during` does not clear `followUpDate`. | **PARTIALLY WORKING**. | `CustomerProfile.jsx:214-222` |
| Customer form modal | Tabs profile/medical/ads; submit always calls `onSubmit(form)`; `required` fields only on profile tab. | **PARTIALLY WORKING** — required checks bypassable from other tabs. | `src/components/customers/CustomerFormModal.jsx:28,63-67,86-94,100-112,131-179` |
| Session stamp modal | Validates service, signature, recorder, laser zones; builds session rows; no direct DB access. | Handler present. | `src/components/customers/SessionStampModal.jsx:48-80` |
| Signature canvas | Draws `initialValue` in `setup()`; calls `setup()` again on resize. | **SUSPECTED NOT WORKING** — resize overwrites new drawing. | `src/components/customers/SignatureCanvas.jsx:10-40,49-80` |
| WhatsApp instructions modal | Saves overrides/templates; `send(mode)` calls mock send/schedule and always `markAfter()`. | **NOT CONNECTED / MISLEADING** — mock can advance phase; phone unvalidated. | `src/components/customers/WhatsAppInstructionsModal.jsx:39-121,105` |
| Instructions list | Reads `services` and `treatments/customInstructions`; writes keyed by `serviceName`. | **PARTIALLY WORKING** — service rename orphans templates; no try/catch. | `src/components/customers/InstructionsList.jsx:30-36,53-60,64,84,98` |
| Add service modal | Declared/exported but no imports found; duplicates service creation and title-keyed instructions. | **NOT CONNECTED** dead code. | `src/components/customers/AddServiceModal.jsx:9,19-41,75` |

### A.5 Services and treatment tracking

| Element / flow | Handler / DB path | Status / concern | Evidence |
|---|---|---|---|
| Service save/delete | Validates only `form.title`; maps specialist name; writes `clinicPath('services')`; delete uses confirm and catch. | **PARTIALLY WORKING** — price/duration/category/specialist unchecked. | `src/pages/Services.jsx:49-63,97-142,85-93,261-317` |
| Treatment phase change | Writes `phase`, `phaseStartedAt`, optional `followUpDate` with try/catch. | Handler present. | `src/pages/TreatmentTracker.jsx:126-141` |
| Treatment CSV export | Creates blob and download link; object URL not revoked. | **PARTIALLY WORKING** — resource leak. | `TreatmentTracker.jsx:153-168` |
| Treatment counts/filters | `phaseCounts.all = during + after`; `countIn('all')` includes `done`; CSV labels `currentPhase !== 'after'` as during treatment. | **PARTIALLY WORKING** — counts/CSV can disagree with rows. | `TreatmentTracker.jsx:110-123,153-162,169-172,242-266` |
| New protocol button | Navigates to `/customers`. | Navigation only. | `TreatmentTracker.jsx:214-218` |

### A.6 Utility modules

| Module | Verified behavior | Status / concern | Evidence |
|---|---|---|---|
| `appointmentOps.js` | Slot claim/release transactions on `slotLocks`; `occupiedKeys()` excludes `GONE_STATUSES`; waitlist ranking; `reminderDue()`/`noShowRisk()` anchor date to `T12:00:00`; duplicate local `APT_STATUSES`. | **PARTIALLY WORKING** — date-level approximations; status duplication. | `src/utils/appointmentOps.js:6-16,62-85,102-140,161-168` |
| `appointmentContract.js` | `normalizeTime()` validates hour/minute/AM-PM; `isValidAppointment()` only regex-checks shape and accepts `25:99`. | **PARTIALLY WORKING** — validation weaker than normalizer. | `src/utils/appointmentContract.js:24-35,37-64` |
| `scheduleSlots.js` | Generates one slot per integer hour; coerces values with `Number(...)` without whole-hour/range validation. | **PARTIALLY WORKING** — malformed/non-hourly schedules mis-handled. | `src/utils/scheduleSlots.js:16-24,61-69,86-108` |
| `timeParse.js` | Header says parser behaviors intentionally differ; `parseTimeOffset()` clamps >23; `hourFromTime()` rejects >23; `parseTime()` returns `[0,0]` on failure. | **PARTIALLY WORKING** — same malformed input can mean different things. | `src/utils/timeParse.js:1-3,20-29,37-64` |
| `statuses.js` | `BOOKABLE_STATUSES = ['pending','confirmed','rescheduled']`; `GONE_STATUSES = ['cancelled','noshow']`. | Intended single source of truth, but not used everywhere. | `src/utils/statuses.js:3-5` |
| `clinicInsights.js` | `dailyTasks()` accepts both `now` and `nowArg`; `occupiesSlot()` counts every non-cancelled appointment, including `noshow`. | **PARTIALLY WORKING** — conflicts with `GONE_STATUSES`/`occupiedKeys()`. | `src/utils/clinicInsights.js:128-137,154-252,256-258` |
| `consoleActions.js` | `addAppointment` locks slots with empty specialist ID and writes appointment/token without future-date validation; cancel writes cancellation/vacancy. | **PARTIALLY WORKING**. | `src/utils/consoleActions.js:35-80` |
| `useWhatsApp.js` | Explicit TODO; `sendTemplate`, `scheduleMessage`, `cancelScheduled` only log/toast and return success; `configured` unused by mocks. | **NOT CONNECTED** active mock. | `src/hooks/useWhatsApp.js:4-7,9-10,12-27,31` |
| `sendClinicWaReminder.js` | Calls callables; utility notice validates E.164; `wa.me` fallback on errors. | Handler present; fallback behavior flagged in P2-02. | `src/utils/sendClinicWaReminder.js:6-51` |

### A.7 Placeholder / mock / dead-code index

| Location | Finding |
|---|---|
| `src/hooks/useWhatsApp.js:4-7,13,19,25` | Only real TODO/mock marker in the booking/customer audit; mock WhatsApp send/schedule/cancel. |
| `src/components/customers/AddServiceModal.jsx:9,75` | Dead code; no imports found in `src`. |
| `src/pages/Appointments.jsx:518-520`; `PublicBooking.jsx:435-437`; `Services.jsx:261-317`; `TreatmentTracker.jsx:265`; `BeautyBookingWizard.jsx:457,467` | `placeholder=` values are normal UI input hints, not implementation TODOs. |
| `src/pages/appointment/AppointmentViews.jsx:694` | `placeholder="24, 3"` is a UI hint. |

## Appendix B — Business/settings/marketing interactive-element inventory

All rows below are **VERIFIED — STATIC** from source inspection. No runtime behavior is claimed for these pages.

### B.1 Cross-cutting role/plan behavior

| Topic | Behavior | Evidence |
|---|---|---|
| Support bypasses capability checks | `hasCap()` returns `true` when `userRole === 'support'`, otherwise delegates to plan logic. | `src/context/ClinicContext.jsx:61-64` |
| Support treated as admin | `isAdmin` is true for both `admin` and `support`. | `src/context/ClinicContext.jsx:76` |
| Support identity synthesis | Valid session maps to `role: 'support'` only when signed-in UID matches session admin UID, session is not ended/expired, and `clinicId` exists. | `src/context/AuthContext.jsx:81-99` |
| Suspended-clinic bypass | Suspended clinics are blocked unless role is `support`. | `src/App.jsx:63` |
| Plan-gated routes | `ops`: `src/App.jsx:94-96,99`; `assistant`: `:104`; `winback`: `:105`; `marketing`: `:106,116`; `treatments`: `:111`. | `src/App.jsx` |
| Ungated protected routes | `/products`, `/orders`, `/branches`, `/staff`, `/customers`, `/services`, `/website`, `/settings`, `/support`, `/reports`, `/dashboard`, `/appointments` have no `PlanGate`. | `src/App.jsx:91-118` |
| PlanGate | Renders children when no cap or `hasCap(cap)` is true; otherwise `UpgradePanel`. | `src/components/plan/PlanGate.jsx:22-25` |
| Starter / Pro / Business caps | Starter lacks `ops`, `winback`, `treatments`, `marketing`, `websitePro`, `assistant`, `whatsapp`, `branchCompare`; Pro adds most; Business adds `branchCompare`. | `src/config/plans.js:1-34,53-68` |

**Concern:** an active support session inherits both `isAdmin = true` and `hasCap = true`, so support can use gated routes and admin-only mutation paths. This is likely intentional for impersonation, but it means client checks are not equivalent to “clinic owner only” during support sessions.

### B.2 Dashboard

| Element / flow | Handler / DB path | Status / concern | Evidence |
|---|---|---|---|
| RTDB subscriptions | `appointments`, `customers`, `services`, `scheduleSettings`, `branches`, `waitlist`, `winbackMessages`, `blog`, `orders`, `products`, `appointmentSettings` | Read-only; subscription failure only clears loading, no error UI. | `src/pages/Dashboard.jsx:65-96` |
| Worker category filter | Client-side filter by `apt.category` when `userRole === 'worker'` | **PARTIALLY WORKING** — UI filter only, not a DB query restriction. | `Dashboard.jsx:74-76` |
| Intervention alerts | Links to `/ops` and `/winback`, hidden unless `hasCap(...)` | Client-only gating. | `Dashboard.jsx:136-140` |
| Monthly booking target save | `set(clinicPath('appointmentSettings/dashboardBookingTarget'), value)` with positive finite validation and catch | Handler exists; no `isAdmin` check. | `Dashboard.jsx:147-160` |
| Clipboard copy | `navigator.clipboard.writeText` | Silent catch. | `Dashboard.jsx:756-762` |

### B.3 Appointments and appointment views

| Element / flow | Handler / DB path | Status / concern | Evidence |
|---|---|---|---|
| Status update / confirmation | Patches status/history and optionally sends reminder | Handler exists; no visible admin gate. | `src/pages/Appointments.jsx:97-118` |
| Cancel | Patches cancelled status/reason/time, releases slot, pushes vacancy event, sends reminder | **PARTIALLY WORKING** — no `try/catch` around multi-write. | `Appointments.jsx:120-148` |
| Reschedule | Validates date/time, releases old slot, patches appointment, sends reminder | Handler exists. | `Appointments.jsx:150-175` |
| Create appointment | `runConsoleAction({ type: 'addAppointment', ... })` | Handler exists. | `Appointments.jsx:198-220` |
| Mutation buttons | Cancel/status/reschedule controls | No visible `isAdmin` gate. | `Appointments.jsx:456-487,508,527` |
| Waitlist add | Writes `clinicPath('waitlist')` after name/phone validation | `ops` route gate only. | `src/pages/appointment/AppointmentViews.jsx:129-142` |
| Send waitlist offers | Writes up to 5 `waitlistOffers/{token}`, updates waitlist, tries utility notice, falls back to up to 5 `wa.me` links | Multi-write; **PARTIALLY WORKING** statically. | `AppointmentViews.jsx:144-189,184` |
| Gap offers | Creates `waitlistEvents` record then sends offers | `ops` route gate only. | `AppointmentViews.jsx:191-206` |
| Reminders | Enforces cap, calls `deliverAppointmentReminder`, records `remindersSent`, history, audit | `ops` route gate only. | `AppointmentViews.jsx:208-227` |
| Noshow followup | Opens `wa.me`, marks `noshowFollowupSent` | Fallback-only. | `AppointmentViews.jsx:229-237` |
| Policy save | Parses reminder hours, writes `appointmentSettings`, catches failures | Handler exists. | `AppointmentViews.jsx:239-254` |
| Attendance stamps/status | Writes attendance/status nodes | No visible `try/catch`; not plan-gated. | `AppointmentViews.jsx:774-806` |
| Subscription error callback | `const fail = () => {}` | **NOT CONNECTED** error handling. | `AppointmentViews.jsx:97` |

### B.4 Team, Billing, Products, Branches, Staff

| Page | Element / flow | Status / concern | Evidence |
|---|---|---|---|
| `Team.jsx` | Reads `users`, `branches`, `scheduleSettings`; filters out admins client-side; links only, no writes | Read-only. | `src/pages/Team.jsx:17-28`; `src/components/team/TeamNav.jsx:4-37`; `TeamStatStrip.jsx:3-27` |
| `Billing.jsx` | Upgrade request requires `isAdmin`, confirms payment gateway not connected, writes `clinics/{cid}/supportRequests`, `platform/requests/{key}`, `info.pendingPlanRequest` | **PARTIALLY WORKING** — manual process only. | `src/pages/Billing.jsx:36-64,54-57,143-152` |
| `Products.jsx` | `saveProduct()` requires `isAdmin`, validates title/price, catches errors | Admin check present. | `Products.jsx:78-103` |
| `Products.jsx` | Delete/visibility require `isAdmin` with catch | Admin checks present. | `Products.jsx:105-126` |
| `Products.jsx` | Order status and mark-paid write both `clinics/{cid}/orders/{id}` and `platform/productOrders/{id}` sequentially | **PARTIALLY WORKING** — no `isAdmin`; dual write can diverge. | `Products.jsx:128-149` |
| `Branches.jsx` | Create validates name/phone and branch limit unless support; pushes to `clinicPath('branches')` | Handler exists. | `Branches.jsx:33-57,41-50` |
| `Branches.jsx` | Delete uses `window.confirm`, removes branch | **PARTIALLY WORKING** — no `isAdmin`. | `Branches.jsx:59-69` |
| `Staff.jsx` | Add validates name/email/password/branch, enforces user limit unless support, creates Auth user then writes `clinics/{cid}/users/{uid}` and `meta/users/{uid}` | **PARTIALLY WORKING** — no `isAdmin`; orphan Auth user if RTDB fails. | `Staff.jsx:64-110,80-99` |
| `Staff.jsx` | Delete removes RTDB entries only | **PARTIALLY WORKING** — Auth account remains active. | `Staff.jsx:115-123` |
| `Staff.jsx` | Temporary password input is `type="text"` | **PARTIALLY WORKING** — credential visible on screen. | `Staff.jsx:249-250` |

### B.5 FillOps, Marketing, Reports

| Page | Element / flow | Status / concern | Evidence |
|---|---|---|---|
| `FillOps.jsx` | Audit/approval writes `appointmentAudit`, `opsApprovals` | No visible `isAdmin` on mutation helpers. | `src/pages/FillOps.jsx:92-99` |
| `FillOps.jsx` | Waitlist add, offer send, reminders, noshow, policy save | Most helpers lack `try/catch`; success toasts may appear even if writes reject. | `FillOps.jsx:101-180` |
| `FillOps.jsx` | JSON export via blob/object URL | **PARTIALLY WORKING** — object URL not revoked. | `FillOps.jsx:182-193` |
| `Marketing.jsx` | Create group offer validates title/clamps goal, writes `clinicPath('groupOffers')` | `marketing` route gate; no `isAdmin`. | `src/pages/Marketing.jsx:61-84` |
| `Marketing.jsx` | Copy link uses clipboard with `toast.info(url)` fallback | Handler exists. | `Marketing.jsx:86-94` |
| `Marketing.jsx` | Smart targeting and A/B templates save to `marketingSettings` | Handler exists. | `Marketing.jsx:96-121` |
| `Marketing.jsx` | Inline delete offer | **PARTIALLY WORKING** — no confirm, toast, or catch. | `Marketing.jsx:156` |
| `AbTesting.jsx` | Fixed sample `{ a: 186, b: 124 }`; UI labels as preview sample | **NOT CONNECTED** to real send metrics. | `src/components/marketing/AbTesting.jsx:6-14` |
| `BloggerTracking.jsx` | Fixed `MOCK_BLOGGERS`; additions local-only with “for preview” toast | **NOT CONNECTED**. | `BloggerTracking.jsx:5-11,24-37` |
| `GroupOffersSection.jsx` | Form/delete/copy callbacks only; DB work passed from Marketing | Presentational. | `GroupOffersSection.jsx:22-75` |
| `SmartTargeting.jsx` | Toggle callback only | Presentational. | `SmartTargeting.jsx:10-19` |
| `OverviewCards.jsx` | Static cards link to `/winback`, `/website?tab=blog`, `/products?tab=orders` | Navigation only. | `OverviewCards.jsx:5-30,32-53` |
| `Reports.jsx` | Reads many nodes; `ready` set only in `customers` callback | **SUSPECTED NOT WORKING** — if customers subscription never fires/errors, page stays loading. | `src/pages/Reports.jsx:43-64,45-49,91-93` |
| `Reports.jsx` | PDF/print via `openReportPdf()` | Handler exists; no plan gate on `/reports`. | `Reports.jsx:75-89` |

### B.6 Website, Support, Winback, Assistant

| Page | Element / flow | Status / concern | Evidence |
|---|---|---|---|
| `Website.jsx` | Profile/policy/visibility save requires `isAdmin`, catches errors | Admin check present. | `src/pages/Website.jsx:118-134` |
| `Website.jsx` | Blog save/delete require `isAdmin`, validation/confirm/catch | Admin checks present. | `Website.jsx:146-179` |
| `Website.jsx` | Copy URL calls clipboard without catch and always toasts success | **PARTIALLY WORKING**. | `Website.jsx:181-185` |
| `Website.jsx` | `?tab=products` redirects to `/products`; iframe preview at `:389` | Redirect/preview only. | `Website.jsx:187,389` |
| `SupportAccess.jsx` | Stores token in sessionStorage, validates UID/status/expiry, writes session/audit/adminAudit, ignores audit errors, redirects unauthenticated to login with `next` | **PARTIALLY WORKING** — audit failures ignored. | `src/pages/SupportAccess.jsx:13-17,19-28,30-50,54-55` |
| `SupportRequests.jsx` | Submit silently returns if not admin/no clinic/empty description; otherwise `submitSupportRequest()` with catch/toasts | **PARTIALLY WORKING** — no message/disabled state on invalid submit. | `src/pages/SupportRequests.jsx:35-63,104-139` |
| `Winback.jsx` | Auto-stop effect writes converted/offer `usedBy` on data change | No idempotency guard beyond existence checks. | `src/pages/Winback.jsx:145-173,162,168` |
| `Winback.jsx` | WhatsApp contact opens up to 5 `wa.me` links, toasts remainder | Handler exists. | `Winback.jsx:178-192` |
| `Winback.jsx` | Settings save, offer save, campaign create, launch, send, status/reminder/handoff/opt-out writes | Mostly no `try/catch`; no role gate. | `Winback.jsx:200-356` |
| `Winback.jsx` | Campaign created with `name`, but `sendMessage()` reads `campaign?.title` | **SUSPECTED NOT WORKING** — template variable 3 falls back. | `Winback.jsx:226,301` |
| `Winback.jsx` | Failed template send still marks message `status:'sent'` after `wa.me` fallback | **SUSPECTED DATA INTEGRITY BUG**. | `Winback.jsx:305-308` |
| `Winback.jsx` | `adminApproved` is a self-declared form field | **SUSPECTED SECURITY/PROCESS BUG**. | `Winback.jsx:208,217` |
| `Assistant.jsx` | Reads `winbackInbox`, `appointmentSettings`, `winbackSettings`; only links to reminders/winback; no writes | Presentational. | `src/pages/Assistant.jsx:15-25,71,76` |

### B.7 Settings and WhatsApp panels

| Panel | Element / flow | Status / concern | Evidence |
|---|---|---|---|
| `Settings.jsx` | Profile and social saves update `clinicPath('info')` with validation/catch | Handler exists; no `isAdmin` check in handlers. | `src/pages/Settings.jsx:107-137` |
| `Settings.jsx` | Profile / WhatsApp / Integrations tabs; `?tab=privacy` redirects to website policies; assistant key stored locally | Dead client key path. | `Settings.jsx:139,170-179,219-221` |
| `WhatsAppConnectPanel.jsx` | Injects Meta SDK, subscribes to `messaging/onboarding`, `connect()` requires `isAdmin`, calls `prepareWhatsAppConnect`/`completeWhatsAppOnboarding`/`submitWhatsAppOtp` | Admin check only on connect; OTP submit lacks direct `isAdmin`. | `src/components/settings/WhatsAppConnectPanel.jsx:14-30,58-67,88-93,154-173` |
| `WhatsAppConnectPanel.jsx` | Origin check uses `event.origin.endsWith('facebook.com')` | **SUSPECTED SECURITY BUG** — permissive suffix check. | `WhatsAppConnectPanel.jsx:115-116` |
| `WhatsAppProviderPanel.jsx` | `save()`/`activate()` write `clinicPath('messaging')`; Twilio token sent to callable | No visible `isAdmin`; Twilio secret handling positive. | `WhatsAppProviderPanel.jsx:42-86,48-75` |
| `WhatsAppProviderPanel.jsx` | UI fields for `meta.accessToken` and `meta.appSecret`; `mergeMessaging()` spreads `raw.meta` without scrubbing | **VERIFIED SECRET RISK**. | `WhatsAppProviderPanel.jsx:151-154`; `src/utils/messaging.js:24-31` |
| `WhatsAppRemindersPanel.jsx` | `saveLocal()` writes `waReminderTemplates/{eventId}`; submit/sync callables; variable validation; checkbox/blur auto-save | **VERIFIED SECURITY RISK** — direct client write to approval state; no visible role gate. | `WhatsAppRemindersPanel.jsx:60-66,68-95,69,138-169` |
| `ScheduleSettingsModal.jsx` | Staff schedule save and clinic holiday save write `scheduleSettings` with catch/toasts | No visible `isAdmin`; no `start < end` validation. | `src/components/settings/ScheduleSettingsModal.jsx:158-189,333-339` |

### B.8 Editor, engine, sections, themes

| Area | Element / flow | Status / concern | Evidence |
|---|---|---|---|
| `ThemeEditor.jsx` | Draft preview writes sessionStorage and posts with `window.location.origin`; save updates `clinicPath('info')` then `meta/clinics/{cid}` | **PARTIALLY WORKING** — save has no explicit `isAdmin` or `hasCap('websitePro')` check. | `src/editor/ThemeEditor.jsx:46-64,70-87` |
| `ThemeEditor.jsx` | Add/reorder/toggle/remove sections; preview `/book/{cid}?draft=1` | Handlers exist. | `ThemeEditor.jsx:89-100,156-178` |
| `StoreIdentityPanel.jsx` | Clipboard without catch; extra themes/SEO gated by `websitePro`; presets apply colors only | Presentational/gated UI. | `StoreIdentityPanel.jsx:49,57-66,76-86,135-151` |
| `SectionSettingsPanel.jsx`, `SortableList.jsx`, `sectionCatalog.js`, `storeIdentity.js` | Callback-only field/section editors and catalogs | No direct DB writes. | `SectionSettingsPanel.jsx:79-163`; `SortableList.jsx:21-90`; `sectionCatalog.js:20-111`; `storeIdentity.js:1-68` |
| `SectionRenderer.jsx` | Skips invisible/unregistered sections | Render logic. | `src/engine/SectionRenderer.jsx:41-57` |
| `ThemeContext.jsx` | Remaps legacy theme values | Render logic. | `src/engine/ThemeContext.jsx:16-46` |
| `SiteChrome.jsx` | Hard-coded nav anchors `#contact`, `#blog`, `#book`, `#services`, `#products`, `#hero`, `#doctors` | **SUSPECTED BROKEN** — editor can hide/remove sections, leaving anchors with no target. | `SiteChrome.jsx:43-50,293-297,315-319` |
| `SectionFAQ.jsx` | Accordion works in both render branches | Presentational. | `SectionFAQ.jsx:24,59` |
| `SectionContact.jsx` | Only allows map embeds beginning with `https://`; returns null without contact/map | Input constraint. | `SectionContact.jsx:15-17` |
| `SectionTestimonials.jsx` | Falls back to static `GUEST_NOTES` | Demo data. | `SectionTestimonials.jsx:7-10` |
| `SectionBlog.jsx` | Sorts by `createdAt`; static empty state; CTA to `/book/${clinicId}` | Presentational. | `SectionBlog.jsx:13,59-60,80-88` |
| `SectionBranches/SectionDoctors/SectionHero/SectionServices/SectionProducts/SectionWhatsAppCTA` | Booking/cart/contact/wa.me callbacks and URLs | Handlers/render only; not runtime-verified. | respective files at cited lines in source report |
| `themeUtils.js`, `previewData.js`, themes | Static copy, testimonials, `_demo:true` preview clinics | Demo data, intentionally preview. | `themeUtils.js:44-81`; `previewData.js:27-96`; `MinimalTheme.jsx`, `ElegantTheme.jsx`, `BeautyTheme.jsx` demo sections |
| `ThemeBlog.jsx` | Sorts by `createdAt`; static empty state; no article click handler | **NOT CONNECTED** article links. | `ThemeBlog.jsx:5,20-21` |
| `ThemeToggle.jsx` | Reads/applies dashboard theme locally and toggles dark mode | Handler exists. | `src/components/dashboard/ThemeToggle.jsx:6-14` |

### B.9 Placeholder, mock, redirect-only pages

| Location | Finding |
|---|---|
| `src/pages/Orders.jsx:4` | Redirect-only wrapper to `/products?tab=orders`. |
| `src/pages/Blog.jsx:4` | Redirect-only wrapper to `/website?tab=blog`. |
| `src/components/marketing/AbTesting.jsx:6-14` | Fixed sample metrics, labeled preview. |
| `src/components/marketing/BloggerTracking.jsx:5-11,24-37` | Mock rows and local-only additions. |
| `src/components/themes/previewData.js:27-96` | `_demo: true` preview clinics. |
| `src/components/themes/themeUtils.js:44-81` | Static skin/journey/testimonial/hero copy. |
| `src/pages/LandingPage.jsx:430-437` | Static FAQ rendering; `expand_more` icon at `:434` has no accordion handler. |
| `src/hooks/useWhatsApp.js:4-6,12-26` | Explicit TODO and mock WhatsApp send/schedule/cancel functions. |

---

## P0 remediation status (post-audit)

All five P0 items in the Phase 10 action plan have been addressed in the working tree. No live Firebase project was accessed and no destructive test was run.

| ID | What changed |
|---|---|
| P0-01 | `meta/users/{uid}` and `meta/superAdmins/{uid}` are no longer client-writable. Clinic identity and roles are created/removed only by the Admin SDK callables `registerClinic`, `createStaffUser`, and `deleteStaffUser`; the client-side `createStaffAuthUser` helper was deleted. |
| P0-02 | The empty-node superadmin bootstrap clause was removed. Writes to `meta/superAdmins/{uid}` require an existing superadmin or the Admin SDK. An operator can seed the first superadmin out of band with `npm run seed:superadmin -- <firebase-auth-uid>` using service-account credentials. |
| P0-03 | Appointments, `manageTokens`, and `waitlistOffers` are no longer anonymously readable. Public flows now call `getPublicBookingAvailability`, `createPublicAppointment`, `resolveManageToken`, `manageAppointmentAction`, `getWaitlistOffer`, and `acceptWaitlistOffer`; appointment management and offer pages verify the token on the server and show invalid/expired states. |
| P0-04 | `waReminderTemplates` has an explicit `.write: false` rule overriding the catch-all. Drafts go through `saveWaReminderTemplateDraft`; approval/sync callables now require an admin/support role and `syncWaReminderTemplate` validates `eventId`. |
| P0-05 | `slotLocks`, `manageTokens`, and `waitlistOffers` writes require an authenticated, same-clinic user (or superadmin); unauthenticated write branches were removed. Slot claims, releases, and token creation for public flows happen inside the callables. |

**Local verification performed:** `node --check` on all changed/new Functions files; `npm test -- --reporter=dot` (8 files, 74 tests passed); `npm run build` (passed, existing large-bundle warning); `npm run lint` (exit 0, warnings only). `database.rules.json` parses as valid JSON.

**Not verified / follow-up required:** no Firebase emulator or live credentials were used, so rule simulation and callable integration remain **CANNOT VERIFY**. The first superadmin must be seeded by an operator before the platform-admin UI can be used. Support impersonation can no longer read protected clinic nodes because it depended on the removed client self-assignment of `meta/users`; a server-issued support grant is needed (tracked as P1-05). Anonymous public callables validate input and slot ownership but do not yet have IP/App Check rate limiting; add it before wide public launch. P1/P2/P3 items from the action plan were intentionally left unchanged.

---

## P1 remediation status (security-first batch, post-audit)

This batch focused on the security-critical P1 items and the cheap hardening wins around them. No live Firebase project was accessed.

| ID | What changed | Status |
|---|---|---|
| P1-01 | `src/App.jsx` now wraps every admin-only URL in `AdminOnly`, matching the `admin` flags in `Sidebar.jsx` (customers, products, website, assistant, winback, marketing, reports, team, billing, support, treatments, staff, blog, branches, settings, schedule). Workers are redirected to `/dashboard` even on direct URLs. | Done (static) |
| P1-02 | `clinics/{id}/info` plan/trial fields are client-read-only via rule overrides. Plan assignment now goes through the superadmin-only `setClinicPlan` callable. `hasCap`, `withinUserLimit`, and `withinBranchLimit` disable all caps/limits after trial expiry, and `createStaffUser` blocks new users on an expired trial. | Done (static) |
| P1-03 | Meta credentials are accepted only by the `saveMetaConnection` callable and stored encrypted under `clinics/{id}/secrets/meta`. `messaging.meta.accessToken` and `messaging.meta.appSecret` are unreadable/unwritable by clients; `verifyToken` is callable-written and client-unwritable but remains readable to clinic members for webhook setup. The UI no longer persists secrets in RTDB. Existing plaintext values must be rotated by an operator. | Done (static) |
| P1-04 | The stale `VITE_GEMINI_API_KEY` reference and the `geminiKey.js` localStorage path were removed from both `Settings.jsx` and `ConsoleChat.jsx`; root `.env` is now ignored. | Done (static) |
| P1-05 | Support sessions are now server-managed through `createSupportSession`, `startSupportSession`, and `endSupportSession`; session reads are limited to superadmins/session owner and client writes are denied. `AuthContext`/`SupportAccess` call the callables instead of writing RTDB/audit logs. | Done (static) |
| P1-06 | `platform/requests` creation requires the caller's `clinicId` plus `requesterUid`; updates require the same requester and immutable `clinicId`. `platform/productOrders` now also requires immutable `clinicId` for authenticated clinic members. Audit/admin updates remain superadmin-only. | Done (static) |
| P1-07 | `groupOffers.accepts` is no longer client-writable. The anonymous `acceptGroupOffer` callable validates name/phone/offer state, deduplicates by phone, and applies a 10-minute per-offer/phone rate limit in the server-only `platform/rateLimits` node. | Done (static) |
| P1-11 | Admin/support role checks were added in RTDB rules for `info`, `products`, `blog`, `branches`, `users`, `groupOffers`, `marketingSettings`, `opsApprovals`, `winback*`, `supportRequests`, and `messaging`. Worker operations on appointments, customers, services, and schedules were left unchanged. Route guards cover the same admin pages. | Done (static) |
| P1-12 | Draft-preview `postMessage` now requires `event.origin === window.location.origin`, `event.source === window.parent`, and posts back with an explicit target origin. | Done (static) |
| P1-13 | Login `next` redirects are restricted to same-origin internal paths (rejects `//`, `/\\`, and backslashes). | Done (static) |

**Local verification performed after this batch:** `node --check` on all changed/new Functions files; JSON parse of `database.rules.json`; `npm test -- --reporter=dot` (9 files, 81 tests passed, including new P1 rule/plan-expiry assertions); `npm run build` (passed, existing large-bundle warning); `npm run lint` (exit 0, warnings only); `git diff --check` clean apart from pre-existing CRLF notices.

**Still open / follow-up required:** P1-08, P1-09, P1-10, and P1-14 (non-security or overlapping follow-ups) were not changed in this batch. No emulator or live credentials were used, so RTDB rule simulation, callable authorization, and encrypted-secret round trips remain **CANNOT VERIFY**. Operators must seed the first superadmin, deploy the new callables, deploy `database.rules.json`, and rotate any Meta/Twilio credentials that were previously written in plaintext. Anonymous public callables still lack App Check/IP-level rate limiting beyond the new group-offer throttle.

---

## P2 remediation status (security/compliance-first batch, post-audit)

This batch covered opt-out compliance, tamper-resistant audit trails, trusted offer approval, suspension gating on public routes, and several low-risk UX/data-integrity fixes. No live Firebase project or production data was accessed.

| ID | What changed | Status |
|---|---|---|
| P2-01 | `sendClinicUtilityNotice` now checks `winbackOptOuts` and customer `doNotContact`/`winbackOptOut` before sending, returning `{ ok: false, skipped: 'opt_out' }`. Both utility-notice call sites stop instead of opening wa.me on opt-out. | Done (static) |
| P2-02 | wa.me is now limited to explicit provider-unavailable states via `src/utils/waFallback.js`; `template_not_approved`, `opt_out`, `duplicate`, validation, auth, and network errors are surfaced/blocked instead of silently switching channel. Provider send failures now return `skipped: 'provider_unavailable'`. | Done (static) |
| P2-03 | Gemini history is capped per message and empty entries are dropped; responses use the shared text extractor; callers now receive `code`, `error`, and `detail` so rate/config/API failures remain distinguishable. | Done (static) |
| P2-04 | Topbar search navigates to `/customers?q=...`; `Customers.jsx` initializes and syncs its search field from the query parameter. | Done (static) |
| P2-05 | Billing now uses context `hasCap(cap)` instead of the pure three-argument helper, so plan overrides and support/trial-expiry behavior are respected. | Done (static) |
| P2-06 | Notification bell hides winback inbox/failure links unless `hasCap('winback')` and product-order links unless `hasCap('marketing')`. | Done (static) |
| P2-07 | `PublicClinicGate` centralizes `isActive` (and publication where appropriate) for `/book/:id`, service, branch, manage, offer, and group URLs; previews/drafts still bypass the gate. | Done (static) |
| P2-08 | `platform/auditLog` and `platform/activity` are now entirely client-unwritable. Support UI changes go through the superadmin/session-bound `recordSupportAudit` callable, which writes both platform and clinic audit trails. | Done (static) |
| P2-13 | Winback messages are marked `sent` only after confirmed template delivery. Manual wa.me opens are limited to provider-unavailable states and use `awaiting_manual`; opt-outs stop the message; blocked templates no longer report false success. | Done (static) |
| P2-14 | The `adminApproved` checkbox was removed. Offers are created unapproved; the new server-only `approveWinbackOffer` callable sets approval metadata and audits it. RTDB validation prevents clients from creating or changing approval fields. | Done (static) |
| P2-15 | Reports wait for all 11 required listeners (success or failure) before clearing the loading state instead of relying on one listener. | Done (static) |
| P2-18 | Corrupt or non-array `cart_${clinicId}` JSON is discarded and the public storefront renders normally. | Done (static) |

**P1 rule hardening corrected in this batch:** Realtime Database `.write` grants cascade and cannot be revoked by child rules, so the earlier child-level `false` rules were not sufficient. Ancestor `.validate` rules now keep `clinics/$cid/info` plan/trial fields, `messaging` secrets/verify token, and `groupOffers.accepts` controlled from clients; server callables/Admin SDK remain the only writers. For `messaging`, legacy plaintext secret keys may be dropped but not changed, and the server-written verify token must be preserved on client saves; `saveMetaConnection` now returns that token so the UI can keep it.

**Partial:** P2-09 has new static rule/policy tests but no emulator-backed rules or callable integration suite. P2-10 adds a meta description, a `<main>` landmark on public booking, and accessible names for icon-only cart buttons; full Lighthouse contrast/keyboard verification remains outstanding. Token expiry and missing-publish-flag handling from P2-19 were not changed beyond the new suspension gate.

**Still open / follow-up required:** P2-11 (atomic multi-node writes), P2-12 (Auth orphan cleanup), P2-16 (standardized error feedback), P2-17 (phone/cart total linkage), P2-19 (token expiry/revocation and explicit unpublished states), P2-20 (slot rollback), P2-21 (double-submit/required-field validation), P2-22 (mock instruction phase advancement and stable template IDs), P2-23 (status/duration/count consistency), and P2-24 (contract/schedule parsing) were not changed in this batch.

**Local verification performed after this batch:** JSON parse of `database.rules.json`; `node --check` on changed Functions files (`index.js`, `supportSessions.js`, `winbackOffers.js`, `whatsappOnboarding.js`, `geminiChat.js`, `metaConnection.js`); `npm test -- --reporter=dot` (10 files, 86 tests passed, including new P2 rule/fallback assertions); `npm run build` (passed, existing large-bundle warning); `npm run lint` (exit 0, warnings only); `git diff --check` clean apart from pre-existing CRLF notices.

**Runtime limits:** No Firebase emulator or live credentials were used, so RTDB rule simulation, callable authorization, encrypted secret round trips, and WhatsApp delivery remain **CANNOT VERIFY**. Operators must deploy the updated rules plus the new `recordSupportAudit` and `approveWinbackOffer` callables before relying on the new audit/approval boundary.

---

## P3 remediation status (optional enhancements, post-audit)

This batch covered the remaining low-priority items: bundle splitting, dead code, configuration, discoverability, demo-data labeling, accessible interactions, and a few data-integrity details. No live Firebase project, production data, or Cloudinary account was accessed.

| ID | What changed | Status |
|---|---|---|
| P3-01 | `src/App.jsx` now lazy-loads every page route and `DashboardLayout` behind `Suspense`. The production build emits per-route chunks and the initial `index` JS is now 311.20 kB (gzip 100.23 kB) instead of the reported 1,594.18 kB; the large-chunk warning is gone. | Done (static/build) |
| P3-02 | Removed unused `src/App.css`, `clinicPlan` from `config/plans.js`, the unused `messages` field/import from `LocaleContext.jsx`, and unreferenced `AddServiceModal.jsx`. All remaining `ConsoleChat.jsx` imports are used. `functions/_system_extract.txt` was left untouched because it is pre-existing untracked work, not application code. | Done (static) |
| P3-03 | `index.html` favicon now points to `public/favicon.svg`. | Done (static) |
| P3-04 | `DashboardLayout` takes `dir` from `useLocale()` instead of hard-coding `rtl`. | Done (static) |
| P3-05 | Theme bootstrap and `readDashboardThemeDark()` no longer follow the OS preference; `applyDashboardTheme(isDark, persist)` writes storage only when the user toggles in `ThemeToggle`. | Done (static) |
| P3-06 | Duplicate RTDB listener consolidation deliberately deferred until listener count/render overhead is measured. No shared-subscription refactor was attempted. | Deferred — measure first |
| P3-07 | Sidebar now links directly to `/orders`; `Orders.jsx` renders `Products` with `initialTab="orders"` so the URL stays stable and the nav item remains active. Topbar title for `/orders` is `طلبيات المنتجات`. | Done (static) |
| P3-08 | Topbar shows `دعم` for support sessions instead of `تشغيل`. | Done (static) |
| P3-09 | `src/utils/cloudinary.js` now reads `VITE_CLOUDINARY_CLOUD_NAME` and `VITE_CLOUDINARY_UPLOAD_PRESET` from the environment and throws a clear error when they are missing. `.env.example` documents both public values and recommends signed uploads for untrusted clients. | Done (static) |
| P3-10 | Already resolved earlier in the security batches: `createStaffUser` uses Admin SDK `auth().createUser()` UIDs and `randomId()` uses `randomUUID()`, so the old `Date.now()` collision path is gone. No new P3 change needed. | Already resolved |
| P3-11 | Temporary staff password field is now `type="password"` with an accessible show/hide toggle, reset when the modal closes or creation succeeds. | Done (static) |
| P3-12 | `FillOps.jsx` and `TreatmentTracker.jsx` call `URL.revokeObjectURL()` immediately after triggering their downloads. | Done (static) |
| P3-13 | A/B testing and blogger tracking widgets now carry prominent `عرض تجريبي · بيانات غير حقيقية` badges and label their sample metrics as عينة. | Done (static) |
| P3-14 | Public nav links are derived from visible sections via `clinicSections()` and registered section anchors; a stable `#site-top` target replaces hard-coded logo anchors. LandingPage FAQ items are now real accordion buttons with `aria-expanded`/`aria-controls` and a rotating chevron. | Done (static) |
| P3-15 | `APT_STATUSES` now lives only in `src/utils/statuses.js`; all consumers import it (and `BOOKABLE_STATUSES`) from that catalog instead of `appointmentOps.js`. Dead `AddServiceModal.jsx` removed. | Done (static) |
| P3-16 | `SignatureCanvas` keeps the latest drawing in a ref and restores it after resize instead of reloading `initialValue`; changing phase away from `after` (or with no configured follow-up days) now clears `followUpDate`. | Done (static) |
| P3-17 | Customer note edits, phase changes, and opt-out toggles now have `try/catch` with user-facing error toasts instead of unhandled rejections. | Done (static) |
| P3-18 | `noShowRisk()` and `reminderDue()` now build the appointment start from the stored time string through `parseTimeOffset()` ("10:00 ص", "3:30 م"), falling back to midday only when no time is stored. | Done (static) |

**Local verification performed after this batch:** JSON parse of `database.rules.json`; `npm test -- --reporter=dot` (10 files, 86 tests passed); `npm run build` (passed, per-route chunks emitted, no large-chunk warning); `npm run lint` (exit 0, warnings only); `git diff --check` clean apart from pre-existing CRLF notices. No Cloud Functions source changed in this batch, so no new Functions `node --check` was required.

**Runtime limits / follow-up required:** P3-06 remains deferred pending measurement. Cloudinary uploads need the new `VITE_CLOUDINARY_*` values configured; for untrusted uploads prefer signed URLs from a server. P3-13 widgets are still demo-only by design but are now explicitly labeled. No browser/emulator run was performed, so visual behavior, accordion interaction, signature resize, and reminder timing are verified statically/build-only, not at runtime. Existing P2 follow-ups (emulator-backed rule simulation, callable authorization, encrypted-secret round trips, WhatsApp delivery, token expiry, slot rollback, and operator deployment steps) remain unchanged.
