package com.example.myapplication.browser.data

import android.app.DownloadManager
import android.content.Context
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import com.example.myapplication.auth.AuthRepository
import com.example.myapplication.browser.model.BrowserBookmark
import com.example.myapplication.browser.model.BrowserOrganization
import com.example.myapplication.browser.model.BrowserTab
import com.example.myapplication.browser.model.BrowserTabGroup
import com.example.myapplication.browser.model.BrowserWorkspace
import com.example.myapplication.browser.model.DownloadEntry
import com.example.myapplication.browser.model.HistoryEntry
import com.example.myapplication.browser.model.HistoryPage
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import org.json.JSONArray
import org.json.JSONObject

class BrowserRepository(context: Context) {
    private val appContext = context.applicationContext
    private val preferences = appContext.getSharedPreferences("jbrowser", Context.MODE_PRIVATE)
    private val historyDatabase = BrowserHistoryDatabase(appContext)
    private val authRepository = AuthRepository(appContext)
    private val historySyncMutex = Mutex()

    init {
        migrateLegacyHistory()
    }

    fun history(query: String = "", offset: Int = 0, requestedLimit: Int = 100): HistoryPage {
        val limit = requestedLimit.coerceIn(1, MAX_HISTORY_PAGE_SIZE)
        val pageOffset = offset.coerceAtLeast(0)
        val search = query.trim().take(MAX_HISTORY_QUERY_LENGTH)
        val selection = if (search.isBlank()) null else
            "instr(lower(title), lower(?)) > 0 OR instr(lower(url), lower(?)) > 0 OR instr(lower(domain), lower(?)) > 0"
        val selectionArgs = if (search.isBlank()) null else arrayOf(search, search, search)
        val database = historyDatabase.readableDatabase
        val entries = database.query(
            BrowserHistoryDatabase.TABLE_NAME,
            HISTORY_COLUMNS,
            selection,
            selectionArgs,
            null,
            null,
            "visited_at DESC, _id DESC",
            "${limit + 1} OFFSET $pageOffset",
        ).use { cursor ->
            buildList {
                while (cursor.moveToNext()) add(
                    HistoryEntry(
                        id = cursor.getLong(cursor.getColumnIndexOrThrow("_id")),
                        url = cursor.getString(cursor.getColumnIndexOrThrow("url")),
                        title = cursor.getString(cursor.getColumnIndexOrThrow("title")),
                        visitedAt = cursor.getLong(cursor.getColumnIndexOrThrow("visited_at")),
                        faviconUrl = cursor.getString(cursor.getColumnIndexOrThrow("favicon_url")),
                        faviconFallbackUrl = cursor.getString(cursor.getColumnIndexOrThrow("favicon_fallback_url")),
                    ),
                )
            }
        }
        return HistoryPage(entries.take(limit), entries.size > limit)
    }

    fun recentHistory(limit: Int = 10): List<HistoryEntry> = history(requestedLimit = limit).entries

    fun quickSearchSuggestions(query: String, limit: Int = 8): List<HistoryEntry> {
        val normalizedQuery = query.trim()
        if (normalizedQuery.isBlank()) return emptyList()
        return history(normalizedQuery, requestedLimit = 100).entries
            .distinctBy(HistoryEntry::url)
            .take(limit.coerceIn(1, 20))
    }

    fun addHistory(entry: HistoryEntry): Long {
        require(isWebUrl(entry.url)) { "Solo se guardan visitas a páginas HTTP o HTTPS." }
        return historyDatabase.writableDatabase.insertOrThrow(
            BrowserHistoryDatabase.TABLE_NAME,
            null,
            historyValues(entry),
        )
    }

    suspend fun syncHistoryVisit(
        sessionId: String,
        windowId: String,
        tabId: String,
        entryId: String,
        entry: HistoryEntry,
    ) = historySyncMutex.withLock {
        authRepository.recordHistoryVisit(
            sessionId, windowId, tabId, entryId, entry.url, entry.title, entry.visitedAt,
        )
    }

    fun updateHistoryVisit(id: Long, url: String, title: String): Boolean {
        if (!isWebUrl(url)) return false
        val values = ContentValues().apply {
            put("url", url)
            put("title", historyTitle(title, url))
            put("domain", Uri.parse(url).host.orEmpty().lowercase())
            put("favicon_fallback_url", fallbackFaviconUrl(url))
        }
        return historyDatabase.writableDatabase.update(
            BrowserHistoryDatabase.TABLE_NAME,
            values,
            "_id = ? AND (url != ? OR title != ?)",
            arrayOf(id.toString(), url, historyTitle(title, url)),
        ) > 0
    }

