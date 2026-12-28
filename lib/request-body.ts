import { Problem } from './db'

// Some reverse proxies omit Content-Length. Enforce the limit as bytes arrive.
export async function readInput(req: Request, limit: number) {
  const reader = req.body?.getReader()
  if (!reader) throw new SyntaxError()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    raw = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.byteLength
      if (size > limit) {
        void reader.cancel().catch(() => {})
        throw new Problem('Request too large.', 413)
      }
      raw += decoder.decode(chunk.value, { stream: true })
    }
    return JSON.parse(raw + decoder.decode())
  } catch (error) {
    if (error instanceof Problem) throw error
    throw new SyntaxError()
  } finally {
    reader.releaseLock()
  }
}
