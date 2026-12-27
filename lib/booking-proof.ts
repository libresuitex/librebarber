// Keep the exact field order used for existing guest links.
export function bookingProof(
  key: string,
  uid: string | null,
  mode: string,
  b: Record<string, unknown>,
  email: string,
) {
  return JSON.stringify([
    key,
    uid,
    mode,
    b.service,
    b.barber,
    b.time,
    b.name,
    b.phone,
    b.offer,
    ...(b.method ? [b.method] : []),
    ...(email ? [email] : []),
  ])
}
