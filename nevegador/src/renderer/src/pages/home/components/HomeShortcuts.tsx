import { Globe2 } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { BrowserHomeShortcut } from '../../../../../preload/types'

interface Shortcut {
  title: string
  url: string
  color: string
  mark?: string
}

const defaultShortcuts: Shortcut[] = [
  { title: 'Google', url: 'https://www.google.com', color: '#4285f4', mark: 'G' },
  { title: 'YouTube', url: 'https://www.youtube.com', color: '#ff4e45', mark: '▶' },
  { title: 'GitHub', url: 'https://github.com', color: '#f0f0f0', mark: '⌘' },
  { title: 'Wikipedia', url: 'https://www.wikipedia.org', color: '#d8dfe8', mark: 'W' }
]

interface HomeShortcutsProps {
  bookmarks: BrowserHomeShortcut[]
  onOpen: (url: string) => void
}

function HomeShortcuts({ bookmarks, onOpen }: HomeShortcutsProps): React.JSX.Element {
  const shortcuts: Shortcut[] = bookmarks.length
    ? bookmarks.slice(0, 5).map((bookmark) => ({
        ...bookmark,
        color: '#a9bdff'
      }))
    : defaultShortcuts

  return (
    <section aria-label="Accesos directos" className="mt-[30px] flex max-w-full justify-center gap-3">
      {shortcuts.map((shortcut) => (
        <button
          className="flex w-[84px] min-h-[94px] flex-col items-center gap-2.5 rounded-2xl border border-transparent px-[5px] py-[9px] text-[11px] text-[#f0f3fa]/90 transition hover:-translate-y-[3px] hover:border-white/15 hover:bg-white/[0.075]"
          key={shortcut.url}
          onClick={() => onOpen(shortcut.url)}
          type="button"
        >
          <span
            className="grid h-[46px] w-[46px] place-items-center rounded-2xl border border-white/15 bg-[#111622]/55 text-[20px] font-semibold text-[var(--shortcut-color,#cbd6f0)] backdrop-blur-[14px]"
            style={{ '--shortcut-color': shortcut.color } as CSSProperties}
          >
            {shortcut.mark ? <span>{shortcut.mark}</span> : <Globe2 size={19} />}
          </span>
          <span>{shortcut.title}</span>
        </button>
      ))}
    </section>
  )
}

export default HomeShortcuts
