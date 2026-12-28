package com.example.myapplication.features.library

import android.app.DownloadManager
import android.text.format.DateUtils
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.Download
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.myapplication.browser.model.BrowserBookmark
import com.example.myapplication.browser.model.DownloadEntry
import com.example.myapplication.browser.model.HistoryEntry
import com.example.myapplication.browser.tabs.BrowserViewModel
import com.example.myapplication.core.designsystem.SiteFavicon
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun HistoryScreen(viewModel: BrowserViewModel, onBack: () -> Unit, onOpenUrl: (String) -> Unit) {
    val history by viewModel.history.collectAsState()
    val hasMoreHistory by viewModel.hasMoreHistory.collectAsState()
    var searchText by remember { mutableStateOf("") }
    var confirmClear by remember { mutableStateOf(false) }
    LaunchedEffect(searchText) {
        delay(250)
        viewModel.searchHistory(searchText)
    }
    LibraryScaffold("Historial", Icons.Outlined.History, onBack, action = {
        if (history.isNotEmpty()) IconButton(onClick = { confirmClear = true }) { Icon(Icons.Outlined.DeleteOutline, "Borrar historial") }
    }) {
        Column(Modifier.fillMaxSize()) {
            OutlinedTextField(
                value = searchText,
                onValueChange = { searchText = it },
                modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 8.dp),
                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                label = { Text("Buscar por título, dirección o sitio") },
                singleLine = true,
            )
            if (history.isEmpty()) {
                EmptyLibrary(
                    if (searchText.isBlank()) "Tu historial está limpio" else "No hay resultados",
                    if (searchText.isBlank()) "Las páginas que visites quedarán guardadas aquí."
                    else "Prueba con otro título, dirección o nombre de sitio.",
                    Icons.Outlined.History,
                )
            } else {
                val zone = remember { ZoneId.systemDefault() }
                val groups = history.groupBy { Instant.ofEpochMilli(it.visitedAt).atZone(zone).toLocalDate() }
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    groups.forEach { (day, entries) ->
                        item(key = "history-day-$day") {
                            Text(
                                historyDayLabel(day),
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(top = 12.dp, bottom = 5.dp),
                            )
                        }
                        items(entries, key = { it.id }) { entry ->
                            HistoryRow(
                                entry = entry,
                                onClick = { onOpenUrl(entry.url) },
                                onRemove = { viewModel.removeHistoryEntry(entry.id) },
                            )
                        }
                    }
                    if (hasMoreHistory) {
                        item(key = "history-load-more") {
                            TextButton(
                                onClick = viewModel::loadMoreHistory,
                                modifier = Modifier.fillMaxWidth(),
                            ) { Text("Cargar más") }
                        }
                    }
                }
            }
        }
    }
    if (confirmClear) AlertDialog(
        onDismissRequest = { confirmClear = false },
        title = { Text("¿Borrar el historial?") },
        text = { Text("Se eliminarán las páginas visitadas guardadas en JBrowser.") },
        confirmButton = { TextButton(onClick = { viewModel.clearHistory(); confirmClear = false }) { Text("Borrar") } },
        dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("Cancelar") } }
    )
}

@Composable
fun BookmarksScreen(viewModel: BrowserViewModel, onBack: () -> Unit, onOpenUrl: (String) -> Unit) {
    val bookmarks by viewModel.bookmarks.collectAsState()
    LibraryScaffold("Marcadores", Icons.Outlined.BookmarkBorder, onBack) {
        if (bookmarks.isEmpty()) EmptyLibrary("Guarda lo que te importa", "Toca el marcador en la barra del navegador para guardar una página.", Icons.Outlined.BookmarkBorder)
        else LazyColumn(contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(bookmarks, key = { it.url }) { bookmark -> BookmarkRow(bookmark, { onOpenUrl(bookmark.url) }, { viewModel.removeBookmark(bookmark.url) }) }
        }
    }
}

