import { useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

// Where the visitor was on a listing, per history entry, so coming back to it
// (browser back/forward) puts them exactly there. Kept in memory only.
const memory = new Map(); // location.key → { y, extra }

/** What was kept for this history entry, or undefined on a fresh visit. */
export function useReturnState() {
  const { key } = useLocation();
  const type = useNavigationType();
  const [saved] = useState(() => (type === "POP" ? memory.get(key) : undefined));
  return saved;
}

/**
 * Restores the kept scroll position once the listing is `ready` (its content is
 * on the page), and keeps the position and `extra` when the visitor leaves.
 * A fresh visit starts at the top.
 */
export function useKeepPlace(saved, ready, extra) {
  const { key } = useLocation();
  const latest = useRef(null);
  const placed = useRef(false);

  useLayoutEffect(() => {
    latest.current = { key, extra };
  });

  // The browser's own restoring runs before the list is on the page.
  useLayoutEffect(() => {
    window.history.scrollRestoration = "manual";
    if (!saved) window.scrollTo({ top: 0, behavior: "instant" });
    return () => {
      window.history.scrollRestoration = "auto";
    };
  }, [saved]);

  useLayoutEffect(() => {
    if (!ready) return undefined;
    if (saved && !placed.current) window.scrollTo({ top: saved.y, behavior: "instant" });
    placed.current = true;

    let y = window.scrollY;
    const onScroll = () => {
      y = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      memory.set(latest.current.key, { y, extra: latest.current.extra });
    };
  }, [saved, ready]);
}
