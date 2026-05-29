import { NavLink } from 'react-router-dom';
import { Waves, Settings, Activity, BarChart3, Layers, FileText } from 'lucide-react';

const navItems = [
  { to: '/', icon: Settings, label: '仿真配置' },
  { to: '/monitor', icon: Activity, label: '仿真监控' },
  { to: '/visualization', icon: BarChart3, label: '结果可视化' },
  { to: '/batch', icon: Layers, label: '批量仿真' },
  { to: '/report', icon: FileText, label: '报告中心' },
];

export default function Sidebar() {
  return (
    <aside className="w-[240px] min-h-screen bg-navy-900 flex flex-col">
      <div className="h-16 flex items-center gap-2.5 px-5 border-b border-navy-700">
        <Waves className="w-7 h-7 text-primary-500" />
        <span className="text-lg font-semibold text-white tracking-wide">水沙仿真</span>
      </div>

      <nav className="flex-1 py-4">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 h-11 px-5 text-sm transition-colors ${
                isActive
                  ? 'border-l-4 border-primary-500 text-primary-500 bg-navy-950/40'
                  : 'border-l-4 border-transparent text-navy-300 hover:text-navy-100 hover:bg-navy-800/40'
              }`
            }
          >
            <Icon className="w-[18px] h-[18px]" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="px-5 py-4 border-t border-navy-700">
        <span className="text-xs text-navy-400">v1.0.0</span>
      </div>
    </aside>
  );
}
