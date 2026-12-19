# Deploy your own SellSpace

This puts SellSpace online for your coworking space on accounts you own. Nothing runs on SellSpace's servers, and nobody else can see your data. Plan on about 30 minutes.

You need:

- A **Supabase** account (database and sign-in). The free plan is enough to start.
- A **Vercel** account (hosting). Vercel's free Hobby plan is meant for personal, non-commercial use; a business should read Vercel's terms and may need the Pro plan.
- A **GitHub** account, to keep your own copy of the code.

SellSpace itself is free under Apache-2.0. Your only bills are the ones from those providers and from any optional service you switch on (SMS, payments, email).

## 1. Copy the code

On GitHub, open the SellSpace Community repository and choose **Fork** (or **Use this template**). Your copy is where Vercel will deploy from, and where your own customisations will live.

## 2. Create the database

1. In Supabase, create a new project. Pick the region closest to your space and save the database password somewhere safe.
2. Open **SQL Editor**, paste the whole of `web/supabase_schema.sql` from your copy, and run it. On a new, empty project this one file is all you need; it already includes every migration.
3. Open **Project Settings → API keys** (on newer projects the anon and service_role keys are on the **Legacy API keys** tab) and copy three values:
   - the **Project URL** (also under **Project Settings → Data API**)
   - the **anon** (public) key
   - the **service_role** (secret) key. Treat it like a password: it can read every row.

   SellSpace has been tested with the anon and service_role keys.

## 3. Deploy the app

1. In Vercel, choose **Add New → Project** and import your GitHub copy. Leave the build settings alone; `vercel.json` sets them.
2. Before the first deploy, add these **Environment Variables**:

   | Name | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | the Project URL |
   | `VITE_SUPABASE_ANON_KEY` | the anon key |
   | `SUPABASE_URL` | the Project URL again |
   | `SUPABASE_SERVICE_ROLE_KEY` | the service_role key |
   | `APP_URL` | your app's address, for example `https://crm.yourspace.com`, or the Vercel address once you know it |

   Never put the service_role key in a variable that starts with `VITE_`. Those are built into the page and visible to anyone.
3. Deploy. Variables that start with `VITE_` are read at build time, so if you change one later, redeploy.

Every page asks search engines not to index it, and `robots.txt` disallows crawling: a CRM is private.

## 4. Connect sign-in to your address

In Supabase, open **Authentication → URL Configuration**:

- **Site URL**: your app's address, for example `https://crm.yourspace.com`
- **Redirect URLs**: add `https://crm.yourspace.com/app`

Keep **email confirmation** on, and **set up your own email sending before you invite anyone**. Supabase's built-in sender is a test service: it only delivers to the email addresses of members of your Supabase organization, with a very low hourly limit. Staff and anyone else would never receive the confirmation email and could not finish signing up.

Under **Authentication → Emails → SMTP Settings**, enter the SMTP details from any email provider (for example Resend, Postmark, Amazon SES, or your Google Workspace or Microsoft 365 mail). Then sign up a test account with an address outside your Supabase organization and check the confirmation email arrives and its link opens your CRM.

## 5. Open it and set up your space

1. Go to `https://<your address>/app`, choose to create a workspace, and sign up. That account becomes the owner.
2. The setup wizard asks for your brand and first location. The import preview in it is optional.
3. Add your spaces under **Spaces**, then your team under **Team** (owners and admins create an invitation link and send it to each person).
4. Bring your history in under **Import & Migration**: export contacts and deals from HubSpot, Pipedrive, OfficeRnD or a spreadsheet as CSV and map the columns.

Before inviting the whole team, sign up a second test account in another browser and check it cannot see your workspace.

## Your own domain

In Vercel, open the project's **Settings → Domains**, add `crm.yourspace.com`, and create the DNS record Vercel shows you at your domain provider. Then update `APP_URL` and the Supabase Site URL and Redirect URLs to the new address, and redeploy.

## Optional services (your own accounts, your own bills)

Before storing integration settings, configure the server-only `SELLSPACE_VAULT_KEY` as described in [the install guide](INSTALL.md#provider-credentials-in-021). Keep it separate from the database. The CRM and demo do not need a key if you do not use the vault.

| Service | What it does in SellSpace | Where to set it |
| --- | --- | --- |
| Twilio | Staff send a one-off SMS from a lead record | Integrations → Twilio → Add your keys |
| Stripe | Staff create a deposit checkout link for a lead | Integrations → Stripe → Add your keys |
| Resend | Email notifications for website inquiry forms | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `LEAD_NOTIFY_EMAIL` in Vercel |
| Apollo | Fill in company details for one lead on request | `APOLLO_API_KEY` in Vercel |
| Website forms or Zapier | Send leads into SellSpace automatically | Integrations → Website Lead Intake API |

SellSpace never sends a message, charges a card or calls an AI model on its own.

## Keeping it running

- **Backups**: Supabase keeps daily backups on paid plans. On the free plan, take your own with `pg_dump` (see `docs/INSTALL.md`, Backup and restore). Back up the `public` and `auth` schemas together.
- **Free plan pauses**: Supabase may pause a free project that sees no activity for about a week. A CRM in daily use stays awake; a paused project can be restored from the Supabase dashboard.
- **Updates**: when a new SellSpace version is released, first back up your database, run any new files in `web/supabase/migrations/` in the SQL Editor in filename order, then sync your fork on GitHub so Vercel deploys the matching client. Read the release notes first.

## Getting help

Open an issue on the Community repository for bugs. Report security problems privately as described in `SECURITY.md`. If you would rather not run it yourself, set-up and hosting can be arranged as a paid service; the software stays free either way.
