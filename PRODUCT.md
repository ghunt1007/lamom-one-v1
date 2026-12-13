# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Vite web app, also wrapped as an Android app with Capacitor. The wrapped shell still counts as web.)

## Users

All three groups are primary users (confirmed by the owner):

- **Showroom and branch staff**: sales, technicians, service, parts, finance, HR, marketing and admin staff. They use it all day, on desktop and on phones on the showroom floor and in the workshop.
- **Owner and management**: they watch numbers, approve work and direct the team (dashboards, TV mode, morning briefing, audit).
- **Customers**: through the customer portal (vehicle and service status, bookings).

Access is role-based, in 8 levels: admin › owner › showroom_admin › management › supervisor › sales/technician › staff.

## Product Purpose

LAMOM ONE is a complete operating system for a Thai automotive dealership. It replaces scattered spreadsheets, paper forms and separate tools with one system, from the first lead to delivery and after-sales service.

## Positioning

**All-in-one in a single place.** CRM, DMS, Service, Finance and Accounting, HR, Marketing, Training, BI and Document Studio share one database and one login, and are built for Thai car dealers specifically. AI runs through every module.

## Operating Context

- Customer stages, as defined by the owner: `lead` (contacted through a page or LINE, no phone number or LINE ID yet) → `pp` (phone number or LINE ID obtained) → `booking` (car reserved) → `delivered`.
- Thai documents are printed on A4: booking forms, booking cancellations, quotations, payslips, commission slips and the delivery inspection form, with amounts written out in Thai words (bahtText).
- The system links to external manufacturer DMS (DEEPAL, Infinite) and to LINE.
- Showroom TV mode shows KPIs on a large screen.

## Capabilities and Constraints

- 328+ pages covering 17 modules (see the master plan in auto-memory).
- Firebase Auth + Firestore, Cloudflare Pages, R2 for files, and Gemini through a Worker proxy.
- Every create/update/delete must go through `src/core/db.js` (audit log + gamification hooks).
- Demo mode has been removed permanently. Testing uses real accounts.

## Brand Commitments

- **The LAMOM name and the LAMI mascot must be kept.**
- **Thai is the primary language** of the UI and all copy, and must be easy to read for staff at every level. Dates use the Buddhist Era (พ.ศ.).
- Owner: ทวีศักดิ์ สุขสมบัติเสถียร.

## Evidence on Hand

Real operating data lives in production Firestore. Do not invent testimonials, customer numbers or awards for marketing.

## Product Principles

1. One system, one source of truth. Never duplicate data across modules.
2. Built for real work on the floor. It must be fast and easy to use on a phone.
3. Thai first. Language, documents, dates and taxes follow Thai practice.
4. Protect the data. **Every delete must be confirmed** (`confirmDialog`), and every change leaves an audit trail.
5. AI helps people work. It does not replace their decisions.

## Accessibility & Inclusion

- Must work well on mobile (touch targets, layout that adapts to the screen).
- Thai text must read easily at every size. Users range from new staff to the owner.
