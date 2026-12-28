import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import type { EntourageMember } from '../types';
import { WEDDING } from '../wedding';

/**
 * A print-friendly "card" version of the entourage board — a classic wedding
 * program laid out on an A5 page. No pixel art or heavy background: clean serif
 * typography in the garden palette so it reads well on paper and saves as a
 * tidy PDF. Styles are scoped under `.prg` and the toolbar is hidden in print.
 *
 * Route: /entourage/print
 */

interface RoleRef {
  role: string;
  icon: string;
}
interface Section {
  title: string;
  left: RoleRef;
  right: RoleRef;
}

// Mirror of the board's groupings; `role` must match the API classifier output.
const SECTIONS: Section[] = [
  {
    title: 'Of Honor',
    left: { role: 'Best Man', icon: '🤵‍♂️' },
    right: { role: 'Maid of Honor', icon: '👰🏻' },
  },
  {
    title: 'Principal Sponsors',
    left: { role: 'Ninong', icon: '🍷' },
    right: { role: 'Ninang', icon: '🎀' },
  },
  {
    title: 'The Abay',
    left: { role: 'Groomsman', icon: '🤵' },
    right: { role: 'Bridesmaid', icon: '💐' },
  },
  {
    title: 'Flower Girl & Boy',
    left: { role: 'Flower Boy', icon: '🌼' },
    right: { role: 'Flower Girl', icon: '🌸' },
  },
];

const CARRY: Record<'ring' | 'bible', string> = {
  ring: 'Ring Bearer',
  bible: 'Bible Bearer',
};

type Row = { left?: EntourageMember; right?: EntourageMember };

function rowsFor(section: Section, byRole: Map<string, EntourageMember[]>): Row[] {
  const L = byRole.get(section.left.role) ?? [];
  const R = byRole.get(section.right.role) ?? [];
  const rows: Row[] = [];
  for (let i = 0; i < Math.max(L.length, R.length); i++) {
    rows.push({ left: L[i], right: R[i] });
  }
  return rows;
}

function Name({ m }: { m?: EntourageMember }) {
  if (!m) return <span className="prg-name prg-empty">—</span>;
  return (
    <span className="prg-name">
      {m.name}
      {m.carries && <span className="prg-carry"> · {CARRY[m.carries]}</span>}
    </span>
  );
}

