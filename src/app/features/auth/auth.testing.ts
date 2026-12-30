/** A JWT-shaped token with the given claims; specs only, nothing verifies the signature. */
export function fakeToken(claims: Record<string, unknown> = { sub: 'u1' }): string {
  return `h.${btoa(JSON.stringify(claims))}.s`;
}
