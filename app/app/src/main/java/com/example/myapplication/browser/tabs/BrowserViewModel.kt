package com.example.myapplication.browser.tabs

import android.app.Application
import android.os.Bundle
import android.webkit.WebView
import androidx.lifecycle.AndroidViewModel
import com.example.myapplication.browser.data.BrowserRepository
import com.example.myapplication.browser.model.BrowserBookmark
import com.example.myapplication.browser.model.BrowserTab
import com.example.myapplication.browser.model.BrowserUiState
import com.example.myapplication.browser.model.DownloadEntry
import com.example.myapplication.browser.model.HistoryEntry
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

class BrowserViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = BrowserRepository(application)
    private val webViewStates = mutableMapOf<Long, Bundle>()
    private val _uiState = MutableStateFlow(BrowserUiState(themeMode = repository.themeMode(), dynamicColor = repository.dynamicColor(), javaScriptEnabled = repository.javaScriptEnabled()))
    val uiState: StateFlow<BrowserUiState> = _uiState.asStateFlow()
    private val _history = MutableStateFlow(repository.history())
    val history: StateFlow<List<HistoryEntry>> = _history.asStateFlow()
    private val _bookmarks = MutableStateFlow(repository.bookmarks())
    val bookmarks: StateFlow<List<BrowserBookmark>> = _bookmarks.asStateFlow()
    private val _downloads = MutableStateFlow(emptyList<DownloadEntry>())
    val downloads: StateFlow<List<DownloadEntry>> = _downloads.asStateFlow()
    private val _isBookmarked = MutableStateFlow(false)
    val isBookmarked: StateFlow<Boolean> = _isBookmarked.asStateFlow()

    fun newTab() {
        val id = System.nanoTime()
        _uiState.update { it.copy(tabs = it.tabs + BrowserTab(id), activeTabId = id) }
    }

    fun selectTab(id: Long) = _uiState.update { state -> if (state.tabs.any { it.id == id }) state.copy(activeTabId = id) else state }

    fun closeTab(id: Long) {
        _uiState.update { state ->
            val remaining = state.tabs.filterNot { it.id == id }
            if (remaining.isEmpty()) {
                val replacement = BrowserTab(System.nanoTime())
                state.copy(tabs = listOf(replacement), activeTabId = replacement.id)
            } else state.copy(tabs = remaining, activeTabId = if (state.activeTabId == id) remaining.last().id else state.activeTabId)
        }
        webViewStates.remove(id)
        refreshBookmarkState()
    }

    fun restoreWebViewState(id: Long, webView: WebView) {
        val savedState = webViewStates.remove(id) ?: return
        runCatching { webView.restoreState(savedState) }
    }

    fun saveWebViewState(id: Long, savedState: Bundle) {
        if (_uiState.value.tabs.any { it.id == id }) webViewStates[id] = savedState
    }

    fun goHome() {
        _uiState.update { state -> state.copy(tabs = state.tabs.map { if (it.id == state.activeTabId) it.copy(url = "", title = "Nueva pestaña", progress = 0, isLoading = false, canGoBack = false, canGoForward = false) else it }) }
        _isBookmarked.value = false
    }

    fun navigate(input: String) {
        val value = input.trim()
        if (value.isBlank()) return
        val url = when {
            value.startsWith("https://", true) || value.startsWith("http://", true) -> value
            value.contains(' ') || !value.contains('.') -> "https://www.google.com/search?q=${UriEncoder.encode(value)}"
            else -> "https://$value"
        }
        _uiState.update { state -> state.copy(tabs = state.tabs.map { if (it.id == state.activeTabId) it.copy(url = url, title = "Cargando…", progress = 0, isLoading = true) else it }) }
        _isBookmarked.value = repository.isBookmarked(url)
    }

    fun updatePage(tabId: Long, url: String?, title: String?, progress: Int, loading: Boolean, canGoBack: Boolean, canGoForward: Boolean) {
        var finished: BrowserTab? = null
        _uiState.update { state ->
            state.copy(tabs = state.tabs.map { tab ->
                if (tab.id != tabId) tab else {
                    val updatedUrl = url?.takeIf(String::isNotBlank) ?: tab.url
                    val next = tab.copy(url = updatedUrl, title = title?.takeIf(String::isNotBlank) ?: tab.title, progress = progress, isLoading = loading, canGoBack = canGoBack, canGoForward = canGoForward, faviconUrl = updatedUrl.takeIf { it.startsWith("http") }?.let { faviconFor(it) })
                    if (tab.isLoading && !loading && updatedUrl.isNotBlank()) finished = next
                    next
                }
            })
        }
        finished?.let {
            repository.addHistory(HistoryEntry(System.currentTimeMillis(), it.url, it.title, System.currentTimeMillis()))
            _history.value = repository.history()
            if (_uiState.value.activeTabId == tabId) refreshBookmarkState()
        }
    }

    fun setTheme(value: String) { repository.setThemeMode(value); _uiState.update { it.copy(themeMode = value) } }
    fun setDynamicColor(value: Boolean) { repository.setDynamicColor(value); _uiState.update { it.copy(dynamicColor = value) } }
    fun setJavaScript(value: Boolean) { repository.setJavaScriptEnabled(value); _uiState.update { it.copy(javaScriptEnabled = value) } }
    fun refreshDownloads() { _downloads.value = repository.downloads() }
    fun openDownload(id: Long) { repository.openDownload(id) }
    fun queueDownload(url: String, userAgent: String?, disposition: String?, mime: String?) { repository.enqueueDownload(url, userAgent, disposition, mime); refreshDownloads() }

    fun toggleBookmark() {
        val tab = _uiState.value.activeTab
        if (tab.url.isBlank()) return
        _isBookmarked.value = repository.toggleBookmark(BrowserBookmark(tab.url, tab.title))
        _bookmarks.value = repository.bookmarks()
    }

    fun removeBookmark(url: String) { repository.removeBookmark(url); _bookmarks.value = repository.bookmarks(); refreshBookmarkState() }
    fun clearHistory() { repository.clearHistory(); _history.value = emptyList() }
    fun refreshBookmarkState() { _isBookmarked.value = _uiState.value.activeTab.url.let(repository::isBookmarked) }

    private fun faviconFor(url: String): String? = runCatching { "https://www.google.com/s2/favicons?domain=${android.net.Uri.parse(url).host}&sz=64" }.getOrNull()
}

private object UriEncoder {
    fun encode(text: String): String = java.net.URLEncoder.encode(text, Charsets.UTF_8.name())
}
