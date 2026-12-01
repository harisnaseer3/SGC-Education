import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box,
  Paper,
  Typography,
  Tabs,
  Tab,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Alert,
  CircularProgress,
  InputAdornment,
  ToggleButton,
  ToggleButtonGroup,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Card,
  CardContent,
  Tooltip,
  IconButton,
} from '@mui/material';
import {
  EventAvailable,
  CheckCircle,
  Cancel,
  AccessTime,
  EventBusy,
  Timelapse,
  Save,
  Search,
  Print,
  FileDownload,
  DeleteOutline,
  Refresh,
  WarningAmber,
  Assessment,
  Edit,
  Visibility,
  Close,
  DoneAll,
  Domain,
} from '@mui/icons-material';
import axios from 'axios';
import * as XLSX from 'xlsx-js-style';
import { getApiUrl } from '../config/api';
import usePermissions from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const getLocalToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const getCurrentMonthKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const STATUS_CONFIG = {
  present: { label: 'Present', short: 'P', color: '#16a34a', bg: '#dcfce7', border: '#86efac' },
  absent: { label: 'Absent', short: 'A', color: '#dc2626', bg: '#fee2e2', border: '#fca5a5' },
  late: { label: 'Late', short: 'L', color: '#d97706', bg: '#fef3c7', border: '#fcd34d' },
  leave: { label: 'Leave', short: 'LV', color: '#2563eb', bg: '#dbeafe', border: '#93c5fd' },
  half_day: { label: 'Half Day', short: 'H', color: '#7c3aed', bg: '#ede9fe', border: '#c4b5fd' },
};

