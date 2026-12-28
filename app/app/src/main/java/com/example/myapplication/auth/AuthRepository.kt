package com.example.myapplication.auth

import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.time.Instant
import java.time.ZoneOffset
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

data class AuthUser(val email: String, val username: String)

data class AuthResponse(
    val message: String,
    val emailSent: Boolean = true,
    val devToken: String? = null,
    val devCode: String? = null,
)

class AuthRepository(context: Context) {
    private val appContext = context.applicationContext
    private val preferences: SharedPreferences =
        appContext.getSharedPreferences("jbrowser_auth", Context.MODE_PRIVATE)
    private val installationIdFile = File(appContext.noBackupFilesDir, "device-installation-id")
    private val installationIdStore = AtomicFile(installationIdFile)
    private val keyAlias = "jbrowser_session_key"

    suspend fun login(email: String, password: String): Pair<String, AuthUser> = withContext(Dispatchers.IO) {
        val response = post(
            "/login",
            JSONObject().put("email", email.trim()).put("password", password),
        )
        val token = response.optString("token")
        if (token.isBlank()) throw IOException("El servidor no devolvió un token de sesión")
        val user = response.optJSONObject("user")
        token to AuthUser(
            email = user?.optString("correo").orEmpty().ifBlank { email.trim() },
            username = user?.optString("nombreUsuario").orEmpty(),
        )
    }

    suspend fun register(username: String, email: String, password: String): AuthResponse =
        withContext(Dispatchers.IO) {
            val response = post(
                "/register",
                JSONObject()
                    .put("username", username.trim())
                    .put("email", email.trim())
                    .put("password", password)
                    .put("terms", true),
            )
            AuthResponse(
                message = response.optString("message", "Registro creado"),
                emailSent = response.optBoolean("emailSent", true),
                devCode = response.optString("devCode").takeIf(String::isNotBlank),
            )
        }

    suspend fun verifyEmail(email: String, code: String): String = withContext(Dispatchers.IO) {
        post("/verify-email", JSONObject().put("email", email.trim()).put("code", code.trim()))
            .optString("message", "Correo verificado")
    }

    suspend fun resendVerification(email: String): AuthResponse = withContext(Dispatchers.IO) {
        val response = post("/resend-verification", JSONObject().put("email", email.trim()))
        AuthResponse(
            message = response.optString("message", "Código enviado"),
            emailSent = response.optBoolean("emailSent", true),
            devCode = response.optString("devCode").takeIf(String::isNotBlank),
        )
    }

    suspend fun requestPasswordReset(email: String): AuthResponse = withContext(Dispatchers.IO) {
        val response = post("/forgot-password", JSONObject().put("email", email.trim()))
        AuthResponse(
            message = response.optString("message", "Solicitud enviada"),
            devToken = response.optString("devToken").takeIf(String::isNotBlank),
        )
    }

    suspend fun resetPassword(token: String, password: String, confirmPassword: String): String =
        withContext(Dispatchers.IO) {
            post(
                "/reset-password",
                JSONObject()
                    .put("token", token.trim())
                    .put("password", password)
                    .put("confirmPassword", confirmPassword),
            ).optString("message", "Contraseña actualizada")
        }

    suspend fun restoreSession(token: String): AuthUser? = withContext(Dispatchers.IO) {
        val response = request("GET", "$MOBILE_AUTH_PATH/check", token = token)
        if (!response.optBoolean("authenticated")) return@withContext null
        val user = response.optJSONObject("user")
        AuthUser(
            email = user?.optString("correo").orEmpty(),
            username = user?.optString("nombreUsuario").orEmpty(),
        )
    }

    suspend fun logout(token: String) = withContext(Dispatchers.IO) {
        post("/logout", JSONObject(), token)
    }

    suspend fun registerDevice(token: String) = withContext(Dispatchers.IO) {
        val device = deviceRegistrationRequest()
        val installationId = device.getString("installationId")
        val response = request(
            "POST",
            MOBILE_DEVICE_REGISTRATION_PATH,
            token,
            device,
        )
        val registeredId = response.optString("installationId")
        if (registeredId != installationId) {
            throw IOException("El servidor no confirmó el registro de este dispositivo")
        }
    }

    suspend fun recordHistoryVisit(
        sessionId: String,
        windowId: String,
        tabId: String,
        entryId: String,
        url: String,
        title: String,
        visitedAt: Long,
    ) = withContext(Dispatchers.IO) {
        val token = readToken() ?: return@withContext
        val device = deviceRegistrationRequest()
        val occurredAt = Instant.ofEpochMilli(visitedAt).atOffset(ZoneOffset.UTC).toString()
        request(
            "POST",
            APP_HISTORY_VISITS_PATH,
            token,
            JSONObject()
                .put("device", device)
                .put("sessionId", sessionId)
                .put("windowId", windowId)
                .put("tabId", tabId)
                .put("entryId", entryId)
                .put("url", url)
                .put("title", title.trim().takeUnless { it.isEmpty() || it == "Cargando…" } ?: url)
                .put("occurredAt", occurredAt)
                .put("utcOffsetMinutes", TimeZone.getDefault().getOffset(visitedAt) / 60_000),
        )
    }

