package com.example.myapplication.features.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.example.myapplication.auth.AuthViewModel

private enum class AuthMode { LOGIN, REGISTER, VERIFY, FORGOT, RESET }

@Composable
fun AuthScreen(viewModel: AuthViewModel) {
    val state by viewModel.uiState.collectAsState()
    var mode by remember { mutableStateOf(AuthMode.LOGIN) }
    var email by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var resetToken by remember { mutableStateOf("") }
    var acceptedTerms by remember { mutableStateOf(false) }

    LaunchedEffect(state.verificationEmail) {
        state.verificationEmail?.let {
            email = it
            mode = AuthMode.VERIFY
        }
    }
    LaunchedEffect(state.verificationCode) {
        state.verificationCode?.let { code = it }
    }
    LaunchedEffect(state.resetToken) {
        state.resetToken?.let {
            resetToken = it
            mode = AuthMode.RESET
        }
    }

    Scaffold { padding ->
        if (state.isCheckingSession) {
            Column(
                Modifier.fillMaxSize().padding(padding),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                CircularProgressIndicator()
                Spacer(Modifier.height(12.dp))
                Text("Validando sesión…")
            }
        } else {
            Column(
                Modifier.fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 28.dp, vertical = 38.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Text("JBrowser", style = MaterialTheme.typography.headlineLarge, color = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.height(8.dp))
                Text(
                    when (mode) {
                        AuthMode.LOGIN -> "Inicia sesión para continuar"
                        AuthMode.REGISTER -> "Crea tu cuenta"
                        AuthMode.VERIFY -> "Verifica tu correo"
                        AuthMode.FORGOT -> "Recupera tu contraseña"
                        AuthMode.RESET -> "Establece una contraseña nueva"
                    },
                    style = MaterialTheme.typography.titleMedium,
                )
                Spacer(Modifier.height(24.dp))

                state.error?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
                    Spacer(Modifier.height(12.dp))
                }
                state.message?.let {
                    Text(it, color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.bodyMedium)
                    Spacer(Modifier.height(12.dp))
                }

                when (mode) {
                    AuthMode.LOGIN -> {
                        AuthField("Correo electrónico", email, { email = it }, keyboardType = KeyboardType.Email)
                        AuthField("Contraseña", password, { password = it }, password = true)
                        Button(
                            onClick = { viewModel.login(email, password) },
                            enabled = !state.isLoading && email.isNotBlank() && password.isNotBlank(),
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        ) { AuthButtonContent("Iniciar sesión", state.isLoading) }
                        TextButton(onClick = { viewModel.clearNotices(); mode = AuthMode.FORGOT }) {
                            Text("Olvidé mi contraseña")
                        }
                        TextButton(onClick = { viewModel.clearNotices(); mode = AuthMode.REGISTER }) {
                            Text("Crear una cuenta")
                        }
                    }

                    AuthMode.REGISTER -> {
                        AuthField("Nombre de usuario", username, { username = it })
                        AuthField("Correo electrónico", email, { email = it }, keyboardType = KeyboardType.Email)
                        AuthField("Contraseña (mínimo 6 caracteres)", password, { password = it }, password = true)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(checked = acceptedTerms, onCheckedChange = { acceptedTerms = it })
                            Text("Acepto los términos y condiciones", style = MaterialTheme.typography.bodySmall)
                        }
                        Button(
                            onClick = { viewModel.register(username, email, password) },
                            enabled = !state.isLoading && username.isNotBlank() && email.isNotBlank()
                                && password.length >= 6 && acceptedTerms,
                            modifier = Modifier.fillMaxWidth(),
                        ) { AuthButtonContent("Registrarme", state.isLoading) }
                        TextButton(onClick = { viewModel.clearNotices(); mode = AuthMode.LOGIN }) {
                            Text("Ya tengo una cuenta")
                        }
                    }

                    AuthMode.VERIFY -> {
                        Text("Escribe el código de 6 dígitos que enviamos a $email.")
                        Spacer(Modifier.height(12.dp))
                        AuthField("Código", code, { code = it.take(6) }, keyboardType = KeyboardType.Number)
                        Button(
                            onClick = { viewModel.verifyEmail(email, code) },
                            enabled = !state.isLoading && code.length == 6,
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        ) { AuthButtonContent("Verificar correo", state.isLoading) }
                        TextButton(onClick = { viewModel.resendVerification(email) }, enabled = !state.isLoading) {
                            Text("Reenviar código")
                        }
                        TextButton(
                            onClick = {
                                viewModel.clearNotices()
                                mode = AuthMode.LOGIN
                            },
                        ) { Text("Volver al inicio de sesión") }
                    }

                    AuthMode.FORGOT -> {
                        Text("Te enviaremos un enlace de recuperación a tu correo.")
                        Spacer(Modifier.height(12.dp))
                        AuthField("Correo electrónico", email, { email = it }, keyboardType = KeyboardType.Email)
                        Button(
                            onClick = { viewModel.requestPasswordReset(email) },
                            enabled = !state.isLoading && email.isNotBlank(),
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        ) { AuthButtonContent("Enviar enlace", state.isLoading) }
                        TextButton(onClick = { viewModel.clearNotices(); mode = AuthMode.RESET }) {
                            Text("Ya tengo un token de recuperación")
                        }
                        TextButton(onClick = { viewModel.clearNotices(); mode = AuthMode.LOGIN }) {
                            Text("Volver")
                        }
                    }

                    AuthMode.RESET -> {
                        Text("Pega aquí el token del enlace de recuperación recibido por correo.")
                        Spacer(Modifier.height(12.dp))
                        AuthField("Token de recuperación", resetToken, { resetToken = it })
                        AuthField("Contraseña nueva", password, { password = it }, password = true)
                        AuthField("Confirmar contraseña", confirmation, { confirmation = it }, password = true)
                        Button(
                            onClick = { viewModel.resetPassword(resetToken, password, confirmation) },
                            enabled = !state.isLoading && resetToken.isNotBlank()
                                && password.length >= 8 && password == confirmation,
                            modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                        ) { AuthButtonContent("Cambiar contraseña", state.isLoading) }
                        TextButton(onClick = { viewModel.clearNotices(); mode = AuthMode.LOGIN }) {
                            Text("Volver al inicio de sesión")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AuthField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    password: Boolean = false,
    keyboardType: KeyboardType = if (password) KeyboardType.Password else KeyboardType.Text,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
        singleLine = true,
        visualTransformation = if (password) PasswordVisualTransformation() else androidx.compose.ui.text.input.VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
    )
}

@Composable
private fun AuthButtonContent(label: String, loading: Boolean) {
    if (loading) CircularProgressIndicator()
    else Text(label)
}
