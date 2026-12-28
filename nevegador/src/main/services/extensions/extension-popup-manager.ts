import { BrowserWindow, screen, type Session } from 'electron'
import { join } from 'path'
import type { BrowserBounds } from '../../../preload/types'

interface PopupSize {
  width: number
  height: number
}

const extensionIdPattern = /^[a-p]{32}$/

function isValidPopupSize(value: unknown): value is PopupSize {
  if (typeof value !== 'object' || value === null) return false
  const size = value as Partial<PopupSize>
  return (
    typeof size.width === 'number' &&
    Number.isFinite(size.width) &&
    typeof size.height === 'number' &&
    Number.isFinite(size.height)
  )
}

export class ExtensionPopupManager {
  private popupWindow: BrowserWindow | null = null
  private popupExtensionId: string | null = null
  private readonly optionsWindows = new Map<string, BrowserWindow>()
  private readonly extensionMenuWindows = new Map<number, BrowserWindow>()
  private readonly siteInfoWindows = new Map<number, BrowserWindow>()
  private readonly tabGroupMenuWindows = new Map<number, BrowserWindow>()
  private readonly workspaceMenuWindows = new Map<number, BrowserWindow>()
  private readonly workspaceMenuAnchors = new Map<number, BrowserBounds>()
  private readonly tabContextMenuWindows = new Map<number, BrowserWindow>()

  constructor(private readonly browserSession: Session) {
    this.browserSession.on('extension-unloaded', (_event, extension) => {
      this.closeExtensionWindows(extension.id)
    })
  }

  async openPopup(
    parent: BrowserWindow,
    extensionId: string,
    extensionUrl: string,
    anchor: BrowserBounds
  ): Promise<void> {
    const url = this.validateExtensionUrl(extensionId, extensionUrl)
    this.validateAnchor(anchor, parent)
    this.closeExtensionMenu(parent)
    if (this.popupWindow && !this.popupWindow.isDestroyed()) {
      if (this.popupExtensionId === extensionId) {
        this.popupWindow.close()
        return
      }
      this.popupWindow.close()
    }

    const popup = new BrowserWindow({
      parent,
      show: false,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      autoHideMenuBar: true,
      backgroundColor: '#ffffff',
      width: 360,
      height: 480,
      webPreferences: {
        session: this.browserSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true
      }
    })
    this.popupWindow = popup
    this.popupExtensionId = extensionId
    this.secureExtensionWindow(popup, extensionId)
    let blurTimer: NodeJS.Timeout | undefined
    const closeOnParentGeometryChange = (): void => {
      if (!popup.isDestroyed()) popup.close()
    }
    parent.on('move', closeOnParentGeometryChange)
    parent.on('resize', closeOnParentGeometryChange)
    popup.on('blur', () => {
      blurTimer = setTimeout(() => {
        if (!popup.isDestroyed() && !popup.isFocused()) popup.close()
      }, 80)
    })
    popup.on('focus', () => {
      if (blurTimer) clearTimeout(blurTimer)
      blurTimer = undefined
    })
    popup.once('closed', () => {
      if (blurTimer) clearTimeout(blurTimer)
      parent.removeListener('move', closeOnParentGeometryChange)
      parent.removeListener('resize', closeOnParentGeometryChange)
      if (this.popupWindow === popup) {
        this.popupWindow = null
        this.popupExtensionId = null
      }
    })

    try {
      await popup.loadURL(url)
      if (popup.isDestroyed()) return
      const measuredSize: unknown = await popup.webContents.executeJavaScript(
        `(() => {
          const root = document.documentElement;
          const body = document.body;
          return {
            width: Math.max(root.scrollWidth, body?.scrollWidth ?? 0, root.clientWidth),
            height: Math.max(root.scrollHeight, body?.scrollHeight ?? 0, root.clientHeight)
          };
        })()`
      )
      const width = isValidPopupSize(measuredSize)
        ? Math.min(800, Math.max(200, Math.ceil(measuredSize.width)))
        : 360
      const height = isValidPopupSize(measuredSize)
        ? Math.min(720, Math.max(100, Math.ceil(measuredSize.height)))
        : 480
      const bounds = this.getPopupBounds(parent, anchor, width, height)
      popup.setContentSize(bounds.width, bounds.height)
      popup.setPosition(bounds.x, bounds.y)
      popup.show()
      popup.focus()
    } catch (error) {
      if (!popup.isDestroyed()) popup.close()
      throw new Error(
        `No se pudo abrir el popup de la extensión: ${error instanceof Error ? error.message : 'falló la carga de su página'}`,
        { cause: error }
      )
    }
  }

