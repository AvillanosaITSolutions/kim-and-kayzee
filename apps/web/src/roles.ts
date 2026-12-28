export interface RoleInfo {
  label: string;
  icon: string;
}

/**
 * Maps a guest's `guestType` to the role we announce on the e-invite.
 * Keyword-based (not exact-string) so it's resilient to the emoji prefixes
 * and spacing variations in the type labels. Plain or unlabelled guests
 * (e.g. "Regular Guest") fall through to a warm "Honored Guest" default, so
 * every invited guest appears on the "Your Role(s)" page — this never returns
 * null (the `| null` stays only for the callers' existing type guards).
 *
 * Order matters: check the more specific terms first — "female" contains
 * "male", and "extended family member" contains "family member".
 */
export function roleFor(guestType: string): RoleInfo | null {
  const t = (guestType ?? '').toLowerCase();

  if (t.includes('best man')) return { label: 'Best Man', icon: '🤵‍♂️' };
  if (t.includes('maid of honor'))
    return { label: 'Maid of Honor', icon: '👰🏻' };
  if (t.includes('abay') && t.includes('female'))
    return { label: 'Bridesmaid · Abay', icon: '💐' };
  if (t.includes('abay') && t.includes('male'))
    return { label: 'Groomsman · Abay', icon: '🤵' };
  if (t.includes('ninong'))
    return { label: 'Principal Sponsor · Ninong', icon: '🍷' };
  if (t.includes('ninang'))
    return { label: 'Principal Sponsor · Ninang', icon: '🎀' };
  if (t.includes('candle'))
    return { label: 'Secondary Sponsor · Candle', icon: '🕯️' };
  if (t.includes('veil'))
    return { label: 'Secondary Sponsor · Veil', icon: '🤍' };
  if (t.includes('cord'))
    return { label: 'Secondary Sponsor · Cord', icon: '🪢' };
  // Flower kids may also carry the ring or bible — show the carry alongside.
  if (t.includes('flower girl')) {
    if (t.includes('ring')) return { label: 'Flower Girl · Ring Bearer', icon: '🌸' };
    if (t.includes('bible')) return { label: 'Flower Girl · Bible Bearer', icon: '🌸' };
    return { label: 'Flower Girl', icon: '🌸' };
  }
  if (t.includes('flower boy')) {
    if (t.includes('ring')) return { label: 'Flower Boy · Ring Bearer', icon: '🌼' };
    if (t.includes('bible')) return { label: 'Flower Boy · Bible Bearer', icon: '🌼' };
    return { label: 'Flower Boy', icon: '🌼' };
  }
  if (t.includes('bible bearer')) return { label: 'Bible Bearer', icon: '📖' };
  if (t.includes('ring bearer')) return { label: 'Ring Bearer', icon: '💍' };
  if (t.includes('extended family'))
    return { label: 'Cherished Family', icon: '💚' };
  if (t.includes('family member'))
    return { label: 'Beloved Family', icon: '💚' };
  if (t.includes('colleague'))
    return { label: 'Valued Colleague', icon: '🤝' };
  if (t.includes('friend')) return { label: 'Dear Friend', icon: '🥂' };
  if (t.includes('vip')) return { label: 'Our VIP', icon: '⭐' };

  // Everyone else — a regular guest or any unlabelled type — still holds a
  // cherished place, so they get a warm default rather than being left off the
  // "Your Role(s)" page. (roleFor no longer returns null.)
  return { label: 'Honored Guest', icon: '🌿' };
}
