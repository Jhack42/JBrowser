package org.benchmark.controller.history;

import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import org.benchmark.auth.AuthService;
import org.benchmark.auth.UserAccount;
import org.benchmark.controller.login.AuthControllerSupport;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Path("/api/electron/history")
public class BrowserHistoryController {
    private static final Set<String> PLATFORMS = Set.of("windows", "macos", "linux");
    private static final Set<String> EVENT_TYPES = Set.of(
            "session_started", "session_ended", "window_focused", "window_blurred",
            "tab_opened", "tab_activated", "tab_closed", "tab_reordered", "navigation", "page_reloaded",
            "page_interaction", "download_started", "download_completed");
    private static final Set<String> INTERACTIONS = Set.of(
            "link_click", "button_click", "media_play", "media_pause", "scroll",
            "form_submit", "download", "other");
    private static final Set<String> TARGETS = Set.of("link", "button", "media", "form", "page", "other");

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

    public record HistoryEventRequest(
            DeviceRequest device,
            String sessionId,
            String windowId,
            String tabId,
            String previousTabId,
            Integer tabSortOrder,
            String tabTitle,
            String eventId,
            String eventType,
            String interactionType,
            String targetType,
            String pageUrl,
            String pageTitle,
            String destinationUrl,
            String navigationSource,
            String occurredAt,
            Integer utcOffsetMinutes) {
    }

    @POST
    @Path("/devices")
    @Transactional
    public Response registerDevice(@Context HttpHeaders headers, DeviceRequest request) {
        Optional<UserAccount> user = authenticatedUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID installationId = validDevice(request);
        if (installationId == null) return support.error(400, "Los datos del dispositivo no son válidos");
        Object[] device = upsertDevice(user.get().id, request, installationId);
        auth.bindDeviceToSession(support.bearerToken(headers), user.get().id, (UUID) device[0]);
        return Response.ok(Map.of("id", device[0].toString(), "installationId", installationId.toString(),
                "interactionTrackingEnabled", Boolean.TRUE.equals(device[1]))).build();
    }

    @PUT
    @Path("/devices/tracking")
    @Transactional
    public Response setInteractionTracking(@Context HttpHeaders headers, TrackingRequest request) {
        Optional<UserAccount> user = authenticatedUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID installationId = request == null ? null : parseUuid(request.installationId());
        if (installationId == null || request == null || request.enabled() == null) {
            return support.error(400, "La preferencia de registro no es válida");
        }
        int updated = entityManager.createNativeQuery("""
                UPDATE user_devices
                SET interaction_tracking_enabled = :enabled, updated_at = CURRENT_TIMESTAMP,
                    last_seen_at = CURRENT_TIMESTAMP
                WHERE user_id = :userId AND installation_id = :installationId AND revoked_at IS NULL
                """)
                .setParameter("enabled", request.enabled())
                .setParameter("userId", user.get().id)
                .setParameter("installationId", installationId)
                .executeUpdate();
        if (updated == 0) return support.error(404, "El dispositivo no está registrado");
        return Response.ok(Map.of("success", true, "enabled", request.enabled())).build();
    }

    public record TrackingRequest(String installationId, Boolean enabled) {
    }

