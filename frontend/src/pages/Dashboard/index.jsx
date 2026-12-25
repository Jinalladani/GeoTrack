import React, { useState } from 'react';
import { AdminDashboard } from './AdminDashboard';
import { CreateProjectDrawer } from '../Projects/CreateProjectDrawer';

export const DashboardPage = () => {
  const [createProjectOpen, setCreateProjectOpen] = useState(false);

  return (
    <>
      <AdminDashboard
        onOpenCreateProject={() => setCreateProjectOpen(true)}
      />

      {/* Reusable Create Project Drawer */}
      <CreateProjectDrawer
        isOpen={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
      />
    </>
  );
};
