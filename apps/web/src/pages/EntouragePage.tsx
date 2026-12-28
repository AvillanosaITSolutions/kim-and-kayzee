import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type DragEvent as ReactDragEvent,
  type ReactElement,
} from 'react';
import { api } from '../api';
import { fetchSession } from '../auth';
import type { EntourageMember } from '../types';
import { WEDDING } from '../wedding';
import archBg from '../assets/entourage/arch.jpg';
import pathTile from '../assets/entourage/path-tile.jpg';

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

interface RoleDef {
  icon: string;
  /** Canonical role label — must match what the API returns for bucketing. */
  role: string;
}

interface Slot {
  key: string;
  /** Role label, also the drag bucket; 'Groom'/'Bride' for the couple. */
  tag: string;
  /** Emoji shown on the role tag as the category indicator. */
  icon: string;
  name: string | null;
  /** Guest id for drag-to-pair; null for open slots and the couple. */
  id: string | null;
  /** A ceremonial item this person carries (ring/bible), shown as a badge. */
  carries?: 'ring' | 'bible' | null;
}

interface Pair {
  left?: Slot;
  right?: Slot;
}

// Shares edit state + the swap handler with every SlotCard, without threading
// props through each row of the layout.
const BoardCtx = createContext<{
  editable: boolean;
  onSwap: (role: string, fromId: string, toId: string) => void;
}>({ editable: false, onSwap: () => {} });

// Partners standing across the aisle, in order from the altar back toward the
// entrance. Left = groom's side, right = bride's side. Each `role` must match
// the label the API's entourage classifier emits.
const OF_HONOR = {
  left: { icon: '🤵‍♂️', role: 'Best Man' },
  right: { icon: '👰🏻', role: 'Maid of Honor' },
};
const PRINCIPAL = {
  left: { icon: '🍷', role: 'Ninong' },
  right: { icon: '🎀', role: 'Ninang' },
};
const ABAY = {
  left: { icon: '🤵', role: 'Groomsman' },
  right: { icon: '💐', role: 'Bridesmaid' },
};
const FLOWERS = {
  left: { icon: '🌼', role: 'Flower Boy' },
  right: { icon: '🌸', role: 'Flower Girl' },
};
// The ring and bible are carried by members of other groups (e.g. a Flower
// Boy), shown as a small badge on that person — see CARRY and PersonCell.
const CARRY: Record<'ring' | 'bible', { icon: string; label: string }> = {
  ring: { icon: '💍', label: 'Ring Bearer' },
  bible: { icon: '📖', label: 'Bible Bearer' },
};

type ByRole = Map<string, EntourageMember[]>;

/** Group members by role, preserving their incoming (saved) order. */
function bucketByRole(members: EntourageMember[]): ByRole {
  const map: ByRole = new Map();
  for (const m of members) {
    const list = map.get(m.role) ?? [];
    list.push(m);
    map.set(m.role, list);
  }
  return map;
}

function filled(def: RoleDef, m: EntourageMember, i: number): Slot {
  return {
    key: `${def.role}-${m.id}-${i}`,
    tag: def.role,
    icon: def.icon,
    name: m.name,
    id: m.id,
    carries: m.carries,
  };
}
function openSlot(def: RoleDef, suffix = ''): Slot {
  return { key: `${def.role}-open${suffix}`, tag: def.role, icon: def.icon, name: null, id: null };
}

/** One slot per member of this role, or a single "open" slot if none yet. */
function sideSlots(def: RoleDef, byRole: ByRole): Slot[] {
  const list = byRole.get(def.role) ?? [];
  return list.length ? list.map((m, i) => filled(def, m, i)) : [openSlot(def)];
}

/** Zip two role lists into partner rows across the aisle. */
function zipPairs(left: RoleDef, right: RoleDef, byRole: ByRole): Pair[] {
  const L = sideSlots(left, byRole);
  const R = sideSlots(right, byRole);
  const rows: Pair[] = [];
  for (let i = 0; i < Math.max(L.length, R.length); i++) {
    rows.push({ left: L[i], right: R[i] });
  }
  return rows;
}

