import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../layout/Navbar.jsx";
import Footer from "../layout/Footer.jsx";
import { apiGet } from "../../lib/api";
import { getInitials, placeholderColor } from "../../lib/placeholder";
import "./ExhibitionsPage.scss";

/**
 * /exhibitions — on now, coming up and ended, across every published space.
 *
 * One ruled row per exhibition, the poster swapping sides from row to row.
 * Current ones come first, soonest to finish at the top (a TBD end date counts
 * as not finished), then ended ones, latest first. An ended exhibition needs
 * a poster to be listed: without one there is nothing left to show.
 */
async function fetchExhibitions() {
  const [current, past] = await Promise.all([
    apiGet("/exhibitions", { limit: 100 }),
    apiGet("/exhibitions", { limit: 100, scope: "past" }),
  ]);
  const ended = past.data
    .filter((e) => e.images?.[0])
    .sort((a, b) => b.endDate.localeCompare(a.endDate))
    .map((e) => ({ ...e, ended: true }));
  return [...current.data, ...ended];
}

// Dates are stored as midnight UTC, so they're read back in UTC. The year is
// only spelled out when it isn't the current one.
function formatDay(iso) {
  const d = new Date(iso);
  return d
    .toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      ...(d.getUTCFullYear() !== new Date().getFullYear() && { year: "numeric" }),
      timeZone: "UTC",
    })
    .replaceAll(" ", "\u00a0"); // a date never breaks across lines
}

function formatRun(start, end) {
  if (!start && !end) return "Dates TBD";
  const from = start ? formatDay(start) : "TBD";
  const to = end ? formatDay(end) : "TBD";
  return from === to ? from : `${from} —\u00a0${to}`;
}

const pad = (n) => String(n).padStart(2, "0");

// The title is sized so its longest word always fits the column (see the SCSS).
const longestWord = (name) => Math.max(...name.split(/\s+/).map((w) => w.length));

function Poster({ exhibition }) {
  const [failed, setFailed] = useState(false);
  const url = exhibition.images?.[0];
  if (!url || failed) {
    return (
      <div
        className="ex__poster ex__poster--empty"
        style={{ backgroundColor: placeholderColor(exhibition.name) }}
        aria-hidden="true"
      >
        {getInitials(exhibition.name)}
      </div>
    );
  }
  return (
    <div className="ex__poster">
      <img
        src={url}
        alt={`Poster for ${exhibition.name}`}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

function Row({ exhibition: e, index, total }) {
  return (
    <li className="ex__row">
      <Poster exhibition={e} />
      <div className="ex__copy">
        <p className="ex__label">
          {pad(index + 1)} / {pad(total)} · {e.institution.name}
          {e.ended && " · Ended"}
        </p>
        <div>
          <h2 className="ex__title" style={{ "--longest": longestWord(e.name) }}>
            {e.name}
          </h2>
          {e.address && <p className="ex__address">{e.address}</p>}
        </div>
        <div className="ex__foot">
          <p className="ex__dates">{formatRun(e.startDate, e.endDate)}</p>
          <Link
            className="ex__link"
            to={`/galleries/${e.institution.id}`}
            aria-label={`View space: ${e.institution.name}`}
          >
            View space <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </li>
  );
}

// Rows with the loaded rows' footprint, so nothing jumps.
function Skeleton() {
  return (
    <ul className="ex__list" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="ex__row">
          <div className="ex__poster ex__sk" />
          <div className="ex__copy">
            <span className="ex__sk ex__sk--label" />
            <span className="ex__sk ex__sk--title" />
            <span className="ex__sk ex__sk--dates" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function ExhibitionsPage() {
  const [result, setResult] = useState(null); // { list } | { error }
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    let live = true;
    fetchExhibitions()
      .then((list) => live && setResult({ list }))
      .catch((err) => live && setResult({ error: err.message }));
    return () => {
      live = false;
    };
  }, [attempt]);

  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };

  let body;
  if (!result) {
    body = <Skeleton />;
  } else if (result.error) {
    body = (
      <div className="ex__notice" role="alert">
        <p>We couldn’t load the exhibitions — {result.error}</p>
        <button type="button" className="ex__btn" onClick={retry}>
          Try again
        </button>
      </div>
    );
  } else if (result.list.length === 0) {
    body = (
      <div className="ex__notice">
        <p>There are no exhibitions to show yet. Check back soon.</p>
      </div>
    );
  } else {
    body = (
      <ul className="ex__list">
        {result.list.map((e, i) => (
          <Row key={e.id} exhibition={e} index={i} total={result.list.length} />
        ))}
      </ul>
    );
  }

  return (
    <div className="app">
      <Navbar />
      <main className="ex" aria-busy={!result}>
        <header className="ex__head">
          <p className="ex__eyebrow">
            <span className="ex__eyebrow-rule" aria-hidden="true" />
            Exhibition &amp; festival
          </p>
          <h1 className="ex__heading">What’s on view.</h1>
          <p className="ex__lede">
            Exhibitions on now, coming up and just gone by at galleries, museums and
            art spaces, with their dates and places.
          </p>
        </header>
        {body}
      </main>
      <Footer />
    </div>
  );
}
