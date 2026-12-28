const mongoose = require('mongoose');
const StudentFee = require('../models/StudentFee');
const FeePayment = require('../models/FeePayment');
const Institution = require('../models/Institution');
const Student = require('../models/Student');
const { asyncHandler } = require('../middleware/error.middleware');

/**
 * Helper: Calculate dynamic voucher stats matching internal system logic
 */
const calculateERPCollectionStats = async (institutionFilter = {}) => {
  const matchQuery = { ...institutionFilter, 'vouchers.0': { $exists: true } };

  const allStudentFees = await StudentFee.find(matchQuery)
    .populate({ path: 'feeHead', select: 'name' })
    .populate({ path: 'student', select: '_id isActive' })
    .lean();

  // Filter out inactive students
  const activeStudentFees = allStudentFees.filter(sf => sf.student && sf.student.isActive !== false);

  const feesByStudent = new Map();
  activeStudentFees.forEach(sf => {
    const sId = (sf.student?._id || sf.student).toString();
    if (!feesByStudent.has(sId)) {
      feesByStudent.set(sId, []);
    }
    feesByStudent.get(sId).push(sf);
  });

  const allTimeVouchers = [];

  feesByStudent.forEach((studentFees) => {
    const studentVouchersMap = new Map();

    studentFees.forEach(sf => {
      if (sf.vouchers && Array.isArray(sf.vouchers)) {
        sf.vouchers.forEach(v => {
          if (v && v.month && v.year) {
            const key = `${v.month}-${v.year}`;
            if (!studentVouchersMap.has(key)) {
              studentVouchersMap.set(key, { month: Number(v.month), year: Number(v.year) });
            }
          }
        });
      }
    });

    studentVouchersMap.forEach(({ month, year }) => {
      const feesWithVoucher = studentFees.filter(sf =>
        sf.vouchers && sf.vouchers.some(v => v && Number(v.month) === month && Number(v.year) === year)
      );

      const arrearsFee = feesWithVoucher.find(sf => sf.feeHead?.name?.toLowerCase() === 'arrears');
      const arrearsPaymentsOnVoucher = arrearsFee ? parseFloat(arrearsFee.paidAmount || 0) : 0;

      let voucherAmount = 0;
      let regularPaid = 0;
      let regularRemaining = 0;

      feesWithVoucher.forEach(sf => {
        const isArrearsHead = sf.feeHead?.name?.toLowerCase() === 'arrears';
        if (!isArrearsHead) {
          voucherAmount += parseFloat(sf.finalAmount || 0);
          regularPaid += parseFloat(sf.paidAmount || 0);
          regularRemaining += Math.max(0, parseFloat(sf.finalAmount || 0) - parseFloat(sf.paidAmount || 0));
        }
      });

      let totalBilledPrev = 0;
      let totalPaidPrev = 0;

      studentFees.forEach(f => {
        const hasVouchers = f.vouchers && f.vouchers.length > 0;
        let isPrevious = false;

        if (hasVouchers) {
          isPrevious = f.vouchers.every(v =>
            (Number(v.year) < year) ||
            (Number(v.year) === year && Number(v.month) < month)
          );
        }

        if (isPrevious) {
          const isArrearsHead = f.feeHead?.name?.toLowerCase() === 'arrears';
          if (!isArrearsHead) {
            totalBilledPrev += parseFloat(f.finalAmount || 0);
          }
          totalPaidPrev += parseFloat(f.paidAmount || 0);
        }
      });

      const outstandingPrevArrears = Math.max(0, Math.round((totalBilledPrev - totalPaidPrev) * 100) / 100);

      // Previous Balance (P.Bal):
      // Prefer the arrears snapshot billed on the voucher (matches Print Voucher & Reports logic).
      // Fall back to the live ledger only when no snapshot exists.
      let previousBalance = 0;
      if (arrearsFee && parseFloat(arrearsFee.finalAmount || 0) > 0) {
        previousBalance = parseFloat(arrearsFee.finalAmount || 0);
      } else if (arrearsFee && parseFloat(arrearsFee.baseAmount || 0) > 0) {
        previousBalance = parseFloat(arrearsFee.baseAmount || 0);
      } else if (outstandingPrevArrears > 0 || (totalBilledPrev > 0 || totalPaidPrev > 0)) {
        previousBalance = Math.max(0, Math.round((outstandingPrevArrears + arrearsPaymentsOnVoucher) * 100) / 100);
      } else {
        previousBalance = outstandingPrevArrears;
      }

      const displayedBilled = voucherAmount + previousBalance;
      const totalPaidForVoucher = regularPaid + arrearsPaymentsOnVoucher;
      const displayedRemaining = Math.max(0, displayedBilled - totalPaidForVoucher);

      let voucherStatus = 'unpaid';
      if (displayedRemaining <= 0.01) {
        voucherStatus = 'paid';
      } else if (totalPaidForVoucher > 0) {
        voucherStatus = 'partial';
      } else {
        voucherStatus = 'unpaid';
      }

      allTimeVouchers.push({
        displayedBilled,
        totalPaid: totalPaidForVoucher,
        displayedRemaining,
        arrears: previousBalance,
        voucherStatus
      });
    });
  });

  let totalBilled = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let totalArrears = 0;
  let paidCount = 0;
  let partialCount = 0;
  let unpaidCount = 0;

  allTimeVouchers.forEach(v => {
    totalBilled += v.displayedBilled;
    totalCollected += v.totalPaid;
    totalOutstanding += v.displayedRemaining;
    totalArrears += v.arrears;

    if (v.voucherStatus === 'paid') paidCount++;
    else if (v.voucherStatus === 'partial') partialCount++;
    else unpaidCount++;
  });

  return {
    totalBilled: Math.round(totalBilled),
    totalCollected: Math.round(totalCollected),
    totalOutstanding: Math.round(totalOutstanding),
    totalArrears: Math.round(totalArrears),
    vouchers: {
      total: allTimeVouchers.length,
      paid: paidCount,
      partial: partialCount,
      unpaid: unpaidCount
    }
  };
};

/**
 * @route   GET /api/v1/erp/collections
 * @desc    Get total collections and financial statistics for external ERP integration
 * @access  Protected via ERP API Key
 */
