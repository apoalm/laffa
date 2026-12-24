/** Vite and Vitest import a file as text with `?raw`. Only tests use it. */
declare module '*?raw' {
  const content: string
  export default content
}

/** Vite and Vitest import many files at once. Only tests use it. */
interface ImportMeta {
  glob<T>(patterns: string[], options: { eager: true; import: 'default' }): Record<string, T>
}
