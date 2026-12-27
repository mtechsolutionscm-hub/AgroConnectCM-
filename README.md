# AgroConnect

## Developer Instructions

Before developing or deploying AgroConnect:

1. Use Node.js 20 or newer and npm.
2. Clone the repository and install dependencies with `npm install`.
3. Create a Supabase project and configure the Supabase environment variables.
4. Apply the database migrations in `drizzle/` and `supabase/`.
5. Configure optional services only in the deployment environment:
   - OpenRouter for AgriBot and AI features
   - Hostinger SMTP for transactional and marketing email
   - Twilio and the configured payment provider for SMS and payments
6. Run `npm run dev` for local development.
7. Run `npm run lint`, `npm run test`, and `npm run build` before opening a pull request.

Never commit service-role keys, API keys, SMTP passwords, payment credentials, or `.env` secrets.

**Website:** [https://AgroConnectCM.com](https://AgroConnectCM.com)

**AgroConnect** is the digital agriculture platform for farmers, cooperatives, institutions, buyers, and agricultural service providers in Cameroon and Central Africa.

## Overview

AgroConnect brings agricultural actors and essential services into one platform:

- **Agricultural marketplace** for produce and equipment
- **Farmer and cooperative profiles**
- **Customer, producer, cooperative, institution, and admin dashboards**
- **B2B contracts and requests for quotation**
- **Jobs and training listings**
- **Climate news and alerts**
- **AgriBot**, an agricultural AI assistant
- **Wallet, orders, payments, deliveries, and transaction tracking**
- **Institutional field collection and focal-point directories**

## Main Features

### Marketplace

- Search and browse listings
- Filter by category and location
- View product details and seller information
- Place orders and manage purchases
- Reserve equipment and submit requests for quotation

### Roles and Accounts

- Customer
- Producer
- Cooperative
- Institution
- Admin

Supabase authentication and role-based access keep dashboards and management actions restricted to authorized users.

### Cooperative Tools

- Create and manage cooperatives
- Add and manage members
- Publish listings
- Follow sales and cooperative activity
- Access role-specific dashboards

### AgriBot

AgriBot provides conversational agricultural assistance for Cameroon and Central Africa. It supports free OpenRouter models and includes text, attachment, and voice-oriented interactions.

### AgriTech Services

- Climate information and monitoring
- Training and capacity building
- Agricultural equipment
- AgroJobs recruitment
- Credit and funding information
- Institutional and field-support services

## Technology

- **Frontend:** React 19, TanStack Router, TanStack Start
- **Build:** Vite
- **Styling:** Tailwind CSS
- **Backend and database:** Supabase
- **Database tooling:** Drizzle ORM
- **Authentication and authorization:** Supabase Auth and row-level security
- **AI:** OpenRouter
- **Testing:** Vitest and Playwright

## Getting Started

### Prerequisites

- Node.js 20 or newer
- npm
- A Supabase project

### Installation

```bash
git clone https://github.com/mtechsolutionscm-hub/AgroConnectCM-.git
cd AgroConnectCM-
npm install
```

### Environment

Create or update the local environment configuration with the Supabase project values:

```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

For optional integrations, configure the variables used by the corresponding feature:

- `OPENROUTER_API_KEY` or `AGROCONNECT_AI_API_KEY` for AI assistance
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM_NAME` for email
- Payment or notification credentials for the configured payment provider

Never commit service-role keys, API secrets, SMTP passwords, or payment credentials.

### Run Locally

```bash
npm run dev
```

Open the local URL printed by Vite.

## Scripts

```bash
npm run dev         # Start the development server
npm run build       # Create a production build
npm run preview     # Preview the production build
npm run lint        # Run ESLint
npm run test        # Run Vitest
npm run format      # Format files with Prettier
npx playwright test # Run end-to-end tests
```

## Supabase

Database migrations and configuration are stored in `drizzle/` and `supabase/`.

Before running the app against a new project:

1. Create the required Supabase project.
2. Configure the environment variables above.
3. Apply the database migrations.
4. Confirm the storage buckets, authentication, and row-level security policies.

## Project Structure

```text
src/
  components/       Shared React components
  integrations/     Supabase and external integrations
  lib/              Server and shared application helpers
  routes/           TanStack routes and application pages
supabase/           Supabase configuration and functions
drizzle/            Database schema and migrations
tests/e2e/          Playwright browser tests
public/             Static assets
```

## Contributing

1. Create a feature branch.
2. Make and test your changes.
3. Run the relevant checks:

```bash
npm run lint
npm run test
npm run build
```

4. Open a pull request with a clear description of the change.

## Website

Production: [https://AgroConnectCM.com](https://AgroConnectCM.com)
