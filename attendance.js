/* EduFlow Pro — Attendance module
   Flow: mode (Staff/Student) -> form (Add Attendance), with a "View Attendance"
   button that jumps directly into analytics (top-right for staff, per class card for students)
*/
 
// ---------- REAL DATA FROM DATABASE (via backend API — no localStorage) ----------

// Matches StudentController / StaffController / SchoolSettingsController / AttendanceController.
// Matches StudentController / StaffController / SchoolSettingsController / AttendanceController.
const STUDENTS_API_BASE   = 'https://thesoftschool.com/api/students';
const STAFF_API_BASE      = 'https://thesoftschool.com/api/staff';
const SETTINGS_API_BASE   = 'https://thesoftschool.com/api/settings';
const ATTENDANCE_API_BASE = 'https://thesoftschool.com/api/attendance';

const LEAVE_REASONS = ["Sick Leave","Personal","Family Event","Medical Appointment","Travel","Other"];

/**
 * The logged-in school's real School ID (School.schoolId, e.g. "SS_77_1").
 * Every controller (Student/Staff/Settings/Attendance) scopes reads & writes
 * by this value, exactly like manage-students.js / manage-staff.js already
 * do — access-control.js (loaded on this page) sets up window.SoftSchoolAdmin
 * at login. Returns '' when there's no school session (demo / superadmin
 * mode); callers treat that as "nothing to fetch yet".
 */
function getCurrentSchoolId() {
    if (window.SoftSchoolAdmin) {
        const school = window.SoftSchoolAdmin.getCurrentSchool();
        if (school && school.schoolId) return school.schoolId;
    }
    return '';
}

/**
 * Simple GET helper: fetch JSON from the backend, returning `fallback`
 * (instead of throwing) if the server is unreachable or errors out.
 */
async function _apiGet(url, fallback) {
    try {
        const res = await fetch(url);
        if (!res.ok) return fallback;
        return await res.json();
    } catch (err) {
        console.error(`Failed to load ${url} from backend:`, err);
        return fallback;
    }
}

/**
 * Load real students from the backend student roster API.
 *
 * PERFORMANCE FIX — this used to call plain GET /api/students, which pulls
 * every student's base64 photo/certData/otherFeesData LONGTEXT blob along
 * with it (Hibernate fetches @Lob string columns eagerly here), even
 * though this page only ever reads regNo/fullName/studentClass/section/
 * guardianName/status to render the roster cards. For a school with a few
 * hundred students with photos on file, that's megabytes of JSON parsed
 * and thrown away on every single attendance-page load — the actual cause
 * of the slow cards.
 *
 * Now calls GET /api/students/summary?schoolId=... instead (StudentController
 * + StudentSummaryDTO / the JPQL projection in StudentRepository), which
 * selects only those columns at the SQL level — the LOB columns are never
 * read off disk or sent over the wire for this call. Falls back to empty
 * array if there's no school session yet or the server is unreachable.
 * Normalises to the shape attendance needs: { regNo, name, class, section, guardian }
 */
async function loadRealStudents() {
    const schoolId = getCurrentSchoolId();
    if (!schoolId) return [];
    const raw = await _apiGet(`${STUDENTS_API_BASE}/summary?schoolId=${encodeURIComponent(schoolId)}`, []);
    return (Array.isArray(raw) ? raw : [])
        .filter(s => !s.status || s.status === 'active') // hide graduated/dropped students
        .map(s => ({
            regNo:    s.regNo || 'STD-' + Math.random().toString(36).slice(2,7).toUpperCase(),
            name:     s.fullName || 'Unknown',
            class:    s.studentClass || 'Unassigned',
            section:  s.section || 'A',
            guardian: s.guardianName || '—',
        }));
}

/* Ensure every record has a unique key; suffix duplicates so toggling
   attendance on one row never affects another. */
function _uniquifyKey(arr, keyName) {
    const seen = {};
    arr.forEach(item => {
        let k = item[keyName] || ('AUTO-' + Math.random().toString(36).slice(2,7).toUpperCase());
        if (seen[k] != null) {
            seen[k] += 1;
            k = k + '#' + seen[k];
        } else {
            seen[k] = 0;
        }
        item[keyName] = k;
    });
    return arr;
}

/**
 * Load real staff from the backend staff API.
 *
 * PERFORMANCE FIX — this used to call plain GET /api/staff, which pulls
 * every staff member's base64 photo/agreementData/classAssignments/
 * inchargeAssignments LONGTEXT blob along with it, even though this page
 * only ever reads staffId/type/name/role/subjects/job to render the
 * Teaching / Non-Teaching roster cards — the actual cause of the slow
 * cards, same root cause as loadRealStudents() above.
 *
 * Now calls GET /api/staff/summary?schoolId=... instead (StaffController
 * + StaffSummaryDTO / the JPQL projection in StaffRepository), which
 * selects only those columns at the SQL level. Rows come back flat with a
 * `type` field ("Teaching" / "Non-Teaching") and `staffId` for the
 * display ID (mirrors manage-staff.js's fromApiStaffRecord).
 * Normalises to: { id, name, role, department }.
 * Also caches the raw split-by-type roster in STAFF_DB so other (synchronous)
 * helpers like _getClassTeacher() can read it without hitting the network again.
 */
let STAFF_DB = { 'Teaching': [], 'Non-Teaching': [] };

async function loadRealStaff() {
    const schoolId = getCurrentSchoolId();
    if (!schoolId) { STAFF_DB = { 'Teaching': [], 'Non-Teaching': [] }; return []; }
    const rows = await _apiGet(`${STAFF_API_BASE}/summary?schoolId=${encodeURIComponent(schoolId)}`, []);
    const list = Array.isArray(rows) ? rows : [];

    const teaching    = list.filter(s => s.type !== 'Non-Teaching');
    const nonTeaching = list.filter(s => s.type === 'Non-Teaching');
    STAFF_DB = { 'Teaching': teaching, 'Non-Teaching': nonTeaching };

    const all = [];
    teaching.forEach(s => all.push({
        id:         s.staffId || ('TCH-' + (s.name || '').replace(/\s+/g,'').slice(0,4).toUpperCase()),
        name:       s.name || 'Unknown',
        role:       s.role || 'Teacher',
        department: s.subjects || 'General',
    }));
    nonTeaching.forEach(s => all.push({
        id:         s.staffId || ('NTS-' + (s.name || '').replace(/\s+/g,'').slice(0,4).toUpperCase()),
        name:       s.name || 'Unknown',
        role:       s.job || s.role || 'Staff',
        department: s.department || 'Support',
    }));
    return all;
}

/**
 * Derive the list of classes+sections from the backend Settings API
 * (GET /api/settings/{schoolId} — SchoolSettingsController, `.classes`
 * field, set up in Settings), falling back to deriving the list from the
 * real student roster if no classes are configured yet.
 * Also caches the converted configs in CLASS_CONFIGS for _getClassTeacher().
 */
let CLASS_CONFIGS = [];

// NOTE: takes `students` as a parameter (instead of reading the global
// STUDENTS variable) purely so it has no dependency on load order — that's
// what lets refreshLiveData() below fire this alongside loadRealStudents()
// instead of waiting for it to finish first.
async function loadRealClasses(students) {
    const schoolId = getCurrentSchoolId();
    let apiClasses = [];
    if (schoolId) {
        const settings = await _apiGet(`${SETTINGS_API_BASE}/${encodeURIComponent(schoolId)}`, null);
        apiClasses = (settings && Array.isArray(settings.classes)) ? settings.classes : [];
    }
    // Convert backend shape { className, fee, fund, sections: "A,B" } to the
    // { name, sections: [] } shape used throughout this file — same mapping
    // as settings.js's / manage-students.js's _classConfigsApiToLocal().
    CLASS_CONFIGS = apiClasses.map(c => ({
        name:     c.className || '',
        sections: (c.sections || '').split(',').map(s => s.trim()).filter(Boolean),
    }));

    if (CLASS_CONFIGS.length > 0) {
        return CLASS_CONFIGS.map(c => ({
            name:     c.name,
            sections: c.sections.length ? c.sections : ['A'],
        }));
    }
    // Derive from the real student roster passed in (fallback when no
    // classes are configured yet in Settings).
    const map = {};
    (students || []).forEach(s => {
        if (!map[s.class]) map[s.class] = new Set();
        map[s.class].add(s.section);
    });
    return Object.keys(map).map(name => ({ name, sections: [...map[name]] }));
}

// Lazy-loaded so data is always fresh when a stage is entered
let STUDENTS = [];
let STAFF    = [];
let CLASSES  = [];

/**
 * Pulls students, staff, class configs and today's saved attendance from the
 * backend database. All attendance data now lives server-side — nothing is
 * read from or written to localStorage.
 *
 * PERFORMANCE FIX: this used to `await` each of the 5 backend calls one
 * after another (students, then staff, then classes, then the 2 fetches
 * inside hydrateTodayAttendanceCaches) — 5 sequential network round-trips
 * to the Railway backend before a class/staff card would even open. None of
 * these calls actually depend on each other's *results* (loadRealClasses'
 * only dependency on the student list — its no-classes-configured fallback —
 * is now passed in directly instead of read off a global), so they're fired
 * together with Promise.all and now cost roughly one round-trip instead of
 * five. This mirrors how manage-finance.js / reports.js already batch their
 * backend reads.
 */
async function refreshLiveData() {
    const [students, staff] = await Promise.all([
        loadRealStudents(),
        loadRealStaff(),
    ]);
    STUDENTS = _uniquifyKey(students, "regNo");
    STAFF    = _uniquifyKey(staff, "id");

    const [classes] = await Promise.all([
        loadRealClasses(STUDENTS),
        hydrateTodayAttendanceCaches(),
    ]);
    CLASSES = classes;
}

// Build history from saved attendance keys (real data)
function buildRealStudentHistory(students) {
    const hist = {};
    students.forEach(s => { hist[s.regNo] = []; });
    return hist;
}

function buildRealStaffHistory(staff) {
    const hist = {};
    staff.forEach(s => { hist[s.id] = []; });
    return hist;
}

// These are populated lazily when View stage is entered
let STUDENT_HISTORY = {};
let STAFF_HISTORY   = {};

 
// ---------- STATE ----------
const state = {
    mode: null,           // 'staff' | 'student'
    action: null,         // 'add' | 'view'
    selectedClass: null,
    selectedSection: "ALL",
    search: "",
    attendance: {},       // regNo -> { status, reason }
    staffAttendance: {},  // staffId -> { status, reason }
    savedStudentKeys: new Set(),   // regNos that have been saved today
    savedStaffKeys: new Set(),     // staffIds that have been saved today
    studentEditMode: new Set(),    // regNos currently in edit mode
    staffEditMode: new Set(),      // staffIds currently in edit mode
    viewRange: 7,
    viewSearch: "",
};

// Monthly view state
state.monthlyClass = null;
state.monthlyDate  = new Date();   // any day inside the chosen month
state.monthlySearch = "";
state.monthlySection = "ALL";
state.monthlyViewPeriod = "week";  // 'week' | 'month' | 'year'
state.monthlyWeekStart  = null;    // Date of the Monday of the current week

// Staff monthly view state
state.staffMonthlyViewPeriod = "week";
state.staffMonthlyWeekStart  = null;
 
// ---------- DATE HELPERS ----------
// BUGFIX — "today's attendance sometimes shows 0 on the dashboard even
// after marking it": this used to build the date key from
// new Date().toISOString(), which is UTC — so for any school west of
// UTC (or east, depending on time of day), the key saved here could be a
// day off from the LOCAL calendar date the dashboard (main.js's
// _dashboardAttendance, which builds its key from getFullYear()/
// getMonth()/getDate() — all local time) is asking for. A student marked
// present at 11pm local time could get saved under tomorrow's UTC date,
// so the dashboard's "today" query for the local date would find nothing.
// Build the key from local date parts instead, so this always matches
// exactly what main.js queries.
function todayKey() {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}
 
const todayAttendanceCache = {}; // class name -> records
let todayStaffAttendanceCache = null; // staffId -> records
let lastDay = null;

function checkDayReset() {
    const today = todayKey();
    if (lastDay !== today) {
        // New day — clear all saved marks
        state.savedStudentKeys.clear();
        state.savedStaffKeys.clear();
        state.studentEditMode.clear();
        state.staffEditMode.clear();
        for (let key in todayAttendanceCache) delete todayAttendanceCache[key];
        todayStaffAttendanceCache = null;
        lastDay = today;
    }
}
 
/**
 * Rebuild todayAttendanceCache / todayStaffAttendanceCache from the backend.
 *
 * These two caches are what the UI uses to know "who's already been marked
 * today" (to show the green/locked rows, the "Saved Today" badge on class
 * cards, and the on-page attendance stats strip). They used to only ever get
 * filled in-session — right after clicking Save, or from a live biometric
 * scan — which meant a simple page reload wiped them back to empty even
 * though the records were sitting safely in the database. That's why
 * attendance looked like it "reset" on reload and could be marked (and
 * saved — creating duplicate rows) a second time.
 *
 * Called every time we pull fresh data from the backend (refreshLiveData),
 * so the caches always reflect what's actually saved.
 */
async function hydrateTodayAttendanceCaches() {
    const schoolId = getCurrentSchoolId();
    const date = todayKey();

    for (const key in todayAttendanceCache) delete todayAttendanceCache[key];
    todayStaffAttendanceCache = null;

    if (!schoolId) return;

    // ---- Students + Staff: these two reads don't depend on each other,
    // so fire them together instead of waiting for students before asking
    // for staff. ----
    const [studentLogs, staffLogs] = await Promise.all([
        _apiGet(`${ATTENDANCE_API_BASE}/students?date=${encodeURIComponent(date)}&schoolId=${encodeURIComponent(schoolId)}`, []),
        _apiGet(`${ATTENDANCE_API_BASE}/staff?date=${encodeURIComponent(date)}&schoolId=${encodeURIComponent(schoolId)}`, []),
    ]);

    // ---- Students: group every record already saved today by class ----
    (Array.isArray(studentLogs) ? studentLogs : []).forEach(log => {
        const cls = log.className;
        if (!cls || !log.memberId) return;
        if (!todayAttendanceCache[cls]) todayAttendanceCache[cls] = {};
        todayAttendanceCache[cls][log.memberId] = {
            status: log.status || "absent",
            reason: log.reason || ""
        };
    });

    // ---- Staff: one flat map, keyed by staff id ----
    if (Array.isArray(staffLogs) && staffLogs.length > 0) {
        const staffMap = {};
        staffLogs.forEach(log => {
            if (!log.memberId) return;
            staffMap[log.memberId] = {
                status: log.status || (log.checkIn ? "present" : "absent"),
                reason: log.reason || "",
                checkIn: log.checkIn || null,
                checkOut: log.checkOut || null,
                isFromDB: !!log.checkIn
            };
        });
        todayStaffAttendanceCache = staffMap;
    }
}

function scheduleMidnightRefresh() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setDate(midnight.getDate() + 1);
    midnight.setHours(0, 0, 1, 0); // 1 second past midnight
    const msUntilMidnight = midnight - now;
    setTimeout(() => {
        // Reset saved state and re-render current stage
        state.savedStudentKeys.clear();
        state.savedStaffKeys.clear();
        state.studentEditMode.clear();
        state.staffEditMode.clear();
        state.attendance = {};
        state.staffAttendance = {};
        lastDay = todayKey();
        for (let key in todayAttendanceCache) delete todayAttendanceCache[key];
        todayStaffAttendanceCache = null;
        // Re-init current visible stage
        if (!document.querySelector("#stage-table.hidden")) { renderTable(); }
        if (!document.querySelector("#stage-staff.hidden")) { initStaffAttendance(); renderStaff(); }
        toast("New day — attendance sheet has been reset!");
        scheduleMidnightRefresh();
    }, msUntilMidnight);
}

 
// ---------- DOM HELPERS ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
function show(id) {
    $(id).classList.remove("hidden");
    if (id === "#stage-mode") {
        const stats = $("#attendance-stats");
        if (stats) stats.classList.remove("hidden");
        const mainTitle = $("#main-page-title-section");
        if (mainTitle) mainTitle.classList.remove("hidden");
    } else if (id && id.startsWith("#stage-")) {
        const stats = $("#attendance-stats");
        if (stats) stats.classList.add("hidden");
        const mainTitle = $("#main-page-title-section");
        if (mainTitle) mainTitle.classList.add("hidden");
    }
}
function hide(id) { $(id).classList.add("hidden"); }
function hideAllStages() {
    ["#stage-mode","#stage-classes","#stage-table","#stage-staff","#stage-view","#stage-monthly","#stage-student-record","#stage-staff-monthly","#stage-staff-record"].forEach(hide);
}

 
// ---------- INIT ----------
document.addEventListener("DOMContentLoaded", async () => {
    checkDayReset();
    scheduleMidnightRefresh();
    await hydrateTodayAttendanceCaches(); // pull today's real saved state before anything renders
    await initTheme();
    initSidebar();
    initDate();
    initAttendanceStats();
    initModeCards();
    initBackButtons();
    initStaffViewAttendanceButton();
    initTableViewAttendanceButton();
    initSearch();
    initSectionDropdown();
    initBulk();
    initSave();
    initStaff();
    initView();
    initMonthly();
    initMonthlyToolbar();
    initStudentRecordFilters();
    initPeriodSwitchers();
    initScanner();
});
 
function initDate() {
    const d = new Date();
    $("#header-date").textContent = d.toLocaleDateString(undefined, { weekday:'long', year:'numeric', month:'long', day:'numeric' });
}

function computeAttendanceStats() {
    let studentsPresent = 0, studentsAbsent = 0, staffPresent = 0, staffAbsent = 0;

    // Student stats from in-memory cache
    Object.values(todayAttendanceCache).forEach(records => {
        Object.values(records).forEach(rec => {
            if (rec.status === "present") studentsPresent++;
            else if (rec.status === "absent") studentsAbsent++;
        });
    });

    // Staff stats from in-memory cache
    if (todayStaffAttendanceCache) {
        Object.values(todayStaffAttendanceCache).forEach(rec => {
            if (rec.status === "present") staffPresent++;
            else if (rec.status === "absent") staffAbsent++;
        });
    }

    return { studentsPresent, studentsAbsent, staffPresent, staffAbsent };
}

function renderAttendanceStats() {
    if (!$("#attendance-stats")) return;
    const s = computeAttendanceStats();
    const setVal = (id, val) => { const node = document.getElementById(id); if (node) node.textContent = val; };
    setVal("stat-students-present", s.studentsPresent);
    setVal("stat-students-absent", s.studentsAbsent);
    setVal("stat-staff-present", s.staffPresent);
    setVal("stat-staff-absent", s.staffAbsent);
}

function initAttendanceStats() {
    renderAttendanceStats();
    // Poll periodically to catch in-memory cache updates without needing a page reload.
    setInterval(renderAttendanceStats, 5000);
}

// THEME — read from localStorage (key set by Settings > Appearance, shared by
// all pages, so the chosen theme follows the user across pages). Every storage call is wrapped in
// try/catch because browsers can block storage (private mode, strict settings);
// the toggle still works for the current page in that case.
const THEME_KEY = "eduflow-theme";

function readSavedTheme() {
    try {
        const t = localStorage.getItem(THEME_KEY);
        return (t === "light" || t === "dark") ? t : "dark";
    } catch (e) { return "dark"; }
}

function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    // Keep the mobile browser's address bar colour in step with the theme
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
        meta = document.createElement("meta");
        meta.name = "theme-color";
        document.head.appendChild(meta);
    }
    meta.content = theme === "light" ? "#f1f5f9" : "#0f172a";
}

function initTheme() {
    applyTheme(readSavedTheme());

    // No toggle on this page: the theme is chosen in Settings > Appearance.
    // If the theme is changed in another tab/page, follow it live
    window.addEventListener("storage", (e) => {
        if (e.key === THEME_KEY && (e.newValue === "light" || e.newValue === "dark")) {
            applyTheme(e.newValue);
        }
    });
}
 
function initSidebar() {
    const sidebar = $("#sidebar"), overlay = $("#sidebar-overlay");
    $("#open-sidebar").addEventListener("click", () => { sidebar.classList.add("active"); overlay.classList.add("active"); });
    $("#close-sidebar").addEventListener("click", () => { sidebar.classList.remove("active"); overlay.classList.remove("active"); });
    overlay.addEventListener("click", () => { sidebar.classList.remove("active"); overlay.classList.remove("active"); });
}
 
// BUGFIX — "clicking Staff/Student attendance only opens after many clicks":
// this handler is async (refreshLiveData() makes several sequential API
// calls), but nothing stopped a second click from starting a second,
// overlapping run while the first was still in flight. Each run ends with
// its own hideAllStages()+show() pair, and whichever run happened to
// finish LAST decided what was actually visible — so a click could easily
// get "undone" by a slower, earlier click resolving after it, and the page
// only seemed to open once the user had clicked enough times for the
// timing to line up. Guarding with a single busy flag (and giving the
// clicked card a visible "loading" state) means one click fully finishes
// before another is accepted.
let _modeCardBusy = false;
function initModeCards() {
    $$("#stage-mode .choice-card").forEach(card => {
        card.addEventListener("click", async () => {
            if (_modeCardBusy) return; // a click is already being processed — ignore extra clicks
            _modeCardBusy = true;
            card.classList.add("is-loading");
            card.style.pointerEvents = "none";
            try {
                state.mode = card.getAttribute("data-mode");
                state.action = "add";
                await refreshLiveData(); // always pull fresh DB data
                hideAllStages();
                if (state.mode === "student") {
                    renderClasses();
                    show("#stage-classes");
                } else {
                    initStaffAttendance();
                    renderStaff();
                    show("#stage-staff");
                }
            } finally {
                card.classList.remove("is-loading");
                card.style.pointerEvents = "";
                _modeCardBusy = false;
            }
        });
    });
}

function initStaffViewAttendanceButton() {
    const btn = $("#staff-view-attendance-btn");
    if (!btn) return;
    btn.addEventListener("click", async () => {
        await openStaffMonthly(); // pulls fresh DB data internally
    });
}

function initTableViewAttendanceButton() {
    const btn = $("#table-view-attendance-btn");
    if (!btn) return;
    btn.addEventListener("click", async () => {
        if (!state.selectedClass) return;
        await refreshLiveData();
        openClassMonthly(state.selectedClass);
    });
}

 
// Leave the Attendance page and return to the page the user came from.
// Uses the referrer when it is another page of this app; otherwise (opened
// directly, refreshed, or came from the login screen) falls back to the Dashboard.
function goToPreviousPage() {
    let dest = "main.html";
    try {
        if (document.referrer) {
            const u = new URL(document.referrer);
            const file = (u.pathname.split("/").pop() || "").toLowerCase();
            const sameSite = u.origin === location.origin || location.protocol === "file:";
            const blocked = !file || file === "index.html" || file === "attendance.html";
            if (sameSite && !blocked) dest = u.href;
        }
    } catch (e) { /* keep the Dashboard fallback */ }
    location.href = dest;
}

