# Supabase

The database and the functions of Laffa. The rules are in [CLAUDE.md](../CLAUDE.md) and the design in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). There is no local stack on the development machine: pgTAP runs in GitHub Actions, and `laffa-dev` is the hosted project for development.

| Path | What |
|---|---|
| `migrations/` | Every change of the database, in order. One that was applied is never edited. The data that every project needs (centers, sections, trades) is in `*_reference_data.sql`. |
| `seed.sql` | Data for trying things out. It runs in CI, and on `laffa-dev` with `pnpm supabase db push --remote --include-seed`. Never on `laffa-prod`. |
| `test-orders.sql` | Seed as well: the functions behind `pnpm order:test`, which makes orders without the site, and moves them as a driver would until phase 6. The CLI runs a seed file once for each project, so a change of it needs a new file name. |
| `test-months.sql` | The same for `pnpm order:test month`: moves what a store delivered this month to the last one, and issues its statement. |
| `test-crafts.sql` | The same for `pnpm order:test subscription`: moves the end of a craftsman's subscription to a day that is near, and renews or stops it as the daily job would. |
| `tests/` | pgTAP. `00_guards.test.sql` checks every table and function: a new table that guests read, or that apps write to directly, has to be added to its lists. |
| `functions/` | Edge Functions. |

## Notifications

A trigger writes what happened into `private.push_messages`, and `pg_net` calls `send-push` after the transaction. The function takes what waits with `take_push_messages`, which decides at that moment who may read it, writes the text in the language of the reader (`send-push/ar.json` and `en.json`), encrypts it for the device and sends it. `private.watch_pushes` looks every minute for what was left behind.

To set it up in a project:

1. Run `pnpm push:keys`. It adds the keys to `functions/.env`, and the public one to `.env.local` of both sites. Each project has keys of its own, and a key is never replaced: every device that subscribed with it would go silent.
2. Write `PUSH_CONTACT` in `functions/.env`.
3. Run `pnpm supabase secrets set --env-file supabase/functions/.env`, and `pnpm supabase functions deploy send-push --use-api`.
4. Run `pnpm push:setup`, which tells the database where the function is. Until then nothing is sent, and nothing else changes.

## Images

`upload-media` takes a form with `kind` and `file`, and answers `{ "path" }`. `signed-media-url` takes `{ "path" }` of a private file, and answers `{ "url", "expiresAt" }` for 10 minutes. Both need the token of a user, and answer an error as `{ "code" }`. Supabase itself refuses a missing or invalid token first, with its own 401 body, so an app treats every 401 as `not_authenticated`. The database decides who may do what: `create_media`, `confirm_media` and `can_read_media`.

`delete-unused-media` runs every night (`cron.job`, 2:00 UTC). It deletes the photos that no table points to, seven days after they were uploaded. `take_unused_media` makes the database forget a file before bunny.net deletes it, so nothing can point to it in between, and it finds the tables by their foreign keys to `media`.

The logic is in `handler.ts` and `_shared/`, without anything of Deno, and Vitest tests it. `index.ts` only connects it to Supabase and bunny.net.

To set it up in a project:

1. In bunny.net, create two storage zones (public and private) with the **same main region**, and a pull zone for each. For the private pull zone only, turn on token authentication, and set the browser cache time to not cache: the default lets a browser keep an image for 30 days.
2. Copy `functions/.env.example` to `functions/.env` and fill it in. Git ignores it.
3. Check in the Supabase dashboard (Edge Functions, Secrets) that the project has a publishable and a secret key named `default`. Then run `pnpm supabase secrets set --env-file supabase/functions/.env`
4. Run `pnpm supabase functions deploy upload-media signed-media-url delete-unused-media --use-api`, and then `pnpm media:setup`, which tells the database where the last one is
5. **Before anybody uploads a real id card or prescription**, prove that private files are private. Nothing in the code can notice a wrong setting here. As a test customer, upload a `prescription` and ask for its link:
   - the link opens the image (200);
   - the same link without `?token=...` is refused (403);
   - the same path on the public host does not exist (404);
   - `Cache-Control` of the image does not let a browser keep it longer than the link lives (10 minutes). If it does, change the browser cache time of the private pull zone;
   - another customer who asks for a link to the same path gets 404.

   All of it passed on `laffa-dev` on 2026-12-24. Repeat it for every new project, and after a change of the private pull zone.
