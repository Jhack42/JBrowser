import { app, net, safeStorage, shell } from 'electron'
import { createHash, randomBytes, randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'fs'
import { join } from 'path'
import type {
  BrowserDevicePlatform,
  ElectronAuthUpdate,
  ElectronAuthUser,
  ElectronRegistrationResult,
  BrowserWorkspace,
  BrowserWorkspaceInput,
  BrowserWorkspaceSnapshot,
  BrowserSearchSuggestion,
  SavedTabGroup,
  SavedTabGroupTab,
  TabGroupColor
} from '../../preload/types'

const AUTH_API_ORIGIN = 'https://jbrowser.jakdev.com'
const GOOGLE_AUTH_ORIGIN = 'https://accounts.google.com'
const AUTH_SESSION_FILENAME = 'jbrowser-auth.enc'
const OAUTH_CODE_TTL_MS = 10 * 60 * 1000

interface StoredSession {
  token: string
  user: ElectronAuthUser
}

interface PendingGoogleLogin {
  verifier: string
  expiresAt: number
}

export interface BrowserHistoryDeviceInfo {
  installationId: string
  deviceName: string
  platform: 'windows' | 'macos' | 'linux'
  osVersion: string
  appVersion: string
  locale: string
  timezoneId: string
}

export interface BrowserHistorySyncEvent {
  device: BrowserHistoryDeviceInfo
  sessionId: string
  windowId: string
  tabId: string | null
  previousTabId: string | null
  tabSortOrder: number | null
  tabTitle: string | null
  eventId: string
  eventType: string
  interactionType: string | null
  targetType: string | null
  pageUrl: string | null
  pageTitle: string | null
  destinationUrl: string | null
  navigationSource: 'manual' | 'automatic' | null
  occurredAt: string
  utcOffsetMinutes: number
}

export interface BrowserTabGroupsSyncRequest {
  installationId: string
  sessionId: string
  windowId: string
  workspaceWindowId: string
  workspaceId: string | null
  groups: Array<{
    id: string
    title: string
    color: TabGroupColor
    sortOrder: number
    collapsed: boolean
    saved: boolean
  }>
  tabs: Array<{
    id: string
    groupId: string | null
    url: string
    title: string
    sortOrder: number
    active: boolean
    closed: boolean
  }>
}

export interface RemoteHistoryDevice {
  id: string
  name: string
  lastSeenAt: string
  platform: BrowserDevicePlatform
}

export interface RemoteHistoryEvent {
  id: string
  sessionId: string
  tabId: string | null
  previousTabId?: string | null
  tabSortOrder: number | null
  tabTitle: string | null
  type: string
  interactionType: string | null
  targetType: string | null
  url: string | null
  title: string | null
  destinationUrl: string | null
  navigationSource: 'manual' | 'automatic' | null
  occurredAt: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isTabGroupColor(value: unknown): value is TabGroupColor {
  return (
    value === 'gray' ||
    value === 'blue' ||
    value === 'red' ||
    value === 'yellow' ||
    value === 'green' ||
    value === 'pink' ||
    value === 'purple' ||
    value === 'cyan'
  )
}

function isBrowserDevicePlatform(value: unknown): value is BrowserDevicePlatform {
  return (
    value === 'windows' ||
    value === 'macos' ||
    value === 'linux' ||
    value === 'android'
  )
}

function parseUser(value: unknown): ElectronAuthUser {
  if (
    !isRecord(value) ||
    typeof value.id !== 'number' ||
    typeof value.nombreUsuario !== 'string' ||
    typeof value.correo !== 'string' ||
    !Array.isArray(value.roles) ||
    !value.roles.every((role) => typeof role === 'string')
  ) {
    throw new Error('El servidor devolvió un perfil de usuario inválido.')
  }
  return {
    id: value.id,
    nombreUsuario: value.nombreUsuario,
    correo: value.correo,
    nombre: typeof value.nombre === 'string' ? value.nombre : null,
    apellido: typeof value.apellido === 'string' ? value.apellido : null,
    correoVerificado: value.correoVerificado === true,
    roles: value.roles
  }
}

function requiredString(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value) {
    throw new Error(`El servidor no devolvió ${name}.`)
  }
  return value
}

export class ElectronAuthService {
  private readonly sessionPath = join(app.getPath('userData'), AUTH_SESSION_FILENAME)
  private sessionLoaded = false
  private storedSession: StoredSession | null = null
  private pendingGoogleLogin: PendingGoogleLogin | null = null

  getUser(): ElectronAuthUser | null {
    this.loadStoredSession()
    return this.storedSession ? { ...this.storedSession.user } : null
  }

  async signIn(email: string, password: string): Promise<ElectronAuthUser> {
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      throw new Error('Escribe tu correo y contraseña.')
    }
    const response = await this.requestJson('/api/electron/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), password })
    })
    const session = {
      token: requiredString(response.token, 'el token de sesión'),
      user: parseUser(response.user)
    }
    await this.storeSessionOrRevoke(session)
    return { ...session.user }
  }

  async register(
    username: string,
    email: string,
    password: string,
    terms: boolean
  ): Promise<ElectronRegistrationResult> {
    const normalizedUsername = typeof username === 'string' ? username.trim() : ''
    const normalizedEmail = typeof email === 'string' ? email.trim() : ''
    if (!/^[a-zA-Z0-9_]{3,50}$/.test(normalizedUsername)) {
      throw new Error('El nombre debe tener entre 3 y 50 letras, números o guiones bajos.')
    }
    if (!normalizedEmail || normalizedEmail.length > 320) {
      throw new Error('Escribe un correo electrónico válido.')
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 100) {
      throw new Error('La contraseña debe tener entre 6 y 100 caracteres.')
    }
    if (terms !== true) {
      throw new Error('Debes aceptar los términos y condiciones.')
    }
    const response = await this.requestJson('/api/electron/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: normalizedUsername,
        email: normalizedEmail,
        password,
        terms
      })
    })
    if (typeof response.emailSent !== 'boolean') {
      throw new Error('El servidor no confirmó el estado del correo de verificación.')
    }
    return {
      message: requiredString(response.message, 'el resultado del registro'),
      emailSent: response.emailSent
    }
  }

  async resendVerification(email: string): Promise<ElectronRegistrationResult> {
    if (typeof email !== 'string' || !email.trim() || email.length > 320) {
      throw new Error('Escribe el correo con el que creaste tu cuenta.')
    }
    const response = await this.requestJson('/api/electron/auth/resend-verification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim() })
    })
    if (typeof response.emailSent !== 'boolean') {
      throw new Error('El servidor no confirmó el estado del correo de verificación.')
    }
    return {
      message: requiredString(response.message, 'la confirmación del reenvío'),
      emailSent: response.emailSent
    }
  }

  async verifyEmailCode(email: string, code: string): Promise<string> {
    if (typeof email !== 'string' || !email.trim() || email.length > 320) {
      throw new Error('Escribe el correo con el que creaste tu cuenta.')
    }
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      throw new Error('Escribe el código de verificación de seis dígitos.')
    }
    const response = await this.requestJson('/api/electron/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email.trim(), code })
    })
    return requiredString(response.message, 'la confirmación del correo')
  }

  async beginGoogleSignIn(): Promise<void> {
    const verifier = randomBytes(32).toString('base64url')
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    const redirect = new URL('/api/electron/auth/google/redirect', AUTH_API_ORIGIN)
    redirect.searchParams.set('code_challenge', challenge)
    const response = await this.requestJson(redirect.toString(), { method: 'GET' })
    const authUrl = requiredString(response.redirect_url, 'la dirección de Google')
    const parsedAuthUrl = new URL(authUrl)
    if (
      parsedAuthUrl.protocol !== 'https:' ||
      parsedAuthUrl.origin !== GOOGLE_AUTH_ORIGIN ||
      parsedAuthUrl.pathname !== '/o/oauth2/v2/auth'
    ) {
      throw new Error('El servidor devolvió una dirección de inicio de sesión insegura.')
    }

    this.pendingGoogleLogin = { verifier, expiresAt: Date.now() + OAUTH_CODE_TTL_MS }
    try {
      await shell.openExternal(parsedAuthUrl.toString())
    } catch (error) {
      this.pendingGoogleLogin = null
      throw new Error('No se pudo abrir el navegador para iniciar sesión con Google.', {
        cause: error
      })
    }
  }

  async completeGoogleSignIn(callbackUrl: string): Promise<ElectronAuthUpdate> {
    if (callbackUrl.length > 8192) {
      throw new Error('El enlace de retorno de JBrowser no es válido.')
    }
    const callback = new URL(callbackUrl)
    if (
      callback.protocol !== 'jbrowser:' ||
      callback.hostname !== 'auth' ||
      callback.pathname !== '/callback' ||
      callback.username ||
      callback.password ||
      callback.port ||
      callback.hash ||
      callback.searchParams.size !== 1 ||
      (callback.searchParams.getAll('code').length !== 1 &&
        callback.searchParams.getAll('error').length !== 1)
    ) {
      throw new Error('El enlace de retorno de JBrowser no es válido.')
    }

    const error = callback.searchParams.get('error')
    if (error !== null) {
      this.pendingGoogleLogin = null
      return { user: this.getUser(), error: 'No se pudo completar el inicio de sesión con Google.' }
    }

    const code = callback.searchParams.get('code')
    const pending = this.pendingGoogleLogin
    this.pendingGoogleLogin = null
    if (!code || code.length > 4096 || !pending || pending.expiresAt <= Date.now()) {
      throw new Error('El código de Google expiró. Vuelve a intentarlo desde JBrowser.')
    }

    const response = await this.requestJson('/api/electron/auth/google/exchange', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: pending.verifier })
    })
    const session = {
      token: requiredString(response.token, 'el token de sesión'),
      user: parseUser(response.user)
    }
    await this.storeSessionOrRevoke(session)
    return { user: { ...session.user } }
  }

  async signOut(): Promise<void> {
    this.loadStoredSession()
    if (!this.storedSession) return
    try {
      await this.requestJson('/api/electron/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.storedSession.token}` }
      })
    } catch (error) {
      this.clearStoredSession()
      throw new Error(
        'La sesión se cerró en este dispositivo, pero no se pudo revocar en el servidor.',
        { cause: error }
      )
    }
    this.clearStoredSession()
  }

  async recordHistoryEvent(event: BrowserHistorySyncEvent): Promise<boolean> {
    const response = await this.authenticatedRequest('/api/electron/history/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event)
    })
    return response !== null
  }

  async syncTabGroups(snapshot: BrowserTabGroupsSyncRequest): Promise<boolean> {
    const response = await this.authenticatedRequest('/api/electron/tabs/groups/sync', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot)
    })
    return response !== null
  }

  async getWorkspaces(): Promise<BrowserWorkspace[]> {
    const response = await this.authenticatedRequest('/api/electron/workspaces', {
      method: 'GET'
    })
    if (!response || !Array.isArray(response.workspaces)) {
      throw new Error('Inicia sesión para cargar los espacios de tu cuenta.')
    }
    return response.workspaces.map((value): BrowserWorkspace => {
      if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        typeof value.name !== 'string' ||
        typeof value.color !== 'string' ||
        typeof value.themeId !== 'string' ||
        typeof value.sortOrder !== 'number' ||
        !Number.isInteger(value.sortOrder) ||
        typeof value.isDefault !== 'boolean' ||
        typeof value.revision !== 'number'
      ) {
        throw new Error('El servidor devolvió un espacio no válido.')
      }
      return {
        id: value.id,
        name: value.name,
        color: value.color,
        themeId: value.themeId,
        sortOrder: value.sortOrder,
        isDefault: value.isDefault,
        revision: value.revision
      }
    })
  }

  async createWorkspace(workspace: BrowserWorkspaceInput): Promise<BrowserWorkspace> {
    const response = await this.authenticatedRequest('/api/electron/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workspace)
    })
    return this.parseWorkspaceResponse(response)
  }

  async updateWorkspace(
    id: string,
    workspace: BrowserWorkspaceInput
  ): Promise<BrowserWorkspace> {
    if (!id) throw new Error('El identificador del espacio no es válido.')
    const response = await this.authenticatedRequest(
      `/api/electron/workspaces/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(workspace)
      }
    )
    return this.parseWorkspaceResponse(response)
  }

  async deleteWorkspace(id: string): Promise<void> {
    if (!id) throw new Error('El identificador del espacio no es válido.')
    const response = await this.authenticatedRequest(
      `/api/electron/workspaces/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    )
    if (!response) throw new Error('Inicia sesión para eliminar un espacio.')
  }

  async getWorkspaceSnapshot(id: string): Promise<BrowserWorkspaceSnapshot | null> {
    if (!id) throw new Error('El identificador del espacio no es válido.')
    const response = await this.authenticatedRequest(
      `/api/electron/workspaces/${encodeURIComponent(id)}/tabs`,
      { method: 'GET' }
    )
    if (!response) throw new Error('Inicia sesión para cargar las pestañas del espacio.')
    const snapshot = response.snapshot
    if (
      !isRecord(snapshot) ||
      !Array.isArray(snapshot.tabs) ||
      !Array.isArray(snapshot.groups) ||
      typeof snapshot.activeTabId !== 'string'
    ) {
      throw new Error('El servidor devolvió un estado de espacio no válido.')
    }
    const tabs = snapshot.tabs.map((value) => {
      if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        typeof value.title !== 'string' ||
        typeof value.url !== 'string' ||
        typeof value.favicon !== 'string' ||
        typeof value.loading !== 'boolean' ||
        typeof value.canGoBack !== 'boolean' ||
        typeof value.canGoForward !== 'boolean' ||
        typeof value.audioPlaying !== 'boolean' ||
        typeof value.audioMuted !== 'boolean' ||
        (value.groupId !== null && typeof value.groupId !== 'string')
      ) {
        throw new Error('El servidor devolvió una pestaña del espacio no válida.')
      }
      return {
        id: value.id,
        title: value.title,
        url: value.url,
        favicon: value.favicon,
        loading: value.loading,
        canGoBack: value.canGoBack,
        canGoForward: value.canGoForward,
        audioPlaying: value.audioPlaying,
        audioMuted: value.audioMuted,
        ...(typeof value.groupId === 'string' ? { groupId: value.groupId } : {})
      }
    })
    const groups = snapshot.groups.map((value) => {
      if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        typeof value.title !== 'string' ||
        !isTabGroupColor(value.color) ||
        typeof value.collapsed !== 'boolean' ||
        !Array.isArray(value.tabIds) ||
        !value.tabIds.every((tabId) => typeof tabId === 'string')
      ) {
        throw new Error('El servidor devolvió un grupo del espacio no válido.')
      }
      return {
        id: value.id,
        title: value.title,
        color: value.color,
        collapsed: value.collapsed,
        tabIds: value.tabIds
      }
    })
    return { tabs, groups, activeTabId: snapshot.activeTabId }
  }

  private parseWorkspaceResponse(
    response: Record<string, unknown> | null
  ): BrowserWorkspace {
    const value = response?.workspace
    if (
      !isRecord(value) ||
      typeof value.id !== 'string' ||
      typeof value.name !== 'string' ||
      typeof value.color !== 'string' ||
      typeof value.themeId !== 'string' ||
      typeof value.sortOrder !== 'number' ||
      !Number.isInteger(value.sortOrder) ||
      typeof value.isDefault !== 'boolean' ||
      typeof value.revision !== 'number'
    ) {
      throw new Error('El servidor devolvió un espacio no válido.')
    }
    return {
      id: value.id,
      name: value.name,
      color: value.color,
      themeId: value.themeId,
      sortOrder: value.sortOrder,
      isDefault: value.isDefault,
      revision: value.revision
    }
  }

  async getSavedTabGroups(): Promise<SavedTabGroup[] | null> {
    const response = await this.authenticatedRequest('/api/electron/tabs/groups/saved', {
      method: 'GET'
    })
    if (!response) return null
    if (!Array.isArray(response.groups)) {
      throw new Error('El servidor no devolvió la lista de grupos guardados.')
    }

    return response.groups.map((value): SavedTabGroup => {
      if (
        !isRecord(value) ||
        typeof value.id !== 'string' ||
        typeof value.title !== 'string' ||
        !isTabGroupColor(value.color) ||
        typeof value.collapsed !== 'boolean' ||
        typeof value.sortOrder !== 'number' ||
        !Number.isInteger(value.sortOrder) ||
        !Array.isArray(value.tabs)
      ) {
        throw new Error('El servidor devolvió un grupo guardado no válido.')
      }
      const tabs = value.tabs.map((tab): SavedTabGroupTab => {
        if (
          !isRecord(tab) ||
          typeof tab.id !== 'string' ||
          typeof tab.url !== 'string' ||
          typeof tab.title !== 'string' ||
          typeof tab.sortOrder !== 'number' ||
          !Number.isInteger(tab.sortOrder)
        ) {
          throw new Error('El servidor devolvió una pestaña guardada no válida.')
        }
        return {
          id: tab.id,
          url: tab.url,
          title: tab.title,
          sortOrder: tab.sortOrder
        }
      })
      if (tabs.length === 0) {
        throw new Error('El servidor devolvió un grupo guardado sin pestañas.')
      }
      return {
        id: value.id,
        title: value.title,
        color: value.color,
        collapsed: value.collapsed,
        sortOrder: value.sortOrder,
        tabs
      }
    })
  }

  async deleteSavedTabGroup(groupId: string): Promise<boolean> {
    if (typeof groupId !== 'string' || !groupId) {
      throw new Error('El identificador del grupo no es válido.')
    }
    const response = await this.authenticatedRequest(
      `/api/electron/tabs/groups/saved/${encodeURIComponent(groupId)}`,
      { method: 'DELETE' }
    )
    return response !== null
  }

  async registerHistoryDevice(
    device: BrowserHistoryDeviceInfo,
    enabled: boolean
  ): Promise<void> {
    const registered = await this.authenticatedRequest('/api/electron/history/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(device)
    })
    if (!registered) throw new Error('Inicia sesión para registrar este dispositivo en JBrowser.')
    const tracking = await this.authenticatedRequest('/api/electron/history/devices/tracking', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ installationId: device.installationId, enabled })
    })
    if (!tracking) throw new Error('No se pudo asociar la preferencia de historial al dispositivo.')
  }

  async getHistoryDevices(): Promise<RemoteHistoryDevice[] | null> {
    const response = await this.authenticatedRequest('/api/electron/history/devices', {
      method: 'GET'
    })
    if (!response || !Array.isArray(response.devices)) return null
    return response.devices.flatMap((device) =>
      isRecord(device) &&
      typeof device.id === 'string' &&
      typeof device.name === 'string' &&
      typeof device.lastSeenAt === 'string'
        ? [
            {
              id: device.id,
              name: device.name,
              lastSeenAt: device.lastSeenAt,
              platform: isBrowserDevicePlatform(device.platform) ? device.platform : 'unknown'
            }

          ]
        : []
    )
  }

  async getSearchSuggestions(query: string, limit: number): Promise<BrowserSearchSuggestion[]> {
    const response = await this.authenticatedRequest(
      `/api/app/suggestions?q=${encodeURIComponent(query)}&limit=${limit}`,
      { method: 'GET' }
    )
    if (!response || !Array.isArray(response.suggestions)) return []
    return response.suggestions.flatMap((suggestion) =>
      isRecord(suggestion) &&
      typeof suggestion.url === 'string' &&
      typeof suggestion.title === 'string' &&
      typeof suggestion.visitedAt === 'string'
        ? [
            {
              url: suggestion.url,
              title: suggestion.title,
              visitedAt: suggestion.visitedAt
            }
          ]
        : []
    )
  }

  async getHistoryTimeline(installationId: string): Promise<RemoteHistoryEvent[] | null> {
    const response = await this.authenticatedRequest(
      `/api/electron/history/timeline?installationId=${encodeURIComponent(installationId)}`,
      { method: 'GET' }
    )
    if (!response || !Array.isArray(response.events)) return null
    return response.events.flatMap((event) =>
      isRecord(event) &&
      typeof event.id === 'string' &&
      typeof event.sessionId === 'string' &&
      typeof event.type === 'string' &&
      typeof event.occurredAt === 'string'
        ? [
            {
              id: event.id,
              sessionId: event.sessionId,
              tabId: typeof event.tabId === 'string' ? event.tabId : null,
              previousTabId: typeof event.previousTabId === 'string' ? event.previousTabId : null,
              tabSortOrder: typeof event.tabSortOrder === 'number' ? event.tabSortOrder : null,
              tabTitle: typeof event.tabTitle === 'string' ? event.tabTitle : null,
              type: event.type,
              interactionType:
                typeof event.interactionType === 'string' ? event.interactionType : null,
              targetType: typeof event.targetType === 'string' ? event.targetType : null,
              url: typeof event.url === 'string' ? event.url : null,
              title: typeof event.title === 'string' ? event.title : null,
              destinationUrl:
                typeof event.destinationUrl === 'string' ? event.destinationUrl : null,
              navigationSource:
                event.navigationSource === 'manual' || event.navigationSource === 'automatic'
                  ? event.navigationSource
                  : null,
              occurredAt: event.occurredAt
            }
          ]
        : []
    )
  }

  async clearHistoryTimeline(installationId: string): Promise<boolean> {
    const response = await this.authenticatedRequest(
      `/api/electron/history/timeline?installationId=${encodeURIComponent(installationId)}`,
      { method: 'DELETE' }
    )
    return response !== null
  }

  private async authenticatedRequest(
    path: string,
    init: { method: string; headers?: Record<string, string>; body?: string }
  ): Promise<Record<string, unknown> | null> {
    this.loadStoredSession()
    if (!this.storedSession) return null
    return this.requestJson(path, {
      ...init,
      headers: {
        ...init.headers,
        Authorization: `Bearer ${this.storedSession.token}`
      }
    })
  }

  private async requestJson(
    path: string,
    init: { method: string; headers?: Record<string, string>; body?: string }
  ): Promise<Record<string, unknown>> {
    const url = new URL(path, AUTH_API_ORIGIN)
    if (url.origin !== AUTH_API_ORIGIN || url.protocol !== 'https:') {
      throw new Error('La dirección del servicio de autenticación no es válida.')
    }
    let response: Response
    try {
      response = await net.fetch(url.toString(), {
        method: init.method,
        headers: { Accept: 'application/json', ...init.headers },
        body: init.body
      })
    } catch (error) {
      throw new Error(
        `No se pudo conectar con el servidor de JBrowser: ${init.method} ${url.toString()}`,
        { cause: error }
      )
    }

    const text = await response.text()
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch (error) {
      throw new Error(
        `El servidor de JBrowser devolvió una respuesta inválida: ${init.method} ${url.toString()} (HTTP ${response.status}).`,
        {
          cause: error
        }
      )
    }
    if (!isRecord(body)) {
      throw new Error(
        `El servidor de JBrowser devolvió una respuesta inválida (HTTP ${response.status}).`
      )
    }
    if (!response.ok || body.success === false) {
      const message =
        typeof body.message === 'string' ? body.message : 'No se pudo completar la solicitud.'
      const errors = isRecord(body.errors) ? JSON.stringify(body.errors) : undefined
      throw new Error(
        `${message}: ${init.method} ${url.toString()} (HTTP ${response.status})${errors ? ` Detalles: ${errors}` : ''}`
      )
    }
    return body
  }

  private loadStoredSession(): void {
    if (this.sessionLoaded) return
    if (!existsSync(this.sessionPath)) {
      this.sessionLoaded = true
      return
    }
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('El almacenamiento cifrado del sistema no está disponible.')
    }
    try {
      const parsed: unknown = JSON.parse(safeStorage.decryptString(readFileSync(this.sessionPath)))
      if (
        !isRecord(parsed) ||
        typeof parsed.token !== 'string' ||
        !parsed.token ||
        !isRecord(parsed.user)
      ) {
        throw new Error('El archivo de sesión de JBrowser no tiene un formato válido.')
      }
      this.storedSession = { token: parsed.token, user: parseUser(parsed.user) }
      this.sessionLoaded = true
    } catch (error) {
      throw new Error('No se pudo leer la sesión cifrada de JBrowser.', { cause: error })
    }
  }

  private storeSession(session: StoredSession): void {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('El almacenamiento cifrado del sistema no está disponible.')
    }
    const userDataPath = app.getPath('userData')
    mkdirSync(userDataPath, { recursive: true })
    const temporaryPath = join(userDataPath, `jbrowser-auth-${randomUUID()}.tmp`)
    try {
      writeFileSync(temporaryPath, safeStorage.encryptString(JSON.stringify(session)), {
        mode: 0o600,
        flag: 'wx'
      })
      renameSync(temporaryPath, this.sessionPath)
    } catch (error) {
      if (existsSync(temporaryPath)) unlinkSync(temporaryPath)
      throw new Error('No se pudo guardar la sesión cifrada de JBrowser.', { cause: error })
    }
    this.storedSession = session
    this.sessionLoaded = true
  }

  private async storeSessionOrRevoke(session: StoredSession): Promise<void> {
    try {
      this.storeSession(session)
    } catch (storageError) {
      try {
        await this.requestJson('/api/electron/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.token}` }
        })
      } catch (revokeError) {
        throw new AggregateError(
          [storageError, revokeError],
          'No se pudo guardar la sesión local ni revocar la sesión del servidor.',
          { cause: revokeError }
        )
      }
      throw storageError
    }
  }

  private clearStoredSession(): void {
    this.loadStoredSession()
    if (existsSync(this.sessionPath)) unlinkSync(this.sessionPath)
    this.storedSession = null
    this.sessionLoaded = true
  }
}
