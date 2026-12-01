/**
 * What OpenSEO says when the Every App gateway has no Monid provider: the
 * server's refusal (which a rank check stores and the MCP tools answer with)
 * and the setup dialog read this one sentence. The client's
 * DATAFORSEO_AUTH_FAILED copy adds "or rejected the key it holds", because
 * that code also covers DataForSEO's own 401. Plain text: ErrorState, toasts
 * and tool answers render it as is, so no backticks.
 */
export const DATAFORSEO_NOT_SET_UP_MESSAGE =
  "Monid isn't set up on your Every App gateway yet. An owner or admin must register the Monid provider and set its MONID_API_KEY.";
