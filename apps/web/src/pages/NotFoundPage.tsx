import { ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <main id="main-content" className="not-found-page">
      <a className="skip-link" href="#not-found-card">
        Skip to message
      </a>
      <div id="not-found-card" className="not-found-card">
        <span className="not-found-code">404</span>
        <h1>This page wandered off.</h1>
        <p>
          We couldn’t find the page you were looking for. Let’s get you back on track.
        </p>
        <Link className="button button-primary" to="/">
          <ArrowLeft size={17} aria-hidden="true" /> Back to TaskFlow
        </Link>
      </div>
    </main>
  );
}
