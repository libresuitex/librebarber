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
  return (
    <label title="Appearance" className="appearance">
      <Icon aria-hidden size={20} />
      <select
        aria-label="Appearance"
        value={mode}
        onChange={(e) => {
          const value = e.target.value
          set(value)
          document.documentElement.dataset.appearance = value
          document.documentElement.dataset.theme =
            value === 'auto'
              ? matchMedia('(prefers-color-scheme: dark)').matches
                ? 'dark'
                : 'light'
              : value
          try {
            localStorage.setItem('librebarber:appearance', value)
          } catch {
            /* Applies for this tab. */
          }
        }}
      >
        <option value="auto">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  )
}
