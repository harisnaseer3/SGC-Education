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
  Tabs,
  Tab,
  Checkbox,
  ListItemText,
  OutlinedInput,
  Switch,
} from '@mui/material';
import {
  EventNote,
  Add,
  Edit,
  Delete,
  CalendarMonth,
  Grading,
  Domain,
  Close,
  Save,
  Print,
} from '@mui/icons-material';
import axios from 'axios';
import { getApiUrl } from '../config/api';
import usePermissions from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const STATUS_STYLE = {
  draft: { label: 'Draft', color: 'default' },
  scheduled: { label: 'Scheduled', color: 'info' },
  completed: { label: 'Completed', color: 'warning' },
  published: { label: 'Published', color: 'success' },
};

const EMPTY_EXAM_FORM = {
  name: '',
  examType: 'midterm',
  academicYear: String(new Date().getFullYear()),
  startDate: '',
  endDate: '',
  classes: [],
  status: 'scheduled',
  description: '',
};

const ExamsManagement = () => {
  const { hasGranularPermission } = usePermissions();
  const canManageExams = hasGranularPermission(PERMISSIONS.EXAMINATIONS.MANAGE_EXAMS, [PERMISSIONS.ACADEMIC.MANAGE]);
  const canManageGrades = hasGranularPermission(PERMISSIONS.EXAMINATIONS.MANAGE_GRADES, [PERMISSIONS.ACADEMIC.MANAGE]);

  const user = useMemo(() => JSON.parse(localStorage.getItem('user') || '{}'), []);
  const isMultiCampus = user.role === 'super_admin' || user.role === 'organization_admin';

  const [activeTab, setActiveTab] = useState(0);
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
  const [exams, setExams] = useState([]);
  const [gradingRules, setGradingRules] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Exam dialog
  const [examDialogOpen, setExamDialogOpen] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [examForm, setExamForm] = useState(EMPTY_EXAM_FORM);

  // Date Sheet dialog
  const [dsDialogOpen, setDsDialogOpen] = useState(false);
  const [dsExam, setDsExam] = useState(null);
  const [dsRows, setDsRows] = useState([]);
  const [dsNewRow, setDsNewRow] = useState({
    class: '',
    subject: '',
    examDate: '',
    startTime: '09:00',
    endTime: '12:00',
    room: '',
    totalMarks: 100,
    passingMarks: 33,
  });

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`
  }), []);

  const fetchAll = useCallback(async (instOverride) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      const target = instOverride !== undefined ? instOverride : selectedInstitution;
      if (target) params.append('institution', target);

      const metaRes = await axios.get(`${getApiUrl('examinations/metadata')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const meta = metaRes.data?.data || {};
      setInstitutions(meta.institutions || []);
      setClasses(meta.classes || []);
      setSubjects(meta.subjects || []);
      const resolvedId = meta.selectedInstitutionId || target;
      if (resolvedId && resolvedId !== selectedInstitution) {
        setSelectedInstitution(resolvedId);
      }
      setGradingRules(meta.gradingScale?.rules || []);

      if (resolvedId || !isMultiCampus) {
        const examParams = new URLSearchParams();
        if (resolvedId) examParams.append('institution', resolvedId);
        const examsRes = await axios.get(`${getApiUrl('examinations/exams')}?${examParams.toString()}`, {
          headers: authHeaders()
        });
        setExams(examsRes.data?.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load examinations data');
    } finally {
      setLoading(false);
    }
  }, [selectedInstitution, isMultiCampus, authHeaders]);

  useEffect(() => {
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenExamDialog = (exam = null) => {
    if (exam) {
      setEditingExam(exam);
      setExamForm({
        name: exam.name || '',
        examType: exam.examType || 'midterm',
        academicYear: exam.academicYear || String(new Date().getFullYear()),
        startDate: exam.startDate ? String(exam.startDate).slice(0, 10) : '',
        endDate: exam.endDate ? String(exam.endDate).slice(0, 10) : '',
        classes: (exam.classes || []).map(c => c._id || c),
        status: exam.status || 'scheduled',
        description: exam.description || '',
      });
    } else {
      setEditingExam(null);
      setExamForm(EMPTY_EXAM_FORM);
    }
    setExamDialogOpen(true);
  };

  const handleSaveExam = async () => {
    if (!examForm.name.trim()) {
      setError('Exam name is required.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const payload = { ...examForm, institution: selectedInstitution };
      if (editingExam) {
        await axios.put(getApiUrl(`examinations/exams/${editingExam._id}`), payload, { headers: authHeaders() });
        setSuccess('Exam updated successfully.');
      } else {
        await axios.post(getApiUrl('examinations/exams'), payload, { headers: authHeaders() });
        setSuccess('Exam created successfully.');
      }
      setExamDialogOpen(false);
      fetchAll();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save exam');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteExam = async (exam) => {
    if (!window.confirm(`Delete exam "${exam.name}"?`)) return;
    try {
      setError('');
      await axios.delete(getApiUrl(`examinations/exams/${exam._id}`), { headers: authHeaders() });
      setSuccess('Exam deleted successfully.');
      fetchAll();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete exam');
    }
  };

  const handleOpenDateSheet = (exam) => {
    setDsExam(exam);
    setDsRows(
      (exam.dateSheet || []).map(item => ({
        class: item.class?._id || item.class,
        subject: item.subject?._id || item.subject,
        examDate: item.examDate ? String(item.examDate).slice(0, 10) : '',
        startTime: item.startTime || '09:00',
        endTime: item.endTime || '12:00',
        room: item.room || '',
        totalMarks: item.totalMarks ?? 100,
        passingMarks: item.passingMarks ?? 33,
      }))
    );
    setDsNewRow({
      class: classes[0]?._id || '',
      subject: subjects[0]?._id || '',
      examDate: exam.startDate ? String(exam.startDate).slice(0, 10) : '',
      startTime: '09:00',
      endTime: '12:00',
      room: '',
      totalMarks: subjects[0]?.totalMarks ?? 100,
      passingMarks: subjects[0]?.passingMarks ?? 33,
    });
    setDsDialogOpen(true);
  };

  const handleAddDateSheetRow = () => {
    if (!dsNewRow.class || !dsNewRow.subject || !dsNewRow.examDate) {
      setError('Please select Class, Subject, and Exam Date.');
      return;
    }
    setDsRows(prev => [...prev, { ...dsNewRow }]);
  };

  const handleSaveDateSheet = async () => {
    if (!dsExam) return;
    try {
      setSaving(true);
      await axios.put(
        getApiUrl(`examinations/exams/${dsExam._id}`),
        { dateSheet: dsRows },
        { headers: authHeaders() }
      );
      setDsDialogOpen(false);
      setSuccess('Date sheet saved successfully.');
      fetchAll();
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save date sheet');
    } finally {
      setSaving(false);
    }
  };

  const handleRuleChange = (idx, field, value) => {
    setGradingRules(prev => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleAddRule = () => {
    setGradingRules(prev => [
      ...prev,
      { grade: '', minPercentage: 0, maxPercentage: 100, gpa: 0, remarks: '', isPass: true }
    ]);
  };

  const handleRemoveRule = (idx) => {
    setGradingRules(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSaveGradingScale = async () => {
    try {
      setSaving(true);
      setError('');
      await axios.put(
        getApiUrl('examinations/grading-scale'),
        { institution: selectedInstitution, rules: gradingRules },
        { headers: authHeaders() }
      );
      setSuccess('Grading scale saved successfully.');
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save grading scale');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
      <Paper
        className="no-print"
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          background: 'linear-gradient(135deg, #e11d48 0%, #9333ea 100%)',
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
            <EventNote sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>Exams & Grading Setup</Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Manage exam terms, subject date sheets, and campus grading scale rules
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
                startAdornment={<Domain sx={{ mr: 1, color: '#e11d48', fontSize: 20 }} />}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedInstitution(next);
                  fetchAll(next);
                }}
              >
                {institutions.map(inst => (
                  <MenuItem key={inst._id} value={inst._id}>{inst.name} ({inst.code})</MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          {canManageExams && activeTab === 0 && (
            <Button
              variant="contained"
              startIcon={<Add />}
              onClick={() => handleOpenExamDialog()}
              sx={{ bgcolor: '#fff', color: '#e11d48', fontWeight: 800, '&:hover': { bgcolor: '#f1f5f9' } }}
            >
              New Exam Term
            </Button>
          )}
        </Box>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')} className="no-print">{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')} className="no-print">{success}</Alert>}

      <Paper className="no-print" elevation={0} sx={{ mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
        <Tabs
          value={activeTab}
          onChange={(_, v) => setActiveTab(v)}
          sx={{ px: 1, '& .MuiTab-root': { fontWeight: 700, textTransform: 'none', minHeight: 52 } }}
        >
          <Tab icon={<CalendarMonth fontSize="small" />} iconPosition="start" label="Exam Terms & Date Sheets" />
          <Tab icon={<Grading fontSize="small" />} iconPosition="start" label="Grading Scale Rules" />
        </Tabs>
      </Paper>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : activeTab === 0 ? (
        exams.length === 0 ? (
          <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <Typography color="text.secondary">
              No exam terms created yet. Click "New Exam Term" to schedule an examination.
            </Typography>
          </Paper>
        ) : (
          <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#f8fafc' }}>
                  <TableCell sx={{ fontWeight: 800 }}>Exam Name</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Type</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Year</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Dates</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Date Sheet</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 800 }}>Status</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 800 }}>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {exams.map(exam => {
                  const st = STATUS_STYLE[exam.status] || STATUS_STYLE.scheduled;
                  return (
                    <TableRow key={exam._id} hover>
                      <TableCell sx={{ fontWeight: 700 }}>{exam.name}</TableCell>
                      <TableCell sx={{ textTransform: 'capitalize' }}>{(exam.examType || '').replace('_', ' ')}</TableCell>
                      <TableCell>{exam.academicYear}</TableCell>
                      <TableCell>
                        {exam.startDate ? String(exam.startDate).slice(0, 10) : '-'}
                        {exam.endDate ? ` to ${String(exam.endDate).slice(0, 10)}` : ''}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<CalendarMonth fontSize="small" />}
                          onClick={() => handleOpenDateSheet(exam)}
                          sx={{ textTransform: 'none', fontWeight: 600 }}
                        >
                          Date Sheet ({exam.dateSheet?.length || 0})
                        </Button>
                      </TableCell>
                      <TableCell align="center">
                        <Chip size="small" label={st.label} color={st.color} sx={{ fontWeight: 700 }} />
                      </TableCell>
                      <TableCell align="center">
                        {canManageExams && (
                          <>
                            <IconButton size="small" color="primary" onClick={() => handleOpenExamDialog(exam)}>
                              <Edit fontSize="small" />
                            </IconButton>
                            <IconButton size="small" color="error" onClick={() => handleDeleteExam(exam)}>
                              <Delete fontSize="small" />
                            </IconButton>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )
      ) : (
        <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
            <Box>
              <Typography variant="h6" fontWeight={800}>Campus Grading Scale</Typography>
              <Typography variant="body2" color="text.secondary">
                Grades and GPAs are applied automatically across Bulk Marks Entry and Report Cards (DMCs)
              </Typography>
            </Box>
            {canManageGrades && (
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button variant="outlined" startIcon={<Add />} onClick={handleAddRule}>Add Grade Row</Button>
                <Button
                  variant="contained"
                  startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
                  disabled={saving}
                  onClick={handleSaveGradingScale}
                  sx={{ bgcolor: '#e11d48' }}
                >
                  Save Grading Scale
                </Button>
              </Box>
            )}
          </Box>

          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#f8fafc' }}>
                  <TableCell sx={{ fontWeight: 800 }}>Grade</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Min %</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Max %</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>GPA</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Remarks</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 800 }}>Pass Grade</TableCell>
                  {canManageGrades && <TableCell align="center" sx={{ fontWeight: 800 }}>Remove</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {gradingRules.map((rule, idx) => (
                  <TableRow key={idx}>
                    <TableCell>
                      <TextField
                        size="small"
                        value={rule.grade}
                        disabled={!canManageGrades}
                        onChange={(e) => handleRuleChange(idx, 'grade', e.target.value)}
                        sx={{ width: 85 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        type="number"
                        value={rule.minPercentage}
                        disabled={!canManageGrades}
                        onChange={(e) => handleRuleChange(idx, 'minPercentage', Number(e.target.value))}
                        sx={{ width: 90 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        type="number"
                        value={rule.maxPercentage}
                        disabled={!canManageGrades}
                        onChange={(e) => handleRuleChange(idx, 'maxPercentage', Number(e.target.value))}
                        sx={{ width: 90 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        type="number"
                        inputProps={{ step: '0.1', min: 0, max: 4 }}
                        value={rule.gpa}
                        disabled={!canManageGrades}
                        onChange={(e) => handleRuleChange(idx, 'gpa', Number(e.target.value))}
                        sx={{ width: 85 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        fullWidth
                        size="small"
                        value={rule.remarks || ''}
                        disabled={!canManageGrades}
                        onChange={(e) => handleRuleChange(idx, 'remarks', e.target.value)}
                      />
                    </TableCell>
                    <TableCell align="center">
                      <Switch
                        checked={rule.isPass !== false}
                        disabled={!canManageGrades}
                        onChange={(e) => handleRuleChange(idx, 'isPass', e.target.checked)}
                      />
                    </TableCell>
                    {canManageGrades && (
                      <TableCell align="center">
                        <IconButton size="small" color="error" onClick={() => handleRemoveRule(idx)}>
                          <Delete fontSize="small" />
                        </IconButton>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {/* Exam Create/Edit Dialog */}
      <Dialog open={examDialogOpen} onClose={() => setExamDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight={800}>{editingExam ? 'Edit Exam Term' : 'Create Exam Term'}</Typography>
          <IconButton size="small" onClick={() => setExamDialogOpen(false)}><Close /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                required
                size="small"
                label="Exam Name"
                placeholder="e.g. Midterm Examination 2026"
                value={examForm.name}
                onChange={(e) => setExamForm({ ...examForm, name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Exam Type</InputLabel>
                <Select
                  label="Exam Type"
                  value={examForm.examType}
                  onChange={(e) => setExamForm({ ...examForm, examType: e.target.value })}
                >
                  <MenuItem value="monthly_test">Monthly Test</MenuItem>
                  <MenuItem value="midterm">Midterm</MenuItem>
                  <MenuItem value="final">Final</MenuItem>
                  <MenuItem value="annual">Annual</MenuItem>
                  <MenuItem value="quiz">Quiz</MenuItem>
                  <MenuItem value="practical">Practical</MenuItem>
                  <MenuItem value="other">Other</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField
                fullWidth
                size="small"
                label="Academic Year"
                value={examForm.academicYear}
                onChange={(e) => setExamForm({ ...examForm, academicYear: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Status</InputLabel>
                <Select
                  label="Status"
                  value={examForm.status}
                  onChange={(e) => setExamForm({ ...examForm, status: e.target.value })}
                >
                  <MenuItem value="draft">Draft</MenuItem>
                  <MenuItem value="scheduled">Scheduled</MenuItem>
                  <MenuItem value="completed">Completed</MenuItem>
                  <MenuItem value="published">Published</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="Start Date"
                value={examForm.startDate}
                onChange={(e) => setExamForm({ ...examForm, startDate: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                type="date"
                label="End Date"
                value={examForm.endDate}
                onChange={(e) => setExamForm({ ...examForm, endDate: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth size="small">
                <InputLabel>Included Classes (Leave empty for all)</InputLabel>
                <Select
                  multiple
                  value={examForm.classes}
                  onChange={(e) => setExamForm({ ...examForm, classes: e.target.value })}
                  input={<OutlinedInput label="Included Classes (Leave empty for all)" />}
                  renderValue={(sel) => sel.map(id => classes.find(c => c._id === id)?.name || id).join(', ')}
                >
                  {classes.map(c => (
                    <MenuItem key={c._id} value={c._id}>
                      <Checkbox checked={examForm.classes.includes(c._id)} />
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
                value={examForm.description}
                onChange={(e) => setExamForm({ ...examForm, description: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExamDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
            disabled={saving}
            onClick={handleSaveExam}
            sx={{ bgcolor: '#e11d48' }}
          >
            {editingExam ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Date Sheet Dialog */}
      <Dialog open={dsDialogOpen} onClose={() => setDsDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight={800}>
            Date Sheet — {dsExam?.name}
          </Typography>
          <Box>
            <IconButton size="small" onClick={() => window.print()} sx={{ mr: 1 }}><Print /></IconButton>
            <IconButton size="small" onClick={() => setDsDialogOpen(false)}><Close /></IconButton>
          </Box>
        </DialogTitle>
        <DialogContent dividers>
          {canManageExams && (
            <Paper variant="outlined" sx={{ p: 2, mb: 2, bgcolor: '#f8fafc' }}>
              <Grid container spacing={1.5} alignItems="center">
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Class</InputLabel>
                    <Select
                      label="Class"
                      value={dsNewRow.class}
                      onChange={(e) => setDsNewRow({ ...dsNewRow, class: e.target.value })}
                    >
                      {classes.map(c => <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Subject</InputLabel>
                    <Select
                      label="Subject"
                      value={dsNewRow.subject}
                      onChange={(e) => {
                        const sub = subjects.find(s => s._id === e.target.value);
                        setDsNewRow({
                          ...dsNewRow,
                          subject: e.target.value,
                          totalMarks: sub?.totalMarks ?? 100,
                          passingMarks: sub?.passingMarks ?? 33
                        });
                      }}
                    >
                      {subjects.map(s => <MenuItem key={s._id} value={s._id}>{s.name} ({s.code})</MenuItem>)}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={6} sm={2.5}>
                  <TextField
                    fullWidth
                    size="small"
                    type="date"
                    label="Date"
                    value={dsNewRow.examDate}
                    onChange={(e) => setDsNewRow({ ...dsNewRow, examDate: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={6} sm={1.75}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Total"
                    value={dsNewRow.totalMarks}
                    onChange={(e) => setDsNewRow({ ...dsNewRow, totalMarks: Number(e.target.value) })}
                  />
                </Grid>
                <Grid item xs={12} sm={1.75}>
                  <Button fullWidth variant="contained" onClick={handleAddDateSheetRow} sx={{ height: 40 }}>
                    Add
                  </Button>
                </Grid>
              </Grid>
            </Paper>
          )}

          {dsRows.length === 0 ? (
            <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
              No date sheet entries added yet.
            </Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#f8fafc' }}>
                  <TableCell sx={{ fontWeight: 700 }}>Class</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Subject</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Exam Date</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Time</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>Total / Pass</TableCell>
                  {canManageExams && <TableCell align="center" sx={{ fontWeight: 700 }}>Remove</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {dsRows.map((row, idx) => (
                  <TableRow key={idx}>
                    <TableCell>{classes.find(c => c._id === row.class)?.name || '-'}</TableCell>
                    <TableCell>{subjects.find(s => s._id === row.subject)?.name || '-'}</TableCell>
                    <TableCell>{row.examDate}</TableCell>
                    <TableCell>{row.startTime} - {row.endTime}</TableCell>
                    <TableCell align="right">{row.totalMarks} / {row.passingMarks}</TableCell>
                    {canManageExams && (
                      <TableCell align="center">
                        <IconButton size="small" color="error" onClick={() => setDsRows(prev => prev.filter((_, i) => i !== idx))}>
                          <Delete fontSize="small" />
                        </IconButton>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDsDialogOpen(false)}>Close</Button>
          {canManageExams && (
            <Button variant="contained" onClick={handleSaveDateSheet} disabled={saving} sx={{ bgcolor: '#e11d48' }}>
              Save Date Sheet
            </Button>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ExamsManagement;
