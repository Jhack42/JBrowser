package org.benchmark.controller.negocio;

import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import jakarta.transaction.Transactional;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import org.benchmark.auth.AuthService;
import org.benchmark.auth.UserAccount;
import org.benchmark.controller.login.AuthControllerSupport;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Path("/api/app/suggestions")
public class SugerenciasRapidas {
    private static final int DEFAULT_LIMIT = 8;
    private static final int MAX_LIMIT = 20;
    private static final int MAX_QUERY_LENGTH = 120;

    @Inject
    EntityManager entityManager;

    @Inject
    AuthService auth;

    @Inject
    AuthControllerSupport support;

    @GET
    @Transactional
    public Response buscar(
            @Context HttpHeaders headers,
            @QueryParam("q") String query,
            @QueryParam("limit") Integer requestedLimit) {
        Optional<UserAccount> user = auth.currentUser(support.bearerToken(headers));
        if (user.isEmpty()) {
            return support.error(401, "Se requiere una sesión válida");
        }

        String normalizedQuery = query == null ? "" : query.trim();
        if (normalizedQuery.length() > MAX_QUERY_LENGTH) {
            return support.error(400, "La búsqueda es demasiado larga");
        }
        if (normalizedQuery.isBlank()) {
            return Response.ok(Map.of("suggestions", List.of())).build();
        }

        int limit = requestedLimit == null
                ? DEFAULT_LIMIT
                : Math.max(1, Math.min(requestedLimit, MAX_LIMIT));
        String normalizedSearch = normalizedQuery.toLowerCase(Locale.ROOT);
        String pattern = "%" + escapeLike(normalizedSearch) + "%";
        String prefixPattern = escapeLike(normalizedSearch) + "%";

        @SuppressWarnings("unchecked")
        List<Object[]> rows = entityManager.createNativeQuery("""
                WITH matches AS (
                    SELECT n.url,
                           n.title,
                           n.occurred_at,
                           CASE
                               WHEN LOWER(COALESCE(NULLIF(BTRIM(n.title), ''), n.url)) LIKE :prefix ESCAPE '\\'
                                   THEN 0
                               WHEN LOWER(n.url) LIKE :prefix ESCAPE '\\'
                                   THEN 1
                               ELSE 2
                           END AS relevance
                    FROM browser_navigation_entries n
                    JOIN browser_sessions s ON s.id = n.browser_session_id
                    JOIN user_devices d ON d.id = s.device_id
                    WHERE s.user_id = :userId
                      AND d.revoked_at IS NULL
                      AND d.history_sync_enabled = TRUE
                      AND (
                          LOWER(COALESCE(n.title, '')) LIKE :pattern ESCAPE '\\'
                          OR LOWER(n.url) LIKE :pattern ESCAPE '\\'
                      )
                ),
                latest AS (
                    SELECT DISTINCT ON (url)
                           url, title, occurred_at, relevance
                    FROM matches
                    ORDER BY url, occurred_at DESC
                )
                SELECT url, COALESCE(NULLIF(BTRIM(title), ''), url), occurred_at
                FROM latest
                ORDER BY relevance, occurred_at DESC
                LIMIT :limit
                """)
                .setParameter("userId", user.get().id)
                .setParameter("pattern", pattern)
                .setParameter("prefix", prefixPattern)
                .setParameter("limit", limit)
                .getResultList();

        List<Map<String, Object>> suggestions = rows.stream()
                .map(row -> Map.<String, Object>of(
                        "url", row[0].toString(),
                        "title", row[1].toString(),
                        "visitedAt", row[2].toString()))
                .toList();
        return Response.ok(Map.of("suggestions", suggestions)).build();
    }

    private String escapeLike(String value) {
        return value
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }
}