const getCollections = asyncHandler(async (req, res) => {
  const { institution, startDate, endDate } = req.query;

  let instQuery = {};
  if (institution && mongoose.Types.ObjectId.isValid(institution)) {
    instQuery.institution = new mongoose.Types.ObjectId(institution);
  }

  // Calculate high level stats
  const collectionsData = await calculateERPCollectionStats(instQuery);

  // Today's collections
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  // Current month collections
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const paymentBaseMatch = { ...instQuery, status: 'completed' };

  if (startDate && endDate) {
    paymentBaseMatch.paymentDate = { $gte: new Date(startDate), $lte: new Date(endDate) };
  }

  const [todayAgg, monthAgg] = await Promise.all([
    FeePayment.aggregate([
      {
        $match: {
          ...instQuery,
          status: 'completed',
          $or: [
            { paymentDate: { $gte: startOfToday, $lte: endOfToday } },
            { createdAt: { $gte: startOfToday, $lte: endOfToday } }
          ]
        }
      },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    FeePayment.aggregate([
      {
        $match: {
          ...instQuery,
          status: 'completed',
          $or: [
            { paymentDate: { $gte: startOfMonth } },
            { createdAt: { $gte: startOfMonth } }
          ]
        }
      },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ])
  ]);

  const todayCollected = todayAgg[0]?.total || 0;
  const currentMonthCollected = monthAgg[0]?.total || 0;

  res.json({
    success: true,
    data: {
      currency: 'PKR',
      summary: {
        totalBilled: collectionsData.totalBilled,
        totalCollected: collectionsData.totalCollected,
        totalOutstanding: collectionsData.totalOutstanding,
        totalArrears: collectionsData.totalArrears,
        todayCollected,
        currentMonthCollected
      },
      vouchers: collectionsData.vouchers
    }
  });
});

/**
 * @route   GET /api/v1/erp/campus-breakdown
 * @desc    Get collection stats broken down per campus/institution for external ERP
 * @access  Protected via ERP API Key
 */
const getCampusBreakdown = asyncHandler(async (req, res) => {
  const institutions = await Institution.find({ isActive: true }).select('_id name code type');

  const campusBreakdown = await Promise.all(institutions.map(async (inst) => {
    const instId = inst._id;
    const [studentCount, stats] = await Promise.all([
      Student.countDocuments({ institution: instId, status: 'enrolled' }),
      calculateERPCollectionStats({ institution: instId })
    ]);

    return {
      institutionId: instId,
      name: inst.name,
      code: inst.code,
      type: inst.type,
      totalStudents: studentCount,
      totalBilled: stats.totalBilled,
      totalCollected: stats.totalCollected,
      totalOutstanding: stats.totalOutstanding,
      totalArrears: stats.totalArrears,
      vouchers: stats.vouchers
    };
  }));

  res.json({
    success: true,
    data: campusBreakdown
  });
});

/**
 * @route   GET /api/v1/erp/daily-collection
 * @desc    Get daily collection history over a specified period (for ERP charts)
 * @access  Protected via ERP API Key
 */
const getDailyCollection = asyncHandler(async (req, res) => {
  const { days = 30, startDate: startDateStr, endDate: endDateStr, institution } = req.query;

  let startDate, endDate;

  if (startDateStr && endDateStr) {
    startDate = new Date(startDateStr);
    startDate.setHours(0, 0, 0, 0);
    endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);
  } else {
    startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    startDate.setHours(0, 0, 0, 0);
    endDate = new Date();
    endDate.setHours(23, 59, 59, 999);
  }

  const matchQuery = {
    status: 'completed',
    $or: [
      { paymentDate: { $gte: startDate, $lte: endDate } },
      { createdAt: { $gte: startDate, $lte: endDate } }
    ]
  };

  if (institution && mongoose.Types.ObjectId.isValid(institution)) {
    matchQuery.institution = new mongoose.Types.ObjectId(institution);
  }

  const dailyTrend = await FeePayment.aggregate([
    { $match: matchQuery },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: { $ifNull: ['$paymentDate', '$createdAt'] },
            timezone: '+05:00'
          }
        },
        amount: { $sum: '$amount' },
        transactionsCount: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  res.json({
    success: true,
    data: dailyTrend.map(t => ({
      date: t._id,
      amount: t.amount,
      transactionsCount: t.transactionsCount
    }))
  });
});

/**
 * @route   GET /api/v1/erp/full-summary
 * @desc    Get complete unified ERP summary (Overview, Financials, Campus Breakdown, and Daily Trends) in a single API call
 * @access  Protected via ERP API Key
 */
const getFullSummary = asyncHandler(async (req, res) => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  thirtyDaysAgo.setHours(0, 0, 0, 0);

  const [
    institutions,
    totalStudents,
    activeStudents,
    struckOffStudents,
    newAdmissions,
    collectionsData,
    todayAgg,
    monthAgg,
    dailyTrend
  ] = await Promise.all([
    Institution.find({ isActive: true }).select('_id name code type'),
    Student.countDocuments({}),
    Student.countDocuments({ status: 'enrolled' }),
    Student.countDocuments({ status: 'struckoff' }),
    Student.countDocuments({ status: 'enrolled', admissionDate: { $gte: thirtyDaysAgo } }),
    calculateERPCollectionStats({}),
    FeePayment.aggregate([
      {
        $match: {
          status: 'completed',
          $or: [
            { paymentDate: { $gte: startOfToday, $lte: endOfToday } },
            { createdAt: { $gte: startOfToday, $lte: endOfToday } }
          ]
        }
      },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    FeePayment.aggregate([
      {
        $match: {
          status: 'completed',
          $or: [
            { paymentDate: { $gte: startOfMonth } },
            { createdAt: { $gte: startOfMonth } }
          ]
        }
      },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]),
    FeePayment.aggregate([
      {
        $match: {
          status: 'completed',
          $or: [
            { paymentDate: { $gte: thirtyDaysAgo } },
            { createdAt: { $gte: thirtyDaysAgo } }
          ]
        }
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: { $ifNull: ['$paymentDate', '$createdAt'] },
              timezone: '+05:00'
            }
          },
          amount: { $sum: '$amount' },
          transactionsCount: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ])
  ]);

  const campusBreakdown = await Promise.all(institutions.map(async (inst) => {
    const instId = inst._id;
    const [instStudentCount, instStats] = await Promise.all([
      Student.countDocuments({ institution: instId, status: 'enrolled' }),
      calculateERPCollectionStats({ institution: instId })
    ]);

    return {
      institutionId: instId,
      name: inst.name,
      code: inst.code,
      type: inst.type,
      totalStudents: instStudentCount,
      totalBilled: instStats.totalBilled,
      totalCollected: instStats.totalCollected,
      totalOutstanding: instStats.totalOutstanding,
      totalArrears: instStats.totalArrears,
      vouchers: instStats.vouchers
    };
  }));

  res.json({
    success: true,
    timestamp: new Date().toISOString(),
    data: {
      currency: 'PKR',
      overview: {
        totalCampuses: institutions.length,
        totalStudents,
        activeStudents,
        struckOffStudents,
        newAdmissionsLast30Days: newAdmissions
      },
      finance: {
        totalBilled: collectionsData.totalBilled,
        totalCollected: collectionsData.totalCollected,
        totalOutstanding: collectionsData.totalOutstanding,
        totalArrears: collectionsData.totalArrears,
        todayCollected: todayAgg[0]?.total || 0,
        currentMonthCollected: monthAgg[0]?.total || 0,
        vouchers: collectionsData.vouchers
      },
      campusBreakdown,
      dailyTrend: dailyTrend.map(t => ({
        date: t._id,
        amount: t.amount,
        transactionsCount: t.transactionsCount
      }))
    }
  });
});

const dashboardController = require('./dashboard.controller');
const FeeVoucher = require('../models/FeeVoucher');
const ErpCancelledVoucher = require('../models/ErpCancelledVoucher');
const FeeHead = require('../models/FeeHead');
const BankAccount = require('../models/BankAccount');
const StudentDiscount = require('../models/StudentDiscount');
const SuspenseEntry = require('../models/SuspenseEntry');

/**
 * @desc    Get All Campus Receivable Report (matches Finance Dashboard)
 * @route   GET /api/v1/erp/receivable-report
 * @query   filterType ('month' | 'date'), month ('MM-YYYY' or 'YYYY-MM'), startDate ('YYYY-MM-DD'), endDate ('YYYY-MM-DD'), institution, organization
 * @access  Private (ERP API Key)
 */
const getCampusReceivableReport = asyncHandler(async (req, res) => {
  const { filterType, month, startDate, endDate, institution, organization } = req.query;

  let normalizedMonth = month;
  if (month && /^\d{4}-\d{1,2}$/.test(month)) {
    const [y, m] = month.split('-');
    normalizedMonth = `${parseInt(m, 10)}-${y}`;
  }

  const resolvedFilterType = filterType || (startDate || endDate ? 'date' : 'month');
  let targetMonth = null;
  let targetYear = null;
  if (resolvedFilterType === 'month') {
    const now = new Date();
    if (!normalizedMonth || normalizedMonth === 'currentMonth') {
      targetMonth = now.getMonth() + 1;
      targetYear = now.getFullYear();
    } else if (normalizedMonth === 'prevMonth') {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      targetMonth = prev.getMonth() + 1;
      targetYear = prev.getFullYear();
    } else if (/^\d{1,2}-\d{4}$/.test(normalizedMonth)) {
      const [m, y] = normalizedMonth.split('-');
      targetMonth = parseInt(m, 10);
      targetYear = parseInt(y, 10);
    }
  }

  const instQuery = { isActive: { $ne: false } };
  if (institution && mongoose.Types.ObjectId.isValid(institution)) instQuery._id = institution;
  if (organization && mongoose.Types.ObjectId.isValid(organization)) instQuery.organization = organization;

  const institutions = await Institution.find(instQuery).select('_id code name').sort({ code: 1 }).lean();
  const instIds = institutions.map((i) => i._id);

  const paymentRangeObj =
    resolvedFilterType === 'date' && (startDate || endDate)
      ? {
          start: startDate ? new Date(new Date(startDate).setHours(0, 0, 0, 0)) : null,
          end: endDate ? new Date(new Date(endDate).setHours(23, 59, 59, 999)) : null,
        }
      : null;

  const [studentCounts, periodPayments, periodSuspense, ...voucherStatsList] = await Promise.all([
    Student.aggregate([
      { $match: { institution: { $in: instIds }, status: { $in: ['enrolled', 'active'] }, isActive: { $ne: false } } },
      { $group: { _id: '$institution', count: { $sum: 1 } } },
    ]),
    FeePayment.find({
      institution: { $in: instIds },
      status: 'completed',
    })
      .populate('student', 'isActive')
      .select('institution student amount paymentDate createdAt')
      .lean(),
    SuspenseEntry.find({
      institution: { $in: instIds },
      status: 'unidentified',
    })
      .select('institution amount paymentDate createdAt')
      .lean(),
    ...institutions.map((inst) =>
      dashboardController.fetchDynamicVoucherStats(
        { institution: inst._id, 'vouchers.0': { $exists: true } },
        null,
        paymentRangeObj
      )
    ),
  ]);

  const receivedInPeriodMap = new Map();
  const suspenseInPeriodMap = new Map();
  const matchesPeriod = (rawDate, createdAt) => {
    let effDate = rawDate || createdAt;
    if (effDate && new Date(effDate).getFullYear() < 2024 && createdAt && new Date(createdAt).getFullYear() >= 2025) {
      effDate = createdAt;
    }
    if (!effDate) return false;
    const d = new Date(effDate);
    if (resolvedFilterType === 'date') {
      if (paymentRangeObj?.start && d < paymentRangeObj.start) return false;
      if (paymentRangeObj?.end && d > paymentRangeObj.end) return false;
      return true;
    }
    if (targetMonth && targetYear) {
      return d.getMonth() + 1 === targetMonth && d.getFullYear() === targetYear;
    }
    return true;
  };

  periodPayments.forEach((p) => {
    if (!p.student || p.student.isActive === false) return;
    if (!matchesPeriod(p.paymentDate, p.createdAt)) return;
    const cId = String(p.institution);
    receivedInPeriodMap.set(cId, (receivedInPeriodMap.get(cId) || 0) + Number(p.amount || 0));
  });

  periodSuspense.forEach((s) => {
    if (!matchesPeriod(s.paymentDate, s.createdAt)) return;
    const cId = String(s.institution);
    suspenseInPeriodMap.set(cId, (suspenseInPeriodMap.get(cId) || 0) + Number(s.amount || 0));
  });

  const studentCountMap = new Map(studentCounts.map((s) => [String(s._id), s.count]));
  const targetFeeMonth = targetMonth && targetYear ? `${targetYear}-${String(targetMonth).padStart(2, '0')}` : null;

  const campuses = institutions.map((inst, idx) => {
    const cCode = inst.code || '';
    const cIdStr = String(inst._id);
    const noOfStudents = studentCountMap.get(cIdStr) || 0;
    const instVoucherStats = voucherStatsList[idx] || {};

    let instFinStats = instVoucherStats.allTime || {};
    if (paymentRangeObj && instVoucherStats.rangeStats) {
      instFinStats = instVoucherStats.rangeStats;
    } else if (targetYear && targetMonth) {
      instFinStats =
        instVoucherStats.monthlyBreakdown?.find(
          (m) => Number(m._id?.year) === targetYear && Number(m._id?.month) === targetMonth
        ) || {};
    }

    const totalBilled = Number(instFinStats.totalBilled || 0);
    const arrearsAmt = Number(instFinStats.totalArrears || 0);
    const vouchersAmt = Math.max(0, totalBilled - arrearsAmt);
    const grandTotal = vouchersAmt + arrearsAmt;
    const reconciledReceived = Number(instFinStats.totalCollected || 0);
    const reconciledInPeriod = Number(receivedInPeriodMap.get(cIdStr) || 0);
    const suspenseInPeriod = Number(suspenseInPeriodMap.get(cIdStr) || 0);
    const received = reconciledReceived + suspenseInPeriod;
    const receivedInPeriod = reconciledInPeriod + suspenseInPeriod;

    return {
      sNo: idx + 1,
      _id: inst._id,
      code: cCode,
      name: inst.name || '',
      noOfStudents,
      vouchers: vouchersAmt,
      arrears: arrearsAmt,
      grandTotal,
      reconciledReceived,
      received,
      reconciledInPeriod,
      suspenseInPeriod,
      receivedInPeriod,
      balance: grandTotal - received,
    };
  });

  const totals = campuses.reduce(
    (acc, c) => {
      acc.noOfStudents += c.noOfStudents;
      acc.vouchers += c.vouchers;
      acc.arrears += c.arrears;
      acc.grandTotal += c.grandTotal;
      acc.reconciledReceived += c.reconciledReceived;
      acc.received += c.received;
      acc.reconciledInPeriod += c.reconciledInPeriod;
      acc.suspenseInPeriod += c.suspenseInPeriod;
      acc.receivedInPeriod += c.receivedInPeriod;
      acc.balance += c.balance;
      return acc;
    },
    { noOfStudents: 0, vouchers: 0, arrears: 0, grandTotal: 0, reconciledReceived: 0, received: 0, reconciledInPeriod: 0, suspenseInPeriod: 0, receivedInPeriod: 0, balance: 0 }
  );

  res.status(200).json({
    success: true,
    filters: {
      filterType: resolvedFilterType,
      month: targetFeeMonth || normalizedMonth || null,
      startDate: startDate || null,
      endDate: endDate || null,
      institution: institution || null,
      organization: organization || null,
    },
    data: {
      campusesCount: campuses.length,
      campuses,
      totals,
    },
  });
});

/**
 * Shared helpers for Tovus ERP read-only sync endpoints
 */
const parseErpPagination = (req) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(1000, Math.max(1, parseInt(req.query.limit, 10) || 500));
  return { page, limit, skip: (page - 1) * limit };
};

