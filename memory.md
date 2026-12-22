# Project memory

## Product intent & audience

- "LET'S EAT" — full-stack PWA for restaurant discovery + free seat reservation ("Pay at Restaurant" model, no payment gateway), with Panda rewards wallet, promo coupons, owner billing flow.
- Indian market focus: Indian cities/PIN codes (demo data in Kanpur, Lucknow, Delhi, Mumbai, Bhopal), ₹ currency, phone-based auth, FSSAI owner verification.
- Three roles: Users, Restaurant Owners (/owner portal), Admins (/admin, first registered account becomes admin).

## Brand personality & voice

- Warm, high-trust hospitality tone; playful Panda rewards branding (🐼 mascot for wallet).
- Clear, action-oriented microcopy for bookings, penalties, and billing.

## Visual design & UX direction

- Palette: Deep Forest Green #174B37 (primary/brand), Warm Cream #FFF8EF (backgrounds), Tomato Orange #F26B4F (Book-a-table CTAs, urgency), Golden Yellow #F5BE50 (stars, Panda badges, coupons), Charcoal #242424 (type), White cards/forms.
- Typography: Poppins or Inter.
- Mobile-first, fully responsive; sticky bottom nav (Home, Search, Bookings, Favourites, Profile); rounded cards with subtle shadows; touch-friendly buttons.
- Prominent wallet balance banner on bill screen; live bill breakdown (gross → coupon → Panda discount → net payable); confirmation modals before penalty-incurring actions.

## Decisions, constraints & rationale

- Stack: React + TypeScript + Vite + Tailwind + lucide-react; Supabase (Postgres, Auth, RLS, Storage, Edge Functions).
- All Panda wallet math (penalties, redemptions, +20 booking reward, coupon application, booking status transitions) must be atomic via Supabase RPC functions.
- Cancellation penalty rule: within 2 hours of booking time, −5 Pandas (1–2h) / −10 Pandas (<1h); confirmation modal shows exact deduction first.
- 4 seeded coupons: LETSEAT100 (₹100 off ₹500), FEAST15 (15% up to ₹250, min ₹800), KANPUR50 (₹50 off ₹300), PANDA20 (20% up to ₹300, min ₹1000); admins/owners can add more.
- Panda redemption capped at min(wallet balance, 30% of gross bill); 1 Panda = ₹1.
- Google Places API key is a Supabase Edge Function secret (never client-side); app must degrade gracefully (setup banner in Admin/Owner) while DB features stay functional. Maps browser key is referrer-restricted.
- Booking flow: PENDING_CONFIRMATION → owner CONFIRMED/REJECTED → owner sends bill_request → user applies coupon + Pandas → COMPLETED with shared final receipt.
- Reviews: auth-only, 1–5 stars + photos (Storage), report button for admin moderation.
- Supabase-backed realtime in-app notification center for booking/billing/wallet events.
- Current state: production build passes; preview intentionally shows a "Connect to Supabase" setup screen until user links the DB via Bolt's integration; `.env` has no keys locally (pairing handled by Bolt UI, not code). Google Places live search not yet wired (needs key secret); demo restaurants seeded.

## Open questions & assumptions

- End-to-end acceptance checklist has not been manually verified in the running preview (user hasn't connected Supabase yet).
- Google Maps API key provisioning pending — live Google listing search untested.
- Assumption: first-registered-account-becomes-admin rule is acceptable to the user.