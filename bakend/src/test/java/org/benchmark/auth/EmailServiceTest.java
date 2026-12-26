package org.benchmark.auth;

import io.quarkus.mailer.Mail;
import io.quarkus.mailer.MockMailbox;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@QuarkusTest
class EmailServiceTest {
    @Inject
    EmailService emailService;

    @Inject
    MockMailbox mailbox;

    @BeforeEach
    void clearMailbox() {
        mailbox.clear();
    }

    @Test
    void sendsVerificationEmailUsingFrontendRedirect() {
        emailService.sendVerification("user@example.com", "<User>", "verification-token");

        Mail mail = mailbox.getMailsSentTo("user@example.com").getFirst();
        assertEquals("Verifica tu correo electrónico - JBrowser", mail.getSubject());
        assertTrue(mail.getHtml().contains("https://jbrowser.jakdev.com/email-redirect?type=verify-email&amp;token=verification-token"));
        assertTrue(mail.getHtml().contains("&lt;User&gt;"));
    }

    @Test
    void sendsElectronVerificationCodeWithoutLink() {
        emailService.sendVerificationCode("user@example.com", "User", "004271");

        Mail mail = mailbox.getMailsSentTo("user@example.com").getFirst();
        assertEquals("Tu código de verificación - JBrowser", mail.getSubject());
        assertTrue(mail.getHtml().contains(">004271</p>"));
        assertTrue(mail.getHtml().contains("vence en 10 minutos"));
        assertTrue(!mail.getHtml().contains("email-redirect"));
    }

    @Test
    void sendsPasswordResetEmailToExistingFrontendRoute() {
        emailService.sendPasswordReset("user@example.com", "User", "reset-token", "https://youtube.jakdev.com");

        Mail mail = mailbox.getMailsSentTo("user@example.com").getFirst();
        assertEquals("Recuperación de contraseña - JBrowser", mail.getSubject());
        assertTrue(mail.getHtml().contains(
                "https://youtube.jakdev.com/email-redirect?type=reset-password&amp;token=reset-token"));
    }
}
