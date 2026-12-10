import { lazy, Suspense } from "react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { AuthProvider } from "../features/auth/AuthProvider.js";
import { GuestRoute, ProtectedRoute } from "../features/auth/AuthRoutes.js";
import { LoadingState } from "../components/ui/Feedback.js";

const AppLayout = lazy(async () => ({
  default: (await import("./AppLayout.js")).AppLayout,
}));
const LoginPage = lazy(async () => ({
  default: (await import("../features/auth/LoginPage.js")).LoginPage,
}));
const RegisterPage = lazy(async () => ({
  default: (await import("../features/auth/RegisterPage.js")).RegisterPage,
}));
const DashboardPage = lazy(async () => ({
  default: (await import("../features/tasks/DashboardPage.js")).DashboardPage,
}));
const TaskDetailPage = lazy(async () => ({
  default: (await import("../features/tasks/TaskDetailPage.js")).TaskDetailPage,
}));
const TasksPage = lazy(async () => ({
  default: (await import("../features/tasks/TasksPage.js")).TasksPage,
}));
const NotFoundPage = lazy(async () => ({
  default: (await import("../pages/NotFoundPage.js")).NotFoundPage,
}));
const WelcomePage = lazy(async () => ({
  default: (await import("../pages/WelcomePage.js")).WelcomePage,
}));

const router = createBrowserRouter([
  {
    path: "/",
    element: <WelcomePage />,
  },
  {
    element: <GuestRoute />,
    children: [
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/app",
        element: <AppLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: "tasks", element: <TasksPage /> },
          { path: "tasks/:taskId", element: <TaskDetailPage /> },
        ],
      },
    ],
  },
  {
    path: "*",
    element: <NotFoundPage />,
  },
]);

export function App() {
  return (
    <AuthProvider>
      <Suspense fallback={<LoadingState label="Loading TaskFlow…" />}>
        <RouterProvider router={router} />
      </Suspense>
    </AuthProvider>
  );
}
