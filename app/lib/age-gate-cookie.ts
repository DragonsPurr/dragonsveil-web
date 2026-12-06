/** Cookie set once a visitor confirms they are 18+; read by the NSFW pages and API. */
export const AGE_GATE_COOKIE = 'dv-age-ok';
/** How long the confirmation is remembered. */
export const AGE_GATE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