const Attendance = () => {
  const { hasGranularPermission } = usePermissions();
  const canMark = hasGranularPermission(PERMISSIONS.ATTENDANCE.MARK, [PERMISSIONS.ACADEMIC.MANAGE]);
  const canClear = hasGranularPermission(PERMISSIONS.ATTENDANCE.DELETE, [PERMISSIONS.ATTENDANCE.MARK, PERMISSIONS.ACADEMIC.MANAGE]);
  const canViewRegister = hasGranularPermission(PERMISSIONS.ATTENDANCE.REGISTER, [PERMISSIONS.ATTENDANCE.VIEW, PERMISSIONS.ATTENDANCE.MARK, PERMISSIONS.ACADEMIC.MANAGE]);
  const canViewOverview = hasGranularPermission(PERMISSIONS.ATTENDANCE.OVERVIEW, [PERMISSIONS.ATTENDANCE.VIEW, PERMISSIONS.ATTENDANCE.MARK, PERMISSIONS.ACADEMIC.MANAGE]);
  const canViewSheet = hasGranularPermission([PERMISSIONS.ATTENDANCE.VIEW, PERMISSIONS.ATTENDANCE.MARK], [PERMISSIONS.ACADEMIC.MANAGE]);

  const visibleTabs = useMemo(() => {
    const list = [];
    if (canViewSheet) list.push({ id: 'mark', label: canMark ? 'Mark Attendance' : 'Daily Sheet', icon: <EventAvailable fontSize="small" /> });
    if (canViewRegister) list.push({ id: 'register', label: 'Monthly Register', icon: <Assessment fontSize="small" /> });
    if (canViewOverview) list.push({ id: 'overview', label: 'Daily Campus Overview', icon: <Visibility fontSize="small" /> });
    if (canViewRegister) list.push({ id: 'low', label: 'Low Attendance Report', icon: <WarningAmber fontSize="small" /> });
    return list;
  }, [canViewSheet, canMark, canViewRegister, canViewOverview]);

  const user = useMemo(() => JSON.parse(localStorage.getItem('user') || '{}'), []);
  const isMultiCampus = user.role === 'super_admin' || user.role === 'organization_admin';

  const [activeTab, setActiveTab] = useState(0);
  const currentTabId = visibleTabs[activeTab]?.id || visibleTabs[0]?.id || 'mark';
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Filters metadata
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
  const [filtersLoading, setFiltersLoading] = useState(false);

  // Tab 1: Mark Attendance states
  const [attendanceDate, setAttendanceDate] = useState(getLocalToday);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [sheetLoading, setSheetLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sheetMeta, setSheetMeta] = useState({ isMarked: false, markedAt: null, markedBy: null });
  const [sheetRows, setSheetRows] = useState([]);
  const [studentSearch, setStudentSearch] = useState('');
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  // Tab 2 & Tab 4: Monthly Register & Low Attendance states
  const [registerMonth, setRegisterMonth] = useState(getCurrentMonthKey);
  const [registerClass, setRegisterClass] = useState('');
  const [registerSection, setRegisterSection] = useState('all');
  const [registerThreshold, setRegisterThreshold] = useState(75);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerData, setRegisterData] = useState(null);

  // Tab 3: Daily Campus Overview states
  const [overviewDate, setOverviewDate] = useState(getLocalToday);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewData, setOverviewData] = useState(null);

  // Student History Modal states
  const [studentModal, setStudentModal] = useState({ open: false, loading: false, data: null });

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`
  }), []);

  // Load filter metadata (institutions, classes, sections)
  const fetchFilters = useCallback(async (instOverride) => {
    try {
      setFiltersLoading(true);
      const params = new URLSearchParams();
      const targetInst = instOverride !== undefined ? instOverride : selectedInstitution;
      if (targetInst) params.append('institution', targetInst);

      const res = await axios.get(`${getApiUrl('attendance/filters')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const data = res.data?.data || {};
      const instList = data.institutions || [];
      setInstitutions(instList);

      const resolvedId = data.selectedInstitutionId || (instList[0]?._id || '');
      if (resolvedId && resolvedId !== selectedInstitution) {
        setSelectedInstitution(resolvedId);
      }

      const clsList = data.classes || [];
      const secList = data.sections || [];
      setClasses(clsList);
      setSections(secList);

      // Default first class if current class is no longer in list
      if (clsList.length > 0) {
        setSelectedClass(prev => (clsList.some(c => c._id === prev) ? prev : clsList[0]._id));
        setRegisterClass(prev => (prev === 'all' || clsList.some(c => c._id === prev) ? prev : clsList[0]._id));
      } else {
        setSelectedClass('');
        setRegisterClass('');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load attendance filters');
    } finally {
      setFiltersLoading(false);
    }
  }, [selectedInstitution, authHeaders]);

  useEffect(() => {
    fetchFilters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen to global institution switcher event
  useEffect(() => {
    const handleInstChanged = () => {
      try {
        const saved = localStorage.getItem('selectedInstitution');
        if (saved) {
          const parsed = JSON.parse(saved);
          const id = parsed?._id || parsed || '';
          if (id) {
            setSelectedInstitution(id);
            fetchFilters(id);
          }
        }
      } catch (e) {
        // ignore
      }
    };
    window.addEventListener('institutionChanged', handleInstChanged);
    return () => window.removeEventListener('institutionChanged', handleInstChanged);
  }, [fetchFilters]);

  // Sections filtered for Tab 1 class
  const markClassSections = useMemo(
    () => sections.filter(s => (s.class?._id || s.class) === selectedClass),
    [sections, selectedClass]
  );

  // Auto-select valid section when class changes in Tab 1
  useEffect(() => {
    if (!selectedClass) {
      setSelectedSection('');
      return;
    }
    if (markClassSections.length > 0) {
      const stillValid = markClassSections.some(s => s._id === selectedSection) || selectedSection === 'all' || selectedSection === 'unassigned';
      if (!stillValid) {
        setSelectedSection(markClassSections[0]._id);
      }
    } else {
      setSelectedSection('all');
    }
  }, [selectedClass, markClassSections, selectedSection]);

  // Sections filtered for Tab 2 class
  const registerClassSections = useMemo(() => {
    if (!registerClass || registerClass === 'all') return [];
    return sections.filter(s => (s.class?._id || s.class) === registerClass);
  }, [sections, registerClass]);

  useEffect(() => {
    if (registerClass === 'all' || !registerClass) {
      setRegisterSection('all');
    } else if (registerClassSections.length > 0) {
      const stillValid = registerSection === 'all' || registerSection === 'unassigned' || registerClassSections.some(s => s._id === registerSection);
      if (!stillValid) setRegisterSection('all');
    } else {
      setRegisterSection('all');
    }
  }, [registerClass, registerClassSections, registerSection]);

  // Fetch attendance sheet for Tab 1
  const fetchSheet = useCallback(async () => {
    if (!selectedClass || !attendanceDate) {
      setSheetRows([]);
      return;
    }
    if (isMultiCampus && !selectedInstitution) return;

    try {
      setSheetLoading(true);
      setError('');
      const params = new URLSearchParams({
        classId: selectedClass,
        date: attendanceDate
      });
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (selectedSection) params.append('sectionId', selectedSection);

      const res = await axios.get(`${getApiUrl('attendance/sheet')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const data = res.data?.data;
      if (data) {
        setSheetRows(data.rows || []);
        setSheetMeta({
          isMarked: Boolean(data.isMarked),
          markedAt: data.markedAt,
          markedBy: data.markedBy
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load attendance sheet');
      setSheetRows([]);
    } finally {
      setSheetLoading(false);
    }
  }, [selectedClass, selectedSection, attendanceDate, selectedInstitution, isMultiCampus, authHeaders]);

  useEffect(() => {
    if (currentTabId === 'mark' && selectedClass && selectedSection) {
      fetchSheet();
    }
  }, [currentTabId, selectedClass, selectedSection, attendanceDate, selectedInstitution, fetchSheet]);

  // Fetch monthly register for Tab 2 & Tab 4
  const fetchRegister = useCallback(async () => {
    if (!registerMonth) return;
    if (isMultiCampus && !selectedInstitution) return;
    if (currentTabId === 'register' && !registerClass) return;

    try {
      setRegisterLoading(true);
      setError('');
      const params = new URLSearchParams({
        month: registerMonth,
        threshold: String(registerThreshold || 75)
      });
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (registerClass && registerClass !== 'all') params.append('classId', registerClass);
      if (registerSection && registerSection !== 'all') params.append('sectionId', registerSection);

      const res = await axios.get(`${getApiUrl('attendance/register')}?${params.toString()}`, {
        headers: authHeaders()
      });
      setRegisterData(res.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load monthly register');
      setRegisterData(null);
    } finally {
      setRegisterLoading(false);
    }
  }, [registerMonth, registerClass, registerSection, registerThreshold, selectedInstitution, isMultiCampus, currentTabId, authHeaders]);

  useEffect(() => {
    if (currentTabId === 'register' || currentTabId === 'low') {
      fetchRegister();
    }
  }, [currentTabId, fetchRegister]);

  // Fetch daily campus overview for Tab 3
  const fetchOverview = useCallback(async () => {
    if (!overviewDate) return;
    if (isMultiCampus && !selectedInstitution) return;

    try {
      setOverviewLoading(true);
      setError('');
      const params = new URLSearchParams({ date: overviewDate });
      if (selectedInstitution) params.append('institution', selectedInstitution);

      const res = await axios.get(`${getApiUrl('attendance/overview')}?${params.toString()}`, {
        headers: authHeaders()
      });
      setOverviewData(res.data?.data || null);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load daily attendance overview');
      setOverviewData(null);
    } finally {
      setOverviewLoading(false);
    }
  }, [overviewDate, selectedInstitution, isMultiCampus, authHeaders]);

  useEffect(() => {
    if (currentTabId === 'overview') {
      fetchOverview();
    }
  }, [currentTabId, fetchOverview]);

  // Live summary for Tab 1
  const liveSummary = useMemo(() => {
    const s = { total: sheetRows.length, marked: 0, unmarked: 0, present: 0, absent: 0, late: 0, leave: 0, half_day: 0 };
    sheetRows.forEach(r => {
      if (r.status) {
        s.marked++;
        if (s[r.status] !== undefined) s[r.status]++;
      } else {
        s.unmarked++;
      }
    });
    return s;
  }, [sheetRows]);

  const filteredSheetRows = useMemo(() => {
    if (!studentSearch.trim()) return sheetRows;
    const q = studentSearch.toLowerCase();
    return sheetRows.filter(r =>
      (r.studentName || '').toLowerCase().includes(q) ||
      (r.fatherName || '').toLowerCase().includes(q) ||
      (r.rollNumber || '').toLowerCase().includes(q) ||
      (r.enrollmentNumber || '').toLowerCase().includes(q)
    );
  }, [sheetRows, studentSearch]);

  const handleStatusChange = (studentId, nextStatus) => {
    if (!canMark || !nextStatus) return;
    setSheetRows(prev => prev.map(row =>
      row.studentId === studentId ? { ...row, status: nextStatus } : row
    ));
  };

  const handleRemarksChange = (studentId, value) => {
    if (!canMark) return;
    setSheetRows(prev => prev.map(row =>
      row.studentId === studentId ? { ...row, remarks: value } : row
    ));
  };

  const handleBulkStatus = (status) => {
    if (!canMark) return;
    setSheetRows(prev => prev.map(row => ({ ...row, status })));
  };

  const handleSaveAttendance = async () => {
    const markedRecords = sheetRows
      .filter(r => Boolean(r.status))
      .map(r => ({
        studentId: r.studentId,
        status: r.status,
        remarks: r.remarks || ''
      }));

    if (markedRecords.length === 0) {
      setError('Please mark attendance for at least one student before saving.');
      return;
    }

    try {
      setSaving(true);
      setError('');
      setSuccess('');

      const res = await axios.post(
        getApiUrl('attendance/mark'),
        {
          institution: selectedInstitution,
          classId: selectedClass,
          sectionId: selectedSection,
          date: attendanceDate,
          records: markedRecords
        },
        { headers: authHeaders() }
      );

      const data = res.data?.data;
      if (data) {
        setSheetRows(data.rows || []);
        setSheetMeta({
          isMarked: Boolean(data.isMarked),
          markedAt: data.markedAt,
          markedBy: data.markedBy
        });
      }
      setSuccess(`Attendance saved successfully for ${markedRecords.length} student(s).`);
      setTimeout(() => setSuccess(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const handleClearSheet = async () => {
    try {
      setSaving(true);
      setError('');
      const params = new URLSearchParams({
        classId: selectedClass,
        date: attendanceDate
      });
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (selectedSection) params.append('sectionId', selectedSection);

      await axios.delete(`${getApiUrl('attendance/sheet')}?${params.toString()}`, {
        headers: authHeaders()
      });
      setClearDialogOpen(false);
      setSuccess('Attendance sheet cleared successfully.');
      setTimeout(() => setSuccess(''), 3500);
      fetchSheet();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to clear attendance sheet');
    } finally {
      setSaving(false);
    }
  };

  const openStudentHistory = async (studentId) => {
    try {
      setStudentModal({ open: true, loading: true, data: null });
      const params = new URLSearchParams();
      if (registerMonth) params.append('month', registerMonth);
      const res = await axios.get(`${getApiUrl(`attendance/student/${studentId}`)}?${params.toString()}`, {
        headers: authHeaders()
      });
      setStudentModal({ open: true, loading: false, data: res.data?.data || null });
    } catch (err) {
      setStudentModal({ open: true, loading: false, data: null });
      setError(err.response?.data?.message || 'Failed to load student attendance history');
    }
  };

  const selectedInstitutionObj = useMemo(
    () => institutions.find(i => i._id === selectedInstitution) || institutions[0] || null,
    [institutions, selectedInstitution]
  );

  const handleExportRegisterExcel = () => {
    if (!registerData || !registerData.students?.length) return;
    const { days, students, monthKey } = registerData;
    const className = classes.find(c => c._id === registerClass)?.name || 'All Classes';
    const sectionName = registerSection === 'all'
      ? 'All Sections'
      : registerSection === 'unassigned'
        ? 'Unassigned'
        : (sections.find(s => s._id === registerSection)?.name || '');

    const headerRow = [
      'Sr #',
      'Roll #',
      'Student Name',
      'Father Name',
      ...days.map(d => `${d.day}`),
      'P',
      'A',
      'L',
      'LV',
      'H',
      '%'
    ];

    const aoa = [
      [`${selectedInstitutionObj?.name || 'School'} - Monthly Attendance Register (${monthKey})`],
      [`Class: ${className} | Section: ${sectionName}`],
      headerRow
    ];

    students.forEach((st, idx) => {
      aoa.push([
        idx + 1,
        st.rollNumber || '-',
        st.studentName,
        st.fatherName || '-',
        ...days.map(d => {
          const code = st.daily?.[d.dateKey];
          return code ? (STATUS_CONFIG[code]?.short || '-') : '-';
        }),
        st.summary.present,
        st.summary.absent,
        st.summary.late,
        st.summary.leave,
        st.summary.half_day,
        st.summary.percentage !== null ? `${st.summary.percentage}%` : '-'
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: headerRow.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: headerRow.length - 1 } }
    ];
    ws['!cols'] = [
      { wch: 6 },
      { wch: 8 },
      { wch: 22 },
      { wch: 20 },
      ...days.map(() => ({ wch: 4 })),
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 5 },
      { wch: 8 }
    ];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance Register');
    XLSX.writeFile(wb, `Attendance_Register_${monthKey}.xlsx`);
  };

  const handleExportLowAttendanceExcel = () => {
    if (!registerData || !registerData.lowAttendanceStudents?.length) return;
    const aoa = [
      [`${selectedInstitutionObj?.name || 'School'} - Low Attendance Report (< ${registerThreshold}%) - ${registerData.monthKey}`],
      ['Sr #', 'Roll #', 'Student Name', 'Father Name', 'Phone', 'Class', 'Section', 'Marked Days', 'Present', 'Absent', 'Leave', 'Attendance %']
    ];

    registerData.lowAttendanceStudents.forEach((st, idx) => {
      aoa.push([
        idx + 1,
        st.rollNumber || '-',
        st.studentName,
        st.fatherName || '-',
        st.phone || '-',
        st.className || '-',
        st.sectionName || '-',
        st.summary.markedDays,
        st.summary.present,
        st.summary.absent,
        st.summary.leave,
        `${st.summary.percentage}%`
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 11 } }];
    ws['!cols'] = [
      { wch: 6 }, { wch: 9 }, { wch: 24 }, { wch: 22 }, { wch: 15 },
      { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 14 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Low Attendance');
    XLSX.writeFile(wb, `Low_Attendance_${registerData.monthKey}.xlsx`);
  };

  const handleJumpToMark = (row) => {
    setAttendanceDate(overviewDate);
    setSelectedClass(row.classId);
    setSelectedSection(row.sectionId || 'all');
    const markIdx = visibleTabs.findIndex(t => t.id === 'mark');
    if (markIdx >= 0) setActiveTab(markIdx);
  };

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 }, maxWidth: '100%' }}>
      {/* Header Banner */}
      <Paper
        className="no-print"
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          background: 'linear-gradient(135deg, #0ea5e9 0%, #6366f1 100%)',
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
            <EventAvailable sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>
              Attendance Management
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Daily roll call, monthly registers, campus completion overview, and attendance alerts
            </Typography>
          </Box>
        </Box>

        {isMultiCampus && institutions.length > 0 && (
          <FormControl
            size="small"
            sx={{
              minWidth: 240,
              bgcolor: 'rgba(255,255,255,0.95)',
              borderRadius: 2,
              '& .MuiOutlinedInput-notchedOutline': { border: 'none' }
            }}
          >
            <Select
              value={selectedInstitution}
              displayEmpty
              startAdornment={<Domain sx={{ mr: 1, color: '#6366f1', fontSize: 20 }} />}
              onChange={(e) => {
                const nextInst = e.target.value;
                setSelectedInstitution(nextInst);
                fetchFilters(nextInst);
              }}
            >
              {institutions.map(inst => (
                <MenuItem key={inst._id} value={inst._id}>
                  {inst.name} ({inst.code})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
      </Paper>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')} className="no-print">
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')} className="no-print">
          {success}
        </Alert>
      )}

      {/* Navigation Tabs */}
      <Paper className="no-print" elevation={0} sx={{ mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
        <Tabs
          value={Math.min(activeTab, Math.max(0, visibleTabs.length - 1))}
          onChange={(_, val) => setActiveTab(val)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            px: 1,
            '& .MuiTab-root': { fontWeight: 700, textTransform: 'none', minHeight: 54 }
          }}
        >
          {visibleTabs.map(tab => (
            <Tab key={tab.id} icon={tab.icon} iconPosition="start" label={tab.label} />
          ))}
        </Tabs>
      </Paper>

      {filtersLoading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          {/* ================= TAB 0: MARK ATTENDANCE ================= */}
          {currentTabId === 'mark' && (
            <Box>
              <Paper elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <Grid container spacing={2} alignItems="center">
                  <Grid item xs={12} sm={6} md={2.5}>
                    <TextField
                      fullWidth
                      size="small"
                      type="date"
                      label="Attendance Date"
                      value={attendanceDate}
                      onChange={(e) => setAttendanceDate(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={6} md={3}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Class</InputLabel>
                      <Select
                        label="Class"
                        value={selectedClass}
                        onChange={(e) => setSelectedClass(e.target.value)}
                      >
                        {classes.map(c => (
                          <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6} md={2.5}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Section</InputLabel>
                      <Select
                        label="Section"
                        value={selectedSection}
                        onChange={(e) => setSelectedSection(e.target.value)}
                      >
                        <MenuItem value="all">All Sections</MenuItem>
                        {markClassSections.map(s => (
                          <MenuItem key={s._id} value={s._id}>{s.name}</MenuItem>
                        ))}
                        <MenuItem value="unassigned">Unassigned</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6} md={4}>
                    <TextField
                      fullWidth
                      size="small"
                      placeholder="Search name, roll #, or std ID..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <Search fontSize="small" color="action" />
                          </InputAdornment>
                        )
                      }}
                    />
                  </Grid>
                </Grid>

                {/* Action & Live Status Bar */}
                <Box
                  sx={{
                    mt: 2.5,
                    pt: 2,
                    borderTop: '1px dashed #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1.5
                  }}
                >
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Chip label={`Total: ${liveSummary.total}`} size="small" sx={{ fontWeight: 700 }} />
                    <Chip label={`Present: ${liveSummary.present}`} size="small" sx={{ bgcolor: '#dcfce7', color: '#166534', fontWeight: 700 }} />
                    <Chip label={`Absent: ${liveSummary.absent}`} size="small" sx={{ bgcolor: '#fee2e2', color: '#991b1b', fontWeight: 700 }} />
                    <Chip label={`Late: ${liveSummary.late}`} size="small" sx={{ bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700 }} />
                    <Chip label={`Leave: ${liveSummary.leave}`} size="small" sx={{ bgcolor: '#dbeafe', color: '#1e40af', fontWeight: 700 }} />
                    {liveSummary.half_day > 0 && (
                      <Chip label={`Half Day: ${liveSummary.half_day}`} size="small" sx={{ bgcolor: '#ede9fe', color: '#5b21b6', fontWeight: 700 }} />
                    )}
                    {liveSummary.unmarked > 0 && (
                      <Chip label={`Unmarked: ${liveSummary.unmarked}`} size="small" color="warning" variant="outlined" sx={{ fontWeight: 700 }} />
                    )}
                  </Box>

                  {canMark && sheetRows.length > 0 && (
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Button
                        size="small"
                        variant="outlined"
                        color="success"
                        startIcon={<DoneAll />}
                        onClick={() => handleBulkStatus('present')}
                      >
                        Mark All Present
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        startIcon={<Cancel />}
                        onClick={() => handleBulkStatus('absent')}
                      >
                        Mark All Absent
                      </Button>
                      {canClear && sheetMeta.isMarked && (
                        <Button
                          size="small"
                          variant="outlined"
                          color="warning"
                          startIcon={<DeleteOutline />}
                          onClick={() => setClearDialogOpen(true)}
                        >
                          Clear Sheet
                        </Button>
                      )}
                      <Button
                        size="small"
                        variant="contained"
                        startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
                        disabled={saving || liveSummary.marked === 0}
                        onClick={handleSaveAttendance}
                        sx={{ bgcolor: '#6366f1', '&:hover': { bgcolor: '#4f46e5' }, fontWeight: 700 }}
                      >
                        {sheetMeta.isMarked ? 'Update Attendance' : 'Save Attendance'}
                      </Button>
                    </Box>
                  )}
                </Box>
              </Paper>

              {sheetMeta.isMarked ? (
                <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
                  Attendance for <strong>{attendanceDate}</strong> has been marked
                  {sheetMeta.markedBy?.name ? ` by ${sheetMeta.markedBy.name}` : ''}
                  {sheetMeta.markedAt ? ` on ${new Date(sheetMeta.markedAt).toLocaleString()}` : ''}.
                </Alert>
              ) : sheetRows.length > 0 && !sheetLoading ? (
                <Alert severity="warning" sx={{ mb: 2, borderRadius: 2 }}>
                  Attendance for <strong>{attendanceDate}</strong> is not saved yet. Click <strong>Mark All Present</strong> or choose statuses below, then click <strong>Save Attendance</strong>.
                </Alert>
              ) : null}

              {sheetLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                  <CircularProgress />
                </Box>
              ) : sheetRows.length === 0 ? (
                <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                  <Typography color="text.secondary">
                    No enrolled students found for the selected class and section.
                  </Typography>
                </Paper>
              ) : (
                <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#f8fafc' }}>
                        <TableCell sx={{ fontWeight: 800, width: 55 }}>Sr #</TableCell>
                        <TableCell sx={{ fontWeight: 800, width: 85 }}>Roll #</TableCell>
                        <TableCell sx={{ fontWeight: 800, width: 95 }}>Std ID</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Student Name</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Father Name</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Section</TableCell>
                        <TableCell sx={{ fontWeight: 800, minWidth: 320 }}>Status</TableCell>
                        <TableCell sx={{ fontWeight: 800, minWidth: 180 }}>Remarks</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {filteredSheetRows.map((row, idx) => (
                        <TableRow key={row.studentId} hover>
                          <TableCell>{idx + 1}</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>{row.rollNumber || '-'}</TableCell>
                          <TableCell>{row.enrollmentNumber || '-'}</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>{row.studentName}</TableCell>
                          <TableCell>{row.fatherName || '-'}</TableCell>
                          <TableCell>{row.sectionName || 'Unassigned'}</TableCell>
                          <TableCell>
                            <ToggleButtonGroup
                              size="small"
                              exclusive
                              value={row.status}
                              onChange={(_, val) => handleStatusChange(row.studentId, val)}
                              disabled={!canMark}
                            >
                              <ToggleButton
                                value="present"
                                sx={{
                                  px: 1.2,
                                  fontWeight: 700,
                                  '&.Mui-selected': { bgcolor: '#dcfce7', color: '#166534', borderColor: '#86efac' }
                                }}
                              >
                                <CheckCircle sx={{ fontSize: 15, mr: 0.4 }} /> P
                              </ToggleButton>
                              <ToggleButton
                                value="absent"
                                sx={{
                                  px: 1.2,
                                  fontWeight: 700,
                                  '&.Mui-selected': { bgcolor: '#fee2e2', color: '#991b1b', borderColor: '#fca5a5' }
                                }}
                              >
                                <Cancel sx={{ fontSize: 15, mr: 0.4 }} /> A
                              </ToggleButton>
                              <ToggleButton
                                value="late"
                                sx={{
                                  px: 1.2,
                                  fontWeight: 700,
                                  '&.Mui-selected': { bgcolor: '#fef3c7', color: '#92400e', borderColor: '#fcd34d' }
                                }}
                              >
                                <AccessTime sx={{ fontSize: 15, mr: 0.4 }} /> L
                              </ToggleButton>
                              <ToggleButton
                                value="leave"
                                sx={{
                                  px: 1.2,
                                  fontWeight: 700,
                                  '&.Mui-selected': { bgcolor: '#dbeafe', color: '#1e40af', borderColor: '#93c5fd' }
                                }}
                              >
                                <EventBusy sx={{ fontSize: 15, mr: 0.4 }} /> LV
                              </ToggleButton>
                              <ToggleButton
                                value="half_day"
                                sx={{
                                  px: 1.2,
                                  fontWeight: 700,
                                  '&.Mui-selected': { bgcolor: '#ede9fe', color: '#5b21b6', borderColor: '#c4b5fd' }
                                }}
                              >
                                <Timelapse sx={{ fontSize: 15, mr: 0.4 }} /> H
                              </ToggleButton>
                            </ToggleButtonGroup>
                          </TableCell>
                          <TableCell>
                            <TextField
                              fullWidth
                              size="small"
                              placeholder="Optional note..."
                              value={row.remarks || ''}
                              disabled={!canMark}
                              onChange={(e) => handleRemarksChange(row.studentId, e.target.value)}
                              inputProps={{ style: { fontSize: '0.8rem', padding: '5px 8px' } }}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}

          {/* ================= TAB 1: MONTHLY REGISTER ================= */}
          {currentTabId === 'register' && (
            <Box>
              <Paper className="no-print" elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <Grid container spacing={2} alignItems="center">
                  <Grid item xs={12} sm={4} md={2.5}>
                    <TextField
                      fullWidth
                      size="small"
                      type="month"
                      label="Month"
                      value={registerMonth}
                      onChange={(e) => setRegisterMonth(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4} md={3}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Class</InputLabel>
                      <Select
                        label="Class"
                        value={registerClass}
                        onChange={(e) => setRegisterClass(e.target.value)}
                      >
                        {classes.map(c => (
                          <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={4} md={2.5}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Section</InputLabel>
                      <Select
                        label="Section"
                        value={registerSection}
                        onChange={(e) => setRegisterSection(e.target.value)}
                      >
                        <MenuItem value="all">All Sections</MenuItem>
                        {registerClassSections.map(s => (
                          <MenuItem key={s._id} value={s._id}>{s.name}</MenuItem>
                        ))}
                        <MenuItem value="unassigned">Unassigned</MenuItem>
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} md={4} sx={{ display: 'flex', justifyContent: { xs: 'flex-start', md: 'flex-end' }, gap: 1 }}>
                    <Button
                      variant="outlined"
                      startIcon={<Refresh />}
                      onClick={fetchRegister}
                      disabled={registerLoading}
                    >
                      Refresh
                    </Button>
                    <Button
                      variant="outlined"
                      startIcon={<Print />}
                      onClick={() => window.print()}
                      disabled={!registerData?.students?.length}
                    >
                      Print
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={<FileDownload />}
                      onClick={handleExportRegisterExcel}
                      disabled={!registerData?.students?.length}
                    >
                      Export
                    </Button>
                  </Grid>
                </Grid>
              </Paper>

              {registerLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                  <CircularProgress />
                </Box>
              ) : !registerData || registerData.students.length === 0 ? (
                <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                  <Typography color="text.secondary">
                    No students or attendance records found for the selected month and class.
                  </Typography>
                </Paper>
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
                      @page { size: landscape; margin: 6mm; }
                      .printable-report table { width: 100% !important; border-collapse: collapse !important; }
                      .printable-report th, .printable-report td {
                        border: 1px solid #cbd5e1 !important;
                        padding: 2px 3px !important;
                        font-size: 7pt !important;
                      }
                      .printable-report thead { display: table-header-group !important; }
                      .printable-report tr { page-break-inside: avoid !important; }
                    }
                  `}</style>

                  {/* Register Header */}
                  <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '2px solid #6366f1' }}>
                    <Box>
                      <Typography variant="h6" fontWeight={800}>
                        {selectedInstitutionObj?.name || 'Attendance Register'}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Class: {classes.find(c => c._id === registerClass)?.name || 'All'} •{' '}
                        Section: {registerSection === 'all' ? 'All Sections' : registerSection === 'unassigned' ? 'Unassigned' : (sections.find(s => s._id === registerSection)?.name || '')}
                      </Typography>
                    </Box>
                    <Box sx={{ textAlign: 'right' }}>
                      <Typography variant="subtitle1" fontWeight={800} color="#6366f1">
                        Monthly Attendance Register — {registerData.monthKey}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        Marked Days: {registerData.summary.workingDays} | Avg Attendance: {registerData.summary.averagePercentage}%
                      </Typography>
                    </Box>
                  </Box>

                  {/* Legend */}
                  <Box className="no-print" sx={{ mb: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                      <Chip
                        key={key}
                        size="small"
                        label={`${cfg.short} = ${cfg.label}`}
                        sx={{ bgcolor: cfg.bg, color: cfg.color, fontWeight: 700, fontSize: '0.72rem' }}
                      />
                    ))}
                    <Typography variant="caption" color="text.secondary" sx={{ alignSelf: 'center', ml: 1 }}>
                      (Click any student name to view full monthly log)
                    </Typography>
                  </Box>

                  <TableContainer sx={{ border: '1px solid #e2e8f0', overflowX: 'auto' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: '#f8fafc' }}>
                          <TableCell sx={{ fontWeight: 800, p: '4px 6px' }}>Sr</TableCell>
                          <TableCell sx={{ fontWeight: 800, p: '4px 6px' }}>Roll</TableCell>
                          <TableCell sx={{ fontWeight: 800, p: '4px 6px', minWidth: 140 }}>Student</TableCell>
                          {registerData.days.map(d => (
                            <TableCell
                              key={d.dateKey}
                              align="center"
                              sx={{
                                fontWeight: 800,
                                p: '3px 2px',
                                minWidth: 24,
                                fontSize: '0.72rem',
                                bgcolor: d.isSunday ? '#fee2e2' : 'inherit',
                                color: d.isSunday ? '#b91c1c' : 'inherit'
                              }}
                            >
                              <div>{d.day}</div>
                              <div style={{ fontSize: '0.6rem', fontWeight: 500 }}>{d.weekday[0]}</div>
                            </TableCell>
                          ))}
                          <TableCell align="center" sx={{ fontWeight: 800, p: '4px', color: '#16a34a' }}>P</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 800, p: '4px', color: '#dc2626' }}>A</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 800, p: '4px', color: '#2563eb' }}>LV</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 800, p: '4px' }}>%</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {registerData.students.map((st, idx) => {
                          const isLow = st.summary.percentage !== null && st.summary.percentage < registerThreshold;
                          return (
                            <TableRow key={st.studentId} sx={{ bgcolor: isLow ? '#fff7ed' : 'inherit' }}>
                              <TableCell sx={{ p: '3px 6px', fontSize: '0.75rem' }}>{idx + 1}</TableCell>
                              <TableCell sx={{ p: '3px 6px', fontSize: '0.75rem', fontWeight: 700 }}>{st.rollNumber || '-'}</TableCell>
                              <TableCell
                                sx={{
                                  p: '3px 6px',
                                  fontSize: '0.78rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  color: '#1e40af',
                                  '&:hover': { textDecoration: 'underline' }
                                }}
                                onClick={() => openStudentHistory(st.studentId)}
                              >
                                {st.studentName}
                              </TableCell>
                              {registerData.days.map(d => {
                                const code = st.daily?.[d.dateKey];
                                const cfg = code ? STATUS_CONFIG[code] : null;
                                return (
                                  <TableCell
                                    key={d.dateKey}
                                    align="center"
                                    sx={{
                                      p: '2px',
                                      fontSize: '0.7rem',
                                      fontWeight: 800,
                                      bgcolor: cfg ? cfg.bg : (d.isSunday ? '#fef2f2' : 'inherit'),
                                      color: cfg ? cfg.color : '#94a3b8'
                                    }}
                                  >
                                    {cfg ? cfg.short : '-'}
                                  </TableCell>
                                );
                              })}
                              <TableCell align="center" sx={{ p: '3px 4px', fontWeight: 700, color: '#16a34a' }}>{st.summary.present}</TableCell>
                              <TableCell align="center" sx={{ p: '3px 4px', fontWeight: 700, color: '#dc2626' }}>{st.summary.absent}</TableCell>
                              <TableCell align="center" sx={{ p: '3px 4px', fontWeight: 700, color: '#2563eb' }}>{st.summary.leave}</TableCell>
                              <TableCell
                                align="center"
                                sx={{
                                  p: '3px 4px',
                                  fontWeight: 800,
                                  color: isLow ? '#dc2626' : '#0f172a'
                                }}
                              >
                                {st.summary.percentage !== null ? `${st.summary.percentage}%` : '-'}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}
            </Box>
          )}

          {/* ================= TAB 2: DAILY CAMPUS OVERVIEW ================= */}
          {currentTabId === 'overview' && (
            <Box>
              <Paper elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                <TextField
                  size="small"
                  type="date"
                  label="Overview Date"
                  value={overviewDate}
                  onChange={(e) => setOverviewDate(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
                <Button variant="outlined" startIcon={<Refresh />} onClick={fetchOverview} disabled={overviewLoading}>
                  Refresh Overview
                </Button>
              </Paper>

              {overviewLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                  <CircularProgress />
                </Box>
              ) : overviewData ? (
                <>
                  <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={12} sm={6} md={3}>
                      <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <CardContent>
                          <Typography variant="caption" color="text.secondary" fontWeight={700}>CLASSES MARKED</Typography>
                          <Typography variant="h4" fontWeight={800} color="#6366f1">
                            {overviewData.totals.markedClasses} / {overviewData.totals.totalClasses}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {overviewData.totals.pendingClasses} pending
                          </Typography>
                        </CardContent>
                      </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <CardContent>
                          <Typography variant="caption" color="text.secondary" fontWeight={700}>PRESENT TODAY</Typography>
                          <Typography variant="h4" fontWeight={800} color="#16a34a">
                            {overviewData.totals.present}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Overall Rate: {overviewData.totals.overallPercentage}%
                          </Typography>
                        </CardContent>
                      </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <CardContent>
                          <Typography variant="caption" color="text.secondary" fontWeight={700}>ABSENT TODAY</Typography>
                          <Typography variant="h4" fontWeight={800} color="#dc2626">
                            {overviewData.totals.absent}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Out of {overviewData.totals.markedStudents} marked
                          </Typography>
                        </CardContent>
                      </Card>
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <CardContent>
                          <Typography variant="caption" color="text.secondary" fontWeight={700}>LATE / LEAVE</Typography>
                          <Typography variant="h4" fontWeight={800} color="#d97706">
                            {overviewData.totals.late} / {overviewData.totals.leave}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Total Enrolled: {overviewData.totals.totalStudents}
                          </Typography>
                        </CardContent>
                      </Card>
                    </Grid>
                  </Grid>

                  <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: '#f8fafc' }}>
                          <TableCell sx={{ fontWeight: 800 }}>Class</TableCell>
                          <TableCell sx={{ fontWeight: 800 }}>Section</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 800 }}>Status</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>Enrolled</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>Present</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>Absent</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>Late</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>Leave</TableCell>
                          <TableCell align="right" sx={{ fontWeight: 800 }}>Present %</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 800 }}>Action</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {overviewData.rows.map((r) => (
                          <TableRow key={`${r.classId}_${r.sectionId}`} hover>
                            <TableCell sx={{ fontWeight: 700 }}>{r.className}</TableCell>
                            <TableCell>{r.sectionName}</TableCell>
                            <TableCell align="center">
                              <Chip
                                size="small"
                                label={r.isMarked ? 'Marked' : 'Pending'}
                                color={r.isMarked ? 'success' : 'warning'}
                                variant={r.isMarked ? 'filled' : 'outlined'}
                                sx={{ fontWeight: 700 }}
                              />
                            </TableCell>
                            <TableCell align="right">{r.totalStudents}</TableCell>
                            <TableCell align="right" sx={{ color: '#16a34a', fontWeight: 700 }}>{r.present}</TableCell>
                            <TableCell align="right" sx={{ color: '#dc2626', fontWeight: 700 }}>{r.absent}</TableCell>
                            <TableCell align="right" sx={{ color: '#d97706', fontWeight: 700 }}>{r.late}</TableCell>
                            <TableCell align="right" sx={{ color: '#2563eb', fontWeight: 700 }}>{r.leave}</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 700 }}>
                              {r.isMarked ? `${r.presentPercentage}%` : '-'}
                            </TableCell>
                            <TableCell align="center">
                              <Tooltip title={canMark ? 'Mark / Edit Attendance' : 'View Sheet'}>
                                <Button
                                  size="small"
                                  variant="text"
                                  startIcon={canMark ? <Edit fontSize="small" /> : <Visibility fontSize="small" />}
                                  onClick={() => handleJumpToMark(r)}
                                >
                                  {canMark ? (r.isMarked ? 'Edit' : 'Mark') : 'View'}
                                </Button>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </>
              ) : null}
            </Box>
          )}

          {/* ================= TAB 3: LOW ATTENDANCE REPORT ================= */}
          {currentTabId === 'low' && (
            <Box>
              <Paper elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <Grid container spacing={2} alignItems="center">
                  <Grid item xs={12} sm={4} md={2.5}>
                    <TextField
                      fullWidth
                      size="small"
                      type="month"
                      label="Month"
                      value={registerMonth}
                      onChange={(e) => setRegisterMonth(e.target.value)}
                      InputLabelProps={{ shrink: true }}
                    />
                  </Grid>
                  <Grid item xs={12} sm={4} md={3}>
                    <FormControl fullWidth size="small">
                      <InputLabel>Class</InputLabel>
                      <Select
                        label="Class"
                        value={registerClass}
                        onChange={(e) => setRegisterClass(e.target.value)}
                      >
                        <MenuItem value="all">All Classes</MenuItem>
                        {classes.map(c => (
                          <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={4} md={2.5}>
                    <TextField
                      fullWidth
                      size="small"
                      type="number"
                      label="Threshold (%)"
                      value={registerThreshold}
                      onChange={(e) => setRegisterThreshold(Math.max(1, Math.min(100, Number(e.target.value) || 75)))}
                      inputProps={{ min: 1, max: 100 }}
                    />
                  </Grid>
                  <Grid item xs={12} md={4} sx={{ display: 'flex', justifyContent: { xs: 'flex-start', md: 'flex-end' }, gap: 1 }}>
                    <Button variant="outlined" startIcon={<Refresh />} onClick={fetchRegister} disabled={registerLoading}>
                      Refresh
                    </Button>
                    <Button
                      variant="contained"
                      color="success"
                      startIcon={<FileDownload />}
                      onClick={handleExportLowAttendanceExcel}
                      disabled={!registerData?.lowAttendanceStudents?.length}
                    >
                      Export Excel
                    </Button>
                  </Grid>
                </Grid>
              </Paper>

              {registerLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                  <CircularProgress />
                </Box>
              ) : !registerData || registerData.lowAttendanceStudents.length === 0 ? (
                <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                  <Typography color="text.secondary">
                    No students found below {registerThreshold}% attendance for {registerMonth}.
                  </Typography>
                </Paper>
              ) : (
                <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#fff7ed' }}>
                        <TableCell sx={{ fontWeight: 800 }}>Sr #</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Roll #</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Student Name</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Father Name</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Phone</TableCell>
                        <TableCell sx={{ fontWeight: 800 }}>Class / Section</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800 }}>Marked Days</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800 }}>Present</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800 }}>Absent</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800 }}>Attendance %</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {registerData.lowAttendanceStudents.map((st, idx) => (
                        <TableRow key={st.studentId} hover>
                          <TableCell>{idx + 1}</TableCell>
                          <TableCell sx={{ fontWeight: 700 }}>{st.rollNumber || '-'}</TableCell>
                          <TableCell
                            sx={{ fontWeight: 700, color: '#1e40af', cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
                            onClick={() => openStudentHistory(st.studentId)}
                          >
                            {st.studentName}
                          </TableCell>
                          <TableCell>{st.fatherName || '-'}</TableCell>
                          <TableCell>{st.phone || '-'}</TableCell>
                          <TableCell>{st.className} {st.sectionName ? `- ${st.sectionName}` : ''}</TableCell>
                          <TableCell align="right">{st.summary.markedDays}</TableCell>
                          <TableCell align="right" sx={{ color: '#16a34a', fontWeight: 700 }}>{st.summary.present}</TableCell>
                          <TableCell align="right" sx={{ color: '#dc2626', fontWeight: 700 }}>{st.summary.absent}</TableCell>
                          <TableCell align="right">
                            <Chip
                              size="small"
                              label={`${st.summary.percentage}%`}
                              color="error"
                              sx={{ fontWeight: 800 }}
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}
        </>
      )}

      {/* Clear Sheet Confirmation Dialog */}
      <Dialog open={clearDialogOpen} onClose={() => setClearDialogOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle fontWeight={800}>Clear Attendance Sheet</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Are you sure you want to delete all saved attendance records for <strong>{attendanceDate}</strong> in this class/section?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setClearDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={handleClearSheet} disabled={saving}>
            Clear Attendance
          </Button>
        </DialogActions>
      </Dialog>

      {/* Student Attendance History Dialog */}
      <Dialog
        open={studentModal.open}
        onClose={() => setStudentModal({ open: false, loading: false, data: null })}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h6" fontWeight={800}>Student Attendance Log</Typography>
          <IconButton size="small" onClick={() => setStudentModal({ open: false, loading: false, data: null })}>
            <Close />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {studentModal.loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
              <CircularProgress />
            </Box>
          ) : studentModal.data ? (
            <Box>
              <Typography variant="subtitle1" fontWeight={800}>
                {studentModal.data.student.name}
                {studentModal.data.student.rollNumber ? ` (Roll # ${studentModal.data.student.rollNumber})` : ''}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Father: {studentModal.data.student.fatherName || '-'} • Class: {studentModal.data.student.className} {studentModal.data.student.sectionName ? `- ${studentModal.data.student.sectionName}` : ''}
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                <Chip size="small" label={`Attendance: ${studentModal.data.summary.percentage}%`} color="primary" sx={{ fontWeight: 700 }} />
                <Chip size="small" label={`Present: ${studentModal.data.summary.present}`} sx={{ bgcolor: '#dcfce7', color: '#166534', fontWeight: 700 }} />
                <Chip size="small" label={`Absent: ${studentModal.data.summary.absent}`} sx={{ bgcolor: '#fee2e2', color: '#991b1b', fontWeight: 700 }} />
                <Chip size="small" label={`Late: ${studentModal.data.summary.late}`} sx={{ bgcolor: '#fef3c7', color: '#92400e', fontWeight: 700 }} />
                <Chip size="small" label={`Leave: ${studentModal.data.summary.leave}`} sx={{ bgcolor: '#dbeafe', color: '#1e40af', fontWeight: 700 }} />
              </Box>
              {studentModal.data.records.length === 0 ? (
                <Typography variant="body2" color="text.secondary">No records for {registerMonth}.</Typography>
              ) : (
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ bgcolor: '#f8fafc' }}>
                      <TableCell sx={{ fontWeight: 700 }}>Date</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Remarks</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {studentModal.data.records.map(r => {
                      const cfg = STATUS_CONFIG[r.status] || { label: r.status, bg: '#f1f5f9', color: '#334155' };
                      return (
                        <TableRow key={r._id}>
                          <TableCell>{r.dateKey}</TableCell>
                          <TableCell>
                            <Chip size="small" label={cfg.label} sx={{ bgcolor: cfg.bg, color: cfg.color, fontWeight: 700 }} />
                          </TableCell>
                          <TableCell>{r.remarks || '-'}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Box>
          ) : null}
        </DialogContent>
      </Dialog>
    </Box>
  );
};

export default Attendance;
