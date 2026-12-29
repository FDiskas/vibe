const KIB = 1024;
const MIB = KIB * KIB;
const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;

/** 192 KiB of bytes is exactly 256 KiB of base64, the largest chunk that syncs. */
export const ATTACHMENT_CHUNK_BYTES = 192 * KIB;
export const ATTACHMENT_WARNING_BYTES = 10 * MIB;
export const IMAGE_MAX_DIMENSION = 2560;
export const THUMBNAIL_MAX_DIMENSION = 480;

export const JOB_SLOW_AFTER_MS = 2 * MINUTE_MS;
export const JOB_STUCK_AFTER_MS = 5 * MINUTE_MS;

export const STORAGE_WARNING_RATIO = 0.8;

export const PAIRING_TTL_MS = 2 * MINUTE_MS;
export const PAIRING_MAX_CIPHERTEXT_CHARS = 4 * KIB;
export const PAIRING_MAX_PENDING = 5000;

/** The server receives nothing larger than one pairing envelope. */
export const MAX_REQUEST_BYTES = 8 * KIB;
export const MAX_AI_IMAGES = 3;
export const AI_IMAGE_MAX_DIMENSION = 1568;
export const CONFIG_REQUEST_TIMEOUT_MS = 3 * SECOND_MS;
export const UPDATE_CHECK_INTERVAL_MS = 5 * MINUTE_MS;
