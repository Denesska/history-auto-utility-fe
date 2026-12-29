import { AuthTokenProvider } from '../auth-token-provider';
import { SessionContextService } from '../session/session-context.service';

/** Whose data this is: the signed-in user and the context (personal or one organization). */
export interface OfflineScope {
  userId: string;
  /** 'p' (personal) or 'o<orgId>'. */
  context: string;
}

export function tokenUserId(token: string | null | undefined): string | null {
  try {
    const payload = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const sub = JSON.parse(atob(payload)).sub;
    return sub === undefined || sub === null || sub === '' ? null : String(sub);
  } catch {
    return null;
  }
}

/** `null` when either is unknown: then nothing is read, written or sent. */
export function offlineScope(tokens: AuthTokenProvider | null, session: SessionContextService): OfflineScope | null {
  const userId = tokenUserId(tokens?.getToken());
  const context = session.context();
  if (!userId || !context) return null;
  if (context.type === 'personal') return { userId, context: 'p' };
  return context.orgId ? { userId, context: `o${context.orgId}` } : null;
}

/** The start of every saved-answer key. */
export const scopeKey = (scope: OfflineScope): string => `${scope.userId}|${scope.context}|`;
