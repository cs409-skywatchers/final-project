import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'

export type Theme = 'light' | 'dark'
const KEY = 'sw.theme'
const isTheme = (v: string | null): v is Theme => v === 'light' || v === 'dark'

const Ctx = createContext<{ theme: Theme; toggle: () => void }>({ theme: 'light', toggle: () => {} })
export const useTheme = () => useContext(Ctx)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [params] = useSearchParams()
  // ?theme= wins for this page load, then the stored choice, then the operating system.
  const [theme, setTheme] = useState<Theme>(() => {
    const forced = params.get('theme')
    const stored = localStorage.getItem(KEY)
    if (isTheme(forced)) return forced
    if (isTheme(stored)) return stored
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const toggle = () =>
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark'
      localStorage.setItem(KEY, next)
      return next
    })
  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>
}
