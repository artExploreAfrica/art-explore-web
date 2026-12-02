import { useState } from "react";
import { getInitials, placeholderColor } from "../../lib/placeholder";
import "./ExhibitionPoster.scss";

/** An exhibition's poster, or its initials on a brand colour if it has none. */
export default function ExhibitionPoster({ exhibition }) {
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
