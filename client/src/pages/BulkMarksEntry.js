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
  Alert,
  CircularProgress,
  Checkbox,
} from '@mui/material';
import {
  EditNote,
  Save,
  FileDownload,
  Domain,
  Refresh,
} from '@mui/icons-material';
import axios from 'axios';
import * as XLSX from 'xlsx-js-style';
import { getApiUrl } from '../config/api';
import usePermissions from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const resolveLocalGrade = (pct, rules) => {
  if (pct === null || pct === undefined || isNaN(pct)) return '-';
  const sorted = [...(rules || [])].sort((a, b) => Number(b.minPercentage) - Number(a.minPercentage));
  for (const r of sorted) {
    if (pct >= Number(r.minPercentage)) return r.grade;
  }
  return '-';
};

const BulkMarksEntry = () => {
  const { hasGranularPermission } = usePermissions();
  const canEnterMarks = hasGranularPermission(PERMISSIONS.EXAMINATIONS.ENTER_MARKS, [PERMISSIONS.ACADEMIC.MANAGE]);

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
  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [gradingRules, setGradingRules] = useState([]);

  const [selectedExam, setSelectedExam] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('all');
  const [selectedSubject, setSelectedSubject] = useState('');

  const [totalMarks, setTotalMarks] = useState(100);
  const [passingMarks, setPassingMarks] = useState(33);
  const [rows, setRows] = useState([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`
  }), []);

  const fetchMetadata = useCallback(async (instOverride) => {
    try {
      const params = new URLSearchParams();
      const target = instOverride !== undefined ? instOverride : selectedInstitution;
      if (target) params.append('institution', target);

      const res = await axios.get(`${getApiUrl('examinations/metadata')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const data = res.data?.data || {};
      setInstitutions(data.institutions || []);
      const exList = data.exams || [];
      const clsList = data.classes || [];
      const subList = data.subjects || [];
      setExams(exList);
      setClasses(clsList);
      setSections(data.sections || []);
      setSubjects(subList);
      setGradingRules(data.gradingScale?.rules || []);

      if (data.selectedInstitutionId && data.selectedInstitutionId !== selectedInstitution) {
        setSelectedInstitution(data.selectedInstitutionId);
      }
      setSelectedExam(prev => (exList.some(e => e._id === prev) ? prev : (exList[0]?._id || '')));
      setSelectedClass(prev => (clsList.some(c => c._id === prev) ? prev : (clsList[0]?._id || '')));
      setSelectedSubject(prev => (subList.some(s => s._id === prev) ? prev : (subList[0]?._id || '')));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load exam metadata');
    }
  }, [selectedInstitution, authHeaders]);

  useEffect(() => {
    fetchMetadata();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const classSections = useMemo(
    () => sections.filter(s => (s.class?._id || s.class) === selectedClass),
    [sections, selectedClass]
  );

  useEffect(() => {
    if (classSections.length === 0) {
      setSelectedSection('all');
    } else if (selectedSection !== 'all' && selectedSection !== 'unassigned' && !classSections.some(s => s._id === selectedSection)) {
      setSelectedSection('all');
    }
  }, [classSections, selectedSection]);

  const fetchMarksSheet = useCallback(async () => {
    if (!selectedExam || !selectedClass || !selectedSubject) {
      setRows([]);
      return;
    }
    if (isMultiCampus && !selectedInstitution) return;

    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        examId: selectedExam,
        classId: selectedClass,
        subjectId: selectedSubject,
      });
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (selectedSection) params.append('sectionId', selectedSection);

      const res = await axios.get(`${getApiUrl('examinations/marks-sheet')}?${params.toString()}`, {
        headers: authHeaders()
      });
      const data = res.data?.data;
      if (data) {
        setTotalMarks(data.totalMarks ?? 100);
        setPassingMarks(data.passingMarks ?? 33);
        if (data.gradingRules) setGradingRules(data.gradingRules);
        setRows(data.rows || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load marks sheet');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [selectedExam, selectedClass, selectedSection, selectedSubject, selectedInstitution, isMultiCampus, authHeaders]);

  useEffect(() => {
    fetchMarksSheet();
  }, [fetchMarksSheet]);

  const handleMarkChange = (studentId, val) => {
    setRows(prev => prev.map(r => (r.studentId === studentId ? { ...r, obtainedMarks: val } : r)));
  };

  const handleAbsentToggle = (studentId, checked) => {
    setRows(prev => prev.map(r => (
      r.studentId === studentId
        ? { ...r, isAbsent: checked, obtainedMarks: checked ? 0 : r.obtainedMarks }
        : r
    )));
  };

  const handleRemarksChange = (studentId, val) => {
    setRows(prev => prev.map(r => (r.studentId === studentId ? { ...r, remarks: val } : r)));
  };

  const handleSaveMarks = async () => {
    try {
      setSaving(true);
      setError('');
      setSuccess('');
      const res = await axios.post(
        getApiUrl('examinations/marks-sheet'),
        {
          institution: selectedInstitution,
          examId: selectedExam,
          classId: selectedClass,
          sectionId: selectedSection,
          subjectId: selectedSubject,
          totalMarks: Number(totalMarks),
          passingMarks: Number(passingMarks),
          records: rows.map(r => ({
            studentId: r.studentId,
            obtainedMarks: r.obtainedMarks,
            isAbsent: r.isAbsent,
            remarks: r.remarks
          }))
        },
        { headers: authHeaders() }
      );
      const data = res.data?.data;
      if (data) setRows(data.rows || []);
      setSuccess('Marks saved successfully.');
      setTimeout(() => setSuccess(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save marks');
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    if (!rows.length) return;
    const examName = exams.find(e => e._id === selectedExam)?.name || 'Exam';
    const className = classes.find(c => c._id === selectedClass)?.name || 'Class';
    const subName = subjects.find(s => s._id === selectedSubject)?.name || 'Subject';

    const aoa = [
      [`${examName} — ${className} — ${subName} (Max: ${totalMarks}, Pass: ${passingMarks})`],
      ['Sr #', 'Roll #', 'Std ID', 'Student Name', 'Father Name', 'Section', 'Absent', 'Obtained Marks', '%', 'Grade', 'Remarks']
    ];

    rows.forEach((r, idx) => {
      const obt = r.isAbsent ? 0 : Number(r.obtainedMarks);
      const hasVal = !r.isAbsent && r.obtainedMarks !== '' && r.obtainedMarks !== null && !isNaN(obt);
      const pct = hasVal && totalMarks > 0 ? Math.round((obt / totalMarks) * 1000) / 10 : null;
      const grade = r.isAbsent ? 'AB' : resolveLocalGrade(pct, gradingRules);
      aoa.push([
        idx + 1,
        r.rollNumber || '-',
        r.enrollmentNumber || '-',
        r.studentName,
        r.fatherName || '-',
        r.sectionName || '-',
        r.isAbsent ? 'Yes' : 'No',
        r.isAbsent ? 0 : (r.obtainedMarks !== '' ? Number(r.obtainedMarks) : ''),
        pct !== null ? `${pct}%` : '-',
        grade,
        r.remarks || ''
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 10 } }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Marks Sheet');
    XLSX.writeFile(wb, `Marks_${className}_${subName}.xlsx`);
  };

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
      <Paper
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          background: 'linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)',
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
            <EditNote sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>Bulk Marks Entry</Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Enter subject marks for an entire class/section in one sheet with live grade calculation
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
              '& .MuiOutlinedInput-notchedOutline': { border: 'none' }
            }}
          >
            <Select
              value={selectedInstitution}
              displayEmpty
              startAdornment={<Domain sx={{ mr: 1, color: '#2563eb', fontSize: 20 }} />}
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
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess('')}>{success}</Alert>}

      {/* Selection Bar */}
      <Paper elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={6} md={3}>
            <FormControl fullWidth size="small">
              <InputLabel>Exam Term</InputLabel>
              <Select label="Exam Term" value={selectedExam} onChange={(e) => setSelectedExam(e.target.value)}>
                {exams.map(ex => <MenuItem key={ex._id} value={ex._id}>{ex.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Class</InputLabel>
              <Select label="Class" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
                {classes.map(c => <MenuItem key={c._id} value={c._id}>{c.name}</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Section</InputLabel>
              <Select label="Section" value={selectedSection} onChange={(e) => setSelectedSection(e.target.value)}>
                <MenuItem value="all">All Sections</MenuItem>
                {classSections.map(s => <MenuItem key={s._id} value={s._id}>{s.name}</MenuItem>)}
                <MenuItem value="unassigned">Unassigned</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2.5}>
            <FormControl fullWidth size="small">
              <InputLabel>Subject</InputLabel>
              <Select label="Subject" value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}>
                {subjects.map(s => <MenuItem key={s._id} value={s._id}>{s.name} ({s.code})</MenuItem>)}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={3} md={1}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Total"
              disabled={!canEnterMarks}
              value={totalMarks}
              onChange={(e) => setTotalMarks(Number(e.target.value))}
              inputProps={{ min: 1 }}
            />
          </Grid>
          <Grid item xs={6} sm={3} md={1}>
            <TextField
              fullWidth
              size="small"
              type="number"
              label="Pass"
              disabled={!canEnterMarks}
              value={passingMarks}
              onChange={(e) => setPassingMarks(Number(e.target.value))}
              inputProps={{ min: 0 }}
            />
          </Grid>
        </Grid>

        <Box sx={{ mt: 2, pt: 2, borderTop: '1px dashed #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="body2" color="text.secondary" fontWeight={600}>
            Students: {rows.length} | Entered: {rows.filter(r => r.isAbsent || (r.obtainedMarks !== '' && r.obtainedMarks !== null)).length}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" variant="outlined" startIcon={<Refresh />} onClick={fetchMarksSheet} disabled={loading}>
              Reload
            </Button>
            <Button size="small" variant="outlined" color="success" startIcon={<FileDownload />} onClick={handleExportExcel} disabled={!rows.length}>
              Export
            </Button>
            {canEnterMarks && rows.length > 0 && (
              <Button
                size="small"
                variant="contained"
                startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <Save />}
                disabled={saving}
                onClick={handleSaveMarks}
                sx={{ bgcolor: '#2563eb', fontWeight: 700 }}
              >
                Save All Marks
              </Button>
            )}
          </Box>
        </Box>
      </Paper>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : rows.length === 0 ? (
        <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Typography color="text.secondary">
            Select an Exam Term, Class, and Subject to enter or view marks.
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: '#f8fafc' }}>
                <TableCell sx={{ fontWeight: 800, width: 55 }}>Sr #</TableCell>
                <TableCell sx={{ fontWeight: 800, width: 85 }}>Roll #</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Student Name</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Father Name</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Section</TableCell>
                <TableCell align="center" sx={{ fontWeight: 800 }}>Absent</TableCell>
                <TableCell sx={{ fontWeight: 800, width: 140 }}>Obtained (/ {totalMarks})</TableCell>
                <TableCell align="center" sx={{ fontWeight: 800 }}>%</TableCell>
                <TableCell align="center" sx={{ fontWeight: 800 }}>Grade</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Remarks</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r, idx) => {
                const obt = Number(r.obtainedMarks);
                const hasVal = !r.isAbsent && r.obtainedMarks !== '' && r.obtainedMarks !== null && !isNaN(obt);
                const pct = hasVal && totalMarks > 0 ? Math.round((obt / totalMarks) * 1000) / 10 : null;
                const grade = r.isAbsent ? 'AB' : resolveLocalGrade(pct, gradingRules);
                const isFail = r.isAbsent || (hasVal && obt < passingMarks);

                return (
                  <TableRow key={r.studentId} hover>
                    <TableCell>{idx + 1}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{r.rollNumber || '-'}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{r.studentName}</TableCell>
                    <TableCell>{r.fatherName || '-'}</TableCell>
                    <TableCell>{r.sectionName}</TableCell>
                    <TableCell align="center">
                      <Checkbox
                        size="small"
                        checked={Boolean(r.isAbsent)}
                        disabled={!canEnterMarks}
                        onChange={(e) => handleAbsentToggle(r.studentId, e.target.checked)}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        size="small"
                        type="number"
                        disabled={!canEnterMarks || r.isAbsent}
                        value={r.isAbsent ? 0 : r.obtainedMarks}
                        onChange={(e) => handleMarkChange(r.studentId, e.target.value)}
                        inputProps={{ min: 0, max: totalMarks, step: 0.5, style: { padding: '5px 8px' } }}
                        error={hasVal && obt > totalMarks}
                      />
                    </TableCell>
                    <TableCell align="center" sx={{ fontWeight: 700 }}>
                      {pct !== null ? `${pct}%` : '-'}
                    </TableCell>
                    <TableCell align="center">
                      <Chip
                        size="small"
                        label={grade}
                        color={grade === '-' ? 'default' : (isFail ? 'error' : 'success')}
                        sx={{ fontWeight: 800, minWidth: 42 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        fullWidth
                        size="small"
                        placeholder="Optional..."
                        disabled={!canEnterMarks}
                        value={r.remarks || ''}
                        onChange={(e) => handleRemarksChange(r.studentId, e.target.value)}
                        inputProps={{ style: { fontSize: '0.8rem', padding: '5px 8px' } }}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default BulkMarksEntry;
