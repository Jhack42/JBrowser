package com.example.myapplication.core.designsystem

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.material3.Text
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage

@Composable
fun SiteFavicon(url: String, modifier: Modifier = Modifier, faviconUrl: String? = null) {
    val host = remember(url) { runCatching { android.net.Uri.parse(url).host }.getOrNull().orEmpty() }
    Surface(modifier = modifier.size(38.dp), shape = RoundedCornerShape(13.dp), color = MaterialTheme.colorScheme.surfaceVariant) {
        Box(contentAlignment = Alignment.Center) {
            val model = faviconUrl ?: host.takeIf { it.isNotBlank() }?.let { "https://www.google.com/s2/favicons?domain=$it&sz=64" }
            if (model != null) AsyncImage(model, contentDescription = null, modifier = Modifier.size(22.dp))
            else {
                val initial = host.trimStart('.').firstOrNull()?.uppercase().orEmpty()
                if (initial.isNotBlank()) Text(initial, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                else Icon(Icons.Outlined.BookmarkBorder, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(19.dp))
            }
        }
    }
}
