import React, { useState, useEffect } from 'react';
import {
  Container,
  Paper,
  Typography,
  Box,
  TextField,
  Button,
  Grid,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  CircularProgress,
  IconButton,
  InputAdornment,
  Card,
  CardContent,
  Divider,
  Chip,
  Stepper,
  Step,
  StepLabel,
  Switch,
  FormControlLabel,
  Checkbox,
  Autocomplete,
} from '@mui/material';
import { 
  Save, 
  ArrowBack, 
  Visibility, 
  VisibilityOff,
  Person,
  Lock,
  Business,
  School,
  Phone,
  Email,
  Badge,
  Security,
  Search,
  SelectAll,
  Deselect,
  Restore,
} from '@mui/icons-material';
import { useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { getApiUrl } from '../config/api';
import { PERMISSIONS, ROLE_PERMISSIONS } from '../utils/constants';

const UserForm = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditMode = Boolean(id);

  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
  const isSuperAdmin = currentUser.role === 'super_admin';

  const [loading, setLoading] = useState(false);
  const [fetchLoading, setFetchLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [institutions, setInstitutions] = useState([]);
  const [roles, setRoles] = useState([]); // Dynamic roles state
  const [organizations, setOrganizations] = useState([]);

  const [permissionSearch, setPermissionSearch] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    institution: '',
    organization: '',
    phone: '',
    useCustomPermissions: false,
    customPermissions: [],
    linkedStudents: [],
  });
  const [availableStudents, setAvailableStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  useEffect(() => {
    // Set default institution for non-super admins
    if (!isSuperAdmin && currentUser.institution) {
      setFormData(prev => ({
        ...prev,
        institution: currentUser.institution._id || currentUser.institution
      }));
    }

    fetchInstitutions();
    fetchRoles();
    fetchOrganizations();

    if (isEditMode) {
      fetchUser();
    }
  }, [id]);

  useEffect(() => {
    const needsStudents = formData.role === 'student' || formData.role === 'parent';
    if (!needsStudents || !formData.institution) {
      setAvailableStudents([]);
      return;
    }
    const loadStudents = async () => {
      try {
        setLoadingStudents(true);
        const token = localStorage.getItem('token');
        const res = await axios.get(
          `${getApiUrl('admissions')}?institution=${formData.institution}&status=enrolled`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setAvailableStudents(res.data?.data || []);
      } catch (err) {
        setAvailableStudents([]);
      } finally {
        setLoadingStudents(false);
      }
    };
    loadStudents();
  }, [formData.role, formData.institution]);

  const fetchInstitutions = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(getApiUrl('institutions'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      setInstitutions(response.data.data);
    } catch (err) {
      console.error('Failed to fetch institutions:', err);
    }
  };

  const fetchRoles = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(getApiUrl('roles'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      setRoles(response.data.data);
    } catch (err) {
      console.error('Failed to fetch roles:', err);
    }
  };

  const fetchOrganizations = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await axios.get(getApiUrl('organizations'), {
        headers: { Authorization: `Bearer ${token}` }
      });
      setOrganizations(response.data.data);
    } catch (err) {
      console.error('Failed to fetch organizations:', err);
    }
  };

  const fetchUser = async () => {
    try {
      setFetchLoading(true);
      const token = localStorage.getItem('token');
      const response = await axios.get(
        getApiUrl(`users/${id}`),
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      const userData = response.data.data;
      setFormData({
        name: userData.name || '',
        email: userData.email || '',
        password: '',
        confirmPassword: '',
        role: userData.role || 'student',
        institution: userData.institution?._id || userData.institution || '',
        organization: userData.organization?._id || userData.organization || '',
        phone: userData.phone || '',
        useCustomPermissions: Boolean(userData.useCustomPermissions),
        customPermissions: Array.isArray(userData.customPermissions) ? userData.customPermissions : [],
        linkedStudents: Array.isArray(userData.linkedStudents)
          ? userData.linkedStudents.map(s => s._id || s)
          : [],
      });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to fetch user');
    } finally {
      setFetchLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({
      ...formData,
      [name]: value
    });
  };

  const getDefaultPermissionsForRole = (roleName) => {
    const roleObj = roles.find(r => r.name === roleName);
    const perms = roleObj?.permissions || ROLE_PERMISSIONS[roleName] || [];
    return perms.filter(p => p !== '*');
  };

  const handleToggleCustomPermissions = (checked) => {
    setFormData(prev => {
      const nextPerms = checked && (!prev.customPermissions || prev.customPermissions.length === 0)
        ? getDefaultPermissionsForRole(prev.role)
        : prev.customPermissions;
      return {
        ...prev,
        useCustomPermissions: checked,
        customPermissions: nextPerms
      };
    });
  };

  const handleUserPermissionToggle = (perm) => {
    setFormData(prev => {
      const exists = prev.customPermissions.includes(perm);
      return {
        ...prev,
        customPermissions: exists
          ? prev.customPermissions.filter(p => p !== perm)
          : [...prev.customPermissions, perm]
      };
    });
  };

  const handleUserGroupToggle = (groupPerms) => {
    setFormData(prev => {
      const allSelected = groupPerms.every(p => prev.customPermissions.includes(p));
      if (allSelected) {
        return {
          ...prev,
          customPermissions: prev.customPermissions.filter(p => !groupPerms.includes(p))
        };
      }
      const toAdd = groupPerms.filter(p => !prev.customPermissions.includes(p));
      return {
        ...prev,
        customPermissions: [...prev.customPermissions, ...toAdd]
      };
    });
  };

  const allAssignablePermissions = Object.values(PERMISSIONS)
    .flatMap(group => Object.values(group))
    .filter(p => isSuperAdmin || p !== 'system:manage');

  const permissionGroupEntries = Object.entries(PERMISSIONS).map(([groupKey, perms]) => ({
    name: groupKey,
    label: groupKey.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    permissions: Object.values(perms).filter(p => isSuperAdmin || p !== 'system:manage')
  })).filter(g => g.permissions.length > 0);

  const formatPermAction = (perm) => {
    const action = perm.split(':')[1] || perm;
    if (action === 'stats') return 'View Stats';
    return action.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  };

  const validateForm = () => {
    if (!formData.name || !formData.email || !formData.role) {
      setError('Please fill in all required fields');
      return false;
    }

    // Institution is required for all roles except super_admin, finance_manager, and organization_admin
    const isOrgLevelRole = formData.role === 'finance_manager' || formData.role === 'organization_admin';
    if (formData.role !== 'super_admin' && !isOrgLevelRole && !formData.institution) {
      setError('Institution is required for this role');
      return false;
    }

    if (isOrgLevelRole && !formData.organization) {
      setError(`Organization is required for ${getRoleLabel(formData.role)}`);
      return false;
    }

    if (!isEditMode) {
      if (!formData.password) {
        setError('Password is required');
        return false;
      }
      if (formData.password.length < 6) {
        setError('Password must be at least 6 characters');
        return false;
      }
      if (formData.password !== formData.confirmPassword) {
        setError('Passwords do not match');
        return false;
      }
    } else if (formData.password) {
      // If updating password in edit mode
      if (formData.password.length < 6) {
        setError('Password must be at least 6 characters');
        return false;
      }
      if (formData.password !== formData.confirmPassword) {
        setError('Passwords do not match');
        return false;
      }
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    if (!validateForm()) {
      setLoading(false);
      return;
    }

    try {
      const token = localStorage.getItem('token');

      // Prepare data - remove confirmPassword and empty password (in edit mode)
      const submitData = { ...formData };
      delete submitData.confirmPassword;
      if (isEditMode && !submitData.password) {
        delete submitData.password;
      }

      // Remove institution field if role is super_admin, finance_manager, or organization_admin or if it's empty
      if (submitData.role === 'super_admin' || submitData.role === 'finance_manager' || submitData.role === 'organization_admin') {
        delete submitData.institution;
      } else if (!submitData.institution || submitData.institution === '') {
        delete submitData.institution;
      }

      if (submitData.role !== 'finance_manager' && submitData.role !== 'organization_admin') {
        delete submitData.organization;
      }

      if (submitData.role !== 'student' && submitData.role !== 'parent') {
        delete submitData.linkedStudents;
      }

      delete submitData.department;

      if (isEditMode) {
        await axios.put(
          getApiUrl(`users/${id}`),
          submitData,
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );
        setSuccess('User updated successfully!');
      } else {
        await axios.post(
          getApiUrl('users'),
          submitData,
          {
            headers: { Authorization: `Bearer ${token}` }
          }
        );
        setSuccess('User created successfully!');
      }

      setTimeout(() => {
        navigate('/users');
      }, 1500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save user');
    } finally {
      setLoading(false);
    }
  };

  if (fetchLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  const getRoleColor = (role) => {
    switch (role) {
      case 'super_admin': return 'error';
      case 'admin': return 'primary';
      case 'organization_admin': return 'secondary';
      case 'admission_officer': return 'warning';
      case 'finance_manager': return 'secondary';
      case 'teacher': return 'info';
      case 'student': return 'success';
      case 'parent': return 'secondary';
      default: return 'default';
    }
  };

  const getRoleLabel = (role) => {
    switch (role) {
      case 'super_admin': return 'Super Admin';
      case 'admin': return 'Admin';
      case 'organization_admin': return 'Organization Admin';
      case 'admission_officer': return 'Admission Officer';
      case 'finance_manager': return 'Finance Manager';
      case 'teacher': return 'Teacher';
      case 'student': return 'Student';
      case 'parent': return 'Parent / Guardian';
      default: return role ? role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '';
    }
  };

  return (
    <Box>
      <Container maxWidth="lg" sx={{ mt: 3, mb: 4 }}>
      {/* Header Section */}
      <Box sx={{ mb: 3 }}>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => navigate('/users')}
          sx={{ mb: 2, color: 'text.secondary' }}
        >
          Back to Users
        </Button>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box
            sx={{
              width: 56,
              height: 56,
              borderRadius: 2,
              background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px 0 rgba(102, 126, 234, 0.39)',
            }}
          >
            <Person sx={{ fontSize: 32, color: 'white' }} />
          </Box>
          <Box>
            <Typography variant="h4" fontWeight="800" gutterBottom>
              {isEditMode ? 'Edit User' : 'Create New User'}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {isEditMode 
                ? 'Update user information and permissions' 
                : 'Add a new user to the system with appropriate role and access'}
            </Typography>
          </Box>
        </Box>
      </Box>

      {error && (
        <Alert 
          severity="error" 
          sx={{ mb: 3, borderRadius: 2 }} 
          onClose={() => setError('')}
        >
          {error}
        </Alert>
      )}

      {success && (
        <Alert 
          severity="success" 
          sx={{ mb: 3, borderRadius: 2 }}
        >
          {success}
        </Alert>
      )}

      {/* Form */}
      <Box component="form" onSubmit={handleSubmit}>
        <Grid container spacing={3}>
          {/* Basic Information Card */}
          <Grid item xs={12}>
            <Card 
              elevation={0}
              sx={{ 
                border: '1px solid #e0e0e0',
                borderRadius: 3,
                overflow: 'hidden'
              }}
            >
              <Box
                sx={{
                  background: 'linear-gradient(135deg, #667eea15 0%, #764ba215 100%)',
                  p: 2.5,
                  borderBottom: '1px solid #e0e0e0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2
                }}
              >
                <Person sx={{ color: '#667eea', fontSize: 28 }} />
                <Box>
                  <Typography variant="h6" fontWeight="700">
                    Basic Information
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Personal details and contact information
                  </Typography>
                </Box>
              </Box>
              <CardContent sx={{ p: 3 }}>

                <Grid container spacing={3}>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      required
                      label="Full Name"
                      name="name"
                      value={formData.name}
                      onChange={handleChange}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Person color="action" />
                          </InputAdornment>
                        ),
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: 2,
                        }
                      }}
                    />
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      required
                      type="email"
                      label="Email Address"
                      name="email"
                      value={formData.email}
                      onChange={handleChange}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Email color="action" />
                          </InputAdornment>
                        ),
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: 2,
                        }
                      }}
                    />
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      label="Phone Number"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Phone color="action" />
                          </InputAdornment>
                        ),
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: 2,
                        }
                      }}
                    />
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <FormControl 
                      fullWidth 
                      required
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: 2,
                        }
                      }}
                    >
                      <InputLabel>User Role</InputLabel>
                      <Select
                        name="role"
                        value={formData.role}
                        onChange={handleChange}
                        label="User Role"
                        startAdornment={
                          <InputAdornment position="start" sx={{ ml: 1 }}>
                            <Badge color="action" />
                          </InputAdornment>
                        }
                      >
                        {(roles.length > 0
                          ? roles
                          : Object.keys(ROLE_PERMISSIONS).map(r => ({ _id: r, name: r, isSystemRole: true }))
                        ).map((role) => {
                          const isSuperAdminRole = role.name === 'super_admin';
                          if (isSuperAdminRole && !isSuperAdmin) return null;
                          
                          return (
                            <MenuItem key={role._id} value={role.name}>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Chip 
                                  label={getRoleLabel(role.name)} 
                                  color={getRoleColor(role.name)} 
                                  size="small" 
                                  variant={role.isSystemRole ? 'filled' : 'outlined'}
                                />
                              </Box>
                            </MenuItem>
                          );
                        })}
                      </Select>
                    </FormControl>
                    {formData.role && (
                      <Box sx={{ mt: 1 }}>
                        <Chip 
                          label={getRoleLabel(formData.role)} 
                          color={getRoleColor(formData.role)} 
                          size="small"
                          icon={<Security />}
                        />
                      </Box>
                    )}
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* Organization & Access Card */}
          <Grid item xs={12}>
            <Card 
              elevation={0}
              sx={{ 
                border: '1px solid #e0e0e0',
                borderRadius: 3,
                overflow: 'hidden'
              }}
            >
              <Box
                sx={{
                  background: 'linear-gradient(135deg, #667eea15 0%, #764ba215 100%)',
                  p: 2.5,
                  borderBottom: '1px solid #e0e0e0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2
                }}
              >
                <Business sx={{ color: '#667eea', fontSize: 28 }} />
                <Box>
                  <Typography variant="h6" fontWeight="700">
                    Organization & Access
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Assign institution or organization access
                  </Typography>
                </Box>
              </Box>
              <CardContent sx={{ p: 3 }}>
                <Grid container spacing={3}>
                  <Grid item xs={12}>
                    {(formData.role === 'finance_manager' || formData.role === 'organization_admin') ? (
                      <FormControl 
                        fullWidth 
                        required
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: 2,
                          }
                        }}
                      >
                        <InputLabel>Organization</InputLabel>
                        <Select
                          name="organization"
                          value={formData.organization}
                          onChange={handleChange}
                          label="Organization"
                          startAdornment={
                            <InputAdornment position="start" sx={{ ml: 1 }}>
                              <Business color="action" />
                            </InputAdornment>
                          }
                        >
                          {organizations.length === 0 ? (
                            <MenuItem disabled>No organizations available</MenuItem>
                          ) : (
                            organizations.map((org) => (
                              <MenuItem key={org._id} value={org._id}>
                                <Box>
                                  <Typography variant="body1">{org.name}</Typography>
                                </Box>
                              </MenuItem>
                            ))
                          )}
                        </Select>
                      </FormControl>
                    ) : (
                      <FormControl 
                        fullWidth 
                        required={formData.role !== 'super_admin'}
                        disabled={formData.role === 'super_admin'}
                        sx={{
                          '& .MuiOutlinedInput-root': {
                            borderRadius: 2,
                          }
                        }}
                      >
                        <InputLabel>Institution</InputLabel>
                        <Select
                          name="institution"
                          value={formData.institution}
                          onChange={handleChange}
                          label="Institution"
                          disabled={!isSuperAdmin || formData.role === 'super_admin'}
                          startAdornment={
                            <InputAdornment position="start" sx={{ ml: 1 }}>
                              <School color="action" />
                            </InputAdornment>
                          }
                        >
                          {institutions.length === 0 ? (
                            <MenuItem disabled>No institutions available</MenuItem>
                          ) : (
                            institutions.map((inst) => (
                              <MenuItem key={inst._id} value={inst._id}>
                                <Box>
                                  <Typography variant="body1">{inst.name}</Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {inst.code} • {inst.type}
                                  </Typography>
                                </Box>
                              </MenuItem>
                            ))
                          )}
                        </Select>
                      </FormControl>
                    )}
                    {formData.role === 'super_admin' && (
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        Super Admin has access to all institutions across all organizations
                      </Typography>
                    )}
                    {(formData.role === 'organization_admin' || formData.role === 'finance_manager') && (
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                        {getRoleLabel(formData.role)} has access to all campuses under the selected organization
                      </Typography>
                    )}
                    {(formData.role === 'student' || formData.role === 'parent') && (
                      <Box sx={{ mt: 2.5 }}>
                        <Autocomplete
                          multiple
                          loading={loadingStudents}
                          options={availableStudents}
                          value={availableStudents.filter(s => (formData.linkedStudents || []).includes(s._id))}
                          onChange={(_, selected) => {
                            setFormData(prev => ({
                              ...prev,
                              linkedStudents: selected.map(s => s._id),
                            }));
                          }}
                          getOptionLabel={(opt) => {
                            const name = opt.personalDetails?.name || opt.personalInfo?.name || 'Unnamed';
                            const cls = opt.class?.name || '';
                            const roll = opt.rollNumber ? `Roll #${opt.rollNumber}` : '';
                            return [name, cls, roll].filter(Boolean).join(' • ');
                          }}
                          isOptionEqualToValue={(opt, val) => opt._id === val._id}
                          renderInput={(params) => (
                            <TextField
                              {...params}
                              label="Link Student Record(s) for Portal Access (Optional)"
                              placeholder="Search by student name or roll #..."
                              helperText="Explicitly link student(s) (or siblings for a parent account). If left empty, the portal also auto-matches by email/phone."
                            />
                          )}
                        />
                      </Box>
                    )}
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* Password Card */}
          <Grid item xs={12}>
            <Card 
              elevation={0}
              sx={{ 
                border: '1px solid #e0e0e0',
                borderRadius: 3,
                overflow: 'hidden'
              }}
            >
              <Box
                sx={{
                  background: 'linear-gradient(135deg, #667eea15 0%, #764ba215 100%)',
                  p: 2.5,
                  borderBottom: '1px solid #e0e0e0',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2
                }}
              >
                <Lock sx={{ color: '#667eea', fontSize: 28 }} />
                <Box>
                  <Typography variant="h6" fontWeight="700">
                    {isEditMode ? 'Change Password (Optional)' : 'Set Password'}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {isEditMode 
                      ? 'Leave blank to keep current password' 
                      : 'Create a secure password for the user'}
                  </Typography>
                </Box>
              </Box>
              <CardContent sx={{ p: 3 }}>
                <Grid container spacing={3}>
                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      required={!isEditMode}
                      type={showPassword ? 'text' : 'password'}
                      label="Password"
                      name="password"
                      value={formData.password}
                      onChange={handleChange}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Lock color="action" />
                          </InputAdornment>
                        ),
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              onClick={() => setShowPassword(!showPassword)}
                              edge="end"
                              size="small"
                            >
                              {showPassword ? <VisibilityOff /> : <Visibility />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                      helperText={isEditMode ? "Leave blank to keep current password" : "Minimum 6 characters"}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: 2,
                        }
                      }}
                    />
                  </Grid>

                  <Grid item xs={12} md={6}>
                    <TextField
                      fullWidth
                      required={!isEditMode || formData.password}
                      type={showConfirmPassword ? 'text' : 'password'}
                      label="Confirm Password"
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Lock color="action" />
                          </InputAdornment>
                        ),
                        endAdornment: (
                          <InputAdornment position="end">
                            <IconButton
                              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                              edge="end"
                              size="small"
                            >
                              {showConfirmPassword ? <VisibilityOff /> : <Visibility />}
                            </IconButton>
                          </InputAdornment>
                        ),
                      }}
                      sx={{
                        '& .MuiOutlinedInput-root': {
                          borderRadius: 2,
                        }
                      }}
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* Granular User Permissions Override Card (Edit User only) */}
          {isEditMode && formData.role !== 'super_admin' && (
            <Grid item xs={12}>
              <Card
                elevation={0}
                sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: 3,
                  overflow: 'hidden'
                }}
              >
                <Box
                  sx={{
                    background: 'linear-gradient(135deg, #667eea15 0%, #764ba215 100%)',
                    p: 2.5,
                    borderBottom: '1px solid #e0e0e0',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 2
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Security sx={{ color: '#667eea', fontSize: 28 }} />
                    <Box>
                      <Typography variant="h6" fontWeight="700">
                        User-Specific Page & Module Permissions
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Grant or restrict specific pages/modules for this user individually (overrides role defaults when enabled)
                      </Typography>
                    </Box>
                  </Box>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={Boolean(formData.useCustomPermissions)}
                        onChange={(e) => handleToggleCustomPermissions(e.target.checked)}
                        color="primary"
                      />
                    }
                    label={
                      <Typography variant="body2" fontWeight={700}>
                        {formData.useCustomPermissions ? 'Custom Permissions Active' : 'Using Role Defaults'}
                      </Typography>
                    }
                  />
                </Box>

                <CardContent sx={{ p: 3 }}>
                  {!formData.useCustomPermissions ? (
                    <Alert severity="info" sx={{ borderRadius: 2 }}>
                      This user currently inherits permissions from the <strong>{getRoleLabel(formData.role)}</strong> role. Toggle <strong>Custom Permissions</strong> above to give or restrict access to specific pages/modules for this user only.
                    </Alert>
                  ) : (
                    <Box>
                      <Box sx={{ mb: 2.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Chip
                            label={`${formData.customPermissions.length} / ${allAssignablePermissions.length} Permissions Selected`}
                            color="primary"
                            size="small"
                            sx={{ fontWeight: 700 }}
                          />
                        </Box>
                        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                          <TextField
                            size="small"
                            placeholder="Search permissions..."
                            value={permissionSearch}
                            onChange={(e) => setPermissionSearch(e.target.value)}
                            InputProps={{
                              startAdornment: (
                                <InputAdornment position="start">
                                  <Search fontSize="small" color="action" />
                                </InputAdornment>
                              ),
                              sx: { height: 34, fontSize: '0.82rem', borderRadius: 2 }
                            }}
                            sx={{ width: 200 }}
                          />
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<Restore fontSize="small" />}
                            onClick={() => setFormData(prev => ({ ...prev, customPermissions: getDefaultPermissionsForRole(prev.role) }))}
                            sx={{ textTransform: 'none', borderRadius: 2 }}
                          >
                            Load Role Defaults
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<SelectAll fontSize="small" />}
                            onClick={() => setFormData(prev => ({ ...prev, customPermissions: [...allAssignablePermissions] }))}
                            sx={{ textTransform: 'none', borderRadius: 2 }}
                          >
                            Select All
                          </Button>
                          <Button
                            size="small"
                            variant="outlined"
                            color="inherit"
                            startIcon={<Deselect fontSize="small" />}
                            onClick={() => setFormData(prev => ({ ...prev, customPermissions: [] }))}
                            sx={{ textTransform: 'none', borderRadius: 2 }}
                          >
                            Clear All
                          </Button>
                        </Box>
                      </Box>

                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: {
                            xs: '1fr',
                            sm: 'repeat(2, 1fr)',
                            md: 'repeat(3, 1fr)'
                          },
                          gap: 2
                        }}
                      >
                        {permissionGroupEntries
                          .filter(g => {
                            if (!permissionSearch.trim()) return true;
                            const q = permissionSearch.toLowerCase();
                            return g.label.toLowerCase().includes(q) || g.permissions.some(p => p.toLowerCase().includes(q));
                          })
                          .map(group => {
                            const selectedCount = group.permissions.filter(p => formData.customPermissions.includes(p)).length;
                            const allSelected = selectedCount === group.permissions.length;
                            return (
                              <Box
                                key={group.name}
                                sx={{
                                  p: 1.5,
                                  borderRadius: 2,
                                  border: '1px solid #e2e8f0',
                                  bgcolor: '#f8fafc'
                                }}
                              >
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1, pb: 0.5, borderBottom: '1px solid #e2e8f0' }}>
                                  <Typography variant="subtitle2" fontWeight={800} color="#1e293b">
                                    {group.label} ({selectedCount}/{group.permissions.length})
                                  </Typography>
                                  <Button
                                    size="small"
                                    onClick={() => handleUserGroupToggle(group.permissions)}
                                    sx={{ minWidth: 'auto', px: 1, fontSize: '0.72rem', textTransform: 'none' }}
                                  >
                                    {allSelected ? 'None' : 'All'}
                                  </Button>
                                </Box>
                                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                                  {group.permissions.map(perm => (
                                    <FormControlLabel
                                      key={perm}
                                      sx={{ m: 0, '& .MuiFormControlLabel-label': { fontSize: '0.82rem' } }}
                                      control={
                                        <Checkbox
                                          size="small"
                                          checked={formData.customPermissions.includes(perm)}
                                          onChange={() => handleUserPermissionToggle(perm)}
                                        />
                                      }
                                      label={formatPermAction(perm)}
                                    />
                                  ))}
                                </Box>
                              </Box>
                            );
                          })}
                      </Box>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>
          )}

          {/* Action Buttons */}
          <Grid item xs={12}>
            <Box 
              sx={{ 
                display: 'flex', 
                justifyContent: 'flex-end', 
                gap: 2,
                pt: 2,
                borderTop: '1px solid #e0e0e0'
              }}
            >
              <Button
                variant="outlined"
                size="large"
                onClick={() => navigate('/users')}
                disabled={loading}
                sx={{
                  borderRadius: 2,
                  px: 4,
                  borderColor: '#e0e0e0',
                  '&:hover': {
                    borderColor: '#667eea',
                    bgcolor: '#667eea08'
                  }
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="contained"
                size="large"
                startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <Save />}
                disabled={loading}
                sx={{
                  borderRadius: 2,
                  px: 4,
                  background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                  boxShadow: '0 4px 14px 0 rgba(102, 126, 234, 0.39)',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #5568d3 0%, #6a3f8f 100%)',
                    boxShadow: '0 6px 20px 0 rgba(102, 126, 234, 0.5)',
                  },
                  '&:disabled': {
                    background: '#e0e0e0',
                  }
                }}
              >
                {loading ? 'Saving...' : isEditMode ? 'Update User' : 'Create User'}
              </Button>
            </Box>
          </Grid>
        </Grid>
      </Box>
    </Container>
    </Box>
  );
};

export default UserForm;