export default function EntouragePage() {
  const [members, setMembers] = useState<EntourageMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Paint the body to match the light board, restore it on unmount.
  useEffect(() => {
    const body = document.body;
    const prevBg = body.style.background;
    body.style.background = '#c9d0a0';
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

  const [editable, setEditable] = useState(false);
  const [saveNote, setSaveNote] = useState<string | null>(null);

  // Logged-in admins can rearrange; the public view is read-only.
  useEffect(() => {
    fetchSession()
      .then((s) => setEditable(s.authenticated))
      .catch(() => setEditable(false));
  }, []);

  // Swap two people of the same role, then persist the new order. Partners
  // line up by position, so a swap changes who stands across the aisle.
  const onSwap = (role: string, fromId: string, toId: string) => {
    if (!members) return;
    const roleList = members.filter((m) => m.role === role);
    const ia = roleList.findIndex((m) => m.id === fromId);
    const ib = roleList.findIndex((m) => m.id === toId);
    if (ia < 0 || ib < 0 || ia === ib) return;
    [roleList[ia], roleList[ib]] = [roleList[ib], roleList[ia]];
    setMembers([...members.filter((m) => m.role !== role), ...roleList]);
    api
      .reorderEntourage(roleList.map((m) => m.id))
      .then(() => setSaveNote(null))
      .catch(() => setSaveNote('Could not save the new pairing — please retry.'));
  };

  // The couple aren't guests — they stand at the altar, from the config.
  const groomSlot: Slot = { key: 'groom', tag: 'Groom', icon: '🤵‍♂️', name: WEDDING.groom, id: null };
  const brideSlot: Slot = { key: 'bride', tag: 'Bride', icon: '👰🏻', name: WEDDING.bride, id: null };

  return (
    <div className="ent8">
      <style>{CSS}</style>

      <header className="ent8-head">
        <h1 className="ent8-title">The Entourage</h1>
        <div className="ent8-flourish" aria-hidden="true">
          <svg viewBox="0 0 128 20" fill="none" stroke="currentColor">
            <line x1="20" y1="10" x2="108" y2="10" strokeWidth="1" opacity="0.45" />
            <g fill="currentColor" stroke="none">
              <ellipse cx="50" cy="7" rx="5" ry="2" transform="rotate(-25 50 7)" />
              <ellipse cx="50" cy="13" rx="5" ry="2" transform="rotate(25 50 13)" />
              <ellipse cx="78" cy="7" rx="5" ry="2" transform="rotate(25 78 7)" />
              <ellipse cx="78" cy="13" rx="5" ry="2" transform="rotate(-25 78 13)" />
            </g>
            <circle cx="64" cy="10" r="2.6" fill="#b49558" stroke="none" />
          </svg>
        </div>
        <p className="ent8-sub">
          {WEDDING.groom} &amp; {WEDDING.bride} — {WEDDING.dateLabel}
        </p>
        {editable && (
          <p className="ent8-hint">✎ Drag a person onto their partner to set the pairing</p>
        )}
        <a className="ent8-print" href="/entourage/print">
          🖨 Printable card
        </a>
      </header>

      <BoardCtx.Provider value={{ editable, onSwap }}>
        <main className="ent8-aisle">
          <div className="ent8-altar">
            <p className="ent8-altar-label">⛪ At the Altar</p>
            <PairHeads left={{ icon: '🤵‍♂️', role: 'Groom' }} right={{ icon: '👰🏻', role: 'Bride' }} />
            <PairRow left={groomSlot} right={brideSlot} big />
          </div>

          {error && <p className="ent8-note">⚠ {error}</p>}
          {saveNote && <p className="ent8-note">⚠ {saveNote}</p>}
          {!members && !error && <p className="ent8-note">Loading entourage…</p>}

          {members && (
            <>
              <PairGroup title="Of Honor" left={OF_HONOR.left} right={OF_HONOR.right} byRole={byRole} />
              <PairGroup
                title="Principal Sponsors"
                left={PRINCIPAL.left}
                right={PRINCIPAL.right}
                byRole={byRole}
              />
              <PairGroup title="The Abay" left={ABAY.left} right={ABAY.right} byRole={byRole} />
              <PairGroup
                title="Flower Girl & Boy"
                left={FLOWERS.left}
                right={FLOWERS.right}
                byRole={byRole}
              />
            </>
          )}
        </main>
      </BoardCtx.Provider>

      <footer className="ent8-foot">
        {WEDDING.venueName} · {WEDDING.dayLabel}
      </footer>
    </div>
  );
}

/** The role label pill (shown once per column, not per person). */
function RoleTag({ def }: { def: { icon: string; role: string } }) {
  return (
    <span className="ent8-tag">
      <span className="ent8-emoji" aria-hidden="true">
        {def.icon}
      </span>
      {def.role}
    </span>
  );
}

/** One column header row: a role tag over each side of the aisle. */
function PairHeads({
  left,
  right,
}: {
  left: { icon: string; role: string };
  right: { icon: string; role: string };
}) {
  return (
    <div className="ent8-prow is-heads">
      <div className="ent8-col">
        <RoleTag def={left} />
      </div>
      <div className="ent8-link" aria-hidden="true" />
      <div className="ent8-col">
        <RoleTag def={right} />
      </div>
    </div>
  );
}

/** A full paired group: title, one header per column, then aligned rows. */
function PairGroup({
  title,
  left,
  right,
  byRole,
}: {
  title: string;
  left: RoleDef;
  right: RoleDef;
  byRole: ByRole;
}) {
  const rows = zipPairs(left, right, byRole);
  return (
    <section className="ent8-sec">
      <p className="ent8-sec-label">{title}</p>
      <PairHeads left={left} right={right} />
      {rows.map((r, i) => (
        <PairRow key={`${title}-${i}`} left={r.left} right={r.right} />
      ))}
    </section>
  );
}

/** A pair of partners across the aisle, linked by the pairing knot. */
function PairRow({ left, right, big }: { left?: Slot; right?: Slot; big?: boolean }) {
  const linked = Boolean(left && right);
  return (
    <div className={`ent8-prow${big ? ' is-big' : ''}${linked ? ' is-linked' : ''}`}>
      <div className="ent8-col">{left && <PersonCell slot={left} big={big} />}</div>
      <div className="ent8-link">
        {linked && <span className="ent8-knot" aria-hidden="true" />}
      </div>
      <div className="ent8-col">{right && <PersonCell slot={right} big={big} />}</div>
    </div>
  );
}

/** One person: the 8-bit figure over a name, draggable when editing. */
function PersonCell({ slot, big }: { slot: Slot; big?: boolean }) {
  const { editable, onSwap } = useContext(BoardCtx);
  const canDrag = editable && slot.id !== null;

  const onDragStart = (e: ReactDragEvent) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ role: slot.tag, id: slot.id }));
    e.dataTransfer.effectAllowed = 'move';
  };
  const onDragOver = (e: ReactDragEvent) => {
    if (canDrag) e.preventDefault();
  };
  const onDrop = (e: ReactDragEvent) => {
    const toId = slot.id;
    if (!canDrag || toId === null) return;
    e.preventDefault();
    try {
      const data = JSON.parse(e.dataTransfer.getData('text/plain')) as { role: string; id: string };
      if (data.role === slot.tag && data.id && data.id !== toId) {
        onSwap(slot.tag, data.id, toId);
      }
    } catch {
      // ignore malformed drops
    }
  };

  return (
    <div
      className={`ent8-cell${slot.name ? '' : ' is-open'}${big ? ' is-altar' : ''}${
        canDrag ? ' is-draggable' : ''
      }`}
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <span className="ent8-figbox">
        <span aria-hidden="true">
          <PixelPerson role={slot.tag} />
        </span>
        {slot.carries && (
          <span
            className="ent8-carry"
            title={`Carries the ${slot.carries === 'ring' ? 'ring' : 'bible'}`}
          >
            <span aria-hidden="true">{CARRY[slot.carries].icon}</span>
          </span>
        )}
      </span>
      <span className="ent8-name">{slot.name ?? '＋ add name'}</span>
      {slot.carries && <span className="ent8-carry-label">{CARRY[slot.carries].label}</span>}
    </div>
  );
}