  async openExtensionsMenu(
    parent: BrowserWindow,
    currentUrl: string,
    anchor: BrowserBounds
  ): Promise<void> {
    this.validateAnchor(anchor, parent)
    this.closeExtensionMenu(parent)
    this.closeTabGroupMenu(parent)
    this.closeTabContextMenu(parent)

    const menuWindow = new BrowserWindow({
      parent,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      autoHideMenuBar: true,
      backgroundColor: '#00000000',
      width: 360,
      height: 560,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        session: this.browserSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        webSecurity: true
      }
    })
    const ownerId = parent.webContents.id
    this.extensionMenuWindows.set(ownerId, menuWindow)
    const closeOnParentGeometryChange = (): void => {
      if (!menuWindow.isDestroyed()) menuWindow.close()
    }
    parent.on('move', closeOnParentGeometryChange)
    parent.on('resize', closeOnParentGeometryChange)
    menuWindow.on('blur', closeOnParentGeometryChange)
    menuWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    menuWindow.once('closed', () => {
      parent.removeListener('move', closeOnParentGeometryChange)
      parent.removeListener('resize', closeOnParentGeometryChange)
      if (this.extensionMenuWindows.get(ownerId) === menuWindow) {
        this.extensionMenuWindows.delete(ownerId)
      }
    })

