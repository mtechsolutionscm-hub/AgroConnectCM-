# Marketing emails (Hostinger) + platform-wide push notifications

## What you get

1. **Email campaigns from the admin dashboard**, sent from your Hostinger address (e.g. info@agroconnectcm.com).
   - New "Marketing" tab in the admin CMS.
   - Start a campaign from any platform item: a product, job, training, climate alert, cooperative or article. Title, picture, text and link fill in automatically, and you can edit them before sending.
   - Choose who receives it: all registered users; by role (farmers, cooperatives, buyers, NGOs, partners, etc.); by region; a list of emails you paste or import from CSV/Excel; or any mix of these.
   - Institutions are left out unless an admin ticks them on purpose.
   - Every email has a one-click unsubscribe link. Anyone who unsubscribes is skipped automatically.
   - Before sending, you see how many people will get it, and you can send a test to yourself.
   - Sending history lists each campaign, how many were sent and failed, and when.
2. **Push notification after each campaign.** Every registered user who got the email also gets a notification on the same item (phone/browser + the bell in the app). Tapping it opens the item.
3. **Automatic notifications when users add things.** A new product, job, training, climate alert or cooperative notifies every user straight away, except institution accounts. The person who added it is also skipped. Institutions only get what admins choose to send them.
4. **Major admin updates.** Admins can send a one-off announcement (push + bell) from the same tab, with the same audience choices.

## Landing in the inbox (your part, in Hostinger)

- In Hostinger's DNS settings for agroconnectcm.com, check that the SPF, DKIM and DMARC records are turned on. I'll give you the exact steps after setup.
- Hostinger limits how many emails can go out per day. Large campaigns are sent in small batches with pauses between them, so the account isn't blocked.
- The emails are clean and branded, with a plain-text version and your address in the footer, which also helps them avoid spam.

## What I'll need from you

A secure form will ask for your Hostinger email login: the address, the password, and the server settings (smtp.hostinger.com, port 465). Nothing is stored in the code.

## Limitation to know

The email sending only works on the published site (agroconnectcm.com), not in the editor preview. I'll test the rest in preview and the sending after you publish.

## Technical details

- SMTP from the Worker via `worker-mailer` (Cloudflare TCP sockets, implicit TLS on 465). Secrets: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM_NAME`.
- Tables (with GRANTs + RLS, admin-only through `user_roles`): `marketing_campaigns` (source_module, source_id, subject, html, link, audience jsonb, status, counts), `marketing_recipients` (campaign_id, email, user_id, status, error), `marketing_contacts` (imported emails), `marketing_unsubscribes` (email, token).
- Server functions (admin check via `userHasRole`): preview audience count, send test, send campaign in batches of about 20 with delays and resumable status. Public route `/api/public/unsubscribe` + `/unsubscribe` page.
- Push: after sending, insert `notifications` rows for the registered recipients; the existing `trg_notifications_webpush` trigger delivers the web push.
- Auto-notify: a SECURITY DEFINER trigger function `notify_all_on_new_item` on inserts to products, jobs, trainings, climate_alerts and cooperatives. It inserts notifications for all users except those with the `institution` role and the creator.
- Email events are logged so failures show in the history instead of freezing the screen.
