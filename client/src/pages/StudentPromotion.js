import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  Grid,
  InputAdornment,
  MenuItem,
  Paper,
  Select,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  ArrowForward,
  CheckCircle,
  Domain,
  EmojiEvents,
  History,
  Refresh,
  SchoolOutlined,
  Search,
  SwapHoriz,
  TrendingUp,
} from '@mui/icons-material';
import axios from 'axios';
import { useTablePagination } from '../hooks/useTablePagination';
import { getApiUrl } from '../config/api';
import { usePermissions } from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const getSavedInstitutionId = () => {
  try {
    const raw = localStorage.getItem('selectedInstitution');
    if (raw) {
      const parsed = JSON.parse(raw);
      return parsed?._id || parsed || '';
    }
  } catch (e) {
    // ignore malformed storage
  }
  return '';
};

const ordinal = (n) => {
  if (!n) return '-';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const StudentPromotion = () => {
  const { hasGranularPermission } = usePermissions();
  const canViewResults = hasGranularPermission(
    PERMISSIONS.EXAMINATIONS.VIEW_REPORT_CARDS,
    [PERMISSIONS.ACADEMIC.MANAGE]
  );

  const user = useMemo(() => JSON.parse(localStorage.getItem('user') || '{}'), []);
  const isMultiCampus = user.role === 'super_admin' || user.role === 'organization_admin';

  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingResults, setLoadingResults] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Campus & Reference Data
  const [activeInstitution, setActiveInstitution] = useState(() => {
    const saved = getSavedInstitutionId();
    if (saved) return saved;
    return user.institution?._id || user.institution || '';
  });
  const [students, setStudents] = useState([]);
  const [institutions, setInstitutions] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [toClasses, setToClasses] = useState([]);
  const [toSections, setToSections] = useState([]);
  const [exams, setExams] = useState([]);
  const [examResults, setExamResults] = useState([]);
  const [history, setHistory] = useState([]);

  // Pagination
  const studentsPagination = useTablePagination(12);
  const historyPagination = useTablePagination(15);

  // Form States
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [fromInstitution, setFromInstitution] = useState('');
  const [fromClass, setFromClass] = useState('');
  const [fromSection, setFromSection] = useState('');
  const [fromGroup, setFromGroup] = useState('');
  const [fromAcademicYear, setFromAcademicYear] = useState('');
  const [toInstitution, setToInstitution] = useState('');
  const [toClass, setToClass] = useState('');
  const [toSection, setToSection] = useState('');
  const [toGroup, setToGroup] = useState('');
  const [toAcademicYear, setToAcademicYear] = useState('');
  const [remarks, setRemarks] = useState('');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('');
  const [filterResultStatus, setFilterResultStatus] = useState('');
  const [filterHistoryInstitution, setFilterHistoryInstitution] = useState('');
  const [filterOperationType, setFilterOperationType] = useState('');

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    }),
    []
  );

  const fetchStudents = useCallback(
    async (instId) => {
      try {
        let url = `${getApiUrl('admissions')}?status=enrolled`;
        if (instId) {
          url += `&institution=${instId}`;
        }
        const response = await axios.get(url, { headers: authHeaders() });
        setStudents(response.data.data || []);
      } catch (err) {
        console.error('Failed to fetch students:', err);
        setStudents([]);
      }
    },
    [authHeaders]
  );

  const fetchClasses = useCallback(
    async (institutionId) => {
      if (!institutionId) {
        setClasses([]);
        return;
      }
      try {
        const response = await axios.get(
          `${getApiUrl('classes')}?institution=${institutionId}`,
          { headers: authHeaders() }
        );
        setClasses(response.data.data || []);
      } catch (err) {
        console.error('Failed to fetch classes:', err);
      }
    },
    [authHeaders]
  );

  const fetchToClasses = useCallback(
    async (institutionId) => {
      if (!institutionId) {
        setToClasses([]);
        return;
      }
      try {
        const response = await axios.get(
          `${getApiUrl('classes')}?institution=${institutionId}`,
          { headers: authHeaders() }
        );
        setToClasses(response.data.data || []);
      } catch (err) {
        console.error('Failed to fetch destination classes:', err);
      }
    },
    [authHeaders]
  );

  const fetchSections = useCallback(
    async (classId, institutionId) => {
      if (!classId || !institutionId) {
        setSections([]);
        return;
      }
      try {
        const response = await axios.get(
          `${getApiUrl('sections')}?class=${classId}&institution=${institutionId}`,
          { headers: authHeaders() }
        );
        setSections(response.data.data || []);
      } catch (err) {
        console.error('Failed to fetch sections:', err);
      }
    },
    [authHeaders]
  );

  const fetchToSections = useCallback(
    async (classId, institutionId) => {
      if (!classId || !institutionId) {
        setToSections([]);
        return;
      }
      try {
        const response = await axios.get(
          `${getApiUrl('sections')}?class=${classId}&institution=${institutionId}`,
          { headers: authHeaders() }
        );
        setToSections(response.data.data || []);
      } catch (err) {
        console.error('Failed to fetch destination sections:', err);
      }
    },
    [authHeaders]
  );

  const fetchExams = useCallback(
    async (institutionId) => {
      if (!canViewResults || !institutionId) {
        setExams([]);
        return;
      }
      try {
        const response = await axios.get(
          `${getApiUrl('examinations/exams')}?institution=${institutionId}`,
          { headers: authHeaders() }
        );
        setExams(response.data.data || []);
      } catch (err) {
        // User may not have exam view rights or no exams exist yet
        setExams([]);
      }
    },
    [authHeaders, canViewResults]
  );

  const fetchHistory = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filterHistoryInstitution) params.append('institution', filterHistoryInstitution);
      if (filterOperationType) params.append('operationType', filterOperationType);

      const response = await axios.get(
        `${getApiUrl('student-promotions')}?${params.toString()}`,
        { headers: authHeaders() }
      );
      setHistory(response.data.data || []);
    } catch (err) {
      console.error('Failed to fetch promotion history:', err);
      setHistory([]);
    }
  }, [authHeaders, filterHistoryInstitution, filterOperationType]);

  // Initial load
  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        const instRes = await axios.get(getApiUrl('institutions'), { headers: authHeaders() });
        const instList = instRes.data.data || [];
        setInstitutions(instList);

        const resolvedInst = activeInstitution || instList[0]?._id || '';
        if (resolvedInst) {
          setActiveInstitution(resolvedInst);
          setFromInstitution(resolvedInst);
          setToInstitution(resolvedInst);
          setFilterHistoryInstitution(resolvedInst);
          await Promise.all([
            fetchStudents(resolvedInst),
            fetchClasses(resolvedInst),
            fetchExams(resolvedInst),
          ]);
        } else {
          await fetchStudents('');
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load student promotion data');
      } finally {
        setLoading(false);
      }
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  useEffect(() => {
    if (fromInstitution) {
      fetchClasses(fromInstitution);
    }
  }, [fromInstitution, fetchClasses]);

  useEffect(() => {
    if (toInstitution) {
      fetchToClasses(toInstitution);
    } else {
      setToClasses([]);
      setToSections([]);
    }
  }, [toInstitution, fetchToClasses]);

  useEffect(() => {
    if (fromClass && fromInstitution) {
      fetchSections(fromClass, fromInstitution);
    } else {
      setSections([]);
    }
  }, [fromClass, fromInstitution, fetchSections]);

  useEffect(() => {
    if (toClass && toInstitution) {
      fetchToSections(toClass, toInstitution);
    } else {
      setToSections([]);
    }
  }, [toClass, toInstitution, fetchToSections]);

  // Load Exam Report Card results whenever an Exam Term & Class are chosen
  useEffect(() => {
    const loadResults = async () => {
      if (!canViewResults || !selectedExamId || !filterClass || !activeInstitution) {
        setExamResults([]);
        return;
      }
      try {
        setLoadingResults(true);
        const params = new URLSearchParams({
          institution: activeInstitution,
          examId: selectedExamId,
          classId: filterClass,
        });
        const res = await axios.get(
          `${getApiUrl('examinations/report-cards')}?${params.toString()}`,
          { headers: authHeaders() }
        );
        setExamResults(res.data?.data?.students || []);
      } catch (err) {
        console.error('Failed to load exam results for promotion:', err);
        setExamResults([]);
      } finally {
        setLoadingResults(false);
      }
    };
    loadResults();
  }, [authHeaders, activeInstitution, canViewResults, filterClass, selectedExamId]);

  useEffect(() => {
    studentsPagination.resetPagination();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, filterClass, filterResultStatus, selectedExamId]);

  useEffect(() => {
    historyPagination.resetPagination();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterHistoryInstitution, filterOperationType]);

  const examResultMap = useMemo(() => {
    const map = new Map();
    examResults.forEach((r) => {
      if (r.studentId) {
        map.set(r.studentId.toString(), r);
      }
    });
    return map;
  }, [examResults]);

  const getExamSummary = useCallback(
    (student) => {
      const sId = (student.studentId?._id || student.studentId || '').toString();
      return sId ? examResultMap.get(sId) || null : null;
    },
    [examResultMap]
  );

  const resetForm = useCallback(
    (nextTabValue = tabValue) => {
      setFromInstitution(activeInstitution || '');
      setFromClass('');
      setFromSection('');
      setFromGroup('');
      setFromAcademicYear('');
      setToInstitution(nextTabValue === 0 ? activeInstitution || '' : '');
      setToClass('');
      setToSection('');
      setToGroup('');
      setToAcademicYear('');
      setRemarks('');
    },
    [activeInstitution, tabValue]
  );

  const handleCampusChange = async (newInstId) => {
    setActiveInstitution(newInstId);
    setSelectedStudents([]);
    setFilterClass('');
    setSelectedExamId('');
    setFilterResultStatus('');
    setExamResults([]);
    setFromInstitution(newInstId);
    setFromClass('');
    setFromSection('');
    setToInstitution(tabValue === 0 ? newInstId : '');
    setToClass('');
    setToSection('');
    setLoading(true);
    await Promise.all([fetchStudents(newInstId), fetchClasses(newInstId), fetchExams(newInstId)]);
    setLoading(false);
  };

  const handleTabChange = (event, newValue) => {
    setTabValue(newValue);
    setSelectedStudents([]);
    setError('');
    setSuccess('');
    resetForm(newValue);
  };

  const populateFromFields = useCallback(
    (student) => {
      const instId = student.institution?._id || student.institution || activeInstitution;
      if (instId) {
        setFromInstitution(instId);
        if (tabValue === 0) {
          setToInstitution((prev) => prev || instId);
        }
      }

      const classId = student.class?._id || student.class;
      if (classId) setFromClass(classId);

      const sectionId = student.section?._id || student.section;
      if (sectionId) setFromSection(sectionId);

      const groupId = student.group?._id || student.group;
      if (groupId) setFromGroup(groupId);

      if (student.academicYear) {
        setFromAcademicYear(student.academicYear);
      } else if (student.studentId?.academicYear) {
        setFromAcademicYear(student.studentId.academicYear);
      }
    },
    [activeInstitution, tabValue]
  );

  const handleStudentSelect = (admissionId) => {
    setSelectedStudents((prev) => {
      if (prev.includes(admissionId)) {
        const next = prev.filter((id) => id !== admissionId);
        if (next.length === 0) {
          resetForm();
        } else if (next.length === 1) {
          const remaining = students.find((s) => s._id === next[0]);
          if (remaining) populateFromFields(remaining);
        }
        return next;
      }
      const next = [...prev, admissionId];
      const selectedStudent = students.find((s) => s._id === admissionId);
      if (selectedStudent) {
        populateFromFields(selectedStudent);
      }
      return next;
    });
  };

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      if (filterClass) {
        const studentClassId = student.class?._id || student.class;
        if (studentClassId?.toString() !== filterClass.toString()) {
          return false;
        }
      }

      if (filterResultStatus && selectedExamId && filterClass) {
        const summary = getExamSummary(student);
        const status = summary?.resultStatus || 'Pending';
        if (status !== filterResultStatus) return false;
      }

      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const name = (student.personalInfo?.name || student.studentId?.user?.name || '').toLowerCase();
        const enrollment = (student.studentId?.enrollmentNumber || '').toLowerCase();
        const rollNumber = (student.rollNumber || '').toLowerCase();
        return name.includes(q) || enrollment.includes(q) || rollNumber.includes(q);
      }

      return true;
    });
  }, [students, filterClass, filterResultStatus, selectedExamId, searchTerm, getExamSummary]);

  const passedFilteredStudents = useMemo(() => {
    if (!selectedExamId || !filterClass) return [];
    return filteredStudents.filter((s) => getExamSummary(s)?.resultStatus === 'Pass');
  }, [filteredStudents, getExamSummary, selectedExamId, filterClass]);

  const handleSelectAll = () => {
    if (selectedStudents.length === filteredStudents.length && filteredStudents.length > 0) {
      setSelectedStudents([]);
      resetForm();
    } else {
      const allIds = filteredStudents.map((s) => s._id);
      setSelectedStudents(allIds);
      if (filteredStudents.length > 0) {
        populateFromFields(filteredStudents[0]);
      }
    }
  };

  const handleSelectAllPassed = () => {
    if (passedFilteredStudents.length === 0) return;
    const passedIds = passedFilteredStudents.map((s) => s._id);
    setSelectedStudents(passedIds);
    populateFromFields(passedFilteredStudents[0]);
  };

  const handleSubmit = async () => {
    if (selectedStudents.length === 0) {
      setError('Please select at least one student');
      return;
    }

    const operationTypes = ['promote', 'transfer', 'passout'];
    const promotionType = operationTypes[tabValue];

    if (promotionType === 'passout') {
      if (!fromInstitution || !fromClass || !fromSection) {
        setError('Please fill in all required FROM fields (Institution, Class, Section)');
        return;
      }
    } else {
      if (!fromInstitution || !fromClass || !fromSection || !toInstitution || !toClass || !toSection) {
        setError('Please fill in all required FROM and TO fields');
        return;
      }
    }

    try {
      setSubmitting(true);
      setError('');
      setSuccess('');

      const currYear = new Date().getFullYear();
      const payload = {
        promotionType,
        studentIds: selectedStudents,
        from: {
          institution: fromInstitution,
          class: fromClass,
          section: fromSection,
          group: fromGroup || undefined,
          academicYear: fromAcademicYear || `${currYear}-${currYear + 1}`,
        },
        to:
          promotionType !== 'passout'
            ? {
                institution: toInstitution,
                class: toClass,
                section: toSection,
                group: toGroup || undefined,
                academicYear: toAcademicYear || `${currYear + 1}-${currYear + 2}`,
              }
            : undefined,
        remarks: remarks || undefined,
      };

      const response = await axios.post(getApiUrl('student-promotions'), payload, {
        headers: authHeaders(),
      });

      const resData = response.data?.data;
      if (resData && resData.processed === 0 && resData.errors && resData.errors.length > 0) {
        setError(resData.errors[0].error || 'Failed to process student promotion');
      } else {
        setSuccess(response.data.message || 'Operation completed successfully');
        setSelectedStudents([]);
        resetForm();
        fetchStudents(activeInstitution);
        fetchHistory();
        setTimeout(() => setSuccess(''), 6000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to process operation');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      enrolled: 'success',
      transferred: 'warning',
      graduated: 'info',
      active: 'success',
    };
    return colors[status] || 'default';
  };

  const getOperationTypeLabel = (type) => {
    const labels = {
      promote: 'Promote',
      transfer: 'Transfer',
      passout: 'Pass Out',
    };
    return labels[type] || type;
  };

  const hasExamResultsLoaded = Boolean(selectedExamId && filterClass && examResults.length > 0);
  const paginatedStudents = studentsPagination.getPaginatedData(filteredStudents);
  const paginatedHistory = historyPagination.getPaginatedData(history);

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
      {/* Examination Module Matching Gradient Header */}
      <Paper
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
          gap: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ p: 1.5, borderRadius: 2.5, bgcolor: 'rgba(255,255,255,0.18)', display: 'flex' }}>
            <TrendingUp sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>
              Student Promotion, Transfer &amp; Pass Out
            </Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Promote classes using exam results, transfer students across campuses, mark pass outs, and track promotion history
            </Typography>
          </Box>
        </Box>

        {isMultiCampus && institutions.length > 0 && (
          <FormControl
            size="small"
            sx={{
              minWidth: 230,
              bgcolor: 'rgba(255,255,255,0.95)',
              borderRadius: 2,
              '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
            }}
          >
            <Select
              value={activeInstitution}
              displayEmpty
              startAdornment={<Domain sx={{ mr: 1, color: '#e11d48', fontSize: 20 }} />}
              onChange={(e) => handleCampusChange(e.target.value)}
            >
              {institutions.map((inst) => (
                <MenuItem key={inst._id} value={inst._id}>
                  {inst.name} ({inst.code})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
      </Paper>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>
          {success}
        </Alert>
      )}

      {/* Operation Mode Tabs */}
      <Paper elevation={0} sx={{ mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
        <Tabs
          value={tabValue}
          onChange={handleTabChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            px: 1,
            '& .MuiTab-root': { fontWeight: 700, textTransform: 'none', minHeight: 52 },
            '& .Mui-selected': { color: '#e11d48' },
            '& .MuiTabs-indicator': { backgroundColor: '#e11d48', height: 3 },
          }}
        >
          <Tab icon={<TrendingUp fontSize="small" />} iconPosition="start" label="Promote Class" />
          <Tab icon={<SwapHoriz fontSize="small" />} iconPosition="start" label="Transfer Campus" />
          <Tab icon={<SchoolOutlined fontSize="small" />} iconPosition="start" label="Pass Out / Graduate" />
          <Tab icon={<History fontSize="small" />} iconPosition="start" label="Promotion History" />
        </Tabs>
      </Paper>

      {tabValue < 3 && (
        <Box>
          {/* Compact KPI Strip */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={6} sm={3}>
              <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  ENROLLED MATCHED
                </Typography>
                <Typography variant="h5" fontWeight={800} color="#0f172a">
                  {filteredStudents.length}
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  SELECTED STUDENTS
                </Typography>
                <Typography variant="h5" fontWeight={800} color="#e11d48">
                  {selectedStudents.length}
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  EXAM PASSED
                </Typography>
                <Typography variant="h5" fontWeight={800} color="#16a34a">
                  {hasExamResultsLoaded ? passedFilteredStudents.length : '-'}
                </Typography>
              </Paper>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700}>
                  OPERATION MODE
                </Typography>
                <Typography variant="h6" fontWeight={800} color="#7c3aed" sx={{ mt: 0.3 }}>
                  {tabValue === 0 ? 'Promote Class' : tabValue === 1 ? 'Transfer Campus' : 'Pass Out'}
                </Typography>
              </Paper>
            </Grid>
          </Grid>

          {/* Student Filter & Exam Result Integration Bar */}
          <Paper elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="subtitle1" fontWeight={800} color="#0f172a">
                  1. Select Students
                </Typography>
                {selectedExamId && !filterClass && (
                  <Chip
                    size="small"
                    color="warning"
                    variant="outlined"
                    label="Select a Class to load Exam Pass/Fail status"
                  />
                )}
              </Box>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {hasExamResultsLoaded && (
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    startIcon={<EmojiEvents fontSize="small" />}
                    onClick={handleSelectAllPassed}
                    disabled={passedFilteredStudents.length === 0}
                    sx={{ fontWeight: 700, textTransform: 'none' }}
                  >
                    Select All Passed ({passedFilteredStudents.length})
                  </Button>
                )}
                <Button
                  size="small"
                  variant="outlined"
                  onClick={handleSelectAll}
                  disabled={filteredStudents.length === 0}
                  sx={{ fontWeight: 700, textTransform: 'none', borderColor: '#cbd5e1', color: '#334155' }}
                >
                  {selectedStudents.length === filteredStudents.length && filteredStudents.length > 0
                    ? 'Deselect All'
                    : `Select All (${filteredStudents.length})`}
                </Button>
                {(filterClass || searchTerm || selectedExamId || filterResultStatus) && (
                  <Button
                    size="small"
                    onClick={() => {
                      setFilterClass('');
                      setSearchTerm('');
                      setSelectedExamId('');
                      setFilterResultStatus('');
                    }}
                    sx={{ fontWeight: 700, textTransform: 'none', color: '#e11d48' }}
                  >
                    Clear Filters
                  </Button>
                )}
              </Box>
            </Box>

            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={6} md={canViewResults ? 4 : 7}>
                <TextField
                  fullWidth
                  size="small"
                  label="Search Student"
                  placeholder="Name, Enrollment #, Roll #..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={canViewResults ? 3 : 5}>
                <TextField
                  fullWidth
                  select
                  size="small"
                  label="Filter by Class"
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  SelectProps={{ displayEmpty: true }}
                >
                  <MenuItem value="">All Classes</MenuItem>
                  {classes.map((cls) => (
                    <MenuItem key={cls._id} value={cls._id}>
                      {cls.name}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              {canViewResults && (
                <>
                  <Grid item xs={12} sm={6} md={3}>
                    <TextField
                      fullWidth
                      select
                      size="small"
                      label="Reference Exam Term (Optional)"
                      value={selectedExamId}
                      onChange={(e) => {
                        setSelectedExamId(e.target.value);
                        setFilterResultStatus('');
                      }}
                      InputLabelProps={{ shrink: true }}
                      SelectProps={{ displayEmpty: true }}
                    >
                      <MenuItem value="">No Exam Filter</MenuItem>
                      {exams.map((ex) => (
                        <MenuItem key={ex._id} value={ex._id}>
                          {ex.name} ({ex.academicYear})
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid item xs={12} sm={6} md={2}>
                    <TextField
                      fullWidth
                      select
                      size="small"
                      label="Exam Result"
                      value={filterResultStatus}
                      onChange={(e) => setFilterResultStatus(e.target.value)}
                      disabled={!selectedExamId || !filterClass}
                      InputLabelProps={{ shrink: true }}
                      SelectProps={{ displayEmpty: true }}
                    >
                      <MenuItem value="">All Results</MenuItem>
                      <MenuItem value="Pass">Pass Only</MenuItem>
                      <MenuItem value="Fail">Fail Only</MenuItem>
                      <MenuItem value="Pending">Pending</MenuItem>
                    </TextField>
                  </Grid>
                </>
              )}
            </Grid>
          </Paper>

          {/* Student Selection Table */}
          {loading ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : (
            <TableContainer
              component={Paper}
              elevation={0}
              sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0', overflowX: 'auto' }}
            >
              <Table size="small" sx={{ minWidth: 720 }}>
                <TableHead>
                  <TableRow sx={{ bgcolor: '#f8fafc' }}>
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        checked={
                          selectedStudents.length === filteredStudents.length &&
                          filteredStudents.length > 0
                        }
                        indeterminate={
                          selectedStudents.length > 0 &&
                          selectedStudents.length < filteredStudents.length
                        }
                        onChange={handleSelectAll}
                      />
                    </TableCell>
                    <TableCell sx={{ fontWeight: 800 }}>Student Name</TableCell>
                    <TableCell sx={{ fontWeight: 800 }}>Roll #</TableCell>
                    <TableCell sx={{ fontWeight: 800 }}>Enrollment #</TableCell>
                    <TableCell sx={{ fontWeight: 800 }}>Current Class / Section</TableCell>
                    {selectedExamId && filterClass && (
                      <>
                        <TableCell align="center" sx={{ fontWeight: 800 }}>
                          {loadingResults ? 'Loading Result...' : 'Exam Result'}
                        </TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800 }}>
                          % / Grade / Rank
                        </TableCell>
                      </>
                    )}
                    <TableCell align="center" sx={{ fontWeight: 800 }}>
                      Status
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {paginatedStudents.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={selectedExamId && filterClass ? 8 : 6}
                        align="center"
                        sx={{ py: 4, color: 'text.secondary' }}
                      >
                        {searchTerm || filterClass
                          ? 'No enrolled students match the selected filters'
                          : 'No enrolled students found for this campus'}
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedStudents.map((student) => {
                      const isSelected = selectedStudents.includes(student._id);
                      const summary = selectedExamId && filterClass ? getExamSummary(student) : null;

                      return (
                        <TableRow
                          key={student._id}
                          hover
                          selected={isSelected}
                          onClick={() => handleStudentSelect(student._id)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              size="small"
                              checked={isSelected}
                              onChange={() => handleStudentSelect(student._id)}
                            />
                          </TableCell>
                          <TableCell sx={{ fontWeight: 700, color: '#0f172a' }}>
                            {student.personalInfo?.name || student.studentId?.user?.name || 'N/A'}
                          </TableCell>
                          <TableCell>{student.rollNumber || '-'}</TableCell>
                          <TableCell sx={{ color: 'text.secondary' }}>
                            {student.studentId?.enrollmentNumber || '-'}
                          </TableCell>
                          <TableCell>
                            {student.class?.name || '-'} / {student.section?.name || '-'}
                          </TableCell>
                          {selectedExamId && filterClass && (
                            <>
                              <TableCell align="center">
                                {summary ? (
                                  <Chip
                                    size="small"
                                    label={summary.resultStatus}
                                    color={
                                      summary.resultStatus === 'Pass'
                                        ? 'success'
                                        : summary.resultStatus === 'Fail'
                                        ? 'error'
                                        : 'default'
                                    }
                                    sx={{ fontWeight: 700 }}
                                  />
                                ) : (
                                  <Chip size="small" label="Pending" variant="outlined" />
                                )}
                              </TableCell>
                              <TableCell align="center">
                                {summary && summary.overallPercentage !== null ? (
                                  <Typography variant="body2" fontWeight={700}>
                                    {summary.overallPercentage}% ({summary.overallGrade})
                                    {summary.rank ? ` • ${ordinal(summary.rank)}` : ''}
                                  </Typography>
                                ) : (
                                  '-'
                                )}
                              </TableCell>
                            </>
                          )}
                          <TableCell align="center">
                            <Chip
                              label={student.status || 'enrolled'}
                              color={getStatusColor(student.status)}
                              size="small"
                              sx={{ textTransform: 'capitalize', fontWeight: 600 }}
                            />
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              {filteredStudents.length > 0 && (
                <TablePagination
                  component="div"
                  count={filteredStudents.length}
                  page={studentsPagination.page}
                  onPageChange={studentsPagination.handleChangePage}
                  rowsPerPage={studentsPagination.rowsPerPage}
                  onRowsPerPageChange={studentsPagination.handleChangeRowsPerPage}
                  rowsPerPageOptions={studentsPagination.rowsPerPageOptions}
                  labelRowsPerPage="Rows per page:"
                />
              )}
            </TableContainer>
          )}

          {/* Promotion / Transfer / Passout Details Card */}
          <Paper elevation={0} sx={{ p: 3, mt: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2.5, flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="subtitle1" fontWeight={800} color="#0f172a">
                2.{' '}
                {tabValue === 0
                  ? 'Promotion Target Details'
                  : tabValue === 1
                  ? 'Campus Transfer Target Details'
                  : 'Pass Out / Graduation Details'}
              </Typography>
              <Chip
                size="small"
                color={selectedStudents.length > 0 ? 'primary' : 'default'}
                label={`${selectedStudents.length} student(s) selected`}
                sx={{ fontWeight: 700 }}
              />
            </Box>

            <Grid container spacing={2.5} alignItems="flex-start">
              {/* FROM panel */}
              <Grid item xs={12} md={tabValue < 2 ? 5.5 : 12}>
                <Paper
                  elevation={0}
                  sx={{ p: 2, borderRadius: 2, bgcolor: '#f8fafc', border: '1px solid #e2e8f0' }}
                >
                  <Typography variant="caption" fontWeight={800} color="#475569" sx={{ display: 'block', mb: 1.5 }}>
                    FROM (CURRENT PLACEMENT)
                  </Typography>
                  <Grid container spacing={1.5}>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        select
                        size="small"
                        label="Institution *"
                        value={fromInstitution}
                        onChange={(e) => {
                          setFromInstitution(e.target.value);
                          setFromClass('');
                          setFromSection('');
                          if (tabValue === 0) {
                            setToInstitution(e.target.value);
                          }
                        }}
                        InputLabelProps={{ shrink: true }}
                        SelectProps={{ displayEmpty: true }}
                      >
                        <MenuItem value="">Select Institution</MenuItem>
                        {institutions.map((inst) => (
                          <MenuItem key={inst._id} value={inst._id}>
                            {inst.name}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        select
                        size="small"
                        label="Class *"
                        value={fromClass}
                        onChange={(e) => {
                          setFromClass(e.target.value);
                          setFromSection('');
                        }}
                        InputLabelProps={{ shrink: true }}
                        SelectProps={{ displayEmpty: true }}
                      >
                        <MenuItem value="">Select Class</MenuItem>
                        {classes.map((cls) => (
                          <MenuItem key={cls._id} value={cls._id}>
                            {cls.name}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        select
                        size="small"
                        label="Section *"
                        value={fromSection}
                        onChange={(e) => setFromSection(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        SelectProps={{ displayEmpty: true }}
                      >
                        <MenuItem value="">Select Section</MenuItem>
                        {sections.map((sec) => (
                          <MenuItem key={sec._id} value={sec._id}>
                            {sec.name}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid item xs={12} sm={6}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Academic Year"
                        value={fromAcademicYear}
                        onChange={(e) => setFromAcademicYear(e.target.value)}
                        placeholder="e.g. 2025-2026"
                        InputLabelProps={{ shrink: true }}
                      />
                    </Grid>
                  </Grid>
                </Paper>
              </Grid>

              {/* Center arrow */}
              {tabValue < 2 && (
                <Grid
                  item
                  xs={12}
                  md={1}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    alignSelf: 'center',
                    py: { xs: 0.5, md: 0 },
                  }}
                >
                  <Box
                    sx={{
                      p: 1,
                      borderRadius: '50%',
                      bgcolor: '#fdf2f8',
                      color: '#e11d48',
                      display: 'flex',
                      transform: { xs: 'rotate(90deg)', md: 'none' },
                    }}
                  >
                    <ArrowForward />
                  </Box>
                </Grid>
              )}

              {/* TO panel */}
              {tabValue < 2 && (
                <Grid item xs={12} md={5.5}>
                  <Paper
                    elevation={0}
                    sx={{ p: 2, borderRadius: 2, bgcolor: '#fdf4ff', border: '1px solid #f3e8ff' }}
                  >
                    <Typography variant="caption" fontWeight={800} color="#7e22ce" sx={{ display: 'block', mb: 1.5 }}>
                      TO ({tabValue === 0 ? 'NEXT CLASS / SESSION' : 'DESTINATION CAMPUS'})
                    </Typography>
                    <Grid container spacing={1.5}>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          select
                          size="small"
                          label="Institution *"
                          value={toInstitution}
                          onChange={(e) => {
                            setToInstitution(e.target.value);
                            setToClass('');
                            setToSection('');
                          }}
                          InputLabelProps={{ shrink: true }}
                          SelectProps={{ displayEmpty: true }}
                        >
                          <MenuItem value="">Select Institution</MenuItem>
                          {institutions.map((inst) => (
                            <MenuItem key={inst._id} value={inst._id}>
                              {inst.name}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          select
                          size="small"
                          label="Class *"
                          value={toClass}
                          onChange={(e) => {
                            setToClass(e.target.value);
                            setToSection('');
                          }}
                          disabled={!toInstitution}
                          InputLabelProps={{ shrink: true }}
                          SelectProps={{ displayEmpty: true }}
                        >
                          <MenuItem value="">Select Class</MenuItem>
                          {toInstitution &&
                            toClasses.map((cls) => (
                              <MenuItem key={cls._id} value={cls._id}>
                                {cls.name}
                              </MenuItem>
                            ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          select
                          size="small"
                          label="Section *"
                          value={toSection}
                          onChange={(e) => setToSection(e.target.value)}
                          disabled={!toClass}
                          InputLabelProps={{ shrink: true }}
                          SelectProps={{ displayEmpty: true }}
                        >
                          <MenuItem value="">Select Section</MenuItem>
                          {toClass &&
                            toSections.map((sec) => (
                              <MenuItem key={sec._id} value={sec._id}>
                                {sec.name}
                              </MenuItem>
                            ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={6}>
                        <TextField
                          fullWidth
                          size="small"
                          label="Academic Year"
                          value={toAcademicYear}
                          onChange={(e) => setToAcademicYear(e.target.value)}
                          placeholder="e.g. 2026-2027"
                          InputLabelProps={{ shrink: true }}
                        />
                      </Grid>
                    </Grid>
                  </Paper>
                </Grid>
              )}
            </Grid>

            <Divider sx={{ my: 2.5 }} />

            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={8}>
                <TextField
                  fullWidth
                  size="small"
                  label="Remarks / Exam Reference Note (Optional)"
                  placeholder="e.g. Promoted after Annual Examination 2026"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
              <Grid item xs={12} md={4} sx={{ display: 'flex', gap: 1.5, justifyContent: { xs: 'stretch', md: 'flex-end' } }}>
                <Button
                  variant="outlined"
                  onClick={() => resetForm()}
                  disabled={submitting}
                  sx={{ fontWeight: 700, textTransform: 'none', borderColor: '#cbd5e1', color: '#334155' }}
                >
                  Reset
                </Button>
                <Button
                  variant="contained"
                  onClick={handleSubmit}
                  disabled={submitting || selectedStudents.length === 0}
                  startIcon={submitting ? <CircularProgress size={18} color="inherit" /> : <CheckCircle />}
                  sx={{
                    background: 'linear-gradient(135deg, #e11d48 0%, #9333ea 100%)',
                    fontWeight: 800,
                    textTransform: 'none',
                    px: 3,
                  }}
                >
                  {submitting
                    ? 'Processing...'
                    : tabValue === 0
                    ? `Promote (${selectedStudents.length})`
                    : tabValue === 1
                    ? `Transfer (${selectedStudents.length})`
                    : `Mark Pass Out (${selectedStudents.length})`}
                </Button>
              </Grid>
            </Grid>
          </Paper>
        </Box>
      )}

      {/* History Tab */}
      {tabValue === 3 && (
        <Box>
          <Paper elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
              <Typography variant="subtitle1" fontWeight={800}>
                History Filters
              </Typography>
              {(filterHistoryInstitution || filterOperationType) && (
                <Button
                  size="small"
                  onClick={() => {
                    setFilterHistoryInstitution('');
                    setFilterOperationType('');
                  }}
                  sx={{ textTransform: 'none', color: '#e11d48', fontWeight: 700 }}
                >
                  Clear Filters
                </Button>
              )}
            </Box>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} sm={5}>
                <TextField
                  fullWidth
                  select
                  size="small"
                  label="Institution"
                  value={filterHistoryInstitution}
                  onChange={(e) => setFilterHistoryInstitution(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  SelectProps={{ displayEmpty: true }}
                >
                  <MenuItem value="">All Campuses</MenuItem>
                  {institutions.map((inst) => (
                    <MenuItem key={inst._id} value={inst._id}>
                      {inst.name}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  fullWidth
                  select
                  size="small"
                  label="Operation Type"
                  value={filterOperationType}
                  onChange={(e) => setFilterOperationType(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                  SelectProps={{ displayEmpty: true }}
                >
                  <MenuItem value="">All Operations</MenuItem>
                  <MenuItem value="promote">Promote</MenuItem>
                  <MenuItem value="transfer">Transfer</MenuItem>
                  <MenuItem value="passout">Pass Out</MenuItem>
                </TextField>
              </Grid>
              <Grid item xs={12} sm={3}>
                <Button
                  fullWidth
                  variant="outlined"
                  startIcon={<Refresh />}
                  onClick={fetchHistory}
                  sx={{ height: 40, fontWeight: 700, textTransform: 'none', borderColor: '#cbd5e1', color: '#334155' }}
                >
                  Refresh History
                </Button>
              </Grid>
            </Grid>
          </Paper>

          <TableContainer
            component={Paper}
            elevation={0}
            sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0', overflowX: 'auto' }}
          >
            <Table size="small" sx={{ minWidth: 720 }}>
              <TableHead>
                <TableRow sx={{ bgcolor: '#f8fafc' }}>
                  <TableCell sx={{ fontWeight: 800 }}>Date</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Operation</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Student</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>From</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>To</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Performed By</TableCell>
                  <TableCell sx={{ fontWeight: 800 }}>Remarks</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {paginatedHistory.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                      No promotion or transfer history found
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedHistory.map((record) => (
                    <TableRow key={record._id} hover>
                      <TableCell>{new Date(record.operationDate).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <Chip
                          label={getOperationTypeLabel(record.operationType)}
                          color={
                            record.operationType === 'promote'
                              ? 'success'
                              : record.operationType === 'transfer'
                              ? 'warning'
                              : 'info'
                          }
                          size="small"
                          sx={{ fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>
                        {record.student?.personalDetails?.name ||
                          record.student?.enrollmentNumber ||
                          record.student?.rollNumber ||
                          '-'}
                      </TableCell>
                      <TableCell>
                        {record.from?.institution?.name || '-'} / {record.from?.class?.name || '-'} /{' '}
                        {record.from?.section?.name || '-'}
                      </TableCell>
                      <TableCell>
                        {record.operationType === 'passout'
                          ? 'Graduated / Pass Out'
                          : `${record.to?.institution?.name || '-'} / ${record.to?.class?.name || '-'} / ${
                              record.to?.section?.name || '-'
                            }`}
                      </TableCell>
                      <TableCell>{record.performedBy?.name || '-'}</TableCell>
                      <TableCell>{record.remarks || '-'}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            {history.length > 0 && (
              <TablePagination
                component="div"
                count={history.length}
                page={historyPagination.page}
                onPageChange={historyPagination.handleChangePage}
                rowsPerPage={historyPagination.rowsPerPage}
                onRowsPerPageChange={historyPagination.handleChangeRowsPerPage}
                rowsPerPageOptions={historyPagination.rowsPerPageOptions}
                labelRowsPerPage="Rows per page:"
              />
            )}
          </TableContainer>
        </Box>
      )}
    </Box>
  );
};

export default StudentPromotion;
