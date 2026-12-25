import React, { useState, useRef, useEffect } from 'react';
import { useLocation, Link } from 'react-router-dom';
import {
  Menu,
  Search,
  ChevronDown,
  Check,
  LogOut,
  Folder,
  Filter
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { isSuperAdmin } from '../../utils/rbac';

export const Header = ({ onOpenSidebar }) => {
  const {
    currentRole,
    currentProjectId,
    setCurrentProjectId,
    fetchDashboardMetrics,
    currentProject,
    projects,
    boreholes,
    currentUser,
    logout
  } = useApp();

  const location = useLocation();

  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState('');
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const projectDropdownRef = useRef(null);
  const userMenuRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (projectDropdownRef.current && !projectDropdownRef.current.contains(e.target)) {
        setProjectDropdownOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const superAdmin = isSuperAdmin(currentUser);
  const isDashboardRoute = location.pathname === '/' || location.pathname === '/dashboard';

  const getBreadcrumbs = () => {
    const path = location.pathname;
    if (path.startsWith('/super-admin')) {
      const saParts = [{ label: 'Platform Admin', path: '/super-admin' }];
      if (path === '/super-admin') saParts.push({ label: 'Dashboard', path: '/super-admin' });
      else if (path.startsWith('/super-admin/companies')) saParts.push({ label: 'Companies', path: '/super-admin/companies' });
      else if (path.startsWith('/super-admin/users')) saParts.push({ label: 'Company Admins', path: '/super-admin/users' });
      else if (path.startsWith('/super-admin/subscriptions')) saParts.push({ label: 'Subscriptions', path: '/super-admin/subscriptions' });
      else if (path.startsWith('/super-admin/roles')) saParts.push({ label: 'Roles & Permissions', path: '/super-admin/roles' });
      else if (path.startsWith('/super-admin/settings')) saParts.push({ label: 'Settings', path: '/super-admin/settings' });
      return saParts;
    }

    if (path === '/') return [{ label: 'Dashboard', path: '/' }];

    const parts = [{ label: 'Dashboard', path: '/' }];
    if (path.startsWith('/projects')) {
      parts.push({ label: 'Projects', path: '/projects' });
      if (path !== '/projects') {
        parts.push({ label: currentProject?.project_name || currentProject?.name || 'Project Details', path });
      }
    } else if (path.startsWith('/clients')) {
      parts.push({ label: 'Clients', path: '/clients' });
    } else if (path.startsWith('/boreholes')) {
      parts.push({ label: 'Boreholes', path: '/boreholes' });
      if (path !== '/boreholes') {
        parts.push({ label: 'Borehole Details', path });
      }
    } else if (path.startsWith('/samples')) {
      parts.push({ label: 'Samples & SPT', path: '/samples' });
    } else if (path.startsWith('/photos')) {
      parts.push({ label: 'Photos & Documents', path: '/photos' });
    } else if (path.startsWith('/maps')) {
      parts.push({ label: 'Maps / GIS', path: '/maps' });
    } else if (path.startsWith('/users')) {
      parts.push({ label: 'Users & Roles', path: '/users' });
    } else if (path.startsWith('/company-profile')) {
      parts.push({ label: 'Company Profile', path: '/company-profile' });
    }
    return parts;
  };

  const breadcrumbs = getBreadcrumbs();

  const selectedProjId = currentProjectId || 'ALL';
  const isAllProjects = selectedProjId === 'ALL';
  const activeProjObj = !isAllProjects
    ? (projects || []).find((p) => String(p.id) === String(selectedProjId)) || currentProject
    : null;

  const headerProjectOptions = projectSearch.trim()
    ? (projects || []).filter((p) => {
        const q = projectSearch.toLowerCase();
        return (
          (p.project_name || p.name || '').toLowerCase().includes(q) ||
          (p.project_code || p.code || '').toLowerCase().includes(q) ||
          (p.client_name || p.client || '').toLowerCase().includes(q)
        );
      })
    : projects || [];

  const handleHeaderProjectSelect = (id) => {
    setCurrentProjectId(id);
    if (fetchDashboardMetrics) {
      fetchDashboardMetrics(id === 'ALL' ? null : id);
    }
    setProjectDropdownOpen(false);
    setProjectSearch('');
  };

  const userInitials =
    (currentUser?.full_name || currentUser?.name || 'User')
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'GT';
  const userName = currentUser?.full_name || currentUser?.name || currentUser?.email || 'User';
  const userRole = (currentUser?.roles && currentUser?.roles[0]) || currentRole || 'Member';

  return (
    <header className="sticky top-0 z-30 h-14 sm:h-16 bg-white border-b border-slate-200 px-3 sm:px-6 flex items-center justify-between gap-3 shadow-2xs">
      {/* Left Side: Mobile Hamburger & Dashboard / Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenSidebar}
          className="lg:hidden text-slate-500 hover:text-slate-800 p-1.5 rounded-md hover:bg-slate-100 transition shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav className="flex items-center gap-1.5 text-sm font-medium min-w-0">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={idx}>
              {idx > 0 && <span className="text-slate-300 text-xs">/</span>}
              <Link
                to={crumb.path}
                className={`hover:text-blue-600 transition truncate max-w-[160px] sm:max-w-[260px] ${
                  idx === breadcrumbs.length - 1
                    ? 'font-bold text-slate-900 text-sm sm:text-base'
                    : 'hidden sm:inline text-xs text-slate-500'
                }`}
              >
                {crumb.label}
              </Link>
            </React.Fragment>
          ))}
        </nav>
      </div>

      {/* Right Side: Project Dropdown (before vertical line) + User Name */}
      <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
        {/* Project Dropdown (shown on Dashboard only before the vertical divider) */}
        {!superAdmin && isDashboardRoute && (
          <div className="relative" ref={projectDropdownRef}>
            <button
              type="button"
              onClick={() => setProjectDropdownOpen((prev) => !prev)}
              className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 text-xs transition cursor-pointer shadow-2xs"
            >
              <Folder className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="text-left leading-tight">
                <span className="text-[10px] text-slate-400 font-medium hidden sm:block">Project</span>
                <span className="font-bold text-slate-900 max-w-[115px] sm:max-w-[200px] truncate block">
                  {isAllProjects
                    ? `All Projects (${(projects || []).length})`
                    : activeProjObj?.project_name || activeProjObj?.name || 'Project'}
                </span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>

            {projectDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-[min(19rem,calc(100vw-1.5rem))] bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50 text-xs text-slate-700 animate-fade-in">
                <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-[11px] uppercase tracking-wider flex items-center gap-1.5">
                    <Filter className="w-3.5 h-3.5 text-blue-600" />
                    Switch Project
                  </span>
                  {!isAllProjects && (
                    <button
                      type="button"
                      onClick={() => handleHeaderProjectSelect('ALL')}
                      className="text-[11px] text-blue-600 hover:underline font-semibold cursor-pointer"
                    >
                      Reset to All
                    </button>
                  )}
                </div>

                {(projects || []).length > 3 && (
                  <div className="p-2 border-b border-slate-100">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={projectSearch}
                        onChange={(e) => setProjectSearch(e.target.value)}
                        placeholder="Search project..."
                        className="w-full bg-slate-50 border border-slate-200 rounded-md pl-8 pr-2.5 py-1 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500"
                        autoFocus
                      />
                    </div>
                  </div>
                )}

                <div className="max-h-64 overflow-y-auto py-1">
                  <button
                    type="button"
                    onClick={() => handleHeaderProjectSelect('ALL')}
                    className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer ${
                      isAllProjects ? 'bg-blue-50 font-bold text-blue-900' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Folder className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <div className="font-semibold text-slate-900">All Projects</div>
                        <div className="text-[10px] text-slate-400 font-normal">Company-wide overview</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {(projects || []).length}
                      </span>
                      {isAllProjects && <Check className="w-3.5 h-3.5 text-blue-600" />}
                    </div>
                  </button>

                  <div className="my-1 border-t border-slate-100" />

                  {headerProjectOptions.map((proj) => {
                    const isSelected = String(selectedProjId) === String(proj.id);
                    const projBhCount = (boreholes || []).filter(
                      (b) => String(b.project_id || b.projectId) === String(proj.id)
                    ).length;
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => handleHeaderProjectSelect(proj.id)}
                        className={`w-full text-left px-3 py-2 flex items-center justify-between hover:bg-slate-50 transition cursor-pointer ${
                          isSelected ? 'bg-blue-50 text-blue-900' : ''
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="font-semibold text-slate-900 truncate">
                            {proj.project_name || proj.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                            {(proj.project_code || proj.code) && (
                              <span className="font-mono font-medium text-slate-600 bg-slate-100 px-1 rounded text-[9px]">
                                {proj.project_code || proj.code}
                              </span>
                            )}
                            <span>{proj.client_name || proj.client || 'Client'}</span>
                            <span>•</span>
                            <span>{projBhCount} BH</span>
                          </div>
                        </div>
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0 ml-1" />}
                      </button>
                    );
                  })}

                  {headerProjectOptions.length === 0 && (
                    <div className="px-3 py-4 text-center text-slate-400 text-xs">
                      No projects found
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* User Profile Info & Menu (with vertical line before Name) */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-2 pl-2.5 sm:pl-3 border-l border-slate-200 hover:opacity-85 transition cursor-pointer text-left group"
            title="User Account"
          >
            <div className="w-8 h-8 rounded-full bg-[#0B192C] text-white flex items-center justify-center font-bold text-xs shadow-xs group-hover:ring-2 group-hover:ring-blue-500">
              {userInitials}
            </div>
            <div className="hidden sm:block text-left">
              <div className="text-xs font-bold text-slate-900 leading-tight">
                {userName}
              </div>
              <div className="text-[10px] text-slate-500 font-medium">
                {userRole}
              </div>
            </div>
          </button>

          {userMenuOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-50 animate-fade-in">
              <div className="px-3 py-2 border-b border-slate-100">
                <p className="text-xs font-bold text-slate-900 truncate">{userName}</p>
                <p className="text-[10px] text-slate-500 truncate">{currentUser?.email || ''}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  logout();
                }}
                className="w-full text-left px-3 py-2 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2 border-t border-slate-100 cursor-pointer transition"
              >
                <LogOut className="w-3.5 h-3.5 text-rose-500" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