    fun updateHistoryFavicon(id: Long, pageUrl: String, faviconUrl: String): Boolean {
        val faviconScheme = Uri.parse(faviconUrl).scheme
        if (!isWebUrl(faviconUrl) && !faviconScheme.equals("file", ignoreCase = true)) return false
        val values = ContentValues().apply { put("favicon_url", faviconUrl) }
        return historyDatabase.writableDatabase.update(
            BrowserHistoryDatabase.TABLE_NAME,
            values,
            "_id = ? AND url = ? AND (favicon_url IS NULL OR favicon_url != ?)",
            arrayOf(id.toString(), pageUrl, faviconUrl),
        ) > 0
    }

    fun cacheFavicon(url: String, bitmap: Bitmap): String? = runCatching {
        val host = Uri.parse(url).host ?: return@runCatching null
        val file = java.io.File(appContext.cacheDir, "favicons/${host.hashCode().toUInt().toString(16)}.png")
        file.parentFile?.mkdirs()
        file.outputStream().use { output ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
        }
        Uri.fromFile(file).toString()
    }.getOrNull()

    fun cacheTabPreview(tabId: Long, bitmap: Bitmap): String? = runCatching {
        val file = java.io.File(appContext.cacheDir, "tab-previews/$tabId.jpg")
        file.parentFile?.mkdirs()
        file.outputStream().use { output ->
            bitmap.compress(Bitmap.CompressFormat.JPEG, 82, output)
        }
        Uri.fromFile(file).toString()
    }.getOrNull()

    fun clearHistory() {
        historyDatabase.writableDatabase.delete(BrowserHistoryDatabase.TABLE_NAME, null, null)
        preferences.edit().remove("history").apply()
    }

    fun removeHistoryEntry(id: Long) {
        historyDatabase.writableDatabase.delete(
            BrowserHistoryDatabase.TABLE_NAME,
            "_id = ?",
            arrayOf(id.toString()),
        )
    }

    fun close() = historyDatabase.close()

    fun bookmarks(): List<BrowserBookmark> = readArray("bookmarks").mapNotNull { value ->
        runCatching { BrowserBookmark(value.getString("url"), value.optString("title")) }.getOrNull()
    }

    fun isBookmarked(url: String): Boolean = bookmarks().any { it.url == url }

    fun toggleBookmark(bookmark: BrowserBookmark): Boolean {
        val entries = bookmarks().toMutableList()
        val removed = entries.removeAll { it.url == bookmark.url }
        if (!removed) entries.add(0, bookmark)
        preferences.edit().putString("bookmarks", JSONArray().apply {
            entries.forEach { put(JSONObject().put("url", it.url).put("title", it.title)) }
        }.toString()).apply()
        return !removed
    }

    fun removeBookmark(url: String) {
        val entries = bookmarks().filterNot { it.url == url }
        preferences.edit().putString("bookmarks", JSONArray().apply {
            entries.forEach { put(JSONObject().put("url", it.url).put("title", it.title)) }
        }.toString()).apply()
    }

    fun enqueueDownload(url: String, userAgent: String?, contentDisposition: String?, mimeType: String?) {
        runCatching {
            val request = DownloadManager.Request(Uri.parse(url))
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName(url, contentDisposition))
                .setTitle(fileName(url, contentDisposition))
            mimeType?.takeIf(String::isNotBlank)?.let(request::setMimeType)
            userAgent?.takeIf(String::isNotBlank)?.let { request.addRequestHeader("User-Agent", it) }
            (appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
        }
    }

    fun downloads(): List<DownloadEntry> {
        val manager = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val cursor = manager.query(DownloadManager.Query().setFilterByStatus(
            DownloadManager.STATUS_PENDING or DownloadManager.STATUS_RUNNING or DownloadManager.STATUS_PAUSED or DownloadManager.STATUS_SUCCESSFUL or DownloadManager.STATUS_FAILED
        )) ?: return emptyList()
        return cursor.use { result ->
            val idColumn = result.getColumnIndex(DownloadManager.COLUMN_ID)
            val titleColumn = result.getColumnIndex(DownloadManager.COLUMN_TITLE)
            val uriColumn = result.getColumnIndex(DownloadManager.COLUMN_URI)
            val downloadedColumn = result.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
            val totalColumn = result.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
            val statusColumn = result.getColumnIndex(DownloadManager.COLUMN_STATUS)
            buildList {
                while (result.moveToNext()) add(DownloadEntry(
                    result.getLong(idColumn), result.getString(titleColumn) ?: "Descarga", result.getString(uriColumn) ?: "",
                    result.getLong(downloadedColumn), result.getLong(totalColumn), result.getInt(statusColumn)
                ))
            }.reversed()
        }
    }

