# Moonlight Café

A Japanese dining and sushi-bar website concept combining a rotating signature-dish menu, an interactive kaiten belt, and a table-floor reservation preview.

## Design direction

The visual system keeps its sand and oat surfaces, rounded controls, and restrained grain texture, with bold black typography and cherry-red accents. Its signature interaction is the featured dish orbit, paired with a separate moving sushi belt.

## The four design prompts

These are the four supplied component briefs used to shape the site. The integrated React components are in `src/components/ui/`.

### 1. Table booking design

Integrate the supplied `pk-table-floor.tsx` React component into the existing shadcn-compatible, Tailwind CSS, TypeScript project. Provide selectable tables, sample availability by time, party-size controls, joined neighboring tables, and an accessible responsive floor plan. Use a local confirmation preview; do not imply that a real reservation has been sent.

### 2. Home-page hero section

Use the supplied `dish-orbit-carousel.tsx` as the home-page hero, matching its light dining-room backdrop, orbiting plated dishes, two-weight title, rating card, ingredient tabs, dish thumbnails, and navigation controls. Keep the reservation link and preserve the separate menu and reservation sections below. The supplied `shadcn-studio-hero-section-41.tsx` slideshow and the separate “Signatures, in season.” menu heading are not part of this hero.

### 3. Menu section

Keep the moving kaiten conveyor as the separate menu showcase, with sample dishes and prices clearly identified as illustrative.

### 4. Main restaurant design

Use the supplied `sushi-conveyor-menu.tsx` as a separate kaiten-sushi showcase. Include a moving plate belt, plate details, a price-tier legend, pause/navigation controls, and an order preview that does not submit a real food order.

## Run locally

```sh
npm install
npm run dev
```

## Reservation and menu previews

The floor plan, booked time slots, menu, prices, carousel dishes, ratings, chef details, and likes are illustrative sample data. The table selector displays a local preview only; it does not check live availability or submit a booking. Adding a dish updates a local order-preview message only; it does not send an order.

Restaurant and sushi photography is bundled locally in `public/images/`. The source photographs are from Unsplash; the plate cutouts are from the supplied sushi component reference.

## Build and lint

```sh
npm run build
npm run lint
```

## Interface and flow

![Signature dish interface](screenshot.jpg)

```mermaid
flowchart LR
  Visitor --> Signatures[Signature dish carousel]
  Visitor --> Search[Search and navigation]
  Search --> Menu[Sample menu and sushi conveyor]
  Menu --> Order[Local order preview]
  Visitor --> Floor[Date, time and table floor]
  Floor --> Preview[Local reservation preview]
```

Order and reservation previews are illustrative and do not send data to a restaurant.

## Integrated reservation service

Apply `db/schema.sql` to PostgreSQL or the Supabase SQL editor. The backend uses a server-only PostgreSQL connection that can access the tables through RLS. Configure `DATABASE_URL` and distinct, high-entropy `OWNER_TOKEN` and `STAFF_TOKEN` values. Use individual identities before giving multiple employees production access. This implementation serves one restaurant per database.

For local development, run `node --env-file-if-exists=.env.local server.mjs` and `npm run dev` in separate terminals. Vite forwards API requests to port 4318. Use `/reservations` and `/staff`. Set server-side environment variables on Vercel to deploy the same API. Keep environment files and database credentials out of Git.

Set `OPENAI_API_KEY` for voice. The app uses a browser WebRTC peer, a server-created Realtime session, and a user-confirmed database write. The owner can add approved restaurant facts from the staff page. The floor layout and offered booking slots are currently defined in source. Confirm these settings with the venue before opening bookings. Availability and staff updates refresh every three seconds. Voice captions are confined to the browser session.

For confirmations, configure Resend and/or an approved WhatsApp Cloud API template with one body parameter. Run `node --env-file-if-exists=.env.local notifications.mjs` on a scheduler such as once per minute. The outbox retries failed sends up to five times. Monitor failed jobs, configure a retention schedule, and review provider delivery status before launch.
