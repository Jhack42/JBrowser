import { ArrowLeft, ArrowRight, Download, Home, RotateCw, X } from 'lucide-react'
import type {
  BrowserTab,
  BrowserWorkspace,
  BrowserWorkspaceInput,
  HistoryAction
} from '../../../../preload/types'
import AddressBar from './AddressBar'
import BrowserMenu from './BrowserMenu'
import ExtensionToolbar from './ExtensionToolbar'
import { isChromeWebStoreDetail } from './extension-utils'
import WorkspaceSwitcher from './WorkspaceSwitcher'

interface NavigationBarProps {
  tab: BrowserTab | undefined
  bookmarked: boolean
  onNavigate: (value: string) => void
  onHome: () => void
  onHistoryAction: (action: HistoryAction) => void
  onBookmark: () => void
  onNewTab: () => void
  onNewWindow: () => void
  onManageExtensions: () => void
  onInstallFromStore: () => void
  onMenuAction: (action: string) => void
  onMenuOpenChange: (open: boolean) => void
  onError: (message: string) => void
  workspaces: BrowserWorkspace[]
  activeWorkspace: BrowserWorkspace | null
  workspaceBusy: boolean
  onSelectWorkspace: (workspace: BrowserWorkspace) => void
  onCreateWorkspace: (workspace: BrowserWorkspaceInput) => Promise<void>
  onUpdateWorkspace: (id: string, workspace: BrowserWorkspaceInput) => Promise<void>
  onDeleteWorkspace: (workspace: BrowserWorkspace) => Promise<void>
}

function NavigationBar({
  tab,
  bookmarked,
  onNavigate,
  onHome,
  onHistoryAction,
  onBookmark,
  onNewTab,
  onNewWindow,
  onManageExtensions,
  onInstallFromStore,
  onMenuAction,
  onMenuOpenChange,
  onError,
  workspaces,
  activeWorkspace,
  workspaceBusy,
  onSelectWorkspace,
  onCreateWorkspace,
  onUpdateWorkspace,
  onDeleteWorkspace
}: NavigationBarProps): React.JSX.Element {
  return (
    <div className="flex h-[var(--navigation-bar-height)] min-w-0 items-center gap-[var(--chrome-spacing)] bg-[#17181a] px-3">
      <div className="flex flex-none items-center gap-0.5">
        <button
          aria-label="Atrás"
          className="icon-button"
          disabled={!tab?.canGoBack}
          onClick={() => onHistoryAction('back')}
          type="button"
        >
          <ArrowLeft size={17} />
        </button>
        <button
          aria-label="Adelante"
          className="icon-button"
          disabled={!tab?.canGoForward}
          onClick={() => onHistoryAction('forward')}
          type="button"
        >
          <ArrowRight size={17} />
        </button>
        <button
          aria-label={tab?.loading ? 'Detener carga' : 'Recargar'}
          className="icon-button"
          onClick={() => onHistoryAction(tab?.loading ? 'stop' : 'reload')}
          type="button"
        >
          {tab?.loading ? <X size={17} /> : <RotateCw size={16} />}
        </button>
        <button aria-label="Inicio" className="icon-button" onClick={onHome} type="button">
          <Home size={17} />
        </button>
      </div>
      <AddressBar
        bookmarked={bookmarked}
        onBookmark={onBookmark}
        onSubmit={onNavigate}
        tabId={tab?.id}
        url={tab?.url ?? ''}
        onError={onError}
      />
      <div className="flex flex-none items-center gap-0.5">
        <WorkspaceSwitcher
          activeWorkspace={activeWorkspace}
          busy={workspaceBusy}
          onCreate={onCreateWorkspace}
          onDelete={onDeleteWorkspace}
          onError={onError}
          onSelect={onSelectWorkspace}
          onUpdate={onUpdateWorkspace}
          workspaces={workspaces}
        />
        {tab?.url && isChromeWebStoreDetail(tab.url) && (
          <button
            aria-label="Instalar extensión desde Chrome Web Store"
            className="inline-flex h-[31px] w-auto items-center gap-1.5 rounded-lg border border-[#9ab4ff]/30 bg-[#9ab4ff]/10 px-2.5 text-[11px] text-[#b7c8ff] transition hover:bg-[#9ab4ff]/20 hover:text-[#e4eaff] disabled:opacity-50"
            onClick={onInstallFromStore}
            title="Instalar extensión"
            type="button"
          >
            <Download size={17} />
            <span>Instalar</span>
          </button>
        )}
        <ExtensionToolbar
          currentUrl={tab?.url ?? ''}
          onManageExtensions={onManageExtensions}
          onOpenChange={onMenuOpenChange}
        />
        <BrowserMenu
          onOpenChange={onMenuOpenChange}
          onAction={(action) => {
            if (action === 'new-tab') onNewTab()
            else if (action === 'new-window') onNewWindow()
            else onMenuAction(action)
          }}
        />
      </div>
    </div>
  )
}

export default NavigationBar
