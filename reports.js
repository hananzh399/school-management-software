// **
//  * EDUFLOW PRO - REPORTS & ANALYTICS
//  * Reads the same backend records used by Student Management and Finance
//  * (fee ledgers, expenses, bonuses, fines, attendance marks, and staff
//  * records) and renders period-based charts (Week / Month / Year),
//  * cross-module quick links, class-level breakdowns, and a recent
//  * transactions feed.
//  * No other page's data is modified — this page is read-only.
//  * No report data is written to localStorage.
//  */

let currentTxnFilter = 'all';
let allPeriodTxnRows = []; // full (unsliced) set of transactions for the active period+filter, used by CSV export
let charts = { revExp: null, attendance: null, expenseBreak: null, feeStatus: null, cashFlow: null };

/* ── In-page toast (replaces window.alert) ───────────────────── */
function showReportsToast(message, type = 'info') {
    let container = document.getElementById('reports-toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'reports-toast-container';
        container.className = 'reports-toast-container';
        document.body.appendChild(container);
    }
    const icon = type === 'success' ? 'fa-circle-check' : (type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-info');
    const toast = document.createElement('div');
    toast.className = `reports-toast reports-toast-${type}`;
    toast.innerHTML = `<i class="fas ${icon}"></i><span>${SSX.esc(message)}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

document.addEventListener('DOMContentLoaded', async () => {
    initTheme();
    initSidebar();
    initNavSearch();
    initDate();
    initTxnControls();
    
    await loadReportsDataFromBackend();

    renderReports();               // first paint, no waiting on per-student fines
    initLiveRefresh();

    if (_reportsDataCache.finePhase) {
        await _reportsDataCache.finePhase;
        renderReports();           // refine totals once fines are in
    }
});

/* ============================================
   LIVE REFRESH
   Keeps every figure on this page (stat cards, charts, transactions,
   quick links) accurate without a manual reload: re-pulls the backend
   on an interval, and immediately whenever the tab/window regains focus
   (e.g. coming back from Fees & Finance after recording a payment). A
   simple in-flight guard stops overlapping refreshes from stacking up if
   the network is slow.
   ============================================ */
const REPORTS_REFRESH_INTERVAL_MS = 120000; // 2 min
const REPORTS_MIN_GAP_MS = 20000;           // ignore focus/visibility bursts
let _reportsLastRefresh = Date.now();
let _reportsRefreshInFlight = false;

async function refreshReportsData() {
    if (_reportsRefreshInFlight) return;
    if (Date.now() - _reportsLastRefresh < REPORTS_MIN_GAP_MS) return;
    _reportsRefreshInFlight = true;
    try {
        await loadReportsDataFromBackend();
        renderReports();
        _reportsLastRefresh = Date.now();
        if (_reportsDataCache.finePhase) { await _reportsDataCache.finePhase; renderReports(); }
    } catch (err) {
        console.error('[Reports] Live refresh failed:', err);
    } finally {
        _reportsRefreshInFlight = false;
    }
}

function initLiveRefresh() {
    setInterval(refreshReportsData, REPORTS_REFRESH_INTERVAL_MS);

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') refreshReportsData();
    });

    window.addEventListener('focus', refreshReportsData);
}

/* ============================================
   THEME TOGGLE
   ============================================ */
function initTheme() {
    const root = document.documentElement;
    const readTheme = () => {
        let saved = null;
        try { saved = localStorage.getItem("eduflow-theme"); } catch (e) {}
        return saved === "light" ? "light" : "dark";
    };

    // No toggle on this page: the theme is chosen in Settings > Appearance
    // and shared through the same "eduflow-theme" key as the other pages.
    root.setAttribute("data-theme", readTheme());

    // Follow changes made in Settings while this page is open in another tab.
    window.addEventListener("storage", (e) => {
        if (e.key !== "eduflow-theme") return;
        root.setAttribute("data-theme", readTheme());
        // Re-render so chart colors (read from CSS vars) follow the new theme
        setTimeout(renderReports, 50);
    });
}

/* ============================================
   SIDEBAR TOGGLE
   ============================================ */
function initSidebar() {
    const sidebar = document.getElementById('sidebar');
    const openBtn = document.getElementById('open-sidebar');
    const closeBtn = document.getElementById('close-sidebar');

    const overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay';
    document.body.appendChild(overlay);

    openBtn.addEventListener('click', () => {
        sidebar.classList.add('active');
        overlay.classList.add('active');
    });

    closeBtn.addEventListener('click', closeSidebar);
    overlay.addEventListener('click', closeSidebar);

    function closeSidebar() {
        sidebar.classList.remove('active');
        overlay.classList.remove('active');
    }
}

/* ============================================
   SIDEBAR SEARCH FILTER
   ============================================ */
function initNavSearch() {
    const input = document.getElementById('nav-search');
    if (!input) return;
    const links = document.querySelectorAll('.sidebar-nav .nav-link');

    input.addEventListener('input', () => {
        const q = input.value.trim().toLowerCase();
        links.forEach(link => {
            const label = link.querySelector('span')?.textContent.toLowerCase() || '';
            link.style.display = label.includes(q) ? 'flex' : 'none';
        });
    });
}

/* ============================================
   HEADER DATE
   ============================================ */
function initDate() {
    const dateEl = document.getElementById('header-date');
    const now = new Date();
    const options = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' };
    dateEl.textContent = now.toLocaleDateString('en-US', options);
}

/* ============================================
   TRANSACTIONS: FILTER + EXPORT CONTROLS
   ============================================ */
function initTxnControls() {
    const filterEl = document.getElementById('txn-filter');
    if (filterEl) {
        filterEl.addEventListener('change', () => {
            currentTxnFilter = filterEl.value;
            renderReports();
        });
    }

    const exportBtn = document.getElementById('txn-export-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', exportTransactionsCSV);
    }
}

function exportTransactionsCSV() {
    if (!allPeriodTxnRows.length) {
        showReportsToast('No transactions to export for the current period / filter.', 'info');
        return;
    }
    const header = ['Date', 'Type', 'Description', 'Direction', 'Amount (RS)'];
    const lines = [header.join(',')];
    allPeriodTxnRows.forEach(r => {
        const row = [
            r.date.toLocaleDateString('en-CA'), // YYYY-MM-DD, unambiguous in CSV
            r.typeLabel,
            csvEscape(r.desc),
            r.direction === 'in' ? 'Income' : 'Expense',
            Math.round(r.amount)
        ];
        lines.push(row.join(','));
    });
    const csvContent = lines.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `transactions-${toDateKey(new Date())}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

function csvEscape(str) {
    const s = str == null ? '' : String(str);
    if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}

/* ============================================
   DATA READERS (raw, dated events)
   ============================================ */
let _reportsDataCache = {
    feePayments: [],
    otherExpenses: [],
    otherIncome: [],
    staffBonus: [],
    studentFines: [],
    staffFines: [],
    attendance: {},
    students: [],
    staff: [],
    salaryRecords: [],
    feeStatus: []
};

function _getSchoolId() {
    if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.getCurrentSchool === 'function') {
        const school = window.SoftSchoolAdmin.getCurrentSchool();
        if (school && school.schoolId) return school.schoolId;
    }
    return '';
}

const REPORTS_BACKEND_ORIGIN = 'https://thesoftschool.com';

// MEDIA TOKEN — photos stored as files (photos/uuid.jpg) are shown through
// GET /api/students/{regNo}/photo. An <img> cannot send the login header, so
// the server issues a short-lived, school-bound token that is appended as
// ?mt=… (see SchoolSessionService#issueMediaToken on the backend).
let _reportsMediaToken = '';
async function _reportsRefreshMediaToken() {
    const schoolId = _getSchoolId();
    if (!schoolId) return _reportsMediaToken;
    try {
        const res = await fetch(`${REPORTS_BACKEND_ORIGIN}/api/students/media-token?schoolId=${encodeURIComponent(schoolId)}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        if (data && data.token) _reportsMediaToken = data.token;
    } catch (e) {
        console.warn('[media] token unavailable:', e && e.message ? e.message : e);
    }
    return _reportsMediaToken;
}
setInterval(() => { _reportsRefreshMediaToken(); }, 40 * 60 * 1000);

function _reportsArray(data, keys = []) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return [];
    for (const key of keys) {
        if (Array.isArray(data[key])) return data[key];
    }
    return [];
}

function _reportsStaffArray(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== 'object') return [];
    const result = [];
    ['staff', 'employees', 'members', 'items', 'content', 'data',
        'Teaching', 'Non-Teaching', 'teaching', 'nonTeaching'].forEach(key => {
        if (Array.isArray(data[key])) result.push(...data[key]);
    });
    return result;
}

function _reportsIsActiveStudent(student) {
    const status = String((student && student.status) || '').trim().toLowerCase();
    return !status || status === 'active';
}

function _reportsNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
}

function _reportsMonthKey(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function _reportsMonthKeys(count = 12) {
    const now = new Date();
    return Array.from({ length: count }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
        return _reportsMonthKey(date);
    });
}

function _reportsDate(value, monthKey) {
    const parsed = value ? new Date(value) : new Date(`${monthKey}-01T00:00:00`);
    return Number.isNaN(parsed.getTime())
        ? new Date(`${monthKey}-01T00:00:00`)
        : parsed;
}

const _reportsInFlight = new Map();
const REPORTS_FETCH_TIMEOUT_MS = 15000;

function _reportsGet(path, fallback) {
    // Same request already running (e.g. status-all for the same month asked
    // for twice) → share it instead of hitting the backend again.
    if (_reportsInFlight.has(path)) {
        return _reportsInFlight.get(path).then(v => v === undefined ? fallback : v);
    }
    const p = (async () => {
        const schoolId = _getSchoolId();
        const separator = path.includes('?') ? '&' : '?';
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), REPORTS_FETCH_TIMEOUT_MS);
        try {
            const response = await fetch(
                `${REPORTS_BACKEND_ORIGIN}${path}${separator}schoolId=${encodeURIComponent(schoolId)}`,
                { headers: { 'Content-Type': 'application/json' }, signal: ctrl.signal }
            );
            if (!response.ok) return fallback;
            const text = await response.text();
            return text ? JSON.parse(text) : fallback;
        } catch (error) {
            console.warn(`[Reports] Could not read ${path}:`, error);
            return fallback;
        } finally {
            clearTimeout(timer);
            _reportsInFlight.delete(path);
        }
    })();
    _reportsInFlight.set(path, p);
    return p;
}

/**
 * Net expense means only money that's actually gone out the door. A
 * record counts as paid/disbursed unless it's explicitly flagged
 * otherwise — a `paid: false` boolean, or a status field (status /
 * paymentStatus / paidStatus) that reads as pending/unpaid/due/etc.
 * Records with no such field at all (the common case for the operational
 * expenses & bonus endpoints) are treated as paid, same as before.
 */
function _reportsIsPaidRecord(item) {
    if (!item || typeof item !== 'object') return true;
    if (item.paid === false) return false;
    const status = String(item.status || item.paymentStatus || item.paidStatus || '').trim().toLowerCase();
    if (status && /pending|unpaid|due|outstanding|scheduled|upcoming|unsettled/.test(status)) return false;
    return true;
}

function _reportsEvent(item, monthKey, fallbackLabel) {
    return {
        date: _reportsDate(
            item.date || item.paymentDate || item.payDate || item.paidAt ||
            item.generatedAt || item.createdAt || item.applyDate,
            monthKey
        ),
        amount: _reportsNumber(item.amount || item.netPaid || item.value),
        label: item.label || item.description || item.reason || fallbackLabel
    };
}

function _reportsAttendanceMap(data) {
    const map = {};

    // Ensures every date key has the {presentStudents, totalStudents,
    // presentStaff, totalStaff, hasData} shape getAttendanceForDate() and
    // the trend chart expect, creating it on first touch.
    function bucket(dateKey) {
        if (!map[dateKey]) {
            map[dateKey] = {
                presentStudents: 0, totalStudents: 0,
                presentStaff: 0, totalStaff: 0,
                hasData: false
            };
        }
        return map[dateKey];
    }

    if (Array.isArray(data)) {
        // GET /api/attendance returns the FLAT list of individual
        // member-level rows exactly as POST /api/attendance/save wrote
        // them (one row per student/staff per day — memberType +
        // status), NOT a pre-aggregated per-date summary. Previously this
        // just kept the *last* raw row for each date (overwriting every
        // other member marked that day), so presentStudents/totalStudents/
        // presentStaff/totalStaff were always undefined → 0 and the
        // Reports & Analytics page showed no attendance even though the
        // Dashboard and Attendance pages (which read differently-shaped,
        // already-aggregated endpoints) showed it fine. Aggregate the raw
        // rows into real per-date present/total counts instead.
        data.forEach(record => {
            if (!record || typeof record !== 'object') return;
            const rawDate = record.date || record.dateKey || record.attendanceDate;
            if (!rawDate) return;
            const dateKey = String(rawDate).slice(0, 10);
            const entry = bucket(dateKey);

            const memberType = String(record.memberType || record.type || record.role || '').toUpperCase();
            let status = String(record.status || record.attendanceStatus || '').trim().toLowerCase();
            if (status === 'p') status = 'present';
            else if (status === 'a') status = 'absent';
            else if (status === 'l') status = 'leave';
            const isPresent = status === 'present' || status === 'late';
            // "leave" and "absent" still count the person as marked for
            // the day (part of the total), just not present.
            const isMarked = status === 'present' || status === 'absent' ||
                status === 'leave' || status === 'late';
            if (!isMarked) return;

            if (/STAFF|TEACHER|EMPLOYEE/.test(memberType)) {
                entry.totalStaff++;
                if (isPresent) entry.presentStaff++;
            } else {
                // Default to STUDENT so unlabeled rows still count —
                // every row saved so far has been one or the other.
                entry.totalStudents++;
                if (isPresent) entry.presentStudents++;
            }
            entry.hasData = true;
        });
        return map;
    }

    if (data && typeof data === 'object') {
        const source = data.attendance && typeof data.attendance === 'object'
            ? data.attendance
            : data;
        Object.entries(source).forEach(([key, value]) => {
            if (value && typeof value === 'object' && /^\d{4}-\d{2}-\d{2}/.test(key)) {
                const dateKey = key.slice(0, 10);
                const entry = bucket(dateKey);
                entry.presentStudents = _reportsNumber(value.presentStudents ?? value.studentsPresent);
                entry.totalStudents = _reportsNumber(value.totalStudents ?? value.studentsTotal);
                entry.presentStaff = _reportsNumber(value.presentStaff ?? value.staffPresent ?? value.presentTeachers);
                entry.totalStaff = _reportsNumber(value.totalStaff ?? value.staffTotal);
                entry.hasData = value.hasData !== undefined
                    ? Boolean(value.hasData)
                    : (entry.totalStudents > 0 || entry.totalStaff > 0);
            }
        });
    }
    return map;
}

async function loadReportsDataFromBackend() {
    const months = _reportsMonthKeys();
    _reportsRefreshMediaToken(); // photo URLs need the token; runs in parallel, never blocks
    const [
        studentsData,
        staffData,
        customFeesData,
        staffBonusData,
        staffFinesData,
        expensesData,
        salaryRecordsData,
        staffAdvancesData,
        attendanceData,
        vouchersData,
        statusResponses,
        fineResponses,
        otherIncomeData
    ] = await Promise.all([
        _reportsGet('/api/students', []),
        _reportsGet('/api/staff', []),
        _reportsGet('/api/finance/custom-fees', []),
        _reportsGet('/api/finance/staff-bonus', []),
        _reportsGet('/api/finance/staff-fines', []),
        _reportsGet('/api/finance/expenses', []),
        _reportsGet('/api/finance/salary/records', []),
        _reportsGet('/api/finance/staff-advances', []),
        // BUGFIX — plain GET /api/attendance requires a `date` (it's the
        // single-day dashboard summary endpoint); called without one it
        // always 400'd and this page silently showed an empty Attendance
        // Trend chart / 0% Avg Attendance forever. /api/attendance/all
        // returns every raw attendance row for the school so it can be
        // bucketed into a real 12-month trend below.
        _reportsGet('/api/attendance/all', []),
        _reportsGet('/api/finance/vouchers', []),
        Promise.all(months.map(month =>
            _reportsGet(`/api/finance/status-all/${encodeURIComponent(month)}`, [])
        )),
        Promise.all(months.map(month =>
            _reportsGet(`/api/finance/all-fines/${encodeURIComponent(month)}`, [])
        )),
        _reportsGet('/api/finance/other-income', [])
    ]);

    const students = _reportsArray(studentsData).filter(_reportsIsActiveStudent);
    // Full roster (active + dropped/inactive). Needed for "Students Dropped
    // This Month" — the active-only list above can never contain them.
    const allStudentsFull = _reportsArray(studentsData);
    // BUGFIX — "Reports' Total Revenue drops after deleting a student":
    // _computeExactDashboardTotals() below intentionally mirrors main.js's
    // dashboard math line-for-line, and main.js was fixed to stop scoping
    // Collected/Expected/paid-fine totals to only active students (money
    // already collected/billed this month is a historical fact that must
    // survive a later deletion — see main.js's _dashboardSnapshot()). Feed
    // this same unfiltered roster into the totals call below so Reports'
    // "Total Revenue"/"Total Expense" cards can never drift from the
    // Dashboard's. Every OTHER use of `students` on this page (headcount
    // charts, Pending Fees list, "students added/dropped this month") still
    // correctly uses the active-only roster above.
    const allStudentsForMoneyTotals = _reportsArray(studentsData);
    const statusRows = statusResponses.flatMap((rows, index) =>
        _reportsArray(rows).map(row => ({ ...row, monthKey: row.monthKey || months[index] }))
    );
    const feePayments = statusRows
        .filter(row => _reportsNumber(row.paidAmount) > 0)
        .map(row => ({
            // BUGFIX — Revenue vs Expenses / Net Cash Flow Trend showed the
            // wrong month for real money collected: the backend now stamps
            // lastTransactionDate on every payment (see FinanceController
            // #processPayment), so prefer that real payment timestamp.
            // paymentDate/paidAt/updatedAt never existed on this row type
            // (always fell straight through to createdAt — the date the
            // BILL was generated, not when it was paid), kept here only as
            // harmless fallbacks for older rows saved before this fix.
            date: _reportsDate(
                row.lastTransactionDate || row.paymentDate || row.paidAt || row.updatedAt || row.createdAt,
                row.monthKey
            ),
            amount: _reportsNumber(row.paidAmount),
            label: `Fee payment${row.studentName ? ` · ${row.studentName}` : ''}`
        }));

    const customFees = _reportsArray(customFeesData);
    customFees.forEach(fee => {
        const monthKey = fee.monthKey || _reportsMonthKey();
        const records = Array.isArray(fee.records) ? fee.records : [];
        records.filter(record => record.paid).forEach(record => {
            feePayments.push({
                date: _reportsDate(record.paidAt || record.paymentDate || fee.generatedAt, monthKey),
                amount: _reportsNumber(fee.amount),
                label: fee.feeName || 'Custom fee'
            });
        });
    });

    const studentFines = fineResponses.flatMap((rows, index) =>
        _reportsArray(rows)
            .filter(row => _reportsNumber(row.fineAmount) > 0)
            .map(row => ({
                date: _reportsDate(row.paymentDate || row.updatedAt, months[index]),
                amount: _reportsNumber(row.fineAmount),
                label: row.studentName ? `Student fine · ${row.studentName}` : 'Student fine'
            }))
    );

    _reportsDataCache = {
        feePayments,
        // Net expense only — anything still pending/unpaid is excluded so
        // every chart and total on this page reflects money actually spent.
        otherExpenses: _reportsArray(expensesData).filter(_reportsIsPaidRecord).map(item =>
            _reportsEvent(item, item.monthKey || _reportsMonthKey(), 'Operational expense')
        ),
        otherIncome: _reportsArray(otherIncomeData).map(item =>
            _reportsEvent(item, item.monthKey || _reportsMonthKey(), 'Other income')
        ),
        staffBonus: _reportsArray(staffBonusData).filter(_reportsIsPaidRecord).map(item =>
            _reportsEvent(item, item.monthKey || _reportsMonthKey(), 'Bonus')
        ),
        studentFines,
        staffFines: _reportsArray(staffFinesData).map(item =>
            _reportsEvent(item, item.monthKey || _reportsMonthKey(), 'Staff fine')
        ),
        attendance: _reportsAttendanceMap(attendanceData),
        students,
        staff: _reportsStaffArray(staffData),
        salaryRecords: _reportsArray(salaryRecordsData),
        feeStatus: statusRows,
        allStudents: allStudentsFull
    };

    // FEATURE — Report & Analytics' "Total Revenue" / "Total Expense" stat
    // cards must show the exact same figures as the Dashboard's Total
    // Revenue and Total Net Expenses boxes, not an independently-rounded
    // approximation. This mirrors main.js's calculateFinancials()/
    // _dashboardSnapshot() formula (and its stored "fee month") exactly,
    // using the same raw records and the same
    // per-student fine-details endpoint, so the two pages can never drift
    // apart. See _computeExactDashboardTotals() below.
    const staffForTotals = _reportsStaffArray(staffData);
    const feeMonthKey = _rdFeeMonthFromVouchers(vouchersData);
    const prevFeeMonthKey = _reportsMonthKey(new Date(
        Number(feeMonthKey.slice(0, 4)), Number(feeMonthKey.slice(5, 7)) - 2, 1
    ));
    const rawFinanceData = {
        customFeesRaw: customFeesData,
        staffBonusRaw: staffBonusData,
        staffFinesRaw: staffFinesData,
        expensesRaw: expensesData,
        otherIncomeRaw: otherIncomeData,
        salaryRecordsRaw: salaryRecordsData,
        staffAdvancesRaw: staffAdvancesData
    };

    // Status rows for the 12 months are already downloaded above — reuse
    // them instead of fetching status-all again for the same months.
    const statusByMonth = {};
    months.forEach((m, i) => { statusByMonth[m] = _reportsArray(statusResponses[i]); });

    // PHASE 1 (fast, no per-student requests): totals without the
    // per-student fine-details so the page can paint immediately.
    const quick = await Promise.all([
        _computeExactDashboardTotals(feeMonthKey, allStudentsFull, staffForTotals, rawFinanceData, { statusRows: statusByMonth[feeMonthKey], skipFines: true }),
        _computeExactDashboardTotals(prevFeeMonthKey, allStudentsFull, staffForTotals, rawFinanceData, { statusRows: statusByMonth[prevFeeMonthKey], skipFines: true })
    ]);
    _reportsDataCache.exactTotals = { current: quick[0], previous: quick[1] };
    _reportsDataCache.currentFeeStatusRows = quick[0].statusRows;

    // PHASE 2 (slow, one request per student): fills in paid-fine totals
    // in the background; the caller re-renders when it resolves.
    _reportsDataCache.finePhase = Promise.all([
        _computeExactDashboardTotals(feeMonthKey, allStudentsFull, staffForTotals, rawFinanceData, { statusRows: statusByMonth[feeMonthKey] }),
        _computeExactDashboardTotals(prevFeeMonthKey, allStudentsFull, staffForTotals, rawFinanceData, { statusRows: statusByMonth[prevFeeMonthKey] })
    ]).then(([cur, prev]) => {
        _reportsDataCache.exactTotals = { current: cur, previous: prev };
        _reportsDataCache.currentFeeStatusRows = cur.statusRows;
    }).catch(err => console.warn('[Reports] Fine totals failed:', err));
}

/* ============================================
   EXACT DASHBOARD TOTALS
   Ported line-for-line from main.js's dashboard calculation so the
   Reports "Total Revenue" / "Total Expense" cards can never disagree
   with the Dashboard's "Total Revenue" / "Total Net Expenses" boxes.
   ============================================ */

// Mirrors main.js _dashboardResolveCurrentFeeMonth(): the "current" fee month
// is the stored billing month Manage Finance keeps in the /vouchers list
// (changed only by the "Move to Next Month" button). There is no day-of-month
// rule; the calendar month is only a fallback when nothing is stored yet or
// the request fails.
function _rdFeeMonthFromVouchers(data) {
    const calendarKey = _reportsMonthKey(new Date());
    const list = Array.isArray(data) ? data : _reportsArray(data && data.items);
    const marker = list.find(r => r && r.key === '__FEE_MONTH_STATE__');
    const stored = marker && marker.activeMonthKey ? String(marker.activeMonthKey) : null;
    return (stored && /^\d{4}-\d{2}$/.test(stored)) ? stored : calendarKey;
}

async function _rdResolveFeeMonthKey() {
    const calendarKey = _reportsMonthKey(new Date());
    try {
        const data = await _reportsGet('/api/finance/vouchers', []);
        const list = Array.isArray(data) ? data : _reportsArray(data && data.items);
        const marker = list.find(r => r && r.key === '__FEE_MONTH_STATE__');
        const stored = marker && marker.activeMonthKey ? String(marker.activeMonthKey) : null;
        return (stored && /^\d{4}-\d{2}$/.test(stored)) ? stored : calendarKey;
    } catch (e) {
        return calendarKey;
    }
}

function _rdPaidFine(fine) {
    const status = String(fine && (fine.paymentStatus ?? fine.status) || '').toLowerCase();
    return status === 'paid' || status === 'settled';
}

const _rdFineCache = new Map(); // monthKey -> { at, records }
const RD_FINE_CACHE_MS = 5 * 60 * 1000;
const RD_FINE_CONCURRENCY = 8;

async function _rdFineRecords(students, monthKey) {
    const cached = _rdFineCache.get(monthKey);
    if (cached && Date.now() - cached.at < RD_FINE_CACHE_MS) return cached.records;

    const records = [];
    const ids = students.map(s => s.regNo || s.id).filter(Boolean);
    let next = 0;
    // Small worker pool instead of firing hundreds of requests at once.
    const worker = async () => {
        while (next < ids.length) {
            const id = ids[next++];
            const data = await _reportsGet(
                `/api/finance/fine-details/${encodeURIComponent(id)}/${encodeURIComponent(monthKey)}`, []
            );
            if (Array.isArray(data)) records.push(...data);
        }
    };
    await Promise.all(Array.from({ length: Math.min(RD_FINE_CONCURRENCY, ids.length) }, worker));
    _rdFineCache.set(monthKey, { at: Date.now(), records });
    return records;
}

function _rdCustomFeesCollected(customFees, monthKey) {
    return _reportsArray(customFees).reduce((total, fee) => {
        if (fee.monthKey && fee.monthKey !== monthKey) return total;
        const records = Array.isArray(fee.records) ? fee.records : [];
        return total + records.filter(record => record.paid).length * _reportsNumber(fee.amount);
    }, 0);
}

function _rdMonthFilteredAmount(items, monthKey) {
    return _reportsArray(items).reduce((total, item) => {
        if (item.monthKey && item.monthKey !== monthKey) return total;
        return total + _reportsNumber(item.amount ?? item.netPaid ?? item.value);
    }, 0);
}

function _rdSalaryPaid(salaryRecords, staffAdvances, monthKey) {
    const paidFromPayroll = _reportsArray(salaryRecords)
        .filter(row => !row.monthKey || row.monthKey === monthKey)
        .reduce((total, row) => total + _reportsNumber(row.netPaid ?? row.baseSalary ?? row.amount), 0);
    const advance = _reportsArray(staffAdvances)
        .filter(item => !item.monthKey || item.monthKey === monthKey)
        .filter(item => String(item.paymentStatus || '').toLowerCase() !== 'settled')
        .reduce((total, item) => total + _reportsNumber(item.amount), 0);
    return paidFromPayroll + advance;
}

async function _computeExactDashboardTotals(monthKey, moneyStudents, staff, raw, opts = {}) {
    const statusRows = opts.statusRows
        ? opts.statusRows
        : await _reportsGet(`/api/finance/status-all/${encodeURIComponent(monthKey)}`, []);
    const statusByStudent = new Map(_reportsArray(statusRows)
        .filter(row => row && row.regNo)
        .map(row => [String(row.regNo), row]));
    // moneyStudents is the FULL roster (active + dropped/graduated) — see
    // the BUGFIX note where this is called. Collected/fine/admission totals
    // are historical facts of the month and must include students who were
    // later removed from the active roster.
    const collected = moneyStudents.reduce((total, student) => {
        const row = statusByStudent.get(String(student.regNo || student.id || ''));
        return total + _reportsNumber(row && row.paidAmount);
    }, 0);

    const fineRecords = opts.skipFines
        ? (_rdFineCache.get(monthKey) ? _rdFineCache.get(monthKey).records : [])
        : await _rdFineRecords(moneyStudents, monthKey);
    const studentFinesTotal = fineRecords.filter(_rdPaidFine)
        .reduce((total, fine) => total + _reportsNumber(fine.amount), 0);

    const staffFineTotal = _reportsArray(raw.staffFinesRaw)
        .filter(item => !item.monthKey || item.monthKey === monthKey)
        .reduce((total, item) => total + _reportsNumber(item.amount), 0);
    const teacherAbsenceTotal = staff.reduce((total, member) => total + _reportsNumber(member.fines), 0);
    const admissionFeesTotal = moneyStudents.reduce((total, student) => total + _reportsNumber(student.admissionFee), 0);
    const customFeesTotal = _rdCustomFeesCollected(raw.customFeesRaw, monthKey);

    const totalRevenue = collected + studentFinesTotal + staffFineTotal
        + teacherAbsenceTotal + admissionFeesTotal + customFeesTotal
        + _rdMonthFilteredAmount(raw.otherIncomeRaw, monthKey);

    const paidSalaries = _rdSalaryPaid(raw.salaryRecordsRaw, raw.staffAdvancesRaw, monthKey);
    const staffBonusTotal = _rdMonthFilteredAmount(raw.staffBonusRaw, monthKey);
    const otherExpensesTotal = _rdMonthFilteredAmount(raw.expensesRaw, monthKey);
    const totalNetExpenses = paidSalaries + staffBonusTotal + otherExpensesTotal;

    return { totalRevenue, totalNetExpenses, statusRows: _reportsArray(statusRows) };
}

function getAllFeePayments() {
    return (_reportsDataCache.feePayments || []).map(p => ({
        date: new Date(p.date), amount: Number(p.amount) || 0, label: p.label || 'Fee payment'
    })).filter(p => !isNaN(p.date));
}

function getAllOtherExpenses() {
    return (_reportsDataCache.otherExpenses || []).map(e => ({
        date: new Date(e.date), amount: Number(e.amount) || 0, label: e.label || 'Operational expense'
    })).filter(e => !isNaN(e.date));
}

function getAllOtherIncome() {
    return (_reportsDataCache.otherIncome || []).map(e => ({
        date: new Date(e.date), amount: Number(e.amount) || 0, label: e.label || 'Other income'
    })).filter(e => !isNaN(e.date));
}

function getAllStaffBonus() {
    return (_reportsDataCache.staffBonus || []).map(b => ({
        date: new Date(b.date), amount: Number(b.amount) || 0, label: b.label || 'Bonus'
    })).filter(b => !isNaN(b.date));
}

function getAllStudentFines() {
    return (_reportsDataCache.studentFines || []).map(f => ({
        date: new Date(f.date), amount: Number(f.amount) || 0, label: f.label || 'Student fine'
    })).filter(f => !isNaN(f.date));
}

function getAllStaffFines() {
    return (_reportsDataCache.staffFines || []).map(f => ({
        date: new Date(f.date), amount: Number(f.amount) || 0, label: f.label || 'Staff fine'
    })).filter(f => !isNaN(f.date));
}

/**
 * Actual, applied salary payments — one event per salary record that was
 * really paid (i.e. exists in /api/finance/salary/records), dated to when
 * it was paid. This replaces the old "monthly payroll ÷ 30 × days in
 * bucket" estimate: that proration counted a full month of salary as an
 * expense in every period even when nothing had actually been paid yet,
 * and double-counted once real payments started coming in. Using the
 * dated records means the period charts only ever show expense that was
 * genuinely applied, exactly like bonuses and operational expenses already do.
 */
function getAllSalaryEvents() {
    return (_reportsDataCache.salaryRecords || []).map(row => ({
        date: _reportsDate(
            row.date || row.paymentDate || row.payDate || row.paidAt || row.generatedAt || row.createdAt,
            row.monthKey || row.month || _reportsMonthKey()
        ),
        amount: _reportsNumber(row.netPaid || row.baseSalary || row.amount),
        label: row.staffName ? `Salary paid · ${row.staffName}` : 'Staff salary'
    })).filter(e => !isNaN(e.date));
}

/* ============================================
   ATTENDANCE READER (per calendar date)
   ============================================ */
function getAttendanceForDate(dateKey) {
    if (_reportsDataCache.attendance && _reportsDataCache.attendance[dateKey]) {
        return _reportsDataCache.attendance[dateKey];
    }
    return { presentStudents: 0, totalStudents: 0, presentStaff: 0, totalStaff: 0, hasData: false };
}

/* ============================================
   PERIOD BUCKETS (calendar-accurate)
   ============================================ */
function toDateKey(d) {
    // LOCAL date (not toISOString/UTC) so attendance for a given day lands on
    // that same day — in UTC+5 the UTC key was one day behind.
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Builds `count` calendar-month buckets, oldest first, ending at the
 * current month — e.g. for count=12 that's this month plus the 11 before
 * it. Every chart on this page (Revenue vs Expenses, Attendance Trend,
 * Net Cash Flow Trend) is driven off this same list so they always agree
 * on which months are being shown. The last bucket doubles as "this
 * month" for the stat-pill totals, and the second-to-last as "last
 * month" for their trend badges — there's no separate week/day view
 * anymore, everything on this page is monthly.
 */
/**
 * Builds 12 calendar-month buckets for one calendar year, Jan through
 * Dec — defaults to the current year. Every chart on this page (Revenue
 * vs Expenses, Attendance Trend, Net Cash Flow Trend) is driven off this
 * same list so they always agree on which months are being shown. Months
 * later than the current one will simply have no data yet.
 */
function getMonthlyBuckets(year = new Date().getFullYear()) {
    const buckets = [];
    for (let month = 0; month < 12; month++) {
        const start = new Date(year, month, 1);
        const end = new Date(year, month + 1, 0, 23, 59, 59, 999);
        const days = [];
        for (let day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) days.push(new Date(day));
        buckets.push({
            label: start.toLocaleDateString('en-US', { month: 'short' }),
            start, end, days
        });
    }
    return buckets;
}

/**
 * Returns the immediately-preceding period of equal length, used for
 * period-over-period trend comparisons (e.g. this week vs last week).
 */
function getPreviousRange(periodStart, periodEnd) {
    const durationMs = periodEnd.getTime() - periodStart.getTime() + 1;
    const prevEnd = new Date(periodStart.getTime() - 1);
    const prevStart = new Date(periodStart.getTime() - durationMs);
    return { start: prevStart, end: prevEnd };
}

function sumInRange(events, start, end) {
    return events.reduce((sum, e) => (e.date >= start && e.date <= end) ? sum + e.amount : sum, 0);
}

function countDaysInRange(start, end) {
    return Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
}

/* ============================================
   THEME-AWARE COLOR HELPER
   ============================================ */
function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/* ============================================
   CHART RENDER SAFETY WRAPPER
   Prevents one bad chart (bad data, DOM not ready, etc.) from throwing
   and silently skipping every chart rendered after it. Also surfaces a
   visible message — instead of a blank canvas — if Chart.js itself
   never loaded (e.g. CDN blocked by network/ad-blocker).
   ============================================ */
let chartLibWarningShown = false;
function safeRenderChart(name, fn) {
    if (typeof Chart === 'undefined') {
        console.error(`[Reports] Chart.js is not loaded — cannot render "${name}".`);
        if (!chartLibWarningShown) {
            chartLibWarningShown = true;
            document.querySelectorAll('.chart-wrap').forEach(wrap => {
                if (wrap.querySelector('canvas')) {
                    const warn = document.createElement('p');
                    warn.className = 'chart-empty-note';
                    warn.style.display = 'block';
                    warn.textContent = 'Charts failed to load (Chart.js did not load — check your network/ad-blocker and refresh).';
                    wrap.after(warn);
                }
            });
        }
        return;
    }
    try {
        fn();
    } catch (err) {
        console.error(`[Reports] Failed to render chart "${name}":`, err);
    }
}

function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
}

/* ============================================
   TREND BADGE HELPER
   goodDirection: 'up' (higher = better, e.g. revenue) or 'down' (lower = better, e.g. expenses)
   ============================================ */
function renderTrendBadge(elId, current, previous, goodDirection) {
    const el = document.getElementById(elId);
    if (!el) return;

    if (previous <= 0 && current <= 0) { el.textContent = ''; el.className = 'stat-pill-trend'; return; }
    if (previous <= 0 && current > 0) {
        el.innerHTML = '<i class="fas fa-arrow-up"></i> New';
        el.className = 'stat-pill-trend ' + (goodDirection === 'up' ? 'trend-up' : 'trend-down');
        return;
    }

    const pctChange = ((current - previous) / Math.abs(previous)) * 100;
    const rounded = Math.round(Math.abs(pctChange));
    const increased = pctChange > 0.5;
    const decreased = pctChange < -0.5;

    if (!increased && !decreased) {
        el.innerHTML = '<i class="fas fa-minus"></i> Flat';
        el.className = 'stat-pill-trend trend-flat';
        return;
    }

    const isGood = (increased && goodDirection === 'up') || (decreased && goodDirection === 'down');
    el.innerHTML = `<i class="fas fa-arrow-${increased ? 'up' : 'down'}"></i> ${rounded}%`;
    el.className = 'stat-pill-trend ' + (isGood ? 'trend-up' : 'trend-down');
}

/* ============================================
   MAIN RENDER
   ============================================ */
function renderReports() {
    // One shared bucket list (Jan → Dec of the current year) drives every
    // trend chart, so they're always looking at the same months. "This
    // month" and "last month" (used for the stat-pill totals and their
    // trend badges) are picked out by the current calendar month index,
    // since December — not necessarily today's month — is always last.
    const buckets = getMonthlyBuckets();
    const now = new Date();
    const currentMonthIdx = now.getMonth();
    const currentBucket = buckets[currentMonthIdx];
    const prevBucket = currentMonthIdx > 0 ? buckets[currentMonthIdx - 1] : null;
    const periodStart = currentBucket.start;
    const periodEnd = currentBucket.end;
    const prevRange = prevBucket
        ? { start: prevBucket.start, end: prevBucket.end }
        : getPreviousRange(periodStart, periodEnd);

    const labelEl = document.getElementById('period-range-label');
    if (labelEl) {
        labelEl.textContent = '· ' + periodStart.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }

    const feePayments = getAllFeePayments();
    const otherExpenses = getAllOtherExpenses();
    const otherIncome = getAllOtherIncome();
    const staffBonus = getAllStaffBonus();
    const studentFines = getAllStudentFines();
    const staffFines = getAllStaffFines();
    const salaryEvents = getAllSalaryEvents();

    // ---------- Staff payroll (loaded from the Staff API) ----------
    const staff = Array.isArray(_reportsDataCache.staff) ? _reportsDataCache.staff : [];
    const teaching = staff.filter(member => {
        const category = String(member.category || member.staffCategory || member.type || '').toLowerCase();
        return !/non[\s-]*teach|support|admin|office/.test(category);
    });
    const nonTeaching = staff.filter(member => {
        const category = String(member.category || member.staffCategory || member.type || '').toLowerCase();
        return /non[\s-]*teach|support|admin|office/.test(category);
    });
    const salaryRows = Array.isArray(_reportsDataCache.salaryRecords)
        ? _reportsDataCache.salaryRecords
        : [];
    const totalSalaries = salaryRows.length
        ? salaryRows.reduce((total, row) => total + _reportsNumber(row.netPaid || row.baseSalary || row.amount), 0)
        : staff.reduce((total, member) => total + _reportsNumber(member.salary), 0);

    // ---------- Monthly revenue / net-expense series (last 12 months) ----------
    // "Expense" here is *net* expense — salary, bonus & operational costs
    // that were actually paid/disbursed (otherExpenses/staffBonus are
    // already filtered to paid-only records when loaded from the backend,
    // and salaryEvents only ever contains records that were really paid) —
    // nothing pending/unpaid, estimated, or prorated. totalSalaries above
    // (whole payroll figure) is still used for the Expense Breakdown donut
    // and Payroll Snapshot, which are explicitly labeled as whole-of-record,
    // not month totals.
    const revenueSeries = buckets.map(b =>
        sumInRange(feePayments, b.start, b.end) +
        sumInRange(otherIncome, b.start, b.end) +
        sumInRange(studentFines, b.start, b.end) +
        sumInRange(staffFines, b.start, b.end)
    );
    const expenseSeries = buckets.map(b =>
        sumInRange(otherExpenses, b.start, b.end) +
        sumInRange(staffBonus, b.start, b.end) +
        sumInRange(salaryEvents, b.start, b.end)
    );

    // ---------- This month / last month totals — EXACT dashboard figures ----------
    // Pulled from _computeExactDashboardTotals() (computed once in
    // loadReportsDataFromBackend), which mirrors the Dashboard's Total
    // Revenue / Total Net Expenses formula exactly. The 12-month
    // revenueSeries/expenseSeries above stay in use for the Revenue vs
    // Expenses and Net Cash Flow trend charts (they need a full year, and
    // small definitional differences there don't affect a single card),
    // but the stat cards themselves now always match the Dashboard.
    const exactTotals = _reportsDataCache.exactTotals || { current: { totalRevenue: 0, totalNetExpenses: 0 }, previous: { totalRevenue: 0, totalNetExpenses: 0 } };
    const periodRevenue = exactTotals.current.totalRevenue;
    const periodExpense = exactTotals.current.totalNetExpenses;
    const netFlow = periodRevenue - periodExpense;

    const prevRevenue = exactTotals.previous.totalRevenue;
    const prevExpense = exactTotals.previous.totalNetExpenses;
    const prevNetFlow = prevRevenue - prevExpense;

    // Totals across the full 12-month window, used to decide whether the
    // Revenue vs Expenses / Net Cash Flow Trend charts have anything to show.
    const totalRevenueAllMonths = revenueSeries.reduce((a, b) => a + b, 0);
    const totalExpenseAllMonths = expenseSeries.reduce((a, b) => a + b, 0);

    setText('rp-total-revenue', 'RS ' + Math.round(periodRevenue).toLocaleString());
    setText('rp-total-expense', 'RS ' + Math.round(periodExpense).toLocaleString());
    setText('rp-net-flow', 'RS ' + Math.round(netFlow).toLocaleString());

    const netFlowEl = document.getElementById('rp-net-flow');
    if (netFlowEl) netFlowEl.style.color = netFlow >= 0 ? '#10b981' : '#ef4444';

    renderTrendBadge('rp-revenue-trend', periodRevenue, prevRevenue, 'up');
    renderTrendBadge('rp-expense-trend', periodExpense, prevExpense, 'down');
    renderTrendBadge('rp-netflow-trend', netFlow, prevNetFlow, 'up');

    const trendBadge = document.getElementById('rp-trend-badge');
    if (trendBadge) {
        const hasActivity = periodRevenue > 0 || periodExpense > 0;
        trendBadge.className = hasActivity ? 'trend up' : 'trend neutral';
        trendBadge.innerHTML = hasActivity
            ? '<i class="fas fa-circle" style="font-size:7px;"></i> Live'
            : '<i class="fas fa-circle" style="font-size:7px;"></i> No activity yet';
    }

    // ---------- Attendance series (recalculated every month) ----------
    // One average student/staff attendance % per month across the same
    // 12-month window as the other trend charts.
    const attendanceStudentSeries = [];
    const attendanceStaffSeries = [];
    let attendanceHasAnyData = false;

    buckets.forEach(b => {
        let sPresent = 0, sTotal = 0, stPresent = 0, stTotal = 0;
        b.days.forEach(day => {
            const rec = getAttendanceForDate(toDateKey(day));
            if (rec.hasData) attendanceHasAnyData = true;
            sPresent += rec.presentStudents; sTotal += rec.totalStudents;
            stPresent += rec.presentStaff; stTotal += rec.totalStaff;
        });
        attendanceStudentSeries.push(sTotal > 0 ? Math.round((sPresent / sTotal) * 100) : null);
        attendanceStaffSeries.push(stTotal > 0 ? Math.round((stPresent / stTotal) * 100) : null);
    });

    // "Avg Attendance" stat pill = this month; its trend badge compares
    // against last month — both are just the series' last two points.
    function overallPct(studentPct, staffPct) {
        const parts = [studentPct, staffPct].filter(v => v !== null);
        return parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0;
    }
    const avgOverall = overallPct(attendanceStudentSeries[currentMonthIdx], attendanceStaffSeries[currentMonthIdx]);
    const prevAvgOverall = currentMonthIdx > 0 ? overallPct(attendanceStudentSeries[currentMonthIdx - 1], attendanceStaffSeries[currentMonthIdx - 1]) : 0;

    const thisMonthHasAtt = attendanceStudentSeries[currentMonthIdx] !== null || attendanceStaffSeries[currentMonthIdx] !== null;
    setText('rp-avg-attendance', thisMonthHasAtt ? avgOverall + '%' : '—');
    renderTrendBadge('rp-attendance-trend', avgOverall, prevAvgOverall, 'up');

    // ---------- Expense breakdown (whole-of-record totals, matches Fees & Finance) ----------
    const totalBonusAll = staffBonus.reduce((s, b) => s + b.amount, 0);
    const totalOtherAll = otherExpenses.reduce((s, e) => s + e.amount, 0);

    // ---------- Fee collection status (current billing month, matches Manage Finance) ----------
    // FEATURE — this used to sum each student's raw standardFee+transportFee
    // (ignoring discounts) against their lifetime feePayments total, so a
    // student who'd already paid in full — especially with a discount
    // applied — could still show up as "pending" forever. It now reads the
    // same netPayable/paidAmount fee-status rows Manage Finance itself uses
    // to mark a student Paid, for the current fee month, so this chart and
    // "Top Pending Fees" below can never disagree with what's actually been
    // collected.
    const students = Array.isArray(_reportsDataCache.students)
        ? _reportsDataCache.students
        : [];
    const currentStatusRows = _reportsDataCache.currentFeeStatusRows || [];
    const currentStatusByStudent = new Map(currentStatusRows
        .filter(row => row && row.regNo)
        .map(row => [String(row.regNo), row]));
    let expected = 0, collected = 0;
    students.forEach(s => {
        const row = currentStatusByStudent.get(String(s.regNo || s.id || ''));
        if (!row) return; // not billed for the current month yet
        expected += _reportsNumber(row.netPayable);
        collected += _reportsNumber(row.paidAmount);
    });
    const pending = Math.max(0, expected - collected);

    // ---------- Render core charts ----------
    // Each call is isolated: if one chart throws (bad data, DOM timing, etc.)
    // it's logged and skipped instead of silently halting every chart after it.
    safeRenderChart('Revenue vs Expenses', () => renderRevExpChart(buckets.map(b => b.label), revenueSeries, expenseSeries));
    safeRenderChart('Attendance Trend', () => renderAttendanceChart(buckets.map(b => b.label), attendanceStudentSeries, attendanceStaffSeries));
    safeRenderChart('Expense Breakdown', () => renderExpenseBreakdown(totalSalaries, totalBonusAll, totalOtherAll));
    safeRenderChart('Fee Collection Status', () => renderFeeStatus(collected, pending));

    document.getElementById('chart-revenue-expense-empty').style.display =
        (totalRevenueAllMonths === 0 && totalExpenseAllMonths === 0) ? 'block' : 'none';
    document.getElementById('chart-attendance-trend-empty').style.display =
        attendanceHasAnyData ? 'none' : 'block';

    // ---------- Net Cash Flow Trend ----------
    const netSeries = revenueSeries.map((r, i) => r - expenseSeries[i]);
    safeRenderChart('Net Cash Flow Trend', () => renderCashFlowTrend(buckets.map(b => b.label), netSeries));
    document.getElementById('chart-cash-flow-trend-empty').style.display =
        (totalRevenueAllMonths === 0 && totalExpenseAllMonths === 0) ? 'block' : 'none';

    const cashflowBadge = document.getElementById('rp-cashflow-badge');
    if (cashflowBadge) {
        if (periodRevenue === 0 && periodExpense === 0) {
            cashflowBadge.className = 'trend neutral';
            cashflowBadge.innerHTML = '<i class="fas fa-circle" style="font-size:7px;"></i> No activity yet';
        } else if (netFlow >= 0) {
            cashflowBadge.className = 'trend up';
            cashflowBadge.innerHTML = '<i class="fas fa-arrow-up"></i> Surplus';
        } else {
            cashflowBadge.className = 'trend down';
            cashflowBadge.innerHTML = '<i class="fas fa-arrow-down"></i> Deficit';
        }
    }

    // ---------- Top Pending Fees ----------
    renderPendingFees(students);

    // ---------- Payroll snapshot ----------
    const periodBonus = sumInRange(staffBonus, periodStart, periodEnd);
    setText('pr-teaching-count', teaching.length);
    setText('pr-nonteaching-count', nonTeaching.length);
    setText('pr-monthly-payroll', 'RS ' + Math.round(totalSalaries).toLocaleString());
    setText('pr-period-bonus', 'RS ' + Math.round(periodBonus).toLocaleString());

    // ---------- Quick links row ----------
    renderQuickLinks(students);

    // ---------- Transactions table ----------
    renderTransactions(feePayments, otherExpenses, staffBonus, studentFines, staffFines, salaryEvents, periodStart, periodEnd, otherIncome);
}

/* ============================================
   CHART THEME
   A palette derived from the app's own brand teal (#17716A)
   instead of generic off-the-shelf chart colors, plus shared
   gradient/tooltip helpers so every chart feels like one system.
   ============================================ */
const CHART_PALETTE = {
    teal: '#17716A',       // brand primary — revenue, collected, present
    tealLight: '#2dd4bf',  // brand accent — highlights, secondary teal series
    rose: '#f43f5e',       // expenses, pending-negative
    amber: '#f59e0b',      // staff / bonuses
    indigo: '#6366f1',     // tertiary contrast series
    slate: '#94a3b8'       // neutral / empty state
};

function chartTheme() {
    return {
        grid: cssVar('--border-subtle') || 'rgba(255,255,255,0.06)',
        text: cssVar('--text-secondary') || '#8892a8',
        cardBg: cssVar('--bg-card') || '#161b22',
        textPrimary: cssVar('--text-primary') || '#e6edf3'
    };
}

function hexToRgba(hex, alpha) {
    const h = hex.replace('#', '');
    const r = parseInt(h.substring(0, 2), 16), g = parseInt(h.substring(2, 4), 16), b = parseInt(h.substring(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Vertical gradient for bar fills — solid at top, fading toward the baseline. */
function barGradient(color) {
    return (context) => {
        const { chart } = context;
        const { ctx, chartArea } = chart;
        if (!chartArea) return hexToRgba(color, 0.85);
        const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        gradient.addColorStop(0, hexToRgba(color, 0.95));
        gradient.addColorStop(1, hexToRgba(color, 0.55));
        return gradient;
    };
}

/** Soft vertical gradient for line-chart area fills. */
function lineFillGradient(color) {
    return (context) => {
        const { chart } = context;
        const { ctx, chartArea } = chart;
        if (!chartArea) return hexToRgba(color, 0.15);
        const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
        gradient.addColorStop(0, hexToRgba(color, 0.32));
        gradient.addColorStop(1, hexToRgba(color, 0.02));
        return gradient;
    };
}

/** Shared tooltip look — rounded card, brand accent border, point-style swatches. */
function tooltipStyle(theme) {
    return {
        enabled: true,
        backgroundColor: theme.cardBg,
        titleColor: theme.textPrimary,
        bodyColor: theme.text,
        borderColor: hexToRgba(CHART_PALETTE.teal, 0.4),
        borderWidth: 1,
        cornerRadius: 10,
        padding: 10,
        boxPadding: 4,
        displayColors: true,
        usePointStyle: true,
        titleFont: { family: 'Inter', size: 12, weight: '700' },
        bodyFont: { family: 'Inter', size: 12, weight: '600' }
    };
}

/** Draws a total value + label centered inside a doughnut's cutout. */
function centerTextPlugin(getLines) {
    return {
        id: 'centerText',
        afterDraw(chart) {
            const { ctx, chartArea } = chart;
            if (!chartArea) return;
            const lines = getLines();
            if (!lines) return;
            const cx = (chartArea.left + chartArea.right) / 2;
            const cy = (chartArea.top + chartArea.bottom) / 2;
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = lines.valueColor;
            ctx.font = "800 17px Inter, sans-serif";
            ctx.fillText(lines.value, cx, cy - 9);
            ctx.fillStyle = lines.labelColor;
            ctx.font = "600 10px Inter, sans-serif";
            ctx.fillText(lines.label, cx, cy + 11);
            ctx.restore();
        }
    };
}

/* ============================================
   CHART: Revenue vs Expenses (bar)
   ============================================ */
function renderRevExpChart(labels, revenue, expense) {
    const ctx = document.getElementById('chart-revenue-expense');
    if (!ctx || typeof Chart === 'undefined') return;

    const theme = chartTheme();

    if (charts.revExp) charts.revExp.destroy();
    charts.revExp = new Chart(ctx, {
        type: 'bar',
        data: {
            labels,
            datasets: [
                { label: 'Revenue', data: revenue, backgroundColor: barGradient(CHART_PALETTE.teal), borderRadius: 8, borderSkipped: false, maxBarThickness: 30, categoryPercentage: 0.62, barPercentage: 0.9 },
                { label: 'Expenses', data: expense, backgroundColor: barGradient(CHART_PALETTE.rose), borderRadius: 8, borderSkipped: false, maxBarThickness: 30, categoryPercentage: 0.62, barPercentage: 0.9 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 650, easing: 'easeOutQuart' },
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { labels: { color: theme.text, font: { family: 'Inter', size: 11.5, weight: '600' }, usePointStyle: true, pointStyle: 'circle', padding: 16 } },
                tooltip: { ...tooltipStyle(theme), callbacks: { label: (c) => ` ${c.dataset.label}: RS ${Math.round(c.parsed.y).toLocaleString()}` } }
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: theme.text, font: { size: 11 } } },
                y: { grid: { color: theme.grid }, border: { display: false }, ticks: { color: theme.text, font: { size: 11 }, callback: v => v >= 1000 ? (v / 1000) + 'k' : v } }
            }
        }
    });
}

/* ============================================
   CHART: Attendance Trend (line)
   ============================================ */
function renderAttendanceChart(labels, studentPct, staffPct) {
    const ctx = document.getElementById('chart-attendance-trend');
    if (!ctx || typeof Chart === 'undefined') return;

    const theme = chartTheme();

    if (charts.attendance) charts.attendance.destroy();
    charts.attendance = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [
                {
                    label: 'Students', data: studentPct, borderColor: CHART_PALETTE.teal, borderWidth: 2.5,
                    backgroundColor: lineFillGradient(CHART_PALETTE.teal), fill: true, tension: 0.4,
                    spanGaps: true, pointRadius: 3, pointHoverRadius: 6, pointBackgroundColor: theme.cardBg,
                    pointBorderColor: CHART_PALETTE.teal, pointBorderWidth: 2
                },
                {
                    label: 'Staff', data: staffPct, borderColor: CHART_PALETTE.amber, borderWidth: 2.5,
                    backgroundColor: lineFillGradient(CHART_PALETTE.amber), fill: true, tension: 0.4,
                    spanGaps: true, pointRadius: 3, pointHoverRadius: 6, pointBackgroundColor: theme.cardBg,
                    pointBorderColor: CHART_PALETTE.amber, pointBorderWidth: 2
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 650, easing: 'easeOutQuart' },
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { labels: { color: theme.text, font: { family: 'Inter', size: 11.5, weight: '600' }, usePointStyle: true, pointStyle: 'circle', padding: 16 } },
                tooltip: { ...tooltipStyle(theme), callbacks: { label: (c) => ` ${c.dataset.label}: ${c.parsed.y === null ? 'No data' : c.parsed.y + '%'}` } }
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: theme.text, font: { size: 11 } } },
                y: { min: 0, max: 100, grid: { color: theme.grid }, border: { display: false }, ticks: { color: theme.text, font: { size: 11 }, callback: v => v + '%' } }
            }
        }
    });
}

/* ============================================
   CHART: Net Cash Flow Trend (line, surplus/deficit aware)
   Plots revenue-minus-expense per bucket so admins can see at a glance
   which weeks/days ran a surplus vs a deficit, not just the period total.
   ============================================ */
function renderCashFlowTrend(labels, netSeries) {
    const ctx = document.getElementById('chart-cash-flow-trend');
    if (!ctx || typeof Chart === 'undefined') return;

    const theme = chartTheme();
    const teal = CHART_PALETTE.teal;
    const rose = CHART_PALETTE.rose;

    if (charts.cashFlow) charts.cashFlow.destroy();
    charts.cashFlow = new Chart(ctx, {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Net Cash Flow',
                data: netSeries,
                borderWidth: 2.5,
                fill: true,
                tension: 0.35,
                backgroundColor: lineFillGradient(teal),
                pointRadius: 4,
                pointHoverRadius: 6,
                pointBorderWidth: 2,
                pointBorderColor: theme.cardBg,
                pointBackgroundColor: netSeries.map(v => v >= 0 ? teal : rose),
                segment: {
                    borderColor: (segCtx) => (segCtx.p0.parsed.y < 0 || segCtx.p1.parsed.y < 0) ? rose : teal
                }
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: { duration: 650, easing: 'easeOutQuart' },
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    ...tooltipStyle(theme),
                    callbacks: {
                        label: (c) => ` ${c.parsed.y >= 0 ? 'Surplus' : 'Deficit'}: RS ${Math.abs(Math.round(c.parsed.y)).toLocaleString()}`
                    }
                }
            },
            scales: {
                x: { grid: { display: false }, ticks: { color: theme.text, font: { size: 11 } } },
                y: {
                    grid: { color: theme.grid }, border: { display: false },
                    ticks: {
                        color: theme.text, font: { size: 11 },
                        callback: v => (v < 0 ? '−' : '') + 'RS ' + (Math.abs(v) >= 1000 ? Math.round(Math.abs(v) / 1000) + 'k' : Math.round(Math.abs(v)))
                    }
                }
            }
        },
        plugins: [{
            id: 'zeroLine',
            afterDraw(chart) {
                const { ctx: c, chartArea, scales } = chart;
                if (!chartArea) return;
                const y0 = scales.y.getPixelForValue(0);
                c.save();
                c.strokeStyle = theme.grid;
                c.setLineDash([4, 4]);
                c.lineWidth = 1;
                c.beginPath();
                c.moveTo(chartArea.left, y0);
                c.lineTo(chartArea.right, y0);
                c.stroke();
                c.restore();
            }
        }]
    });
}

/* ============================================
   CHART: Expense Breakdown (donut)
   ============================================ */
function renderExpenseBreakdown(salaries, bonus, other) {
    const ctx = document.getElementById('chart-expense-breakdown');
    if (!ctx || typeof Chart === 'undefined') return;

    const theme = chartTheme();
    const data = [salaries, bonus, other];
    const labels = ['Base Salaries', 'Staff Bonuses', 'Other Expenses'];
    const colors = [CHART_PALETTE.indigo, CHART_PALETTE.amber, CHART_PALETTE.rose];
    const total = data.reduce((a, b) => a + b, 0);

    if (charts.expenseBreak) charts.expenseBreak.destroy();
    charts.expenseBreak = new Chart(ctx, {
        type: 'doughnut',
        data: { labels, datasets: [{ data: total > 0 ? data : [1, 0, 0], backgroundColor: total > 0 ? colors : [hexToRgba(CHART_PALETTE.slate, 0.25)], borderWidth: 3, borderColor: theme.cardBg, hoverOffset: 6, borderRadius: 4 }] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            animation: { duration: 650, easing: 'easeOutQuart' },
            plugins: {
                legend: { display: false },
                tooltip: { ...tooltipStyle(theme), enabled: total > 0, callbacks: { label: (c) => ` RS ${Number(c.raw).toLocaleString()}` } }
            }
        },
        plugins: [centerTextPlugin(() => ({
            value: total > 0 ? 'RS ' + (total >= 1000 ? Math.round(total / 1000) + 'k' : Math.round(total)) : '—',
            label: 'Total Spend',
            valueColor: theme.textPrimary,
            labelColor: theme.text
        }))]
    });

    renderLegend('legend-expense-breakdown', labels, data, colors, total);
}

/* ============================================
   CHART: Fee Collection Status (donut)
   ============================================ */
function renderFeeStatus(collected, pending) {
    const ctx = document.getElementById('chart-fee-status');
    if (!ctx || typeof Chart === 'undefined') return;

    const theme = chartTheme();
    const data = [collected, pending];
    const labels = ['Collected', 'Pending'];
    const colors = [CHART_PALETTE.teal, CHART_PALETTE.amber];
    const total = data.reduce((a, b) => a + b, 0);
    const collectedPct = total > 0 ? Math.round((collected / total) * 100) : 0;

    if (charts.feeStatus) charts.feeStatus.destroy();
    charts.feeStatus = new Chart(ctx, {
        type: 'doughnut',
        data: { labels, datasets: [{ data: total > 0 ? data : [1, 0], backgroundColor: total > 0 ? colors : [hexToRgba(CHART_PALETTE.slate, 0.25)], borderWidth: 3, borderColor: theme.cardBg, hoverOffset: 6, borderRadius: 4 }] },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '72%',
            animation: { duration: 650, easing: 'easeOutQuart' },
            plugins: {
                legend: { display: false },
                tooltip: { ...tooltipStyle(theme), enabled: total > 0, callbacks: { label: (c) => ` RS ${Number(c.raw).toLocaleString()}` } }
            }
        },
        plugins: [centerTextPlugin(() => ({
            value: total > 0 ? collectedPct + '%' : '—',
            label: 'Collected',
            valueColor: theme.textPrimary,
            labelColor: theme.text
        }))]
    });

    renderLegend('legend-fee-status', labels, data, colors, total);
}

function renderLegend(elId, labels, data, colors, total) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.innerHTML = labels.map((lbl, i) => {
        const pct = total > 0 ? Math.round((data[i] / total) * 100) : 0;
        return `<li>
            <span class="legend-key"><span class="legend-dot" style="background:${colors[i]}"></span>${lbl}</span>
            <span class="legend-value">${pct}%</span>
        </li>`;
    }).join('');
}

/* ============================================
   TOP PENDING FEES LIST
   ============================================ */
function renderPendingFees(students) {
    const list = document.getElementById('pending-fees-list');
    if (!list) return;

    // FEATURE — was comparing lifetime feePayments against a raw,
    // discount-unaware standardFee+transportFee, so a fully-paid student
    // (especially one with any discount applied) could still show up here
    // as pending even right after being marked Paid in Manage Finance.
    // Now reads the same netPayable/paidAmount fee-status rows Manage
    // Finance itself uses for the current fee month.
    const statusRows = _reportsDataCache.currentFeeStatusRows || [];
    const statusByStudent = new Map(statusRows
        .filter(row => row && row.regNo)
        .map(row => [String(row.regNo), row]));

    const rows = students.map(s => {
        const row = statusByStudent.get(String(s.regNo || s.id || ''));
        if (!row) return null; // not billed for the current month — not pending
        const pendingAmt = Math.max(0, _reportsNumber(row.netPayable) - _reportsNumber(row.paidAmount));
        if (pendingAmt <= 0) return null;
        return {
            name: s.fullName || 'Unnamed Student',
            cls: `${s.studentClass || '—'}${s.section ? ' - ' + s.section : ''}`,
            pending: pendingAmt
        };
    }).filter(Boolean).sort((a, b) => b.pending - a.pending).slice(0, 5);

    if (rows.length === 0) {
        list.innerHTML = '<li class="pending-empty">No pending fees — everything is collected.</li>';
        return;
    }

    list.innerHTML = rows.map(r => `
        <li>
            <span class="pending-name">
                <strong>${escapeHtml(r.name)}</strong>
                <span>${escapeHtml(r.cls)}</span>
            </span>
            <span class="pending-amount">RS ${Math.round(r.pending).toLocaleString()}</span>
        </li>
    `).join('');
}

/* ============================================
   QUICK LINKS ROW (cross-module snapshot)
   ============================================ */
/**
 * A student record may store its enrollment / dropout dates under different
 * field names depending on how manage-students.js writes them. We try the
 * common candidates in order and use whichever is present.
 */
function pickDate(obj, keys) {
    for (const k of keys) {
        if (obj && obj[k]) {
            const d = new Date(obj[k]);
            if (!isNaN(d)) return d;
        }
    }
    return null;
}

function isDroppedStudent(s) {
    const status = (s.status || s.enrollmentStatus || '').toString().trim().toLowerCase();
    return s.isDropped === true || s.dropped === true ||
        /^(dropped|drop|dropout|dropped out|inactive|left|withdrawn|struck off|removed|discontinued)/.test(status);
}

function renderQuickLinks(students) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);

    const ADDED_KEYS = ['admissionDate', 'dateOfAdmission', 'joiningDate', 'enrollmentDate', 'dateAdded', 'createdAt'];
    const DROPPED_KEYS = ['dropDate', 'droppedDate', 'droppedAt', 'dateDropped', 'dropDateTime', 'leftDate', 'deactivatedAt', 'statusChangedAt', 'statusUpdatedAt', 'updatedAt'];

    // Keep the actual students (not just a count) so the cards can open a list.
    const addedList = students
        .map(s => ({ s, d: pickDate(s, ADDED_KEYS) }))
        .filter(x => x.d && x.d >= monthStart && x.d <= monthEnd)
        .sort((a, b) => b.d - a.d);
    setText('ql-students-added-count', addedList.length);

    // Must read the FULL roster — `students` is active-only, so dropped
    // students were never in it and this always showed 0.
    const fullRoster = Array.isArray(_reportsDataCache.allStudents) ? _reportsDataCache.allStudents : students;
    const droppedList = fullRoster
        .filter(isDroppedStudent)
        .map(s => ({ s, d: pickDate(s, DROPPED_KEYS) }))
        .filter(x => x.d && x.d >= monthStart && x.d <= monthEnd) // no date on record: can't prove it was this month
        .sort((a, b) => b.d - a.d);
    setText('ql-students-dropped-count', droppedList.length);

    _reportsQuickLists.added = addedList;
    _reportsQuickLists.dropped = droppedList;
    _refreshStudentModalIfOpen();

    // FEATURE — was using the same stale calculation as the old "Top
    // Pending Fees" bug (raw fee minus lifetime payments, no discounts),
    // so this card kept counting already-paid students. Now reads the
    // same netPayable/paidAmount fee-status rows Manage Finance uses.
    const statusRows = _reportsDataCache.currentFeeStatusRows || [];
    const statusByStudent = new Map(statusRows
        .filter(row => row && row.regNo)
        .map(row => [String(row.regNo), row]));
    const pendingCount = students.filter(s => {
        const row = statusByStudent.get(String(s.regNo || s.id || ''));
        if (!row) return false; // not billed for the current month yet
        return _reportsNumber(row.netPayable) - _reportsNumber(row.paidAmount) > 0;
    }).length;
    setText('ql-pending-count', pendingCount);
}


/* ============================================
   STUDENTS ADDED / DROPPED THIS MONTH — DETAIL MODAL
   Clicking either quick-link card opens a list of exactly
   those students; clicking a student shows their full record.
   ============================================ */
const _reportsQuickLists = { added: [], dropped: [] };
let _stuModalState = { kind: null, view: 'list', selected: null, query: '' };

const STU_FIELDS = [
    ['Reg. No', ['regNo', 'registrationNo', 'rollNo', 'id']],
    ['Class', ['className', 'class', 'grade', 'classId']],
    ['Section', ['section']],
    ['Gender', ['gender']],
    ['Date of Birth', ['dob', 'dateOfBirth']],
    ['Father / Guardian', ['fatherName', 'guardianName', 'parentName']],
    ['Phone', ['phone', 'contact', 'contactNo', 'mobile', 'parentPhone', 'guardianPhone']],
    ['Email', ['email']],
    ['Address', ['address']],
    ['Monthly Fee', ['monthlyFee', 'fee', 'feeAmount']],
    ['Admission Date', ['admissionDate', 'dateOfAdmission', 'joiningDate', 'enrollmentDate', 'dateAdded', 'createdAt']],
    ['Status', ['status', 'enrollmentStatus']],
    ['Dropped On', ['dropDate', 'droppedDate', 'droppedAt', 'dateDropped', 'leftDate', 'deactivatedAt']],
    ['Drop Reason', ['dropReason', 'reason', 'leavingReason']]
];
const STU_HIDDEN_KEYS = /^(_id|__v|password|token|photo|image|avatar|picture|profile.*|school.*|updatedAt|statusChangedAt|statusUpdatedAt)$/i;

function _stuName(s) {
    return String(s.name || s.studentName || s.fullName ||
        [s.firstName, s.lastName].filter(Boolean).join(' ') || 'Unnamed student');
}
function _stuInitials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';
}
function _stuFmtDate(d) {
    return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
}
function _stuFmtValue(key, v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'object') return '';
    const str = String(v);
    if (/date|dob|At$/i.test(key)) {
        const d = new Date(v);
        if (!isNaN(d)) return _stuFmtDate(d);
    }
    return str;
}
function _stuPick(s, keys) {
    for (const k of keys) {
        const out = _stuFmtValue(k, s[k]);
        if (out) return { key: k, value: out };
    }
    return null;
}
function _stuPhoto(s) {
    const p = s.photo || s.image || s.avatar || s.picture || s.profilePic || s.profilePhoto;
    if (typeof p !== 'string') return '';
    // Stored as a file on the server -> tokenised image URL.
    if (/^photos\//.test(p) && (s.regNo || s.id)) {
        let url = `${REPORTS_BACKEND_ORIGIN}/api/students/${encodeURIComponent(s.regNo || s.id)}/photo?schoolId=${encodeURIComponent(_getSchoolId())}`;
        if (_reportsMediaToken) url += '&mt=' + encodeURIComponent(_reportsMediaToken);
        return url;
    }
    return /^(data:image|https?:\/\/|\/)/.test(p) ? p : '';
}
function _stuPrettyKey(k) {
    return k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ')
        .replace(/^./, c => c.toUpperCase());
}

function _ensureStudentModal() {
    let overlay = document.getElementById('stu-modal-overlay');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'stu-modal-overlay';
    overlay.className = 'sl-overlay';
    overlay.innerHTML = `
        <div class="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-title">
            <div class="sl-head">
                <button type="button" class="sl-back" id="sl-back" aria-label="Back to list"><i class="fas fa-arrow-left"></i></button>
                <div class="sl-head-text">
                    <h3 id="sl-title"></h3>
                    <p id="sl-sub"></p>
                </div>
                <button type="button" class="sl-close" id="sl-close" aria-label="Close"><i class="fas fa-xmark"></i></button>
            </div>
            <div class="sl-body" id="sl-body"></div>
            <div class="sl-foot">
                <a href="manage-students.html" class="sl-manage"><i class="fas fa-up-right-from-square"></i> Open Manage Students</a>
            </div>
        </div>`;
    document.body.appendChild(overlay);

    overlay.addEventListener('click', e => { if (e.target === overlay) closeStudentModal(); });
    overlay.querySelector('#sl-close').addEventListener('click', closeStudentModal);
    overlay.querySelector('#sl-back').addEventListener('click', () => {
        _stuModalState.view = 'list';
        _stuModalState.selected = null;
        _renderStudentModal();
    });
    overlay.querySelector('#sl-body').addEventListener('click', e => {
        const row = e.target.closest('[data-stu-idx]');
        if (!row) return;
        _stuModalState.selected = Number(row.getAttribute('data-stu-idx'));
        _stuModalState.view = 'detail';
        _renderStudentModal();
    });
    overlay.querySelector('#sl-body').addEventListener('input', e => {
        if (e.target.id !== 'sl-search') return;
        _stuModalState.query = e.target.value;
        _renderStudentModal('search');
    });
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape' || !overlay.classList.contains('open')) return;
        if (_stuModalState.view === 'detail') overlay.querySelector('#sl-back').click();
        else closeStudentModal();
    });
    return overlay;
}

function openStudentModal(kind) {
    const overlay = _ensureStudentModal();
    _stuModalState = { kind, view: 'list', selected: null, query: '' };
    _renderStudentModal();
    overlay.classList.add('open');
    document.body.classList.add('sl-no-scroll');
}

function closeStudentModal() {
    const overlay = document.getElementById('stu-modal-overlay');
    if (overlay) overlay.classList.remove('open');
    document.body.classList.remove('sl-no-scroll');
}

function _refreshStudentModalIfOpen() {
    const overlay = document.getElementById('stu-modal-overlay');
    if (!overlay || !overlay.classList.contains('open')) return;
    // Background refresh: keep the list current; drop a stale detail view.
    const list = _reportsQuickLists[_stuModalState.kind] || [];
    if (_stuModalState.view === 'detail' && !list[_stuModalState.selected]) {
        _stuModalState.view = 'list';
        _stuModalState.selected = null;
    }
    const typing = document.activeElement && document.activeElement.id === 'sl-search';
    if (!typing) _renderStudentModal();
}

function _renderStudentModal(keepSearchFocus) {
    const overlay = _ensureStudentModal();
    const { kind, view, selected, query } = _stuModalState;
    const list = _reportsQuickLists[kind] || [];
    const isAdded = kind === 'added';
    const monthName = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const title = isAdded ? 'Students Added This Month' : 'Students Dropped This Month';
    const dateLabel = isAdded ? 'Admitted' : 'Dropped';

    const titleEl = overlay.querySelector('#sl-title');
    const subEl = overlay.querySelector('#sl-sub');
    const backBtn = overlay.querySelector('#sl-back');
    const body = overlay.querySelector('#sl-body');

    if (view === 'detail' && list[selected]) {
        const { s, d } = list[selected];
        const name = _stuName(s);
        titleEl.textContent = name;
        subEl.textContent = `${title} · ${monthName}`;
        backBtn.style.display = 'inline-flex';

        const used = new Set();
        const rows = [];
        STU_FIELDS.forEach(([label, keys]) => {
            const hit = _stuPick(s, keys);
            keys.forEach(k => used.add(k));
            if (hit) rows.push([label, hit.value]);
        });
        // Anything else the record carries (simple values only)
        Object.keys(s).forEach(k => {
            if (used.has(k) || STU_HIDDEN_KEYS.test(k)) return;
            if (['name', 'studentName', 'fullName', 'firstName', 'lastName'].includes(k)) return;
            const val = _stuFmtValue(k, s[k]);
            if (val && val.length <= 300) rows.push([_stuPrettyKey(k), val]);
        });

        const photo = _stuPhoto(s);
        const avatar = photo
            ? `<img class="sl-avatar sl-avatar-lg" src="${escapeHtml(photo)}" alt="">`
            : `<div class="sl-avatar sl-avatar-lg ${isAdded ? 'sl-av-added' : 'sl-av-dropped'}">${escapeHtml(_stuInitials(name))}</div>`;

        body.innerHTML = `
            <div class="sl-detail-top">
                ${avatar}
                <div>
                    <div class="sl-detail-name">${escapeHtml(name)}</div>
                    <span class="sl-chip ${isAdded ? 'sl-chip-added' : 'sl-chip-dropped'}">${dateLabel} ${escapeHtml(_stuFmtDate(d))}</span>
                </div>
            </div>
            <dl class="sl-detail-grid">
                ${rows.map(([k, v]) => `<div class="sl-detail-item"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}
            </dl>`;
        return;
    }

    // ---- LIST VIEW ----
    titleEl.textContent = title;
    subEl.textContent = `${monthName} · ${list.length} student${list.length === 1 ? '' : 's'}`;
    backBtn.style.display = 'none';

    const q = query.trim().toLowerCase();
    const items = list
        .map((x, idx) => ({ ...x, idx }))
        .filter(x => !q || [_stuName(x.s), x.s.regNo, x.s.className, x.s.class, x.s.fatherName, x.s.phone]
            .some(v => String(v || '').toLowerCase().includes(q)));

    const rowsHtml = items.map(({ s, d, idx }) => {
        const name = _stuName(s);
        const photo = _stuPhoto(s);
        const cls = _stuPick(s, ['className', 'class', 'grade']);
        const reg = _stuPick(s, ['regNo', 'registrationNo', 'rollNo', 'id']);
        const meta = [reg && `Reg# ${reg.value}`, cls && `Class ${cls.value}`].filter(Boolean).join(' · ');
        const avatar = photo
            ? `<img class="sl-avatar" src="${escapeHtml(photo)}" alt="">`
            : `<div class="sl-avatar ${isAdded ? 'sl-av-added' : 'sl-av-dropped'}">${escapeHtml(_stuInitials(name))}</div>`;
        return `
            <button type="button" class="sl-row" data-stu-idx="${idx}">
                ${avatar}
                <span class="sl-row-info">
                    <strong>${escapeHtml(name)}</strong>
                    <span>${escapeHtml(meta || '—')}</span>
                </span>
                <span class="sl-row-date">${escapeHtml(_stuFmtDate(d))}</span>
                <i class="fas fa-chevron-right sl-row-arrow"></i>
            </button>`;
    }).join('');

    const emptyMsg = list.length
        ? 'No students match your search.'
        : (isAdded ? 'No students were added this month.' : 'No students were dropped this month.');

    body.innerHTML = `
        ${list.length > 3 ? `<div class="sl-search"><i class="fas fa-magnifying-glass"></i><input id="sl-search" type="search" placeholder="Search name, reg no, class…" value="${escapeHtml(query)}" autocomplete="off"></div>` : ''}
        <div class="sl-list">${rowsHtml || `<div class="sl-empty">${emptyMsg}</div>`}</div>`;

    if (keepSearchFocus) {
        const input = body.querySelector('#sl-search');
        if (input && keepSearchFocus === 'search') {
            input.focus();
            input.setSelectionRange(query.length, query.length);
        }
    }
}

// Cards open the modal instead of navigating away.
document.addEventListener('click', e => {
    const card = e.target.closest('[data-student-list]');
    if (!card) return;
    e.preventDefault();
    openStudentModal(card.getAttribute('data-student-list'));
});

/* ============================================
   RECENT TRANSACTIONS TABLE
   ============================================ */
function renderTransactions(feePayments, otherExpenses, staffBonus, studentFines, staffFines, salaryEvents, periodStart, periodEnd, otherIncome) {
    const rows = [];

    feePayments.forEach(e => rows.push({ date: e.date, type: 'fee', typeLabel: 'Fee Payment', desc: e.label, amount: e.amount, direction: 'in' }));
    studentFines.forEach(e => rows.push({ date: e.date, type: 'fine-in', typeLabel: 'Fine Collected', desc: e.label, amount: e.amount, direction: 'in' }));
    staffFines.forEach(e => rows.push({ date: e.date, type: 'fine-in', typeLabel: 'Fine Collected', desc: e.label, amount: e.amount, direction: 'in' }));
    otherIncome.forEach(e => rows.push({ date: e.date, type: 'income', typeLabel: 'Other Income', desc: e.label, amount: e.amount, direction: 'in' }));
    otherExpenses.forEach(e => rows.push({ date: e.date, type: 'expense', typeLabel: 'Expense', desc: e.label, amount: e.amount, direction: 'out' }));
    staffBonus.forEach(e => rows.push({ date: e.date, type: 'bonus', typeLabel: 'Bonus Paid', desc: e.label, amount: e.amount, direction: 'out' }));
    salaryEvents.forEach(e => rows.push({ date: e.date, type: 'salary', typeLabel: 'Salary Paid', desc: e.label, amount: e.amount, direction: 'out' }));

    let inPeriod = rows.filter(r => r.date >= periodStart && r.date <= periodEnd);
    if (currentTxnFilter !== 'all') {
        inPeriod = inPeriod.filter(r => r.type === currentTxnFilter);
    }
    inPeriod.sort((a, b) => b.date - a.date);

    allPeriodTxnRows = inPeriod; // full set, used by CSV export
    const shown = inPeriod.slice(0, 14);

    const tbody = document.getElementById('txn-tbody');
    const countEl = document.getElementById('rp-txn-count');
    if (countEl) countEl.textContent = `${inPeriod.length} record${inPeriod.length === 1 ? '' : 's'}`;

    if (!tbody) return;
    if (shown.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-row">No transactions recorded for this period yet.</td></tr>';
        return;
    }

    tbody.innerHTML = shown.map(r => `
        <tr>
            <td>${r.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</td>
            <td><span class="txn-type-badge ${SSX.esc(r.type)}">${SSX.esc(r.typeLabel)}</span></td>
            <td class="txn-desc">${escapeHtml(r.desc)}</td>
            <td class="txn-amount ${SSX.esc(r.direction)}">${r.direction === 'in' ? '+' : '−'} RS ${Math.round(r.amount).toLocaleString()}</td>
        </tr>
    `).join('');
}

function escapeHtml(str) {
    return SSX.esc(str);
}