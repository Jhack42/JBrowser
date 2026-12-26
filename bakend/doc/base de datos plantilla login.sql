-- Esquema inicial de autenticacion para JBrowser (PostgreSQL).
-- Crear primero una base de datos vacia y ejecutar este archivo una sola vez.
-- No contiene datos personales ni objetos heredados de otros proyectos.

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

-- Sesiones JWT revocables usadas por Electron y Google OAuth.
CREATE TABLE IF NOT EXISTS auth_sessions (
    jti VARCHAR(36) PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
    expires_at TIMESTAMP NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id
    ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at
    ON auth_sessions(expires_at);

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