const parseUpdatedSinceDate = (req) => {
  if (!req.query.updatedSince) return null;
  const parsed = new Date(req.query.updatedSince);
  return isNaN(parsed.getTime()) ? null : parsed;
};

const resolveErpInstitutionId = async (req) => {
  if (req.query.institution && mongoose.Types.ObjectId.isValid(req.query.institution)) {
    return req.query.institution;
  }
  if (req.query.campusCode) {
    const inst = await Institution.findOne({ code: String(req.query.campusCode).trim() }).select('_id').lean();
    return inst ? inst._id : 'NONE';
  }
  return null;
};

const mapPaymentModeForErp = (method) => {
  if (method === 'cash') return 'cash';
  if (method === 'cheque') return 'cheque';
  if (method === 'online' || method === 'upi' || method === 'card') return 'online';
  return 'bank';
};

/**
 * Shared helper: resolve bankName + bankAccountNumber (IBAN) even when legacy records only stored bankName
 */
const resolveErpBankDetails = (record, campusCode, allBanks) => {
  if (record.bankAccount?.accountNumber) {
    return {
      bankName: record.bankAccount.bankName || record.bankName || null,
      bankAccountNumber: record.bankAccount.accountNumber,
    };
  }
  const rawName = String(record.bankName || '').trim().toLowerCase();
  if (!rawName) return { bankName: null, bankAccountNumber: null };

  const isAllied = rawName.includes('allied') || rawName === 'abl';
  const isMain = rawName.includes('main');

  const candidates = allBanks.filter((b) => {
    const bName = String(b.bankName || '').toLowerCase();
    if (isAllied) return bName.includes('allied');
    if (rawName.includes('islami')) return bName.includes('islami');
    return bName === rawName;
  });

  let matched = null;
  if (isMain) {
    matched = candidates.find(
      (b) =>
        String(b.accountTitle || '').toLowerCase().includes('main') ||
        String(b.bankName || '').toLowerCase().includes('main')
    );
  }
  if (!matched && campusCode) {
    matched = candidates.find((b) =>
      (b.institutions || []).some((inst) => inst.code === campusCode)
    );
  }
  if (!matched && candidates.length > 0) {
    matched = candidates[0];
  }

  return {
    bankName: matched?.bankName || record.bankName || null,
    bankAccountNumber: matched?.accountNumber || null,
  };
};