    fun openDownload(id: Long) {
        runCatching {
            val manager = appContext.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val uri = manager.getUriForDownloadedFile(id) ?: return
            val mime = manager.getMimeTypeForDownloadedFile(id) ?: "application/octet-stream"
            appContext.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, mime).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    fun themeMode(): String = preferences.getString("theme", "system") ?: "system"
    fun setThemeMode(value: String) { preferences.edit().putString("theme", value).apply() }
    fun dynamicColor(): Boolean = preferences.getBoolean("dynamicColor", true)
    fun setDynamicColor(value: Boolean) { preferences.edit().putBoolean("dynamicColor", value).apply() }
    fun javaScriptEnabled(): Boolean = preferences.getBoolean("javascript", true)
    fun setJavaScriptEnabled(value: Boolean) { preferences.edit().putBoolean("javascript", value).apply() }

    fun organization(): BrowserOrganization {
        val stored = preferences.getString("browser_organization", null)
        val parsed = stored?.let { value ->
            runCatching {
                val root = JSONObject(value)
                val workspaces = root.optJSONArray("workspaces")?.let { array ->
                    (0 until array.length()).mapNotNull { parseWorkspace(array.optJSONObject(it)) }
                }.orEmpty()
                val activeWorkspaceId = root.optLong("activeWorkspaceId", 1L)
                BrowserOrganization(workspaces, activeWorkspaceId)
            }.getOrNull()
        }
        val workspaces = parsed?.workspaces?.takeIf(List<BrowserWorkspace>::isNotEmpty)
            ?: listOf(defaultWorkspace())
        val activeWorkspaceId = workspaces.firstOrNull { it.id == parsed?.activeWorkspaceId }?.id
            ?: workspaces.first().id
        return BrowserOrganization(workspaces, activeWorkspaceId)
    }

    fun saveOrganization(organization: BrowserOrganization) {
        val root = JSONObject()
            .put("activeWorkspaceId", organization.activeWorkspaceId)
            .put("workspaces", JSONArray().apply {
                organization.workspaces.forEach { workspace ->
                    put(JSONObject()
                        .put("id", workspace.id)
                        .put("name", workspace.name)
                        .put("color", workspace.color)
                        .put("isDefault", workspace.isDefault)
                        .put("activeTabId", workspace.activeTabId)
                        .put("tabs", JSONArray().apply {
                            workspace.tabs.forEach { tab -> put(tabJson(tab)) }
                        })
                        .put("groups", JSONArray().apply {
                            workspace.groups.forEach { group ->
                                put(JSONObject()
                                    .put("id", group.id)
                                    .put("title", group.title)
                                    .put("color", group.color)
                                    .put("collapsed", group.collapsed))
                            }
                        }))
                }
            })
        preferences.edit().putString("browser_organization", root.toString()).apply()
    }

    private fun readArray(key: String): List<JSONObject> = runCatching {
        val array = JSONArray(preferences.getString(key, "[]"))
        (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }.getOrDefault(emptyList())

    private fun defaultWorkspace(): BrowserWorkspace {
        val tab = BrowserTab(id = 1L)
        return BrowserWorkspace(
            id = 1L,
            name = "Personal",
            color = "#818CF8",
            isDefault = true,
            tabs = listOf(tab),
            groups = emptyList(),
            activeTabId = tab.id,
        )
    }

    private fun parseWorkspace(value: JSONObject?): BrowserWorkspace? {
        value ?: return null
        val id = value.optLong("id")
        if (id <= 0L) return null
        val tabs = value.optJSONArray("tabs")?.let { array ->
            (0 until array.length()).mapNotNull { parseTab(array.optJSONObject(it)) }
        }.orEmpty()
        val groups = value.optJSONArray("groups")?.let { array ->
            (0 until array.length()).mapNotNull { parseGroup(array.optJSONObject(it)) }
        }.orEmpty()
        val activeTabId = value.optLong("activeTabId")
        val validActiveTabId = tabs.firstOrNull { it.id == activeTabId }?.id
            ?: tabs.firstOrNull()?.id
            ?: 1L
        val normalizedTabs = tabs.ifEmpty { listOf(BrowserTab(id = validActiveTabId)) }
        return BrowserWorkspace(
            id = id,
            name = value.optString("name").trim().ifBlank { "Espacio" },
            color = value.optString("color").ifBlank { "#818CF8" },
            isDefault = value.optBoolean("isDefault"),
            tabs = normalizedTabs,
            groups = groups,
            activeTabId = normalizedTabs.firstOrNull { it.id == validActiveTabId }?.id
                ?: normalizedTabs.first().id,
        )
    }

    private fun parseTab(value: JSONObject?): BrowserTab? {
        value ?: return null
        val id = value.optLong("id")
        if (id <= 0L) return null
        return BrowserTab(
            id = id,
            url = value.optString("url"),
            title = value.optString("title").ifBlank { "Nueva pestaña" },
            progress = value.optInt("progress").coerceIn(0, 100),
            canGoBack = value.optBoolean("canGoBack"),
            canGoForward = value.optBoolean("canGoForward"),
            faviconUrl = value.optString("faviconUrl").takeIf(String::isNotBlank),
            previewUrl = value.optString("previewUrl").takeIf(String::isNotBlank),
            isIncognito = value.optBoolean("isIncognito"),
            groupId = value.optLong("groupId").takeIf { it > 0L },
        )
    }

    private fun parseGroup(value: JSONObject?): BrowserTabGroup? {
        value ?: return null
        val id = value.optLong("id")
        if (id <= 0L) return null
        return BrowserTabGroup(
            id = id,
            title = value.optString("title").trim().ifBlank { "Nuevo grupo" },
            color = value.optString("color").ifBlank { "#818CF8" },
            collapsed = value.optBoolean("collapsed"),
        )
    }

    private fun tabJson(tab: BrowserTab): JSONObject = JSONObject()
        .put("id", tab.id)
        .put("url", tab.url)
        .put("title", tab.title)
        .put("progress", tab.progress)
        .put("canGoBack", tab.canGoBack)
        .put("canGoForward", tab.canGoForward)
        .put("faviconUrl", tab.faviconUrl)
        .put("previewUrl", tab.previewUrl)
        .put("isIncognito", tab.isIncognito)
        .put("groupId", tab.groupId ?: JSONObject.NULL)

    private fun migrateLegacyHistory() {
        val legacyValue = preferences.getString("history", null) ?: return
        val legacyArray = runCatching { JSONArray(legacyValue) }.getOrNull() ?: return
        val database = historyDatabase.writableDatabase
        if (database.rawQuery("SELECT 1 FROM ${BrowserHistoryDatabase.TABLE_NAME} LIMIT 1", null)
                .use { it.moveToFirst() }) {
            preferences.edit().remove("history").apply()
            return
        }
        database.beginTransaction()
        try {
            for (index in 0 until legacyArray.length()) {
                val value = legacyArray.optJSONObject(index) ?: continue
                val entry = runCatching {
                    HistoryEntry(
                        id = value.optLong("id"),
                        url = value.getString("url"),
                        title = value.optString("title"),
                        visitedAt = value.optLong("visitedAt"),
                        faviconUrl = value.optString("faviconUrl").takeIf(String::isNotBlank),
                    )
                }.getOrNull() ?: continue
                if (isWebUrl(entry.url)) {
                    database.insertOrThrow(
                        BrowserHistoryDatabase.TABLE_NAME,
                        null,
                        historyValues(entry),
                    )
                }
            }
            database.setTransactionSuccessful()
        } finally {
            database.endTransaction()
        }
        preferences.edit().remove("history").apply()
    }

    private fun historyValues(entry: HistoryEntry): ContentValues = ContentValues().apply {
        put("url", entry.url)
        put("title", historyTitle(entry.title, entry.url))
        put("domain", Uri.parse(entry.url).host.orEmpty().lowercase())
        put("favicon_url", entry.faviconUrl)
        put("favicon_fallback_url", entry.faviconFallbackUrl ?: fallbackFaviconUrl(entry.url))
        put("visited_at", entry.visitedAt)
    }

    private fun isWebUrl(value: String): Boolean {
        val uri = Uri.parse(value)
        return (uri.scheme.equals("http", ignoreCase = true) || uri.scheme.equals("https", ignoreCase = true))
                && !uri.host.isNullOrBlank()
    }

    private fun fallbackFaviconUrl(pageUrl: String): String? {
        val page = Uri.parse(pageUrl)
        val authority = page.authority ?: return null
        return Uri.Builder().scheme(page.scheme).authority(authority).path("/favicon.ico").build().toString()
    }

    private fun historyTitle(title: String, url: String): String =
        title.trim().takeUnless { it.isEmpty() || it == "Cargando…" } ?: url

    private fun fileName(url: String, contentDisposition: String?): String {
        val fromHeader = contentDisposition?.let { Regex("filename\\*?=(?:UTF-8''|\\\")?([^;\\\"]+)", RegexOption.IGNORE_CASE).find(it)?.groupValues?.getOrNull(1) }
        val fromUrl = Uri.parse(url).lastPathSegment
        return Uri.decode(fromHeader ?: fromUrl)?.substringAfterLast('/')?.takeIf { it.isNotBlank() } ?: "descarga"
    }

    private companion object {
        val HISTORY_COLUMNS = arrayOf(
            "_id",
            "url",
            "title",
            "visited_at",
            "favicon_url",
            "favicon_fallback_url",
        )
        const val MAX_HISTORY_PAGE_SIZE = 100
        const val MAX_HISTORY_QUERY_LENGTH = 200
    }
}
