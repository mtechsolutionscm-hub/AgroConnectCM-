# AgroConnect

Skip to main content

Field Connect

PreviewFilesCodeMore

Yesterday at 1:16 PM

Fiche_technique_Projet_AgroConnect Hackaton.pdf

PDF

AgroConnect_Note_de_Concept.pdf

PDF

AgroConnect_V5.html

HTML

AgroConnect

Today at 8:25 PM

integrate cooperatives modules and customer modules with all dashboards for all user types

Added real dashboards



All type-checks pass. Here's what shipped:

Database — profiles, user_roles (with has_role security-definer), cooperatives, cooperative_members, listings, orders — all RLS-scoped. New signups auto-get a customer role.

/dashboard — single hub with tabs auto-shown per role:

Customer — order history, stats

Producer / Cooperative — create/manage listings, sales revenue

Cooperative — create coops, member counts

Admin — grant/revoke any role to any user, platform stats

Marketplace (/) — now reads real listings from Supabase, category filter + search, one-tap Commander button creates an order.

/cooperatives — public browse of all coops.

/profil — shows current roles, quick links to dashboard/coops.

To bootstrap yourself as admin: sign up, then run this once from the backend SQL editor (or ask me to run it):

INSERT INTO user_roles (user_id, role) VALUES ('<your-user-id>', 'admin');

Then you can promote others from the admin tab.

Security

4

Ask Lovable...



Add files

Drop any files here to add them to your message

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://coop-market-direct.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/540e94ca-1d57-43b6-a46e-36f36f2f481a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