function initBackButtons() {
    $$(".back-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const target = btn.getAttribute("data-back");
            // Top-level Attendance screen: Back leaves this page.
            if (target === "page") { goToPreviousPage(); return; }
            hideAllStages();
            if (target === "mode" || target === "submode") show("#stage-mode");
            else if (target === "classes") show("#stage-classes");
            else if (target === "view-classes") { renderClasses(); show("#stage-classes"); }
            else if (target === "table") {
                if (state.selectedClass) openClass(state.selectedClass);
                else { renderClasses(); show("#stage-classes"); }
            }
            else if (target === "monthly") { show("#stage-monthly"); }
            else if (target === "staff") { initStaffAttendance(); renderStaff(); show("#stage-staff"); }
            else if (target === "staff-monthly") { show("#stage-staff-monthly"); }
            else show("#stage-mode"); // unknown target: never leave a blank screen
        });
    });
}

 
// ---------- CLASSES ----------
function renderClasses() {
    const grid = $("#classes-grid");
    grid.innerHTML = "";
    if (CLASSES.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px 24px;color:var(--text-muted);">
            <i class="fas fa-school" style="font-size:2.5rem;margin-bottom:12px;display:block;opacity:0.4;"></i>
            <strong>No classes found.</strong><br>
            <span style="font-size:0.875rem;">Add classes in <a href="settings.html" style="color:var(--accent);">Admin Settings</a> or add students in <a href="manage-students.html" style="color:var(--accent);">Student Management</a>.</span>
        </div>`;
        return;
    }
    CLASSES.forEach(cls => {
        const count = STUDENTS.filter(s => s.class === cls.name).length;
        const savedRecs = todayAttendanceCache[cls.name] || {};
        const alreadySaved = count > 0 &&
            STUDENTS.filter(s => s.class === cls.name).every(s => savedRecs[s.regNo]);
        const card = document.createElement("div");
        card.className = "class-card" + (alreadySaved ? " class-card--saved" : "");
        card.innerHTML = `
            <div class="class-name">${SSX.esc(cls.name)}${alreadySaved ? ' <span class="class-saved-badge"><i class="fas fa-check-circle"></i> Saved Today</span>' : ''}</div>
            <div class="class-meta">Sections: ${cls.sections.join(", ")}</div>
            <div class="class-count"><i class="fas fa-users"></i> ${count} students</div>
        `;
        card.addEventListener("click", () => openClass(cls));
        grid.appendChild(card);
    });
}
 
function openClass(cls) {
    state.selectedClass = cls;
    state.selectedSection = "ALL";
    state.search = "";
    state.studentEditMode.clear();

    // BUGFIX: build state PER STUDENT. Previously, if the class had even one
    // saved record (e.g. a single ID-card scan), every student in the class was
    // locked as "Done" and the unmarked ones were drawn as Absent. Now only
    // students that really have a saved record are locked; everyone else stays
    // open with the normal default, and nothing is marked absent unless chosen.
    const existing = todayAttendanceCache[cls.name] || {};

    state.attendance = {};
    state.savedStudentKeys.clear();

    STUDENTS.filter(s => s.class === cls.name).forEach(s => {
        if (existing[s.regNo]) {
            state.attendance[s.regNo] = { ...existing[s.regNo] };
            state.savedStudentKeys.add(s.regNo);   // locked / Done
        } else {
            state.attendance[s.regNo] = { status: "present", reason: "" };
        }
    });

    $("#table-title").textContent = `${cls.name} — Attendance`;
    $("#search-input").value = "";
    $("#section-label").textContent = "All Sections";
    renderSectionList();
    hideAllStages();
    show("#stage-table");
    renderTable();
}
 
// ---------- SECTION DROPDOWN ----------
function renderSectionList() {
    const list = $("#section-list");
    list.innerHTML = "";
    const items = ["ALL", ...(state.selectedClass?.sections ?? [])];
    items.forEach(s => {
        const div = document.createElement("div");
        div.className = "dropdown-item" + (state.selectedSection === s ? " active" : "");
        div.textContent = s === "ALL" ? "All Sections" : `Section ${s}`;
        div.addEventListener("click", () => {
            state.selectedSection = s;
            $("#section-label").textContent = s === "ALL" ? "All Sections" : `Section ${s}`;
            hide("#section-dropdown");
            renderTable();
            renderSectionList();
        });
        list.appendChild(div);
    });
}
 
function initSectionDropdown() {
    $("#section-trigger").addEventListener("click", (e) => {
        e.stopPropagation();
        $("#section-dropdown").classList.toggle("hidden");
    });
    document.addEventListener("click", (e) => {
        if (!$("#section-select").contains(e.target)) hide("#section-dropdown");
    });
}
 
// ---------- SEARCH ----------
function initSearch() {
    $("#search-input").addEventListener("input", (e) => {
        state.search = e.target.value.trim();
        renderTable();
    });
}
 
function matchesSearch(s, q) {
    if (!q) return true;
    // Tilde syntax: "Hanan~Habib" searches name contains "Hanan" AND guardian contains "Habib"
    if (q.includes("~")) {
        const parts = q.split("~");
        const namePart = parts[0].trim().toLowerCase();
        const guardianPart = parts[1].trim().toLowerCase();
        const nameMatch = !namePart || s.name.toLowerCase().includes(namePart);
        const guardianMatch = !guardianPart || s.guardian.toLowerCase().includes(guardianPart);
        return nameMatch && guardianMatch;
    }
    const ql = q.toLowerCase();
    return s.name.toLowerCase().includes(ql)
        || s.regNo.toLowerCase().includes(ql)
        || s.guardian.toLowerCase().includes(ql);
}
 
// ---------- TABLE (Student / Add) ----------
function renderTable() {
    const tbody = $("#attendance-tbody");
    tbody.innerHTML = "";
    const cls = state.selectedClass;
    if (!cls) return;
    const rows = STUDENTS
        .filter(s => s.class === cls.name)
        .filter(s => state.selectedSection === "ALL" || s.section === state.selectedSection)
        .filter(s => matchesSearch(s, state.search));
 
    rows.length === 0 ? show("#empty-state") : hide("#empty-state");
 
    rows.forEach((s, idx) => {
        const entry = state.attendance[s.regNo] || { status: "", reason: "" };
        const isSaved = state.savedStudentKeys.has(s.regNo);
        const isEditing = state.studentEditMode.has(s.regNo);
        const tr = document.createElement("tr");
 
        if (isSaved && !isEditing) {
            // Green "Done" row
            tr.classList.add("row-done");
            const statusLabel = entry.status.charAt(0).toUpperCase() + entry.status.slice(1);
            const statusClass = entry.status === "present" ? "done-present" : entry.status === "absent" ? "done-absent" : "done-leave";
            tr.innerHTML = `
                <td>${idx + 1}</td>
                <td><span class="id-badge">${SSX.esc(s.regNo)}</span></td>
                <td>${SSX.esc(s.name)}${entry.reason ? `<span class="done-reason">(${SSX.esc(entry.reason)})</span>` : ""}</td>
                <td>${SSX.esc(s.section)}</td>
                <td>${SSX.esc(s.guardian)}</td>
                <td>
                    <div class="done-cell">
                        <span class="done-badge ${statusClass}"><i class="fas fa-check-circle"></i> Done · ${statusLabel}</span>
                        <button class="edit-btn" data-edit-id="${SSX.esc(s.regNo)}"><i class="fas fa-pen"></i> Edit</button>
                    </div>
                </td>
            `;
        } else {
            tr.innerHTML = `
                <td>${idx + 1}</td>
                <td><span class="id-badge">${SSX.esc(s.regNo)}</span></td>
                <td>
                    ${SSX.esc(s.name)}
                    ${entry.status === "leave" ? renderLeaveReason(s.regNo, entry.reason, "student") : ""}
                </td>
                <td>${SSX.esc(s.section)}</td>
                <td>${SSX.esc(s.guardian)}</td>
                <td>
                    <div class="status-cell">
                        <button class="status-btn present ${entry.status==='present'?'active':''}" data-id="${SSX.esc(s.regNo)}" data-status="present"><i class="fas fa-check"></i><span>Present</span></button>
                        <button class="status-btn absent  ${entry.status==='absent' ?'active':''}" data-id="${SSX.esc(s.regNo)}" data-status="absent"><i class="fas fa-times"></i><span>Absent</span></button>
                        <button class="status-btn leave   ${entry.status==='leave'  ?'active':''}" data-id="${SSX.esc(s.regNo)}" data-status="leave"><i class="fas fa-clock"></i><span>Leave</span></button>
                    </div>
                </td>
            `;
        }
        tbody.appendChild(tr);
    });
 
    tbody.querySelectorAll(".status-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-id");
            const status = btn.getAttribute("data-status");
            const prev = state.attendance[id] || { status: "absent", reason: "" };
            state.attendance[id] = { status, reason: status === "leave" ? prev.reason : "" };
            renderTable();
        });
    });
    tbody.querySelectorAll(".leave-reason input").forEach(inp => {
        inp.addEventListener("input", (e) => {
            const id = inp.getAttribute("data-id");
            if (state.attendance[id]) state.attendance[id].reason = e.target.value;
        });
    });
    tbody.querySelectorAll(".edit-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-edit-id");
            state.studentEditMode.add(id);
            renderTable();
        });
    });
 
    renderSummary();
}
 
function renderLeaveReason(id, value, kind) {
    return `<div class="leave-reason">
        <label>Reason</label>
        <input data-id="${SSX.esc(id)}" data-kind="${SSX.esc(kind)}" type="text" placeholder="e.g. Sick Leave, Personal" value="${value || ""}" />
    </div>`;
}
 
function renderSummary() {
    const cls = state.selectedClass;
    if (!cls) return;
    const students = STUDENTS.filter(s => s.class === cls.name)
        .filter(s => state.selectedSection === "ALL" || s.section === state.selectedSection);
    let p=0,a=0,l=0;
    students.forEach(s => {
        const st = (state.attendance[s.regNo] || {}).status || "";
        if (st === "present") p++; else if (st === "absent") a++; else if (st === "leave") l++;
    });
    $("#summary").innerHTML = `
        <span>Total: <strong>${students.length}</strong></span>
        <span class="pill present"><i class="fas fa-check"></i> ${p} Present</span>
        <span class="pill absent"><i class="fas fa-times"></i> ${a} Absent</span>
        <span class="pill leave"><i class="fas fa-clock"></i> ${l} Leave</span>
    `;
}
 
// ---------- BULK ----------
function initBulk() {
    $$(".bulk-btn[data-bulk]").forEach(btn => {
        btn.addEventListener("click", () => {
            const status = btn.getAttribute("data-bulk");
            const cls = state.selectedClass; if (!cls) return;
            STUDENTS.filter(s => s.class === cls.name)
                .filter(s => state.selectedSection === "ALL" || s.section === state.selectedSection)
                .filter(s => matchesSearch(s, state.search))
                .forEach(s => {
                    const prev = state.attendance[s.regNo] || {};
                    state.attendance[s.regNo] = { status, reason: status === "leave" ? (prev.reason || "") : "" };
                });
            renderTable();
        });
    });
    $$(".bulk-btn[data-staff-bulk]").forEach(btn => {
        btn.addEventListener("click", () => {
            const status = btn.getAttribute("data-staff-bulk");
            STAFF.forEach(s => {
                const prev = state.staffAttendance[s.id] || {};
                state.staffAttendance[s.id] = { status, reason: status === "leave" ? (prev.reason || "") : "" };
            });
            renderStaff();
        });
    });
}
 
// ---------- SAVE ----------
function initSave() {
    // 1. STUDENT SAVE BUTTON
    $("#save-btn").addEventListener("click", () => {
        const cls = state.selectedClass;
        if (!cls) return;

        STUDENTS.filter(s => s.class === cls.name)
            .filter(s => state.selectedSection === "ALL" || s.section === state.selectedSection)
            .filter(s => matchesSearch(s, state.search))
            .forEach(s => {
                if (!state.attendance[s.regNo]) return; // not marked: leave it open
                state.savedStudentKeys.add(s.regNo);
                state.studentEditMode.delete(s.regNo);
            });

        // Update in-memory cache
        todayAttendanceCache[cls.name] = { ...state.attendance };
        
        // --- ADDED THIS LINE FOR DATABASE ---
        syncCurrentSheetWithDatabase(); 

        renderTable();
        toast("Attendance saved to Database");
    });

    // 2. STAFF SAVE BUTTON
    $("#staff-save-btn").addEventListener("click", () => {
        const q = ($("#staff-search").value || "").trim().toLowerCase();
        STAFF.filter(s => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q))
            .forEach(s => {
                state.savedStaffKeys.add(s.id);
                state.staffEditMode.delete(s.id);
            });

        // Update in-memory cache
        todayStaffAttendanceCache = { ...state.staffAttendance };
        
        // --- ADDED THIS LINE FOR DATABASE ---
        syncCurrentSheetWithDatabase(); 

        applyAbsenceFines(); 
        renderStaff();
        toast("Staff saved to Database");
    });
}

async function loadAttendanceFromDatabase() {
    try {
        const id = state.mode === 'student' ? state.studentRecord.regNo : state.staffRecord.id;
        const schoolId = getCurrentSchoolId();

        const response = await fetch(`${ATTENDANCE_API_BASE}/history/${encodeURIComponent(id)}?schoolId=${encodeURIComponent(schoolId)}`);
        const data = await response.json();

        // Sort by date descending (newest first)
        data.sort((a, b) => b.date.localeCompare(a.date));

        if (state.mode === 'student') {
            state.studentFullHistory = data;
            renderStudentRecord();
        } else {
            state.staffFullHistory = data;
            renderStaffRecord();
        }

    } catch (error) {
        console.error("Failed to load attendance from Database:", error);
    }
}
 
function toast(msg, type = "success") {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.remove("hidden", "toast-success", "toast-error", "toast-info");
    t.classList.add("toast-" + type);
    requestAnimationFrame(() => t.classList.add("show"));
    setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.classList.add("hidden"), 300); }, 2200);
}
 
// ---------- STAFF ----------
function initStaff() {
    initStaffAttendance();
    $("#staff-search").addEventListener("input", () => renderStaff());
}
function initStaffAttendance() {
    state.savedStaffKeys = new Set();

    if (todayStaffAttendanceCache) {
        STAFF.forEach(s => {
            if (todayStaffAttendanceCache[s.id]) {
                state.staffAttendance[s.id] = todayStaffAttendanceCache[s.id];
                // Only lock if it's a confirmed manual save OR has a biometric checkIn
                if (todayStaffAttendanceCache[s.id].isFromDB && !todayStaffAttendanceCache[s.id].checkIn) {
                     state.staffAttendance[s.id].isFromDB = false;
                } else {
                     state.savedStaffKeys.add(s.id);
                }
            } else {
                state.staffAttendance[s.id] = { status: "absent", reason: "" };
            }
        });
    } else {
        // Default everything to Absent / White Row
        STAFF.forEach(s => {
            state.staffAttendance[s.id] = { status: "absent", reason: "" };
        });
    }
}
 
function renderStaff() {
    const tbody = $("#staff-tbody");
    const q = ($("#staff-search").value || "").trim().toLowerCase();
    tbody.innerHTML = "";

    // 1. Handle Empty State
    if (STAFF.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:48px;color:var(--text-muted);">
            <i class="fas fa-user-slash" style="font-size:2rem;margin-bottom:10px;display:block;opacity:0.4;"></i>
            No staff found. Add staff in <a href="manage-staff.html" style="color:var(--accent);">Staff Management</a>.
        </td></tr>`;
        return;
    }

    // 2. Filter rows based on search input
    const rows = STAFF.filter(s => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q));

    rows.forEach((s, idx) => {
        // Get current data for this staff. Default to 'absent' if nothing exists.
        const entry = state.staffAttendance[s.id] || { status: "absent", reason: "" };
        
        // LOGIC: Row is "Locked" (Green) ONLY if:
        // - It was explicitly saved (savedStaffKeys) OR came from Biometric (isFromDB)
        // - AND we are NOT currently in Edit mode for this person
        const isSaved = state.savedStaffKeys.has(s.id);
        const isFromDB = !!entry.isFromDB;
        const isEditing = state.staffEditMode.has(s.id);
        const isRowLocked = (isSaved || isFromDB) && !isEditing;

        const tr = document.createElement("tr");

        // Helper for time formatting
        const fmtTime = (t) => {
            if (!t) return "";
            const m = String(t).match(/^(\d{1,2}):(\d{2})/);
            return m ? `${m[1].padStart(2,'0')}:${m[2]}` : String(t);
        };

        // Build Biometric time labels if they exist
        let timeLabel = "";
        if (entry.checkIn)  timeLabel += `<br><small class="bio-time"><i class="fas fa-sign-in-alt"></i> In: ${fmtTime(entry.checkIn)}</small>`;
        if (entry.checkOut) timeLabel += `<br><small class="bio-time"><i class="fas fa-sign-out-alt"></i> Out: ${fmtTime(entry.checkOut)}</small>`;

        if (isRowLocked) {
            // --- LOCKED STATE (Green Row) ---
            tr.classList.add("row-done");
            if (isFromDB) tr.classList.add("row-biometric");

            const statusLabel = entry.status.charAt(0).toUpperCase() + entry.status.slice(1);
            const statusClass = entry.status === "present" ? "done-present" : (entry.status === "absent" ? "done-absent" : "done-leave");

            tr.innerHTML = `
                <td>${idx + 1}</td>
                <td><span class="id-badge">${SSX.esc(s.id)}</span></td>
                <td>
                    ${SSX.esc(s.name)}
                    ${entry.reason ? `<span class="done-reason">(${SSX.esc(entry.reason)})</span>` : ""} 
                    ${timeLabel}
                </td>
                <td>${SSX.esc(s.role)}</td>
                <td>${SSX.esc(s.department)}</td>
                <td>
                    <div class="done-cell">
                        ${isFromDB ? 
                            `<span class="done-badge done-present" title="Recorded by biometric device or ID-card scanner"><i class="fas fa-fingerprint"></i> ${entry.checkOut ? "Checked Out" : "Checked In"}</span>` : 
                            `<span class="done-badge ${statusClass}"><i class="fas fa-check-circle"></i> Done · ${statusLabel}</span>`
                        }
                        <button class="edit-btn" data-edit-staff="${SSX.esc(s.id)}"><i class="fas fa-pen"></i> Edit</button>
                    </div>
                </td>
            `;
        } else {
            // --- OPEN STATE (White Row) ---
            // The "Absent" button will be active/highlighted by default because status is "absent"
            tr.innerHTML = `
                <td>${idx + 1}</td>
                <td><span class="id-badge">${SSX.esc(s.id)}</span></td>
                <td>
                    ${SSX.esc(s.name)}${timeLabel}
                    ${entry.status === "leave" ? renderLeaveReason(s.id, entry.reason, "staff") : ""}
                </td>
                <td>${SSX.esc(s.role)}</td>
                <td>${SSX.esc(s.department)}</td>
                <td>
                    <div class="status-cell">
                        <button class="status-btn present ${entry.status === 'present' ? 'active' : ''}" data-sid="${SSX.esc(s.id)}" data-status="present">
                            <i class="fas fa-check"></i><span>Present</span>
                        </button>
                        <button class="status-btn absent ${entry.status === 'absent' ? 'active' : ''}" data-sid="${SSX.esc(s.id)}" data-status="absent">
                            <i class="fas fa-times"></i><span>Absent</span>
                        </button>
                        <button class="status-btn leave ${entry.status === 'leave' ? 'active' : ''}" data-sid="${SSX.esc(s.id)}" data-status="leave">
                            <i class="fas fa-clock"></i><span>Leave</span>
                        </button>
                    </div>
                </td>
            `;
        }
        tbody.appendChild(tr);
    });

    // 3. Attach Event Listeners to the newly rendered buttons
    tbody.querySelectorAll(".status-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const sid = btn.getAttribute("data-sid");
            const status = btn.getAttribute("data-status");
            const prev = state.staffAttendance[sid] || {};
            // Update state: if changing to leave, keep existing reason, otherwise clear it.
            state.staffAttendance[sid] = { 
                ...prev, 
                status, 
                reason: status === "leave" ? (prev.reason || "") : "",
                isFromDB: false // If manually clicked, it's no longer strictly a DB-unmodified record
            };
            renderStaff();
        });
    });

    tbody.querySelectorAll(".leave-reason input").forEach(inp => {
        inp.addEventListener("input", (e) => {
            const id = inp.getAttribute("data-id");
            if (state.staffAttendance[id]) state.staffAttendance[id].reason = e.target.value;
        });
    });

    tbody.querySelectorAll(".edit-btn[data-edit-staff]").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-edit-staff");
            state.staffEditMode.add(id); // Open the row for editing
            renderStaff();
        });
    });

    // 4. Update the Summary Totals at the bottom
    let p = 0, a = 0, l = 0;
    STAFF.forEach(s => { 
        const st = (state.staffAttendance[s.id] || {}).status; 
        if (st === 'present') p++; else if (st === 'absent') a++; else l++; 
    });
    
    $("#staff-summary").innerHTML = `
        <span>Total: <strong>${STAFF.length}</strong></span>
        <span class="pill present"><i class="fas fa-check"></i> ${p} Present</span>
        <span class="pill absent"><i class="fas fa-times"></i> ${a} Absent</span>
        <span class="pill leave"><i class="fas fa-clock"></i> ${l} Leave</span>
    `;
}
 
// ---------- VIEW (Analytics) ----------
function initView() {
    $("#view-search").addEventListener("input", (e) => {
        state.viewSearch = e.target.value.trim().toLowerCase();
        renderView();
    });
    $$("#view-filters .filter-btn").forEach(b => {
        b.addEventListener("click", () => {
            $$("#view-filters .filter-btn").forEach(x => x.classList.remove("active"));
            b.classList.add("active");
            state.viewRange = parseInt(b.getAttribute("data-range"), 10);
            renderView();
        });
    });

    // ---------- PRINT ----------
    const printBtn = document.getElementById("view-print-btn");
    if (printBtn) {
        printBtn.addEventListener("click", () => {
            const title  = document.getElementById("view-title").textContent || "Attendance Report";
            const kpis   = document.getElementById("view-kpis").outerHTML;
            const table  = document.querySelector("#stage-view .table-card").outerHTML;
            const dateStr = new Date().toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'});
            const w = window.open("", "_blank", "width=1000,height=800");
            if (!w) { toast("Pop-up blocked — please allow pop-ups to print."); return; }
            w.document.write(`<!doctype html><html><head><title>${SSX.esc(title)}</title>
                <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet">
                <style>
                    body{font-family:Inter,Arial,sans-serif;padding:24px;color:#0f172a;}
                    h1{font-size:22px;margin:0 0 4px;} .sub{color:#64748b;font-size:13px;margin-bottom:18px;}
                    table{width:100%;border-collapse:collapse;font-size:13px;}
                    th,td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left;}
                    th{background:#f1f5f9;}
                    .kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:18px;}
                    .kpi-card{border:1px solid #e2e8f0;border-radius:10px;padding:12px;}
                    .kpi-label{font-size:11px;color:#64748b;text-transform:uppercase;letter-spacing:.5px;}
                    .kpi-value{font-size:20px;font-weight:700;margin-top:4px;}
                    .kpi-value.small{font-size:14px;}
                    .kpi-icon{display:none;}
                    .badge{display:inline-block;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600;background:#f1f5f9;}
                    .badge-present{background:#dcfce7;color:#15803d;}
                    .badge-absent{background:#fee2e2;color:#b91c1c;}
                    .badge-leave{background:#fef3c7;color:#a16207;}
                    .id-badge{font-family:monospace;background:#f1f5f9;padding:2px 6px;border-radius:4px;font-size:11px;}
                    * { -webkit-print-color-adjust:exact; print-color-adjust:exact; color-adjust:exact; }
                    @page{ size:A4; margin:14mm; }
                    @media print { button{display:none;} body{padding:0;} }
                </style></head><body>
                <h1>${SSX.esc(title)}</h1>
                <div class="sub">${_reportEscapeHtml(_reportSchoolInfo().name)} &middot; ${dateStr}</div>
                ${kpis}${table}
                <script>window.onload=()=>{setTimeout(()=>window.print(),250);};<\/script>
                </body></html>`);
            w.document.close();
        });
    }

    // ---------- SHARE ----------
    const shareBtn = document.getElementById("view-share-btn");
    if (shareBtn) {
        shareBtn.addEventListener("click", async () => {
            const title  = document.getElementById("view-title").textContent || "Attendance Report";
            const tbody  = document.getElementById("view-tbody");
            const rows   = [...tbody.querySelectorAll("tr")];
            const dateStr = new Date().toLocaleDateString();
            let text = `${title}\n${dateStr}\n\n`;
            rows.forEach(tr => {
                const cells = [...tr.querySelectorAll("td")].map(td => td.innerText.trim());
                if (cells.length) text += cells.join(" | ") + "\n";
            });
            const shareData = { title, text };
            try {
                if (window.SoftSchoolShare && window.SoftSchoolShare.isNative()) {
                    const r = await window.SoftSchoolShare.shareText(text, title);
                    if (r === "shared") toast("Shared successfully");
                    else if (r === "copied") toast("Report copied to clipboard");
                } else if (navigator.share) {
                    await navigator.share(shareData);
                    toast("Shared successfully");
                } else if (navigator.clipboard) {
                    await navigator.clipboard.writeText(text);
                    toast("Report copied to clipboard");
                } else {
                    const w = window.open("", "_blank");
                    w.document.write("<pre>"+SSX.esc(text)+"</pre>");
                    w.document.close();
                }
            } catch (err) {
                if (err && err.name === "AbortError") return; // user cancelled
                try { await navigator.clipboard.writeText(text); toast("Report copied to clipboard"); }
                catch(e){ toast("Unable to share: " + (err.message || err)); }
            }
        });
    }
}
 
