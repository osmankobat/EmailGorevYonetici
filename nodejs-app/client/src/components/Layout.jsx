import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { LayoutDashboard, CheckSquare, Settings, LogOut, Moon, Sun, Kanban, CalendarDays, BarChart3, FileText, Repeat, Keyboard, PieChart, Wrench, GanttChartSquare, Users, Menu, X, FolderKanban, Trophy, MessageSquare, Mail, ChevronsLeft, ChevronsRight, StickyNote, LayoutGrid, User } from 'lucide-react';
import { useState, useEffect } from 'react';
import FloatingTimer from './FloatingTimer';
import NotificationCenter from './NotificationCenter';
import KeyboardShortcutsHelp from './KeyboardShortcutsHelp';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { canAccess } from '../utils/permissions';

export default function Layout() {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem('sidebar-collapsed') === 'true'; } catch { return false; }
  });

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
      if (window.innerWidth >= 1024) {
        setSidebarOpen(false);
      }
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (isMobile) {
      setSidebarOpen(false);
    }
  }, [location.pathname, isMobile]);

  useKeyboardShortcuts();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const toggleTheme = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const toggleSidebarCollapse = () => {
    setSidebarCollapsed(prev => {
      const next = !prev;
      localStorage.setItem('sidebar-collapsed', String(next));
      return next;
    });
  };

  const closeSidebar = () => {
    if (isMobile) setSidebarOpen(false);
  };

  const navItems = [
    { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
    { to: '/tasks', icon: CheckSquare, label: 'Görevler' },
    { to: '/projects', icon: FolderKanban, label: 'Projeler' },
    { to: '/boards', icon: LayoutGrid, label: 'Panolar' },
    { to: '/kanban', icon: Kanban, label: 'Kanban Board' },
    { to: '/calendar', icon: CalendarDays, label: 'Takvim' },
    { to: '/gantt', icon: GanttChartSquare, label: 'Gantt Grafiği' },
    { to: '/dashboards', icon: PieChart, label: 'Dashboard\'lar' },
    { to: '/templates', icon: FileText, label: 'Şablonlar', feature: 'templates' },
    { to: '/recurring', icon: Repeat, label: 'Tekrarlayan', feature: 'recurring' },
    { to: '/reports', icon: BarChart3, label: 'Raporlar', feature: 'reports' },
    { to: '/achievements', icon: Trophy, label: 'Başarılar' },
    { to: '/google-chat', icon: MessageSquare, label: 'Google Chat' },
    { to: '/google-mail', icon: Mail, label: 'Google Mail' },
    { to: '/notes', icon: StickyNote, label: 'Notlarım' },
    { to: '/dashboard-manager', icon: Wrench, label: 'Dashboard Yönetimi', feature: 'dashboard_manager' },
    { to: '/users', icon: Users, label: 'Kullanıcılar', feature: 'users_management' },
    { to: '/settings', icon: Settings, label: 'Ayarlar', feature: 'settings' },
    { to: '/profile', icon: User, label: 'Profil' },
  ].filter(item => !item.feature || canAccess(user?.role, item.feature));

  const isCollapsed = !isMobile && sidebarCollapsed;
  const sidebarWidth = isCollapsed ? 'w-[68px]' : 'w-64';
  const mainMargin = isMobile ? 'ml-0 pt-16' : (isCollapsed ? 'ml-[68px]' : 'ml-64');

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 z-40 flex items-center justify-between px-4">
        <button
          onClick={() => setSidebarOpen(true)}
          className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
        >
          <Menu className="w-6 h-6" />
        </button>
        <div className="flex items-center gap-3">
          <img src="/abc_logo.png" alt="ABC" className="w-10 h-10 object-contain" />
          <span className="text-lg font-bold text-gray-800 dark:text-white">ABC Görev Yöneticisi</span>
        </div>
        <NotificationCenter />
      </header>

      {sidebarOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`
        fixed top-0 left-0 h-full ${sidebarWidth} bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 z-50
        transition-all duration-300 ease-in-out flex flex-col
        ${isMobile ? (sidebarOpen ? 'translate-x-0' : '-translate-x-full') : 'translate-x-0'}
      `}>
        {/* Header */}
        <div className={`flex items-center ${isCollapsed ? 'justify-center px-2' : 'justify-between px-4'} py-4 mb-2`}>
          {isCollapsed ? (
            <img src="/abc_logo.png" alt="ABC" className="w-10 h-10 object-contain" />
          ) : (
            <div className="flex items-center gap-3">
              <img src="/abc_logo.png" alt="ABC" className="w-12 h-12 object-contain" />
              <span className="text-xl font-bold text-gray-800 dark:text-white">ABC Görev Yöneticisi</span>
            </div>
          )}
          {isMobile && (
            <button
              onClick={() => setSidebarOpen(false)}
              className="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Nav */}
        <nav className={`space-y-1 flex-1 overflow-y-auto ${isCollapsed ? 'px-2' : 'px-4'}`}>
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              onClick={closeSidebar}
              title={isCollapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center ${isCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-2.5 rounded-lg transition-colors text-sm ${
                  isActive
                    ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                }`
              }
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              {!isCollapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Bottom actions */}
        <div className={`border-t border-gray-200 dark:border-gray-700 py-2 space-y-1 ${isCollapsed ? 'px-2' : 'px-4'}`}>
          {/* Collapse toggle (desktop only) */}
          {!isMobile && (
            <button
              onClick={toggleSidebarCollapse}
              title={isCollapsed ? 'Menüyü genişlet' : 'Menüyü daralt'}
              className={`flex items-center ${isCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-2.5 w-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-sm`}
            >
              {isCollapsed ? <ChevronsRight className="w-5 h-5" /> : <ChevronsLeft className="w-5 h-5" />}
              {!isCollapsed && 'Daralt'}
            </button>
          )}

          <button
            onClick={toggleTheme}
            title={isCollapsed ? (dark ? 'Açık Tema' : 'Koyu Tema') : undefined}
            className={`flex items-center ${isCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-2.5 w-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-sm`}
          >
            {dark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            {!isCollapsed && (dark ? 'Açık Tema' : 'Koyu Tema')}
          </button>

          {!isCollapsed && (
            <button
              onClick={() => window.dispatchEvent(new CustomEvent('shortcut:help'))}
              className="hidden lg:flex items-center gap-3 px-4 py-2.5 w-full text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg text-sm"
            >
              <Keyboard className="w-5 h-5" />
              Kısayollar
            </button>
          )}

          {!isCollapsed && (
            <div className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400 truncate">
              {user?.email}
            </div>
          )}

          <button
            onClick={handleLogout}
            title={isCollapsed ? 'Çıkış' : undefined}
            className={`flex items-center ${isCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-2.5 w-full text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg text-sm`}
          >
            <LogOut className="w-5 h-5" />
            {!isCollapsed && 'Çıkış'}
          </button>
        </div>
      </aside>

      <main className={`
        transition-all duration-300
        ${mainMargin}
        p-4 lg:p-8
      `}>
        <div className="hidden lg:flex justify-end mb-4">
          <NotificationCenter />
        </div>
        <Outlet />
      </main>

      <FloatingTimer />
      <KeyboardShortcutsHelp />
    </div>
  );
}
