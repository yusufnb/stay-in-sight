import { connections, SkyError } from '@sleeksky/sky';
import { Env, now } from './util';

/** What a Gmail mailbox needs (sleeksky.json connections.google.scopes). */
export const GMAIL_SCOPES = ['gmail.send', 'gmail.readonly'];

export interface MailboxRow {
  id: number;
  email: string;
  name: string | null;
  /** The SKY connection that holds this mailbox's Google tokens. */
  connection_id: string | null;
  access_token: string | null;
  token_expires_at: number | null;
  history_id: string | null;
  watch_expires_at: number | null;
  webhook_url: string | null;
  webhook_secret: string | null;
  daily_limit: number;
  throttle_minutes: number;
  from_email: string | null;
  reply_to: string | null;
  send_as: string | null;
  provider: string; // 'google' | 'ses'
  ses_region: string | null;
  ses_access_key_id: string | null;
  ses_secret_access_key: string | null;
  ses_configuration_set: string | null;
  ses_status: string | null;
  reply_domain: string | null;
  forward_to: string | null;
  purpose: string; // 'outreach' | 'newsletter' | 'conversation'
  track_opens: number | null;
  list_unsubscribe: number | null;
  footer: string | null;
  warmup_enabled: number;
  warmup_start: number;
  warmup_step: number;
  warmup_started_at: number | null;
  group_id: number | null;
  active: number;
  last_sync_at: number | null;
  last_error: string | null;
  created_at: number;
}

/**
 * A Gmail access token for the mailbox, kept on the row until shortly before it expires. Mailboxes connected through
 * SKY get it from their connection (the refresh token never reaches the app). A revoked connection marks the mailbox
 * so the UI offers Reconnect.
 */
export async function accessToken(env: Env, mb: MailboxRow): Promise<string> {
  if (mb.access_token && mb.token_expires_at && mb.token_expires_at - 60_000 > now()) return mb.access_token;
  if (!mb.connection_id) throw new GmailError(401, `Mailbox ${mb.email} isn't connected to Google.`);
  let token: string, exp: number;
  try {
    const t = await connections.token(env, mb.connection_id);
    token = t.access_token;
    exp = t.expires_at;
  } catch (e) {
    if (e instanceof SkyError && (e.status === 409 || e.status === 404)) {
      await env.DB.prepare('UPDATE mailboxes SET last_error = ? WHERE id = ?').bind(`Reconnect needed: ${e.message}`.slice(0, 500), mb.id).run();
      throw new GmailError(401, e.message);
    }
    throw e;
  }
  await env.DB.prepare('UPDATE mailboxes SET access_token = ?, token_expires_at = ? WHERE id = ?').bind(token, exp, mb.id).run();
  mb.access_token = token;
  mb.token_expires_at = exp;
  return token;
}

export class GmailError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function gmail<T>(env: Env, mb: MailboxRow, path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken(env, mb);
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me${path}`, {
    ...init,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(init.headers || {}) },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new GmailError(res.status, `Gmail ${init.method || 'GET'} ${path.split('?')[0]} -> ${res.status}: ${text.slice(0, 500)}`);
  }
  return (await res.json()) as T;
}

export interface GmailHeader {
  name: string;
  value: string;
}
export interface GmailPart {
  partId?: string;
  mimeType: string;
  filename?: string;
  headers?: GmailHeader[];
  body?: { size: number; data?: string; attachmentId?: string };
  parts?: GmailPart[];
}
export interface GmailMessage {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet?: string;
  historyId?: string;
  internalDate?: string;
  payload?: GmailPart;
}

export const gmailApi = {
  /** threadId: put the message in an existing Gmail thread (needs matching In-Reply-To/References and subject). */
  send: (env: Env, mb: MailboxRow, raw: string, threadId?: string | null) =>
    gmail<{ id: string; threadId: string }>(env, mb, '/messages/send', { method: 'POST', body: JSON.stringify(threadId ? { raw, threadId } : { raw }) }),

  getMessage: (env: Env, mb: MailboxRow, id: string, format: 'full' | 'metadata' = 'full') =>
    gmail<GmailMessage>(env, mb, `/messages/${id}?format=${format}`),

  getThread: (env: Env, mb: MailboxRow, id: string) => gmail<{ id: string; messages: GmailMessage[] }>(env, mb, `/threads/${id}?format=full`),

  /** Addresses this account can send as (primary + "Send mail as" aliases). */
  sendAs: (env: Env, mb: MailboxRow) =>
    gmail<{ sendAs?: { sendAsEmail: string; displayName?: string; isPrimary?: boolean; verificationStatus?: string }[] }>(env, mb, '/settings/sendAs'),

  profile: (env: Env, mb: MailboxRow) => gmail<{ emailAddress: string; historyId: string }>(env, mb, '/profile'),

  history: (env: Env, mb: MailboxRow, startHistoryId: string, pageToken?: string) => {
    const p = new URLSearchParams({ startHistoryId, historyTypes: 'messageAdded', maxResults: '500' });
    if (pageToken) p.set('pageToken', pageToken);
    return gmail<{
      history?: { id: string; messagesAdded?: { message: { id: string; threadId: string; labelIds?: string[] } }[] }[];
      historyId: string;
      nextPageToken?: string;
    }>(env, mb, `/history?${p}`);
  },

  watch: (env: Env, mb: MailboxRow, topicName: string) =>
    gmail<{ historyId: string; expiration: string }>(env, mb, '/watch', {
      method: 'POST',
      body: JSON.stringify({ topicName, labelIds: ['INBOX'], labelFilterBehavior: 'INCLUDE' }),
    }),
};