    try {
      const bounds = this.getExtensionMenuBounds(parent, anchor)
      menuWindow.setPosition(bounds.x, bounds.y)
      const devUrl = process.env['ELECTRON_RENDERER_URL']
      if (devUrl) {
        const url = new URL(devUrl)
        url.searchParams.set('extension-menu', '1')
        url.searchParams.set('current-url', currentUrl)
        await menuWindow.loadURL(url.toString())
      } else {
        await menuWindow.loadFile(join(__dirname, '../renderer/index.html'), {
          query: { 'extension-menu': '1', 'current-url': currentUrl }
        })
      }
      if (!menuWindow.isDestroyed()) {
        menuWindow.show()
        menuWindow.focus()
      }
    } catch (error) {
      if (!menuWindow.isDestroyed()) menuWindow.close()
      throw new Error(
        `No se pudo abrir el panel de extensiones: ${error instanceof Error ? error.message : 'falló la carga'}`,
        { cause: error }
      )
    }
  }

  closeExtensionMenu(parent: BrowserWindow): void {
    const menuWindow = this.extensionMenuWindows.get(parent.webContents.id)
    if (menuWindow && !menuWindow.isDestroyed()) menuWindow.close()
  }

  async openSiteInfoPopover(
    parent: BrowserWindow,
    tabId: string,
    anchor: BrowserBounds
  ): Promise<void> {
    if (!tabId || tabId.length > 128) {
      throw new Error('El identificador de pestaña del panel del sitio no es válido.')
    }
    this.validateAnchor(anchor, parent)
    const ownerId = parent.webContents.id
    const existing = this.siteInfoWindows.get(ownerId)
    if (existing && !existing.isDestroyed()) {
      existing.close()
      return
    }
    this.closeExtensionMenu(parent)
    this.closeTabGroupMenu(parent)
    this.closeTabContextMenu(parent)

    const bounds = this.getSiteInfoBounds(parent, anchor)
    const siteInfoWindow = new BrowserWindow({
      parent,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      autoHideMenuBar: true,
      backgroundColor: '#00000000',
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        session: this.browserSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        webSecurity: true
      }
    })
    this.siteInfoWindows.set(ownerId, siteInfoWindow)
    const closeOnParentGeometryChange = (): void => {
      if (!siteInfoWindow.isDestroyed()) siteInfoWindow.close()
    }
    parent.on('move', closeOnParentGeometryChange)
    parent.on('resize', closeOnParentGeometryChange)
    siteInfoWindow.on('blur', closeOnParentGeometryChange)
    siteInfoWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    siteInfoWindow.once('closed', () => {
      parent.removeListener('move', closeOnParentGeometryChange)
      parent.removeListener('resize', closeOnParentGeometryChange)
      if (this.siteInfoWindows.get(ownerId) === siteInfoWindow) {
        this.siteInfoWindows.delete(ownerId)
      }
    })

    try {
      const devUrl = process.env['ELECTRON_RENDERER_URL']
      if (devUrl) {
        const url = new URL(devUrl)
        url.searchParams.set('site-info', '1')
        url.searchParams.set('tab-id', tabId)
        await siteInfoWindow.loadURL(url.toString())
      } else {
        await siteInfoWindow.loadFile(join(__dirname, '../renderer/index.html'), {
          query: { 'site-info': '1', 'tab-id': tabId }
        })
      }
      if (!siteInfoWindow.isDestroyed()) {
        siteInfoWindow.show()
        siteInfoWindow.focus()
      }
    } catch (error) {
      if (!siteInfoWindow.isDestroyed()) siteInfoWindow.close()
      throw new Error(
        `No se pudo abrir la información del sitio: ${error instanceof Error ? error.message : 'falló la carga'}`,
        { cause: error }
      )
    }
  }

  closeSiteInfoPopover(parent: BrowserWindow): void {
    const siteInfoWindow = this.siteInfoWindows.get(parent.webContents.id)
    if (siteInfoWindow && !siteInfoWindow.isDestroyed()) siteInfoWindow.close()
  }

  async openTabGroupMenu(
    parent: BrowserWindow,
    groupId: string,
    point: { x: number; y: number }
  ): Promise<void> {
    if (!groupId || groupId.length > 128 || ![point.x, point.y].every(Number.isFinite)) {
      throw new Error('La solicitud para abrir el menú del grupo no es válida.')
    }
    this.closeExtensionMenu(parent)
    this.closeTabGroupMenu(parent)
    this.closeTabContextMenu(parent)

    const bounds = this.getTabGroupMenuBounds(parent, point)
    const menuWindow = new BrowserWindow({
      parent,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      autoHideMenuBar: true,
      backgroundColor: '#00000000',
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        session: this.browserSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        webSecurity: true
      }
    })
    const ownerId = parent.webContents.id
    this.tabGroupMenuWindows.set(ownerId, menuWindow)
    const closeOnParentGeometryChange = (): void => {
      if (!menuWindow.isDestroyed()) menuWindow.close()
    }
    parent.on('move', closeOnParentGeometryChange)
    parent.on('resize', closeOnParentGeometryChange)
    menuWindow.on('blur', closeOnParentGeometryChange)
    menuWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    menuWindow.once('closed', () => {
      parent.removeListener('move', closeOnParentGeometryChange)
      parent.removeListener('resize', closeOnParentGeometryChange)
      if (this.tabGroupMenuWindows.get(ownerId) === menuWindow) {
        this.tabGroupMenuWindows.delete(ownerId)
      }
    })

    try {
      const devUrl = process.env['ELECTRON_RENDERER_URL']
      if (devUrl) {
        const url = new URL(devUrl)
        url.searchParams.set('tab-group-menu', '1')
        url.searchParams.set('group-id', groupId)
        await menuWindow.loadURL(url.toString())
      } else {
        await menuWindow.loadFile(join(__dirname, '../renderer/index.html'), {
          query: { 'tab-group-menu': '1', 'group-id': groupId }
        })
      }
      if (!menuWindow.isDestroyed()) {
        menuWindow.show()
        menuWindow.focus()
      }
    } catch (error) {
      if (!menuWindow.isDestroyed()) menuWindow.close()
      throw new Error(
        `No se pudo abrir el menú del grupo: ${error instanceof Error ? error.message : 'falló la carga'}`,
        { cause: error }
      )
    }
  }

  closeTabGroupMenu(parent: BrowserWindow): void {
    const menuWindow = this.tabGroupMenuWindows.get(parent.webContents.id)
    if (menuWindow && !menuWindow.isDestroyed()) menuWindow.close()
  }

  resizeTabGroupMenu(parent: BrowserWindow, requestedHeight: number): void {
    const menuWindow = this.tabGroupMenuWindows.get(parent.webContents.id)
    if (!menuWindow || menuWindow.isDestroyed()) return

    const bounds = menuWindow.getBounds()
    const workArea = screen.getDisplayNearestPoint({ x: bounds.x, y: bounds.y }).workArea
    const height = Math.min(workArea.height, Math.max(180, Math.ceil(requestedHeight)))
    const y = Math.min(
      Math.max(bounds.y, workArea.y),
      workArea.y + workArea.height - height
    )
    menuWindow.setBounds({ ...bounds, y, height })
  }

  async openWorkspaceMenu(parent: BrowserWindow, anchor: BrowserBounds): Promise<void> {
    this.validateAnchor(anchor, parent)
    const ownerId = parent.webContents.id
    this.closeExtensionMenu(parent)
    this.closeTabGroupMenu(parent)
    this.closeTabContextMenu(parent)
    this.closeWorkspaceMenu(parent)

    const bounds = this.getWorkspaceMenuBounds(parent, anchor)
    this.workspaceMenuAnchors.set(ownerId, anchor)
    const menuWindow = new BrowserWindow({
      parent,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      autoHideMenuBar: true,
      backgroundColor: '#00000000',
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        session: this.browserSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        webSecurity: true
      }
    })
    this.workspaceMenuWindows.set(ownerId, menuWindow)
    const closeOnParentGeometryChange = (): void => {
      if (!menuWindow.isDestroyed()) menuWindow.close()
    }
    parent.on('move', closeOnParentGeometryChange)
    parent.on('resize', closeOnParentGeometryChange)
    menuWindow.on('blur', closeOnParentGeometryChange)
    menuWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    menuWindow.once('closed', () => {
      parent.removeListener('move', closeOnParentGeometryChange)
      parent.removeListener('resize', closeOnParentGeometryChange)
      if (this.workspaceMenuWindows.get(ownerId) === menuWindow) {
        this.workspaceMenuWindows.delete(ownerId)
        this.workspaceMenuAnchors.delete(ownerId)
      }
    })

    try {
      const devUrl = process.env['ELECTRON_RENDERER_URL']
      if (devUrl) {
        const url = new URL(devUrl)
        url.searchParams.set('workspace-menu', '1')
        await menuWindow.loadURL(url.toString())
      } else {
        await menuWindow.loadFile(join(__dirname, '../renderer/index.html'), {
          query: { 'workspace-menu': '1' }
        })
      }
      if (!menuWindow.isDestroyed()) {
        menuWindow.show()
        menuWindow.focus()
      }
    } catch (error) {
      if (!menuWindow.isDestroyed()) menuWindow.close()
      throw new Error(
        `No se pudo abrir el menú de espacios: ${error instanceof Error ? error.message : 'falló la carga'}`,
        { cause: error }
      )
    }
  }

  closeWorkspaceMenu(parent: BrowserWindow): void {
    const menuWindow = this.workspaceMenuWindows.get(parent.webContents.id)
    if (menuWindow && !menuWindow.isDestroyed()) menuWindow.close()
  }

  resizeWorkspaceMenu(parent: BrowserWindow, requestedHeight: number): void {
    const ownerId = parent.webContents.id
    const menuWindow = this.workspaceMenuWindows.get(ownerId)
    if (!menuWindow || menuWindow.isDestroyed()) return
    const anchor = this.workspaceMenuAnchors.get(ownerId)
    if (!anchor) return
    menuWindow.setBounds(this.getWorkspaceMenuBounds(parent, anchor, requestedHeight))
  }

  async openTabContextMenu(
    parent: BrowserWindow,
    tabId: string,
    point: { x: number; y: number }
  ): Promise<void> {
    if (!tabId || tabId.length > 128 || ![point.x, point.y].every(Number.isFinite)) {
      throw new Error('La solicitud para abrir el menú de pestaña no es válida.')
    }
    this.closeExtensionMenu(parent)
    this.closeTabGroupMenu(parent)
    this.closeTabContextMenu(parent)

    const bounds = this.getTabGroupMenuBounds(parent, point, 280, 580)
    const menuWindow = new BrowserWindow({
      parent,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      autoHideMenuBar: true,
      backgroundColor: '#00000000',
      width: bounds.width,
      height: bounds.height,
      x: bounds.x,
      y: bounds.y,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        session: this.browserSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        webSecurity: true
      }
    })
    const ownerId = parent.webContents.id
    this.tabContextMenuWindows.set(ownerId, menuWindow)
    const closeOnParentGeometryChange = (): void => {
      if (!menuWindow.isDestroyed()) menuWindow.close()
    }
    parent.on('move', closeOnParentGeometryChange)
    parent.on('resize', closeOnParentGeometryChange)
    menuWindow.on('blur', closeOnParentGeometryChange)
    menuWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    menuWindow.once('closed', () => {
      parent.removeListener('move', closeOnParentGeometryChange)
      parent.removeListener('resize', closeOnParentGeometryChange)
      if (this.tabContextMenuWindows.get(ownerId) === menuWindow) {
        this.tabContextMenuWindows.delete(ownerId)
      }
    })

    try {
      const devUrl = process.env['ELECTRON_RENDERER_URL']
      if (devUrl) {
        const url = new URL(devUrl)
        url.searchParams.set('tab-context-menu', '1')
        url.searchParams.set('tab-id', tabId)
        await menuWindow.loadURL(url.toString())
      } else {
        await menuWindow.loadFile(join(__dirname, '../renderer/index.html'), {
          query: { 'tab-context-menu': '1', 'tab-id': tabId }
        })
      }
      if (!menuWindow.isDestroyed()) {
        menuWindow.show()
        menuWindow.focus()
      }
    } catch (error) {
      if (!menuWindow.isDestroyed()) menuWindow.close()
      throw new Error(
        `No se pudo abrir el menú de pestaña: ${error instanceof Error ? error.message : 'falló la carga'}`,
        { cause: error }
      )
    }
  }

  closeTabContextMenu(parent: BrowserWindow): void {
    const menuWindow = this.tabContextMenuWindows.get(parent.webContents.id)
    if (menuWindow && !menuWindow.isDestroyed()) menuWindow.close()
  }

  async openOptionsPage(
    parent: BrowserWindow,
    extensionId: string,
    extensionUrl: string
  ): Promise<void> {
    const url = this.validateExtensionUrl(extensionId, extensionUrl)
    this.closeExtensionMenu(parent)
    const existing = this.optionsWindows.get(extensionId)
    if (existing && !existing.isDestroyed()) {
      existing.focus()
      return
    }

    const optionsWindow = new BrowserWindow({
      parent,
      show: false,
      width: 900,
      height: 700,
      minWidth: 480,
      minHeight: 360,
      autoHideMenuBar: true,
      webPreferences: {
        session: this.browserSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        webSecurity: true
      }
    })
    this.optionsWindows.set(extensionId, optionsWindow)
    this.secureExtensionWindow(optionsWindow, extensionId)
    optionsWindow.once('closed', () => {
      if (this.optionsWindows.get(extensionId) === optionsWindow) {
        this.optionsWindows.delete(extensionId)
      }
    })
    try {
      await optionsWindow.loadURL(url)
      if (!optionsWindow.isDestroyed()) optionsWindow.show()
    } catch (error) {
      if (!optionsWindow.isDestroyed()) optionsWindow.close()
      throw new Error(
        `No se pudo abrir la página de opciones de la extensión: ${error instanceof Error ? error.message : 'falló la carga'}`,
        { cause: error }
      )
    }
  }

  private validateExtensionUrl(extensionId: string, extensionUrl: string): string {
    if (!extensionIdPattern.test(extensionId)) {
      throw new Error('El identificador de extensión no es válido.')
    }
    let url: URL
    try {
      url = new URL(extensionUrl)
    } catch {
      throw new Error('La URL de la página de extensión no es válida.')
    }
    if (
      url.protocol !== 'chrome-extension:' ||
      url.hostname !== extensionId ||
      url.username ||
      url.password ||
      url.port
    ) {
      throw new Error('La página solicitada no pertenece a esta extensión.')
    }
    return url.toString()
  }

  private validateAnchor(anchor: BrowserBounds, parent: BrowserWindow): void {
    if (
      !anchor ||
      ![anchor.x, anchor.y, anchor.width, anchor.height].every(Number.isFinite) ||
      anchor.x < 0 ||
      anchor.y < 0 ||
      anchor.width <= 0 ||
      anchor.height <= 0 ||
      anchor.x > parent.getContentSize()[0] ||
      anchor.y > parent.getContentSize()[1]
    ) {
      throw new Error('La posición del popup no es válida.')
    }
  }

  private getPopupBounds(
    parent: BrowserWindow,
    anchor: BrowserBounds,
    width: number,
    height: number
  ): { x: number; y: number; width: number; height: number } {
    const parentBounds = parent.getBounds()
    const requestedPoint = {
      x: parentBounds.x + anchor.x + anchor.width,
      y: parentBounds.y + anchor.y + anchor.height
    }
    const workArea = screen.getDisplayNearestPoint(requestedPoint).workArea
    const boundedWidth = Math.min(width, workArea.width)
    const boundedHeight = Math.min(height, workArea.height)
    const x = Math.min(
      Math.max(workArea.x, requestedPoint.x - boundedWidth),
      workArea.x + workArea.width - boundedWidth
    )
    const y = Math.min(
      Math.max(workArea.y, requestedPoint.y),
      workArea.y + workArea.height - boundedHeight
    )
    return { x: Math.round(x), y: Math.round(y), width: boundedWidth, height: boundedHeight }
  }

  private getExtensionMenuBounds(
    parent: BrowserWindow,
    anchor: BrowserBounds
  ): { x: number; y: number } {
    const parentBounds = parent.getBounds()
    const requestedPoint = {
      x: parentBounds.x + anchor.x + anchor.width,
      y: parentBounds.y + anchor.y + anchor.height + 8
    }
    const workArea = screen.getDisplayNearestPoint(requestedPoint).workArea
    const width = Math.min(360, workArea.width)
    const height = Math.min(560, workArea.height)
    return {
      x: Math.round(
        Math.min(
          Math.max(workArea.x, requestedPoint.x - width),
          workArea.x + workArea.width - width
        )
      ),
      y: Math.round(
        Math.min(Math.max(workArea.y, requestedPoint.y), workArea.y + workArea.height - height)
      )
    }
  }

  private getSiteInfoBounds(
    parent: BrowserWindow,
    anchor: BrowserBounds
  ): { x: number; y: number; width: number; height: number } {
    const parentBounds = parent.getBounds()
    const requestedPoint = {
      x: parentBounds.x + anchor.x,
      y: parentBounds.y + anchor.y + anchor.height + 8
    }
    const workArea = screen.getDisplayNearestPoint(requestedPoint).workArea
    const width = Math.min(380, workArea.width)
    const height = Math.min(640, workArea.height)
    return {
      x: Math.round(
        Math.min(Math.max(workArea.x, requestedPoint.x), workArea.x + workArea.width - width)
      ),
      y: Math.round(
        Math.min(Math.max(workArea.y, requestedPoint.y), workArea.y + workArea.height - height)
      ),
      width,
      height
    }
  }

  private getTabGroupMenuBounds(
    parent: BrowserWindow,
    point: { x: number; y: number },
    requestedWidth = 280,
    requestedHeight = 310
  ): { x: number; y: number; width: number; height: number } {
    const parentBounds = parent.getBounds()
    const requestedPoint = {
      x: parentBounds.x + point.x,
      y: parentBounds.y + point.y
    }
    const workArea = screen.getDisplayNearestPoint(requestedPoint).workArea
    const width = Math.min(requestedWidth, workArea.width)
    const height = Math.min(requestedHeight, workArea.height)
    return {
      x: Math.round(
        Math.min(Math.max(workArea.x, requestedPoint.x), workArea.x + workArea.width - width)
      ),
      y: Math.round(
        Math.min(Math.max(workArea.y, requestedPoint.y), workArea.y + workArea.height - height)
      ),
      width,
      height
    }
  }

  private getWorkspaceMenuBounds(
    parent: BrowserWindow,
    anchor: BrowserBounds,
    requestedHeight = 220
  ): { x: number; y: number; width: number; height: number } {
    const parentBounds = parent.getContentBounds()
    const width = Math.max(1, Math.min(300, parentBounds.width))
    const desiredHeight = Math.max(1, Math.min(480, parentBounds.height, Math.ceil(requestedHeight)))
    const anchorTop = parentBounds.y + anchor.y
    const belowY = anchorTop + anchor.height + 5
    const belowSpace = Math.max(0, parentBounds.y + parentBounds.height - belowY)
    const aboveSpace = Math.max(0, anchorTop - parentBounds.y - 5)
    const openAbove = belowSpace < desiredHeight && aboveSpace > belowSpace
    const height = Math.max(
      1,
      Math.min(desiredHeight, openAbove ? aboveSpace : belowSpace)
    )
    const x = Math.min(
      Math.max(parentBounds.x, parentBounds.x + anchor.x),
      parentBounds.x + parentBounds.width - width
    )
    const y = openAbove ? anchorTop - height - 5 : belowY
    return {
      x: Math.round(x),
      y: Math.round(y),
      width,
      height
    }
  }

  private secureExtensionWindow(window: BrowserWindow, extensionId: string): void {
    const isAllowedUrl = (value: string): boolean => {
      try {
        const url = new URL(value)
        return (
          url.protocol === 'chrome-extension:' &&
          url.hostname === extensionId &&
          !url.username &&
          !url.password &&
          !url.port
        )
      } catch {
        return false
      }
    }
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    window.webContents.on('will-navigate', (event, url) => {
      if (!isAllowedUrl(url)) event.preventDefault()
    })
    window.webContents.on('will-redirect', (event, url) => {
      if (!isAllowedUrl(url)) event.preventDefault()
    })
  }

  private closeExtensionWindows(extensionId: string): void {
    if (
      this.popupExtensionId === extensionId &&
      this.popupWindow &&
      !this.popupWindow.isDestroyed()
    ) {
      this.popupWindow.close()
    }
    const optionsWindow = this.optionsWindows.get(extensionId)
    if (optionsWindow && !optionsWindow.isDestroyed()) optionsWindow.close()
  }
}