/**
 * Helper: Build normalized voucher list from StudentFee.vouchers[] (including inactive/cancelled)
 */
const buildVouchersFromStudentFees = async ({ instId = null, updatedSince = null, asOfDate = null } = {}) => {
  const sfQuery = { 'vouchers.0': { $exists: true } };
  if (instId) sfQuery.institution = instId;

  const [studentFees, completedPayments] = await Promise.all([
    StudentFee.find(sfQuery)
      .populate('student', 'personalDetails.name rollNumber enrollmentNumber isActive')
      .populate('institution', 'code name')
      .populate('feeHead', 'name glAccount')
      .lean(),
    FeePayment.find({
      ...(instId ? { institution: instId } : {}),
      status: 'completed',
      voucherNumber: { $exists: true, $nin: [null, ''] },
    })
      .select('voucherNumber studentFee amount')
      .lean(),
  ]);

  const paymentsByVoucher = new Map();
  completedPayments.forEach((p) => {
    const vNo = String(p.voucherNumber || '').trim();
    if (!vNo) return;
    if (!paymentsByVoucher.has(vNo)) paymentsByVoucher.set(vNo, []);
    paymentsByVoucher.get(vNo).push(p);
  });

  const voucherMap = new Map();

  studentFees.forEach((sf) => {
    if (!sf.student) return;
    const sId = String(sf.student._id || sf.student);
    const campusCode = sf.institution?.code || '';
    const isArrearsHead = (sf.feeHead?.name || '').toLowerCase() === 'arrears';

    (sf.vouchers || []).forEach((v) => {
      if (!v || !v.month || !v.year) return;
      const month = Number(v.month);
      const year = Number(v.year);
      const issueDate = v.generatedAt || sf.createdAt;
      if (asOfDate && issueDate && new Date(issueDate) > asOfDate) return;

      const key = `${sId}_${year}_${month}`;
      if (!voucherMap.has(key)) {
        voucherMap.set(key, {
          voucherId: key,
          voucherNumber: v.voucherNumber || `${sf.student.rollNumber || sId.slice(-5)}-${year}${String(month).padStart(2, '0')}`,
          studentId: sId,
          studentName: sf.student.personalDetails?.name || '',
          campusCode,
          issueDate: issueDate ? new Date(issueDate).toISOString() : null,
          dueDate: (v.dueDate || sf.dueDate) ? new Date(v.dueDate || sf.dueDate).toISOString() : null,
          feeMonth: `${year}-${String(month).padStart(2, '0')}`,
          feeHeads: [],
          discount: 0,
          amount: 0,
          arrears: 0,
          paidAmount: 0,
          remainingAmount: 0,
          activeBilled: 0,
          activePaid: 0,
          activeItems: 0,
          totalItems: 0,
          regularFeeIds: new Set(),
          status: 'unpaid',
          cancelledAt: null,
          cancelReason: null,
          createdAt: sf.createdAt ? new Date(sf.createdAt) : null,
          updatedAt: sf.updatedAt ? new Date(sf.updatedAt) : null,
        });
      }

      const entry = voucherMap.get(key);
      if (v.voucherNumber && (!entry.voucherNumber || !entry.voucherNumber.startsWith('VCH-'))) {
        entry.voucherNumber = v.voucherNumber;
      }
      entry.totalItems += 1;
      if (sf.isActive !== false) entry.activeItems += 1;

      const finalAmt = Number(sf.finalAmount || 0);
      const paidAmt = Number(sf.paidAmount || 0);
      const remAmt = Math.max(0, finalAmt - paidAmt);

      if (isArrearsHead) {
        entry.arrears += finalAmt;
        entry.arrearsPaid = (entry.arrearsPaid || 0) + paidAmt;
      } else {
        entry.feeHeads.push({
          feeHeadId: String(sf.feeHead?._id || sf.feeHead || ''),
          code: sf.feeHead?.glAccount || String(sf.feeHead?._id || sf.feeHead || ''),
          head: sf.feeHead?.name || 'Fee',
          amount: finalAmt,
        });
        entry.discount += Number(sf.discountAmount || 0);
        entry.amount += finalAmt;
        entry.paidAmount += paidAmt;
        entry.remainingAmount += remAmt;
        entry.regularFeeIds.add(String(sf._id));
        if (sf.isActive !== false) {
          entry.activeBilled += finalAmt;
          entry.activePaid += paidAmt;
        }
      }

      if (sf.createdAt && (!entry.createdAt || new Date(sf.createdAt) < entry.createdAt)) {
        entry.createdAt = new Date(sf.createdAt);
      }
      if (sf.updatedAt && (!entry.updatedAt || new Date(sf.updatedAt) > entry.updatedAt)) {
        entry.updatedAt = new Date(sf.updatedAt);
      }
    });
  });

  // Index all non-cancelled vouchers per student so we can compute exact liveArrears per voucher
  const vouchersByStudent = new Map();
  voucherMap.forEach((entry) => {
    if (!vouchersByStudent.has(entry.studentId)) vouchersByStudent.set(entry.studentId, []);
    vouchersByStudent.get(entry.studentId).push(entry);
  });

  let rows = Array.from(voucherMap.values()).map((entry) => {
    let status = 'unpaid';
    if (entry.remainingAmount <= 0.01 && entry.paidAmount > 0) status = 'paid';
    else if (entry.paidAmount > 0) status = 'partial';

    // Cap voucher arrears using exact liveArrears formula: Math.min(snapshotAmount, liveArrears)
    let cappedArrears = Number(entry.arrears || 0);
    if (!asOfDate && entry.feeMonth) {
      const [tY, tM] = entry.feeMonth.split('-').map(Number);
      let totalBilledPrev = 0;
      let totalPaidPrev = 0;
      (vouchersByStudent.get(entry.studentId) || []).forEach((other) => {
        const [oY, oM] = (other.feeMonth || '').split('-').map(Number);
        if (oY < tY || (oY === tY && oM < tM)) {
          totalBilledPrev += Number(other.amount || 0);
          totalPaidPrev += Number(other.paidAmount || 0);
        }
      });
      const outstandingPrevArrears = Math.max(0, Math.round((totalBilledPrev - totalPaidPrev) * 100) / 100);
      const vPayments = entry.voucherNumber ? (paymentsByVoucher.get(entry.voucherNumber) || []) : [];
      const paidArrearsViaVoucherNumber = vPayments.reduce((sum, p) => {
        const sfId = String(p.studentFee || '');
        return entry.regularFeeIds.has(sfId) ? sum : sum + Number(p.amount || 0);
      }, 0);
      const paidArrearsOnThisVoucher = Math.max(paidArrearsViaVoucherNumber, Number(entry.arrearsPaid || 0));
      const liveArrears = Math.max(0, Math.round((outstandingPrevArrears + paidArrearsOnThisVoucher) * 100) / 100);
      cappedArrears = cappedArrears > 0 ? Math.min(cappedArrears, liveArrears) : liveArrears;
    }

    const { activeItems, totalItems, arrearsPaid, activeBilled, activePaid, regularFeeIds, ...clean } = entry;
    return {
      ...clean,
      arrears: cappedArrears,
      status,
      cancelledAt: null,
      cancelReason: null,
      createdAt: entry.createdAt ? entry.createdAt.toISOString() : null,
      updatedAt: entry.updatedAt ? entry.updatedAt.toISOString() : null,
    };
  });

  if (!asOfDate) {
    const cancelQuery = {};
    if (instId) cancelQuery.institution = instId;
    if (updatedSince) cancelQuery.updatedAt = { $gte: updatedSince };
    const cancelledDocs = await ErpCancelledVoucher.find(cancelQuery).lean();
    cancelledDocs.forEach((c) => {
      if (!voucherMap.has(c.voucherId)) {
        rows.push({
          voucherId: c.voucherId,
          voucherNumber: c.voucherNumber,
          studentId: c.studentId,
          studentName: c.studentName || '',
          campusCode: c.campusCode || '',
          issueDate: c.issueDate ? new Date(c.issueDate).toISOString() : null,
          dueDate: c.dueDate ? new Date(c.dueDate).toISOString() : null,
          feeMonth: c.feeMonth,
          feeHeads: c.feeHeads || [],
          discount: Number(c.discount || 0),
          amount: Number(c.amount || 0),
          arrears: Number(c.arrears || 0),
          paidAmount: 0,
          remainingAmount: 0,
          status: 'cancelled',
          cancelledAt: c.cancelledAt ? new Date(c.cancelledAt).toISOString() : null,
          cancelReason: c.cancelReason || 'Voucher cancelled',
          createdAt: c.createdAt ? new Date(c.createdAt).toISOString() : null,
          updatedAt: c.updatedAt ? new Date(c.updatedAt).toISOString() : null,
        });
      }
    });
  }

  if (updatedSince) {
    rows = rows.filter((r) => r.updatedAt && new Date(r.updatedAt) >= updatedSince);
  }

  rows.sort((a, b) => new Date(a.updatedAt || 0) - new Date(b.updatedAt || 0));
  return rows;
};