// ---- 8-bit people -------------------------------------------------------
// Each role gets its own little figure. A body template is an 8-wide pixel
// grid of letters (H hair, f skin, E eye, B outfit, A accent/shirt, s shoes;
// '.' transparent); a per-role spec picks the body, colours and a held prop.
type Body = 'adultM' | 'adultF' | 'childM' | 'childF';

const BODIES: Record<Body, string[]> = {
  adultM: [
    '..HHHH..',
    '.HHHHHH.',
    '.HffffH.',
    '.fEffEf.',
    '..ffff..',
    '...ff...',
    '.BBBBBB.',
    'BBAAAABB',
    'BBAAAABB',
    'BBBBBBBB',
    '.BB..BB.',
    '.ss..ss.',
  ],
  adultF: [
    '..HHHH..',
    '.HHHHHH.',
    'HHffffHH',
    '.fEffEf.',
    'HHffffHH',
    '...ff...',
    '..BBBB..',
    '.BBBBBB.',
    '.BBBBBB.',
    'BBBBBBBB',
    'BBBBBBBB',
    '.ss..ss.',
  ],
  childM: [
    '..HHHH..',
    '.HHHHHH.',
    '.HffffH.',
    '.fEffEf.',
    '..ffff..',
    '..BBBB..',
    '.BBBBBB.',
    '.BBBBBB.',
    '.BB..BB.',
    '.s....s.',
  ],
  childF: [
    '..HHHH..',
    '.HHHHHH.',
    'HHffffHH',
    '.fEffEf.',
    'HHffffHH',
    '..BBBB..',
    '.BBBBBB.',
    'BBBBBBBB',
    'BBBBBBBB',
    '.s....s.',
  ],
};

