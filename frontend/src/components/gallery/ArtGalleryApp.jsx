import { useState, useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "./ArtGalleryApp.scss";
import { useGalleries } from "../../hooks/useGalleries"; // ← live data from the API
import { getInitials, placeholderColor } from "../../lib/placeholder";
import { formatInstitutionType, INSTITUTION_TYPES } from "../../admin/institutionShared";
import { filterSpaces } from "../../lib/search";
import { useKeepPlace, useReturnState } from "../../lib/returnState";

// "All" plus one tab per InstitutionType, labelled as everywhere else. The tag
// chips (Women Owned, Classics, ...) sit in their own row beneath the tabs.
const TABS = [
  { id: "all", label: "All", type: null },
  ...INSTITUTION_TYPES.map((type) => ({ id: type, label: formatInstitutionType(type), type })),
];

const SORT_OPTIONS = [
  {
    value: "name",
    label: "Name A–Z",
  },
  {
    value: "rating",
    label: "Top Rated",
  },
  {
    value: "distance",
    label: "Distance",
  },
];

function timeToMinutes(str) {
  const [h, m] = str.split(":").map(Number);
  return;
  h * 60 + (m || 0);
}

function isOpenNow(hours) {
  if (!hours) return true;
  const s = hours[new Date().getDay()];
  if (!s) return false;
  const now = new Date().getHours() * 60 + new Date().getMinutes();
  return now >= timeToMinutes(s.open) && now < timeToMinutes(s.close);
}

function getDistanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dL = ((lat2 - lat1) * Math.PI) / 180;
  const dN = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dL / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dN / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function countForTab(tab, data) {
  if (!tab.type) return data.length;
  return data.filter((g) => g.type === tab.type).length;
}

// The tags actually in use, A to Z, each with how many spaces carry it.
function tagOptionsOf(data) {
  const byName = new Map();
  for (const g of data) {
    for (const t of g.tags ?? []) {
      const entry = byName.get(t.name) ?? { name: t.name, label: t.label, count: 0 };
      entry.count += 1;
      byName.set(t.name, entry);
    }
  }
  return [...byName.values()].sort((a, b) => a.label.localeCompare(b.label));
}

// `initial`: the filters a returning visitor left the listing with.
function useGalleryFilters(data, { tagName = null, initial = {} } = {}) {
  const [searchQuery, setSearchQuery] = useState(initial.searchQuery ?? "");
  const [activeTab, setActiveTab] = useState(initial.activeTab ?? "all");
  const [sortBy, setSortBy] = useState(initial.sortBy ?? "name");
  const [nearMe, setNearMe] = useState(initial.nearMe ?? false);
  const [openNow, setOpenNow] = useState(initial.openNow ?? false);
  const [topRated, setTopRated] = useState(initial.topRated ?? false);
  const [userLocation, setUserLocation] = useState(initial.userLocation ?? null);

  useEffect(() => {
    if (!nearMe || userLocation) return;
    navigator.geolocation?.getCurrentPosition(
      (pos) =>
        setUserLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        }),
      () => setNearMe(false),
    );
  }, [nearMe]);

  const dataWithDistance = useMemo(
    () =>
      data.map((g) => ({
        ...g,
        distanceKm: userLocation
          ? getDistanceKm(
              userLocation.lat,
              userLocation.lng,
              g.lat ?? 6.45,
              g.lng ?? 3.42,
            )
          : null,
      })),
    [data, userLocation],
  );

  // Step 1 — the search, across every kind of space. Forgiving match: ignores
  // tone marks, apostrophes, spelling variants and small typos (lib/search.js).
  const searched = useMemo(
    () => filterSpaces(dataWithDistance, searchQuery),
    [dataWithDistance, searchQuery],
  );

  // Step 2 — the chips (open now, top rated, near me). What's left is what
  // every count on the page is taken from, so the tab and tag counts always
  // say how many results that choice would give for this search.
  const unTabbed = useMemo(() => {
    let result = searched;
    if (openNow) result = result.filter((g) => isOpenNow(g.hours));
    if (topRated) result = result.filter((g) => g.rating >= 4.0);
    if (nearMe && userLocation) result = result.filter((g) => g.distanceKm <= 10);
    return result;
  }, [searched, openNow, topRated, nearMe, userLocation]);

  // Counts per tag: the search and chips applied, not the tag itself.
  // Counts per tab: the tag applied too, since a tag narrows every tab.
  const withTag = useMemo(
    () => (tagName ? unTabbed.filter((g) => g.tags?.some((t) => t.name === tagName)) : unTabbed),
    [unTabbed, tagName],
  );

  // Step 3 — the tab, then the sort.
  const filtered = useMemo(() => {
    const tab = TABS.find((t) => t.id === activeTab);
    const result = tab?.type ? withTag.filter((g) => g.type === tab.type) : withTag;
    return [...result].sort((a, b) => {
      if (sortBy === "rating") return b.rating - a.rating;
      if (sortBy === "distance")
        return (a.distanceKm ?? 999) - (b.distanceKm ?? 999);
      return a.name.localeCompare(b.name);
    });
  }, [withTag, activeTab, sortBy]);

  // Starting a search shows results from every kind of space: a tab picked
  // earlier would hide matches of the other kinds. The visitor can still pick
  // a tab while the search is on, to narrow it down.
  const updateSearch = (q) => {
    if (q.trim() && !searchQuery.trim()) setActiveTab("all");
    setSearchQuery(q);
  };

  const hasActiveFilters =
    searchQuery ||
    activeTab !== "all" ||
    tagName ||
    nearMe ||
    openNow ||
    topRated ||
    sortBy !== "name";

  function resetAllFilters() {
    setSearchQuery("");
    setActiveTab("all");
    setSortBy("name");
    setNearMe(false);
    setOpenNow(false);
    setTopRated(false);
  }

  return {
    filtered,
    searchQuery,
    setSearchQuery: updateSearch,
    activeTab,
    setActiveTab,
    sortBy,
    setSortBy,
    nearMe,
    toggleNearMe: () => setNearMe((p) => !p),
    openNow,
    toggleOpenNow: () => setOpenNow((p) => !p),
    topRated,
    toggleTopRated: () => setTopRated((p) => !p),
    hasActiveFilters,
    resetAllFilters,
    resultCount: filtered.length,
    rawData: data,
    countBase: withTag, // what the tab counts are taken from
    tagCountBase: unTabbed, // what the tag counts are taken from
    // everything a returning visitor needs to see the same list again
    state: { searchQuery, activeTab, sortBy, nearMe, openNow, topRated, userLocation },
  };
}