/**
 * @desc    1. FEE VOUCHERS (bills): one row per voucher
 * @route   GET /api/v1/erp/fee-vouchers
 * @access  Private (ERP API Key)
 */
const getErpFeeVouchers = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parseErpPagination(req);
  const updatedSince = parseUpdatedSinceDate(req);
  const instId = await resolveErpInstitutionId(req);

  if (instId === 'NONE') {
    return res.status(200).json({ success: true, page, limit, total: 0, totalPages: 0, data: [] });
  }

  const allRows = await buildVouchersFromStudentFees({ instId, updatedSince });
  const total = allRows.length;
  const data = allRows.slice(skip, skip + limit).map(({ paidAmount, remainingAmount, ...rest }) => rest);

  res.status(200).json({
    success: true,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    data,
  });
});

/**
 * @desc    2. PAYMENTS RECEIVED: one row per payment
 * @route   GET /api/v1/erp/fee-payments
 * @access  Private (ERP API Key)
 */
const getErpFeePayments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parseErpPagination(req);
  const updatedSince = parseUpdatedSinceDate(req);
  const instId = await resolveErpInstitutionId(req);

  if (instId === 'NONE') {
    return res.status(200).json({ success: true, page, limit, total: 0, totalPages: 0, data: [] });
  }

  const query = {};
  if (instId) query.institution = instId;
  if (updatedSince) query.updatedAt = { $gte: updatedSince };

  const [totalPayments, payments, allBanks, allVouchers, suspenseEntries] = await Promise.all([
    FeePayment.countDocuments(query),
    FeePayment.find(query)
      .populate('institution', 'code name')
      .populate('student', 'isActive')
      .populate('bankAccount', 'bankName accountNumber accountTitle')
      .populate({
        path: 'studentFee',
        select: 'feeHead',
        populate: { path: 'feeHead', select: 'name' },
      })
      .sort({ updatedAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    BankAccount.find().populate('institutions', 'code').lean(),
    buildVouchersFromStudentFees({ instId }),
    SuspenseEntry.find({
      ...(instId ? { institution: instId } : {}),
      ...(updatedSince ? { updatedAt: { $gte: updatedSince } } : {}),
      status: 'unidentified',
    })
      .populate('institution', 'code name')
      .sort({ updatedAt: 1, _id: 1 })
      .lean(),
  ]);
  const total = totalPayments + suspenseEntries.length;

  const voucherByExact = new Map();
  const voucherByStudentSuffix = new Map();
  allVouchers.forEach((v) => {
    if (v.voucherNumber) {
      voucherByExact.set(`${v.studentId}:${v.voucherNumber}`, v);
      const suffix = v.voucherNumber.split('-').pop();
      if (suffix) voucherByStudentSuffix.set(`${v.studentId}:${suffix}`, v);
    }
  });

  const data = payments
    .filter((p) => p.institution?.code && p.student && p.student.isActive !== false)
    .map((p) => {
    const headName = (p.studentFee?.feeHead?.name || '').toLowerCase();
    const isFine = headName.includes('fine');
    const amt = Number(p.amount || 0);
    const isReversed = p.status === 'failed';
    const sId = String(p.student._id || p.student);
    const rawVNum = String(p.voucherNumber || '').trim();
    const matchedVoucher = rawVNum
      ? (voucherByExact.get(`${sId}:${rawVNum}`) || voucherByStudentSuffix.get(`${sId}:${rawVNum}`))
      : null;
    const resolvedVoucherNum = matchedVoucher?.voucherNumber || rawVNum;
    const resolvedVoucherId = matchedVoucher?.voucherId || null;

    const hasVoucher = Boolean(resolvedVoucherNum);
    const allocatedAmt = isFine ? 0 : (hasVoucher ? amt : 0);
    const unallocatedAmount = !isFine && !hasVoucher ? amt : 0;
    const campusCode = p.institution?.code || '';
    const resolvedBank = resolveErpBankDetails(p, campusCode, allBanks);

    // If paymentDate has a mistyped year (< 2024) while createdAt is >= 2025, use createdAt
    let effectiveDate = p.paymentDate || p.createdAt;
    if (effectiveDate && new Date(effectiveDate).getFullYear() < 2024 && p.createdAt && new Date(p.createdAt).getFullYear() >= 2025) {
      effectiveDate = p.createdAt;
    }

    return {
      paymentId: p.receiptNumber || String(p._id),
      internalId: String(p._id),
      voucherId: resolvedVoucherId,
      voucherNumbers: hasVoucher
        ? [{ voucherId: resolvedVoucherId, voucherNumber: resolvedVoucherNum, amount: allocatedAmt }]
        : [],
      studentId: sId,
      campusCode,
      amount: amt,
      unallocatedAmount,
      receivedDate: effectiveDate ? new Date(effectiveDate).toISOString() : null,
      mode: mapPaymentModeForErp(p.paymentMethod),
      bankName: resolvedBank.bankName,
      bankAccountNumber: resolvedBank.bankAccountNumber,
      bankReference: p.transactionId || p.chequeNumber || null,
      lateFine: isFine ? amt : 0,
      status: isReversed ? 'reversed' : 'active',
      reversedAt: isReversed && p.updatedAt ? new Date(p.updatedAt).toISOString() : null,
      reversedReason: isReversed ? (p.remarks || 'Payment failed / reversed') : null,
      createdAt: p.createdAt ? new Date(p.createdAt).toISOString() : null,
      updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : null,
    };
  });

  // Append unidentified SuspenseEntry records as "Suspense Entry" rows
  suspenseEntries.forEach((s) => {
    const campusCode = s.institution?.code || '';
    const resolvedBank = resolveErpBankDetails(s, campusCode, allBanks);
    const amt = Number(s.amount || 0);
    data.push({
      paymentId: `SUSP-${s._id}`,
      internalId: String(s._id),
      voucherId: null,
      voucherNumbers: [],
      studentId: null,
      studentName: 'Suspense Entry',
      isSuspense: true,
      campusCode,
      amount: amt,
      unallocatedAmount: amt,
      receivedDate: (s.paymentDate || s.createdAt) ? new Date(s.paymentDate || s.createdAt).toISOString() : null,
      mode: mapPaymentModeForErp(s.paymentMethod),
      bankName: resolvedBank.bankName,
      bankAccountNumber: resolvedBank.bankAccountNumber,
      bankReference: s.transactionId || null,
      lateFine: 0,
      status: 'suspense',
      remarks: s.remarks || 'Suspense Entry',
      reversedAt: null,
      reversedReason: null,
      createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null,
      updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : null,
    });
  });

  res.status(200).json({
    success: true,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    data,
  });
});

