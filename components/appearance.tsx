'use client'
import { useEffect, useState } from 'react'
import { Moon } from '@phosphor-icons/react/dist/ssr/Moon'
import { Sun } from '@phosphor-icons/react/dist/ssr/Sun'
import { Monitor } from '@phosphor-icons/react/dist/ssr/Monitor'

export function Appearance() {
  const [mode, set] = useState('auto')
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    function read() {
      const value = document.documentElement.dataset.appearance || 'auto'
      set(value)
      document.documentElement.dataset.theme =
        value === 'auto' ? (media.matches ? 'dark' : 'light') : value
    }
    read()
    media.addEventListener('change', read)
    return () => media.removeEventListener('change', read)
  }, [])
  const Icon = mode === 'auto' ? Monitor : mode === 'dark' ? Moon : Sun
  const next = mode === 'auto' ? 'light' : mode === 'light' ? 'dark' : 'auto'
  const label =
    'Appearance · ' +
    (mode === 'auto' ? 'System' : mode) +
    '. Switch to ' +
    (next === 'auto' ? 'system' : next)
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className="appearance"
      onClick={() => {
        set(next)
        document.documentElement.dataset.appearance = next
        document.documentElement.dataset.theme =
          next === 'auto'
            ? matchMedia('(prefers-color-scheme: dark)').matches
              ? 'dark'
              : 'light'
            : next
        try {
          localStorage.setItem('librebarber:appearance', next)
        } catch {
          /* Keep the in-memory setting. */
        }
      }}
    >
      <Icon key={mode} aria-hidden size={20} />
    </button>
  )
}
