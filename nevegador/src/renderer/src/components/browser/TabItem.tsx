import { useState, type DragEvent, type MouseEvent } from 'react'
import { Globe2, Volume2, VolumeX, X } from 'lucide-react'
import type { BrowserTab } from '../../../../preload/types'

interface TabItemProps {
  tab: BrowserTab
  active: boolean
  onSelect: () => void
  onClose: () => void
  onToggleAudioMute: () => void
  onContextMenu: (event: MouseEvent<HTMLDivElement>) => void
  onDragStart: (event: DragEvent<HTMLDivElement>) => void
  onDragEnd: (event: DragEvent<HTMLDivElement>) => void
  onDrop: (event: DragEvent<HTMLDivElement>) => void
}

function TabItem({
  tab,
  active,
  onSelect,
  onClose,
  onToggleAudioMute,
  onContextMenu,
  onDragStart,
  onDragEnd,
  onDrop
}: TabItemProps): React.JSX.Element {
  const [closing, setClosing] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [dropBefore, setDropBefore] = useState(false)
  const faviconCandidates = tab.faviconCandidates?.length
    ? [...new Set([tab.favicon, ...tab.faviconCandidates].filter(Boolean))]
    : tab.favicon
      ? [tab.favicon]
      : []
  const faviconKey = faviconCandidates.join('\u0000')
  const [failedFaviconState, setFailedFaviconState] = useState<{ key: string; urls: string[] }>({
    key: '',
    urls: []
  })
  const failedFavicons = failedFaviconState.key === faviconKey ? failedFaviconState.urls : []
  const visibleFavicon = faviconCandidates.find((favicon) => !failedFavicons.includes(favicon))

  const handleFaviconError = (favicon: string): void => {
    setFailedFaviconState((current) => {
      const urls = current.key === faviconKey ? current.urls : []
      return {
        key: faviconKey,
        urls: urls.includes(favicon) ? urls : [...urls, favicon]
      }
    })
  }

  return (
    <div
      aria-selected={active}
      className={`tab-item relative flex h-[var(--tab-strip-height)] min-w-[var(--tab-min-width)] max-w-[var(--tab-max-width)] flex-[0_0_var(--tab-width)] items-center gap-[var(--chrome-spacing)] rounded-t-[9px] border-0 bg-transparent px-2 text-left text-[#aeb0b4] transition-[flex-basis,background-color,color] duration-[130ms] [-webkit-app-region:no-drag] animate-[tab-in_160ms_ease-out] hover:bg-[#242528] hover:text-[#e8eaed] ${active ? "bg-[#202124] text-[#e8eaed] after:absolute after:bottom-[-1px] after:left-0 after:right-0 after:h-px after:bg-[#202124] after:content-['']" : ''} ${tab.audioPlaying || tab.audioMuted ? 'has-audio' : ''} ${closing ? 'pointer-events-none animate-[tab-out_140ms_ease-in_forwards]' : ''} ${dragOver ? `bg-[color-mix(in_srgb,#9ab4ff_18%,#242528)] ${dropBefore ? 'drop-before' : 'drop-after'}` : ''}`}
      data-tab-id={tab.id}
      draggable
      onClick={onSelect}
      onContextMenu={onContextMenu}
      onDragOver={(event) => {
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        setDragOver(true)
        setDropBefore(
          event.clientX <
            event.currentTarget.getBoundingClientRect().left +
              event.currentTarget.getBoundingClientRect().width / 2
        )
      }}
      onDragLeave={() => setDragOver(false)}
      onDragEnd={onDragEnd}
      onDragStart={onDragStart}
      onDrop={(event) => {
        setDragOver(false)
        onDrop(event)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') onSelect()
      }}
      role="tab"
      title={tab.title}
      tabIndex={0}
    >
      <span aria-hidden="true" className="tab-drop-indicator" />
      <span className="tab-favicon">
        {visibleFavicon ? (
          <img alt="" onError={() => handleFaviconError(visibleFavicon)} src={visibleFavicon} />
        ) : (
          <Globe2 size={15} strokeWidth={1.8} />
        )}
      </span>
      <span className="tab-title">{tab.title || 'Nueva pestaña'}</span>
      {(tab.audioPlaying || tab.audioMuted) && (
        <button
          aria-label={tab.audioMuted ? 'Activar sonido de la pestaña' : 'Silenciar pestaña'}
          aria-pressed={tab.audioMuted}
          className={`icon-button tab-audio-toggle${tab.audioPlaying && !tab.audioMuted ? ' is-playing' : ''}`}
          onClick={(event) => {
            event.stopPropagation()
            onToggleAudioMute()
          }}
          title={tab.audioMuted ? 'Activar sonido' : 'Silenciar pestaña'}
          type="button"
        >
          {tab.audioMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
        </button>
      )}
      {tab.loading && <span className="tab-loading" />}
      <button
        aria-label="Cerrar pestaña"
        className="icon-button tab-close"
        onClick={(event) => {
          event.stopPropagation()
          setClosing(true)
          window.setTimeout(onClose, 140)
        }}
        type="button"
      >
        <X size={14} />
      </button>
    </div>
  )
}

export default TabItem
