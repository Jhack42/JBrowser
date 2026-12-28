package com.example.myapplication.browser.engine

import android.content.Intent
import android.graphics.Bitmap
import android.os.Bundle
import android.view.View
import android.webkit.CookieManager
import android.webkit.DownloadListener
import android.webkit.WebChromeClient
import android.webkit.PermissionRequest
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebView.HitTestResult
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import com.example.myapplication.browser.model.BrowserTab

/** Each tab owns its Android System WebView, keeping page state when users switch tabs. */
@Composable
fun BrowserEngine(
    tabs: List<BrowserTab>,
    activeTabId: Long,
    javaScriptEnabled: Boolean,
    onPageState: (Long, String?, String?, Int, Boolean, Boolean, Boolean) -> Unit,
    onFavicon: (Long, String?, Bitmap?) -> Unit,
    onDownload: (String, String?, String?, String?) -> Unit,
    onWebPermissionRequest: (PermissionRequest) -> Unit,
    onWebViewReady: (Long, WebView?) -> Unit,
    onStateSaved: (Long, Bundle) -> Unit,
    onLinkLongPress: (String, String?, String?) -> Unit,
    onScroll: (Long, Int, Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val activeTab = tabs.firstOrNull { it.id == activeTabId } ?: return
    Box(modifier) {
        key(activeTab.id) {
            SystemWebView(activeTab, true, javaScriptEnabled, onPageState, onFavicon, onDownload, onWebPermissionRequest, onWebViewReady, onStateSaved, onLinkLongPress, onScroll)
        }
    }
}

@Composable
private fun SystemWebView(
    tab: BrowserTab,
    visible: Boolean,
    javaScriptEnabled: Boolean,
    onPageState: (Long, String?, String?, Int, Boolean, Boolean, Boolean) -> Unit,
    onFavicon: (Long, String?, Bitmap?) -> Unit,
    onDownload: (String, String?, String?, String?) -> Unit,
    onWebPermissionRequest: (PermissionRequest) -> Unit,
    onWebViewReady: (Long, WebView?) -> Unit,
    onStateSaved: (Long, Bundle) -> Unit,
    onLinkLongPress: (String, String?, String?) -> Unit,
    onScroll: (Long, Int, Int) -> Unit
) {
    val latestPageState = rememberUpdatedState(onPageState)
    val latestFavicon = rememberUpdatedState(onFavicon)
    val latestDownload = rememberUpdatedState(onDownload)
    val latestPermissionRequest = rememberUpdatedState(onWebPermissionRequest)
    val latestWebViewReady = rememberUpdatedState(onWebViewReady)
    val latestStateSaved = rememberUpdatedState(onStateSaved)
    val latestLinkLongPress = rememberUpdatedState(onLinkLongPress)
    val latestScroll = rememberUpdatedState(onScroll)
    AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { context ->
            WebView(context).apply {
                settings.javaScriptEnabled = javaScriptEnabled
                settings.domStorageEnabled = true
                settings.loadsImagesAutomatically = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.setGeolocationEnabled(false)
                settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
                webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                        val scheme = request.url.scheme.orEmpty().lowercase()
                        if (scheme == "http" || scheme == "https") return false
                        runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, request.url)) }
                        return true
                    }

                    override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                        if (favicon != null) latestFavicon.value(tab.id, url ?: view.url, favicon)
                        latestPageState.value(tab.id, url, null, 0, true, view.canGoBack(), view.canGoForward())
                    }

                    override fun onPageFinished(view: WebView, url: String?) {
                        latestPageState.value(tab.id, url, view.title, 100, false, view.canGoBack(), view.canGoForward())
                    }

                    override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                        latestPageState.value(
                            tab.id,
                            url,
                            view.title,
                            view.progress,
                            view.progress < 100,
                            view.canGoBack(),
                            view.canGoForward(),
                        )
                    }
                }
                webChromeClient = object : WebChromeClient() {
                    override fun onReceivedIcon(view: WebView, icon: Bitmap) {
                        latestFavicon.value(tab.id, view.url, icon)
                    }
                    override fun onPermissionRequest(request: PermissionRequest) {
                        latestPermissionRequest.value(request)
                    }

                    override fun onProgressChanged(view: WebView, newProgress: Int) {
                        latestPageState.value(
                            tab.id,
                            view.url,
                            view.title.takeIf { newProgress >= 100 },
                            newProgress,
                            newProgress < 100,
                            view.canGoBack(),
                            view.canGoForward(),
                        )
                    }

                    override fun onReceivedTitle(view: WebView, title: String?) {
                        latestPageState.value(tab.id, view.url, title, view.progress, view.progress < 100, view.canGoBack(), view.canGoForward())
                    }
                }
                setDownloadListener(DownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
                    latestDownload.value(url, userAgent, contentDisposition, mimeType)
                })
                setOnLongClickListener { clickedView ->
                    val webView = clickedView as? WebView ?: return@setOnLongClickListener false
                    val hit = webView.hitTestResult
                    val link = when (hit.type) {
                        HitTestResult.SRC_ANCHOR_TYPE,
                        HitTestResult.SRC_IMAGE_ANCHOR_TYPE,
                        HitTestResult.IMAGE_TYPE -> hit.extra?.takeIf { it.isNotBlank() }
                        else -> null
                    }
                    if (link == null) false else {
                        latestLinkLongPress.value(link, webView.title, hit.extra)
                        true
                    }
                }
                setOnScrollChangeListener { _, _, scrollY, _, oldScrollY ->
                    latestScroll.value(tab.id, scrollY, oldScrollY)
                }
                latestWebViewReady.value(tab.id, this)
            }
        },
        update = { webView ->
            webView.settings.javaScriptEnabled = javaScriptEnabled
            webView.visibility = if (visible) View.VISIBLE else View.INVISIBLE
            val destination = tab.url
            if (visible && destination.startsWith("http") && webView.url != destination) webView.loadUrl(destination)
        },
        onRelease = { webView ->
            val state = Bundle()
            if (webView.saveState(state) != null) latestStateSaved.value(tab.id, state)
            latestWebViewReady.value(tab.id, null)
            webView.stopLoading()
            webView.webViewClient = WebViewClient()
            webView.webChromeClient = WebChromeClient()
            webView.destroy()
        }
    )
}
