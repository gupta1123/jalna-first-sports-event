# Registration payments

Run `npm start` here and open [the payment dashboard](http://127.0.0.1:3002/). This standalone app needs Node.js 22.9 or later. No package installation or Sports Fest web server is needed.

On a new machine, copy `env.example` to `.env.local` and set the two server-only login values for a My Jalna admin, superadmin or owner. Keep the file private. Run `npm test` for the offline test suite.

## Using the dashboard

Choose a sport or category to update the totals. On a phone, tap **Filters**. Select a payment card to see the corresponding registrations. Expand a **Failed** badge to see the reason from the last payment attempt. Searching by name, team or registration ID narrows the list. Select **Refresh** to reload the report.

Open **All categories** to browse by sport. The counts follow the selected payment status. Use **Show empty categories** to include events with no registrations, or search by sport or category to find them directly. Archived categories stay hidden in the picker. Existing registrations still count toward sport and event totals.

- **Total registrations** includes only paid and free entries. **All statuses** includes every payment state. A team or pair counts once.
- Paid counts registrations marked paid. The amount is live money captured, before recorded refunds. Test captures and refunds appear separately when present.
- Pending excludes failed attempts. Both pending and failed payments contribute to the amount due.
- Free shows the backend's free count. Processing and refunded payments have separate filters.

## Data and access

The server signs in via `POST /api/auth/login` and keeps the bearer token in memory. It retries once after an expired token. It never sets a portal session in the browser. The local server listens only on this computer. Anyone with access to the running dashboard can see registration names and payment status. Keep it private.

The server reads `GET /api/carnival/v1/kpi/registrations?days=1` and `GET /api/carnival/v1/kpi/payments`. The days parameter shortens the unused daily series. Counts cover the whole event. The dashboard matches sports by name and categories by their full event key. It converts KPI paise amounts to rupees for display.

For the name list, the server reads `GET /api/carnival/v1/kpi/payments/entries` in pages of 50. Payment queries use `paymentStatus` and optional `sport`. All statuses omits the status parameter. The server uses the entries total for the selected total view and combines the paid and free KPI counts for categories where the API supplies no combined count. Category and text matching run on the server before the browser receives the filtered rows. The payment link excludes gateway payment IDs.

## Netlify

Use a separate site with `payment-dashboard` as its base directory. The local `netlify.toml` runs the tests and publishes only `public`. The registration endpoint runs as a Netlify Function. Keep `DASHBOARD_LOGIN_EMAIL`, `DASHBOARD_LOGIN_PASSWORD` and `DASHBOARD_ACCESS_HASH` in production-only, Functions-scoped secrets. Do not add them to the repository.

Anyone with the full unlisted dashboard link can view registration and payment details, including athlete and creator names and phone numbers. Only share it with trusted recipients. Use Share or copy the entire address, including the fragment, to forward it. The dashboard keeps the fragment in the address bar for sharing and sends the key in the authorization header. The plain homepage also works in previously authorized browsers for 30 days after their last visit.

To revoke access, generate a new 32-byte random key encoded as base64url without padding. Set `DASHBOARD_ACCESS_HASH` to the lowercase SHA-256 hex digest of that encoded string, redeploy, and distribute the new link privately. Append `#access=` and the encoded key to the production URL ending in `/`. The new hash invalidates the previous link and sessions on the production site.

## Contact details

The separate staff link uses a different random 32-byte base64url key in a `#staff=` fragment. Only the SHA-256 digest of that encoded key belongs in the Netlify production Functions secret `DASHBOARD_STAFF_HASH`. Both links show the same details. The staff link does not create a persistent session. Keep it private. Rotate this secret and redeploy to revoke the staff link independently.

All authorized dashboard requests read `GET /api/carnival/v1/registrants`. The server pages accounts by sport, matches registration IDs, and returns only creator and athlete names and mobile numbers for matching payment rows. Missing numbers stay blank in the data and display as “Not provided”. Viewers can search by name or phone and copy numbers as plain text.