function renderView() {
    const isStaff = state.mode === "staff";
    $("#view-title").textContent = isStaff ? "View Staff Attendance" : "View Student Attendance";
 
    const people = isStaff ? STAFF : STUDENTS;
    const idKey = isStaff ? "id" : "regNo";
    const history = isStaff ? STAFF_HISTORY : STUDENT_HISTORY;
    const days = state.viewRange;
 
    // filter people by search
    const q = state.viewSearch;
    const filtered = people.filter(p => !q || p.name.toLowerCase().includes(q) || p[idKey].toLowerCase().includes(q));
 
    // aggregate KPIs across filtered people, across range
    let totalPresent = 0, totalAbsent = 0, totalLeave = 0;
    const reasonCounts = {};
 
    const perPersonRows = filtered.map(p => {
        const slice = (history[p[idKey]] || []).slice(0, days);
        let pr=0, ab=0, lv=0;
        slice.forEach(rec => {
            if (rec.status === "present") pr++;
            else if (rec.status === "absent") ab++;
            else { lv++; if (rec.reason) reasonCounts[rec.reason] = (reasonCounts[rec.reason]||0) + 1; }
        });
        totalPresent += pr; totalAbsent += ab; totalLeave += lv;
        const latest = slice[0] ? slice[0].status : "present";
        return { p, pr, ab, lv, latest };
    });
 
    const primaryReason = Object.entries(reasonCounts).sort((a,b) => b[1]-a[1])[0];
 
    // KPI cards
    $("#view-kpis").innerHTML = `
        ${kpiCard("icon-emerald", "fa-check-circle", "Total Days Present", totalPresent)}
        ${kpiCard("icon-rose",    "fa-times-circle", "Total Days Absent", totalAbsent, true)}
        ${kpiCard("icon-amber",   "fa-clock",        "Total Days on Leave", totalLeave, false, true)}
        ${kpiCard("icon-indigo",  "fa-comment-dots", "Primary Leave Reason", primaryReason ? primaryReason[0] : "—", false, false, true)}
    `;
 
    // Table
    const tbody = $("#view-tbody");
    tbody.innerHTML = "";
    perPersonRows.length === 0 ? show("#view-empty") : hide("#view-empty");
    perPersonRows.forEach((row, idx) => {
        const tr = document.createElement("tr");
        const badgeClass = row.latest === "present" ? "badge-present" : row.latest === "absent" ? "badge-absent" : "badge-leave";
        tr.innerHTML = `
            <td>${idx+1}</td>
            <td><span class="id-badge">${row.p[idKey]}</span></td>
            <td>${SSX.esc(row.p.name)}</td>
            <td>${isStaff ? "—" : escapeHtml(row.p.guardian || "—")}</td>
            <td style="text-align:center"><span class="badge badge-present">${row.pr}</span></td>
            <td style="text-align:center"><span class="badge badge-absent">${row.ab}</span></td>
            <td style="text-align:center"><span class="badge badge-leave">${row.lv}</span></td>
            <td style="text-align:center"><span class="badge ${badgeClass}">${row.latest}</span></td>
        `;
        tbody.appendChild(tr);
    });
}
 
function kpiCard(iconClass, fa, label, value) {
    // map custom icon classes
    const iconBg = iconClass === "icon-rose" ? "background: linear-gradient(135deg, #ef4444, #dc2626);"
                 : iconClass === "icon-amber" ? "background: linear-gradient(135deg, #f59e0b, #d97706);"
                 : iconClass === "icon-emerald" ? ""
                 : "";
    const valueClass = typeof value === "string" && value.length > 8 ? "kpi-value small" : "kpi-value";
    return `
        <div class="kpi-card">
            <div class="kpi-icon ${iconClass}" style="${iconBg}"><i class="fas ${fa}"></i></div>
            <div class="kpi-meta">
                <div class="kpi-label">${label}</div>
                <div class="${valueClass}">${value}</div>
            </div>
        </div>
    `;
}
 





// ---------- AUTO FINE APPLICATION ----------
function applyAbsenceFines() {
    // Absence fines calculation is managed on the backend server
    console.log("Absence fines application handled by backend.");
}
// ---------- MONTHLY VIEW (Student View Attendance) ----------
const _WD = ["Su","M","Tu","W","Th","F","Sa"];
const _MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// ---------- PERIOD HELPERS ----------
function _getWeekStart(date) {
    const d = new Date(date);
    const day = d.getDay(); // 0=Sun, 1=Mon ...
    const diff = (day === 0) ? -6 : 1 - day; // make Mon the start
    d.setDate(d.getDate() + diff);
    d.setHours(0,0,0,0);
    return d;
}

function _formatWeekLabel(weekStart) {
    const end = new Date(weekStart);
    end.setDate(end.getDate() + 6);
    const opts = { day: 'numeric', month: 'short' };
    return `${weekStart.toLocaleDateString(undefined, opts)} – ${end.toLocaleDateString(undefined, {...opts, year: 'numeric'})}`;
}

function initMonthly() {
    document.getElementById("month-prev").addEventListener("click", () => {
        const period = state.monthlyViewPeriod;
        if (period === "week") {
            state.monthlyWeekStart = new Date(state.monthlyWeekStart);
            state.monthlyWeekStart.setDate(state.monthlyWeekStart.getDate() - 7);
        } else if (period === "month") {
            const d = new Date(state.monthlyDate);
            d.setDate(1); d.setMonth(d.getMonth() - 1);
            state.monthlyDate = d;
        } else {
            const d = new Date(state.monthlyDate);
            d.setFullYear(d.getFullYear() - 1);
            state.monthlyDate = d;
        }
        renderMonthly();
    });
    document.getElementById("month-next").addEventListener("click", () => {
        const period = state.monthlyViewPeriod;
        if (period === "week") {
            state.monthlyWeekStart = new Date(state.monthlyWeekStart);
            state.monthlyWeekStart.setDate(state.monthlyWeekStart.getDate() + 7);
        } else if (period === "month") {
            const d = new Date(state.monthlyDate);
            d.setDate(1); d.setMonth(d.getMonth() + 1);
            state.monthlyDate = d;
        } else {
            const d = new Date(state.monthlyDate);
            d.setFullYear(d.getFullYear() + 1);
            state.monthlyDate = d;
        }
        renderMonthly();
    });
}

// ---------- MONTHLY SEARCH + SECTION FILTER ----------
function initMonthlyToolbar() {
    const search = document.getElementById("monthly-search");
    if (search) {
        search.addEventListener("input", (e) => {
            state.monthlySearch = e.target.value.trim();
            renderMonthly();
        });
    }
    const trigger = document.getElementById("monthly-section-trigger");
    if (trigger) {
        trigger.addEventListener("click", (e) => {
            e.stopPropagation();
            document.getElementById("monthly-section-dropdown").classList.toggle("hidden");
        });
    }
    document.addEventListener("click", (e) => {
        const wrap = document.getElementById("monthly-section-select");
        if (wrap && !wrap.contains(e.target)) {
            document.getElementById("monthly-section-dropdown").classList.add("hidden");
        }
    });
}

function renderMonthlySectionList() {
    const list = document.getElementById("monthly-section-list");
    if (!list) return;
    list.innerHTML = "";
    const items = ["ALL", ...(state.monthlyClass?.sections ?? [])];
    items.forEach(s => {
        const div = document.createElement("div");
        div.className = "dropdown-item" + (state.monthlySection === s ? " active" : "");
        div.textContent = s === "ALL" ? "All Sections" : `Section ${s}`;
        div.addEventListener("click", () => {
            state.monthlySection = s;
            document.getElementById("monthly-section-label").textContent = s === "ALL" ? "All Sections" : `Section ${s}`;
            document.getElementById("monthly-section-dropdown").classList.add("hidden");
            renderMonthlySectionList();
            renderMonthly();
        });
        list.appendChild(div);
    });
}

function openClassMonthly(cls) {
    state.monthlyClass = cls;
    state.monthlyDate = new Date(); // current month
    state.monthlySearch = "";
    state.monthlySection = "ALL";
    state.monthlyViewPeriod = "week";
    state.monthlyWeekStart = _getWeekStart(new Date());
    document.getElementById("monthly-title").textContent = `${cls.name} — Attendance`;
    const searchInput = document.getElementById("monthly-search");
    if (searchInput) searchInput.value = "";
    const label = document.getElementById("monthly-section-label");
    if (label) label.textContent = "All Sections";
    // Reset period switcher buttons
    document.querySelectorAll("#student-period-switcher .period-btn").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-student-period") === "week");
    });
    renderMonthlySectionList();
    hideAllStages();
    show("#stage-monthly");
    renderMonthly();
}

function renderMonthly() {
    const cls = state.monthlyClass;
    if (!cls) return;

    const period = state.monthlyViewPeriod || "week";

    // Build list of { dateKey, dayNum, wd, isWeekend, label } for columns
    let days = [];
    let labelText = "";

    if (period === "week") {
        const ws = state.monthlyWeekStart || _getWeekStart(new Date());
        state.monthlyWeekStart = ws;
        labelText = "Week: " + _formatWeekLabel(ws);
        for (let i = 0; i < 7; i++) {
            const d = new Date(ws);
            d.setDate(ws.getDate() + i);
            const wd = d.getDay();
            days.push({
                dateKey: `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`,
                dayNum: d.getDate(),
                wd,
                isWeekend: wd === 0 || wd === 6,
                label: `${_WD[wd]}\n${d.getDate()}/${d.getMonth()+1}`
            });
        }
    } else if (period === "month") {
        const d = state.monthlyDate;
        const year = d.getFullYear();
        const month = d.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        labelText = `${_MONTHS[month]} ${year}`;
        for (let day = 1; day <= daysInMonth; day++) {
            const wd = new Date(year, month, day).getDay();
            days.push({
                dateKey: `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`,
                dayNum: day,
                wd,
                isWeekend: wd === 0 || wd === 6,
                label: `${_WD[wd]}\n${day}`
            });
        }
    } else { // year
        const year = state.monthlyDate.getFullYear();
        labelText = `Year ${year}`;
        for (let m = 0; m < 12; m++) {
            days.push({
                dateKey: null,
                monthIndex: m,
                year,
                label: _MONTHS[m].slice(0, 3),
                isWeekend: false,
                isMonthCol: true
            });
        }
    }

    document.getElementById("month-label").textContent = labelText;

    // Collect students
    const students = STUDENTS
        .filter(s => s.class === cls.name)
        .filter(s => state.monthlySection === "ALL" || s.section === state.monthlySection)
        .filter(s => matchesSearch(s, state.monthlySearch));

    const table = document.getElementById("monthly-table");
    const emptyEl = document.getElementById("monthly-empty");
    if (students.length === 0) {
        table.innerHTML = "";
        const hasAnyInClass = STUDENTS.some(s => s.class === cls.name);
        emptyEl.innerHTML = hasAnyInClass
            ? `<i class="fas fa-search"></i><p>No students match your search or section filter.</p>`
            : `<i class="fas fa-inbox"></i><p>No students in this class.</p>`;
        emptyEl.classList.remove("hidden");
        return;
    }
    emptyEl.classList.add("hidden");

    // Pre-load records for each day/month column from in-memory cache
    const dayRecords = {};
    if (period !== "year") {
        const today = todayKey();
        days.forEach(col => {
            // Only today's data is available in-memory from the current session cache
            if (col.dateKey === today && todayAttendanceCache[cls.name]) {
                dayRecords[col.dateKey] = todayAttendanceCache[cls.name];
            } else {
                dayRecords[col.dateKey] = null;
            }
        });
    }

    // For year: aggregate per month — data comes from backend, not available in session cache
    const yearMonthData = {}; // monthIndex -> { regNo -> { p,a,l } }

    // Build header
    const colSpan = days.length;
    let headHtml = `<thead><tr>
        <th class="col-id" rowspan="2">Reg No</th>
        <th class="col-name" rowspan="2">Student Name <span style="font-weight:400;font-size:0.65rem;color:var(--text-muted);">(double-click for full record)</span></th>
        <th class="col-guardian" rowspan="2">Guardian</th>
        <th colspan="${colSpan}" style="background:var(--bg-secondary);">
            <span class="mark-P">P</span>=Present &nbsp;
            <span class="mark-A">A</span>=Absent &nbsp;
            <span class="mark-L">L</span>=Leave
        </th>
        <th rowspan="2">P</th>
        <th rowspan="2">A</th>
        <th rowspan="2">L</th>
    </tr><tr>`;

    days.forEach(col => {
        const parts = col.label.split("\n");
        headHtml += `<th class="${col.isWeekend ? "day-weekend" : ""}">
            <div style="font-size:0.68rem;color:var(--text-muted);">${parts[0]}</div>
            <div>${parts[1] || ""}</div>
        </th>`;
    });
    headHtml += `</tr></thead>`;

    // Build body
    let bodyHtml = "<tbody>";
    students.forEach(s => {
        let p = 0, a = 0, l = 0;
        let rowHtml = `<tr class="clickable-row" data-regno="${SSX.esc(s.regNo)}" title="Double-click to view full attendance record">
            <td class="col-id"><span class="id-badge">${SSX.esc(s.regNo)}</span></td>
            <td class="col-name">${SSX.esc(s.name)}</td>
            <td class="col-guardian">${escapeHtml(s.guardian || "—")}</td>`;

        if (period === "year") {
            days.forEach(col => {
                const mData = (yearMonthData[col.monthIndex] || {})[s.regNo] || {p:0,a:0,l:0};
                p += mData.p; a += mData.a; l += mData.l;
                const total = mData.p + mData.a + mData.l;
                const pct = total ? Math.round(mData.p/total*100) : null;
                const display = pct !== null ? `${pct}%` : "–";
                const cls2 = pct === null ? "mark-empty" : pct >= 85 ? "mark-P" : pct >= 60 ? "mark-L" : "mark-A";
                rowHtml += `<td><span class="mark ${cls2}" style="font-size:0.72rem;">${display}</span></td>`;
            });
        } else {
            days.forEach(col => {
                const recs = dayRecords[col.dateKey];
                let mark = "–", cls2 = "mark-empty";
                if (recs && recs[s.regNo]) {
                    const st = recs[s.regNo].status;
                    if (st === "present") { mark = "P"; cls2 = "mark-P"; p++; }
                    else if (st === "absent")  { mark = "A"; cls2 = "mark-A"; a++; }
                    else if (st === "leave")   { mark = "L"; cls2 = "mark-L"; l++; }
                }
                rowHtml += `<td class="${col.isWeekend ? "day-weekend" : ""}"><span class="mark ${cls2}">${mark}</span></td>`;
            });
        }

        rowHtml += `<td class="mark-P"><strong>${p}</strong></td>
                    <td class="mark-A"><strong>${a}</strong></td>
                    <td class="mark-L"><strong>${l}</strong></td></tr>`;
        bodyHtml += rowHtml;
    });
    bodyHtml += "</tbody>";

    table.innerHTML = headHtml + bodyHtml;

    table.querySelectorAll("tbody tr.clickable-row").forEach(row => {
        row.addEventListener("dblclick", () => {
            const regNo = row.getAttribute("data-regno");
            if (!regNo) return;
            const student = STUDENTS.find(s => s.regNo === regNo);
            if (student) openStudentRecord(student);
        });
    });
}

// ---------- SINGLE STUDENT FULL ATTENDANCE RECORD ----------
function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, ch => ({
        "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[ch]);
}
state.studentRecord = null;     // the student object currently being viewed
state.recordSearch  = "";
state.recordRange   = "all";

/* Scan every eduflow_att_<date>_<class> key and collect this student's entries */
function buildStudentFullHistory(regNo) {
    return state.studentFullHistory || [];
}

function openStudentRecord(student) {
    state.studentRecord = student;
    state.recordSearch = "";
    state.recordRange = "all";
    state.studentFullHistory = []; // Reset history
    $("#record-title").textContent = `${student.name} — Attendance Record`;
    $("#record-search").value = "";
    $$("#record-filters .filter-btn").forEach(b => b.classList.remove("active"));
    const allBtn = document.querySelector('#record-filters .filter-btn[data-range="all"]');
    if (allBtn) allBtn.classList.add("active");

    const initials = student.name.split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();
    $("#record-profile").innerHTML = `
        <div class="record-avatar">${escapeHtml(initials || "?")}</div>
        <div class="record-meta">
            <span class="name">${escapeHtml(student.name)}</span>
            <span class="sub">Reg No: ${escapeHtml(student.regNo)} &middot; Class ${escapeHtml(student.class)} &middot; Section ${escapeHtml(student.section)}</span>
        </div>
        <div class="record-tags">
            <div class="record-tag">Guardian: <strong>${escapeHtml(student.guardian)}</strong></div>
        </div>
    `;

    hideAllStages();
    show("#stage-student-record");
    renderStudentRecord();
    loadAttendanceFromDatabase(); // Fetch and render from MySQL backend
}

function _recordWithinRange(dateStr, range) {
    if (range === "all") return true;
    const days = parseInt(range, 10);
    const d = new Date(dateStr);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    return d >= cutoff;
}

function _matchesRecordSearch(rec, q) {
    if (!q) return true;
    const ql = q.toLowerCase();
    return rec.date.toLowerCase().includes(ql)
        || rec.status.toLowerCase().includes(ql)
        || (rec.reason || "").toLowerCase().includes(ql);
}

function renderStudentRecordKpis(filtered) {
    let p = 0, a = 0, l = 0;
    filtered.forEach(r => { if (r.status === "present") p++; else if (r.status === "absent") a++; else if (r.status === "leave") l++; });
    const total = filtered.length;
    const pct = total ? Math.round((p / total) * 1000) / 10 : 0;
    $("#record-kpis").innerHTML = `
        <div class="kpi-card">
            <div class="kpi-icon icon-indigo"><i class="fas fa-calendar-check"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Total Marked Days</div><div class="kpi-value">${total}</div></div>
        </div>
        <div class="kpi-card">
            <div class="kpi-icon icon-emerald"><i class="fas fa-check"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Present</div><div class="kpi-value">${p}</div></div>
        </div>
        <div class="kpi-card">
            <div class="kpi-icon icon-rose"><i class="fas fa-times"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Absent</div><div class="kpi-value">${a}</div></div>
        </div>
        <div class="kpi-card">
            <div class="kpi-icon icon-amber"><i class="fas fa-clock"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Leave</div><div class="kpi-value">${l}</div></div>
        </div>
        <div class="kpi-card">
            <div class="kpi-icon icon-indigo"><i class="fas fa-percent"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Attendance %</div><div class="kpi-value">${pct}%</div></div>
        </div>
    `;
}

function renderStudentRecord() {
    const student = state.studentRecord;
    if (!student) return;
    const allRecords = buildStudentFullHistory(student.regNo);
    const filtered = allRecords
        .filter(r => _recordWithinRange(r.date, state.recordRange))
        .filter(r => _matchesRecordSearch(r, state.recordSearch));

    renderStudentRecordKpis(filtered);

    const list = $("#history-list");
    list.innerHTML = "";
    filtered.length === 0 ? show("#history-empty") : hide("#history-empty");

    filtered.forEach(r => {
        const cls = r.status === "present" ? "present" : r.status === "absent" ? "absent" : "leave";
        const label = r.status.charAt(0).toUpperCase() + r.status.slice(1);
        const dateLabel = new Date(r.date).toLocaleDateString(undefined, { weekday:'short', year:'numeric', month:'short', day:'numeric' });
        const row = document.createElement("div");
        row.className = "history-row";
        row.innerHTML = `
            <span class="history-date">${escapeHtml(dateLabel)}</span>
            <span class="history-reason">${escapeHtml(r.reason) || "—"}</span>
            <span class="history-status ${cls}">${label}</span>
        `;
        list.appendChild(row);
    });
}

function initStudentRecordFilters() {
    const search = $("#record-search");
    if (search) {
        search.addEventListener("input", (e) => {
            state.recordSearch = e.target.value.trim();
            renderStudentRecord();
        });
    }
    $$("#record-filters .filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            $$("#record-filters .filter-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.recordRange = btn.getAttribute("data-range");
            renderStudentRecord();
        });
    });
}

/* ============================================================
   SINGLE STUDENT ATTENDANCE REPORT (Full Record view →
   "Generate Attendance Report"). Lets the user pick 1 Week /
   1 Month / 1 Year and produces a printable, shareable summary
   card with the student's profile, markable days, present/
   absent/leave totals, top 2 leave reasons, attendance % and a
   performance rating (Excellent / Good / Average / Poor).
   ============================================================ */
/* ============================================================
   SHARED REPORT HELPERS
   ============================================================ */
function _reportEscapeHtml(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, ch => ({
        "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
    })[ch]);
}

/* Current school (name + logo) as set by the Super Admin for this login.
   Falls back gracefully when the multi-school layer / a session isn't present
   (e.g. local single-school use), so reports never show a blank brand. */
function _reportSchoolInfo() {
    try {
        if (window.SoftSchoolAdmin && typeof window.SoftSchoolAdmin.getCurrentSchool === "function") {
            const school = window.SoftSchoolAdmin.getCurrentSchool();
            if (school && school.name) {
                return { name: school.name, logo: school.logo || "" };
            }
        }
    } catch (e) { /* ignore and fall through to default */ }
    const domName = document.querySelector(".school-name, .slc-l-school-name, .char-school-name");
    return { name: (domName && domName.textContent.trim()) || "ST. LAWRENCE INTERNATIONAL SCHOOL", logo: "" };
}

/* Builds the report card header (logo/name + subtitle) used across every
   report type, so the school actually set in Super Admin always appears
   instead of a hardcoded name/brand. */
function _reportBrandHeadHtml(subtitle) {
    const esc = _reportEscapeHtml;
    const info = _reportSchoolInfo();
    const iconHtml = info.logo
        ? `<img src="${esc(info.logo)}" alt="School Logo" style="width:100%;height:100%;object-fit:cover;border-radius:10px;display:block;">`
        : `<i class="fas fa-graduation-cap"></i>`;
    return `
                <div class="report-card__brand">
                    <div class="report-card__brand-icon">${iconHtml}</div>
                    <div>
                        <div class="report-card__brand-name">${esc(info.name)}</div>
                        <div class="report-card__brand-sub">${esc(subtitle)}</div>
                    </div>
                </div>`;
}

/* Footer line — "Generated <date> · <School Name>" using the same source
   of truth as the header, instead of a hardcoded brand/school string. */
function _reportFooterHtml(dateStr) {
    const esc = _reportEscapeHtml;
    const info = _reportSchoolInfo();
    return `Generated ${esc(dateStr)} · ${esc(info.name)}`;
}

