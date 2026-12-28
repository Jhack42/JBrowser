package org.benchmark.controller.negocio;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class PestanasControllerTest {
    private final PestañasController controller = new PestañasController();

    @Test
    void acceptsAValidGroupAndTabSnapshot() {
        String groupId = UUID.randomUUID().toString();
        PestañasController.GroupSyncRequest request = new PestañasController.GroupSyncRequest(
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                List.of(new PestañasController.GroupRequest(
                        groupId, "Trabajo", "blue", 0, false, true)),
                List.of(new PestañasController.TabRequest(
                        UUID.randomUUID().toString(),
                        groupId,
                        "https://example.com",
                        "Ejemplo",
                        0,
                        false,
                        true)));

        assertNull(controller.validate(request));
    }

    @Test
    void rejectsTabsThatReferToUnknownGroups() {
        PestañasController.GroupSyncRequest request = new PestañasController.GroupSyncRequest(
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                List.of(),
                List.of(new PestañasController.TabRequest(
                        UUID.randomUUID().toString(),
                        UUID.randomUUID().toString(),
                        "https://example.com",
                        "Ejemplo",
                        0,
                        true,
                        false)));

        assertNotNull(controller.validate(request));
    }
}
