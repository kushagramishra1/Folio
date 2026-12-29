"""Never run local unit tests with a developer's hosted configuration."""

import os

os.environ.update(
    APP_ENV="local",
    ENVIRONMENT="local",
    DATABASE_URL="sqlite://",
    SUPABASE_URL="",
    AI_PRIMARY_PROVIDER="",
    AI_APPROVED_ORGS="",
    AI_FALLBACK_PROVIDER="",
    DEMO_MODE="true",
    ALLOW_UNSCANNED_EXTRACTION="false",
    CLAMSCAN_PATH="",
    OCR_ENABLED="false",
)
