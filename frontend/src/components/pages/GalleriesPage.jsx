import Navbar from "../layout/Navbar.jsx";
import ArtGalleryApp from "../gallery/ArtGalleryApp.jsx";
import Footer from "../layout/Footer.jsx";
import "./GalleriesPage.scss";

/**
 * /galleries — the full searchable directory, on its own route.
 *
 * It used to sit at the bottom of the homepage, which meant every
 * visitor scrolled past the whole guide to reach the one thing they
 * might have come for. It is now the destination of the "Spaces"
 * nav link instead.
 */
export default function GalleriesPage() {
  return (
    <div className="app">
      <Navbar />

      <header className="gp__head">
        <p className="gp__eyebrow">
          <span className="gp__eyebrow-rule" aria-hidden="true" />
          The directory
        </p>
        <h1 className="gp__title">Every space, in one list.</h1>
        <p className="gp__lede">
          Search by name, filter by district or kind of space, and sort the whole
          Lagos directory however you need it.
        </p>
      </header>

      <ArtGalleryApp />

      <Footer />
    </div>
  );
}
