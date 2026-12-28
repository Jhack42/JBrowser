package org.benchmark.controller.negocio;

import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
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
import java.util.regex.Pattern;

@Path("/api/electron/workspaces")
public class EspacioController {
    private static final Pattern COLOR_PATTERN = Pattern.compile("^#[0-9A-Fa-f]{6}$");

    @Inject
    EntityManager entityManager;

    @Inject
    AuthService auth;

    @Inject
    AuthControllerSupport support;

    public record WorkspaceRequest(String name, String color, String themeId) {
    }

    public record WorkspaceResponse(
            String id,
            String name,
            String color,
            String themeId,
            int sortOrder,
            boolean isDefault,
            long revision) {
    }

    public record WorkspaceTab(
            String id,
            String title,
            String url,
            String favicon,
            boolean loading,
            boolean canGoBack,
            boolean canGoForward,
            boolean audioPlaying,
            boolean audioMuted,
            String groupId) {
    }

    public record WorkspaceGroup(
            String id,
            String title,
            String color,
            boolean collapsed,
            List<String> tabIds) {
    }

    public record WorkspaceSnapshot(
            List<WorkspaceTab> tabs,
            List<WorkspaceGroup> groups,
            String activeTabId) {
    }

    @GET
    @Transactional
    public Response list(@Context HttpHeaders headers) {
        Optional<UserAccount> user = currentUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        ensureDefaultWorkspace(user.get().id);
        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                SELECT id, name, color, theme_id, sort_order, is_default, revision
                FROM user_browser_workspaces
                WHERE user_id = :userId
                ORDER BY is_default DESC, sort_order, created_at
                """)
                .setParameter("userId", user.get().id)
                .getResultList();
        return Response.ok(Map.of(
                "success", true,
                "workspaces", rows.stream().map(this::toResponse).toList()))
                .build();
    }

    @GET
    @Path("/{workspaceId}/tabs")
    @Transactional
    public Response getTabs(
            @Context HttpHeaders headers, @PathParam("workspaceId") String workspaceIdValue) {
        Optional<UserAccount> user = currentUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID workspaceId = parseUuid(workspaceIdValue);
        if (workspaceId == null) return support.error(400, "El identificador del espacio no es válido");

        List<?> owned = entityManager.createNativeQuery("""
                SELECT id FROM user_browser_workspaces
                WHERE id = :workspaceId AND user_id = :userId
                """)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .getResultList();
        if (owned.isEmpty()) return support.error(404, "El espacio no existe");

        List<?> windows = entityManager.createNativeQuery("""
                SELECT id FROM user_workspace_windows
                WHERE workspace_id = :workspaceId AND user_id = :userId
                ORDER BY updated_at DESC, sort_order, created_at
                LIMIT 1
                """)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .getResultList();
        if (windows.isEmpty()) {
            return Response.ok(Map.of(
                    "success", true,
                    "snapshot", new WorkspaceSnapshot(List.of(), List.of(), "")))
                    .build();
        }
        UUID windowId = (UUID) windows.get(0);

        @SuppressWarnings("unchecked")
        List<Object[]> groupRows = entityManager.createNativeQuery("""
                SELECT id, name, color, is_collapsed
                FROM user_tab_groups
                WHERE workspace_id = :workspaceId AND user_id = :userId
                  AND parent_group_id IS NULL AND is_saved = FALSE
                ORDER BY sort_order
                """)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .getResultList();
        List<?> tabRowsResult = entityManager.createNativeQuery("""
                SELECT tab.id, tab.title, tab.url, tab.group_id, tab.is_active
                FROM user_workspace_tabs tab
                LEFT JOIN user_tab_groups group_row
                  ON group_row.id = tab.group_id
                 AND group_row.workspace_id = tab.workspace_id
                 AND group_row.user_id = tab.user_id
                WHERE tab.workspace_id = :workspaceId AND tab.user_id = :userId
                  AND tab.window_id = :windowId
                  AND (tab.group_id IS NULL OR group_row.is_saved = FALSE)
                ORDER BY tab.sort_order
                """)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .setParameter("windowId", windowId)
                .getResultList();
        @SuppressWarnings("unchecked")
        List<Object[]> tabRows = (List<Object[]>) tabRowsResult;

        List<WorkspaceTab> tabs = tabRows.stream()
                .map(row -> new WorkspaceTab(
                        row[0].toString(),
                        row[1] == null ? (String) row[2] : (String) row[1],
                        (String) row[2],
                        "",
                        false,
                        false,
                        false,
                        false,
                        false,
                        row[3] == null ? null : row[3].toString()))
                .toList();
        List<WorkspaceGroup> groups = groupRows.stream()
                .map(row -> {
                    UUID groupId = (UUID) row[0];
                    List<String> groupTabIds = tabs.stream()
                            .filter(tab -> groupId.toString().equals(tab.groupId()))
                            .map(WorkspaceTab::id)
                            .toList();
                    return new WorkspaceGroup(
                            groupId.toString(),
                            (String) row[1],
                            (String) row[2],
                            (Boolean) row[3],
                            groupTabIds);
                })
                .filter(group -> !group.tabIds().isEmpty())
                .toList();
        String activeTabId = tabRows.stream()
                .filter(row -> Boolean.TRUE.equals(row[4]))
                .map(row -> row[0].toString())
                .findFirst()
                .orElse(tabs.isEmpty() ? "" : tabs.get(0).id());
        return Response.ok(Map.of(
                "success", true,
                "snapshot", new WorkspaceSnapshot(tabs, groups, activeTabId)))
                .build();
    }

    @POST
    @Transactional
    public Response create(@Context HttpHeaders headers, WorkspaceRequest request) {
        Optional<UserAccount> user = currentUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        String validationError = validate(request);
        if (validationError != null) return support.error(400, validationError);
        ensureDefaultWorkspace(user.get().id);
        if (nameExists(user.get().id, request.name(), null)) {
            return support.error(409, "Ya existe un espacio con ese nombre");
        }

        Number nextOrder = (Number) entityManager.createNativeQuery("""
                SELECT COALESCE(MAX(sort_order), -1) + 1
                FROM user_browser_workspaces WHERE user_id = :userId
                """)
                .setParameter("userId", user.get().id)
                .getSingleResult();
        List<?> rows = entityManager.createNativeQuery("""
                INSERT INTO user_browser_workspaces
                    (user_id, name, color, theme_id, sort_order)
                VALUES (:userId, :name, :color, :themeId, :sortOrder)
                RETURNING id, name, color, theme_id, sort_order, is_default, revision
                """)
                .setParameter("userId", user.get().id)
                .setParameter("name", request.name().trim())
                .setParameter("color", request.color().toUpperCase())
                .setParameter("themeId", normalizedThemeId(request.themeId()))
                .setParameter("sortOrder", nextOrder.intValue())
                .getResultList();
        return Response.status(Response.Status.CREATED)
                .entity(Map.of("success", true, "workspace", toResponse((Object[]) rows.get(0))))
                .build();
    }

    @PUT
    @Path("/{workspaceId}")
    @Transactional
    public Response update(
            @Context HttpHeaders headers,
            @PathParam("workspaceId") String workspaceIdValue,
            WorkspaceRequest request) {
        Optional<UserAccount> user = currentUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID workspaceId = parseUuid(workspaceIdValue);
        if (workspaceId == null) return support.error(400, "El identificador del espacio no es válido");
        String validationError = validate(request);
        if (validationError != null) return support.error(400, validationError);
        if (nameExists(user.get().id, request.name(), workspaceId)) {
            return support.error(409, "Ya existe un espacio con ese nombre");
        }

        List<?> rows = entityManager.createNativeQuery("""
                UPDATE user_browser_workspaces
                SET name = :name, color = :color, theme_id = :themeId,
                    revision = revision + 1, updated_at = CURRENT_TIMESTAMP
                WHERE id = :workspaceId AND user_id = :userId
                RETURNING id, name, color, theme_id, sort_order, is_default, revision
                """)
                .setParameter("name", request.name().trim())
                .setParameter("color", request.color().toUpperCase())
                .setParameter("themeId", normalizedThemeId(request.themeId()))
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .getResultList();
        if (rows.isEmpty()) return support.error(404, "El espacio no existe");
        return Response.ok(Map.of("success", true, "workspace", toResponse((Object[]) rows.get(0))))
                .build();
    }

    @DELETE
    @Path("/{workspaceId}")
    @Transactional
    public Response delete(
            @Context HttpHeaders headers, @PathParam("workspaceId") String workspaceIdValue) {
        Optional<UserAccount> user = currentUser(headers);
        if (user.isEmpty()) return support.error(401, "Se requiere una sesión válida");
        UUID workspaceId = parseUuid(workspaceIdValue);
        if (workspaceId == null) return support.error(400, "El identificador del espacio no es válido");

        List<?> existing = entityManager.createNativeQuery("""
                SELECT is_default FROM user_browser_workspaces
                WHERE id = :workspaceId AND user_id = :userId
                """)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .getResultList();
        if (existing.isEmpty()) return support.error(404, "El espacio no existe");
        if (Boolean.TRUE.equals(existing.get(0))) {
            return support.error(400, "No se puede eliminar el espacio predeterminado");
        }
        entityManager.createNativeQuery("""
                UPDATE browser_sessions SET workspace_id = NULL
                WHERE workspace_id = :workspaceId AND user_id = :userId
                """)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .executeUpdate();
        int deleted = entityManager.createNativeQuery("""
                DELETE FROM user_browser_workspaces
                WHERE id = :workspaceId AND user_id = :userId
                """)
                .setParameter("workspaceId", workspaceId)
                .setParameter("userId", user.get().id)
                .executeUpdate();
        if (deleted == 0) return support.error(404, "El espacio no existe");
        return Response.ok(Map.of("success", true)).build();
    }

    String validate(WorkspaceRequest request) {
        if (request == null || request.name() == null || request.name().isBlank()
                || request.name().trim().length() > 100) {
            return "El nombre del espacio debe tener entre 1 y 100 caracteres";
        }
        if (request.color() == null || !COLOR_PATTERN.matcher(request.color()).matches()) {
            return "El color del espacio no es válido";
        }
        if (request.themeId() != null
                && (request.themeId().isBlank() || request.themeId().trim().length() > 64)) {
            return "El tema del espacio no es válido";
        }
        return null;
    }

    private Optional<UserAccount> currentUser(HttpHeaders headers) {
        return auth.currentUser(support.bearerToken(headers));
    }

    private void ensureDefaultWorkspace(long userId) {
        entityManager.createNativeQuery("""
                INSERT INTO user_browser_workspaces (user_id, name, is_default)
                VALUES (:userId, 'Principal', TRUE)
                ON CONFLICT DO NOTHING
                """)
                .setParameter("userId", userId)
                .executeUpdate();
    }

    private WorkspaceResponse toResponse(Object[] row) {
        return new WorkspaceResponse(
                row[0].toString(),
                (String) row[1],
                (String) row[2],
                (String) row[3],
                ((Number) row[4]).intValue(),
                (Boolean) row[5],
                ((Number) row[6]).longValue());
    }

    private boolean nameExists(long userId, String name, UUID exceptWorkspaceId) {
        var query = exceptWorkspaceId == null
                ? entityManager.createNativeQuery("""
                        SELECT COUNT(*) FROM user_browser_workspaces
                        WHERE user_id = :userId AND lower(name) = lower(:name)
                        """)
                : entityManager.createNativeQuery("""
                        SELECT COUNT(*) FROM user_browser_workspaces
                        WHERE user_id = :userId AND lower(name) = lower(:name)
                          AND id <> :exceptId
                        """);
        query.setParameter("userId", userId).setParameter("name", name.trim());
        if (exceptWorkspaceId != null) query.setParameter("exceptId", exceptWorkspaceId);
        Number count = (Number) query.getSingleResult();
        return count.longValue() > 0;
    }

    private String normalizedThemeId(String themeId) {
        return themeId == null || themeId.isBlank() ? "default" : themeId.trim();
    }

    private UUID parseUuid(String value) {
        try {
            return value == null ? null : UUID.fromString(value);
        } catch (IllegalArgumentException exception) {
            return null;
        }
    }
}