@Composable
fun DownloadsScreen(viewModel: BrowserViewModel, onBack: () -> Unit) {
    val downloads by viewModel.downloads.collectAsState()
    LaunchedEffect(Unit) { viewModel.refreshDownloads() }
    LibraryScaffold("Descargas", Icons.Outlined.Download, onBack, action = {
        IconButton(onClick = viewModel::refreshDownloads) { Icon(Icons.Outlined.Refresh, "Actualizar descargas") }
    }) {
        if (downloads.isEmpty()) EmptyLibrary("Nada por descargar", "Cuando guardes un archivo, aparecerá aquí.", Icons.Outlined.Download)
        else LazyColumn(contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 18.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(9.dp)) {
            items(downloads, key = { it.id }) { item -> DownloadRow(item) { viewModel.openDownload(item.id) } }
        }
    }
}

@Composable
fun SettingsScreen(
    viewModel: BrowserViewModel,
    onBack: () -> Unit,
    authEmail: String,
    isDeviceLinked: Boolean,
    isRegisteringDevice: Boolean,
    deviceLinkError: String?,
    onRetryDeviceRegistration: () -> Unit,
    onLogout: () -> Unit,
) {
    val state by viewModel.uiState.collectAsState()
    LibraryScaffold("Configuración", Icons.Outlined.Settings, onBack) {
        Column(Modifier.fillMaxSize().padding(horizontal = 19.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Cuenta", style = MaterialTheme.typography.titleLarge)
                Text(authEmail, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    when {
                        isRegisteringDevice -> "Vinculando este dispositivo…"
                        isDeviceLinked -> "Este dispositivo está vinculado a tu cuenta."
                        else -> "Este dispositivo todavía no está vinculado."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = if (deviceLinkError == null) MaterialTheme.colorScheme.onSurfaceVariant
                    else MaterialTheme.colorScheme.error,
                )
                deviceLinkError?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                    Button(
                        onClick = onRetryDeviceRegistration,
                        enabled = !isRegisteringDevice,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        if (isRegisteringDevice) CircularProgressIndicator()
                        else Text("Reintentar vinculación")
                    }
                }
                Button(onClick = onLogout, modifier = Modifier.fillMaxWidth()) {
                    Text("Cerrar sesión")
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Apariencia", style = MaterialTheme.typography.titleLarge)
                Text("Elige el aspecto que acompaña tu navegación.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    listOf("system" to "Sistema", "light" to "Claro", "dark" to "Oscuro").forEach { (value, label) ->
                        val selected = state.themeMode == value
                        Surface(onClick = { viewModel.setTheme(value) }, color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium, modifier = Modifier.weight(1f)) {
                            Text(label, color = if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(vertical = 13.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                        }
                    }
                }
            }
            SettingsToggle("Colores dinámicos", "Usar los tonos de tu dispositivo Android 12 o posterior.", state.dynamicColor, viewModel::setDynamicColor)
            SettingsToggle("JavaScript", "Necesario para usar muchas páginas web interactivas.", state.javaScriptEnabled, viewModel::setJavaScript)
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface), shape = MaterialTheme.shapes.medium) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Privacidad del navegador", style = MaterialTheme.typography.titleMedium)
                    Text("Cámara y micrófono se solicitan por sitio y requieren aprobación de Android. El acceso a ubicación web está desactivado.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Spacer(Modifier.height(1.dp))
            Text("JBrowser · Android System WebView", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun SettingsToggle(title: String, subtitle: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium) {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 11.dp, top = 12.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f).padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(title, style = MaterialTheme.typography.titleSmall)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Switch(checked = checked, onCheckedChange = onCheckedChange)
        }
    }
}

@Composable
private fun LibraryScaffold(title: String, icon: ImageVector, onBack: () -> Unit, action: @Composable () -> Unit = {}, content: @Composable () -> Unit) {
    Scaffold(containerColor = MaterialTheme.colorScheme.background, topBar = {
        Row(Modifier.fillMaxWidth().height(59.dp).padding(start = 8.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Volver") }
            Icon(icon, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(start = 4.dp, end = 11.dp).size(20.dp))
            Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
            action()
        }
    }) { padding -> Column(Modifier.fillMaxSize().padding(padding)) { content() } }
}

@Composable
private fun EmptyLibrary(title: String, description: String, icon: ImageVector) {
    Column(Modifier.fillMaxSize().padding(34.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
        Surface(color = MaterialTheme.colorScheme.primaryContainer, shape = MaterialTheme.shapes.large) {
            Icon(icon, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.padding(20.dp).size(32.dp))
        }
        Spacer(Modifier.height(17.dp))
        Text(title, style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.height(6.dp))
        Text(description, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
    }
}

@Composable
private fun HistoryRow(entry: HistoryEntry, onClick: () -> Unit, onRemove: () -> Unit) {
    Surface(onClick = onClick, color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            SiteFavicon(
                entry.url,
                faviconUrl = entry.faviconUrl,
                fallbackFaviconUrl = entry.faviconFallbackUrl,
            )
            Column(Modifier.weight(1f)) {
                Text(entry.title.ifBlank { entry.url }, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(entry.url.removePrefix("https://").removePrefix("http://"), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Text(DateUtils.getRelativeTimeSpanString(entry.visitedAt).toString(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            IconButton(onClick = onRemove, modifier = Modifier.size(38.dp)) {
                Icon(Icons.Outlined.DeleteOutline, "Eliminar del historial", tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

private fun historyDayLabel(day: LocalDate): String {
    val today = LocalDate.now()
    return when (day) {
        today -> "Hoy"
        today.minusDays(1) -> "Ayer"
        else -> day.format(
            DateTimeFormatter.ofPattern("EEEE, d MMMM yyyy", Locale.getDefault()),
        ).replaceFirstChar { it.titlecase(Locale.getDefault()) }
    }
}

@Composable
private fun BookmarkRow(bookmark: BrowserBookmark, onClick: () -> Unit, onRemove: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.clickable(onClick = onClick).padding(start = 12.dp, end = 3.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            SiteFavicon(bookmark.url)
            Column(Modifier.weight(1f)) {
                Text(bookmark.title.ifBlank { bookmark.url }, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(bookmark.url.removePrefix("https://").removePrefix("http://"), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            IconButton(onClick = onRemove) { Icon(Icons.Outlined.DeleteOutline, "Quitar marcador") }
        }
    }
}

@Composable
private fun DownloadRow(entry: DownloadEntry, onOpen: () -> Unit) {
    val complete = entry.status == DownloadManager.STATUS_SUCCESSFUL
    val failed = entry.status == DownloadManager.STATUS_FAILED
    val status = when (entry.status) {
        DownloadManager.STATUS_SUCCESSFUL -> "Descarga completa · ${sizeLabel(entry.totalBytes)}"
        DownloadManager.STATUS_FAILED -> "No se pudo completar"
        DownloadManager.STATUS_PAUSED -> "En pausa"
        DownloadManager.STATUS_PENDING -> "En espera"
        else -> if (entry.totalBytes > 0) "${sizeLabel(entry.downloadedBytes)} de ${sizeLabel(entry.totalBytes)}" else "Descargando"
    }
    Surface(onClick = onOpen, enabled = complete, color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(11.dp)) {
                Icon(Icons.Outlined.Download, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(21.dp))
                Column(Modifier.weight(1f)) {
                    Text(entry.title, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(status, style = MaterialTheme.typography.bodySmall, color = if (failed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant)
                }
                if (!complete && !failed) CircularProgressIndicator(progress = { entry.progress / 100f }, strokeWidth = 2.dp, modifier = Modifier.size(22.dp))
            }
            if (!complete && !failed && entry.totalBytes > 0) LinearProgressIndicator(progress = { entry.progress / 100f }, modifier = Modifier.fillMaxWidth())
        }
    }
}

private fun sizeLabel(bytes: Long): String = when {
    bytes < 1024 -> "$bytes B"
    bytes < 1024 * 1024 -> "%.1f KB".format(bytes / 1024f)
    else -> "%.1f MB".format(bytes / (1024f * 1024f))
}
