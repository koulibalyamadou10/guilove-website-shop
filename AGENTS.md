<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## GuiLove Gifts architecture
- All shop tables use the `gift_` prefix and are standalone; never share logic with the GuiLove dating app (no matches, premium, events). Why: the spec requires a fully independent shop.
- Stock reservation and order creation run only in the `gift_create_order` SQL function with row locks (`FOR UPDATE`). Why: prevents overselling under concurrent buyers.
- Payment settlement runs only via `gift_settle_payment` (service role), called from server functions after re-reading amount/currency. Why: the client must never confirm a payment.
- Recipient address/logistics live in `gift_delivery_private_info` (admin-only RLS). Why: the sender must never see them.
- Checkout reservation duration comes only from `gift_settings.checkout_reservation_minutes`. Why: one official value, admin-editable.
- Expiry never releases stock while a payment is `pending`/`verifying`; settlement is idempotent on final statuses. Why: no blind or double release.
- Demo catalogue rows carry `gift_products.is_demo = true`. Why: removable in one step before launch.
- GuiLove → shop identity: user lands on `/sso?code=`; `exchangeSsoCode` server fn POSTs `{code}` HMAC-signed (`ts.rawBody`, hex) to GuiLove's exchange endpoint, then links by `gift_guilove_identities.guilove_user_id` → verified e-mail on both sides → new account; otherwise a short e-mail OTP step (`gift_sso_pending` + `completeSsoLink`). Never grants roles. Why: identity gateway only, no shared database or business data.
- Delivery slots and their start times come only from `gift_settings.delivery_slots` (used by `gift_slot_start`). Why: admin-editable, single source for the 48h rule.
- Non-success payment outcomes (failed/cancelled/timeout) go only through `gift_fail_payment` (service role, idempotent). Why: single stock-release path.
- Every order status change creates history + official message + My Gifts notification only via the `gift_orders_status_change` trigger (refusal also opens the refund). Why: one automatic path, no forgotten notification.
- Admin access = `admin` role (full control, granted manually server-side to a specific confirmed account id, never from signup or email) or rows in `gift_admin_permissions` (per-scope); checked by `gift_can(perm)` in RLS and every `gift_admin_*` RPC. Why: separated permissions, server-enforced.
- Admin writes to orders, deliveries, refunds, messages, stock and settings go only through `gift_admin_*` SECURITY DEFINER RPCs that write `gift_admin_audit_logs` (old/new/motif); direct stock edits are blocked by `gift_products_guard`. Why: audit trail and mandatory reasons.
- Delivery fees, lead time, refund delay, zones, WhatsApp and auto texts live in `gift_settings` and are read by SQL and UI. Why: admin-editable without a developer.
- Product photos live in private bucket `product-images` (long signed URLs in `gift_products.images`, parallel 480px WebP in `thumbnails` used by lists); refund proofs in private `refund-proofs` (path stored, signed on view). Why: public buckets are disabled on this project.
- Personal 5-digit code: scrypt hash in `gift_user_pins` (service-role only); verified only in `loginWithPin` server fn with per-account lock (5 fails, growing delay) + per-IP hourly throttle, attempts in `gift_pin_attempts`; success issues a magic-link token hash. Changing it requires the current password via `gift_check_password` (no new session). Why: low-entropy secret must never be checkable client-side.
- 48 h inactivity sign-out and "no code yet → /creer-code" redirect live in `AccountGuard` (mounted once in root). Why: one place for session lifetime rules.
- Email verification uses built-in auth one-time codes (signup/recovery/email_change) rendered by the managed auth email webhook; PIN login and PIN creation refuse accounts without confirmed email. Why: never trust an unverified email for identity.
- Staff invitations go only through the `inviteStaff` server fn (Admin 1 check, `inviteUserByEmail` → `/invitation` to set password, then `gift_admin_set_staff`); existing accounts get permissions without e-mail. Why: invite needs service role and must never grant the admin role.
- GuiLove Music uses only `music_*` tables; payment settlement (`music_settle_payment`) and generation claims (`music_claim_generation`, budget + emergency switch under a settings row lock) are service-role only, and a fal.ai request id is recorded before any polling — never re-submitted automatically. Why: no browser-proven payment, no double billing, isolated from Gifts.
- GuiLove Music guest checkout: orders may have no user_id; access = owner session OR a 256-bit token whose SHA-256 hash (+90-day expiry, revocable) is stored in `music_orders`, checked only server-side in `music-access.server.ts`; delivery e-mail goes only through `sendMusicReadyEmailOnce` (only when a real audio file exists, atomic claim, retry on failure); guest orders are linked to an account only when its e-mail is confirmed. Why: no forced sign-up without exposing other customers' songs.
