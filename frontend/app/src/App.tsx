import { useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import ChatTesting from './pages/ChatTesting';
import TestRuns from './pages/TestRuns';
import Evaluations from './pages/Evaluations';
import Agents from './pages/Agents';
import Settings from './pages/Settings';
import Observability from './pages/Observability';
import Datasets from './pages/Datasets';
import Documentation from './pages/Documentation';
import { AuthProvider, useAuth } from './context/AuthContext';
import './App.css';

type Page = 'dashboard' | 'chat' | 'runs' | 'evaluations' | 'agents' | 'observability' | 'datasets' | 'settings' | 'documentation';

const pagePathMap: Record<Page, string> = {
  dashboard: '/dashboard',
  chat: '/testrun',
  runs: '/runs',
  evaluations: '/evaluations',
  agents: '/agents',
  observability: '/observability',
  datasets: '/datasets',
  settings: '/settings',
  documentation: '/documentation',
};

const pathPageMap: Array<{ prefix: string; page: Page }> = [
  { prefix: '/dashboard', page: 'dashboard' },
  { prefix: '/testrun', page: 'chat' },
  { prefix: '/runs', page: 'runs' },
  { prefix: '/evaluations', page: 'evaluations' },
  { prefix: '/agents', page: 'agents' },
  { prefix: '/observability', page: 'observability' },
  { prefix: '/datasets', page: 'datasets' },
  { prefix: '/settings', page: 'settings' },
  { prefix: '/documentation', page: 'documentation' },
];

const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { token, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-dark-primary">
        <div className="w-1.5 h-1.5 bg-text-primary rounded-full animate-pulse" />
      </div>
    );
  }

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <>{children}</>;
};

const AppShell = ({ children }: { children: ReactNode }) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const currentPage = (
    pathPageMap.find((route) => location.pathname.startsWith(route.prefix))?.page ?? 'dashboard'
  ) as Page;

  const handlePageChange = (page: Page) => {
    navigate(pagePathMap[page]);
  };

  return (
    <div className="flex h-screen bg-dark-primary overflow-hidden text-text-primary">
      <div className="grain-overlay" />

      <Sidebar
        currentPage={currentPage}
        onPageChange={handlePageChange}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      <main className={`flex-1 overflow-auto transition-all duration-300 ${sidebarCollapsed ? 'ml-14' : 'ml-60'}`}>
        {children}
      </main>
    </div>
  );
};

const LandingEntry = () => {
  const navigate = useNavigate();
  const { token } = useAuth();

  // If already logged in, clicking login should go straight to dashboard
  const handleLogin = () => {
    navigate(token ? '/dashboard' : '/login');
  };

  return (
    <Landing
      onEnterApp={(page = 'dashboard') => navigate(token ? pagePathMap[page] : '/login')}
      onLogin={handleLogin}
    />
  );
};

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LandingEntry />} />
        <Route path="/login" element={<Login />} />
        <Route path="/dashbaord" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<ProtectedRoute><AppShell><Dashboard /></AppShell></ProtectedRoute>} />
        <Route path="/testrun" element={<ProtectedRoute><AppShell><ChatTesting /></AppShell></ProtectedRoute>} />
        <Route path="/testrun/:runId" element={<ProtectedRoute><AppShell><ChatTesting /></AppShell></ProtectedRoute>} />
        <Route path="/runs" element={<ProtectedRoute><AppShell><TestRuns /></AppShell></ProtectedRoute>} />
        <Route path="/evaluations" element={<ProtectedRoute><AppShell><Evaluations /></AppShell></ProtectedRoute>} />
        <Route path="/agents" element={<ProtectedRoute><AppShell><Agents /></AppShell></ProtectedRoute>} />
        <Route path="/observability" element={<ProtectedRoute><AppShell><Observability /></AppShell></ProtectedRoute>} />
        <Route path="/datasets" element={<ProtectedRoute><AppShell><Datasets /></AppShell></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><AppShell><Settings /></AppShell></ProtectedRoute>} />
        <Route path="/documentation" element={<Documentation />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}

export default App;
