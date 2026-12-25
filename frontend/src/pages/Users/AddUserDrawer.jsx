import React, { useState, useEffect } from 'react';
import { Drawer } from '../../components/ui/Drawer';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { useApp } from '../../context/AppContext';
import { Mail, User, Phone, Lock } from 'lucide-react';

export const AddUserDrawer = ({ isOpen, onClose, initialData = null, onSubmit, isSubmitting = false }) => {
  const { addUser, updateUser, projects } = useApp();
  const isEditing = Boolean(initialData && initialData.id);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    mobile: '',
    role: '',
    password: '',
    projectAccess: '',
    status: 'Active'
  });

  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (initialData) {
      const normalizedRole = (initialData.role || initialData.role_name || 'ENGINEER')
        .toUpperCase()
        .replace(/\s+/g, '_');
      setFormData({
        name: initialData.full_name || initialData.name || '',
        email: initialData.email || '',
        mobile: initialData.phone || initialData.mobile || '',
        role: ['ADMIN', 'MANAGER', 'ENGINEER', 'SITE_MANAGER'].includes(normalizedRole) ? normalizedRole : 'ENGINEER',
        password: '',
        projectAccess: initialData.projectAccess || '',
        status: initialData.is_active || initialData.status === 'Active' ? 'Active' : 'Inactive'
      });
    } else {
      setFormData({
        name: '',
        email: '',
        mobile: '',
        role: 'ENGINEER',
        password: '',
        projectAccess: '',
        status: 'Active'
      });
    }
    setErrors({});
  }, [initialData, isOpen]);

  const roleOptions = [
    { value: 'ADMIN', label: 'Admin' },
    { value: 'MANAGER', label: 'Manager' },
    { value: 'ENGINEER', label: 'Engineer' },
    { value: 'SITE_MANAGER', label: 'Site Manager' }
  ];

  const isStrongPassword = (pwd) =>
    pwd.length >= 8 && /[A-Z]/.test(pwd) && /[a-z]/.test(pwd) && /\d/.test(pwd);

  const validate = () => {
    const errs = {};
    if (!formData.name.trim()) errs.name = 'Full Name is required';
    if (!formData.email.trim()) {
      errs.email = 'Email address is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address';
    }
    if (!isEditing) {
      if (!formData.password) {
        errs.password = 'Password is required (min 8 chars, upper/lower/digit)';
      } else if (!isStrongPassword(formData.password)) {
        errs.password = 'Must be 8+ chars with uppercase, lowercase, and a number';
      }
    } else if (formData.password && !isStrongPassword(formData.password)) {
      errs.password = 'Must be 8+ chars with uppercase, lowercase, and a number';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    if (onSubmit) {
      onSubmit(formData);
    } else {
      if (isEditing) {
        await updateUser(initialData.id, formData);
      } else {
        await addUser(formData);
      }
      onClose();
    }
  };

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? "Edit User Account" : "Create User Account"}
      subtitle={isEditing ? `Modify credentials and permissions for ${initialData?.name || initialData?.full_name}` : "Grant role-based access for field and office staff"}
      width="w-full max-w-[480px]"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : isEditing ? 'Update User' : 'Create User'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Full Name"
          required
          icon={User}
          placeholder="e.g. Bhavesh Shah"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          error={errors.name}
        />

        <Input
          label="Email Address"
          type="email"
          required
          icon={Mail}
          placeholder="e.g. bhavesh.shah@geotrack.com"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          error={errors.email}
        />

        <Input
          label="Mobile Phone Number"
          icon={Phone}
          placeholder="e.g. +91 98254 56789"
          value={formData.mobile}
          onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
        />

        <Input
          label={isEditing ? "Change Password (optional)" : "Account Password"}
          type="password"
          required={!isEditing}
          icon={Lock}
          placeholder={isEditing ? "Leave blank to keep existing password" : "Enter secure password (min. 8 characters)"}
          value={formData.password}
          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          error={errors.password}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="System Role"
            required
            value={formData.role}
            onChange={(e) => setFormData({ ...formData, role: e.target.value })}
            options={roleOptions}
          />

          <Select
            label="Account Status"
            value={formData.status}
            onChange={(e) => setFormData({ ...formData, status: e.target.value })}
            options={['Active', 'Inactive']}
          />
        </div>

        <Select
          label="Assigned Project Access Scope"
          value={formData.projectAccess}
          onChange={(e) => setFormData({ ...formData, projectAccess: e.target.value })}
          options={[
            'All Projects',
            ...projects.map((p) => p.name || p.project_name)
          ]}
        />
      </form>
    </Drawer>
  );
};
