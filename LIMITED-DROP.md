# Limited Drop

Admins manage timed, limited-stock deals at **Admin → Limited Drop** (`/pp-console/limited-deals`, or the same path under the configured `ADMIN_PATH`).

- Create, edit, delete, enable, and disable deals.
- Choose an existing game/service and package, set title, subtitle, image, deal price, stock limit, per-customer limit, and start/end times.
- Times in the admin editor are Cambodia time (UTC+7).
- Edit the homepage section titles and description, turn the section on or off, and set the payment reservation time (default 15 minutes).

## Storage

No manual migration or new environment variables are needed. Deals and section settings are saved automatically as `limitedDeals` and `limitedDrop` in the existing `DATA_DIR/db.json`, and are included in database backups.
No deals are created automatically. The homepage section remains hidden until an admin creates and enables a live deal.

## Checkout and inventory

**Grab deal now** opens `/game/<gameId>?deal=<dealId>` and uses the existing KHQR or wallet checkout.
The server determines the price, rejects unavailable deals, and reserves stock atomically when creating the order.
Confirmed payment changes the reservation to sold. Cancelled, failed, and expired reservations release their stock.
Existing reservations and paid orders keep the price and product snapshot recorded on the order, even if the admin later edits or deletes the deal.

Payment gateways may still accept a QR after the reservation ends. If a late payment is detected and stock remains, the order is fulfilled. Otherwise the payment is recorded for manual review/refund and the order is not automatically delivered.
Coupons cannot be combined with Limited Drop deals. Reseller API orders continue to use their regular reseller pricing.
Deal stock counts promotional units; it does not replace the separate gift-code inventory.
Cancelling or refunding an already paid deal order does not automatically restore its promotional stock.

Run the inventory regression tests with:

```bash
node --test tests/limited-deals.test.mjs
```
