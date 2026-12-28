package com.example.myapplication.core.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.example.myapplication.auth.AuthViewModel
import com.example.myapplication.browser.tabs.BrowserViewModel
import com.example.myapplication.features.browser.BrowserScreen
import com.example.myapplication.features.auth.AuthScreen
import com.example.myapplication.features.library.BookmarksScreen
import com.example.myapplication.features.library.DownloadsScreen
import com.example.myapplication.features.library.HistoryScreen
import com.example.myapplication.features.library.SettingsScreen
import com.example.myapplication.ui.theme.JBrowserTheme

@Composable
fun JBrowserApp(
    viewModel: BrowserViewModel = viewModel(),
    authViewModel: AuthViewModel = viewModel(),
) {
    val state = viewModel.uiState.collectAsStateWithLifecycle().value
    val authState = authViewModel.uiState.collectAsStateWithLifecycle().value
    val navController = rememberNavController()
    val backStackEntry = navController.currentBackStackEntryAsState().value
    LaunchedEffect(authState.isAuthenticated, backStackEntry?.destination?.route) {
        val currentRoute = backStackEntry?.destination?.route
        if (authState.isAuthenticated && currentRoute == "auth") {
            navController.navigate("browser") {
                popUpTo("auth") { inclusive = true }
                launchSingleTop = true
            }
        } else if (!authState.isAuthenticated && currentRoute != null && currentRoute != "auth") {
            navController.navigate("auth") {
                popUpTo("browser") { inclusive = true }
                launchSingleTop = true
            }
        }
    }
    JBrowserTheme(themeMode = state.themeMode, dynamicColor = state.dynamicColor) {
        NavHost(navController = navController, startDestination = "auth") {
            composable("auth") {
                AuthScreen(authViewModel)
            }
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
            composable("settings") {
                SettingsScreen(
                    viewModel,
                    onBack = { navController.popBackStack() },
                    authEmail = authState.email,
                    isDeviceLinked = authState.isDeviceLinked,
                    isRegisteringDevice = authState.isRegisteringDevice,
                    deviceLinkError = authState.deviceLinkError,
                    onRetryDeviceRegistration = authViewModel::retryDeviceRegistration,
                    onLogout = authViewModel::logout,
                )
            }
        }
    }
}
