package org.benchmark.controller.login.appkotlin;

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

@Path("/api/mobile/auth")
public class MobileAuthController {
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

    @GET
    @Path("/check")
    public Response check(@Context HttpHeaders headers) {
        return support.check(headers, false);
    }

    @POST
    @Path("/resend-verification")
    @Blocking
    public Response resendVerification(Map<String, String> request) {
        String email = request == null ? null : request.get("email");
        try {
            String code = auth.createEmailVerificationCode(email);
            UserAccount user = auth.userByEmail(email);
            boolean emailSent = support.sendVerificationCode(user.email, user.username, code);
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("success", emailSent);
            body.put("emailSent", emailSent);
            body.put("message", emailSent
                    ? "Código de verificación enviado"
                    : "No se pudo enviar el código de verificación");
            if (!emailSent && support.exposeDevelopmentTokens()) {
                body.put("devCode", code);
            }
            return Response.status(emailSent || support.exposeDevelopmentTokens() ? 200 : 500)
                    .entity(body).build();
        } catch (AuthService.AuthException e) {
            return support.error(e.status(), e.getMessage());
        }
    }
}
