import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import type { EntourageMember } from '../types';
import { WEDDING } from '../wedding';

/**
 * A standalone, public "entourage" page rendered in 8-bit / pixel-art style
 * with CSS 3D depth — a retro "character-select" board of the wedding party.
 *
 * The names come from the DATABASE: a public endpoint (GET /api/guests/
 * entourage) returns each entourage member's name + canonical role, and the
 * board buckets them under the groups below. The couple themselves aren't
 * guests, so they're taken from the wedding config. Styles are scoped under
 * `.ent8` so they never leak into the rest of the app.
 */

type Tone = 'groom' | 'sage' | 'gold';

interface RoleDef {
  icon: string;
  /** Canonical role label — must match what the API returns for bucketing. */
  role: string;
}

interface GroupDef {
  title: string;
  tone: Tone;
  roles: RoleDef[];
}

// The entourage groups and their running order. Each role's `role` string
// must match the label the API's entourage classifier emits.
const ENTOURAGE_GROUPS: GroupDef[] = [
  {
    title: 'Of Honor',
    tone: 'groom',
    roles: [
      { icon: '🤵‍♂️', role: 'Best Man' },
      { icon: '👰🏻', role: 'Maid of Honor' },
    ],
  },
  {
    title: 'The Abay',
    tone: 'sage',
    roles: [
      { icon: '🤵', role: 'Groomsman' },
      { icon: '💐', role: 'Bridesmaid' },
    ],
  },
  {
    title: 'Principal Sponsors',
    tone: 'gold',
    roles: [
      { icon: '🍷', role: 'Ninong' },
      { icon: '🎀', role: 'Ninang' },
    ],
  },
  {
    title: 'Secondary Sponsors',
    tone: 'groom',
    roles: [
      { icon: '🕯️', role: 'Candle' },
      { icon: '🤍', role: 'Veil' },
      { icon: '🪢', role: 'Cord' },
    ],
  },
  {
    title: 'Bearers & Flowers',
    tone: 'sage',
    roles: [
      { icon: '📖', role: 'Bible Bearer' },
      { icon: '💍', role: 'Ring Bearer' },
      { icon: '🪙', role: 'Coin Bearer' },
      { icon: '🌸', role: 'Flower Girl' },
      { icon: '🌼', role: 'Flower Boy' },
    ],
  },
];

interface Slot {
  key: string;
  icon: string;
  tag: string;
  /** The person's name, or null for an as-yet-unfilled slot. */
  name: string | null;
}

/** Group fetched members by their role label. */
function bucketByRole(members: EntourageMember[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const m of members) {
    const list = map.get(m.role) ?? [];
    list.push(m.name);
    map.set(m.role, list);
  }
  return map;
}

/** One slot per member of this role, or a single "open" slot if none yet. */
function slotsForRole(
  roleDef: RoleDef,
  byRole: Map<string, string[]>,
): Slot[] {
  const names = byRole.get(roleDef.role) ?? [];
  if (names.length === 0) {
    return [
      { key: `${roleDef.role}-open`, icon: roleDef.icon, tag: roleDef.role, name: null },
    ];
  }
  return names.map((name, i) => ({
    key: `${roleDef.role}-${i}`,
    icon: roleDef.icon,
    tag: roleDef.role,
    name,
  }));
}

export default function EntouragePage() {
  const [members, setMembers] = useState<EntourageMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Paint the body to match the light board, restore it on unmount.
  useEffect(() => {
    const body = document.body;
    const prevBg = body.style.background;
    body.style.background = '#f6faf2';
    return () => {
      body.style.background = prevBg;
    };
  }, []);

  // Pull the entourage from the database.
  useEffect(() => {
    let alive = true;
    api
      .listEntourage()
      .then((data) => alive && setMembers(data))
      .catch((e) => alive && setError(e?.message ?? 'Could not load the entourage.'));
    return () => {
      alive = false;
    };
  }, []);

  const byRole = useMemo(() => bucketByRole(members ?? []), [members]);

  // The couple aren't guests — they lead the board straight from the config.
  const coupleSlots: Slot[] = [
    { key: 'groom', icon: '🤵', tag: 'Groom', name: WEDDING.groom },
    { key: 'bride', icon: '👰', tag: 'Bride', name: WEDDING.bride },
  ];

  return (
    <div className="ent8">
      <style>{CSS}</style>

      <header className="ent8-head">
        <h1 className="ent8-title">The Entourage</h1>
        <p className="ent8-sub">
          {WEDDING.groom} &amp; {WEDDING.bride} — {WEDDING.dateLabel}
        </p>
      </header>

      <main className="ent8-stage">
        <Group title="The Couple" tone="gold" slots={coupleSlots} />

        {error && <p className="ent8-note">⚠ {error}</p>}
        {!members && !error && <p className="ent8-note">Loading entourage…</p>}

        {members &&
          ENTOURAGE_GROUPS.map((group) => (
            <Group
              key={group.title}
              title={group.title}
              tone={group.tone}
              slots={group.roles.flatMap((r) => slotsForRole(r, byRole))}
            />
          ))}
      </main>

      <footer className="ent8-foot">
        {WEDDING.venueName} · {WEDDING.dayLabel}
      </footer>
    </div>
  );
}

