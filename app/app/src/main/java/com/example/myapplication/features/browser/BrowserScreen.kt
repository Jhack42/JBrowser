package com.example.myapplication.features.browser

import android.webkit.WebView
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Tab
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import kotlinx.coroutines.launch
import com.example.myapplication.browser.engine.BrowserEngine
import com.example.myapplication.browser.model.BrowserTab
import com.example.myapplication.browser.tabs.BrowserViewModel
import com.example.myapplication.features.home.HomeScreen

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BrowserScreen(viewModel: BrowserViewModel, openDestination: (String) -> Unit) {
    val state by viewModel.uiState.collectAsState()
    val history by viewModel.history.collectAsState()
    val bookmarks by viewModel.bookmarks.collectAsState()
    val isBookmarked by viewModel.isBookmarked.collectAsState()
    val webViews = remember { mutableStateMapOf<Long, WebView>() }
    val snackbars = remember { SnackbarHostState() }
    val scope = rememberCoroutineScope()
    var showTabs by remember { mutableStateOf(false) }
    var showMenu by remember { mutableStateOf(false) }
    val active = state.activeTab

    BackHandler(enabled = active.canGoBack) { webViews[active.id]?.goBack() }
    Scaffold(snackbarHost = { SnackbarHost(snackbars) }, containerColor = MaterialTheme.colorScheme.background) { inset ->
        Column(Modifier.fillMaxSize().padding(inset)) {
            BrowserTopBar(
                tabCount = state.tabs.size,
                tabs = state.tabs,
                activeTabId = active.id,
                onSelectTab = viewModel::selectTab,
                onCloseTab = viewModel::closeTab,
                onShowTabs = { showTabs = true },
                onShowMenu = { showMenu = true }
            )
            AddressBar(active, isBookmarked, onSubmit = viewModel::navigate, onGoHome = viewModel::goHome)
            AnimatedVisibility(active.isLoading, enter = fadeIn(), exit = fadeOut()) {
                androidx.compose.material3.LinearProgressIndicator(progress = { active.progress / 100f }, modifier = Modifier.fillMaxWidth().height(2.dp))
            }
            Box(Modifier.weight(1f).fillMaxWidth()) {
                BrowserEngine(
                    tabs = state.tabs,
                    activeTabId = active.id,
                    javaScriptEnabled = state.javaScriptEnabled,
                    onPageState = viewModel::updatePage,
                    onDownload = { url, userAgent, disposition, mime ->
                        viewModel.queueDownload(url, userAgent, disposition, mime)
                        scope.launch { snackbars.showSnackbar("La descarga empezó") }
                    },
                    onWebViewReady = { id, view ->
                        if (view == null) webViews.remove(id) else {
                            webViews[id] = view
                            viewModel.restoreWebViewState(id, view)
                        }
                    },
                    onStateSaved = viewModel::saveWebViewState
                )
                if (active.url.isBlank()) {
                    HomeScreen(
                        bookmarks = bookmarks,
                        history = history,
                        onOpenUrl = viewModel::navigate,
                        onOpenBookmarks = { openDestination("bookmarks") },
                        onOpenHistory = { openDestination("history") },
                        modifier = Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background).zIndex(1f)
                    )
                }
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

    if (showTabs) {
        ModalBottomSheet(onDismissRequest = { showTabs = false }, containerColor = MaterialTheme.colorScheme.surface) {
            Column(Modifier.fillMaxWidth().padding(bottom = 26.dp)) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 23.dp, vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Tus pestañas", style = MaterialTheme.typography.headlineMedium)
                        Text("${state.tabs.size} abiertas", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                    }
                    Surface(onClick = { viewModel.newTab(); showTabs = false }, color = MaterialTheme.colorScheme.primaryContainer, shape = CircleShape) {
                        Icon(Icons.Outlined.Add, "Nueva pestaña", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(10.dp).size(22.dp))
                    }
                }
                Spacer(Modifier.height(14.dp))
                state.tabs.forEach { tab ->
                    TabSheetItem(tab, tab.id == active.id, onSelect = { viewModel.selectTab(tab.id); showTabs = false }, onClose = { viewModel.closeTab(tab.id) })
                }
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
                SheetAction("Descargas", Icons.Outlined.ArrowForward) { showMenu = false; openDestination("downloads") }
                SheetAction("Configuración", Icons.Outlined.Settings) { showMenu = false; openDestination("settings") }
                OutlinedButton(onClick = { viewModel.newTab(); showMenu = false }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp), shape = RoundedCornerShape(18.dp)) {
                    Icon(Icons.Outlined.Add, null, modifier = Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Nueva pestaña")
                }
            }
        }
    }
}

