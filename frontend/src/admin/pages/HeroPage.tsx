import React, { useEffect, useState } from "react";
import { AlertCircle, Check, RotateCcw, UploadCloud } from "lucide-react";
import { adminApi } from "../api";
import { MAX_IMAGE_BYTES, imageFileError } from "../institutionShared";
import { SLIDES } from "../../data/heroSlides";
import "./HeroPage.css";

/** The photos on the home page's hero carousel, one card per slide. */
export function HeroPage() {
  // Uploaded photos by slide id; a slide that isn't here uses its default.
  const [photos, setPhotos] = useState<Record<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    const result = await adminApi.heroSlides();
    setPhotos(Object.fromEntries(result.data.map((s: { id: string; imageUrl: string }) => [s.id, s.imageUrl])));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function run(id: string, message: string, action: () => Promise<unknown>) {
    setError(null);
    setDone(null);
    setBusyId(id);
    try {
      await action();
      await load();
      setDone(message);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  function pick(id: string, n: number, file: File | undefined) {
    if (!file) return;
    const problem = imageFileError(file);
    if (problem) {
      setDone(null);
      setError(problem);
      return;
    }
    run(id, `Slide ${n}'s photo is updated on the home page.`, () => adminApi.uploadHeroImage(id, file));
  }

  function restoreDefault(id: string, n: number) {
    if (!confirm(`Go back to slide ${n}'s default photo? The uploaded one is deleted.`)) return;
    run(id, `Slide ${n} is back to its default photo.`, () => adminApi.removeHeroImage(id));
  }

  return (
    <div>
      <div className="admin-page-header">
        <div className="admin-page-header-text">
          <h1 className="admin-page-title">Homepage hero</h1>
          <p className="admin-page-note" style={{ marginTop: 4 }}>
            The photos on the home page carousel. Use wide photos (about 1920 × 1080): JPEG, PNG, WEBP or GIF, up to{" "}
            {MAX_IMAGE_BYTES / 1024 / 1024} MB. A new photo goes live as soon as it uploads.
          </p>
        </div>
      </div>

      {error && <p className="admin-error"><AlertCircle size={14} />{error}</p>}
      {done && <p className="admin-success"><Check size={14} />{done}</p>}
      {!photos && !error && <p>Loading...</p>}

      {photos && (
        <div className="hero-grid">
          {SLIDES.map((slide, i) => {
            const custom = photos[slide.id];
            const busy = busyId === slide.id;
            return (
              <section key={slide.id} className="hero-card">
                <img className="hero-card-img" src={custom ?? slide.bg} alt={`Slide ${i + 1} photo`} />
                <div className="hero-card-body">
                  <div className="hero-card-head">
                    <strong>{slide.eyebrow}</strong>
                    <span className={"admin-badge " + (custom ? "admin-badge-success" : "admin-badge-neutral")}>
                      {custom ? "Your photo" : "Default photo"}
                    </span>
                  </div>
                  <p className="hero-card-title">
                    {slide.lines ? [...slide.lines, slide.accent].filter(Boolean).join(" ") : "Changes with the tag shown"}
                  </p>
                  <div className="hero-card-actions">
                    <label className={"admin-btn admin-btn-primary hero-card-pick" + (busyId ? " is-disabled" : "")}>
                      <UploadCloud size={14} />
                      {busy ? "Saving..." : "Change photo"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        disabled={busyId !== null}
                        onChange={(e) => {
                          pick(slide.id, i + 1, e.target.files?.[0]);
                          // So the same file can be picked again.
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {custom && (
                      <button className="admin-btn" disabled={busyId !== null} onClick={() => restoreDefault(slide.id, i + 1)}>
                        <RotateCcw size={14} />
                        Use default
                      </button>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
