package com.example.myapplication.browser.navigation

import java.net.URLEncoder
import java.nio.charset.StandardCharsets

fun resolveAddress(input: String): String? {
    val value = input.trim()
    if (value.isBlank()) return null
    return when {
        value.startsWith("https://", true) || value.startsWith("http://", true) -> value
        value.contains(' ') || !value.contains('.') -> "https://www.google.com/search?q=${URLEncoder.encode(value, StandardCharsets.UTF_8.name())}"
        else -> "https://$value"
    }
}