@Composable
private fun BrowserTopBar(tabCount: Int, tabs: List<BrowserTab>, activeTabId: Long, onSelectTab: (Long) -> Unit, onCloseTab: (Long) -> Unit, onShowTabs: () -> Unit, onShowMenu: () -> Unit) {
    Column {
        Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 11.dp, top = 11.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Surface(color = MaterialTheme.colorScheme.primary, shape = RoundedCornerShape(11.dp), modifier = Modifier.size(29.dp)) {
                Box(contentAlignment = Alignment.Center) { Text("J", color = MaterialTheme.colorScheme.onPrimary, fontSize = 18.sp, fontWeight = FontWeight.Bold) }
            }
            Spacer(Modifier.width(9.dp))
            Text("JBrowser", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            TextButton(onClick = onShowTabs, contentPadding = PaddingValues(horizontal = 10.dp, vertical = 5.dp)) {
                Icon(Icons.Outlined.Tab, null, modifier = Modifier.size(17.dp)); Spacer(Modifier.width(4.dp)); Text(tabCount.toString())
            }
            IconButton(onClick = onShowMenu, modifier = Modifier.size(40.dp)) { Icon(Icons.Outlined.MoreHoriz, "Más opciones") }
        }
        if (tabs.size > 1) {
            LazyRow(contentPadding = PaddingValues(start = 19.dp, end = 16.dp, bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                items(tabs, key = { it.id }) { tab ->
                    val selected = tab.id == activeTabId
                    Surface(onClick = { onSelectTab(tab.id) }, color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = .65f), shape = RoundedCornerShape(14.dp), modifier = Modifier.width(128.dp)) {
                        Row(Modifier.padding(start = 11.dp, end = 9.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(tab.title.ifBlank { "Nueva pestaña" }, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f), color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant)
                            Icon(Icons.Outlined.Close, "Cerrar pestaña", modifier = Modifier.size(15.dp).clickable { onCloseTab(tab.id) }, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AddressBar(tab: BrowserTab, isBookmarked: Boolean, onSubmit: (String) -> Unit, onGoHome: () -> Unit) {
    var text by remember(tab.id, tab.url) { mutableStateOf(tab.url) }
    val keyboard = LocalSoftwareKeyboardController.current
    val focusManager = LocalFocusManager.current
    val isWeb = tab.url.startsWith("http")
    Surface(color = MaterialTheme.colorScheme.surface, shape = RoundedCornerShape(19.dp), tonalElevation = 1.dp, modifier = Modifier.fillMaxWidth().padding(horizontal = 15.dp, vertical = 5.dp)) {
        Row(Modifier.height(48.dp).padding(start = 13.dp, end = 7.dp), verticalAlignment = Alignment.CenterVertically) {
            if (isWeb && !tab.isLoading) Icon(Icons.Outlined.Lock, "Conexión segura", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(18.dp))
            else if (tab.isLoading) CircularProgressIndicator(strokeWidth = 2.dp, modifier = Modifier.size(17.dp))
            else Icon(Icons.Outlined.Search, "Buscar", tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(19.dp))
            Spacer(Modifier.width(10.dp))
            BasicTextField(
                value = text,
                onValueChange = { text = it },
                modifier = Modifier.weight(1f),
                singleLine = true,
                textStyle = TextStyle(color = MaterialTheme.colorScheme.onSurface, fontSize = 14.sp),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { onSubmit(text); keyboard?.hide(); focusManager.clearFocus() }),
                decorationBox = { inner ->
                    Box {
                        if (text.isBlank()) Text("Buscar o escribir una dirección", color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 14.sp)
                        inner()
                    }
                }
            )
            if (text.isNotBlank()) {
                IconButton(onClick = { text = "" }, modifier = Modifier.size(34.dp)) { Icon(Icons.Outlined.Close, "Borrar", modifier = Modifier.size(17.dp)) }
            } else if (isBookmarked) {
                Icon(Icons.Outlined.Bookmark, "Guardado", tint = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(horizontal = 7.dp).size(17.dp))
            }
        }
    }
}

@Composable
private fun BrowserControls(tab: BrowserTab, isBookmarked: Boolean, onBack: () -> Unit, onForward: () -> Unit, onHome: () -> Unit, onReload: () -> Unit, onBookmark: () -> Unit, onTabs: () -> Unit, onMenu: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surface, tonalElevation = 2.dp) {
        Row(Modifier.fillMaxWidth().height(58.dp).padding(horizontal = 7.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceEvenly) {
            ControlButton(Icons.Outlined.ArrowBack, "Atrás", enabled = tab.canGoBack, onClick = onBack)
            ControlButton(Icons.Outlined.ArrowForward, "Adelante", enabled = tab.canGoForward, onClick = onForward)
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
