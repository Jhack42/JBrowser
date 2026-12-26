package com.example.myapplication

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.Composable
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.example.myapplication.browser.tabs.BrowserViewModel
import com.example.myapplication.features.browser.BrowserScreen
import com.example.myapplication.features.library.BookmarksScreen
import com.example.myapplication.features.library.DownloadsScreen
import com.example.myapplication.features.library.HistoryScreen
import com.example.myapplication.features.library.SettingsScreen
import com.example.myapplication.ui.theme.JBrowserTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { JBrowserApp() }
    }
}

@Composable
private fun JBrowserApp(viewModel: BrowserViewModel = viewModel()) {
    val state = viewModel.uiState.collectAsStateWithLifecycle().value
    val navController = rememberNavController()
    JBrowserTheme(themeMode = state.themeMode, dynamicColor = state.dynamicColor) {
        NavHost(navController = navController, startDestination = "browser") {
            composable("browser") {
                BrowserScreen(viewModel) { destination ->
                    navController.navigate(destination) { launchSingleTop = true }
                }
            }
            composable("history") {
                HistoryScreen(viewModel, onBack = { navController.popBackStack() }, onOpenUrl = { url ->
                    viewModel.navigate(url)
                    navController.popBackStack()
                })
            }
            composable("bookmarks") {
                BookmarksScreen(viewModel, onBack = { navController.popBackStack() }, onOpenUrl = { url ->
                    viewModel.navigate(url)
                    navController.popBackStack()
                })
            }
            composable("downloads") { DownloadsScreen(viewModel, onBack = { navController.popBackStack() }) }
            composable("settings") { SettingsScreen(viewModel, onBack = { navController.popBackStack() }) }
        }
    }
}