    @GET
    @Path("/devices")
    @Transactional
    public Response getDevices(@Context HttpHeaders headers) {
        Optional<UserAccount> user = authenticatedUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                SELECT installation_id, device_name, last_seen_at
                FROM user_devices
                WHERE user_id = :userId AND revoked_at IS NULL AND history_sync_enabled = TRUE
                ORDER BY last_seen_at DESC
                """)
                .setParameter("userId", user.get().id)
                .getResultList();
        List<Map<String, Object>> devices = rows.stream().map(row -> Map.<String, Object>of(
                "id", row[0].toString(),
                "name", row[1].toString(),
                "lastSeenAt", row[2].toString())).toList();
        return Response.ok(Map.of("devices", devices)).build();
    }

    @GET
    @Path("/timeline")
    @Transactional
    public Response getTimeline(
            @Context HttpHeaders headers,
            @QueryParam("installationId") String requestedInstallationId) {
        Optional<UserAccount> user = authenticatedUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID installationId = parseUuid(requestedInstallationId);
        if (installationId == null) return support.error(400, "El dispositivo no es válido");

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                SELECT e.client_event_id, s.id, bt.client_tab_id, e.event_type, e.interaction_type, e.target_type,
                       e.page_url, e.page_title, e.destination_url, e.occurred_at,
                       COALESCE(e.tab_sort_order, bt.sort_order),
                       COALESCE(e.tab_title, bt.current_title),
                       e.navigation_source, previous_bt.client_tab_id
                FROM browser_activity_events e
                JOIN browser_sessions s ON s.id = e.browser_session_id
                JOIN user_devices d ON d.id = s.device_id
                LEFT JOIN browser_tabs bt ON bt.id = e.tab_id
                LEFT JOIN browser_tabs previous_bt ON previous_bt.id = e.previous_tab_id
                WHERE s.user_id = :userId AND d.installation_id = :installationId
                  AND d.revoked_at IS NULL
                ORDER BY e.occurred_at DESC, e.sequence_number DESC
                LIMIT 5000
                """)
                .setParameter("userId", user.get().id)
                .setParameter("installationId", installationId)
                .getResultList();
        List<Map<String, Object>> events = rows.stream().map(row -> {
            Map<String, Object> event = new java.util.LinkedHashMap<>();
            event.put("id", row[0].toString());
            event.put("sessionId", row[1].toString());
            event.put("tabId", row[2] == null ? null : row[2].toString());
            event.put("type", row[3]);
            event.put("interactionType", row[4]);
            event.put("targetType", row[5]);
            event.put("url", row[6]);
            event.put("title", row[7]);
            event.put("destinationUrl", row[8]);
            event.put("occurredAt", row[9].toString());
            event.put("tabSortOrder", row[10] == null ? null : ((Number) row[10]).intValue());
            event.put("tabTitle", row[11]);
            event.put("navigationSource", row[12]);
            event.put("previousTabId", row[13] == null ? null : row[13].toString());
            return event;
        }).toList();
        return Response.ok(Map.of("events", events)).build();
    }

    @DELETE
    @Path("/timeline")
    @Transactional
    public Response clearTimeline(
            @Context HttpHeaders headers,
            @QueryParam("installationId") String requestedInstallationId) {
        Optional<UserAccount> user = authenticatedUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID installationId = parseUuid(requestedInstallationId);
        if (installationId == null) return support.error(400, "El dispositivo no es válido");

        int deletedEvents = entityManager.createNativeQuery("""
                DELETE FROM browser_activity_events e
                USING browser_sessions s, user_devices d
                WHERE e.browser_session_id = s.id AND s.device_id = d.id
                  AND s.user_id = :userId AND d.user_id = :userId
                  AND d.installation_id = :installationId AND d.revoked_at IS NULL
                """)
                .setParameter("userId", user.get().id)
                .setParameter("installationId", installationId)
                .executeUpdate();
        int deletedNavigations = entityManager.createNativeQuery("""
                DELETE FROM browser_navigation_entries n
                USING browser_sessions s, user_devices d
                WHERE n.browser_session_id = s.id AND s.device_id = d.id
                  AND s.user_id = :userId AND d.user_id = :userId
                  AND d.installation_id = :installationId AND d.revoked_at IS NULL
                """)
                .setParameter("userId", user.get().id)
                .setParameter("installationId", installationId)
                .executeUpdate();
        return Response.ok(Map.of(
                "deletedEvents", deletedEvents,
                "deletedNavigations", deletedNavigations)).build();
    }

    @POST
    @Path("/events")
    @Transactional
    public Response recordEvent(@Context HttpHeaders headers, HistoryEventRequest request) {
        Optional<UserAccount> user = authenticatedUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        String validationError = validateEvent(request);
        if (validationError != null) return support.error(400, validationError);

        UUID installationId = UUID.fromString(request.device().installationId());
        Object[] device = upsertDevice(user.get().id, request.device(), installationId);
        auth.bindDeviceToSession(support.bearerToken(headers), user.get().id, (UUID) device[0]);
        boolean interactionEvent = "page_interaction".equals(request.eventType());
        if (interactionEvent && !Boolean.TRUE.equals(device[1])) {
            return support.error(403, "El registro de interacciones está desactivado para este dispositivo");
        }

        UUID sessionId = UUID.fromString(request.sessionId());
        UUID clientWindowId = UUID.fromString(request.windowId());
        UUID clientTabId = parseUuid(request.tabId());
        UUID previousClientTabId = parseUuid(request.previousTabId());
        UUID eventId = UUID.fromString(request.eventId());
        OffsetDateTime occurredAt = parseOccurredAt(request.occurredAt());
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
                .setParameter("appVersion", request.device().appVersion())
                .setParameter("timezone", request.device().timezoneId())
                .setParameter("occurredAt", occurredAt)
                .executeUpdate();
        Number sessionOwned = (Number) entityManager.createNativeQuery("""
                SELECT COUNT(*) FROM browser_sessions
                WHERE id = :id AND user_id = :userId AND device_id = :deviceId
                """)
                .setParameter("id", sessionId)
                .setParameter("userId", user.get().id)
                .setParameter("deviceId", (UUID) device[0])
                .getSingleResult();
        if (sessionOwned.longValue() != 1) return support.error(403, "La sesión del navegador no pertenece al usuario");

        if (Set.of("session_started", "session_ended").contains(request.eventType())) {
            Number boundaryCount = (Number) entityManager.createNativeQuery("""
                    SELECT COUNT(*) FROM browser_activity_events
                    WHERE browser_session_id = :sessionId AND event_type = :eventType
                    """)
                    .setParameter("sessionId", sessionId)
                    .setParameter("eventType", request.eventType())
                    .getSingleResult();
            if (boundaryCount.longValue() > 0) {
                return Response.ok(Map.of("success", true)).build();
            }
        } else {
            Number endedCount = (Number) entityManager.createNativeQuery("""
                    SELECT COUNT(*) FROM browser_activity_events
                    WHERE browser_session_id = :sessionId AND event_type = 'session_ended'
                    """)
                    .setParameter("sessionId", sessionId)
                    .getSingleResult();
            if (endedCount.longValue() > 0) {
                return Response.ok(Map.of("success", true)).build();
            }
        }

        UUID windowId = ensureWindow(sessionId, clientWindowId);
        UUID tabId = clientTabId == null ? null : ensureTab(sessionId, windowId, clientTabId, request);
        UUID previousTabId = null;
        if (previousClientTabId != null) {
            @SuppressWarnings("unchecked")
            List<UUID> previousTabs = entityManager.createNativeQuery("""
                    SELECT id FROM browser_tabs
                    WHERE browser_session_id = :sessionId AND window_id = :windowId
                      AND client_tab_id = :previousClientTabId
                    """)
                    .setParameter("sessionId", sessionId)
                    .setParameter("windowId", windowId)
                    .setParameter("previousClientTabId", previousClientTabId)
                    .getResultList();
            if (!previousTabs.isEmpty()) previousTabId = previousTabs.get(0);
        }
        if (tabId != null && Set.of("tab_opened", "tab_closed").contains(request.eventType())) {
            Number lifecycleCount = (Number) entityManager.createNativeQuery("""
                    SELECT COUNT(*) FROM browser_activity_events
                    WHERE browser_session_id = :sessionId
                      AND tab_id = :tabId
                      AND event_type = :eventType
                    """)
                    .setParameter("sessionId", sessionId)
                    .setParameter("tabId", tabId)
                    .setParameter("eventType", request.eventType())
                    .getSingleResult();
            if (lifecycleCount.longValue() > 0) {
                return Response.ok(Map.of("success", true)).build();
            }
        }
        if (tabId != null && "tab_activated".equals(request.eventType())) {
            entityManager.createNativeQuery("""
                    UPDATE browser_tabs SET last_activated_at = :occurredAt, closed_at = NULL
                    WHERE id = :tabId
                    """)
                    .setParameter("occurredAt", occurredAt)
                    .setParameter("tabId", tabId)
                    .executeUpdate();
        } else if (tabId != null && "tab_closed".equals(request.eventType())) {
            entityManager.createNativeQuery("""
                    UPDATE browser_tabs SET closed_at = :occurredAt WHERE id = :tabId
                    """)
                    .setParameter("occurredAt", occurredAt)
                    .setParameter("tabId", tabId)
                    .executeUpdate();
        }
        if ("navigation".equals(request.eventType()) && tabId != null && request.pageUrl() != null) {
            List<?> previousUrls = entityManager.createNativeQuery("""
                    SELECT page_url FROM browser_activity_events
                    WHERE browser_session_id = :sessionId AND tab_id = :tabId
                      AND event_type = 'navigation' AND page_url IS NOT NULL
                    ORDER BY sequence_number DESC
                    LIMIT 1
                    """)
                    .setParameter("sessionId", sessionId)
                    .setParameter("tabId", tabId)
                    .getResultList();
            if (!previousUrls.isEmpty() && previousUrls.get(0) instanceof String previousUrl
                    && normalizeHistoryUrl(previousUrl).equals(normalizeHistoryUrl(request.pageUrl()))) {
                return Response.ok(Map.of("success", true)).build();
            }
        }
        Number eventSequence = (Number) entityManager.createNativeQuery("""
                UPDATE browser_sessions SET last_event_sequence = last_event_sequence + 1
                WHERE id = :sessionId RETURNING last_event_sequence
                """)
                .setParameter("sessionId", sessionId)
                .getSingleResult();

        UUID navigationEntryId = null;
        if ("navigation".equals(request.eventType()) && tabId != null && isWebUrl(request.pageUrl())) {
            navigationEntryId = UUID.randomUUID();
            @SuppressWarnings("unchecked")
            List<UUID> previousEntries = entityManager.createNativeQuery("""
                    SELECT id FROM browser_navigation_entries
                    WHERE tab_id = :tabId
                    ORDER BY sequence_number DESC
                    LIMIT 1
                    """)
                    .setParameter("tabId", tabId)
                    .getResultList();
            entityManager.createNativeQuery("""
                    INSERT INTO browser_navigation_entries
                        (id, browser_session_id, window_id, tab_id, client_entry_id, sequence_number,
                         previous_entry_id, url, title, occurred_at, timezone_id, utc_offset_minutes)
                    VALUES (:id, :sessionId, :windowId, :tabId, :entryId, :sequence, :previousEntry,
                            :url, :title, :occurredAt, :timezone, :offset)
                    ON CONFLICT (browser_session_id, client_entry_id) DO NOTHING
                    """)
                    .setParameter("id", navigationEntryId)
                    .setParameter("sessionId", sessionId)
                    .setParameter("windowId", windowId)
                    .setParameter("tabId", tabId)
                    .setParameter("previousTabId", previousTabId)
                    .setParameter("entryId", eventId)
                    .setParameter("sequence", eventSequence.longValue())
                    .setParameter("previousEntry", previousEntries.isEmpty() ? null : previousEntries.get(0))
                    .setParameter("url", request.pageUrl())
                    .setParameter("title", bounded(request.pageTitle(), 1000))
                    .setParameter("occurredAt", occurredAt)
                    .setParameter("timezone", request.device().timezoneId())
                    .setParameter("offset", offsetMinutes)
                    .executeUpdate();
        }

        entityManager.createNativeQuery("""
                INSERT INTO browser_activity_events
                    (browser_session_id, sequence_number, client_event_id, window_id, tab_id,
                     previous_tab_id, tab_sort_order, tab_title, navigation_entry_id, event_type, interaction_type, target_type, page_url,
                     page_title, destination_url, navigation_source, occurred_at, timezone_id, utc_offset_minutes)
                VALUES (:sessionId, :sequence, :eventId, :windowId, :tabId,
                        :previousTabId, :tabSortOrder, :tabTitle,
                        :navigationEntryId, :eventType, :interactionType, :targetType, :pageUrl, :pageTitle,
                        :destinationUrl, :navigationSource, :occurredAt, :timezone, :offset)
                ON CONFLICT (browser_session_id, client_event_id) DO NOTHING
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("sequence", eventSequence.longValue())
                .setParameter("eventId", eventId)
                .setParameter("windowId", windowId)
                .setParameter("tabId", tabId)
                .setParameter("previousClientTabId",
                        request.previousTabId() == null ? null : parseUuid(request.previousTabId()))
                .setParameter("tabSortOrder", request.tabSortOrder())
                .setParameter("tabTitle", bounded(request.tabTitle() == null
                        ? request.pageTitle()
                        : request.tabTitle(), 1000))
                .setParameter("navigationEntryId", navigationEntryId)
                .setParameter("eventType", request.eventType())
                .setParameter("interactionType", interactionEvent ? request.interactionType() : null)
                .setParameter("targetType", interactionEvent ? request.targetType() : null)
                .setParameter("pageUrl", bounded(request.pageUrl(), 4096))
                .setParameter("pageTitle", bounded(request.pageTitle(), 1000))
                .setParameter("destinationUrl", bounded(request.destinationUrl(), 4096))
                .setParameter("navigationSource", "navigation".equals(request.eventType())
                        && Set.of("manual", "automatic").contains(request.navigationSource())
                        ? request.navigationSource()
                        : null)
                .setParameter("occurredAt", occurredAt)
                .setParameter("timezone", request.device().timezoneId())
                .setParameter("offset", offsetMinutes)
                .executeUpdate();
        if ("session_ended".equals(request.eventType())) {
            entityManager.createNativeQuery("""
                    UPDATE browser_sessions SET ended_at = :occurredAt
                    WHERE id = :sessionId AND user_id = :userId
                    """)
                    .setParameter("occurredAt", occurredAt)
                    .setParameter("sessionId", sessionId)
                    .setParameter("userId", user.get().id)
                    .executeUpdate();
        }
        return Response.ok(Map.of("success", true)).build();
    }

    private Optional<UserAccount> authenticatedUser(HttpHeaders headers) {
        return auth.currentUser(support.bearerToken(headers));
    }

    private UUID validDevice(DeviceRequest request) {
        if (request == null || parseUuid(request.installationId()) == null
                || request.deviceName() == null || request.deviceName().isBlank()
                || request.deviceName().length() > 120 || request.platform() == null
                || !PLATFORMS.contains(request.platform())
                || request.timezoneId() == null || request.timezoneId().isBlank()
                || request.timezoneId().length() > 64) {
            return null;
        }
        return UUID.fromString(request.installationId());
    }

    private Object[] upsertDevice(long userId, DeviceRequest request, UUID installationId) {
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                INSERT INTO user_devices
                    (user_id, installation_id, device_name, platform, os_version, app_version,
                     locale, timezone_id, last_seen_at, updated_at)
                VALUES (:userId, :installationId, :deviceName, :platform, :osVersion, :appVersion,
                        :locale, :timezone, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                ON CONFLICT (user_id, installation_id) DO UPDATE
                SET device_name = EXCLUDED.device_name, platform = EXCLUDED.platform,
                    os_version = EXCLUDED.os_version, app_version = EXCLUDED.app_version,
                    locale = EXCLUDED.locale, timezone_id = EXCLUDED.timezone_id,
                    last_seen_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                WHERE user_devices.revoked_at IS NULL
                RETURNING id, interaction_tracking_enabled
                """)
                .setParameter("userId", userId)
                .setParameter("installationId", installationId)
                .setParameter("deviceName", bounded(request.deviceName(), 120))
                .setParameter("platform", request.platform())
                .setParameter("osVersion", bounded(request.osVersion(), 80))
                .setParameter("appVersion", bounded(request.appVersion(), 40))
                .setParameter("locale", bounded(request.locale(), 35))
                .setParameter("timezone", request.timezoneId())
                .getResultList();
        if (rows.isEmpty()) throw new jakarta.ws.rs.WebApplicationException("El dispositivo fue revocado.", 403);
        return rows.get(0);
    }

    private UUID ensureWindow(UUID sessionId, UUID clientWindowId) {
        entityManager.createNativeQuery("""
                INSERT INTO browser_windows (browser_session_id, client_window_id)
                VALUES (:sessionId, :clientId)
                ON CONFLICT (browser_session_id, client_window_id) DO NOTHING
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("clientId", clientWindowId)
                .executeUpdate();
        return (UUID) entityManager.createNativeQuery("""
                SELECT id FROM browser_windows
                WHERE browser_session_id = :sessionId AND client_window_id = :clientId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("clientId", clientWindowId)
                .getSingleResult();
    }

    private UUID ensureTab(UUID sessionId, UUID windowId, UUID clientTabId, HistoryEventRequest request) {
        entityManager.createNativeQuery("""
                INSERT INTO browser_tabs
                    (browser_session_id, window_id, client_tab_id, created_at, closed_at,
                     sort_order, current_url, current_title)
                VALUES (:sessionId, :windowId, :clientTabId, :occurredAt, NULL,
                        :sortOrder, :url, :title)
                ON CONFLICT (window_id, client_tab_id) DO UPDATE
                SET current_url = COALESCE(EXCLUDED.current_url, browser_tabs.current_url),
                    current_title = COALESCE(EXCLUDED.current_title, browser_tabs.current_title),
                    sort_order = CASE
                        WHEN EXCLUDED.sort_order >= 0 THEN EXCLUDED.sort_order
                        ELSE browser_tabs.sort_order
                    END,
                    created_at = CASE
                        WHEN :eventType = 'tab_opened' AND browser_tabs.closed_at IS NOT NULL
                            THEN EXCLUDED.created_at
                        ELSE browser_tabs.created_at
                    END,
                    closed_at = CASE
                        WHEN :eventType = 'tab_opened' THEN NULL
                        ELSE browser_tabs.closed_at
                    END
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", windowId)
                .setParameter("clientTabId", clientTabId)
                .setParameter("eventType", request.eventType())
                .setParameter("occurredAt", parseOccurredAt(request.occurredAt()))
                .setParameter("sortOrder", request.tabSortOrder() == null ? 0 : request.tabSortOrder())
                .setParameter("url", bounded(request.pageUrl(), 4096))
                .setParameter("title", bounded(request.tabTitle() == null
                        ? request.pageTitle()
                        : request.tabTitle(), 1000))
                .executeUpdate();
        return (UUID) entityManager.createNativeQuery("""
                SELECT id FROM browser_tabs
                WHERE browser_session_id = :sessionId AND window_id = :windowId
                  AND client_tab_id = :clientTabId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", windowId)
                .setParameter("clientTabId", clientTabId)
                .getSingleResult();
    }

    private String validateEvent(HistoryEventRequest request) {
        if (request == null || request.eventType() == null || validDevice(request.device()) == null
                || parseUuid(request.sessionId()) == null || parseUuid(request.windowId()) == null
                || parseUuid(request.eventId()) == null
                || (request.tabId() != null && parseUuid(request.tabId()) == null)
                || (request.previousTabId() != null && parseUuid(request.previousTabId()) == null)
                || !EVENT_TYPES.contains(request.eventType())
                || request.occurredAt() == null || parseOccurredAt(request.occurredAt()) == null) {
            return "Los datos del evento de historial no son válidos";
        }
        if (Set.of("tab_opened", "tab_activated", "tab_closed", "tab_reordered", "navigation", "page_reloaded",
                "page_interaction", "download_started", "download_completed").contains(request.eventType())
                && request.tabId() == null) {
            return "El evento requiere una pestaña válida";
        }
        int offset = request.utcOffsetMinutes() == null ? 0 : request.utcOffsetMinutes();
        if (offset < -840 || offset > 840) return "La zona horaria del evento no es válida";
        if (request.tabSortOrder() != null && request.tabSortOrder() < 0) {
            return "El orden de la pestaña no es válido";
        }
        if (request.pageUrl() != null && !isWebUrl(request.pageUrl())) return "La URL del evento no es válida";
        if (request.destinationUrl() != null && !isWebUrl(request.destinationUrl())) {
            return "El destino del evento no es válido";
        }
        if (request.navigationSource() != null
                && !Set.of("manual", "automatic").contains(request.navigationSource())) {
            return "El origen de navegación no es válido";
        }
        if ("navigation".equals(request.eventType()) && request.navigationSource() == null) {
            return "El origen de navegación no es válido";
        }
        if ("page_interaction".equals(request.eventType())) {
            if (request.interactionType() == null || request.targetType() == null
                    || !INTERACTIONS.contains(request.interactionType())
                    || !TARGETS.contains(request.targetType())) {
                return "Los datos de interacción no son válidos";
            }
        } else if (request.interactionType() != null || request.targetType() != null) {
            return "El tipo de interacción no corresponde al evento";
        }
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

    private String normalizeHistoryUrl(String value) {
        try {
            java.net.URI uri = java.net.URI.create(value).normalize();
            String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
            String host = uri.getHost().toLowerCase(Locale.ROOT);
            int port = uri.getPort();
            if (("http".equals(scheme) && port == 80) || ("https".equals(scheme) && port == 443)) {
                port = -1;
            }
            String path = uri.getRawPath();
            StringBuilder normalized = new StringBuilder(scheme).append("://").append(host);
            if (port >= 0) normalized.append(':').append(port);
            normalized.append(path == null || path.isEmpty() ? "/" : path);
            if (uri.getRawQuery() != null) normalized.append('?').append(uri.getRawQuery());
            if (uri.getRawFragment() != null) normalized.append('#').append(uri.getRawFragment());
            return normalized.toString();
        } catch (RuntimeException exception) {
            return value;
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
