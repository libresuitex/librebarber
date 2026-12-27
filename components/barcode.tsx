'use client'
import { useWords } from '@/components/words'
import { useEffect, useRef, useState } from 'react'

// Decode locally. Mount the camera only after a deliberate button press.
function Camera({ read }: { read: (code: string) => void }) {
  const words = useWords()

  const video = useRef<HTMLVideoElement>(null)
  const [error, fail] = useState(false)
  const latest = useRef(read)
  useEffect(() => {
    latest.current = read
  }, [read])
  useEffect(() => {
    let closed = false,
      stream: MediaStream | undefined,
      stop: (() => void) | undefined
    function release() {
      closed = true
      stream?.getTracks().forEach((t) => t.stop())
      stop?.()
    }
    async function start() {
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser')
        if (closed) return
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (closed) {
          release()
          return
        }
        const controls = await new BrowserMultiFormatReader().decodeFromStream(
          stream,
          video.current!,
          (result) => {
            if (result && !closed) {
              release()
              latest.current(result.getText())
            }
          },
        )
        stop = () => controls.stop()
        if (closed) stop()
      } catch {
        if (!closed) {
          release()
          fail(true)
        }
      }
    }
    function hide() {
      if (document.hidden) {
        release()
        fail(true)
      }
    }
    document.addEventListener('visibilitychange', hide)
    void start()
    return () => {
      document.removeEventListener('visibilitychange', hide)
      release()
    }
  }, [])
  return error ? (
    <p role="alert">
      {words('Camera unavailable. Use HTTPS and allow camera access, or type the barcode.')}
    </p>
  ) : (
    <video
      aria-label="Barcode preview"
      muted
      playsInline
      ref={video}
      style={{ width: '100%', maxHeight: 280 }}
    />
  )
}
export function Barcode({
  initial = '',
  lookup,
}: {
  initial?: string
  lookup?: (code: string) => string
}) {
  const words = useWords()

  const [code, set] = useState(initial),
    [scanning, scan] = useState(false),
    [status, say] = useState('')
  function read(raw: string) {
    scan(false)
    const value = raw.trim()
    if (!value || value.length > 80) {
      say('Use a code of 1 to 80 characters.')
      return
    }
    if (lookup) {
      say(lookup(value))
      set('')
    } else set(value)
  }
  return (
    <div className="stack">
      <label>
        {lookup ? 'Scan or type barcode' : 'Barcode'}
        <input
          name="barcode"
          autoComplete="off"
          maxLength={80}
          value={code}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              read(code)
            }
          }}
        />
      </label>
      <div className="pos-row">
        {lookup && (
          <button type="button" className="link" onClick={() => read(code)}>
            {words('Add by code')}
          </button>
        )}
        <button type="button" className="link" onClick={() => scan(!scanning)}>
          {scanning ? 'Stop camera' : 'Scan with camera'}
        </button>
      </div>
      {scanning && <Camera read={read} />}
      {status && <p role="status">{status}</p>}
    </div>
  )
}
