import ts from 'typescript'

/** @param {ts.PropertySignature} node */
const propertyName = (node) =>
  ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : null

/** @param {ts.TypeNode} type */
const isNull = (type) => ts.isLiteralTypeNode(type) && type.literal.kind === ts.SyntaxKind.NullKeyword

/**
 * Prints generated database types in one fixed style, so a diff shows only real changes.
 * The hosted and local generators differ in layout, quotes and comments, and only the
 * hosted one adds __InternalSupabase. They also disagree on which columns of a view may be null,
 * which Postgres does not know, so null is left out of views.
 *
 * @param {string} source
 */
export function normalizeDatabaseTypes(source) {
  const file = ts.createSourceFile('database.types.ts', source, ts.ScriptTarget.Latest, true)

  const { transformed } = ts.transform(file, [
    ({ factory }) =>
      (root) => {
        let insideViews = false
        /** @type {(node: ts.Node) => ts.Node | undefined} */
        const visit = (node) => {
          if (ts.isPropertySignature(node) && propertyName(node) === 'Views' && !insideViews) {
            insideViews = true
            const views = visit(node)
            insideViews = false
            return views
          }
          if (insideViews && ts.isUnionTypeNode(node)) {
            const types = node.types.filter((type) => !isNull(type))
            const [only] = types
            if (types.length === 1 && only) return visit(only)
            return ts.visitEachChild(factory.createUnionTypeNode(types), visit, undefined)
          }
          if (
            ts.isPropertySignature(node) &&
            propertyName(node) === '__InternalSupabase'
          ) {
            return undefined
          }
          const next = ts.visitEachChild(node, visit, undefined)
          if (ts.isPropertySignature(next) && ts.isIdentifier(next.name)) {
            const name = factory.createStringLiteral(next.name.text)
            return factory.updatePropertySignature(next, next.modifiers, name, next.questionToken, next.type)
          }
          // Always a new node: the printer copies line breaks between nodes it did not create.
          if (
            ts.isPropertyAssignment(next) &&
            (ts.isIdentifier(next.name) || ts.isStringLiteral(next.name))
          ) {
            return factory.createPropertyAssignment(
              factory.createStringLiteral(next.name.text),
              next.initializer,
            )
          }
          // The factory puts back the parentheses that the parent type needs.
          if (ts.isParenthesizedTypeNode(next)) return next.type
          if (ts.isStringLiteral(next)) return factory.createStringLiteral(next.text)
          // Copying the list drops a trailing comma.
          if (ts.isObjectLiteralExpression(next)) {
            return factory.createObjectLiteralExpression([...next.properties], true)
          }
          if (ts.isArrayLiteralExpression(next)) {
            return factory.createArrayLiteralExpression([...next.elements], false)
          }
          return next
        }
        return ts.visitEachChild(root, visit, undefined)
      },
  ])

  return transformed
    .map((result) => ts.createPrinter({ removeComments: true }).printFile(result))
    .join('')
}
