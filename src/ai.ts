// AI (OpenRouter) goes through SKY, never with a key of the app's own: on the platform it's the platform's AI service
// (billed to the app's allowance); running on its own, the SKY stand-in adds the OPENROUTER_API_KEY secret
// (`wrangler secret put OPENROUTER_API_KEY`, or .dev.vars locally). There's no key in the app's settings.
import { skyHas } from '@sleeksky/sky';
import { Env } from './util';

export const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
export const AI_UNAVAILABLE = 'AI is not available for this app (running on its own, set the OPENROUTER_API_KEY secret)';

/** The platform (or the stand-in, with a key) offers AI right now. */
export const aiAvailable = (env: Env) => (env.SKY ? skyHas(env, 'ai').catch(() => false) : Promise.resolve(false));

/** A chat completion over SKY. Whatever authorization the request carries is dropped; SKY adds its own. */
export function aiChat(env: Env, title: string, body: unknown, signal?: AbortSignal) {
  if (!env.SKY) throw new Error(AI_UNAVAILABLE);
  return env.SKY.fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-title': title },
    body: JSON.stringify(body),
    signal,
  });
}
