package com.example.myapplication.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp

private val LightScheme = lightColorScheme(
    primary = Pine,
    onPrimary = androidx.compose.ui.graphics.Color.White,
    primaryContainer = androidx.compose.ui.graphics.Color(0xFFD5F1E4),
    onPrimaryContainer = androidx.compose.ui.graphics.Color(0xFF06271D),
    secondary = androidx.compose.ui.graphics.Color(0xFF52665B),
    tertiary = androidx.compose.ui.graphics.Color(0xFF446477),
    background = WarmCanvas,
    onBackground = Ink,
    surface = androidx.compose.ui.graphics.Color(0xFFFCFDF9),
    onSurface = Ink,
    surfaceVariant = androidx.compose.ui.graphics.Color(0xFFE8EEE8),
    onSurfaceVariant = androidx.compose.ui.graphics.Color(0xFF46534B),
    outline = OutlineSoft,
    error = androidx.compose.ui.graphics.Color(0xFFBA1A1A)
)

private val DarkScheme = darkColorScheme(
    primary = PineLight,
    onPrimary = androidx.compose.ui.graphics.Color(0xFF00382B),
    primaryContainer = androidx.compose.ui.graphics.Color(0xFF14513F),
    onPrimaryContainer = androidx.compose.ui.graphics.Color(0xFFC1F0D9),
    secondary = androidx.compose.ui.graphics.Color(0xFFB7CCBE),
    tertiary = androidx.compose.ui.graphics.Color(0xFFA9CBE0),
    background = androidx.compose.ui.graphics.Color(0xFF101713),
    onBackground = androidx.compose.ui.graphics.Color(0xFFE1E8E1),
    surface = androidx.compose.ui.graphics.Color(0xFF171F1A),
    onSurface = androidx.compose.ui.graphics.Color(0xFFE1E8E1),
    surfaceVariant = androidx.compose.ui.graphics.Color(0xFF29342D),
    onSurfaceVariant = androidx.compose.ui.graphics.Color(0xFFC0CCC3),
    outline = androidx.compose.ui.graphics.Color(0xFF3F4C43)
)

private val JBrowserShapes = Shapes(
    extraSmall = androidx.compose.foundation.shape.RoundedCornerShape(8.dp),
    small = androidx.compose.foundation.shape.RoundedCornerShape(14.dp),
    medium = androidx.compose.foundation.shape.RoundedCornerShape(20.dp),
    large = androidx.compose.foundation.shape.RoundedCornerShape(28.dp),
    extraLarge = androidx.compose.foundation.shape.RoundedCornerShape(32.dp)
)

@Composable
fun JBrowserTheme(
    themeMode: String = "system",
    dynamicColor: Boolean = true,
    content: @Composable () -> Unit
) {
    val systemDark = isSystemInDarkTheme()
    val dark = when (themeMode) {
        "dark" -> true
        "light" -> false
        else -> systemDark
    }
    val context = LocalContext.current
    val scheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> if (dark) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        dark -> DarkScheme
        else -> LightScheme
    }
    MaterialTheme(colorScheme = scheme, typography = Typography, shapes = JBrowserShapes, content = content)
}
