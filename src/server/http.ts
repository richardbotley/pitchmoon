export function json(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { "cache-control": "no-store" },
  })
}

export function error(status: number, message: string): Response {
  return json({ error: message }, status)
}
