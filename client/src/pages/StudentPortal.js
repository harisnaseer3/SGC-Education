import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  Grid,
  MenuItem,
  Paper,
  Select,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import {
  AccessTime,
  AccountBalanceWallet,
  CalendarMonth,
  Dashboard as DashboardIcon,
  EmojiEvents,
  EventAvailable,
  Person,
  Print,
  ReceiptLong,
  Schedule,
  School,
} from '@mui/icons-material';
import axios from 'axios';
import { getApiUrl, getLogoUrl } from '../config/api';
import { usePermissions } from '../hooks/usePermissions';
import { PERMISSIONS } from '../utils/constants';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ordinal = (n) => {
  if (!n) return '-';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

const formatDate = (d) => {
  if (!d) return '-';
  const date = new Date(d);
  return isNaN(date.getTime()) ? '-' : date.toLocaleDateString();
};

const formatCurrency = (val) => `Rs. ${Number(val || 0).toLocaleString()}`;

const StudentPortal = () => {
  const { hasGranularPermission } = usePermissions();
  const canAttendance = hasGranularPermission(PERMISSIONS.PORTAL.ATTENDANCE);
  const canFees = hasGranularPermission(PERMISSIONS.PORTAL.FEES);
  const canResults = hasGranularPermission(PERMISSIONS.PORTAL.RESULTS);
  const canTimetable = hasGranularPermission(PERMISSIONS.PORTAL.TIMETABLE);
  const canProfile = hasGranularPermission(PERMISSIONS.PORTAL.PROFILE);

  const user = useMemo(() => JSON.parse(localStorage.getItem('user') || '{}'), []);

  const availableTabs = useMemo(() => {
    const list = [{ key: 'overview', label: 'Overview', icon: <DashboardIcon fontSize="small" /> }];
    if (canAttendance) list.push({ key: 'attendance', label: 'Attendance', icon: <EventAvailable fontSize="small" /> });
    if (canFees) list.push({ key: 'fees', label: 'Fees & Vouchers', icon: <AccountBalanceWallet fontSize="small" /> });
    if (canResults) list.push({ key: 'results', label: 'Results & DMC', icon: <EmojiEvents fontSize="small" /> });
    if (canTimetable) list.push({ key: 'timetable', label: 'Timetable', icon: <Schedule fontSize="small" /> });
    if (canProfile) list.push({ key: 'profile', label: 'Profile & Events', icon: <Person fontSize="small" /> });
    return list;
  }, [canAttendance, canFees, canResults, canTimetable, canProfile]);

  const [tabIndex, setTabIndex] = useState(0);
  const activeTabKey = availableTabs[tabIndex]?.key || 'overview';

  const [loading, setLoading] = useState(true);
  const [tabLoading, setTabLoading] = useState(false);
  const [error, setError] = useState('');

  // Linked students & active child selection
  const [students, setStudents] = useState([]);
  const [activeStudentId, setActiveStudentId] = useState('');
  const [activeStudent, setActiveStudent] = useState(null);

  // Module payloads
  const [overview, setOverview] = useState(null);

  const now = useMemo(() => new Date(), []);
  const [attMonth, setAttMonth] = useState(String(now.getMonth() + 1));
  const [attYear, setAttYear] = useState(String(now.getFullYear()));
  const [attendanceData, setAttendanceData] = useState({ summary: null, records: [] });

  const [feesData, setFeesData] = useState({
    summary: null,
    vouchers: [],
    receipts: [],
    assignedFeeHeads: [],
  });
  const [feeSubTab, setFeeSubTab] = useState(0);
  const [previewVoucher, setPreviewVoucher] = useState(null);
  const [previewReceipt, setPreviewReceipt] = useState(null);

  const [selectedExamId, setSelectedExamId] = useState('');
  const [resultsData, setResultsData] = useState({
    exams: [],
    selectedExam: null,
    gradingRules: [],
    reportCard: null,
    dateSheet: [],
  });

  const [timetableData, setTimetableData] = useState({ days: [], entries: [] });
  const [profileData, setProfileData] = useState({ profile: null, events: [] });

  const authHeaders = useCallback(
    () => ({
      Authorization: `Bearer ${localStorage.getItem('token')}`,
    }),
    []
  );

  const loadOverview = useCallback(
    async (studentIdOverride = '') => {
      try {
        setLoading(true);
        setError('');
        const params = new URLSearchParams();
        if (studentIdOverride) params.append('studentId', studentIdOverride);
        const res = await axios.get(`${getApiUrl('portal/overview')}?${params.toString()}`, {
          headers: authHeaders(),
        });
        const data = res.data?.data || {};
        setStudents(data.students || []);
        setActiveStudent(data.activeStudent || null);
        setOverview(data.overview || null);
        if (data.activeStudent?._id) {
          setActiveStudentId(data.activeStudent._id);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load portal data');
      } finally {
        setLoading(false);
      }
    },
    [authHeaders]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const loadAttendance = useCallback(async () => {
    if (!canAttendance || !activeStudentId) return;
    try {
      setTabLoading(true);
      const params = new URLSearchParams({
        studentId: activeStudentId,
        month: attMonth,
        year: attYear,
      });
      const res = await axios.get(`${getApiUrl('portal/attendance')}?${params.toString()}`, {
        headers: authHeaders(),
      });
      setAttendanceData(res.data?.data || { summary: null, records: [] });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load attendance');
    } finally {
      setTabLoading(false);
    }
  }, [activeStudentId, attMonth, attYear, authHeaders, canAttendance]);

  const loadFees = useCallback(async () => {
    if (!canFees || !activeStudentId) return;
    try {
      setTabLoading(true);
      const res = await axios.get(
        `${getApiUrl('portal/fees')}?studentId=${activeStudentId}`,
        { headers: authHeaders() }
      );
      setFeesData(
        res.data?.data || { summary: null, vouchers: [], receipts: [], assignedFeeHeads: [] }
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load fee details');
    } finally {
      setTabLoading(false);
    }
  }, [activeStudentId, authHeaders, canFees]);

  const loadResults = useCallback(
    async (examOverride) => {
      if (!canResults || !activeStudentId) return;
      try {
        setTabLoading(true);
        const params = new URLSearchParams({ studentId: activeStudentId });
        const targetExam = examOverride !== undefined ? examOverride : selectedExamId;
        if (targetExam) params.append('examId', targetExam);
        const res = await axios.get(`${getApiUrl('portal/results')}?${params.toString()}`, {
          headers: authHeaders(),
        });
        const data = res.data?.data || {};
        setResultsData({
          exams: data.exams || [],
          selectedExam: data.selectedExam || null,
          gradingRules: data.gradingRules || [],
          reportCard: data.reportCard || null,
          dateSheet: data.dateSheet || [],
        });
        if (!targetExam && data.selectedExam?._id) {
          setSelectedExamId(data.selectedExam._id);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load exam results');
      } finally {
        setTabLoading(false);
      }
    },
    [activeStudentId, authHeaders, canResults, selectedExamId]
  );

  const loadTimetable = useCallback(async () => {
    if (!canTimetable || !activeStudentId) return;
    try {
      setTabLoading(true);
      const res = await axios.get(
        `${getApiUrl('portal/timetable')}?studentId=${activeStudentId}`,
        { headers: authHeaders() }
      );
      setTimetableData(res.data?.data || { days: [], entries: [] });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load timetable');
    } finally {
      setTabLoading(false);
    }
  }, [activeStudentId, authHeaders, canTimetable]);

  const loadProfile = useCallback(async () => {
    if (!canProfile || !activeStudentId) return;
    try {
      setTabLoading(true);
      const res = await axios.get(
        `${getApiUrl('portal/profile')}?studentId=${activeStudentId}`,
        { headers: authHeaders() }
      );
      setProfileData(res.data?.data || { profile: null, events: [] });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load student profile');
    } finally {
      setTabLoading(false);
    }
  }, [activeStudentId, authHeaders, canProfile]);

  useEffect(() => {
    if (!activeStudentId) return;
    if (activeTabKey === 'attendance') loadAttendance();
    if (activeTabKey === 'fees') loadFees();
    if (activeTabKey === 'results') loadResults();
    if (activeTabKey === 'timetable') loadTimetable();
    if (activeTabKey === 'profile') loadProfile();
  }, [activeTabKey, activeStudentId, loadAttendance, loadFees, loadResults, loadTimetable, loadProfile]);

  const handleStudentSwitch = (newStudentId) => {
    setSelectedExamId('');
    setActiveStudentId(newStudentId);
    loadOverview(newStudentId);
  };

  const jumpToTab = (key) => {
    const idx = availableTabs.findIndex((t) => t.key === key);
    if (idx !== -1) setTabIndex(idx);
  };

  const todayName = DAY_NAMES[new Date().getDay()];

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1.5, sm: 3 } }}>
      {/* Portal Hero Banner */}
      <Paper
        className="no-print"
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
          gap: 2,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Avatar
            src={activeStudent?.photo ? getLogoUrl(activeStudent.photo) : undefined}
            sx={{
              width: 60,
              height: 60,
              bgcolor: 'rgba(255,255,255,0.2)',
              fontSize: '1.4rem',
              fontWeight: 800,
              border: '2px solid rgba(255,255,255,0.45)',
            }}
          >
            {(activeStudent?.name || user.name || 'S').charAt(0).toUpperCase()}
          </Avatar>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h5" fontWeight={800}>
                {activeStudent ? activeStudent.name : 'Student / Parent Self-Service Portal'}
              </Typography>
              <Chip
                size="small"
                label={
                  user.role === 'parent'
                    ? 'Parent Portal'
                    : user.role === 'student'
                    ? 'Student Portal'
                    : 'Portal Preview'
                }
                sx={{
                  bgcolor: 'rgba(255,255,255,0.22)',
                  color: '#fff',
                  fontWeight: 700,
                }}
              />
            </Box>
            {activeStudent ? (
              <Typography variant="body2" sx={{ opacity: 0.92, mt: 0.3 }}>
                {activeStudent.class?.name || 'Class -'}
                {activeStudent.section?.name ? ` (${activeStudent.section.name})` : ''}
                {` • Roll #${activeStudent.rollNumber || '-'}`}
                {` • Enrollment: ${activeStudent.enrollmentNumber || '-'}`}
                {activeStudent.institution?.name ? ` • ${activeStudent.institution.name}` : ''}
              </Typography>
            ) : (
              <Typography variant="body2" sx={{ opacity: 0.92, mt: 0.3 }}>
                View attendance, fee vouchers, exam results, class timetable, and profile
              </Typography>
            )}
          </Box>
        </Box>

        {students.length > 1 && (
          <FormControl
            size="small"
            sx={{
              minWidth: 250,
              bgcolor: 'rgba(255,255,255,0.96)',
              borderRadius: 2,
              '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
            }}
          >
            <Select
              value={activeStudentId}
              displayEmpty
              startAdornment={<School sx={{ mr: 1, color: '#0284c7', fontSize: 20 }} />}
              onChange={(e) => handleStudentSwitch(e.target.value)}
            >
              {students.map((st) => (
                <MenuItem key={st._id} value={st._id}>
                  {st.name} — {st.class?.name || 'N/A'} (Roll #{st.rollNumber || '-'})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
      </Paper>

      {error && (
        <Alert className="no-print" severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {!activeStudent ? (
        <Paper
          elevation={0}
          sx={{ p: 5, textAlign: 'center', borderRadius: 3, border: '1px solid #e2e8f0' }}
        >
          <School sx={{ fontSize: 56, color: '#94a3b8', mb: 1.5 }} />
          <Typography variant="h6" fontWeight={800} color="#1e293b">
            No Student Record Linked Yet
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 520, mx: 'auto', mt: 1 }}>
            Your account is active, but no student profile matches your email/phone or explicit link list yet. Please ask your campus administrator to link your child or student record in{' '}
            <strong>Users → Edit User → Link Student Record(s)</strong>.
          </Typography>
        </Paper>
      ) : (
        <>
          {/* Granular Navigation Tabs */}
          <Paper
            className="no-print"
            elevation={0}
            sx={{ mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}
          >
            <Tabs
              value={tabIndex}
              onChange={(_, idx) => setTabIndex(idx)}
              variant="scrollable"
              scrollButtons="auto"
              sx={{
                px: 1,
                '& .MuiTab-root': { fontWeight: 700, textTransform: 'none', minHeight: 52 },
                '& .Mui-selected': { color: '#0284c7' },
                '& .MuiTabs-indicator': { backgroundColor: '#0284c7', height: 3 },
              }}
            >
              {availableTabs.map((t) => (
                <Tab key={t.key} icon={t.icon} iconPosition="start" label={t.label} />
              ))}
            </Tabs>
          </Paper>

          {tabLoading && activeTabKey !== 'overview' ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTabKey === 'overview' && (
                <Box>
                  <Grid container spacing={2.5} sx={{ mb: 3 }}>
                    {canAttendance && (
                      <Grid item xs={12} sm={6} md={3}>
                        <Card
                          elevation={0}
                          onClick={() => jumpToTab('attendance')}
                          sx={{
                            borderRadius: 3,
                            border: '1px solid #e2e8f0',
                            cursor: 'pointer',
                            '&:hover': { borderColor: '#0284c7', transform: 'translateY(-2px)' },
                            transition: 'all 0.2s',
                          }}
                        >
                          <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Typography variant="caption" fontWeight={700} color="text.secondary">
                                OVERALL ATTENDANCE
                              </Typography>
                              <EventAvailable sx={{ color: '#0284c7' }} />
                            </Box>
                            <Typography variant="h4" fontWeight={800} color="#0284c7" sx={{ my: 0.5 }}>
                              {overview?.attendance?.percentage !== null && overview?.attendance?.percentage !== undefined
                                ? `${overview.attendance.percentage}%`
                                : '-'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {overview?.attendance?.present || 0} present / {overview?.attendance?.totalMarked || 0} days marked
                            </Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                    )}

                    {canFees && (
                      <Grid item xs={12} sm={6} md={3}>
                        <Card
                          elevation={0}
                          onClick={() => jumpToTab('fees')}
                          sx={{
                            borderRadius: 3,
                            border: '1px solid #e2e8f0',
                            cursor: 'pointer',
                            '&:hover': { borderColor: '#dc2626', transform: 'translateY(-2px)' },
                            transition: 'all 0.2s',
                          }}
                        >
                          <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Typography variant="caption" fontWeight={700} color="text.secondary">
                                PENDING FEE BALANCE
                              </Typography>
                              <AccountBalanceWallet
                                sx={{ color: (overview?.fees?.pendingBalance || 0) > 0 ? '#dc2626' : '#16a34a' }}
                              />
                            </Box>
                            <Typography
                              variant="h5"
                              fontWeight={800}
                              color={(overview?.fees?.pendingBalance || 0) > 0 ? '#dc2626' : '#16a34a'}
                              sx={{ my: 0.75 }}
                            >
                              {formatCurrency(overview?.fees?.pendingBalance || 0)}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {overview?.fees?.unpaidVouchersCount || 0} pending voucher(s) • Paid:{' '}
                              {formatCurrency(overview?.fees?.totalPaid || 0)}
                            </Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                    )}

                    {canResults && (
                      <Grid item xs={12} sm={6} md={3}>
                        <Card
                          elevation={0}
                          onClick={() => jumpToTab('results')}
                          sx={{
                            borderRadius: 3,
                            border: '1px solid #e2e8f0',
                            cursor: 'pointer',
                            '&:hover': { borderColor: '#7c3aed', transform: 'translateY(-2px)' },
                            transition: 'all 0.2s',
                          }}
                        >
                          <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Typography variant="caption" fontWeight={700} color="text.secondary">
                                LATEST EXAM SCORE
                              </Typography>
                              <EmojiEvents sx={{ color: '#7c3aed' }} />
                            </Box>
                            <Typography variant="h4" fontWeight={800} color="#7c3aed" sx={{ my: 0.5 }}>
                              {overview?.latestExam?.percentage !== null && overview?.latestExam?.percentage !== undefined
                                ? `${overview.latestExam.percentage}%`
                                : '-'}
                            </Typography>
                            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                              {overview?.latestExam?.name || 'No exam results yet'}
                            </Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                    )}

                    {canTimetable && (
                      <Grid item xs={12} sm={6} md={3}>
                        <Card
                          elevation={0}
                          onClick={() => jumpToTab('timetable')}
                          sx={{
                            borderRadius: 3,
                            border: '1px solid #e2e8f0',
                            cursor: 'pointer',
                            '&:hover': { borderColor: '#10b981', transform: 'translateY(-2px)' },
                            transition: 'all 0.2s',
                          }}
                        >
                          <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Typography variant="caption" fontWeight={700} color="text.secondary">
                                TODAY&apos;S CLASSES ({todayName.toUpperCase()})
                              </Typography>
                              <Schedule sx={{ color: '#10b981' }} />
                            </Box>
                            <Typography variant="h4" fontWeight={800} color="#10b981" sx={{ my: 0.5 }}>
                              {overview?.timetable?.todaySlots?.length || 0}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {overview?.timetable?.weeklySlotsCount || 0} weekly timetable slots
                            </Typography>
                          </CardContent>
                        </Card>
                      </Grid>
                    )}
                  </Grid>

                  <Grid container spacing={3}>
                    {canTimetable && (
                      <Grid item xs={12} md={7}>
                        <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid #e2e8f0', height: '100%' }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                            <Typography variant="subtitle1" fontWeight={800}>
                              Today&apos;s Class Schedule ({overview?.timetable?.todayName || todayName})
                            </Typography>
                            <Button size="small" onClick={() => jumpToTab('timetable')} sx={{ textTransform: 'none', fontWeight: 700 }}>
                              Full Week
                            </Button>
                          </Box>
                          {!overview?.timetable?.todaySlots?.length ? (
                            <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                              No classes scheduled for {todayName}.
                            </Typography>
                          ) : (
                            <Table size="small">
                              <TableHead>
                                <TableRow sx={{ bgcolor: '#f8fafc' }}>
                                  <TableCell sx={{ fontWeight: 800 }}>Period</TableCell>
                                  <TableCell sx={{ fontWeight: 800 }}>Time</TableCell>
                                  <TableCell sx={{ fontWeight: 800 }}>Subject</TableCell>
                                  <TableCell sx={{ fontWeight: 800 }}>Teacher</TableCell>
                                  <TableCell sx={{ fontWeight: 800 }}>Room</TableCell>
                                </TableRow>
                              </TableHead>
                              <TableBody>
                                {overview.timetable.todaySlots.map((slot) => (
                                  <TableRow key={slot._id} hover>
                                    <TableCell>#{slot.periodNumber}</TableCell>
                                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                      {slot.startTime} - {slot.endTime}
                                    </TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>
                                      {slot.slotType === 'class'
                                        ? slot.subject?.name || '-'
                                        : slot.slotType.toUpperCase()}
                                    </TableCell>
                                    <TableCell>{slot.teacher?.name || '-'}</TableCell>
                                    <TableCell>{slot.room || '-'}</TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          )}
                        </Paper>
                      </Grid>
                    )}

                    <Grid item xs={12} md={canTimetable ? 5 : 12}>
                      <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3, border: '1px solid #e2e8f0', height: '100%' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                          <Typography variant="subtitle1" fontWeight={800}>
                            Latest Fee &amp; Upcoming Events
                          </Typography>
                        </Box>

                        {canFees && overview?.fees?.latestVoucher && (
                          <Box
                            sx={{
                              p: 2,
                              mb: 2,
                              borderRadius: 2,
                              bgcolor: '#f8fafc',
                              border: '1px solid #e2e8f0',
                            }}
                          >
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                              <Typography variant="body2" fontWeight={800}>
                                Voucher #{overview.fees.latestVoucher.voucherNumber}
                              </Typography>
                              <Chip
                                size="small"
                                label={overview.fees.latestVoucher.status.toUpperCase()}
                                color={
                                  overview.fees.latestVoucher.status === 'paid'
                                    ? 'success'
                                    : overview.fees.latestVoucher.status === 'partial'
                                    ? 'warning'
                                    : 'error'
                                }
                                sx={{ fontWeight: 700 }}
                              />
                            </Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                              {MONTH_NAMES[(overview.fees.latestVoucher.month || 1) - 1]}{' '}
                              {overview.fees.latestVoucher.year} • Due:{' '}
                              {formatDate(overview.fees.latestVoucher.dueDate)}
                            </Typography>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Typography variant="body2" fontWeight={700}>
                                Remaining: {formatCurrency(overview.fees.latestVoucher.remainingAmount)}
                              </Typography>
                              <Button
                                size="small"
                                variant="outlined"
                                onClick={() => jumpToTab('fees')}
                                sx={{ textTransform: 'none', fontWeight: 700 }}
                              >
                                View Vouchers
                              </Button>
                            </Box>
                          </Box>
                        )}

                        {canProfile && (
                          <Box>
                            <Typography variant="caption" fontWeight={800} color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                              UPCOMING CAMPUS EVENTS
                            </Typography>
                            {!overview?.upcomingEvents?.length ? (
                              <Typography variant="body2" color="text.secondary">
                                No upcoming events posted.
                              </Typography>
                            ) : (
                              overview.upcomingEvents.map((ev) => (
                                <Box
                                  key={ev._id}
                                  sx={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    py: 1,
                                    borderBottom: '1px solid #f1f5f9',
                                  }}
                                >
                                  <Box>
                                    <Typography variant="body2" fontWeight={700}>
                                      {ev.title}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                      {formatDate(ev.startDate)}
                                      {ev.location ? ` • ${ev.location}` : ''}
                                    </Typography>
                                  </Box>
                                  <Chip size="small" label={ev.eventType} variant="outlined" />
                                </Box>
                              ))
                            )}
                          </Box>
                        )}
                      </Paper>
                    </Grid>
                  </Grid>
                </Box>
              )}

              {/* TAB 2: ATTENDANCE */}
              {activeTabKey === 'attendance' && (
                <Box>
                  <Paper elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                    <Grid container spacing={2} alignItems="center">
                      <Grid item xs={12} sm={4}>
                        <TextField
                          fullWidth
                          select
                          size="small"
                          label="Month"
                          value={attMonth}
                          onChange={(e) => setAttMonth(e.target.value)}
                        >
                          <MenuItem value="all">All Months</MenuItem>
                          {MONTH_NAMES.map((m, idx) => (
                            <MenuItem key={m} value={String(idx + 1)}>
                              {m}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <TextField
                          fullWidth
                          select
                          size="small"
                          label="Year"
                          value={attYear}
                          onChange={(e) => setAttYear(e.target.value)}
                        >
                          {Array.from({ length: 4 }, (_, i) => String(now.getFullYear() - i)).map((yr) => (
                            <MenuItem key={yr} value={yr}>
                              {yr}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={4}>
                        <Button
                          fullWidth
                          variant="contained"
                          onClick={loadAttendance}
                          sx={{ bgcolor: '#0284c7', fontWeight: 700, textTransform: 'none' }}
                        >
                          Load Attendance
                        </Button>
                      </Grid>
                    </Grid>
                  </Paper>

                  {attendanceData.summary && (
                    <Grid container spacing={2} sx={{ mb: 3 }}>
                      {[
                        { label: 'ATTENDANCE %', val: attendanceData.summary.percentage !== null ? `${attendanceData.summary.percentage}%` : '-', color: '#0284c7' },
                        { label: 'PRESENT', val: attendanceData.summary.present, color: '#16a34a' },
                        { label: 'ABSENT', val: attendanceData.summary.absent, color: '#dc2626' },
                        { label: 'LATE', val: attendanceData.summary.late, color: '#d97706' },
                        { label: 'LEAVE / HALF DAY', val: (attendanceData.summary.leave || 0) + (attendanceData.summary.halfDay || 0), color: '#7c3aed' },
                      ].map((kpi) => (
                        <Grid item xs={6} sm={4} md={2.4} key={kpi.label}>
                          <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                            <Typography variant="caption" fontWeight={700} color="text.secondary">
                              {kpi.label}
                            </Typography>
                            <Typography variant="h5" fontWeight={800} color={kpi.color}>
                              {kpi.val}
                            </Typography>
                          </Paper>
                        </Grid>
                      ))}
                    </Grid>
                  )}

                  <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                    <Table size="small">
                      <TableHead>
                        <TableRow sx={{ bgcolor: '#f8fafc' }}>
                          <TableCell sx={{ fontWeight: 800 }}>Date</TableCell>
                          <TableCell sx={{ fontWeight: 800 }}>Day</TableCell>
                          <TableCell align="center" sx={{ fontWeight: 800 }}>Status</TableCell>
                          <TableCell sx={{ fontWeight: 800 }}>Marked By</TableCell>
                          <TableCell sx={{ fontWeight: 800 }}>Remarks</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {attendanceData.records.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                              No attendance records found for this period.
                            </TableCell>
                          </TableRow>
                        ) : (
                          attendanceData.records.map((rec) => {
                            const dObj = new Date(rec.dateKey + 'T00:00:00');
                            const statusColor =
                              rec.status === 'present'
                                ? 'success'
                                : rec.status === 'absent'
                                ? 'error'
                                : rec.status === 'late'
                                ? 'warning'
                                : 'info';
                            return (
                              <TableRow key={rec._id} hover>
                                <TableCell sx={{ fontWeight: 700 }}>{rec.dateKey}</TableCell>
                                <TableCell>{isNaN(dObj.getTime()) ? '-' : DAY_NAMES[dObj.getDay()]}</TableCell>
                                <TableCell align="center">
                                  <Chip
                                    size="small"
                                    label={rec.status.replace('_', ' ').toUpperCase()}
                                    color={statusColor}
                                    sx={{ fontWeight: 700 }}
                                  />
                                </TableCell>
                                <TableCell>{rec.markedBy?.name || '-'}</TableCell>
                                <TableCell>{rec.remarks || '-'}</TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Box>
              )}

              {/* TAB 3: FEES & VOUCHERS */}
              {activeTabKey === 'fees' && (
                <Box>
                  <Grid container spacing={2} sx={{ mb: 3 }}>
                    <Grid item xs={12} sm={4}>
                      <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <Typography variant="caption" fontWeight={700} color="text.secondary">
                          TOTAL FEE BILLED
                        </Typography>
                        <Typography variant="h5" fontWeight={800} color="#0f172a">
                          {formatCurrency(feesData.summary?.totalBilled)}
                        </Typography>
                      </Paper>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <Typography variant="caption" fontWeight={700} color="text.secondary">
                          TOTAL PAID
                        </Typography>
                        <Typography variant="h5" fontWeight={800} color="#16a34a">
                          {formatCurrency(feesData.summary?.totalPaid)}
                        </Typography>
                      </Paper>
                    </Grid>
                    <Grid item xs={12} sm={4}>
                      <Paper elevation={0} sx={{ p: 2, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                        <Typography variant="caption" fontWeight={700} color="text.secondary">
                          CURRENT PENDING BALANCE
                        </Typography>
                        <Typography
                          variant="h5"
                          fontWeight={800}
                          color={(feesData.summary?.currentPendingBalance || 0) > 0 ? '#dc2626' : '#16a34a'}
                        >
                          {formatCurrency(feesData.summary?.currentPendingBalance)}
                        </Typography>
                      </Paper>
                    </Grid>
                  </Grid>

                  <Paper elevation={0} sx={{ mb: 2.5, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                    <Tabs
                      value={feeSubTab}
                      onChange={(_, v) => setFeeSubTab(v)}
                      sx={{ px: 1, '& .MuiTab-root': { fontWeight: 700, textTransform: 'none' } }}
                    >
                      <Tab label={`Fee Vouchers (${feesData.vouchers.length})`} />
                      <Tab label={`Payment Receipts (${feesData.receipts.length})`} />
                      <Tab label={`Assigned Fee Heads (${feesData.assignedFeeHeads.length})`} />
                    </Tabs>
                  </Paper>

                  {feeSubTab === 0 && (
                    <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow sx={{ bgcolor: '#f8fafc' }}>
                            <TableCell sx={{ fontWeight: 800 }}>Month / Year</TableCell>
                            <TableCell sx={{ fontWeight: 800 }}>Voucher #</TableCell>
                            <TableCell sx={{ fontWeight: 800 }}>Due Date</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Current Fee</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Arrears B/F</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Total Due</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Paid</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Remaining</TableCell>
                            <TableCell align="center" sx={{ fontWeight: 800 }}>Status</TableCell>
                            <TableCell align="center" sx={{ fontWeight: 800 }}>Voucher</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {feesData.vouchers.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={10} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                                No fee vouchers generated yet.
                              </TableCell>
                            </TableRow>
                          ) : (
                            feesData.vouchers.map((v) => (
                              <TableRow key={v._id} hover>
                                <TableCell sx={{ fontWeight: 700 }}>
                                  {MONTH_NAMES[(v.month || 1) - 1]} {v.year}
                                </TableCell>
                                <TableCell>{v.voucherNumber}</TableCell>
                                <TableCell>{formatDate(v.dueDate)}</TableCell>
                                <TableCell align="right">{formatCurrency(v.billedAmount || v.currentMonthAmount)}</TableCell>
                                <TableCell align="right">{formatCurrency(v.arrearsBroughtForward)}</TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(v.totalDue)}</TableCell>
                                <TableCell align="right" sx={{ color: '#16a34a', fontWeight: 600 }}>{formatCurrency(v.paidAmount)}</TableCell>
                                <TableCell align="right" sx={{ color: v.remainingAmount > 0 ? '#dc2626' : '#16a34a', fontWeight: 700 }}>
                                  {formatCurrency(v.remainingAmount)}
                                </TableCell>
                                <TableCell align="center">
                                  <Chip
                                    size="small"
                                    label={v.status.toUpperCase()}
                                    color={v.status === 'paid' ? 'success' : v.status === 'partial' ? 'warning' : 'error'}
                                    sx={{ fontWeight: 700 }}
                                  />
                                </TableCell>
                                <TableCell align="center">
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<Print fontSize="small" />}
                                    onClick={() => setPreviewVoucher(v)}
                                    sx={{ textTransform: 'none', fontWeight: 700 }}
                                  >
                                    Challan
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}

                  {feeSubTab === 1 && (
                    <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow sx={{ bgcolor: '#f8fafc' }}>
                            <TableCell sx={{ fontWeight: 800 }}>Date</TableCell>
                            <TableCell sx={{ fontWeight: 800 }}>Receipt #</TableCell>
                            <TableCell sx={{ fontWeight: 800 }}>Voucher #</TableCell>
                            <TableCell sx={{ fontWeight: 800 }}>Method</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Amount Paid</TableCell>
                            <TableCell sx={{ fontWeight: 800 }}>Collected By</TableCell>
                            <TableCell align="center" sx={{ fontWeight: 800 }}>Status</TableCell>
                            <TableCell align="center" sx={{ fontWeight: 800 }}>Receipt</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {feesData.receipts.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={8} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                                No fee payment receipts recorded yet.
                              </TableCell>
                            </TableRow>
                          ) : (
                            feesData.receipts.map((r) => (
                              <TableRow key={r._id} hover>
                                <TableCell>{formatDate(r.paymentDate)}</TableCell>
                                <TableCell sx={{ fontWeight: 700 }}>{r.receiptNumber}</TableCell>
                                <TableCell>{r.voucherNumber || '-'}</TableCell>
                                <TableCell sx={{ textTransform: 'capitalize' }}>
                                  {(r.paymentMethod || 'cash').replace('_', ' ')}
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700, color: '#16a34a' }}>
                                  {formatCurrency(r.amount)}
                                </TableCell>
                                <TableCell>{r.collectedBy?.name || '-'}</TableCell>
                                <TableCell align="center">
                                  <Chip
                                    size="small"
                                    label={r.status.toUpperCase()}
                                    color={r.status === 'completed' ? 'success' : 'warning'}
                                  />
                                </TableCell>
                                <TableCell align="center">
                                  <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<ReceiptLong fontSize="small" />}
                                    onClick={() => setPreviewReceipt(r)}
                                    sx={{ textTransform: 'none', fontWeight: 700 }}
                                  >
                                    Receipt
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}

                  {feeSubTab === 2 && (
                    <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                      <Table size="small">
                        <TableHead>
                          <TableRow sx={{ bgcolor: '#f8fafc' }}>
                            <TableCell sx={{ fontWeight: 800 }}>Fee Head</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Base Amount</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Adjustment</TableCell>
                            <TableCell align="right" sx={{ fontWeight: 800 }}>Final Amount</TableCell>
                            <TableCell sx={{ fontWeight: 800 }}>Notes</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {feesData.assignedFeeHeads.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                                No active fee heads assigned.
                              </TableCell>
                            </TableRow>
                          ) : (
                            feesData.assignedFeeHeads.map((f) => (
                              <TableRow key={f._id} hover>
                                <TableCell sx={{ fontWeight: 700 }}>{f.feeHead?.name || 'Fee'}</TableCell>
                                <TableCell align="right">{formatCurrency(f.baseAmount)}</TableCell>
                                <TableCell align="right">
                                  {f.discountAmount > 0
                                    ? `${f.discountOperation === 'increase' ? '+' : '-'}${
                                        f.discountType === 'percentage' ? `${f.discountAmount}%` : formatCurrency(f.discountAmount)
                                      }`
                                    : '-'}
                                </TableCell>
                                <TableCell align="right" sx={{ fontWeight: 700 }}>{formatCurrency(f.finalAmount)}</TableCell>
                                <TableCell>{f.discountReason || '-'}</TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  )}
                </Box>
              )}

              {/* TAB 4: RESULTS & DMC */}
              {activeTabKey === 'results' && (
                <Box>
                  <Paper className="no-print" elevation={0} sx={{ p: 2.5, mb: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                    <Grid container spacing={2} alignItems="center">
                      <Grid item xs={12} sm={7}>
                        <TextField
                          fullWidth
                          select
                          size="small"
                          label="Select Exam Term"
                          value={selectedExamId}
                          onChange={(e) => {
                            setSelectedExamId(e.target.value);
                            loadResults(e.target.value);
                          }}
                          InputLabelProps={{ shrink: true }}
                          SelectProps={{ displayEmpty: true }}
                        >
                          {resultsData.exams.length === 0 ? (
                            <MenuItem value="">No exam terms available</MenuItem>
                          ) : (
                            resultsData.exams.map((ex) => (
                              <MenuItem key={ex._id} value={ex._id}>
                                {ex.name} ({ex.academicYear}) {ex.hasMarks ? '• Marks Available' : ''}
                              </MenuItem>
                            ))
                          )}
                        </TextField>
                      </Grid>
                      <Grid item xs={12} sm={5} sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <Button
                          variant="contained"
                          startIcon={<Print />}
                          disabled={!resultsData.reportCard || resultsData.reportCard.subjectsCount === 0}
                          onClick={() => window.print()}
                          sx={{ bgcolor: '#4f46e5', fontWeight: 700, textTransform: 'none' }}
                        >
                          Print Report Card (DMC)
                        </Button>
                      </Grid>
                    </Grid>
                  </Paper>

                  {!resultsData.selectedExam ? (
                    <Paper elevation={0} sx={{ p: 4, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                      <Typography color="text.secondary">No examinations published or scheduled yet.</Typography>
                    </Paper>
                  ) : (
                    <>
                      {/* Printable DMC Card */}
                      <Paper elevation={0} sx={{ p: 3, mb: 3, borderRadius: 3, border: '1px solid #cbd5e1' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2, pb: 2, borderBottom: '2px solid #e2e8f0' }}>
                          <Box>
                            <Typography variant="h6" fontWeight={800}>
                              {activeStudent.institution?.name || 'Academic Institution'}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              Detailed Marks Certificate (DMC) — {resultsData.selectedExam.name} ({resultsData.selectedExam.academicYear})
                            </Typography>
                          </Box>
                          {resultsData.reportCard && (
                            <Chip
                              label={`Result: ${resultsData.reportCard.resultStatus.toUpperCase()}`}
                              color={
                                resultsData.reportCard.resultStatus === 'Pass'
                                  ? 'success'
                                  : resultsData.reportCard.resultStatus === 'Fail'
                                  ? 'error'
                                  : 'default'
                              }
                              sx={{ fontWeight: 800, px: 1 }}
                            />
                          )}
                        </Box>

                        <Grid container spacing={2} sx={{ my: 2 }}>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">STUDENT NAME</Typography>
                            <Typography variant="body2" fontWeight={700}>{activeStudent.name}</Typography>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">FATHER / GUARDIAN</Typography>
                            <Typography variant="body2" fontWeight={700}>{activeStudent.fatherName || '-'}</Typography>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">ROLL # / ENROLLMENT</Typography>
                            <Typography variant="body2" fontWeight={700}>
                              {activeStudent.rollNumber} / {activeStudent.enrollmentNumber}
                            </Typography>
                          </Grid>
                          <Grid item xs={6} sm={3}>
                            <Typography variant="caption" color="text.secondary">CLASS / SECTION</Typography>
                            <Typography variant="body2" fontWeight={700}>
                              {activeStudent.class?.name || '-'} ({activeStudent.section?.name || '-'})
                            </Typography>
                          </Grid>
                        </Grid>

                        <TableContainer sx={{ border: '1px solid #e2e8f0', borderRadius: 2 }}>
                          <Table size="small">
                            <TableHead>
                              <TableRow sx={{ bgcolor: '#f8fafc' }}>
                                <TableCell sx={{ fontWeight: 800 }}>Subject</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 800 }}>Max Marks</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 800 }}>Pass Marks</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 800 }}>Obtained</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 800 }}>%</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 800 }}>Grade</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 800 }}>Status</TableCell>
                                <TableCell sx={{ fontWeight: 800 }}>Remarks</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {!resultsData.reportCard?.subjectResults?.length ? (
                                <TableRow>
                                  <TableCell colSpan={8} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                                    Marks have not been entered yet for {resultsData.selectedExam.name}.
                                  </TableCell>
                                </TableRow>
                              ) : (
                                <>
                                  {resultsData.reportCard.subjectResults.map((sr, idx) => (
                                    <TableRow key={sr.subjectId || idx}>
                                      <TableCell sx={{ fontWeight: 700 }}>{sr.subjectName}</TableCell>
                                      <TableCell align="center">{sr.totalMarks}</TableCell>
                                      <TableCell align="center">{sr.passingMarks}</TableCell>
                                      <TableCell align="center" sx={{ fontWeight: 700 }}>
                                        {sr.isAbsent ? 'AB' : sr.obtainedMarks}
                                      </TableCell>
                                      <TableCell align="center">{sr.percentage}%</TableCell>
                                      <TableCell align="center">
                                        <Chip size="small" label={sr.grade} variant="outlined" sx={{ fontWeight: 700 }} />
                                      </TableCell>
                                      <TableCell align="center">
                                        <Chip
                                          size="small"
                                          label={sr.isPass ? 'Pass' : 'Fail'}
                                          color={sr.isPass ? 'success' : 'error'}
                                        />
                                      </TableCell>
                                      <TableCell>{sr.remarks || '-'}</TableCell>
                                    </TableRow>
                                  ))}
                                  <TableRow sx={{ bgcolor: '#f8fafc' }}>
                                    <TableCell sx={{ fontWeight: 800 }}>TOTAL / SUMMARY</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 800 }}>
                                      {resultsData.reportCard.grandTotal}
                                    </TableCell>
                                    <TableCell />
                                    <TableCell align="center" sx={{ fontWeight: 800 }}>
                                      {resultsData.reportCard.grandObtained}
                                    </TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 800 }}>
                                      {resultsData.reportCard.overallPercentage ?? '-'}%
                                    </TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 800 }}>
                                      {resultsData.reportCard.overallGrade}
                                    </TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 800 }}>
                                      {resultsData.reportCard.rank
                                        ? `Rank: ${ordinal(resultsData.reportCard.rank)}`
                                        : ''}
                                    </TableCell>
                                    <TableCell sx={{ fontWeight: 700 }}>
                                      {resultsData.reportCard.overallRemarks}
                                    </TableCell>
                                  </TableRow>
                                </>
                              )}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </Paper>

                      {/* Exam Date Sheet */}
                      {resultsData.dateSheet.length > 0 && (
                        <Paper className="no-print" elevation={0} sx={{ p: 2.5, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                          <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>
                            Exam Date Sheet — {resultsData.selectedExam.name}
                          </Typography>
                          <Table size="small">
                            <TableHead>
                              <TableRow sx={{ bgcolor: '#f8fafc' }}>
                                <TableCell sx={{ fontWeight: 800 }}>Date</TableCell>
                                <TableCell sx={{ fontWeight: 800 }}>Subject</TableCell>
                                <TableCell sx={{ fontWeight: 800 }}>Time</TableCell>
                                <TableCell sx={{ fontWeight: 800 }}>Room</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 800 }}>Total / Pass Marks</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {resultsData.dateSheet.map((item) => (
                                <TableRow key={item._id}>
                                  <TableCell sx={{ fontWeight: 700 }}>{formatDate(item.examDate)}</TableCell>
                                  <TableCell>{item.subject?.name || '-'}</TableCell>
                                  <TableCell>
                                    {item.startTime} - {item.endTime}
                                  </TableCell>
                                  <TableCell>{item.room || '-'}</TableCell>
                                  <TableCell align="center">
                                    {item.totalMarks} / {item.passingMarks}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </Paper>
                      )}
                    </>
                  )}
                </Box>
              )}

              {/* TAB 5: TIMETABLE */}
              {activeTabKey === 'timetable' && (
                <Box>
                  {timetableData.entries.length === 0 ? (
                    <Paper elevation={0} sx={{ p: 4, textAlign: 'center', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                      <Typography color="text.secondary">
                        No timetable published yet for {activeStudent.class?.name || 'this class'}.
                      </Typography>
                    </Paper>
                  ) : (
                    <Grid container spacing={2.5}>
                      {timetableData.days.map((day) => {
                        const daySlots = timetableData.entries.filter((e) => e.dayOfWeek === day);
                        if (daySlots.length === 0) return null;
                        const isToday = day === todayName;
                        return (
                          <Grid item xs={12} md={6} key={day}>
                            <Paper
                              elevation={0}
                              sx={{
                                borderRadius: 2.5,
                                border: isToday ? '2px solid #0284c7' : '1px solid #e2e8f0',
                                overflow: 'hidden',
                              }}
                            >
                              <Box
                                sx={{
                                  px: 2,
                                  py: 1.25,
                                  bgcolor: isToday ? '#e0f2fe' : '#f8fafc',
                                  borderBottom: '1px solid #e2e8f0',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                }}
                              >
                                <Typography variant="subtitle2" fontWeight={800} color={isToday ? '#0369a1' : '#0f172a'}>
                                  {day}
                                </Typography>
                                {isToday && <Chip size="small" label="TODAY" color="info" sx={{ fontWeight: 800 }} />}
                              </Box>
                              <Table size="small">
                                <TableBody>
                                  {daySlots.map((slot) => (
                                    <TableRow key={slot._id} hover>
                                      <TableCell sx={{ fontWeight: 700, width: 60 }}>P{slot.periodNumber}</TableCell>
                                      <TableCell sx={{ whiteSpace: 'nowrap', color: 'text.secondary', width: 120 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                          <AccessTime sx={{ fontSize: 14 }} />
                                          {slot.startTime}-{slot.endTime}
                                        </Box>
                                      </TableCell>
                                      <TableCell sx={{ fontWeight: 700 }}>
                                        {slot.slotType === 'class'
                                          ? slot.subject?.name || '-'
                                          : slot.slotType.toUpperCase()}
                                      </TableCell>
                                      <TableCell>{slot.teacher?.name || '-'}</TableCell>
                                      <TableCell>{slot.room || '-'}</TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </Paper>
                          </Grid>
                        );
                      })}
                    </Grid>
                  )}
                </Box>
              )}

              {/* TAB 6: PROFILE & EVENTS */}
              {activeTabKey === 'profile' && (
                <Grid container spacing={3}>
                  <Grid item xs={12} md={7}>
                    <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                      <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 2 }}>
                        Student &amp; Guardian Profile
                      </Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">FULL NAME</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.personalDetails?.name || activeStudent.name}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">ROLL NUMBER</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.rollNumber || '-'}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">ENROLLMENT #</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.enrollmentNumber || '-'}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">CLASS / SECTION</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.class?.name || '-'} ({profileData.profile?.section?.name || '-'})
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">GENDER / DOB</Typography>
                          <Typography variant="body2" fontWeight={700} sx={{ textTransform: 'capitalize' }}>
                            {profileData.profile?.personalDetails?.gender || '-'} •{' '}
                            {formatDate(profileData.profile?.personalDetails?.dateOfBirth)}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">ADMISSION DATE</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {formatDate(profileData.profile?.admissionDate)}
                          </Typography>
                        </Grid>
                      </Grid>

                      <Divider sx={{ my: 2.5 }} />
                      <Typography variant="caption" fontWeight={800} color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                        PARENT / GUARDIAN DETAILS
                      </Typography>
                      <Grid container spacing={2}>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">FATHER NAME</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.guardianInfo?.fatherName || '-'}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">FATHER PHONE</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.guardianInfo?.fatherPhone || '-'}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">MOTHER NAME</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.guardianInfo?.motherName || '-'}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">STUDENT EMAIL</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.contactDetails?.email || '-'}
                          </Typography>
                        </Grid>
                        <Grid item xs={6} sm={4}>
                          <Typography variant="caption" color="text.secondary">STUDENT PHONE</Typography>
                          <Typography variant="body2" fontWeight={700}>
                            {profileData.profile?.contactDetails?.phone || '-'}
                          </Typography>
                        </Grid>
                        <Grid item xs={12}>
                          <Typography variant="caption" color="text.secondary">ADDRESS</Typography>
                          <Typography variant="body2" fontWeight={600}>
                            {[
                              profileData.profile?.contactDetails?.currentAddress?.street,
                              profileData.profile?.contactDetails?.currentAddress?.city,
                              profileData.profile?.contactDetails?.currentAddress?.country,
                            ]
                              .filter(Boolean)
                              .join(', ') || '-'}
                          </Typography>
                        </Grid>
                      </Grid>
                    </Paper>
                  </Grid>

                  <Grid item xs={12} md={5}>
                    <Paper elevation={0} sx={{ p: 3, borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <CalendarMonth sx={{ color: '#0284c7' }} />
                        <Typography variant="subtitle1" fontWeight={800}>
                          Upcoming Campus Events
                        </Typography>
                      </Box>
                      {!profileData.events?.length ? (
                        <Typography variant="body2" color="text.secondary">
                          No upcoming calendar events found.
                        </Typography>
                      ) : (
                        profileData.events.map((ev) => (
                          <Box
                            key={ev._id}
                            sx={{
                              p: 1.5,
                              mb: 1.5,
                              borderRadius: 2,
                              bgcolor: '#f8fafc',
                              borderLeft: `4px solid ${ev.color || '#0284c7'}`,
                            }}
                          >
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Typography variant="body2" fontWeight={800}>
                                {ev.title}
                              </Typography>
                              <Chip size="small" label={ev.eventType} variant="outlined" />
                            </Box>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.3 }}>
                              {formatDate(ev.startDate)}
                              {ev.endDate && ev.endDate !== ev.startDate ? ` - ${formatDate(ev.endDate)}` : ''}
                              {ev.location ? ` • ${ev.location}` : ''}
                            </Typography>
                            {ev.description && (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                {ev.description}
                              </Typography>
                            )}
                          </Box>
                        ))
                      )}
                    </Paper>
                  </Grid>
                </Grid>
              )}
            </>
          )}
        </>
      )}

      {/* Printable Fee Challan / Voucher Dialog */}
      <Dialog open={Boolean(previewVoucher)} onClose={() => setPreviewVoucher(null)} maxWidth="sm" fullWidth>
        <DialogTitle className="no-print" sx={{ fontWeight: 800 }}>
          Fee Voucher / Challan
        </DialogTitle>
        <DialogContent dividers>
          {previewVoucher && (
            <Box>
              <Typography variant="h6" fontWeight={800} align="center">
                {previewVoucher.institution?.name || activeStudent?.institution?.name || 'School Fee Challan'}
              </Typography>
              <Typography variant="caption" color="text.secondary" align="center" sx={{ display: 'block', mb: 2 }}>
                Voucher #: {previewVoucher.voucherNumber} • {MONTH_NAMES[(previewVoucher.month || 1) - 1]} {previewVoucher.year}
              </Typography>
              <Grid container spacing={1.5} sx={{ mb: 2, p: 1.5, bgcolor: '#f8fafc', borderRadius: 2 }}>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">STUDENT NAME</Typography>
                  <Typography variant="body2" fontWeight={700}>{activeStudent?.name}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">ROLL # / CLASS</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {activeStudent?.rollNumber} • {activeStudent?.class?.name || '-'}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">DUE DATE</Typography>
                  <Typography variant="body2" fontWeight={700}>{formatDate(previewVoucher.dueDate)}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">STATUS</Typography>
                  <Typography variant="body2" fontWeight={700}>{previewVoucher.status.toUpperCase()}</Typography>
                </Grid>
              </Grid>
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ bgcolor: '#f8fafc' }}>
                    <TableCell sx={{ fontWeight: 800 }}>Fee Head</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 800 }}>Amount</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(previewVoucher.items || []).map((item, idx) => (
                    <TableRow key={idx}>
                      <TableCell>{item.feeHead?.name || 'Tuition / Fee'}</TableCell>
                      <TableCell align="right">{formatCurrency(item.finalAmount)}</TableCell>
                    </TableRow>
                  ))}
                  {previewVoucher.arrearsBroughtForward > 0 && (
                    <TableRow>
                      <TableCell>Arrears Brought Forward</TableCell>
                      <TableCell align="right">{formatCurrency(previewVoucher.arrearsBroughtForward)}</TableCell>
                    </TableRow>
                  )}
                  <TableRow sx={{ bgcolor: '#f8fafc' }}>
                    <TableCell sx={{ fontWeight: 800 }}>Total Due</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 800 }}>{formatCurrency(previewVoucher.totalDue)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Paid Amount</TableCell>
                    <TableCell align="right" sx={{ color: '#16a34a', fontWeight: 700 }}>{formatCurrency(previewVoucher.paidAmount)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 800 }}>Remaining Balance</TableCell>
                    <TableCell align="right" sx={{ color: '#dc2626', fontWeight: 800 }}>{formatCurrency(previewVoucher.remainingAmount)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </Box>
          )}
        </DialogContent>
        <DialogActions className="no-print">
          <Button onClick={() => setPreviewVoucher(null)}>Close</Button>
          <Button variant="contained" startIcon={<Print />} onClick={() => window.print()}>
            Print Voucher
          </Button>
        </DialogActions>
      </Dialog>

      {/* Printable Fee Receipt Dialog */}
      <Dialog open={Boolean(previewReceipt)} onClose={() => setPreviewReceipt(null)} maxWidth="sm" fullWidth>
        <DialogTitle className="no-print" sx={{ fontWeight: 800 }}>
          Official Fee Receipt
        </DialogTitle>
        <DialogContent dividers>
          {previewReceipt && (
            <Box>
              <Typography variant="h6" fontWeight={800} align="center">
                {activeStudent?.institution?.name || 'Fee Payment Receipt'}
              </Typography>
              <Typography variant="caption" color="text.secondary" align="center" sx={{ display: 'block', mb: 2 }}>
                Receipt #: {previewReceipt.receiptNumber} • Paid on {formatDate(previewReceipt.paymentDate)}
              </Typography>
              <Grid container spacing={1.5} sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2 }}>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">STUDENT NAME</Typography>
                  <Typography variant="body2" fontWeight={700}>{activeStudent?.name}</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">ROLL # / CLASS</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {activeStudent?.rollNumber} • {activeStudent?.class?.name || '-'}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">FEE HEAD / VOUCHER</Typography>
                  <Typography variant="body2" fontWeight={700}>
                    {previewReceipt.studentFee?.feeHead?.name || previewReceipt.voucherNumber || 'Fee Payment'}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">PAYMENT METHOD</Typography>
                  <Typography variant="body2" fontWeight={700} sx={{ textTransform: 'capitalize' }}>
                    {(previewReceipt.paymentMethod || 'cash').replace('_', ' ')}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">AMOUNT PAID</Typography>
                  <Typography variant="h6" fontWeight={800} color="#16a34a">
                    {formatCurrency(previewReceipt.amount)}
                  </Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography variant="caption" color="text.secondary">COLLECTED BY</Typography>
                  <Typography variant="body2" fontWeight={700}>{previewReceipt.collectedBy?.name || '-'}</Typography>
                </Grid>
              </Grid>
            </Box>
          )}
        </DialogContent>
        <DialogActions className="no-print">
          <Button onClick={() => setPreviewReceipt(null)}>Close</Button>
          <Button variant="contained" startIcon={<Print />} onClick={() => window.print()}>
            Print Receipt
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default StudentPortal;