/**
 * @desc    3. CHANGES AFTER THE FACT (refunds, concessions/waivers, cancelled vouchers)
 * @route   GET /api/v1/erp/fee-adjustments
 * @access  Private (ERP API Key)
 */
const getErpFeeAdjustments = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parseErpPagination(req);
  const updatedSince = parseUpdatedSinceDate(req);
  const instId = await resolveErpInstitutionId(req);

  if (instId === 'NONE') {
    return res.status(200).json({ success: true, page, limit, total: 0, totalPages: 0, data: [] });
  }

  const baseFilter = {};
  if (instId) baseFilter.institution = instId;
  if (updatedSince) baseFilter.updatedAt = { $gte: updatedSince };

  const [refunds, allBanks] = await Promise.all([
    FeePayment.find({
      ...baseFilter,
      $or: [{ status: 'refunded' }, { refundAmount: { $gt: 0 } }],
    })
      .populate('institution', 'code')
      .populate('bankAccount', 'bankName accountNumber')
      .populate('collectedBy', 'name')
      .lean(),
    BankAccount.find().populate('institutions', 'code').lean(),
  ]);

  const combined = refunds
    .map((r) => {
      const campusCode = r.institution?.code || '';
      const resolvedBank = resolveErpBankDetails(r, campusCode, allBanks);
      const reasonText = r.refundReason || r.remarks || 'Payment refunded';
      const isReversal = reasonText.toLowerCase().includes('manually reversed');

      return {
        adjustmentId: `refund-${r._id}`,
        paymentId: r.receiptNumber || String(r._id),
        type: isReversal ? 'reversal' : 'refund',
        voucherNumber: r.voucherNumber || null,
        studentId: String(r.student || ''),
        campusCode,
        amount: Number(r.refundAmount || r.amount || 0),
        date: (r.refundDate || r.updatedAt) ? new Date(r.refundDate || r.updatedAt).toISOString() : null,
        mode: mapPaymentModeForErp(r.paymentMethod),
        bankName: resolvedBank.bankName,
        bankAccountNumber: resolvedBank.bankAccountNumber,
        bankReference: r.transactionId || r.chequeNumber || null,
        reason: reasonText,
        approvedBy: r.collectedBy?.name || null,
        status: 'active',
        createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : null,
        updatedAt: r.updatedAt ? new Date(r.updatedAt).toISOString() : null,
      };
    })
    .sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));

  const total = combined.length;
  const paged = combined.slice(skip, skip + limit);

  res.status(200).json({
    success: true,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    data: paged,
  });
});

