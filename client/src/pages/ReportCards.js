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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Alert,
  CircularProgress,
  Card,
  CardContent,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import {
  WorkspacePremium,
  Print,
  FileDownload,
  Domain,
  TableChart,
  Badge,
} from '@mui/icons-material';
import axios from 'axios';
import * as XLSX from 'xlsx-js-style';
import { getApiUrl, getLogoUrl } from '../config/api';

const ordinal = (n) => {
  if (!n) return '-';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const ReportCards = () => {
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

  const [selectedExam, setSelectedExam] = useState('');
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('all');

  const [viewMode, setViewMode] = useState('gazette'); // 'gazette' | 'dmc'
  const [selectedStudentId, setSelectedStudentId] = useState('all'); // 'all' or specific studentId in dmc mode
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
      setExams(exList);
      setClasses(clsList);
      setSections(data.sections || []);

      if (data.selectedInstitutionId && data.selectedInstitutionId !== selectedInstitution) {
        setSelectedInstitution(data.selectedInstitutionId);
      }
      setSelectedExam(prev => (exList.some(e => e._id === prev) ? prev : (exList[0]?._id || '')));
      setSelectedClass(prev => (clsList.some(c => c._id === prev) ? prev : (clsList[0]?._id || '')));
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load examination metadata');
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

  const fetchReportCards = useCallback(async () => {
    if (!selectedExam || !selectedClass) {
      setReportData(null);
      return;
    }
    if (isMultiCampus && !selectedInstitution) return;

    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        examId: selectedExam,
        classId: selectedClass
      });
      if (selectedInstitution) params.append('institution', selectedInstitution);
      if (selectedSection) params.append('sectionId', selectedSection);

      const res = await axios.get(`${getApiUrl('examinations/report-cards')}?${params.toString()}`, {
        headers: authHeaders()
      });
      setReportData(res.data?.data || null);
      setSelectedStudentId('all');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate report cards');
      setReportData(null);
    } finally {
      setLoading(false);
    }
  }, [selectedExam, selectedClass, selectedSection, selectedInstitution, isMultiCampus, authHeaders]);

  useEffect(() => {
    fetchReportCards();
  }, [fetchReportCards]);

  const handleExportGazette = () => {
    if (!reportData || !reportData.students?.length) return;
    const { exam, subjects, students } = reportData;
    const clsName = reportData.class?.name || 'Class';

    const header = [
      'Rank',
      'Roll #',
      'Student Name',
      'Father Name',
      ...subjects.map(s => `${s.name} (/${s.totalMarks})`),
      'Obtained',
      'Total',
      '%',
      'Grade',
      'Result',
      'Attendance %'
    ];

    const aoa = [
      [`${reportData.institution?.name || 'School'} — ${exam.name} Gazette (${clsName})`],
      header
    ];

    students.forEach(st => {
      aoa.push([
        st.rank ? ordinal(st.rank) : '-',
        st.rollNumber || '-',
        st.studentName,
        st.fatherName || '-',
        ...st.subjectResults.map(sr => (!sr.entered ? '-' : sr.isAbsent ? 'AB' : sr.obtainedMarks)),
        st.grandObtained,
        st.grandTotal,
        st.overallPercentage !== null ? `${st.overallPercentage}%` : '-',
        st.overallGrade,
        st.resultStatus,
        st.attendance ? `${st.attendance.percentage}%` : '-'
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: header.length - 1 } }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Class Gazette');
    XLSX.writeFile(wb, `Gazette_${exam.name}_${clsName}.xlsx`);
  };

  const dmcStudents = useMemo(() => {
    if (!reportData?.students) return [];
    if (selectedStudentId === 'all') return reportData.students;
    return reportData.students.filter(s => s.studentId === selectedStudentId);
  }, [reportData, selectedStudentId]);

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
      <Paper
        className="no-print"
        elevation={0}
        sx={{
          p: 2.5,
          mb: 3,
          borderRadius: 3,
          background: 'linear-gradient(135deg, #4f46e5 0%, #0ea5e9 100%)',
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
            <WorkspacePremium sx={{ fontSize: 32 }} />
          </Box>
          <Box>
            <Typography variant="h5" fontWeight={800}>Report Cards & Class Gazette</Typography>
            <Typography variant="body2" sx={{ opacity: 0.9 }}>
              Consolidated multi-subject results, automatic positions/ranks, attendance integration, and printable DMCs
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
            disabled={!reportData?.students?.length}
            sx={{ bgcolor: '#fff', color: '#4f46e5', fontWeight: 800, '&:hover': { bgcolor: '#f1f5f9' } }}
          >
            {viewMode === 'dmc' ? 'Print DMC(s)' : 'Print Gazette'}
          </Button>
          {viewMode === 'gazette' && (
            <Button
              variant="contained"
              color="success"
              startIcon={<FileDownload />}
              onClick={handleExportGazette}
              disabled={!reportData?.students?.length}
            >
              Export Excel
            </Button>
          )}
        </Box>
      </Paper>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')} className="no-print">{error}</Alert>}

      {/* Filter Bar */}
      <Paper className="no-print" elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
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
            <ToggleButtonGroup
              fullWidth
              size="small"
              exclusive
              value={viewMode}
              onChange={(_, v) => v && setViewMode(v)}
            >
              <ToggleButton value="gazette" sx={{ fontWeight: 700, textTransform: 'none' }}>
                <TableChart sx={{ fontSize: 17, mr: 0.5 }} /> Gazette
              </ToggleButton>
              <ToggleButton value="dmc" sx={{ fontWeight: 700, textTransform: 'none' }}>
                <Badge sx={{ fontSize: 17, mr: 0.5 }} /> Report Cards
              </ToggleButton>
            </ToggleButtonGroup>
          </Grid>
          {viewMode === 'dmc' && reportData?.students?.length > 0 && (
            <Grid item xs={12} md={2}>
              <FormControl fullWidth size="small">
                <InputLabel>Student</InputLabel>
                <Select
                  label="Student"
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                >
                  <MenuItem value="all">All ({reportData.students.length})</MenuItem>
                  {reportData.students.map(s => (
                    <MenuItem key={s.studentId} value={s.studentId}>
                      {s.rollNumber ? `${s.rollNumber} - ` : ''}{s.studentName}
                    </MenuItem>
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
      ) : !reportData || reportData.students.length === 0 ? (
        <Paper elevation={0} sx={{ p: 5, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
          <Typography color="text.secondary">
            No students or exam marks found for the selected exam and class.
          </Typography>
        </Paper>
      ) : (
        <>
          {/* KPI Summary */}
          <Grid container spacing={2} sx={{ mb: 3 }} className="no-print">
            <Grid item xs={6} md={3}>
              <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <CardContent>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>EVALUATED</Typography>
                  <Typography variant="h4" fontWeight={800} color="#4f46e5">
                    {reportData.summary.evaluatedStudents} / {reportData.summary.totalStudents}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={3}>
              <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <CardContent>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>PASS RATE</Typography>
                  <Typography variant="h4" fontWeight={800} color="#16a34a">
                    {reportData.summary.passPercentage}%
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={3}>
              <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <CardContent>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>CLASS AVERAGE</Typography>
                  <Typography variant="h4" fontWeight={800} color="#0284c7">
                    {reportData.summary.averagePercentage}%
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={6} md={3}>
              <Card elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                <CardContent>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>PASS / FAIL</Typography>
                  <Typography variant="h4" fontWeight={800} color="#0f172a">
                    {reportData.summary.passedCount} / {reportData.summary.failedCount}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {viewMode === 'gazette' ? (
            <Box className="printable-report">
              <style>{`
                @media print {
                  body * { visibility: hidden; }
                  .printable-report, .printable-report * { visibility: visible; }
                  .printable-report { position: absolute; left: 0; top: 0; width: 100%; }
                  @page { size: landscape; margin: 8mm; }
                  .printable-report table { width: 100% !important; border-collapse: collapse !important; }
                  .printable-report th, .printable-report td {
                    border: 1px solid #cbd5e1 !important;
                    padding: 4px 5px !important;
                    font-size: 8pt !important;
                  }
                  .printable-report thead { display: table-header-group !important; }
                  .printable-report tr { page-break-inside: avoid !important; }
                }
              `}</style>

              <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1, borderBottom: '2px solid #4f46e5' }}>
                <Box>
                  <Typography variant="h6" fontWeight={800}>{reportData.institution?.name || 'Class Gazette'}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Class: {reportData.class?.name} {reportData.section ? `- ${reportData.section.name}` : ''}
                  </Typography>
                </Box>
                <Box sx={{ textAlign: 'right' }}>
                  <Typography variant="subtitle1" fontWeight={800} color="#4f46e5">{reportData.exam.name} — Result Gazette</Typography>
                  <Typography variant="caption" color="text.secondary">Academic Year: {reportData.exam.academicYear}</Typography>
                </Box>
              </Box>

              <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0', overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ bgcolor: '#f8fafc' }}>
                      <TableCell sx={{ fontWeight: 800 }}>Pos</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Roll #</TableCell>
                      <TableCell sx={{ fontWeight: 800 }}>Student Name</TableCell>
                      {reportData.subjects.map(sub => (
                        <TableCell key={sub._id} align="center" sx={{ fontWeight: 800 }}>
                          <div>{sub.name}</div>
                          <div style={{ fontSize: '0.68rem', color: '#64748b' }}>/{sub.totalMarks}</div>
                        </TableCell>
                      ))}
                      <TableCell align="right" sx={{ fontWeight: 800 }}>Obt / Total</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 800 }}>%</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 800 }}>Grade</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 800 }}>Result</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 800 }} className="no-print">DMC</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reportData.students.map(st => (
                      <TableRow key={st.studentId} hover>
                        <TableCell sx={{ fontWeight: 800, color: '#4f46e5' }}>{st.rank ? ordinal(st.rank) : '-'}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{st.rollNumber || '-'}</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{st.studentName}</TableCell>
                        {st.subjectResults.map(sr => (
                          <TableCell
                            key={sr.subjectId}
                            align="center"
                            sx={{
                              fontWeight: 600,
                              color: sr.entered && !sr.isPass ? '#dc2626' : '#0f172a'
                            }}
                          >
                            {!sr.entered ? '-' : sr.isAbsent ? 'AB' : sr.obtainedMarks}
                          </TableCell>
                        ))}
                        <TableCell align="right" sx={{ fontWeight: 800 }}>
                          {st.subjectsEntered > 0 ? `${st.grandObtained} / ${st.grandTotal}` : '-'}
                        </TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>
                          {st.overallPercentage !== null ? `${st.overallPercentage}%` : '-'}
                        </TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800 }}>{st.overallGrade}</TableCell>
                        <TableCell align="center">
                          <Chip
                            size="small"
                            label={st.resultStatus}
                            color={st.resultStatus === 'Pass' ? 'success' : st.resultStatus === 'Fail' ? 'error' : 'default'}
                            sx={{ fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell align="center" className="no-print">
                          <Button
                            size="small"
                            onClick={() => {
                              setSelectedStudentId(st.studentId);
                              setViewMode('dmc');
                            }}
                          >
                            View DMC
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          ) : (
            <Box className="printable-report">
              <style>{`
                @media print {
                  body * { visibility: hidden; }
                  .printable-report, .printable-report * { visibility: visible; }
                  .printable-report { position: absolute; left: 0; top: 0; width: 100%; }
                  @page { size: portrait; margin: 10mm; }
                  .dmc-card {
                    page-break-after: always !important;
                    break-after: page !important;
                    page-break-inside: avoid !important;
                    box-shadow: none !important;
                    border: 2px solid #1e293b !important;
                  }
                  .dmc-card:last-child {
                    page-break-after: auto !important;
                    break-after: auto !important;
                  }
                }
              `}</style>

              {dmcStudents.map(st => (
                <Paper
                  key={st.studentId}
                  className="dmc-card"
                  elevation={0}
                  sx={{
                    p: 3.5,
                    mb: 4,
                    borderRadius: 2,
                    border: '2px solid #1e293b',
                    bgcolor: '#fff'
                  }}
                >
                  {/* School Header */}
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 2, mb: 2.5, borderBottom: '2px solid #4f46e5' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      {reportData.institution?.logo && (
                        <Box
                          component="img"
                          src={getLogoUrl(reportData.institution.logo, reportData.institution._id)}
                          sx={{ width: 64, height: 64, borderRadius: '50%', border: '1px solid #cbd5e1', objectFit: 'cover' }}
                        />
                      )}
                      <Box>
                        <Typography variant="h5" fontWeight={900}>{reportData.institution?.name || 'School Name'}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {reportData.institution?.address?.city || ''} {reportData.institution?.address?.state || ''}
                        </Typography>
                      </Box>
                    </Box>
                    <Box sx={{ textAlign: 'right' }}>
                      <Typography variant="h6" fontWeight={800} color="#4f46e5">RESULT REPORT CARD</Typography>
                      <Typography variant="body2" fontWeight={700}>{reportData.exam.name}</Typography>
                      <Typography variant="caption" color="text.secondary">Session: {reportData.exam.academicYear}</Typography>
                    </Box>
                  </Box>

                  {/* Student Info */}
                  <Grid container spacing={1.5} sx={{ mb: 2.5, p: 1.5, bgcolor: '#f8fafc', borderRadius: 1.5, border: '1px solid #e2e8f0' }}>
                    <Grid item xs={6} sm={4}><Typography variant="body2"><strong>Student Name:</strong> {st.studentName}</Typography></Grid>
                    <Grid item xs={6} sm={4}><Typography variant="body2"><strong>Father Name:</strong> {st.fatherName || '-'}</Typography></Grid>
                    <Grid item xs={6} sm={4}><Typography variant="body2"><strong>Roll #:</strong> {st.rollNumber || '-'}</Typography></Grid>
                    <Grid item xs={6} sm={4}><Typography variant="body2"><strong>Class:</strong> {reportData.class?.name} - {st.sectionName}</Typography></Grid>
                    <Grid item xs={6} sm={4}><Typography variant="body2"><strong>Position in Class:</strong> {st.rank ? ordinal(st.rank) : '-'}</Typography></Grid>
                    <Grid item xs={6} sm={4}>
                      <Typography variant="body2">
                        <strong>Attendance:</strong> {st.attendance ? `${st.attendance.present}/${st.attendance.totalDays} (${st.attendance.percentage}%)` : 'N/A'}
                      </Typography>
                    </Grid>
                  </Grid>

                  {/* Subject Marks Table */}
                  <Table size="small" sx={{ mb: 2.5, border: '1px solid #cbd5e1' }}>
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#f1f5f9' }}>
                        <TableCell sx={{ fontWeight: 800, border: '1px solid #cbd5e1' }}>Subject</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800, border: '1px solid #cbd5e1' }}>Max Marks</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800, border: '1px solid #cbd5e1' }}>Pass Marks</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800, border: '1px solid #cbd5e1' }}>Obtained</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800, border: '1px solid #cbd5e1' }}>%</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800, border: '1px solid #cbd5e1' }}>Grade</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 800, border: '1px solid #cbd5e1' }}>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {st.subjectResults.map(sr => (
                        <TableRow key={sr.subjectId}>
                          <TableCell sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }}>{sr.subjectName}</TableCell>
                          <TableCell align="center" sx={{ border: '1px solid #cbd5e1' }}>{sr.totalMarks}</TableCell>
                          <TableCell align="center" sx={{ border: '1px solid #cbd5e1' }}>{sr.passingMarks}</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }}>
                            {!sr.entered ? '-' : sr.isAbsent ? 'Absent' : sr.obtainedMarks}
                          </TableCell>
                          <TableCell align="center" sx={{ border: '1px solid #cbd5e1' }}>
                            {sr.percentage !== null ? `${sr.percentage}%` : '-'}
                          </TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700, border: '1px solid #cbd5e1' }}>{sr.grade}</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 700, color: sr.isPass ? '#16a34a' : '#dc2626', border: '1px solid #cbd5e1' }}>
                            {!sr.entered ? 'Pending' : (sr.isPass ? 'Pass' : 'Fail')}
                          </TableCell>
                        </TableRow>
                      ))}
                      <TableRow sx={{ bgcolor: '#f8fafc' }}>
                        <TableCell sx={{ fontWeight: 900, border: '1px solid #cbd5e1' }}>GRAND TOTAL</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 900, border: '1px solid #cbd5e1' }}>{st.grandTotal}</TableCell>
                        <TableCell sx={{ border: '1px solid #cbd5e1' }} />
                        <TableCell align="center" sx={{ fontWeight: 900, border: '1px solid #cbd5e1' }}>{st.grandObtained}</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 900, border: '1px solid #cbd5e1' }}>
                          {st.overallPercentage !== null ? `${st.overallPercentage}%` : '-'}
                        </TableCell>
                        <TableCell align="center" sx={{ fontWeight: 900, border: '1px solid #cbd5e1' }}>{st.overallGrade}</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 900, color: st.resultStatus === 'Pass' ? '#16a34a' : '#dc2626', border: '1px solid #cbd5e1' }}>
                          {st.resultStatus}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>

                  {/* Remarks & Signatures */}
                  <Box sx={{ mb: 4 }}>
                    <Typography variant="body2">
                      <strong>Teacher Remarks:</strong> {st.overallRemarks || 'Keep up the good effort.'}
                    </Typography>
                  </Box>
                  <Grid container spacing={4} sx={{ pt: 3 }}>
                    <Grid item xs={4} sx={{ textAlign: 'center' }}>
                      <Box sx={{ borderTop: '1px solid #64748b', pt: 0.5 }}>
                        <Typography variant="caption" fontWeight={700}>Class Teacher</Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={4} sx={{ textAlign: 'center' }}>
                      <Box sx={{ borderTop: '1px solid #64748b', pt: 0.5 }}>
                        <Typography variant="caption" fontWeight={700}>Parent / Guardian</Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={4} sx={{ textAlign: 'center' }}>
                      <Box sx={{ borderTop: '1px solid #64748b', pt: 0.5 }}>
                        <Typography variant="caption" fontWeight={700}>Principal Signature</Typography>
                      </Box>
                    </Grid>
                  </Grid>
                </Paper>
              ))}
            </Box>
          )}
        </>
      )}
    </Box>
  );
};

export default ReportCards;
