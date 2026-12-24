// The two parts of Deno that the functions use. The real types come from the runtime.
declare const Deno: {
  env: { get(name: string): string | undefined }
  serve(handler: (request: Request) => Response | Promise<Response>): void
}
