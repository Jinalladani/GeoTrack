import React, { useState, useMemo } from 'react';
import {
  Users as UsersIcon,
  Plus,
  ShieldCheck,
  UserCheck,
  HardHat,
  Edit2,
  Trash2,
  RefreshCw,
  Download,
  ToggleLeft,
  ToggleRight,
  Layers
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ActionMenu } from '../../components/ui/ActionMenu';
import { Modal } from '../../components/ui/Modal';
import {
  ListPageHero,
  ListFilterBar,
  ListPaginationFooter,
  LIST_CARD_CLASS,
  LIST_TABLE_CLASS,
  LIST_THEAD_CLASS,
  LIST_TH_CLASS,
  LIST_TBODY_CLASS,
  LIST_TR_CLASS,
  LIST_TD_CLASS,
  LIST_CODE_PILL_CLASS
} from '../../components/ui/ListPageShell';
import { AddUserDrawer } from './AddUserDrawer';
import { canManageUsers, canDeleteUser } from '../../utils/rbac';

export const UsersPage = () => {
  const { users = [], addUser, updateUser, toggleUserStatus, deleteUser, addToast, refreshAll, currentUser } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedUserForEdit, setSelectedUserForEdit] = useState(null);
  const [userToDelete, setUserToDelete] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const adminPanelUsers = useMemo(() => {
    return users.filter((u) => {
      const roleCodes = [...(Array.isArray(u.roles) ? u.roles : []), u.role, u.role_name]
        .filter(Boolean)
        .map((r) => String(r).toUpperCase().replace(/\s+/g, '_'));
      return !roleCodes.includes('SUPER_ADMIN');
    });
  }, [users]);

  const filteredUsers = useMemo(() => {
    return adminPanelUsers.filter((u) => {
      const q = searchQuery.toLowerCase();
      const uName = u.name || u.full_name || '';
      const uEmail = u.email || '';
      const uPhone = u.phone || u.mobile || '';
      const uProjectAccess = u.projectAccess || '';
      const uRole = u.role || u.role_name || '';

      const matchesSearch =
        q === '' ||
        uName.toLowerCase().includes(q) ||
        uEmail.toLowerCase().includes(q) ||
        uPhone.toLowerCase().includes(q) ||
        uProjectAccess.toLowerCase().includes(q);

      const matchesRole =
        roleFilter === '' ||
        uRole.toUpperCase() === roleFilter.toUpperCase() ||
        (u.roles && u.roles.some((r) => r.toUpperCase() === roleFilter.toUpperCase()));

      const matchesStatus =
        statusFilter === '' ||
        (statusFilter === 'Active' && u.is_active) ||
        (statusFilter === 'Inactive' && !u.is_active);

      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [adminPanelUsers, searchQuery, roleFilter, statusFilter]);

  const totalPages = Math.ceil(filteredUsers.length / pageSize) || 1;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedUsers = filteredUsers.slice(startIndex, startIndex + pageSize);

  const handleOpenCreate = () => {
    setSelectedUserForEdit(null);
    setDrawerOpen(true);
  };

  const handleOpenEdit = (user) => {
    setSelectedUserForEdit(user);
    setDrawerOpen(true);
  };

  const handleFormSubmit = async (formData) => {
    setIsSubmitting(true);
    try {
      if (selectedUserForEdit && selectedUserForEdit.id) {
        await updateUser(selectedUserForEdit.id, formData);
      } else {
        await addUser(formData);
      }
      setDrawerOpen(false);
      setSelectedUserForEdit(null);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (user) => {
    try {
      await toggleUserStatus(user.id);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!userToDelete) return;
    setIsSubmitting(true);
    try {
      await deleteUser(userToDelete.id);
      setUserToDelete(null);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCSV = () => {
    if (adminPanelUsers.length === 0) {
      addToast('No users to export', 'warning');
      return;
    }
    const headers = ['Full Name', 'Email', 'Phone', 'Role', 'Status', 'Project Access', 'Last Login'];
    const rows = adminPanelUsers.map((u) => [
      `"${u.full_name || u.name || ''}"`,
      `"${u.email || ''}"`,
      `"${u.phone || u.mobile || ''}"`,
      `"${u.role_name || u.role || ''}"`,
      `"${u.is_active ? 'Active' : 'Inactive'}"`,
      `"${u.projectAccess || 'All Projects'}"`,
      `"${u.lastActive || u.last_login_at || 'Never'}"`
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `geotrack_users_${new Date().toISOString().substring(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    addToast('User directory exported to CSV', 'success');
  };

  const adminCount = adminPanelUsers.filter((u) => {
    const r = (u.role || '').toUpperCase().replace(/\s+/g, '_');
    const rolesArr = (u.roles || []).map((x) => String(x).toUpperCase());
    return r === 'ADMIN' || rolesArr.includes('ADMIN');
  }).length;
  const managerCount = adminPanelUsers.filter((u) => {
    const r = (u.role || '').toUpperCase();
    return r === 'MANAGER' || (r.includes('MANAGER') && !r.includes('SITE'));
  }).length;
  const engineerCount = adminPanelUsers.filter((u) => u.role && u.role.toUpperCase().includes('ENGINEER')).length;
  const siteManagerCount = adminPanelUsers.filter((u) => {
    const r = (u.role || '').toUpperCase();
    return r === 'SITE_MANAGER' || r === 'SITE MANAGER' || (r.includes('SITE') && r.includes('MANAGER'));
  }).length;

  return (
    <div className="space-y-4 w-full">
      <ListPageHero
        icon={UsersIcon}
        title="Users & Role Access"
        subtitle="Manage organization team members: Admins, Managers, Engineers, and Site Managers."
        stats={[
          { label: 'Admins', value: adminCount, icon: ShieldCheck, tone: 'blue' },
          { label: 'Managers', value: managerCount, icon: UserCheck, tone: 'indigo' },
          { label: 'Engineers', value: engineerCount, icon: HardHat, tone: 'green' },
          { label: 'Site Managers', value: siteManagerCount, icon: HardHat, tone: 'amber' }
        ]}
      />

      <ListFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
        }}
        searchPlaceholder="Search by name, email, phone, or project..."
        filters={[
          {
            key: 'role',
            icon: ShieldCheck,
            value: roleFilter,
            onChange: (val) => {
              setRoleFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: '', label: 'Role: All' },
              { value: 'ADMIN', label: 'Admin' },
              { value: 'MANAGER', label: 'Manager' },
              { value: 'ENGINEER', label: 'Engineer' },
              { value: 'SITE_MANAGER', label: 'Site Manager' }
            ]
          },
          {
            key: 'status',
            icon: Layers,
            value: statusFilter,
            onChange: (val) => {
              setStatusFilter(val);
              setCurrentPage(1);
            },
            options: [
              { value: '', label: 'Status: All' },
              { value: 'Active', label: 'Active' },
              { value: 'Inactive', label: 'Inactive' }
            ]
          }
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                refreshAll();
                addToast('Users list refreshed.', 'info');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              <span>Export CSV</span>
            </button>

            {canManageUsers(currentUser) && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add User</span>
              </button>
            )}
          </>
        }
      />

      {paginatedUsers.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="No users match your criteria"
          description={canManageUsers(currentUser) ? 'Try clearing search filters or add a new user.' : 'Try clearing search filters.'}
          actionLabel={canManageUsers(currentUser) ? 'Add User' : undefined}
          onAction={canManageUsers(currentUser) ? handleOpenCreate : undefined}
        />
      ) : (
        <div className={LIST_CARD_CLASS}>
          <div className="hidden md:block w-full overflow-x-auto">
            <table className={LIST_TABLE_CLASS}>
              <thead className={LIST_THEAD_CLASS}>
                <tr>
                  <th className={`${LIST_TH_CLASS} text-center w-12`}>#</th>
                  <th className={LIST_TH_CLASS}>User</th>
                  <th className={LIST_TH_CLASS}>Email</th>
                  <th className={LIST_TH_CLASS}>Role</th>
                  <th className={LIST_TH_CLASS}>Project Access Scope</th>
                  <th className={`${LIST_TH_CLASS} text-center`}>Status</th>
                  <th className={LIST_TH_CLASS}>Last Active</th>
                  <th className={`${LIST_TH_CLASS} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className={LIST_TBODY_CLASS}>
                {paginatedUsers.map((user, idx) => {
                  const displayName = user.full_name || user.name || 'Unknown User';
                  const displayAvatar = user.avatar || displayName.substring(0, 2).toUpperCase();
                  const displayRole = user.role_name || user.role || 'Member';
                  const rowNum = startIndex + idx + 1;

                  return (
                    <tr key={user.id} className={LIST_TR_CLASS}>
                      <td className={`${LIST_TD_CLASS} text-center font-semibold text-slate-500`}>{rowNum}</td>
                      <td className={LIST_TD_CLASS}>
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#0B192C] text-white flex items-center justify-center font-bold text-xs shrink-0">
                            {displayAvatar}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900">{displayName}</div>
                            <div className="text-xs text-slate-400">{user.phone || user.mobile || 'No phone'}</div>
                          </div>
                        </div>
                      </td>
                      <td className={`${LIST_TD_CLASS} text-slate-600`}>{user.email}</td>
                      <td className={LIST_TD_CLASS}>
                        <span className={LIST_CODE_PILL_CLASS}>{displayRole}</span>
                      </td>
                      <td className={`${LIST_TD_CLASS} text-slate-700 max-w-xs truncate`}>
                        {user.projectAccess || 'All Projects'}
                      </td>
                      <td className={`${LIST_TD_CLASS} text-center`}>
                        {canManageUsers(currentUser) ? (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(user)}
                            title="Click to toggle status"
                            className="cursor-pointer"
                          >
                            <StatusBadge status={user.is_active ? 'Active' : 'Inactive'} size="sm" />
                          </button>
                        ) : (
                          <StatusBadge status={user.is_active ? 'Active' : 'Inactive'} size="sm" />
                        )}
                      </td>
                      <td className={`${LIST_TD_CLASS} text-slate-500`}>
                        {user.lastActive || (user.last_login_at ? user.last_login_at.substring(0, 10) : 'Never')}
                      </td>
                      <td className={`${LIST_TD_CLASS} text-right`}>
                        {canManageUsers(currentUser) ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(user)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                              title="Edit User"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <ActionMenu
                              direction={idx >= paginatedUsers.length - 2 ? 'up' : 'auto'}
                              items={[
                                { label: 'Edit User Account', icon: Edit2, onClick: () => handleOpenEdit(user) },
                                {
                                  label: user.is_active ? 'Deactivate Account' : 'Activate Account',
                                  icon: user.is_active ? ToggleLeft : ToggleRight,
                                  onClick: () => handleToggleStatus(user)
                                },
                                ...(canDeleteUser(currentUser)
                                  ? [
                                      { divider: true },
                                      {
                                        label: 'Delete User Account',
                                        icon: Trash2,
                                        danger: true,
                                        onClick: () => setUserToDelete(user)
                                      }
                                    ]
                                  : [])
                              ]}
                            />
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">View Only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden p-3 space-y-3 bg-slate-50/50">
            {paginatedUsers.map((user) => {
              const displayName = user.full_name || user.name || 'Unknown User';
              const displayAvatar = user.avatar || displayName.substring(0, 2).toUpperCase();
              const displayRole = user.role_name || user.role || 'Member';
              return (
                <div key={user.id} className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-[#0B192C] text-white flex items-center justify-center font-bold text-xs shrink-0">
                        {displayAvatar}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm">{displayName}</h3>
                        <p className="text-xs text-slate-400">{user.email}</p>
                      </div>
                    </div>
                    <StatusBadge status={user.is_active ? 'Active' : 'Inactive'} size="xs" />
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className={LIST_CODE_PILL_CLASS}>{displayRole}</span>
                    {canManageUsers(currentUser) && (
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(user)}
                        className="font-bold text-blue-600 cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <ListPaginationFooter
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setCurrentPage(1);
            }}
            totalItems={filteredUsers.length}
            itemLabel="users"
            onPageChange={setCurrentPage}
          />
        </div>
      )}

      <AddUserDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        initialData={selectedUserForEdit}
        onSubmit={handleFormSubmit}
        isSubmitting={isSubmitting}
      />

      <Modal
        isOpen={Boolean(userToDelete)}
        onClose={() => setUserToDelete(null)}
        title="Delete User Account Confirmation"
        subtitle={`Are you sure you want to delete ${userToDelete?.name || userToDelete?.full_name}?`}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setUserToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={handleDeleteConfirm} disabled={isSubmitting}>
              {isSubmitting ? 'Deleting...' : 'Delete User'}
            </Button>
          </>
        }
      >
        <p className="text-xs text-slate-600">
          This action will permanently delete the user account and revoke system access. This action cannot be undone.
        </p>
      </Modal>
    </div>
  );
};

export default UsersPage;
