import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import ExtensionToolbar from './components/browser/ExtensionToolbar'
import SiteInfoPopover from './components/browser/SiteInfoPopover'
import TabContextMenuWindow from './components/browser/TabContextMenuWindow'
import TabGroupMenuWindow from './components/browser/TabGroupMenuWindow'
import WorkspaceMenuWindow from './components/browser/WorkspaceMenuWindow'

const windowParams = new URLSearchParams(window.location.search)
const isExtensionMenu = windowParams.get('extension-menu') === '1'
const isSiteInfoPopover = windowParams.get('site-info') === '1'
const isTabGroupMenu = windowParams.get('tab-group-menu') === '1'
const isTabContextMenu = windowParams.get('tab-context-menu') === '1'
const isWorkspaceMenu = windowParams.get('workspace-menu') === '1'

if (isExtensionMenu) document.documentElement.classList.add('extension-menu-window-root')
if (isSiteInfoPopover) document.documentElement.classList.add('site-info-window-root')
if (isTabGroupMenu || isTabContextMenu) {
  document.documentElement.classList.add('tab-menu-window-root')
}
if (isWorkspaceMenu) document.documentElement.classList.add('workspace-menu-window-root')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isExtensionMenu ? (
      <ExtensionToolbar currentUrl={windowParams.get('current-url') ?? ''} panelOnly />
    ) : isSiteInfoPopover ? (
      <SiteInfoPopover panelOnly tabId={windowParams.get('tab-id') ?? undefined} url="" />
    ) : isTabGroupMenu ? (
      <TabGroupMenuWindow />
    ) : isTabContextMenu ? (
      <TabContextMenuWindow />
    ) : isWorkspaceMenu ? (
      <WorkspaceMenuWindow />
    ) : (
      <App />
    )}
  </StrictMode>
)