function Group({
  title,
  tone,
  slots,
}: {
  title: string;
  tone: Tone;
  slots: Slot[];
}) {
  return (
    <section className="ent8-group">
      <h2 className="ent8-group-title">{title}</h2>
      <div className="ent8-row">
        {slots.map((slot) => (
          <div
            className={`ent8-slot tone-${tone}${slot.name ? '' : ' is-open'}`}
            key={`${title}-${slot.key}`}
          >
            <span className="ent8-slot-tag">{slot.tag}</span>
            <span className="ent8-slot-icon" aria-hidden="true">
              {slot.icon}
            </span>
            <span className="ent8-slot-label">{slot.name ?? '＋ add name'}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap');

.ent8 {
  --pix: 'Press Start 2P', 'Courier New', monospace;
  /* Straight from the wedding palette (see index.css). */
  --ink: #2f3a2c;          /* theme ink — the pixel outline + tags */
  --paper: #f3f8ee;        /* light text that sits on the deep slot faces */
  --sage-deep: #5b7452;
  --sage-mid: #cfe0c8;
  --mint: #cfe6d4;
  --muted: #77836d;
  min-height: 100vh;
  padding: 32px 16px 56px;
  font-family: var(--pix);
  color: #3a4a33;
  background: radial-gradient(circle at 50% -10%, #f7faf3 0%, #eaf1e3 82%);
  image-rendering: pixelated;
  overflow-x: hidden;
}

/* ---- Header ---- */
.ent8-head { text-align: center; margin-bottom: 40px; }
.ent8-title {
  margin: 0;
  font-family: var(--pix);
  font-weight: 400;
  font-size: clamp(15px, 4.5vw, 28px);
  line-height: 1.4;
  color: var(--sage-deep);
  letter-spacing: 0.5px;
  /* One soft pixel shadow in a pale sage — a hint of depth, not an arcade sign. */
  text-shadow: 2px 2px 0 var(--sage-mid);
}
.ent8-sub {
  margin: 16px 0 0;
  font-size: 9px;
  line-height: 1.8;
  color: var(--muted);
}

/* ---- Stage ---- */
.ent8-stage {
  max-width: 860px;
  margin: 0 auto;
}
.ent8-note {
  text-align: center;
  font-size: 9px;
  line-height: 1.8;
  color: var(--muted);
  margin: 8px 0 26px;
}
.ent8-group { margin-bottom: 40px; }
.ent8-group-title {
  font-family: var(--pix);
  font-weight: 400;
  text-align: center;
  font-size: 10px;
  color: var(--sage-deep);
  margin: 0 0 20px;
  letter-spacing: 2px;
}

.ent8-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 16px;
}

/* ---- Slot: a flat pixel tile with one soft, consistent green shadow ---- */
.ent8-slot {
  --face: #e9f1e4;
  --label: var(--paper);
  position: relative;
  width: 136px;
  padding: 14px 10px 13px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 9px;
  text-align: center;
  background: var(--face);
  color: var(--label);
  border: 3px solid var(--ink);
  box-shadow: 3px 3px 0 rgba(47, 58, 44, 0.14);
  transition: transform 80ms steps(2), box-shadow 80ms steps(2);
  cursor: default;
}
.ent8-slot:hover {
  transform: translateY(-2px);
  box-shadow: 4px 5px 0 rgba(47, 58, 44, 0.2);
}
/* An unfilled slot reads as a pale, dashed "open" tile waiting for a name. */
.ent8-slot.is-open {
  --face: #e7f0e2;         /* --sage-soft */
  --label: var(--muted);
  border-style: dashed;
  border-color: #a9bf9c;
  box-shadow: 3px 3px 0 rgba(47, 58, 44, 0.07);
}
.ent8-slot.is-open .ent8-slot-icon { opacity: 0.4; }
.ent8-slot.is-open .ent8-slot-tag { background: #d7e4cf; color: var(--sage-deep); }

/* Theme faces only: teal green, sage green, and the wedding gold. */
.tone-groom { --face: #3f7d6b; }                   /* --groom teal */
.tone-sage  { --face: var(--sage-deep); }          /* --sage-deep */
.tone-gold  { --face: #a9863c; --label: #2f3a2c; } /* --gold, dark text */

.ent8-slot-tag {
  font-size: 7px;
  letter-spacing: 0.5px;
  padding: 3px 5px;
  white-space: nowrap;
  background: var(--ink);
  color: var(--mint);
}
.tone-gold .ent8-slot-tag { background: #6b551f; color: #f3ead0; }
.ent8-slot-icon {
  font-size: 30px;
  line-height: 1;
}
.ent8-slot-label {
  font-size: 9px;
  line-height: 1.5;
  min-height: 24px;
  display: flex;
  align-items: center;
}

/* ---- Footer ---- */
.ent8-foot {
  margin-top: 36px;
  text-align: center;
  font-size: 8px;
  color: var(--muted);
  letter-spacing: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .ent8-slot { transition: none; }
}
@media (max-width: 480px) {
  .ent8-row { gap: 12px; }
  .ent8-slot { width: 44%; max-width: 150px; }
}
`;