    private suspend fun deviceRegistrationRequest(): JSONObject {
        val installationId = installationId()
        val manufacturer = Build.MANUFACTURER.orEmpty().trim()
        val model = Build.MODEL.orEmpty().trim()
        val modelName = listOf(manufacturer, model)
            .filter(String::isNotBlank)
            .distinct()
            .joinToString(" ")
            .ifBlank { "Android" }
        val deviceName = "$modelName (${installationId.take(6)})".take(120)
        val osVersion = "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})".take(80)
        val appVersion = try {
            appContext.packageManager.getPackageInfo(appContext.packageName, 0).versionName
                ?.take(40)
                .orEmpty()
        } catch (exception: android.content.pm.PackageManager.NameNotFoundException) {
            throw IOException("No se pudo identificar la versión instalada de JBrowser", exception)
        }
        return JSONObject()
            .put("installationId", installationId)
            .put("deviceName", deviceName)
            .put("platform", "android")
            .put("osVersion", osVersion)
            .put("appVersion", appVersion)
            .put("locale", Locale.getDefault().toLanguageTag().take(35))
            .put("timezoneId", TimeZone.getDefault().id.take(64))
    }

    suspend fun storeToken(token: String) = withContext(Dispatchers.IO) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, sessionKey())
        val encrypted = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
        val stored = cipher.iv + encrypted
        preferences.edit().putString(TOKEN_KEY, Base64.encodeToString(stored, Base64.NO_WRAP)).apply()
    }

    suspend fun readToken(): String? = withContext(Dispatchers.IO) {
        val storedValue = preferences.getString(TOKEN_KEY, null) ?: return@withContext null
        try {
            val stored = Base64.decode(storedValue, Base64.NO_WRAP)
            if (stored.size <= IV_LENGTH) throw IOException("La sesión guardada está dañada")
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(
                Cipher.DECRYPT_MODE,
                sessionKey(),
                GCMParameterSpec(TAG_LENGTH_BITS, stored.copyOfRange(0, IV_LENGTH)),
            )
            cipher.doFinal(stored.copyOfRange(IV_LENGTH, stored.size)).toString(Charsets.UTF_8)
        } catch (exception: Exception) {
            clearToken()
            throw IOException("No se pudo recuperar la sesión guardada. Inicia sesión de nuevo.", exception)
        }
    }

    fun clearToken() {
        preferences.edit().remove(TOKEN_KEY).apply()
    }

    private fun sessionKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existingKey = keyStore.getKey(keyAlias, null) as? SecretKey
        if (existingKey != null) return existingKey

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(
                keyAlias,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build(),
        )
        return generator.generateKey()
    }

    private fun post(path: String, body: JSONObject, token: String? = null): JSONObject =
        request("POST", "$MOBILE_AUTH_PATH$path", token, body)

    private fun request(
        method: String,
        path: String,
        token: String? = null,
        body: JSONObject? = null,
    ): JSONObject {
        val connection = URL("$BASE_URL$path").openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = CONNECT_TIMEOUT_MS
            connection.readTimeout = READ_TIMEOUT_MS
            connection.setRequestProperty("Accept", "application/json")
            token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json; charset=utf-8")
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }

            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val responseText = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()
            val response = if (responseText.isBlank()) JSONObject() else JSONObject(responseText)
            if (status !in 200..299) {
                throw IOException(response.optString("message").ifBlank { "Error del servidor ($status)" })
            }
            return response
        } finally {
            connection.disconnect()
        }
    }

    @Synchronized
    private fun installationId(): String {
        val stored = try {
            installationIdStore.openRead().bufferedReader(Charsets.US_ASCII).use { it.readText().trim() }
        } catch (_: FileNotFoundException) {
            null
        } catch (exception: IOException) {
            throw IOException("No se pudo leer la identidad local de este dispositivo", exception)
        }
        if (stored != null) {
            val parsed = try {
                UUID.fromString(stored)
            } catch (exception: IllegalArgumentException) {
                throw IOException("El identificador local del dispositivo está dañado", exception)
            }
            if (parsed.toString() != stored) {
                throw IOException("El identificador local del dispositivo no es válido")
            }
            return stored
        }

        val generated = UUID.randomUUID().toString()
        val output = installationIdStore.startWrite()
        try {
            output.write(generated.toByteArray(Charsets.US_ASCII))
            installationIdStore.finishWrite(output)
        } catch (exception: IOException) {
            installationIdStore.failWrite(output)
            throw IOException("No se pudo guardar la identidad local de este dispositivo", exception)
        }
        return generated
    }

    private companion object {
        const val BASE_URL = "https://jbrowser.jakdev.com"
        const val MOBILE_AUTH_PATH = "/api/mobile/auth"
        const val MOBILE_DEVICE_REGISTRATION_PATH = "/api/mobile/devices/register"
        const val APP_HISTORY_VISITS_PATH = "/api/app/history/visits"
        const val TOKEN_KEY = "session_token"
        const val IV_LENGTH = 12
        const val TAG_LENGTH_BITS = 128
        const val CONNECT_TIMEOUT_MS = 15_000
        const val READ_TIMEOUT_MS = 15_000
    }
}
