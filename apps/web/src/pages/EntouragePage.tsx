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
// Secondary sponsors come as a pair per role (e.g. two for the Candle).
const SECONDARY: RoleDef[] = [
  { icon: '🕯️', role: 'Candle' },
  { icon: '🤍', role: 'Veil' },
  { icon: '🪢', role: 'Cord' },
];
// Bearers walk down the middle of the aisle together.
const BEARERS: RoleDef[] = [
  { icon: '📖', role: 'Bible Bearer' },
  { icon: '💍', role: 'Ring Bearer' },
  { icon: '🪙', role: 'Coin Bearer' },
];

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
  return { key: `${def.role}-${m.id}-${i}`, tag: def.role, icon: def.icon, name: m.name, id: m.id };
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

/** Pair a single role's own members two-by-two across the aisle. */
function withinPairs(def: RoleDef, byRole: ByRole): Pair[] {
  const list = byRole.get(def.role) ?? [];
  if (!list.length) return [{ left: openSlot(def, 'l'), right: openSlot(def, 'r') }];
  const rows: Pair[] = [];
  for (let i = 0; i < list.length; i += 2) {
    rows.push({
      left: filled(def, list[i], i),
      right: list[i + 1] ? filled(def, list[i + 1], i + 1) : undefined,
    });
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
        <p className="ent8-sub">
          {WEDDING.groom} &amp; {WEDDING.bride} — {WEDDING.dateLabel}
        </p>
        {editable && (
          <p className="ent8-hint">✎ Drag a person onto their partner to set the pairing</p>
        )}
      </header>

      <BoardCtx.Provider value={{ editable, onSwap }}>
        <main className="ent8-aisle">
          <div className="ent8-altar">
            <p className="ent8-altar-label">⛪ At the Altar</p>
            <div className="ent8-crow">
              <SlotCard slot={groomSlot} altar />
              <SlotCard slot={brideSlot} altar />
            </div>
          </div>

          {error && <p className="ent8-note">⚠ {error}</p>}
          {saveNote && <p className="ent8-note">⚠ {saveNote}</p>}
          {!members && !error && <p className="ent8-note">Loading entourage…</p>}

          {members && (
            <>
              <PairSection
                title="Of Honor"
                rows={zipPairs(OF_HONOR.left, OF_HONOR.right, byRole)}
              />
              <PairSection
                title="Principal Sponsors"
                rows={zipPairs(PRINCIPAL.left, PRINCIPAL.right, byRole)}
              />
              <section className="ent8-sec">
                <p className="ent8-sec-label">Secondary Sponsors</p>
                {SECONDARY.flatMap((def) =>
                  withinPairs(def, byRole).map((r, i) => (
                    <PairRow key={`${def.role}-${i}`} left={r.left} right={r.right} />
                  )),
                )}
              </section>
              <PairSection
                title="The Abay"
                rows={zipPairs(ABAY.left, ABAY.right, byRole)}
              />
              <section className="ent8-sec">
                <p className="ent8-sec-label">Bearers</p>
                <CenterRow slots={BEARERS.flatMap((def) => sideSlots(def, byRole))} />
              </section>
              <PairSection
                title="Flower Girl & Boy"
                rows={zipPairs(FLOWERS.left, FLOWERS.right, byRole)}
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

function PairSection({ title, rows }: { title: string; rows: Pair[] }) {
  return (
    <section className="ent8-sec">
      <p className="ent8-sec-label">{title}</p>
      {rows.map((r, i) => (
        <PairRow key={`${title}-${i}`} left={r.left} right={r.right} />
      ))}
    </section>
  );
}

function PairRow({ left, right }: { left?: Slot; right?: Slot }) {
  return (
    <div className="ent8-prow">
      <div className="ent8-cell ent8-cell-l">{left && <SlotCard slot={left} />}</div>
      <div className="ent8-aisle-gap" aria-hidden="true" />
      <div className="ent8-cell ent8-cell-r">{right && <SlotCard slot={right} />}</div>
    </div>
  );
}

function CenterRow({ slots }: { slots: Slot[] }) {
  return (
    <div className="ent8-crow">
      {slots.map((slot) => (
        <SlotCard key={slot.key} slot={slot} />
      ))}
    </div>
  );
}

function SlotCard({ slot, altar }: { slot: Slot; altar?: boolean }) {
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
      const data = JSON.parse(e.dataTransfer.getData('text/plain')) as {
        role: string;
        id: string;
      };
      if (data.role === slot.tag && data.id && data.id !== toId) {
        onSwap(slot.tag, data.id, toId);
      }
    } catch {
      // ignore malformed drops
    }
  };

  return (
    <div
      className={`ent8-slot${slot.name ? '' : ' is-open'}${altar ? ' is-altar' : ''}${
        canDrag ? ' is-draggable' : ''
      }`}
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <span className="ent8-slot-tag">
        <span className="ent8-slot-emoji" aria-hidden="true">{slot.icon}</span>
        {slot.tag}
      </span>
      <span className="ent8-slot-icon" aria-hidden="true">
        <PixelPerson role={slot.tag} />
      </span>
      <span className="ent8-slot-label">{slot.name ?? '＋ add name'}</span>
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
  'Bible Bearer': { body: 'childM', outfit: '#3f7d6b', prop: 'book' },
  'Ring Bearer': { body: 'childM', outfit: '#44512f', prop: 'ring' },
  'Coin Bearer': { body: 'childM', outfit: '#7d9a72', prop: 'coin' },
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
.ent8-hint {
  margin: 16px 0 0;
  font-size: 8px;
  line-height: 1.7;
  letter-spacing: 1px;
  color: var(--sage-deep);
}

/* ---- Church aisle ---- */
.ent8-aisle {
  position: relative;
  max-width: 680px;
  margin: 0 auto;
  --aisle: 52px;
}
/* The carpet runner down the centre of the aisle. */
.ent8-aisle::before {
  content: '';
  position: absolute;
  top: 74px;
  bottom: 40px;
  left: 50%;
  width: 46px;
  transform: translateX(-50%);
  background: repeating-linear-gradient(0deg, #e6efe0 0 9px, #dbe8d2 9px 18px);
  border-left: 3px solid #cdddc5;
  border-right: 3px solid #cdddc5;
  z-index: 0;
}
.ent8-altar,
.ent8-sec,
.ent8-prow,
.ent8-crow,
.ent8-note { position: relative; z-index: 1; }

.ent8-note {
  text-align: center;
  font-size: 9px;
  line-height: 1.8;
  color: var(--muted);
  margin: 8px 0 26px;
}

/* Altar — the couple stand at the front. */
.ent8-altar { text-align: center; margin-bottom: 30px; }
.ent8-altar-label {
  font-size: 9px;
  letter-spacing: 2px;
  color: var(--sage-deep);
  margin: 0 0 14px;
}

/* A section and its centred label. */
.ent8-sec { margin-bottom: 22px; }
.ent8-sec-label {
  text-align: center;
  font-size: 9px;
  letter-spacing: 2px;
  color: var(--muted);
  margin: 0 0 14px;
}

/* Partners across the aisle — groom's side left, bride's side right. */
.ent8-prow {
  display: grid;
  grid-template-columns: 1fr var(--aisle) 1fr;
  align-items: center;
  margin-bottom: 14px;
}
.ent8-cell { display: flex; }
.ent8-cell-l { justify-content: flex-end; }
.ent8-cell-r { justify-content: flex-start; }

/* A centred row (couple, bearers) standing on the carpet. */
.ent8-crow {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
}

/* ---- Slot: no tile — just the figure with its label, on the aisle ---- */
.ent8-slot {
  position: relative;
  width: clamp(96px, 28vw, 116px);
  padding: 2px 4px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  text-align: center;
  background: none;
  border: none;
  color: #37432f;
}
.ent8-slot.is-draggable { cursor: grab; }
.ent8-slot.is-draggable:active { cursor: grabbing; }
.ent8-slot.is-draggable .ent8-person { transition: transform 80ms steps(2); }
.ent8-slot.is-draggable:hover .ent8-person { transform: translateY(-2px); }

/* An unfilled role reads as a faded figure waiting for a name. */
.ent8-slot.is-open { color: var(--muted); }
.ent8-slot.is-open .ent8-person { opacity: 0.35; }
.ent8-slot.is-open .ent8-slot-tag { background: #dce7d4; color: var(--sage-deep); }

.ent8-slot-tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 7px;
  letter-spacing: 0.5px;
  padding: 3px 6px;
  white-space: nowrap;
  background: var(--ink);
  color: var(--mint);
}
.ent8-slot-emoji {
  font-size: 10px;
  line-height: 1;
  /* Emoji render in their own colour; keep them off the pixel font metrics. */
  font-family: 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji', sans-serif;
}
.ent8-slot-icon {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  min-height: 52px;
}
.ent8-person {
  width: clamp(30px, 10vw, 40px);
  height: auto;
  image-rendering: pixelated;
  filter: drop-shadow(1px 2px 0 rgba(47, 58, 44, 0.12));
}
.ent8-slot.is-altar .ent8-person { width: clamp(38px, 12vw, 50px); }
.ent8-slot-label {
  font-size: 8px;
  line-height: 1.5;
  color: inherit;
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
  .ent8-aisle { --aisle: 18px; }
  .ent8-aisle::before { width: 16px; }
  .ent8-crow { gap: 10px; }
}
`;
