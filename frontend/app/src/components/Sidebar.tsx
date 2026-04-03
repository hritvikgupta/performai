import {
  LayoutDashboard,
  MessageSquare,
  Play,
  BarChart3,
  // Bot,
  Activity,
  Shield,
  Database,
  // Settings,
  ChevronLeft,
  ChevronRight,
  Book,
  LogOut
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useNavigate } from 'react-router-dom';

interface SidebarProps {
  currentPage: string;
  onPageChange: (page: any) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  badgeCounts?: Record<string, number>;
}

const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'Test Chat', icon: MessageSquare },
  { id: 'runs', label: 'Test Runs', icon: Play },
  { id: 'evaluations', label: 'Evaluations', icon: BarChart3 },
  // { id: 'agents', label: 'Agents', icon: Bot },
  { id: 'observability', label: 'Observability', icon: Activity },
  { id: 'approvals', label: 'Approvals', icon: Shield },
  { id: 'datasets', label: 'Datasets', icon: Database },
  { id: 'documentation', label: 'Documentation', icon: Book },
  // { id: 'settings', label: 'Settings', icon: Settings },
];

const Sidebar = ({ currentPage, onPageChange, collapsed, onToggleCollapse, badgeCounts }: SidebarProps) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const initials = user?.username
    ? user.username.slice(0, 2).toUpperCase()
    : 'U';

  return (
    <aside
      className={`fixed left-0 top-0 h-full border-r border-subtle bg-dark-secondary/90 backdrop-blur-xl z-50 transition-all duration-300 ${
        collapsed ? 'w-14' : 'w-60'
      }`}
    >
      {/* Logo */}
      <div className="h-14 flex items-center justify-between px-3.5 border-b border-subtle">
        {!collapsed && (
          <div className="flex items-center gap-2">
            <img src="/blackicons/icons8-curly-brackets-48.png" alt="Perform AI" className="w-8 h-8 bg-transparent" style={{ background: 'none' }} />
            <div>
              <span className="block font-heading text-[13px] font-semibold tracking-[-0.02em] text-text-primary">Perform AI</span>
              <span className="block text-[11px] text-text-secondary">Control center</span>
            </div>
          </div>
        )}
        {collapsed && (
          <img src="/blackicons/icons8-curly-brackets-48.png" alt="Perform AI" className="w-8 h-8 bg-transparent mx-auto" style={{ background: 'none' }} />
        )}
      </div>

      {/* Toggle button */}
      <button
        onClick={onToggleCollapse}
        className="absolute -right-3 top-16 w-6 h-6 rounded-full border border-subtle bg-white text-text-primary flex items-center justify-center hover:bg-dark-surface transition-colors shadow-sm"
      >
        {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
      </button>

      {/* Navigation */}
      <nav className="p-2.5 space-y-1 text-left">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = currentPage === item.id;

          return (
            <button
              key={item.id}
              onClick={() => onPageChange(item.id)}
              className={`relative w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-all duration-200 group text-left ${
                isActive
                  ? 'bg-dark-surface text-text-primary border border-subtle shadow-sm'
                  : 'text-text-secondary hover:bg-dark-surface/75 hover:text-text-primary'
              } ${collapsed ? 'justify-center' : 'justify-start'}`}
            >
              <Icon className={`w-4 h-4 flex-shrink-0 ${isActive ? 'text-text-primary/95' : ''}`} />
              {!collapsed && (
                <span className="text-[13px] font-medium flex-1 text-left">{item.label}</span>
              )}
              {!collapsed && badgeCounts && badgeCounts[item.id] > 0 && (
                <span className="ml-auto min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-warning/90 text-white text-[10px] font-bold px-1">
                  {badgeCounts[item.id]}
                </span>
              )}
              {collapsed && badgeCounts && badgeCounts[item.id] > 0 && (
                <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-warning" />
              )}
            </button>
          );
        })}
      </nav>

      {/* User section */}
      <div className="absolute bottom-0 left-0 right-0 p-2.5 border-t border-subtle bg-white/55">
        <div className={`flex items-center gap-3 px-3 py-2 ${collapsed ? 'justify-center' : ''}`}>
          <div className="w-8 h-8 rounded-full bg-dark-surface border border-subtle flex items-center justify-center flex-shrink-0">
            <span className="text-xs font-semibold text-text-primary">{initials}</span>
          </div>
          {!collapsed && (
            <>
              <div className="flex-1 text-left min-w-0">
                <p className="text-[13px] font-medium text-text-primary truncate">{user?.username || 'User'}</p>
              </div>
              <button
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-text-secondary hover:text-error hover:bg-error/10 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;
