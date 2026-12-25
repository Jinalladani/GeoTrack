import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { projectApi } from '../api/projectApi';
import { boreholeApi } from '../api/boreholeApi';
import { sampleApi } from '../api/sampleApi';
import { dashboardApi } from '../api/dashboardApi';
import { userApi } from '../api/userApi';
import { clientApi } from '../api/clientApi';
import { photoApi } from '../api/photoApi';
import { notificationApi } from '../api/notificationApi';
import { authApi } from '../api/authApi';
import { canManageProject, canViewUsers, isSuperAdmin } from '../utils/rbac';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  // Current user & role session
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const token = localStorage.getItem('geotrack_token');
      const u = localStorage.getItem('geotrack_user');
      if (token && u) {
        return JSON.parse(u);
      }
      return null;
    } catch {
      return null;
    }
  });

  const [currentRole, setCurrentRoleState] = useState(() => {
    return localStorage.getItem('geotrack_role') || 'Admin';
  });

  const [currentProjectId, setCurrentProjectIdState] = useState(() => {
    try {
      localStorage.removeItem('geotrack_selected_proj');
    } catch { }
    return 'ALL';
  });

  // REAL DATABASE STATE
  const [projects, setProjects] = useState([]);
  const currentProjectIdRef = useRef(currentProjectId);
  const projectsRef = useRef(projects);
  const currentUserRef = useRef(currentUser);
  useEffect(() => {
    currentProjectIdRef.current = currentProjectId;
  }, [currentProjectId]);
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);
  useEffect(() => {
    currentUserRef.current = currentUser;
  }, [currentUser]);
  const [clients, setClients] = useState([]);
  const [boreholes, setBoreholes] = useState([]);
  const [samples, setSamples] = useState([]);
  const [dashboardMetrics, setDashboardMetrics] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [users, setUsers] = useState([]);
  const [siteManagers, setSiteManagers] = useState([]);
  const [projectManagers, setProjectManagers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [activityLog, setActivityLog] = useState([]);

  // Loading & Error states
  const [isLoading, setIsLoading] = useState(true);
  const [apiError, setApiError] = useState(null);
  const [toasts, setToasts] = useState([]);

  // Toast Helpers
  const addToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Fetch all core datasets from Flask + PostgreSQL
  const refreshAll = useCallback(async (projId = currentProjectId) => {
    const token = localStorage.getItem('geotrack_token');
    if (!token) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setApiError(null);
    let activeUser = null;
    try {
      activeUser = JSON.parse(localStorage.getItem('geotrack_user') || 'null') || currentUserRef.current;
    } catch {
      activeUser = currentUserRef.current;
    }
    const callerIsSuperAdmin = isSuperAdmin(activeUser);
    const allowOperational = !callerIsSuperAdmin && canManageProject(activeUser);
    const allowCompanyRead = !callerIsSuperAdmin;
    const allowUsersList = !callerIsSuperAdmin && canViewUsers(activeUser);
    try {
      const [
        projectsRes,
        clientsRes,
        boreholesRes,
        samplesRes,
        dashRes,
        photosRes,
        documentsRes,
        usersRes,
        siteManagersRes,
        projectManagersRes,
        rolesRes,
        notifRes
      ] = await Promise.allSettled([
        allowCompanyRead ? projectApi.getProjects({ limit: 200 }) : Promise.resolve({ data: [] }),
        allowOperational ? clientApi.getClients({ include_projects: true }) : Promise.resolve({ data: [] }),
        allowCompanyRead ? boreholeApi.getBoreholes({ limit: 1000 }) : Promise.resolve({ data: [] }),
        allowCompanyRead ? sampleApi.getSamples({ limit: 1000 }) : Promise.resolve({ data: [] }),
        allowCompanyRead ? dashboardApi.getDashboardSummary((projId && projId !== 'ALL') ? projId : null) : Promise.resolve({ data: null }),
        allowCompanyRead ? photoApi.getPhotos((projId && projId !== 'ALL') ? { project_id: projId } : {}) : Promise.resolve({ data: [] }),
        allowCompanyRead ? photoApi.getDocuments((projId && projId !== 'ALL') ? { project_id: projId } : {}) : Promise.resolve({ data: [] }),
        allowUsersList ? userApi.getUsers() : Promise.resolve({ data: [] }),
        allowOperational ? userApi.getSiteManagers() : Promise.resolve({ data: [] }),
        allowOperational ? userApi.getProjectManagers() : Promise.resolve({ data: [] }),
        allowOperational ? userApi.getRoles() : Promise.resolve({ data: [] }),
        notificationApi.getNotifications()
      ]);

      if (projectsRes.status === 'fulfilled' && projectsRes.value?.data) {
        setProjects(projectsRes.value.data);
      } else {
        setProjects([]);
      }

      if (clientsRes.status === 'fulfilled' && clientsRes.value?.data) {
        setClients(clientsRes.value.data);
      } else {
        setClients([]);
      }

      if (boreholesRes.status === 'fulfilled' && boreholesRes.value?.data) {
        setBoreholes(boreholesRes.value.data);
      } else {
        setBoreholes([]);
      }

      if (samplesRes.status === 'fulfilled' && samplesRes.value?.data) {
        setSamples(samplesRes.value.data);
      } else {
        setSamples([]);
      }

      if (dashRes.status === 'fulfilled' && dashRes.value?.data) {
        setDashboardMetrics(dashRes.value.data);
      }

      if (photosRes.status === 'fulfilled' && photosRes.value?.data) {
        setPhotos(photosRes.value.data);
      } else {
        setPhotos([]);
      }

      if (documentsRes.status === 'fulfilled' && documentsRes.value?.data) {
        setDocuments(documentsRes.value.data);
      } else {
        setDocuments([]);
      }

      if (usersRes.status === 'fulfilled' && usersRes.value?.data) {
        setUsers(usersRes.value.data);
      } else {
        setUsers([]);
      }

      if (siteManagersRes.status === 'fulfilled' && siteManagersRes.value?.data) {
        setSiteManagers(siteManagersRes.value.data);
      } else {
        setSiteManagers([]);
      }

      if (projectManagersRes.status === 'fulfilled' && projectManagersRes.value?.data) {
        setProjectManagers(projectManagersRes.value.data);
      } else {
        setProjectManagers([]);
      }

      if (rolesRes.status === 'fulfilled' && rolesRes.value?.data) {
        setRoles(rolesRes.value.data);
      } else {
        setRoles([]);
      }

      if (notifRes.status === 'fulfilled' && notifRes.value?.data) {
        setNotifications(notifRes.value.data);
      } else {
        setNotifications([]);
      }

    } catch (err) {
      console.error("Failed to connect to backend API:", err);
      setApiError("Unable to connect to PostgreSQL backend. Ensure Flask server is running.");
      addToast("Failed to connect to backend API", "error");
    } finally {
      setIsLoading(false);
    }
  }, [currentProjectId, addToast]);

  // Initial load
  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Sync role & project changes
  const setCurrentRole = useCallback((newRole) => {
    setCurrentRoleState(newRole);
    localStorage.setItem('geotrack_role', newRole);
    addToast(`Active role switched to ${newRole}`, 'info');
  }, [addToast]);

  const loginSession = useCallback((userData, token) => {
    if (token) {
      localStorage.setItem('geotrack_token', token);
    }
    if (userData) {
      localStorage.setItem('geotrack_user', JSON.stringify(userData));
      setCurrentUser(userData);
      const role = (userData.roles && userData.roles[0]) || userData.role || 'Admin';
      setCurrentRoleState(role);
      localStorage.setItem('geotrack_role', role);
    }
    setTimeout(() => {
      refreshAll();
    }, 50);
  }, [refreshAll]);

  const logout = useCallback(async () => {
    await authApi.logout();
    setCurrentUser(null);
    setCurrentRoleState('Admin');
    if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }, []);

  const setCurrentProjectId = useCallback((projId, options = {}) => {
    const nextId = projId || 'ALL';
    if (nextId === currentProjectIdRef.current) {
      return;
    }
    currentProjectIdRef.current = nextId;
    setCurrentProjectIdState(nextId);

    if (options?.silent) return;
    if (nextId === 'ALL') {
      addToast('Active filter switched to All Projects', 'info');
      return;
    }
    const selected = (projectsRef.current || []).find((p) => p.id === nextId);
    if (selected) {
      addToast(`Active project changed: ${selected.project_name || selected.name}`, 'info');
    }
  }, [addToast]);

  const fetchDashboardMetrics = useCallback(async (projId = null) => {
    try {
      const pId = (!projId || projId === 'ALL') ? null : projId;
      const res = await dashboardApi.getDashboardSummary(pId);
      if (res && res.data) {
        setDashboardMetrics(res.data);
        return res.data;
      }
    } catch (err) {
      console.error("Failed to fetch dashboard metrics:", err);
    }
    return null;
  }, []);

  const currentProject = (currentProjectId && currentProjectId !== 'ALL')
    ? (projects.find((p) => p.id === currentProjectId) || projects[0] || null)
    : (projects[0] || null);

  // Real Database CRUD Operations

  // 1. Projects
  const createProject = async (projectData) => {
    try {
      const res = await projectApi.createProject({
        project_code: projectData.code || projectData.project_code,
        project_name: projectData.name || projectData.project_name,
        loi_no: projectData.loi_no || projectData.loiNo || '',
        stretch: projectData.stretch || '',
        client_id: projectData.client_id || projectData.clientId || null,
        location: projectData.location,
        status: (projectData.status || 'NOT_STARTED').toUpperCase().replace(/\s+/g, '_'),
        start_date: projectData.startDate || projectData.start_date,
        end_date: projectData.endDate || projectData.end_date,
        target_boreholes: parseInt(projectData.targetBoreholes || projectData.target_boreholes, 10) || null,
        description: projectData.description,
        project_manager_id: projectData.project_manager_id || null,
        site_manager_ids: Array.isArray(projectData.site_manager_ids) ? projectData.site_manager_ids : [],
        documents: projectData.documents || []
      });
      addToast(`Project "${res.data.project_name}" created successfully!`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to create project", 'error');
      throw error;
    }
  };

  const updateProject = async (id, updatedFields) => {
    try {
      const payload = {
        project_name: updatedFields.name || updatedFields.project_name,
        loi_no: updatedFields.loi_no !== undefined ? updatedFields.loi_no : (updatedFields.loiNo || ''),
        stretch: updatedFields.stretch !== undefined ? updatedFields.stretch : '',
        client_id: updatedFields.client_id !== undefined ? updatedFields.client_id : (updatedFields.clientId || null),
        status: updatedFields.status ? updatedFields.status.toUpperCase().replace(/\s+/g, '_') : undefined,
        location: updatedFields.location,
        start_date: updatedFields.startDate || updatedFields.start_date,
        end_date: updatedFields.endDate || updatedFields.end_date,
        target_boreholes: parseInt(updatedFields.targetBoreholes || updatedFields.target_boreholes, 10) || null,
        description: updatedFields.description
      };
      if (updatedFields.project_manager_id !== undefined) {
        payload.project_manager_id = updatedFields.project_manager_id || null;
      }
      if (Array.isArray(updatedFields.site_manager_ids)) {
        payload.site_manager_ids = updatedFields.site_manager_ids;
      }
      if (updatedFields.code || updatedFields.project_code) {
        payload.project_code = updatedFields.code || updatedFields.project_code;
      }
      if (updatedFields.documents && updatedFields.documents.length > 0) {
        payload.documents = updatedFields.documents;
      }
      const res = await projectApi.updateProject(id, payload);
      addToast('Project updated successfully.', 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to update project", 'error');
      throw error;
    }
  };

  const deleteProject = async (id) => {
    try {
      await projectApi.deleteProject(id);
      addToast('Project deleted successfully.', 'info');
      await refreshAll();
    } catch (error) {
      addToast(error.message || "Failed to delete project", 'error');
      throw error;
    }
  };

  // 2. Clients CRUD
  const createClient = async (clientData) => {
    try {
      const res = await clientApi.createClient(clientData);
      addToast(`Client "${res.data.name}" created successfully!`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to create client", 'error');
      throw error;
    }
  };

  const updateClient = async (id, updatedFields) => {
    try {
      const res = await clientApi.updateClient(id, updatedFields);
      addToast(`Client "${res.data.name}" updated successfully.`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to update client", 'error');
      throw error;
    }
  };

  const toggleClientStatus = async (id) => {
    try {
      const res = await clientApi.toggleClientStatus(id);
      addToast(res.message || 'Client status updated.', 'info');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to toggle client status", 'error');
      throw error;
    }
  };

  const deleteClient = async (id) => {
    try {
      await clientApi.deleteClient(id);
      addToast('Client removed successfully.', 'info');
      await refreshAll();
    } catch (error) {
      addToast(error.message || "Failed to delete client", 'error');
      throw error;
    }
  };

  // 3. Boreholes
  const addBorehole = async (bhData) => {
    try {
      const res = await boreholeApi.createBorehole({
        project_id: bhData.projectId || bhData.project_id || currentProjectId,
        borehole_no: bhData.bhNo || bhData.borehole_no,
        chainage_text: bhData.chainage || bhData.chainage_text,
        chainage_value: bhData.chainageValue || bhData.chainage_value,
        latitude: bhData.latitude,
        longitude: bhData.longitude,
        rl: bhData.rl,
        location_type: bhData.locationType || bhData.location_type || 'Ground',
        planned_depth: parseFloat(bhData.plannedDepth || bhData.planned_depth || 20.0),
        actual_depth: parseFloat(bhData.actualDepth || bhData.actual_depth || 0.0),
        status: bhData.status || 'NOT_STARTED',
        drilling_contractor: bhData.siteManager || bhData.site_manager || bhData.drillingContractor || bhData.drilling_contractor,
        remarks: bhData.remarks,
        start_date: bhData.startDate || bhData.start_date || null,
        end_date: bhData.endDate || bhData.end_date || null
      });
      addToast(`Borehole "${res.data.borehole_no}" added successfully!`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to add borehole", 'error');
      throw error;
    }
  };

  const updateBorehole = async (id, updatedFields) => {
    try {
      const payload = {
        ...updatedFields
      };
      if (updatedFields.bhNo !== undefined) payload.borehole_no = updatedFields.bhNo;
      if (updatedFields.projectId !== undefined) payload.project_id = updatedFields.projectId;
      if (updatedFields.chainage !== undefined) payload.chainage_text = updatedFields.chainage;
      if (updatedFields.locationType !== undefined) payload.location_type = updatedFields.locationType;
      if (updatedFields.plannedDepth !== undefined) payload.planned_depth = parseFloat(updatedFields.plannedDepth) || 0;
      if (updatedFields.actualDepth !== undefined) payload.actual_depth = parseFloat(updatedFields.actualDepth) || 0;
      if (updatedFields.siteManager !== undefined) payload.drilling_contractor = updatedFields.siteManager;
      if (updatedFields.startDate !== undefined) payload.start_date = updatedFields.startDate || null;
      if (updatedFields.endDate !== undefined) payload.end_date = updatedFields.endDate || null;

      // Optimistically update local state immediately so all views reflect changes without lag
      setBoreholes((prev) =>
        prev.map((b) => (String(b.id) === String(id) ? {
          ...b,
          ...payload,
          actual_depth: payload.actual_depth !== undefined ? payload.actual_depth : b.actual_depth,
          planned_depth: payload.planned_depth !== undefined ? payload.planned_depth : b.planned_depth,
          status: payload.status !== undefined ? payload.status : b.status
        } : b))
      );

      const res = await boreholeApi.updateBorehole(id, payload);
      addToast('Borehole updated successfully.', 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to update borehole", 'error');
      throw error;
    }
  };

  const deleteBorehole = async (id) => {
    try {
      await boreholeApi.deleteBorehole(id);
      addToast('Borehole deleted.', 'info');
      await refreshAll();
    } catch (error) {
      addToast(error.message || "Failed to delete borehole", 'error');
      throw error;
    }
  };

  // 4. Samples
  const addSample = async (sampleData) => {
    try {
      const res = await sampleApi.createSample(sampleData);
      addToast(`Sample "${res.data?.sample_code || 'Record'}" registered!`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to create sample", 'error');
      throw error;
    }
  };

  const updateSample = async (id, sampleData) => {
    try {
      const res = await sampleApi.updateSample(id, sampleData);
      addToast(`Sample "${res.data?.sample_code || 'Record'}" updated successfully!`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to update sample", 'error');
      throw error;
    }
  };

  const deleteSample = async (id) => {
    try {
      setSamples((prev) => prev.filter((s) => s.id !== id));
      await sampleApi.deleteSample(id);
      addToast('Sample deleted successfully.', 'info');
      await refreshAll();
      return true;
    } catch (error) {
      addToast(error.message || "Failed to delete sample", 'error');
      throw error;
    }
  };

  // 5. Users CRUD
  const addUser = async (userData) => {
    try {
      const res = await userApi.createUser(userData);
      addToast(`User "${res.data.full_name || res.data.name}" registered!`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to add user", 'error');
      throw error;
    }
  };

  const updateUser = async (id, userData) => {
    try {
      const res = await userApi.updateUser(id, userData);
      addToast(`User "${res.data.full_name || res.data.name}" updated!`, 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to update user", 'error');
      throw error;
    }
  };

  const toggleUserStatus = async (id) => {
    try {
      const res = await userApi.toggleUserStatus(id);
      addToast(res.message || 'User status updated.', 'info');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to toggle user status", 'error');
      throw error;
    }
  };

  const deleteUser = async (id) => {
    try {
      await userApi.deleteUser(id);
      addToast('User account deleted.', 'info');
      await refreshAll();
    } catch (error) {
      addToast(error.message || "Failed to delete user", 'error');
      throw error;
    }
  };

  // 8. Photos
  const uploadPhoto = async (photoData) => {
    try {
      let projId = photoData.project_id || (currentProjectId !== 'ALL' ? currentProjectId : null);
      if (!projId && photoData.borehole_id) {
        const foundBh = (boreholes || []).find((b) => b.id === photoData.borehole_id);
        if (foundBh) projId = foundBh.project_id;
      }
      if (!projId && projects && projects.length > 0) {
        projId = projects[0].id;
      }

      const payload = {
        project_id: projId,
        borehole_id: photoData.borehole_id || null,
        category: photoData.category || 'Site Photo',
        file_name: photoData.file_name || 'site_photo.jpg',
        file_url: photoData.file_url || photoData.url,
        thumbnail_url: photoData.thumbnail_url || photoData.file_url || photoData.url,
        description: photoData.description || photoData.title || photoData.caption || '',
        title: photoData.title || photoData.description || ''
      };

      const res = await photoApi.uploadPhoto(payload);
      addToast('Photo uploaded successfully!', 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to upload photo", 'error');
      throw error;
    }
  };

  const deletePhoto = async (id) => {
    try {
      await photoApi.deletePhoto(id);
      addToast('Photo deleted successfully.', 'info');
      await refreshAll();
    } catch (error) {
      addToast(error.message || "Failed to delete photo", 'error');
      throw error;
    }
  };

  const uploadDocument = async (docData) => {
    try {
      let projId = docData.project_id || (currentProjectId !== 'ALL' ? currentProjectId : null);
      if (!projId && docData.borehole_id) {
        const foundBh = (boreholes || []).find((b) => b.id === docData.borehole_id);
        if (foundBh) projId = foundBh.project_id;
      }
      if (!projId && projects && projects.length > 0) {
        projId = projects[0].id;
      }
      const payload = {
        project_id: projId,
        borehole_id: docData.borehole_id || null,
        title: docData.title || docData.file_name || 'Document',
        category: docData.category || 'Technical Document',
        file_name: docData.file_name || 'document.pdf',
        file_url: docData.file_url,
        file_type: docData.file_type || 'application/octet-stream',
        file_size: docData.file_size || null,
        description: docData.description || ''
      };
      const res = await photoApi.uploadDocument(payload);
      addToast('Document uploaded successfully!', 'success');
      await refreshAll();
      return res.data;
    } catch (error) {
      addToast(error.message || "Failed to upload document", 'error');
      throw error;
    }
  };

  const deleteDocument = async (id) => {
    try {
      await photoApi.deleteDocument(id);
      addToast('Document deleted successfully.', 'info');
      await refreshAll();
    } catch (error) {
      addToast(error.message || "Failed to delete document", 'error');
      throw error;
    }
  };

  // Activity logger
  const logActivity = (action, tag = 'System') => {
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newEntry = {
      id: `act-${Date.now()}`,
      time: timeStr,
      user: currentUser?.full_name || 'User',
      role: currentRole,
      action,
      tag
    };
    setActivityLog((prev) => [newEntry, ...prev]);
  };

  const value = {
    // Session & Roles
    currentUser,
    setCurrentUser,
    currentRole,
    setCurrentRole,
    loginSession,
    logout,
    currentProjectId,
    setCurrentProjectId,
    currentProject,

    // Real Data
    projects,
    clients,
    boreholes,
    samples,
    sptRecords: (samples || []).filter((s) => s.sample_type === 'SPT' || s.sampleType === 'SPT'),
    udsRecords: (samples || []).filter((s) => s.sample_type === 'UDS' || s.sampleType === 'UDS'),
    dashboardMetrics,
    setDashboardMetrics,
    fetchDashboardMetrics,
    photos,
    documents,
    users,
    siteManagers,
    projectManagers,
    roles,
    notifications,
    activityLog,

    // Status
    isLoading,
    apiError,
    toasts,
    addToast,
    removeToast,
    refreshAll,

    // Actions
    createProject,
    updateProject,
    deleteProject,
    createClient,
    updateClient,
    toggleClientStatus,
    deleteClient,
    addBorehole,
    updateBorehole,
    deleteBorehole,
    addSample,
    updateSample,
    deleteSample,
    addUser,
    updateUser,
    toggleUserStatus,
    deleteUser,
    uploadPhoto,
    deletePhoto,
    uploadDocument,
    deleteDocument,
    logActivity
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