function SearchBox({ searchQuery, setSearchQuery }) {
  const [raw, setRaw] = useState(searchQuery || "");
  const timer = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSearchQuery(raw), 300);
    return () => clearTimeout(timer.current);
  }, [raw]);

  useEffect(() => {
    if (searchQuery === "" && raw !== "") setRaw("");
  }, [searchQuery]);

  return (
    <div className="search-box">
      <input
        ref={inputRef}
        className="search-box__input"
        type="text"
        value={raw}
        onChange={(e) => setRaw(e.target.value)}
        placeholder="Search for ..."
        aria-label="Search galleries"
      />
      {raw && (
        <button
          className="search-box__clear"
          onClick={() => {
            setRaw("");
            inputRef.current?.focus();
          }}
        >
          ×
        </button>
      )}
      <button className="search-box__icon">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      </button>
    </div>
  );
}

function CategoryTabs({ activeTab, setActiveTab, rawData, countBase, tagOptions, activeTag, setActiveTag }) {
  return (
    <>
      <div className="tabs" role="tablist">
        {/* A type with no spaces at all gets no tab, unless it is the one
            selected. Counts are for the current search, so a tab with no
            matches stays (faded) and shows (0). */}
        {TABS.filter(
          (tab) => tab.id === "all" || tab.id === activeTab || countForTab(tab, rawData) > 0,
        ).map((tab) => {
          const count = countForTab(tab, countBase);
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={tab.id === activeTab}
              className={`tabs__tab ${tab.id === activeTab ? "tabs__tab--active" : ""} ${
                count === 0 && tab.id !== activeTab ? "tabs__tab--empty" : ""
              }`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label} ({count})
            </button>
          );
        })}
      </div>
      {tagOptions.length > 0 && (
        <div className="subtabs" role="group" aria-label="Filter by tag">
          {tagOptions.map((tag) => (
            <button
              key={tag.name}
              type="button"
              className={`chip ${tag.name === activeTag ? "chip--on" : ""}`}
              aria-pressed={tag.name === activeTag}
              onClick={() => setActiveTag(tag.name === activeTag ? null : tag.name)}
            >
              {tag.label} ({tag.count})
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function FilterRow({
  nearMe,
  toggleNearMe,
  openNow,
  toggleOpenNow,
  topRated,
  toggleTopRated,
  sortBy,
  setSortBy,
  hasActiveFilters,
  resetAllFilters,
  resultCount,
  searchQuery,
}) {
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef(null);

  useEffect(() => {
    const fn = (e) => {
      if (!sortRef.current?.contains(e.target)) setSortOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, []);

  return (
    <div className="filter-row">
      <p className="filter-row__count" aria-live="polite">
        Showing {resultCount} {resultCount === 1 ? "result" : "results"}
        {searchQuery.trim() && <> for “{searchQuery.trim()}”</>}
      </p>
      <div className="filter-row__right">
        <button
          className={`chip ${nearMe ? "chip--on" : ""}`}
          onClick={toggleNearMe}
        >
          Near Me
        </button>
        <button
          className={`chip ${openNow ? "chip--on" : ""}`}
          onClick={toggleOpenNow}
        >
          Open Now
        </button>
        <button
          className={`chip ${topRated ? "chip--on" : ""}`}
          onClick={toggleTopRated}
        >
          Top Rated
        </button>
        <div className="sort" ref={sortRef}>
          <button
            className="sort__trigger"
            onClick={() => setSortOpen((p) => !p)}
          >
            {SORT_OPTIONS.find((o) => o.value === sortBy)?.label}
            <span
              className={`sort__arrow ${sortOpen ? "sort__arrow--open" : ""}`}
            >
              ▾
            </span>
          </button>
          {sortOpen && (
            <ul className="sort__menu">
              {SORT_OPTIONS.map((opt) => (
                <li key={opt.value}>
                  <button
                    className={`sort__item ${sortBy === opt.value ? "sort__item--active" : ""}`}
                    onClick={() => {
                      setSortBy(opt.value);
                      setSortOpen(false);
                    }}
                  >
                    {opt.label}
                    {sortBy === opt.value && " ✓"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function GalleryCard({ gallery }) {
  const open = isOpenNow(gallery.hours);
  // Real tags only, A to Z. A space with none shows no tag chip at all, so the
  // ones that carry a researched tag stand out.
  const tags = [...(gallery.tags ?? [])].sort((a, b) => a.label.localeCompare(b.label));
  // The sub-area stored for the space. One with none (a festival or nomadic space
  // with no fixed place) shows no line, rather than a guess made from its address.
  const subArea = gallery.subArea?.trim();
  return (
    // fromList: the details page's "All spaces" link then goes back here.
    <Link to={`/galleries/${gallery.id}`} state={{ fromList: true }} className="gallery-card">
      <div
        className="card__thumb"
        style={{ backgroundColor: placeholderColor(gallery.name) }}
      >
        {gallery.image ? (
          <img src={gallery.image} alt={gallery.name} className="card__img" />
        ) : (
          <span className="card__initials">{getInitials(gallery.name)}</span>
        )}
        <span
          className={`card__status card__status--${open ? "open" : "closed"}`}
        >
          {open ? "Open" : "Closed"}
        </span>
      </div>
      <div className="card__body">
        <h3 className="card__name">{gallery.name}</h3>
        {subArea && <p className="card__neighborhood">{subArea}</p>}
        {/* Show address from merged data */}
        {gallery.address && <p className="card__address">{gallery.address}</p>}
        {(tags.length > 0 || gallery.hasExhibition) && (
          <div className="card__tags">
            {tags.map((t) => (
              <span key={t.name} className="card__tag">
                {t.label}
              </span>
            ))}
            {gallery.hasExhibition && <span className="card__tag">Exhibition</span>}
          </div>
        )}
        {gallery.rating != null && (
          <div className="card__rating">
            <div className="card__stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <span
                  key={n}
                  className={`card__star ${n <= Math.round(gallery.rating) ? "card__star--on" : ""}`}
                >
                  ★
                </span>
              ))}
            </div>
            <span className="card__rating-value">
              {gallery.rating.toFixed(1)}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}

function ResultsGrid({ galleries, searchQuery }) {
  if (galleries.length === 0) {
    return (
      <div className="empty">
        <p className="empty__heading">No results found</p>
        {searchQuery && (
          <p className="empty__sub">
            Nothing matched "<strong>{searchQuery}</strong>".
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="results-grid">
      {galleries.map((g) => (
        <GalleryCard key={g.id} gallery={g} />
      ))}
    </div>
  );
}

export default function ArtGalleryApp() {
  const { galleries, loading, error, reload } = useGalleries();

  // /galleries?tag=WOMEN_OWNED — arrived from a homepage tag card, or picked from the
  // tag chips. The URL keeps the pick, so the link can be shared.
  const [params, setParams] = useSearchParams();
  const tagName = params.get("tag");
  const saved = useReturnState();
  const F = useGalleryFilters(galleries, { tagName, initial: saved?.extra });
  useKeepPlace(saved, !loading, F.state);
  const { setActiveTab } = F;

  const setTag = (name) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (name) next.set("tag", name);
        else next.delete("tag");
        return next;
      },
      { replace: true },
    );
  // A kind-of-space tab or a tag, one at a time: picking either drops the other.
  // A tag narrows the whole directory, so it also sets the tab back to All.
  const chooseTab = (id) => {
    setActiveTab(id);
    setTag(null);
  };
  const chooseTag = (name) => {
    setTag(name);
    setActiveTab("all");
  };
  const resetAll = () => {
    F.resetAllFilters();
    setTag(null);
  };

  // Tag chips: counts for the current search. Tags with no matches drop out
  // while searching, except the one picked (so it can be switched off).
  const tagOptions = useMemo(() => {
    const options = tagOptionsOf(F.tagCountBase);
    // A tag nobody carries yet (a shared link to it) still shows, so it can be switched off.
    if (tagName && !options.some((o) => o.name === tagName)) {
      options.push({ name: tagName, label: tagName.toLowerCase().replace(/_/g, " "), count: 0 });
    }
    return options;
  }, [F.tagCountBase, tagName]);
  return (
    <div className="galleries" id="galleries">
      <header className="app__hero">
        <h1 className="app__title">Search</h1>
        <p className="app__subtitle">
          Find artworks, artists, events, exhibitions, and all site information.
        </p>
      </header>
      <hr className="app__divider" />
      <SearchBox
        searchQuery={F.searchQuery}
        setSearchQuery={F.setSearchQuery}
      />
      <CategoryTabs
        activeTab={tagName ? null : F.activeTab}
        setActiveTab={chooseTab}
        rawData={F.rawData}
        countBase={F.countBase}
        tagOptions={tagOptions}
        activeTag={tagName}
        setActiveTag={chooseTag}
      />
      <FilterRow
        nearMe={F.nearMe}
        toggleNearMe={F.toggleNearMe}
        openNow={F.openNow}
        toggleOpenNow={F.toggleOpenNow}
        topRated={F.topRated}
        toggleTopRated={F.toggleTopRated}
        sortBy={F.sortBy}
        setSortBy={F.setSortBy}
        hasActiveFilters={F.hasActiveFilters}
        resetAllFilters={resetAll}
        resultCount={F.resultCount}
        searchQuery={F.searchQuery}
      />
      {loading ? (
        <div className="empty">
          <p className="empty__heading">Loading galleries…</p>
        </div>
      ) : error ? (
        <div className="empty">
          <p className="empty__heading">Couldn't load galleries</p>
          <p className="empty__sub">{error}</p>
          <button className="empty__retry" onClick={reload}>
            Try again
          </button>
        </div>
      ) : (
        <ResultsGrid galleries={F.filtered} searchQuery={F.searchQuery} />
      )}
    </div>
  );
}