import type { Guest } from './guest.entity';

/**
 * A single entourage member exposed on the PUBLIC entourage board.
 * Deliberately minimal — only a display name and the role — so the public
 * endpoint never leaks the rest of a guest's record (side, RSVP, notes…).
 */
export interface EntourageMember {
  /** Guest id — lets the board save a drag-to-pair ordering. */
  id: string;
  name: string;
  /** Canonical role label the web board groups by (see ENTOURAGE_ROLES). */
  role: string;
  /** Manual pairing order within the role; null = not yet arranged. */
  order: number | null;
}

/**
 * The entourage roles, in ceremony order. Only guests whose `guestType`
 * matches one of these count as entourage; everyone else (friends, family,
 * colleagues, plain guests) is excluded from the public board.
 *
 * `match` is keyword-based so it survives the emoji prefixes and spacing in
 * the stored type labels. Order matters: more specific terms first — "female"
 * contains "male", so the Abay checks test gender before falling through.
 * This mirrors the web app's roles.ts; keep the two in step.
 */
export const ENTOURAGE_ROLES: { role: string; match: (t: string) => boolean }[] =
  [
    { role: 'Best Man', match: (t) => t.includes('best man') },
    { role: 'Maid of Honor', match: (t) => t.includes('maid of honor') },
    {
      role: 'Bridesmaid',
      match: (t) => t.includes('abay') && t.includes('female'),
    },
    {
      role: 'Groomsman',
      match: (t) => t.includes('abay') && t.includes('male'),
    },
    { role: 'Ninong', match: (t) => t.includes('ninong') },
    { role: 'Ninang', match: (t) => t.includes('ninang') },
    { role: 'Candle', match: (t) => t.includes('candle') },
    { role: 'Veil', match: (t) => t.includes('veil') },
    { role: 'Cord', match: (t) => t.includes('cord') },
    { role: 'Bible Bearer', match: (t) => t.includes('bible bearer') },
    { role: 'Ring Bearer', match: (t) => t.includes('ring bearer') },
    { role: 'Coin Bearer', match: (t) => t.includes('coin bearer') },
    { role: 'Flower Girl', match: (t) => t.includes('flower girl') },
    { role: 'Flower Boy', match: (t) => t.includes('flower boy') },
  ];

/** The canonical entourage role for a guest type, or null if not entourage. */
export function entourageRole(guestType: string): string | null {
  const t = (guestType ?? '').toLowerCase();
  for (const { role, match } of ENTOURAGE_ROLES) {
    if (match(t)) return role;
  }
  return null;
}

/** The name we show on the board, falling back gracefully. */
export function entourageName(guest: Guest): string {
  const full = `${guest.firstName ?? ''} ${guest.lastName ?? ''}`.trim();
  return full || guest.nameOnInvitation || guest.id;
}
