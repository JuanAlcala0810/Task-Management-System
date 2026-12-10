import { QueryClientProvider } from "@tanstack/react-query";
import { CheckSquare, LayoutDashboard, ListChecks, LogOut, Menu, X } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Button } from "../components/ui/Button.js";
import { useAuth } from "../features/auth/AuthContext.js";
import { queryClient } from "../lib/query/queryClient.js";

function initials(email: string): string {
  const first = email.charAt(0).toUpperCase();
  const domainPart = email.split("@")[0]?.split(/[._-]/)[1];
  return domainPart ? `${first}${domainPart.charAt(0).toUpperCase()}` : first;
}

export function AppLayout() {
  const { user, logout, notice } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login", { replace: true });
  }

  const navigation = (
    <>
      <NavLink
        end
        to="/app"
        className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
      >
        <LayoutDashboard size={19} aria-hidden="true" />
        <span>Overview</span>
      </NavLink>
      <NavLink
        to="/app/tasks"
        className={({ isActive }) => `nav-link${isActive ? " nav-link-active" : ""}`}
        onClick={() => setMobileMenuOpen(false)}
      >
        <CheckSquare size={19} aria-hidden="true" />
        <span>My tasks</span>
      </NavLink>
    </>
  );

  return (
    <QueryClientProvider client={queryClient}>
      <div className="workspace-shell">
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <aside className="sidebar">
          <Link className="brand sidebar-brand" to="/app" aria-label="TaskFlow overview">
            <span className="brand-mark">
              <ListChecks aria-hidden="true" size={21} />
            </span>
            <span>TaskFlow</span>
          </Link>
          <p className="nav-caption">WORKSPACE</p>
          <nav className="primary-nav" aria-label="Primary navigation">
            {navigation}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-note">
              <span className="sidebar-note-icon">
                <ListChecks size={17} aria-hidden="true" />
              </span>
              <p>
                <strong>Small steps add up.</strong>
                <br />
                Keep your next move in view.
              </p>
            </div>
            <button
              className="profile-card"
              type="button"
              onClick={() => void handleLogout()}
            >
              <span className="avatar" aria-hidden="true">
                {user ? initials(user.email) : "?"}
              </span>
              <span className="profile-copy">
                <strong>{user?.email}</strong>
                <span>Sign out</span>
              </span>
              <LogOut size={17} aria-hidden="true" />
            </button>
          </div>
        </aside>

        <div className="workspace-main">
          <header className="mobile-header">
            <Link className="brand" to="/app" aria-label="TaskFlow overview">
              <span className="brand-mark">
                <ListChecks aria-hidden="true" size={20} />
              </span>
              <span>TaskFlow</span>
            </Link>
            <Button
              variant="ghost"
              iconOnly
              aria-label={mobileMenuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-primary-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? (
                <X size={21} aria-hidden="true" />
              ) : (
                <Menu size={21} aria-hidden="true" />
              )}
            </Button>
          </header>
          {mobileMenuOpen && (
            <div className="mobile-nav-panel" id="mobile-primary-navigation">
              <nav className="primary-nav" aria-label="Mobile navigation">
                {navigation}
              </nav>
              <button
                className="profile-card"
                type="button"
                onClick={() => void handleLogout()}
              >
                <span className="avatar" aria-hidden="true">
                  {user ? initials(user.email) : "?"}
                </span>
                <span className="profile-copy">
                  <strong>{user?.email}</strong>
                  <span>Sign out</span>
                </span>
                <LogOut size={17} aria-hidden="true" />
              </button>
            </div>
          )}
          <header className="workspace-topbar">
            <div>
              <span className="topbar-context">
                {location.pathname.includes("/tasks/")
                  ? "Task details"
                  : location.pathname.includes("/tasks")
                    ? "My tasks"
                    : "Overview"}
              </span>
            </div>
            <div className="topbar-user">
              <span className="topbar-email">{user?.email}</span>
              <Button
                variant="ghost"
                className="topbar-logout"
                onClick={() => void handleLogout()}
              >
                <LogOut size={16} aria-hidden="true" /> Sign out
              </Button>
            </div>
          </header>
          <main id="main-content" className="workspace-content">
            {notice && (
              <p className="session-notice" role="status">
                {notice}
              </p>
            )}
            <Outlet />
          </main>
          <footer className="workspace-footer">
            <span>TaskFlow</span>
            <span>Make progress, one step at a time.</span>
          </footer>
        </div>

        {mobileMenuOpen && (
          <button
            className="mobile-nav-backdrop"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
      </div>
    </QueryClientProvider>
  );
}
