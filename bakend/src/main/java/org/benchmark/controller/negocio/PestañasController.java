package org.benchmark.controller.negocio;

import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import org.benchmark.auth.AuthService;
import org.benchmark.auth.UserAccount;
import org.benchmark.controller.login.AuthControllerSupport;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Path("/api/electron/tabs")
public class PestañasController {
    private static final Set<String> GROUP_COLORS =
            Set.of("gray", "blue", "red", "yellow", "green", "pink", "purple", "cyan");

    @Inject
    EntityManager entityManager;

    @Inject
    AuthService auth;

    @Inject
    AuthControllerSupport support;

    @GET
    @Path("/groups/saved")
    @Transactional
    public Response getSavedGroups(@Context HttpHeaders headers) {
        Optional<UserAccount> user = auth.currentUser(support.bearerToken(headers));
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        List<?> workspaceIds = entityManager.createNativeQuery("""
                SELECT id FROM user_browser_workspaces
                WHERE user_id = :userId
                ORDER BY is_default DESC, sort_order, created_at
                LIMIT 1
                """)
                .setParameter("userId", user.get().id)
                .getResultList();
        if (workspaceIds.isEmpty()) {
            return Response.ok(Map.of("success", true, "groups", List.of())).build();
        }
        UUID workspaceId = (UUID) workspaceIds.get(0);
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                SELECT group_row.id, group_row.name, group_row.color, group_row.sort_order,
                       group_row.is_collapsed, saved_tab.id, saved_tab.url,
                       COALESCE(saved_tab.title, saved_tab.url), saved_tab.sort_order
                FROM user_tab_groups group_row
                JOIN user_workspace_tabs saved_tab
                  ON saved_tab.group_id = group_row.id
                 AND saved_tab.workspace_id = group_row.workspace_id
                 AND saved_tab.user_id = group_row.user_id
                WHERE group_row.user_id = :userId
                  AND group_row.workspace_id = :workspaceId
                  AND group_row.is_saved = TRUE
                ORDER BY group_row.sort_order, saved_tab.sort_order
                """)
                .setParameter("userId", user.get().id)
                .setParameter("workspaceId", workspaceId)
                .getResultList();

        Map<UUID, SavedGroupBuilder> groups = new LinkedHashMap<>();
        for (Object[] row : rows) {
            UUID groupId = (UUID) row[0];
            SavedGroupBuilder group = groups.computeIfAbsent(groupId, ignored ->
                    new SavedGroupBuilder(
                            groupId,
                            (String) row[1],
                            (String) row[2],
                            ((Number) row[3]).intValue(),
                            (Boolean) row[4]));
            group.tabs.add(new SavedTabResponse(
                    row[5].toString(),
                    (String) row[6],
                    (String) row[7],
                    ((Number) row[8]).intValue()));
        }
        return Response.ok(Map.of(
                "success", true,
                "groups", groups.values().stream().map(SavedGroupBuilder::toResponse).toList()))
                .build();
    }

    @DELETE
    @Path("/groups/saved/{groupId}")
    @Transactional
    public Response deleteSavedGroup(
            @Context HttpHeaders headers, @PathParam("groupId") String groupIdValue) {
        Optional<UserAccount> user = auth.currentUser(support.bearerToken(headers));
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID groupId = parseUuid(groupIdValue);
        if (groupId == null) return support.error(400, "El identificador del grupo no es válido");

        List<?> workspaceIds = entityManager.createNativeQuery("""
                SELECT id FROM user_browser_workspaces
                WHERE user_id = :userId
                ORDER BY is_default DESC, sort_order, created_at
                LIMIT 1
                """)
                .setParameter("userId", user.get().id)
                .getResultList();
        if (workspaceIds.isEmpty()) return support.error(404, "El grupo guardado no existe");
        UUID workspaceId = (UUID) workspaceIds.get(0);
        Number savedGroupCount = (Number) entityManager.createNativeQuery("""
                SELECT COUNT(*) FROM user_tab_groups
                WHERE id = :groupId AND user_id = :userId
                  AND workspace_id = :workspaceId AND is_saved = TRUE
                """)
                .setParameter("groupId", groupId)
                .setParameter("userId", user.get().id)
                .setParameter("workspaceId", workspaceId)
                .getSingleResult();
        if (savedGroupCount.longValue() != 1) {
            return support.error(404, "El grupo guardado no existe");
        }

        entityManager.createNativeQuery("""
                DELETE FROM user_workspace_tabs
                WHERE group_id = :groupId AND user_id = :userId
                  AND workspace_id = :workspaceId
                """)
                .setParameter("groupId", groupId)
                .setParameter("userId", user.get().id)
                .setParameter("workspaceId", workspaceId)
                .executeUpdate();
        entityManager.createNativeQuery("""
                DELETE FROM user_tab_groups
                WHERE id = :groupId AND user_id = :userId
                  AND workspace_id = :workspaceId AND is_saved = TRUE
                """)
                .setParameter("groupId", groupId)
                .setParameter("userId", user.get().id)
                .setParameter("workspaceId", workspaceId)
                .executeUpdate();
        return Response.ok(Map.of("success", true)).build();
    }

    public record GroupRequest(
            String id,
            String title,
            String color,
            Integer sortOrder,
            Boolean collapsed,
            Boolean saved) {
    }

    public record TabRequest(
            String id,
            String groupId,
            String url,
            String title,
            Integer sortOrder,
            Boolean active,
            Boolean closed) {
    }

    public record GroupSyncRequest(
            String installationId,
            String sessionId,
            String windowId,
            String workspaceWindowId,
            String workspaceId,
            List<GroupRequest> groups,
            List<TabRequest> tabs) {
    }

    public record SavedTabResponse(String id, String url, String title, int sortOrder) {
    }

    public record SavedGroupResponse(
            String id,
            String title,
            String color,
            int sortOrder,
            boolean collapsed,
            List<SavedTabResponse> tabs) {
    }

    private static final class SavedGroupBuilder {
        private final UUID id;
        private final String title;
        private final String color;
        private final int sortOrder;
        private final boolean collapsed;
        private final List<SavedTabResponse> tabs = new ArrayList<>();

        private SavedGroupBuilder(
                UUID id, String title, String color, int sortOrder, boolean collapsed) {
            this.id = id;
            this.title = title;
            this.color = color;
            this.sortOrder = sortOrder;
            this.collapsed = collapsed;
        }

        private SavedGroupResponse toResponse() {
            return new SavedGroupResponse(
                    id.toString(), title, color, sortOrder, collapsed, List.copyOf(tabs));
        }
    }

    @PUT
    @Path("/groups/sync")
    @Transactional
    public Response syncGroups(@Context HttpHeaders headers, GroupSyncRequest request) {
        Optional<UserAccount> user = auth.currentUser(support.bearerToken(headers));
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        String validationError = validate(request);
        if (validationError != null) return support.error(400, validationError);

        UUID installationId = UUID.fromString(request.installationId());
        UUID sessionId = UUID.fromString(request.sessionId());
        UUID clientWindowId = UUID.fromString(request.windowId());
        UUID workspaceWindowId = UUID.fromString(request.workspaceWindowId());
        UUID deviceId = findDevice(user.get().id, installationId);
        if (deviceId == null) return support.error(404, "El dispositivo no está registrado");
        auth.bindDeviceToSession(support.bearerToken(headers), user.get().id, deviceId);

        if (!sessionBelongsToUser(sessionId, user.get().id, deviceId)) {
            return support.error(403, "La sesión del navegador no pertenece al usuario");
        }
        UUID workspaceId = ensureWorkspace(user.get().id, request.workspaceId());
        if (workspaceId == null) return support.error(404, "El espacio no existe");
        entityManager.createNativeQuery("""
                INSERT INTO browser_sessions
                    (id, user_id, device_id, workspace_id, started_at, last_activity_at)
                VALUES (:id, :userId, :deviceId, :workspaceId, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                ON CONFLICT (id) DO UPDATE
                SET workspace_id = EXCLUDED.workspace_id,
                    last_activity_at = CURRENT_TIMESTAMP
                WHERE browser_sessions.user_id = EXCLUDED.user_id
                  AND browser_sessions.device_id = EXCLUDED.device_id
                """)
                .setParameter("id", sessionId)
                .setParameter("userId", user.get().id)
                .setParameter("deviceId", deviceId)
                .setParameter("workspaceId", workspaceId)
                .executeUpdate();

        UUID sessionWorkspaceId = getSessionWorkspace(sessionId, user.get().id, deviceId);
        if (sessionWorkspaceId == null) {
            return support.error(403, "La sesión del navegador no pertenece al usuario");
        }
        ensureWorkspaceWindow(workspaceWindowId, user.get().id, sessionWorkspaceId);
        UUID storedWindowId = ensureWindow(sessionId, clientWindowId);
        Set<UUID> previousGroupIds = getWindowGroupIds(sessionId, storedWindowId);
        Map<UUID, UUID> storedGroupIds = new HashMap<>();
        for (GroupRequest group : request.groups()) {
            UUID clientGroupId = UUID.fromString(group.id());
            UUID storedGroupId = upsertGroup(user.get().id, sessionWorkspaceId, group);
            storedGroupIds.put(clientGroupId, storedGroupId);
        }

        Map<UUID, UUID> storedTabIds = new HashMap<>();
        for (TabRequest tab : request.tabs()) {
            UUID clientTabId = UUID.fromString(tab.id());
            UUID storedTabId = upsertTab(sessionId, storedWindowId, clientTabId, tab);
            storedTabIds.put(clientTabId, storedTabId);
        }

        entityManager.createNativeQuery("""
                DELETE FROM browser_tab_group_memberships membership
                USING browser_tabs tab
                WHERE membership.tab_id = tab.id
                  AND membership.browser_session_id = :sessionId
                  AND tab.window_id = :windowId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", storedWindowId)
                .executeUpdate();

        for (TabRequest tab : request.tabs()) {
            if (tab.groupId() == null) continue;
            UUID clientTabId = UUID.fromString(tab.id());
            UUID clientGroupId = UUID.fromString(tab.groupId());
            entityManager.createNativeQuery("""
                    INSERT INTO browser_tab_group_memberships
                        (tab_id, browser_session_id, group_id, user_id, workspace_id)
                    VALUES (:tabId, :sessionId, :groupId, :userId, :workspaceId)
                    """)
                    .setParameter("tabId", storedTabIds.get(clientTabId))
                    .setParameter("sessionId", sessionId)
                    .setParameter("groupId", storedGroupIds.get(clientGroupId))
                    .setParameter("userId", user.get().id)
                    .setParameter("workspaceId", sessionWorkspaceId)
                    .executeUpdate();
        }

        syncWorkspaceTabs(
                user.get().id, sessionWorkspaceId, workspaceWindowId, request.tabs(), storedGroupIds);
        for (UUID previousGroupId : previousGroupIds) {
            if (!storedGroupIds.containsValue(previousGroupId)) {
                deleteUnreferencedGroup(previousGroupId, user.get().id, sessionWorkspaceId);
            }
        }
        entityManager.createNativeQuery("""
                UPDATE user_browser_workspaces
                SET revision = revision + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = :workspaceId AND user_id = :userId
                """)
                .setParameter("workspaceId", sessionWorkspaceId)
                .setParameter("userId", user.get().id)
                .executeUpdate();
        return Response.ok(Map.of("success", true)).build();
    }

    String validate(GroupSyncRequest request) {
        if (request == null || parseUuid(request.installationId()) == null
                || parseUuid(request.sessionId()) == null || parseUuid(request.windowId()) == null
                || parseUuid(request.workspaceWindowId()) == null
                || (request.workspaceId() != null && parseUuid(request.workspaceId()) == null)
                || request.groups() == null || request.tabs() == null
                || request.groups().size() > 200 || request.tabs().size() > 1000) {
            return "Los datos del grupo de pestañas no son válidos";
        }
        Set<UUID> groupIds = new HashSet<>();
        for (GroupRequest group : request.groups()) {
            if (group == null || parseUuid(group.id()) == null || group.title() == null
                    || group.title().isBlank() || group.title().trim().length() > 100
                    || group.color() == null || !GROUP_COLORS.contains(group.color())
                    || group.sortOrder() == null || group.sortOrder() < 0
                    || group.collapsed() == null) {
                return "Los datos de un grupo de pestañas no son válidos";
            }
            if (!groupIds.add(UUID.fromString(group.id()))) return "Hay grupos repetidos en la solicitud";
        }

        Set<UUID> tabIds = new HashSet<>();
        int activeTabs = 0;
        for (TabRequest tab : request.tabs()) {
            if (tab == null || parseUuid(tab.id()) == null
                    || (tab.groupId() != null && parseUuid(tab.groupId()) == null)
                    || tab.url() == null || tab.url().length() > 4096
                    || (tab.title() != null && tab.title().length() > 1000)
                    || tab.sortOrder() == null || tab.sortOrder() < 0
                    || tab.active() == null) {
                return "Los datos de una pestaña no son válidos";
            }
            UUID tabId = UUID.fromString(tab.id());
            if (!tabIds.add(tabId)) return "Hay pestañas repetidas en la solicitud";
            if (Boolean.TRUE.equals(tab.active())) activeTabs++;
            if (tab.groupId() != null && !groupIds.contains(UUID.fromString(tab.groupId()))) {
                return "Una pestaña hace referencia a un grupo inexistente";
            }
        }
        if (activeTabs > 1) return "Solo puede haber una pestaña activa por ventana";
        return null;
    }

    private UUID findDevice(long userId, UUID installationId) {
        @SuppressWarnings("unchecked")
        List<UUID> deviceIds = entityManager.createNativeQuery("""
                SELECT id FROM user_devices
                WHERE user_id = :userId AND installation_id = :installationId
                  AND revoked_at IS NULL
                """)
                .setParameter("userId", userId)
                .setParameter("installationId", installationId)
                .getResultList();
        return deviceIds.isEmpty() ? null : deviceIds.get(0);
    }

    private boolean sessionBelongsToUser(UUID sessionId, long userId, UUID deviceId) {
        Number count = (Number) entityManager.createNativeQuery("""
                SELECT COUNT(*) FROM browser_sessions
                WHERE id = :sessionId AND (user_id <> :userId OR device_id <> :deviceId)
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("userId", userId)
                .setParameter("deviceId", deviceId)
                .getSingleResult();
        return count.longValue() == 0;
    }

    private UUID ensureWorkspace(long userId, String requestedWorkspaceId) {
        if (requestedWorkspaceId != null) {
            UUID workspaceId = parseUuid(requestedWorkspaceId);
            List<?> owned = entityManager.createNativeQuery("""
                    SELECT id FROM user_browser_workspaces
                    WHERE id = :workspaceId AND user_id = :userId
                    """)
                    .setParameter("workspaceId", workspaceId)
                    .setParameter("userId", userId)
                    .getResultList();
            return owned.isEmpty() ? null : (UUID) owned.get(0);
        }
        List<?> existing = entityManager.createNativeQuery("""
                SELECT id FROM user_browser_workspaces
                WHERE user_id = :userId
                ORDER BY is_default DESC, sort_order, created_at
                LIMIT 1
                """)
                .setParameter("userId", userId)
                .getResultList();
        if (!existing.isEmpty()) return (UUID) existing.get(0);

        entityManager.createNativeQuery("""
                INSERT INTO user_browser_workspaces (user_id, name, is_default)
                VALUES (:userId, 'Principal', TRUE)
                ON CONFLICT DO NOTHING
                """)
                .setParameter("userId", userId)
                .executeUpdate();
        List<?> createdOrExisting = entityManager.createNativeQuery("""
                SELECT id FROM user_browser_workspaces
                WHERE user_id = :userId
                ORDER BY is_default DESC, sort_order, created_at
                LIMIT 1
                """)
                .setParameter("userId", userId)
                .getResultList();
        if (createdOrExisting.isEmpty()) {
            throw new IllegalStateException("No se pudo crear el espacio del usuario.");
        }
        return (UUID) createdOrExisting.get(0);
    }

    private UUID getSessionWorkspace(UUID sessionId, long userId, UUID deviceId) {
        List<?> workspaces = entityManager.createNativeQuery("""
                SELECT workspace_id FROM browser_sessions
                WHERE id = :sessionId AND user_id = :userId AND device_id = :deviceId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("userId", userId)
                .setParameter("deviceId", deviceId)
                .getResultList();
        return workspaces.isEmpty() ? null : (UUID) workspaces.get(0);
    }

    private UUID ensureWindow(UUID sessionId, UUID clientWindowId) {
        entityManager.createNativeQuery("""
                INSERT INTO browser_windows (browser_session_id, client_window_id)
                VALUES (:sessionId, :clientWindowId)
                ON CONFLICT (browser_session_id, client_window_id)
                DO UPDATE SET closed_at = NULL, last_focused_at = CURRENT_TIMESTAMP
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("clientWindowId", clientWindowId)
                .executeUpdate();
        return (UUID) entityManager.createNativeQuery("""
                SELECT id FROM browser_windows
                WHERE browser_session_id = :sessionId AND client_window_id = :clientWindowId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("clientWindowId", clientWindowId)
                .getSingleResult();
    }

    private void ensureWorkspaceWindow(UUID windowId, long userId, UUID workspaceId) {
        entityManager.createNativeQuery("""
                INSERT INTO user_workspace_windows (id, workspace_id, user_id)
                VALUES (:id, :workspaceId, :userId)
                ON CONFLICT (id) DO UPDATE
                SET updated_at = CURRENT_TIMESTAMP
                WHERE user_workspace_windows.workspace_id = EXCLUDED.workspace_id
                  AND user_workspace_windows.user_id = EXCLUDED.user_id
                """)
                .setParameter("id", windowId)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", userId)
                .executeUpdate();
        Number ownedWindow = (Number) entityManager.createNativeQuery("""
                SELECT COUNT(*) FROM user_workspace_windows
                WHERE id = :id AND workspace_id = :workspaceId AND user_id = :userId
                """)
                .setParameter("id", windowId)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", userId)
                .getSingleResult();
        if (ownedWindow.longValue() != 1) {
            throw new IllegalStateException("La ventana guardada pertenece a otro espacio.");
        }
    }

    private Set<UUID> getWindowGroupIds(UUID sessionId, UUID windowId) {
        @SuppressWarnings("unchecked")
        List<UUID> groupIds = entityManager.createNativeQuery("""
                SELECT DISTINCT membership.group_id
                FROM browser_tab_group_memberships membership
                JOIN browser_tabs tab ON tab.id = membership.tab_id
                WHERE membership.browser_session_id = :sessionId AND tab.window_id = :windowId
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", windowId)
                .getResultList();
        return new HashSet<>(groupIds);
    }

    private UUID upsertGroup(long userId, UUID workspaceId, GroupRequest group) {
        UUID clientGroupId = UUID.fromString(group.id());
        String name = group.title().trim();
        UUID groupId = findGroupById(clientGroupId, userId, workspaceId);
        UUID matchingNameId = findGroupByName(name, userId, workspaceId);
        if (groupId == null || (matchingNameId != null && !matchingNameId.equals(groupId))) {
            groupId = matchingNameId;
        }
        if (groupId == null) {
            Number idCollision = (Number) entityManager.createNativeQuery("""
                    SELECT COUNT(*) FROM user_tab_groups WHERE id = :groupId
                    """)
                    .setParameter("groupId", clientGroupId)
                    .getSingleResult();
            groupId = idCollision.longValue() == 0 ? clientGroupId : UUID.randomUUID();
            entityManager.createNativeQuery("""
                    INSERT INTO user_tab_groups
                        (id, user_id, workspace_id, name, color, sort_order, is_collapsed, is_saved)
                    VALUES (:id, :userId, :workspaceId, :name, :color, :sortOrder, :collapsed, :saved)
                    """)
                    .setParameter("id", groupId)
                    .setParameter("userId", userId)
                    .setParameter("workspaceId", workspaceId)
                    .setParameter("name", name)
                    .setParameter("color", group.color())
                    .setParameter("sortOrder", group.sortOrder())
                    .setParameter("collapsed", group.collapsed())
                    .setParameter("saved", Boolean.TRUE.equals(group.saved()))
                    .executeUpdate();
            return groupId;
        }
        entityManager.createNativeQuery("""
                UPDATE user_tab_groups
                SET name = :name, color = :color, sort_order = :sortOrder,
                    is_collapsed = :collapsed, is_saved = :saved,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = :id AND user_id = :userId AND workspace_id = :workspaceId
                """)
                .setParameter("id", groupId)
                .setParameter("userId", userId)
                .setParameter("workspaceId", workspaceId)
                .setParameter("name", name)
                .setParameter("color", group.color())
                .setParameter("sortOrder", group.sortOrder())
                .setParameter("collapsed", group.collapsed())
                .setParameter("saved", Boolean.TRUE.equals(group.saved()))
                .executeUpdate();
        return groupId;
    }

    private UUID findGroupById(UUID groupId, long userId, UUID workspaceId) {
        List<?> groups = entityManager.createNativeQuery("""
                SELECT id FROM user_tab_groups
                WHERE id = :groupId AND user_id = :userId AND workspace_id = :workspaceId
                  AND parent_group_id IS NULL
                """)
                .setParameter("groupId", groupId)
                .setParameter("userId", userId)
                .setParameter("workspaceId", workspaceId)
                .getResultList();
        return groups.isEmpty() ? null : (UUID) groups.get(0);
    }

    private UUID findGroupByName(String name, long userId, UUID workspaceId) {
        List<?> groups = entityManager.createNativeQuery("""
                SELECT id FROM user_tab_groups
                WHERE user_id = :userId AND workspace_id = :workspaceId
                  AND parent_group_id IS NULL AND lower(name) = lower(:name)
                """)
                .setParameter("userId", userId)
                .setParameter("workspaceId", workspaceId)
                .setParameter("name", name)
                .getResultList();
        return groups.isEmpty() ? null : (UUID) groups.get(0);
    }

    private UUID upsertTab(UUID sessionId, UUID windowId, UUID clientTabId, TabRequest tab) {
        entityManager.createNativeQuery("""
                INSERT INTO browser_tabs
                    (browser_session_id, window_id, client_tab_id, sort_order, last_activated_at,
                     closed_at, current_url, current_title)
                VALUES (:sessionId, :windowId, :clientTabId, :sortOrder,
                        CASE WHEN :active THEN CURRENT_TIMESTAMP ELSE NULL END,
                        CASE WHEN :closed THEN CURRENT_TIMESTAMP ELSE NULL END, :url, :title)
                ON CONFLICT (window_id, client_tab_id) DO UPDATE
                SET sort_order = EXCLUDED.sort_order,
                    last_activated_at = CASE WHEN :active THEN CURRENT_TIMESTAMP
                        ELSE browser_tabs.last_activated_at END,
                    current_url = EXCLUDED.current_url,
                    current_title = EXCLUDED.current_title,
                    closed_at = CASE WHEN :closed
                        THEN COALESCE(browser_tabs.closed_at, CURRENT_TIMESTAMP)
                        ELSE NULL END
                """)
                .setParameter("sessionId", sessionId)
                .setParameter("windowId", windowId)
                .setParameter("clientTabId", clientTabId)
                .setParameter("sortOrder", tab.sortOrder())
                .setParameter("active", tab.active())
                .setParameter("closed", Boolean.TRUE.equals(tab.closed()))
                .setParameter("url", tab.url())
                .setParameter("title", tab.title())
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

    private void syncWorkspaceTabs(
            long userId,
            UUID workspaceId,
            UUID workspaceWindowId,
            List<TabRequest> tabs,
            Map<UUID, UUID> storedGroupIds) {
        @SuppressWarnings("unchecked")
        List<UUID> existingTabIds = entityManager.createNativeQuery("""
                SELECT id FROM user_workspace_tabs
                WHERE window_id = :windowId AND workspace_id = :workspaceId AND user_id = :userId
                """)
                .setParameter("windowId", workspaceWindowId)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", userId)
                .getResultList();
        Set<UUID> currentTabIds = new HashSet<>();
        for (TabRequest tab : tabs) currentTabIds.add(UUID.fromString(tab.id()));
        for (UUID existingTabId : existingTabIds) {
            if (!currentTabIds.contains(existingTabId)) {
                entityManager.createNativeQuery("""
                        DELETE FROM user_workspace_tabs
                        WHERE id = :id AND window_id = :windowId
                          AND workspace_id = :workspaceId AND user_id = :userId
                        """)
                        .setParameter("id", existingTabId)
                        .setParameter("windowId", workspaceWindowId)
                        .setParameter("workspaceId", workspaceId)
                        .setParameter("userId", userId)
                        .executeUpdate();
            }
        }
        entityManager.createNativeQuery("""
                UPDATE user_workspace_tabs
                SET is_active = FALSE
                WHERE window_id = :windowId AND workspace_id = :workspaceId AND user_id = :userId
                """)
                .setParameter("windowId", workspaceWindowId)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", userId)
                .executeUpdate();

        for (TabRequest tab : tabs) {
            UUID tabId = UUID.fromString(tab.id());
            UUID groupId = tab.groupId() == null
                    ? null
                    : storedGroupIds.get(UUID.fromString(tab.groupId()));
            entityManager.createNativeQuery("""
                    INSERT INTO user_workspace_tabs
                        (id, workspace_id, user_id, window_id, group_id, url, title, sort_order, is_active)
                    VALUES (:id, :workspaceId, :userId, :windowId, :groupId, :url, :title, :sortOrder, :active)
                    ON CONFLICT (id) DO UPDATE
                    SET window_id = EXCLUDED.window_id, group_id = EXCLUDED.group_id,
                        url = EXCLUDED.url, title = EXCLUDED.title,
                        sort_order = EXCLUDED.sort_order, is_active = EXCLUDED.is_active,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE user_workspace_tabs.workspace_id = EXCLUDED.workspace_id
                      AND user_workspace_tabs.user_id = EXCLUDED.user_id
                    """)
                    .setParameter("id", tabId)
                    .setParameter("workspaceId", workspaceId)
                    .setParameter("userId", userId)
                    .setParameter("windowId", workspaceWindowId)
                    .setParameter("groupId", groupId)
                    .setParameter("url", tab.url())
                    .setParameter("title", tab.title())
                    .setParameter("sortOrder", tab.sortOrder())
                    .setParameter("active", tab.active())
                    .executeUpdate();
            Number ownedTab = (Number) entityManager.createNativeQuery("""
                    SELECT COUNT(*) FROM user_workspace_tabs
                    WHERE id = :id AND workspace_id = :workspaceId
                      AND user_id = :userId AND window_id = :windowId
                    """)
                    .setParameter("id", tabId)
                    .setParameter("workspaceId", workspaceId)
                    .setParameter("userId", userId)
                    .setParameter("windowId", workspaceWindowId)
                    .getSingleResult();
            if (ownedTab.longValue() != 1) {
                throw new IllegalStateException("La pestaña guardada pertenece a otra ventana.");
            }
        }
    }

    private void deleteUnreferencedGroup(UUID groupId, long userId, UUID workspaceId) {
        entityManager.createNativeQuery("""
                DELETE FROM user_tab_groups group_row
                WHERE group_row.id = :groupId AND group_row.user_id = :userId
                  AND group_row.workspace_id = :workspaceId
                  AND NOT EXISTS (
                      SELECT 1 FROM browser_tab_group_memberships membership
                      WHERE membership.group_id = group_row.id
                  )
                  AND NOT EXISTS (
                      SELECT 1 FROM user_workspace_tabs saved_tab
                      WHERE saved_tab.group_id = group_row.id
                  )
                """)
                .setParameter("groupId", groupId)
                .setParameter("userId", userId)
                .setParameter("workspaceId", workspaceId)
                .executeUpdate();
    }

    private UUID parseUuid(String value) {
        if (value == null || value.length() > 36) return null;
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }
}