type Prop =
  | 'tie'
  | 'bowtie'
  | 'bouquet'
  | 'candle'
  | 'veil'
  | 'cord'
  | 'book'
  | 'ring'
  | 'coin'
  | 'flower'
  | 'veilHead';

interface SpriteSpec {
  body: Body;
  /** Outfit (B) colour. */
  outfit: string;
  /** Accent/shirt (A) colour; defaults to a light shirt. */
  accent?: string;
  /** Hair colour; defaults to dark. Grey marks the elder sponsors. */
  hair?: string;
  prop?: Prop;
}

const GREY_HAIR = '#b7b2a6';
const ROLE_SPEC: Record<string, SpriteSpec> = {
  Groom: { body: 'adultM', outfit: '#2f3a2c', accent: '#eef2e9', prop: 'bowtie' },
  Bride: { body: 'adultF', outfit: '#f6f5ee', prop: 'veilHead' },
  'Best Man': { body: 'adultM', outfit: '#2f3a2c', accent: '#eef2e9', prop: 'tie' },
  'Maid of Honor': { body: 'adultF', outfit: '#3f7d6b', prop: 'bouquet' },
  Groomsman: { body: 'adultM', outfit: '#44512f', accent: '#eef2e9', prop: 'tie' },
  Bridesmaid: { body: 'adultF', outfit: '#7d9a72', prop: 'bouquet' },
  Ninong: { body: 'adultM', outfit: '#e7e0cd', accent: '#d7cbb0', hair: GREY_HAIR },
  Ninang: { body: 'adultF', outfit: '#a9863c', hair: GREY_HAIR },
  Candle: { body: 'adultM', outfit: '#5b7452', accent: '#eef2e9', prop: 'candle' },
  Veil: { body: 'adultF', outfit: '#5b7452', prop: 'veil' },
  Cord: { body: 'adultM', outfit: '#5b7452', accent: '#eef2e9', prop: 'cord' },
  'Flower Girl': { body: 'childF', outfit: '#7d9a72', prop: 'flower' },
  'Flower Boy': { body: 'childM', outfit: '#44512f', prop: 'flower' },
};
const DEFAULT_SPEC: SpriteSpec = { body: 'adultM', outfit: '#2f3a2c', accent: '#eef2e9' };

