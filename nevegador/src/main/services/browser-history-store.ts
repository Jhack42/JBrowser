import { randomUUID } from 'crypto'
import { mkdirSync } from 'fs'
import { dirname } from 'path'
import { DatabaseSync } from 'node:sqlite'
import type {
  BrowserActivityEvent,
  BrowserActivityType,
  BrowserDevice,
  BrowserHistoryItem
} from '../../preload/types'

export interface BrowserHistoryVisit {
  id: string
  title: string
  url: string
  domain: string
  faviconUrl: string | null
  faviconFallbackUrl: string | null
  visitedAt: number
  tabId?: string | null
  sessionId?: string | null
}

export interface BrowserHistoryPage {
  visits: BrowserHistoryVisit[]
  hasMore: boolean
}

export interface BrowserActivityInput {
  id?: string
  sessionId: string
  windowId: string
  tabId?: string | null
  type: BrowserActivityType
  interactionType?: BrowserActivityEvent['interactionType']
  targetType?: BrowserActivityEvent['targetType']
  url?: string | null
  title?: string | null
  destinationUrl?: string | null
  occurredAt?: number
}

interface VisitInput {
  url: string
  title: string
  visitedAt?: number
  faviconUrl?: string | null
  tabId?: string | null
  sessionId?: string | null
}

const maximumPageSize = 100

