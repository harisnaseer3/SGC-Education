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
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import {
  Schedule,
  Add,
  Edit,
  Delete,
  Print,
  Domain,
  Close,
  Save,
  Class as ClassIcon,
  Person,
} from '@mui/icons-material';
import axios from 'axios';
import { getApiUrl } from '../config/api';
import usePermissions from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEFAULT_PERIODS = [1, 2, 3, 4, 5, 6, 7, 8];

const Timetable = () => {
  const { hasGranularPermission } = usePermissions();
  const canManage = hasGranularPermission(PERMISSIONS.TIMETABLE.MANAGE, [PERMISSIONS.ACADEMIC.MANAGE]);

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
  const [entries, setEntries] = useState([]);

  const [viewMode, setViewMode] = useState('class'); // 'class' | 'teacher'
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('all');
  const [selectedTeacher, setSelectedTeacher] = useState('');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Slot Dialog
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [slotForm, setSlotForm] = useState({
    id: null,
    dayOfWeek: 'Monday',
    periodNumber: 1,
    startTime: '08:00',
    endTime: '08:45',
    slotType: 'class',
    subject: '',
    teacher: '',
    room: '',
  });

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`
  }), []);

  const fetchMetadata = useCallback(async (instOverride) => {
    try {
      const params = new URLSearchParams();
      const target = instOverride !== undefined ? instOverride : selectedInstitution;
      if (target) params.append('institution', target);

      const res = await axios.get(`${getApiUrl('timetable/metadata')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const data = res.data?.data || {};
      setInstitutions(data.institutions || []);
      const clsList = data.classes || [];
      const tList = data.teachers || [];
      setClasses(clsList);
      setSections(data.sections || []);
      setSubjects(data.subjects || []);
      setTeachers(tList);
      if (data.selectedInstitutionId && data.selectedInstitutionId !== selectedInstitution) {
        setSelectedInstitution(data.selectedInstitutionId);
      }
      if (clsList.length > 0) {
        setSelectedClass(prev => (clsList.some(c => c._id === prev) ? prev : clsList[0]._id));
      } else {
        setSelectedClass('');
      }
      if (tList.length > 0) {
        setSelectedTeacher(prev => (tList.some(t => t._id === prev) ? prev : tList[0]._id));
      } else {
        setSelectedTeacher('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load timetable metadata');
    }
  }, [selectedInstitution, authHeaders]);

  const classSections = useMemo(
    () => sections.filter(s => (s.class?._id || s.class) === selectedClass),
    [sections, selectedClass]
  );

  useEffect(() => {
    if (!selectedClass) {
      setSelectedSection('all');
      return;
    }
    if (classSections.length > 0) {
      const valid = classSections.some(s => s._id === selectedSection) || selectedSection === 'unassigned';
      if (!valid) setSelectedSection(classSections[0]._id);
    } else {
      setSelectedSection('unassigned');
    }
  }, [selectedClass, classSections, selectedSection]);

  const fetchTimetable = useCallback(async () => {
    if (isMultiCampus && !selectedInstitution) return;
    if (viewMode === 'class' && !selectedClass) {
      setEntries([]);
      return;
    }
    if (viewMode === 'teacher' && !selectedTeacher) {
      setEntries([]);
      return;
    }

    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (viewMode === 'class') {
        params.append('classId', selectedClass);
        if (selectedSection && selectedSection !== 'all') params.append('sectionId', selectedSection);
      } else {
        params.append('teacherId', selectedTeacher);
      }

      const res = await axios.get(`${getApiUrl('timetable')}?${params.toString()}`, {
        headers: authHeaders()
      });
      setEntries(res.data?.data?.entries || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load timetable');
      setEntries([]);
    } finally {
      setLoading(false);
    }
  }, [selectedInstitution, viewMode, selectedClass, selectedSection, selectedTeacher, isMultiCampus, authHeaders]);

  useEffect(() => {
    fetchMetadata();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchTimetable();
  }, [fetchTimetable]);

  const periodNumbers = useMemo(() => {
    const maxPeriod = entries.reduce((max, e) => Math.max(max, Number(e.periodNumber) || 0), 8);
    const arr = [...DEFAULT_PERIODS];
    for (let p = 9; p <= maxPeriod; p++) arr.push(p);
    return arr;
  }, [entries]);

  const gridMap = useMemo(() => {
    const map = new Map();
    entries.forEach(e => {
      const key = `${e.dayOfWeek}_${e.periodNumber}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(e);
    });
    return map;
  }, [entries]);

  const handleOpenSlotDialog = (dayOfWeek = 'Monday', periodNumber = 1, existing = null) => {
    if (!canManage) return;
    setDialogError('');
    if (existing) {
      setSlotForm({
        id: existing._id,
        dayOfWeek: existing.dayOfWeek,
        periodNumber: existing.periodNumber,
        startTime: existing.startTime,
        endTime: existing.endTime,
        slotType: existing.slotType || 'class',
        subject: existing.subject?._id || '',
        teacher: existing.teacher?._id || '',
        room: existing.room || '',
      });
    } else {
      const defaultStartHour = 7 + Number(periodNumber);
      const startTime = `${String(defaultStartHour).padStart(2, '0')}:00`;
      const endTime = `${String(defaultStartHour).padStart(2, '0')}:45`;
      setSlotForm({
        id: null,
        dayOfWeek,
        periodNumber,
        startTime,
        endTime,
        slotType: 'class',
        subject: subjects[0]?._id || '',
        teacher: '',
        room: '',
      });
    }
    setDialogOpen(true);
  };

  const handleSaveSlot = async () => {
    try {
      setSaving(true);
      setDialogError('');
      await axios.post(
        getApiUrl('timetable'),
        {
          institution: selectedInstitution,
          classId: selectedClass,
          sectionId: selectedSection,
          ...slotForm
        },
        { headers: authHeaders() }
      );
      setDialogOpen(false);
      setSuccess('Timetable slot saved successfully.');
      fetchTimetable();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setDialogError(err.response?.data?.message || 'Failed to save timetable slot');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlot = async (entryId) => {
    if (!window.confirm('Remove this timetable slot?')) return;
    try {
      await axios.delete(getApiUrl(`timetable/${entryId}`), { headers: authHeaders() });
      setSuccess('Timetable slot removed.');
      setDialogOpen(false);
      fetchTimetable();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setDialogError(err.response?.data?.message || 'Failed to delete slot');
    }
  };

  const selectedInstitutionObj = institutions.find(i => i._id === selectedInstitution) || institutions[0] || null;
  const currentClassName = classes.find(c => c._id === selectedClass)?.name || '';
  const currentSectionName = selectedSection === 'unassigned'
    ? 'Common'
    : (sections.find(s => s._id === selectedSection)?.name || '');
  const currentTeacherName = teachers.find(t => t._id === selectedTeacher)?.name || '';

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
      <Paper
        className="no-print"
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          background: 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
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
            <Schedule sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>Class Timetable & Schedules</Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Weekly period schedules with automatic teacher double-booking conflict detection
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
                startAdornment={<Domain sx={{ mr: 1, color: '#059669', fontSize: 20 }} />}
                onChange={(e) => {
                  const next = e.target.value;
                  setSelectedInstitution(next);
                  fetchMetadata(next);
                }}
              >
                {institutions.map(inst => (
                  <MenuItem key={inst._id} value={inst._id}>{inst.name} ({inst.code})</MenuItem>
                ))}
              </Select>
            </FormControl>
          )}
          <Button
            variant="contained"
            startIcon={<Print />}
            onClick={() => window.print()}
            sx={{ bgcolor: '#fff', color: '#059669', fontWeight: 800, '&:hover': { bgcolor: '#f1f5f9' } }}
          >
            Print
          </Button>
        </Box>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')} className="no-print">{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')} className="no-print">{success}</Alert>}

      {/* Controls */}
      <Paper className="no-print" elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={3.5}>
            <ToggleButtonGroup
              fullWidth
              size="small"
              exclusive
              value={viewMode}
              onChange={(_, val) => val && setViewMode(val)}
            >
              <ToggleButton value="class" sx={{ fontWeight: 700, textTransform: 'none' }}>
                <ClassIcon sx={{ fontSize: 18, mr: 0.7 }} /> Class Timetable
              </ToggleButton>
              <ToggleButton value="teacher" sx={{ fontWeight: 700, textTransform: 'none' }}>
                <Person sx={{ fontSize: 18, mr: 0.7 }} /> Teacher Schedule
              </ToggleButton>
            </ToggleButtonGroup>
          </Grid>

          {viewMode === 'class' ? (
            <>
              <Grid item xs={12} sm={6} md={3}>
                <FormControl fullWidth size="small">
                  <InputLabel>Class</InputLabel>
                  <Select label="Class" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
                    {classes.map(c => (
                      <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <FormControl fullWidth size="small">
                  <InputLabel>Section</InputLabel>
                  <Select label="Section" value={selectedSection} onChange={(e) => setSelectedSection(e.target.value)}>
                    {classSections.map(s => (
                      <MenuItem key={s._id} value={s._id}>{s.name}</MenuItem>
                    ))}
                    <MenuItem value="unassigned">Common / Unassigned</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              {canManage && selectedClass && (
                <Grid item xs={12} md={2.5} sx={{ display: 'flex', justifyContent: { xs: 'flex-start', md: 'flex-end' } }}>
                  <Button
                    variant="contained"
                    startIcon={<Add />}
                    onClick={() => handleOpenSlotDialog('Monday', 1, null)}
                    sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, fontWeight: 700 }}
                  >
                    Add Period Slot
                  </Button>
                </Grid>
              )}
            </>
          ) : (
            <Grid item xs={12} md={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Select Teacher</InputLabel>
                <Select label="Select Teacher" value={selectedTeacher} onChange={(e) => setSelectedTeacher(e.target.value)}>
                  {teachers.map(t => (
                    <MenuItem key={t._id} value={t._id}>{t.name} ({t.role})</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          )}
        </Grid>
      </Paper>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Box className="printable-report">
          <style>{`
            @media print {
              body * { visibility: hidden; }
              .printable-report, .printable-report * { visibility: visible; }
              .printable-report {
                position: absolute;
                left: 0;
                top: 0;
                width: 100%;
              }
              @page { size: landscape; margin: 8mm; }
              .printable-report table { width: 100% !important; border-collapse: collapse !important; }
              .printable-report th, .printable-report td {
                border: 1px solid #cbd5e1 !important;
                padding: 5px !important;
                font-size: 8.5pt !important;
              }
              .printable-report tr { page-break-inside: avoid !important; }
            }
          `}</style>

          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '2px solid #059669' }}>
            <Box>
              <Typography variant="h6" fontWeight={800}>{selectedInstitutionObj?.name || 'Timetable'}</Typography>
              <Typography variant="body2" color="text.secondary">
                {viewMode === 'class'
                  ? `Class: ${currentClassName} (${currentSectionName})`
                  : `Teacher Schedule: ${currentTeacherName}`}
              </Typography>
            </Box>
            <Typography variant="subtitle1" fontWeight={800} color="#059669">
              Weekly Timetable
            </Typography>
          </Box>

          <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <Table size="small">
              <TableHead>
                <TableRow sx={{ bgcolor: '#f8fafc' }}>
                  <TableCell sx={{ fontWeight: 800, width: 90 }}>Period</TableCell>
                  {DAYS.map(day => (
                    <TableCell key={day} align="center" sx={{ fontWeight: 800, minWidth: 135 }}>
                      {day}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {periodNumbers.map(periodNum => (
                  <TableRow key={periodNum}>
                    <TableCell sx={{ fontWeight: 800, bgcolor: '#f8fafc', color: '#0f172a' }}>
                      Period {periodNum}
                    </TableCell>
                    {DAYS.map(day => {
                      const cellEntries = gridMap.get(`${day}_${periodNum}`) || [];
                      return (
                        <TableCell
                          key={day}
                          align="center"
                          sx={{
                            p: 1,
                            verticalAlign: 'top',
                            borderLeft: '1px solid #e2e8f0',
                            bgcolor: cellEntries.length > 0 ? '#ffffff' : '#fafafa',
                            cursor: viewMode === 'class' && canManage ? 'pointer' : 'default',
                            '&:hover': viewMode === 'class' && canManage ? { bgcolor: '#f0fdf4' } : {}
                          }}
                          onClick={() => {
                            if (viewMode === 'class' && canManage && cellEntries.length === 0) {
                              handleOpenSlotDialog(day, periodNum, null);
                            }
                          }}
                        >
                          {cellEntries.length === 0 ? (
                            viewMode === 'class' && canManage ? (
                              <Typography variant="caption" color="text.disabled" className="no-print">
                                + Assign
                              </Typography>
                            ) : (
                              <Typography variant="caption" color="text.disabled">-</Typography>
                            )
                          ) : (
                            cellEntries.map(entry => (
                              <Box
                                key={entry._id}
                                onClick={(e) => {
                                  if (viewMode === 'class' && canManage) {
                                    e.stopPropagation();
                                    handleOpenSlotDialog(day, periodNum, entry);
                                  }
                                }}
                                sx={{
                                  p: 0.8,
                                  mb: 0.5,
                                  borderRadius: 1.5,
                                  bgcolor: entry.slotType === 'break' ? '#fef3c7' : entry.slotType === 'assembly' ? '#ede9fe' : '#ecfdf5',
                                  border: `1px solid ${entry.slotType === 'break' ? '#fcd34d' : entry.slotType === 'assembly' ? '#c4b5fd' : '#a7f3d0'}`,
                                  textAlign: 'left',
                                  cursor: viewMode === 'class' && canManage ? 'pointer' : 'default'
                                }}
                              >
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Typography variant="caption" fontWeight={800} color="#0f172a">
                                    {entry.slotType === 'class'
                                      ? (entry.subject?.name || 'Subject')
                                      : entry.slotType.toUpperCase()}
                                  </Typography>
                                  {viewMode === 'class' && canManage && (
                                    <Edit sx={{ fontSize: 13, color: '#64748b' }} className="no-print" />
                                  )}
                                </Box>
                                <Typography variant="caption" display="block" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                                  {entry.startTime} - {entry.endTime}
                                </Typography>
                                {viewMode === 'class' ? (
                                  entry.teacher?.name && (
                                    <Typography variant="caption" display="block" fontWeight={600} color="#047857" sx={{ fontSize: '0.7rem' }}>
                                      {entry.teacher.name}
                                    </Typography>
                                  )
                                ) : (
                                  <Chip
                                    size="small"
                                    label={`${entry.class?.name || ''}${entry.section?.name ? ` - ${entry.section.name}` : ''}`}
                                    sx={{ mt: 0.3, height: 18, fontSize: '0.65rem', fontWeight: 700 }}
                                  />
                                )}
                                {entry.room && (
                                  <Typography variant="caption" display="block" color="text.secondary" sx={{ fontSize: '0.68rem' }}>
                                    Room: {entry.room}
                                  </Typography>
                                )}
                              </Box>
                            ))
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {/* Slot Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight={800}>
            {slotForm.id ? 'Edit Timetable Slot' : 'Add Timetable Slot'}
          </Typography>
          <IconButton size="small" onClick={() => setDialogOpen(false)}><Close /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {dialogError && <Alert severity="error" sx={{ mb: 2 }}>{dialogError}</Alert>}
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth size="small">
                <InputLabel>Day of Week</InputLabel>
                <Select
                  label="Day of Week"
                  value={slotForm.dayOfWeek}
                  onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: e.target.value })}
                >
                  {DAYS.map(d => <MenuItem key={d} value={d}>{d}</MenuItem>)}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                size="small"
                type="number"
                label="Period Number"
                value={slotForm.periodNumber}
                onChange={(e) => setSlotForm({ ...slotForm, periodNumber: Number(e.target.value) })}
                inputProps={{ min: 1, max: 15 }}
              />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField
                fullWidth
                size="small"
                type="time"
                label="Start Time"
                value={slotForm.startTime}
                onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField
                fullWidth
                size="small"
                type="time"
                label="End Time"
                value={slotForm.endTime}
                onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth size="small">
                <InputLabel>Slot Type</InputLabel>
                <Select
                  label="Slot Type"
                  value={slotForm.slotType}
                  onChange={(e) => setSlotForm({ ...slotForm, slotType: e.target.value })}
                >
                  <MenuItem value="class">Class Period</MenuItem>
                  <MenuItem value="break">Break / Recess</MenuItem>
                  <MenuItem value="assembly">Assembly</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            {slotForm.slotType === 'class' && (
              <>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small" required>
                    <InputLabel>Subject</InputLabel>
                    <Select
                      label="Subject"
                      value={slotForm.subject}
                      onChange={(e) => setSlotForm({ ...slotForm, subject: e.target.value })}
                    >
                      {subjects.map(s => (
                        <MenuItem key={s._id} value={s._id}>{s.name} ({s.code})</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Teacher (Conflict Checked)</InputLabel>
                    <Select
                      label="Teacher (Conflict Checked)"
                      value={slotForm.teacher}
                      onChange={(e) => setSlotForm({ ...slotForm, teacher: e.target.value })}
                    >
                      <MenuItem value="">Unassigned</MenuItem>
                      {teachers.map(t => (
                        <MenuItem key={t._id} value={t._id}>{t.name}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              </>
            )}

            <Grid item xs={12}>
              <TextField
                fullWidth
                size="small"
                label="Room / Lab (Optional)"
                value={slotForm.room}
                onChange={(e) => setSlotForm({ ...slotForm, room: e.target.value })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between', px: 3 }}>
          {slotForm.id ? (
            <Button color="error" startIcon={<Delete />} onClick={() => handleDeleteSlot(slotForm.id)}>
              Delete Slot
            </Button>
          ) : <Box />}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              variant="contained"
              startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
              disabled={saving}
              onClick={handleSaveSlot}
              sx={{ bgcolor: '#059669' }}
            >
              Save Slot
            </Button>
          </Box>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default Timetable;