/* Open the report card in a new window for reliable, full-page printing.
   Solves the "only top of report prints" bug caused by the modal's
   fixed positioning + max-height + overflow:hidden clipping. */
function _printReportNode(node, title) {
    if (!node) { toast("Nothing to print"); return; }
    const w = window.open("", "_blank", "width=900,height=1100");
    if (!w) { toast("Pop-up blocked — please allow pop-ups to print."); return; }
    const html = node.innerHTML;
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${_reportEscapeHtml(title || "Attendance Report")}</title>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
        <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet">
        <style>
            *{box-sizing:border-box;margin:0;padding:0;}
            html,body{background:#fff;color:#0f172a;font-family:'Inter',Arial,sans-serif;}
            body{padding:28px;}
            #print-wrap{max-width:820px;margin:0 auto;background:#ffffff;
                border:1px solid #e2e8f0;border-radius:14px;padding:28px 30px;
                box-shadow:0 4px 12px rgba(2,6,23,0.06);}
            .report-card__head{display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:16px;
                padding-bottom:20px;margin-bottom:20px;border-bottom:1px solid #eef0f4;}
            .report-card__brand{display:flex;align-items:center;gap:12px;}
            .report-card__brand-icon{width:40px;height:40px;border-radius:10px;
                background:rgba(99,102,241,0.1);color:#6366f1;overflow:hidden;flex-shrink:0;
                display:grid;place-items:center;font-size:1rem;}
            .report-card__brand-name{font-weight:700;font-size:1.02rem;letter-spacing:-0.01em;}
            .report-card__brand-sub{font-size:0.75rem;color:#64748b;letter-spacing:0.02em;margin-top:1px;}
            .report-card__period{text-align:right;background:#f8fafc;border:1px solid #eef0f4;border-radius:10px;padding:8px 14px;}
            .report-card__period-label{font-size:0.64rem;color:#6366f1;font-weight:700;text-transform:uppercase;letter-spacing:0.07em;}
            .report-card__period-value{font-weight:700;font-size:0.92rem;margin-top:2px;}
            .report-meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:24px;}
            .report-meta__item{background:#f8fafc;border:1px solid #eef0f4;border-radius:10px;padding:12px 14px;}
            .report-meta__item--full{grid-column:1/-1;}
            .report-meta__label{font-size:0.66rem;color:#64748b;font-weight:600;text-transform:uppercase;letter-spacing:0.06em;}
            .report-meta__value{font-weight:700;font-size:0.98rem;margin-top:3px;}
            h4{margin:0 0 12px;font-size:0.86rem;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;}
            .report-stats{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-bottom:24px;}
            .report-stat{position:relative;display:block;min-height:62px;
                padding:11px 14px 11px 58px;border-radius:12px;background:var(--rs-bg,#f8fafc);border:1px solid var(--rs-border,#eef0f4);}
            .report-stat::before{position:absolute;left:14px;top:50%;transform:translateY(-50%);width:38px;height:38px;border-radius:9px;display:flex;align-items:center;justify-content:center;
                font-family:"Font Awesome 6 Free";font-weight:900;font-size:14px;background:var(--rs-icon-bg,rgba(100,116,139,0.12));color:var(--rs-accent,#64748b);content:"\f0ce";}
            .report-stat--present{--rs-accent:#10b981;--rs-icon-bg:rgba(16,185,129,0.12);--rs-bg:rgba(16,185,129,0.05);--rs-border:rgba(16,185,129,0.18);}
            .report-stat--present::before{content:"\f00c";}
            .report-stat--absent{--rs-accent:#f43f5e;--rs-icon-bg:rgba(244,63,94,0.12);--rs-bg:rgba(244,63,94,0.05);--rs-border:rgba(244,63,94,0.18);}
            .report-stat--absent::before{content:"\f00d";}
            .report-stat--leave{--rs-accent:#f59e0b;--rs-icon-bg:rgba(245,158,11,0.12);--rs-bg:rgba(245,158,11,0.05);--rs-border:rgba(245,158,11,0.18);}
            .report-stat--leave::before{content:"\f017";}
            .report-stat--pct{--rs-accent:#6366f1;--rs-icon-bg:rgba(99,102,241,0.12);--rs-bg:rgba(99,102,241,0.05);--rs-border:rgba(99,102,241,0.18);}
            .report-stat--pct::before{content:"\f295";}
            .report-stat__label{display:block;font-size:0.66rem;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:#64748b;line-height:1.3;}
            .report-stat__value{display:block;margin-top:3px;font-size:1.28rem;font-weight:800;color:#0f172a;line-height:1.2;}
            .report-section{margin-top:20px;}
            .report-reasons-list{list-style:none;display:grid;gap:6px;}
            .report-reasons-list li{display:flex;justify-content:space-between;align-items:center;
                padding:10px 12px;background:#f8fafc;border:1px solid #eef0f4;border-radius:10px;font-size:0.86rem;}
            .report-reasons-list .rank{display:inline-grid;place-items:center;width:20px;height:20px;border-radius:50%;
                background:rgba(99,102,241,0.12);color:#4f46e5;font-size:0.68rem;font-weight:700;margin-right:10px;}
            .report-reasons-list .count{background:#eef2ff;color:#4338ca;font-weight:700;padding:3px 10px;border-radius:999px;font-size:0.76rem;}
            .report-empty-reasons{padding:14px 12px;background:#f8fafc;border:1px dashed #cbd5e1;border-radius:10px;color:#64748b;font-size:0.85rem;text-align:center;}
            .report-rating{margin-top:4px;padding:14px 16px;border-radius:12px;text-align:center;font-size:0.95rem;
                border:1px solid #eef0f4;background:#f8fafc;}
            .report-rating strong{font-size:1.05rem;}
            .report-rating--excellent{background:rgba(16,185,129,0.08);border-color:rgba(16,185,129,0.3);color:#065f46;}
            .report-rating--good{background:rgba(59,130,246,0.08);border-color:rgba(59,130,246,0.3);color:#1e40af;}
            .report-rating--average,.report-rating--moderate{background:rgba(245,158,11,0.1);border-color:rgba(245,158,11,0.32);color:#92400e;}
            .report-rating--poor,.report-rating--bad{background:rgba(244,63,94,0.08);border-color:rgba(244,63,94,0.3);color:#9f1239;}
            .report-paragraph{margin-top:16px;padding:16px 18px;border-radius:12px;border-left:3px solid #6366f1;
                background:#f8fafc;color:#334155;font-size:0.88rem;line-height:1.6;}
            .report-signature{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:34px;padding-top:20px;border-top:1px dashed #cbd5e1;}
            .report-signature__block{font-size:0.8rem;color:#475569;}
            .report-signature__line{height:1px;background:#cbd5e1;margin:38px 0 8px;}
            .report-footer{margin-top:20px;padding-top:14px;border-top:1px solid #eef0f4;font-size:0.7rem;color:#94a3b8;text-align:center;}
            * { -webkit-print-color-adjust:exact; print-color-adjust:exact; color-adjust:exact; }
            @page{ size:A4; margin:14mm; }
            @media print{
                button{display:none;}
                html,body{width:100%;height:auto;}
                body{padding:0;}
                #print-wrap{max-width:none;width:100%;margin:0;border:none;border-radius:0;
                    padding:0;box-shadow:none;}
                .report-card__head,.report-meta,.report-stats,.report-signature{break-inside:avoid;page-break-inside:avoid;}
            }
        </style></head><body>
        <div id="print-wrap">${html}</div>
        <script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>
        </body></html>`);
    w.document.close();
}

/* Share a report card as an image via Web Share API or download fallback. */
async function _shareReportNode(node, title, text) {
    if (!node) { toast("Nothing to share"); return; }
    if (typeof html2canvas !== "function") {
        toast("Image library not loaded — please reload the page");
        return;
    }
    try {
        const canvas = await html2canvas(node, { backgroundColor: "#ffffff", scale: 2, useCORS: true });
        const dataUrl = canvas.toDataURL("image/png");
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], "attendance-report.png", { type: "image/png" });

        if (window.SoftSchoolShare) {
            const r = await window.SoftSchoolShare.shareBlob(blob, "attendance-report.png", { title, text });
            if (r === "saved") toast("Image saved to your device");
            return;
        }
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title, text });
            return;
        }
        // Fallback: download image + open WhatsApp web
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = "attendance-report.png";
        document.body.appendChild(a); a.click(); a.remove();

        const waUrl = "https://wa.me/?text=" + encodeURIComponent(text + " (image saved to your device — attach it to the WhatsApp chat)");
        window.open(waUrl, "_blank", "noopener");
        toast("Image downloaded — attach it in WhatsApp");
    } catch (err) {
        if (err && err.name === "AbortError") return;
        console.warn("share failed", err);
        toast("Sharing was cancelled");
    }
}

/* Find the class teacher / class incharge name for a given class. */
function _getClassTeacher(className) {
    if (!className) return "Not Assigned";
    // Reads from CLASS_CONFIGS / STAFF_DB, which are populated from the
    // backend by refreshLiveData() — no localStorage involved.
    try {
        const cfg = CLASS_CONFIGS.find(c => c && c.name === className);
        if (cfg) {
            const t = cfg.classTeacher || cfg.teacher || cfg.incharge || cfg.classIncharge;
            if (t) return t;
        }
    } catch(e) {}
    try {
        const teaching = STAFF_DB['Teaching'] || [];
        const match = teaching.find(s => {
            const assigned = s.classTeacherOf || s.classTeacher || s.classIncharge || s.assignedClass;
            return assigned && String(assigned).trim() === className;
        });
        if (match && match.name) return match.name;
    } catch(e) {}
    return "Not Assigned";
}

/* Build a performance paragraph from a rating + stats. */
function _performanceParagraph(ratingCls, pct, scopeName) {
    const period = scopeName || "this period";
    switch (ratingCls) {
        case "excellent":
            return `Attendance for ${SSX.esc(period)} has been <strong>excellent</strong> at ${pct}%. Consistent presence reflects strong discipline, engagement and a positive academic attitude. Keep up this outstanding commitment.`;
        case "good":
            return `Attendance for ${SSX.esc(period)} has been <strong>good</strong> at ${pct}%. Engagement is steady and reliable; a small reduction in absences would push this into the excellent range.`;
        case "moderate":
        case "average":
            return `Attendance for ${SSX.esc(period)} has been <strong>moderate</strong> at ${pct}%. There is clear room for improvement — irregular attendance can begin to affect academic progress and continuity of learning.`;
        case "poor":
        case "bad":
        default:
            return `Attendance for ${SSX.esc(period)} has been <strong>poor</strong> at ${pct}%. This level of absence is a serious concern and is likely to impact academic performance. Immediate corrective action and closer monitoring are recommended.`;
    }
}

/* ============================================================
   STUDENT ATTENDANCE REPORT
   ============================================================ */
(function initStudentAttendanceReport() {
    if (typeof document === "undefined") return;

    const RANGE_DAYS = { week: 7, month: 30, year: 365 };
    const RANGE_LABEL = { week: "Last 1 Week", month: "Last 1 Month", year: "Last 1 Year" };

    document.addEventListener("DOMContentLoaded", () => {
        const openBtn   = document.getElementById("open-student-report-btn");
        const modal     = document.getElementById("student-report-modal");
        if (!openBtn || !modal) return;

        const scopeView  = document.getElementById("student-report-scope");
        const resultView = document.getElementById("student-report-result");
        const reportCard = document.getElementById("student-report-card");
        const shareBtn   = document.getElementById("student-report-share-btn");
        const printBtn   = document.getElementById("student-report-print-btn");

        function openModal() {
            if (!state.studentRecord) {
                toast("Open a student's record first");
                return;
            }
            modal.classList.remove("hidden");
            showScope();
        }
        function closeModal() { modal.classList.add("hidden"); }
        function showScope()  { scopeView.classList.remove("hidden");  resultView.classList.add("hidden"); }
        function showResult() { scopeView.classList.add("hidden");     resultView.classList.remove("hidden"); }

        openBtn.addEventListener("click", openModal);
        modal.querySelectorAll("[data-close-student-report]").forEach(el =>
            el.addEventListener("click", closeModal));
        modal.querySelectorAll("[data-back-student-scope]").forEach(el =>
            el.addEventListener("click", showScope));

        modal.querySelectorAll(".scope-btn[data-student-scope]").forEach(btn => {
            btn.addEventListener("click", () => {
                const scope = btn.getAttribute("data-student-scope");
                const data  = buildStudentReport(scope);
                reportCard.innerHTML = renderStudentReport(data);
                showResult();
            });
        });

        // FIXED: previously called undefined shareReport/printReport — buttons did nothing
        shareBtn.addEventListener("click", () => {
            const s = state.studentRecord || {};
            _shareReportNode(reportCard, "Student Attendance Report",
                `Student Attendance Report — ${s.name || ""} (${s.regNo || ""})`);
        });
        printBtn.addEventListener("click", () => {
            const s = state.studentRecord || {};
            _printReportNode(reportCard, `Attendance Report — ${s.name || ""}`);
        });
    });

    function _ratingFor(pct) {
        if (pct >= 95) return { label: "Excellent", cls: "excellent" };
        if (pct >= 85) return { label: "Good",      cls: "good" };
        if (pct >= 75) return { label: "Moderate",  cls: "moderate" };
        return            { label: "Poor",         cls: "poor" };
    }

    /* ---------- AGGREGATION ---------- */
    function buildStudentReport(scope) {
        const student = state.studentRecord;
        const days = RANGE_DAYS[scope];

        const allRecords = buildStudentFullHistory(student.regNo);
        const filtered = allRecords.filter(r => _recordWithinRange(r.date, String(days)));

        let present = 0, absent = 0, leave = 0;
        const reasonCounts = {};
        filtered.forEach(r => {
            if (r.status === "present") present++;
            else if (r.status === "absent") absent++;
            else if (r.status === "leave") {
                leave++;
                const reason = (r.reason || "Unspecified").trim() || "Unspecified";
                reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
            }
        });

        const totalMarkable = present + absent + leave;
        const pct = totalMarkable ? Math.round((present / totalMarkable) * 1000) / 10 : 0;
        const rating = _ratingFor(pct);

        const topReasons = Object.entries(reasonCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 2);

        return {
            student,
            classTeacher: _getClassTeacher(student.class),
            scope,
            periodLabel: RANGE_LABEL[scope],
            totalMarkable, present, absent, leave,
            attendancePct: pct,
            rating,
            topReasons,
            generatedAt: new Date(),
        };
    }

    /* ---------- RENDER ---------- */
    function renderStudentReport(d) {
        const s = d.student;
        const esc = _reportEscapeHtml;
        const dateStr = d.generatedAt.toLocaleString();
        const reasonsHtml = d.topReasons.length
            ? `<ol class="report-reasons-list">${
                d.topReasons.map(([reason, count], i) =>
                    `<li><span><span class="rank">${i+1}</span>${esc(reason)}</span><span class="count">${count}</span></li>`
                ).join("")
              }</ol>`
            : `<div class="report-empty-reasons">No leave reasons recorded in this period.</div>`;

        const paragraph = _performanceParagraph(d.rating.cls, d.attendancePct, d.periodLabel);

        return `
            <div class="report-card__head">${_reportBrandHeadHtml("Student Attendance Report")}
                <div class="report-card__period">
                    <div class="report-card__period-label">Period</div>
                    <div class="report-card__period-value">${esc(d.periodLabel)}</div>
                </div>
            </div>

            <div class="report-meta">
                <div class="report-meta__item">
                    <div class="report-meta__label">Student Name</div>
                    <div class="report-meta__value">${esc(s.name)}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Reg No</div>
                    <div class="report-meta__value">${esc(s.regNo)}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Class</div>
                    <div class="report-meta__value">${esc(s.class)}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Section</div>
                    <div class="report-meta__value">${esc(s.section)}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Guardian</div>
                    <div class="report-meta__value">${esc(s.guardian || "—")}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Class Teacher</div>
                    <div class="report-meta__value">${esc(d.classTeacher)}</div>
                </div>
            </div>

            <h4>Attendance Summary</h4>
            <div class="report-stats">
                <div class="report-stat">
                    <span class="report-stat__label">Total Markable Days</span>
                    <span class="report-stat__value">${d.totalMarkable}</span>
                </div>
                <div class="report-stat report-stat--present">
                    <span class="report-stat__label">Total Presence</span>
                    <span class="report-stat__value">${SSX.esc(d.present)}</span>
                </div>
                <div class="report-stat report-stat--absent">
                    <span class="report-stat__label">Total Absence</span>
                    <span class="report-stat__value">${SSX.esc(d.absent)}</span>
                </div>
                <div class="report-stat report-stat--leave">
                    <span class="report-stat__label">Total Leaves</span>
                    <span class="report-stat__value">${SSX.esc(d.leave)}</span>
                </div>
                <div class="report-stat report-stat--pct">
                    <span class="report-stat__label">Attendance %</span>
                    <span class="report-stat__value">${d.attendancePct}%</span>
                </div>
            </div>

            <div class="report-section">
                <h4>Top 2 Leave Reasons</h4>
                ${reasonsHtml}
            </div>

            <div class="report-rating report-rating--${SSX.esc(d.rating.cls)}">
                Overall Performance: <strong>${d.rating.label}</strong>
            </div>

            <div class="report-paragraph">${paragraph}</div>

            <div class="report-signature">
                <div class="report-signature__block">
                    <div class="report-signature__line"></div>
                    Class Teacher (${esc(d.classTeacher)})
                </div>
                <div class="report-signature__block">
                    <div class="report-signature__line"></div>
                    Principal / Administrator
                </div>
            </div>

            <div class="report-footer">
                ${_reportFooterHtml(dateStr)}
            </div>
        `;
    }
})();

/* ============================================================
   CLASS ATTENDANCE REPORT (Monthly view → "Generate Report")
   ============================================================ */
(function initAttendanceReport() {
    if (typeof document === "undefined") return;

    const MONTH_NAMES = ["January","February","March","April","May","June",
                         "July","August","September","October","November","December"];

    document.addEventListener("DOMContentLoaded", () => {
        const openBtn = document.getElementById("open-report-btn");
        const modal   = document.getElementById("report-modal");
        if (!openBtn || !modal) return;

        const scopeView   = document.getElementById("report-scope");
        const resultView  = document.getElementById("report-result");
        const reportCard  = document.getElementById("report-card");
        const shareBtn    = document.getElementById("report-share-btn");
        const printBtn    = document.getElementById("report-print-btn");

        function openModal() {
            if (!state.monthlyClass) {
                toast("Open a class first to generate its report");
                return;
            }
            modal.classList.remove("hidden");
            showScope();
        }
        function closeModal() { modal.classList.add("hidden"); }
        function showScope()  { scopeView.classList.remove("hidden"); resultView.classList.add("hidden"); }
        function showResult() { scopeView.classList.add("hidden");    resultView.classList.remove("hidden"); }

        openBtn.addEventListener("click", openModal);
        modal.querySelectorAll("[data-close-report]").forEach(el =>
            el.addEventListener("click", closeModal));
        modal.querySelectorAll("[data-back-scope]").forEach(el =>
            el.addEventListener("click", showScope));

        modal.querySelectorAll(".scope-btn").forEach(btn => {
            btn.addEventListener("click", () => {
                const scope = btn.getAttribute("data-scope");
                if (!scope) return;
                const data  = buildReport(scope);
                reportCard.innerHTML = renderReport(data);
                showResult();
            });
        });

        shareBtn.addEventListener("click", () => {
            const cls = state.monthlyClass;
            _shareReportNode(reportCard, "Class Attendance Report",
                `Attendance Report — ${cls ? cls.name : ""}`);
        });
        printBtn.addEventListener("click", () => {
            const cls = state.monthlyClass;
            _printReportNode(reportCard, `Attendance Report — ${cls ? cls.name : ""}`);
        });
    });

    function _ratingFor(pct) {
        if (pct >= 95) return { label: "Excellent", cls: "excellent" };
        if (pct >= 85) return { label: "Good",      cls: "good" };
        if (pct >= 75) return { label: "Moderate",  cls: "moderate" };
        return            { label: "Poor",         cls: "poor" };
    }

    /* ---------- AGGREGATION ---------- */
    function buildReport(scope) {
        const cls = state.monthlyClass;
        const now = new Date();
        let year, month, periodLabel, weekStart = null;

        if (scope === "week") {
            weekStart = _getWeekStart(state.monthlyWeekStart || now);
            const weekEnd = new Date(weekStart);
            weekEnd.setDate(weekStart.getDate() + 6);
            periodLabel = _formatWeekLabel(weekStart);
            year = null; month = null;
        } else if (scope === "month") {
            const d = state.monthlyDate || now;
            year  = d.getFullYear();
            month = d.getMonth();
            periodLabel = `${MONTH_NAMES[month]} ${year}`;
        } else {
            year  = now.getFullYear();
            month = null;
            periodLabel = `Year ${year}`;
        }

        const allStudents = STUDENTS.filter(s => s.class === cls.name);
        const sectionMap = {};
        allStudents.forEach(s => {
            sectionMap[s.section] = (sectionMap[s.section] || 0) + 1;
        });
        const sectionsLine = Object.keys(sectionMap).sort()
            .map(sec => `${sec} (${sectionMap[sec]})`).join(", ") || "—";

        let present = 0, absent = 0, leave = 0;
        const reasonCounts = {};
        const studentIds = new Set(allStudents.map(s => s.regNo));

        // Use in-memory cache — only today's session data is available
        const today = todayKey();
        const cachedRecords = todayAttendanceCache[cls.name];
        if (cachedRecords) {
            // Check if today falls within the requested scope
            let inScope = false;
            const todayDate = new Date(today);
            if (scope === "week") {
                const ws = weekStart;
                const we = new Date(ws); we.setDate(ws.getDate() + 6);
                inScope = todayDate >= ws && todayDate <= we;
            } else {
                if (year !== null && todayDate.getFullYear() === year) {
                    inScope = (month === null || todayDate.getMonth() === month);
                }
            }
            if (inScope) {
                Object.entries(cachedRecords).forEach(([sid, entry]) => {
                    if (!studentIds.has(sid)) return;
                    const st = entry && entry.status;
                    if (st === "present")      present++;
                    else if (st === "absent")  absent++;
                    else if (st === "leave") {
                        leave++;
                        const reason = (entry.reason || "Unspecified").trim() || "Unspecified";
                        reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
                    }
                });
            }
        }

        const totalMarks = present + absent + leave;
        const pct = totalMarks ? Math.round((present / totalMarks) * 1000) / 10 : 0;
        const rating = _ratingFor(pct);

        const topReasons = Object.entries(reasonCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        return {
            className: cls.name,
            classTeacher: _getClassTeacher(cls.name),
            sectionsLine,
            totalStudents: allStudents.length,
            periodLabel,
            scope,
            present, absent, leave,
            totalMarks,
            attendancePct: pct,
            rating,
            topReasons,
            generatedAt: new Date(),
        };
    }

    /* ---------- RENDER ---------- */
    function renderReport(d) {
        const esc = _reportEscapeHtml;
        const dateStr = d.generatedAt.toLocaleString();
        const reasonsHtml = d.topReasons.length
            ? `<ol class="report-reasons-list">${
                d.topReasons.map(([reason, count], i) =>
                    `<li><span><span class="rank">${i+1}</span>${esc(reason)}</span><span class="count">${count}</span></li>`
                ).join("")
              }</ol>`
            : `<div class="report-empty-reasons">No leave reasons recorded in this period.</div>`;

        const paragraph = _performanceParagraph(d.rating.cls, d.attendancePct, d.periodLabel);

        return `
            <div class="report-card__head">${_reportBrandHeadHtml("Class Attendance Report")}
                <div class="report-card__period">
                    <div class="report-card__period-label">${d.scope === "week" ? "Week" : d.scope === "month" ? "Month" : "Year"}</div>
                    <div class="report-card__period-value">${esc(d.periodLabel)}</div>
                </div>
            </div>

            <div class="report-meta">
                <div class="report-meta__item">
                    <div class="report-meta__label">Class</div>
                    <div class="report-meta__value">${esc(d.className)}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Class Teacher</div>
                    <div class="report-meta__value">${esc(d.classTeacher)}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Sections</div>
                    <div class="report-meta__value">${esc(d.sectionsLine)}</div>
                </div>
                <div class="report-meta__item">
                    <div class="report-meta__label">Total Students</div>
                    <div class="report-meta__value">${d.totalStudents}</div>
                </div>
            </div>

            <h4>Attendance Summary</h4>
            <div class="report-stats">
                <div class="report-stat">
                    <span class="report-stat__label">Total Markable</span>
                    <span class="report-stat__value">${d.totalMarks}</span>
                </div>
                <div class="report-stat report-stat--present">
                    <span class="report-stat__label">Total Present</span>
                    <span class="report-stat__value">${SSX.esc(d.present)}</span>
                </div>
                <div class="report-stat report-stat--absent">
                    <span class="report-stat__label">Total Absent</span>
                    <span class="report-stat__value">${SSX.esc(d.absent)}</span>
                </div>
                <div class="report-stat report-stat--leave">
                    <span class="report-stat__label">Total Leave</span>
                    <span class="report-stat__value">${SSX.esc(d.leave)}</span>
                </div>
                <div class="report-stat report-stat--pct">
                    <span class="report-stat__label">Attendance %</span>
                    <span class="report-stat__value">${d.attendancePct}%</span>
                </div>
            </div>

            <div class="report-section">
                <h4>Top 5 Leave Reasons</h4>
                ${reasonsHtml}
            </div>

            <div class="report-rating report-rating--${SSX.esc(d.rating.cls)}">
                Overall Class Performance: <strong>${d.rating.label}</strong>
            </div>

            <div class="report-paragraph">${paragraph}</div>

            <div class="report-signature">
                <div class="report-signature__block">
                    <div class="report-signature__line"></div>
                    Class Teacher (${esc(d.classTeacher)})
                </div>
                <div class="report-signature__block">
                    <div class="report-signature__line"></div>
                    Principal / Administrator
                </div>
            </div>

            <div class="report-footer">
                ${_reportFooterHtml(dateStr)}
            </div>
        `;
    }
})();

/* ============================================================
   STAFF MONTHLY GRID + STAFF INDIVIDUAL RECORD + STAFF REPORTS
   Mirrors the student monthly / record / report flow.
   ============================================================ */
state.staffMonthlyDate   = new Date();
state.staffMonthlySearch = "";
state.staffRecord        = null;
state.staffRecordSearch  = "";
state.staffRecordRange   = "30";

async function openStaffMonthly() {
    await refreshLiveData();
    state.staffMonthlyDate = new Date();
    state.staffMonthlySearch = "";
    state.staffMonthlyViewPeriod = "week";
    state.staffMonthlyWeekStart = _getWeekStart(new Date());
    const si = document.getElementById("staff-monthly-search");
    if (si) si.value = "";
    // Reset period switcher
    document.querySelectorAll("#staff-period-switcher .period-btn").forEach(b => {
        b.classList.toggle("active", b.getAttribute("data-staff-period") === "week");
    });
    hideAllStages();
    show("#stage-staff-monthly");
    renderStaffMonthly();
}

function renderStaffMonthly() {
    const period = state.staffMonthlyViewPeriod || "week";

    // Build day columns
    let days = [];
    let labelText = "";

    if (period === "week") {
        const ws = state.staffMonthlyWeekStart || _getWeekStart(new Date());
        state.staffMonthlyWeekStart = ws;
        labelText = "Week: " + _formatWeekLabel(ws);
        for (let i = 0; i < 7; i++) {
            const d = new Date(ws);
            d.setDate(ws.getDate() + i);
            const wd = d.getDay();
            days.push({
                dateKey: `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`,
                wd, isWeekend: wd === 0 || wd === 6,
                label: `${_WD[wd]}\n${d.getDate()}/${d.getMonth()+1}`
            });
        }
    } else if (period === "month") {
        const d = state.staffMonthlyDate;
        const year = d.getFullYear(), month = d.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        labelText = `${_MONTHS[month]} ${year}`;
        for (let day = 1; day <= daysInMonth; day++) {
            const wd = new Date(year, month, day).getDay();
            days.push({
                dateKey: `${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`,
                wd, isWeekend: wd === 0 || wd === 6,
                label: `${_WD[wd]}\n${day}`
            });
        }
    } else { // year
        const year = state.staffMonthlyDate.getFullYear();
        labelText = `Year ${year}`;
        for (let m = 0; m < 12; m++) {
            days.push({ dateKey: null, monthIndex: m, year, label: _MONTHS[m].slice(0,3), isWeekend: false, isMonthCol: true });
        }
    }

    const label = document.getElementById("staff-month-label");
    if (label) label.textContent = labelText;

    const q = (state.staffMonthlySearch || "").trim().toLowerCase();
    const staff = STAFF.filter(s => !q || s.name.toLowerCase().includes(q) || s.id.toLowerCase().includes(q) || (s.role||"").toLowerCase().includes(q));

    const table = document.getElementById("staff-monthly-table");
    const emptyEl = document.getElementById("staff-monthly-empty");
    if (staff.length === 0) {
        table.innerHTML = "";
        emptyEl.innerHTML = STAFF.length === 0
            ? `<i class="fas fa-user-slash"></i><p>No staff found. Add staff in <a href="manage-staff.html" style="color:var(--accent);">Staff Management</a>.</p>`
            : `<i class="fas fa-search"></i><p>No staff match your search.</p>`;
        emptyEl.classList.remove("hidden");
        return;
    }
    emptyEl.classList.add("hidden");

    // Pre-load records from in-memory cache
    const dayRecords = {};
    if (period !== "year") {
        const today = todayKey();
        days.forEach(col => {
            if (col.dateKey === today && todayStaffAttendanceCache) {
                dayRecords[col.dateKey] = todayStaffAttendanceCache;
            } else {
                dayRecords[col.dateKey] = null;
            }
        });
    }

    // Year: aggregate per month — data comes from backend, not available in session cache
    const yearMonthData = {};

    let headHtml = `<thead><tr>
        <th class="col-id" rowspan="2">Staff ID</th>
        <th class="col-name" rowspan="2">Name <span style="font-weight:400;font-size:0.65rem;color:var(--text-muted);">(double-click for full record)</span></th>
        <th class="col-guardian" rowspan="2">Job</th>
        <th colspan="${days.length}" style="background:var(--bg-secondary);">
            <span class="mark-P">P</span>=Present &nbsp;
            <span class="mark-A">A</span>=Absent &nbsp;
            <span class="mark-L">L</span>=Leave
        </th>
        <th rowspan="2">P</th>
        <th rowspan="2">A</th>
        <th rowspan="2">L</th>
    </tr><tr>`;

    days.forEach(col => {
        const parts = col.label.split("\n");
        headHtml += `<th class="${col.isWeekend ? "day-weekend" : ""}">
            <div style="font-size:0.68rem;color:var(--text-muted);">${parts[0]}</div>
            <div>${parts[1] || ""}</div>
        </th>`;
    });
    headHtml += `</tr></thead>`;

    let bodyHtml = "<tbody>";
    staff.forEach(s => {
        let p=0,a=0,l=0;
        let rowHtml = `<tr class="clickable-row" data-staffid="${escapeHtml(s.id)}" title="Double-click to view full attendance record">
            <td class="col-id"><span class="id-badge">${escapeHtml(s.id)}</span></td>
            <td class="col-name">${escapeHtml(s.name)}</td>
            <td class="col-guardian">${escapeHtml(s.role || "—")}</td>`;

        if (period === "year") {
            days.forEach(col => {
                const mData = (yearMonthData[col.monthIndex] || {})[s.id] || {p:0,a:0,l:0};
                p += mData.p; a += mData.a; l += mData.l;
                const total = mData.p + mData.a + mData.l;
                const pct = total ? Math.round(mData.p/total*100) : null;
                const display = pct !== null ? `${pct}%` : "–";
                const cls2 = pct === null ? "mark-empty" : pct >= 85 ? "mark-P" : pct >= 60 ? "mark-L" : "mark-A";
                rowHtml += `<td><span class="mark ${cls2}" style="font-size:0.72rem;">${display}</span></td>`;
            });
        } else {
            days.forEach(col => {
                const recs = dayRecords[col.dateKey];
                let mark = "–", cls2 = "mark-empty";
                if (recs && recs[s.id]) {
                    const st = recs[s.id].status;
                    if (st === "present")     { mark = "P"; cls2 = "mark-P"; p++; }
                    else if (st === "absent") { mark = "A"; cls2 = "mark-A"; a++; }
                    else if (st === "leave")  { mark = "L"; cls2 = "mark-L"; l++; }
                }
                rowHtml += `<td class="${col.isWeekend ? "day-weekend" : ""}"><span class="mark ${cls2}">${mark}</span></td>`;
            });
        }

        rowHtml += `<td class="mark-P"><strong>${p}</strong></td>
                    <td class="mark-A"><strong>${a}</strong></td>
                    <td class="mark-L"><strong>${l}</strong></td></tr>`;
        bodyHtml += rowHtml;
    });
    bodyHtml += "</tbody>";

    table.innerHTML = headHtml + bodyHtml;

    table.querySelectorAll("tbody tr.clickable-row").forEach(row => {
        row.addEventListener("dblclick", () => {
            const sid = row.getAttribute("data-staffid");
            const member = STAFF.find(x => x.id === sid);
            if (member) openStaffRecord(member);
        });
    });
}

/* ---------- Staff monthly toolbar wiring (init once on DOM ready) ---------- */
document.addEventListener("DOMContentLoaded", () => {
    const prev = document.getElementById("staff-month-prev");
    const next = document.getElementById("staff-month-next");
    const search = document.getElementById("staff-monthly-search");
    if (prev) prev.addEventListener("click", () => {
        const period = state.staffMonthlyViewPeriod || "week";
        if (period === "week") {
            state.staffMonthlyWeekStart = new Date(state.staffMonthlyWeekStart);
            state.staffMonthlyWeekStart.setDate(state.staffMonthlyWeekStart.getDate() - 7);
        } else if (period === "month") {
            const d = new Date(state.staffMonthlyDate);
            d.setDate(1); d.setMonth(d.getMonth() - 1);
            state.staffMonthlyDate = d;
        } else {
            const d = new Date(state.staffMonthlyDate);
            d.setFullYear(d.getFullYear() - 1);
            state.staffMonthlyDate = d;
        }
        renderStaffMonthly();
    });
    if (next) next.addEventListener("click", () => {
        const period = state.staffMonthlyViewPeriod || "week";
        if (period === "week") {
            state.staffMonthlyWeekStart = new Date(state.staffMonthlyWeekStart);
            state.staffMonthlyWeekStart.setDate(state.staffMonthlyWeekStart.getDate() + 7);
        } else if (period === "month") {
            const d = new Date(state.staffMonthlyDate);
            d.setDate(1); d.setMonth(d.getMonth() + 1);
            state.staffMonthlyDate = d;
        } else {
            const d = new Date(state.staffMonthlyDate);
            d.setFullYear(d.getFullYear() + 1);
            state.staffMonthlyDate = d;
        }
        renderStaffMonthly();
    });
    if (search) search.addEventListener("input", (e) => {
        state.staffMonthlySearch = e.target.value;
        renderStaffMonthly();
    });

    /* Print / Share for the full-staff monthly grid */
    const printBtn = document.getElementById("staff-monthly-print-btn");
    if (printBtn) {
        printBtn.addEventListener("click", () => {
            const d = state.staffMonthlyDate;
            const title = `Staff Monthly Attendance — ${_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
            const tableHtml = document.querySelector("#stage-staff-monthly .table-card").outerHTML;
            const dateStr = new Date().toLocaleDateString(undefined,{weekday:'long',year:'numeric',month:'long',day:'numeric'});
            const w = window.open("", "_blank", "width=1200,height=900");
            if (!w) { toast("Pop-up blocked — please allow pop-ups to print."); return; }
            w.document.write(`<!doctype html><html><head><title>${title}</title>
                <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet">
                <style>
                    body{font-family:Inter,Arial,sans-serif;padding:20px;color:#0f172a;}
                    h1{font-size:20px;margin:0 0 4px;} .sub{color:#64748b;font-size:12px;margin-bottom:14px;}
                    table{width:100%;border-collapse:collapse;font-size:11px;}
                    th,td{border:1px solid #cbd5e1;padding:4px 6px;text-align:center;}
                    th{background:#f1f5f9;}
                    .mark-P{color:#15803d;font-weight:700;} .mark-A{color:#b91c1c;font-weight:700;}
                    .mark-L{color:#a16207;font-weight:700;} .mark-empty{color:#94a3b8;}
                    .id-badge{font-family:monospace;background:#f1f5f9;padding:1px 4px;border-radius:3px;font-size:10px;}
                    .day-weekend{background:#f8fafc;}
                    * { -webkit-print-color-adjust:exact; print-color-adjust:exact; color-adjust:exact; }
                    @page{ size:A4 landscape; margin:10mm; }
                    @media print { button{display:none;} }
                </style></head><body>
                <h1>${title}</h1>
                <div class="sub">${_reportEscapeHtml(_reportSchoolInfo().name)} &middot; ${dateStr}</div>
                ${tableHtml}
                <script>window.onload=()=>setTimeout(()=>window.print(),300);<\/script>
                </body></html>`);
            w.document.close();
        });
    }
    const shareBtn = document.getElementById("staff-monthly-share-btn");
    if (shareBtn) {
        shareBtn.addEventListener("click", async () => {
            const d = state.staffMonthlyDate;
            const title = `Staff Monthly Attendance — ${_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
            const table = document.getElementById("staff-monthly-table");
            let text = `${title}\n${new Date().toLocaleDateString()}\n\n`;
            table.querySelectorAll("tbody tr").forEach(tr => {
                const cells = [...tr.querySelectorAll("td")].slice(0, 3).map(td => td.innerText.trim());
                const tail = [...tr.querySelectorAll("td")].slice(-3).map(td => td.innerText.trim());
                text += cells.join(" | ") + "  →  P:" + tail[0] + " A:" + tail[1] + " L:" + tail[2] + "\n";
            });
            try {
                if (window.SoftSchoolShare && window.SoftSchoolShare.isNative()) {
                    const r = await window.SoftSchoolShare.shareText(text, title);
                    if (r === "shared") toast("Shared");
                    else if (r === "copied") toast("Report copied to clipboard");
                }
                else if (navigator.share) { await navigator.share({ title, text }); toast("Shared"); }
                else if (navigator.clipboard) { await navigator.clipboard.writeText(text); toast("Report copied to clipboard"); }
                else { const w = window.open(""); w.document.write("<pre>"+SSX.esc(text)+"</pre>"); }
            } catch(e) {
                if (e && e.name === "AbortError") return;
                try { await navigator.clipboard.writeText(text); toast("Report copied"); } catch(_) { toast("Unable to share"); }
            }
        });
    }
});

/* ---------- INDIVIDUAL STAFF RECORD ---------- */
function buildStaffFullHistory(staffId) {
    return state.staffFullHistory || [];
}

function openStaffRecord(member) {
    state.staffRecord = member;
    state.staffRecordSearch = "";
    state.staffRecordRange = "30";
    state.staffFullHistory = []; // Reset history
    document.getElementById("staff-record-title").textContent = `${member.name} — Attendance Record`;
    const srch = document.getElementById("staff-record-search");
    if (srch) srch.value = "";
    document.querySelectorAll("#staff-record-filters .filter-btn").forEach(b => b.classList.remove("active"));
    const def = document.querySelector('#staff-record-filters .filter-btn[data-range="30"]');
    if (def) def.classList.add("active");

    const initials = member.name.split(/\s+/).map(w => w[0]).slice(0,2).join("").toUpperCase();
    document.getElementById("staff-record-profile").innerHTML = `
        <div class="record-avatar">${escapeHtml(initials || "?")}</div>
        <div class="record-meta">
            <span class="name">${escapeHtml(member.name)}</span>
            <span class="sub">Staff ID: ${escapeHtml(member.id)} &middot; ${escapeHtml(member.role || "")} &middot; ${escapeHtml(member.department || "")}</span>
        </div>
        <div class="record-tags">
            <div class="record-tag">Department: <strong>${escapeHtml(member.department || "—")}</strong></div>
        </div>
    `;
    hideAllStages();
    show("#stage-staff-record");
    renderStaffRecord();
    loadAttendanceFromDatabase(); // Fetch and render from MySQL backend
}

function renderStaffRecord() {
    const member = state.staffRecord;
    if (!member) return;
    const all = buildStaffFullHistory(member.id);
    const filtered = all
        .filter(r => _recordWithinRange(r.date, state.staffRecordRange))
        .filter(r => _matchesRecordSearch(r, state.staffRecordSearch));

    let p=0,a=0,l=0;
    filtered.forEach(r => { if(r.status==="present")p++; else if(r.status==="absent")a++; else if(r.status==="leave")l++; });
    const total = filtered.length;
    const pct = total ? Math.round((p/total)*1000)/10 : 0;

    document.getElementById("staff-record-kpis").innerHTML = `
        <div class="kpi-card"><div class="kpi-icon icon-indigo"><i class="fas fa-calendar-check"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Total Marked Days</div><div class="kpi-value">${total}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon icon-emerald"><i class="fas fa-check"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Present</div><div class="kpi-value">${p}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon icon-rose"><i class="fas fa-times"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Absent</div><div class="kpi-value">${a}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon icon-amber"><i class="fas fa-clock"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Leave</div><div class="kpi-value">${l}</div></div></div>
        <div class="kpi-card"><div class="kpi-icon icon-indigo"><i class="fas fa-percent"></i></div>
            <div class="kpi-meta"><div class="kpi-label">Attendance %</div><div class="kpi-value">${pct}%</div></div></div>
    `;

    const list = document.getElementById("staff-history-list");
    const empty = document.getElementById("staff-history-empty");
    list.innerHTML = "";
    if (filtered.length === 0) { empty.classList.remove("hidden"); return; }
    empty.classList.add("hidden");

    filtered.forEach(r => {
        const cls = r.status === "present" ? "present" : r.status === "absent" ? "absent" : "leave";
        const label = r.status.charAt(0).toUpperCase() + r.status.slice(1);
        const dateLabel = new Date(r.date).toLocaleDateString(undefined, { weekday:'short', year:'numeric', month:'short', day:'numeric' });
        const row = document.createElement("div");
        row.className = "history-row";
        row.innerHTML = `
            <span class="history-date">${escapeHtml(dateLabel)}</span>
            <span class="history-reason">${escapeHtml(r.reason) || "—"}</span>
            <span class="history-status ${cls}">${label}</span>
        `;
        list.appendChild(row);
    });
}

document.addEventListener("DOMContentLoaded", () => {
    const search = document.getElementById("staff-record-search");
    if (search) search.addEventListener("input", (e) => {
        state.staffRecordSearch = e.target.value.trim();
        renderStaffRecord();
    });
    document.querySelectorAll("#staff-record-filters .filter-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#staff-record-filters .filter-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.staffRecordRange = btn.getAttribute("data-range");
            renderStaffRecord();
        });
    });
});

/* ============================================================
   FULL STAFF ATTENDANCE REPORT (Staff Monthly view → Generate)
   ============================================================ */
(function initStaffFullReport() {
    if (typeof document === "undefined") return;
    const MONTH_NAMES = ["January","February","March","April","May","June",
                         "July","August","September","October","November","December"];

    document.addEventListener("DOMContentLoaded", () => {
        const openBtn = document.getElementById("open-staff-report-btn");
        const modal   = document.getElementById("staff-report-modal");
        if (!openBtn || !modal) return;
        const scopeView  = document.getElementById("staff-report-scope");
        const resultView = document.getElementById("staff-report-result");
        const card       = document.getElementById("staff-report-card");
        const shareBtn   = document.getElementById("staff-report-share-btn");
        const printBtn   = document.getElementById("staff-report-print-btn");

        function open()  { if (STAFF.length === 0) { toast("No staff to report on"); return; } modal.classList.remove("hidden"); showScope(); }
        function close() { modal.classList.add("hidden"); }
        function showScope()  { scopeView.classList.remove("hidden"); resultView.classList.add("hidden"); }
        function showResult() { scopeView.classList.add("hidden");    resultView.classList.remove("hidden"); }

        openBtn.addEventListener("click", open);
        modal.querySelectorAll("[data-close-staff-report]").forEach(el => el.addEventListener("click", close));
        modal.querySelectorAll("[data-back-staff-scope]").forEach(el => el.addEventListener("click", showScope));
        modal.querySelectorAll(".scope-btn[data-staff-scope]").forEach(btn => {
            btn.addEventListener("click", () => {
                const scope = btn.getAttribute("data-staff-scope");
                const data  = build(scope);
                card.innerHTML = render(data);
                showResult();
            });
        });
        shareBtn.addEventListener("click", () => _shareReportNode(card, "Staff Attendance Report", "Staff Attendance Report"));
        printBtn.addEventListener("click", () => _printReportNode(card, "Staff Attendance Report"));
    });

    function _ratingFor(pct) {
        if (pct >= 95) return { label: "Excellent", cls: "excellent" };
        if (pct >= 85) return { label: "Good",      cls: "good" };
        if (pct >= 75) return { label: "Moderate",  cls: "moderate" };
        return            { label: "Poor",         cls: "poor" };
    }

    function build(scope) {
        const now = new Date();
        let year, month, periodLabel, weekStart = null;
        if (scope === "week") {
            weekStart = _getWeekStart(state.staffMonthlyWeekStart || now);
            periodLabel = _formatWeekLabel(weekStart);
            year = null; month = null;
        } else if (scope === "month") {
            const d = state.staffMonthlyDate || now;
            year = d.getFullYear(); month = d.getMonth();
            periodLabel = `${MONTH_NAMES[month]} ${year}`;
        } else {
            year = now.getFullYear(); month = null;
            periodLabel = `Year ${year}`;
        }
        let present=0, absent=0, leave=0;
        const reasonCounts = {};
        const staffIds = new Set(STAFF.map(s => s.id));

        // Use in-memory cache — only today's session data is available
        const today = todayKey();
        if (todayStaffAttendanceCache) {
            let inScope = false;
            const todayDate = new Date(today);
            if (scope === "week") {
                const ws = weekStart;
                const we = new Date(ws); we.setDate(ws.getDate() + 6);
                inScope = todayDate >= ws && todayDate <= we;
            } else {
                if (year !== null && todayDate.getFullYear() === year) {
                    inScope = (month === null || todayDate.getMonth() === month);
                }
            }
            if (inScope) {
                Object.entries(todayStaffAttendanceCache).forEach(([sid, entry]) => {
                    if (!staffIds.has(sid)) return;
                    const st = entry && entry.status;
                    if (st === "present") present++;
                    else if (st === "absent") absent++;
                    else if (st === "leave") {
                        leave++;
                        const reason = (entry.reason || "Unspecified").trim() || "Unspecified";
                        reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
                    }
                });
            }
        }
        const totalMarks = present + absent + leave;
        const pct = totalMarks ? Math.round((present/totalMarks)*1000)/10 : 0;
        const topReasons = Object.entries(reasonCounts).sort((a,b)=>b[1]-a[1]).slice(0,5);
        const deptMap = {};
        STAFF.forEach(s => { deptMap[s.role || "Staff"] = (deptMap[s.role || "Staff"] || 0) + 1; });
        const rolesLine = Object.keys(deptMap).sort().map(r => `${r} (${deptMap[r]})`).join(", ") || "—";
        return {
            scope, periodLabel,
            totalStaff: STAFF.length, rolesLine,
            present, absent, leave, totalMarks,
            attendancePct: pct, rating: _ratingFor(pct),
            topReasons, generatedAt: new Date(),
        };
    }

    function render(d) {
        const esc = _reportEscapeHtml;
        const dateStr = d.generatedAt.toLocaleString();
        const reasonsHtml = d.topReasons.length
            ? `<ol class="report-reasons-list">${d.topReasons.map(([r,c],i)=>`<li><span><span class="rank">${i+1}</span>${esc(r)}</span><span class="count">${c}</span></li>`).join("")}</ol>`
            : `<div class="report-empty-reasons">No leave reasons recorded in this period.</div>`;
        const paragraph = _performanceParagraph(d.rating.cls, d.attendancePct, d.periodLabel);
        return `
            <div class="report-card__head">${_reportBrandHeadHtml("Staff Attendance Report")}
                <div class="report-card__period">
                    <div class="report-card__period-label">${d.scope === "week" ? "Week" : d.scope === "month" ? "Month" : "Year"}</div>
                    <div class="report-card__period-value">${esc(d.periodLabel)}</div>
                </div>
            </div>
            <div class="report-meta">
                <div class="report-meta__item"><div class="report-meta__label">Total Staff</div><div class="report-meta__value">${d.totalStaff}</div></div>
                <div class="report-meta__item report-meta__item--full"><div class="report-meta__label">Roles</div><div class="report-meta__value">${esc(d.rolesLine)}</div></div>
            </div>
            <h4>Attendance Summary</h4>
            <div class="report-stats">
                <div class="report-stat"><span class="report-stat__label">Total Markable</span><span class="report-stat__value">${d.totalMarks}</span></div>
                <div class="report-stat report-stat--present"><span class="report-stat__label">Total Present</span><span class="report-stat__value">${SSX.esc(d.present)}</span></div>
                <div class="report-stat report-stat--absent"><span class="report-stat__label">Total Absent</span><span class="report-stat__value">${SSX.esc(d.absent)}</span></div>
                <div class="report-stat report-stat--leave"><span class="report-stat__label">Total Leave</span><span class="report-stat__value">${SSX.esc(d.leave)}</span></div>
                <div class="report-stat report-stat--pct"><span class="report-stat__label">Attendance %</span><span class="report-stat__value">${d.attendancePct}%</span></div>
            </div>
            <div class="report-section"><h4>Top 5 Leave Reasons</h4>${reasonsHtml}</div>
            <div class="report-rating report-rating--${SSX.esc(d.rating.cls)}">Overall Staff Performance: <strong>${d.rating.label}</strong></div>
            <div class="report-paragraph">${paragraph}</div>
            <div class="report-signature">
                <div class="report-signature__block"><div class="report-signature__line"></div>HR / Administrator</div>
                <div class="report-signature__block"><div class="report-signature__line"></div>Principal</div>
            </div>
            <div class="report-footer">${_reportFooterHtml(dateStr)}</div>
        `;
    }
})();

/* ============================================================
   INDIVIDUAL STAFF ATTENDANCE REPORT
   ============================================================ */
(function initStaffIndividualReport() {
    if (typeof document === "undefined") return;
    const RANGE_DAYS  = { week: 7, month: 30, year: 365 };
    const RANGE_LABEL = { week: "Last 1 Week", month: "Last 1 Month", year: "Last 1 Year" };

    document.addEventListener("DOMContentLoaded", () => {
        const openBtn = document.getElementById("open-staff-individual-report-btn");
        const modal   = document.getElementById("staff-individual-report-modal");
        if (!openBtn || !modal) return;
        const scopeView  = document.getElementById("staff-individual-report-scope");
        const resultView = document.getElementById("staff-individual-report-result");
        const card       = document.getElementById("staff-individual-report-card");
        const shareBtn   = document.getElementById("staff-individual-report-share-btn");
        const printBtn   = document.getElementById("staff-individual-report-print-btn");

        function open()  { if (!state.staffRecord) { toast("Open a staff record first"); return; } modal.classList.remove("hidden"); showScope(); }
        function close() { modal.classList.add("hidden"); }
        function showScope()  { scopeView.classList.remove("hidden"); resultView.classList.add("hidden"); }
        function showResult() { scopeView.classList.add("hidden");    resultView.classList.remove("hidden"); }

        openBtn.addEventListener("click", open);
        modal.querySelectorAll("[data-close-staff-individual-report]").forEach(el => el.addEventListener("click", close));
        modal.querySelectorAll("[data-back-staff-individual-scope]").forEach(el => el.addEventListener("click", showScope));
        modal.querySelectorAll(".scope-btn[data-staff-individual-scope]").forEach(btn => {
            btn.addEventListener("click", () => {
                const scope = btn.getAttribute("data-staff-individual-scope");
                const data  = build(scope);
                card.innerHTML = render(data);
                showResult();
            });
        });
        shareBtn.addEventListener("click", () => {
            const s = state.staffRecord || {};
            _shareReportNode(card, "Staff Attendance Report", `Staff Attendance Report — ${s.name || ""} (${s.id || ""})`);
        });
        printBtn.addEventListener("click", () => {
            const s = state.staffRecord || {};
            _printReportNode(card, `Attendance Report — ${s.name || ""}`);
        });
    });

    function _ratingFor(pct) {
        if (pct >= 95) return { label: "Excellent", cls: "excellent" };
        if (pct >= 85) return { label: "Good",      cls: "good" };
        if (pct >= 75) return { label: "Moderate",  cls: "moderate" };
        return            { label: "Poor",         cls: "poor" };
    }

    function build(scope) {
        const member = state.staffRecord;
        const days = RANGE_DAYS[scope];
        const all = buildStaffFullHistory(member.id);
        const filtered = all.filter(r => _recordWithinRange(r.date, String(days)));
        let present=0, absent=0, leave=0;
        const reasonCounts = {};
        filtered.forEach(r => {
            if (r.status === "present") present++;
            else if (r.status === "absent") absent++;
            else if (r.status === "leave") {
                leave++;
                const reason = (r.reason || "Unspecified").trim() || "Unspecified";
                reasonCounts[reason] = (reasonCounts[reason] || 0) + 1;
            }
        });
        const totalMarkable = present + absent + leave;
        const pct = totalMarkable ? Math.round((present/totalMarkable)*1000)/10 : 0;
        const topReasons = Object.entries(reasonCounts).sort((a,b)=>b[1]-a[1]).slice(0,2);
        return {
            member, scope, periodLabel: RANGE_LABEL[scope],
            totalMarkable, present, absent, leave,
            attendancePct: pct, rating: _ratingFor(pct),
            topReasons, generatedAt: new Date(),
        };
    }

    function render(d) {
        const s = d.member;
        const esc = _reportEscapeHtml;
        const dateStr = d.generatedAt.toLocaleString();
        const reasonsHtml = d.topReasons.length
            ? `<ol class="report-reasons-list">${d.topReasons.map(([r,c],i)=>`<li><span><span class="rank">${i+1}</span>${esc(r)}</span><span class="count">${c}</span></li>`).join("")}</ol>`
            : `<div class="report-empty-reasons">No leave reasons recorded in this period.</div>`;
        const paragraph = _performanceParagraph(d.rating.cls, d.attendancePct, d.periodLabel);
        return `
            <div class="report-card__head">${_reportBrandHeadHtml("Staff Attendance Report")}
                <div class="report-card__period">
                    <div class="report-card__period-label">Period</div>
                    <div class="report-card__period-value">${esc(d.periodLabel)}</div>
                </div>
            </div>
            <div class="report-meta">
                <div class="report-meta__item"><div class="report-meta__label">Name</div><div class="report-meta__value">${esc(s.name)}</div></div>
                <div class="report-meta__item"><div class="report-meta__label">Staff ID</div><div class="report-meta__value">${esc(s.id)}</div></div>
                <div class="report-meta__item"><div class="report-meta__label">Job / Role</div><div class="report-meta__value">${esc(s.role || "—")}</div></div>
                <div class="report-meta__item"><div class="report-meta__label">Department</div><div class="report-meta__value">${esc(s.department || "—")}</div></div>
            </div>
            <h4>Attendance Summary</h4>
            <div class="report-stats">
                <div class="report-stat"><span class="report-stat__label">Total Markable Days</span><span class="report-stat__value">${d.totalMarkable}</span></div>
                <div class="report-stat report-stat--present"><span class="report-stat__label">Total Presence</span><span class="report-stat__value">${SSX.esc(d.present)}</span></div>
                <div class="report-stat report-stat--absent"><span class="report-stat__label">Total Absence</span><span class="report-stat__value">${SSX.esc(d.absent)}</span></div>
                <div class="report-stat report-stat--leave"><span class="report-stat__label">Total Leaves</span><span class="report-stat__value">${SSX.esc(d.leave)}</span></div>
                <div class="report-stat report-stat--pct"><span class="report-stat__label">Attendance %</span><span class="report-stat__value">${d.attendancePct}%</span></div>
            </div>
            <div class="report-section"><h4>Top 2 Leave Reasons</h4>${reasonsHtml}</div>
            <div class="report-rating report-rating--${SSX.esc(d.rating.cls)}">Overall Performance: <strong>${d.rating.label}</strong></div>
            <div class="report-paragraph">${paragraph}</div>
            <div class="report-signature">
                <div class="report-signature__block"><div class="report-signature__line"></div>HR / Administrator</div>
                <div class="report-signature__block"><div class="report-signature__line"></div>Principal</div>
            </div>
            <div class="report-footer">${_reportFooterHtml(dateStr)}</div>
        `;
    }
})();

/* ============================================================
   PERIOD SWITCHER (Week / Month / Year) for Student + Staff Grid
   ============================================================ */
function initPeriodSwitchers() {
    // Student period switcher
    document.querySelectorAll("#student-period-switcher .period-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const period = btn.getAttribute("data-student-period");
            state.monthlyViewPeriod = period;
            if (period === "week" && !state.monthlyWeekStart) {
                state.monthlyWeekStart = _getWeekStart(new Date());
            }
            document.querySelectorAll("#student-period-switcher .period-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            const cls = state.monthlyClass;
            if (cls) document.getElementById("monthly-title").textContent =
                cls.name + " — " + (period === "week" ? "Weekly" : period === "month" ? "Monthly" : "Yearly") + " Attendance";
            renderMonthly();
        });
    });

    // Staff period switcher
    document.querySelectorAll("#staff-period-switcher .period-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const period = btn.getAttribute("data-staff-period");
            state.staffMonthlyViewPeriod = period;
            if (period === "week" && !state.staffMonthlyWeekStart) {
                state.staffMonthlyWeekStart = _getWeekStart(new Date());
            }
            document.querySelectorAll("#staff-period-switcher .period-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            renderStaffMonthly();
        });
    });
}

/* ============================================================
   SCANNER MODULE (QR / barcode attendance scanner)
   Replaces the old plain "Camera" (photo-only) tool. Opens the device
   camera in a scanner-style view (viewfinder + a green line sweeping
   top -> bottom on a loop) and continuously looks for a QR code or a
   Code 128 barcode. Every student ID card (Manage Students) carries the
   Reg./ID number, and every staff ID card (Manage Staff) carries the
   Staff ID, in BOTH its front QR code and its back barcode, so scanning
   either side of either card type identifies the person.
   On a successful scan the student OR staff member is marked PRESENT for today, saved
   straight to the database (the backend upserts per member/date/school,
   so re-scanning never creates duplicates), and a beep confirms it.
   ============================================================ */
function initScanner() {
    const openBtn      = document.getElementById("open-scanner-btn");
    const modal        = document.getElementById("scanner-modal");
    const backdrop     = document.getElementById("scanner-backdrop");
    const closeBtn     = document.getElementById("scanner-close-btn");
    const video        = document.getElementById("scanner-video");
    const canvas       = document.getElementById("scanner-canvas");
    const placeholder  = document.getElementById("scanner-placeholder");
    const switchBtn    = document.getElementById("scanner-switch-btn");
    const stopBtn      = document.getElementById("scanner-stop-btn");
    const flashEl      = document.getElementById("scanner-flash");
    const lastResult   = document.getElementById("scanner-last-result");
    const lastResultTx = document.getElementById("scanner-last-result-text");
    const zoomRow      = document.getElementById("scanner-zoom-row");
    const zoomSlider   = document.getElementById("scanner-zoom");
    const zoomVal      = document.getElementById("scanner-zoom-val");

    if (!openBtn || !modal) return;

    const RESCAN_COOLDOWN_MS = 4000;  // ignore the same card being re-read while it's still held up
    // Frames are decoded back-to-back (one pass per new camera frame). Each
    // pass looks at a different part / size of the frame, in rotation, so the
    // scanner finds a card whether it's up close or far away:
    //   c1    = the centre 1280x720 at the camera's NATIVE resolution (best for far cards)
    //   c2    = the centre 1920x1080 at native resolution
    //   small = the whole frame shrunk to 960 px wide (fast; best for near cards)
    // and each looks for a QR code ("q") or the Code 128 barcode ("b").
    const PASS_SEQUENCE = ["smallq", "c1q", "smallq", "c1q", "c1b", "smallq", "c1q", "c2q", "smallb"];
    const ZOOM_MAX_DIGITAL   = 4;     // top of the slider when the camera has no hardware zoom
    const ZOOM_STORE_KEY     = "softschool_scanner_zoom_v1";    // remembered zoom, per camera, until the person changes it
    const FACING_STORE_KEY   = "softschool_scanner_facing_v1";  // remembered camera (rear / front)

    let stream = null;
    let facingMode = (function () {   // rear camera by default; remembers the last one the person chose
        try { return localStorage.getItem("softschool_scanner_facing_v1") === "user" ? "user" : "environment"; }
        catch (err) { return "environment"; }
    })();
    let scanTimer = null;
    let scanning = false;             // true while the decode loop should keep running
    let frameCount = 0;
    let lastVideoTime = -1;
    let scanCtx = null;               // reused 2D context for the fallback decoder
    let track = null;                 // active video track (for focus / zoom control)
    let hwZoom = null;                // { min, max } raw camera zoom range, when the camera has real zoom
    let zoomFactor = 1;               // current zoom (1 = none) — hardware OR digital
    let zoomMaxFactor = ZOOM_MAX_DIGITAL;
    let nativeDetector = null;        // BarcodeDetector, when the browser has one that reads both formats
    let zxingReader = null;           // ZXing MultiFormatReader fallback (needed for Code 128 on most desktops)
    let audioCtx = null;
    const lastSeen = {};              // code -> timestamp of last handled scan

    // ---- feedback ----------------------------------------------------
    function ensureAudio() {
        try {
            if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            if (audioCtx.state === "suspended") audioCtx.resume();
        } catch (err) { audioCtx = null; }
    }
    function beep(ok) {
        if (!audioCtx) return;
        try {
            const t0 = audioCtx.currentTime;
            // success = short two-note "beep-beep" (high); already-marked ("info") = two soft ticks; failure = one low buzz
            const notes = ok === "info" ? [[784, 0, 0.09], [784, 0.13, 0.09]]      // already marked = two soft mid-pitch ticks
                        : ok ? [[988, 0, 0.11], [1319, 0.13, 0.13]] : [[220, 0, 0.28]];
            notes.forEach(([freq, offset, dur]) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = ok ? "sine" : "square";
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.0001, t0 + offset);
                gain.gain.exponentialRampToValueAtTime(ok ? 0.35 : 0.15, t0 + offset + 0.01);
                gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + dur);
                osc.connect(gain); gain.connect(audioCtx.destination);
                osc.start(t0 + offset);
                osc.stop(t0 + offset + dur + 0.02);
            });
        } catch (err) { /* audio unavailable — scanning still works */ }
    }
    function flash(kind) {
        flashEl.className = "scanner-flash scanner-flash--" + kind + " show";
        setTimeout(() => flashEl.classList.remove("show"), 650);
    }
    function showResult(text, kind) {
        lastResult.classList.remove("hidden", "scanner-last-result--ok", "scanner-last-result--err", "scanner-last-result--info");
        lastResult.classList.add(kind === "ok" ? "scanner-last-result--ok" : kind === "info" ? "scanner-last-result--info" : "scanner-last-result--err");
        lastResultTx.textContent = text;
    }

    // ---- spoken feedback (woman's voice) -------------------------------
    // Browsers don't expose a voice's gender, so we pick by well-known
    // female voice names (Windows "Zira/Aria/Jenny", macOS/iOS "Samantha/
    // Karen/Victoria", Chrome's "Google ... Female", etc.). If none is
    // installed we fall back to the default voice with a higher pitch.
    let femaleVoice = null;
    const FEMALE_HINTS = ["zira", "aria", "jenny", "samantha", "karen", "victoria", "susan", "hazel",
                          "tessa", "moira", "fiona", "serena", "allison", "ava", "female", "woman",
                          "catherine", "heera", "google uk english female", "google us english"];
    function pickFemaleVoice() {
        if (!("speechSynthesis" in window)) return;
        const voices = window.speechSynthesis.getVoices() || [];
        const english = voices.filter(v => /^en(-|_|$)/i.test(v.lang));
        const pool = english.length ? english : voices;
        const females = pool.filter(v => FEMALE_HINTS.some(h => v.name.toLowerCase().includes(h)));
        // Prefer voices installed ON the device: online voices (e.g. Chrome's
        // "Google ..." ones) must fetch audio from the internet first, which is
        // what made "Thank you" arrive a second or two late.
        femaleVoice = females.find(v => v.localService) || females[0] || null;
    }
    if ("speechSynthesis" in window) {
        pickFemaleVoice();
        window.speechSynthesis.addEventListener("voiceschanged", pickFemaleVoice);
    }
    function speak(text, silent) {
        if (!("speechSynthesis" in window)) return;
        try {
            const synth = window.speechSynthesis;
            if (synth.speaking || synth.pending) synth.cancel();   // never queue up stale phrases
            if (!femaleVoice) pickFemaleVoice();
            const u = new SpeechSynthesisUtterance(text);
            if (femaleVoice) { u.voice = femaleVoice; u.lang = femaleVoice.lang; }
            else { u.lang = "en-US"; }
            u.pitch = femaleVoice ? 1.05 : 1.35;       // raise pitch when no female voice is installed
            u.rate = 1.15;                             // a touch quicker so it finishes fast
            u.volume = silent ? 0 : 1;
            synth.speak(u);                            // immediately — no artificial delay
        } catch (err) { /* speech unavailable — the beep/flash still work */ }
    }
    // Speech engines are slow on their FIRST use. Say something inaudible when
    // the scanner opens so the real "Thank you" / "Please try again" is instant.
    function warmUpSpeech() { speak(" ", true); }

    // ---- finding the person (student OR staff) for a scanned code ------
    // Student ID cards encode the Reg. No. and staff ID cards encode the
    // Staff ID (front QR + back Code 128 barcode on both), so ONE scanner
    // handles both: the scanned value is looked up in the student list and
    // the staff list.
    // The lists are loaded when the scanner opens, and if a code isn't found
    // they are reloaded once from the backend before giving up, so the result
    // never depends on which page section happened to be opened first.
    const normCode = v => String(v == null ? "" : v).trim().toLowerCase();
    const matchStudent = (list, code) => list.find(s =>
        normCode(s.regNo) === code || normCode(String(s.regNo).split("#")[0]) === code);
    const matchStaff = (list, code) => list.find(s =>
        normCode(s.id) === code || normCode(String(s.id).split("#")[0]) === code);
    let lastListReload = 0;
    async function reloadLists() {
        lastListReload = Date.now();
        try {
            const [students, staff] = await Promise.all([loadRealStudents(), loadRealStaff()]);
            const freshStudents = _uniquifyKey(students, "regNo");
            const freshStaff    = _uniquifyKey(staff, "id");
            if (freshStudents.length) STUDENTS = freshStudents;
            if (freshStaff.length)    STAFF    = freshStaff;
        } catch (err) { console.error("Scanner: could not reload student/staff lists", err); }
    }
    function lookupMember(code) {
        const student = matchStudent(STUDENTS, code);
        const staff   = matchStaff(STAFF, code);
        if (student && staff) return { type: "ambiguous", student, staff };
        if (student) return { type: "student", student };
        if (staff)   return { type: "staff", staff };
        return null;
    }
    async function findMember(rawCode) {
        const code = normCode(rawCode);
        let hit = lookupMember(code);
        if (hit) return hit;
        if (Date.now() - lastListReload > 2000) {
            await reloadLists();
            hit = lookupMember(code);
            if (hit) return hit;
        }
        return { type: null, listEmpty: STUDENTS.length === 0 && STAFF.length === 0 };
    }

    // ---- marking attendance -------------------------------------------
    const FAIL_COOLDOWN_MS = 1800;   // shorter lock-out after a failed read, so "please try again" isn't spammed

    function failScan(key, now, message) {
        lastSeen[key] = now - (RESCAN_COOLDOWN_MS - FAIL_COOLDOWN_MS);
        beep(false); flash("error"); speak("Please try again");
        showResult(message, "err");
    }

    async function postAttendance(record) {
        const res = await fetch(`${ATTENDANCE_API_BASE}/save`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify([record])
        });
        if (!res.ok) {
            const msg = (await res.text().catch(() => "")) || `HTTP ${res.status}`;
            throw new Error(msg);
        }
    }

    async function handleCode(rawCode) {
        const code = String(rawCode || "").trim();
        if (!code) return;
        const now = Date.now();
        const key = code.toLowerCase();
        if (lastSeen[key] && now - lastSeen[key] < RESCAN_COOLDOWN_MS) return; // same card still held up
        lastSeen[key] = now;

        const hit = await findMember(code);
        const shown = code.length > 40 ? code.slice(0, 40) + "…" : code;

        if (hit.type === "ambiguous") {
            failScan(key, now, `"${shown}" matches both a student and a staff member — please mark this one manually.`);
            return;
        }
        if (!hit.type) {
            failScan(key, now, hit.listEmpty
                ? "Couldn't load the student/staff lists — check your connection and try again."
                : `Not a student or staff ID: "${shown}"`);
            return;
        }
        if (hit.type === "staff") await markStaffPresent(hit.staff, key);
        else                      await markStudentPresent(hit.student, key);
    }

    async function markStudentPresent(student, key) {
        const record = {
            schoolId: getCurrentSchoolId(),
            memberId: student.regNo,
            memberName: student.name,
            memberType: "STUDENT",
            className: student.class,
            section: student.section,
            date: todayKey(),
            status: "present",
            reason: ""
        };
        const label = `${student.name} (${student.class}${student.section ? "-" + student.section : ""})`;

        // INSTANT feedback: the moment the card is recognised, beep / flash /
        // speak — don't wait for the server round-trip. If the save then
        // fails, the failure is announced right after.
        beep(true); flash("success"); speak("Thank you");
        showResult(`✓ ${label} — saving…`, "ok");

        try {
            await postAttendance(record);
            showResult(`✓ ${label} marked present`, "ok");
            toast(`${student.name} marked present`, "success");

            // Keep any on-screen sheet / cache in step with what was just saved.
            const entry = { status: "present", reason: "" };
            if (!todayAttendanceCache[student.class]) todayAttendanceCache[student.class] = {};
            todayAttendanceCache[student.class][student.regNo] = { ...entry };
            renderAttendanceStats();
            if (state.selectedClass && state.selectedClass.name === student.class) {
                state.attendance[student.regNo] = { ...entry };
                state.savedStudentKeys.add(student.regNo);
                state.studentEditMode.delete(student.regNo);
                renderTable();
            }
        } catch (err) {
            console.error("Scanner: saving student attendance failed", err);
            delete lastSeen[key]; // let the person retry straight away
            beep(false); flash("error"); speak("Please try again");
            showResult(`Could not save attendance for ${student.name}: ${err.message}`, "err");
        }
    }

    // ---- staff check-in / check-out ------------------------------------
    // First scan of the day  -> CHECK-IN  (green, "Thank you")
    // Scan within 2 minutes  -> "already marked" (blue, "Already marked")
    // Scan after 2 minutes   -> CHECK-OUT (green, "Thank you")
    // Any scan after that    -> "already marked" (blue) for the rest of the day
    const CHECKOUT_MIN_GAP_MS = 2 * 60 * 1000;
    const checkInAt = {};   // staffId -> Date.now() of a check-in made by THIS scanner session (exact timing)

    const pad2 = n => String(n).padStart(2, "0");
    const hhmmss = d => `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    function clockLabel(t) {                     // "HH:mm[:ss]" -> "9:05 AM"
        const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
        if (!m) return "";
        let h = parseInt(m[1], 10);
        const ap = h >= 12 ? "PM" : "AM";
        h = h % 12 || 12;
        return `${h}:${m[2]} ${ap}`;
    }
    function secondsOfDay(t) {
        const m = String(t || "").match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
        return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+(m[3] || 0)) : null;
    }
    // Milliseconds since this staff member checked in (0 if it can't be worked out).
    function msSinceCheckIn(staffId, checkIn) {
        if (checkInAt[staffId]) return Date.now() - checkInAt[staffId];
        const then = secondsOfDay(checkIn);
        if (then == null) return 0;
        const n = new Date();
        const nowSec = n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds();
        return Math.max(0, (nowSec - then) * 1000);
    }
    function fmtRemaining(ms) {
        const sec = Math.max(1, Math.ceil(ms / 1000));
        return `${Math.floor(sec / 60)}:${pad2(sec % 60)}`;
    }

    // Today's saved record for one staff member, straight from the database, so a
    // biometric punch or a scan on another device is respected. Returns the record,
    // null (no record today), or undefined (server unreachable -> caller uses the cache).
    async function fetchStaffToday(staffId) {
        const ctrl = (typeof AbortController !== "undefined") ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 2000) : null;
        try {
            const url = `${ATTENDANCE_API_BASE}/staff?date=${encodeURIComponent(todayKey())}&schoolId=${encodeURIComponent(getCurrentSchoolId())}`;
            const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
            if (!res.ok) return undefined;
            const logs = await res.json();
            if (!Array.isArray(logs)) return undefined;
            const base = String(staffId).split("#")[0];
            return logs.find(l => l && (l.memberId === staffId || l.memberId === base)) || null;
        } catch (err) {
            return undefined;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    function alreadyMarked(message) {
        beep("info"); flash("info"); speak("Already marked");
        showResult(message, "info");
    }

    async function markStaffPresent(staff, key) {
        const label = `${staff.name} (Staff${staff.role ? " · " + staff.role : ""})`;

        let rec = await fetchStaffToday(staff.id);
        if (rec === undefined) rec = (todayStaffAttendanceCache && todayStaffAttendanceCache[staff.id]) || null;
        const prevIn  = rec && rec.checkIn  ? rec.checkIn  : null;
        const prevOut = rec && rec.checkOut ? rec.checkOut : null;

        // --- already checked out: nothing more to record today ---
        if (prevIn && prevOut) {
            alreadyMarked(`ℹ ${label} — already checked out at ${clockLabel(prevOut)}. Attendance is complete for today.`);
            return;
        }
        // --- checked in less than 2 minutes ago: too soon to check out ---
        if (prevIn) {
            const since = msSinceCheckIn(staff.id, prevIn);
            if (since < CHECKOUT_MIN_GAP_MS) {
                alreadyMarked(`ℹ ${label} — already checked in at ${clockLabel(prevIn)}. Check-out opens in ${fmtRemaining(CHECKOUT_MIN_GAP_MS - since)}.`);
                return;
            }
        }

        // --- otherwise: this scan is a check-in (no check-in yet) or a check-out ---
        const isCheckOut = !!prevIn;
        const stamp = hhmmss(new Date());
        const checkIn  = isCheckOut ? prevIn : stamp;
        const checkOut = isCheckOut ? stamp : null;

        const record = {
            schoolId: getCurrentSchoolId(),
            memberId: staff.id,
            memberName: staff.name,
            memberType: "STAFF",
            role: staff.role,
            date: todayKey(),
            status: "present",
            reason: "",
            checkIn: checkIn
        };
        if (checkOut) record.checkOut = checkOut;   // always resend checkIn on check-out so it isn't wiped

        const verb = isCheckOut ? "checked out" : "checked in";
        beep(true); flash("success"); speak("Thank you");
        showResult(`✓ ${label} — saving…`, "ok");

        try {
            await postAttendance(record);
            if (!isCheckOut) checkInAt[staff.id] = Date.now();
            showResult(`✓ ${label} ${verb} at ${clockLabel(stamp)}`, "ok");
            toast(`${staff.name} ${verb}`, "success");

            // Keep the caches / on-screen staff sheet in step with what was just saved.
            // isFromDB:true locks the row and stops the manual Save button from
            // re-sending it (which would overwrite the times).
            const entry = { status: "present", reason: "", checkIn, checkOut, isFromDB: true };
            if (!todayStaffAttendanceCache) todayStaffAttendanceCache = {};
            todayStaffAttendanceCache[staff.id] = { ...entry };
            state.staffAttendance[staff.id] = { ...entry };
            state.savedStaffKeys.add(staff.id);
            state.staffEditMode.delete(staff.id);
            const staffStage = document.getElementById("stage-staff");
            if (staffStage && !staffStage.classList.contains("hidden")) renderStaff();
            renderAttendanceStats();
        } catch (err) {
            console.error("Scanner: saving staff attendance failed", err);
            delete lastSeen[key]; // let the person retry straight away
            beep(false); flash("error"); speak("Please try again");
            showResult(`Could not save attendance for ${staff.name}: ${err.message}`, "err");
        }
    }

    // ---- decoding ------------------------------------------------------
    async function setupDecoders() {
        nativeDetector = null;
        try {
            if ("BarcodeDetector" in window) {
                const supported = await BarcodeDetector.getSupportedFormats();
                if (supported.includes("qr_code") && supported.includes("code_128")) {
                    nativeDetector = new BarcodeDetector({ formats: ["qr_code", "code_128"] });
                }
            }
        } catch (err) { nativeDetector = null; }

        // ZXing is used ONLY for the Code 128 barcode (jsQR reads small/far QR
        // codes better than ZXing does, so QR goes to jsQR).
        if (!nativeDetector && !zxingReader && typeof ZXing !== "undefined") {
            zxingReader = new ZXing.MultiFormatReader();
            const hints = new Map();
            hints.set(ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.CODE_128]);
            hints.set(ZXing.DecodeHintType.TRY_HARDER, true);
            zxingReader.setHints(hints);
        }
    }

    // Which part of the frame a pass looks at (in the camera's native pixels).
    // With DIGITAL zoom on, every pass looks at just the zoomed-in window.
    function passRegion(name, vw, vh) {
        const digital = !hwZoom && zoomFactor > 1;
        let sx, sy, sw, sh, maxW;
        if (digital) {
            sw = vw / zoomFactor; sh = vh / zoomFactor;
            sx = (vw - sw) / 2;   sy = (vh - sh) / 2;
            maxW = name.startsWith("small") ? 960 : 1600;
        } else if (name.startsWith("c1")) {
            sw = Math.min(vw, 1280); sh = Math.min(vh, 720);
            sx = (vw - sw) / 2;      sy = (vh - sh) / 2;   maxW = 1280;
        } else if (name.startsWith("c2")) {
            sw = Math.min(vw, 1920); sh = Math.min(vh, 1080);
            sx = (vw - sw) / 2;      sy = (vh - sh) / 2;   maxW = 1920;
        } else {                                            // "small": whole frame, shrunk
            sx = 0; sy = 0; sw = vw; sh = vh;              maxW = 960;
        }
        const scale = Math.min(1, maxW / sw);               // never upscale — extra pixels add nothing
        return { sx, sy, sw, sh, w: Math.max(1, Math.round(sw * scale)), h: Math.max(1, Math.round(sh * scale)) };
    }

    async function decodeCurrentFrame() {
        const vw = video.videoWidth, vh = video.videoHeight;
        if (!vw || !vh) return null;
        const pass = PASS_SEQUENCE[frameCount++ % PASS_SEQUENCE.length];
        const wantBarcode = pass.endsWith("b");
        const r = passRegion(pass, vw, vh);

        // Hardware-accelerated detector (Chrome on Android / macOS): full-res, fast.
        if (nativeDetector) {
            if (!(!hwZoom && zoomFactor > 1)) {
                const found = await nativeDetector.detect(video);
                return found.length ? found[0].rawValue : null;
            }
        }

        if (canvas.width !== r.w || canvas.height !== r.h) { canvas.width = r.w; canvas.height = r.h; scanCtx = null; }
        if (!scanCtx) scanCtx = canvas.getContext("2d", { willReadFrequently: true });
        scanCtx.drawImage(video, r.sx, r.sy, r.sw, r.sh, 0, 0, r.w, r.h);

        if (nativeDetector) {                              // digital-zoom window on a native-detector browser
            const found = await nativeDetector.detect(canvas);
            return found.length ? found[0].rawValue : null;
        }
        if (!wantBarcode) {                                // QR code (front of card)
            if (typeof jsQR !== "function") return null;
            const img = scanCtx.getImageData(0, 0, r.w, r.h);
            const qr = jsQR(img.data, r.w, r.h, { inversionAttempts: "dontInvert" });
            return (qr && qr.data) ? qr.data : null;
        }
        if (zxingReader) {                                 // Code 128 barcode (back of card)
            try {
                const lum = new ZXing.HTMLCanvasElementLuminanceSource(canvas);
                const bmp = new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(lum));
                return zxingReader.decode(bmp).getText();
            } catch (err) { /* nothing in view — expected on most frames */ }
        }
        return null;
    }

    // ---- zoom (works on EVERY camera) ------------------------------------
    // Cameras with real zoom (most phones, some webcams) are zoomed in
    // hardware. Everything else — including nearly all laptop/desktop webcams,
    // which is why the earlier slider never showed up or did nothing — gets a
    // DIGITAL zoom: the picture is magnified on screen and the scanner
    // concentrates on that zoomed-in window at full camera resolution.
    // The zoom is ONLY ever changed by the person (slider / mouse wheel). It is
    // saved in this browser's localStorage per camera, so it survives closing the
    // scanner, refreshing the page and restarting the device.
    function loadSavedZoom() {
        try {
            const f = parseFloat(JSON.parse(localStorage.getItem(ZOOM_STORE_KEY) || "{}")[facingMode]);
            return isFinite(f) && f >= 1 ? f : 1;
        } catch (err) { return 1; }
    }
    function saveZoom() {
        try {
            const all = JSON.parse(localStorage.getItem(ZOOM_STORE_KEY) || "{}");
            all[facingMode] = zoomFactor;
            localStorage.setItem(ZOOM_STORE_KEY, JSON.stringify(all));
        } catch (err) { /* storage unavailable — zoom just won't be remembered */ }
    }
    function setZoom(f) {
        zoomFactor = Math.min(zoomMaxFactor, Math.max(1, f));
        if (hwZoom && track) {
            track.applyConstraints({ advanced: [{ zoom: hwZoom.min * zoomFactor }] }).catch(() => {});
        } else {
            video.style.setProperty("--scanner-zoom", zoomFactor);
        }
        zoomSlider.value = zoomFactor;
        zoomVal.textContent = zoomFactor.toFixed(1) + "×";
    }
    // ---- continuous scan loop --------------------------------------------
    // One decode pass per NEW camera frame, back to back — no fixed delay.
    function scheduleNext() {
        if (!scanning) return;
        if ("requestVideoFrameCallback" in video) video.requestVideoFrameCallback(tick);
        else scanTimer = setTimeout(tick, 0);
    }
    async function tick() {
        if (!scanning) return;
        if (video.readyState < 2 || video.currentTime === lastVideoTime) {   // no new frame yet
            if (!("requestVideoFrameCallback" in video)) scanTimer = setTimeout(tick, 6);
            else scheduleNext();
            return;
        }
        lastVideoTime = video.currentTime;
        try {
            const text = await decodeCurrentFrame();
            if (text) {
                handleCode(text).catch(err => console.error("Scanner: handle error", err)); // don't hold up the next frame
            }
        } catch (err) {
            console.error("Scanner: decode error", err);
        } finally {
            scheduleNext();
        }
    }

    // ---- camera lifecycle ------------------------------------------------
    function stopScanner(message) {
        scanning = false;
        clearTimeout(scanTimer); scanTimer = null;
        if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
        track = null; hwZoom = null;
        video.srcObject = null;
        video.style.display = "none";
        placeholder.style.display = "flex";
        placeholder.querySelector("p").textContent = message || "Scanner stopped";
        switchBtn.disabled = true;
        stopBtn.disabled = true;
        zoomSlider.disabled = true;
    }

    async function tuneCamera() {
        track = stream.getVideoTracks()[0];
        const caps = (track && track.getCapabilities) ? track.getCapabilities() : {};
        const advanced = [];
        // Continuous autofocus keeps the code sharp at any distance.
        if (caps.focusMode && caps.focusMode.includes("continuous")) advanced.push({ focusMode: "continuous" });
        if (caps.exposureMode && caps.exposureMode.includes("continuous")) advanced.push({ exposureMode: "continuous" });
        if (caps.whiteBalanceMode && caps.whiteBalanceMode.includes("continuous")) advanced.push({ whiteBalanceMode: "continuous" });
        if (advanced.length) { try { await track.applyConstraints({ advanced }); } catch (err) { /* not fatal */ } }

        hwZoom = null;
        if (caps.zoom && caps.zoom.max > caps.zoom.min && caps.zoom.min > 0) {
            hwZoom = { min: caps.zoom.min, max: caps.zoom.max };
            zoomMaxFactor = Math.min(hwZoom.max / hwZoom.min, 5);
        } else {
            zoomMaxFactor = ZOOM_MAX_DIGITAL;
        }
        zoomSlider.min = 1; zoomSlider.max = zoomMaxFactor; zoomSlider.step = 0.1;
        zoomSlider.disabled = false;
        setZoom(loadSavedZoom());          // restore exactly where the person left it
    }

    async function startScanner() {
        // Digital attendance (ID card scanner) locked by the super admin.
        if (window.SoftSchoolAdmin && window.SoftSchoolAdmin.currentLocked && window.SoftSchoolAdmin.currentLocked('digital_attendance')) {
            stopScanner("Digital attendance is not available for your school.");
            return;
        }
        stopScanner("Starting camera…");
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            placeholder.querySelector("p").textContent = "This browser can't access the camera (a secure https:// or localhost page is required).";
            return;
        }
        try {
            await setupDecoders();
            if (!nativeDetector && typeof jsQR !== "function" && !zxingReader) {
                placeholder.querySelector("p").textContent = "Scanner libraries failed to load. Check your internet connection and reload.";
                return;
            }
            // Ask for the sharpest picture the camera can give — more pixels on the
            // card is what lets a small code be read from further away. (The browser
            // hands back the closest mode the camera actually supports.)
            stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: { ideal: facingMode }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
                audio: false
            });
            video.srcObject = stream;
            video.classList.toggle("scanner-mirrored", facingMode === "user");
            video.style.display = "block";
            placeholder.style.display = "none";
            await video.play().catch(() => {});
            await tuneCamera();
            switchBtn.disabled = false;
            stopBtn.disabled = false;
            lastVideoTime = -1; frameCount = 0;
            scanning = true;
            scheduleNext();
        } catch (err) {
            console.error("Scanner: camera error", err);
            stopScanner("Camera access denied or unavailable.");
            toast("Camera access denied or unavailable: " + err.message, "error");
        }
    }

    function openModal() {
        ensureAudio();                         // created inside the click gesture so the beep is allowed to play
        warmUpSpeech();
        modal.classList.remove("hidden");
        modal.setAttribute("aria-hidden", "false");
        lastResult.classList.add("hidden");
        if (!STUDENTS.length || !STAFF.length) reloadLists();   // don't depend on a mode card having been clicked first
        startScanner();
    }
    function closeModal() {
        if ("speechSynthesis" in window) window.speechSynthesis.cancel();
        modal.classList.add("hidden");
        modal.setAttribute("aria-hidden", "true");
        stopScanner();
    }

    zoomSlider.addEventListener("input", () => {
        setZoom(parseFloat(zoomSlider.value));
        saveZoom();                                            // stays put after a refresh / restart
    });
    // Mouse wheel over the picture zooms too.
    document.querySelector(".scanner-video-wrap").addEventListener("wheel", (e) => {
        if (!scanning) return;
        e.preventDefault();
        setZoom(zoomFactor + (e.deltaY < 0 ? 0.3 : -0.3));
        saveZoom();
    }, { passive: false });
    openBtn.addEventListener("click", openModal);
    closeBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", closeModal);
    stopBtn.addEventListener("click", () => stopScanner());
    switchBtn.addEventListener("click", () => {
        facingMode = facingMode === "environment" ? "user" : "environment";
        try { localStorage.setItem("softschool_scanner_facing_v1", facingMode); } catch (err) {}
        startScanner();
    });
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && !modal.classList.contains("hidden")) closeModal();
    });
}


// This function prepares the list to send to Java
async function syncCurrentSheetWithDatabase() {
    const isStudent = state.mode === "student";
    const date = todayKey(); // Current date YYYY-MM-DD
    const schoolId = getCurrentSchoolId();

    // We capture the photo if one was taken in this session
    const photo = "";

    let records = [];

    if (isStudent) {
        // --- STUDENT SYNC LOGIC ---
        // Students usually aren't on the biometric machine, so we sync the whole class
        const clsName = state.selectedClass.name;
        records = STUDENTS.filter(s => s.class === clsName && state.attendance[s.regNo]?.status).map(s => {
            const entry = state.attendance[s.regNo];
            return {
                schoolId: schoolId,
                memberId: s.regNo,
                memberName: s.name,
                memberType: "STUDENT",
                className: s.class,
                section: s.section,
                date: date,
                status: entry.status,
                reason: entry.reason,
                capturedPhoto: photo
            };
        });
    } else {
        // --- STAFF SYNC LOGIC ---
        records = STAFF.map(s => {
            const entry = state.staffAttendance[s.id];
            
            if (!entry) return null;

            // CRITICAL CHECK: 
            // If the entry has 'isFromDB: true', it means the Biometric Machine 
            // has already saved this person to MySQL. We DO NOT send them again
            // because we don't want to lose the Check-In/Check-Out times.
            if (entry.isFromDB) {
                console.log(`Skipping sync for ${s.name} (Already in Database via Biometric)`);
                return null;
            }

            // Only prepare manual records (usually 'absent' or 'leave')
            return {
                schoolId: schoolId,
                memberId: s.id,
                memberName: s.name,
                memberType: "STAFF",
                role: s.role,
                date: date,
                status: entry.status,
                reason: entry.reason,
                capturedPhoto: photo
            };
        }).filter(r => r !== null); // Remove the skipped biometric records from the array
    }

    // If there is nothing to sync (e.g., everyone was already marked by the machine)
    if (records.length === 0) {
        console.log("No new manual updates to sync to Database.");
        return;
    }

    // --- SEND DATA TO JAVA BACKEND ---
    try {
        const response = await fetch(`${ATTENDANCE_API_BASE}/save`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(records)
        });

        if (response.ok) {
            console.log("Manual attendance records successfully synced with MySQL.");
        } else {
            console.error("Server error during database sync.");
        }
    } catch (err) {
        console.error("Failed to connect to Java Backend for sync:", err);
    }
}

async function pollBiometricUpdates() {
    const stageStaff = document.getElementById('stage-staff');
    if (!stageStaff || stageStaff.classList.contains('hidden')) return;

    try {
        const schoolId = getCurrentSchoolId();
        if (!schoolId) return;
        const response = await fetch(`${ATTENDANCE_API_BASE}/staff?date=${todayKey()}&schoolId=${encodeURIComponent(schoolId)}`);
        const logs = await response.json();
        if (!Array.isArray(logs) || logs.length === 0) return;

        let changed = false;
        logs.forEach(log => {
            const prev = state.staffAttendance[log.memberId] || {};

            // CRITICAL FIX: Only treat as "Biometric" if the machine actually 
            // recorded a Check-In time. If checkIn is null, it's just a placeholder 
            // and we should NOT lock the row.
            if (log.checkIn) { 
                const isNewData = !prev.isFromDB || 
                                  prev.checkIn !== log.checkIn || 
                                  prev.checkOut !== log.checkOut;

                if (isNewData) {
                    state.staffAttendance[log.memberId] = {
                        status:   'present', // If there's a check-in, they are present
                        checkIn:  log.checkIn,
                        checkOut: log.checkOut,
                        isFromDB: true,      // This turns the row GREEN
                        reason:   prev.reason || ""
                    };
                    changed = true;
                }
            } else {
                // If there is no checkIn, but the state was previously 
                // wrongly marked as isFromDB, we reset it to White.
                if (prev.isFromDB) {
                    state.staffAttendance[log.memberId] = {
                        status: "absent",
                        isFromDB: false,
                        reason: ""
                    };
                    changed = true;
                }
            }
        });

        if (changed) {
            // Keep the cache in sync too — otherwise a live biometric scan
            // would update the on-screen row but get lost again the moment
            // the user navigates away and back (initStaffAttendance rebuilds
            // state.staffAttendance from this cache, not from state itself).
            todayStaffAttendanceCache = { ...state.staffAttendance };
            renderStaff();
        }
    } catch (e) {
        console.error("Biometric Polling error:", e);
    }
}


// Start polling every 3 seconds
setInterval(pollBiometricUpdates, 3000);


/* ============================================================
   BIOMETRIC LINK MODAL
   Holds att2000.mdb path in-memory for the current session.
   Also pushes the (normalized) path to the Java backend so the
   server-side process knows where to find/open the device's
   Access database.
   ============================================================ */

// Backend expects Windows-style backslashes (the biometric software /
// att2000.mdb file always lives on a Windows machine). This normalizes
// whatever the user types or picks (forward slashes, mixed slashes,
// double slashes, trailing slashes) into that single consistent form.
function normalizeBiometricPath(raw) {
    if (!raw) return '';
    let p = raw.trim();
    // Unify every slash direction to backslash first...
    p = p.replace(/\//g, '\\');
    // ...then collapse any accidental doubled slashes (but keep the
    // leading "\\" of a UNC/network path like \\SERVER\share\...).
    const isUNC = /^\\\\/.test(p);
    p = p.replace(/\\{2,}/g, '\\');
    if (isUNC) p = '\\' + p;
    // Trim a trailing slash (unless it's just a drive root like "C:\")
    p = p.replace(/([^:])\\+$/, '$1');
    return p;
}

(function initBiometricLink() {
    document.addEventListener('DOMContentLoaded', () => {
        const openBtn    = document.getElementById('link-biometric-btn');
        const modal      = document.getElementById('biometric-modal');
        if (!openBtn || !modal) return;

        const backdrop   = document.getElementById('biometric-backdrop');
        const closeBtn   = document.getElementById('biometric-close-btn');
        const cancelBtn  = document.getElementById('biometric-cancel-btn');
        const saveBtn    = document.getElementById('biometric-save-btn');
        const videoBtn   = document.getElementById('biometric-video-btn');
        const browseBtn  = document.getElementById('biometric-browse-btn');
        const filePicker = document.getElementById('biometric-file-picker');
        const pathInp    = document.getElementById('biometric-path');
        const previewEl  = document.getElementById('biometric-path-preview');
        const statusEl   = document.getElementById('biometric-status');

        const BACKEND_URL = 'https://thesoftschool.com/api/biometric/link';

        // Configurable demo video URL (also settable from settings page)
        const DEMO_URL = 'https://www.youtube.com/watch?v=YQm7g7lWQ4E';

        // In-memory biometric state (no localStorage)
        let _biometricPath = '';
        let _biometricLastFolder = '';

        function refreshStatus() {
            if (_biometricPath) {
                statusEl.style.color = '';
                statusEl.innerHTML = '<i class="fas fa-check-circle"></i> Linked';
                pathInp.value = _biometricPath;
            } else {
                statusEl.textContent = '';
            }
            previewEl.textContent = '';
            previewEl.classList.remove('is-note');
        }
        function open()  { modal.classList.remove('hidden'); refreshStatus(); setTimeout(() => pathInp.focus(), 50); }
        function close() { modal.classList.add('hidden'); }

        openBtn.addEventListener('click', open);
        closeBtn.addEventListener('click', close);
        cancelBtn.addEventListener('click', close);
        backdrop.addEventListener('click', close);
        videoBtn.addEventListener('click', () => window.open(DEMO_URL, '_blank', 'noopener'));

        // --- Auto-normalize slashes as the user types/pastes ---
        // IMPORTANT: setting `.value` always resets the cursor to the end of
        // the field unless we explicitly restore it. The old version only
        // restored the cursor when you were typing at the very end of the
        // path, so typing "/" or "\" anywhere in the *middle* of the path
        // (e.g. "C:\Program|Files" -> "C:\Program\|Files") made the cursor
        // jump to the end on every keystroke, which made it look like you
        // couldn't type slashes at all. This now recalculates where the
        // cursor should land no matter where in the string you're typing.
        function liveNormalize() {
            const raw = pathInp.value;
            const start = pathInp.selectionStart;
            const normalized = normalizeBiometricPath(raw);
            if (normalized === raw) return;

            if (start === raw.length) {
                // Typing/pasting at the end - simplest & most common case.
                pathInp.value = normalized;
                pathInp.setSelectionRange(normalized.length, normalized.length);
                return;
            }

            // Mid-string edit: normalize just the text before the cursor
            // the same way, so the cursor stays right after the character
            // that was just typed instead of jumping to the end.
            let prefix = raw.slice(0, start).replace(/\//g, '\\');
            const isUNC = /^\\\\/.test(prefix);
            prefix = prefix.replace(/\\{2,}/g, '\\');
            if (isUNC) prefix = '\\' + prefix;

            const newPos = Math.min(prefix.length, normalized.length);
            pathInp.value = normalized;
            pathInp.setSelectionRange(newPos, newPos);
        }
        pathInp.addEventListener('input', liveNormalize);
        pathInp.addEventListener('blur', liveNormalize);

        // --- Browse button: open native file picker ---
        browseBtn.addEventListener('click', () => filePicker.click());

        filePicker.addEventListener('change', () => {
            const file = filePicker.files && filePicker.files[0];
            if (!file) return;

            // Electron / some packaged webviews expose the real absolute
            // path on the File object. Regular browsers do not, for
            // security reasons — they only expose the file name. This is a
            // browser security restriction, not something JS can bypass.
            const fullPath = file.path; // undefined in normal browsers

            if (fullPath) {
                pathInp.value = normalizeBiometricPath(fullPath);
                previewEl.classList.remove('is-note');
                previewEl.textContent = '';
                pathInp.focus();
                pathInp.setSelectionRange(pathInp.value.length, pathInp.value.length);
            } else {
                // Fall back to just the file name. Prefill the folder with
                // (in priority order) whatever folder the user already
                // typed, otherwise the last folder they successfully saved,
                // so they usually don't have to type the folder from
                // scratch each time.
                const existing = normalizeBiometricPath(pathInp.value);
                const existingSlash = existing.lastIndexOf('\\');
                const existingFolder = existingSlash > -1 ? existing.slice(0, existingSlash + 1) : '';
                const lastFolder = _biometricLastFolder || '';
                const folder = existingFolder || lastFolder;

                pathInp.value = normalizeBiometricPath(folder + file.name);
                previewEl.classList.add('is-note');
                previewEl.innerHTML = '<i class="fas fa-circle-info"></i> Browsers only reveal the file name, not the folder — '
                    + 'the folder part is highlighted below, just type or paste over it.';

                // Select the folder portion so the user can simply type or
                // paste straight over it instead of manually deleting it
                // character by character.
                pathInp.focus();
                pathInp.setSelectionRange(0, folder.length);
            }
        });

        saveBtn.addEventListener('click', async () => {
            const normalized = normalizeBiometricPath(pathInp.value);
            pathInp.value = normalized;

            if (!normalized) {
                statusEl.style.color = 'var(--rose)';
                statusEl.innerHTML = '<i class="fas fa-triangle-exclamation"></i> Please enter or browse for the path';
                return;
            }
            if (!/att2000\.mdb$/i.test(normalized) && !/\.accdb$/i.test(normalized)) {
                statusEl.style.color = 'var(--amber)';
                statusEl.innerHTML = '<i class="fas fa-triangle-exclamation"></i> Path should end with att2000.mdb';
                return;
            }

            saveBtn.disabled = true;
            statusEl.style.color = '';
            statusEl.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting to device...';

            // Keep in-memory copy for current session
            _biometricPath = normalized;

            // Remember the folder so the next time "Browse" is used (which
            // can only see the file name, not the folder) we can prefill it
            // automatically instead of leaving it blank.
            const slashIdx = normalized.lastIndexOf('\\');
            if (slashIdx > -1) {
                _biometricLastFolder = normalized.slice(0, slashIdx + 1);
            }

            // Push the normalized path to the backend so it can open the
            // biometric machine's Access database and start reading punches.
            try {
                const response = await fetch(BACKEND_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ path: normalized })
                });

                if (response.ok) {
                    statusEl.innerHTML = '<i class="fas fa-check-circle"></i> Linked & connected';
                    if (typeof toast === 'function') toast('Biometric device linked');
                    setTimeout(close, 800);
                } else {
                    statusEl.style.color = 'var(--amber)';
                    statusEl.innerHTML = '<i class="fas fa-triangle-exclamation"></i> Saved locally, but the server rejected the path';
                }
            } catch (err) {
                console.error('Failed to send biometric path to backend:', err);
                statusEl.style.color = 'var(--amber)';
                statusEl.innerHTML = '<i class="fas fa-triangle-exclamation"></i> Saved locally — could not reach the server';
            } finally {
                saveBtn.disabled = false;
            }
        });
    });
})();


/* ============================================================
   AUTO-SAVE SCHEDULER
   Timing is held in-memory (_timingState) and can be updated
   via the window.EduFlowAutoSave.set() helper (called by Settings).

   Slot 1 ("First Auto Save" in Settings) = Staff attendance only.
   Slot 2 ("Second Auto Save" in Settings) = Student attendance only.

   At its enabled time, each slot clicks the real Save button for its
   own attendance type only (#staff-save-btn for slot 1, #save-btn for
   slot 2) — but only if that attendance page is currently open — which
   syncs to the real database via syncCurrentSheetWithDatabase().
   ============================================================ */
(function initAutoSaveScheduler() {
    // In-memory timing and fired state (no localStorage)
    let _timingState = null;
    let _firedState = null;

    const DEFAULT_TIMING = {
        first:  { hour: 10, minute: 0, meridiem: 'AM', enabled: true },
        second: { hour: 2,  minute: 0, meridiem: 'PM', enabled: true },
    };

    function getTiming() {
        try {
            const saved = _timingState || {};
            return {
                first:  Object.assign({}, DEFAULT_TIMING.first,  saved.first  || {}),
                second: Object.assign({}, DEFAULT_TIMING.second, saved.second || {}),
            };
        } catch (e) { return DEFAULT_TIMING; }
    }

    // Pull the real saved timing from the backend (SchoolSettings row) so a
    // fresh load of THIS page reflects whatever was last saved on the
    // Settings page — settings.html and attendance.html are separate page
    // loads, so the in-memory _timingState from EduFlowAutoSave.set() /
    // the 'eduflow-attendance-timing-changed' event never survives
    // navigation. Without this fetch, _timingState stays null forever and
    // getTiming() silently falls back to the 10 AM / 2 PM defaults.
    async function loadTimingFromServer() {
        const schoolId = getCurrentSchoolId();
        if (!schoolId) return;
        const settings = await _apiGet(`${SETTINGS_API_BASE}/${encodeURIComponent(schoolId)}`, null);
        if (!settings) return;
        _timingState = {
            first: {
                hour:     settings.autosave1Hour     ?? DEFAULT_TIMING.first.hour,
                minute:   settings.autosave1Minute   ?? DEFAULT_TIMING.first.minute,
                meridiem: settings.autosave1Meridiem ?? DEFAULT_TIMING.first.meridiem,
                enabled:  settings.autosave1Enabled  ?? DEFAULT_TIMING.first.enabled,
            },
            second: {
                hour:     settings.autosave2Hour     ?? DEFAULT_TIMING.second.hour,
                minute:   settings.autosave2Minute   ?? DEFAULT_TIMING.second.minute,
                meridiem: settings.autosave2Meridiem ?? DEFAULT_TIMING.second.meridiem,
                enabled:  settings.autosave2Enabled  ?? DEFAULT_TIMING.second.enabled,
            },
        };
    }

    // { hour: 1-12, minute, meridiem: 'AM'|'PM' } -> "HH:MM" (24hr, for comparison)
    function slotToHHMM(slot) {
        let h = Number(slot.hour) % 12;
        if (slot.meridiem === 'PM') h += 12;
        return String(h).padStart(2, '0') + ':' + String(Number(slot.minute)).padStart(2, '0');
    }
    function slotToLabel(slot) {
        return `${slot.hour}:${String(slot.minute).padStart(2, '0')} ${slot.meridiem}`;
    }

    function todayStr() {
        const d = new Date();
        return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    }
    function loadFired() {
        if (_firedState && _firedState.date === todayStr()) return _firedState;
        return { date: todayStr(), first: false, second: false };
    }
    function saveFired(f) { _firedState = f; }

    function updateLabels() {
        const t = getTiming();
        // Support either old or new label element ids, in case they're on the page.
        const m = document.getElementById('autosave-morning-lbl') || document.getElementById('autosave-first-lbl');
        const a = document.getElementById('autosave-afternoon-lbl') || document.getElementById('autosave-second-lbl');
        if (m) m.textContent = t.first.enabled  ? slotToLabel(t.first)  : 'Off';
        if (a) a.textContent = t.second.enabled ? slotToLabel(t.second) : 'Off';
    }

    function isStaffAddStageActive() {
        const el = document.getElementById('stage-staff');
        return el && !el.classList.contains('hidden');
    }

    function isStudentAddStageActive() {
        const el = document.getElementById('stage-table');
        return el && !el.classList.contains('hidden');
    }

    // Slot 1 ("first") is the Staff Attendance auto-save; slot 2 ("second")
    // is the Student Attendance auto-save (set on the Attendance Timing tab
    // in Settings). Each slot only ever clicks its own Save button — it no
    // longer fires both at once regardless of which slot's time arrived.
    function triggerSave(key, label) {
        // Auto attendance locked by the super admin: nothing is saved by itself.
        if (window.SoftSchoolAdmin && window.SoftSchoolAdmin.currentLocked && window.SoftSchoolAdmin.currentLocked('auto_attendance')) return false;
        // Whatever status is currently showing for each row (biometric-marked,
        // manually tapped, or the default Absent) gets committed/"Done" now,
        // through the exact same click handler a manual save would use.
        let fired = false;

        if (key === 'first') {
            if (isStaffAddStageActive()) {
                const staffBtn = document.getElementById('staff-save-btn');
                if (staffBtn) { staffBtn.click(); fired = true; }
            } else {
                console.log('[auto-save] Skipped staff (' + label + ') — staff attendance page not open.');
            }
        } else if (key === 'second') {
            if (isStudentAddStageActive()) {
                const studentBtn = document.getElementById('save-btn');
                if (studentBtn) { studentBtn.click(); fired = true; }
            } else {
                console.log('[auto-save] Skipped student (' + label + ') — student attendance page not open.');
            }
        }

        if (fired) {
            const who = key === 'first' ? 'staff' : 'student';
            if (typeof toast === 'function') toast('Auto-saved ' + who + ' attendance (' + label + ')');
            console.log('[auto-save] Triggered ' + who + ' (' + label + ') at ' + new Date().toLocaleTimeString());
        }
        return fired;
    }

    function nowHHMM() {
        const d = new Date();
        return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
    }

    function tick() {
        updateLabels();
        const t = getTiming();
        const now = nowHHMM();
        const fired = loadFired();

        [['first', t.first], ['second', t.second]].forEach(([key, slot]) => {
            if (!slot.enabled) return;   // slot turned off in Settings
            if (fired[key]) return;      // already saved for this slot today

            const targetHHMM = slotToHHMM(slot);
            if (now < targetHHMM) return; // not time yet

            // Time has arrived (or passed). Try to save; if the relevant
            // attendance page isn't open yet, keep retrying every tick
            // (every 30s) until it succeeds or the day resets — so opening
            // the page a little late still triggers the save.
            if (triggerSave(key, slotToLabel(slot))) {
                fired[key] = true;
                saveFired(fired);
            }
        });
    }

    document.addEventListener('DOMContentLoaded', async () => {
        // Hydrate _timingState with whatever is actually saved in the DB
        // for this school BEFORE the first tick, so labels and the
        // scheduler reflect the real Settings values instead of defaults.
        await loadTimingFromServer();
        updateLabels();
        // React immediately when Settings saves a new time — same tab
        // (custom event) or another open tab (native storage event).
        window.addEventListener('eduflow-attendance-timing-changed', async (e) => {
            // If the event carries the new timing directly (same-tab dispatch
            // from settings.js), use it immediately; otherwise re-fetch so we
            // never trust stale in-memory state.
            if (e && e.detail && e.detail.first && e.detail.second) {
                _timingState = e.detail;
            } else {
                await loadTimingFromServer();
            }
            updateLabels();
            tick();
        });
        // Check every 30 seconds
        setInterval(tick, 30 * 1000);
        // First tick after 5s so page is ready
        setTimeout(tick, 5000);
    });

    // Kept for any older code that still calls window.EduFlowAutoSave.
    window.EduFlowAutoSave = {
        get: getTiming,
        set: (firstHHMM, secondHHMM) => {
            const parseHHMM = (hhmm) => {
                const [hStr, mStr] = hhmm.split(':');
                let h = parseInt(hStr, 10), m = parseInt(mStr, 10);
                const meridiem = h >= 12 ? 'PM' : 'AM';
                h = h % 12; if (h === 0) h = 12;
                return { hour: h, minute: m, meridiem, enabled: true };
            };
            const current = getTiming();
            const timing = {
                first:  firstHHMM  ? parseHHMM(firstHHMM)  : current.first,
                second: secondHHMM ? parseHHMM(secondHHMM) : current.second,
            };
            _timingState = timing;
            updateLabels();
        },
    };
})();


/* ============================================================================
   RESPONSIVE HELPER — labels table cells so phones can show them as cards.
   Reads each table's <thead> and tags every <td> with data-label (+ a role
   class for the name / status / # cells). Re-runs whenever a table body is
   re-rendered, so it needs no changes to the existing render functions.
   ============================================================================ */
(function () {
    function labelTable(table) {
        if (!table || table.classList.contains('monthly-table')) return;
        var ths = table.querySelectorAll('thead th');
        if (!ths.length) return;
        var labels = Array.prototype.map.call(ths, function (th) { return th.textContent.trim(); });
        table.querySelectorAll('tbody tr').forEach(function (tr) {
            if (tr.getAttribute('data-labelled') === String(tr.children.length) && tr.__lblDone) return;
            Array.prototype.forEach.call(tr.children, function (td, i) {
                if (td.tagName !== 'TD' || td.hasAttribute('colspan')) return;
                var label = labels[i] || '';
                td.setAttribute('data-label', label);
                td.classList.toggle('td-num',    label === '#');
                td.classList.toggle('td-name',   label === 'Name');
                td.classList.toggle('td-status', i === labels.length - 1 && /status/i.test(label) && !!td.querySelector('.status-cell, .done-cell'));
            });
            tr.__lblDone = true;
            tr.setAttribute('data-labelled', String(tr.children.length));
        });
    }

    function labelAll() {
        document.querySelectorAll('.attendance-table:not(.monthly-table)').forEach(labelTable);
    }

    function init() {
        labelAll();
        var obs = new MutationObserver(function () {
            // batch to one pass per frame
            if (init._raf) return;
            init._raf = requestAnimationFrame(function () { init._raf = 0; labelAll(); });
        });
        document.querySelectorAll('.attendance-table:not(.monthly-table) tbody').forEach(function (tb) {
            obs.observe(tb, { childList: true });
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();


/* ============================================================================
   SEND ATTENDANCE REPORT TO PARENTS
   Button on the class student list and on the class attendance table. Two choices:
   weekly report card / monthly report card. The server builds each student's report from the saved
   attendance and puts it in the parent's "School Office" chat in the parent portal
   (POST /api/parent-admin/attendance-report). Students with nothing marked in the period are skipped.
   The week (Mon-Sun) / month it covers comes from what the admin is looking at, never past today.
   ============================================================================ */
(function () {
    "use strict";
    const PARENT_ADMIN_API = "https://thesoftschool.com/api/parent-admin";
    const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const nice = d => DAY[d.getDay()] + " " + d.getDate() + " " + MON[d.getMonth()];
    const niceY = d => nice(d) + " " + d.getFullYear();
    const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");

    /* same rule as the server: week = Mon-Sun, month = 1st-last, both cut off at today */
    function rangeOf(period, ref) {
        const today = new Date(); today.setHours(0, 0, 0, 0);
        let r = new Date(ref); r.setHours(0, 0, 0, 0); if (r > today) r = today;
        let from, to;
        if (period === "monthly") { from = new Date(r.getFullYear(), r.getMonth(), 1); to = new Date(r.getFullYear(), r.getMonth() + 1, 0); }
        else { from = new Date(r); from.setDate(r.getDate() - ((r.getDay() + 6) % 7)); to = new Date(from); to.setDate(from.getDate() + 6); }
        if (to > today) to = today;
        return { from, to };
    }

    let ctx = null;   // { clsName, section, ref, students }
    const modal = () => document.getElementById("parent-report-modal");
    const body = () => document.getElementById("parent-report-body");
    function close() { const m = modal(); if (m) { m.classList.add("hidden"); m.setAttribute("aria-hidden", "true"); } ctx = null; }

    function openFor(cls, section, ref) {
        if (!cls) { toast("Open a class first.", "error"); return; }
        const sec = !section || section === "ALL" ? "" : section;
        const students = STUDENTS.filter(s => s.class === cls.name && (!sec || s.section === sec));
        ctx = { clsName: cls.name, section: sec, ref: ref || new Date(), students };
        stepPick();
        const m = modal(); m.classList.remove("hidden"); m.setAttribute("aria-hidden", "false");
    }
    const who = () => esc(ctx.clsName) + (ctx.section ? " · Section " + esc(ctx.section) : "") + " · " + plural(ctx.students.length, "student");

    function stepPick() {
        if (!ctx.students.length) {
            body().innerHTML = '<p class="report-scope__hint">There are no students in this selection.</p>';
            return;
        }
        const w = rangeOf("weekly", ctx.ref), m = rangeOf("monthly", ctx.ref);
        body().innerHTML =
            '<p class="report-scope__hint"><b>' + who() + '</b><br>Choose which report card to send. Parents get it in the parent portal.</p>' +
            '<div class="report-scope__btns">' +
            '<button type="button" class="scope-btn" data-pr="weekly"><i class="fas fa-calendar-week"></i><span class="scope-btn__title">Send Weekly Report Card</span><span class="scope-btn__sub">' + esc(nice(w.from)) + " – " + esc(nice(w.to)) + '</span></button>' +
            '<button type="button" class="scope-btn" data-pr="monthly"><i class="fas fa-calendar-day"></i><span class="scope-btn__title">Send Monthly Report Card</span><span class="scope-btn__sub">' + esc(nice(m.from)) + " – " + esc(nice(m.to)) + '</span></button></div>' +
            '<p class="pr-note"><i class="fas fa-circle-info"></i> Each report shows present, absent, leave, attendance % and the days absent. Students with no attendance marked in that period are skipped.</p>';
        body().querySelectorAll("[data-pr]").forEach(b => b.addEventListener("click", () => stepConfirm(b.dataset.pr)));
    }

    function stepConfirm(period) {
        const r = rangeOf(period, ctx.ref), label = period === "monthly" ? "monthly" : "weekly";
        body().innerHTML =
            '<p class="report-scope__hint">Ready to send the <b>' + label + ' report card</b> to the parents of:</p>' +
            '<div class="pr-sum"><b>' + who() + '</b><span>' + esc(niceY(r.from)) + " – " + esc(niceY(r.to)) + '</span></div>' +
            '<p class="pr-note"><i class="fas fa-triangle-exclamation"></i> Sending again later sends the report again, so use it when you are ready for parents to see it.</p>' +
            '<div class="report-actions"><button type="button" class="report-action" id="pr-back"><i class="fas fa-arrow-left"></i> Back</button>' +
            '<button type="button" class="report-action report-action--primary pr-send" id="pr-send"><i class="fas fa-paper-plane"></i> Send to ' + plural(ctx.students.length, "parent") + '</button></div>';
        document.getElementById("pr-back").addEventListener("click", stepPick);
        document.getElementById("pr-send").addEventListener("click", () => send(period));
    }

    async function send(period) {
        const btn = document.getElementById("pr-send"); btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending…';
        const c = ctx;
        try {
            const res = await fetch(PARENT_ADMIN_API + "/attendance-report", {
                method: "POST",
                headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: "Bearer " + (sessionStorage.getItem("softschool_api_token") || "") },
                body: JSON.stringify({ period, className: c.clsName, section: c.section, date: iso(c.ref > new Date() ? new Date() : c.ref) })
            });
            let j = null; try { j = await res.json(); } catch (e) { /* no body */ }
            if (!res.ok) throw new Error(res.status === 404 ? "The server does not have this feature yet — update the backend." : res.status === 401 ? "Your session expired — log in again." : (j && (j.error || j.message)) || "HTTP " + res.status);
            const sent = j.sent || 0, skipped = j.skipped || 0;
            body().innerHTML = '<div class="pr-done"><i class="fas fa-circle-check"></i><h4>' + (sent ? "Sent to " + plural(sent, "parent") : "Nothing was sent") + '</h4>' +
                '<p>' + (period === "monthly" ? "Monthly" : "Weekly") + " report card · " + esc(j.from) + " to " + esc(j.to) +
                (skipped ? '<br>' + plural(skipped, "student") + " skipped — no attendance marked in this period." : "") + '</p>' +
                '<button type="button" class="report-action" data-close-parent-report>Close</button></div>';
            body().querySelector("[data-close-parent-report]").addEventListener("click", close);
            if (sent) toast("Report card sent to " + plural(sent, "parent") + ".", "success");
            else toast("No attendance was marked in this period.", "info");
        } catch (e) {
            btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Try again';
            toast(e.message || "Could not send the report.", "error");
        }
    }

    document.addEventListener("DOMContentLoaded", () => {
        const m = modal(); if (!m) return;
        m.querySelectorAll("[data-close-parent-report]").forEach(el => el.addEventListener("click", close));
        document.addEventListener("keydown", e => { if (e.key === "Escape" && !m.classList.contains("hidden")) close(); });

        const t = document.getElementById("table-send-report-btn");
        if (t) t.addEventListener("click", () => openFor(state.selectedClass, state.selectedSection, new Date()));

        const mo = document.getElementById("monthly-send-report-btn");
        if (mo) mo.addEventListener("click", () => {
            const p = state.monthlyViewPeriod;      // follow what is on screen: that week / that month / today
            const ref = p === "week" && state.monthlyWeekStart ? state.monthlyWeekStart : p === "month" && state.monthlyDate ? state.monthlyDate : new Date();
            openFor(state.monthlyClass, state.monthlySection, ref);
        });
    });
})();
