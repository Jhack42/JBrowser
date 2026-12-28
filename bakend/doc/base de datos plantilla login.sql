-- Esquema inicial de autenticacion para JBrowser (PostgreSQL).
-- Crear primero una base de datos vacia y ejecutar este archivo una sola vez.
-- Incluye cuentas, sesiones multidispositivo e historial sincronizable.

BEGIN;

CREATE TABLE IF NOT EXISTS applications (
    id_applications SERIAL PRIMARY KEY,
    slug VARCHAR(100) NOT NULL UNIQUE,
    nombre VARCHAR(150) NOT NULL,
    config_json JSONB NOT NULL DEFAULT '{}'::JSONB,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "user" (
    id BIGSERIAL PRIMARY KEY,
    nombre_usuario VARCHAR(100) NOT NULL UNIQUE,
    correo VARCHAR(255) NOT NULL UNIQUE,
    contrasena VARCHAR(255),
    nombre VARCHAR(100),
    apellido VARCHAR(100),
    url_avatar VARCHAR(500),
    fecha_nacimiento DATE,
    correo_verificado BOOLEAN NOT NULL DEFAULT FALSE,
    habilitado BOOLEAN NOT NULL DEFAULT TRUE,
    bloqueado BOOLEAN NOT NULL DEFAULT FALSE,
    intentos_fallidos INTEGER NOT NULL DEFAULT 0,
    fecha_bloqueo TIMESTAMP,
    token_verificacion VARCHAR(255),
    token_verificacion_expira TIMESTAMP,
    intentos_verificacion INTEGER NOT NULL DEFAULT 0,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ultimo_acceso TIMESTAMP,
    creado_por VARCHAR(100),
    actualizado_por VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_user_token_verificacion
    ON "user"(token_verificacion);

CREATE TABLE IF NOT EXISTS proveedores (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE,
    nombre_mostrar VARCHAR(100) NOT NULL,
    habilitado BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_proveedores (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    proveedor_id INTEGER NOT NULL REFERENCES proveedores(id) ON DELETE RESTRICT,
    id_proveedor_externo VARCHAR(255),
    fecha_vinculacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ultimo_uso TIMESTAMP,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_user_proveedor UNIQUE (user_id, proveedor_id),
    CONSTRAINT uq_proveedor_usuario_externo UNIQUE (proveedor_id, id_proveedor_externo)
);

CREATE INDEX IF NOT EXISTS idx_user_proveedores_externo
    ON user_proveedores(proveedor_id, id_proveedor_externo);

CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE,
    nombre_mostrar TEXT NOT NULL,
    descripcion TEXT,
    redirect_after_login TEXT NOT NULL DEFAULT '/',
    redirect_on_access_denied TEXT NOT NULL DEFAULT '/unauthorized',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    priority INTEGER NOT NULL DEFAULT 0,
    applications_id INTEGER REFERENCES applications(id_applications) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_roles_application_priority
    ON roles(applications_id, priority DESC);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    fecha_asignacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, role_id)
);

-- Una instalacion persistente del navegador. Un usuario puede tener varios dispositivos.
-- El identificador de instalacion debe ser aleatorio y no contener datos del hardware.
CREATE TABLE IF NOT EXISTS user_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    installation_id UUID NOT NULL,
    device_name VARCHAR(120) NOT NULL,
    platform VARCHAR(20) NOT NULL,
    os_version VARCHAR(80),
    app_version VARCHAR(40),
    locale VARCHAR(35),
    timezone_id VARCHAR(64) NOT NULL DEFAULT 'UTC',
    history_sync_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    interaction_tracking_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_devices_installation UNIQUE (user_id, installation_id),
    CONSTRAINT uq_user_devices_id_user UNIQUE (id, user_id),
    CONSTRAINT ck_user_devices_timezone CHECK (length(timezone_id) BETWEEN 1 AND 64)
);

-- Reejecutar este bloque actualiza la restriccion de plataforma en bases existentes.
ALTER TABLE user_devices DROP CONSTRAINT IF EXISTS user_devices_platform_check;
ALTER TABLE user_devices DROP CONSTRAINT IF EXISTS ck_user_devices_platform;
ALTER TABLE user_devices
    ADD CONSTRAINT ck_user_devices_platform
    CHECK (platform IN ('windows', 'macos', 'linux', 'android'));