function isWebUrl(value: string): boolean {
  try {
    const protocol = new URL(value).protocol
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

function getDomain(value: string): string {
  return new URL(value).hostname.toLowerCase()
}

function getFallbackFavicon(value: string): string {
  return new URL('/favicon.ico', value).href
}

function buildSearchExpression(value: string): string {
  const terms = value.match(/[\p{L}\p{N}_.-]+/gu) ?? []
  return terms.map((term) => `"${term.replaceAll('"', '""')}"*`).join(' AND ')
}

export class BrowserHistoryStore {
  private readonly database: DatabaseSync

  constructor(filePath: string) {
    mkdirSync(dirname(filePath), { recursive: true })
    this.database = new DatabaseSync(filePath)
    this.database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS history_visits (
        id TEXT PRIMARY KEY,
        url TEXT NOT NULL,
        title TEXT NOT NULL,
        domain TEXT NOT NULL,
        favicon_url TEXT,
        favicon_fallback_url TEXT,
        visited_at INTEGER NOT NULL,
        tab_id TEXT,
        session_id TEXT
      );
      CREATE INDEX IF NOT EXISTS history_visits_time_idx
        ON history_visits (visited_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS history_visits_domain_idx
        ON history_visits (domain COLLATE NOCASE);
      CREATE INDEX IF NOT EXISTS history_visits_url_idx
        ON history_visits (url COLLATE NOCASE);
      CREATE INDEX IF NOT EXISTS history_visits_title_idx
        ON history_visits (title COLLATE NOCASE);
      CREATE TABLE IF NOT EXISTS history_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS history_activity_events (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        window_id TEXT,
        tab_id TEXT,
        event_type TEXT NOT NULL,
        interaction_type TEXT,
        target_type TEXT,
        page_url TEXT,
        page_title TEXT,
        destination_url TEXT,
        occurred_at INTEGER NOT NULL,
        synced_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS history_activity_timeline_idx
        ON history_activity_events (occurred_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS history_activity_session_tab_idx
        ON history_activity_events (session_id, tab_id, occurred_at);
      CREATE VIRTUAL TABLE IF NOT EXISTS history_search
        USING fts5(title, url, domain, content='history_visits', content_rowid='rowid');
      CREATE TRIGGER IF NOT EXISTS history_visits_insert AFTER INSERT ON history_visits BEGIN
        INSERT INTO history_search (rowid, title, url, domain)
        VALUES (new.rowid, new.title, new.url, new.domain);
      END;
      CREATE TRIGGER IF NOT EXISTS history_visits_delete AFTER DELETE ON history_visits BEGIN
        INSERT INTO history_search (history_search, rowid, title, url, domain)
        VALUES ('delete', old.rowid, old.title, old.url, old.domain);
      END;
      CREATE TRIGGER IF NOT EXISTS history_visits_update
        AFTER UPDATE OF url, title, domain ON history_visits BEGIN
        INSERT INTO history_search (history_search, rowid, title, url, domain)
        VALUES ('delete', old.rowid, old.title, old.url, old.domain);
        INSERT INTO history_search (rowid, title, url, domain)
        VALUES (new.rowid, new.title, new.url, new.domain);
      END;
    `)

    const columns = this.database.prepare('PRAGMA table_info(history_visits)').all()
    if (!columns.some((column) => column.name === 'favicon_fallback_url')) {
      this.database.exec('ALTER TABLE history_visits ADD COLUMN favicon_fallback_url TEXT')
    }
    if (!columns.some((column) => column.name === 'tab_id')) {
      this.database.exec('ALTER TABLE history_visits ADD COLUMN tab_id TEXT')
    }
    if (!columns.some((column) => column.name === 'session_id')) {
      this.database.exec('ALTER TABLE history_visits ADD COLUMN session_id TEXT')
    }
    const activityColumns = this.database
      .prepare('PRAGMA table_info(history_activity_events)')
      .all()
    if (!activityColumns.some((column) => column.name === 'window_id')) {
      this.database.exec('ALTER TABLE history_activity_events ADD COLUMN window_id TEXT')
    }
    if (!activityColumns.some((column) => column.name === 'synced_at')) {
      this.database.exec('ALTER TABLE history_activity_events ADD COLUMN synced_at INTEGER')
    }

    const missingFallbacks = this.database
      .prepare('SELECT id, url FROM history_visits WHERE favicon_fallback_url IS NULL')
      .all()
    const updateFallback = this.database.prepare(
      'UPDATE history_visits SET favicon_fallback_url = ? WHERE id = ?'
    )
    for (const row of missingFallbacks) {
      const url = String(row.url)
      if (isWebUrl(url)) updateFallback.run(getFallbackFavicon(url), String(row.id))
    }
  }

  addVisit(input: VisitInput): string | undefined {
    if (!isWebUrl(input.url)) return

    const id = randomUUID()
    const title = input.title.trim() || input.url
    const faviconUrl = input.faviconUrl ?? getFallbackFavicon(input.url)
    const visitedAt =
      typeof input.visitedAt === 'number' &&
      Number.isFinite(input.visitedAt) &&
      Math.abs(input.visitedAt) <= 8_640_000_000_000_000
        ? Math.trunc(input.visitedAt)
        : Date.now()
    this.database
      .prepare(
        'INSERT INTO history_visits (id, url, title, domain, favicon_url, favicon_fallback_url, visited_at, tab_id, session_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      )
      .run(
        id,
        input.url,
        title,
        getDomain(input.url),
        faviconUrl,
        getFallbackFavicon(input.url),
        visitedAt,
        input.tabId ?? null,
        input.sessionId ?? null
      )
    return id
  }

  getInstallationId(): string {
    const stored = this.database
      .prepare("SELECT value FROM history_metadata WHERE key = 'installation-id'")
      .get()
    if (stored && typeof stored.value === 'string') return stored.value
    const id = randomUUID()
    this.database
      .prepare("INSERT INTO history_metadata (key, value) VALUES ('installation-id', ?)")
      .run(id)
    return id
  }

  isInteractionTrackingEnabled(): boolean {
    const stored = this.database
      .prepare("SELECT value FROM history_metadata WHERE key = 'interaction-tracking-enabled'")
      .get()
    return stored?.value === 'true'
  }

  setInteractionTrackingEnabled(enabled: boolean): void {
    this.database
      .prepare(
        "INSERT INTO history_metadata (key, value) VALUES ('interaction-tracking-enabled', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .run(enabled ? 'true' : 'false')
  }

  recordActivity(input: BrowserActivityInput): BrowserActivityEvent {
    if (!input.sessionId || !input.type) throw new Error('El evento de actividad no es válido.')
    if (input.type === 'page_interaction' && !input.interactionType) {
      throw new Error('El tipo de interacción no es válido.')
    }
    const id = input.id ?? randomUUID()
    const occurredAt =
      typeof input.occurredAt === 'number' && Number.isFinite(input.occurredAt)
        ? Math.trunc(input.occurredAt)
        : Date.now()
    this.database
      .prepare(
        `INSERT INTO history_activity_events
         (id, session_id, window_id, tab_id, event_type, interaction_type, target_type, page_url, page_title, destination_url, occurred_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        input.sessionId,
        input.windowId,
        input.tabId ?? null,
        input.type,
        input.interactionType ?? null,
        input.targetType ?? null,
        input.url ?? null,
        input.title ?? null,
        input.destinationUrl ?? null,
        occurredAt
      )
    return {
      id,
      sessionId: input.sessionId,
      windowId: input.windowId,
      tabId: input.tabId ?? null,
      type: input.type,
      interactionType: input.interactionType ?? null,
      targetType: input.targetType ?? null,
      url: input.url ?? null,
      title: input.title ?? null,
      destinationUrl: input.destinationUrl ?? null,
      occurredAt
    }
  }

  getPendingActivity(limit: number): BrowserActivityEvent[] {
    const rows = this.database
      .prepare(
        `SELECT id, session_id, window_id, tab_id, event_type, interaction_type, target_type,
                page_url, page_title, destination_url, occurred_at
         FROM history_activity_events
         WHERE synced_at IS NULL
         ORDER BY occurred_at, id
         LIMIT ?`
      )
      .all(Math.max(1, Math.min(500, Math.trunc(limit))))
    return rows.map((row) => ({
      id: String(row.id),
      sessionId: String(row.session_id),
      windowId: typeof row.window_id === 'string' ? row.window_id : undefined,
      tabId: typeof row.tab_id === 'string' ? row.tab_id : null,
      type: String(row.event_type) as BrowserActivityType,
      interactionType:
        typeof row.interaction_type === 'string'
          ? (row.interaction_type as BrowserActivityEvent['interactionType'])
          : null,
      targetType:
        typeof row.target_type === 'string'
          ? (row.target_type as BrowserActivityEvent['targetType'])
          : null,
      url: typeof row.page_url === 'string' ? row.page_url : null,
      title: typeof row.page_title === 'string' ? row.page_title : null,
      destinationUrl: typeof row.destination_url === 'string' ? row.destination_url : null,
      occurredAt: Number(row.occurred_at)
    }))
  }

  markActivitySynced(ids: string[]): void {
    if (!ids.length) return
    const statement = this.database.prepare(
      'UPDATE history_activity_events SET synced_at = ? WHERE id = ?'
    )
    const syncedAt = Date.now()
    for (const id of ids) statement.run(syncedAt, id)
  }

  getTimeline(deviceId?: string): {
    deviceId: string
    events: BrowserActivityEvent[]
    devices: BrowserDevice[]
    interactionTrackingEnabled: boolean
  } {
    const currentDeviceId = this.getInstallationId()
    if (deviceId && deviceId !== currentDeviceId) {
      return {
        deviceId: currentDeviceId,
        events: [],
        devices: [],
        interactionTrackingEnabled: this.isInteractionTrackingEnabled()
      }
    }
    const rows = this.database
      .prepare(
        `SELECT id, session_id, window_id, tab_id, event_type, interaction_type, target_type,
                page_url, page_title, destination_url, occurred_at
         FROM history_activity_events
         ORDER BY occurred_at DESC, id DESC
         LIMIT 5000`
      )
      .all()
    return {
      deviceId: currentDeviceId,
      interactionTrackingEnabled: this.isInteractionTrackingEnabled(),
      events: rows.map((row) => ({
        id: String(row.id),
        sessionId: String(row.session_id),
        windowId: typeof row.window_id === 'string' ? row.window_id : undefined,
        tabId: typeof row.tab_id === 'string' ? row.tab_id : null,
        type: String(row.event_type) as BrowserActivityType,
        interactionType:
          typeof row.interaction_type === 'string'
            ? (row.interaction_type as BrowserActivityEvent['interactionType'])
            : null,
        targetType:
          typeof row.target_type === 'string'
            ? (row.target_type as BrowserActivityEvent['targetType'])
            : null,
        url: typeof row.page_url === 'string' ? row.page_url : null,
        title: typeof row.page_title === 'string' ? row.page_title : null,
        destinationUrl: typeof row.destination_url === 'string' ? row.destination_url : null,
        occurredAt: Number(row.occurred_at)
      })),
      devices: [{ id: currentDeviceId, name: 'Este dispositivo', lastSeenAt: Date.now() }]
    }
  }

  updateVisitUrl(id: string, url: string, title: string): void {
    if (!isWebUrl(url)) return
    this.database
      .prepare('UPDATE history_visits SET url = ?, domain = ?, title = ? WHERE id = ?')
      .run(url, getDomain(url), title.trim() || url, id)
  }

  updateVisitTitle(id: string, title: string): void {
    if (!title.trim()) return
    this.database.prepare('UPDATE history_visits SET title = ? WHERE id = ?').run(title.trim(), id)
  }

  updateVisitFavicon(id: string, pageUrl: string, faviconUrl: string): void {
    if (!this.isValidFaviconUrl(faviconUrl)) return
    this.database
      .prepare('UPDATE history_visits SET favicon_url = ? WHERE id = ? AND url = ?')
      .run(faviconUrl, id, pageUrl)
  }

  getPage(query: string, offset: number, requestedLimit: number): BrowserHistoryPage {
    const limit = Math.max(1, Math.min(maximumPageSize, Math.trunc(requestedLimit)))
    const pageOffset = Math.max(0, Math.trunc(offset))
    const searchText = query.trim().slice(0, 200)
    const expression = buildSearchExpression(searchText)
    const rows = expression
      ? this.database
          .prepare(
            `SELECT visits.id, visits.title, visits.url, visits.domain, visits.favicon_url, visits.favicon_fallback_url, visits.visited_at, visits.tab_id, visits.session_id
             FROM history_search
             JOIN history_visits AS visits ON visits.rowid = history_search.rowid
             WHERE history_search MATCH ?
             ORDER BY visits.visited_at DESC, visits.id DESC
             LIMIT ? OFFSET ?`
          )
          .all(expression, limit + 1, pageOffset)
      : searchText
        ? this.database
            .prepare(
              `SELECT id, title, url, domain, favicon_url, favicon_fallback_url, visited_at, tab_id, session_id
               FROM history_visits
               WHERE instr(lower(title), lower(?)) > 0
                  OR instr(lower(url), lower(?)) > 0
                  OR instr(lower(domain), lower(?)) > 0
               ORDER BY visited_at DESC, id DESC
               LIMIT ? OFFSET ?`
            )
            .all(searchText, searchText, searchText, limit + 1, pageOffset)
        : this.database
            .prepare(
              `SELECT id, title, url, domain, favicon_url, favicon_fallback_url, visited_at, tab_id, session_id
             FROM history_visits
             ORDER BY visited_at DESC, id DESC
             LIMIT ? OFFSET ?`
            )
            .all(limit + 1, pageOffset)

    const hasMore = rows.length > limit
    return {
      visits: rows.slice(0, limit).map((row) => ({
        id: String(row.id),
        title: String(row.title),
        url: String(row.url),
        domain: String(row.domain),
        faviconUrl: typeof row.favicon_url === 'string' ? row.favicon_url : null,
        faviconFallbackUrl:
          typeof row.favicon_fallback_url === 'string' ? row.favicon_fallback_url : null,
        visitedAt: Number(row.visited_at),
        tabId: typeof row.tab_id === 'string' ? row.tab_id : null,
        sessionId: typeof row.session_id === 'string' ? row.session_id : null
      })),
      hasMore
    }
  }

  deleteVisits(ids: string[]): void {
    if (!ids.length) return
    this.database.exec('BEGIN IMMEDIATE')
    try {
      const statement = this.database.prepare('DELETE FROM history_visits WHERE id = ?')
      for (const id of ids) statement.run(id)
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  clear(): void {
    this.database.exec('BEGIN IMMEDIATE')
    try {
      this.database.exec('DELETE FROM history_visits; DELETE FROM history_activity_events;')
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  importLegacy(items: BrowserHistoryItem[]): number {
    const marker = this.database
      .prepare("SELECT value FROM history_metadata WHERE key = 'legacy-imported'")
      .get()
    if (marker) return 0

    let imported = 0
    this.database.exec('BEGIN IMMEDIATE')
    try {
      for (const item of items) {
        if (!item || typeof item.url !== 'string' || typeof item.title !== 'string') continue
        if (!isWebUrl(item.url)) continue
        if (
          this.addVisit({
            url: item.url,
            title: item.title,
            ...(typeof item.lastVisited === 'number' ? { visitedAt: item.lastVisited } : {})
          })
        ) {
          imported += 1
        }
      }
      this.database
        .prepare("INSERT INTO history_metadata (key, value) VALUES ('legacy-imported', 'true')")
        .run()
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
    return imported
  }

  importVisits(items: BrowserHistoryItem[]): number {
    let imported = 0
    this.database.exec('BEGIN IMMEDIATE')
    try {
      for (const item of items) {
        if (!item || typeof item.url !== 'string' || typeof item.title !== 'string') continue
        if (!isWebUrl(item.url)) continue
        if (
          this.addVisit({
            url: item.url,
            title: item.title,
            ...(typeof item.lastVisited === 'number' ? { visitedAt: item.lastVisited } : {})
          })
        ) {
          imported += 1
        }
      }
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
    return imported
  }

  close(): void {
    this.database.close()
  }

  private isValidFaviconUrl(value: string): boolean {
    if (value.startsWith('data:image/')) return true
    try {
      const protocol = new URL(value).protocol
      return protocol === 'http:' || protocol === 'https:'
    } catch {
      return false
    }
  }
}
