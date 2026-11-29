# Operator page

`/fr/operateur` shows the whole platform at a glance, read-only (KRB-287): sign-ups, organizations and their plan, payments, and AI cost. It replaces the SQL most checks needed in the Supabase dashboard. It changes nothing: grants, revokes and refunds stay in `scripts/billing/` and [`billing.md`](billing.md).

## Who gets in

Only accounts listed in `private.operators`, and only once the session has passed a code from an authenticator app (`aal2`). Everyone else gets the normal 404 page, with the default title. A signed-out visitor is sent to the sign-in page, like for any app URL.

The checks are in the database, not only in the page. The page calls the `operator_*` functions as the signed-in user, without the service role. Each one starts with `private.operator_check()`, which refuses a caller missing from `private.operators` or a JWT without `aal = aal2`. The migration is `supabase/migrations/20261129170000_operator_page.sql` and the tests are in `supabase/tests/operator_page_test.sql` and `tests/e2e/operator.spec.ts`.

## Add yourself as operator

The repository is public, so the migration adds nobody. Once per project (staging, then production), after the release that carries KRB-287:

1. Sign in to the app with your own account.
2. In the Supabase dashboard, **SQL editor**, find your user id and add it:

   ```sql
   select id, email from auth.users where email = '<your e-mail>';

   insert into private.operators (user_id, note)
   values ('<your user id>', 'Opérateur principal');
   ```

3. In the app, open **Mon compte**. The **Double authentification** block now shows. Click **Configurer l'application**, scan the QR code with Google Authenticator, 1Password or Authy (or type the key), and enter the 6-digit code. Your other sessions are signed out.
4. Click **Ouvrir la page opérateur**.

Next time, sign in as usual, open `/fr/operateur` and enter the code from the app. The rest of the app never asks for it.

TOTP is free and on by default on every Supabase project (Authentication, Multi-Factor). If the code step says the set-up failed, check that **TOTP (App Authenticator)** is still enabled there. Local and CI turn it on in `supabase/config.toml`.

## What each block means

Days and months are UTC, like the daily AI cost alert. Dates in the tables are in Porto-Novo time, like the rest of the app.

| Block | Where it comes from |
| --- | --- |
| Comptes | Rows of `auth.users`, and how many never confirmed their e-mail |
| Inscriptions sur 30 jours | New rows of `auth.users` per day. The table lists only the days with a sign-up. |
| Organisations | Every organization, newest first (500 at most), with the owner's name and e-mail, distinct members across its workspaces, reports, the plan from `private.billing_access` (trial, paid, launch period, granted by hand, read-only) and the last change to a report or a section |
| Payé ce mois-ci | Purchases with status `paid` and `paid_at` since the 1st of the month, in FCFA with tax |
| Achats à regarder | Purchases still `pending` an hour after the owner left for FedaPay, plus those in `review`. See [Stuck purchases and refunds](billing.md#stuck-purchases-and-refunds). |
| Paiements sur 90 jours | Every purchase of the last 90 days, newest first (500 at most) |
| IA sur 30 jours | Section drafts and estimated cost per day: `ai_generations`, `prompt_assist_calls` and `plan_import_calls`, the same tables as the cost alert |
| Les 5 organisations qui coûtent le plus | The same AI cost since the 1st of the month, by organization |

The page never shows a report title, a section, a draft or a file.

## Audit

Each opening of the page writes one row in `private.audit_events`, kept 12 months like the deletion log:

```sql
select actor_id, created_at
from private.audit_events
where action = 'operator_view'
order by created_at desc
limit 50;
```

## Lost phone, or removing an operator

Without the app you can still use KolabReport, but not the operator page. To set up a new phone, delete the old factor in the SQL editor, then do step 3 again:

```sql
delete from auth.mfa_factors where user_id = '<your user id>';
```

To remove an operator:

```sql
delete from private.operators where user_id = '<user id>';
```
