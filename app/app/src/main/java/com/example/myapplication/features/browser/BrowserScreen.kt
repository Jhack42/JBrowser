package com.example.myapplication.features.browser

import android.Manifest
import android.content.pm.PackageManager
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.PermissionRequest
import android.webkit.WebView
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Tab
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import coil3.compose.AsyncImage
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import androidx.core.content.ContextCompat
import com.example.myapplication.browser.engine.BrowserEngine
import com.example.myapplication.browser.model.BrowserTab
import com.example.myapplication.browser.model.BrowserTabGroup
import com.example.myapplication.browser.model.BrowserWorkspace
import com.example.myapplication.browser.tabs.BrowserViewModel
import com.example.myapplication.features.home.HomeScreen
import com.example.myapplication.features.search.AddressBar

private data class LinkContextMenuData(
    val url: String,
    val title: String?,
    val text: String?
)

private data class WorkspaceDialogState(val workspace: BrowserWorkspace? = null)

private data class TabGroupDialogState(val group: BrowserTabGroup? = null)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BrowserScreen(viewModel: BrowserViewModel, openDestination: (String) -> Unit) {
    val state by viewModel.uiState.collectAsState()
    val recentHistory by viewModel.recentHistory.collectAsState()
    val quickSuggestions by viewModel.quickSuggestions.collectAsState()
    val bookmarks by viewModel.bookmarks.collectAsState()
    val isBookmarked by viewModel.isBookmarked.collectAsState()
    val webViews = remember { mutableStateMapOf<Long, WebView>() }
    val snackbars = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    var showTabs by remember { mutableStateOf(false) }
    var showMenu by remember { mutableStateOf(false) }
    var showWorkspaces by remember { mutableStateOf(false) }
    var workspaceDialog by remember { mutableStateOf<WorkspaceDialogState?>(null) }
    var groupDialog by remember { mutableStateOf<TabGroupDialogState?>(null) }
    var tabSearch by remember { mutableStateOf("") }
    var linkMenu by remember { mutableStateOf<LinkContextMenuData?>(null) }
    var previewLink by remember { mutableStateOf<String?>(null) }
    var webPermissionRequest by remember { mutableStateOf<PermissionRequest?>(null) }
    val context = LocalContext.current
    val density = androidx.compose.ui.platform.LocalDensity.current
    val scrollThresholdPx = with(density) { 12.dp.toPx() }
    val window = (context as? androidx.activity.ComponentActivity)?.window
    val webPermissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
        val pending = webPermissionRequest
        if (pending != null) {
            val allowed = pending.resources.all { resource ->
                platformPermissionFor(resource)?.let { results[it] == true || ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED } == true
            }
            runCatching { if (allowed) pending.grant(pending.resources) else pending.deny() }
            webPermissionRequest = null
        }
    }
    val active = state.activeTab
    var barsHidden by remember(active.id, active.url) { mutableStateOf(false) }
    var scrollAccumulator by remember(active.id, active.url) { mutableStateOf(0) }
    var topBarHeight by remember(density) { mutableStateOf(with(density) { 58.dp.roundToPx() }) }
    var bottomBarHeight by remember { mutableStateOf(0) }
    val topBarProgress by animateFloatAsState(
        targetValue = if (barsHidden) 0f else 1f,
        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
        label = "top-browser-bar-progress"
    )
    val topBarTranslation = -(topBarHeight.toFloat() * (1f - topBarProgress))
    val bottomBarTranslation by animateFloatAsState(
        targetValue = if (barsHidden) bottomBarHeight.toFloat() + 1f else 0f,
        animationSpec = tween(durationMillis = 360, easing = FastOutSlowInEasing),
        label = "bottom-browser-bar"
    )
    val onWebScroll = { tabId: Long, scrollY: Int, oldScrollY: Int ->
        if (tabId == active.id) {
            val delta = scrollY - oldScrollY
            if (scrollY <= 0) {
                scrollAccumulator = 0
                barsHidden = false
            } else if (delta != 0) {
                if (delta * scrollAccumulator < 0) scrollAccumulator = 0
                scrollAccumulator += delta
                if (scrollAccumulator.toFloat() >= scrollThresholdPx) {
                    barsHidden = true
                    scrollAccumulator = 0
                } else if (scrollAccumulator.toFloat() <= -scrollThresholdPx) {
                    barsHidden = false
                    scrollAccumulator = 0
                }
            }
        }
    }

    LaunchedEffect(showTabs, active.id) {
        if (showTabs && active.url.isNotBlank()) {
            delay(180)
            webViews[active.id]?.let { view ->
                window?.let { activityWindow ->
                    view.post { viewModel.captureTabPreview(active.id, view, activityWindow) }
                }
            }
        }
    }

    BackHandler(enabled = active.canGoBack) { webViews[active.id]?.goBack() }
    Scaffold(snackbarHost = { SnackbarHost(snackbars) }, containerColor = MaterialTheme.colorScheme.background) { inset ->
        Box(Modifier.fillMaxSize().padding(inset).clipToBounds()) {
            Column(Modifier.fillMaxSize()) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .height(with(density) { (topBarHeight * topBarProgress).toInt().toDp() })
                        .onSizeChanged {
                            if (it.height > 0 && topBarProgress >= .99f) {
                                topBarHeight = it.height
                            }
                        }
                        .graphicsLayer { translationY = topBarTranslation }
                ) {
                    AddressBar(active, isBookmarked, onSubmit = viewModel::navigate)
                    AnimatedVisibility(active.isLoading, enter = fadeIn(), exit = fadeOut()) {
                        androidx.compose.material3.LinearProgressIndicator(progress = { active.progress / 100f }, modifier = Modifier.fillMaxWidth().height(2.dp))
                    }
                }
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    if (active.url.isBlank()) {
                        HomeScreen(
                            bookmarks = bookmarks,
                            history = recentHistory,
                            quickSuggestions = quickSuggestions,
                            onOpenUrl = viewModel::navigate,
                            onSearchQueryChange = viewModel::searchQuickSuggestions,
                            onOpenBookmarks = { openDestination("bookmarks") },
                            onOpenHistory = { openDestination("history") },
                            modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)
                        )
                    } else {
                        BrowserEngine(
                            tabs = state.tabs,
                            activeTabId = active.id,
                            javaScriptEnabled = state.javaScriptEnabled,
                            onPageState = viewModel::updatePage,
                            onFavicon = viewModel::updateFavicon,
                            onDownload = { url, userAgent, disposition, mime ->
                                viewModel.queueDownload(url, userAgent, disposition, mime)
                                scope.launch { snackbars.showSnackbar("La descarga empezó") }
                            },
                            onWebPermissionRequest = { request ->
                                if (webPermissionRequest == null) webPermissionRequest = request else runCatching { request.deny() }
                            },
                            onWebViewReady = { id, view ->
                                if (view == null) webViews.remove(id) else {
                                    webViews[id] = view
                                    viewModel.restoreWebViewState(id, view)
                                }
                            },
                            onStateSaved = viewModel::saveWebViewState,
                            onLinkLongPress = { url, title, text ->
                                linkMenu = LinkContextMenuData(url, title, text)
                            },
                            onScroll = onWebScroll
                        )
                    }
                }
            }
            val activeGroupTabs = active.groupId?.let { groupId ->
                state.tabs.filter { it.groupId == groupId }
            }.orEmpty()
            Column(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .onSizeChanged { bottomBarHeight = it.height }
                    .graphicsLayer { translationY = bottomBarTranslation }
                    .zIndex(1f)
            ) {
                if (activeGroupTabs.isNotEmpty()) {
                    GroupTabStrip(
                        tabs = activeGroupTabs,
                        activeTabId = active.id,
                        onSelectTab = viewModel::selectTab,
                        onNewTab = viewModel::newTab
                    )
                }
                BrowserControls(
                    tab = active,
                    isBookmarked = isBookmarked,
                    onBack = { webViews[active.id]?.goBack() },
                    onForward = { webViews[active.id]?.goForward() },
                    onHome = viewModel::goHome,
                    onReload = { if (active.isLoading) webViews[active.id]?.stopLoading() else webViews[active.id]?.reload() },
                    onBookmark = viewModel::toggleBookmark,
                    onTabs = { showTabs = true },
                    onMenu = { showMenu = true }
                )
            }
        }
    }

    if (showTabs) {
        TabOverviewSheet(
            tabs = state.tabs,
            groups = state.tabGroups,
            activeTabId = active.id,
            search = tabSearch,
            onSearchChange = { tabSearch = it },
            onDismiss = { showTabs = false },
            onSelectTab = { viewModel.selectTab(it); showTabs = false },
            onCloseTab = viewModel::closeTab,
            onNewTab = { viewModel.newTab(); showTabs = false },
            onCreateGroup = { groupDialog = TabGroupDialogState() },
            onEditGroup = { group -> groupDialog = TabGroupDialogState(group) },
            onDeleteGroup = viewModel::deleteTabGroup,
        )
    }
    groupDialog?.let { dialog ->
        TabGroupDialog(
            initialName = dialog.group?.title.orEmpty(),
            onDismiss = { groupDialog = null },
            onConfirm = { name ->
                if (dialog.group == null) viewModel.createTabGroup(name)
                else viewModel.updateTabGroup(dialog.group.id, name)
                groupDialog = null
            }
        )
    }
    if (showWorkspaces) {
        WorkspaceSheet(
            workspaces = state.workspaces,
            activeWorkspaceId = state.activeWorkspaceId,
            onDismiss = { showWorkspaces = false },
            onSelect = { workspace ->
                viewModel.switchWorkspace(workspace.id)
                showWorkspaces = false
            },
            onCreate = { workspaceDialog = WorkspaceDialogState() },
            onEdit = { workspace -> workspaceDialog = WorkspaceDialogState(workspace) },
            onDelete = viewModel::deleteWorkspace,
        )
    }
    workspaceDialog?.let { dialog ->
        WorkspaceDialog(
            initial = dialog.workspace,
            onDismiss = { workspaceDialog = null },
            onConfirm = { name, color ->
                if (dialog.workspace == null) viewModel.createWorkspace(name, color)
                else viewModel.updateWorkspace(dialog.workspace.id, name, color)
                workspaceDialog = null
            },
        )
    }
    linkMenu?.let { link ->
        ModalBottomSheet(
            onDismissRequest = { linkMenu = null },
            containerColor = MaterialTheme.colorScheme.surface,
            shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
        ) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 21.dp).padding(bottom = 25.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.surfaceVariant,
                        modifier = Modifier.size(44.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                Uri.parse(link.url).host.orEmpty().firstOrNull()?.uppercase() ?: "W",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = androidx.compose.ui.text.font.FontWeight.Bold
                            )
                        }
                    }
                    Column(Modifier.weight(1f)) {
                        Text(link.title?.takeIf(String::isNotBlank) ?: "Enlace", maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(link.url, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                Spacer(Modifier.height(12.dp))
                SheetAction("Abrir en una pestaña nueva", Icons.Outlined.Add) {
                    viewModel.openLink(link.url)
                    linkMenu = null
                }
                SheetAction("Abrir en pestaña nueva en grupo", Icons.Outlined.Layers) {
                    viewModel.openLink(link.url, inNewGroup = true)
                    linkMenu = null
                }
                SheetAction("Abrir en pestaña de incógnito", Icons.Outlined.Refresh) {
                    viewModel.openLink(link.url, incognito = true)
                    linkMenu = null
                }
                SheetAction("Obtener vista previa de la página", Icons.Outlined.Search) {
                    previewLink = link.url
                    linkMenu = null
                }
                SheetAction("Copiar dirección del vínculo", Icons.Outlined.Add) {
                    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    clipboard.setPrimaryClip(ClipData.newPlainText("Dirección", link.url))
                    linkMenu = null
                }
                SheetAction("Copiar enlace limpio", Icons.Outlined.Add) {
                    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    val clean = Uri.parse(link.url).buildUpon().clearQuery().build().toString()
                    clipboard.setPrimaryClip(ClipData.newPlainText("Enlace limpio", clean))
                    linkMenu = null
                }
                link.text?.takeIf(String::isNotBlank)?.let { text ->
                    SheetAction("Copiar texto del vínculo", Icons.Outlined.Add) {
                        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                        clipboard.setPrimaryClip(ClipData.newPlainText("Texto", text))
                        linkMenu = null
                    }
                }
                SheetAction("Descargar vínculo", Icons.Outlined.Add) {
                    viewModel.queueDownload(link.url, null, null, null)
                    linkMenu = null
                }
                SheetAction("Agregar a la Lista de lectura", Icons.Outlined.BookmarkBorder) {
                    viewModel.addBookmarkLink(link.url, link.title ?: Uri.parse(link.url).host.orEmpty())
                    linkMenu = null
                }
                SheetAction("Compartir vínculo", Icons.Outlined.MoreHoriz) {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, link.url)
                        putExtra(Intent.EXTRA_SUBJECT, link.title)
                    }
                    context.startActivity(Intent.createChooser(intent, "Compartir vínculo"))
                    linkMenu = null
                }
            }
        }
    }
    previewLink?.let { url ->
        ModalBottomSheet(
            onDismissRequest = { previewLink = null },
            containerColor = MaterialTheme.colorScheme.surface
        ) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 16.dp)) {
                Text(url, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Spacer(Modifier.height(8.dp))
                AndroidView(
                    factory = { viewContext ->
                        WebView(viewContext).apply {
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            loadUrl(url)
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(460.dp).clip(RoundedCornerShape(18.dp))
                )
            }
        }
    }
    if (showMenu) {
        ModalBottomSheet(onDismissRequest = { showMenu = false }, containerColor = MaterialTheme.colorScheme.surface) {
            Column(Modifier.fillMaxWidth().padding(horizontal = 21.dp).padding(bottom = 25.dp)) {
                Text("JBrowser", style = MaterialTheme.typography.headlineMedium)
                Text("Tu web, a tu manera", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                Spacer(Modifier.height(14.dp))
                SheetAction("Añadir a marcadores", if (isBookmarked) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder) { viewModel.toggleBookmark(); showMenu = false }
                HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = .55f))
                SheetAction("Marcadores", Icons.Outlined.BookmarkBorder) { showMenu = false; openDestination("bookmarks") }
                SheetAction("Historial", Icons.Outlined.Refresh) { showMenu = false; openDestination("history") }
                SheetAction("Descargas", Icons.AutoMirrored.Outlined.ArrowForward) { showMenu = false; openDestination("downloads") }
                SheetAction("Espacios", Icons.Outlined.Layers) { showMenu = false; showWorkspaces = true }
                SheetAction("Configuración", Icons.Outlined.Settings) { showMenu = false; openDestination("settings") }
                OutlinedButton(onClick = { viewModel.newTab(); showMenu = false }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), shape = RoundedCornerShape(18.dp)) {
                    Icon(Icons.Outlined.Add, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Nueva pestaña")
                }
            }
        }
    }
    webPermissionRequest?.let { request ->
        val resources = request.resources.toList()
        val permissionNames = resources.mapNotNull { resource ->
            when (resource) {
                PermissionRequest.RESOURCE_VIDEO_CAPTURE -> "la cámara"
                PermissionRequest.RESOURCE_AUDIO_CAPTURE -> "el micrófono"
                else -> null
            }
        }
        val secureOrigin = request.origin.scheme.equals("https", ignoreCase = true)
        AlertDialog(
            onDismissRequest = { runCatching { request.deny() }; webPermissionRequest = null },
            title = { Text("Permiso para este sitio") },
            text = {
                Text(if (secureOrigin && permissionNames.isNotEmpty()) "${request.origin.host} solicita acceso a ${permissionNames.joinToString(" y ")}. Android también pedirá el permiso del dispositivo." else "JBrowser solo concede cámara o micrófono a sitios seguros y compatibles.")
            },
            confirmButton = {
                TextButton(onClick = {
                    val nativePermissions = resources.mapNotNull(::platformPermissionFor).distinct()
                    if (!secureOrigin || nativePermissions.size != resources.size || nativePermissions.isEmpty()) {
                        runCatching { request.deny() }
                        webPermissionRequest = null
                    } else {
                        val missing = nativePermissions.filter { ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED }
                        if (missing.isEmpty()) {
                            runCatching { request.grant(resources.toTypedArray()) }
                            webPermissionRequest = null
                        } else webPermissionLauncher.launch(missing.toTypedArray())
                    }
                }) { Text("Permitir") }
            },
            dismissButton = {
                TextButton(onClick = { runCatching { request.deny() }; webPermissionRequest = null }) { Text("Denegar") }
            }
        )
    }
}