/**
 * @desc    4a. LISTS: Campuses master data
 * @route   GET /api/v1/erp/campuses
 */
const getErpCampuses = asyncHandler(async (req, res) => {
  const institutions = await Institution.find({ isActive: { $ne: false } })
    .select('_id code name type')
    .sort({ code: 1 })
    .lean();

  res.status(200).json({
    success: true,
    total: institutions.length,
    data: institutions.map((i) => ({
      campusId: String(i._id),
      code: i.code,
      name: i.name,
      type: i.type,
    })),
  });
});

/**
 * @desc    4b. LISTS: Fee Heads master data
 * @route   GET /api/v1/erp/fee-heads
 */
const getErpFeeHeads = asyncHandler(async (req, res) => {
  const heads = await FeeHead.find({ isActive: { $ne: false } })
    .populate('institution', 'code name')
    .sort({ priority: 1, name: 1 })
    .lean();

  res.status(200).json({
    success: true,
    total: heads.length,
    data: heads.map((h) => ({
      feeHeadId: String(h._id),
      code: h.glAccount || String(h._id),
      name: h.name,
      accountType: h.accountType,
      campusCode: h.institution?.code || null,
    })),
  });
});

/**
 * @desc    4c. LISTS: Bank Accounts master data
 * @route   GET /api/v1/erp/banks
 */
