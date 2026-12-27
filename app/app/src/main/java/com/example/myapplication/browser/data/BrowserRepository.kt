package com.example.myapplication.browser.data

import android.app.DownloadManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import android.os.Environment
import com.example.myapplication.browser.model.BrowserBookmark
import com.example.myapplication.browser.model.DownloadEntry
import com.example.myapplication.browser.model.HistoryEntry
import org.json.JSONArray
import org.json.JSONObject

class BrowserRepository(context: Context) {
    private val appContext = context.applicationContext
    private val preferences = appContext.getSharedPreferences("jbrowser", Context.MODE_PRIVATE)

    fun history(): List<HistoryEntry> = readArray("history").mapNotNull { value ->
        runCatching {
            HistoryEntry(
                value.getLong("id"),
                value.getString("url"),
                value.optString("title"),
                value.getLong("visitedAt"),
                value.optString("faviconUrl").takeIf { it.isNotBlank() }
            )
        }.getOrNull()
    }.sortedByDescending { it.visitedAt }

    fun addHistory(entry: HistoryEntry) {
        val entries = history().filterNot { it.url == entry.url }.take(199).toMutableList()
        entries.add(0, entry)
        preferences.edit().putString("history", JSONArray().apply {
            entries.forEach {
                put(JSONObject()
                    .put("id", it.id)
                    .put("url", it.url)
                    .put("title", it.title)
                    .put("visitedAt", it.visitedAt)
                    .put("faviconUrl", it.faviconUrl.orEmpty()))
            }
        }.toString()).apply()
    }

    fun updateHistoryFavicon(url: String, faviconUrl: String) {
        val entries = history().map { entry ->
            if (entry.url == url) entry.copy(faviconUrl = faviconUrl) else entry
        }
        preferences.edit().putString("history", JSONArray().apply {
            entries.forEach {
                put(JSONObject()
                    .put("id", it.id)
                    .put("url", it.url)
                    .put("title", it.title)
                    .put("visitedAt", it.visitedAt)
                    .put("faviconUrl", it.faviconUrl.orEmpty()))
            }
        }.toString()).apply()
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

    fun clearHistory() = preferences.edit().remove("history").apply()

    fun removeHistoryEntry(id: Long) {
        val entries = history().filterNot { it.id == id }
        preferences.edit().putString("history", JSONArray().apply {
            entries.forEach {
                put(JSONObject()
                    .put("id", it.id)
                    .put("url", it.url)
                    .put("title", it.title)
                    .put("visitedAt", it.visitedAt)
                    .put("faviconUrl", it.faviconUrl.orEmpty()))
            }
        }.toString()).apply()
    }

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

    private fun readArray(key: String): List<JSONObject> = runCatching {
        val array = JSONArray(preferences.getString(key, "[]"))
        (0 until array.length()).mapNotNull { array.optJSONObject(it) }
    }.getOrDefault(emptyList())

    private fun fileName(url: String, contentDisposition: String?): String {
        val fromHeader = contentDisposition?.let { Regex("filename\\*?=(?:UTF-8''|\\\")?([^;\\\"]+)", RegexOption.IGNORE_CASE).find(it)?.groupValues?.getOrNull(1) }
        val fromUrl = Uri.parse(url).lastPathSegment
        return Uri.decode(fromHeader ?: fromUrl)?.substringAfterLast('/')?.takeIf { it.isNotBlank() } ?: "descarga"
    }
}
