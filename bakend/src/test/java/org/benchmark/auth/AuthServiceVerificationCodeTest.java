package org.benchmark.auth;

import io.quarkus.test.TestTransaction;
import io.quarkus.test.junit.QuarkusTestProfile;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.junit.TestProfile;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@QuarkusTest
@TestProfile(AuthServiceVerificationCodeTest.SchemaTestProfile.class)
class AuthServiceVerificationCodeTest {
    @Inject
    AuthService auth;

    @Inject
    EntityManager entityManager;

    public static class SchemaTestProfile implements QuarkusTestProfile {
        @Override
        public Map<String, String> getConfigOverrides() {
            return Map.of("quarkus.hibernate-orm.schema-management.strategy", "drop-and-create");
        }
    }

    @Test
    @TestTransaction
    void issuesHashedSixDigitCodeAndVerifiesItOnce() {
        String email = UUID.randomUUID() + "@example.com";
        UserAccount user = new UserAccount();
        user.username = "user_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        user.email = email;
        user.emailVerified = false;
        user.enabled = true;
        user.blocked = false;
        user.failedAttempts = 0;
        user.createdAt = LocalDateTime.now();
        user.createdBy = "TEST";
        entityManager.persist(user);
        entityManager.flush();

        String code = auth.createEmailVerificationCode(email);

        assertTrue(code.matches("\\d{6}"));
        assertNotEquals(code, entityManager.find(UserAccount.class, user.id).verificationToken);
        String wrongCode = code.equals("000000") ? "000001" : "000000";
        assertFalse(auth.verifyEmailCode(email, wrongCode));
        assertTrue(auth.verifyEmailCode(email, code));
        assertFalse(auth.verifyEmailCode(email, code));
    }
}
