// Usage: node tooling/db-types/print.js <file>. Writes the normalized types to stdout.
import ts from 'typescript'

import { normalizeDatabaseTypes } from './normalize.js'

const [path = ''] = ts.sys.args
const source = ts.sys.readFile(path)
if (!source) throw new Error(`No types to read in "${path}"`)
ts.sys.write(normalizeDatabaseTypes(source))