function px(x: number, y: number, c: string): ReactElement {
  return <rect key={`p-${x}-${y}-${c}`} x={x} y={y} width={1} height={1} fill={c} />;
}

/** The held-item pixels for a prop, anchored at the figure's chest row aY. */
function propRects(prop: Prop, aY: number): ReactElement[] {
  switch (prop) {
    case 'tie':
      return [px(3, aY, '#a9863c'), px(4, aY, '#a9863c'), px(3, aY + 1, '#a9863c')];
    case 'bowtie':
      return [px(3, aY - 1, '#a9863c'), px(4, aY - 1, '#a9863c')];
    case 'bouquet':
      return [px(1, aY + 1, '#d98fae'), px(1, aY + 2, '#6f8f4f'), px(2, aY + 2, '#6f8f4f')];
    case 'candle':
      return [px(4, aY - 2, '#f4a83c'), px(4, aY - 1, '#f6f0e2'), px(4, aY, '#f6f0e2')];
    case 'veil':
      return [px(2, aY, '#ffffff'), px(3, aY, '#ffffff'), px(4, aY, '#ffffff'), px(5, aY, '#ffffff')];
    case 'cord':
      return [px(2, aY, '#a9863c'), px(5, aY, '#a9863c'), px(3, aY + 1, '#a9863c'), px(4, aY + 1, '#a9863c')];
    case 'book':
      return [px(3, aY + 1, '#8a5a36'), px(4, aY + 1, '#f3efe3'), px(5, aY + 1, '#8a5a36')];
    case 'ring':
      return [px(3, aY, '#efe6d2'), px(4, aY, '#efe6d2'), px(5, aY, '#efe6d2'), px(4, aY - 1, '#d9b34a')];
    case 'coin':
      return [px(4, aY, '#d9b34a')];
    case 'flower':
      return [px(1, aY, '#d98fae'), px(6, aY, '#6f8f4f')];
    case 'veilHead':
      return [px(0, 3, '#ffffff'), px(7, 3, '#ffffff'), px(0, 4, '#eef0ea'), px(7, 4, '#eef0ea')];
    default:
      return [];
  }
}

