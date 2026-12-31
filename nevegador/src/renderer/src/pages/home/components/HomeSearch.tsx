import { ArrowUpRight, Check, ChevronDown, Globe2, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { BrowserSearchEngine, BrowserSearchSuggestion } from '../../../../../preload/types'
import useQuickSuggestions from '../../../hooks/useQuickSuggestions'
import SearchSuggestions from '../../../components/browser/SearchSuggestions'

interface HomeSearchProps {
  onSearch: (input: string) => void
  searchEngines: BrowserSearchEngine[]
  selectedEngineId: string
  savingEngineId: string | null
  onSelectEngine: (engineId: string) => void
  onError: (message: string) => void
}

const engineMonograms: Record<string, string> = {
  google: 'G',
  bing: 'b',
  duckduckgo: 'D',
  brave: 'B',
  yahoo: 'Y!',
  ecosia: 'E',
  startpage: 'S',
  yandex: 'Y'
}

function SearchEngineLogo({ engine }: { engine: BrowserSearchEngine }): React.JSX.Element {
  const monogram = engineMonograms[engine.id]
  return (
    <span
      aria-hidden="true"
      className="grid h-[23px] w-[23px] flex-none place-items-center rounded-full border border-white/15 bg-white/10 text-[13px] font-bold leading-none text-[#e9edf7]"
    >
      {monogram ?? <Globe2 size={15} />}
    </span>
  )
}

function HomeSearch({
  onSearch,
  searchEngines,
  selectedEngineId,
  savingEngineId,
  onSelectEngine,
  onError
}: HomeSearchProps): React.JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const rootRef = useRef<HTMLFormElement>(null)
  const suggestions = useQuickSuggestions(query, window.browserHome.getSuggestions, onError)
  const selectedEngine =
    searchEngines.find((engine) => engine.id === selectedEngineId) ?? searchEngines[0]

  useEffect(() => {
    if (!menuOpen) return
    const closeOnOutsideClick = (event: PointerEvent): void => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [menuOpen])

  return (
    <form
      className="relative flex h-[58px] w-full max-w-[640px] items-center gap-3.5 rounded-[18px] border border-[#ebefff]/20 bg-[#111622]/55 px-[13px] pl-5 text-[#e1e8f7]/75 shadow-[0_18px_48px_rgba(0,0,0,0.16),inset_0_1px_rgba(255,255,255,0.045)] backdrop-blur-[22px] transition focus-within:border-[#b6cbff]/55 focus-within:bg-[#121827]/70 focus-within:shadow-[0_18px_48px_rgba(0,0,0,0.24),0_0_0_3px_rgba(154,180,255,0.1)]"
      ref={rootRef}
      onSubmit={(event) => {
        event.preventDefault()
        if (query.trim()) onSearch(query)
      }}
    >
      <Search size={19} />
      {selectedEngine && (
        <div className="relative flex-none">
          <button
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label={`Motor de búsqueda: ${selectedEngine.name}`}
            className="flex max-w-[174px] min-h-[38px] items-center gap-2 border-0 border-r border-white/15 bg-transparent px-2 pr-3 text-xs text-[#e8ebf3] disabled:cursor-wait disabled:opacity-65"
            disabled={savingEngineId !== null}
            onClick={() => setMenuOpen((open) => !open)}
            type="button"
          >
            <SearchEngineLogo engine={selectedEngine} />
            <span>{selectedEngine.name}</span>
            <ChevronDown aria-hidden="true" size={14} />
          </button>
          {menuOpen && (
            <div
              aria-label="Seleccionar motor de búsqueda"
              className="absolute z-20 top-[calc(100%+12px)] left-0 grid max-h-[60vh] w-[232px] gap-[3px] overflow-auto rounded-[14px] border border-white/15 bg-[#171d2b]/95 p-[7px] text-left shadow-[0_16px_42px_rgba(0,0,0,0.38)] backdrop-blur-xl"
              role="menu"
            >
              {searchEngines.map((engine) => (
                <button
                  aria-checked={engine.id === selectedEngineId}
                  className="flex min-h-[38px] items-center gap-2 rounded-[9px] px-2 py-0 text-left text-xs text-[#e8ebf3] hover:bg-white/10 hover:text-white aria-[checked=true]:bg-[#9ab4ff]/15 aria-[checked=true]:text-[#dce5ff] disabled:cursor-wait disabled:opacity-65"
                  disabled={savingEngineId !== null}
                  key={engine.id}
                  onClick={() => {
                    setMenuOpen(false)
                    onSelectEngine(engine.id)
                  }}
                  role="menuitemradio"
                  type="button"
                >
                  <SearchEngineLogo engine={engine} />
                  <span>{engine.name}</span>
                  {engine.id === selectedEngineId && <Check aria-hidden="true" size={16} />}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <input
        autoComplete="off"
        className="min-w-0 flex-1 border-0 bg-transparent text-[14px] text-[#f5f7fc] outline-0 placeholder:text-[#dce2ef]/65 disabled:cursor-wait"
        disabled={savingEngineId !== null}
        name="search"
        onChange={(event) => setQuery(event.currentTarget.value)}
        placeholder="Busca en la web o escribe una dirección"
        value={query}
      />
      <button
        aria-label="Buscar"
        className="grid h-9 w-9 flex-none place-items-center rounded-xl border border-[#dee6ff]/20 bg-[#90a9e5]/20 text-[#e0e8ff] transition hover:-translate-y-px hover:bg-[#9bb5f4]/30 disabled:cursor-wait disabled:opacity-65"
        disabled={savingEngineId !== null}
        type="submit"
      >
        <ArrowUpRight size={17} />
      </button>
      <SearchSuggestions
        suggestions={suggestions}
        onSelect={(suggestion: BrowserSearchSuggestion) => {
          setQuery(suggestion.url)
          onSearch(suggestion.url)
        }}
      />
    </form>
  )
}

export default HomeSearch
