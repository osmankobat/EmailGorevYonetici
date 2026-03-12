import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, Suspense, lazy } from 'react';
import { useAuthStore } from './store/authStore';
import nprogress from 'nprogress';
import 'nprogress/nprogress.css';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import NotFound from './pages/NotFound';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Tasks = lazy(() => import('./pages/Tasks'));
const TaskDetail = lazy(() => import('./pages/TaskDetail'));
const KanbanBoard = lazy(() => import('./pages/KanbanBoard'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Reports = lazy(() => import('./pages/Reports'));
const Templates = lazy(() => import('./pages/Templates'));
const Recurring = lazy(() => import('./pages/Recurring'));
const Dashboards = lazy(() => import('./pages/Dashboards'));
const DashboardManager = lazy(() => import('./pages/DashboardManager'));
const Gantt = lazy(() => import('./pages/Gantt'));
const Login = lazy(() => import('./pages/Login'));
const Settings = lazy(() => import('./pages/Settings'));
const Users = lazy(() => import('./pages/Users'));
const Projects = lazy(() => import('./pages/Projects'));
const ProjectDetail = lazy(() => import('./pages/ProjectDetail'));
const Achievements = lazy(() => import('./pages/Achievements'));
const GoogleChat = lazy(() => import('./pages/GoogleChat'));
const GoogleMail = lazy(() => import('./pages/GoogleMail'));
const UserNotes = lazy(() => import('./pages/UserNotes'));
const Boards = lazy(() => import('./pages/Boards'));
const BoardDetail = lazy(() => import('./pages/BoardDetail'));
const SharedBoard = lazy(() => import('./pages/SharedBoard'));
const Profile = lazy(() => import('./pages/Profile'));

nprogress.configure({ showSpinner: false, speed: 350, minimum: 0.08 });

function RouteTransition({ children }) {
  const location = useLocation();

  useEffect(() => {
    nprogress.start();

    const timer = setTimeout(() => {
      nprogress.done();
      window.scrollTo(0, 0);
    }, 120);

    return () => clearTimeout(timer);
  }, [location.pathname]);

  return children;
}

function FullPageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="text-center">
        <div className="w-14 h-14 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
        <p className="mt-4 text-gray-500 font-medium animate-pulse">Yükleniyor...</p>
      </div>
    </div>
  );
}

function OutletContentLoader() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-10 bg-gray-200 dark:bg-gray-700 rounded-lg w-1/3" />
      <div className="h-28 bg-gray-200 dark:bg-gray-700 rounded-xl" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl" />
        <div className="h-24 bg-gray-200 dark:bg-gray-700 rounded-xl" />
      </div>
    </div>
  );
}

function RouteContent({ children }) {
  return <Suspense fallback={<OutletContentLoader />}>{children}</Suspense>;
}

function PrivateRoute({ children }) {
  const { isAuthenticated, loading } = useAuthStore();

  if (loading) {
    return <FullPageLoader />;
  }

  return isAuthenticated ? children : <Navigate to="/login" />;
}

function RoleRoute({ children, roles }) {
  const { user, isAuthenticated, loading } = useAuthStore();
  if (loading) return <FullPageLoader />;
  if (!isAuthenticated) return <Navigate to="/login" />;
  if (roles && !roles.includes(user?.role)) return <Navigate to="/" />;
  return children;
}

export default function App() {
  const { checkAuth } = useAuthStore();

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    <ErrorBoundary>
      <RouteTransition>
        <Routes>
          <Route
            path="/login"
            element={
              <Suspense fallback={<FullPageLoader />}>
                <Login />
              </Suspense>
            }
          />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route
            path="/shared/:token"
            element={
              <Suspense fallback={<FullPageLoader />}>
                <SharedBoard />
              </Suspense>
            }
          />

          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<RouteContent><Dashboard /></RouteContent>} />
            <Route path="tasks" element={<RouteContent><Tasks /></RouteContent>} />
            <Route path="tasks/:id" element={<RouteContent><TaskDetail /></RouteContent>} />
            <Route path="kanban" element={<RouteContent><KanbanBoard /></RouteContent>} />
            <Route path="calendar" element={<RouteContent><Calendar /></RouteContent>} />
            <Route path="gantt" element={<RouteContent><Gantt /></RouteContent>} />
            <Route path="reports" element={<RoleRoute roles={['admin','manager']}><RouteContent><Reports /></RouteContent></RoleRoute>} />
            <Route path="templates" element={<RoleRoute roles={['admin','manager']}><RouteContent><Templates /></RouteContent></RoleRoute>} />
            <Route path="recurring" element={<RoleRoute roles={['admin','manager']}><RouteContent><Recurring /></RouteContent></RoleRoute>} />
            <Route path="dashboards" element={<RouteContent><Dashboards /></RouteContent>} />
            <Route path="dashboard-manager" element={<RoleRoute roles={['admin','manager']}><RouteContent><DashboardManager /></RouteContent></RoleRoute>} />
            <Route path="settings" element={<RoleRoute roles={['admin']}><RouteContent><Settings /></RouteContent></RoleRoute>} />
            <Route path="users" element={<RoleRoute roles={['admin']}><RouteContent><Users /></RouteContent></RoleRoute>} />
            <Route path="profile" element={<RouteContent><Profile /></RouteContent>} />
            <Route path="projects" element={<RouteContent><Projects /></RouteContent>} />
            <Route path="projects/:id" element={<RouteContent><ProjectDetail /></RouteContent>} />
            <Route path="achievements" element={<RouteContent><Achievements /></RouteContent>} />
            <Route path="google-chat" element={<RouteContent><GoogleChat /></RouteContent>} />
            <Route path="google-mail" element={<RouteContent><GoogleMail /></RouteContent>} />
            <Route path="notes" element={<RouteContent><UserNotes /></RouteContent>} />
            <Route path="boards" element={<RouteContent><Boards /></RouteContent>} />
            <Route path="boards/:id" element={<RouteContent><BoardDetail /></RouteContent>} />
            <Route path="*" element={<NotFound />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </RouteTransition>
    </ErrorBoundary>
  );
}
