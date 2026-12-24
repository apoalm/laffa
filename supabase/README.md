# Supabase

The database and the functions of Laffa. The rules are in [CLAUDE.md](../CLAUDE.md) and the design in [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md). There is no local stack on the development machine: pgTAP runs in GitHub Actions, and `laffa-dev` is the hosted project for development.

| Path | What |
|---|---|
| `migrations/` | Every change of the database, in order. One that was applied is never edited. The data that every project needs (centers, sections, trades) is in `*_reference_data.sql`. |
| `seed.sql` | Data for trying things out. It runs in CI, and on `laffa-dev` with `pnpm supabase db push --remote --include-seed`. Never on `laffa-prod`. |
| `tests/` | pgTAP. `00_guards.test.sql` checks every table and function: a new table that guests read, or that apps write to directly, has to be added to its lists. |
| `functions/` | Edge Functions. |

## Images

`upload-media` takes a form with `kind` and `file`, and answers `{ "path" }`. `signed-media-url` takes `{ "path" }` of a private file, and answers `{ "url", "expiresAt" }` for 10 minutes. Both need the token of a user, and answer an error as `{ "code" }`. The database decides who may do what: `create_media`, `confirm_media` and `can_read_media`.

The logic is in `handler.ts` and `_shared/`, without anything of Deno, and Vitest tests it. `index.ts` only connects it to Supabase and bunny.net.

To set it up in a project:

1. In bunny.net, create two storage zones (public and private), and a pull zone for each. Turn on token authentication for the private pull zone only.
2. Copy `functions/.env.example` to `functions/.env` and fill it in. Git ignores it.
3. Run `pnpm supabase secrets set --env-file supabase/functions/.env`
4. Run `pnpm supabase functions deploy upload-media signed-media-url --use-api`
