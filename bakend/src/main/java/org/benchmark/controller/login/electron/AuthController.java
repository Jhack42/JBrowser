package org.benchmark.controller.login.electron;

import jakarta.inject.Inject;
import io.smallrye.common.annotation.Blocking;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import org.benchmark.auth.AuthService;
import org.benchmark.auth.UserAccount;
import org.benchmark.controller.login.AuthControllerSupport;
import org.benchmark.controller.login.AuthRequests.LoginRequest;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

@Path("/api/electron/auth")
public class AuthController {
    @Inject
    AuthService auth;

    @Inject
    AuthControllerSupport support;

    @POST
    @Path("/login")
    public Response login(LoginRequest request) {
        try {
            AuthService.LoginResult result = auth.login(request == null ? null : request.email(),
                    request == null ? null : request.password(), true);
            return Response.ok(Map.of(
                    "success", true,
                    "message", "Login exitoso",
                    "user", auth.userDto(result.user(), false),
                    "token", result.token()
            )).build();
        } catch (AuthService.AuthException e) {
            return support.loginError(e, false);
        }
    }

    @GET
    @Path("/check")
    public Response check(@Context HttpHeaders headers) {
        Optional<UserAccount> user = auth.currentUser(support.bearerToken(headers));
        if (user.isEmpty()) {
            return Response.ok(Map.of("authenticated", false)).build();
        }
        return Response.ok(Map.of("authenticated", true, "user", auth.userDto(user.get(), false))).build();
    }

    @POST
    @Path("/logout")
    public Response logout(@Context HttpHeaders headers) {
        String token = support.bearerToken(headers);
        if (token == null) {
            return support.error(400, "Token requerido");
        }
        auth.revoke(token);
        return Response.ok(Map.of("success", true, "message", "Sesión cerrada exitosamente")).build();
    }

    @POST
    @Path("/resend-verification")
    @Blocking
    public Response resendVerification(Map<String, String> request) {
        String email = request == null ? null : request.get("email");
        try {
            String code = auth.createEmailVerificationCode(email);
            UserAccount user = auth.userByEmail(email);
            boolean sent = support.sendVerificationCode(user.email, user.username, code);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("success", true);
            body.put("emailSent", sent);
            body.put("message", sent
                    ? "Código de verificación enviado"
                    : "No se pudo enviar el código de verificación");
            return Response.ok(body).build();
        } catch (AuthService.AuthException e) {
            return support.error(e.status(), e.getMessage());
        }
    }
}
