// Signing out people who run a building after they have been away.
//
// A board member, property manager or platform admin who has not touched the
// app for IDLE_LIMIT_MS is signed out. The time of the last touch is kept in
// localStorage so that every tab on this host agrees, and so that a laptop
// reopened the next morning is signed out before it shows anything new.

import type { Role } from '@/types/auth';

export const IDLE_LIMIT_MS = 30 * 60 * 1000;
export const LAST_ACTIVE_KEY = 'onetwo.lastActive';

const WATCHED: readonly Role[] = ['BOARD_MEMBER', 'PROPERTY_MANAGER', 'PLATFORM_ADMIN', 'PM_COMPANY'];

/** How long this role may sit idle, or null when it is never signed out for idleness. */
export const idleLimitFor = (role: string | null | undefined): number | null =>
  WATCHED.includes(role as Role) ? IDLE_LIMIT_MS : null;

/** True when the last touch was too long ago. No record of a touch means "just arrived". */
export function isIdle(lastActive: number | null, now: number, limit: number): boolean {
  return lastActive !== null && Number.isFinite(lastActive) && now - lastActive >= limit;
}

export function readLastActive(): number | null {
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVE_KEY);
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) ? n : null;
  } catch { return null; }
}

export function stampActive(now = Date.now()): void {
  try { window.localStorage.setItem(LAST_ACTIVE_KEY, String(now)); } catch { /* private mode */ }
}

export function forgetActive(): void {
  try { window.localStorage.removeItem(LAST_ACTIVE_KEY); } catch { /* private mode */ }
}
