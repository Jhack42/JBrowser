package org.benchmark.controller.history;

import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import org.benchmark.auth.AuthService;
import org.benchmark.auth.UserAccount;
import org.benchmark.controller.login.AuthControllerSupport;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Path("/api/app/history")
public class BrowserHistoryControllerApp {
    @Inject
    EntityManager entityManager;

    @Inject
    AuthService auth;

    @Inject
    AuthControllerSupport support;

    public record DeviceRequest(
            String installationId,
            String deviceName,
            String platform,
            String osVersion,
            String appVersion,
            String locale,
            String timezoneId) {
    }

    public record VisitRequest(
            DeviceRequest device,
            String sessionId,
            String windowId,
            String tabId,
            String entryId,
            String url,
            String title,
            String occurredAt,
            Integer utcOffsetMinutes) {
    }

    @GET
    @Path("/visits")
    @Transactional
    public Response getVisits(
            @Context HttpHeaders headers,
            @QueryParam("installationId") String requestedInstallationId) {
        Optional<UserAccount> user = auth.currentUser(support.bearerToken(headers));
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID installationId = parseUuid(requestedInstallationId);
        if (installationId == null) return support.error(400, "El dispositivo no es válido");

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                SELECT n.id, n.url, n.title, n.occurred_at
                FROM browser_navigation_entries n
                JOIN browser_sessions s ON s.id = n.browser_session_id
                JOIN user_devices d ON d.id = s.device_id
                WHERE s.user_id = :userId AND d.installation_id = :installationId
                  AND d.platform = 'android' AND d.history_sync_enabled = TRUE
                  AND d.revoked_at IS NULL
                ORDER BY n.occurred_at DESC, n.sequence_number DESC
                LIMIT 5000
                """)
                .setParameter("userId", user.get().id)
                .setParameter("installationId", installationId)
                .getResultList();
        List<Map<String, Object>> visits = rows.stream().map(row -> Map.<String, Object>of(
                "id", row[0].toString(),
                "url", row[1],
                "title", row[2] == null ? "" : row[2],
                "visitedAt", row[3].toString())).toList();
        return Response.ok(Map.of("visits", visits)).build();
    }

    @POST
    @Path("/visits")
    @Transactional
    public Response recordVisit(@Context HttpHeaders headers, VisitRequest request) {
        Optional<UserAccount> user = auth.currentUser(support.bearerToken(headers));
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        String validationError = validateVisit(request);
        if (validationError != null) return support.error(400, validationError);

        UUID installationId = UUID.fromString(request.device().installationId());
        Object[] device = upsertDevice(user.get().id, request.device(), installationId);
        auth.bindDeviceToSession(support.bearerToken(headers), user.get().id, (UUID) device[0]);
        if (!Boolean.TRUE.equals(device[1])) {
            return support.error(403, "La sincronización del historial está desactivada para este dispositivo");
        }

        UUID sessionId = UUID.fromString(request.sessionId());
        UUID windowId = UUID.fromString(request.windowId());
        UUID clientTabId = UUID.fromString(request.tabId());
        UUID clientEntryId = UUID.fromString(request.entryId());
        OffsetDateTime occurredAt = OffsetDateTime.parse(request.occurredAt());
        String timezoneId = request.device().timezoneId();
        int offsetMinutes = request.utcOffsetMinutes() == null ? 0 : request.utcOffsetMinutes();

        entityManager.createNativeQuery("""
                INSERT INTO browser_sessions
                    (id, user_id, device_id, app_version, timezone_id, started_at, last_activity_at)
                VALUES (:id, :userId, :deviceId, :appVersion, :timezone, :occurredAt, :occurredAt)
                ON CONFLICT (id) DO UPDATE
                SET last_activity_at = GREATEST(browser_sessions.last_activity_at, EXCLUDED.last_activity_at)
                WHERE browser_sessions.user_id = EXCLUDED.user_id
                  AND browser_sessions.device_id = EXCLUDED.device_id
                """)
                .setParameter("id", sessionId)
                .setParameter("userId", user.get().id)
                .setParameter("deviceId", (UUID) device[0])
                .setParameter("appVersion", bounded(request.device().appVersion(), 40))
                .setParameter("timezone", timezoneId)
                .setParameter("occurredAt", occurredAt)
                .executeUpdate();
        Number ownedSession = (Number) entityManager.createNativeQuery("""
                SELECT COUNT(*) FROM browser_sessions
                WHERE id = :id AND user_id = :userId AND device_id = :deviceId
                """)
                .setParameter("id", sessionId)
                .setParameter("userId", user.get().id)
                .setParameter("deviceId", (UUID) device[0])
                .getSingleResult();
        if (ownedSession.longValue() != 1) {
            return support.error(403, "La sesión del navegador no pertenece al usuario");
        }

        entityManager.createNativeQuery("""
                INSERT INTO browser_windows (browser_session_id, client_window_id)
                VALUES (:sessionId, :windowId)
                ON CONFLICT (browser_session_id, client_window_id) DO NOTHING
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", windowId)
                .executeUpdate();
        UUID storedWindowId = (UUID) entityManager.createNativeQuery("""
                SELECT id FROM browser_windows
                WHERE browser_session_id = :sessionId AND client_window_id = :windowId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", windowId)
                .getSingleResult();

        entityManager.createNativeQuery("""
                INSERT INTO browser_tabs
                    (browser_session_id, window_id, client_tab_id, created_at, sort_order, current_url, current_title)
                VALUES (:sessionId, :windowId, :clientTabId, :occurredAt, 0, :url, :title)
                ON CONFLICT (window_id, client_tab_id) DO UPDATE
                SET current_url = EXCLUDED.current_url,
                    current_title = EXCLUDED.current_title,
                    closed_at = NULL
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", storedWindowId)
                .setParameter("clientTabId", clientTabId)
                .setParameter("occurredAt", occurredAt)
                .setParameter("url", request.url())
                .setParameter("title", bounded(request.title(), 1000))
                .executeUpdate();
        UUID tabId = (UUID) entityManager.createNativeQuery("""
                SELECT id FROM browser_tabs
                WHERE browser_session_id = :sessionId AND window_id = :windowId
                  AND client_tab_id = :clientTabId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", storedWindowId)
                .setParameter("clientTabId", clientTabId)
                .getSingleResult();

        Number existingEntry = (Number) entityManager.createNativeQuery("""
                SELECT COUNT(*) FROM browser_navigation_entries
                WHERE browser_session_id = :sessionId AND client_entry_id = :entryId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("entryId", clientEntryId)
                .getSingleResult();
        if (existingEntry.longValue() > 0) {
            return Response.ok(Map.of("success", true, "duplicate", true)).build();
        }

        Number sequence = (Number) entityManager.createNativeQuery("""
                UPDATE browser_sessions SET last_event_sequence = last_event_sequence + 1
                WHERE id = :sessionId RETURNING last_event_sequence
                """)
                .setParameter("sessionId", sessionId)
                .getSingleResult();
        List<?> previousEntries = entityManager.createNativeQuery("""
                SELECT id FROM browser_navigation_entries
                WHERE tab_id = :tabId
                ORDER BY sequence_number DESC
                LIMIT 1
                """)
                .setParameter("tabId", tabId)
                .getResultList();
        UUID navigationEntryId = UUID.randomUUID();
        entityManager.createNativeQuery("""
                INSERT INTO browser_navigation_entries
                    (id, browser_session_id, window_id, tab_id, client_entry_id, sequence_number,
                     previous_entry_id, url, title, occurred_at, timezone_id, utc_offset_minutes)
                VALUES (:id, :sessionId, :windowId, :tabId, :entryId, :sequence,
                        :previousEntryId, :url, :title, :occurredAt, :timezone, :offset)
                """)
                .setParameter("id", navigationEntryId)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", storedWindowId)
                .setParameter("tabId", tabId)
                .setParameter("entryId", clientEntryId)
                .setParameter("sequence", sequence.longValue())
                .setParameter("previousEntryId", previousEntries.isEmpty() ? null : previousEntries.get(0))
                .setParameter("url", request.url())
                .setParameter("title", bounded(request.title(), 1000))
                .setParameter("occurredAt", occurredAt)
                .setParameter("timezone", timezoneId)
                .setParameter("offset", offsetMinutes)
                .executeUpdate();
        entityManager.createNativeQuery("""
                INSERT INTO browser_activity_events
                    (browser_session_id, sequence_number, client_event_id, window_id, tab_id,
                     tab_sort_order, tab_title, navigation_entry_id, event_type, page_url, page_title,
                     navigation_source, occurred_at, timezone_id, utc_offset_minutes)
                VALUES (:sessionId, :sequence, :eventId, :windowId, :tabId,
                        0, :title, :navigationEntryId, 'navigation', :url, :title,
                        'automatic', :occurredAt, :timezone, :offset)
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("sequence", sequence.longValue())
                .setParameter("eventId", clientEntryId)
                .setParameter("windowId", storedWindowId)
                .setParameter("tabId", tabId)
                .setParameter("title", bounded(request.title(), 1000))
                .setParameter("navigationEntryId", navigationEntryId)
                .setParameter("url", request.url())
                .setParameter("occurredAt", occurredAt)
                .setParameter("timezone", timezoneId)
                .setParameter("offset", offsetMinutes)
                .executeUpdate();

        return Response.ok(Map.of("success", true)).build();
    }

    private Object[] upsertDevice(long userId, DeviceRequest request, UUID installationId) {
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
                RETURNING id, history_sync_enabled
                """)
                .setParameter("userId", userId)
                .setParameter("installationId", installationId)
                .setParameter("deviceName", bounded(request.deviceName(), 120))
                .setParameter("osVersion", bounded(request.osVersion(), 80))
                .setParameter("appVersion", bounded(request.appVersion(), 40))
                .setParameter("locale", bounded(request.locale(), 35))
                .setParameter("timezone", request.timezoneId())
                .getResultList();
        if (rows.isEmpty()) throw new jakarta.ws.rs.WebApplicationException("El dispositivo fue revocado.", 403);
        return rows.get(0);
    }

    private String validateVisit(VisitRequest request) {
        if (request == null || request.device() == null
                || parseUuid(request.device().installationId()) == null
                || request.device().deviceName() == null || request.device().deviceName().isBlank()
                || request.device().deviceName().length() > 120
                || !"android".equals(request.device().platform())
                || request.device().osVersion() != null && request.device().osVersion().length() > 80
                || request.device().appVersion() != null && request.device().appVersion().length() > 40
                || request.device().locale() != null && request.device().locale().length() > 35
                || request.device().timezoneId() == null || request.device().timezoneId().isBlank()
                || request.device().timezoneId().length() > 64
                || parseUuid(request.sessionId()) == null
                || parseUuid(request.windowId()) == null
                || parseUuid(request.tabId()) == null
                || parseUuid(request.entryId()) == null
                || !isWebUrl(request.url())
                || request.title() != null && request.title().length() > 1000
                || parseOccurredAt(request.occurredAt()) == null) {
            return "Los datos de la visita no son válidos";
        }
        int offset = request.utcOffsetMinutes() == null ? 0 : request.utcOffsetMinutes();
        if (offset < -840 || offset > 840) return "La zona horaria de la visita no es válida";
        return null;
    }

    private UUID parseUuid(String value) {
        if (value == null || value.length() > 36) return null;
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }

    private OffsetDateTime parseOccurredAt(String value) {
        try {
            return value == null ? null : OffsetDateTime.parse(value);
        } catch (RuntimeException exception) {
            return null;
        }
    }

    private boolean isWebUrl(String value) {
        if (value == null || value.length() > 4096) return false;
        try {
            java.net.URI uri = java.net.URI.create(value);
            return ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    && uri.getHost() != null && uri.getRawUserInfo() == null;
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }

    private String bounded(String value, int maxLength) {
        if (value == null) return null;
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
