import { Link } from "react-router-dom";
import { Outlet } from "react-router-dom";

export function AppLayout() {
  return (
    <div className="app-shell">
      <header className="site-header">
        <Link className="brand" to="/">
          Task Management System
        </Link>
      </header>
      <main className="page-content">
        <Outlet />
      </main>
      <footer className="site-footer">
        <p>A clear foundation for getting work done.</p>
      </footer>
    </div>
  );
}
