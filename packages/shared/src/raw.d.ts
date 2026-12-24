/** Vite and Vitest import a file as text with `?raw`. Only tests use it. */
declare module '*?raw' {
  const content: string
  export default content
}
