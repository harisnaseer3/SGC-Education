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
  Card,
  CardContent,
  FormControlLabel,
  Checkbox,
} from '@mui/material';
import {
  SupervisorAccount,
  Add,
  Edit,
  Delete,
  Domain,
  Close,
  Save,
  Star,
} from '@mui/icons-material';
import axios from 'axios';
import { getApiUrl } from '../config/api';
import usePermissions from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const EMPTY_FORM = {
  teacher: '',
  classId: '',
  sectionId: 'all',
  subject: '',
  isClassTeacher: false,
  weeklyPeriods: 5,
  remarks: '',
};

const TeacherAllocation = () => {
  const { hasGranularPermission } = usePermissions();
  const canManage = hasGranularPermission(PERMISSIONS.TEACHER_ALLOCATION.MANAGE, [PERMISSIONS.ACADEMIC.MANAGE]);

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
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [allocations, setAllocations] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters
  const [filterTeacher, setFilterTeacher] = useState('all');
  const [filterClass, setFilterClass] = useState('all');
  const [filterSubject, setFilterSubject] = useState('all');

  // Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`
  }), []);

  const fetchMetadata = useCallback(async (instOverride) => {
    try {
      const params = new URLSearchParams();
      const target = instOverride !== undefined ? instOverride : selectedInstitution;
      if (target) params.append('institution', target);

      const res = await axios.get(`${getApiUrl('teacher-allocations/metadata')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const data = res.data?.data || {};
      setInstitutions(data.institutions || []);
      setClasses(data.classes || []);
      setSections(data.sections || []);
      setSubjects(data.subjects || []);
      setTeachers(data.teachers || []);
      if (data.selectedInstitutionId && data.selectedInstitutionId !== selectedInstitution) {
        setSelectedInstitution(data.selectedInstitutionId);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load metadata');
    }
  }, [selectedInstitution, authHeaders]);

  const fetchAllocations = useCallback(async () => {
    if (isMultiCampus && !selectedInstitution) return;
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (filterTeacher !== 'all') params.append('teacherId', filterTeacher);
      if (filterClass !== 'all') params.append('classId', filterClass);
      if (filterSubject !== 'all') params.append('subjectId', filterSubject);

      const res = await axios.get(`${getApiUrl('teacher-allocations')}?${params.toString()}`, {
        headers: authHeaders()
      });
      setAllocations(res.data?.data || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load teacher allocations');
    } finally {
      setLoading(false);
    }
  }, [selectedInstitution, filterTeacher, filterClass, filterSubject, isMultiCampus, authHeaders]);

  useEffect(() => {
    fetchMetadata();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchAllocations();
  }, [fetchAllocations]);

  const dialogSections = useMemo(
    () => sections.filter(s => (s.class?._id || s.class) === formData.classId),
    [sections, formData.classId]
  );

  const stats = useMemo(() => {
    const uniqueTeachers = new Set(allocations.map(a => a.teacher?._id).filter(Boolean));
    const totalPeriods = allocations.reduce((sum, a) => sum + (Number(a.weeklyPeriods) || 0), 0);
    const classTeachers = allocations.filter(a => a.isClassTeacher).length;
    return {
      totalAllocations: allocations.length,
      teachersCount: uniqueTeachers.size,
      totalPeriods,
      classTeachers,
    };
  }, [allocations]);

  const handleOpenDialog = (item = null) => {
    if (item) {
      setEditingItem(item);
      setFormData({
        teacher: item.teacher?._id || '',
        classId: item.class?._id || '',
        sectionId: item.section?._id || 'all',
        subject: item.subject?._id || '',
        isClassTeacher: Boolean(item.isClassTeacher),
        weeklyPeriods: item.weeklyPeriods ?? 5,
        remarks: item.remarks || '',
      });
    } else {
      setEditingItem(null);
      setFormData({
        ...EMPTY_FORM,
        teacher: teachers[0]?._id || '',
        classId: classes[0]?._id || '',
        subject: subjects[0]?._id || '',
      });
    }
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!formData.teacher || !formData.classId || !formData.subject) {
      setError('Teacher, Class, and Subject are required.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const payload = {
        ...formData,
        institution: selectedInstitution,
      };
      if (editingItem) {
        await axios.put(getApiUrl(`teacher-allocations/${editingItem._id}`), payload, { headers: authHeaders() });
        setSuccess('Teacher allocation updated successfully.');
      } else {
        await axios.post(getApiUrl('teacher-allocations'), payload, { headers: authHeaders() });
        setSuccess('Teacher allocated successfully.');
      }
      setDialogOpen(false);
      fetchAllocations();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save teacher allocation');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Remove allocation for ${item.teacher?.name || 'teacher'}?`)) return;
    try {
      setError('');
      await axios.delete(getApiUrl(`teacher-allocations/${item._id}`), { headers: authHeaders() });
      setSuccess('Teacher allocation removed.');
      fetchAllocations();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete allocation');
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
          background: 'linear-gradient(135deg, #7c3aed 0%, #6366f1 100%)',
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
            <SupervisorAccount sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>Teacher Allocation</Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Assign teachers to classes, sections, subjects, and designate class teachers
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
                startAdornment={<Domain sx={{ mr: 1, color: '#7c3aed', fontSize: 20 }} />}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedInstitution(next);
                  setFilterTeacher('all');
                  setFilterClass('all');
                  setFilterSubject('all');
                  fetchMetadata(next);
                }}
              >
                {institutions.map(inst => (
                  <MenuItem key={inst._id} value={inst._id}>{inst.name} ({inst.code})</MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          {canManage && (
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => handleOpenDialog()}
              sx={{ bgcolor: '#fff', color: '#7c3aed', fontWeight: 800, '&:hover': { bgcolor: '#f1f5f9' } }}
            >
              Assign Teacher
            </Button>
          )}
        </Box>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

      {/* KPI Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <CardContent>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>ALLOCATIONS</Typography>
              <Typography variant="h4" fontWeight={800} color="#7c3aed">{stats.totalAllocations}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} md={3}>
          <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <CardContent>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>TEACHERS ASSIGNED</Typography>
              <Typography variant="h4" fontWeight={800} color="#0284c7">{stats.teachersCount}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} md={3}>
          <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <CardContent>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>WEEKLY PERIODS</Typography>
              <Typography variant="h4" fontWeight={800} color="#16a34a">{stats.totalPeriods}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={6} md={3}>
          <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <CardContent>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>CLASS TEACHERS</Typography>
              <Typography variant="h4" fontWeight={800} color="#d97706">{stats.classTeachers}</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Filters */}
      <Paper elevation={0} sx={{ p: 2, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
        <Grid container spacing={2}>
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth size="small">
              <InputLabel>Teacher</InputLabel>
              <Select label="Teacher" value={filterTeacher} onChange={(e) => setFilterTeacher(e.target.value)}>
                <MenuItem value="all">All Teachers</MenuItem>
                {teachers.map(t => (
                  <MenuItem key={t._id} value={t._id}>{t.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth size="small">
              <InputLabel>Class</InputLabel>
              <Select label="Class" value={filterClass} onChange={(e) => setFilterClass(e.target.value)}>
                <MenuItem value="all">All Classes</MenuItem>
                {classes.map(c => (
                  <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={4}>
            <FormControl fullWidth size="small">
              <InputLabel>Subject</InputLabel>
              <Select label="Subject" value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
                <MenuItem value="all">All Subjects</MenuItem>
                {subjects.map(s => (
                  <MenuItem key={s._id} value={s._id}>{s.name} ({s.code})</MenuItem>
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
      ) : allocations.length === 0 ? (
        <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Typography color="text.secondary">
            No teacher allocations found. Ensure teachers and subjects exist, then click "Assign Teacher".
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: '#f8fafc' }}>
                <TableCell sx={{ fontWeight: 800 }}>Teacher</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Class</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Section</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Subject</TableCell>
                <TableCell align="center" sx={{ fontWeight: 800 }}>Weekly Periods</TableCell>
                <TableCell align="center" sx={{ fontWeight: 800 }}>Role</TableCell>
                {canManage && <TableCell align="center" sx={{ fontWeight: 800 }}>Actions</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {allocations.map(item => (
                <TableRow key={item._id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={700}>{item.teacher?.name || '-'}</Typography>
                    <Typography variant="caption" color="text.secondary">{item.teacher?.email || ''}</Typography>
                  </TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>{item.class?.name || '-'}</TableCell>
                  <TableCell>{item.section?.name || 'All / Common'}</TableCell>
                  <TableCell>
                    <Chip size="small" label={`${item.subject?.name || '-'} (${item.subject?.code || ''})`} color="primary" variant="outlined" />
                  </TableCell>
                  <TableCell align="center" sx={{ fontWeight: 700 }}>{item.weeklyPeriods}</TableCell>
                  <TableCell align="center">
                    {item.isClassTeacher ? (
                      <Chip size="small" icon={<Star sx={{ fontSize: 14 }} />} label="Class Teacher" color="warning" sx={{ fontWeight: 700 }} />
                    ) : (
                      <Chip size="small" label="Subject Teacher" variant="outlined" />
                    )}
                  </TableCell>
                  {canManage && (
                    <TableCell align="center">
                      <IconButton size="small" color="primary" onClick={() => handleOpenDialog(item)}>
                        <Edit fontSize="small" />
                      </IconButton>
                      <IconButton size="small" color="error" onClick={() => handleDelete(item)}>
                        <Delete fontSize="small" />
                      </IconButton>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Assign / Edit Allocation Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight={800}>
            {editingItem ? 'Edit Teacher Allocation' : 'Assign Teacher'}
          </Typography>
          <IconButton size="small" onClick={() => setDialogOpen(false)}><Close /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12}>
              <FormControl fullWidth size="small" required>
                <InputLabel>Teacher</InputLabel>
                <Select
                  label="Teacher"
                  value={formData.teacher}
                  onChange={(e) => setFormData({ ...formData, teacher: e.target.value })}
                >
                  {teachers.map(t => (
                    <MenuItem key={t._id} value={t._id}>{t.name} ({t.role})</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small" required>
                <InputLabel>Class</InputLabel>
                <Select
                  label="Class"
                  value={formData.classId}
                  onChange={(e) => setFormData({ ...formData, classId: e.target.value, sectionId: 'all' })}
                >
                  {classes.map(c => (
                    <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>Section</InputLabel>
                <Select
                  label="Section"
                  value={formData.sectionId}
                  onChange={(e) => setFormData({ ...formData, sectionId: e.target.value })}
                >
                  <MenuItem value="all">All / Common</MenuItem>
                  {dialogSections.map(s => (
                    <MenuItem key={s._id} value={s._id}>{s.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={8}>
              <FormControl fullWidth size="small" required>
                <InputLabel>Subject</InputLabel>
                <Select
                  label="Subject"
                  value={formData.subject}
                  onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                >
                  {subjects.map(s => (
                    <MenuItem key={s._id} value={s._id}>{s.name} ({s.code})</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Weekly Periods"
                value={formData.weeklyPeriods}
                onChange={(e) => setFormData({ ...formData, weeklyPeriods: Number(e.target.value) })}
                inputProps={{ min: 0, max: 40 }}
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Checkbox
                    checked={formData.isClassTeacher}
                    onChange={(e) => setFormData({ ...formData, isClassTeacher: e.target.checked })}
                  />
                }
                label="Designate as Class Teacher for this Class/Section"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                size="small"
                label="Remarks (Optional)"
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
            disabled={saving}
            onClick={handleSave}
            sx={{ bgcolor: '#7c3aed' }}
          >
            {editingItem ? 'Update' : 'Save Allocation'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TeacherAllocation;