export default function PrintEntouragePage() {
  const [members, setMembers] = useState<EntourageMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `${WEDDING.groom} & ${WEDDING.bride} — Entourage (Printable)`;
    const prev = document.body.style.background;
    document.body.style.background = '#e9e7df';
    return () => {
      document.body.style.background = prev;
    };
  }, []);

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

  const byRole = new Map<string, EntourageMember[]>();
  (members ?? []).forEach((m) => {
    const list = byRole.get(m.role) ?? [];
    list.push(m);
    byRole.set(m.role, list);
  });

  const sections = SECTIONS.map((s) => ({ s, rows: rowsFor(s, byRole) })).filter(
    (x) => x.rows.length > 0,
  );

  const sprig = (
    <svg className="prg-sprig" viewBox="0 0 120 20" aria-hidden="true">
      <path
        d="M10 10 H46 M74 10 H110"
        stroke="#b49558"
        strokeWidth="1"
        fill="none"
      />
      <circle cx="60" cy="10" r="3.2" fill="#b49558" />
      <path d="M52 10 q4 -6 8 0 q-4 6 -8 0Z" fill="#8aa06f" />
      <path d="M68 10 q-4 -6 -8 0 q4 6 8 0Z" fill="#8aa06f" />
    </svg>
  );

  return (
    <div className="prg">
      <style>{CSS}</style>

      <div className="prg-toolbar">
        <Link className="prg-tbtn ghost" to="/entourage">
          ‹ Back to the board
        </Link>
        <button className="prg-tbtn" onClick={() => window.print()}>
          🖨 Print / Save as PDF
        </button>
      </div>

      <article className="prg-card">
        <header className="prg-head">
          <p className="prg-eyebrow">The Wedding of</p>
          <h1 className="prg-couple">
            {WEDDING.groom} <span className="prg-amp">&amp;</span> {WEDDING.bride}
          </h1>
          <p className="prg-date">
            {WEDDING.dayLabel}, {WEDDING.dateLabel}
          </p>
          {sprig}
          <h2 className="prg-title">The Entourage</h2>
        </header>

        <div className="prg-altar">
          <span className="prg-altar-label">At the Altar</span>
          <span className="prg-altar-names">
            {WEDDING.groom} &amp; {WEDDING.bride}
          </span>
        </div>

        {error && !members && (
          <p className="prg-msg">Could not load the entourage ({error}).</p>
        )}
        {!error && !members && <p className="prg-msg">Loading…</p>}
        {members && sections.length === 0 && (
          <p className="prg-msg">No entourage members have been added yet.</p>
        )}

        {sections.map(({ s, rows }) => (
          <section className="prg-sec" key={s.title}>
            <h3 className="prg-sec-title">{s.title}</h3>
            <div className="prg-roles">
              <span>
                {s.left.icon} {s.left.role}
              </span>
              <span>
                {s.right.role} {s.right.icon}
              </span>
            </div>
            <ul className="prg-pairs">
              {rows.map((r, i) => (
                <li className="prg-pair" key={i}>
                  <Name m={r.left} />
                  <span className="prg-dot" aria-hidden="true" />
                  <Name m={r.right} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        <footer className="prg-foot">
          <span>{WEDDING.venueName}</span>
          <span className="prg-foot-dot">·</span>
          <span>{WEDDING.dateLabel}</span>
        </footer>
      </article>
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,500&family=Montserrat:wght@400;500;600&display=swap');

.prg {
  --serif: 'Cormorant Garamond', Georgia, serif;
  --sans: 'Montserrat', system-ui, sans-serif;
  --ink: #35472d;
  --sage: #5f7a56;
  --gold: #b49558;
  --muted: #8a9179;
  min-height: 100vh;
  padding: 24px 16px 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
}

/* ---- Screen-only toolbar ---- */
.prg-toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
}
.prg-tbtn {
  font-family: var(--sans);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.3px;
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid var(--gold);
  background: var(--gold);
  color: #fff;
  cursor: pointer;
  text-decoration: none;
}
.prg-tbtn.ghost {
  background: #fff;
  color: var(--sage);
  border-color: #cdddbd;
}

/* ---- The card (A5) ---- */
.prg-card {
  width: 148mm;
  min-height: 210mm;
  box-sizing: border-box;
  padding: 16mm 15mm 14mm;
  background: #fbfaf4;
  color: var(--ink);
  font-family: var(--serif);
  border: 1px solid #e4e7d6;
  box-shadow: 0 10px 30px rgba(60, 70, 45, 0.16);
  position: relative;
}
/* A hairline botanical frame. */
.prg-card::before {
  content: '';
  position: absolute;
  inset: 7mm;
  border: 1px solid #d8c79a;
  pointer-events: none;
}

.prg-head {
  text-align: center;
  margin-bottom: 10px;
}
.prg-eyebrow {
  font-family: var(--sans);
  text-transform: uppercase;
  letter-spacing: 3px;
  font-size: 9.5px;
  font-weight: 600;
  color: var(--muted);
  margin: 0 0 4px;
}
.prg-couple {
  font-family: var(--serif);
  font-style: italic;
  font-weight: 600;
  font-size: 34px;
  line-height: 1.05;
  color: var(--sage);
  margin: 0;
}
.prg-amp { color: var(--gold); font-style: italic; }
.prg-date {
  font-family: var(--sans);
  font-size: 10px;
  letter-spacing: 2px;
  text-transform: uppercase;
  color: var(--muted);
  margin: 6px 0 2px;
}
.prg-sprig { width: 120px; height: 20px; display: block; margin: 6px auto 2px; }
.prg-title {
  font-family: var(--serif);
  font-style: italic;
  font-weight: 600;
  font-size: 24px;
  color: var(--ink);
  margin: 2px 0 0;
}

/* ---- Altar line ---- */
.prg-altar {
  text-align: center;
  margin: 8px 0 14px;
}
.prg-altar-label {
  display: block;
  font-family: var(--sans);
  text-transform: uppercase;
  letter-spacing: 2.5px;
  font-size: 8.5px;
  font-weight: 600;
  color: var(--gold);
  margin-bottom: 2px;
}
.prg-altar-names {
  font-family: var(--serif);
  font-size: 18px;
  font-weight: 600;
  color: var(--sage);
}

/* ---- Sections ---- */
.prg-sec {
  margin: 0 0 13px;
  break-inside: avoid;
}
.prg-sec-title {
  text-align: center;
  font-family: var(--sans);
  text-transform: uppercase;
  letter-spacing: 2.5px;
  font-size: 10px;
  font-weight: 700;
  color: var(--ink);
  margin: 0 0 3px;
  padding-bottom: 4px;
  border-bottom: 1px solid #e3ddc5;
}
.prg-roles {
  display: flex;
  justify-content: space-between;
  font-family: var(--sans);
  font-size: 8px;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--muted);
  margin: 0 0 5px;
}
.prg-pairs { list-style: none; margin: 0; padding: 0; }
.prg-pair {
  display: grid;
  grid-template-columns: 1fr 14px 1fr;
  align-items: center;
  gap: 6px;
  padding: 3px 0;
  break-inside: avoid;
}
.prg-pair:not(:last-child) { border-bottom: 1px dotted #e7e2cf; }
.prg-name {
  font-family: var(--serif);
  font-size: 15px;
  font-weight: 500;
  color: var(--ink);
}
.prg-pair .prg-name:first-of-type { text-align: right; }
.prg-pair .prg-name:last-of-type { text-align: left; }
.prg-empty { color: #c7ccb6; }
.prg-carry {
  font-family: var(--sans);
  font-size: 8px;
  font-weight: 600;
  letter-spacing: 0.5px;
  text-transform: uppercase;
  color: var(--gold);
  white-space: nowrap;
}
.prg-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--gold);
  margin: 0 auto;
}

.prg-msg {
  text-align: center;
  font-family: var(--sans);
  font-size: 12px;
  color: var(--muted);
  padding: 20px 0;
}

.prg-foot {
  margin-top: 14px;
  padding-top: 8px;
  border-top: 1px solid #e3ddc5;
  text-align: center;
  font-family: var(--sans);
  font-size: 9px;
  letter-spacing: 1.5px;
  text-transform: uppercase;
  color: var(--muted);
}
.prg-foot-dot { margin: 0 6px; color: var(--gold); }

/* ---- Print ---- */
@media print {
  @page { size: A5 portrait; margin: 0; }
  .prg {
    padding: 0;
    display: block;
    min-height: 0;
  }
  .prg-toolbar { display: none !important; }
  .prg-card {
    width: 148mm;
    min-height: 210mm;
    border: none;
    box-shadow: none;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}
`;
