import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';

export default function Layout() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 bg-[#f0f3f8] p-6 overflow-y-auto min-h-screen">
        <Outlet />
      </main>
    </div>
  );
}
