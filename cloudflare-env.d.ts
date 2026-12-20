declare namespace Cloudflare {
  interface Env {
    P1_ATTENDANCE_IMPORT?: string;
    P1_WORKSHOP_ROSTER?: string;
    P1_SALES_BRIDGE_KEY?: string;
    P1_CRM_STORE_URL?: string;
    P1_PARTNER_DEMO?: string;
    P1_CRM_STORE_TOKEN?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
    P1_ACCOUNTING_DOCUMENT_KEY?: string;
    P1_OPENAI_KEY_ENVELOPE?: string;
    P1_INSTALLER_DOCUMENT_KEY?: string;
    P1_NOTIFICATION_ENCRYPTION_KEY?: string;
    P1_NOTIFICATION_RUNNER_KEY?: string;
    P1_TELEGRAM_CHAT_BOT_TOKEN?: string;
    P1_TELEGRAM_BOT_ID?: string;
    P1_TELEGRAM_OWNER_ID?: string;
    /** Local-dev only. Set to "1" to open /work with a role switcher (see README). */
    P1_OPEN_CABINETS?: string;
    /** Local development only; never set in deployment. */
    P1_TEST_ADMIN_PASSWORD?: string;
  }
}
