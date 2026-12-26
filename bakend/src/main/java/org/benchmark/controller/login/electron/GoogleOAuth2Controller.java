package org.benchmark.controller.login.electron;

import io.smallrye.common.annotation.Blocking;
import jakarta.inject.Inject;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.jboss.logging.Logger;
import org.benchmark.auth.AuthService;
import org.benchmark.auth.AuthTokenService;
import org.benchmark.auth.GoogleIdentityClient;
import org.benchmark.auth.UserAccount;
import org.benchmark.controller.login.AuthControllerSupport;

import java.net.URI;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Path("/api/electron/auth/google")
public class GoogleOAuth2Controller {
    private static final Logger LOG = Logger.getLogger(GoogleOAuth2Controller.class);

    @Inject
    AuthService auth;

    @Inject
    AuthTokenService tokenService;

    @Inject
    GoogleIdentityClient googleClient;

    @Inject
    AuthControllerSupport support;

    @ConfigProperty(name = "auth.google.client-id")
    String googleClientId;

    @ConfigProperty(name = "auth.google.electron-redirect-uri")
    String googleRedirectUri;

    @ConfigProperty(name = "auth.electron.callback-uri", defaultValue = "jbrowser://auth/callback")
    String electronCallbackUri;

    @POST
    @Path("/prepare")
    public Response prepareOAuth2Login(Map<String, Object> deviceData) {
        return Response.ok(Map.of("success", true, "message", "Información de JBrowser recibida")).build();
    }

    @GET
    @Path("/redirect")
    public Response getGoogleAuthUrl(@QueryParam("code_challenge") String codeChallenge) {
        if (!isValidAppCallbackUri()) {
            return support.error(503, "El retorno de autenticación de JBrowser no está configurado");
        }
        if (codeChallenge == null || !codeChallenge.matches("[A-Za-z0-9_-]{43}")) {
            return support.error(400, "Se requiere un code challenge PKCE válido");
        }
        if (googleClientId == null || googleClientId.isBlank() || "not-configured".equals(googleClientId)) {
            return support.error(503, "Google OAuth no está configurado");
        }

        Map<String, Object> stateClaims = new LinkedHashMap<>();
        stateClaims.put("iss", tokenService.issuer());
        stateClaims.put("typ", "oauth-state");
        stateClaims.put("exp", Instant.now().plusSeconds(600).getEpochSecond());
        stateClaims.put("app", "jbrowser");
        stateClaims.put("code_challenge", codeChallenge);
        stateClaims.put("nonce", UUID.randomUUID().toString());
        String state = tokenService.sign(stateClaims);
        String authUrl = "https://accounts.google.com/o/oauth2/v2/auth"
                + "?client_id=" + support.encode(googleClientId)
                + "&redirect_uri=" + support.encode(googleRedirectUri)
                + "&response_type=code&scope=" + support.encode("openid email profile")
                + "&state=" + support.encode(state)
                + "&access_type=offline&prompt=consent";
        return Response.ok(Map.of("success", true, "redirect_url", authUrl,
                        "message", "Redirigiendo a Google OAuth2"))
                .header("Cache-Control", "no-store")
                .build();
    }

    @GET
    @Path("/callback")
    @Produces(MediaType.TEXT_HTML)
    @Blocking
    public Response handleGoogleCallback(@QueryParam("code") String code,
                                         @QueryParam("state") String state,
                                         @QueryParam("error") String providerError) {
        if (!isValidAppCallbackUri()) {
            return support.error(503, "El retorno de autenticación de JBrowser no está configurado");
        }

        Optional<Map<String, Object>> claims = tokenService.verify(state);
        if (state == null || claims.isEmpty()
                || !"oauth-state".equals(claims.get().get("typ"))
                || !"jbrowser".equals(claims.get().get("app"))
                || !(claims.get().get("code_challenge") instanceof String codeChallenge)
                || !codeChallenge.matches("[A-Za-z0-9_-]{43}")) {
            return Response.status(400).entity("Invalid OAuth state").type(MediaType.TEXT_PLAIN)
                    .header("Cache-Control", "no-store").build();
        }
        if (providerError != null) {
            return redirectWithError("No se pudo completar el inicio de sesión con Google");
        }
        if (code == null || code.isBlank()) {
            return Response.status(400).entity("Authorization code is required").type(MediaType.TEXT_PLAIN)
                    .header("Cache-Control", "no-store").build();
        }
        try {
            Map<String, Object> googleClaims = googleClient.exchangeCode(code, googleRedirectUri);
            UserAccount user = auth.googleUser(googleClaims);
            String oneTimeCode = auth.createElectronOAuthCode(user, codeChallenge);
            return Response.seeOther(appCallback("code", oneTimeCode))
                    .header("Cache-Control", "no-store")
                    .header("Referrer-Policy", "no-referrer")
                    .build();
        } catch (AuthService.AuthException e) {
            return redirectWithError(e.getMessage());
        } catch (Exception e) {
            LOG.error("Google JBrowser authentication failed", e);
            return redirectWithError("Error al autenticar con Google");
        }
    }

    @POST
    @Path("/exchange")
    public Response exchangeOAuthCode(Map<String, String> request) {
        String code = request == null ? null : request.get("code");
        String codeVerifier = request == null ? null : request.get("code_verifier");
        Optional<AuthService.LoginResult> result = auth.exchangeElectronOAuthCode(code, codeVerifier);
        if (result.isEmpty()) {
            return support.error(400, "Código de autenticación inválido, expirado o ya utilizado");
        }
        AuthService.LoginResult login = result.get();
        return Response.ok(Map.of(
                "success", true,
                "message", "Login con Google exitoso",
                "user", auth.userDto(login.user(), false),
                "token", login.token()
        )).header("Cache-Control", "no-store").build();
    }

    private Response redirectWithError(String message) {
        return Response.seeOther(appCallback("error", message))
                .header("Cache-Control", "no-store")
                .header("Referrer-Policy", "no-referrer")
                .build();
    }

    private URI appCallback(String parameter, String value) {
        return URI.create(electronCallbackUri + "?" + parameter + "=" + support.encode(value));
    }

    private boolean isValidAppCallbackUri() {
        try {
            URI uri = URI.create(electronCallbackUri);
            return "jbrowser".equalsIgnoreCase(uri.getScheme())
                    && "auth".equalsIgnoreCase(uri.getHost())
                    && "/callback".equals(uri.getPath())
                    && uri.getUserInfo() == null && uri.getPort() == -1
                    && uri.getQuery() == null && uri.getFragment() == null;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
