// What browsers and React Native both have. This package has no DOM types, so that nothing web-only gets in.

interface Blob {
  readonly size: number
  readonly type: string
}

interface AbortSignal {
  readonly aborted: boolean
}

declare class FormData {
  append(name: string, value: string | Blob, fileName?: string): void
}
