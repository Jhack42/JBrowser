package com.example.myapplication.browser.tabs

import android.app.Application
import android.graphics.Bitmap
import android.graphics.Rect
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.PixelCopy
import android.view.Window
import android.webkit.WebView
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.myapplication.browser.data.BrowserRepository
import com.example.myapplication.browser.model.BrowserBookmark
import com.example.myapplication.browser.model.BrowserOrganization
import com.example.myapplication.browser.model.BrowserTab
import com.example.myapplication.browser.model.BrowserTabGroup
import com.example.myapplication.browser.model.BrowserUiState
import com.example.myapplication.browser.model.BrowserWorkspace
import com.example.myapplication.browser.model.DownloadEntry
import com.example.myapplication.browser.model.HistoryEntry
import com.example.myapplication.browser.navigation.resolveAddress
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID

class BrowserViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = BrowserRepository(application)
    private val webViewStates = mutableMapOf<Long, Bundle>()
    private val activeHistoryVisitIds = mutableMapOf<Long, Long>()
    private val activeHistoryVisitUrls = mutableMapOf<Long, String>()
    private val historySessionId = UUID.randomUUID().toString()
    private val historyWindowId = UUID.randomUUID().toString()
    private val historyTabIds = mutableMapOf<Long, String>()
    private var historyQuery = ""
    private var historyOffset = 0
    private var quickSearchQuery = ""
    private val organization = repository.organization()
    private val activeWorkspace = organization.workspaces.first { it.id == organization.activeWorkspaceId }
    private val _uiState = MutableStateFlow(
        BrowserUiState(
            tabs = activeWorkspace.tabs,
            activeTabId = activeWorkspace.activeTabId,
            tabGroups = activeWorkspace.groups,
            workspaces = organization.workspaces,
            activeWorkspaceId = organization.activeWorkspaceId,
            themeMode = repository.themeMode(),
            dynamicColor = repository.dynamicColor(),
            javaScriptEnabled = repository.javaScriptEnabled(),
        )
    )
    val uiState: StateFlow<BrowserUiState> = _uiState.asStateFlow()
    private val _history = MutableStateFlow(repository.history(requestedLimit = HISTORY_PAGE_SIZE).entries)
    val history: StateFlow<List<HistoryEntry>> = _history.asStateFlow()
    private val _recentHistory = MutableStateFlow(repository.recentHistory())
    val recentHistory: StateFlow<List<HistoryEntry>> = _recentHistory.asStateFlow()
    private val _hasMoreHistory = MutableStateFlow(repository.history(requestedLimit = HISTORY_PAGE_SIZE).hasMore)
    val hasMoreHistory: StateFlow<Boolean> = _hasMoreHistory.asStateFlow()
    private val _quickSuggestions = MutableStateFlow(emptyList<HistoryEntry>())
    val quickSuggestions: StateFlow<List<HistoryEntry>> = _quickSuggestions.asStateFlow()
    private val _bookmarks = MutableStateFlow(repository.bookmarks())
    val bookmarks: StateFlow<List<BrowserBookmark>> = _bookmarks.asStateFlow()
    private val _downloads = MutableStateFlow(emptyList<DownloadEntry>())
    val downloads: StateFlow<List<DownloadEntry>> = _downloads.asStateFlow()
    private val _isBookmarked = MutableStateFlow(false)
    val isBookmarked: StateFlow<Boolean> = _isBookmarked.asStateFlow()

    fun newTab() {
        val id = System.nanoTime()
        val activeGroupId = _uiState.value.activeTab.groupId
        updateState {
            it.copy(
                tabs = it.tabs + BrowserTab(id, groupId = activeGroupId),
                activeTabId = id
            )
        }
    }

    fun openLink(url: String, inNewGroup: Boolean = false, incognito: Boolean = false) {
        val id = System.nanoTime()
        val groupId = if (inNewGroup) {
            var targetGroupId = _uiState.value.activeTab.groupId
            if (targetGroupId == null) {
                targetGroupId = System.nanoTime()
                val newGroup = BrowserTabGroup(targetGroupId, "Nuevo grupo")
                updateState { it.copy(tabGroups = it.tabGroups + newGroup) }
            }
            targetGroupId
        } else null
        updateState {
            it.copy(
                tabs = it.tabs + BrowserTab(id, url = url, title = "Cargando…", isLoading = true, isIncognito = incognito, groupId = groupId),
                activeTabId = id
            )
        }
    }

    fun selectTab(id: Long) = updateState { state -> if (state.tabs.any { it.id == id }) state.copy(activeTabId = id) else state }

    fun createTabGroup(title: String) {
        val name = title.trim().ifBlank { "Nuevo grupo" }
        val groupId = System.nanoTime()
        updateState { state ->
            val activeId = state.activeTabId
            val tabs = state.tabs.map { tab ->
                if (tab.id == activeId) tab.copy(groupId = groupId) else tab
            }
            state.copy(
                tabGroups = (state.tabGroups + BrowserTabGroup(groupId, name)).filter { group ->
                    tabs.any { tab -> tab.groupId == group.id }
                },
                tabs = tabs,
            )
        }
    }

    fun moveTabToGroup(tabId: Long, groupId: Long?) {
        updateState { state ->
            val tabs = state.tabs.map { tab ->
                if (tab.id == tabId) tab.copy(groupId = groupId) else tab
            }
            state.copy(
                tabs = tabs,
                tabGroups = state.tabGroups.filter { group ->
                    tabs.any { tab -> tab.groupId == group.id }
                },
            )
        }
    }

    fun closeTab(id: Long) {
        updateState { state ->
            val remaining = state.tabs.filterNot { it.id == id }
            if (remaining.isEmpty()) {
                val replacement = BrowserTab(System.nanoTime())
                state.copy(
                    tabs = listOf(replacement),
                    activeTabId = replacement.id,
                    tabGroups = emptyList(),
                )
            } else state.copy(
                tabs = remaining,
                activeTabId = if (state.activeTabId == id) remaining.last().id else state.activeTabId,
                tabGroups = state.tabGroups.filter { group ->
                    remaining.any { tab -> tab.groupId == group.id }
                },
            )
        }
        webViewStates.remove(id)
        activeHistoryVisitIds.remove(id)
        activeHistoryVisitUrls.remove(id)
        historyTabIds.remove(id)
        refreshBookmarkState()
    }

    override fun onCleared() {
        repository.close()
        super.onCleared()
    }

    fun restoreWebViewState(id: Long, webView: WebView) {
        val savedState = webViewStates.remove(id) ?: return
        runCatching { webView.restoreState(savedState) }
    }

    fun saveWebViewState(id: Long, savedState: Bundle) {
        if (_uiState.value.tabs.any { it.id == id }) webViewStates[id] = savedState
    }

    fun goHome() {
        val activeTabId = _uiState.value.activeTabId
        activeHistoryVisitIds.remove(activeTabId)
        activeHistoryVisitUrls.remove(activeTabId)
        updateState { state -> state.copy(tabs = state.tabs.map { if (it.id == state.activeTabId) it.copy(url = "", title = "Nueva pestaña", progress = 0, isLoading = false, canGoBack = false, canGoForward = false, faviconUrl = null) else it }) }
        _isBookmarked.value = false
    }

    fun navigate(input: String) {
        val url = resolveAddress(input) ?: return
        updateState { state -> state.copy(tabs = state.tabs.map { if (it.id == state.activeTabId) it.copy(url = url, title = "Cargando…", progress = 0, isLoading = true, faviconUrl = null) else it }) }
        _isBookmarked.value = repository.isBookmarked(url)
    }

    fun updatePage(tabId: Long, url: String?, title: String?, progress: Int, loading: Boolean, canGoBack: Boolean, canGoForward: Boolean) {
        var finished: BrowserTab? = null
        var metadataUpdate: BrowserTab? = null
        updateState { state ->
            state.copy(tabs = state.tabs.map { tab ->
                if (tab.id != tabId) tab else {
                    val updatedUrl = url?.takeIf(String::isNotBlank) ?: tab.url
                    val startingNewDocument = loading && progress == 0 && updatedUrl != tab.url
                    val favicon = if (startingNewDocument) null else tab.faviconUrl
                    val nextTitle = title?.takeIf(String::isNotBlank)
                        ?: if (loading && progress == 0) "Cargando…"
                        else if (loading && updatedUrl != tab.url) "Cargando…"
                        else tab.title
                    val next = tab.copy(url = updatedUrl, title = nextTitle, progress = progress, isLoading = loading, canGoBack = canGoBack, canGoForward = canGoForward, faviconUrl = favicon)
                    val loadedUrlChanged = !loading &&
                        isWebUrl(updatedUrl) &&
                        activeHistoryVisitUrls.containsKey(tabId) &&
                        activeHistoryVisitUrls[tabId] != updatedUrl
                    if ((tab.isLoading && !loading && isWebUrl(updatedUrl)) || loadedUrlChanged) finished = next
                    else if (!loading && isWebUrl(updatedUrl) && activeHistoryVisitIds.containsKey(tabId)) {
                        metadataUpdate = next
                    }
                    next
                }
            })
        }
        finished?.let {
            if (!it.isIncognito) {
                val visitedAt = System.currentTimeMillis()
                val entry = HistoryEntry(0L, it.url, it.title, visitedAt, it.faviconUrl)
                val id = repository.addHistory(entry)
                activeHistoryVisitIds[tabId] = id
                activeHistoryVisitUrls[tabId] = it.url
                refreshHistory()
                val remoteTabId = historyTabIds.getOrPut(tabId) { UUID.randomUUID().toString() }
                viewModelScope.launch {
                    try {
                        repository.syncHistoryVisit(
                            historySessionId,
                            historyWindowId,
                            remoteTabId,
                            UUID.randomUUID().toString(),
                            entry,
                        )
                    } catch (exception: CancellationException) {
                        throw exception
                    } catch (exception: Exception) {
                        Log.e("BrowserViewModel", "No se pudo sincronizar la visita con el historial remoto", exception)
                    }
                }
            } else {
                activeHistoryVisitIds.remove(tabId)
                activeHistoryVisitUrls.remove(tabId)
            }
            if (_uiState.value.activeTabId == tabId) refreshBookmarkState()
        }
        metadataUpdate?.let { page ->
            activeHistoryVisitIds[tabId]?.let { id ->
                if (repository.updateHistoryVisit(id, page.url, page.title)) refreshHistory()
            }
        }
    }

    fun updateFavicon(tabId: Long, url: String?, bitmap: Bitmap?) {
        val pageUrl = url?.takeIf(String::isNotBlank) ?: return
        val icon = bitmap ?: return
        val faviconUrl = repository.cacheFavicon(pageUrl, icon) ?: return
        val isIncognito = _uiState.value.tabs.firstOrNull { it.id == tabId }?.isIncognito == true
        updateState { state ->
            state.copy(tabs = state.tabs.map { tab ->
                if (tab.id == tabId) tab.copy(faviconUrl = faviconUrl) else tab
            })
        }
        if (!isIncognito) {
            activeHistoryVisitIds[tabId]?.let { id ->
                if (repository.updateHistoryFavicon(id, pageUrl, faviconUrl)) refreshHistory()
            }
        }
    }

    fun captureTabPreview(tabId: Long, webView: WebView, window: Window) {
        if (webView.width <= 0 || webView.height <= 0) return
        val preview = Bitmap.createBitmap(webView.width, webView.height, Bitmap.Config.ARGB_8888)
        val savePreview = {
            val previewUrl = repository.cacheTabPreview(tabId, preview)
            preview.recycle()
            previewUrl?.let { url ->
                updateState { state ->
                    state.copy(tabs = state.tabs.map { tab ->
                        if (tab.id == tabId) tab.copy(previewUrl = url) else tab
                    })
                }
            }
        }

        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            val location = IntArray(2)
            webView.getLocationInWindow(location)
            val source = Rect(
                location[0],
                location[1],
                location[0] + webView.width,
                location[1] + webView.height
            )
            PixelCopy.request(
                window,
                source,
                preview,
                { result ->
                    if (result == PixelCopy.SUCCESS) savePreview()
                    else preview.recycle()
                },
                Handler(Looper.getMainLooper())
            )
        } else {
            val canvas = android.graphics.Canvas(preview)
            webView.draw(canvas)
            savePreview()
        }
    }

    fun setTheme(value: String) { repository.setThemeMode(value); updateState { it.copy(themeMode = value) } }
    fun setDynamicColor(value: Boolean) { repository.setDynamicColor(value); updateState { it.copy(dynamicColor = value) } }
    fun setJavaScript(value: Boolean) { repository.setJavaScriptEnabled(value); updateState { it.copy(javaScriptEnabled = value) } }
    fun refreshDownloads() { _downloads.value = repository.downloads() }
    fun openDownload(id: Long) { repository.openDownload(id) }
    fun queueDownload(url: String, userAgent: String?, disposition: String?, mime: String?) { repository.enqueueDownload(url, userAgent, disposition, mime); refreshDownloads() }

    fun toggleBookmark() {
        val tab = _uiState.value.activeTab
        if (tab.url.isBlank()) return
        _isBookmarked.value = repository.toggleBookmark(BrowserBookmark(tab.url, tab.title))
        _bookmarks.value = repository.bookmarks()
    }

    fun addBookmarkLink(url: String, title: String) {
        repository.toggleBookmark(BrowserBookmark(url, title.ifBlank { url }))
        _bookmarks.value = repository.bookmarks()
    }

    fun removeBookmark(url: String) { repository.removeBookmark(url); _bookmarks.value = repository.bookmarks(); refreshBookmarkState() }
    fun clearHistory() {
        repository.clearHistory()
        activeHistoryVisitIds.clear()
        _history.value = emptyList()
        _recentHistory.value = emptyList()
        historyOffset = 0
        _hasMoreHistory.value = false
        quickSearchQuery = ""
        _quickSuggestions.value = emptyList()
    }

    fun removeHistoryEntry(id: Long) {
        repository.removeHistoryEntry(id)
        refreshHistory()
    }

    fun searchHistory(query: String) {
        val normalizedQuery = query.trim()
        if (historyQuery == normalizedQuery) return
        historyQuery = normalizedQuery
        refreshHistory()
    }

    fun searchQuickSuggestions(query: String) {
        val normalizedQuery = query.trim()
        if (quickSearchQuery == normalizedQuery) return
        quickSearchQuery = normalizedQuery
        _quickSuggestions.value = repository.quickSearchSuggestions(normalizedQuery)
    }

    fun loadMoreHistory() {
        if (!_hasMoreHistory.value) return
        val page = repository.history(historyQuery, historyOffset, HISTORY_PAGE_SIZE)
        _history.update { current -> (current + page.entries).distinctBy(HistoryEntry::id) }
        historyOffset += page.entries.size
        _hasMoreHistory.value = page.hasMore
    }

    fun refreshBookmarkState() { _isBookmarked.value = _uiState.value.activeTab.url.let(repository::isBookmarked) }

    fun createWorkspace(name: String, color: String) {
        val normalizedName = name.trim()
        require(normalizedName.isNotBlank()) { "Escribe un nombre para el espacio." }
        val id = System.nanoTime()
        val tab = BrowserTab(id = System.nanoTime())
        updateState { state ->
            val workspace = BrowserWorkspace(
                id = id,
                name = normalizedName,
                color = color,
                isDefault = false,
                tabs = listOf(tab),
                groups = emptyList(),
                activeTabId = tab.id,
            )
            state.copy(
                workspaces = state.workspaces + workspace,
                activeWorkspaceId = id,
                tabs = workspace.tabs,
                tabGroups = workspace.groups,
                activeTabId = workspace.activeTabId,
            )
        }
    }

    fun switchWorkspace(id: Long) {
        updateState { state ->
            val workspace = state.workspaces.firstOrNull { it.id == id } ?: return@updateState state
            state.copy(
                activeWorkspaceId = id,
                tabs = workspace.tabs,
                tabGroups = workspace.groups,
                activeTabId = workspace.activeTabId,
            )
        }
    }

    fun updateWorkspace(id: Long, name: String, color: String) {
        val normalizedName = name.trim()
        require(normalizedName.isNotBlank()) { "Escribe un nombre para el espacio." }
        updateState { state ->
            state.copy(workspaces = state.workspaces.map { workspace ->
                if (workspace.id == id) workspace.copy(name = normalizedName, color = color) else workspace
            })
        }
    }

    fun deleteWorkspace(id: Long) {
        updateState { state ->
            val workspace = state.workspaces.firstOrNull { it.id == id } ?: return@updateState state
            if (workspace.isDefault) return@updateState state
            val remaining = state.workspaces.filterNot { it.id == id }
            val fallback = if (state.activeWorkspaceId == id) {
                remaining.firstOrNull { it.isDefault } ?: remaining.firstOrNull()
            } else null
            if (fallback != null) {
                state.copy(
                    workspaces = remaining,
                    activeWorkspaceId = fallback.id,
                    tabs = fallback.tabs,
                    tabGroups = fallback.groups,
                    activeTabId = fallback.activeTabId,
                )
            } else state.copy(workspaces = remaining)
        }
    }

    fun updateTabGroup(groupId: Long, title: String) {
        val normalizedTitle = title.trim()
        require(normalizedTitle.isNotBlank()) { "Escribe un nombre para el grupo." }
        updateState { state ->
            state.copy(tabGroups = state.tabGroups.map { group ->
                if (group.id == groupId) group.copy(title = normalizedTitle) else group
            })
        }
    }

    fun deleteTabGroup(groupId: Long) {
        updateState { state ->
            state.copy(
                tabGroups = state.tabGroups.filterNot { it.id == groupId },
                tabs = state.tabs.map { tab ->
                    if (tab.groupId == groupId) tab.copy(groupId = null) else tab
                },
            )
        }
    }

    private fun refreshHistory() {
        val page = repository.history(historyQuery, 0, HISTORY_PAGE_SIZE)
        _history.value = page.entries
        _recentHistory.value = repository.recentHistory()
        historyOffset = page.entries.size
        _hasMoreHistory.value = page.hasMore
        _quickSuggestions.value = repository.quickSearchSuggestions(quickSearchQuery)
    }

    private fun updateState(transform: (BrowserUiState) -> BrowserUiState) {
        _uiState.update { state ->
            val updated = transform(state)
            val workspaces = updated.workspaces.map { workspace ->
                if (workspace.id == updated.activeWorkspaceId) {
                    workspace.copy(
                        tabs = updated.tabs,
                        groups = updated.tabGroups,
                        activeTabId = updated.activeTabId,
                    )
                } else workspace
            }
            updated.copy(workspaces = workspaces)
        }
        persistOrganization()
    }

    private fun persistOrganization() {
        val state = _uiState.value
        repository.saveOrganization(
            BrowserOrganization(
                workspaces = state.workspaces,
                activeWorkspaceId = state.activeWorkspaceId,
            )
        )
    }

    private fun isWebUrl(value: String): Boolean {
        val uri = android.net.Uri.parse(value)
        return (uri.scheme.equals("http", true) || uri.scheme.equals("https", true))
            && !uri.host.isNullOrBlank()
    }

    private companion object {
        const val HISTORY_PAGE_SIZE = 100
    }
}
