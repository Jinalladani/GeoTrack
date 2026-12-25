import React from 'react';
import { Navigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { hasRole } from '../../utils/rbac';
import { ShieldAlert } from 'lucide-react';

export const RoleRoute = ({ allowedRoles = [], children }) => {
  const { currentUser } = useApp();

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  const isPermitted = hasRole(currentUser, allowedRoles);

  if (!isPermitted) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-slate-50 min-h-[60vh]">
        <div className="max-w-md w-full bg-white rounded-2xl p-6 border border-slate-200 shadow-md text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Your current account role does not have authorization to view or manage this administrative section.
          </p>
          <div className="pt-2">
            <a
              href="/"
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition"
            >
              Return to Dashboard
            </a>
          </div>
        </div>
      </div>
    );
  }

  return children;
};

export default RoleRoute;
