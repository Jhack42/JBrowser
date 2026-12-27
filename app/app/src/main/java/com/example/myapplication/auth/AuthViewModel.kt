package com.example.myapplication.auth

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class AuthUiState(
    val isAuthenticated: Boolean = false,
    val isCheckingSession: Boolean = true,
    val isLoading: Boolean = false,
    val email: String = "",
    val verificationEmail: String? = null,
    val verificationCode: String? = null,
    val resetToken: String? = null,
    val message: String? = null,
    val error: String? = null,
)

class AuthViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = AuthRepository(application)
    private val _uiState = MutableStateFlow(AuthUiState())
    val uiState = _uiState.asStateFlow()
    private var sessionToken: String? = null

    init {
        viewModelScope.launch {
            val token = try {
                repository.readToken()
            } catch (exception: Exception) {
                _uiState.update {
                    it.copy(
                        isCheckingSession = false,
                        error = exception.message ?: "No se pudo recuperar la sesión.",
                    )
                }
                return@launch
            }
            sessionToken = token
            if (token == null) {
                _uiState.update { it.copy(isCheckingSession = false) }
                return@launch
            }
            try {
                val user = repository.restoreSession(token)
                if (user == null) {
                    repository.clearToken()
                    sessionToken = null
                    _uiState.update { it.copy(isCheckingSession = false) }
                } else {
                    _uiState.update {
                        it.copy(isCheckingSession = false, isAuthenticated = true, email = user.email)
                    }
                }
            } catch (exception: Exception) {
                _uiState.update {
                    it.copy(
                        isCheckingSession = false,
                        error = exception.message ?: "No se pudo validar la sesión.",
                    )
                }
            }
        }
    }

    fun login(email: String, password: String) = execute {
        val (token, user) = repository.login(email, password)
        repository.storeToken(token)
        sessionToken = token
        _uiState.update {
            it.copy(isAuthenticated = true, email = user.email, message = null, error = null)
        }
    }

    fun register(username: String, email: String, password: String) = execute {
        val response = repository.register(username, email, password)
        _uiState.update {
            it.copy(
                verificationEmail = email.trim(),
                verificationCode = response.devCode,
                message = if (response.emailSent) {
                    "Te enviamos un código de 6 dígitos a tu correo."
                } else {
                    "La cuenta se creó, pero no se pudo enviar el correo. Intenta reenviar el código."
                },
                error = null,
            )
        }
    }

    fun verifyEmail(email: String, code: String) = execute {
        val message = repository.verifyEmail(email, code)
        _uiState.update {
            it.copy(verificationEmail = null, verificationCode = null, message = message, error = null)
        }
    }

    fun resendVerification(email: String) = execute {
        val response = repository.resendVerification(email)
        _uiState.update {
            it.copy(
                message = if (response.emailSent) response.message
                else "No se pudo enviar el código. Inténtalo más tarde.",
                verificationCode = response.devCode ?: it.verificationCode,
                error = null,
            )
        }
    }

    fun requestPasswordReset(email: String) = execute {
        val response = repository.requestPasswordReset(email)
        _uiState.update {
            it.copy(
                email = email.trim(),
                resetToken = response.devToken,
                message = response.message,
                error = null,
            )
        }
    }

    fun resetPassword(token: String, password: String, confirmation: String) = execute {
        val message = repository.resetPassword(token, password, confirmation)
        _uiState.update { it.copy(resetToken = null, message = message, error = null) }
    }

    fun logout() {
        val token = sessionToken
        viewModelScope.launch {
            var logoutError: String? = null
            if (token != null) {
                try {
                    repository.logout(token)
                } catch (exception: Exception) {
                    logoutError = exception.message ?: "El servidor no confirmó el cierre de sesión."
                }
            }
            repository.clearToken()
            sessionToken = null
            _uiState.update {
                it.copy(
                    isAuthenticated = false,
                    email = "",
                    message = if (logoutError == null) "Sesión cerrada."
                    else "Se cerró la sesión en este dispositivo; no se pudo revocar en el servidor: $logoutError",
                    error = null,
                )
            }
        }
    }

    fun clearNotices() {
        _uiState.update { it.copy(message = null, error = null) }
    }

    private fun execute(action: suspend () -> Unit) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, message = null, error = null) }
            try {
                action()
            } catch (exception: Exception) {
                _uiState.update {
                    it.copy(error = exception.message ?: "Ocurrió un error al comunicar con el servidor.")
                }
            } finally {
                _uiState.update { it.copy(isLoading = false) }
            }
        }
    }
}