CREATE INDEX IF NOT EXISTS idx_user_devices_user_last_seen
    ON user_devices(user_id, last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_devices_active
    ON user_devices(user_id) WHERE revoked_at IS NULL;

-- Un espacio es un perfil sincronizable: conserva tema, ventanas, pestanas y grupos
-- para que el mismo escritorio pueda restaurarse en cualquiera de los dispositivos.
CREATE TABLE IF NOT EXISTS user_browser_workspaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    color CHAR(7) NOT NULL DEFAULT '#808080',
    theme_id VARCHAR(64) NOT NULL DEFAULT 'default',
    theme_settings JSONB NOT NULL DEFAULT '{}'::JSONB,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    revision BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_user_browser_workspaces_id_user UNIQUE (id, user_id),
    CONSTRAINT ck_user_browser_workspaces_name CHECK (length(trim(name)) BETWEEN 1 AND 100),
    CONSTRAINT ck_user_browser_workspaces_color CHECK (color ~ '^#[0-9A-Fa-f]{6}$'),
    CONSTRAINT ck_user_browser_workspaces_theme_settings CHECK (jsonb_typeof(theme_settings) = 'object'),
    CONSTRAINT ck_user_browser_workspaces_sort_order CHECK (sort_order >= 0),
    CONSTRAINT ck_user_browser_workspaces_revision CHECK (revision > 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_browser_workspaces_name
    ON user_browser_workspaces(user_id, lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_browser_workspaces_default
    ON user_browser_workspaces(user_id) WHERE is_default;
CREATE INDEX IF NOT EXISTS idx_user_browser_workspaces_order
    ON user_browser_workspaces(user_id, sort_order);

-- Sesiones JWT revocables usadas por Electron y Google OAuth.
CREATE TABLE IF NOT EXISTS auth_sessions (
    jti VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    device_id UUID,
    expires_at TIMESTAMP NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    CONSTRAINT fk_auth_sessions_device_user
        FOREIGN KEY (device_id, user_id)
        REFERENCES user_devices(id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id
    ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at
    ON auth_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_device_active
    ON auth_sessions(device_id, expires_at DESC) WHERE revoked = FALSE;

-- Cada ejecucion del navegador en un dispositivo es independiente.
CREATE TABLE IF NOT EXISTS browser_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL,
    device_id UUID NOT NULL,
    workspace_id UUID,
    auth_session_jti VARCHAR(36) REFERENCES auth_sessions(jti) ON DELETE SET NULL,
    app_version VARCHAR(40),
    timezone_id VARCHAR(64) NOT NULL DEFAULT 'UTC',
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMPTZ,
    last_event_sequence BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT fk_browser_sessions_device_user
        FOREIGN KEY (device_id, user_id)
        REFERENCES user_devices(id, user_id) ON DELETE CASCADE,
    CONSTRAINT fk_browser_sessions_workspace_user
        FOREIGN KEY (workspace_id, user_id)
        REFERENCES user_browser_workspaces(id, user_id) ON DELETE RESTRICT,
    CONSTRAINT uq_browser_sessions_id_device UNIQUE (id, device_id),
    CONSTRAINT uq_browser_sessions_id_user UNIQUE (id, user_id),
    CONSTRAINT uq_browser_sessions_id_user_workspace UNIQUE (id, user_id, workspace_id),
    CONSTRAINT ck_browser_sessions_sequence CHECK (last_event_sequence >= 0)
);

CREATE INDEX IF NOT EXISTS idx_browser_sessions_user_recent
    ON browser_sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_browser_sessions_device_recent
    ON browser_sessions(device_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_browser_sessions_active
    ON browser_sessions(device_id, last_activity_at DESC) WHERE ended_at IS NULL;

-- Grupos y subgrupos pertenecen a un espacio y se sincronizan con el perfil.
-- parent_group_id permite una jerarquia arbitraria dentro del mismo espacio.
CREATE TABLE IF NOT EXISTS user_tab_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    workspace_id UUID NOT NULL,
    parent_group_id UUID,
    name VARCHAR(100) NOT NULL,
    color VARCHAR(16) NOT NULL DEFAULT 'gray'
        CHECK (color IN ('gray', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_collapsed BOOLEAN NOT NULL DEFAULT FALSE,
    is_saved BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_tab_groups_workspace_user
        FOREIGN KEY (workspace_id, user_id)
        REFERENCES user_browser_workspaces(id, user_id) ON DELETE CASCADE,
    CONSTRAINT uq_user_tab_groups_id_workspace_user UNIQUE (id, workspace_id, user_id),
    CONSTRAINT fk_user_tab_groups_parent_same_workspace
        FOREIGN KEY (parent_group_id, workspace_id, user_id)
        REFERENCES user_tab_groups(id, workspace_id, user_id) ON DELETE CASCADE,
    CONSTRAINT ck_user_tab_groups_name CHECK (length(trim(name)) BETWEEN 1 AND 100),
    CONSTRAINT ck_user_tab_groups_sort_order CHECK (sort_order >= 0),
    CONSTRAINT ck_user_tab_groups_not_own_parent CHECK (parent_group_id IS NULL OR parent_group_id <> id)
);

ALTER TABLE user_tab_groups
    ADD COLUMN IF NOT EXISTS is_saved BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_tab_groups_root_name
    ON user_tab_groups(workspace_id, lower(name)) WHERE parent_group_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_tab_groups_sibling_name
    ON user_tab_groups(workspace_id, parent_group_id, lower(name)) WHERE parent_group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_tab_groups_tree
    ON user_tab_groups(workspace_id, parent_group_id, sort_order);

-- Ventanas y pestanas guardadas forman el escritorio que se restaura al abrir un espacio.
CREATE TABLE IF NOT EXISTS user_workspace_windows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL,
    user_id BIGINT NOT NULL,
    name VARCHAR(100),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_workspace_windows_workspace_user
        FOREIGN KEY (workspace_id, user_id)
        REFERENCES user_browser_workspaces(id, user_id) ON DELETE CASCADE,
    CONSTRAINT uq_user_workspace_windows_id_workspace_user UNIQUE (id, workspace_id, user_id),
    CONSTRAINT ck_user_workspace_windows_sort_order CHECK (sort_order >= 0)
);

CREATE INDEX IF NOT EXISTS idx_user_workspace_windows_order
    ON user_workspace_windows(workspace_id, sort_order);

CREATE TABLE IF NOT EXISTS user_workspace_tabs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id UUID NOT NULL,
    user_id BIGINT NOT NULL,
    window_id UUID NOT NULL,
    group_id UUID,
    url TEXT NOT NULL,
    title TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_workspace_tabs_window
        FOREIGN KEY (window_id, workspace_id, user_id)
        REFERENCES user_workspace_windows(id, workspace_id, user_id) ON DELETE CASCADE,
    CONSTRAINT fk_user_workspace_tabs_group
        FOREIGN KEY (group_id, workspace_id, user_id)
        REFERENCES user_tab_groups(id, workspace_id, user_id)
        ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED,
    CONSTRAINT uq_user_workspace_tabs_id_workspace UNIQUE (id, workspace_id),
    CONSTRAINT ck_user_workspace_tabs_sort_order CHECK (sort_order >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_workspace_tabs_active_per_window
    ON user_workspace_tabs(window_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_user_workspace_tabs_window_order
    ON user_workspace_tabs(window_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_user_workspace_tabs_group_order
    ON user_workspace_tabs(group_id, sort_order) WHERE group_id IS NOT NULL;

COMMENT ON TABLE user_browser_workspaces IS
    'Perfiles sincronizados entre dispositivos; la revision facilita detectar ediciones concurrentes.';
COMMENT ON COLUMN user_browser_workspaces.theme_settings IS
    'Opciones visuales del espacio en JSON, por ejemplo colores o tema personalizado.';
COMMENT ON COLUMN user_browser_workspaces.color IS
    'Color de identificacion del espacio en formato hexadecimal RGB, por ejemplo #F472B6.';
COMMENT ON TABLE user_workspace_windows IS
    'Ventanas guardadas como parte del escritorio restaurable de un espacio.';
COMMENT ON TABLE user_workspace_tabs IS
    'Pestanas persistidas con URL, orden, grupo y estado fijado/activo para restaurarlas en otro dispositivo.';
COMMENT ON COLUMN user_browser_workspaces.revision IS
    'Contador que el servicio debe incrementar al guardar cambios y comparar para resolver ediciones concurrentes.';

-- Una ejecucion puede tener varias ventanas; una ventana puede tener muchas pestanas.
CREATE TABLE IF NOT EXISTS browser_windows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    browser_session_id UUID NOT NULL REFERENCES browser_sessions(id) ON DELETE CASCADE,
    client_window_id UUID NOT NULL,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_focused_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    CONSTRAINT uq_browser_windows_client_id UNIQUE (browser_session_id, client_window_id),
    CONSTRAINT uq_browser_windows_id_session UNIQUE (id, browser_session_id)
);

CREATE INDEX IF NOT EXISTS idx_browser_windows_session_opened
    ON browser_windows(browser_session_id, opened_at);

CREATE TABLE IF NOT EXISTS browser_tabs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    browser_session_id UUID NOT NULL REFERENCES browser_sessions(id) ON DELETE CASCADE,
    window_id UUID NOT NULL,
    client_tab_id UUID NOT NULL,
    opener_tab_id UUID REFERENCES browser_tabs(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_activated_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
    current_url TEXT,
    current_title TEXT,
    CONSTRAINT fk_browser_tabs_window_session
        FOREIGN KEY (window_id, browser_session_id)
        REFERENCES browser_windows(id, browser_session_id) ON DELETE CASCADE,
    CONSTRAINT uq_browser_tabs_client_id UNIQUE (window_id, client_tab_id),
    CONSTRAINT uq_browser_tabs_id_session UNIQUE (id, browser_session_id),
    CONSTRAINT ck_browser_tabs_sort_order CHECK (sort_order >= 0)
);

-- Identidad estable de la pestaña dentro de una ventana/sesion:
-- client_tab_id identifica la pestaña y browser_tabs agrupa todas sus navegaciones.
COMMENT ON COLUMN browser_tabs.client_tab_id IS
    'Identificador estable de la pestana enviado por Electron; varias navegaciones usan el mismo ID.';
COMMENT ON COLUMN browser_tabs.sort_order IS
    'Posicion horizontal de la pestana en la barra al registrar la actividad.';
COMMENT ON COLUMN browser_tabs.current_title IS
    'Titulo actualizado de la pestana para encabezar su columna en la linea temporal.';

CREATE INDEX IF NOT EXISTS idx_browser_tabs_window_order
    ON browser_tabs(window_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_browser_tabs_client_identity
    ON browser_tabs(window_id, client_tab_id);
CREATE INDEX IF NOT EXISTS idx_browser_tabs_session_recent
    ON browser_tabs(browser_session_id, last_activated_at DESC);
CREATE INDEX IF NOT EXISTS idx_browser_tabs_open
    ON browser_tabs(window_id) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_browser_tabs_closed_timeline
    ON browser_tabs(browser_session_id, window_id, closed_at DESC)
    WHERE closed_at IS NOT NULL;

-- La membresia vincula una pestana concreta a un grupo de la cuenta.
-- La cadena de claves foraneas garantiza que pestana, sesion, espacio y grupo coincidan.
CREATE TABLE IF NOT EXISTS browser_tab_group_memberships (
    tab_id UUID PRIMARY KEY,
    browser_session_id UUID NOT NULL,
    group_id UUID NOT NULL,
    user_id BIGINT NOT NULL,
    workspace_id UUID NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tab_group_memberships_session_user
        FOREIGN KEY (browser_session_id, user_id, workspace_id)
        REFERENCES browser_sessions(id, user_id, workspace_id) ON DELETE CASCADE,
    CONSTRAINT fk_tab_group_memberships_tab_session
        FOREIGN KEY (tab_id, browser_session_id)
        REFERENCES browser_tabs(id, browser_session_id) ON DELETE CASCADE,
    CONSTRAINT fk_tab_group_memberships_group_user
        FOREIGN KEY (group_id, workspace_id, user_id)
        REFERENCES user_tab_groups(id, workspace_id, user_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_browser_tab_group_memberships_group
    ON browser_tab_group_memberships(user_id, group_id);
CREATE INDEX IF NOT EXISTS idx_browser_tab_group_memberships_session
    ON browser_tab_group_memberships(browser_session_id, group_id);

COMMENT ON TABLE user_tab_groups IS
    'Arbol de grupos y subgrupos guardado dentro de un espacio sincronizado entre dispositivos.';
COMMENT ON COLUMN user_tab_groups.parent_group_id IS
    'Grupo padre; NULL identifica un grupo raiz. La API debe impedir ciclos al mover subgrupos.';
COMMENT ON TABLE browser_tab_group_memberships IS
    'Asigna cada pestana abierta a un grupo del espacio activo, validando usuario y sesion mediante claves foraneas.';
COMMENT ON COLUMN browser_sessions.workspace_id IS
    'Espacio seleccionado en esta ejecucion; NULL cuando la sesion no usa un perfil guardado.';

-- Una fila por navegacion confirmada. La secuencia y previous_entry_id permiten
-- reconstruir el recorrido cronologico de cada pestana.
CREATE TABLE IF NOT EXISTS browser_navigation_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    browser_session_id UUID NOT NULL REFERENCES browser_sessions(id) ON DELETE CASCADE,
    window_id UUID NOT NULL REFERENCES browser_windows(id) ON DELETE CASCADE,
    tab_id UUID NOT NULL REFERENCES browser_tabs(id) ON DELETE CASCADE,
    client_entry_id UUID NOT NULL,
    sequence_number BIGINT NOT NULL,
    previous_entry_id UUID REFERENCES browser_navigation_entries(id) ON DELETE SET NULL,
    url TEXT NOT NULL,
    title TEXT,
    transition_type VARCHAR(24) NOT NULL DEFAULT 'other'
        CHECK (transition_type IN ('link', 'typed', 'bookmark', 'search', 'reload',
                                   'back_forward', 'redirect', 'restore', 'other')),
    started_at TIMESTAMPTZ,
    occurred_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    timezone_id VARCHAR(64) NOT NULL DEFAULT 'UTC',
    utc_offset_minutes SMALLINT NOT NULL DEFAULT 0
        CHECK (utc_offset_minutes BETWEEN -840 AND 840),
    duration_ms BIGINT CHECK (duration_ms IS NULL OR duration_ms >= 0),
    CONSTRAINT uq_browser_navigation_client_entry
        UNIQUE (browser_session_id, client_entry_id),
    CONSTRAINT uq_browser_navigation_tab_sequence UNIQUE (tab_id, sequence_number),
    CONSTRAINT ck_browser_navigation_sequence CHECK (sequence_number > 0)
);

CREATE INDEX IF NOT EXISTS idx_browser_navigation_session_time
    ON browser_navigation_entries(browser_session_id, occurred_at DESC, sequence_number DESC);
CREATE INDEX IF NOT EXISTS idx_browser_navigation_tab_time
    ON browser_navigation_entries(tab_id, sequence_number);
CREATE INDEX IF NOT EXISTS idx_browser_navigation_url
    ON browser_navigation_entries USING HASH (url);

-- session_started y session_ended delimitan cada ejecucion completa del navegador;
-- los demas eventos reconstruyen cambios de pestana/ventana y acciones de pagina.
-- No almacenar teclas, contenido DOM, selectores ni valores de formularios.
-- La captura de interacciones de pagina es opt-in por dispositivo.
CREATE TABLE IF NOT EXISTS browser_activity_events (
    id BIGSERIAL PRIMARY KEY,
    browser_session_id UUID NOT NULL REFERENCES browser_sessions(id) ON DELETE CASCADE,
    sequence_number BIGINT NOT NULL,
    client_event_id UUID NOT NULL,
    window_id UUID REFERENCES browser_windows(id) ON DELETE CASCADE,
    tab_id UUID REFERENCES browser_tabs(id) ON DELETE CASCADE,
    previous_tab_id UUID REFERENCES browser_tabs(id) ON DELETE SET NULL,
    tab_sort_order INTEGER CHECK (tab_sort_order IS NULL OR tab_sort_order >= 0),
    tab_title VARCHAR(1000),
    navigation_entry_id UUID REFERENCES browser_navigation_entries(id) ON DELETE SET NULL,
    event_type VARCHAR(32) NOT NULL CHECK (event_type IN (
        'session_started', 'session_ended', 'window_focused', 'window_blurred',
        'tab_opened', 'tab_activated', 'tab_closed', 'tab_reordered', 'navigation', 'page_reloaded',
        'page_interaction', 'download_started', 'download_completed'
    )),
    interaction_type VARCHAR(24) CHECK (interaction_type IS NULL OR interaction_type IN (
        'link_click', 'button_click', 'media_play', 'media_pause',
        'scroll', 'form_submit', 'download', 'other'
    )),
    target_type VARCHAR(16) CHECK (target_type IS NULL OR target_type IN (
        'link', 'button', 'media', 'form', 'page', 'other'
    )),
    page_url TEXT,
    page_title TEXT,
    destination_url TEXT,
    navigation_source VARCHAR(12),
    occurred_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    timezone_id VARCHAR(64) NOT NULL DEFAULT 'UTC',
    utc_offset_minutes SMALLINT NOT NULL DEFAULT 0
        CHECK (utc_offset_minutes BETWEEN -840 AND 840),
    CONSTRAINT uq_browser_activity_client_event
        UNIQUE (browser_session_id, client_event_id),
    CONSTRAINT uq_browser_activity_sequence UNIQUE (browser_session_id, sequence_number),
    CONSTRAINT ck_browser_activity_sequence CHECK (sequence_number > 0),
    CONSTRAINT ck_browser_activity_interaction CHECK (
        (event_type = 'page_interaction' AND interaction_type IS NOT NULL)
        OR (event_type <> 'page_interaction' AND interaction_type IS NULL)
    ),
    CONSTRAINT ck_browser_activity_tab_activation CHECK (
        event_type <> 'tab_activated' OR tab_id IS NOT NULL
    ),
    CONSTRAINT ck_browser_activity_navigation_source CHECK (
        navigation_source IS NULL
        OR navigation_source IN ('manual', 'automatic')
    ),
    CONSTRAINT ck_browser_activity_navigation_source_required CHECK (
        (event_type = 'navigation' AND navigation_source IS NOT NULL)
        OR (event_type <> 'navigation')
    )
);

-- Migracion idempotente para bases creadas antes de guardar el contexto historico de la pestana.
ALTER TABLE browser_activity_events
    ADD COLUMN IF NOT EXISTS tab_sort_order INTEGER;
ALTER TABLE browser_activity_events
    ADD COLUMN IF NOT EXISTS tab_title VARCHAR(1000);
ALTER TABLE browser_activity_events
    ADD COLUMN IF NOT EXISTS navigation_source VARCHAR(12);
ALTER TABLE browser_activity_events
    ADD COLUMN IF NOT EXISTS previous_tab_id UUID;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_browser_activity_previous_tab'
          AND conrelid = 'browser_activity_events'::regclass
    ) THEN
        ALTER TABLE browser_activity_events
            ADD CONSTRAINT fk_browser_activity_previous_tab
            FOREIGN KEY (previous_tab_id)
            REFERENCES browser_tabs(id)
            ON DELETE SET NULL;
    END IF;
END $$;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'ck_browser_activity_tab_sort_order'
          AND conrelid = 'browser_activity_events'::regclass
    ) THEN
        ALTER TABLE browser_activity_events
            ADD CONSTRAINT ck_browser_activity_tab_sort_order
            CHECK (tab_sort_order IS NULL OR tab_sort_order >= 0);
    END IF;
END $$;
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_browser_activity_navigation_source'
          AND conrelid = 'browser_activity_events'::regclass
    ) THEN
        ALTER TABLE browser_activity_events
            ADD CONSTRAINT ck_browser_activity_navigation_source
            CHECK (navigation_source IS NULL OR navigation_source IN ('manual', 'automatic'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_browser_activity_session_timeline
    ON browser_activity_events(browser_session_id, occurred_at, sequence_number);
CREATE INDEX IF NOT EXISTS idx_browser_activity_session_tab_navigation
    ON browser_activity_events(browser_session_id, tab_id, sequence_number DESC)
    WHERE event_type = 'navigation' AND tab_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_browser_activity_tab_timeline
    ON browser_activity_events(tab_id, occurred_at, sequence_number)
    WHERE tab_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_browser_activity_type_timeline
    ON browser_activity_events(browser_session_id, event_type, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_browser_activity_tab_lifecycle
    ON browser_activity_events(browser_session_id, tab_id, event_type, occurred_at)
    WHERE event_type IN ('tab_opened', 'tab_closed', 'tab_reordered');

COMMENT ON TABLE browser_navigation_entries IS
    'Recorrido cronologico de cada pestana; tab_id es la entidad estable y previous_entry_id enlaza la visita anterior.';
COMMENT ON TABLE browser_activity_events IS
    'Linea temporal de la ejecucion del navegador: inicio/cierre, navegaciones, cambios entre pestanas y actividad permitida.';
COMMENT ON COLUMN browser_sessions.last_event_sequence IS
    'Mayor correlativo de actividad aceptado para esta sesion del navegador.';
COMMENT ON COLUMN browser_navigation_entries.occurred_at IS
    'Instante absoluto del evento; TIMESTAMPTZ se conserva independientemente de la zona del servidor.';
COMMENT ON COLUMN browser_navigation_entries.timezone_id IS
    'Zona IANA del dispositivo en el momento de navegar, por ejemplo America/Lima.';
COMMENT ON COLUMN browser_navigation_entries.utc_offset_minutes IS
    'Desfase local efectivo en ese instante; permite reconstruir la hora mostrada en el dispositivo.';
COMMENT ON COLUMN browser_activity_events.occurred_at IS
    'Instante absoluto del evento, usado para ordenar actividad sincronizada entre dispositivos.';
COMMENT ON COLUMN browser_activity_events.timezone_id IS
    'Zona IANA del dispositivo en el momento de la actividad.';
COMMENT ON COLUMN browser_activity_events.utc_offset_minutes IS
    'Desfase horario local efectivo en el momento de la actividad.';
COMMENT ON COLUMN browser_activity_events.tab_sort_order IS
    'Instantanea del orden de la pestana al ocurrir el evento.';
COMMENT ON COLUMN browser_activity_events.tab_title IS
    'Instantanea del titulo de la pestana al ocurrir el evento.';
COMMENT ON COLUMN browser_activity_events.previous_tab_id IS
    'Pestaña activa antes de tab_activated; permite reconstruir desde dónde cambió el usuario.';

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    used_at TIMESTAMP,
    ip_address TEXT
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id
    ON password_reset_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at
    ON password_reset_tokens(expires_at);

-- Sesiones por cookie para los endpoints web que comparte el backend.
-- Electron usa auth_sessions y no necesita spring_session_attributes.
CREATE TABLE IF NOT EXISTS spring_session (
    primary_id CHAR(36) PRIMARY KEY,
    session_id CHAR(36) NOT NULL UNIQUE,
    creation_time BIGINT NOT NULL,
    last_access_time BIGINT NOT NULL,
    max_inactive_interval INTEGER NOT NULL,
    expiry_time BIGINT NOT NULL,
    principal_name VARCHAR(100)
);

CREATE INDEX IF NOT EXISTS idx_spring_session_expiry
    ON spring_session(expiry_time);
CREATE INDEX IF NOT EXISTS idx_spring_session_principal
    ON spring_session(principal_name);

INSERT INTO applications (slug, nombre, config_json, activo)
VALUES ('jbrowser', 'JBrowser', '{"defaultRedirect": "/"}'::JSONB, TRUE)
ON CONFLICT (slug) DO UPDATE
SET nombre = EXCLUDED.nombre,
    config_json = EXCLUDED.config_json,
    activo = EXCLUDED.activo;

INSERT INTO proveedores (nombre, nombre_mostrar, habilitado)
VALUES
    ('LOCAL', 'Correo y contraseña', TRUE),
    ('GOOGLE', 'Google', TRUE)
ON CONFLICT (nombre) DO UPDATE
SET nombre_mostrar = EXCLUDED.nombre_mostrar,
    habilitado = EXCLUDED.habilitado;

INSERT INTO roles (nombre, nombre_mostrar, descripcion, redirect_after_login, priority)
VALUES
    ('ROLE_ADMIN', 'Administrador', 'Administrador de JBrowser', '/', 100),
    ('ROLE_USER', 'Usuario', 'Usuario de JBrowser', '/', 10)
ON CONFLICT (nombre) DO UPDATE
SET nombre_mostrar = EXCLUDED.nombre_mostrar,
    descripcion = EXCLUDED.descripcion,
    redirect_after_login = EXCLUDED.redirect_after_login,
    priority = EXCLUDED.priority,
    is_active = TRUE;

COMMIT;
