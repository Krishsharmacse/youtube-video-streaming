-- YouTube Watch Party Initial Schema
-- Matches architecture.md Section 6.1

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$ BEGIN
    CREATE TYPE room_role AS ENUM ('HOST', 'MODERATOR', 'PARTICIPANT', 'VIEWER');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE play_status AS ENUM ('PLAYING', 'PAUSED', 'BUFFERING', 'ENDED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE participant_status AS ENUM ('ACTIVE', 'LEFT', 'REMOVED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE request_action_type AS ENUM ('PLAY', 'PAUSE', 'SEEK', 'CHANGE_VIDEO');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE request_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username        VARCHAR(40) NOT NULL,
    email           VARCHAR(255) UNIQUE,
    password_hash   TEXT,
    is_guest        BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rooms (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_code       VARCHAR(12) NOT NULL UNIQUE,
    title           VARCHAR(120) NOT NULL DEFAULT 'Watch Party',
    host_user_id    UUID NOT NULL REFERENCES users(id),
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    allow_requests  BOOLEAN NOT NULL DEFAULT TRUE,
    max_capacity    INTEGER NOT NULL DEFAULT 100,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at       TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_rooms_code_active ON rooms(room_code) WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS room_participants (
    room_id         UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role            room_role NOT NULL DEFAULT 'PARTICIPANT',
    status          participant_status NOT NULL DEFAULT 'ACTIVE',
    joined_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    left_at         TIMESTAMPTZ,
    PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_participants_active ON room_participants(room_id, status) WHERE status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS playback_state (
    room_id             UUID PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
    video_id            VARCHAR(32) NOT NULL DEFAULT '',
    play_state          play_status NOT NULL DEFAULT 'PAUSED',
    base_time_sec       DOUBLE PRECISION NOT NULL DEFAULT 0,
    playback_rate       DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    version             BIGINT NOT NULL DEFAULT 0,
    state_updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by_user_id  UUID REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS playback_requests (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id             UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    requester_user_id   UUID NOT NULL REFERENCES users(id),
    action_type         request_action_type NOT NULL,
    payload             JSONB NOT NULL,
    status              request_status NOT NULL DEFAULT 'PENDING',
    reviewed_by_user_id UUID REFERENCES users(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at          TIMESTAMPTZ NOT NULL,
    reviewed_at         TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_requests_room_pending ON playback_requests(room_id, status, created_at)
    WHERE status = 'PENDING';

CREATE TABLE IF NOT EXISTS chat_messages (
    id              UUID PRIMARY KEY,
    room_id         UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    user_id         UUID NOT NULL REFERENCES users(id),
    body            VARCHAR(500) NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_chat_room_time ON chat_messages(room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS room_audit_logs (
    id              UUID PRIMARY KEY,
    room_id         UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    actor_user_id   UUID REFERENCES users(id),
    target_user_id  UUID REFERENCES users(id),
    action          VARCHAR(64) NOT NULL,
    metadata        JSONB NOT NULL DEFAULT '{}',
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_room_time ON room_audit_logs(room_id, occurred_at DESC);
