import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import type { Guest, Invitation } from '../types';
import { WEDDING } from '../wedding';
import { roleFor } from '../roles';

/**
 * A print-friendly "card" version of the e-invite — the book's content laid out
 * as a set of A5 cards (cover, details, a closing note) that print cleanly and
 * save as a tidy PDF. Personalised per invitation: it greets the addressee and
 * lists their roles. Styles are scoped under `.pin`; the toolbar is screen-only.
 *
 * Route: /i/:slug/print
 */

function guestName(g: Guest) {
  return `${g.firstName} ${g.lastName}`.trim() || g.nameOnInvitation || g.id;
}

function joinNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export default function PrintInvitePage() {
  const { slug = '' } = useParams();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    document.title = `${WEDDING.groom} & ${WEDDING.bride} — Invitation (Printable)`;
    const prev = document.body.style.background;
    document.body.style.background = '#e9e7df';
    return () => {
      document.body.style.background = prev;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    api
      .getInvitationBySlug(slug)
      .then((inv) => alive && setInvitation(inv))
      .catch(() => alive && setNotFound(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [slug]);

  const members = invitation?.members ?? [];
  const names = members.map(guestName);
  const greeting = invitation?.addressLabel || joinNames(names);
  const roled = members
    .map((m) => ({ guest: m, role: roleFor(m.guestType) }))
    .filter((x): x is { guest: Guest; role: NonNullable<typeof x.role> } =>
      x.role !== null,
    );
  const avoidLower = WEDDING.attire.avoid.map((c) => c.name.toLowerCase());
  const avoidPhrase =
    avoidLower.length > 1
      ? `${avoidLower.slice(0, -1).join(', ')}, or ${avoidLower[avoidLower.length - 1]}`
      : (avoidLower[0] ?? '');

  const sprig = (
    <svg className="pin-sprig" viewBox="0 0 120 20" aria-hidden="true">
      <path d="M10 10 H46 M74 10 H110" stroke="#b49558" strokeWidth="1" fill="none" />
      <circle cx="60" cy="10" r="3.2" fill="#b49558" />
      <path d="M52 10 q4 -6 8 0 q-4 6 -8 0Z" fill="#8aa06f" />
      <path d="M68 10 q-4 -6 -8 0 q4 6 8 0Z" fill="#8aa06f" />
    </svg>
  );

  if (loading) {
    return (
      <div className="pin">
        <style>{CSS}</style>
        <p className="pin-loading">Loading the invitation…</p>
      </div>
    );
  }

  if (notFound || !invitation) {
    return (
      <div className="pin">
        <style>{CSS}</style>
        <p className="pin-loading">
          We couldn’t find this invitation. Please check the link.
        </p>
      </div>
    );
  }

  return (
    <div className="pin">
      <style>{CSS}</style>

      <div className="pin-toolbar">
        <Link className="pin-tbtn ghost" to={`/i/${slug}`}>
          ‹ Back to the invitation
        </Link>
        <button className="pin-tbtn" onClick={() => window.print()}>
          🖨 Print / Save as PDF
        </button>
      </div>

      {/* ---- Card 1 · Cover ---- */}
      <article className="pin-card pin-cover">
        <p className="pin-ornament">❦</p>
        <p className="pin-eyebrow">You are cordially invited</p>
        <h1 className="pin-couple">
          {WEDDING.groom} <span className="pin-amp">&amp;</span> {WEDDING.bride}
        </h1>
        {sprig}
        <p className="pin-line">{WEDDING.invitationLine}</p>
        <p className="pin-date">
          {WEDDING.dayLabel}, {WEDDING.dateLabel}
        </p>
        <p className="pin-venue">
          {WEDDING.venueName}
          <br />
          <span className="pin-venue-sub">{WEDDING.venueAddress}</span>
        </p>
        {greeting && <p className="pin-dear">Dear {greeting},</p>}
        {invitation.message && (
          <p className="pin-message">“{invitation.message}”</p>
        )}
      </article>

      {/* ---- Card 2 · Details & attire ---- */}
      <article className="pin-card">
        <h2 className="pin-card-title">When &amp; Where</h2>
        <div className="pin-detail">
          <span className="pin-dlabel">When</span>
          <span className="pin-dvalue">
            {WEDDING.dayLabel}, {WEDDING.dateLabel}
          </span>
          <span className="pin-dsub">
            {WEDDING.ceremonyTime || 'Time to be announced'}
          </span>
        </div>
        <div className="pin-detail">
          <span className="pin-dlabel">Where</span>
          <span className="pin-dvalue">{WEDDING.venueName}</span>
          <span className="pin-dsub">{WEDDING.venueAddress}</span>
          <span className="pin-dsub">{WEDDING.receptionNote}</span>
        </div>
        <p className="pin-maplink">📍 {WEDDING.mapUrl}</p>

        <div className="pin-rule" />

        <h2 className="pin-card-title">Attire</h2>
        <p className="pin-attire-main">{WEDDING.attire.main}</p>
        <div className="pin-swatches">
          {WEDDING.attire.wear.map((c) => (
            <span key={c.name} className="pin-swatch">
              <span className="pin-dot" style={{ background: c.hex }} />
              {c.name}
            </span>
          ))}
        </div>
        <p className="pin-avoid-head">Kindly reserved for the bride — please avoid</p>
        <div className="pin-swatches">
          {WEDDING.attire.avoid.map((c) => (
            <span key={c.name} className="pin-swatch avoid">
              <span className="pin-dot" style={{ background: c.hex }} />
              {c.name}
            </span>
          ))}
        </div>
        <p className="pin-note">
          Out of love for the bride, kindly avoid {avoidPhrase} —{' '}
          {WEDDING.attire.avoidNote}.
        </p>

        {WEDDING.rsvpBy && (
          <p className="pin-rsvp">
            💌 Kindly RSVP by <strong>{WEDDING.rsvpBy}</strong>
          </p>
        )}
      </article>

      {/* ---- Card 3 · Roles, gifts, note, closing ---- */}
      <article className="pin-card">
        {roled.length > 0 && (
          <>
            <h2 className="pin-card-title">
              {roled.length === 1 ? 'Your Role' : 'Your Roles'}
            </h2>
            <p className="pin-sub">You hold a cherished place in our celebration —</p>
            <ul className="pin-roles">
              {roled.map(({ guest, role }) => (
                <li key={guest.id} className="pin-role">
                  <span className="pin-role-icon" aria-hidden="true">
                    {role.icon}
                  </span>
                  <span className="pin-role-name">{guestName(guest)}</span>
                  <span className="pin-role-badge">{role.label}</span>
                </li>
              ))}
            </ul>
            <div className="pin-rule" />
          </>
        )}

        <h2 className="pin-card-title">{WEDDING.gifts.title}</h2>
        <p className="pin-body">{WEDDING.gifts.body}</p>
        <p className="pin-body pin-body-italic">{WEDDING.gifts.closing}</p>

        <div className="pin-rule" />

        <h2 className="pin-card-title">{WEDDING.adultsOnly.title}</h2>
        <p className="pin-body">{WEDDING.adultsOnly.body}</p>
        <p className="pin-body">{WEDDING.adultsOnly.closing}</p>

        <div className="pin-close">
          <p className="pin-ornament small">✦ ❦ ✦</p>
          <p className="pin-signoff">With all our love,</p>
          <p className="pin-couple closing">
            {WEDDING.groom} <span className="pin-amp">&amp;</span> {WEDDING.bride}
          </p>
        </div>
      </article>
    </div>
  );
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,500;1,600&family=Montserrat:wght@400;500;600&display=swap');

.pin {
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

.pin-loading {
  font-family: var(--sans);
  color: var(--muted);
  padding: 60px 0;
}

/* ---- Screen-only toolbar ---- */
.pin-toolbar { display: flex; gap: 10px; align-items: center; }
.pin-tbtn {
  font-family: var(--sans);
  font-size: 13px;
  font-weight: 600;
  padding: 9px 16px;
  border-radius: 999px;
  border: 1px solid var(--gold);
  background: var(--gold);
  color: #fff;
  cursor: pointer;
  text-decoration: none;
}
.pin-tbtn.ghost { background: #fff; color: var(--sage); border-color: #cdddbd; }

/* ---- Cards (A5) ---- */
.pin-card {
  width: 148mm;
  min-height: 210mm;
  box-sizing: border-box;
  padding: 18mm 16mm;
  background: #fbfaf4;
  color: var(--ink);
  font-family: var(--serif);
  border: 1px solid #e4e7d6;
  box-shadow: 0 10px 30px rgba(60, 70, 45, 0.16);
  position: relative;
}
.pin-card::before {
  content: '';
  position: absolute;
  inset: 7mm;
  border: 1px solid #d8c79a;
  pointer-events: none;
}

.pin-cover { text-align: center; }
.pin-ornament { color: var(--gold); font-size: 22px; margin: 0 0 6px; }
.pin-ornament.small { font-size: 15px; letter-spacing: 6px; }
.pin-eyebrow {
  font-family: var(--sans);
  text-transform: uppercase;
  letter-spacing: 3px;
  font-size: 10px;
  font-weight: 600;
  color: var(--muted);
  margin: 0 0 8px;
}
.pin-couple {
  font-family: var(--serif);
  font-style: italic;
  font-weight: 600;
  font-size: 46px;
  line-height: 1.04;
  color: var(--sage);
  margin: 0;
}
.pin-couple.closing { font-size: 30px; }
.pin-amp { color: var(--gold); }
.pin-sprig { width: 120px; height: 20px; display: block; margin: 10px auto; }
.pin-line {
  font-family: var(--serif);
  font-size: 16px;
  font-style: italic;
  color: var(--ink);
  margin: 6px auto 16px;
  max-width: 92%;
}
.pin-date {
  font-family: var(--sans);
  font-size: 12px;
  letter-spacing: 3px;
  text-transform: uppercase;
  color: var(--ink);
  margin: 0 0 14px;
}
.pin-venue {
  font-family: var(--serif);
  font-size: 18px;
  font-weight: 600;
  color: var(--sage);
  margin: 0 0 18px;
  line-height: 1.3;
}
.pin-venue-sub {
  font-family: var(--sans);
  font-size: 10.5px;
  font-weight: 400;
  letter-spacing: 0.3px;
  color: var(--muted);
}
.pin-dear {
  font-family: var(--serif);
  font-size: 18px;
  font-style: italic;
  color: var(--ink);
  margin: 10px 0 0;
}
.pin-message {
  font-family: var(--serif);
  font-size: 15px;
  font-style: italic;
  color: var(--sage);
  margin: 10px auto 0;
  max-width: 90%;
}

/* ---- Content cards ---- */
.pin-card-title {
  font-family: var(--serif);
  font-style: italic;
  font-weight: 600;
  font-size: 24px;
  color: var(--ink);
  text-align: center;
  margin: 0 0 10px;
}
.pin-sub {
  text-align: center;
  font-family: var(--serif);
  font-style: italic;
  font-size: 14px;
  color: var(--muted);
  margin: 0 0 10px;
}
.pin-detail { text-align: center; margin: 0 0 12px; }
.pin-dlabel {
  display: block;
  font-family: var(--sans);
  text-transform: uppercase;
  letter-spacing: 2.5px;
  font-size: 9px;
  font-weight: 600;
  color: var(--gold);
  margin-bottom: 3px;
}
.pin-dvalue {
  display: block;
  font-family: var(--serif);
  font-size: 19px;
  font-weight: 600;
  color: var(--sage);
}
.pin-dsub {
  display: block;
  font-family: var(--sans);
  font-size: 10.5px;
  color: var(--muted);
}
.pin-maplink {
  text-align: center;
  font-family: var(--sans);
  font-size: 9.5px;
  color: var(--muted);
  word-break: break-all;
  margin: 4px 0 0;
}
.pin-rule {
  height: 1px;
  background: #e3ddc5;
  margin: 16px 0;
}
.pin-attire-main {
  text-align: center;
  font-family: var(--serif);
  font-size: 16px;
  color: var(--ink);
  margin: 0 0 10px;
}
.pin-swatches {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 0 0 8px;
}
.pin-swatch {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--sans);
  font-size: 10px;
  color: var(--ink);
  background: #f1f4e8;
  border: 1px solid #dde6cf;
  border-radius: 999px;
  padding: 3px 9px 3px 4px;
}
.pin-swatch.avoid { color: #9a6a6a; background: #f6efe9; border-color: #e6d6cd; }
.pin-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1px solid rgba(0, 0, 0, 0.12);
  display: inline-block;
}
.pin-avoid-head {
  text-align: center;
  font-family: var(--sans);
  font-size: 9px;
  text-transform: uppercase;
  letter-spacing: 1.5px;
  color: #a67e7e;
  margin: 10px 0 6px;
}
.pin-note {
  text-align: center;
  font-family: var(--serif);
  font-style: italic;
  font-size: 13px;
  color: var(--muted);
  margin: 8px auto 0;
  max-width: 95%;
}
.pin-rsvp {
  text-align: center;
  font-family: var(--sans);
  font-size: 11px;
  color: var(--ink);
  margin: 16px 0 0;
}

/* ---- Roles ---- */
.pin-roles { list-style: none; margin: 0; padding: 0; }
.pin-role {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px dotted #e7e2cf;
}
.pin-role-icon { font-size: 16px; }
.pin-role-name {
  font-family: var(--serif);
  font-size: 16px;
  font-weight: 500;
  color: var(--ink);
  flex: 1;
}
.pin-role-badge {
  font-family: var(--sans);
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--sage);
  background: #eef3e4;
  border: 1px solid #cdddbd;
  border-radius: 999px;
  padding: 3px 9px;
}

.pin-body {
  font-family: var(--serif);
  font-size: 14px;
  line-height: 1.5;
  color: var(--ink);
  text-align: center;
  margin: 0 auto 8px;
  max-width: 96%;
}
.pin-body-italic { font-style: italic; color: var(--sage); }

.pin-close { text-align: center; margin-top: 18px; }
.pin-signoff {
  font-family: var(--serif);
  font-style: italic;
  font-size: 16px;
  color: var(--ink);
  margin: 0 0 2px;
}

/* ---- Print ---- */
@media print {
  @page { size: A5 portrait; margin: 0; }
  .pin { padding: 0; display: block; min-height: 0; }
  .pin-toolbar { display: none !important; }
  .pin-card {
    width: 148mm;
    min-height: 210mm;
    border: none;
    box-shadow: none;
    break-after: page;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .pin-card:last-of-type { break-after: auto; }
}
`;
