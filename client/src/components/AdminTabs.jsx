import { NavLink } from 'react-router-dom';
import { CalendarDays, Clock, GitBranch, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export function AdminTabs() {
  const { meta } = useAuth();
  const tabs = [
    { to: '/admin/routing', label: 'Routing', icon: GitBranch },
    { to: '/admin/holidays', label: 'Holidays', icon: CalendarDays },
    { to: '/admin/users', label: 'Users & packages', icon: Users }
  ];

  if (meta?.devMode) {
    tabs.push({ to: '/admin/clock', label: 'Test clock', icon: Clock });
  }

  return (
    <nav
      aria-label="Admin sections"
      className="mb-6 flex flex-wrap gap-2 border-b border-line pb-3"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `inline-flex min-h-11 items-center gap-2 rounded-lg px-4 py-2 text-label-lg transition ${
                isActive
                  ? 'bg-primary text-on-primary shadow-xs'
                  : 'border border-line bg-surface-container-low text-ink-muted hover:bg-surface-container hover:text-ink'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tab.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