function PixelPerson({ role }: { role: string }) {
  const spec = ROLE_SPEC[role] ?? DEFAULT_SPEC;
  const rows = BODIES[spec.body];
  const colors: Record<string, string> = {
    H: spec.hair ?? '#3b2f2a',
    f: '#f0c79a',
    E: '#2a2320',
    B: spec.outfit,
    A: spec.accent ?? '#eef2e9',
    s: '#2b2b26',
  };
  const rects: ReactElement[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.') {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) w++;
      rects.push(<rect key={`${y}-${x}`} x={x} y={y} width={w} height={1} fill={colors[ch]} />);
      x += w;
    }
  });
  if (spec.prop) {
    const aY = spec.body.startsWith('child') ? rows.length - 4 : rows.length - 5;
    rects.push(...propRects(spec.prop, aY));
  }
  return (
    <svg
      className="ent8-person"
      viewBox={`0 0 8 ${rows.length}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Montserrat:wght@400;500;600&display=swap');

.ent8 {
  /* Elegant garden-wedding type: a romantic serif + a clean sans for labels. */
  --serif: 'Cormorant Garamond', Georgia, 'Times New Roman', serif;
  --sans: 'Montserrat', system-ui, -apple-system, sans-serif;
  /* Soft garden palette — foliage greens, cream, a touch of antique gold. */
  --ink: #3b5236;          /* deep foliage green for headings */
  --sage-deep: #5f7a56;
  --sage-mid: #cfe0c3;
  --chip: #eef3e4;         /* soft chip fill for role tags */
  --chip-edge: #cdddbd;
  --mint: #4f6b47;         /* chip text */
  --gold: #b49558;         /* antique-gold accents (pairing thread) */
  --muted: #8a9179;
  min-height: 100vh;
  padding: 40px 16px 60px;
  font-family: var(--serif);
  color: #3a4a33;
  background:
    linear-gradient(180deg, #f6f8ee 0, #eef3e2 130px, #dbe2bf 330px, #cbd2a1 560px, #c9d0a0 760px);
  background-color: #c9d0a0;
  overflow-x: hidden;
}

/* ---- Header ---- */
.ent8-head { text-align: center; margin-bottom: 30px; }
.ent8-title {
  margin: 0;
  font-family: var(--serif);
  font-weight: 600;
  font-style: italic;
  font-size: clamp(38px, 9vw, 60px);
  line-height: 1.05;
  color: var(--ink);
  letter-spacing: 0.5px;
}
/* A small botanical sprig under the title. */
.ent8-flourish {
  display: flex;
  justify-content: center;
  margin: 14px 0 2px;
  color: var(--sage-deep);
}
.ent8-flourish svg { width: 128px; height: 20px; }
.ent8-sub {
  margin: 10px 0 0;
  font-family: var(--sans);
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 3px;
  text-transform: uppercase;
  color: var(--muted);
}
.ent8-hint {
  margin: 14px 0 0;
  font-family: var(--sans);
  font-size: 11px;
  font-style: italic;
  letter-spacing: 0.3px;
  color: var(--sage-deep);
}
.ent8-print {
  display: inline-block;
  margin: 14px 0 0;
  font-family: var(--sans);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.5px;
  color: var(--mint);
  text-decoration: none;
  border: 1px solid var(--chip-edge);
  background: var(--chip);
  border-radius: 999px;
  padding: 6px 14px;
}
.ent8-print:hover { border-color: var(--gold); color: var(--gold); }

/* ---- Garden aisle: a drawn garden scene up top, continuing as a stone
   runner on lawn for however many rows follow ---- */
.ent8-aisle {
  position: relative;
  max-width: 560px;
  margin: 0 auto;
  padding-top: 54px;   /* drops the couple under the arch */
  --aisle: 46px;       /* width of the centre column that holds the pairing link */
  /* The garden path itself — a seamless slice repeated the whole height, so it
     runs unbroken however many rows follow (no fade, no cut). */
  background-color: #c9d0a0;
  background-image: url(${pathTile});
  background-repeat: repeat-y;
  background-position: top center;
  background-size: 100% auto;
}
/* The pergola arch + platform caps the top, where the couple stand. Its base is
   path meeting the tiled path below, so there is no visible seam. */
.ent8-aisle::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  aspect-ratio: 864 / 300;
  background: url(${archBg}) top center / 100% 100% no-repeat;
  z-index: 0;
  pointer-events: none;
}
.ent8-altar,
.ent8-sec,
.ent8-note { position: relative; z-index: 1; }

.ent8-note {
  text-align: center;
  font-family: var(--sans);
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
  margin: 8px 0 26px;
}

/* Altar — the couple stand at the front. */
.ent8-altar { text-align: center; margin-bottom: 30px; }
/* Section signs — a centred pill so the label reads clearly over the path. */
.ent8-altar-label,
.ent8-sec-label {
  width: max-content;
  max-width: 88%;
  margin: 0 auto 16px;
  padding: 5px 15px;
  font-family: var(--sans);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 2.5px;
  text-transform: uppercase;
  color: #35472d;
  background: rgba(247, 250, 239, 0.88);
  border: 1px solid rgba(110, 132, 84, 0.3);
  border-radius: 999px;
  box-shadow: 0 1px 3px rgba(60, 70, 45, 0.14);
}

/* A section and its centred label. */
.ent8-sec { margin-bottom: 28px; }

/* ---- The pairing grid: left column | pairing link | right column ---- */
.ent8-prow {
  --fig: 58px;          /* fixed figure-row height so partners line up */
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 1fr var(--aisle) 1fr;
  align-items: start;
  margin-bottom: 12px;
}
.ent8-prow.is-big { --fig: 74px; }
/* The role headers sit just above the first figures. */
.ent8-prow.is-heads { align-items: end; margin-bottom: 8px; }
.ent8-col { display: flex; justify-content: center; align-items: flex-start; min-width: 0; }

/* The pairing link: a dashed thread across the aisle with a gold knot. */
.ent8-link {
  height: var(--fig);
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}
.ent8-prow.is-linked .ent8-link::before {
  content: '';
  position: absolute;
  top: 50%;
  left: -12px;
  right: -12px;
  border-top: 1px dashed var(--gold);
  opacity: 0.8;
  transform: translateY(-0.5px);
}
/* A little round bud ties each pair together. */
.ent8-knot {
  position: relative;
  z-index: 1;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #d8c07e, var(--gold));
  box-shadow: 0 0 0 4px #ecf2e2, 0 1px 2px rgba(60, 70, 45, 0.25);
}

/* ---- One person: figure over a name ---- */
.ent8-cell {
  width: clamp(102px, 32vw, 132px);
  max-width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.ent8-cell.is-draggable { cursor: grab; }
.ent8-cell.is-draggable:active { cursor: grabbing; }
.ent8-cell.is-draggable .ent8-person { transition: transform 80ms steps(2); }
.ent8-cell.is-draggable:hover .ent8-person { transform: translateY(-2px); }
.ent8-cell.is-open .ent8-name { color: var(--muted); }
.ent8-cell.is-open .ent8-person { opacity: 0.35; }

.ent8-figbox {
  position: relative;
  height: var(--fig, 58px);
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
/* A little badge pinned to the figure — "this person carries the ring/bible". */
.ent8-carry {
  position: absolute;
  top: 0;
  right: 50%;
  transform: translateX(26px);
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #fbf7ea;
  border: 1.5px solid var(--gold);
  box-shadow: 0 1px 2px rgba(60, 70, 45, 0.2);
}
.ent8-carry span { font-size: 12px; line-height: 1; }
.ent8-cell.is-altar .ent8-carry { transform: translateX(32px); }
.ent8-carry-label {
  margin-top: 3px;
  font-family: var(--sans);
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.6px;
  text-transform: uppercase;
  color: var(--gold);
}
.ent8-person {
  width: clamp(30px, 10vw, 40px);
  height: auto;
  image-rendering: pixelated;
  filter: drop-shadow(1px 2px 0 rgba(47, 58, 44, 0.12));
}
.ent8-cell.is-altar .ent8-figbox { height: 74px; }
.ent8-cell.is-altar .ent8-person { width: clamp(38px, 12vw, 50px); }
.ent8-name {
  margin-top: 7px;
  font-family: var(--serif);
  font-size: 16px;
  font-weight: 600;
  line-height: 1.25;
  color: #32432d;
  word-break: break-word;
  hyphens: auto;
  /* Soft white halo so names stay legible over the garden. */
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.95), 0 0 7px rgba(255, 255, 255, 0.85);
}

/* ---- Role tag: a soft garden chip (one per column, never per person) ---- */
.ent8-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--sans);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 1.2px;
  text-transform: uppercase;
  line-height: 1.4;
  padding: 5px 11px;
  text-align: center;
  background: var(--chip);
  color: var(--mint);
  border: 1px solid var(--chip-edge);
  border-radius: 999px;
  max-width: 100%;
}
.ent8-emoji {
  font-size: 12px;
  line-height: 1;
  font-family: 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif;
}

/* ---- Footer ---- */
.ent8-foot {
  margin-top: 40px;
  text-align: center;
  font-family: var(--sans);
  font-size: 11px;
  color: var(--muted);
  letter-spacing: 2px;
  text-transform: uppercase;
}

@media (prefers-reduced-motion: reduce) {
  .ent8-cell .ent8-person { transition: none; }
}
@media (max-width: 480px) {
  .ent8-aisle { --aisle: 30px; }
  .ent8-prow.is-linked .ent8-link::before { left: -7px; right: -7px; }
  .ent8-tag { font-size: 9px; letter-spacing: 0.8px; padding: 4px 8px; }
  .ent8-name { font-size: 14px; }
}
`;
