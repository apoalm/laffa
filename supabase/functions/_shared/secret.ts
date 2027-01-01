/** Takes the same time wherever the two differ, so the answer says nothing about the secret. */
export async function isSame(given: string, secret: string): Promise<boolean> {
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  const [a, b] = await Promise.all([digest(given), digest(secret)])
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]!), 0) === 0
}
