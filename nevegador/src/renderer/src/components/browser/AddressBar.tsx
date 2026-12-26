import { useState } from 'react'
import { Star } from 'lucide-react'
import SiteInfoPopover from './SiteInfoPopover'

interface AddressBarProps {
  tabId: string | undefined
  url: string
  onSubmit: (value: string) => void
  onBookmark: () => void
  bookmarked: boolean
  onError: (message: string) => void
}

function AddressBar({
  tabId,
  url,
  onSubmit,
  onBookmark,
  bookmarked,
  onError
}: AddressBarProps): React.JSX.Element {
  const [value, setValue] = useState(url)
  const [focused, setFocused] = useState(false)
  const displayUrl = url === 'navegador://home' ? '' : url

  return (
    <form
      className={`relative flex h-[calc(var(--navigation-bar-height)_-_8px)] min-w-0 flex-1 items-center gap-1 rounded-[22px] border border-transparent bg-[#292a2d] px-1 text-[#9aa0a6] transition ${focused ? 'border-[#5d79c7] bg-[#222327] shadow-[0_0_0_2px_rgba(104,139,232,0.14)]' : 'hover:bg-[#303134]'}`}
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(value)
        setFocused(false)
      }}
    >
      <SiteInfoPopover onError={onError} tabId={tabId} url={url} />
      <input
        aria-label="Buscar o escribir una dirección"
        className="w-0 min-w-0 flex-1 border-0 bg-transparent text-[13px] text-[#e8eaed] outline-0 placeholder:text-[#a3a6ab] selection:bg-[#50679b]"
        onBlur={() => setFocused(false)}
        onChange={(event) => setValue(event.target.value)}
        onFocus={(event) => {
          setValue(displayUrl)
          setFocused(true)
          event.currentTarget.select()
        }}
        placeholder="Buscar o escribir una dirección"
        spellCheck={false}
        value={focused ? value : displayUrl}
      />
      <button
        aria-label={bookmarked ? 'Quitar de marcadores' : 'Añadir a marcadores'}
        className={`grid h-[var(--chrome-button-size)] w-[var(--chrome-button-size)] flex-none place-items-center rounded-full text-[#aeb2b8] transition hover:text-[#a9bdff] ${bookmarked ? 'text-[#a9bdff]' : ''}`}
        disabled={!url.startsWith('http://') && !url.startsWith('https://')}
        onClick={onBookmark}
        type="button"
      >
        <Star size={16} fill={bookmarked ? 'currentColor' : 'none'} />
      </button>
    </form>
  )
}

export default AddressBar
