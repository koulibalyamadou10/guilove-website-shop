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
