import { ArrowRight, Check, ListChecks, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

export function WelcomePage() {
  return (
    <main className="landing-page">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <header className="landing-header">
        <Link className="brand" to="/" aria-label="TaskFlow home">
          <span className="brand-mark">
            <ListChecks aria-hidden="true" size={21} />
          </span>
          <span>TaskFlow</span>
        </Link>
        <nav className="landing-nav" aria-label="Main navigation">
          <Link to="/login">Sign in</Link>
          <Link className="button button-primary landing-nav-cta" to="/register">
            Get started <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </nav>
      </header>
      <section id="main-content" className="landing-hero">
        <div className="landing-copy">
          <span className="hero-pill">
            <Sparkles size={15} aria-hidden="true" /> A calmer way to work
          </span>
          <h1>
            Make space for your <span>best work.</span>
          </h1>
          <p>
            Organize what matters, find your next step, and celebrate the progress you
            make along the way.
          </p>
          <div className="landing-actions">
            <Link className="button button-primary" to="/register">
              Build your workspace <ArrowRight size={17} aria-hidden="true" />
            </Link>
            <Link className="landing-secondary-link" to="/login">
              I already have an account
            </Link>
          </div>
          <ul className="landing-highlights">
            <li>
              <Check size={16} aria-hidden="true" /> Simple task tracking
            </li>
            <li>
              <Check size={16} aria-hidden="true" /> Your work stays yours
            </li>
          </ul>
        </div>
        <div className="landing-visual" aria-label="TaskFlow task overview preview">
          <div className="preview-glow" />
          <div className="preview-window">
            <div className="preview-window-top">
              <span className="preview-logo">
                <ListChecks size={17} aria-hidden="true" />
              </span>
              <span>My workspace</span>
              <span className="preview-avatar">A</span>
            </div>
            <div className="preview-content">
              <span className="preview-overline">TUESDAY, OCTOBER 15</span>
              <h2>Make today count.</h2>
              <p>Here’s what’s on your plate.</p>
              <div className="preview-stats">
                <div>
                  <strong>08</strong>
                  <span>Open</span>
                </div>
                <div>
                  <strong>03</strong>
                  <span>In progress</span>
                </div>
                <div>
                  <strong>12</strong>
                  <span>Done</span>
                </div>
              </div>
              <div className="preview-task">
                <span className="preview-task-check">
                  <Check size={13} aria-hidden="true" />
                </span>
                <span>
                  <strong>Review project goals</strong>
                  <small>Today · High priority</small>
                </span>
                <span className="preview-dot" />
              </div>
              <div className="preview-task">
                <span className="preview-task-check preview-task-pending" />
                <span>
                  <strong>Draft weekly update</strong>
                  <small>Tomorrow · Medium priority</small>
                </span>
                <span className="preview-dot preview-dot-lilac" />
              </div>
              <div className="preview-task">
                <span className="preview-task-check preview-task-pending" />
                <span>
                  <strong>Plan focus time</strong>
                  <small>Friday · Low priority</small>
                </span>
                <span className="preview-dot preview-dot-blue" />
              </div>
            </div>
          </div>
          <div className="floating-note">
            <span>✦</span> Progress, not pressure.
          </div>
        </div>
      </section>
      <footer className="landing-footer">
        <span>TaskFlow</span>
        <span>Thoughtful tools for the work that matters.</span>
      </footer>
    </main>
  );
}