private fun platformPermissionFor(resource: String): String? = when (resource) {
    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
    else -> null
}

@Composable
private fun GroupTabStrip(
    tabs: List<BrowserTab>,
    activeTabId: Long,
    onSelectTab: (Long) -> Unit,
    onNewTab: () -> Unit
) {
    Surface(
        color = MaterialTheme.colorScheme.background,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .height(50.dp)
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(9.dp)
        ) {
            tabs.forEach { tab ->
                val selected = tab.id == activeTabId
                Surface(
                    onClick = { onSelectTab(tab.id) },
                    shape = CircleShape,
                    color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant,
                    border = if (selected) androidx.compose.foundation.BorderStroke(
                        2.dp,
                        MaterialTheme.colorScheme.primary
                    ) else null,
                    modifier = Modifier.size(38.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        BrowserTabFavicon(tab, if (selected) 34.dp else 32.dp)
                    }
                }
            }
            Surface(
                onClick = onNewTab,
                shape = CircleShape,
                color = Color.Transparent,
                modifier = Modifier.size(38.dp)
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(Icons.Outlined.Add, "Nueva pestaña en el grupo", tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

@Composable
private fun BrowserControls(tab: BrowserTab, isBookmarked: Boolean, onBack: () -> Unit, onForward: () -> Unit, onHome: () -> Unit, onReload: () -> Unit, onBookmark: () -> Unit, onTabs: () -> Unit, onMenu: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp) {
        Row(Modifier.fillMaxWidth().height(58.dp).padding(horizontal = 7.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceEvenly) {
            ControlButton(Icons.AutoMirrored.Outlined.ArrowBack, "Atrás", enabled = tab.canGoBack, onClick = onBack)
            ControlButton(Icons.AutoMirrored.Outlined.ArrowForward, "Adelante", enabled = tab.canGoForward, onClick = onForward)
            ControlButton(if (tab.isLoading) Icons.Outlined.Close else Icons.Outlined.Refresh, if (tab.isLoading) "Detener carga" else "Actualizar", enabled = tab.url.isNotBlank(), onClick = onReload, selected = tab.isLoading)
            ControlButton(Icons.Outlined.Home, "Inicio", onClick = onHome)
            ControlButton(if (isBookmarked) Icons.Outlined.Bookmark else Icons.Outlined.BookmarkBorder, "Guardar", onClick = onBookmark, selected = isBookmarked)
            ControlButton(Icons.Outlined.Tab, "Pestañas", onClick = onTabs, badge = true)
            ControlButton(Icons.Outlined.MoreHoriz, "Más", onClick = onMenu)
        }
    }
}

@Composable
private fun ControlButton(icon: androidx.compose.ui.graphics.vector.ImageVector, description: String, enabled: Boolean = true, selected: Boolean = false, badge: Boolean = false, onClick: () -> Unit) {
    val color by animateFloatAsState(if (enabled) 1f else .35f, label = "browser-control")
    Box(Modifier.size(42.dp), contentAlignment = Alignment.Center) {
        Surface(onClick = onClick, enabled = enabled, color = if (selected) MaterialTheme.colorScheme.primaryContainer else Color.Transparent, shape = CircleShape, modifier = Modifier.size(40.dp).alpha(color)) {
            Box(contentAlignment = Alignment.Center) { Icon(icon, description, tint = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(20.dp)) }
        }
        if (badge) Surface(color = MaterialTheme.colorScheme.primary, shape = CircleShape, modifier = Modifier.align(Alignment.TopEnd).size(7.dp)) {}
    }
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
private fun TabOverviewSheet(
    tabs: List<BrowserTab>,
    groups: List<BrowserTabGroup>,
    activeTabId: Long,
    search: String,
    onSearchChange: (String) -> Unit,
    onDismiss: () -> Unit,
    onSelectTab: (Long) -> Unit,
    onCloseTab: (Long) -> Unit,
    onNewTab: () -> Unit,
    onCreateGroup: () -> Unit,
    onEditGroup: (BrowserTabGroup) -> Unit,
    onDeleteGroup: (Long) -> Unit,
) {
    var expandedGroupId by remember { mutableStateOf<Long?>(null) }
    val expandedGroup = groups.firstOrNull { it.id == expandedGroupId }
    val expandedTabs = if (expandedGroup != null) tabs.filter { it.groupId == expandedGroup.id } else emptyList()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.background,
        modifier = Modifier.fillMaxHeight(.96f)
    ) {
        Column(Modifier.fillMaxSize()) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 18.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = search,
                    onValueChange = onSearchChange,
                    placeholder = { Text("Realiza búsquedas en las pestañas") },
                    leadingIcon = { Icon(Icons.Outlined.Search, null) },
                    singleLine = true,
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(7.dp))
                IconButton(onClick = onCreateGroup) {
                    Icon(Icons.Outlined.Layers, "Crear grupo")
                }
                IconButton(onClick = onNewTab) {
                    Icon(Icons.Outlined.Add, "Nueva pestaña")
                }
            }

            val query = search.trim().lowercase()
            val matchingTabs = if (query.isEmpty()) tabs else tabs.filter {
                it.title.lowercase().contains(query) || it.url.lowercase().contains(query)
            }

            if (matchingTabs.isEmpty()) {
                Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                    Text("No hay pestañas que coincidan", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else if (expandedGroup != null) {
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = { expandedGroupId = null }) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Cerrar grupo")
                    }
                    Text(expandedGroup.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                    IconButton(onClick = onNewTab) {
                        Icon(Icons.Outlined.Add, "Nueva pestaña")
                    }
                }
                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    modifier = Modifier.weight(1f).fillMaxWidth(),
                    contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 8.dp, bottom = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    items(expandedTabs, key = { it.id }) { tab ->
                        TabOverviewCard(tab, tab.id == activeTabId, onSelectTab, onCloseTab)
                    }
                }
            } else {
                LazyVerticalGrid(
                    columns = GridCells.Fixed(2),
                    modifier = Modifier.weight(1f).fillMaxWidth(),
                    contentPadding = PaddingValues(start = 14.dp, end = 14.dp, top = 12.dp, bottom = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    if (query.isNotEmpty()) {
                        items(matchingTabs, key = { it.id }) { tab ->
                            TabOverviewCard(tab, tab.id == activeTabId, onSelectTab, onCloseTab)
                        }
                    } else {
                        val ungrouped = matchingTabs.filter { tab -> tab.groupId == null }
                        if (ungrouped.isNotEmpty()) {
                            item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) {
                                TabGroupHeader(
                                    title = "Pestañas abiertas",
                                    count = ungrouped.size,
                                    onAdd = onNewTab
                                )
                            }
                            items(ungrouped, key = { it.id }) { tab ->
                                TabOverviewCard(tab, tab.id == activeTabId, onSelectTab, onCloseTab)
                            }
                        }
                        groups.forEach { group ->
                            val groupedTabs = matchingTabs.filter { it.groupId == group.id }
                            if (groupedTabs.isNotEmpty()) {
                                item(span = { androidx.compose.foundation.lazy.grid.GridItemSpan(2) }) {
                                    TabGroupCard(
                                        group = group,
                                        tabs = groupedTabs,
                                        activeTabId = activeTabId,
                                        onOpenGroup = { expandedGroupId = group.id },
                                        onSelectTab = onSelectTab,
                                        onCloseTab = onCloseTab,
                                        onEdit = { onEditGroup(group) },
                                        onDelete = { onDeleteGroup(group.id) },
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Row(
                Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    onClick = onNewTab,
                    color = MaterialTheme.colorScheme.primaryContainer,
                    shape = CircleShape,
                    modifier = Modifier.size(54.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.Add, "Nueva pestaña", tint = MaterialTheme.colorScheme.primary)
                    }
                }
                Spacer(Modifier.weight(1f))
                IconButton(onClick = onCreateGroup) {
                    Icon(Icons.Outlined.Layers, "Crear grupo")
                }
            }
        }
    }
}

@Composable
private fun TabGroupCard(
    group: BrowserTabGroup,
    tabs: List<BrowserTab>,
    activeTabId: Long,
    onOpenGroup: () -> Unit,
    onSelectTab: (Long) -> Unit,
    onCloseTab: (Long) -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
) {
    Surface(
        onClick = onOpenGroup,
        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = .32f),
        shape = RoundedCornerShape(24.dp),
        modifier = Modifier.fillMaxWidth().height(224.dp)
    ) {
        Column(Modifier.fillMaxSize().padding(10.dp)) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 2.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(Icons.Outlined.Layers, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(7.dp))
                Text(group.title, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${tabs.size}", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                IconButton(onClick = onEdit, modifier = Modifier.size(26.dp)) {
                    Icon(Icons.Outlined.Edit, "Editar grupo", modifier = Modifier.size(15.dp))
                }
                IconButton(onClick = onDelete, modifier = Modifier.size(26.dp)) {
                    Icon(Icons.Outlined.Delete, "Eliminar grupo", modifier = Modifier.size(15.dp))
                }
            }
            Row(
                Modifier.weight(1f).fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Column(Modifier.weight(1f).fillMaxSize(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    tabs.take(2).forEach { tab ->
                        TabGroupMiniCard(tab, tab.id == activeTabId, onSelectTab, onCloseTab, Modifier.weight(1f))
                    }
                }
                Column(Modifier.weight(1f).fillMaxSize(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    tabs.drop(2).take(2).forEach { tab ->
                        TabGroupMiniCard(tab, tab.id == activeTabId, onSelectTab, onCloseTab, Modifier.weight(1f))
                    }
                }
            }
        }
    }
}

@Composable
private fun TabGroupMiniCard(
    tab: BrowserTab,
    selected: Boolean,
    onSelectTab: (Long) -> Unit,
    onCloseTab: (Long) -> Unit,
    modifier: Modifier
) {
    Surface(
        onClick = { onSelectTab(tab.id) },
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(14.dp),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(Modifier.fillMaxSize()) {
            Row(
                Modifier.fillMaxWidth().height(28.dp).padding(start = 7.dp, end = 3.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BrowserTabFavicon(tab, 22.dp)
                Spacer(Modifier.width(5.dp))
                Text(
                    tab.title.ifBlank { "Nueva pestaña" },
                    style = MaterialTheme.typography.labelSmall,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                IconButton(onClick = { onCloseTab(tab.id) }, modifier = Modifier.size(24.dp)) {
                    Icon(Icons.Outlined.Close, "Cerrar pestaña", modifier = Modifier.size(12.dp))
                }
            }
            Box(
                Modifier.weight(1f).fillMaxWidth().padding(3.dp).clip(RoundedCornerShape(10.dp))
                    .background(MaterialTheme.colorScheme.surfaceVariant)
            ) {
                if (tab.previewUrl != null) {
                    AsyncImage(
                        model = tab.previewUrl,
                        contentDescription = "Vista previa de ${tab.title}",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomStart) {
                        Text(
                            tab.url.removePrefix("https://").removePrefix("http://").ifBlank { "Página de inicio" },
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(5.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun BrowserTabFavicon(tab: BrowserTab, size: androidx.compose.ui.unit.Dp = 30.dp) {
    val host = remember(tab.url) { runCatching { Uri.parse(tab.url).host }.getOrNull().orEmpty() }
    Surface(
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surface,
        modifier = Modifier.size(size)
    ) {
        Box(contentAlignment = Alignment.Center) {
            val model = tab.faviconUrl
                ?: host.takeIf { it.isNotBlank() }?.let { "https://www.google.com/s2/favicons?domain=$it&sz=64" }
            if (model != null) {
                AsyncImage(
                    model = model,
                    contentDescription = tab.title,
                    modifier = Modifier.size((size.value * .68f).dp).clip(CircleShape),
                    contentScale = ContentScale.Fit
                )
            } else {
                Text(
                    tab.title.firstOrNull()?.uppercase() ?: "W",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = androidx.compose.ui.text.font.FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }
    }
}

@Composable
private fun TabGroupHeader(title: String, count: Int, onAdd: (() -> Unit)? = null) {
    Row(
        Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 2.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(Icons.Outlined.Layers, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
        Spacer(Modifier.width(7.dp))
        Text("$title · $count pestañas", style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
        if (onAdd != null) {
            IconButton(onClick = onAdd, modifier = Modifier.size(34.dp)) {
                Icon(Icons.Outlined.Add, "Nueva pestaña", modifier = Modifier.size(19.dp))
            }
        }
    }
}

@Composable
private fun TabOverviewCard(
    tab: BrowserTab,
    selected: Boolean,
    onSelectTab: (Long) -> Unit,
    onCloseTab: (Long) -> Unit
) {
    val accent = when (tab.id.mod(4)) {
        0 -> Color(0xFFE87979)
        1 -> Color(0xFF4CA5A1)
        2 -> Color(0xFFB58AD6)
        else -> Color(0xFFD7A76B)
    }
    Surface(
        onClick = { onSelectTab(tab.id) },
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
        shape = RoundedCornerShape(24.dp),
        modifier = Modifier.fillMaxWidth().aspectRatio(.78f)
    ) {
        Column(Modifier.fillMaxSize()) {
            Row(
                Modifier.fillMaxWidth().padding(start = 13.dp, end = 7.dp, top = 8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                BrowserTabFavicon(tab, 26.dp)
                Spacer(Modifier.width(8.dp))
                Text(
                    tab.title.ifBlank { "Nueva pestaña" },
                    style = MaterialTheme.typography.labelLarge,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                IconButton(onClick = { onCloseTab(tab.id) }, modifier = Modifier.size(32.dp)) {
                    Icon(Icons.Outlined.Close, "Cerrar pestaña", modifier = Modifier.size(16.dp))
                }
            }
            Box(
                Modifier.fillMaxSize().padding(7.dp).clip(RoundedCornerShape(18.dp))
                    .background(
                        Brush.linearGradient(
                            listOf(accent.copy(alpha = .75f), accent.copy(alpha = .16f), Color.Black.copy(alpha = .16f))
                        )
                    )
            ) {
                if (tab.previewUrl != null) {
                    AsyncImage(
                        model = tab.previewUrl,
                        contentDescription = "Vista previa de ${tab.title}",
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                }
                Column(
                    Modifier.align(Alignment.BottomStart).fillMaxWidth()
                        .background(Color.Black.copy(alpha = .28f)).padding(horizontal = 10.dp, vertical = 8.dp)
                ) {
                    Text(
                        tab.url.removePrefix("https://").removePrefix("http://").ifBlank { "Página de inicio" },
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
private fun TabGroupDialog(
    initialName: String,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    var name by remember(initialName) { mutableStateOf(initialName) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Nuevo grupo") },
        text = {
            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                singleLine = true,
                label = { Text("Nombre del grupo") }
            )
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(name) }) { Text("Crear") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancelar") }
        }
    )
}

@Composable
@OptIn(ExperimentalMaterial3Api::class)
private fun WorkspaceSheet(
    workspaces: List<BrowserWorkspace>,
    activeWorkspaceId: Long,
    onDismiss: () -> Unit,
    onSelect: (BrowserWorkspace) -> Unit,
    onCreate: () -> Unit,
    onEdit: (BrowserWorkspace) -> Unit,
    onDelete: (Long) -> Unit,
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = MaterialTheme.colorScheme.background,
    ) {
        Column(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Tus espacios", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                IconButton(onClick = onCreate) {
                    Icon(Icons.Outlined.Add, "Crear espacio")
                }
            }
            Text(
                "Cada espacio conserva sus propias pestañas y grupos.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(12.dp))
            workspaces.forEach { workspace ->
                Surface(
                    onClick = { onSelect(workspace) },
                    color = if (workspace.id == activeWorkspaceId) {
                        MaterialTheme.colorScheme.primaryContainer
                    } else {
                        MaterialTheme.colorScheme.surface
                    },
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                ) {
                    Row(
                        Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            color = workspaceColor(workspace.color),
                            shape = CircleShape,
                            modifier = Modifier.size(16.dp),
                        ) {}
                        Spacer(Modifier.width(12.dp))
                        Text(workspace.name, modifier = Modifier.weight(1f))
                        if (workspace.id == activeWorkspaceId) {
                            Text("Activo", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        }
                        IconButton(onClick = { onEdit(workspace) }, modifier = Modifier.size(34.dp)) {
                            Icon(Icons.Outlined.Edit, "Editar espacio", modifier = Modifier.size(17.dp))
                        }
                        IconButton(
                            onClick = { onDelete(workspace.id) },
                            enabled = !workspace.isDefault,
                            modifier = Modifier.size(34.dp),
                        ) {
                            Icon(Icons.Outlined.Delete, "Eliminar espacio", modifier = Modifier.size(17.dp))
                        }
                    }
                }
            }
            Spacer(Modifier.height(18.dp))
        }
    }
}

@Composable
private fun WorkspaceDialog(
    initial: BrowserWorkspace?,
    onDismiss: () -> Unit,
    onConfirm: (String, String) -> Unit,
) {
    var name by remember(initial) { mutableStateOf(initial?.name.orEmpty()) }
    var color by remember(initial) { mutableStateOf(initial?.color ?: WORKSPACE_COLORS.first()) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (initial == null) "Nuevo espacio" else "Editar espacio") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    singleLine = true,
                    label = { Text("Nombre del espacio") },
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    WORKSPACE_COLORS.forEach { candidate ->
                        Surface(
                            onClick = { color = candidate },
                            color = workspaceColor(candidate),
                            shape = CircleShape,
                            border = if (candidate == color) androidx.compose.foundation.BorderStroke(2.dp, MaterialTheme.colorScheme.onSurface) else null,
                            modifier = Modifier.size(34.dp),
                        ) {}
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { onConfirm(name, color) },
                enabled = name.trim().isNotBlank(),
            ) { Text(if (initial == null) "Crear" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

private fun workspaceColor(value: String): Color = runCatching {
    Color(android.graphics.Color.parseColor(value))
}.getOrDefault(Color(0xFF818CF8))

private val WORKSPACE_COLORS = listOf(
    "#818CF8",
    "#60A5FA",
    "#34D399",
    "#FBBF24",
    "#FB7185",
    "#C084FC",
)

@Composable
private fun TabSheetItem(tab: BrowserTab, selected: Boolean, onSelect: () -> Unit, onClose: () -> Unit) {
    Surface(onClick = onSelect, color = if (selected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = .5f) else Color.Transparent, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 3.dp), shape = MaterialTheme.shapes.medium) {
        Row(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(tab.title, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(tab.url.ifBlank { "Página de inicio" }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            IconButton(onClick = onClose, modifier = Modifier.size(35.dp)) { Icon(Icons.Outlined.Close, "Cerrar pestaña", modifier = Modifier.size(18.dp)) }
        }
    }
}

@Composable
private fun SheetAction(title: String, icon: androidx.compose.ui.graphics.vector.ImageVector, onClick: () -> Unit) {
    Surface(onClick = onClick, color = Color.Transparent, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.height(51.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(15.dp)) {
            Icon(icon, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(21.dp))
            Text(title, style = MaterialTheme.typography.bodyLarge)
        }
    }
}
