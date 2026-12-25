import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Briefcase,
  Building2,
  Layers,
  TestTube2,
  Image,
  MapPin,
  Users,
  ShieldCheck,
  CreditCard,
  Settings,
  LogOut,
  X,
  Compass
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { canManageUsers, canViewUsers, isCompanyAdmin, isManager, isSiteManagerOnly, isSuperAdmin } from '../../utils/rbac';

export const Sidebar = ({ isOpen, onClose }) => {
  const {
    currentRole,
    currentUser,
    logout
  } = useApp();

  const superAdmin = isSuperAdmin(currentUser);
  const siteManagerOnly = !superAdmin && isSiteManagerOnly(currentUser);
  const normalizedRole = (currentRole || '').toUpperCase().replace(/\s+/g, '_');
  const showCompanyUsers =
    !superAdmin &&
    !siteManagerOnly &&
    (canViewUsers(currentUser) ||
      canManageUsers(currentUser) ||
      isManager(currentUser) ||
      ['ADMIN', 'MANAGER'].includes(normalizedRole));

  let navSections = [];

  if (superAdmin) {
    navSections = [
      {
        title: 'SAAS PLATFORM',
        items: [
          { label: 'Dashboard', path: '/super-admin', icon: LayoutDashboard, end: true },
          { label: 'Companies', path: '/super-admin/companies', icon: Building2 },
          { label: 'Users', path: '/super-admin/users', icon: Users },
          { label: 'Subscriptions', path: '/super-admin/subscriptions', icon: CreditCard },
          { label: 'Roles & Permissions', path: '/super-admin/roles', icon: ShieldCheck },
          { label: 'Settings', path: '/super-admin/settings', icon: Settings }
        ]
      }
    ];
  } else if (siteManagerOnly) {
    navSections = [
      {
        title: 'SITE OPERATIONS',
        items: [
          { label: 'Dashboard', path: '/', icon: LayoutDashboard, end: true },
          { label: 'Projects', path: '/projects', icon: Briefcase },
          { label: 'Boreholes', path: '/boreholes', icon: Layers }
        ]
      }
    ];
  } else {
    navSections = [
      {
        title: 'MAIN',
        items: [
          { label: 'Dashboard', path: '/', icon: LayoutDashboard, end: true },
          { label: 'Projects', path: '/projects', icon: Briefcase },
          { label: 'Clients', path: '/clients', icon: Building2 }
        ]
      },
      {
        title: 'DRILLING & FIELD',
        items: [
          { label: 'Boreholes', path: '/boreholes', icon: Layers },
          { label: 'Samples', path: '/samples', icon: TestTube2 },
          { label: 'Photos & Docs', path: '/photos', icon: Image },
          { label: 'Maps & GIS', path: '/maps', icon: MapPin }
        ]
      }
    ];

    if (showCompanyUsers || (!superAdmin && isCompanyAdmin(currentUser))) {
      const adminItems = [];
      if (showCompanyUsers) {
        adminItems.push({ label: 'Users & Roles', path: '/users', icon: Users });
      }
      if (isCompanyAdmin(currentUser)) {
        adminItems.push({ label: 'Company Profile', path: '/company-profile', icon: Building2 });
      }
      navSections.push({
        title: 'ADMINISTRATION',
        items: adminItems
      });
    }
  }

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-40 lg:hidden backdrop-blur-xs"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed top-0 left-0 bottom-0 z-40 w-[240px] bg-gradient-to-b from-[#0B192C] via-[#0E2038] to-[#081322] text-slate-300 flex flex-col border-r border-slate-800/80 shadow-xl transition-transform duration-200 ease-in-out lg:translate-x-0 overflow-hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Brand Block */}
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-md shadow-blue-950/50">
              <Compass className="w-5 h-5 text-white stroke-[2.2]" />
            </div>
            <div>
              <span className="font-extrabold text-white text-lg tracking-tight font-sans block leading-none">
                Geo<span className="text-blue-400">Track</span>
              </span>
              <span className="text-[10px] font-medium text-slate-400 block mt-1 tracking-wide">
                {superAdmin ? 'SaaS Owner Console' : 'Drilling Management'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="lg:hidden text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer transition"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Menu */}
        <nav className="relative z-10 flex-1 overflow-y-auto px-3.5 py-4 space-y-5 no-scrollbar">
          {navSections.map((section, sIdx) => (
            <div key={sIdx} className="space-y-1">
              {section.title && (
                <p className="px-3 pb-1 text-[10px] font-bold text-slate-400/75 uppercase tracking-widest">
                  {section.title}
                </p>
              )}

              {section.items.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={Boolean(item.end)}
                  onClick={onClose}
                  className={({ isActive }) =>
                    `group flex items-center gap-3 px-3.5 py-2.5 text-[13px] rounded-xl transition-all duration-150 ${
                      isActive
                        ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-950/40'
                        : 'text-slate-300 font-medium hover:text-white hover:bg-white/[0.08]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon
                        className={`w-[18px] h-[18px] shrink-0 transition-colors ${
                          isActive ? 'text-white' : 'text-slate-400 group-hover:text-blue-300'
                        }`}
                      />
                      <span className="flex-1 truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        {/* Subtle Bottom Accent & Logout */}
        <div className="relative z-10 p-3.5 border-t border-white/10 bg-[#081322]/90">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 text-[13px] font-semibold rounded-xl text-slate-300 hover:text-rose-300 hover:bg-rose-500/10 transition cursor-pointer"
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
};
