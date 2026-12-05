# Milk Collection Center

Milkline is a React and Express application for farmer records, milk collection, and payment tracking at 390 RWF per liter. The first screen contains a seven-chapter introduction, registration and sign-in, and a protected collection dashboard.

## Run locally

1. Create a MySQL database using `Backend/Nodejs/schema.sql` (the matching copy is in `Backend/Nodejs/database/schema.sql`). The schema creates the `users`, `farmers`, `milk_collections`, and `farmer_monthly_payments` tables without deleting legacy data.
2. Copy `Backend/Nodejs/.env.example` to `Backend/Nodejs/.env` and set your MySQL password and a unique, long `JWT_SECRET`.
3. Run `npm install` in the workspace root and in `Backend/Nodejs` if dependencies are not installed.
4. From the workspace root, run `npm run dev` to start Vite and the API together.
   Alternatively, run `cd Backend && npm run dev` to start only the API, or `cd Backend/Nodejs && npm run dev` for the backend package directly.
5. Open the Vite URL shown in the terminal. The API defaults to `http://localhost:7000`; set `VITE_API_URL` in a root `.env` if it differs.

## Roles and payments

Public registration always creates a farmer account. Create Angela's account with the name `ZANINKA Angela Jabico`, set `ADMIN_EMAIL` in `Backend/Nodejs/.env` to her email, and restart the API. The startup migration makes that email the only admin and demotes every other account to farmer; no public admin signup is available. Keep `ADMIN_EMAIL` and `JWT_SECRET` private.

Each farmer delivery is an append-only collection record. Monthly liters and amounts are aggregated from those records at 390 RWF per liter. Admins can inspect any farmer's delivery history and mark that farmer's monthly payment Paid. Adding another delivery to a previously paid month resets that month's status to Pending.

The API uses HTTP-only session cookies, so configure `FRONTEND_ORIGIN` to the exact frontend origin. Production deployments must use HTTPS so the session cookie is marked secure.

## Welcome presentation

The introduction is an animated, captioned web presentation with optional browser text-to-speech. Browser narration is a preview voice, not a recording or voice clone of ZANINKA Angela Jabico. The attached reference photos and a recorded presenter video/audio track are not local project assets, so they are not embedded. Add approved media files to `public/` before using them in a final recorded presentation.

## Existing data

The previous API exposed the legacy `login` table and did not hash its passwords. The replacement API does not read or expose that table. Existing legacy accounts and farmer rows are not migrated automatically; review and securely migrate any data you need before production use.