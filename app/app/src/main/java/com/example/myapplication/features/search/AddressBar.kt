package com.example.myapplication.features.search

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.myapplication.browser.model.BrowserTab

@Composable
fun AddressBar(tab: BrowserTab, isBookmarked: Boolean, onSubmit: (String) -> Unit) {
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
                    androidx.compose.foundation.layout.Box {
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
