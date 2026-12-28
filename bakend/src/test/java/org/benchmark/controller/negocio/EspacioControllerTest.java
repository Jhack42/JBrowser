package org.benchmark.controller.negocio;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNotNull;

class EspacioControllerTest {
    private final EspacioController controller = new EspacioController();

    @Test
    void acceptsAValidWorkspace() {
        assertNull(controller.validate(
                new EspacioController.WorkspaceRequest("Estudio", "#60A5FA", "default")));
    }

    @Test
    void rejectsBlankOrOversizedWorkspaceNames() {
        assertNotNull(controller.validate(
                new EspacioController.WorkspaceRequest("  ", "#60A5FA", "default")));
        assertNotNull(controller.validate(
                new EspacioController.WorkspaceRequest("x".repeat(101), "#60A5FA", "default")));
    }

    @Test
    void rejectsInvalidWorkspaceColorsAndThemes() {
        assertNotNull(controller.validate(
                new EspacioController.WorkspaceRequest("Estudio", "blue", "default")));
        assertNotNull(controller.validate(
                new EspacioController.WorkspaceRequest("Estudio", "#60A5FA", "x".repeat(65))));
    }
}
