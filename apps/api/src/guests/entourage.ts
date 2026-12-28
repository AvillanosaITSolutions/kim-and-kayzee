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
  /** A ceremonial item this member carries, shown as a badge; null if none. */
  carries: Carry;
}

/** An item an entourage member carries (independent of their role). */
export type Carry = 'ring' | 'bible' | null;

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

/**
 * What a member carries, if anything — an attribute layered on top of their
 * role (e.g. a Flower Boy who also carries the ring). Kept separate from the
 * role so bearers still pair within their own group.
 */
export function entourageCarry(guestType: string): Carry {
  const t = (guestType ?? '').toLowerCase();
  if (t.includes('ring')) return 'ring';
  if (t.includes('bible')) return 'bible';
  return null;
}

/** The name we show on the board, falling back gracefully. */
export function entourageName(guest: Guest): string {
  const full = `${guest.firstName ?? ''} ${guest.lastName ?? ''}`.trim();
  return full || guest.nameOnInvitation || guest.id;
}
