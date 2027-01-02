/* ============================================================
   EXAMINATION MODULE
   - Classes, sections and students are LIVE data: GET /api/settings/{schoolId}
     and GET /api/students/list?schoolId=… (same sources Student Management uses).
   - Subject suggestions come from the Teaching staff (GET /api/staff).
   - Papers, marks, the date sheet and the grading scheme are stored on the server
     (/api/exams, see ExamController). localStorage ("ex_data_v2") is only a cache:
     every change is queued ("ex_pending_v1") and re-sent until the server accepts it,
     so nothing is lost if the connection drops. Data an older version kept only in
     this browser is uploaded once automatically.
   - Every printout (paper, date sheet, marks sheet, report cards) is built as a
     standalone A4 document and printed through a hidden iframe, so the page
     chrome (sidebar, buttons) can never leak into a print.
   ============================================================ */
(function () {

    /* ═══════════════════════════════════════════════════════════════════════
     * TEXT
     * ═══════════════════════════════════════════════════════════════════════
     * Every screen in this module is built in JavaScript, so none of it can
     * carry a data-i18n attribute. T() looks an English string up and returns
     * the Urdu for it.
     *
     * Keyed on the English text, so a string can be wrapped wherever it is
     * written without inventing a key at each site. Anything not in the map
     * comes back unchanged - which is why wrapping is safe even where a value
     * is later compared: subject names, exam terms, HTTP verbs and stored
     * statuses are deliberately NOT in the map, so they stay English and every
     * comparison in this file keeps working.
     * ═══════════════════════════════════════════════════════════════════════ */
    const EX_KEYS = {
        'Class Average': 'ex.ClassAverage',
        'Need Attention': 'ex.NeedAttention',
        'Students': 'ex.StudentsHeading',
        'Choose {pass} or {fail} for each grade below. A student whose mark falls in a Fail grade is marked {fail} on marks sheets, report cards and analysis.': 'ex.ChoosePassFail',
        'Parent can see': 'ex.ParentCanSee',
        'Select all': 'ex.SelectAll',
        'Total marks': 'ex.TotalMarks',
        'Reg No': 'ex.RegNo',
        'question': 'ex.Question',
        'Live Preview': 'ex.LivePreview',
        'Held back': 'ex.HeldBack',
        'Examination': 'ex.ExaminationWord',
        'Subject': 'ex.Subject',
        'Class': 'ex.ClassLbl',
        'Time': 'ex.TimeLbl',
        'mins': 'ex.Mins',
        'Max Marks': 'ex.MaxMarks',
        'Name': 'ex.NameLbl',
        'Date': 'ex.DateLbl',
        'Start typing questions on the left — they appear here.': 'ex.StartTyping',
        'and above': 'ex.AndAbove',
        'to under': 'ex.ToUnder',
        'questions': 'ex.QuestionsWord',
        'marks': 'ex.MarksWord',
        'Nothing is shared automatically.': 'ex.NothingShared',
        'Marks stay private until you press Send. You can hold back a student or withdraw a result later.': 'ex.MarksStayPrivate',
        'Type the sentence — use ______ for the blank': 'ex.TypeSentenceBlank',
        'Type the statement': 'ex.TypeStatement',
        'Paper title': 'ex.PaperTitle',
        'Attempt': 'ex.Attempt',
        'Grade scale': 'ex.GradeScale',
        'Roll No': 'ex.RollNoCol',
        'Father / Guardian': 'ex.FatherGuardian',
        'Marks': 'ex.Marks',
        'Monthly Test': 'ex.MonthlyTest',
        'First Term': 'ex.FirstTerm',
        'Mid Term': 'ex.MidTerm',
        'Final Term': 'ex.FinalTerm',
        'All terms': 'ex.AllTerms',
        'e.g. Mathematics': 'ex.EGMathematics',
        '(optional)': 'ex.Optional',
        'Auto: Subject — Term (Class)': 'ex.AutoSubjectTermClass',
        'Instructions': 'ex.Instructions',
        'Type': 'ex.Type',
        'MCQs': 'ex.Mcqs',
        'True / False': 'ex.TrueFalse',
        'Fill in the Blanks': 'ex.FillInTheBlanks',
        'Short Questions': 'ex.ShortQuestions',
        'Long Questions': 'ex.LongQuestions',
        'Picture / Activity': 'ex.PictureActivity',
        '(0 = all)': 'ex.0All',
        'Marks each': 'ex.MarksEach',
        'Type the question…': 'ex.TypeTheQuestion',
        'Option A': 'ex.OptionA',
        'Option B': 'ex.OptionB',
        'Option C': 'ex.OptionC',
        'Option D': 'ex.OptionD',
        'No pictures or shapes on this paper yet.': 'ex.NoPicturesOrShapesOnThisPaperYet',
        'Subject:': 'ex.Subject',
        'Time:': 'ex.Time',
        'Max Marks:': 'ex.MaxMarks',
        'Name:': 'ex.Name',
        'Roll No:': 'ex.RollNo',
        'Date:': 'ex.Date',
        '— End of Paper —': 'ex.EndOfPaper',
        'No saved papers yet': 'ex.NoSavedPapersYet',
        'Student': 'ex.Student',
        'Nothing is shared automatically.': 'ex.NothingIsSharedAutomatically',
        'Pass': 'ex.Pass',
        'Fail': 'ex.Fail',
        'Enter a percentage to preview': 'ex.EnterAPercentageToPreview',
        'highest grade first': 'ex.HighestGradeFirst',
        'Grade': 'ex.Grade',
        'From': 'ex.From',
        'Range': 'ex.Range',
        'Result': 'ex.Result',
        'Remark on report card': 'ex.RemarkOnReportCard',
        '90% and above': 'ex.90AndAbove',
        '80% to under 90%': 'ex.80ToUnder90',
        '70% to under 80%': 'ex.70ToUnder80',
        '60% to under 70%': 'ex.60ToUnder70',
        '50% to under 60%': 'ex.50ToUnder60',
        '40% to under 50%': 'ex.40ToUnder50',
        '0% to under 40%': 'ex.0ToUnder40',
        'Examination': 'ex.examination',
        'Papers, results &amp; report cards': 'ex.heroTitle',
        'Connect classes and students to get started.': 'ex.connectFirst',
        'New Paper': 'ex.newPaper',
        'Refresh data': 'ex.refreshData',
        'Papers Generated': 'ex.papersGenerated',
        'Results Awaiting': 'ex.resultsAwaiting',
        'Upcoming Papers': 'ex.upcomingPapers',
        'Active Students': 'ex.activeStudents',
        'Paper Generation': 'ex.paperGeneration',
        'Create and print exam papers.': 'ex.paperGenerationSub',
        'Create and print exam papers.': 'ex.resultUpload',
        'Enter or import marks.': 'ex.resultUploadSub',
        'Enter or import marks.': 'ex.dateSheet',
        'Plan and print exam timetables.': 'ex.dateSheetSub',
        'Plan and print exam timetables.': 'ex.reportCards',
        'Print result cards.': 'ex.reportCardsSub',
        'Print result cards.': 'ex.sendToParents',
        'Send results to parents.': 'ex.sendToParentsSub',
        'Send results to parents.': 'ex.resultAnalysis',
        'Averages, grades and toppers.': 'ex.resultAnalysisSub',
        'Averages, grades and toppers.': 'ex.chartsInsights',
        'Grading Scheme': 'ex.gradingScheme',
        'Set grades and pass marks.': 'ex.gradingSchemeSub',
        'Set grades and pass marks.': 'ex.recentPapers',
        'All results': 'ex.allResults',
        'No papers yet': 'ex.noPapersYet',
        'Create one in': 'ex.createOneIn',
        'Date sheet': 'ex.dateSheetLink',
        'No upcoming papers': 'ex.noUpcoming',
        'Add entries in': 'ex.addEntriesIn',
        'Not uploaded': 'ex.notUploaded',
        'Published': 'ex.published',
        'Draft': 'ex.draft',
        'Loading…': 'ex.loading',
        'Exam / Term': 'ex.examTerm',
        'Class': 'ex.class',
        'Subject': 'ex.subject',
        'Duration (mins)': 'ex.durationMins',
        'Question': 'ex.question',
        'Paper': 'ex.paper',
        'Term': 'ex.term',
        'Date': 'ex.date',
        'Start': 'ex.start',
        'End': 'ex.end',
        'Room / Hall': 'ex.roomHall',
        'Section': 'ex.section',
        'All sections': 'ex.allSections',
        'All classes': 'ex.allClasses',
        'All': 'ex.all',
        'Edit': 'ex.edit',
        'Add': 'ex.add',
        'Remove': 'ex.remove',
        'Delete': 'ex.delete',
        'Replace': 'ex.replace',
        'Reset': 'ex.reset',
        'Open': 'ex.open',
        'View': 'ex.view',
        'Continue': 'ex.continue',
        'Enter': 'ex.enter',
        'Done': 'ex.done',
        'Working…': 'ex.workingDots',
        'Percentage': 'ex.percentage',
        'Average': 'ex.average',
        'Highest': 'ex.highest',
        'Errors': 'ex.errors',
        'Invalid': 'ex.invalid',
        'Entered': 'ex.entered',
        'Maximum marks': 'ex.maximumMarks',
        'Upload marks': 'ex.uploadMarks',
        'Show papers of': 'ex.showPapersOf',
        'Abs': 'ex.abs',
        'FAIL': 'ex.fail',
        'PASS': 'ex.pass',
        'Session': 'ex.session',
        'To send': 'ex.toSend',
        'مسودے': 'ex.drafts',
        'Subjects Uploaded': 'ex.subjectsUploaded',
        'Students Marked': 'ex.studentsMarked',
        'From %': 'ex.fromPct',
        'Oral': 'ex.oral',
        'Picture': 'ex.picture',
        'Colour': 'ex.colour',
        'Border': 'ex.border',
        'Bring forward': 'ex.bringForward',
        'Send back': 'ex.sendBack',
        'Duplicate': 'ex.duplicate',
        'Could not load students from the server.': 'ex.msgNoStudents',
        'No school session found — please log in again.': 'ex.msgNoSession',
        'Could not load the class list from Settings.': 'ex.msgNoClasses',
        'This device\'s storage is full — large pictures may not be kept offline.': 'ex.msgStorageFull',
        'Offline - your changes are kept on this device and will sync automatically.': 'ex.msgOffline',
        'Your session expired - log in again to sync your changes.': 'ex.msgExpired',
        'The server is busy - will retry shortly.': 'ex.msgBusy',
        'Printing is blocked by the browser.': 'ex.msgPrintBlocked',
        'Please choose an image file (JPG, PNG, WebP, GIF or SVG).': 'ex.msgChooseImage',
        'That image is larger than 15 MB.': 'ex.msgImageTooBig',
        'Could not process that image.': 'ex.msgImageFailed',
        'That image could not be opened.': 'ex.msgImageOpen',
        'Picture replaced.': 'ex.msgPictureReplaced',
        'Picture added to the question.': 'ex.msgPictureAdded',
        'Picture added. Type the question to see it on the paper.': 'ex.msgPictureAddedType',
        'Select three or more objects to spread them evenly.': 'ex.msgSpread',
        'Set up the paper, write your questions inside each section, then print.': 'ex.msgSetUpPaper',
        'Scan a printed paper (PDF) into sections, marks and pictures': 'ex.msgScanPdf',
        'No question numbers found — page kept as a picture': 'ex.msgNoQuestionNumbers',
        'Text not readable — please type it': 'ex.msgTextNotReadable',
        'Check the wording': 'ex.msgCheckWording',
        'Check the marks': 'ex.msgCheckMarks',
        'Marks worked out from the paper total': 'ex.msgMarksWorkedOut',
        'No questions found': 'ex.msgNoQuestionsFound',
        'Nothing in this PDF looked like a numbered question.': 'ex.msgNothingNumbered',
        'Replace the current paper?': 'ex.msgReplacePaper',
        'The questions in the editor will be replaced by the imported ones. Saved papers are not affected.': 'ex.msgReplaceBody',
        'Please choose a PDF file.': 'ex.msgChoosePdf',
        'That PDF is larger than 25 MB.': 'ex.msgPdfTooBig',
        'Loading the scanner (first time only)…': 'ex.msgLoadingScanner',
        'Preparing text recognition…': 'ex.msgPreparingOcr',
        'Could not read this PDF': 'ex.msgCouldNotReadPdf',
        'Some pictures could not be loaded. Check your connection.': 'ex.msgPicturesFailed',
        'Choose a generated paper to enter or import marks for its class.': 'ex.msgChoosePaper',
        'Add students in Student Management — they show up here automatically.': 'ex.msgAddStudents',
        'Results unpublished. Parents who already received them keep them until you withdraw them in Send to Parents.': 'ex.msgUnpublished',
        'Please choose a .csv file.': 'ex.msgChooseCsv',
        'The file is empty.': 'ex.msgFileEmpty',
        'Could not find a \'marks\' column in the header row.': 'ex.msgNoMarksCol',
        'Could not find a \'roll_no\' or \'reg_no\' column.': 'ex.msgNoRollCol',
        'Draft saved.': 'ex.msgDraftSaved',
        'Enter at least one mark before publishing.': 'ex.msgEnterOneMark',
        'Results published. Parents see them only after you send them.': 'ex.msgResultsPublished',
        'Exam timetable for each class.': 'ex.msgTimetable',
        'No papers scheduled': 'ex.msgNoPapersScheduled',
        'Press Add Paper to build the date sheet.': 'ex.msgPressAddPaper',
        'Remove this paper?': 'ex.msgRemovePaper',
        'It will be removed from the date sheet.': 'ex.msgRemovedFromSheet',
        'Nothing to print — the date sheet is empty.': 'ex.msgNothingToPrint',
        'Choose a class.': 'ex.msgChooseClass',
        'Enter the subject.': 'ex.msgEnterSubject',
        'Pick a date.': 'ex.msgPickDate',
        'End time must be after the start time.': 'ex.msgEndAfterStart',
        'Date sheet updated.': 'ex.msgDateSheetUpdated',
        'Built automatically from published results.': 'ex.msgBuiltAuto',
        'No students in this class': 'ex.msgNoStudentsClass',
        'Add students in Student Management.': 'ex.msgAddInStudentMgmt',
        'No published results yet': 'ex.msgNoPublished',
        'Upload and publish marks in': 'ex.msgUploadPublishIn',
        'How the class performed, subject by subject.': 'ex.msgHowClassPerformed',
        'Nothing to analyse yet': 'ex.msgNothingToAnalyse',
        'Publish results for': 'ex.msgPublishResultsFor',
        'Add at least one grade.': 'ex.msgAddGrade',
        'Every row needs a grade name.': 'ex.msgEveryRowGrade',
        'One grade must start at 0% so every mark gets a grade (normally the fail grade).': 'ex.msgOneGradeZero',
        'Mark at least one grade as Pass.': 'ex.msgMarkOnePass',
        'Set the grades and whether each one is a Pass or a Fail.': 'ex.msgSetGrades',
        'Keep at least one grade.': 'ex.msgKeepOneGrade',
        'Grading scheme saved': 'ex.msgGradingSaved',
        'Reset grading scheme?': 'ex.msgResetGrading',
        'The grade scale goes back to the default (A+ to F, with only F as a Fail). Saved marks are not changed.': 'ex.msgResetGradingBody',
        'Grading scheme reset to default': 'ex.msgGradingReset',
        'The server does not have the parent-results service yet (HTTP 404).': 'ex.msgNoParentService',
        'Your session expired — log in again.': 'ex.msgSessionExpired',
        'Could not load the status.': 'ex.msgNoStatus',
        'Open a recently marked paper — its class, term and students fill in automatically.': 'ex.msgOpenMarked',
        'Nothing in this view': 'ex.msgNothingInView',
        'Try another filter above.': 'ex.msgTryFilter',
        'No marked papers': 'ex.msgNoMarkedPapers',
        'Publish the results first': 'ex.msgPublishFirst',
        'Checking parent status…': 'ex.msgCheckingParent',
        'Open to retry': 'ex.msgOpenToRetry',
        'Review &amp; send': 'ex.msgReviewSend',
        'That paper has no marks yet.': 'ex.msgNoMarksYet',
        'Check the details below, choose the students and send.': 'ex.msgCheckDetails',
        'Release hold (back to Not sent)': 'ex.msgReleaseHold',
        'Hold back': 'ex.msgHoldBack',
        'Something went wrong.': 'ex.msgSomethingWrong',
        'Choose at least one student.': 'ex.msgChooseOneStudent',
        'Send result to parents?': 'ex.msgSendToParentsQ',
        'These results were already sent.': 'ex.msgAlreadySent',
        'Hold back these students?': 'ex.msgHoldBackQ',
        'Release the hold?': 'ex.msgReleaseHoldQ',
        'Release': 'ex.msgRelease',
        'Hold released.': 'ex.msgHoldReleased',
        'Withdraw from parents?': 'ex.msgWithdrawQ',
        'Withdraw': 'ex.msgWithdraw',
        'Loading classes and students…': 'ex.msgLoadingClasses',
        'Fetching live data from your school account.': 'ex.msgFetchingLive',
        'Offline - showing the saved copy.': 'ex.msgOfflineCopy',
        'Offline - showing the saved copy.': 'ex.msgReadCarefully',
        'Attempt all': 'ex.msgAttemptAll',
        'Papers, results & report cards': 'ex.heroTitle',
        'Charts & insights': 'ex.chartsInsights',
        'Review & send': 'ex.msgReviewSend'
,
        'saved': 'ex.saved',
        'awaiting': 'ex.awaiting',
        'upcoming': 'ex.upcoming',
        'published': 'ex.publishedCount',
        'ready to send': 'ex.readyToSend',
        'grades': 'ex.grades',
        'fail': 'ex.failCount',
        'Working with {n} active students across {c} classes.': 'ex.workingWith',
        'Retry': 'ex.retry',
        'Showing whatever is available. Classes and students come straight from Student Management &amp; Settings.': 'ex.showingAvailable',
        'Showing what is available.': 'ex.showingAvailable'
,
        'No papers for this class': 'ex.noPapersClass',
        'No papers generated yet': 'ex.noPapersGenerated',
        'Results are uploaded against a paper. Create one in': 'ex.resultsAgainstPaper',
        'and save it.': 'ex.andSaveIt',
        'No classes found': 'ex.noClassesFound',
        'Add classes in Settings and students in Student Management — they appear here automatically.': 'ex.addClassesHint',
        'No classes': 'ex.noClasses'
    };

    function T(en) {
        const key = EX_KEYS[String(en == null ? '' : en)];
        const I = window.AdminI18n;
        return (key && I && I.has && I.has(key)) ? I.ti(key) : en;
    }

    /** Same as T(), for a sentence with {placeholders} filled in. The English
     *  fallback carries the same placeholders, so it reads correctly too. */
    function TV(en, vars) {
        const key = EX_KEYS[String(en == null ? '' : en)];
        const I = window.AdminI18n;
        if (key && I && I.has && I.has(key)) return I.ti(key, vars);
        return String(en).replace(/\{(\w+)\}/g, function (m, k) {
            return Object.prototype.hasOwnProperty.call(vars || {}, k) ? vars[k] : m;
        });
    }
    "use strict";

    /* ───────── tiny helpers ───────── */
    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const uid = () => "x" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const fmt = d => d ? new Date(d + "T00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
    const dow = d => d ? new Date(d + "T00:00").toLocaleDateString("en-US", { weekday: "long" }) : "";
    const t12 = t => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return ((h % 12) || 12) + ":" + String(m).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM"); };
    /* Every dropdown on this page is built here, so this is where option text
       gets translated - one change covers terms, classes, sections and the rest.
       The option now carries an explicit value="" holding the ENGLISH string: the
       value is what gets saved to a paper or a date sheet row and compared against
       later, so only the visible text may change. Without the explicit value an
       option's value is its text, and translating it would write Urdu into the
       records. */
    const opts = (list, val, blank) => (blank != null ? '<option value="">' + esc(T(blank)) + "</option>" : "") + list.map(x => '<option value="' + esc(x) + '"' + (x === val ? " selected" : "") + ">" + esc(T(x)) + "</option>").join("");
    const field = (label, ctl, cls) => '<div class="ex-f' + (cls ? " " + cls : "") + '"><label>' + label + "</label>" + ctl + "</div>";
    const isAbs = m => /^a(b|bs|bsent)?$/i.test(String(m).trim());
    const isNum = m => m != null && /^\d+(\.\d+)?$/.test(String(m).trim());          // plain decimal only (no hex / 1e3 / negatives)
    const okMark = (m, total) => isNum(m) && +m >= 0 && +m <= total + 1e-9 && /^\d+(\.\d{1,2})?$/.test(String(m).trim());   // same rule as the server
    const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });
    const empty = (icon, t, s) => '<div class="ex-empty"><i class="fas fa-' + icon + '"></i><b>' + t + "</b>" + (s || "") + "</div>";
    const link = (href, text) => '<a class="ex-link" href="' + SSX.url(href) + '">' + text + "</a>";

    /* ───────── constants ───────── */
    const KEY = "ex_data_v2";
    const TERMS = ["Monthly Test", "First Term", "Mid Term", "Final Term"];
    const QTYPES = ["MCQs", "True / False", "Fill in the Blanks", "Short Questions", "Long Questions", "Picture / Activity"];
    const DEF_MARKS = { "MCQs": 1, "True / False": 1, "Fill in the Blanks": 1, "Short Questions": 2, "Long Questions": 5, "Picture / Activity": 5 };
    const SUBJECT_HINTS = ["English", "Urdu", "Mathematics", "Science", "Islamiyat", "Social Studies", "Computer", "Pak Studies", "General Knowledge"];
    const DEF_SCALE = [
        { min: 90, grade: "A+", remark: "Outstanding", pass: true }, { min: 80, grade: "A", remark: "Excellent", pass: true },
        { min: 70, grade: "B", remark: "Very Good", pass: true }, { min: 60, grade: "C", remark: "Good", pass: true },
        { min: 50, grade: "D", remark: "Satisfactory", pass: true }, { min: 40, grade: "E", remark: "Needs Improvement", pass: true },
        { min: 0, grade: "F", remark: T("Fail"), pass: false }
    ];
    let SCALE = DEF_SCALE.map(g => Object.assign({}, g));   // editable in "Grading Scheme" (each grade is Pass or Fail)
    const gradeOf = pct => { for (const s of SCALE) if (pct >= s.min) return s; return SCALE[SCALE.length - 1]; };
    const isPass = pct => gradeOf(pct).pass !== false;      // pass / fail comes from the grade the mark falls in
    const passFrom = () => { const p = SCALE.filter(s => s.pass !== false).map(s => s.min); return p.length ? Math.min.apply(null, p) : null; };

    /* ───────── session / school ───────── */
    function getSchool() {
        try { if (window.SoftSchoolAdmin) { const s = window.SoftSchoolAdmin.getCurrentSchool(); if (s) return s; } } catch (e) { /* ignore */ }
        try { const s = JSON.parse(localStorage.getItem("softschool_session") || "null"); if (s && s.school) return s.school; } catch (e) { /* ignore */ }
        return { name: "SOFTSCHOOL" };
    }
    const school = getSchool();
    const API_ORIGIN = (typeof window.SOFTSCHOOL_API_ORIGIN === "string" && window.SOFTSCHOOL_API_ORIGIN.trim())
        ? window.SOFTSCHOOL_API_ORIGIN.trim().replace(/\/+$/, "")
        : (window.location.port === "8080" ? "" : "https://thesoftschool.com");

    /* ───────── live data (real classes / students / subjects) ───────── */
    const LIVE = { students: [], classes: [], subjects: [], loading: true, error: "" };
    let VIEW = 0;   // bumped on every navigation so late server replies never draw into the wrong screen

    async function getJSON(url) {
        const r = await fetch(url, { headers: { Accept: "application/json" } });
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
    }
    async function loadLive() {
        LIVE.loading = true; LIVE.error = "";
        const sid = school.schoolId;
        let stuRaw = null, cls = null, staff = null, res_settings = null;
        if (sid) {
            const q = encodeURIComponent(sid);
            const res = await Promise.allSettled([
                getJSON(API_ORIGIN + "/api/students/list?schoolId=" + q),
                getJSON(API_ORIGIN + "/api/settings/" + q),
                getJSON(API_ORIGIN + "/api/staff?schoolId=" + q)
            ]);
            if (res[1].status === "fulfilled") res_settings = res[1];
            if (res[0].status === "fulfilled" && Array.isArray(res[0].value)) stuRaw = res[0].value;
            if (res[1].status === "fulfilled" && res[1].value && Array.isArray(res[1].value.classes)) cls = res[1].value.classes;
            if (res[2].status === "fulfilled") { const v = res[2].value; staff = Array.isArray(v) ? v : (v && Array.isArray(v.staff) ? v.staff : null); }
        }
        if (!stuRaw) {   // offline / not reachable: use the copy Student Management may have cached
            try { const c = JSON.parse(localStorage.getItem("edu_students") || "null"); if (Array.isArray(c) && c.length) stuRaw = c; } catch (e) { /* ignore */ }
        }
        if (!stuRaw) LIVE.error = sid ? T("Could not load students from the server.") : T("No school session found — please log in again.");
        if (!cls && sid && !LIVE.error) LIVE.error = T("Could not load the class list from Settings.");

        LIVE.students = (stuRaw || []).filter(s => s && (!s.status || s.status === "active")).map(s => ({
            reg: String(s.regNo || s.id || ""), roll: String(s.rollNo || ""), name: String(s.fullName || ""),
            father: String(s.guardianName || s.fatherName || ""), cls: String(s.studentClass || ""), section: String(s.section || "")
        })).filter(s => s.name && s.cls);

        const list = (cls || []).map(c => ({ name: String(c.className || c.name || ""), sections: String(c.sections || "").split(",").map(x => x.trim()).filter(Boolean) })).filter(c => c.name);
        LIVE.students.forEach(s => {                      // classes that have students but are missing from Settings
            let c = list.find(x => x.name === s.cls);
            if (!c) { c = { name: s.cls, sections: [] }; list.push(c); }
            if (s.section && c.sections.indexOf(s.section) < 0) c.sections.push(s.section);
        });
        LIVE.classes = list;

        const subj = new Set();
        (staff || []).forEach(t => String((t && (t.subjects || t.subject)) || "").split(/[,/|]/).map(x => x.trim()).filter(x => x && x.length < 30).forEach(x => subj.add(x)));
        LIVE.subjects = Array.from(subj);
        const set = (res_settings && res_settings.value) || {};
        LIVE.contact = [set.schoolAddress || set.address, set.schoolPhone || set.phone].map(x => String(x || "").trim()).filter(Boolean).join("  •  ");
        LIVE.teachers = {};
        (staff || []).forEach(t => {
            if (!t) return;
            let a = []; try { a = JSON.parse(t.inchargeAssignments || "[]"); } catch (e) { /* older record */ }
            if ((!Array.isArray(a) || !a.length) && t.isClassIncharge && t.assignedClass) a = [{ cls: t.assignedClass }];
            const who = t.fullName || t.name || t.staffName;
            if (who && Array.isArray(a)) a.forEach(x => { if (x && x.cls && !LIVE.teachers[x.cls]) LIVE.teachers[x.cls] = who; });
        });
        LIVE.loading = false;
    }
    const classNames = () => LIVE.classes.map(c => c.name);
    const sectionsOf = cls => { const c = LIVE.classes.find(x => x.name === cls); return c ? c.sections : []; };
    const studentsOf = (cls, section) => LIVE.students.filter(s => s.cls === cls && (!section || s.section === section))
        .sort((a, b) => (parseInt(a.roll, 10) || 1e9) - (parseInt(b.roll, 10) || 1e9) || natural(a.roll, b.roll) || a.name.localeCompare(b.name));
    const clsLabel = (cls, section) => cls + (section ? " (" + section + ")" : "");
    const allSubjects = () => {
        const s = new Set(LIVE.subjects);
        db.papers.forEach(p => p.subj && s.add(p.subj));
        db.datesheet.forEach(d => d.subject && s.add(d.subject));
        if (!s.size) SUBJECT_HINTS.forEach(x => s.add(x));
        return Array.from(s).sort();
    };

    /* ───────── storage (papers / marks / date sheet) ───────── */
    function load() {
        try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.papers)) return d; } catch (e) { /* ignore */ }
        return { papers: [], results: {}, datesheet: [], draft: null, prefs: { term: "Mid Term", cls: "" } };
    }
    let db = load();
    function applyGrading() {   // use the school's saved grading scheme, else the defaults
        const g = db.grading;
        if (g && Array.isArray(g.scale) && g.scale.length) {
            const old = isFinite(g.pass) ? +g.pass : 40;   // schemes saved before per-grade Pass/Fail had one pass mark
            const sc = g.scale.filter(x => x && x.grade && isFinite(x.min)).map(x => ({ min: +x.min, grade: String(x.grade), remark: String(x.remark || ""), pass: typeof x.pass === "boolean" ? x.pass : +x.min >= old })).sort((a, b) => b.min - a.min);
            if (sc.length && sc[sc.length - 1].min <= 0) { SCALE = sc; return; }
        }
        SCALE = DEF_SCALE.map(x => Object.assign({}, x));
    }
    applyGrading();
    function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { if (!save.warned) { save.warned = true; try { toast(T("This device's storage is full — large pictures may not be kept offline."), true); } catch (x) { /* ignore */ } } } }
    let saveT; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 400); };

    /* ───────── server sync (/api/exams) ───────── */
    const QKEY = "ex_pending_v1";
    const SYNC = { queue: [], busy: false, warned: false };
    try { const q = JSON.parse(localStorage.getItem(QKEY) || "[]"); if (Array.isArray(q)) SYNC.queue = q.filter(o => o && o.sid === school.schoolId && o.method && o.path); } catch (e) { /* ignore */ }
    const saveQ = () => { try { localStorage.setItem(QKEY, JSON.stringify(SYNC.queue)); } catch (e) { /* ignore */ } };
    const warnOnce = msg => { if (!SYNC.warned) { SYNC.warned = true; toast(msg, true); } };
    async function rawCall(method, path, body, ms) {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 15000);
        try {
            return await fetch(API_ORIGIN + "/api/exams" + path + "?schoolId=" + encodeURIComponent(school.schoolId), {
                method, signal: ctl.signal,
                headers: Object.assign({ Accept: "application/json" }, body !== undefined ? { "Content-Type": "application/json" } : {}),
                body: body !== undefined ? JSON.stringify(body) : undefined
            });
        } finally { clearTimeout(t); }
    }
    /* Queue a change (the newest write to a resource replaces an older queued one) and try to send it now. */
    function pend(method, path, body) {
        if (!school.schoolId) return;
        const at = SYNC.queue.findIndex(o => o.path === path), op = { sid: school.schoolId, method, path, body };
        if (at >= 0 && SYNC.queue[at].method === method) SYNC.queue[at] = op;     // replace in place: order is kept
        else { SYNC.queue = SYNC.queue.filter(o => o.path !== path); SYNC.queue.push(op); }
        saveQ(); flush();
    }
    function dropQ(path) { SYNC.queue = SYNC.queue.filter(o => o.path !== path); saveQ(); }
    async function flush() {
        if (SYNC.busy) return;
        SYNC.busy = true;
        try {
            while (SYNC.queue.length) {
                const op = SYNC.queue[0];
                let r;
                try { r = await rawCall(op.method, op.path, op.body); }
                catch (e) { warnOnce(T("Offline - your changes are kept on this device and will sync automatically.")); break; }
                if (r.ok || (r.status === 404 && op.method === "DELETE")) { SYNC.queue = SYNC.queue.filter(o => o !== op); saveQ(); continue; }
                if (r.status === 404 && op.method === "PUT" && /^\/results\//.test(op.path) && !op.retried) {
                    const pid = op.path.slice(9), pp = db.papers.find(x => x.id === pid);
                    if (pp) {
                        op.retried = true;
                        if (!SYNC.queue.some(o => o.path === "/papers/" + pid)) SYNC.queue.unshift({ sid: school.schoolId, method: "PUT", path: "/papers/" + pid, body: pp });
                        else { SYNC.queue = SYNC.queue.filter(o => o !== op); SYNC.queue.push(op); }
                        saveQ(); continue;
                    }
                }
                if (r.status === 401 || r.status === 429 || r.status >= 500) { warnOnce(r.status === 401 ? T("Your session expired - log in again to sync your changes.") : T("The server is busy - will retry shortly.")); break; }
                let m = "The server rejected a change (HTTP " + r.status + ").";
                try { const j = await r.json(); m = j.message || j.error || m; } catch (e) { /* keep default */ }
                SYNC.queue = SYNC.queue.filter(o => o !== op); saveQ();
                toast(m, true);
            }
        } finally { SYNC.busy = false; }
    }
    const blankDb = () => ({ papers: [], results: {}, datesheet: [], draft: null, prefs: { term: "Mid Term", cls: "" } });
    /* Replace the local copy with the server's, after uploading anything still waiting to be sent. */
    async function loadServer() {
        const sid = school.schoolId;
        if (!sid) return;
        await flush();
        if (SYNC.queue.length) return;                       // unsent edits on this device win until they upload
        const get = async path => { const r = await rawCall("GET", path, undefined, 20000); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
        if (db.srvSchool && db.srvSchool !== sid) db = blankDb();   // cache belongs to another school
        let boot = await get("/bootstrap");
        const hasLocal = db.papers.length || db.datesheet.length || Object.keys(db.results).length || db.grading;
        if (!db.srvSchool && hasLocal) {                      // one-time move of data an older version kept only in this browser
            const r = await rawCall("POST", "/import", { papers: db.papers, results: db.results, datesheet: db.datesheet, grading: db.grading }, 30000);
            if (r.ok) boot = await get("/bootstrap");
        }
        db.papers = boot.papers || []; db.results = boot.results || {}; db.datesheet = boot.datesheet || [];
        if (boot.grading && Array.isArray(boot.grading.scale)) db.grading = { scale: boot.grading.scale }; else delete db.grading;
        db.srvSchool = sid;
        if (RS && !RS.dirty) RS = null;                       // rebuild the open sheet from the fresh server copy
        applyGrading(); save();
    }
    window.addEventListener("online", flush);
    setInterval(flush, 30000);

    /* ───────── UI plumbing ───────── */
    function toast(msg, err) {
        const t = $("#ex-toast"); t.textContent = msg; t.className = "ex-toast" + (err ? " err" : ""); t.hidden = false;
        clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 3000);
    }
    function openModal(html, bind) {
        $("#ex-sheet").classList.remove("ex-wide");
        $("#ex-sheet").innerHTML = html; $("#ex-modal").hidden = false;
        $$("[data-close]", $("#ex-sheet")).forEach(b => b.addEventListener("click", closeModal));
        if (bind) bind($("#ex-sheet"));
    }
    function closeModal() { $("#ex-modal").hidden = true; $("#ex-sheet").classList.remove("ex-wide"); }
    function confirmBox(title, msg, okText, onOk) {
        openModal("<h3>" + title + "</h3><p class='ex-modal-p'>" + msg + "</p><div class='row'><button class='ex-btn ghost' data-close>Cancel</button><button class='ex-btn danger' id='cf-ok'>" + okText + "</button></div>",
            s => $("#cf-ok", s).addEventListener("click", () => { closeModal(); onOk(); }));
    }
    function download(name, text) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" })); a.download = name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    const csvCell = v => { v = String(v == null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const ROOT = () => $("#ex-root");
    function freshRoot() { const old = ROOT(), n = old.cloneNode(false); old.parentNode.replaceChild(n, old); return n; }
    function head(icon, title, sub, actions, back) {
        /* `title` arrives with a <span> around part of the phrase, which gives
           the heading its two-tone look ("Paper" bold, "Generation" lighter).
           Urdu word order is different, so that split cannot survive a
           translation: look the whole phrase up with the markup stripped, and
           when there is Urdu for it show it as one piece in a single weight. */
        const plain = String(title).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        const translated = T(plain);
        const shown = (translated === plain) ? title : translated;
        return '<div class="ex-title"><div class="ex-title-main"><a class="ex-back" href="' + (back || "#hub") + '" title="' + T("Back") + '"><i class="fas fa-arrow-left"></i></a><div><h2><i class="fas fa-' + icon + '"></i> ' + shown + "</h2><p>" + sub + '</p></div></div><div class="ex-actions">' + (actions || "") + "</div></div>";
    }
    function stat(ic, fa, val, label) {
        return '<div class="stat-pill"><div class="stat-pill-icon ' + ic + '"><i class="fas fa-' + fa + '"></i></div><div class="stat-pill-info"><span class="stat-pill-value">' + val + '</span><span class="stat-pill-label">' + label + "</span></div></div>";
    }
    function dataBanner() {
        if (LIVE.error) return '<div class="ex-alert warn"><i class="fas fa-triangle-exclamation"></i><div><b>' + esc(LIVE.error) + '</b><span>' + T("Showing whatever is available. Classes and students come straight from Student Management &amp; Settings.") + '</span></div><button class="ex-btn sm" data-reload>' + T("Retry") + '</button></div>';
        if (!LIVE.classes.length) return '<div class="ex-alert"><i class="fas fa-circle-info"></i><div><b>' + T("No classes found") + '</b><span>' + T("Add classes in Settings and students in Student Management — they appear here automatically.") + '</span></div></div>';
        return "";
    }
    function bindReload() { $$("[data-reload]").forEach(b => b.addEventListener("click", () => { b.disabled = true; b.textContent = T("Loading…"); loadLive().then(route); })); }
    function ensurePrefs() {
        const names = classNames();
        if (!db.prefs.term) db.prefs.term = TERMS[2];
        if (names.length && names.indexOf(db.prefs.cls) < 0) db.prefs.cls = names[0];
    }
    function termClassBar(extra) {
        ensurePrefs();
        return '<div class="ex-grid">' + field(T("Exam / Term"), '<select data-pref="term">' + opts(TERMS, db.prefs.term) + "</select>") +
            field(T("Class"), '<select data-pref="cls">' + (classNames().length ? opts(classNames(), db.prefs.cls) : "<option value=''>" + T("No classes") + "</option>") + "</select>") + (extra || "") + "</div>";
    }
    function bindPrefs(root, cb) { $$("[data-pref]", root).forEach(s => s.addEventListener("change", () => { db.prefs[s.dataset.pref] = s.value; save(); cb(); })); }
    function subjectList() { return '<datalist id="ex-subjects">' + allSubjects().map(s => "<option value=\"" + esc(s) + "\">").join("") + "</datalist>"; }

    /* ============================================================
       PRINTING — standalone A4 documents through a hidden iframe
       ============================================================ */
    const DOC_CSS = `
.doc{font-family:'Times New Roman',Georgia,serif;color:#111;background:#fff;line-height:1.45;font-size:14px}
.doc *{box-sizing:border-box}
.doc-head{display:flex;align-items:center;justify-content:center;gap:14px;text-align:center}
.doc-head img{width:64px;height:64px;object-fit:contain}
.doc h1{margin:0;font-size:22px;text-transform:uppercase;letter-spacing:.6px}
.doc .sub{font-size:15px;font-weight:700;margin:2px 0 10px;text-align:center}
.doc .meta{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px 18px;border-top:2px solid #111;border-bottom:2px solid #111;padding:6px 0;font-weight:700;font-size:13px}
.doc .stu{display:flex;gap:16px;margin:14px 0 8px;font-size:13px}
.doc .stu span{flex:1;border-bottom:1px solid #111;height:20px;white-space:nowrap}
.doc .note{font-size:12.5px;font-style:italic;margin:6px 0 12px}
.doc .secthead{display:flex;justify-content:space-between;gap:10px;font-weight:700;background:#ececec;padding:4px 9px;margin:16px 0 9px;font-size:13.5px;break-after:avoid;page-break-after:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.doc ol.qs{margin:0;padding-left:24px}
.doc ol.qs li{margin-bottom:10px;break-inside:avoid;page-break-inside:avoid}
.doc li .qt{white-space:pre-wrap}
.doc li .mk{float:right;font-weight:700;margin-left:12px}
.doc .opts{display:flex;flex-wrap:wrap;gap:3px 26px;margin-top:4px;font-size:13px;clear:both}
.doc .opts span{min-width:120px}
.doc .foot{text-align:center;font-weight:700;margin-top:20px;font-size:13px}
.doc table{width:100%;border-collapse:collapse;font-size:13px}
.doc th,.doc td{border:1px solid #333;padding:5px 8px;text-align:left}
.doc th{background:#e9eeee;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.doc td.c,.doc th.c{text-align:center}
.doc h2.cls{font-size:15px;margin:18px 0 6px}
.doc-rc{padding:22px 26px;border:3px double #17716A;margin:0 auto;max-width:760px}
.doc-rc dl{display:grid;grid-template-columns:100px 1fr 100px 1fr;gap:4px 10px;margin:12px 0 14px;font-size:13.5px}
.doc-rc dt{font-weight:700}.doc-rc dd{margin:0}
.doc-rc table td,.doc-rc table th{text-align:center}
.doc-rc table td:first-child,.doc-rc table th:first-child{text-align:left}
.doc-rc .sum{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;margin:14px 0;font-weight:700}
.doc-rc .sig{display:flex;justify-content:space-between;margin-top:46px;font-size:12.5px;font-weight:700}
.doc-rc .sig span{border-top:1px solid #111;padding-top:3px;min-width:130px;text-align:center}
.doc .pg-break{break-after:page;page-break-after:always}
.doc .pg-break:last-child{break-after:auto;page-break-after:auto}
.doc .ph{color:#888}
.doc .qimgs{clear:both;display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px;margin-top:6px}
.doc .qpic{flex:0 0 100%;min-width:0;text-align:center;break-inside:avoid;page-break-inside:avoid}
.doc .qimgs.two .qpic{flex-basis:calc(50% - 4px)}
.doc .qbox{display:inline-block;position:relative;max-width:100%;vertical-align:top;line-height:0}
.doc .qbox img{display:block;max-width:100%;height:auto}
.doc .qimgs.two .qbox{width:100%}
.doc .qbox[style] img{width:100%}
.doc .qimgs.two .qbox img{width:100%}
.doc .pgx{position:relative;z-index:0;--u:.184mm}
.doc .dsa-lbl{font:700 17px Arial,Helvetica,sans-serif;text-decoration:underline;margin-bottom:2px}
.doc .dsa-title{text-align:center;font:700 16px Arial,Helvetica,sans-serif;margin:8px 0 3px;text-transform:uppercase}
.doc .dsa-sub{text-align:center;font:12.5px Arial,Helvetica,sans-serif;margin:2px 0}
.doc .dsa-sub b{text-decoration:underline}
.doc table.dsa{table-layout:fixed;margin-top:12px;font-family:Arial,Helvetica,sans-serif;font-size:11px}
.doc table.dsa th,.doc table.dsa td{border:1px solid #333;text-align:center;vertical-align:middle;padding:10px 2px;overflow-wrap:break-word;line-height:1.25}
.doc table.dsa th{background:#fff;font-size:10.5px;text-transform:uppercase}
.doc table.dsa td.d{font-weight:700}
.doc table.dsa tr{break-inside:avoid;page-break-inside:avoid}
.doc table.dsa.sm{font-size:10px}.doc table.dsa.sm th{font-size:9.5px}
.doc .pdfpg{break-after:page;page-break-after:always;margin:0 0 10px;text-align:center}
.doc .pdfpg:last-child{break-after:auto;page-break-after:auto;margin-bottom:0}
.doc .pdfpg img{display:block;width:100%;max-height:268mm;object-fit:contain;margin:0 auto}
.doc .pgi{position:absolute;box-sizing:border-box}
.doc .pgi svg{display:block;width:100%;height:100%;overflow:visible}
.doc .pgi img{display:block;width:100%;height:100%;object-fit:fill}

.doc{position:relative}
.doc .wm{position:absolute;left:0;right:0;top:230px;text-align:center;opacity:.07;pointer-events:none}
.doc .wm img{width:300px;max-width:60%}.doc .wm b{display:block;font-size:34px;text-transform:uppercase}
.doc .tpl{--c:#17477e;--a:#1b9ad6;--s:#eef4fb;position:relative;overflow:hidden;padding:28px 32px 34px;font-family:Arial,Helvetica,sans-serif}
.doc .tpl,.doc .tpl *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.doc .tpl>*:not(.wm):not(.dx){position:relative;z-index:1}
.doc .tpl .dx{position:absolute;display:none;z-index:0}
.doc .tpl .doc-head{gap:16px;min-height:92px}
.doc .tpl .doc-head img{width:84px;height:84px;border-radius:50%;background:#fff;border:4px solid var(--a);padding:4px}
.doc .tpl h1{color:var(--c);font:700 25px Georgia,'Times New Roman',serif}
.doc .tpl .sub{display:table;margin:8px auto 14px;background:var(--c);color:#fff;padding:5px 26px;border-radius:20px;font-size:13px;letter-spacing:.5px}
.doc .tpl .st,.doc .tpl .rs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.doc .tpl .st>div{flex:1 1 28%;background:var(--s);border-left:4px solid var(--a);padding:6px 10px;border-radius:4px}
.doc .tpl small{display:block;font-size:10px;color:#5b6475}
.doc .tpl .st b{font-size:13.5px}
.doc .tpl table{font-size:13px}
.doc .tpl th{background:var(--c);color:#fff;border-color:var(--c);padding:9px 8px}
.doc .tpl td{border-color:#cfd6e2;padding:8px}
.doc .tpl tbody tr:nth-child(even) td{background:var(--s)}
.doc .tpl td.ok{font-weight:700;color:#14733b}.doc .tpl td.no{font-weight:700;color:#b42318}
.doc .tpl .rs{margin-top:14px}
.doc .tpl .rs>div{flex:1;text-align:center;border:2px solid var(--c);border-radius:10px;padding:8px 4px}
.doc .tpl .rs b{font-size:19px;color:var(--c)}
.doc .tpl .rs .ok,.doc .tpl .rs .no{background:#14733b;border-color:#14733b}
.doc .tpl .rs .no{background:#b42318;border-color:#b42318}
.doc .tpl .rs .ok *,.doc .tpl .rs .no *{color:#fff}
.doc .tpl .rm{border:1px dashed var(--a);border-radius:8px;padding:10px 12px;font-size:13px}

.doc .t1 .dx{display:block;border-radius:50%}
.doc .t1 .d1{width:300px;height:300px;left:-175px;top:-165px;background:var(--c)}
.doc .t1 .d2{width:340px;height:340px;left:-195px;top:-185px;border:10px solid var(--a)}
.doc .t1 .d3{width:240px;height:90px;right:-90px;bottom:-60px;background:var(--c);border-top:8px solid var(--a)}
.doc .t1 .doc-head{justify-content:flex-start;text-align:left}
.doc .t1 .doc-head>div:last-child{flex:1;text-align:center}
.doc .t2{--c:#1f5c33;--a:#7ab530;--s:#f2f8e9}
.doc .t2 .dx{display:block;border-radius:50%}
.doc .t2 .d1{width:120px;height:460px;right:-96px;top:-120px;background:var(--c);border-left:16px solid var(--a)}
.doc .t2 .d2{width:120px;height:460px;left:-96px;bottom:-150px;background:var(--c);border-right:16px solid var(--a)}
.doc .t2{padding-left:46px;padding-right:46px}
.doc .t3{--c:#6d1830;--a:#c59a2e;--s:#fbf6e9;border:10px solid var(--c);font-family:Georgia,'Times New Roman',serif}
.doc .t3 .d1{display:block;left:6px;right:6px;top:6px;bottom:6px;border:2px solid var(--a)}
.doc .t3 .doc-head{flex-direction:column;gap:6px}
.doc .t3 .sub{border-radius:0;border-left:8px solid var(--a);border-right:8px solid var(--a)}
.doc .t4{--c:#0b5e59;--a:#e0a526;--s:#ecf7f6;border:2px solid var(--c)}
.doc .t4 .d1{display:block;left:0;right:0;top:0;height:128px;background:var(--c);border-bottom:8px solid var(--a)}
.doc .t4 .d3{display:block;left:0;right:0;bottom:0;height:14px;background:var(--c);border-top:5px solid var(--a)}
.doc .t4 h1{color:#fff}
.doc .t4 .sub{background:var(--a);color:#1c1c1c;margin-top:12px}
.doc .t5{--c:#4b3f91;--a:#f0647e;--s:#f3f1fc;border-left:16px solid var(--c)}
.doc .t5 .dx{display:block;border-radius:50%}
.doc .t5 .d1{width:220px;height:220px;right:-100px;top:-110px;background:var(--s)}
.doc .t5 .d2{width:110px;height:110px;right:-35px;top:-45px;background:var(--a)}
.doc .t5 .doc-head{justify-content:flex-start;text-align:left}
.doc .t5 .sub{margin-left:0;border-radius:6px}
.doc .t5 .st>div{border-left:0;border-radius:12px}

.a4-fit{box-sizing:border-box;display:flex;flex-direction:column;overflow:hidden;max-width:none!important;margin:0!important}
.a4-fit>*{flex-shrink:0}
.doc.a4-fit{padding:11mm}
.doc.a4-fit tbody td{padding-top:4px;padding-bottom:4px}
.doc.a4-fit .wm{top:36%}
.doc.a4-fit table.dsa td.d{white-space:nowrap;font-size:.92em}
.doc .rs-page.a4-few td.l{white-space:normal;line-height:1.2;padding:0 6px}
.doc .rs-page.a4-few td.l span{font-size:1em!important}
.rc-page.a4-fit{padding:7mm}
.rc-page.a4-fit>.doc-rc{flex:1 0 auto;display:flex;flex-direction:column;width:100%;max-width:none;margin:0}
.rc-page.a4-fit .sig{margin-top:auto;padding-top:46px}
.rc-page.a4-fit .wm{top:36%}
.doc.a4-fit>.tpl{flex:1 0 auto;display:flex;flex-direction:column}
.a4-fit .a4-sig{margin-top:auto!important;padding-top:46px}
/* ── report cards: six designs, each with its own layout and colours (scoped to .doc-rc, so the marks sheet is untouched) ── */
.doc .doc-rc.tpl{direction:ltr;border-color:var(--c)}
.doc .doc-rc .wm img~b{display:none}
.doc .doc-rc .st>div,.doc .doc-rc .rs>div{min-width:0;overflow-wrap:break-word}
.ex-cards{overflow-x:auto}.ex-cards .rc-page:not(.a4-fit){min-width:640px}

/* 1 Blue curve: soft cards, pill table head */
.doc .doc-rc.t1{border:2px solid var(--c)}
.doc .doc-rc.t1 .st>div{border-left:0;border-bottom:3px solid var(--a);border-radius:8px 8px 0 0}
.doc .doc-rc.t1 td{border-left:0;border-right:0}
.doc .doc-rc.t1 .rs>div{background:var(--s);border:0;border-bottom:4px solid var(--c)}
.doc .doc-rc.t1 .rs .ok{background:#14733b;border-color:#0c4f28}.doc .doc-rc.t1 .rs .no{background:#b42318;border-color:#7d150d}

/* 2 Green wave: arcs top and bottom, ruled details, round result seals */
.doc .doc-rc.t2{border:0;padding:64px 44px 74px}
.doc .doc-rc.t2 .d1,.doc .doc-rc.t2 .d2{width:auto;left:-6%;right:-6%;height:110px;border:0;background:var(--c)}
.doc .doc-rc.t2 .d1{top:-66px;bottom:auto;border-bottom:12px solid var(--a);border-radius:0 0 50% 50%}
.doc .doc-rc.t2 .d2{bottom:-66px;top:auto;border-top:12px solid var(--a);border-radius:50% 50% 0 0}
.doc .doc-rc.t2 .doc-head{flex-direction:row-reverse;justify-content:space-between;text-align:left}
.doc .doc-rc.t2 .sub{margin:4px 0 16px;background:none;color:var(--c);border-radius:0;padding:0 0 5px;border-bottom:3px solid var(--a);font-size:16px}
.doc .doc-rc.t2 .st{gap:0 28px}
.doc .doc-rc.t2 .st>div{flex:1 1 42%;display:flex;align-items:baseline;gap:10px;background:none;border-left:0;border-bottom:1px solid #b9cfa0;border-radius:0;padding:8px 2px}
.doc .doc-rc.t2 .st small{width:64px;flex:none;font-size:11.5px}
.doc .doc-rc.t2 th{border:0}.doc .doc-rc.t2 th:first-child{border-radius:12px 0 0 0}.doc .doc-rc.t2 th:last-child{border-radius:0 12px 0 0}
.doc .doc-rc.t2 td{border:0;border-bottom:1px solid #cfdfbd}
.doc .doc-rc.t2 .rs{justify-content:space-around}
.doc .doc-rc.t2 .rs>div{flex:none;width:118px;height:118px;border-radius:50%;border:5px solid var(--a);background:#fff;padding:36px 4px 0}
.doc .doc-rc.t2 .rs b{font-size:17px}
.doc .doc-rc.t2 .rs .ok{background:var(--c);border-color:var(--a)}.doc .doc-rc.t2 .rs .no{background:#b42318;border-color:#e6a59f}
.doc .doc-rc.t2 .rm{border:0;text-align:center;padding:4px;font-size:14px}

/* 3 Classic border: certificate, serif, ruled lines, gold strip */
.doc .doc-rc.t3{border:10px solid var(--c);padding:30px 38px 34px}
.doc .doc-rc.t3 h1{letter-spacing:1.5px}
.doc .doc-rc.t3 .sub{background:none;color:var(--c);border:0;border-top:2px solid var(--a);border-bottom:2px solid var(--a);font-size:16px;font-style:italic;padding:6px 34px}
.doc .doc-rc.t3 .st{gap:4px 30px}
.doc .doc-rc.t3 .st>div{flex:1 1 42%;display:flex;align-items:baseline;gap:8px;background:none;border-left:0;padding:7px 0;border-radius:0}
.doc .doc-rc.t3 .st small{flex:none;font-size:13px;font-style:italic;color:#333}.doc .doc-rc.t3 .st small:after{content:":"}
.doc .doc-rc.t3 .st b{flex:1;border-bottom:1px dotted #555;padding:0 4px;font-size:14.5px}
.doc .doc-rc.t3 table{border:2px solid var(--c)}
.doc .doc-rc.t3 th{background:var(--s);color:var(--c);border:1px solid var(--a);border-bottom:2px solid var(--c)}
.doc .doc-rc.t3 td{border:1px solid #d9c48d}.doc .doc-rc.t3 tbody tr:nth-child(even) td{background:none}
.doc .doc-rc.t3 .rs{gap:0;border:2px solid var(--a)}
.doc .doc-rc.t3 .rs>div{border:0;border-radius:0}.doc .doc-rc.t3 .rs>div+div{border-left:1px solid var(--a)}
.doc .doc-rc.t3 .rs .ok{background:var(--c)}.doc .doc-rc.t3 .rs .no{background:#b42318}
.doc .doc-rc.t3 .rm{border:0;border-bottom:1px dotted #555;border-radius:0;font-style:italic;font-size:14px}

/* 4 Teal ribbon: full header band, boxed details, solid tiles */
.doc .doc-rc.t4 .st{gap:0;border:2px solid var(--c);border-radius:8px;overflow:hidden}
.doc .doc-rc.t4 .st>div{flex:1 1 33.33%;border-left:0;border-radius:0;border-right:1px solid #b5d9d6;border-bottom:1px solid #b5d9d6;background:#fff;padding:0 0 7px}
.doc .doc-rc.t4 .st small{background:var(--s);color:var(--c);font-weight:700;padding:4px 10px;margin-bottom:5px}.doc .doc-rc.t4 .st b{display:block;padding:0 10px}
.doc .doc-rc.t4 th{border-bottom:4px solid var(--a)}
.doc .doc-rc.t4 td{border-color:#b5d9d6}.doc .doc-rc.t4 td:first-child{font-weight:700;color:var(--c)}
.doc .doc-rc.t4 .rs>div{background:var(--c);border:0;border-radius:4px;border-top:5px solid var(--a)}
.doc .doc-rc.t4 .rs>div *{color:#fff}
.doc .doc-rc.t4 .rs .ok{background:var(--a);border-color:var(--c)}.doc .doc-rc.t4 .rs .ok *{color:#1c1c1c}
.doc .doc-rc.t4 .rs .no{background:#b42318;border-color:#7d150d}
.doc .doc-rc.t4 .rm{border:0;border-left:5px solid var(--a);background:var(--s);border-radius:0}

/* 5 Violet edge: coloured side panel with the student and the result */
.doc .doc-rc.t5{display:grid;grid-template-columns:172px minmax(0,1fr);grid-template-rows:auto auto auto auto 1fr auto;column-gap:46px;border:2px solid var(--c);padding:26px 28px 34px 20px}
.doc .doc-rc.t5 .d3{display:block;left:0;top:0;bottom:0;right:auto;width:214px;height:auto;border:0;border-radius:0;background:var(--c);border-right:7px solid var(--a)}
.doc .doc-rc.t5 .d1{background:var(--s)}
.doc .doc-rc.t5 .doc-head{grid-column:1/3;grid-row:1;gap:76px}
.doc .doc-rc.t5 .doc-head img{width:112px;height:112px;margin-left:30px;border-color:var(--a)}
.doc .doc-rc.t5 .doc-head>div{padding-right:58px}.doc .doc-rc.t5 h1{font-size:21px;line-height:1.25}
.doc .doc-rc.t5 .doc-head>div:first-child{margin-left:218px}
.doc .doc-rc.t5 .sub{grid-column:2;grid-row:2;justify-self:start;background:var(--a);margin:14px 0 18px}
.doc .doc-rc.t5 .st{grid-column:1;grid-row:2/6;flex-direction:column;flex-wrap:nowrap;gap:0;margin:14px 0 0}
.doc .doc-rc.t5 .st>div{flex:none;background:none;border-radius:0;border-bottom:1px solid #8479bd;padding:11px 2px}
.doc .doc-rc.t5 .st small{color:#d5cff2;font-size:11px}.doc .doc-rc.t5 .st b{color:#fff;font-size:15px}
.doc .doc-rc.t5 table{grid-column:2;grid-row:3;align-self:start}
.doc .doc-rc.t5 td{border:0;border-bottom:1px solid #d9d4f0}.doc .doc-rc.t5 th{border:0}
.doc .doc-rc.t5 .rs{grid-column:2;grid-row:4;align-self:start;margin:16px 0 0}
.doc .doc-rc.t5 .rs>div{flex:1 1 42%;border:0;background:var(--s);border-radius:14px}
.doc .doc-rc.t5 .rs .ok{background:var(--c)}.doc .doc-rc.t5 .rs .no{background:#b42318}
.doc .doc-rc.t5 .rm{grid-column:2;grid-row:5;align-self:start;border:0;border-bottom:2px solid var(--a);border-radius:0;padding:10px 2px}
.doc .doc-rc.t5 .sig{grid-column:2;grid-row:6;gap:12px}.doc .doc-rc.t5 .sig span{min-width:0;flex:1}
.doc .rc-page.a4-fit>.doc-rc.t5{display:grid}

/* 6 Navy wave: navy frame with slate waves on two corners */
.doc .t6{--c:#151c38;--a:#4a5c86;--s:#e9ebf3;padding-left:46px;padding-right:46px}
.doc .t6 .dx{display:block;border-radius:50%}
.doc .t6 .d1{width:120px;height:460px;right:-98px;top:-120px;background:var(--a);border-left:9px solid var(--c)}
.doc .t6 .d2{width:120px;height:460px;left:-98px;bottom:-150px;background:var(--a);border-right:9px solid var(--c)}
.doc .t6 .doc-head img{border-color:var(--c)}
.doc .doc-rc.t6{border:3px solid var(--c)}
.doc .doc-rc.t6 .st>div{border-left-color:var(--c);border-radius:0}
.doc .doc-rc.t6 td{border:0;border-bottom:1px solid #d5d8e4}.doc .doc-rc.t6 td.ok{color:#111}
.doc .doc-rc.t6 .rs .ok{background:var(--a);border-color:var(--c)}
.doc .doc-rc.t6 .rm{border:0;padding:8px 10px}
`;
    (function injectDocCss() { const st = document.createElement("style"); st.id = "ex-doc-css"; st.textContent = DOC_CSS; document.head.appendChild(st); })();

    /* ───────── full-page A4 fit ─────────
       Runs just before printing. Every result sheet / report card page, and every document marked data-a4
       (marks sheet, date sheets, analysis), is enlarged or reduced until it fits one A4 page; the space still
       free is then shared out between the table rows, so a short list covers the sheet too.
       Question papers are not marked: their pictures / shapes are placed by hand on a fixed width.
       Sizes are measured BEFORE zoom is applied, because browsers report sizes inside zoom differently.
       Returns 0 when a long data-a4 document needs several pages (it then prints with normal margins);
       flat = use one common scale and no zoom (for the picture maker), and return that scale. */
    const A4W = 210, A4H = 296, MM = 96 / 25.4;      // 296: 1 mm spare so rounding never adds a blank page
    const sheetRowCap = el => el.classList.contains("rc-page") ? 16 : 45;      // tallest row, in mm
    function fitA4(root, flat) {
        const pages = $$(".rs-page,.rc-page,[data-a4]", root);
        if (!pages.length) return 0;
        const spill = el => {      // text wider than its table cell / the page
            if (el.scrollWidth > el.clientWidth + 1) return true;
            const rg = el.ownerDocument.createRange();
            return $$("th,td", el).some(c => { if (!c.firstChild) return false; rg.selectNodeContents(c); return rg.getBoundingClientRect().width > c.clientWidth - 2; });
        };
        const size = (el, k) => { el.style.width = A4W / k + "mm"; };
        const fits = (el, k) => { size(el, k); return el.offsetHeight <= A4H * MM / k && (k <= 1 || !spill(el)); };
        const scales = pages.map(el => {
            const sheet = el.classList.contains("rs-page"), card = el.classList.contains("rc-page");
            el.classList.add("a4-fit"); el.style.zoom = "1"; el.style.height = "auto";
            if (sheet) {
                const rows = $$("tbody tr", el), t = $("table", el);
                if (t) t.style.fontSize = "12px";
                el.classList.toggle("a4-few", rows.length <= 15);      // room for two-line names, so they need not be shrunk
                rows.forEach(r => { r.style.height = (rows.length > 45 ? 16 : 20) + "px"; });
            }
            let lo = sheet || card ? .3 : .65, hi = sheet ? 1.6 : 1.25;
            if (!fits(el, lo)) return sheet || card ? lo : 0;
            for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (fits(el, mid)) lo = mid; else hi = mid; }
            return lo;
        });
        const common = Math.min.apply(null, scales);
        if (!common) {
            pages.forEach(el => { el.classList.remove("a4-fit"); el.style.zoom = el.style.height = el.style.width = ""; });
            return 0;
        }
        pages.forEach((el, i) => {
            const k = flat ? common : scales[i], H = A4H * MM / k, rows = $$("tbody tr", el);
            size(el, k);
            const t = el.classList.contains("rs-page") && $("table", el);
            if (t) for (let f = 18; f >= 12; f--) {      // few students = tall rows: use the biggest text that fits them
                t.style.fontSize = f + "px";
                if (f === 12 || (H - el.offsetHeight > rows.length * f && !spill(el))) break;
            }
            const free = H - el.offsetHeight;
            if (rows.length && free > 0) {
                // raise the short rows first, so all rows end up the same height
                const cap = sheetRowCap(el) * MM / k, h = rows.map(r => r.getBoundingClientRect().height), used = h.reduce((a, b) => a + b, 0);
                const sum = x => h.reduce((a, v) => a + Math.max(v, x), 0);
                let lo = 0, hi = cap;
                for (let n = 0; n < 24; n++) { const mid = (lo + hi) / 2; if (sum(mid) <= used + free) lo = mid; else hi = mid; }
                const set = x => rows.forEach((r, n) => { r.style.height = Math.max(h[n], x) + "px"; });
                set(lo);
                const over = el.offsetHeight - H;
                if (over > 0) set(lo - over / rows.length - .5);
            }
            el.style.height = H + "px";
            if (!flat) el.style.zoom = k;
        });
        return flat ? common : 1;
    }

    function printDoc(title, bodyHtml, fileBase, o) {   // fileBase / o are only used when the picture is shared instead
        if (inApp()) {   // the Android app's WebView has no print dialog: hand over the picture (print it from the share sheet / gallery)
            toast(T("Printing is not available inside the app — sharing it as a picture instead."));
            return shareDoc(title, bodyHtml, fileBase || title, Object.assign({}, o, { a4: true }));
        }
        if (mobileWeb()) return printInPage(title, bodyHtml);
        $$("iframe.ex-print-frame").forEach(f => f.remove());
        const f = document.createElement("iframe");
        f.className = "ex-print-frame"; f.setAttribute("aria-hidden", "true");
        document.body.appendChild(f);
        const d = f.contentWindow.document;
        d.open();
        d.write("<!doctype html><html><head><meta charset='utf-8'><title>" + esc(title) + "</title><style>@page{size:A4;margin:13mm}html,body{margin:0;padding:0;background:#fff}" + DOC_CSS + "</style></head><body>" + bodyHtml + "</body></html>");
        d.close();
        let fired = false;
        const go = () => {
            if (fired) return; fired = true;
            if (fitA4(d.body)) d.head.insertAdjacentHTML("beforeend", "<style>@page{size:A4 portrait;margin:0}</style>");
            try { f.contentWindow.focus(); f.contentWindow.print(); }
            catch (e) { toast(T("Printing is blocked by the browser."), 1); }
            setTimeout(() => f.remove(), 60000);
        };
        const imgs = Array.from(d.images).filter(i => !i.complete);
        if (!imgs.length) setTimeout(go, 150);
        else { let n = imgs.length; imgs.forEach(i => { const done = () => { if (--n <= 0) setTimeout(go, 50); }; i.onload = i.onerror = done; }); setTimeout(go, 2500); }
    }
    /* Phone browsers (Chrome on Android, Safari on iPhone) often print the whole page instead of a hidden
       iframe, so there the document is printed from the page itself with every other element hidden. */
    const mobileWeb = () => { try { return (navigator.maxTouchPoints || 0) > 0 && window.matchMedia("(max-width: 1024px)").matches; } catch (e) { return false; } };
    function printInPage(title, bodyHtml) {
        $$("#ex-print-host").forEach(x => x.remove());
        if (!$("#ex-print-css")) {
            const st = document.createElement("style"); st.id = "ex-print-css";
            st.textContent = "@media screen{#ex-print-host{position:fixed;left:-10000px;top:0;width:210mm;color:#111;direction:ltr;text-align:left}}@media print{@page{size:A4;margin:13mm}html,body{background:#fff!important;height:auto!important;min-height:0!important;overflow:visible!important;display:block!important;padding:0!important;margin:0!important}body.ex-printing>*:not(#ex-print-host){display:none!important}#ex-print-host{display:block!important;color:#111;background:#fff}#ex-print-host,#ex-print-host *{visibility:visible!important}}";
            document.head.appendChild(st);
        }
        const host = document.createElement("div"); host.id = "ex-print-host"; host.innerHTML = bodyHtml;
        document.body.appendChild(host); document.body.classList.add("ex-printing");
        const was = document.title; document.title = title;
        const done = () => { window.removeEventListener("afterprint", done); document.body.classList.remove("ex-printing"); document.title = was; host.remove(); };
        window.addEventListener("afterprint", done);
        waitImgs(host).then(() => setTimeout(() => {
            if (fitA4(host)) host.insertAdjacentHTML("beforeend", "<style>@page{size:A4 portrait;margin:0}</style>");
            try { window.print(); } catch (e) { toast(T("Printing is blocked by the browser."), 1); done(); } }, 120));
    }
    const docHead = (sub, plain) => (plain ? "" : '<div class="wm">' + (school.logo ? '<img src="' + esc(school.logo) + '" alt="">' : "") + '<b>' + esc(school.name || "School") + '</b></div>') + '<div class="doc-head">' + (school.logo ? '<img src="' + esc(school.logo) + '" alt="">' : "") + "<div><h1>" + esc(school.name || "School") + "</h1></div></div>" + (sub ? '<div class="sub">' + sub + "</div>" : "");

    /* ============================================================
       SHARE AS PICTURE — the same A4 document, drawn to a PNG and handed to the share sheet
       (Android app: native share / WhatsApp, phones: Web Share, desktop: download). See share-image.js.
       ============================================================ */
    const TPL = ["Blue curve", "Green wave", "Classic border", "Teal ribbon", "Violet edge", "Navy wave"];
    const tplC = () => "tpl t" + (+db.prefs.tpl || 1);
    const tplSel = () => '<select id="rc-tpl" class="ex-tpl" aria-label="Template">' + TPL.map((n, i) => '<option value="' + (i + 1) + '"' + ((+db.prefs.tpl || 1) === i + 1 ? " selected" : "") + ">" + n + "</option>").join("") + "</select>";
    const bindTpl = () => { const t = $("#rc-tpl"); if (t) t.addEventListener("change", () => { db.prefs.tpl = t.value; save(); vCards(); }); };
    const inApp = () => { try { return !!(window.SoftSchoolShare && window.SoftSchoolShare.isNative && window.SoftSchoolShare.isNative()); } catch (e) { return false; } };
    let H2C = null;
    function loadH2C() {
        if (window.html2canvas) return Promise.resolve(window.html2canvas);
        if (!H2C) H2C = new Promise((res, rej) => {
            const s = document.createElement("script");
            s.src = "https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js";
            s.onload = () => window.html2canvas ? res(window.html2canvas) : rej(new Error("html2canvas"));
            s.onerror = () => { H2C = null; s.remove(); rej(new Error(T("Could not load the picture maker — check the internet connection."))); };
            document.head.appendChild(s);
        });
        return H2C;
    }
    const waitImgs = root => Promise.race([
        Promise.all(Array.from(root.querySelectorAll("img")).filter(i => !i.complete).map(i => new Promise(r => { i.onload = i.onerror = r; }))),
        new Promise(r => setTimeout(r, 5000))
    ]);
    async function shareDoc(title, bodyHtml, fileBase, o) {
        if (shareDoc.busy) return;
        shareDoc.busy = true; o = o || {};
        toast(T("Preparing picture…"));
        const host = document.createElement("div");
        // 184 mm = the printable width of A4 with 13 mm margins, so pictures / shapes sit where they print
        host.style.cssText = "position:fixed;left:-10000px;top:0;width:184mm;padding:10mm;background:#fff;color:#111;direction:ltr;text-align:left;z-index:-1;box-sizing:content-box";
        host.innerHTML = bodyHtml;
        $$(".pg-break", host).forEach(x => { x.style.marginBottom = "18px"; });
        document.body.appendChild(host);
        try {
            const h2c = await loadH2C();
            await waitImgs(host);
            const k = o.a4 ? fitA4(host, true) : 0;      // printing from the app: the picture is a full A4 page too
            if (k) { host.style.width = 210 / k + "mm"; host.style.padding = "0"; }
            const h = Math.max(1, host.offsetHeight), scale = Math.max(.6, Math.min(2, 30000 / h, 12000000 / (h * host.offsetWidth)));
            const canvas = await h2c(host, { scale, backgroundColor: "#ffffff", useCORS: true, logging: false, windowWidth: Math.max(document.documentElement.clientWidth, host.offsetWidth + 40) });
            const blob = await new Promise(r => { try { canvas.toBlob(r, "image/png"); } catch (e) { r(null); } });
            if (!blob) throw new Error(T("Could not make the picture."));
            const name = String(fileBase || title || "document").replace(/[\\/:*?"<>|#&'\s]+/g, "-").replace(/-+/g, "-").slice(0, 90) + ".png";
            if (window.SoftSchoolShare) {
                const r = await window.SoftSchoolShare.shareBlob(blob, name, { title, text: o.text || title });
                if (r === "shared") toast(T("Picture shared."));
                else if (r === "saved") toast(T("Picture downloaded."));
            } else {
                const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
                document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
                toast(T("Picture downloaded."));
            }
        } catch (e) {
            toast((e && e.message) || T("Could not make the picture."), 1);
        } finally { host.remove(); shareDoc.busy = false; }
    }

    /* ============================================================
       HUB
       ============================================================ */
    function paperStatus(p) {
        const r = db.results[p.id], ro = studentsOf(p.cls, p.section);
        if (!r) return { key: "none", label: T("Not uploaded"), cls: "", done: 0, of: ro.length };
        const done = ro.filter(s => r.marks && r.marks[s.reg] != null && r.marks[s.reg] !== "").length;
        return { key: r.status, label: r.status === "published" ? T("Published") : T("Draft"), cls: r.status === "published" ? "ok" : "warn", done, of: ro.length };
    }
    const lastTouch = p => { const r = db.results[p.id]; return (r && r.at) || p.at || 0; };
    const markedFirst = list => list.slice().sort((a, b) => lastTouch(b) - lastTouch(a));
    function vHub() {
        ensurePrefs();
        const today = iso(new Date());
        const up = db.datesheet.filter(d => d.date >= today).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
        const pubd = db.papers.filter(p => paperStatus(p).key === "published").length;
        const waiting = db.papers.length - pubd;
        const tiles = [
            ["paper", "file-pen", "#3b82f6", T("Paper Generation"), T("Create and print exam papers."), db.papers.length + " " + T("saved"), ""],
            ["results", "file-arrow-up", "#10b981", T("Result Upload"), T("Enter or import marks."), waiting + " " + T("awaiting"), waiting ? "warn" : "ok"],
            ["datesheet", "calendar-days", "#8b5cf6", T("Date Sheet"), T("Plan and print exam timetables."), up.length + " " + T("upcoming"), "info"],
            ["cards", "award", "#17716A", T("Report Cards"), T("Print result cards."), pubd + " " + T("published"), ""],
            ["parents", "people-roof", "#0ea5e9", T("Send to Parents"), T("Send results to parents."), pubd + " " + T("ready to send"), pubd ? "ok" : ""],
            ["analysis", "chart-column", "#ec4899", T("Result Analysis"), T("Averages, grades and toppers."), T("Charts & insights"), ""],
            ["grading", "ranking-star", "#f59e0b", T("Grading Scheme"), T("Set grades and pass marks."), SCALE.length + " " + T("grades") + " · " + SCALE.filter(s => s.pass === false).length + " " + T("fail"), ""]
        ];
        const recent = markedFirst(db.papers).slice(0, 5);
        ROOT().innerHTML =
            '<section class="ex-hero"><div><span class="ex-eyebrow">' + T("Examination") + '</span><h2>' + T("Papers, results &amp; report cards") + '</h2><p>' + (LIVE.students.length ? TV("Working with {n} active students across {c} classes.", { n: "<b>" + LIVE.students.length + "</b>", c: "<b>" + LIVE.classes.length + "</b>" }) : T("Connect classes and students to get started.")) + '</p></div><div class="ex-hero-actions"><button class="ex-btn light" data-go="paper"><i class="fas fa-plus"></i> ' + T("New Paper") + '</button><button class="ex-btn glass" data-reload><i class="fas fa-rotate"></i> ' + T("Refresh data") + '</button></div></section>' +
            dataBanner() +
            '<section class="quick-stats-strip">' +
            stat("icon-staff", "file-pen", db.papers.length, T("Papers Generated")) +
            stat("icon-present-staff", "hourglass-half", waiting, T("Results Awaiting")) +
            stat("icon-present-students", "user-graduate", LIVE.students.length, T("Active Students")) + "</section>" +
            '<section class="ex-ccards">' + tiles.map(t =>
                '<button class="ex-ccard" type="button" data-go="' + t[0] + '" style="--cc:' + t[2] + '">' +
                '<div class="ex-cc-name">' + t[3] + '</div><div class="ex-cc-meta">' + t[4] + '</div>' +
                '<div class="ex-cc-count ' + t[6] + '"><i class="fas fa-' + t[1] + '"></i>' + t[5] + "</div></button>").join("") + "</section>" +
            "";
        $$("[data-go]").forEach(b => b.addEventListener("click", () => { location.hash = "#" + b.dataset.go; }));
        bindReload();
    }

    /* ============================================================
       PAPER GENERATION — questions are written inside the paper
       ============================================================ */
    let P = null;
    const blankQ = type => ({ text: "", opts: type === "MCQs" ? ["", "", "", ""] : [] });
    const mkSection = type => ({ type, attempt: 0, marks: DEF_MARKS[type] || 1, questions: [blankQ(type)] });
    function newPaper() {
        ensurePrefs();
        return {
            id: null, term: db.prefs.term, cls: db.prefs.cls || "", section: "", subj: "", date: iso(new Date()), mins: 90, title: "",
            instr: T("Read each question carefully. Write neatly. Attempt all sections as instructed."),
            sections: [mkSection("MCQs"), mkSection("Short Questions"), mkSection("Long Questions")], items: []
        };
    }
    /* A question holds a list of pictures: q.imgs = [{ src, w }]. w is the width in % of the picture's half
       (or of the whole line when it is the only one); 0 = automatic. Older papers stored one string, q.img. */
    const MAX_QPICS = 8, MAX_PAPER_QPICS = 200;
    const qPics = q => Array.isArray(q.imgs) ? q.imgs : (q.img ? [{ src: q.img, w: 0 }] : []);
    const editPics = q => { q.imgs = qPics(q); delete q.img; return q.imgs; };
    const picW = v => { v = +v; return v > 0 ? Math.round(Math.min(100, Math.max(20, v))) : 0; };
    const paperPicCount = p => p.sections.reduce((a, s) => a + s.questions.reduce((b, q) => b + qPics(q).length, 0), 0);
    function picsHtml(q, ref, edit) {
        const list = qPics(q);
        const cells = list.map((pic, k) => {
            const src = safeImg(pic.src); if (!src) return "";
            const w = picW(pic.w), id = ref + "." + k;
            return '<div class="qpic"><span class="qbox"' + (w ? ' style="width:' + w + '%"' : "") + '><img src="' + src + '" alt="" draggable="false">' +
                (edit ? '<span class="qtools"><button type="button" data-qrep="' + id + '" title="Replace this picture"><i class="fas fa-rotate"></i></button><button type="button" data-qdel="' + id + '" title="Remove this picture"><i class="fas fa-xmark"></i></button></span><i class="qrs" data-qsize="' + id + '" title="Drag to resize"></i>' : "") +
                "</span></div>";
        }).join("");
        return cells ? '<div class="qimgs ' + (list.length > 1 ? "two" : "one") + '">' + cells + "</div>" : "";
    }
    const filled = sec => sec.questions.filter(q => q.text.trim());
    const effAttempt = sec => { const n = filled(sec).length, a = +sec.attempt; return a > 0 && a < n ? a : n; };
    const paperTotal = p => p.sections.reduce((a, s) => a + effAttempt(s) * (+s.marks || 0), 0);
    const paperQs = p => p.sections.reduce((a, s) => a + filled(s).length, 0);
    const defTitle = p => (p.subj || T("Paper")) + " — " + p.term + " (" + clsLabel(p.cls, p.section) + ")";

    function paperHtml(p, edit) {
        if (isPdfPaper(p)) {   // imported PDF: just its pages, exactly as they were
            const pics = []; p.sections.forEach(s => s.questions.forEach(q => qPics(q).forEach(x => pics.push(x))));
            return '<div class="pgx"><div class="pdfpgs">' + pics.map(x => { const src = safeImg(x.src); return '<div class="pdfpg">' + (src ? '<img src="' + src + '" alt="" draggable="false">' : '<p class="ph" style="text-align:center;padding:40px 0">Loading page…</p>') + "</div>"; }).join("") + "</div>" + overlayHtml(p, edit) + "</div>";
        }
        const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        let h = docHead(T(p.term) + " " + T("Examination") + " " + (p.date ? p.date.slice(0, 4) : new Date().getFullYear())) +
            '<div class="meta"><span>' + T("Subject") + ": " + esc(p.subj || "—") + "</span><span>" + T("Class") + ": " + esc(clsLabel(p.cls, p.section) || "—") + "</span><span>" + T("Time") + ": " + (+p.mins || 0) + " " + T("mins") + "</span><span>" + T("Max Marks").replace(/\s*[:：]\s*$/, "") + ": " + paperTotal(p) + "</span></div>" +
            '<div class="stu"><span>' + T("Name") + ':</span><span style="flex:.55">' + T("Roll No") + ':</span><span style="flex:.55">' + T("Date") + ': ' + fmt(p.date) + "</span></div>" +
            (p.instr.trim() ? '<div class="note">' + esc(p.instr) + "</div>" : "");
        let any = false;
        let actNo = 0;   // picture/activity sections number straight on (1, 2, 3 …) instead of restarting
        p.sections.forEach((sec, i) => {
            const qs = filled(sec); if (!qs.length) return; any = true;
            const act = sec.type === "Picture / Activity", startNo = act ? ++actNo : 1; if (act) actNo += qs.length - 1;
            const att = effAttempt(sec), mk = +sec.marks || 0;
            h += '<div class="secthead"><span>Section ' + L[i] + " — " + esc(sec.type) + " (" + (att >= qs.length ? T("Attempt all") : "Attempt any " + att + " of " + qs.length) + ")</span><span>" + att + " × " + mk + " = " + att * mk + '</span></div><ol class="qs"' + (act ? ' start="' + startNo + '"' : "") + ">";
            qs.forEach(q => {
                h += '<li><span class="qt">' + esc(q.text.trim()) + "</span>" + (sec.type !== "MCQs" ? '<span class="mk">[' + mk + "]</span>" : "") + picsHtml(q, i + "." + sec.questions.indexOf(q), edit);
                if (sec.type === "MCQs") { const o = q.opts.map(x => x.trim()).filter(Boolean); if (o.length) h += '<div class="opts">' + o.map((x, k) => "<span>(" + "abcdefgh"[k] + ") " + esc(x) + "</span>").join("") + "</div>"; }
                if (sec.type === "True / False") h += '<div class="opts"><span>True / False</span></div>';
                h += "</li>";
            });
            h += "</ol>";
        });
        if (!any) h += '<p class="ph" style="text-align:center;margin:40px 0">' + T("Start typing questions on the left — they appear here.") + '</p>';
        const bot = itemsBottom(p);
        return '<div class="pgx"' + (bot ? ' style="min-height:calc(var(--u) * ' + Math.ceil(bot) + ')"' : "") + ">" + h + '<div class="foot">' + T("— End of Paper —") + '</div>' + overlayHtml(p, edit) + "</div>";
    }
    /* ============================================================
       PICTURES & SHAPES — objects placed freely on the paper
       Geometry is stored in "u" = 1/1000 of the paper's text width (184 mm on A4), so a
       position means the same thing in the preview and on the printout:
       x/w run 0..1000 across the page, y/h run down the paper (one A4 page = PAGE_H).
       ============================================================ */
    const U_MM = .184, PAGE_H = 1473, MIN_U = 12, MAX_ITEMS = 40;
    let SEL = [], POBJ = null, STAGE_BOUND = false;
    const ITEM_LABEL = { image: T("Picture"), rect: "Rectangle", ellipse: "Circle", triangle: "Triangle", hline: "Horizontal line", vline: "Vertical line" };
    const ITEM_ICON = { image: "image", rect: "square", ellipse: "circle", triangle: "caret-up", hline: "minus", vline: "grip-lines-vertical" };
    const itemOf = id => ((P && P.items) || []).find(i => i.id === id);
    const nz = (v, d) => isFinite(+v) && v !== "" && v != null ? +v : d;
    const r2 = v => Math.round(v * 100) / 100;
    const okColor = (c, d) => /^#[0-9a-fA-F]{3,8}$/.test(c || "") ? c : d;
    const toMm = u => Math.round(u * U_MM * 10) / 10;

    function shapeSvg(it) {
        const fill = it.fill ? okColor(it.fill, "none") : "none", sw = Math.max(0, nz(it.sw, 2)), stroke = sw ? okColor(it.stroke, "#111111") : "none";
        const a = 'fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '" stroke-linejoin="round" vector-effect="non-scaling-stroke"';
        const g = it.type === "ellipse" ? '<ellipse cx="50" cy="50" rx="50" ry="50" ' + a + "/>"
            : it.type === "triangle" ? '<polygon points="50,0 100,100 0,100" ' + a + "/>"
            : it.type === "hline" ? '<line x1="0" y1="50" x2="100" y2="50" ' + a + ' fill="none"/>'
            : it.type === "vline" ? '<line x1="50" y1="0" x2="50" y2="100" ' + a + ' fill="none"/>'
            : '<rect x="0" y="0" width="100" height="100" ' + a + "/>";
        return '<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="opacity:' + Math.min(1, Math.max(.05, nz(it.op, 1))) + '">' + g + "</svg>";
    }
    function itemHtml(it, z, edit, selected, single) {
        const st = "left:calc(var(--u) * " + r2(nz(it.x, 0)) + ");top:calc(var(--u) * " + r2(nz(it.y, 0)) + ");width:calc(var(--u) * " + r2(nz(it.w, 100)) + ");height:calc(var(--u) * " + r2(nz(it.h, 100)) + ");z-index:" + (it.behind ? -1 : z + 1);
        const body = it.type === "image"
            ? (safeImg(it.src) ? '<img src="' + safeImg(it.src) + '" alt="" draggable="false" style="opacity:' + Math.min(1, Math.max(.05, nz(it.op, 1))) + '">' : "")
            : shapeSvg(it);
        const hs = edit && single && selected ? (it.type === "image" ? ["nw", "ne", "sw", "se"] : ["nw", "n", "ne", "e", "se", "s", "sw", "w"]).map(d => '<i class="pgh" data-h="' + d + '"></i>').join("") : "";
        return '<div class="pgi' + (edit ? " pgi-edit" : "") + (selected ? " sel" : "") + '"' + (edit ? ' data-id="' + esc(it.id) + '"' : "") + ' style="' + st + '">' + body + hs + "</div>";
    }
    function overlayHtml(p, edit) { return (p.items || []).map((it, i) => itemHtml(it, i, edit, edit && SEL.indexOf(it.id) >= 0, SEL.length === 1)).join(""); }
    const itemsBottom = p => (p.items || []).reduce((a, it) => Math.max(a, nz(it.y, 0) + nz(it.h, 0)), 0);

    /* sizes the u unit to the preview width and marks the approximate page breaks */
    function decorate() {
        const w = $("#pg-paper"), g = w && $(".pgx", w); if (!g) return;
        const u = g.clientWidth / 1000; if (!(u > 0)) return;
        g.style.setProperty("--u", u + "px");
        const H = g.offsetHeight / u;
        for (let k = 1; k * PAGE_H < H; k++) { const d = document.createElement("div"); d.className = "pg-guide"; d.style.top = (k * PAGE_H * u) + "px"; d.innerHTML = "<span>Page " + (k + 1) + " ↓</span>"; g.appendChild(d); }
    }

    /* ───────── reading an image file ───────── */
    function readImage(file) {
        return new Promise((res, rej) => {
            if (!/^image\//.test(file.type)) return rej(new Error(T("Please choose an image file (JPG, PNG, WebP, GIF or SVG).")));
            if (file.size > 15 * 1024 * 1024) return rej(new Error(T("That image is larger than 15 MB.")));
            const url = URL.createObjectURL(file), im = new Image();
            im.onload = () => {
                try {
                    let w = im.naturalWidth || 600, h = im.naturalHeight || 400; const k = Math.min(1, 1000 / w); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k));
                    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(im, 0, 0, w, h);
                    let src = "";
                    if (/png|gif|webp|svg/.test(file.type)) { src = c.toDataURL("image/png"); }   // keeps transparent logos transparent
                    if (!src || src.length > 450000) { const f = impCanvas(w, h); f.getContext("2d").drawImage(im, 0, 0, w, h); src = f.toDataURL("image/jpeg", .82); }
                    res({ src, w, h });
                } catch (e) { rej(new Error(T("Could not process that image."))); }
                finally { URL.revokeObjectURL(url); }
            };
            im.onerror = () => { URL.revokeObjectURL(url); rej(new Error(T("That image could not be opened."))); };
            im.src = url;
        });
    }
    const pickImage = job => { POBJ = job; const f = $("#pg-imgfile"); if (f) { f.multiple = job.mode === "q"; f.click(); } };
    function applyImage(job, im) {
        if (job.mode === "q" || job.mode === "qrep") {  // pictures printed under a question
            const q = P.sections[job.s] && P.sections[job.s].questions[job.q]; if (!q) return;
            const list = editPics(q);
            if (job.mode === "qrep") {                  // same slot and same size, only the picture changes
                if (!list[job.k]) return;
                list[job.k].src = im.src; secs(); preview(); keep(); return toast(T("Picture replaced."));
            }
            if (list.length >= MAX_QPICS) return toast("A question can have at most " + MAX_QPICS + " pictures.", 1);
            if (paperPicCount(P) >= MAX_PAPER_QPICS) return toast("A paper can have at most " + MAX_PAPER_QPICS + " question pictures.", 1);
            list.push({ src: im.src, w: 0 });
            if (list.length === 2) list.forEach(x => { x.w = 0; });     // the second picture splits the line 50 / 50
            secs(); preview(); keep();
            return toast(q.text.trim() ? T("Picture added to the question.") : T("Picture added. Type the question to see it on the paper."));
        }
        if (job.mode === "replace") {                   // same place, same width — height follows the new picture so it is not stretched
            const it = itemOf(job.id); if (!it) return;
            it.src = im.src; it.ar = im.h / im.w; it.h = r2(it.w * it.ar); refreshAll(); keep(); return toast(T("Picture replaced."));
        }
        addItem("image", im);
    }

    /* ───────── adding / editing items ───────── */
    function addItem(type, im) {
        P.items = P.items || [];
        if (P.items.length >= MAX_ITEMS) return toast("Maximum " + MAX_ITEMS + " pictures and shapes per paper.", 1);
        const o = (P.items.length % 8) * 24;
        const it = { id: uid(), type, x: 0, y: 140 + o, w: 300, h: 180, fill: "", stroke: "#111111", sw: 2, op: 1, behind: false };
        if (type === "image") { it.src = im.src; it.ar = im.h / im.w; it.w = 360; it.h = it.w * it.ar; if (it.h > 600) { it.h = 600; it.w = it.h / it.ar; } it.sw = 0; }
        else if (type === "ellipse") { it.w = 260; it.h = 260; }
        else if (type === "triangle") { it.w = 300; it.h = 260; }
        else if (type === "hline") { it.w = 500; it.h = 20; }
        else if (type === "vline") { it.w = 20; it.h = 400; }
        else { it.w = 340; it.h = 200; }
        it.w = r2(it.w); it.h = r2(it.h); it.x = r2(Math.max(0, (1000 - it.w) / 2 + o));
        P.items.push(it); SEL = [it.id]; refreshAll(); keep();
    }
    function refreshAll() { preview(); objs(); props(); }
    const delSel = () => { if (!SEL.length) return; P.items = P.items.filter(i => SEL.indexOf(i.id) < 0); SEL = []; refreshAll(); keep(); };
    function moveSel(dx, dy) {
        SEL.map(itemOf).filter(Boolean).forEach(it => { it.x = r2(Math.min(1000 - it.w, Math.max(0, it.x + dx))); it.y = r2(Math.max(0, it.y + dy)); });
        refreshAll(); keep();
    }
    function alignSel(kind) {
        const its = SEL.map(itemOf).filter(Boolean); if (!its.length) return;
        if (kind === "dh" || kind === "dv") {            // spread evenly (needs three or more)
            if (its.length < 3) return toast(T("Select three or more objects to spread them evenly."), 1);
            const h = kind === "dh", k = h ? "x" : "y", s = h ? "w" : "h", a = its.slice().sort((p, q) => p[k] - q[k]);
            const first = a[0][k], last = a[a.length - 1][k] + a[a.length - 1][s], gap = (last - first - a.reduce((t, i) => t + i[s], 0)) / (a.length - 1);
            let pos = first; a.forEach(i => { i[k] = r2(pos); pos += i[s] + gap; });
        } else {
            let b;                                       // one object aligns to the page; several align to each other
            if (its.length > 1) { const x0 = Math.min.apply(null, its.map(i => i.x)), y0 = Math.min.apply(null, its.map(i => i.y)); b = { x: x0, y: y0, w: Math.max.apply(null, its.map(i => i.x + i.w)) - x0, h: Math.max.apply(null, its.map(i => i.y + i.h)) - y0 }; }
            else { const pg = Math.max(0, Math.floor((its[0].y + its[0].h / 2) / PAGE_H)); b = { x: 0, y: pg * PAGE_H, w: 1000, h: PAGE_H }; }
            its.forEach(i => {
                if (kind === "l") i.x = b.x; else if (kind === "c") i.x = b.x + (b.w - i.w) / 2; else if (kind === "r") i.x = b.x + b.w - i.w;
                else if (kind === "t") i.y = b.y; else if (kind === "m") i.y = b.y + (b.h - i.h) / 2; else if (kind === "b") i.y = b.y + b.h - i.h;
                i.x = r2(Math.max(0, i.x)); i.y = r2(Math.max(0, i.y));
            });
        }
        refreshAll(); keep();
    }
    function itemAct(act) {
        const its = SEL.map(itemOf).filter(Boolean); if (!its.length) return;
        if (act === "replace") { if (its.length === 1 && its[0].type === "image") pickImage({ mode: "replace", id: its[0].id }); return; }
        if (act === "del") return delSel();
        if (act === "front") { P.items = P.items.filter(i => SEL.indexOf(i.id) < 0).concat(its); }
        else if (act === "back") { P.items = its.concat(P.items.filter(i => SEL.indexOf(i.id) < 0)); }
        else if (act === "dup") {
            if (P.items.length + its.length > MAX_ITEMS) return toast("Maximum " + MAX_ITEMS + " pictures and shapes per paper.", 1);
            const cp = its.map(i => Object.assign({}, i, { id: uid(), x: r2(Math.min(1000 - i.w, i.x + 24)), y: r2(i.y + 24) }));
            P.items = P.items.concat(cp); SEL = cp.map(i => i.id);
        }
        refreshAll(); keep();
    }

    /* ───────── the Pictures & Shapes panel ───────── */
    function objs() {
        const b = $("#pg-objs"); if (!b) return;
        const its = P.items || [], cnt = {};
        b.innerHTML = its.length ? its.map(it => { cnt[it.type] = (cnt[it.type] || 0) + 1; return '<button type="button" class="pg-obj' + (SEL.indexOf(it.id) >= 0 ? " on" : "") + '" data-sel="' + esc(it.id) + '"><i class="fas fa-' + ITEM_ICON[it.type] + '"></i>' + ITEM_LABEL[it.type] + " " + cnt[it.type] + (it.behind ? " <small>behind text</small>" : "") + "</button>"; }).join("")
            : '<span class="pg-hint">' + T("No pictures or shapes on this paper yet.") + '</span>';
    }
    function props() {
        const box = $("#pg-props"); if (!box) return;
        const its = SEL.map(itemOf).filter(Boolean);
        if (!its.length) { box.innerHTML = '<p class="pg-hint"><i class="fas fa-hand-pointer"></i> Click a picture or shape on the paper (or in the list) to move, resize, replace or align it. Hold Shift to pick several. Arrow keys nudge, Delete removes. Dashed lines on the preview show roughly where pages break.</p>'; return; }
        const one = its.length === 1, it = its[0], al = (a, t, ic) => '<button type="button" class="ex-btn sm ghost" data-al="' + a + '"><i class="fas fa-' + ic + '"></i> ' + t + "</button>";
        let h = '<div class="pgp"><div class="pgp-t">Align ' + (one ? "to the page" : "to each other") + '</div>' +
            '<div class="pgp-row"><span class="pgp-l">Horizontally</span>' + al("l", "Left", "arrow-left") + al("c", "Centre", "arrows-left-right") + al("r", "Right", "arrow-right") + (its.length > 2 ? al("dh", "Spread", "left-right") : "") + "</div>" +
            '<div class="pgp-row"><span class="pgp-l">Vertically</span>' + al("t", "Top", "arrow-up") + al("m", "Middle", "arrows-up-down") + al("b", "Bottom", "arrow-down") + (its.length > 2 ? al("dv", "Spread", "up-down") : "") + "</div></div>";
        if (one) {
            const fl = (k, t) => field(t, '<input type="number" step="0.5" min="0" data-fld="' + k + '" value="' + toMm(it[k]) + '">');
            h += '<div class="pgp"><div class="pgp-t">Position &amp; size <small>mm</small></div><div class="pgp-grid">' + fl("x", "X") + fl("y", "Y") + fl("w", "Width") + fl("h", "Height") + "</div></div>";
            const op = '<label class="pgp-c">Opacity <input type="range" min="10" max="100" step="5" data-pf="op" value="' + Math.round(nz(it.op, 1) * 100) + '"></label>',
                bh = '<label class="pgp-c"><input type="checkbox" data-pf="behind"' + (it.behind ? " checked" : "") + '> Behind the text</label>';
            if (it.type === "image") h += '<div class="pgp"><div class="pgp-row"><button type="button" class="ex-btn sm" data-act="replace"><i class="fas fa-arrow-up-from-bracket"></i> Replace picture</button></div><div class="pgp-row">' + op + bh + "</div></div>";
            else {
                const line = it.type === "hline" || it.type === "vline";
                h += '<div class="pgp"><div class="pgp-t">Style</div><div class="pgp-row">' +
                    (line ? "" : '<label class="pgp-c">Fill <input type="color" data-pf="fill" value="' + okColor(it.fill, "#ffffff") + '"></label><label class="pgp-c"><input type="checkbox" data-pf="nofill"' + (it.fill ? "" : " checked") + '> No fill</label>') +
                    '<label class="pgp-c">' + (line ? T("Colour") : T("Border")) + ' <input type="color" data-pf="stroke" value="' + okColor(it.stroke, "#111111") + '"></label>' +
                    '<label class="pgp-c">Thickness <input type="number" min="0" max="12" step="0.5" data-pf="sw" value="' + nz(it.sw, 2) + '"></label></div><div class="pgp-row">' + op + bh + "</div></div>";
            }
        }
        const ac = (a, t, ic, cls) => '<button type="button" class="ex-btn sm ghost' + (cls ? " " + cls : "") + '" data-act="' + a + '"><i class="fas fa-' + ic + '"></i> ' + t + "</button>";
        return void (box.innerHTML = h + '<div class="pgp-row pgp-end">' + ac("front", T("Bring forward"), "layer-group") + ac("back", T("Send back"), "arrow-down-short-wide") + ac("dup", T("Duplicate"), "copy") + ac("del", T("Delete"), "trash", "pgp-del") + "</div>");
    }
    function syncFields() {
        const it = SEL.length === 1 && itemOf(SEL[0]); if (!it) return;
        $$("[data-fld]", $("#pg-itemsbox")).forEach(i => { if (i !== document.activeElement) i.value = toMm(it[i.dataset.fld]); });
    }
    function onBoxClick(e) {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.add) { if (b.dataset.add === "image") pickImage({ mode: "new" }); else addItem(b.dataset.add); }
        else if (b.dataset.sel) { const id = b.dataset.sel, m = e.shiftKey || e.ctrlKey || e.metaKey; SEL = m ? (SEL.indexOf(id) >= 0 ? SEL.filter(x => x !== id) : SEL.concat(id)) : [id]; refreshAll(); }
        else if (b.dataset.al) alignSel(b.dataset.al);
        else if (b.dataset.act) itemAct(b.dataset.act);
    }
    function onBoxInput(e) {
        const t = e.target, it = SEL.length === 1 && itemOf(SEL[0]); if (!it) return;
        if (t.dataset.fld) {
            const k = t.dataset.fld, v = Math.max(k === "w" || k === "h" ? MIN_U : 0, +t.value / U_MM);
            if (!isFinite(v) || t.value === "") return;
            it[k] = r2(v);
            if (it.type === "image" && it.ar && (k === "w" || k === "h")) { if (k === "w") it.h = r2(it.w * it.ar); else it.w = r2(it.h / it.ar); }
            it.x = r2(Math.min(Math.max(0, it.x), Math.max(0, 1000 - it.w)));
            preview(); syncFields(); keep();
        } else if (t.dataset.pf) {
            const k = t.dataset.pf;
            if (k === "op") it.op = Math.min(1, Math.max(.1, +t.value / 100));
            else if (k === "behind") { it.behind = t.checked; objs(); }
            else if (k === "nofill") it.fill = t.checked ? "" : (it.fill || "#ffffff");
            else if (k === "fill") { it.fill = okColor(t.value, "#ffffff"); const nf = $('[data-pf="nofill"]', $("#pg-itemsbox")); if (nf) nf.checked = false; }
            else if (k === "stroke") it.stroke = okColor(t.value, "#111111");
            else if (k === "sw") it.sw = Math.min(12, Math.max(0, nz(t.value, 2)));
            preview(); keep();
        }
    }

    /* ───────── dragging and resizing on the preview ───────── */
    function bindStage() {
        const stage = $("#pg-paper"); if (!stage) return;
        stage.addEventListener("pointerdown", e => {
            const grip = e.target.closest(".qrs");
            if (grip) return sizePic(e, grip);
            if (e.target.closest(".qbox") && !e.target.closest(".pgi-edit")) return;   // leave the preview alone so the replace / remove buttons get their click
            const el = e.target.closest(".pgi-edit"), hd = e.target.closest(".pgh");
            if (!el) { if (SEL.length) { SEL = []; refreshAll(); } return; }
            if (e.pointerType === "mouse" && e.button !== 0) return;
            const id = el.dataset.id, multi = e.shiftKey || e.ctrlKey || e.metaKey;
            if (multi) SEL = SEL.indexOf(id) >= 0 ? SEL.filter(x => x !== id) : SEL.concat(id);
            else if (SEL.indexOf(id) < 0) SEL = [id];
            refreshAll();
            if (SEL.indexOf(id) < 0) return;
            e.preventDefault();
            const g = $(".pgx", stage), u = g.clientWidth / 1000, sx = e.clientX, sy = e.clientY, dir = hd ? hd.dataset.h : "";
            const snap = SEL.map(i => { const it = itemOf(i); return it && { id: i, x: it.x, y: it.y, w: it.w, h: it.h }; }).filter(Boolean);
            let moved = false;
            const paint = it => {
                const n = $('.pgi[data-id="' + it.id + '"]', stage); if (!n) return;
                n.style.left = "calc(var(--u) * " + r2(it.x) + ")"; n.style.top = "calc(var(--u) * " + r2(it.y) + ")"; n.style.width = "calc(var(--u) * " + r2(it.w) + ")"; n.style.height = "calc(var(--u) * " + r2(it.h) + ")";
            };
            const mv = ev => {
                if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
                moved = true;
                const dx = (ev.clientX - sx) / u, dy = (ev.clientY - sy) / u;
                if (!dir) {
                    snap.forEach(s => { const it = itemOf(s.id); it.x = Math.min(1000 - it.w, Math.max(0, s.x + dx)); it.y = Math.max(0, s.y + dy); });
                    if (snap.length === 1) { const it = itemOf(snap[0].id); [0, (1000 - it.w) / 2, 1000 - it.w].forEach(c => { if (Math.abs(it.x - c) < 8) it.x = c; }); }   // gentle snap to the margins and the centre
                    snap.forEach(s => paint(itemOf(s.id)));
                } else {
                    const s = snap[0], it = itemOf(s.id); let x = s.x, y = s.y, w = s.w, h = s.h;
                    if (dir.indexOf("e") >= 0) w = s.w + dx; if (dir.indexOf("w") >= 0) w = s.w - dx;
                    if (dir.indexOf("s") >= 0) h = s.h + dy; if (dir.indexOf("n") >= 0) h = s.h - dy;
                    w = Math.max(MIN_U, w);
                    if (it.type === "image") h = w * (s.h / s.w); else h = Math.max(MIN_U, h);
                    if (dir.indexOf("w") >= 0) x = s.x + s.w - w; if (dir.indexOf("n") >= 0) y = s.y + s.h - h;
                    x = Math.max(0, x); y = Math.max(0, y);
                    if (x + w > 1000) { w = 1000 - x; if (it.type === "image") h = w * (s.h / s.w); }
                    it.x = x; it.y = y; it.w = w; it.h = h; paint(it);
                }
                syncFields();
            };
            const up = () => {
                window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
                if (moved) { snap.forEach(s => { const it = itemOf(s.id); if (it) { it.x = r2(it.x); it.y = r2(it.y); it.w = r2(it.w); it.h = r2(it.h); } }); refreshAll(); keep(); }
            };
            window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
        });
        if (STAGE_BOUND) return; STAGE_BOUND = true;     // these two listen on the whole page, so they are added once
        document.addEventListener("keydown", e => {
            if (!SEL.length || !P || !$("#pg-paper")) return;
            const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
            const st = e.shiftKey ? 25 : 5, d = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
            if (d) { e.preventDefault(); moveSel(d[0], d[1]); }
            else if (e.key === T("Delete") || e.key === "Backspace") { e.preventDefault(); delSel(); }
            else if (e.key === "Escape") { SEL = []; refreshAll(); }
        });
        window.addEventListener("resize", () => { if ($("#pg-paper")) decorate(); });
    }

    function sizePic(e, grip) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.preventDefault();
        const [s, q, k] = grip.dataset.qsize.split(".").map(Number);
        const box = grip.parentNode, cell = box.parentNode, full = cell.getBoundingClientRect().width, start = box.getBoundingClientRect().width, sx = e.clientX;
        if (!(full > 0)) return;
        let w = 0;
        const mv = ev => {
            w = picW((start + (ev.clientX - sx) * 2) / full * 100) || 20;     // x2 because the picture stays centred
            box.style.width = w + "%";
        };
        const up = () => {
            window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
            const q0 = P.sections[s] && P.sections[s].questions[q];
            if (!w || !q0) return;
            const pic = editPics(q0)[k]; if (!pic) return;
            pic.w = w; preview(); keep();
        };
        window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
    }

    function classCtl(attr, val) {
        const n = classNames();
        return n.length ? '<select ' + attr + ">" + (val && n.indexOf(val) < 0 ? "<option>" + esc(val) + "</option>" : "") + opts(n, val) + "</select>" : '<input ' + attr + ' value="' + esc(val) + '" placeholder="Class name">';
    }
    function vPaper() {
        if (!P) P = db.draft ? JSON.parse(JSON.stringify(db.draft)) : newPaper();
        if (!Array.isArray(P.items)) P.items = [];
        SEL = [];
        freshRoot();   // new node => no duplicate listeners when the view is re-rendered
        const root = ROOT();
        root.innerHTML = head("file-pen", "Paper <span>Generation</span>", T("Set up the paper, write your questions inside each section, then print."),
            '<button class="ex-btn ghost" id="pg-import" title="Import a PDF as a paper — enter its subject, class and marks"><i class="fas fa-file-import"></i> Import PDF</button><input type="file" id="pg-pdf" accept="application/pdf,.pdf" hidden><input type="file" id="pg-imgfile" accept="image/*" hidden><button class="ex-btn ghost" id="pg-reset"><i class="fas fa-file-circle-plus"></i> New</button><button class="ex-btn ghost" id="pg-save"><i class="fas fa-floppy-disk"></i> Save</button><button class="ex-btn ghost" id="pg-share"><i class="fas fa-share-nodes"></i> Share picture</button><button class="ex-btn" id="pg-print"><i class="fas fa-print"></i> Print</button>') +
            dataBanner() + subjectList() +
            '<div class="ex-split pg-split"><div class="ex-col-left">' +
            '<div class="ex-panel"><h3><span class="ex-step">1</span> Paper Setup</h3><div class="ex-grid">' +
            field(T("Exam / Term"), '<select data-p="term">' + opts(TERMS, P.term) + "</select>") +
            field(T("Class"), classCtl('data-p="cls"', P.cls)) +
            field(T("Section"), '<select data-p="section" id="pg-section"></select>') +
            field(T("Subject"), '<input data-p="subj" data-subject-from="[data-p=cls]" list="ex-subjects" placeholder="' + T("e.g. Mathematics") + '" value="' + esc(P.subj) + '">') +
            field(T("Date"), '<input type="date" data-p="date" value="' + esc(P.date) + '">') +
            field(T("Duration (mins)"), '<input type="number" min="5" data-p="mins" value="' + esc(P.mins) + '">') + "</div>" +
            '<div class="ex-grid one" style="margin-top:12px">' + field(T("Paper title") + ' <small>' + T("(optional)") + '</small>', '<input data-p="title" placeholder="' + T("Auto: Subject — Term (Class)") + '" value="' + esc(P.title) + '">') +
            field(T("Instructions"), '<textarea data-p="instr" rows="2">' + esc(P.instr) + "</textarea>") + "</div></div>" +
            '<div class="ex-panel"><h3><span class="ex-step">2</span> Sections &amp; Questions <span class="ex-spacer"><button class="ex-btn sm ghost" id="pg-addsec"><i class="fas fa-plus"></i> Section</button></span></h3><div id="pg-secs"></div>' +
            '<div class="ex-total"><span><i class="fas fa-calculator"></i> ' + T("Total marks") + '</span><b id="pg-total"></b></div></div>' +
            '<div class="ex-panel"><h3><span class="ex-step">3</span> Pictures &amp; Shapes</h3><div id="pg-itemsbox"><div class="pg-addrow"><button class="ex-btn sm" type="button" data-add="image"><i class="fas fa-image"></i> Add picture</button><button class="ex-btn sm ghost" type="button" data-add="rect"><i class="fas fa-square"></i> Rectangle</button><button class="ex-btn sm ghost" type="button" data-add="ellipse"><i class="fas fa-circle"></i> Circle</button><button class="ex-btn sm ghost" type="button" data-add="triangle"><i class="fas fa-caret-up"></i> Triangle</button><button class="ex-btn sm ghost" type="button" data-add="hline"><i class="fas fa-minus"></i> Line</button><button class="ex-btn sm ghost" type="button" data-add="vline"><i class="fas fa-grip-lines-vertical"></i> Line</button></div><div class="pg-objs" id="pg-objs"></div><div id="pg-props"></div></div></div></div>' +
            '<div class="ex-col-right"><div class="ex-panel ex-sticky"><h3><i class="fas fa-eye"></i> ' + T("Live Preview") + ' <small id="pg-count"></small></h3><div class="ex-paper-wrap"><div class="ex-sheetpage doc" id="pg-paper"></div></div></div></div></div>' +
            '<div class="ex-panel"><h3><i class="fas fa-folder-open"></i> Saved Papers</h3><div id="pg-saved"></div></div>';
        fillSections(); secs(); preview(); objs(); props(); savedList();

        root.addEventListener("input", onChange); root.addEventListener("change", onChange);
        function onChange(e) {
            const t = e.target;
            if (t.dataset.p) {
                P[t.dataset.p] = t.dataset.p === "mins" ? (+t.value || 0) : t.value;
                if (t.dataset.p === "cls") { P.section = ""; fillSections(); }
                preview(); keep();
            } else if (t.dataset.f) {
                const sec = P.sections[+t.dataset.s], f = t.dataset.f;
                if (f === "text") { sec.questions[+t.dataset.q].text = t.value; autoGrow(t); }
                else if (f.indexOf("opt") === 0) sec.questions[+t.dataset.q].opts[+f.slice(3)] = t.value;
                else if (f === "type") { sec.type = t.value; sec.questions.forEach(q => { q.opts = t.value === "MCQs" ? (q.opts.length ? q.opts : ["", "", "", ""]) : []; }); if (DEF_MARKS[t.value] && !sec.touched) sec.marks = DEF_MARKS[t.value]; secs(); }
                else if (f === "attempt") sec.attempt = Math.max(0, +t.value || 0);
                else if (f === "marks") { sec.marks = Math.max(0, +t.value || 0); sec.touched = true; }
                if (f !== "text" && f.indexOf("opt") !== 0) totals();
                preview(); keep();
            }
        }
        root.addEventListener("click", e => {
            const b = e.target.closest("button"); if (!b) return;
            if (b.dataset.rmsec != null) { if (P.sections.length <= 1) return toast("A paper needs at least one section.", 1); P.sections.splice(+b.dataset.rmsec, 1); secs(); preview(); keep(); }
            else if (b.dataset.addq != null) { const sec = P.sections[+b.dataset.addq]; sec.questions.push(blankQ(sec.type)); secs(); const ta = $$('[data-s="' + b.dataset.addq + '"][data-f="text"]').pop(); if (ta) ta.focus(); keep(); }
            else if (b.dataset.addimg != null) { const [s, q] = b.dataset.addimg.split("."); pickImage({ mode: "q", s: +s, q: +q }); }
            else if (b.dataset.qrep != null) { const [s, q, k] = b.dataset.qrep.split(".").map(Number); pickImage({ mode: "qrep", s, q, k }); }
            else if (b.dataset.qdel != null) { const [s, q, k] = b.dataset.qdel.split(".").map(Number); editPics(P.sections[s].questions[q]).splice(k, 1); secs(); preview(); keep(); }
            else if (b.dataset.rmq != null) { const [s, q] = b.dataset.rmq.split("."); const sec = P.sections[+s]; sec.questions.splice(+q, 1); if (!sec.questions.length) sec.questions.push(blankQ(sec.type)); secs(); preview(); keep(); }
        });
        bindStage();
        const ib = $("#pg-itemsbox"); ib.addEventListener("click", onBoxClick); ib.addEventListener("input", onBoxInput); ib.addEventListener("change", onBoxInput);
        $("#pg-imgfile").addEventListener("change", async e => {
            const files = Array.from(e.target.files || []), job = POBJ; e.target.value = ""; POBJ = null; if (!files.length || !job) return;
            for (const f of job.mode === "q" ? files.slice(0, MAX_QPICS) : files.slice(0, 1)) {
                try { applyImage(job, await readImage(f)); } catch (err) { toast(err && err.message ? err.message : "Could not read that image.", 1); }
            }
        });
        $("#pg-import").addEventListener("click", () => $("#pg-pdf").click());
        $("#pg-pdf").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) importPdf(f); });
        $("#pg-addsec").addEventListener("click", () => { if (P.sections.length >= 26) return toast("Maximum 26 sections.", 1); P.sections.push(mkSection("Short Questions")); secs(); preview(); keep(); });
        $("#pg-reset").addEventListener("click", () => {
            const go = () => { P = newPaper(); db.draft = null; save(); vPaper(); window.scrollTo(0, 0); };
            paperQs(P) ? confirmBox("Start a new paper?", "The questions you have typed in the current paper will be cleared. Saved papers are not affected.", "Clear &amp; start new", go) : go();
        });
        $("#pg-print").addEventListener("click", async () => {
            if (!paperQs(P)) return toast("Write at least one question before printing.", 1);
            await preloadImgs(P);
            printDoc(P.title || defTitle(P), '<div class="doc">' + paperHtml(P) + "</div>");
        });
        $("#pg-share").addEventListener("click", async () => {
            if (!paperQs(P)) return toast("Write at least one question before sharing.", 1);
            await preloadImgs(P);
            shareDoc(P.title || defTitle(P), '<div class="doc">' + paperHtml(P) + "</div>", "paper-" + (P.subj || "") + "-" + P.cls);
        });
        $("#pg-save").addEventListener("click", async ev => {
            if (!P.cls) return toast(T("Choose a class."), 1);
            if (!P.subj.trim()) return toast(T("Enter the subject."), 1);
            if (!paperQs(P)) return toast("Write at least one question.", 1);
            const btn = ev.currentTarget; let upErr = "";
            btn.disabled = true;
            try { await uploadPaperImages(P); } catch (err) { upErr = err && err.message ? err.message : "no connection"; } finally { btn.disabled = false; }
            const title = P.title.trim() || defTitle(P), data = JSON.parse(JSON.stringify(P));
            const rec = { id: P.id || uid(), title, term: P.term, cls: P.cls, section: P.section || "", subj: P.subj.trim(), date: P.date, total: paperTotal(P), at: Date.now(), sections: data.sections, mins: P.mins, instr: P.instr, items: JSON.parse(JSON.stringify(P.items || [])) };
            if (isPdfPaper(P)) rec.pdf = true;
            rec.sections.forEach(s => s.questions.forEach(q => { const l = qPics(q); if (l.length) { q.imgs = l; q.img = l[0].src; } else delete q.img; }));
            const i = db.papers.findIndex(x => x.id === rec.id);
            if (i >= 0) db.papers[i] = rec; else db.papers.unshift(rec);
            P.id = rec.id; (db.layouts = db.layouts || {})[rec.id] = rec.items; db.draft = JSON.parse(JSON.stringify(P)); save(); pend("PUT", "/papers/" + rec.id, rec); savedList(); toast("Paper saved — it is now available in Result Upload.");
            openModal('<h3>Paper saved</h3><p>' + esc(title) + '</p><div class="ex-acts"><button class="ex-btn ghost" data-close>Keep editing</button><button class="ex-btn ghost" id="sv-print"><i class="fas fa-print"></i> Print</button><button class="ex-btn" id="sv-marks">Upload marks</button></div>', () => {
                $("#sv-print").addEventListener("click", async () => { closeModal(); await preloadImgs(P); printDoc(title, '<div class="doc">' + paperHtml(P) + "</div>"); });
                $("#sv-marks").addEventListener("click", () => { closeModal(); location.hash = "#results/" + rec.id; });
            });
            if (upErr) toast("The paper is saved on this device, but its pictures could not be uploaded (" + upErr + "). Press Save again when you are online.", 1);
        });
    }
    function keep() { db.draft = JSON.parse(JSON.stringify(P)); saveSoon(); }
    function autoGrow(t) { t.style.height = "auto"; t.style.height = Math.min(t.scrollHeight, 260) + "px"; }
    function fillSections() {
        const sel = $("#pg-section"); if (!sel) return;
        const list = sectionsOf(P.cls);
        sel.innerHTML = '<option value="">' + T("All sections") + '</option>' + list.map(s => "<option" + (s === P.section ? " selected" : "") + ">" + esc(s) + "</option>").join("");
        sel.disabled = !list.length;
    }
    function totals() { const t = $("#pg-total"); if (t) t.textContent = paperTotal(P) + " " + T("marks"); }
    function footTxt(s) { const n = filled(s).length; // Urdu has no separate plural form for these, so one key covers both.
        return n + " " + T(n === 1 ? "question" : "questions") + " · " + effAttempt(s) * (+s.marks || 0) + " " + T("marks"); }
    function preview() {
        $$("[data-foot]").forEach(e => { e.textContent = footTxt(P.sections[+e.dataset.foot]); });
        const p = $("#pg-paper"); if (p) { p.innerHTML = paperHtml(P, true); decorate(); }
        totals(); const c = $("#pg-count"); if (c) c.textContent = paperQs(P) + " " + T("questions");
    }
    function secs() {
        const box = $("#pg-secs"); if (!box) return;
        const L = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
        box.innerHTML = P.sections.map((s, i) => {
            const n = filled(s).length;
            return '<div class="pg-sec"><div class="pg-sec-head"><span class="pg-badge">' + L[i] + "</span>" +
                '<div class="pg-sec-ctl">' + field(T("Type"), '<select data-s="' + i + '" data-f="type">' + opts(QTYPES, s.type) + "</select>", "grow") +
                field(T("Attempt") + ' <small>' + T("(0 = all)") + '</small>', '<input type="number" min="0" data-s="' + i + '" data-f="attempt" value="' + (+s.attempt || 0) + '">') +
                field(T("Marks each"), '<input type="number" min="0" data-s="' + i + '" data-f="marks" value="' + (+s.marks || 0) + '">') + "</div>" +
                '<button class="ex-icon-btn del" type="button" data-rmsec="' + i + '" title="Remove section"><i class="fas fa-trash"></i></button></div>' +
                '<div class="pg-qs">' + s.questions.map((q, k) =>
                    '<div class="pg-q"><span class="n">' + (k + 1) + '</span><div class="body"><textarea rows="2" data-s="' + i + '" data-q="' + k + '" data-f="text" placeholder="' + T(s.type === "Fill in the Blanks" ? "Type the sentence — use ______ for the blank" : s.type === "True / False" ? "Type the statement" : "Type the question…") + '">' + esc(q.text) + "</textarea>" +
                    thumbs(q, i + "." + k) +
                    (s.type === "MCQs" ? '<div class="pg-opts">' + [0, 1, 2, 3].map(o => '<label><i>' + "abcd"[o] + '</i><input data-s="' + i + '" data-q="' + k + '" data-f="opt' + o + '" value="' + esc(q.opts[o] || "") + '" placeholder="' + T("Option " + "ABCD"[o]) + '"></label>').join("") + "</div>" : "") +
                    '</div><button class="ex-icon-btn" type="button" data-addimg="' + i + "." + k + '" title="Add a picture to this question"><i class="fas fa-image"></i></button><button class="ex-icon-btn del" type="button" data-rmq="' + i + "." + k + '" title="Remove question"><i class="fas fa-xmark"></i></button></div>').join("") + "</div>" +
                '<div class="pg-sec-foot"><button class="ex-btn sm ghost" type="button" data-addq="' + i + '"><i class="fas fa-plus"></i> Add question</button><span class="pg-foot-n" data-foot="' + i + '">' + footTxt(s) + "</span></div></div>";
        }).join("");
        $$("textarea[data-f=text]", box).forEach(autoGrow);
        totals();
    }
    function thumbs(q, ref) {
        const cells = qPics(q).map((pic, n) => {
            const src = safeImg(pic.src), id = ref + "." + n;
            return '<div class="pg-thumb">' + (src ? '<img src="' + src + '" alt="Picture ' + (n + 1) + '">' : '<i class="fas fa-spinner fa-spin"></i>') +
                '<span class="qtools"><button type="button" data-qrep="' + id + '" title="Replace this picture"><i class="fas fa-rotate"></i></button><button type="button" data-qdel="' + id + '" title="Remove this picture"><i class="fas fa-xmark"></i></button></span></div>';
        }).join("");
        return cells ? '<div class="pg-thumbs">' + cells + "</div>" : "";
    }
    function savedList() {
        const b = $("#pg-saved"); if (!b) return;
        b.innerHTML = db.papers.length ? '<div class="ex-tablewrap"><table class="ex-table"><thead><tr><th>Title</th><th>Class</th><th>Subject</th><th>Marks</th><th>Saved</th><th></th></tr></thead><tbody>' +
            db.papers.map(p => "<tr><td><b>" + esc(p.title) + "</b>" + (isPdfPaper(p) ? ' <span class="ex-chip">PDF</span>' : "") + (P && P.id === p.id ? ' <span class="ex-chip info">editing</span>' : "") + "</td><td>" + esc(clsLabel(p.cls, p.section)) + "</td><td>" + esc(p.subj) + "</td><td>" + SSX.esc(p.total) + "</td><td>" + new Date(p.at).toLocaleDateString("en-GB") +
                '</td><td class="ex-rowact"><a class="ex-btn sm" href="#results/' + SSX.esc(p.id) + '">Upload marks</a><button class="ex-btn sm ghost" data-open="' + SSX.esc(p.id) + '"><i class="fas fa-pen"></i> Edit</button><button class="ex-icon-btn" data-dup="' + SSX.esc(p.id) + '" title="Duplicate"><i class="fas fa-copy"></i></button><button class="ex-icon-btn" data-prn="' + SSX.esc(p.id) + '" title="Print"><i class="fas fa-print"></i></button><button class="ex-icon-btn" data-shr="' + SSX.esc(p.id) + '" title="Share picture"><i class="fas fa-share-nodes"></i></button><button class="ex-icon-btn del" data-del="' + SSX.esc(p.id) + '" title="Delete"><i class="fas fa-trash"></i></button></td></tr>').join("") + "</tbody></table></div>"
            : empty("folder-open", T("No saved papers yet"), "Press Save to keep a paper here and use it in Result Upload.");
        const get = id => db.papers.find(q => q.id === id);
        const toP = (p, copy) => ({ id: copy ? null : p.id, term: p.term, cls: p.cls, section: p.section || "", subj: copy ? p.subj : p.subj, date: p.date, mins: p.mins, title: copy ? "" : (p.title === defTitle(p) ? "" : p.title), instr: p.instr, pdf: isPdfPaper(p), sections: JSON.parse(JSON.stringify(p.sections)), items: JSON.parse(JSON.stringify(p.items || (db.layouts && db.layouts[p.id]) || [])) });
        $$("[data-open]", b).forEach(x => x.addEventListener("click", () => { const p = get(x.dataset.open); if (p) { P = toP(p); keep(); history.replaceState(null, "", "#paper/new"); vPaper(); window.scrollTo(0, 0); } }));
        $$("[data-dup]", b).forEach(x => x.addEventListener("click", () => { const p = get(x.dataset.dup); if (p) { P = toP(p, true); keep(); history.replaceState(null, "", "#paper/new"); vPaper(); window.scrollTo(0, 0); toast("Copy opened — save it to keep it."); } }));
        $$("[data-prn]", b).forEach(x => x.addEventListener("click", async () => { const p = get(x.dataset.prn); if (!p) return; const tp = toP(p); await preloadImgs(tp); printDoc(p.title, '<div class="doc">' + paperHtml(tp) + "</div>"); }));
        $$("[data-shr]", b).forEach(x => x.addEventListener("click", async () => { const p = get(x.dataset.shr); if (!p) return; const tp = toP(p); await preloadImgs(tp); shareDoc(p.title, '<div class="doc">' + paperHtml(tp) + "</div>", "paper-" + p.subj + "-" + p.cls); }));
        $$("[data-del]", b).forEach(x => x.addEventListener("click", () => {
            const p = get(x.dataset.del); if (!p) return;
            confirmBox("Delete this paper?", "<b>" + esc(p.title) + "</b>" + (db.results[p.id] ? " and the marks uploaded for it" : "") + " will be removed permanently.", T("Delete"), () => {
                db.papers = db.papers.filter(q => q.id !== p.id); delete db.results[p.id]; if (db.layouts) delete db.layouts[p.id]; if (P && P.id === p.id) { P.id = null; keep(); } save(); dropQ("/results/" + p.id); pend("DELETE", "/papers/" + p.id); savedList();
            });
        }));
    }

    /* ============================================================
       PDF IMPORT — no scanning, no text recognition.
       The teacher picks a PDF and types the subject, class and total marks. Every page of the PDF is
       kept as a picture and the paper is saved straight into "Saved Papers", where it behaves like
       any other paper: Result Upload, print, share, duplicate, delete.
       ============================================================ */
    const IMP_LIBS = { pdf: ["https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js", "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js"] };
    const IMP_PAGE_W = 1240, IMP_MAX_PAGES = 30;
    const loadScript = url => new Promise((res, rej) => { const s = document.createElement("script"); s.src = url; s.async = true; s.onload = res; s.onerror = () => { s.remove(); rej(new Error("could not load " + url)); }; document.head.appendChild(s); });
    async function loadFirst(urls, ready) {
        if (ready()) return null;
        let err;
        for (const u of urls) { try { await loadScript(u); if (ready()) return u; } catch (e) { err = e; } }
        throw err || new Error("PDF reader could not be loaded");
    }
    async function impEnsureLibs() {
        const u = await loadFirst(IMP_LIBS.pdf, () => window.pdfjsLib);
        if (u || !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
            const wu = (u || IMP_LIBS.pdf[0]).replace("pdf.min.js", "pdf.worker.min.js");
            try { const code = await (await fetch(wu)).text(); window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([code], { type: "text/javascript" })); }
            catch (e) { window.pdfjsLib.GlobalWorkerOptions.workerSrc = wu; }
        }
    }
    const impCanvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); return c; };

    /* every page of the PDF as a JPEG data: URL */
    async function impPages(pdf, say, job) {
        const N = Math.min(pdf.numPages, IMP_MAX_PAGES), out = [];
        for (let n = 1; n <= N; n++) {
            if (job.cancelled) return out;
            say("Reading page " + n + " of " + N + "…", 10 + (n - 1) / N * 80);
            const pg = await pdf.getPage(n), v1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: IMP_PAGE_W / v1.width });
            const cv = impCanvas(vp.width, vp.height);
            await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
            out.push(cv.toDataURL("image/jpeg", .8));
            cv.width = cv.height = 1;   // free the big canvas
        }
        return out;
    }

    /* an imported paper is one section whose questions are "PDF page N", each holding that page's picture */
    const PDF_Q = /^PDF page \d+$/;
    const isPdfPaper = p => !!p && (p.pdf === true || (Array.isArray(p.sections) && p.sections.length === 1 && p.sections[0].questions.length > 0 && p.sections[0].questions.every(q => PDF_Q.test((q.text || "").trim()) && qPics(q).length)));

    /* stores the imported paper in Saved Papers (same record the Save button makes) */
    async function savePdfPaper(np) {
        let upErr = "";
        try { await uploadPaperImages(np); } catch (err) { upErr = err && err.message ? err.message : "no connection"; }
        const data = JSON.parse(JSON.stringify(np)), title = np.title.trim() || defTitle(np);
        const rec = { id: uid(), title, term: np.term, cls: np.cls, section: "", subj: np.subj, date: np.date, total: paperTotal(np), at: Date.now(), sections: data.sections, mins: np.mins, instr: "", items: [], pdf: true };
        rec.sections.forEach(s => s.questions.forEach(q => { const l = qPics(q); if (l.length) { q.imgs = l; q.img = l[0].src; } else delete q.img; }));
        db.papers.unshift(rec); (db.layouts = db.layouts || {})[rec.id] = rec.items;
        save(); pend("PUT", "/papers/" + rec.id, rec); savedList();
        const box = $("#pg-saved"); if (box && box.scrollIntoView) box.scrollIntoView({ behavior: "smooth", block: "center" });
        toast("PDF imported — it is in Saved Papers and ready for Result Upload.");
        if (upErr) toast("The paper is saved on this device, but its pages could not be uploaded (" + upErr + "). Open it and press Save again when you are online.", 1);
    }

    function importPdf(file) {
        if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") return toast(T("Please choose a PDF file."), 1);
        if (file.size > 25 * 1024 * 1024) return toast(T("That PDF is larger than 25 MB."), 1);
        ensurePrefs();
        const guess = file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
        const names = classNames();
        openModal("<h3>Import PDF paper <button class='ex-icon-btn' data-close><i class='fas fa-xmark'></i></button></h3>" +
            "<p class='ex-modal-p'>The PDF is kept exactly as it is — nothing is scanned. Tell me what it is and it will be saved with your other papers.</p>" +
            "<p class='ex-modal-p'><i class='fas fa-file-pdf'></i> <b>" + esc(file.name) + "</b></p>" +
            '<div class="ex-grid">' + field(T("Subject"), '<input id="imp-subj" data-subject-from="#imp-cls" list="ex-subjects" placeholder="' + T("e.g. Mathematics") + '">') +
            field(T("Class"), names.length ? '<select id="imp-cls">' + opts(names, db.prefs.cls || "", "— choose —") + "</select>" : '<input id="imp-cls" placeholder="Class name" value="' + esc(db.prefs.cls || "") + '">') +
            field(T("Total marks"), '<input id="imp-total" type="number" min="1" placeholder="e.g. 50">') +
            field(T("Exam / Term"), '<select id="imp-term">' + opts(TERMS, db.prefs.term) + "</select>") +
            field(T("Duration (mins)"), '<input id="imp-mins" type="number" min="5" value="90">') + "</div>" +
            '<div class="ex-grid one" style="margin-top:12px">' + field(T("Paper title") + ' <small>' + T("(optional)") + '</small>', '<input id="imp-title" placeholder="' + esc(guess) + '">') + "</div>" +
            "<div class='row'><button class='ex-btn ghost' data-close>Cancel</button><button class='ex-btn' id='imp-ok'><i class='fas fa-file-import'></i> Import &amp; Save</button></div>",
            s => {
                $("#imp-subj", s).focus();
                $("#imp-ok", s).addEventListener("click", () => {
                    const np = newPaper(), total = Math.round(+$("#imp-total", s).value || 0);
                    np.subj = $("#imp-subj", s).value.trim(); np.cls = $("#imp-cls", s).value.trim(); np.term = $("#imp-term", s).value;
                    np.mins = +$("#imp-mins", s).value || 90; np.title = $("#imp-title", s).value.trim(); np.instr = ""; np.pdf = true;
                    if (!np.subj) return toast(T("Enter the subject."), 1);
                    if (!np.cls) return toast(T("Choose a class."), 1);
                    if (!(total > 0)) return toast("Enter the total marks of the paper.", 1);
                    runImport(file, np, total);
                });
            });
    }
    async function runImport(file, np, total) {
        const job = { cancelled: false };
        const say = (t, pct) => { const m = $("#imp-msg"), b = $("#imp-bar i"); if (m) m.textContent = t; if (b && pct != null) b.style.width = Math.round(pct) + "%"; };
        openModal("<h3>Importing PDF…</h3><div class='imp-prog'><i class='fas fa-spinner fa-spin'></i><p id='imp-msg' class='ex-modal-p'>Starting…</p><div class='imp-bar' id='imp-bar'><i></i></div></div><div class='row'><button class='ex-btn ghost' id='imp-cancel'>Cancel</button></div>",
            s => $("#imp-cancel", s).addEventListener("click", () => { job.cancelled = true; closeModal(); }));
        try {
            say("Opening the PDF…", 3);
            await impEnsureLibs();
            const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
            const pages = await impPages(pdf, say, job);
            if (job.cancelled) return;
            if (!pages.length) throw new Error("empty pdf");
            np.sections = [{ type: "Picture / Activity", attempt: 1, marks: total, touched: true, questions: pages.map((src, i) => ({ text: "PDF page " + (i + 1), opts: [], imgs: [{ src, w: 0 }] })) }];
            say("Saving…", 94);
            await savePdfPaper(np);
            if (pdf.numPages > IMP_MAX_PAGES) toast("Only the first " + IMP_MAX_PAGES + " pages were imported.", 1);
            closeModal();
        } catch (e) {
            console.error(e);
            if (!job.cancelled) { closeModal(); toast(T("Could not read this PDF") + (e && e.name === "PasswordException" ? " (it is password protected)" : "") + ". Check your internet connection and try again.", 1); }
        }
    }
    /* ============================================================
       PICTURE FILES — on the server a picture is a file, and a paper only holds its short path
       ("exam-images/<uuid>.jpg"). In the browser a picture is either a data: URL (just added, not
       saved yet) or such a path, which is fetched once (with the normal login) and kept in memory.
       ============================================================ */
    const IMG_PATH = /^exam-images\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|png)$/;
    const isDataImg = v => /^data:image\/(jpeg|png);base64,[A-Za-z0-9+\/=]+$/.test(v || "");
    const IMGC = new Map(), IMG_BUSY = new Map(), IMG_FAIL = new Map();
    const blobToData = b => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("read failed")); r.readAsDataURL(b); });
    let imgTimer = 0;
    function imgLoaded() {          // a picture arrived: redraw the preview (and the editor, unless the user is typing)
        clearTimeout(imgTimer);
        imgTimer = setTimeout(() => {
            if (!$("#pg-paper")) return;
            preview();
            const a = document.activeElement;
            if (!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) secs();
        }, 80);
    }
    function loadImg(path) {
        if (IMGC.has(path)) return Promise.resolve(IMGC.get(path));
        if (IMG_BUSY.has(path)) return IMG_BUSY.get(path);
        if (Date.now() - (IMG_FAIL.get(path) || 0) < 30000) return Promise.resolve("");   // do not hammer the server after a failure
        const pr = (async () => {
            const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
            try {
                const r = await fetch(API_ORIGIN + "/api/exams/images/" + path.slice(12) + "?schoolId=" + encodeURIComponent(school.schoolId), { signal: ctl.signal });
                if (!r.ok) throw new Error("HTTP " + r.status);
                const d = await blobToData(await r.blob());
                if (!isDataImg(d)) throw new Error("not a picture");
                IMGC.set(path, d); IMG_FAIL.delete(path);
                return d;
            } catch (e) { IMG_FAIL.set(path, Date.now()); warnOnce(T("Some pictures could not be loaded. Check your connection.")); return ""; }
            finally { clearTimeout(t); IMG_BUSY.delete(path); }
        })();
        IMG_BUSY.set(path, pr);
        pr.then(d => { if (d) imgLoaded(); });
        return pr;
    }
    const safeImg = v => { v = v || ""; if (isDataImg(v)) return v; if (IMG_PATH.test(v)) { const c = IMGC.get(v); if (c) return c; loadImg(v); } return ""; };
    async function preloadImgs(p) {   // before printing: make sure every saved picture of the paper is in memory
        const need = new Set();
        ((p && p.sections) || []).forEach(s => (s.questions || []).forEach(q => qPics(q).forEach(x => { if (IMG_PATH.test(x.src || "")) need.add(x.src); })));
        ((p && p.items) || []).forEach(i => { if (IMG_PATH.test(i.src || "")) need.add(i.src); });
        const todo = Array.from(need).filter(x => !IMGC.has(x));
        if (todo.length) await Promise.race([Promise.all(todo.map(loadImg)), new Promise(r => setTimeout(r, 20000))]);
    }
    async function uploadImg(dataUrl) {
        const blob = await (await fetch(dataUrl)).blob(), fd = new FormData();
        fd.append("file", blob, "picture." + (blob.type === "image/png" ? "png" : "jpg"));
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 40000);
        try {
            const r = await fetch(API_ORIGIN + "/api/exams/images?schoolId=" + encodeURIComponent(school.schoolId), { method: "POST", body: fd, signal: ctl.signal });
            if (!r.ok) { let m = "HTTP " + r.status; try { const j = await r.json(); m = j.message || j.error || m; } catch (e) { /* keep */ } throw new Error(m); }
            const j = await r.json();
            if (!IMG_PATH.test(j.path || "")) throw new Error("unexpected reply");
            IMGC.set(j.path, dataUrl);       // already have the picture: no need to download it again
            return j.path;
        } finally { clearTimeout(t); }
    }
    /* Sends every picture that is still a data: URL to the server and swaps it for its path. Pictures that were
       uploaded before the failure stay uploaded, so saving again only sends what is left. */
    async function uploadPaperImages(p) {
        if (!school.schoolId) return;
        const refs = [];
        ((p && p.sections) || []).forEach(s => (s.questions || []).forEach(q => editPics(q).forEach(x => { if (isDataImg(x.src)) refs.push([x, "src"]); })));
        ((p && p.items) || []).forEach(i => { if (i.type === "image" && isDataImg(i.src)) refs.push([i, "src"]); });
        for (const d of Array.from(new Set(refs.map(r => r[0][r[1]])))) {
            const path = await uploadImg(d);
            refs.forEach(r => { if (r[0][r[1]] === d) r[0][r[1]] = path; });
        }
    }

    /* ============================================================
       RESULT UPLOAD — only generated papers, only the real students
       ============================================================ */
    let RS = null;   // marks sheet state
    function vResults(paperId) {
        if (paperId) return vSheet(paperId);
        ensurePrefs();
        const fl = db.prefs.rfilter || "";
        const ft = db.prefs.rterm || "";
        const list = markedFirst(db.papers.filter(p => (!fl || p.cls === fl) && (!ft || sameTerm(p.term, ft))));
        ROOT().innerHTML = head("file-arrow-up", "Result <span>Upload</span>", T("Choose a generated paper to enter or import marks for its class."), IMPORT_BTN) + dataBanner() +
            '<div class="ex-panel"><div class="ex-grid" style="max-width:560px">' + field(T("Show papers of"), '<select id="ru-f">' + opts(classNames(), fl, T("All classes")) + "</select>") + field("Exam type", '<select id="ru-t">' + opts(TERMS, ft, "All exams") + "</select>") + "</div></div>" +
            (list.length ? '<div class="ex-papers">' + Array.from(new Map(list.map(p => [p.cls + "|" + tKey(p.term), p])).values()).map(p => '<a class="ex-pcard" href="#cards" data-all="' + esc(p.id) + '"><div class="ex-pcard-top"><span></span><small>' + esc(p.term) + "</small></div><h4>All subjects — " + esc(p.cls) + '</h4><div class="ex-pcard-meta"><span>' + esc(sheetSubjects(p.term, p.cls).join(", ")) + '</span></div><div class="ex-pcard-foot"><span></span><b>Open result sheet</b></div></a>').join("") + list.map(p => {
                const s = paperStatus(p), pct = s.of ? Math.round(s.done / s.of * 100) : 0;
                return '<a class="ex-pcard" href="#results/' + SSX.esc(p.id) + '"><div class="ex-pcard-top"><span class="ex-chip ' + SSX.esc(s.cls) + '">' + s.label + '</span><small>' + esc(p.term) + "</small></div><h4>" + esc(p.title) + "</h4>" +
                    '<div class="ex-pcard-meta"><span>' + esc(clsLabel(p.cls, p.section)) + '</span><span>' + esc(p.subj) + '</span><span>' + SSX.esc(p.total) + ' ' + T("marks") + '</span></div>' +
                    '<div class="ex-prog"><i style="width:' + pct + '%"></i></div><div class="ex-pcard-foot"><span>' + SSX.esc(s.done) + " of " + s.of + " students entered</span><b>" + (s.key === "none" ? T("Upload marks") : s.key === "published" ? T("View") : T("Continue")) + '</b></div></a>';
            }).join("") + "</div>" : '<div class="ex-panel">' + empty("file-circle-plus", db.papers.length ? "No papers for this filter" : T("No papers generated yet"), T("Results are uploaded against a paper. Create one in") + " " + link("#paper", T("Paper Generation")) + " " + T("and save it.")) + "</div>");
        const f = $("#ru-f"); if (f) f.addEventListener("change", () => { db.prefs.rfilter = f.value; save(); vResults(); });
        $("#ru-t").addEventListener("change", e => { db.prefs.rterm = e.target.value; save(); vResults(); });
        bindReload(); bindImport();
        $$("[data-all]").forEach(a => a.addEventListener("click", e => { e.preventDefault(); const p = db.papers.find(q => q.id === a.dataset.all); db.prefs.term = p.term; db.prefs.cls = p.cls; CARD.all = false; save(); showSheet(); }));
    }
    function sheetRows() { return studentsOf(RS.paper.cls, RS.paper.section); }
    function calc(m) {
        m = String(m == null ? "" : m).trim();
        if (m === "") return { pct: "", grade: "", res: "—", cls: "" };
        if (isAbs(m)) return { pct: "", grade: T("Abs"), res: "Absent", cls: "warn" };
        if (!okMark(m, RS.total)) return { pct: "", grade: "", res: T("Invalid"), cls: "bad" };
        const pct = +m / RS.total * 100, ok = isPass(pct);
        return { pct: pct.toFixed(1) + "%", grade: gradeOf(pct).grade, res: ok ? T("Pass") : T("Fail"), cls: ok ? "ok" : "bad" };
    }
    function vSheet(id) {
        const paper = db.papers.find(p => p.id === id);
        if (!paper) { RS = null; toast(T("That paper is no longer available."), 1); location.hash = "#results"; return; }
        if (!RS || RS.paper.id !== id) {
            const ex = db.results[id];
            RS = { paper, total: ex ? ex.total : paper.total, marks: ex ? Object.assign({}, ex.marks) : {}, status: ex ? ex.status : "new", tab: "manual", dirty: false };
        }
        RS.paper = paper;
        const ro = sheetRows(), locked = RS.status === "published";
        ROOT().innerHTML = head("file-arrow-up", esc(paper.subj) + " — " + esc(paper.title), esc(paper.term) + " · " + esc(clsLabel(paper.cls, paper.section)) + " · " + esc(paper.subj),
            '<button class="ex-btn ghost" id="ru-print">Print</button>' +
            (locked ? '<button class="ex-btn ghost" id="ru-unpub">Unpublish</button><button class="ex-btn" id="ru-parents">Send to parents</button>' : '<button class="ex-btn ghost" id="ru-draft">Save</button><button class="ex-btn" id="ru-pub">Save and upload result</button>')) +
            dataBanner() +
            '<div class="ex-panel"><div class="ex-grid">' + field(T("Paper"), '<input value="' + esc(paper.subj) + '" disabled>') + field(T("Class"), '<input value="' + esc(clsLabel(paper.cls, paper.section)) + '" disabled>') +
            field(T("Maximum marks"), '<input type="number" id="ru-total" min="1" value="' + SSX.esc(RS.total) + '"' + (locked ? " disabled" : "") + ">") + field("Status", '<div class="ex-statusbox"><span class="ex-chip ' + (locked ? "ok" : RS.status === "draft" ? "warn" : "info") + '">' + (locked ? T("Published") : RS.status === "draft" ? T("Draft") : "Not saved") + "</span></div>") + "</div>" +
            (locked ? '<p class="ex-note"><b>Published.</b> These results are final. Unpublish to edit.</p>' :
                '<div class="ex-seg" style="margin-top:14px"><button data-tab="manual" class="' + (RS.tab === "manual" ? "on" : "") + '">Enter Manually</button><button data-tab="upload" class="' + (RS.tab === "upload" ? "on" : "") + '">Import Excel / CSV</button></div>' +
                '<div id="ru-drop-wrap"' + (RS.tab === "upload" ? "" : " hidden") + '><div class="ex-drop" id="ru-drop"><i class="fas fa-cloud-arrow-up"></i><b>Drop an Excel or CSV file here or click to browse</b><small>Headings: Name, Roll No or Reg No, and Marks or the subject name · use A or AB for absent · only students of this class are accepted</small><input type="file" id="ru-file" accept=".xlsx,.xls,.csv" hidden></div><button class="ex-btn sm ghost" id="ru-tpl">Download template</button></div>') + "</div>" +
            '<div class="ex-panel"><h3><i class="fas fa-table-list"></i> Marks Sheet <small>' + ro.length + " student" + (ro.length === 1 ? "" : "s") + '</small></h3><div id="ru-sum" class="ex-mini"></div>' +
            (ro.length ? '<div class="ex-tablewrap"><table class="ex-table"><thead><tr><th>#</th><th>' + T("Roll No") + '</th><th>' + T("Reg No") + '</th><th>' + T("Student") + '</th><th>' + T("Father / Guardian") + '</th><th>' + T("Marks") + '</th><th>%</th><th>' + T("Grade") + '</th><th>' + T("Result") + '</th></tr></thead><tbody id="ru-body"></tbody></table></div>'
                : empty("user-slash", "No students in " + esc(clsLabel(paper.cls, paper.section)), T("Add students in Student Management — they show up here automatically."))) + "</div>";
        bindReload();
        if (ro.length) { drawRows(ro, locked); sum(ro); }
        $$("[data-tab]").forEach(b => b.addEventListener("click", () => { RS.tab = b.dataset.tab; $$("[data-tab]").forEach(x => x.classList.toggle("on", x === b)); $("#ru-drop-wrap").hidden = RS.tab !== "upload"; }));
        const tot = $("#ru-total"); tot.addEventListener("input", () => { RS.total = +tot.value || 1; RS.dirty = true; $$("#ru-body tr").forEach(refreshRow); sum(ro); });
        const tpl = $("#ru-tpl"); if (tpl) tpl.addEventListener("click", () => download("marks-" + paper.cls.replace(/\s+/g, "") + "-" + paper.subj.replace(/\s+/g, "") + ".csv", "roll_no,reg_no,name,marks\n" + ro.map(s => [s.roll, s.reg, s.name, RS.marks[s.reg] || ""].map(csvCell).join(",")).join("\n")));
        $("#ru-print").addEventListener("click", () => printSheet(ro));
        const drop = $("#ru-drop"), file = $("#ru-file");
        if (drop) {
            drop.addEventListener("click", () => file.click());
            file.addEventListener("click", e => e.stopPropagation());           // the input sits inside the box: do not re-open the picker
            file.addEventListener("change", () => { const f = file.files[0]; file.value = ""; smartImport(f, paper); });
            ["dragover", "dragenter"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
            ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
            drop.addEventListener("drop", e => smartImport(e.dataTransfer.files[0], paper));
        }
        const d = $("#ru-draft"); if (d) d.addEventListener("click", () => persist("draft", ro));
        const p = $("#ru-pub"); if (p) p.addEventListener("click", () => publish(ro));
        const u = $("#ru-unpub"); if (u) u.addEventListener("click", () => { if (!persist("draft", ro, true)) return; vSheet(id); toast(T("Results unpublished. Parents who already received them keep them until you withdraw them in Send to Parents.")); });
        const sp = $("#ru-parents"); if (sp) sp.addEventListener("click", () => { location.hash = "#parents/" + paper.id; });
    }
    function drawRows(ro, locked) {
        $("#ru-body").innerHTML = ro.map((s, i) => '<tr data-r="' + esc(s.reg) + '"><td>' + (i + 1) + "</td><td>" + esc(s.roll || "—") + "</td><td class='muted'>" + esc(s.reg) + "</td><td><b>" + esc(s.name) + "</b></td><td>" + esc(s.father || "—") +
            '</td><td><input class="ex-cell" data-m="' + esc(s.reg) + '" value="' + esc(RS.marks[s.reg] || "") + '"' + (locked ? " disabled" : "") + ' inputmode="decimal" autocomplete="off"></td><td data-c="pct"></td><td data-c="grade"></td><td data-c="res"></td></tr>').join("");
        $$("#ru-body tr").forEach(refreshRow);
        $$("[data-m]").forEach((inp, i, all) => {
            inp.addEventListener("input", () => { RS.marks[inp.dataset.m] = inp.value.trim(); RS.dirty = true; refreshRow(inp.closest("tr")); sum(ro); });
            inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const n = all[i + 1]; if (n) { n.focus(); n.select(); } } });
        });
    }
    function refreshRow(tr) {
        const c = calc(RS.marks[tr.dataset.r]);
        tr.querySelector('[data-c="pct"]').textContent = c.pct;
        tr.querySelector('[data-c="grade"]').innerHTML = c.grade ? "<b>" + SSX.esc(c.grade) + "</b>" : "";
        tr.querySelector('[data-c="res"]').innerHTML = c.res === "—" ? "—" : '<span class="ex-chip ' + SSX.esc(c.cls) + '">' + c.res + "</span>";
        tr.querySelector("input").classList.toggle("err", c.res === T("Invalid"));
    }
    function sum(ro) {
        const vals = ro.map(s => RS.marks[s.reg]);
        const nums = vals.filter(m => calc(m).pct !== "").map(Number), abs = vals.filter(m => m != null && isAbs(m)).length, bad = vals.filter(m => calc(m).res === T("Invalid")).length;
        const pass = nums.filter(m => isPass(m / RS.total * 100)).length;
        $("#ru-sum").innerHTML = [[T("Entered"), nums.length + abs + " / " + ro.length], [T("Average"), nums.length ? (nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1) : "—"],
            [T("Highest"), nums.length ? Math.max.apply(null, nums) : "—"], ["Lowest", nums.length ? Math.min.apply(null, nums) : "—"], ["Pass rate", nums.length ? Math.round(pass / nums.length * 100) + "%" : "—"], [T("Errors"), bad]]
            .map(x => "<div><b" + (x[0] === T("Errors") && bad ? ' style="color:#ef4444"' : "") + ">" + x[1] + "</b><span>" + x[0] + "</span></div>").join("");
    }
    function parseCSV(text) {
        const rows = []; let row = [], cell = "", q = false;
        for (let i = 0; i < text.length; i++) {
            const c = text[i];
            if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
            else if (c === '"') q = true;
            else if (c === "," || c === ";") { row.push(cell); cell = ""; }
            else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some(x => x.trim() !== "")) rows.push(row.map(x => x.trim())); row = []; }
            else cell += c;
        }
        row.push(cell); if (row.some(x => x.trim() !== "")) rows.push(row.map(x => x.trim()));
        return rows;
    }
    function persist(status, ro, quiet) {
        const badRows = ro.filter(s => calc(RS.marks[s.reg]).res === T("Invalid")).length;
        if (badRows) { toast(badRows + " row(s) have invalid marks (above the maximum, negative or more than 2 decimals). Fix them first.", 1); return false; }
        const marks = {}; ro.forEach(s => { const v = RS.marks[s.reg]; if (v != null && String(v).trim() !== "") marks[s.reg] = String(v).trim(); });
        db.results[RS.paper.id] = { total: RS.total, marks, status, at: Date.now() }; RS.status = status; RS.dirty = false; save();
        pend("PUT", "/results/" + RS.paper.id, { total: RS.total, marks, status });
        if (!quiet) { toast(T("Draft saved.")); vSheet(RS.paper.id); }
        return true;
    }
    function publish(ro) {
        const vals = ro.map(s => RS.marks[s.reg]), bad = vals.filter(m => calc(m).res === T("Invalid")).length, entered = vals.filter(m => m != null && String(m).trim() !== "").length, blank = ro.length - entered;
        if (bad) return toast(bad + " row(s) have invalid marks (more than the maximum or not a number).", 1);
        if (!entered) return toast(T("Enter at least one mark before publishing."), 1);
        openModal("<h3>Publish results?</h3><p class='ex-modal-p'><b>" + esc(RS.paper.title) + "</b><br>" + entered + " of " + ro.length + " students have marks" + (blank ? "; <b>" + blank + " still blank</b>" : "") + ". Published results feed Report Cards and Result Analysis. <b>Parents do not see them until you send them</b> from Send to Parents.</p><div class='row'><button class='ex-btn ghost' data-close>Cancel</button><button class='ex-btn' id='pub-ok'>Save and upload</button></div>", s => {
            $("#pub-ok", s).addEventListener("click", () => { if (!persist("published", ro, true)) { closeModal(); return; } closeModal(); vSheet(RS.paper.id); toast(T("Results published. Parents see them only after you send them.")); });
        });
    }
    function printSheet(ro, share) {
        const p = RS.paper;
        (share ? shareDoc : printDoc)("Marks — " + p.title, '<div class="doc" data-a4><div class="' + tplC() + '">' + docHead(esc(p.subj) + " — Marks Sheet — " + esc(p.term)) + '<div class="meta"><span>Subject: ' + esc(p.subj) + "</span><span>Class: " + esc(clsLabel(p.cls, p.section)) + "</span><span>Max Marks: " + SSX.esc(RS.total) + "</span><span>Date: " + fmt(p.date) + "</span></div>" +
            '<table style="margin-top:12px"><thead><tr><th class="c">#</th><th>' + T("Roll No") + '</th><th>' + T("Student") + '</th><th>' + T("Father / Guardian") + '</th><th class="c">' + T("Marks") + '</th><th class="c">%</th><th class="c">' + T("Grade") + '</th></tr></thead><tbody>' +
            ro.map((s, i) => { const m = RS.marks[s.reg], c = calc(m); return '<tr><td class="c">' + (i + 1) + "</td><td>" + esc(s.roll || "") + "</td><td>" + esc(s.name) + "</td><td>" + esc(s.father) + '</td><td class="c">' + (m == null || m === "" ? "" : esc(isAbs(m) ? T("Abs") : m)) + '</td><td class="c">' + SSX.esc(c.pct) + '</td><td class="c">' + SSX.esc(c.grade) + "</td></tr>"; }).join("") +
            '</tbody></table><div class="a4-sig" style="display:flex;justify-content:space-between;margin-top:46px;font-weight:700;font-size:12.5px"><span style="border-top:1px solid #111;padding-top:3px;min-width:140px;text-align:center">Subject Teacher</span><span style="border-top:1px solid #111;padding-top:3px;min-width:140px;text-align:center">Principal</span></div></div></div>', "marks-" + p.subj + "-" + clsLabel(p.cls, p.section));
    }

    /* ============================================================
       DATE SHEET
       A "date sheet" = every paper of one class in one exam/term. The backend still stores one line per paper
       (class, term, subject, date, start, end), so a saved sheet is simply those lines grouped by class + term.
       Screens:  list (saved sheets)  ->  new / edit (pick a class, fill a table, Save)  ->  view (Edit, Copy, Share, Print)
       Copy keeps the papers in db.prefs.dsClip; Paste inside the generator fills the table from it.
       ============================================================ */
    let DS = { mode: "list" };
    const dsKey = (c, t) => c + "\u0001" + t;
    function dsSheets() {
        const by = {}, ci = c => { const i = classNames().indexOf(c); return i < 0 ? 999 : i; };
        db.datesheet.forEach(d => { const k = dsKey(d.cls, d.term); (by[k] = by[k] || { key: k, cls: d.cls, term: d.term, rows: [] }).rows.push(d); });
        return Object.keys(by).map(k => { by[k].rows.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start)); return by[k]; })
            .sort((a, b) => ci(a.cls) - ci(b.cls) || natural(a.cls, b.cls) || TERMS.indexOf(a.term) - TERMS.indexOf(b.term));
    }
    const dsFind = (cls, term) => dsSheets().find(s => s.cls === cls && s.term === term);
    const addDays = (d, n) => { const x = new Date(d + "T00:00"); x.setDate(x.getDate() + n); return iso(x); };
    const dsBlank = prev => ({ id: "", subject: "", date: prev && prev.date ? addDays(prev.date, 1) : iso(new Date()), start: (prev && prev.start) || "09:00", end: (prev && prev.end) || "11:00", room: "" });

    function vDate() { DS = { mode: "list" }; dsRender(); }
    function dsBackTo(fn) { const b = $(".ex-back"); if (b) b.addEventListener("click", e => { e.preventDefault(); fn(); }); }

    function dsRender() {
        ensurePrefs();
        if (DS.mode === "edit") return dsEdit();
        if (DS.mode === "view") return dsView();
        if (DS.mode === "all") return dsAllEdit();
        if (DS.mode === "allview") return dsAllView();
        dsList();
    }

    /* ── saved sheets, class by class ── */
    function dsList() {
        const sheets = dsSheets();
        ROOT().innerHTML = head("calendar-days", "Date <span>Sheet</span>", T("Saved date sheets, class by class."),
            '<button class="ex-btn ghost" id="ds-all"><i class="fas fa-table-cells"></i> All Classes</button><button class="ex-btn" id="ds-gen"><i class="fas fa-plus"></i> ' + T("Generate") + '</button>') + dataBanner() +
            (dsaTerms().length ? '<div class="ds-cards" style="margin-bottom:14px">' + dsaTerms().map(t => { const r = dsaRows(t); return '<button type="button" class="ds-card" data-all="' + esc(t) + '"><span class="ds-card-ic"><i class="fas fa-table-cells"></i></span><span class="ds-card-t">All classes</span><span class="ds-card-s">' + esc(T(t)) + '</span><span class="ds-card-m">' + classNames().filter(n => r.some(x => x.v[n])).length + ' classes · ' + r.length + ' days</span></button>'; }).join("") + "</div>" : "") +
            (sheets.length ? '<div class="ds-cards">' + sheets.map((s, i) => {
                const first = s.rows[0].date, last = s.rows[s.rows.length - 1].date;
                return '<button type="button" class="ds-card" data-i="' + i + '"><span class="ds-card-ic"><i class="fas fa-calendar-days"></i></span><span class="ds-card-t">' + esc(s.cls) + '</span><span class="ds-card-s">' + esc(T(s.term)) +
                    '</span><span class="ds-card-m">' + s.rows.length + ' ' + T("papers") + ' · ' + fmt(first) + (last !== first ? ' – ' + fmt(last) : "") + '</span></button>';
            }).join("") + '</div>'
                : '<div class="ex-panel">' + empty("calendar-plus", T("No date sheets yet"), T("Press Generate, choose a class and build its date sheet.")) + '</div>');
        $("#ds-gen").addEventListener("click", () => { DS = { mode: "edit", orig: null, cls: "", term: db.prefs.term || TERMS[2], rows: [] }; dsRender(); });
        $("#ds-all").addEventListener("click", () => { const t = db.prefs.term || TERMS[2], rows = dsaRows(t); DS = { mode: "all", term: t, cfg: dsaCfg(t), rows: rows.length ? rows : [{ date: iso(new Date()), v: {} }], fresh: !rows.length }; dsRender(); });
        $$("[data-all]").forEach(b => b.addEventListener("click", () => { DS = { mode: "allview", term: b.dataset.all }; dsRender(); }));
        $$(".ds-card[data-i]").forEach(b => b.addEventListener("click", () => { const s = sheets[+b.dataset.i]; DS = { mode: "view", cls: s.cls, term: s.term }; dsRender(); }));
    }

    /* ── generate / edit ── */
    function dsEdit() {
        const names = classNames(), isNew = !DS.orig;
        ROOT().innerHTML = head("calendar-days", isNew ? "New <span>Date Sheet</span>" : "Edit <span>Date Sheet</span>", T("Choose the class, then fill in the papers."),
            '<button class="ex-btn ghost" id="ds-cancel">' + T("Cancel") + '</button><button class="ex-btn" id="ds-save"><i class="fas fa-floppy-disk"></i> ' + T("Save") + '</button>', "#datesheet") + dataBanner() + subjectList() +
            '<div class="ex-panel"><div class="ex-grid" style="max-width:560px">' +
            field(T("Class"), names.length ? '<select id="ds-cls">' + opts(names, DS.cls, "Select class") + '</select>' : '<input id="ds-cls" value="' + esc(DS.cls) + '" placeholder="Class name">') +
            field(T("Exam / Term"), '<select id="ds-term">' + opts(TERMS, DS.term) + '</select>') + '</div></div><div id="ds-table"></div>';
        const back = () => { DS = DS.orig ? { mode: "view", cls: DS.orig.cls, term: DS.orig.term } : { mode: "list" }; dsRender(); };
        dsBackTo(back); $("#ds-cancel").addEventListener("click", back);
        $("#ds-cls").addEventListener("change", e => { DS.cls = e.target.value.trim(); if (DS.cls && !DS.rows.length) DS.rows.push(dsBlank()); dsTable(); });
        $("#ds-term").addEventListener("change", e => { DS.term = e.target.value; });
        $("#ds-save").addEventListener("click", dsSave);
        dsTable();
    }
    function dsRowHtml(r, i) {
        return '<tr data-r="' + i + '"><td class="c">' + (i + 1) + '</td><td><input type="date" data-f="date" value="' + esc(r.date) + '"></td><td class="ds-day">' + esc(dow(r.date)) + '</td>' +
            '<td><input data-f="subject" data-subject-class="' + esc(DS.cls) + '" list="ex-subjects" value="' + esc(r.subject) + '" placeholder="' + T("Subject") + '"></td>' +
            '<td><input type="time" data-f="start" value="' + esc(r.start) + '"></td><td><input type="time" data-f="end" value="' + esc(r.end) + '"></td>' +
            '<td class="ex-rowact"><button type="button" class="ex-icon-btn del" data-del="' + i + '" title="' + T("Remove") + '"><i class="fas fa-trash"></i></button></td></tr>';
    }
    function dsTable() {
        const box = $("#ds-table");
        if (!DS.cls) { box.innerHTML = '<div class="ex-panel">' + empty("hand-pointer", T("Select a class"), T("The date sheet table appears once you choose a class.")) + '</div>'; return; }
        box.innerHTML = '<div class="ex-panel"><h3><i class="fas fa-table-list"></i> ' + esc(DS.cls) + ' <span class="ex-spacer"><button type="button" class="ex-btn ghost sm" id="ds-paste"' + (db.prefs.dsClip ? "" : " disabled") + '><i class="fas fa-paste"></i> ' + T("Paste copied sheet") + '</button></span></h3>' +
            '<div class="ex-tablewrap"><table class="ex-table ds-edit"><thead><tr><th class="c">#</th><th>' + T("Date") + '</th><th>' + T("Day") + '</th><th>' + T("Subject") + '</th><th>' + T("Start") + '</th><th>' + T("End") + '</th><th></th></tr></thead><tbody>' +
            DS.rows.map(dsRowHtml).join("") + '</tbody></table></div>' +
            '<div class="ds-foot"><button type="button" class="ex-btn ghost sm" id="ds-addrow"><i class="fas fa-plus"></i> ' + T("Add row") + '</button></div></div>';
        const body = $("tbody", box);
        body.addEventListener("input", e => {
            const tr = e.target.closest("tr"), f = e.target.dataset.f; if (!tr || !f) return;
            DS.rows[+tr.dataset.r][f] = e.target.value;
            if (f === "date") $(".ds-day", tr).textContent = dow(e.target.value);
        });
        body.addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (!b) return; DS.rows.splice(+b.dataset.del, 1); dsTable(); });
        $("#ds-addrow").addEventListener("click", () => { DS.rows.push(dsBlank(DS.rows[DS.rows.length - 1])); dsTable(); const l = $$("tbody tr", box).pop(); if (l) { const s = $("[data-f=subject]", l); if (s) s.focus(); } });
        $("#ds-paste").addEventListener("click", () => {
            const c = db.prefs.dsClip; if (!c || !c.rows || !c.rows.length) return toast(T("Nothing copied yet."), 1);
            const used = DS.rows.some(r => r.subject.trim());
            const fresh = c.rows.map(r => ({ id: "", subject: r.subject, date: r.date, start: r.start, end: r.end, room: r.room || "" }));
            DS.rows = used ? DS.rows.concat(fresh) : fresh; dsTable(); toast(T("Pasted from ") + c.cls + " — " + T("edit the dates and subjects, then Save."));
        });
    }
    function dsSave() {
        const cls = (DS.cls || "").trim(), term = DS.term, rows = DS.rows;
        if (!cls) return toast(T("Choose a class."), 1);
        if (!rows.length) return toast(T("Add at least one paper."), 1);
        for (let i = 0; i < rows.length; i++) {
            const r = rows[i], n = T("Row") + " " + (i + 1) + ": ";
            if (!r.subject.trim()) return toast(n + T("enter the subject."), 1);
            if (!r.date) return toast(n + T("pick a date."), 1);
            if (!r.start || !r.end || r.end <= r.start) return toast(n + T("end time must be after the start time."), 1);
        }
        const exist = dsFind(cls, term), origKey = DS.orig ? dsKey(DS.orig.cls, DS.orig.term) : null;
        const go = () => {
            const keep = new Set(rows.filter(r => r.id).map(r => r.id)), old = [];
            [DS.orig && dsFind(DS.orig.cls, DS.orig.term), exist].forEach(s => s && s.rows.forEach(r => old.push(r.id)));
            old.filter(id => !keep.has(id)).forEach(id => { db.datesheet = db.datesheet.filter(x => x.id !== id); pend("DELETE", "/datesheet/" + id); });
            rows.forEach(r => {
                const v = { term, cls, subject: r.subject.trim(), date: r.date, start: r.start, end: r.end, room: r.room || "" };
                let e = r.id && db.datesheet.find(x => x.id === r.id);
                if (e) Object.assign(e, v); else { e = Object.assign({ id: uid() }, v); db.datesheet.push(e); }
                pend("PUT", "/datesheet/" + e.id, e);
            });
            save(); DS = { mode: "view", cls, term }; dsRender(); toast(T("Date sheet saved."));
        };
        if (exist && exist.key !== origKey) confirmBox(T("Replace the saved date sheet?"), esc(cls) + " — " + esc(T(term)) + " " + T("already has a date sheet. Saving will replace it."), T("Replace"), go);
        else go();
    }

    /* ── one saved sheet: Edit · Copy · Share · Print ── */
    function dsDoc(s) {
        const rooms = s.rows.some(r => r.room);
        return '<div class="doc" data-a4>' + docHead(T("Date Sheet") + " — " + esc(T(s.term))) + '<h2 class="cls">' + esc(s.cls) + '</h2><table><thead><tr><th class="c">#</th><th>Date</th><th>Day</th><th>Subject</th><th>Time</th>' + (rooms ? "<th>Room</th>" : "") + '</tr></thead><tbody>' +
            s.rows.map((d, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + fmt(d.date) + '</td><td>' + dow(d.date) + '</td><td>' + esc(d.subject) + '</td><td>' + t12(d.start) + ' – ' + t12(d.end) + '</td>' + (rooms ? '<td>' + esc(d.room || "") + '</td>' : "") + '</tr>').join("") +
            '</tbody></table><div class="a4-sig" style="display:flex;justify-content:flex-end;margin-top:46px;font-weight:700;font-size:12.5px"><span style="border-top:1px solid #111;padding-top:3px;min-width:150px;text-align:center">Principal</span></div></div>';
    }
    function dsView() {
        const s = dsFind(DS.cls, DS.term);
        if (!s) { DS = { mode: "list" }; return dsList(); }
        ROOT().innerHTML = head("calendar-days", esc(s.cls) + " <span>" + esc(T(s.term)) + "</span>", s.rows.length + " " + T("papers"),
            '<button class="ex-btn ghost" id="dv-edit"><i class="fas fa-pen"></i> ' + T("Edit") + '</button><button class="ex-btn ghost" id="dv-copy"><i class="fas fa-copy"></i> ' + T("Copy") + '</button>' +
            '<button class="ex-btn ghost" id="dv-share"><i class="fas fa-share-nodes"></i> ' + T("Share picture") + '</button><button class="ex-btn" id="dv-print"><i class="fas fa-print"></i> ' + T("Print") + '</button>', "#datesheet") + dataBanner() +
            '<div class="ex-panel"><div class="ex-tablewrap"><table class="ex-table"><thead><tr><th class="c">#</th><th>' + T("Date") + '</th><th>' + T("Day") + '</th><th>' + T("Subject") + '</th><th>' + T("Time") + '</th></tr></thead><tbody>' +
            s.rows.map((d, i) => '<tr><td class="c">' + (i + 1) + '</td><td><b>' + fmt(d.date) + '</b></td><td>' + dow(d.date) + '</td><td>' + esc(d.subject) + '</td><td>' + t12(d.start) + ' – ' + t12(d.end) + '</td></tr>').join("") +
            '</tbody></table></div><div class="ds-foot"><button type="button" class="ex-btn danger sm" id="dv-del"><i class="fas fa-trash"></i> ' + T("Delete date sheet") + '</button></div></div>';
        dsBackTo(vDate);
        const base = "date-sheet-" + s.cls + "-" + s.term;
        $("#dv-edit").addEventListener("click", () => { DS = { mode: "edit", orig: { cls: s.cls, term: s.term }, cls: s.cls, term: s.term, rows: s.rows.map(r => ({ id: r.id, subject: r.subject, date: r.date, start: r.start, end: r.end, room: r.room || "" })) }; dsRender(); });
        $("#dv-copy").addEventListener("click", () => {
            db.prefs.dsClip = { cls: s.cls, term: s.term, rows: s.rows.map(r => ({ subject: r.subject, date: r.date, start: r.start, end: r.end, room: r.room || "" })) };
            save(); toast(T("Copied. Press Generate, choose a class and use Paste copied sheet."));
        });
        $("#dv-share").addEventListener("click", () => shareDoc(T("Date Sheet"), dsDoc(s), base));
        $("#dv-print").addEventListener("click", () => printDoc(T("Date Sheet"), dsDoc(s), base));
        $("#dv-del").addEventListener("click", () => confirmBox(T("Delete this date sheet?"), esc(s.cls) + " — " + esc(T(s.term)) + " " + T("will be removed."), T("Delete"), () => {
            const ids = s.rows.map(r => r.id); db.datesheet = db.datesheet.filter(x => ids.indexOf(x.id) < 0); ids.forEach(id => pend("DELETE", "/datesheet/" + id)); save(); vDate(); toast(T("Date sheet deleted."));
        }));
    }

    /* ============================================================
       ALL CLASSES DATE SHEET — one sheet for the whole school
       Dates run down the side, classes across the top, the subject sits where they meet — the same
       layout as the printed board schedule. It is stored exactly like the per-class sheets (one line per
       class / date in db.datesheet), so the single-class screens keep working and stay in step with it.
       Only the heading details (title, shift timings, which class sits in which shift) live in db.prefs.dsAll.
       ============================================================ */
    const DSA_TIMES = { m: ["10:30", "12:00"], f: ["10:00", "11:30"], a: ["14:30", "16:00"] };
    const dsaTitle = term => String(term).toUpperCase() + " EXAMINATION " + new Date().getFullYear();
    const dsaTerms = () => TERMS.filter(t => db.datesheet.some(d => d.term === t));
    function dsaCfg(term) {
        const c = (db.prefs.dsAll || {})[term] || {}, shift = Object.assign({}, c.shift);
        classNames().forEach(n => { if (!shift[n]) shift[n] = db.datesheet.some(d => d.term === term && d.cls === n && d.start >= "12:00") ? "A" : "M"; });
        return { title: c.title || dsaTitle(term), label: c.label || "", m: (c.m || DSA_TIMES.m).slice(), f: (c.f || DSA_TIMES.f).slice(), a: (c.a || DSA_TIMES.a).slice(), shift };
    }
    function dsaRows(term) {   // the saved papers of the term as one row per date: { date, v: { className: subject } }
        const names = classNames(), by = {};
        db.datesheet.forEach(d => {
            if (d.term !== term || names.indexOf(d.cls) < 0) return;
            const r = by[d.date] = by[d.date] || { date: d.date, v: {} };
            r.v[d.cls] = r.v[d.cls] ? r.v[d.cls] + " / " + d.subject : d.subject;
        });
        return Object.keys(by).sort().map(k => by[k]);
    }
    const dsaTimes = (cfg, sh, date) => sh === "A" ? cfg.a : (new Date(date + "T00:00").getDay() === 5 && cfg.f[0] && cfg.f[1] ? cfg.f : cfg.m);
    const dsaNext = d => { let x = addDays(d, 1); if (new Date(x + "T00:00").getDay() === 0) x = addDays(x, 1); return x; };   // next day, skipping Sunday

    function dsAllEdit() {
        const names = classNames(), cfg = DS.cfg;
        ROOT().innerHTML = head("table-cells", "All Classes <span>Date Sheet</span>", "One sheet for the whole school — dates down the side, classes across the top.",
            '<button class="ex-btn ghost" id="da-cancel">' + T("Cancel") + '</button><button class="ex-btn" id="da-save"><i class="fas fa-floppy-disk"></i> ' + T("Save") + '</button>', "#datesheet") + dataBanner() + subjectList() +
            '<div class="ex-panel"><h3><span class="ex-step">1</span> Heading &amp; Timings</h3><div class="ex-grid">' +
            field(T("Exam / Term"), '<select id="da-term">' + opts(TERMS, DS.term) + "</select>") +
            field("Top-left label <small>" + T("(optional)") + "</small>", '<input data-c="label" placeholder="e.g. Annex-C" value="' + esc(cfg.label) + '">') + "</div>" +
            '<div class="ex-grid one" style="margin-top:12px">' + field("Heading", '<input data-c="title" value="' + esc(cfg.title) + '">') + "</div>" +
            '<div class="ex-grid" style="margin-top:12px">' +
            field("Morning shift — from", '<input type="time" data-c="m0" value="' + esc(cfg.m[0]) + '">') + field("Morning shift — to", '<input type="time" data-c="m1" value="' + esc(cfg.m[1]) + '">') +
            field("Friday morning — from", '<input type="time" data-c="f0" value="' + esc(cfg.f[0]) + '">') + field("Friday morning — to", '<input type="time" data-c="f1" value="' + esc(cfg.f[1]) + '">') +
            field("Afternoon shift — from", '<input type="time" data-c="a0" value="' + esc(cfg.a[0]) + '">') + field("Afternoon shift — to", '<input type="time" data-c="a1" value="' + esc(cfg.a[1]) + '">') + "</div>" +
            '<p class="ex-note">Choose each class\'s shift in the table below. Leave a cell empty when the class has no paper that day — it prints as ----.</p></div>' +
            '<div class="ex-panel"><h3><span class="ex-step">2</span> Papers <small>— class by class</small> <span class="ex-spacer"><button type="button" class="ex-btn sm" id="da-quick"><i class="fas fa-wand-magic-sparkles"></i> Quick fill</button></span></h3><div id="da-table"></div></div>';
        const back = () => { DS = db.datesheet.some(d => d.term === DS.term) ? { mode: "allview", term: DS.term } : { mode: "list" }; dsRender(); };
        dsBackTo(back); $("#da-cancel").addEventListener("click", back);
        $("#da-save").addEventListener("click", dsaSave);
        $("#da-quick").addEventListener("click", dsaQuick);
        $("#da-term").addEventListener("change", e => { DS.term = e.target.value; DS.cfg = dsaCfg(DS.term); DS.rows = dsaRows(DS.term); if (!DS.rows.length) { DS.rows.push({ date: iso(new Date()), v: {} }); DS.fresh = true; } dsAllEdit(); });
        const heading = $$("[data-c]")[0].closest(".ex-panel");
        heading.addEventListener("input", e => {
            const c = e.target.dataset.c; if (!c) return;
            if (c === "title" || c === "label") cfg[c] = e.target.value; else cfg[c[0]][+c[1]] = e.target.value;
        });
        const box = $("#da-table");
        box.addEventListener("input", e => {
            const t = e.target, tr = t.closest("tr"); if (!tr || tr.dataset.r == null) return;
            const r = DS.rows[+tr.dataset.r];
            if (t.dataset.f === "date") { r.date = t.value; $(".ds-day", tr).textContent = dow(t.value); }
            else if (t.dataset.k != null) r.v[names[+t.dataset.k]] = t.value;
        });
        box.addEventListener("change", e => { const t = e.target; if (t.dataset.sh != null) cfg.shift[names[+t.dataset.sh]] = t.value; });
        box.addEventListener("click", e => {
            const d = e.target.closest("[data-del]"); if (d) { DS.rows.splice(+d.dataset.del, 1); dsaTable(); return; }
            if (e.target.closest("#da-add")) {
                const last = DS.rows[DS.rows.length - 1]; DS.rows.push({ date: last && last.date ? dsaNext(last.date) : iso(new Date()), v: {} }); dsaTable();
                const l = $$("tbody tr", box).pop(); if (l) { const i = $("input[data-k]", l); if (i) i.focus(); }
            }
        });
        dsaTable();
        if (DS.fresh) { DS.fresh = false; dsaQuick(); }   // brand-new sheet: go straight to the easy way in
    }
    /* QUICK FILL — type each class's subjects in the order they are held and the whole table (dates included) is built for you */
    function dsaQuick() {
        const names = classNames(), term = DS.term;
        if (!names.length) return toast("Add your classes first.", 1);
        const guess = n => {
            const a = []; db.papers.forEach(p => { if (p.cls === n && p.term === term && p.subj && a.indexOf(p.subj) < 0) a.push(p.subj); });
            if (!a.length) DS.rows.forEach(r => { const v = (r.v[n] || "").trim(); if (v && a.indexOf(v) < 0) a.push(v); });
            return a.join(", ");
        };
        const first = DS.rows.length && DS.rows[0].date && Object.keys(DS.rows[0].v).some(k => DS.rows[0].v[k]) ? DS.rows[0].date : iso(new Date());
        openModal("<h3>Quick fill <button class='ex-icon-btn' data-close><i class='fas fa-xmark'></i></button></h3>" +
            "<p class='ex-modal-p'>Pick the first day and list each class's subjects <b>in the order they are held</b>, separated by commas. Day 1 gets the first subject of every class, day 2 the second, and so on. Use <b>-</b> for a day off. This replaces the table below; you can still change anything afterwards.</p>" +
            '<div class="ex-grid">' + field("First paper on", '<input type="date" id="qf-start" value="' + esc(first) + '">') + "</div>" +
            '<label class="ex-check"><input type="checkbox" id="qf-sun" checked> Skip Sundays</label><label class="ex-check"><input type="checkbox" id="qf-fri"> Skip Fridays</label>' +
            '<div class="ex-grid one" style="margin-top:10px">' + field("Same subjects for every class <small>(optional — fills all the boxes below)</small>", '<input id="qf-all" list="ex-subjects" placeholder="English, Urdu, Mathematics, Science">') + "</div>" +
            '<div class="ex-grid one" style="margin-top:6px">' + names.map((n, k) => field(esc(n), '<input data-qk="' + k + '" placeholder="English, Urdu, Mathematics" value="' + esc(guess(n)) + '">')).join("") + "</div>" +
            "<div class='row'><button class='ex-btn ghost' data-close>Cancel</button><button class='ex-btn' id='qf-go'><i class='fas fa-wand-magic-sparkles'></i> Build date sheet</button></div>",
            s => {
                s.classList.add("ex-wide");
                $("#qf-all", s).addEventListener("input", e => $$("[data-qk]", s).forEach(i => { i.value = e.target.value; }));
                $("#qf-go", s).addEventListener("click", () => {
                    const start = $("#qf-start", s).value; if (!start) return toast(T("pick a date."), 1);
                    const lists = names.map((n, k) => $("[data-qk='" + k + "']", s).value.split(/[,\n،]+/).map(x => x.trim()).map(x => /^[-–—]+$/.test(x) ? "" : x));
                    const len = Math.max.apply(null, lists.map(l => { let e = l.length; while (e > 0 && !l[e - 1]) e--; return e; }));
                    if (!(len > 0)) return toast("Type at least one subject.", 1);
                    const skip = d => { const w = new Date(d + "T00:00").getDay(); return (w === 0 && $("#qf-sun", s).checked) || (w === 5 && $("#qf-fri", s).checked); };
                    const rows = []; let d = start;
                    for (let i = 0; i < len; i++) {
                        while (skip(d)) d = addDays(d, 1);
                        const v = {}; names.forEach((n, k) => { if (lists[k][i]) v[n] = matchSubject(lists[k][i]); });
                        rows.push({ date: d, v }); d = addDays(d, 1);
                    }
                    DS.rows = rows; closeModal(); dsaTable(); toast("Date sheet built — check the dates, then Save.");
                });
            });
    }
    const matchSubject = name => { const n = String(name || "").trim(); return allSubjects().find(s => s.toLowerCase() === n.toLowerCase()) || n; };

    function dsaTable() {
        const box = $("#da-table"), names = classNames(), cfg = DS.cfg;
        if (!names.length) { box.innerHTML = empty("users-rectangle", "No classes found", "Add your classes first, then come back to build the date sheet."); return; }
        box.innerHTML = '<div class="ex-tablewrap"><table class="ex-table ds-edit ds-all" style="min-width:' + (250 + names.length * 150) + 'px"><thead><tr><th class="c">#</th><th>' + T("Date") + "</th><th>" + T("Day") + "</th>" +
            names.map(n => "<th>" + esc(n) + "</th>").join("") + "<th></th></tr>" +
            '<tr class="ds-shiftrow"><th></th><th colspan="2">Shift</th>' + names.map((n, k) => '<th><select data-sh="' + k + '"><option value="M"' + (cfg.shift[n] === "M" ? " selected" : "") + '>Morning</option><option value="A"' + (cfg.shift[n] === "A" ? " selected" : "") + ">Afternoon</option></select></th>").join("") + "<th></th></tr></thead><tbody>" +
            DS.rows.map((r, i) => '<tr data-r="' + i + '"><td class="c">' + (i + 1) + '</td><td><input type="date" data-f="date" value="' + esc(r.date) + '"></td><td class="ds-day">' + esc(dow(r.date)) + "</td>" +
                names.map((n, k) => '<td><input data-k="' + k + '" data-subject-class="' + esc(n) + '" list="ex-subjects" placeholder="----" value="' + esc(r.v[n] || "") + '"></td>').join("") +
                '<td class="ex-rowact"><button type="button" class="ex-icon-btn del" data-del="' + i + '" title="' + T("Remove") + '"><i class="fas fa-trash"></i></button></td></tr>').join("") +
            '</tbody></table></div><div class="ds-foot"><button type="button" class="ex-btn ghost sm" id="da-add"><i class="fas fa-plus"></i> Add date</button></div>';
    }
    function dsaSave() {
        const term = DS.term, cfg = DS.cfg, names = classNames();
        const rows = DS.rows.filter(r => names.some(n => (r.v[n] || "").trim()));
        if (!rows.length) return toast(T("Add at least one paper."), 1);
        const seen = {};
        for (let i = 0; i < rows.length; i++) {
            if (!rows[i].date) return toast(T("Row") + " " + (i + 1) + ": " + T("pick a date."), 1);
            if (seen[rows[i].date]) return toast("The date " + fmt(rows[i].date) + " is in the table twice — put both papers on one row.", 1);
            seen[rows[i].date] = 1;
        }
        const used = sh => names.some(n => cfg.shift[n] === sh && rows.some(r => (r.v[n] || "").trim()));
        const bad = (a, nm) => { if (!a[0] || !a[1] || a[1] <= a[0]) { toast(nm + ": the end time must be after the start time.", 1); return true; } return false; };
        if (used("M") && bad(cfg.m, "Morning shift")) return;
        if (used("A") && bad(cfg.a, "Afternoon shift")) return;
        if ((cfg.f[0] || cfg.f[1]) && bad(cfg.f, "Friday morning")) return;
        rows.sort((a, b) => a.date.localeCompare(b.date));
        (db.prefs.dsAll = db.prefs.dsAll || {})[term] = { title: cfg.title.trim(), label: cfg.label.trim(), m: cfg.m, f: cfg.f, a: cfg.a, shift: cfg.shift };
        names.forEach(cls => {
            const old = db.datesheet.filter(d => d.term === term && d.cls === cls), taken = new Set();
            rows.forEach(r => {
                const sub = (r.v[cls] || "").trim(); if (!sub) return;
                const tm = dsaTimes(cfg, cfg.shift[cls], r.date), val = { term, cls, subject: sub, date: r.date, start: tm[0], end: tm[1] };
                let e = old.find(d => d.date === r.date && !taken.has(d.id));
                if (e) Object.assign(e, val); else { e = Object.assign({ id: uid(), room: "" }, val); db.datesheet.push(e); }
                taken.add(e.id); pend("PUT", "/datesheet/" + e.id, e);
            });
            old.filter(d => !taken.has(d.id)).forEach(d => { db.datesheet = db.datesheet.filter(x => x.id !== d.id); pend("DELETE", "/datesheet/" + d.id); });
        });
        save(); DS = { mode: "allview", term }; dsRender(); toast("All-classes date sheet saved.");
    }

    /* the printed sheet: heading, shift timings and the date × class grid */
    function dsaInner(term) {
        const cfg = dsaCfg(term), rows = dsaRows(term), names = classNames().filter(n => rows.some(r => r.v[n]));
        const tm = a => { const f = x => x === "12:00" ? "12:00 Noon" : t12(x); return "<b>" + f(a[0]) + " To " + f(a[1]) + "</b>"; };
        const hasM = names.some(n => cfg.shift[n] !== "A"), hasA = names.some(n => cfg.shift[n] === "A");
        const dm = d => d.slice(8) + "/" + d.slice(5, 7) + "/" + d.slice(2, 4);
        const cw = names.length ? Math.floor(79 / names.length * 10) / 10 : 79;
        return (cfg.label ? '<div class="dsa-lbl">' + esc(cfg.label) + "</div>" : "") + docHead("") +
            '<div class="dsa-title">' + esc(cfg.title) + "</div>" +
            (hasM ? '<div class="dsa-sub">MORNING SHIFT TIMING: ' + tm(cfg.m) + (cfg.f[0] && cfg.f[1] && (cfg.f[0] !== cfg.m[0] || cfg.f[1] !== cfg.m[1]) ? " (Friday " + tm(cfg.f) + ")" : "") + "</div>" : "") +
            (hasA ? '<div class="dsa-sub">AFTERNOON SHIFT TIMING: ' + tm(cfg.a) + "</div>" : "") +
            '<table class="dsa' + (names.length > 10 ? " sm" : "") + '"><colgroup><col style="width:10%"><col style="width:11%">' + names.map(() => '<col style="width:' + cw + '%">').join("") + "</colgroup><thead><tr><th>DATE</th><th>DAY</th>" + names.map(n => "<th>" + esc(n) + "</th>").join("") + "</tr></thead><tbody>" +
            rows.map(r => '<tr><td class="d">' + dm(r.date) + '</td><td class="d">' + dow(r.date) + "</td>" + names.map(n => "<td>" + (r.v[n] ? esc(r.v[n]) : "----") + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
    }
    const dsaDoc = term => '<div class="doc" data-a4>' + dsaInner(term) + "</div>";
    function dsAllView() {
        const term = DS.term, rows = dsaRows(term);
        if (!rows.length) { DS = { mode: "list" }; return dsList(); }
        ROOT().innerHTML = head("table-cells", "All Classes <span>" + esc(T(term)) + "</span>", rows.length + " days · " + classNames().filter(n => rows.some(r => r.v[n])).length + " classes",
            '<button class="ex-btn ghost" id="da-edit"><i class="fas fa-pen"></i> ' + T("Edit") + '</button><button class="ex-btn ghost" id="da-share"><i class="fas fa-share-nodes"></i> ' + T("Share picture") + '</button><button class="ex-btn" id="da-print"><i class="fas fa-print"></i> ' + T("Print") + "</button>", "#datesheet") + dataBanner() +
            '<div class="ex-panel"><div class="ex-paper-wrap"><div class="ex-sheetpage doc dsa-page">' + dsaInner(term) + "</div></div></div>";
        dsBackTo(vDate);
        const base = "date-sheet-all-classes-" + term;
        $("#da-edit").addEventListener("click", () => { DS = { mode: "all", term, cfg: dsaCfg(term), rows: dsaRows(term) }; dsRender(); });
        $("#da-share").addEventListener("click", () => shareDoc(T("Date Sheet"), dsaDoc(term), base));
        $("#da-print").addEventListener("click", () => printDoc(T("Date Sheet"), dsaDoc(term), base));
    }

    /* ============================================================
       REPORT CARDS — two views
         1. Class Results : Exam -> Class -> Subject. Shows the paper(s) of that subject and every
                            student's obtained marks, class / section wise.
         2. Student Card  : Class + Exam + search a student by name. Lists every paper of THAT exam the
                            student had, then builds one report card for the whole term.
       A paper reaches a card only when its exam/term matches the card's term (a Final Term card holds
       Final Term papers only, and all of them) and it was written for the student's class / section.
       ============================================================ */
    let CARD = { tab: "class", all: false, subj: "*", q: "", reg: "", pick: {} };
    const tKey = t => String(t || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
    const sameTerm = (a, b) => tKey(a) === tKey(b);
    const sameSubj = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
    const filledMark = v => v != null && String(v).trim() !== "";
    const secOk = (p, s) => !p.section || !s.section || p.section === s.section;
    const pDate = p => p.date || "";
    const newer = (a, b) => pDate(a.p) !== pDate(b.p) ? pDate(a.p) > pDate(b.p) : ((a.r && a.r.at) || 0) > ((b.r && b.r.at) || 0);
    const r1 = n => Math.round((+n + Number.EPSILON) * 100) / 100;     // 0.1 + 0.2 must print as 0.3
    function termPapers(term, cls) { return db.papers.filter(p => p.cls === cls && sameTerm(p.term, term)); }
    /* newest paper per subject + section of a term (Result Analysis) */
    function termData(term, cls, withDrafts) {
        const by = {};
        termPapers(term, cls).filter(p => db.results[p.id] && (withDrafts || db.results[p.id].status === "published")).forEach(p => {
            const e = { p, r: db.results[p.id] }, k = p.subj.trim().toLowerCase() + "|" + (p.section || ""), cur = by[k];
            if (!cur || newer(e, cur)) by[k] = e;
        });
        return Object.keys(by).map(k => by[k]).sort((a, b) => natural(a.p.subj, b.p.subj) || String(a.p.section || "").localeCompare(String(b.p.section || "")));
    }
    function subjectsOfTerm(term, cls) {
        const seen = {}, out = [];
        termPapers(term, cls).forEach(p => { const k = p.subj.trim().toLowerCase(); if (k && !seen[k]) { seen[k] = 1; out.push(p.subj.trim()); } });
        return out.sort(natural);
    }

    /* ───────── one student, one term ───────── */
    function studentPapers(s, term) {
        return termPapers(term, s.cls).filter(p => secOk(p, s)).map(p => {
            const r = db.results[p.id], raw = r && r.marks ? r.marks[s.reg] : null, m = filledMark(raw) ? String(raw).trim() : "";
            const valid = m !== "" && (isAbs(m) || (isNum(m) && +m <= (+r.total || 0) + 1e-9));
            const why = !r ? T("No marks uploaded") : r.status !== "published" ? T("Draft — publish it first") : m === "" ? T("No mark for this student") : !valid ? T("Invalid mark") : "";
            return { p, r, m, why };
        }).sort((a, b) => natural(a.p.subj, b.p.subj) || pDate(a.p).localeCompare(pDate(b.p)));
    }
    const pickKey = (s, term) => s.reg + "|" + tKey(term);
    /* which papers are on the card: what the user ticked, else the newest usable paper of every subject */
    function chosenIds(s, term, list) {
        const usable = list.filter(e => !e.why), saved = CARD.pick[pickKey(s, term)];
        if (saved) return new Set(usable.filter(e => saved.indexOf(e.p.id) >= 0).map(e => e.p.id));
        const by = {};
        usable.forEach(e => { const k = e.p.subj.trim().toLowerCase(); if (!by[k] || newer(e, by[k])) by[k] = e; });
        return new Set(Object.keys(by).map(k => by[k].p.id));
    }
    function cardOf(s, term) {
        const list = studentPapers(s, term), ids = chosenIds(s, term, list), subs = [];
        let got = 0, out = 0, last = "";
        list.filter(e => ids.has(e.p.id)).forEach(({ p, r, m }) => {
            const total = +r.total || 0;
            out = r1(out + total); if (pDate(p) > last) last = pDate(p);
            if (isAbs(m)) { subs.push({ s: p.subj, total, abs: true, pass: false }); return; }   // absent counts as 0 of the total
            const mk = +m, pct = total ? mk / total * 100 : 0; got = r1(got + mk);
            subs.push({ s: p.subj, m: mk, total, pct, g: gradeOf(pct).grade, pass: isPass(pct) });
        });
        const pct = out ? got / out * 100 : 0;
        return { list, ids, subs, got, out, pct, g: gradeOf(pct), failed: subs.some(x => !x.pass), year: (last || iso(new Date())).slice(0, 4) };
    }
    function classCards(ro, term) {
        const cards = {}; ro.forEach(s => { cards[s.reg] = cardOf(s, term); });
        const scored = ro.filter(s => cards[s.reg].subs.length).map(s => ({ reg: s.reg, pct: cards[s.reg].pct })).sort((a, b) => b.pct - a.pct);
        const pos = {}; scored.forEach((x, i) => { pos[x.reg] = i && Math.abs(scored[i - 1].pct - x.pct) < 1e-9 ? pos[scored[i - 1].reg] : i + 1; });
        return { cards, pos, count: scored.length };
    }
    /* six card designs (Blue curve ... Navy wave): the .t1-.t6 rules in DOC_CSS; fitA4 stretches them to a full page */
    function cardHtml(s, d, pos, count, term) {
        const cell = (k, v) => "<div><small>" + k + "</small><b>" + v + "</b></div>";
        return '<div class="rc-page pg-break"><div class="doc-rc ' + tplC() + '">' + docHead("Result Card · " + esc(T(term)) + " " + esc(d.year)) +
            '<div class="st">' + cell("Student", esc(s.name)) + cell("Father", esc(s.father || "—")) + cell("Class", esc(examCls(term, s.cls) || clsLabel(s.cls, s.section))) + cell("Roll No", esc(s.roll || "—")) + cell("Reg No", esc(s.reg)) + cell("Position", pos ? pos + " of " + count : "—") + "</div>" +
            '<table><thead><tr><th>Subject</th><th>Total</th><th>Obtained</th><th>%</th><th>Grade</th></tr></thead><tbody>' +
            (d.subs.length ? d.subs.map(x => "<tr><td>" + esc(x.s) + "</td><td>" + SSX.esc(x.total) + "</td><td>" + (x.abs ? T("Abs") : SSX.esc(x.m)) + "</td><td>" + (x.abs ? "—" : x.pct.toFixed(1)) + '</td><td class="' + (x.pass ? "ok" : "no") + '">' + (x.abs ? "—" : esc(x.g) + (x.pass ? "" : " (" + T("Fail") + ")")) + "</td></tr>").join("")
                : '<tr><td colspan="5">' + T("No published papers for this term") + "</td></tr>") +
            '</tbody></table><div class="rs">' + cell("Total marks", r1(d.got) + " / " + r1(d.out)) + cell("Percentage", d.pct.toFixed(1) + "%") + cell("Grade", esc(d.g.grade)) +
            '<div class="' + (d.failed ? "no" : "ok") + '"><small>Result</small><b>' + (d.failed ? T("FAIL") : T("PASS")) + '</b></div></div><div class="rm">Remarks: <b>' + esc(d.g.remark) + '</b></div><div class="sig"><span>Class Teacher</span><span>Parent</span><span>Principal</span></div><i class="dx d1"></i><i class="dx d2"></i><i class="dx d3"></i></div></div>';
    }

    /* ───────── one subject paper, whole class ───────── */
    function subjectRows(p) {
        const r = db.results[p.id], total = r ? +r.total || 0 : +p.total || 0;
        const rows = studentsOf(p.cls, p.section).map(s => {
            const raw = r && r.marks ? r.marks[s.reg] : null, m = filledMark(raw) ? String(raw).trim() : "";
            if (m === "") return { s, m: "", state: "none" };
            if (isAbs(m)) return { s, m, state: "abs" };
            if (!isNum(m) || +m > total + 1e-9) return { s, m, state: "bad" };
            const pct = total ? +m / total * 100 : 0;
            return { s, m: +m, pct, g: gradeOf(pct).grade, pass: isPass(pct), state: "ok" };
        });
        const nums = rows.filter(x => x.state === "ok").sort((a, b) => b.m - a.m);
        nums.forEach((x, i) => { x.pos = i && nums[i - 1].m === x.m ? nums[i - 1].pos : i + 1; });
        const pass = nums.filter(x => x.pass).length;
        return { r, total, rows, stats: { entered: rows.filter(x => x.state !== "none").length, of: rows.length, avg: nums.length ? nums.reduce((a, b) => a + b.m, 0) / nums.length : null, hi: nums.length ? nums[0].m : null, lo: nums.length ? nums[nums.length - 1].m : null, pass: nums.length ? Math.round(pass / nums.length * 100) : null } };
    }
    const markCell = x => x.state === "none" ? "—" : x.state === "abs" ? T("Abs") : x.state === "bad" ? esc(x.m) + " (" + T("Invalid") + ")" : SSX.esc(x.m);
    function subjectScreen(p) {
        const d = subjectRows(p), st = d.stats, pub = d.r && d.r.status === "published";
        const chip = !d.r ? '<span class="ex-chip">' + T("Not uploaded") + "</span>" : pub ? '<span class="ex-chip ok">' + T("Published") + "</span>" : '<span class="ex-chip warn">' + T("Draft") + "</span>";
        const tile = (ic, label, val) => '<div class="ex-ctx-i"><div><small>' + label + "</small><b>" + val + "</b></div></div>";
        return '<div class="ex-panel"><h3><i class="fas fa-file-lines"></i> ' + esc(p.title) + ' <span class="ex-spacer">' + chip + '</span></h3>' +
            '<div class="ex-ctx">' + tile("clipboard-list", T("Exam / Term"), esc(T(p.term))) + tile("users-rectangle", T("Class"), esc(clsLabel(p.cls, p.section))) + tile("book", T("Subject"), esc(p.subj)) + tile("star-half-stroke", T("Maximum marks"), SSX.esc(d.total)) + tile("calendar", T("Date"), fmt(p.date)) + "</div>" +
            (!d.r ? '<p class="ex-note">' + T("No marks have been uploaded for this paper yet.") + " " + link("#results/" + p.id, T("Upload marks")) + "</p>" :
                '<div class="ex-mini" style="margin-top:12px">' + [[T("Entered"), st.entered + " / " + st.of], [T("Average"), st.avg == null ? "—" : st.avg.toFixed(1)], [T("Highest"), st.hi == null ? "—" : st.hi], ["Lowest", st.lo == null ? "—" : st.lo], ["Pass rate", st.pass == null ? "—" : st.pass + "%"]].map(x => "<div><b>" + x[1] + "</b><span>" + x[0] + "</span></div>").join("") + "</div>" +
                (d.rows.length ? '<div class="ex-tablewrap"><table class="ex-table"><thead><tr><th>#</th><th>' + T("Roll No") + "</th><th>" + T("Student") + "</th><th>" + T("Father / Guardian") + "</th><th>" + T("Marks") + "</th><th>%</th><th>" + T("Grade") + "</th><th>" + T("Result") + "</th></tr></thead><tbody>" +
                    d.rows.map((x, i) => "<tr><td>" + (i + 1) + "</td><td>" + esc(x.s.roll || "—") + "</td><td><b>" + esc(x.s.name) + "</b></td><td>" + esc(x.s.father || "—") + "</td><td><b>" + markCell(x) + '</b> <span class="muted">/ ' + SSX.esc(d.total) + "</span></td><td>" + (x.state === "ok" ? x.pct.toFixed(1) + "%" : "—") + "</td><td>" + (x.state === "ok" ? "<b>" + esc(x.g) + "</b>" : "—") + "</td><td>" +
                        (x.state === "ok" ? '<span class="ex-chip ' + (x.pass ? "ok" : "bad") + '">' + (x.pass ? T("Pass") : T("Fail")) + "</span>" : x.state === "abs" ? '<span class="ex-chip warn">' + T("Absent") + "</span>" : x.state === "bad" ? '<span class="ex-chip bad">' + T("Invalid") + "</span>" : '<span class="muted">' + T("Not entered") + "</span>") +
                        "</td></tr>").join("") + "</tbody></table></div>"
                    : empty("user-slash", "No students in " + esc(clsLabel(p.cls, p.section)), T("Add students in Student Management.")))) + "</div>";
    }
    function subjectDoc(papers) {
        return '<div class="doc">' + SHEET_CSS + papers.map(p => {
            const d = subjectRows(p);
            if (examCls(p.term, p.cls)) d.rows = d.rows.filter(x => x.state !== "none");
            return sheetPage(p.term, p.cls, p.subj, ["S.No", "Name", "Father Name", "Roll No", "Marks<br>" + SSX.esc(d.total), "%", "Grade", "Result"],
                d.rows.map((x, i) => [i + 1, esc(x.s.name), esc(x.s.father), esc(x.s.roll), x.state === "none" ? "" : markCell(x), x.state === "ok" ? x.pct.toFixed(1) : "", x.state === "ok" ? esc(x.g) : "", x.state === "ok" ? (x.pass ? T("Pass") : T("Fail")) : ""]));
        }).join("") + "</div>";
    }

    /* ───────── class result sheet: every subject of a term on one page ───────── */
    const subjKey = v => { const k = String(v || "").toLowerCase().replace(/[^a-z]/g, "");
        const g = [["mathematics", "maths", "math"], ["generalknowledge", "gk"], ["artcraft", "art", "craft", "artandcraft", "artscrafts", "drawing"], ["english", "eng"], ["islamiat", "islamiyat", "isl"], ["socialstudies", "sst"], ["nazra", "nazraquran", "nazradua"], ["siratemustaqeem", "sirat", "siratemustaqim"]].find(x => x.indexOf(k) >= 0);
        return g ? g[0] : k; };
    function paperFor(term, cls, section, subj) {   // newest paper of the subject; one with marks wins
        const l = termPapers(term, cls).filter(p => subjKey(p.subj) === subjKey(subj) && secOk(p, { section }))
            .map(p => ({ p, r: db.results[p.id] })).sort((a, b) => (!!b.r - !!a.r) || (newer(a, b) ? -1 : 1));
        return l.length ? l[0].p : null;
    }
    const sheetSubjects = (term, cls) => { const seen = {}; return subjectsOfTerm(term, cls).filter(x => !seen[subjKey(x)] && (seen[subjKey(x)] = 1)); };
    const info = cls => { db.prefs.sheet = db.prefs.sheet || {}; return db.prefs.sheet[cls] || (db.prefs.sheet[cls] = { teacher: "", days: "" }); };
    /* one A4 page: rows shrink to fit the number of students */
    function sheetPage(term, cls, subject, heads, rows) {
        const i = info(cls), logo = school.logo || school.logoUrl || "", n = rows.length || 1;
        const row = Math.min(8, Math.max(3.4, 215 / n)), font = Math.min(12, row * 2.3), zoom = Math.min(1, 215 / (n * row));
        const color = ["#17477e", "#1f5c33", "#6d1830", "#0b5e59", "#4b3f91", "#151c38"][(+db.prefs.tpl || 1) - 1] || "#17477e";
        const old = examCls(term, cls), teacher = old ? "" : i.teacher || (LIVE.teachers || {})[cls] || "";
        const wide = heads.length > 8 || heads[3] !== "Roll No", subW = 42 / Math.max(1, heads.length - 5);
        const widths = wide ? heads.map((h, k) => k === 0 ? 5 : k === 1 ? 18 : k === 2 ? 19 : k === heads.length - 2 ? 7 : k === heads.length - 1 ? 9 : subW) : [6, 25, 27, 8, 10, 8, 7, 9];
        const fit = (v, len, cap) => len > cap ? '<span style="font-size:' + Math.max(.55, cap / len).toFixed(2) + 'em">' + v + "</span>" : v;
        const th = (h, k) => { const word = Math.max.apply(null, String(h).split("<br>")[0].split(/[\s\-\/+,]+/).map(w => w.length)); return "<th>" + fit(String(h).replace(/([+,])/g, "$1<wbr>"), word, Math.floor(widths[k])) + "</th>"; };
        const blank = (label, v) => "<span>" + label + ": <b>" + esc(v) + "</b></span>";
        const brand = (title, extra) => '<div class="rs-top">' + (logo ? '<img src="' + esc(logo) + '" alt="">' : "") + '<div class="rs-name"><h1>' + esc(school.name || school.schoolName || "") + "</h1>" + (LIVE.contact ? "<p>" + esc(LIVE.contact) + "</p>" : "") + "<h2>" + title + "</h2></div>" + extra + "</div>";
        return '<div class="rs-page pg-break" style="--c:' + color + ";zoom:" + zoom + '">' + brand("Result Sheet " + esc(term) + " " + new Date().getFullYear() + (subject ? " — " + esc(subject) : ""), '<div class="rs-date">' + blank("Date", fmt(iso(new Date()))) + "</div>") +
            '<div class="rs-line rs-fill">' + blank("Class", old || cls) + blank("Attendance Days", i.days) + blank("Teacher", teacher) + "</div>" +
            '<table style="font-size:' + font + 'px"><colgroup>' + widths.map(w => '<col style="width:' + w + '%">').join("") + "</colgroup><thead><tr>" + heads.map(th).join("") + "</tr></thead><tbody>" +
            rows.map(r => '<tr style="height:' + row + 'mm">' + r.map((v, k) => k === 1 || k === 2 ? '<td class="l">' + fit(v, String(v).length, Math.floor(widths[k] * .9)) + "</td>" : "<td>" + v + "</td>").join("") + "</tr>").join("") + "</tbody></table></div>";
    }
    function resultSheet(term, cls) {
        const ro = studentsOf(cls), subs = sheetSubjects(term, cls);
        if (!ro.length || !subs.length) return "";
        const max = subs.map(x => { const p = paperFor(term, cls, "", x) || termPapers(term, cls).find(q => sameSubj(q.subj, x)), r = db.results[p.id]; return +((r && r.total) || p.total) || 0; });
        const sat = !examCls(term, cls) ? ro : ro.filter(s => subs.some(x => { const p = paperFor(term, cls, s.section, x), r = p && db.results[p.id]; return r && r.marks && filledMark(r.marks[s.reg]); }));
        const rows = sat.map((s, n) => {
            let got = 0, any = false;
            const marks = subs.map(x => { const p = paperFor(term, cls, s.section, x), r = p && db.results[p.id], m = r && r.marks ? r.marks[s.reg] : null;
                if (!filledMark(m)) return "";
                any = true; if (isNum(m)) got = r1(got + +m);
                return esc(isAbs(m) ? "A" : m); });
            return [n + 1, esc(s.name), esc(s.father)].concat(marks, ["<b>" + (any ? got : "") + "</b>", ""]);
        });
        return sheetPage(term, cls, "", ["S.No", "Name", "Father Name"].concat(subs.map((x, k) => esc(x) + "<br>" + max[k]), ["Total<br>" + r1(max.reduce((a, b) => a + b, 0)), "Remarks"]), rows);
    }
    const SHEET_CSS = "<style>@page{size:A4 portrait;margin:0}.rs-page{box-sizing:border-box;padding:9mm 7mm;font-family:Arial,sans-serif;color:#111;background:#fff}.rs-top{display:flex;align-items:center;gap:12px;border-bottom:3px solid var(--c);padding-bottom:9px}.rs-top img{width:86px;height:86px;object-fit:contain}.rs-name{flex:1;text-align:left}.doc .rs-page h1{margin:0;font-size:23px;line-height:1.15;color:var(--c);text-transform:uppercase}.rs-name p{margin:3px 0 0;font-size:11px;color:#555}.rs-name h2{margin:6px 0 0}.rs-date{align-self:flex-end;font-size:12px;white-space:nowrap}.rs-line{display:flex;justify-content:space-between;align-items:baseline;gap:10px;font-size:12.5px;margin-top:8px}.rs-name h2{font:italic 700 16px Georgia,serif}.rs-line.rs-fill{margin:10px 0}.rs-fill span{flex:1;display:flex;gap:5px;white-space:nowrap}.rs-fill b{flex:1;border-bottom:1px solid #111;min-height:15px;text-align:center}.doc .rs-page table{table-layout:fixed;width:100%}.doc .rs-page th,.doc .rs-page td{border:1px solid #555;padding:0 3px;text-align:center;line-height:1.1;white-space:nowrap;overflow:hidden}.doc .rs-page td.l{text-align:left}.doc .rs-page th{background:var(--c);color:#fff;white-space:normal;font-size:.9em;padding:4px 1px;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>";
    const sheetDoc = (term, list) => { const pages = list.map(c => resultSheet(term, c)).join(""); return pages ? '<div class="doc">' + SHEET_CSS + pages + "</div>" : ""; };
    const subjectField = subs => field(T("Subject"), '<select id="rc-subj"><option value="*">All subjects (Result Sheet)</option>' + opts(subs, CARD.subj) + "</select>");
    const infoFields = i => field("Teacher", '<input data-info="teacher" value="' + esc(i.teacher || (LIVE.teachers || {})[db.prefs.cls] || "") + '">') + field("Attendance days", '<input data-info="days" inputmode="numeric" value="' + esc(i.days) + '">');
    const IMPORT_BTN = '<button class="ex-btn ghost" id="sh-imp">Import Excel / CSV</button><input type="file" id="sh-file" accept=".xlsx,.xls,.csv" hidden>';
    function bindImport() {
        $("#sh-imp").addEventListener("click", () => $("#sh-file").click());
        $("#sh-file").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; bulkImport(f); });
    }
    function bindSheetInputs() {
        const sj = $("#rc-subj"); if (sj) sj.addEventListener("change", e => { CARD.subj = e.target.value; vCards(); });
        $$("[data-info]").forEach(x => x.addEventListener("change", () => { info(db.prefs.cls)[x.dataset.info] = x.value.trim(); save(); vCards(); }));
    }
    function showSheet() { CARD.tab = "class"; CARD.subj = "*"; if (location.hash === "#cards") vCards(); else location.hash = "#cards"; }
    function vClassSheet(seg, subs) {
        const term = db.prefs.term, all = CARD.all, doc = sheetDoc(term, all ? classNames() : [db.prefs.cls]);
        ROOT().innerHTML = head("award", "Report <span>Cards</span>", "Result sheet of a class with every subject.", tplSel() + '<button class="ex-btn" id="sh-print"' + (doc ? "" : " disabled") + ">Print</button>") + dataBanner() +
            '<div class="ex-panel">' + seg + termClassBar(subjectField(subs) + field("Show", '<select id="sh-all"><option value="">Selected class</option><option value="1"' + (all ? " selected" : "") + ">All classes</option></select>") + (all ? "" : infoFields(info(db.prefs.cls)))) + "</div>" +
            '<div class="ex-panel" style="overflow-x:auto">' + (doc || empty("file-circle-question", "Nothing to show yet", "Create and save a paper for each subject of this exam, and add students to the class.")) + "</div>";
        bindTpl(); bindPrefs(ROOT(), vCards); bindReload(); bindCardTabs(); bindSheetInputs();
        $("#sh-all").addEventListener("change", e => { CARD.all = !!e.target.value; vCards(); });
        $("#sh-print").addEventListener("click", () => printDoc("Result Sheet - " + (all ? "All classes" : db.prefs.cls), doc));
    }

    /* ───────── Result Upload: import a whole result workbook, creating missing papers ───────── */
    const looseName = v => String(v || "").toLowerCase().replace(/[^a-z\u0600-\u06ff]/g, "");
    const shortName = v => looseName(String(v || "").replace(/\b(muhammad|mohammad|m)\b\.?/gi, ""));
    function readTabs(book) {   // every tab that has a Name column and at least one subject column
        const key = v => String(v).toLowerCase().replace(/[^a-z]/g, "");
        const tabs = book.SheetNames.map(tab => {
            const rows = XLSX.utils.sheet_to_json(book.Sheets[tab], { header: 1, raw: false, defval: "" });
            const at = rows.slice(0, 20).findIndex(r => r.some(c => /^(name|studentname)$/.test(key(c))));
            if (at < 0) return null;
            const h = rows[at].map(key), col = re => h.findIndex(x => re.test(x));
            const c = { name: col(/^(name|studentname)$/), father: col(/^fathers?(name)?$|^guardian/), id: col(/^(studentid|id|regno|reg|rollno|roll)$/), max: col(/^(max|maxmarks)$/), cls: col(/^class$/) };
            const data = rows.slice(at + 1).filter(r => String(r[c.name] || "").trim());
            const cols = rows[at].map((label, k) => ({ k, label: String(label).trim() })).filter(x => x.label && Object.values(c).indexOf(x.k) < 0 && !/^(|sno|sr|srno|total|obtained|position|remarks|percentage|grade|result|wdays|days)$/.test(h[x.k]))
                .map(x => { const nums = data.map(r => String(r[x.k]).trim()).filter(isNum).map(Number); return Object.assign(x, { top: nums.length ? Math.max.apply(null, nums) : 0, used: nums.length }); }).filter(x => x.used);
            const fileMax = c.max < 0 ? 0 : Math.max(0, ...data.map(r => +r[c.max] || 0));
            /* no per-subject totals in the file: suggest them from the highest marks and the Max column */
            cols.forEach(x => { x.guess = Math.max(5, Math.ceil(x.top / 5) * 5); });
            const sum = () => cols.reduce((a, x) => a + x.guess, 0);
            if (fileMax && sum() < fileMax) {
                const count = {}; cols.forEach(x => { count[x.guess] = (count[x.guess] || 0) + 1; });
                const usual = +Object.keys(count).sort((a, b) => count[b] - count[a] || b - a)[0];
                cols.forEach(x => { if (x.guess < usual) x.guess = usual; });
            }
            return cols.length ? { tab, c, data, cols, fileMax, head: tab + rows.slice(0, at).join(" ") } : null;
        }).filter(Boolean);
        /* a class with few students gets its totals from a class with the same subjects and file total */
        const total = t => t.cols.reduce((a, x) => a + x.guess, 0);
        tabs.filter(t => t.fileMax && total(t) !== t.fileMax).forEach(t => {
            const like = tabs.find(o => o.fileMax === t.fileMax && total(o) === o.fileMax && o.cols.length === t.cols.length && t.cols.every(x => o.cols.some(y => y.label === x.label && y.guess >= x.top)));
            if (like) t.cols.forEach(x => { x.guess = like.cols.find(y => y.label === x.label).guess; });
        });
        return tabs;
    }
    function findStudent(list, t, r) {
        let hit = list.filter(s => looseName(s.name) === looseName(r[t.c.name]));
        if (!hit.length) hit = list.filter(s => shortName(s.name) === shortName(r[t.c.name]));
        const father = t.c.father >= 0 ? shortName(r[t.c.father]) : "", id = t.c.id >= 0 ? String(r[t.c.id]).trim() : "";
        if (hit.length > 1 && father) hit = hit.filter(s => shortName(s.father) === father);
        if (hit.length > 1 && id) hit = hit.filter(s => s.reg === id || s.roll === id);
        if (hit.length === 1) return hit[0];
        if (hit.length) return null;
        const words = v => String(v || "").toLowerCase().split(/[^a-z]+/).filter(Boolean), full = words(r[t.c.name]);
        const short = list.filter(s => { const w = words(s.name); return w.length > 1 && w.length < full.length && w.every((x, k) => x === full[k]); });
        return short.length === 1 ? short[0] : null;
    }
    const examCls = (term, cls) => { const p = termPapers(term, cls).sort((a, b) => pDate(b).localeCompare(pDate(a)))[0]; return p && /^Exam class: /.test(p.instr || "") ? p.instr.slice(12) : ""; };
    async function bulkImport(file) {
        if (!file) return;
        let tabs;
        try {
            await loadFirst(["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"], () => window.XLSX);
            tabs = readTabs(/\.csv$/i.test(file.name) ? XLSX.read(await file.text(), { type: "string", raw: true }) : XLSX.read(await file.arrayBuffer(), { type: "array" }));
        } catch (e) { return toast("Could not read this file. Check your internet connection and the file.", 1); }
        if (!tabs.length) return toast("No sheet with a Name column and subject marks was found.", 1);
        /* each tab goes to the class where most of its students are now (they may have been promoted since the exam) */
        const use = tabs.filter(t => !/^all\s*students$/i.test(t.tab.trim()) || tabs.length === 1);
        const count = (t, cls) => { const ro = studentsOf(cls); return t.data.filter(r => findStudent(ro, t, r)).length; };
        const now = use.map(t => { const best = classNames().map(c => [count(t, c), +(looseName(c) === looseName(t.tab)), c]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]; return best && best[0] ? best[2] : ""; });
        if (db.prefs.rfilter) now.forEach((c, n) => { if (c !== db.prefs.rfilter) now[n] = ""; });
        const manual = {};
        const title = tKey(file.name + tabs[0].head);
        const found = TERMS.find(t => title.indexOf(tKey(t)) >= 0) || "";
        openModal("<h3>Import results</h3><div class='ex-grid'>" + field("Exam type", '<select id="bi-term">' + opts(TERMS, found, "Choose exam type") + "</select>") +
            "</div><div id='bi-view' style='max-height:55vh;overflow:auto'></div><div class='row'><button class='ex-btn ghost' data-close>Cancel</button><button class='ex-btn ghost' id='bi-save'>Save</button><button class='ex-btn' id='bi-up'>Save and upload result</button></div>", box => {
            let jobs = [];
            const draw = () => {
                const term = $("#bi-term", box).value;
                jobs = use.map((t, n) => {
                    const cls = now[n], ro = cls ? studentsOf(cls) : [], rows = [], missing = [], short = [], used = new Set();
                    t.data.forEach((r, k) => {
                        if (!t.cols.some(x => isNum(String(r[x.k]).trim()))) return;
                        const auto = findStudent(ro, t, r), picked = ro.find(x => x.reg === manual[n + "|" + k]), st = picked || auto;
                        if (st && !used.has(st.reg)) { used.add(st.reg); rows.push({ s: st, r }); if (!picked && shortName(st.name) !== shortName(r[t.c.name])) short.push(r[t.c.name] + " → " + st.name); }
                        if (!auto) missing.push({ k, name: r[t.c.name], reg: manual[n + "|" + k] || "" });
                    });
                    const subs = t.cols.map(x => { const p = term && cls ? paperFor(term, cls, "", x.label) : null; return { x, p, total: p ? +((db.results[p.id] || {}).total || p.total) : x.guess }; });
                    return { t, n, cls, ro, rows, missing, short, subs };
                });
                $("#bi-view", box).innerHTML = jobs.map(j => "<div class='ex-grid'>" + field("Tab “" + esc(j.t.tab) + "” — students are now in", '<select data-tab-cls="' + j.n + '">' + opts(classNames(), j.cls, "Skip this tab") + "</select>") + "</div>" +
                    (!j.cls ? "" : "<p class='ex-modal-p'>" + j.rows.length + " students matched" + (j.t.fileMax ? " · file total " + j.t.fileMax : "") +
                    (j.short.length ? "<br><small>Check these shorter names: " + esc(j.short.join(", ")) + "</small>" : "") +
                    (j.t.fileMax && j.subs.reduce((a, u) => a + u.total, 0) !== j.t.fileMax ? "<br><b style='color:#f59e0b'>Subject totals do not add up to the file total. Please correct them.</b>" : "") + "</p>" +
                    (j.missing.length ? "<div class='ex-grid'>" + j.missing.map(m => field("Who is " + esc(m.name) + "?", '<select data-who="' + j.n + "|" + m.k + '"><option value="">Skip</option>' + j.ro.map(x => '<option value="' + esc(x.reg) + '"' + (x.reg === m.reg ? " selected" : "") + ">" + esc(x.name + (x.father ? " (" + x.father + ")" : "")) + "</option>").join("") + "</select>")).join("") + "</div>" : "") +
                    "<div class='ex-grid'>" + j.subs.map((u, k) => field(esc(u.x.label) + (u.p ? " (paper exists)" : " (new)"), '<input type="number" min="1" max="1000" data-j="' + j.n + '" data-k="' + k + '" value="' + u.total + '"' + (u.p ? " disabled" : "") + ">")).join("") + "</div>")).join("<hr>");
                $$("[data-tab-cls]", box).forEach(e => e.addEventListener("change", () => { const n = e.dataset.tabCls; now[n] = e.value; Object.keys(manual).forEach(k => { if (k.split("|")[0] === n) delete manual[k]; }); draw(); }));
                $$("[data-who]", box).forEach(e => e.addEventListener("change", () => { manual[e.dataset.who] = e.value; draw(); }));
                $$("[data-j]", box).forEach(i => i.addEventListener("input", () => { jobs[i.dataset.j].subs[i.dataset.k].total = +i.value; use[i.dataset.j].cols[i.dataset.k].guess = +i.value; }));
            };
            $("#bi-term", box).addEventListener("change", draw); draw();
            const run = status => {
                const term = $("#bi-term", box).value;
                if (!term) return toast("Choose the exam type.", 1);
                if (!jobs.some(j => j.rows.length)) return toast("No students matched. Choose the class and check the names.", 1);
                const picked = jobs.filter(j => j.rows.length).map(j => j.cls);
                if (new Set(picked).size !== picked.length) return toast("Two tabs are set to the same class. Change or skip one.", 1);
                const low = jobs.filter(j => j.rows.length).flatMap(j => j.subs.filter(u => !u.p && !(u.total >= u.x.top && u.total > 0 && u.total <= 1000)).map(u => j.cls + " " + u.x.label + " (highest mark " + u.x.top + ")"));
                if (low.length) return toast("Fix the total marks for " + low.join(", "), 1);
                let done = 0; const skipped = [];
                jobs.filter(j => j.rows.length).forEach(j => j.subs.forEach(u => {
                    let p = u.p;
                    const old = p && db.results[p.id], marks = {};
                    if (old && old.status === "published") return skipped.push(j.cls + " " + u.x.label);
                    j.rows.forEach(({ s, r }) => { const v = String(r[u.x.k]).trim(); if (isAbs(v) || okMark(v, u.total)) marks[s.reg] = isAbs(v) ? "A" : String(+v); });
                    if (!Object.keys(marks).length) return;
                    if (!p) {
                        p = { id: uid(), term, cls: j.cls, section: "", subj: u.x.label, date: iso(new Date()), total: u.total, at: Date.now(), mins: 90, instr: looseName(j.t.tab) !== looseName(j.cls) && /^\s*(play|pre|nursery|prep|kg|class|grade)/i.test(j.t.tab) ? "Exam class: " + j.t.tab.trim() : "", items: [], sections: [{ type: "Short Questions", attempt: 0, marks: u.total, questions: [{ text: "Written paper (marks only)", opts: [] }] }] };
                        p.title = p.instr ? p.subj + " — " + term + " (" + p.instr.slice(12) + ")" : defTitle(p); db.papers.unshift(p); pend("PUT", "/papers/" + p.id, p);
                    }
                    const res = { total: u.total, marks: Object.assign({}, (old || {}).marks, marks), status };
                    db.results[p.id] = Object.assign({ at: Date.now() }, res); pend("PUT", "/results/" + p.id, res); done++;
                }));
                db.prefs.term = term; db.prefs.rterm = term; save(); closeModal(); vResults();
                toast(done + " subject results " + (status === "published" ? "uploaded" : "saved") + (skipped.length ? ". Already uploaded, not changed: " + skipped.join(", ") : "") + ".", !done);
            };
            $("#bi-save", box).addEventListener("click", () => run("draft"));
            $("#bi-up", box).addEventListener("click", () => run("published"));
        });
    }

    /* ───────── Excel / CSV import: finds class, term, subject columns and students ───────── */
    async function smartImport(file, only) {   // only = the paper open in the marks sheet
        if (!file) return;
        let book;
        try {
            await loadFirst(["https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"], () => window.XLSX);
            book = /\.csv$/i.test(file.name) ? XLSX.read(await file.text(), { type: "string", raw: true }) : XLSX.read(await file.arrayBuffer(), { type: "array" });
        } catch (e) { return toast("Could not read this file. Check your internet connection and the file.", 1); }
        const plain = v => String(v || "").toLowerCase().replace(/[^a-z\u0600-\u06ff ]/g, " ").replace(/\b(muhammad|mohammad|m)\b/g, " ").replace(/\s+/g, "");
        const jobs = [], notes = [];
        book.SheetNames.forEach(tab => {
            const rows = XLSX.utils.sheet_to_json(book.Sheets[tab], { header: 1, raw: false, defval: "" });
            const key = v => String(v).toLowerCase().replace(/[^a-z]/g, "");
            const at = rows.slice(0, 20).findIndex(r => r.some(c => /^(name|studentname|student|rollno|roll|regno)$/.test(key(c))));
            if (at < 0) return notes.push(tab + ": no Name, Roll No or Reg No heading found");
            const h = rows[at].map(key), col = re => h.findIndex(x => re.test(x));
            const c = { name: col(/^(name|studentname|student)$/), father: col(/^(father|fathername|guardian|fatherguardian)$/), roll: col(/^roll(no)?$/), reg: col(/^reg(no)?$/) };
            const title = tKey(file.name + tab + rows.slice(0, at).join(""));
            const term = only ? only.term : TERMS.find(t => title.indexOf(tKey(t)) >= 0) || db.prefs.term;
            const find = (cls, r) => {
                const list = only ? sheetRows() : studentsOf(cls);
                if (c.reg >= 0 && r[c.reg]) return list.find(s => s.reg.toLowerCase() === String(r[c.reg]).trim().toLowerCase());
                let hit = [];
                if (c.name >= 0) {
                    hit = list.filter(s => plain(s.name) === plain(r[c.name]));
                    if (hit.length > 1 && c.father >= 0) hit = hit.filter(s => plain(s.father) === plain(r[c.father]));
                } else if (c.roll >= 0) hit = list.filter(s => s.roll && s.roll === String(r[c.roll]).trim());
                return hit.length === 1 ? hit[0] : null;
            };
            const data = rows.slice(at + 1).filter(r => String(r[c.name >= 0 ? c.name : c.reg >= 0 ? c.reg : c.roll] || "").trim());
            const score = cls => data.filter(r => find(cls, r)).length;
            const cls = only ? only.cls : classNames().slice().sort((a, b) => score(b) - score(a))[0];
            if (!cls || !score(cls)) return notes.push(tab + ": no students matched");
            const cols = [];
            rows[at].forEach((label, k) => {
                if (Object.values(c).indexOf(k) >= 0 || !String(label).trim()) return;
                const name = String(label).replace(/[\d()\/]+\s*$/, "").trim();
                const p = only ? (subjKey(name) === subjKey(only.subj) || /^(marks?|obtained|score)/.test(h[k]) ? only : null) : paperFor(term, cls, "", name) || sheetSubjects(term, cls).map(x => subjKey(x) === subjKey(name) && termPapers(term, cls).find(p => sameSubj(p.subj, x))).find(Boolean);
                if (p) cols.push({ k, subj: p.subj });
                else if (!/^(sno|sr|srno|total|position|remarks|percentage|grade|result)$/.test(h[k])) notes.push("Column “" + label + "” skipped (no " + (only ? "match for " + only.subj : term + " paper for " + cls) + ")");
            });
            if (!cols.length) return notes.push(tab + ": no subject columns matched");
            const marks = {};
            let matched = 0;
            data.forEach(r => {
                const s = find(cls, r);
                if (!s) return notes.push("Student not matched: " + (r[c.name >= 0 ? c.name : c.reg >= 0 ? c.reg : c.roll]));
                matched++;
                cols.forEach(({ k, subj }) => {
                    const v = String(r[k]).trim(), p = only || paperFor(term, cls, s.section, subj);
                    if (v === "" || !p) return;
                    const old = db.results[p.id], total = only ? RS.total : +((old && old.total) || p.total);
                    if (!only && old && old.status === "published") return notes.push(subj + " is already uploaded. Unpublish it to change marks.");
                    if (!(isAbs(v) || okMark(v, total))) return notes.push(s.name + ", " + subj + ": “" + v + "” is not a valid mark out of " + total);
                    (marks[p.id] = marks[p.id] || { total, subj, m: {} }).m[s.reg] = isAbs(v) ? "A" : String(+v);
                });
            });
            jobs.push({ cls, term, marks, matched, subs: cols.map(x => x.subj) });
        });
        const uniq = Array.from(new Set(notes));
        openModal("<h3>Check before importing</h3>" + jobs.map(j => "<p class='ex-modal-p'><b>" + esc(j.cls) + " · " + esc(j.term) + "</b><br>" + j.matched + " students matched<br>Subjects: " + esc(j.subs.join(", ") || "none") + "</p>").join("") +
            (uniq.length ? "<ul style='max-height:180px;overflow:auto;font-size:13px'>" + uniq.map(n => "<li>" + esc(n) + "</li>").join("") + "</ul>" : "") +
            "<div class='row'><button class='ex-btn ghost' data-close>Cancel</button>" + (!jobs.length ? "" : only ? "<button class='ex-btn' id='imp-go'>Fill in marks</button>" : "<button class='ex-btn ghost' id='imp-go'>Save</button><button class='ex-btn' id='imp-up'>Save and upload result</button>") + "</div>", box => {
            const go = $("#imp-go", box); if (!go) return;
            const run = status => {
                jobs.forEach(j => {
                    Object.keys(j.marks).forEach(id => {
                        const x = j.marks[id];
                        if (only) { Object.assign(RS.marks, x.m); RS.dirty = true; return; }
                        const marks = Object.assign({}, (db.results[id] || {}).marks, x.m);
                        db.results[id] = { total: x.total, marks, status, at: Date.now() };
                        pend("PUT", "/results/" + id, { total: x.total, marks, status });
                    });
                });
                save(); closeModal();
                if (only) { RS.tab = "manual"; vSheet(only.id); toast("Marks filled in. Press Save to keep them."); }
                else { db.prefs.term = jobs[0].term; db.prefs.cls = jobs[0].cls; save(); showSheet(); toast(status === "published" ? "Results uploaded." : "Marks saved."); }
            };
            go.addEventListener("click", () => run("draft"));
            const up = $("#imp-up", box); if (up) up.addEventListener("click", () => run("published"));
        });
    }

    /* ───────── the screen ───────── */
    function vCards() {
        ensurePrefs();
        const term = db.prefs.term, cls = db.prefs.cls, isClass = CARD.tab !== "student";
        const seg = '<div class="ex-seg">' + [["class", T("Class Results")], ["student", T("Student Report Card")]].map(x => '<button type="button" data-ctab="' + x[0] + '" class="' + (CARD.tab === x[0] ? "on" : "") + '">' + x[1] + "</button>").join("") + "</div>";
        if (isClass) {
            const subs = subjectsOfTerm(term, cls);
            if (CARD.subj !== "*" && !subs.some(x => sameSubj(x, CARD.subj))) CARD.subj = "*";
            if (CARD.subj === "*") return vClassSheet(seg, subs);
            const papers = termPapers(term, cls).filter(p => sameSubj(p.subj, CARD.subj)).sort((a, b) => String(a.section || "").localeCompare(String(b.section || "")) || pDate(a).localeCompare(pDate(b)));
            ROOT().innerHTML = head("award", "Report <span>Cards</span>", T("Pick the exam, class and subject to see every student's marks."),
                tplSel() + '<button class="ex-btn ghost" id="rc-share"' + (papers.length ? "" : " disabled") + '><i class="fas fa-share-nodes"></i> ' + T("Share picture") + '</button><button class="ex-btn" id="rc-print"' + (papers.length ? "" : " disabled") + '><i class="fas fa-print"></i> ' + T("Print") + "</button>") + dataBanner() +
                '<div class="ex-panel">' + seg + termClassBar(subjectField(subs) + infoFields(info(cls))) + "</div>" +
                (!subs.length ? '<div class="ex-panel">' + empty("file-circle-question", T("No papers for this exam"), "No " + esc(T(term)) + " paper has been made for " + esc(cls) + " yet. Create one in " + link("#paper", T("Paper Generation")) + ".") + "</div>"
                    : papers.map(subjectScreen).join("") + '<details class="ex-panel"><summary>' + T("Preview printed sheet") + '</summary><div class="ex-cards">' + subjectDoc(papers) + "</div></details>");
            bindTpl();
            bindPrefs(ROOT(), vCards); bindReload(); bindCardTabs(); bindSheetInputs();
            const name = (CARD.subj + "-" + cls + "-" + term).replace(/\s+/g, "-");
            $("#rc-print").addEventListener("click", () => papers.length && printDoc(CARD.subj + " — " + cls, subjectDoc(papers)));
            $("#rc-share").addEventListener("click", () => papers.length && shareDoc(CARD.subj + " — " + cls, subjectDoc(papers), "result-" + name));
            return;
        }
        /* student report card */
        const ro = studentsOf(cls);
        if (!ro.some(s => s.reg === CARD.reg)) CARD.reg = "";
        ROOT().innerHTML = head("award", "Report <span>Cards</span>", T("Search a student to build the report card for the whole term."),
            tplSel() + '<button class="ex-btn ghost" id="rc-all"><i class="fas fa-layer-group"></i> ' + T("Print all cards") + '</button><button class="ex-btn ghost" id="rc-share" disabled><i class="fas fa-share-nodes"></i> ' + T("Share picture") + '</button><button class="ex-btn" id="rc-print" disabled><i class="fas fa-print"></i> ' + T("Print card") + "</button>") + dataBanner() +
            '<div class="ex-panel">' + seg + termClassBar(field(T("Search student"), '<input type="search" id="rc-q" placeholder="' + esc(T("Name, roll no or reg no")) + '" value="' + esc(CARD.q) + '" autocomplete="off">')) + "</div>" +
            (!ro.length ? '<div class="ex-panel">' + empty("user-slash", T("No students in this class"), T("Add students in Student Management.")) + "</div>" :
                '<div class="ex-panel"><h3><i class="fas fa-user-graduate"></i> ' + T("Students") + ' <small id="rc-count"></small></h3><div class="ex-stulist" id="rc-found"></div></div><div id="rc-card"></div>');
        bindPrefs(ROOT(), vCards); bindReload(); bindCardTabs(); bindTpl();
        let CC = classCards(ro, term);
        const drawFound = () => {
            const box = $("#rc-found"); if (!box) return;
            const q = CARD.q.trim().toLowerCase();
            const hit = ro.filter(s => !q || [s.name, s.roll, s.reg, s.father].some(v => String(v || "").toLowerCase().indexOf(q) >= 0));
            $("#rc-count").textContent = hit.length + " / " + ro.length;
            box.innerHTML = hit.length ? hit.slice(0, 120).map(s => {
                const c = CC.cards[s.reg], n = c.subs.length;
                return '<button type="button" class="ex-stu' + (s.reg === CARD.reg ? " on" : "") + '" data-stu="' + esc(s.reg) + '"><b>' + esc(s.name) + "</b><small>" + esc((s.roll ? T("Roll") + " " + s.roll + " · " : "") + (s.father || s.reg)) + '</small><span class="ex-chip ' + (n ? "ok" : "") + '">' + n + " " + (n === 1 ? T("paper") : T("papers")) + "</span></button>";
            }).join("") : '<p class="ex-note">' + T("No student matches that search.") + "</p>";
            $$("[data-stu]", box).forEach(b => b.addEventListener("click", () => { CARD.reg = b.dataset.stu; drawFound(); drawCard(); const c = $("#rc-card"); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: "smooth", block: "start" }); }));
        };
        const drawCard = () => {
            const box = $("#rc-card"), st = ro.find(s => s.reg === CARD.reg), pr = $("#rc-print"), sh = $("#rc-share");
            if (!box) return;
            if (!st) { pr.disabled = sh.disabled = true; box.innerHTML = '<div class="ex-panel">' + empty("magnifying-glass", T("Choose a student"), T("Search by name above and tap a student to see their papers and report card.")) + "</div>"; return; }
            const d = CC.cards[st.reg], custom = !!CARD.pick[pickKey(st, term)];
            const others = {}; db.papers.forEach(p => { const r = db.results[p.id]; if (!sameTerm(p.term, term) && r && r.marks && filledMark(r.marks[st.reg])) others[p.term] = (others[p.term] || 0) + 1; });
            const otherTxt = Object.keys(others).map(t => esc(T(t)) + " (" + others[t] + ")").join(", ");
            pr.disabled = sh.disabled = !d.subs.length;
            box.innerHTML = '<div class="ex-panel"><h3><i class="fas fa-file-lines"></i> ' + esc(st.name) + " · " + esc(T(term)) + " " + T("papers") + ' <small>' + d.ids.size + " " + T("on the card") + "</small>" + (custom ? '<span class="ex-spacer"><button type="button" class="ex-btn sm ghost" id="rc-reset"><i class="fas fa-rotate-left"></i> ' + T("Reset") + "</button></span>" : "") + "</h3>" +
                (d.list.length ? '<div class="ex-tablewrap"><table class="ex-table"><thead><tr><th>' + T("On card") + "</th><th>" + T("Subject") + "</th><th>" + T("Paper") + "</th><th>" + T("Date") + "</th><th>" + T("Marks") + "</th><th>" + T("Status") + "</th></tr></thead><tbody>" +
                    d.list.map(e => '<tr><td><input type="checkbox" data-inc="' + esc(e.p.id) + '"' + (d.ids.has(e.p.id) ? " checked" : "") + (e.why ? " disabled" : "") + ' aria-label="' + esc(T("Include") + " " + e.p.subj) + '"></td><td><b>' + esc(e.p.subj) + "</b>" + (e.p.section ? ' <small class="muted">(' + esc(e.p.section) + ")</small>" : "") + "</td><td>" + esc(e.p.title) + "</td><td>" + fmt(e.p.date) + "</td><td>" +
                        (e.m === "" ? '<span class="muted">—</span>' : (isAbs(e.m) ? '<span class="ex-chip warn">' + T("Absent") + "</span>" : "<b>" + esc(e.m) + "</b>") + ' <span class="muted">/ ' + SSX.esc(e.r.total) + "</span>") + "</td><td>" +
                        (e.why ? '<span class="ex-chip ' + (e.r ? "warn" : "") + '">' + e.why + "</span>" + (e.r && e.r.status !== "published" ? " " + link("#results/" + e.p.id, T("Open")) : "") : d.ids.has(e.p.id) ? '<span class="ex-chip ok">' + T("On card") + "</span>" : '<span class="ex-chip">' + T("Another paper of this subject is used") + "</span>") + "</td></tr>").join("") + "</tbody></table></div>"
                    : empty("file-circle-question", "No " + esc(T(term)) + " papers for " + esc(clsLabel(st.cls, st.section)), T("Only papers of the selected exam are added to this report card."))) +
                (otherTxt ? '<p class="ex-note"><i class="fas fa-circle-info"></i> ' + T("This student also has marks in other exams:") + " " + otherTxt + ". " + T("Change Exam / Term above to make that card.") + "</p>" : "") + "</div>" +
                (d.subs.length ? '<div class="ex-cards doc">' + cardHtml(st, d, CC.pos[st.reg], CC.count, term) + "</div>"
                    : '<div class="ex-panel">' + empty("award", T("Nothing on the card yet"), T("Publish this student's papers for the selected exam in") + " " + link("#results", T("Result Upload")) + ".") + "</div>");
            $$("[data-inc]", box).forEach(i => i.addEventListener("change", () => {
                const e = d.list.find(x => x.p.id === i.dataset.inc); if (!e) return;
                let ids = Array.from(d.ids);
                if (i.checked) ids = ids.filter(id => { const o = d.list.find(x => x.p.id === id); return !o || !sameSubj(o.p.subj, e.p.subj); }).concat([e.p.id]);   // one paper per subject
                else ids = ids.filter(id => id !== e.p.id);
                CARD.pick[pickKey(st, term)] = ids; CC = classCards(ro, term); drawFound(); drawCard();
            }));
            const rs = $("#rc-reset"); if (rs) rs.addEventListener("click", () => { delete CARD.pick[pickKey(st, term)]; CC = classCards(ro, term); drawFound(); drawCard(); });
        };
        if (ro.length) { drawFound(); drawCard(); }
        const q = $("#rc-q"); if (q) q.addEventListener("input", () => { CARD.q = q.value; drawFound(); });
        const one = () => { const st = ro.find(s => s.reg === CARD.reg); return st && CC.cards[st.reg].subs.length ? st : null; };
        $("#rc-print").addEventListener("click", () => { const st = one(); if (st) printDoc("Report Card — " + st.name, '<div class="doc">' + SHEET_CSS + cardHtml(st, CC.cards[st.reg], CC.pos[st.reg], CC.count, term) + "</div>"); });
        $("#rc-share").addEventListener("click", () => { const st = one(); if (st) shareDoc("Report Card — " + st.name, '<div class="doc">' + SHEET_CSS + cardHtml(st, CC.cards[st.reg], CC.pos[st.reg], CC.count, term) + "</div>", ("report-card-" + st.name + "-" + term).replace(/\s+/g, "-"), { text: st.name + " — " + T(term) + " " + T("Result Card") }); });
        $("#rc-all").addEventListener("click", () => {
            const list = ro.filter(s => CC.cards[s.reg].subs.length);
            if (!list.length) return toast(T("No student has published papers for this exam yet."), 1);
            printDoc("Report Cards — " + cls, '<div class="doc">' + SHEET_CSS + list.map(s => cardHtml(s, CC.cards[s.reg], CC.pos[s.reg], CC.count, term)).join("") + "</div>");
        });
    }
    function bindCardTabs() {
        const a = $(".ex-title .ex-actions"), p = $(".ex-panel", ROOT());
        if (a && p) { $$("i", a).forEach(x => x.remove()); a.style.cssText = "display:flex;flex-wrap:wrap;gap:10px;justify-content:flex-end;margin:0 0 14px"; p.after(a); }
        $$("[data-ctab]").forEach(b => b.addEventListener("click", () => { CARD.tab = b.dataset.ctab; vCards(); })); }

    /* ============================================================
       RESULT ANALYSIS
       ============================================================ */
    function vAnalysis() {
        ensurePrefs();
        const data = termData(db.prefs.term, db.prefs.cls), ro = studentsOf(db.prefs.cls), per = [], stu = {}, dist = {};
        SCALE.forEach(g => { dist[g.grade] = 0; });
        const counted = {};
        data.slice().sort((a, b) => b.r.at - a.r.at).forEach(({ p, r }) => {
            const ms = ro.filter(s => !counted[s.reg + "|" + p.subj.toLowerCase()] && r.marks[s.reg] != null && isNum(r.marks[s.reg]) && +r.marks[s.reg] <= r.total).map(s => ({ reg: s.reg, name: s.name, m: +r.marks[s.reg] }));
            ms.forEach(x => { counted[x.reg + "|" + p.subj.toLowerCase()] = 1; });
            if (!ms.length) return;
            const avg = ms.reduce((a, b) => a + b.m, 0) / ms.length / r.total * 100, pass = ms.filter(x => isPass(x.m / r.total * 100)).length;
            per.push({ s: p.subj + (p.section ? " (" + p.section + ")" : ""), avg, pass: Math.round(pass / ms.length * 100) });
            ms.forEach(x => { const pc = x.m / r.total * 100; dist[gradeOf(pc).grade]++; const o = stu[x.reg] || (stu[x.reg] = { name: x.name, got: 0, out: 0, fails: [] }); o.got += x.m; o.out += r.total; if (!isPass(pc)) o.fails.push(p.subj); });
        });
        const list = Object.values(stu).map(o => Object.assign(o, { pct: o.got / o.out * 100 })).sort((a, b) => b.pct - a.pct);
        const needs = list.filter(o => o.fails.length).sort((a, b) => b.fails.length - a.fails.length).slice(0, 6);
        const maxD = Math.max.apply(null, Object.values(dist).concat([1])), overall = per.length ? per.reduce((a, b) => a + b.avg, 0) / per.length : 0;
        ROOT().innerHTML = head("chart-column", "Result <span>Analysis</span>", T("How the class performed, subject by subject."),
            '<button class="ex-btn ghost" id="an-share"' + (per.length ? "" : " disabled") + '><i class="fas fa-share-nodes"></i> Share picture</button><button class="ex-btn" id="an-print"' + (per.length ? "" : " disabled") + '><i class="fas fa-print"></i> Print</button>') + dataBanner() + '<div class="ex-panel">' + termClassBar() + "</div>" +
            (!per.length ? '<div class="ex-panel">' + empty("chart-simple", T("Nothing to analyse yet"), "Publish results for " + esc(db.prefs.cls) + " · " + esc(db.prefs.term) + " in " + link("#results", T("Result Upload")) + " first.") + "</div>" :
                '<section class="quick-stats-strip">' + stat("icon-students", "book", per.length, T("Subjects Uploaded")) + stat("icon-staff", "users", list.length, T("Students Marked")) + stat("icon-present-students", "percent", overall.toFixed(1) + "%", T("Class Average")) + stat("icon-present-staff", "triangle-exclamation", needs.length, T("Need Attention")) + "</section>" +
                '<div class="ex-two"><div class="ex-panel"><h3><i class="fas fa-book-open"></i> Subject Averages</h3><div class="ex-bars">' + per.map(p => '<div class="ex-bar"><span class="lbl">' + esc(p.s) + '</span><div class="trk"><div class="fil ' + (p.avg < 50 ? "low" : p.avg < 65 ? "mid" : "") + '" style="width:' + p.avg.toFixed(0) + '%"></div></div><span class="val">' + p.avg.toFixed(0) + "%</span></div>").join("") + "</div></div>" +
                '<div class="ex-panel"><h3><i class="fas fa-chart-simple"></i> Grade Distribution</h3><div class="ex-cols">' + Object.keys(dist).map(g => '<div class="ex-colbar"><b>' + dist[g] + '</b><i style="height:' + Math.round(dist[g] / maxD * 100) + '%"></i>' + g + "</div>").join("") + "</div></div></div>" +
                '<div class="ex-two"><div class="ex-panel"><h3><i class="fas fa-trophy"></i> Top Performers</h3><div class="ex-tablewrap"><table class="ex-table" style="min-width:0"><tbody>' + list.slice(0, 5).map((o, i) => "<tr><td><b>" + (i + 1) + "</b></td><td>" + esc(o.name) + "</td><td style='text-align:right'><span class='ex-chip ok'>" + o.pct.toFixed(1) + "%</span></td></tr>").join("") + "</tbody></table></div></div>" +
                '<div class="ex-panel"><h3><i class="fas fa-triangle-exclamation"></i> Needs Attention</h3>' + (needs.length ? '<div class="ex-tablewrap"><table class="ex-table" style="min-width:0"><tbody>' + needs.map(o => "<tr><td>" + esc(o.name) + "</td><td class='muted'>" + esc(o.fails.join(", ")) + "</td><td style='text-align:right'><span class='ex-chip bad'>" + o.fails.length + " failed</span></td></tr>").join("") + "</tbody></table></div>" : empty("circle-check", "No failures", "Every student cleared the pass mark.")) + "</div></div>");
        bindPrefs(ROOT(), vAnalysis); bindReload();
        const anDoc = () => '<div class="doc" data-a4>' + docHead("Result Analysis — " + esc(T(db.prefs.term))) +
            '<div class="meta"><span>' + T("Class") + ": " + esc(db.prefs.cls) + "</span><span>" + T("Subjects Uploaded") + ": " + per.length + "</span><span>" + T("Students Marked") + ": " + list.length + "</span><span>" + T("Class Average") + ": " + overall.toFixed(1) + "%</span></div>" +
            '<h2 class="cls">Subject Averages</h2><table><thead><tr><th>' + T("Subject") + '</th><th class="c">' + T("Average") + '</th><th class="c">Pass rate</th></tr></thead><tbody>' + per.map(p => "<tr><td>" + esc(p.s) + '</td><td class="c">' + p.avg.toFixed(1) + '%</td><td class="c">' + p.pass + "%</td></tr>").join("") + "</tbody></table>" +
            '<h2 class="cls">Grade Distribution</h2><table><thead><tr>' + Object.keys(dist).map(g => '<th class="c">' + esc(g) + "</th>").join("") + "</tr></thead><tbody><tr>" + Object.keys(dist).map(g => '<td class="c">' + dist[g] + "</td>").join("") + "</tr></tbody></table>" +
            '<h2 class="cls">Top Performers</h2><table><thead><tr><th class="c">#</th><th>' + T("Student") + '</th><th class="c">%</th></tr></thead><tbody>' + list.slice(0, 10).map((o, i) => '<tr><td class="c">' + (i + 1) + "</td><td>" + esc(o.name) + '</td><td class="c">' + o.pct.toFixed(1) + "</td></tr>").join("") + "</tbody></table>" +
            (needs.length ? '<h2 class="cls">Needs Attention</h2><table><thead><tr><th>' + T("Student") + "</th><th>Failed subjects</th></tr></thead><tbody>" + needs.map(o => "<tr><td>" + esc(o.name) + "</td><td>" + esc(o.fails.join(", ")) + "</td></tr>").join("") + "</tbody></table>" : "") + "</div>";
        const fn = "analysis-" + db.prefs.cls + "-" + db.prefs.term;
        const ap = $("#an-print"); if (ap) ap.addEventListener("click", () => per.length && printDoc("Result Analysis — " + db.prefs.cls, anDoc(), fn));
        const as = $("#an-share"); if (as) as.addEventListener("click", () => per.length && shareDoc("Result Analysis — " + db.prefs.cls, anDoc(), fn));
    }


    /* ============================================================
       GRADING SCHEME  (grade scale with a Pass/Fail setting per grade, saved in db.grading)
       ============================================================ */
    let GS = null;   // working copy while the page is open
    const cleanNum = v => { const n = +v; return Math.round(n * 100) / 100; };
    function gsRows(scale) {   // numeric rows, highest first (for ranges / the live test)
        return scale.filter(r => String(r.min).trim() !== "" && isFinite(r.min)).map(r => ({ min: +r.min, grade: String(r.grade).trim(), remark: String(r.remark || "").trim(), pass: r.pass !== false })).sort((a, b) => b.min - a.min);
    }
    function gsRange(i) {
        const m = GS.scale[i].min;
        if (String(m).trim() === "" || !isFinite(m)) return "—";
        const higher = GS.scale.filter(r => String(r.min).trim() !== "" && isFinite(r.min) && +r.min > +m).map(r => +r.min).sort((a, b) => a - b)[0];
        return cleanNum(m) + "% " + (higher == null ? T("and above") : T("to under") + " " + cleanNum(higher) + "%");
    }
    function gsValidate() {
        if (!GS.scale.length) return T("Add at least one grade.");
        const g = {}, m = {};
        for (const r of GS.scale) {
            const name = String(r.grade).trim(), min = String(r.min).trim();
            if (!name) return T("Every row needs a grade name.");
            if (min === "" || !isFinite(min) || +min < 0 || +min > 100) return "Grade " + name + ": 'From %' must be a number between 0 and 100.";
            if (g[name.toLowerCase()]) return "The grade " + name + " is used twice.";
            if (m[+min]) return "Two grades start at " + (+min) + "%. Each grade needs its own starting percentage.";
            g[name.toLowerCase()] = 1; m[+min] = 1;
        }
        if (!m[0]) return T("One grade must start at 0% so every mark gets a grade (normally the fail grade).");
        if (!GS.scale.some(r => r.pass !== false)) return T("Mark at least one grade as Pass.");
        return "";
    }
    function gsRefresh() {
        $$("[data-rng]").forEach(td => { td.textContent = gsRange(+td.dataset.rng); });
        $$('[data-gs="pass"]').forEach(s => { s.className = "ex-cell ex-gs-res " + (GS.scale[+s.dataset.i].pass !== false ? "ok" : "bad"); });
        const rows = gsRows(GS.scale), names = p => rows.filter(r => r.pass === p).map(r => esc(r.grade || "?")).join(", ") || "none";
        const sum = $("#gs-sum"); if (sum) sum.innerHTML = '<div><span class="ex-chip ok">' + T("Pass") + '</span> ' + names(true) + '</div><div><span class="ex-chip bad">' + T("Fail") + '</span> ' + names(false) + "</div>";
        const out = $("#gs-test-out"), v = $("#gs-test").value.trim();
        if (!out) return;
        if (v === "" || !isFinite(v) || +v < 0 || +v > 100 || !rows.length) { out.innerHTML = '<span class="muted">' + T("Enter a percentage to preview") + '</span>'; return; }
        const hit = rows.find(r => +v >= r.min) || rows[rows.length - 1];
        out.innerHTML = "<b>" + esc(hit.grade || "—") + "</b><span>" + esc(hit.remark) + '</span><span class="ex-chip ' + (hit.pass ? "ok" : "bad") + '">' + (hit.pass ? T("Pass") : T("Fail")) + "</span>";
    }
    function vGrading() {
        GS = { scale: SCALE.map(g => Object.assign({}, g)) };
        drawGrading();
    }
    function drawGrading() {
        const rows = GS.scale.map((r, i) => "<tr><td>" +
            '<input class="ex-cell ex-gs-grade" data-gs="grade" data-i="' + i + '" value="' + esc(r.grade) + '" maxlength="4" autocomplete="off"></td><td>' +
            '<input class="ex-cell ex-gs-min" data-gs="min" data-i="' + i + '" value="' + esc(r.min) + '" inputmode="decimal" autocomplete="off"><span class="ex-gs-pct">%</span></td>' +
            '<td class="muted" data-rng="' + i + '"></td><td><select class="ex-cell ex-gs-res" data-gs="pass" data-i="' + i + '"><option value="pass"' + (r.pass !== false ? " selected" : "") + '>' + T("Pass") + '</option><option value="fail"' + (r.pass === false ? " selected" : "") + '>' + T("Fail") + '</option></select></td><td><input class="ex-cell ex-gs-remark" data-gs="remark" data-i="' + i + '" value="' + esc(r.remark) + '" maxlength="40" autocomplete="off"></td>' +
            '<td class="ex-rowact"><button class="ex-icon-btn del" type="button" data-gs-del="' + i + '" title="Remove grade"><i class="fas fa-trash"></i></button></td></tr>').join("");
        ROOT().innerHTML = head("ranking-star", "Grading <span>Scheme</span>", T("Set the grades and whether each one is a Pass or a Fail."),
            '<button class="ex-btn ghost" id="gs-reset"><i class="fas fa-rotate-left"></i> Reset to default</button><button class="ex-btn" id="gs-save"><i class="fas fa-floppy-disk"></i> Save scheme</button>') +
            '<div class="ex-two"><div class="ex-panel"><h3><i class="fas fa-circle-check"></i> Pass / Fail summary</h3><div class="ex-gs-sum" id="gs-sum"></div>' +
            '<p class="ex-note">' + TV("Choose {pass} or {fail} for each grade below. A student whose mark falls in a Fail grade is marked {fail} on marks sheets, report cards and analysis.", { pass: "<b>" + T("Pass") + "</b>", fail: "<b>" + T("Fail") + "</b>" }) + '</p></div>' +
            '<div class="ex-panel"><h3><i class="fas fa-vial"></i> Try a percentage</h3>' +
            field(T("Percentage"), '<input id="gs-test" inputmode="decimal" autocomplete="off" placeholder="e.g. 76">', "") +
            '<div class="ex-gs-result" id="gs-test-out"></div></div></div>' +
            '<div class="ex-panel"><h3><i class="fas fa-list-ol"></i> ' + T("Grade scale") + ' <small>' + T("highest grade first") + '</small></h3>' +
            '<div class="ex-tablewrap"><table class="ex-table"><thead><tr><th>' + T("Grade") + '</th><th>' + T("From") + '</th><th>' + T("Range") + '</th><th>' + T("Result") + '</th><th>' + T("Remark on report card") + '</th><th></th></tr></thead><tbody id="gs-body">' + rows + "</tbody></table></div>" +
            '<div class="ex-gs-foot"><button class="ex-btn ghost sm" id="gs-add"><i class="fas fa-plus"></i> Add grade</button><span class="ex-note" style="margin:0">One grade must start at <b>0%</b>. Changes apply to all saved marks as soon as you save — no marks are altered.</span></div></div>';
        $$("[data-gs]").forEach(inp => inp.addEventListener("input", () => { GS.scale[+inp.dataset.i][inp.dataset.gs] = inp.dataset.gs === "pass" ? inp.value === "pass" : inp.value; gsRefresh(); }));
        $$("[data-gs-del]").forEach(b => b.addEventListener("click", () => {
            if (GS.scale.length <= 1) { toast(T("Keep at least one grade."), true); return; }
            GS.scale.splice(+b.dataset.gsDel, 1); drawGrading();
        }));
        $("#gs-test").addEventListener("input", gsRefresh);
        $("#gs-add").addEventListener("click", () => { GS.scale.push({ min: "", grade: "", remark: "", pass: true }); drawGrading(); const l = $$("[data-gs=grade]"); if (l.length) l[l.length - 1].focus(); });
        $("#gs-save").addEventListener("click", () => {
            const err = gsValidate(); if (err) { toast(err, true); return; }
            db.grading = { scale: GS.scale.map(r => ({ min: +r.min, grade: String(r.grade).trim(), remark: String(r.remark || "").trim(), pass: r.pass !== false })).sort((a, b) => b.min - a.min) };
            applyGrading(); save(); pend("PUT", "/grading", db.grading); toast(T("Grading scheme saved")); vGrading();
        });
        $("#gs-reset").addEventListener("click", () => confirmBox(T("Reset grading scheme?"), T("The grade scale goes back to the default (A+ to F, with only F as a Fail). Saved marks are not changed."), T("Reset"), () => {
            delete db.grading; applyGrading(); save(); pend("DELETE", "/grading"); toast(T("Grading scheme reset to default")); vGrading();
        }));
        gsRefresh();
    }

    /* ============================================================
       SEND TO PARENTS — nothing reaches a parent until the admin sends it.
       Flow:   #parents            recently marked papers (newest first)
               #parents/<paperId>  one paper: class, term, subject and students fill in
                                   automatically; pick students and send.
       The server keeps, per student + session + term, ONE record that holds every subject
       sent so far, and a send REPLACES that record. So sending one paper always merges the
       new subject into what the parent already sees (see sendPaper / withdrawPaper below).
       States per student:  not sent · sent · held back (parent never sees it).
       ============================================================ */
    const SRV = {};                                   // "session|term-key" -> { map:{regNo:row}|null, err, p }
    const PS = { pid: "", sel: null, busy: false };   // selection on the open paper screen
    const termKey = t => String(t || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const sessionBase = () => { const d = new Date(); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };
    const sessionOptions = () => { const b = sessionBase(); return [b - 1, b, b + 1].map(y => y + "-" + (y + 1)); };
    function psSess() { if (!/^\d{4}-\d{4}$/.test(db.prefs.psess || "")) db.prefs.psess = sessionOptions()[1]; return db.prefs.psess; }
    const sk = (sess, term) => sess + "|" + termKey(term);
    const hasMark = v => v != null && String(v).trim() !== "";
    const sameName = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
    const sameSub = (a, b) => !!a && !!b && Math.abs(a.total - b.total) < 1e-9 && Math.abs(a.obtained - b.obtained) < 1e-9 && !!a.absent === !!b.absent;
    const cleanSub = x => { const o = { name: x.name, total: x.total, obtained: x.obtained }; if (x.absent) o.absent = true; return o; };

    async function parentCall(method, path, body) {
        const token = sessionStorage.getItem("softschool_api_token") || "";
        const r = await fetch(API_ORIGIN + "/api/parent-admin" + path, {
            method, headers: Object.assign({ Accept: "application/json", Authorization: "Bearer " + token }, body !== undefined ? { "Content-Type": "application/json" } : {}),
            body: body !== undefined ? JSON.stringify(body) : undefined
        });
        let j = null; try { j = await r.json(); } catch (e) { /* no body */ }
        if (!r.ok) throw new Error(r.status === 404 ? T("The server does not have the parent-results service yet (HTTP 404).") : r.status === 401 ? T("Your session expired — log in again.") : (j && (j.error || j.message)) || "HTTP " + r.status);
        return j;
    }
    /* what the server already holds for one session + term (cached; force = ask again) */
    function loadTerm(sess, term, force) {
        const k = sk(sess, term), e = SRV[k] || (SRV[k] = { map: null, err: "", p: null });
        if (e.p && !force) return e.p;
        const p = parentCall("GET", "/results?session=" + encodeURIComponent(sess) + "&term=" + encodeURIComponent(termKey(term)))
            .then(list => { const m = {}; (Array.isArray(list) ? list : []).forEach(x => { m[x.regNo] = x; }); e.map = m; e.err = ""; })
            .catch(err => { e.map = null; e.err = err.message || T("Could not load the status."); })
            .then(() => { if (e.p === p) e.p = null; return e; });
        e.p = p; return p;
    }
    const srvOf = (sess, term) => SRV[sk(sess, term)] || { map: null, err: "", p: null };

    /* papers that really have marks, newest first */
    function markedPapers() {
        return markedFirst(db.papers.filter(p => { const r = db.results[p.id]; return r && r.marks && Object.keys(r.marks).some(k => hasMark(r.marks[k])); }));
    }
    /* one row per student of the paper's class/section, with what the parent sees for THIS subject */
    function paperRows(p, sess) {
        const r = db.results[p.id], map = srvOf(sess, p.term).map;
        return studentsOf(p.cls, p.section).map(s => {
            const m = r.marks[s.reg], absent = hasMark(m) && isAbs(m);
            const has = hasMark(m) && (absent || (isNum(m) && +m >= 0 && +m <= r.total));
            const sub = !has ? null : absent ? { name: p.subj, total: r.total, obtained: 0, absent: true } : { name: p.subj, total: r.total, obtained: +m };
            const sv = map ? map[s.reg] || null : null;
            let state = "none";                                   // none · sent · changed · held · nomarks
            if (!has) state = "nomarks";
            else if (sv && sv.state === "held") state = "held";
            else if (sv && sv.state === "sent") { const ex = (sv.subjects || []).find(x => sameName(x.name, p.subj)); state = !ex ? "none" : sameSub(ex, sub) ? "sent" : "changed"; }
            return { s, m, has, absent, sub, sv, state, pct: has && !absent ? +m / r.total * 100 : null };
        });
    }
    function tally(rows) {
        const n = st => rows.filter(x => x.state === st).length, none = n("none"), changed = n("changed");
        return { all: rows.length, marked: rows.filter(x => x.has).length, sent: n("sent"), held: n("held"), none, changed, todo: none + changed };
    }
    function psSummary(p, sess) {
        const r = db.results[p.id], e = srvOf(sess, p.term), rows = paperRows(p, sess), t = tally(rows), pub = r.status === "published", loaded = !!e.map;
        let st = "todo";
        if (!pub) st = "draft"; else if (e.err) st = "error"; else if (!loaded) st = "loading"; else if (!t.marked) st = "empty"; else if (t.todo) st = "todo"; else if (t.sent) st = "done"; else st = "held";
        return { p, r, pub, rows, t, st, of: studentsOf(p.cls, p.section).length };
    }
    const whenOf = x => { const d = x.sv && new Date(x.sv.updatedAt); return d && !isNaN(d) ? " · " + fmt(iso(d)) : ""; };
    function rowChip(x, loaded) {
        if (x.state === "nomarks") return '<span class="ex-chip">No marks</span>';
        if (!loaded) return '<span class="ex-chip">…</span>';
        if (x.state === "held") return '<span class="ex-chip bad"><i class="fas fa-hand"></i> ' + T("Held back") + '</span>';
        if (x.state === "sent") return '<span class="ex-chip ok"><i class="fas fa-check"></i> Sent' + whenOf(x) + "</span>";
        if (x.state === "changed") return '<span class="ex-chip warn" title="The marks changed after you sent them. Send again to update the parent.">Marks changed · resend</span>';
        return '<span class="ex-chip info">Not sent</span>';
    }

    /* ───────── screen 1: recently marked papers ───────── */
    function vParents(id) { return id ? vSendPaper(id) : vSendList(); }
    function vSendList() {
        const tok = VIEW, sess = psSess(), fc = db.prefs.pcls || "", marked = markedPapers().filter(p => !fc || p.cls === fc);
        const sessList = sessionOptions(); if (sessList.indexOf(sess) < 0) sessList.push(sess);
        ROOT().innerHTML = head("people-roof", "Send to <span>Parents</span>", T("Open a recently marked paper — its class, term and students fill in automatically."),
            '<a class="ex-btn ghost" href="#results"><i class="fas fa-file-arrow-up"></i> Result Upload</a>') + dataBanner() +
            '<div class="ex-panel ex-fbar"><div class="ex-grid">' + field(T("Session"), '<select id="ps-sess">' + opts(sessList.sort(), sess) + "</select>") +
            field(T("Class"), '<select id="ps-cls">' + opts(classNames(), fc, T("All classes")) + "</select>") + '</div><div id="ps-seg"></div></div>' +
            '<p class="ex-note ex-safe"><i class="fas fa-shield-halved"></i><span><b>' + T("Nothing is shared automatically.") + '</b> ' + T("Marks stay private until you press Send. You can hold back a student or withdraw a result later.") + '</span></p>' +
            '<div id="ps-list"></div>';
        bindReload();
        $("#ps-sess").addEventListener("change", e => { db.prefs.psess = e.target.value; save(); vSendList(); });
        $("#ps-cls").addEventListener("change", e => { db.prefs.pcls = e.target.value; save(); vSendList(); });
        const draw = () => {
            if (tok !== VIEW) return;
            const all = marked.map(p => psSummary(p, sess)), fil = db.prefs.pfil || "all";
            const inF = { all: () => true, todo: x => x.pub && (x.st === "todo" || x.st === "loading" || x.st === "error"), done: x => x.st === "done" || x.st === "held", draft: x => !x.pub };
            const segs = [["all", T("All")], ["todo", T("To send")], ["done", T("Done")], ["draft", "Drafts"]];
            $("#ps-seg").innerHTML = '<div class="ex-seg">' + segs.map(g => '<button type="button" data-fil="' + g[0] + '" class="' + (fil === g[0] ? "on" : "") + '">' + g[1] + " <em>" + all.filter(inF[g[0]]).length + "</em></button>").join("") + "</div>";
            $$("[data-fil]", $("#ps-seg")).forEach(b => b.addEventListener("click", () => { db.prefs.pfil = b.dataset.fil; save(); draw(); }));
            const list = all.filter(inF[fil] || inF.all), err = all.find(x => x.st === "error");
            $("#ps-list").innerHTML = (err ? '<div class="ex-alert warn"><i class="fas fa-triangle-exclamation"></i><div><b>Could not check what parents can already see</b><span>' + esc(srvOf(sess, err.p.term).err) + '</span></div><button class="ex-btn sm" id="ps-retry">Retry</button></div>' : "") +
                (list.length ? '<div class="ex-papers">' + list.map(x => psCard(x)).join("") + "</div>"
                    : '<div class="ex-panel">' + (marked.length ? empty("filter-circle-xmark", T("Nothing in this view"), T("Try another filter above."))
                        : empty("file-circle-question", db.papers.length ? T("No marked papers") + (fc ? " for this class" : "") : T("No papers yet"), "Upload marks for a paper in " + link("#results", T("Result Upload")) + ", publish them, then come back here to send.")) + "</div>");
            const rt = $("#ps-retry"); if (rt) rt.addEventListener("click", () => { Array.from(new Set(marked.map(p => p.term))).forEach(t => loadTerm(sess, t, true).then(draw)); });
        };
        draw();
        Array.from(new Set(marked.map(p => p.term))).forEach(t => loadTerm(sess, t).then(draw));
    }
    function psCard(x) {
        const p = x.p, t = x.t, pct = t.marked ? Math.round(t.sent / t.marked * 100) : 0;
        const chip = { draft: '<span class="ex-chip warn">Draft</span>', loading: '<span class="ex-chip">Checking…</span>', error: '<span class="ex-chip bad">Status unavailable</span>', empty: '<span class="ex-chip">No marks</span>',
            done: '<span class="ex-chip ok"><i class="fas fa-check"></i> All sent</span>', held: '<span class="ex-chip bad">Held back</span>',
            todo: t.sent ? '<span class="ex-chip warn">' + SSX.esc(t.todo) + " left to send</span>" : '<span class="ex-chip info">Ready to send</span>' }[x.st];
        const foot = x.st === "draft" ? T("Publish the results first") : x.st === "loading" ? T("Checking parent status…") : x.st === "error" ? T("Open to retry") : t.sent + " of " + t.marked + " sent" + (t.held ? " · " + t.held + " held back" : "");
        const cta = x.st === "todo" ? T("Review &amp; send") : x.st === "draft" ? T("Open") : T("View");
        return '<a class="ex-pcard" href="#parents/' + SSX.esc(p.id) + '"><div class="ex-pcard-top">' + chip + "<small>" + esc(p.term) + "</small></div><h4>" + esc(p.title) + "</h4>" +
            '<div class="ex-pcard-meta"><span><i class="fas fa-users-rectangle"></i> ' + esc(clsLabel(p.cls, p.section)) + '</span><span><i class="fas fa-book"></i> ' + esc(p.subj) + '</span><span><i class="fas fa-star-half-stroke"></i> ' + SSX.esc(x.r.total) + " marks</span></div>" +
            '<div class="ex-prog"><i style="width:' + pct + '%"></i></div><div class="ex-pcard-foot"><span>' + foot + "</span><b>" + cta + ' <i class="fas fa-arrow-right"></i></b></div></a>';
    }

    /* ───────── screen 2: one paper ───────── */
    function vSendPaper(id) {
        const p = db.papers.find(x => x.id === id), r = p && db.results[id];
        if (!p || !r || !Object.keys(r.marks || {}).some(k => hasMark(r.marks[k]))) { toast(T("That paper has no marks yet."), 1); location.hash = "#parents"; return; }
        const tok = VIEW, sess = psSess(), pub = r.status === "published";
        if (PS.pid !== id) { PS.pid = id; PS.sel = null; }
        const sessList = sessionOptions(); if (sessList.indexOf(sess) < 0) sessList.push(sess);
        const tile = (ic, label, val) => '<div class="ex-ctx-i"><i class="fas fa-' + ic + '"></i><div><small>' + label + "</small>" + val + "</div></div>";
        ROOT().innerHTML = head("paper-plane", esc(p.title), T("Check the details below, choose the students and send."), '<a class="ex-btn ghost" href="#results/' + SSX.esc(id) + '"><i class="fas fa-table-list"></i> Marks sheet</a>', "#parents") + dataBanner() +
            '<div class="ex-panel"><h3><i class="fas fa-circle-info"></i> Result details <small>filled in from the paper</small><span class="ex-spacer"><span class="ex-chip ' + (pub ? "ok" : "warn") + '">' + (pub ? T("Published") : T("Draft")) + "</span></span></h3><div class=\"ex-ctx\">" +
            tile("users-rectangle", T("Class"), "<b>" + esc(p.cls) + "</b>") + tile("layer-group", T("Section"), "<b>" + esc(p.section || T(T("All sections"))) + "</b>") + tile("clipboard-list", T("Term"), "<b>" + esc(p.term) + "</b>") +
            tile("book", T("Subject"), "<b>" + esc(p.subj) + "</b>") + tile("star-half-stroke", T("Maximum marks"), "<b>" + SSX.esc(r.total) + "</b>") +
            tile("calendar", T("Session"), '<select id="ps-sess" aria-label="Session">' + opts(sessList.sort(), sess) + "</select>") + '</div></div><div id="ps-body"></div>';
        bindReload();
        $("#ps-sess").addEventListener("change", e => { db.prefs.psess = e.target.value; PS.sel = null; save(); vSendPaper(id); });
        drawSend(p, sess, tok);
        loadTerm(sess, p.term, true).then(() => { PS.sel = null; drawSend(p, sess, tok); });
    }
    const pickable = x => x.state === "none" || x.state === "changed" || x.state === "held";
    function drawSend(p, sess, tok) {
        const box = $("#ps-body"); if (!box || tok !== VIEW) return;
        const r = db.results[p.id], e = srvOf(sess, p.term), loaded = !!e.map, pub = r.status === "published", rows = paperRows(p, sess), t = tally(rows);
        const can = pub && loaded && !PS.busy;
        if (!PS.sel) { PS.sel = {}; rows.forEach(x => { if (x.state === "none" || x.state === "changed") PS.sel[x.s.reg] = true; }); }
        const by = {}; rows.forEach(x => { by[x.s.reg] = x; });
        Object.keys(PS.sel).forEach(k => { if (!by[k] || !pickable(by[k])) delete PS.sel[k]; });
        const chosen = rows.filter(x => PS.sel[x.s.reg]), pk = rows.filter(pickable);
        box.innerHTML =
            (!pub ? '<div class="ex-alert warn"><i class="fas fa-lock"></i><div><b>These results are still a draft</b><span>Publish them in Result Upload first — only published results can be sent to parents.</span></div><a class="ex-btn sm" href="#results/' + SSX.esc(p.id) + '">Open marks sheet</a></div>' : "") +
            (e.err ? '<div class="ex-alert warn"><i class="fas fa-triangle-exclamation"></i><div><b>Could not check what parents can already see</b><span>' + esc(e.err) + '</span></div><button class="ex-btn sm" id="ps-retry">Retry</button></div>' : "") +
            '<section class="quick-stats-strip">' + stat("icon-students", "user-graduate", loaded ? t.marked : "…", "With marks") + stat("icon-present-students", "circle-check", loaded ? t.sent : "…", "Sent to parents") +
            stat("icon-staff", "hourglass-half", loaded ? t.todo : "…", "Ready to send") + stat("icon-present-staff", "hand", loaded ? t.held : "…", "Held back") + "</section>" +
            '<div class="ex-panel"><h3><i class="fas fa-user-graduate"></i> ' + T("Students") + ' <small>' + esc(clsLabel(p.cls, p.section)) + " · " + rows.length + "</small></h3>" +
            (rows.length ? '<div class="ex-psbar"><div class="ex-pssel">Select: <button type="button" data-sel="ready">Ready to send</button>' + (t.held ? '<button type="button" data-sel="held">Held back</button>' : "") + '<button type="button" data-sel="all">All</button><button type="button" data-sel="none">None</button></div>' +
                '<div class="ex-psact"><button class="ex-btn" id="ps-send"' + (can && chosen.length ? "" : " disabled") + '><i class="fas fa-paper-plane"></i> Send to ' + chosen.length + " parent" + (chosen.length === 1 ? "" : "s") + "</button>" +
                '<button class="ex-btn ghost" id="ps-hold"' + (can && chosen.length ? "" : " disabled") + '><i class="fas fa-hand"></i> Hold back</button>' +
                (t.sent + t.changed ? '<button class="ex-btn ghost" id="ps-wd"' + (can ? "" : " disabled") + '><i class="fas fa-rotate-left"></i> Withdraw sent (' + (SSX.esc(t.sent) + SSX.esc(t.changed)) + ")</button>" : "") + "</div></div>" +
                '<div class="ex-tablewrap"><table class="ex-table ps"><thead><tr><th class="ps-chk"><input type="checkbox" id="ps-all" aria-label="' + T("Select all") + '"' + (can && pk.length ? "" : " disabled") + '></th><th>' + T("Roll No") + '</th><th>' + T("Student") + '</th><th>' + T("Father / Guardian") + '</th><th>' + T("Marks") + '</th><th>' + T("Grade") + '</th><th>' + T("Parent can see") + '</th><th></th></tr></thead><tbody>' +
                rows.map(x => psRowHtml(x, can, loaded, r.total)).join("") + "</tbody></table></div>"
                : empty("user-slash", "No students in " + esc(clsLabel(p.cls, p.section)), T("Add students in Student Management."))) + "</div>";

        const rt = $("#ps-retry"); if (rt) rt.addEventListener("click", () => { loadTerm(sess, p.term, true).then(() => { PS.sel = null; drawSend(p, sess, tok); }); });
        const all = $("#ps-all");
        if (all) {
            const n = pk.filter(x => PS.sel[x.s.reg]).length; all.checked = pk.length > 0 && n === pk.length; all.indeterminate = n > 0 && n < pk.length;
            all.addEventListener("change", () => { pk.forEach(x => { if (all.checked) PS.sel[x.s.reg] = true; else delete PS.sel[x.s.reg]; }); drawSend(p, sess, tok); });
        }
        $$("[data-ps]", box).forEach(i => i.addEventListener("change", () => { if (i.checked) PS.sel[i.dataset.ps] = true; else delete PS.sel[i.dataset.ps]; drawSend(p, sess, tok); }));
        $$("[data-sel]", box).forEach(b => b.addEventListener("click", () => {
            if (!can) return; const k = b.dataset.sel; PS.sel = {};
            rows.forEach(x => { if (k === "all" ? pickable(x) : k === "held" ? x.state === "held" : k === "ready" ? (x.state === "none" || x.state === "changed") : false) PS.sel[x.s.reg] = true; });
            drawSend(p, sess, tok);
        }));
        const one = (attr, fn) => $$("[" + attr + "]", box).forEach(b => b.addEventListener("click", () => fn(by[b.getAttribute(attr)])));
        const bind = (id, fn) => { const b = $(id, box); if (b) b.addEventListener("click", fn); };
        bind("#ps-send", () => psConfirmSend(p, sess, tok, chosen));
        bind("#ps-hold", () => psConfirmHold(p, sess, tok, chosen));
        bind("#ps-wd", () => psConfirmWithdraw(p, sess, tok, rows.filter(x => x.state === "sent" || x.state === "changed")));
        one("data-hold", x => psConfirmHold(p, sess, tok, [x]));
        one("data-wd", x => psConfirmWithdraw(p, sess, tok, [x]));
        one("data-rel", x => psConfirmRelease(p, sess, tok, [x]));
    }
    function psRowHtml(x, can, loaded, total) {
        const cell = x.state === "sent" ? '<i class="fas fa-circle-check ex-tick" title="Already sent"></i>' : x.state === "nomarks" ? '<span class="muted">—</span>'
            : '<input type="checkbox" data-ps="' + esc(x.s.reg) + '"' + (PS.sel && PS.sel[x.s.reg] ? " checked" : "") + (can ? "" : " disabled") + ' aria-label="Select ' + esc(x.s.name) + '">';
        const marks = !x.has ? '<span class="muted">—</span>' : x.absent ? '<span class="ex-chip warn">Absent</span>' : "<b>" + x.m + '</b> <span class="muted">/ ' + total + "</span>";
        const grade = x.pct == null ? "—" : "<b>" + gradeOf(x.pct).grade + '</b> <span class="muted">' + x.pct.toFixed(0) + "%</span>";
        const reg = esc(x.s.reg), btn = (attr, ic, tip, cls) => '<button type="button" class="ex-icon-btn' + (cls ? " " + cls : "") + '" ' + attr + '="' + reg + '" title="' + tip + '" aria-label="' + tip + '"' + (can ? "" : " disabled") + '><i class="fas fa-' + ic + '"></i></button>';
        const act = !loaded ? "" : x.state === "sent" || x.state === "changed" ? btn("data-wd", "rotate-left", "Withdraw from parent") + btn("data-hold", "hand", T("Hold back"), "del")
            : x.state === "held" ? btn("data-rel", "eye", T("Release hold (back to Not sent)")) : x.state === "none" ? btn("data-hold", "hand", T("Hold back"), "del") : "";
        return '<tr class="' + (x.state === "sent" ? "ps-done" : "") + '"><td class="ps-chk">' + cell + "</td><td>" + esc(x.s.roll || "—") + "</td><td><b>" + esc(x.s.name) + "</b><br><small class='muted'>" + esc(x.s.reg) + "</small></td><td>" + esc(x.s.father || "—") + "</td><td>" + marks + "</td><td>" + grade + "</td><td>" + rowChip(x, loaded) + '</td><td class="ex-rowact">' + act + "</td></tr>";
    }

    /* ───────── actions ───────── */
    function psAsk(title, body, okLabel, danger, p, sess, tok, run) {
        openModal("<h3>" + title + "</h3><div class='ex-modal-p'>" + body + "</div><div class='row'><button class='ex-btn ghost' data-close>Cancel</button><button class='ex-btn" + (danger ? " danger" : "") + "' id='ps-ok'>" + okLabel + "</button></div>", s => {
            $("#ps-ok", s).addEventListener("click", async () => {
                const btn = $("#ps-ok", s); btn.disabled = true; btn.textContent = T("Working…"); PS.busy = true;
                let msg = "", bad = false;
                try { msg = await run(s); } catch (err) { msg = err.message || T("Something went wrong."); bad = true; }
                closeModal(); toast(msg, bad);
                await loadTerm(sess, p.term, true); PS.busy = false; PS.sel = null;
                drawSend(p, sess, tok);
            });
        });
    }
    const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
    const psCtx = (p, sess) => "<b>" + esc(p.title) + "</b><br>" + esc(clsLabel(p.cls, p.section)) + " · " + esc(p.term) + " · " + esc(sess);
    async function freshRows(p, sess, list) {      // re-read the server so a second admin / tab can never be overwritten
        await loadTerm(sess, p.term, true);
        const by = {}; paperRows(p, sess).forEach(x => { by[x.s.reg] = x; });
        return list.map(x => by[x.s.reg]).filter(Boolean);
    }
    function psConfirmSend(p, sess, tok, list) {
        if (!list.length) return toast(T("Choose at least one student."), 1);
        const heldN = list.filter(x => x.state === "held").length, chgN = list.filter(x => x.state === "changed").length;
        psAsk(T("Send result to parents?"), psCtx(p, sess) + "<br><br><b>" + plural(list.length, "parent") + "</b> will see <b>" + esc(p.subj) + "</b>. Subjects already sent to them stay as they are." +
            (chgN ? "<br><b>" + chgN + "</b> already had an older mark for this subject — it will be updated." : "") +
            (heldN ? "<br><b>" + plural(heldN, "held-back student") + "</b> included because you selected them; they will see only this subject." : "") +
            '<label class="ex-check"><input type="checkbox" id="ps-notify"' + (db.prefs.pnotify === false ? "" : " checked") + "> Also notify parents who have not seen a result for this term yet</label>",
            '<i class="fas fa-paper-plane"></i> Send', false, p, sess, tok, async s => {
                const notify = $("#ps-notify", s).checked; db.prefs.pnotify = notify; save();
                const todo = (await freshRows(p, sess, list)).filter(x => x.has && x.state !== "sent");
                if (!todo.length) return T("These results were already sent.");
                const payload = todo.map(x => ({ regNo: x.s.reg, subjects: (x.sv && x.sv.state === "sent" ? (x.sv.subjects || []).filter(y => !sameName(y.name, p.subj)) : []).map(cleanSub).concat([cleanSub(x.sub)]) }));
                let sent = 0, told = 0;
                for (let i = 0; i < payload.length; i += 500) { const res = await parentCall("PUT", "/results", { session: sess, term: termKey(p.term), notify, results: payload.slice(i, i + 500) }); sent += res.saved || 0; told += res.notified || 0; }
                return "Sent to " + plural(sent, "parent") + (notify && told ? " · " + told + " notified" : "") + ".";
            });
    }
    function psConfirmHold(p, sess, tok, list) {
        if (!list.length) return;
        psAsk(T("Hold back these students?"), psCtx(p, sess) + "<br><br><b>" + plural(list.length, "student") + "</b>: parents will <b>not</b> see any " + esc(p.term) + " result for them (a result already sent is hidden again) until you send it again.", T("Hold back"), true, p, sess, tok, async () => {
            await parentCall("POST", "/results/hold", { session: sess, term: termKey(p.term), regNos: list.map(x => x.s.reg) });
            return "Held back " + plural(list.length, "student") + ".";
        });
    }
    function psConfirmRelease(p, sess, tok, list) {
        psAsk(T("Release the hold?"), psCtx(p, sess) + "<br><br>The student goes back to <b>Not sent</b>. Nothing becomes visible to the parent until you send it.", T("Release"), false, p, sess, tok, async () => {
            await parentCall("POST", "/results/withdraw", { session: sess, term: termKey(p.term), regNos: list.map(x => x.s.reg) });
            return T("Hold released.");
        });
    }
    function psConfirmWithdraw(p, sess, tok, list) {
        if (!list.length) return;
        psAsk(T("Withdraw from parents?"), psCtx(p, sess) + "<br><br><b>" + esc(p.subj) + "</b> is removed from what <b>" + plural(list.length, "parent") + "</b> can see. Other subjects they already have stay visible; if this was their only subject they go back to <b>Not sent</b>.", T("Withdraw"), true, p, sess, tok, async () => {
            const cur = (await freshRows(p, sess, list)).filter(x => x.sv && x.sv.state === "sent" && (x.sv.subjects || []).some(y => sameName(y.name, p.subj)));
            const keep = [], gone = [];
            cur.forEach(x => { const rest = (x.sv.subjects || []).filter(y => !sameName(y.name, p.subj)).map(cleanSub); (rest.length ? keep : gone).push({ x, rest }); });
            for (let i = 0; i < keep.length; i += 500) await parentCall("PUT", "/results", { session: sess, term: termKey(p.term), notify: false, results: keep.slice(i, i + 500).map(k => ({ regNo: k.x.s.reg, subjects: k.rest })) });
            if (gone.length) await parentCall("POST", "/results/withdraw", { session: sess, term: termKey(p.term), regNos: gone.map(g => g.x.s.reg) });
            return "Withdrawn for " + plural(cur.length, "parent") + ".";
        });
    }

    /* ============================================================
       ROUTER + PAGE CHROME
       ============================================================ */
    const views = { hub: vHub, paper: vPaper, results: vResults, datesheet: vDate, cards: vCards, analysis: vAnalysis, grading: vGrading, parents: vParents };
    function route() {
        const parts = (location.hash || "#hub").slice(1).split("/");
        VIEW++; freshRoot(); document.body.dataset.exview = parts[0];
        if (LIVE.loading) { ROOT().innerHTML = '<div class="ex-panel">' + empty("spinner fa-spin", T("Loading classes and students…"), T("Fetching live data from your school account.")) + "</div>"; return; }
        (views[parts[0]] || vHub)(parts[1]); window.scrollTo(0, 0);
    }
    function chrome() {
        const sb = $("#sidebar"), ov = $("#sidebar-overlay"), close = () => { sb.classList.remove("active"); ov.classList.remove("active"); };
        $("#open-sidebar").addEventListener("click", () => { sb.classList.add("active"); ov.classList.add("active"); });
        $("#close-sidebar").addEventListener("click", close); ov.addEventListener("click", close);
        $("#nav-search").addEventListener("input", e => { const q = e.target.value.trim().toLowerCase(); $$(".sidebar-nav .nav-link").forEach(l => { l.style.display = l.textContent.toLowerCase().indexOf(q) >= 0 ? "flex" : "none"; }); });
        // No toggle on this page: the theme is chosen in Settings > Appearance
        // ("eduflow-theme"). Follow it live if it changes in another tab.
        window.addEventListener("storage", e => { if (e.key === "eduflow-theme") document.documentElement.setAttribute("data-theme", e.newValue === "light" ? "light" : "dark"); });
        $("#header-date").textContent = new Date().toLocaleDateString("en-US", { weekday: "short", year: "numeric", month: "short", day: "numeric" });
        if (school.name) $("#school-name").textContent = String(school.name).toUpperCase();
        $("#logout-link").addEventListener("click", () => {
            try { if (window.SoftSchoolAdmin && window.SoftSchoolAdmin.clearSession) window.SoftSchoolAdmin.clearSession(); } catch (e) { /* ignore */ }
            try { localStorage.removeItem("softschool_session"); localStorage.removeItem("softschool_remember"); } catch (e) { /* ignore */ }
        });
        $("#ex-modal").addEventListener("click", e => { if (e.target.id === "ex-modal") closeModal(); });
        document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
    }
    function vPaperHome(all) {
        const card = (id, ic, t, d) => '<button type="button" class="ex-ccard" id="' + id + '"><div class="ex-cc-name"><i class="fas fa-' + ic + '"></i> ' + t + '</div><div class="ex-cc-meta">' + d + "</div></button>";
        const recent = db.papers.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 5);
        ROOT().innerHTML = head("file-pen", "Paper <span>Generation</span>", all ? "Every saved paper." : "Add a paper for marks, or write a full one.") + dataBanner() + subjectList() +
            (all ? '<p><a class="ex-link" href="#paper">Back to Paper Generation</a></p><div class="ex-panel"><div id="pg-saved"></div></div>' :
                '<div class="ex-ccards">' + card("ph-add", "plus", "Add paper", "Class, subject, date and total marks, then upload the result.") + card("ph-new", "wand-magic-sparkles", "Generate new paper", "Write questions, save and print.") + card("ph-all", "folder-open", "Generated papers", db.papers.length + " saved") + "</div>" +
                '<div class="ex-panel"><h3>Recent papers</h3>' + (recent.length ? '<div class="ex-tablewrap"><table class="ex-table"><tbody>' + recent.map(p => "<tr><td><b>" + esc(p.title) + "</b></td><td>" + esc(clsLabel(p.cls, p.section)) + "</td><td>" + SSX.esc(p.total) + ' marks</td><td>' + fmt(p.date) + '</td><td><a class="ex-link" href="#results/' + SSX.esc(p.id) + '">Upload marks</a></td></tr>').join("") + "</tbody></table></div>" : empty("file-circle-plus", "No papers yet", "Add your first paper above.")) + "</div>");
        bindReload();
        if (all) return savedList();
        $("#ph-all").addEventListener("click", () => { location.hash = "#paper/saved"; });
        $("#ph-new").addEventListener("click", () => { if ((P && P.id) || (db.draft && db.draft.id)) { P = newPaper(); keep(); } location.hash = "#paper/new"; });
        $("#ph-add").addEventListener("click", quickAdd);
    }
    function quickAdd() {
        ensurePrefs();
        openModal('<h3>Add paper</h3><div class="ex-grid">' + field("Exam type", '<select id="qa-term">' + opts(TERMS, db.prefs.term) + "</select>") + field("Class", '<select id="qa-cls">' + opts(classNames(), db.prefs.cls, "Choose class") + "</select>") + field("Subject", '<input id="qa-subj" data-subject-from="#qa-cls" list="ex-subjects">') + field("Date", '<input type="date" id="qa-date" value="' + iso(new Date()) + '">') + field("Total marks", '<input type="number" id="qa-total" min="1" max="1000">') + '</div><div class="ex-acts"><button class="ex-btn ghost" data-close>Cancel</button><button class="ex-btn" id="qa-save">Add and upload result</button></div>', () => {
            $("#qa-save").addEventListener("click", () => {
                const cls = $("#qa-cls").value, subj = $("#qa-subj").value.trim(), date = $("#qa-date").value, total = +$("#qa-total").value, term = $("#qa-term").value;
                if (!cls || !subj || !date || !(total > 0 && total <= 1000)) return toast("Fill in class, subject, date and total marks (1 to 1000).", 1);
                db.prefs.term = term;
                const rec = { id: uid(), term, cls, section: "", subj, date, total, at: Date.now(), mins: 90, instr: "", items: [], sections: [{ type: "Short Questions", attempt: 0, marks: total, questions: [{ text: "Written paper (marks only)", opts: [] }] }] };
                rec.title = defTitle(rec);
                db.papers.unshift(rec); save(); pend("PUT", "/papers/" + rec.id, rec); closeModal(); location.hash = "#results/" + rec.id;
            });
        });
    }
    views.paper = a => a === "new" ? vPaper() : vPaperHome(a === "saved");
    window.addEventListener("beforeunload", save);
    chrome(); window.addEventListener("hashchange", route); route();
    Promise.all([
        loadLive().catch(e => { LIVE.loading = false; LIVE.error = "Could not load live data (" + e.message + ")."; }),
        loadServer().catch(() => { toast(T("Offline - showing the saved copy."), true); })
    ]).then(() => { if (!sheetBusy()) route(); });

    /* auto-refresh.js reloads the whole page when a page has no softRefresh(). On this screen that threw
       away the marks being entered and sent the user back (it also fired when the app came back from the
       file picker, before the CSV was read). Refresh the data quietly instead, and never while editing. */
    let refreshing = false;
    window.softRefresh = function () {
        if (refreshing || sheetBusy()) return;
        refreshing = true;
        Promise.all([loadLive().catch(() => {}), loadServer().catch(() => {})])
            .then(() => { if (!sheetBusy()) route(); })
            .then(() => { refreshing = false; }, () => { refreshing = false; });
    };
    function sheetBusy() {
        const a = document.activeElement;
        return !!((RS && RS.dirty && /^#results\//.test(location.hash)) || (a && a.classList && a.classList.contains("ex-cell")) || !$("#ex-modal").hidden);
    }
    // a CSV dropped outside the drop box would make the browser open the file and leave the page
    ["dragover", "drop"].forEach(ev => window.addEventListener(ev, e => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).indexOf("Files") >= 0) e.preventDefault(); }));

    /* ------------------------------------------------------------
       BACKEND: ExamController (/api/exams)
         GET    /bootstrap                      papers + results + date sheet + grading in one call
         PUT    /papers/{id}   DELETE /papers/{id}
         PUT    /results/{paperId}              { total, marks:{regNo:mark|"A"}, status:"draft"|"published" }
         PUT    /datesheet/{id}   DELETE /datesheet/{id}
         PUT    /grading          DELETE /grading
         POST   /import                         one-time upload of this browser's older local data
       PARENT PORTAL (ParentAdminController, /api/parent-admin) — only what the admin SENDS reaches parents:
         GET    /results?session=&term=         who has been sent / held back (+ the subjects each parent sees)
         PUT    /results                        send   { session, term, notify, results:[{regNo, subjects:[{name,total,obtained,absent?}]}] }
         POST   /results/hold | /results/withdraw   { session, term, regNos:[...] }
       ------------------------------------------------------------ */
})();
