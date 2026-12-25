import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  Compass,
  CheckCircle2
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { authApi } from '../../api/authApi';
import { isSuperAdmin } from '../../utils/rbac';
import loginHeroImg from '../../assets/geotrack-login-hero.jpg';

const CURRENT_YEAR = new Date().getFullYear();

export const LoginPage = () => {
  const { loginSession, addToast } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // If already authenticated, redirect to role-appropriate home
  useEffect(() => {
    const token = localStorage.getItem('geotrack_token');
    if (token) {
      try {
        const storedUser = JSON.parse(localStorage.getItem('geotrack_user') || 'null');
        navigate(isSuperAdmin(storedUser) ? '/super-admin' : '/', { replace: true });
      } catch {
        navigate('/', { replace: true });
      }
    }
  }, [navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMessage('Please enter both email address and password.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await authApi.login(cleanEmail, password);

      if (response && response.success && response.data?.token) {
        const { token, user } = response.data;
        loginSession(user, token);
        addToast(response.message || `Welcome back, ${user.full_name || 'User'}!`, 'success');

        const defaultHome = isSuperAdmin(user) ? '/super-admin' : '/';
        const fromPath = location.state?.from?.pathname;
        const safeTarget =
          fromPath && ((isSuperAdmin(user) && fromPath.startsWith('/super-admin')) || (!isSuperAdmin(user) && !fromPath.startsWith('/super-admin')))
            ? fromPath
            : defaultHome;
        navigate(safeTarget, { replace: true });
      } else {
        const msg = response?.message || 'Authentication failed. Please verify your credentials.';
        setErrorMessage(msg);
      }
    } catch (error) {
      console.error('Login error:', error);
      const msg = error.message || 'Invalid email or password. Please try again.';
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-white text-slate-900 flex flex-col lg:flex-row selection:bg-blue-600 selection:text-white">
      {/* LEFT SIDE: GeoTrack Branding, Drilling Visuals & Features */}
      <div className="hidden lg:flex lg:w-[52%] relative overflow-hidden bg-[#0B192C] text-white flex-col justify-between p-10 xl:p-14">
        {/* Background Editorial Drilling & Engineer Photo */}
        <img
          src={loginHeroImg}
          alt="Geotechnical engineer at drilling rig site"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />

        {/* Deep Navy & Blue Editorial Gradient Overlays */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#081322] via-[#0B192C]/75 to-[#081322]/55" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#081322]/90 via-[#0F213A]/55 to-transparent" />

        {/* Subtle Decorative Blue Sweep Ring */}
        <div className="absolute -left-24 top-1/4 w-[420px] h-[420px] rounded-full border-[38px] border-blue-500/15 pointer-events-none" />
        <div className="absolute -right-28 -bottom-24 w-[360px] h-[360px] rounded-full border-[32px] border-blue-400/10 pointer-events-none" />

        {/* Top Badge */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/55 border border-blue-400/35 backdrop-blur-md text-xs font-semibold text-blue-300">
            <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse" />
            Geotechnical &amp; Drilling SaaS
          </div>
        </div>

        {/* Center / Lower Editorial Content */}
        <div className="relative z-10 max-w-lg space-y-6 my-auto pt-16">
          <div className="space-y-2">
            <h1 className="text-4xl xl:text-5xl font-extrabold tracking-tight leading-[1.08] text-white">
              Welcome to
              <span className="block text-blue-400 mt-1">GeoTrack</span>
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed pt-1">
              Precision borehole logging, GPS site tracking, and central geotechnical laboratory reporting in one unified workspace.
            </p>
          </div>

          {/* Core Feature Pillars */}
          <div className="space-y-2.5 text-sm font-semibold text-slate-100">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Field Data Collection &amp; Daily Drilling Logs</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Automated IS:2720 Borelog &amp; RFI Reporting</span>
            </div>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Laboratory Queue, Sample &amp; GIS Management</span>
            </div>
          </div>
        </div>

        {/* Bottom Trust Strip */}
        <div className="relative z-10 flex items-center gap-4 pt-6 border-t border-white/10">
          <div className="flex -space-x-2.5">
            {['GT', 'BH', 'IS', 'QA'].map((tag) => (
              <div
                key={tag}
                className="w-9 h-9 rounded-full bg-[#0F213A] border-2 border-blue-500/80 text-blue-300 flex items-center justify-center text-[11px] font-bold shadow-md"
              >
                {tag}
              </div>
            ))}
          </div>
          <p className="text-xs text-slate-300 leading-snug max-w-xs">
            Built for geotechnical teams managing infrastructure projects, drilling rigs, and accredited laboratories.
          </p>
        </div>
      </div>

      {/* RIGHT SIDE: Clean White Login Form with Project Name & Logo */}
      <div className="w-full lg:w-[48%] min-h-screen bg-white flex flex-col justify-between px-6 py-8 sm:px-12 xl:px-20">
        {/* Top subtle bar on mobile/desktop */}
        <div className="flex items-center justify-end">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>Encrypted Session &bull; RBAC Protected</span>
          </div>
        </div>

        {/* Centered White Login Form */}
        <div className="w-full max-w-[400px] mx-auto my-auto py-8">
          {/* GeoTrack Logo + Project Name */}
          <div className="flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-sm ring-4 ring-blue-50">
              <Compass className="w-6 h-6 text-white stroke-[2.2]" />
            </div>
            <div>
              <span className="text-2xl font-extrabold tracking-tight text-slate-900 block leading-none">
                Geo<span className="text-blue-600">Track</span>
              </span>
              <span className="text-[11px] font-medium text-slate-500">
                Geotechnical Investigation Platform
              </span>
            </div>
          </div>

          {/* Heading */}
          <div className="mb-6">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Sign in
            </h2>
            <p className="text-xs text-slate-500 mt-1.5">
              Enter your registered email and password to continue to your workspace.
            </p>
          </div>

          {/* Error Alert */}
          {errorMessage && (
            <div className="mb-5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-start gap-2.5 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
              <span className="leading-tight font-medium">{errorMessage}</span>
            </div>
          )}

          {/* Credentials Form */}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Email address <span className="text-blue-600">*</span>
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="name@company.com"
                  required
                  autoComplete="email"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900 placeholder:text-slate-400 transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-800 mb-1.5">
                Password <span className="text-blue-600">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMessage) setErrorMessage('');
                  }}
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 text-slate-900 placeholder:text-slate-400 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-600 border-slate-300 focus:ring-blue-600 cursor-pointer"
                />
                <span className="text-xs text-slate-600 font-medium">Remember me</span>
              </label>

              <span className="text-xs font-semibold text-blue-600">
                Contact Admin for reset
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 py-3 px-4 rounded-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-sm transition shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing in...
                </span>
              ) : (
                <span>Sign in</span>
              )}
            </button>
          </form>

          <div className="mt-8 pt-5 border-t border-slate-200 flex items-center justify-center gap-2 text-[11px] text-slate-500">
            <span className="w-2 h-2 rounded-full bg-blue-600" />
            <span>Isolated Company &amp; Super Admin Workspaces</span>
          </div>
        </div>

        {/* Footer */}
        <footer className="text-center text-[11px] text-slate-400">
          &copy; {CURRENT_YEAR} GeoTrack Software Platform. All rights reserved.
        </footer>
      </div>
    </div>
  );
};

export default LoginPage;
