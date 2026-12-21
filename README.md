# theCineMontage

An ad-free, Netflix-style Movie & TV Series review platform powered by **The Founder's Cut** (private 8-platform score generator + personal reviews) and **The Room** (member community reviews) on a signature 0–5 stepped scale.

## Local Setup (PostgreSQL 16)

1. In **pgAdmin 4**, create a database named `thecinemontage` (right-click **Databases → Create → Database**).
2. Update `DATABASE_URL` in `.env` with your local `postgres` password:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/thecinemontage?schema=public"
   ```
3. Push the Prisma schema and seed the 12 starter Movies & TV Series:
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. Start the local dev server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Demo Accounts (Seeded)

- **Founder (Admin Studio `/admin`):** `founder@thecinemontage.com` / `Founder@123`
- **Member (The Room):** `aarav@example.com` / `Member@123`

## Scoring Scale & Verdicts

Valid stepped scale points (21 values):
`0, 0.3, 0.5, 0.7, 1, 1.3, 1.5, 1.7, 2, 2.3, 2.5, 2.7, 3, 3.3, 3.5, 3.7, 4, 4.3, 4.5, 4.7, 5`

- **Movies:**
  - `0 – 1.7`: Hard Pass — Protect Your Two Hours
  - `2 – 2.7`: Skip the Ticket — Save It for Couch Night
  - `3 – 3.3`: Theater or Couch — Works Great Either Way
  - `3.5 – 3.7`: Grab Your Popcorn — Built for the Big Screen
  - `4 – 5`: Go All Out — IMAX, Dolby, 3D or 4DX Only
- **TV Series:**
  - `0 – 1.7`: Leave It on the Shelf — Total Skip
  - `2 – 2.7`: Watch Only If You're Out of Shows
  - `3 – 3.3`: Easy Weekend Watch — TV or Tablet Ready
  - `3.5 – 3.7`: Clear Your Schedule — Big-Screen Binge Worthy
  - `4 – 5`: Drop Everything — Binge in 4K on Your Biggest TV
