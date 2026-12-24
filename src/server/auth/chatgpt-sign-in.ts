import { APIError } from "better-auth/api";
import { genericOAuth } from "better-auth/plugins";
import { z } from "zod";
import { isHostedAuthMode } from "@/lib/auth-mode";
import { FeatureFlag, isFeatureFlagOn } from "@/server/lib/featureFlags";
import {
  CHATGPT_EMAIL_NOT_VERIFIED_CODE,
  CHATGPT_PROVIDER_ID,
} from "@/shared/chatgpt-sign-in";

// OpenAI's production OpenID configuration, as published at
// https://auth.openai.com/.well-known/openid-configuration.
const ISSUER = "https://auth.openai.com";
const DISCOVERY_URL = `${ISSUER}/.well-known/openid-configuration`;

/** The Better Auth route OpenAI redirects back to, as hooks see it. */
const CALLBACK_PATH = "/callback/:id";
const CHATGPT_CALLBACK_PATH = `/callback/${CHATGPT_PROVIDER_ID}`;

type ChatGptEnv = {
  OPENAI_SIWC_CLIENT_ID?: string;
  OPENAI_SIWC_CLIENT_SECRET?: string;
};

type AccountMutationContext = {
  path?: string;
  body?: unknown;
  params?: unknown;
} | null;

const chatGptAccountSelector = z.object({
  providerId: z.literal(CHATGPT_PROVIDER_ID),
});

function isChatGptAccountMutation(
  account: { providerId?: string },
  context: AccountMutationContext,
): boolean {
  if (account.providerId === CHATGPT_PROVIDER_ID) return true;
  if (chatGptAccountSelector.safeParse(context?.body).success) return true;
  return (
    context?.path === CHATGPT_CALLBACK_PATH ||
    (context?.path === CALLBACK_PATH &&
      z.object({ id: z.literal(CHATGPT_PROVIDER_ID) }).safeParse(context.params)
        .success)
  );
}

/**
 * Whether Sign in with ChatGPT is on: the button shows and the server takes
 * its sign-ins. Production (the only place with feature flags) also needs its
 * flag on; local and preview builds need only a client ID.
 */
export async function isChatGptSignInOffered(
  env: ChatGptEnv & { AUTH_MODE?: string; FLAGS?: unknown },
): Promise<boolean> {
  if (!isHostedAuthMode(env.AUTH_MODE)) return false;
  if (!env.OPENAI_SIWC_CLIENT_ID?.trim()) return false;
  return !env.FLAGS || isFeatureFlagOn(FeatureFlag.ChatGptSignIn);
}

/**
 * Refuses to start or finish a ChatGPT sign-in while it is off, so hiding the
 * button is not the only thing keeping people out.
 */
export async function assertChatGptSignInOffered(
  env: Parameters<typeof isChatGptSignInOffered>[0],
  ctx: { path?: string; body?: unknown; params?: unknown },
) {
  const startProvider = z.object({
    provider: z.literal(CHATGPT_PROVIDER_ID),
  });
  const callbackProvider = z.object({ id: z.literal(CHATGPT_PROVIDER_ID) });
  const isChatGpt =
    (ctx.path === "/sign-in/social" &&
      startProvider.safeParse(ctx.body).success) ||
    (ctx.path === CALLBACK_PATH &&
      callbackProvider.safeParse(ctx.params).success) ||
    ctx.path === CHATGPT_CALLBACK_PATH;
  if (isChatGpt && !(await isChatGptSignInOffered(env))) {
    throw new APIError("NOT_FOUND");
  }
}

/**
 * "Continue with ChatGPT": OpenID Connect with PKCE against OpenAI. Optional:
 * with no client ID there is no plugin, and the sign-in pages show no button.
 * A client OpenAI registered as confidential also has a secret; a public one
 * has none.
 */
export function chatGptSignInPlugins(env: ChatGptEnv) {
  const clientId = env.OPENAI_SIWC_CLIENT_ID?.trim();
  if (!clientId) return [];
  const clientSecret = env.OPENAI_SIWC_CLIENT_SECRET?.trim() || undefined;

  return [
    genericOAuth({
      config: [
        {
          providerId: CHATGPT_PROVIDER_ID,
          clientId,
          clientSecret,
          discoveryUrl: DISCOVERY_URL,
          requireIdTokenVerification: true,
          scopes: ["openid", "profile", "email"],
          pkce: true,
          authentication: clientSecret ? "basic" : "post",
        },
      ],
    }),
  ];
}

/**
 * Refuses a new account for a ChatGPT address OpenAI has not verified. An
 * email sign-up verifies the address before its first session; without this,
 * someone could open an account on another person's address and still hold a
 * ChatGPT sign-in to it after that person takes the account over with a
 * password reset.
 */
export function assertChatGptSignUpEmailVerified(
  user: { emailVerified?: boolean },
  path: string | undefined,
) {
  if (
    (path === CALLBACK_PATH || path === CHATGPT_CALLBACK_PATH) &&
    !user.emailVerified
  ) {
    // Better Auth redirects to the error page with this as the code.
    throw new APIError("BAD_REQUEST", {
      code: CHATGPT_EMAIL_NOT_VERIFIED_CODE,
      message: CHATGPT_EMAIL_NOT_VERIFIED_CODE,
    });
  }
}

/** OpenAI credentials are needed only to complete sign-in, never afterward. */
export function stripChatGptAccountTokens<
  T extends {
    providerId?: string;
    accessToken?: string | null;
    refreshToken?: string | null;
    idToken?: string | null;
    accessTokenExpiresAt?: Date | null;
    refreshTokenExpiresAt?: Date | null;
  },
>(account: T, context: AccountMutationContext = null): T {
  if (!isChatGptAccountMutation(account, context)) return account;
  return {
    ...account,
    accessToken: null,
    refreshToken: null,
    idToken: null,
    accessTokenExpiresAt: null,
    refreshTokenExpiresAt: null,
  };
}