const getErpBanks = asyncHandler(async (req, res) => {
  const banks = await BankAccount.find({ isActive: { $ne: false } })
    .populate('institutions', 'code name')
    .sort({ bankName: 1 })
    .lean();

  res.status(200).json({
    success: true,
    total: banks.length,
    data: banks.map((b) => ({
      bankId: String(b._id),
      bankName: b.bankName,
      accountNumber: b.accountNumber,
      accountTitle: b.accountTitle,
      branchCode: b.branchCode || null,
      campusCodes: (b.institutions || []).map((inst) => inst.code).filter(Boolean),
    })),
  });
});

/**
 * @desc    4d. LISTS: Students master data
 * @route   GET /api/v1/erp/students
 */
const getErpStudents = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parseErpPagination(req);
  const updatedSince = parseUpdatedSinceDate(req);
  const instId = await resolveErpInstitutionId(req);

  if (instId === 'NONE') {
    return res.status(200).json({ success: true, page, limit, total: 0, totalPages: 0, data: [] });
  }

  const query = {};
  if (instId) query.institution = instId;
  if (updatedSince) query.updatedAt = { $gte: updatedSince };

  const [total, students] = await Promise.all([
    Student.countDocuments(query),
    Student.find(query)
      .populate('institution', 'code name')
      .select('personalDetails.name rollNumber enrollmentNumber status institution createdAt updatedAt')
      .sort({ updatedAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const data = students.map((s) => ({
    studentId: String(s._id),
    name: s.personalDetails?.name || '',
    rollNumber: s.rollNumber || '',
    enrollmentNumber: s.enrollmentNumber || '',
    campusCode: s.institution?.code || '',
    status: s.status === 'enrolled' || s.status === 'active' ? 'active' : 'left',
    rawStatus: s.status,
    createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null,
    updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : null,
  }));

  res.status(200).json({
    success: true,
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    data,
  });
});

/**
 * @desc    5. OPENING BALANCE as of cut-off date
 * @route   GET /api/v1/erp/opening-balances?asOf=YYYY-MM-DD
 */
const getErpOpeningBalances = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parseErpPagination(req);
  const instId = await resolveErpInstitutionId(req);

  if (instId === 'NONE') {
    return res.status(200).json({ success: true, page, limit, total: 0, totalPages: 0, data: [] });
  }

  const asOfDate = req.query.asOf ? new Date(req.query.asOf) : new Date();
  asOfDate.setHours(23, 59, 59, 999);

  const [vouchers, paymentsAsOf] = await Promise.all([
    buildVouchersFromStudentFees({ instId, asOfDate }),
    FeePayment.find({
      ...(instId ? { institution: instId } : {}),
      status: 'completed',
    })
      .populate('institution', 'code')
      .populate('student', 'isActive')
      .select('student institution amount voucherNumber paymentDate createdAt')
      .lean(),
  ]);

  const byStudent = new Map();
  const ensureEntry = (sId, campusCode) => {
    if (!byStudent.has(sId)) {
      byStudent.set(sId, {
        studentId: sId,
        campusCode: campusCode || '',
        balance: 0,
        voucherNumbers: [],
      });
    }
    return byStudent.get(sId);
  };

  // Add all vouchers issued on or before asOfDate (using their billed amount, not today's remainingAmount)
  vouchers.forEach((v) => {
    if (!v.amount || v.amount <= 0) return;
    const entry = ensureEntry(v.studentId, v.campusCode);
    entry.balance += Number(v.amount || 0);
    if (v.voucherNumber) entry.voucherNumbers.push(v.voucherNumber);
  });

  // Subtract only valid payments received on or before asOfDate (using effectiveDate)
  paymentsAsOf.forEach((p) => {
    if (!p.institution?.code || !p.student || p.student.isActive === false) return;
    let effectiveDate = p.paymentDate || p.createdAt;
    if (effectiveDate && new Date(effectiveDate).getFullYear() < 2024 && p.createdAt && new Date(p.createdAt).getFullYear() >= 2025) {
      effectiveDate = p.createdAt;
    }
    if (!effectiveDate || new Date(effectiveDate) > asOfDate) return;

    const sId = String(p.student._id || p.student);
    const entry = ensureEntry(sId, p.institution.code);
    entry.balance -= Number(p.amount || 0);
  });

  const allRows = Array.from(byStudent.values()).filter((r) => Math.abs(r.balance) > 0.01);
  const total = allRows.length;
  const paged = allRows.slice(skip, skip + limit);

  res.status(200).json({
    success: true,
    asOf: asOfDate.toISOString().split('T')[0],
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    data: paged,
  });
});

module.exports = {
  getCollections,
  getCampusBreakdown,
  getDailyCollection,
  getFullSummary,
  getCampusReceivableReport,
  getErpFeeVouchers,
  getErpFeePayments,
  getErpFeeAdjustments,
  getErpCampuses,
  getErpFeeHeads,
  getErpBanks,
  getErpStudents,
  getErpOpeningBalances,
};
