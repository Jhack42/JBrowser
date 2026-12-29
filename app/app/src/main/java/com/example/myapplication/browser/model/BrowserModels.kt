package com.example.myapplication.browser.model

data class BrowserTab(
    val id: Long,
    val url: String = "",
    val title: String = "Nueva pestaña",
    val isLoading: Boolean = false,
    val progress: Int = 0,
    val canGoBack: Boolean = false,
    val canGoForward: Boolean = false,
    val faviconUrl: String? = null,
    val previewUrl: String? = null,
    val isIncognito: Boolean = false,
    val groupId: Long? = null
)

data class BrowserTabGroup(
    val id: Long,
    val title: String,
    val color: String = "#818CF8",
    val collapsed: Boolean = false
)

data class BrowserWorkspace(
    val id: Long,
    val name: String,
    val color: String,
    val isDefault: Boolean,
    val tabs: List<BrowserTab>,
    val groups: List<BrowserTabGroup>,
    val activeTabId: Long,
)

data class BrowserOrganization(
    val workspaces: List<BrowserWorkspace>,
    val activeWorkspaceId: Long,
)

data class BrowserBookmark(val url: String, val title: String)

data class HistoryEntry(
    val id: Long,
    val url: String,
    val title: String,
    val visitedAt: Long,
    val faviconUrl: String? = null,
    val faviconFallbackUrl: String? = null,
)

data class HistoryPage(
    val entries: List<HistoryEntry>,
    val hasMore: Boolean,
)

data class DownloadEntry(
    val id: Long,
    val title: String,
    val url: String,
    val downloadedBytes: Long,
    val totalBytes: Long,
    val status: Int
) {
    val progress: Int
        get() = if (totalBytes > 0) ((downloadedBytes * 100) / totalBytes).toInt() else 0
}

data class BrowserUiState(
    val tabs: List<BrowserTab> = listOf(BrowserTab(id = 1L)),
    val activeTabId: Long = 1L,
    val tabGroups: List<BrowserTabGroup> = emptyList(),
    val workspaces: List<BrowserWorkspace> = emptyList(),
    val activeWorkspaceId: Long = 1L,
    val themeMode: String = "system",
    val dynamicColor: Boolean = true,
    val javaScriptEnabled: Boolean = true
) {
    val activeTab: BrowserTab get() = tabs.firstOrNull { it.id == activeTabId } ?: tabs.first()
    val activeWorkspace: BrowserWorkspace?
        get() = workspaces.firstOrNull { it.id == activeWorkspaceId }
}
