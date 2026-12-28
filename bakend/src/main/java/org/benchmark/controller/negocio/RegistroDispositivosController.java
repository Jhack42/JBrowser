package org.benchmark.controller.negocio;

import io.smallrye.common.annotation.Blocking;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import org.benchmark.auth.AuthService;
import org.benchmark.auth.UserAccount;
import org.benchmark.controller.login.AuthControllerSupport;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Path("/api/mobile/devices")
public class RegistroDispositivosController {
    @Inject
    AuthService auth;

    @Inject
    AuthControllerSupport support;

    @Inject
    EntityManager entityManager;

    public record DeviceRegistrationRequest(
            String installationId,
            String deviceName,
            String platform,
            String osVersion,
            String appVersion,
            String locale,
            String timezoneId) {
    }

    @POST
    @Path("/register")
    @Blocking
    @Transactional
    public Response register(@Context HttpHeaders headers, DeviceRegistrationRequest request) {
        Optional<UserAccount> currentUser = auth.currentUser(support.bearerToken(headers));
        if (currentUser.isEmpty()) {
            return support.error(401, "Se requiere una sesión válida");
        }
        UUID installationId = validInstallation(request);
        if (installationId == null) {
            return support.error(400, "Los datos del dispositivo no son válidos");
        }

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                INSERT INTO user_devices
                    (user_id, installation_id, device_name, platform, os_version, app_version,
                     locale, timezone_id, last_seen_at, updated_at)
                VALUES (:userId, :installationId, :deviceName, 'android', :osVersion, :appVersion,
                        :locale, :timezone, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id, installation_id) DO UPDATE
                SET device_name = EXCLUDED.device_name, platform = EXCLUDED.platform,
                    os_version = EXCLUDED.os_version, app_version = EXCLUDED.app_version,
                    locale = EXCLUDED.locale, timezone_id = EXCLUDED.timezone_id,
                    last_seen_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                WHERE user_devices.revoked_at IS NULL
                RETURNING id, interaction_tracking_enabled
                """)
                .setParameter("userId", currentUser.get().id)
                .setParameter("installationId", installationId)
                .setParameter("deviceName", request.deviceName().trim())
                .setParameter("osVersion", cleanOptional(request.osVersion()))
                .setParameter("appVersion", cleanOptional(request.appVersion()))
                .setParameter("locale", cleanOptional(request.locale()))
                .setParameter("timezone", request.timezoneId().trim())
                .getResultList();
        if (rows.isEmpty()) {
            return support.error(403, "Este dispositivo fue revocado y no puede volver a vincularse");
        }

        UUID deviceId = (UUID) rows.get(0)[0];
        auth.bindDeviceToSession(support.bearerToken(headers), currentUser.get().id, deviceId);
        return Response.ok(Map.of(
                "success", true,
                "id", deviceId.toString(),
                "installationId", installationId.toString(),
                "deviceName", request.deviceName().trim(),
                "platform", "android"
        )).build();
    }

    private UUID validInstallation(DeviceRegistrationRequest request) {
        if (request == null || request.installationId() == null
                || request.deviceName() == null || request.deviceName().isBlank()
                || request.deviceName().length() > 120
                || !"android".equals(request.platform())
                || request.osVersion() != null && request.osVersion().length() > 80
                || request.appVersion() != null && request.appVersion().length() > 40
                || request.locale() != null && request.locale().length() > 35
                || request.timezoneId() == null || request.timezoneId().isBlank()
                || request.timezoneId().length() > 64) {
            return null;
        }
        try {
            return UUID.fromString(request.installationId());
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private String cleanOptional(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}