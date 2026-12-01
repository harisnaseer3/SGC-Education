import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Alert,
  CircularProgress,
  InputAdornment,
  Checkbox,
  ListItemText,
  OutlinedInput,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  MenuBook,
  Add,
  Edit,
  Delete,
  Search,
  Domain,
  Close,
  Save,
} from '@mui/icons-material';
import axios from 'axios';
import { getApiUrl } from '../config/api';
import usePermissions from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const TYPE_COLORS = {
  core: { bg: '#dbeafe', color: '#1e40af', label: 'Core' },
  elective: { bg: '#ede9fe', color: '#5b21b6', label: 'Elective' },
  practical: { bg: '#dcfce7', color: '#166534', label: 'Practical' },
  activity: { bg: '#fef3c7', color: '#92400e', label: 'Activity' },
};

const EMPTY_FORM = {
  name: '',
  code: '',
  type: 'core',
  classes: [],
  totalMarks: 100,
  passingMarks: 33,
  description: '',
  isActive: true,
};

const Subjects = () => {
  const { hasGranularPermission } = usePermissions();
  const canCreate = hasGranularPermission(PERMISSIONS.SUBJECTS.CREATE, [PERMISSIONS.ACADEMIC.MANAGE]);
  const canEdit = hasGranularPermission(PERMISSIONS.SUBJECTS.EDIT, [PERMISSIONS.ACADEMIC.MANAGE]);
  const canDelete = hasGranularPermission(PERMISSIONS.SUBJECTS.DELETE, [PERMISSIONS.ACADEMIC.MANAGE]);

  const user = useMemo(() => JSON.parse(localStorage.getItem('user') || '{}'), []);
  const isMultiCampus = user.role === 'super_admin' || user.role === 'organization_admin';

  const [institutions, setInstitutions] = useState([]);
  const [selectedInstitution, setSelectedInstitution] = useState(() => {
    try {
      const saved = localStorage.getItem('selectedInstitution');
      if (saved) {
        const parsed = JSON.parse(saved);
        return parsed?._id || parsed || '';
      }
    } catch (e) {
      // ignore
    }
    return '';
  });
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterClass, setFilterClass] = useState('');

  // Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`
  }), []);

  const fetchMetadata = useCallback(async (instOverride) => {
    try {
      const params = new URLSearchParams();
      const target = instOverride !== undefined ? instOverride : selectedInstitution;
      if (target) params.append('institution', target);

      const res = await axios.get(`${getApiUrl('subjects/metadata')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const data = res.data?.data || {};
      setInstitutions(data.institutions || []);
      setClasses(data.classes || []);
      if (data.selectedInstitutionId && data.selectedInstitutionId !== selectedInstitution) {
        setSelectedInstitution(data.selectedInstitutionId);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load subject metadata');
    }
  }, [selectedInstitution, authHeaders]);

  const fetchSubjects = useCallback(async () => {
    if (isMultiCampus && !selectedInstitution) return;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (filterType) params.append('type', filterType);
      if (filterClass) params.append('classId', filterClass);
      if (search.trim()) params.append('search', search.trim());

      const res = await axios.get(`${getApiUrl('subjects')}?${params.toString()}`, {
        headers: authHeaders()
      });
      setSubjects(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load subjects');
    } finally {
      setLoading(false);
    }
  }, [selectedInstitution, filterType, filterClass, search, isMultiCampus, authHeaders]);

  useEffect(() => {
    fetchMetadata();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchSubjects();
  }, [fetchSubjects]);

  const handleOpenDialog = (subject = null) => {
    if (subject) {
      setEditingSubject(subject);
      setFormData({
        name: subject.name || '',
        code: subject.code || '',
        type: subject.type || 'core',
        classes: (subject.classes || []).map(c => c._id || c),
        totalMarks: subject.totalMarks ?? 100,
        passingMarks: subject.passingMarks ?? 33,
        description: subject.description || '',
        isActive: subject.isActive !== false,
      });
    } else {
      setEditingSubject(null);
      setFormData(EMPTY_FORM);
    }
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim() || !formData.code.trim()) {
      setError('Subject name and code are required.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const payload = {
        ...formData,
        institution: selectedInstitution,
      };
      if (editingSubject) {
        await axios.put(getApiUrl(`subjects/${editingSubject._id}`), payload, { headers: authHeaders() });
        setSuccess('Subject updated successfully.');
      } else {
        await axios.post(getApiUrl('subjects'), payload, { headers: authHeaders() });
        setSuccess('Subject created successfully.');
      }
      setDialogOpen(false);
      fetchSubjects();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save subject');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (subject) => {
    if (!window.confirm(`Delete subject "${subject.name}"?`)) return;
    try {
      setError('');
      await axios.delete(getApiUrl(`subjects/${subject._id}`), { headers: authHeaders() });
      setSuccess('Subject deleted successfully.');
      fetchSubjects();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete subject');
    }
  };

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          background: 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: 'rgba(255,255,255,0.18)', display: 'flex' }}>
            <MenuBook sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>Subjects Management</Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Configure campus subjects, subject codes, class mappings, and pass/total marks
            </Typography>
          </Box>
        </Box>

        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
          {isMultiCampus && institutions.length > 0 && (
            <FormControl
              size="small"
              sx={{
                minWidth: 230,
                bgcolor: 'rgba(255,255,255,0.95)',
                borderRadius: 2,
                '& .MuiOutlinedInput-notchedOutline': { border: 'none' }
              }}
            >
              <Select
                value={selectedInstitution}
                displayEmpty
                startAdornment={<Domain sx={{ mr: 1, color: '#4f46e5', fontSize: 20 }} />}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedInstitution(next);
                  setFilterClass('');
                  fetchMetadata(next);
                }}
              >
                {institutions.map(inst => (
                  <MenuItem key={inst._id} value={inst._id}>{inst.name} ({inst.code})</MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          {canCreate && (
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => handleOpenDialog()}
              sx={{ bgcolor: '#fff', color: '#4f46e5', fontWeight: 800, '&:hover': { bgcolor: '#f1f5f9' } }}
            >
              Add Subject
            </Button>
          )}
        </Box>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

      {/* Filter Bar */}
      <Paper elevation={0} sx={{ p: 2, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              size="small"
              placeholder="Search by subject name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <Search fontSize="small" color="action" />
                  </InputAdornment>
                )
              }}
            />
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth size="small">
              <InputLabel>Subject Type</InputLabel>
              <Select label="Subject Type" value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                <MenuItem value="">All Types</MenuItem>
                <MenuItem value="core">Core</MenuItem>
                <MenuItem value="elective">Elective</MenuItem>
                <MenuItem value="practical">Practical</MenuItem>
                <MenuItem value="activity">Activity</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth size="small">
              <InputLabel>Filter by Class</InputLabel>
              <Select label="Filter by Class" value={filterClass} onChange={(e) => setFilterClass(e.target.value)}>
                <MenuItem value="">All Classes</MenuItem>
                {classes.map(c => (
                  <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : subjects.length === 0 ? (
        <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Typography color="text.secondary">No subjects found. Click "Add Subject" to create one.</Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: '#f8fafc' }}>
                <TableCell sx={{ fontWeight: 800 }}>Code</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Subject Name</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Classes</TableCell>
                <TableCell align="right" sx={{ fontWeight: 800 }}>Total / Pass Marks</TableCell>
                <TableCell align="center" sx={{ fontWeight: 800 }}>Status</TableCell>
                {(canEdit || canDelete) && <TableCell align="center" sx={{ fontWeight: 800 }}>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {subjects.map(sub => {
                const tCfg = TYPE_COLORS[sub.type] || TYPE_COLORS.core;
                return (
                  <TableRow key={sub._id} hover>
                    <TableCell sx={{ fontWeight: 800, color: '#4f46e5' }}>{sub.code}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{sub.name}</TableCell>
                    <TableCell>
                      <Chip size="small" label={tCfg.label} sx={{ bgcolor: tCfg.bg, color: tCfg.color, fontWeight: 700 }} />
                    </TableCell>
                    <TableCell>
                      {sub.classes?.length > 0 ? (
                        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                          {sub.classes.map(c => (
                            <Chip key={c._id} size="small" label={c.name} variant="outlined" sx={{ fontSize: '0.72rem' }} />
                          ))}
                        </Box>
                      ) : (
                        <Typography variant="caption" color="text.secondary">All Classes</Typography>
                      )}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600 }}>
                      {sub.totalMarks} / {sub.passingMarks}
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        size="small"
                        label={sub.isActive !== false ? 'Active' : 'Inactive'}
                        color={sub.isActive !== false ? 'success' : 'default'}
                      />
                    </TableCell>
                    {(canEdit || canDelete) && (
                      <TableCell align="center">
                        {canEdit && (
                          <IconButton size="small" color="primary" onClick={() => handleOpenDialog(sub)}>
                            <Edit fontSize="small" />
                          </IconButton>
                        )}
                        {canDelete && (
                          <IconButton size="small" color="error" onClick={() => handleDelete(sub)}>
                            <Delete fontSize="small" />
                          </IconButton>
                        )}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Create / Edit Subject Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight={800}>
            {editingSubject ? 'Edit Subject' : 'Add Subject'}
          </Typography>
          <IconButton size="small" onClick={() => setDialogOpen(false)}><Close /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={7}>
              <TextField
                fullWidth
                required
                size="small"
                label="Subject Name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={5}>
              <TextField
                fullWidth
                required
                size="small"
                label="Subject Code"
                placeholder="e.g. MATH-101"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>Type</InputLabel>
                <Select
                  label="Type"
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                >
                  <MenuItem value="core">Core</MenuItem>
                  <MenuItem value="elective">Elective</MenuItem>
                  <MenuItem value="practical">Practical</MenuItem>
                  <MenuItem value="activity">Activity</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Total Marks"
                value={formData.totalMarks}
                onChange={(e) => setFormData({ ...formData, totalMarks: Number(e.target.value) })}
              />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Pass Marks"
                value={formData.passingMarks}
                onChange={(e) => setFormData({ ...formData, passingMarks: Number(e.target.value) })}
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel>Applicable Classes (Leave empty for all)</InputLabel>
                <Select
                  multiple
                  value={formData.classes}
                  onChange={(e) => setFormData({ ...formData, classes: e.target.value })}
                  input={<OutlinedInput label="Applicable Classes (Leave empty for all)" />}
                  renderValue={(selected) =>
                    selected
                      .map(id => classes.find(c => c._id === id)?.name || id)
                      .join(', ')
                  }
                >
                  {classes.map(c => (
                    <MenuItem key={c._id} value={c._id}>
                      <Checkbox checked={formData.classes.includes(c._id)} />
                      <ListItemText primary={c.name} />
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                size="small"
                multiline
                rows={2}
                label="Description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </Grid>
            {editingSubject && (
              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={formData.isActive}
                      onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                    />
                  }
                  label="Active Subject"
                />
              </Grid>
            )}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
            disabled={saving}
            onClick={handleSave}
            sx={{ bgcolor: '#4f46e5' }}
          >
            {editingSubject ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Subjects;
