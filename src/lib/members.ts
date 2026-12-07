type Account = { id?: string; app_metadata?: Record<string, unknown> };

/** May this account use Gauge? The admin always may; anyone else needs the mark an invitation puts on their account (only the server can write it). */
export function isMember(account: Account | null, adminId: string | undefined): boolean {
  if (!account?.id) return false;
  return account.id === adminId || account.app_metadata?.gauge_member === true;
}

/** The account a checked sign-in token speaks for. */
export function accountFrom(claims: { sub?: string; app_metadata?: Record<string, unknown> } | null | undefined): Account | null {
  return claims?.sub ? { id: claims.sub, app_metadata: claims.app_metadata } : null;
}
