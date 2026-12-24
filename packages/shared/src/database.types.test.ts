import { expectTypeOf, test } from 'vitest'

import type { AccountStatus, AppRole, Database, Locale } from './index'

type Enums = Database['public']['Enums']

// Checked by `pnpm typecheck`: a value added on one side only is a type error.
test('hand-written unions match the database enums', () => {
  expectTypeOf<AppRole>().toEqualTypeOf<Enums['app_role']>()
  expectTypeOf<AccountStatus>().toEqualTypeOf<Enums['account_status']>()
  expectTypeOf<Locale>().toEqualTypeOf<Enums['app_locale']>()
})
