import type { BrowserSearchSuggestion } from '../../../../preload/types'

interface SearchSuggestionsProps {
  suggestions: BrowserSearchSuggestion[]
  onSelect: (suggestion: BrowserSearchSuggestion) => void
}

function SearchSuggestions({
  suggestions,
  onSelect
}: SearchSuggestionsProps): React.JSX.Element | null {
  if (!suggestions.length) return null

  return (
    <div
      aria-label="Sugerencias rápidas"
      className="absolute z-30 top-[calc(100%+8px)] left-0 right-0 grid max-h-[280px] gap-1 overflow-y-auto rounded-[14px] border border-white/15 bg-[#171d2b]/95 p-1.5 text-left shadow-[0_16px_42px_rgba(0,0,0,0.38)] backdrop-blur-xl"
      role="listbox"
    >
      {suggestions.map((suggestion) => (
        <button
          className="grid min-h-[48px] gap-0.5 rounded-[10px] px-3 py-2 text-left text-[#e8ebf3] hover:bg-white/10"
          key={suggestion.url}
          onClick={() => onSelect(suggestion)}
          onMouseDown={(event) => event.preventDefault()}
          role="option"
          type="button"
        >
          <span className="truncate text-[13px] font-medium">
            {suggestion.title || suggestion.url}
          </span>
          <span className="truncate text-[11px] text-[#aeb7cb]">{suggestion.url}</span>
        </button>
      ))}
    </div>
  )
}

export default SearchSuggestions
