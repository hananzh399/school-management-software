/*!
 * portal-catalog.js - the admin-portal pages a portal can be given, and the features of each.
 *
 * Shared by:
 *   settings.js      Settings > Portals            (making a portal: Accountant, Receptionist ...)
 *   staff-portal.js  Staff Management > Add / Edit (giving one staff member a portal, with
 *                                                   their own extra or removed features)
 *
 * Page and feature keys are STORED (SchoolSettings.portalConfig, Staff.portalAccess), so never
 * rename a key: add a new one instead. Labels go through admin-i18n.js:
 *   page label    -> the sidebar's own nav.* key
 *   feature label -> prt.<pageKey>.<featureKey>
 * The Portals section of Settings is never offered: a portal that could edit portals could
 * give itself more access.
 */
(function () {
  'use strict';
  var PAGES = [
    { key: 'dashboard', icon: 'fa-th-large', nav: 'nav.dashboard', label: 'Dashboard', features: [
      ['view', 'View dashboard'],
    ] },
    { key: 'students', icon: 'fa-user-graduate', nav: 'nav.students', label: 'Student Management', features: [
      ['view',          'View students'],
      ['add',           'Add students (new admission)'],
      ['update',        'Update student records'],
      ['promote',       'Promote students'],
      ['transfer',      'Bulk transfer'],
      ['archive',       'Archive center (graduated & dropped out)'],
      ['certificates',  'Generate certificates'],
      ['idCards',       'Generate ID cards'],
      ['print',         'Print records & admission forms'],
      ['export',        'Export data'],
      ['import',        'Import data'],
      ['admissionForm', 'Edit admission form'],
    ] },
    { key: 'staff', icon: 'fa-chalkboard-teacher', nav: 'nav.staff', label: 'Staff Management', features: [
      ['view',         'View staff'],
      ['add',          'Add staff'],
      ['update',       'Edit staff details'],
      ['archive',      'Archive staff'],
      ['reactivate',   'Reactivate archived staff'],
      ['idCards',      'Generate ID cards'],
      ['certificates', 'Experience certificates'],
      ['agreements',   'Print agreements'],
    ] },
    { key: 'attendance', icon: 'fa-clipboard-check', nav: 'nav.attendance', label: 'Attendance', features: [
      ['view',        'View attendance'],
      ['markStudent', 'Mark student attendance'],
      ['markStaff',   'Mark staff attendance'],
      ['reports',     'Generate & print reports'],
      ['sendReport',  'Send reports to parents'],
    ] },
    { key: 'finance', icon: 'fa-file-invoice-dollar', nav: 'nav.finance', label: 'Fees & Finance', features: [
      ['view',          'View finance overview'],
      ['generateFees',  'Generate monthly fees'],
      ['printVouchers', 'Print vouchers'],
      ['editVouchers',  'Edit vouchers'],
      ['collectFees',   'Record fee payments'],
      ['waiveFine',     'Waive late fines'],
      ['customFees',    'Custom fees'],
      ['studentFines',  'Student fines'],
      ['defaulters',    'Fee defaulters'],
      ['viewExpenses',  'View other income & expenses'],
      ['addExpenses',   'Record other income & expenses'],
      ['paySalary',     'Pay staff salary'],
      ['advanceSalary', 'Pay advance salary'],
      ['bonus',         'Staff bonuses'],
      ['staffFines',    'Staff fines'],
    ] },
    { key: 'reports', icon: 'fa-chart-pie', nav: 'nav.reports', label: 'Reports & Analytics', features: [
      ['view', 'View reports & analytics'],
    ] },
    { key: 'announcements', icon: 'fa-bullhorn', nav: 'nav.announcements', label: 'Announcements', features: [
      ['view',   'View announcements & messages'],
      ['send',   'Send announcements & messages'],
      ['delete', 'Delete announcements'],
    ] },
    { key: 'examination', icon: 'fa-file-signature', nav: 'nav.examination', label: 'Examination', features: [
      ['view',        'View examination'],
      ['papers',      'Paper generation'],
      ['dateSheet',   'Date sheet'],
      ['results',     'Result upload'],
      ['publish',     'Send results to parents'],
      ['reportCards', 'Report cards'],
      ['analysis',    'Result analysis'],
      ['grading',     'Grading scheme'],
    ] },
    { key: 'sessions', icon: 'fa-calendar-alt', nav: 'nav.sessions', label: 'Sessions', features: [
      ['view',   'View sessions'],
      ['add',    'Add sessions'],
      ['update', 'Edit sessions'],
      ['delete', 'Delete sessions'],
    ] },
    // Settings: one "feature" per section of this page. The Portals tab itself is never offered,
    // so a portal can never make or widen a portal (its own included).
    { key: 'settings', icon: 'fa-cog', nav: 'nav.settings', label: 'Settings', features: [
      ['schoolInfo',   'Info & Setting (contact details)'],
      ['classes',      'Classes & Fees (class fee structure)'],
      ['lateFees',     'Late fees'],
      ['vouchers',     'Voucher management'],
      ['siblingPay',   'Sibling payments'],
      ['staffPay',     'Staff pay'],
      ['attendance',   'Attendance setting'],
      ['whatsapp',     'WhatsApp'],
      ['teacherLogin', 'Teacher login (password & reset)'],
      ['appearance',   'Appearance (language & theme)'],
      ['backupExport', 'Export backup & daily backup'],
      ['backupImport', 'Import backup (restore data)'],
    ] },
  ];

  var BY_KEY = {};
  PAGES.forEach(function (p) { BY_KEY[p.key] = p; });

  function I() { return window.AdminI18n; }
  /** Display label of a page (bidi-safe in Urdu). */
  function pageLabel(p) {
    var i = I();
    return (i && i.has && i.has(p.nav)) ? i.ti(p.nav) : p.label;
  }
  /** Display label of a feature: f is [key, englishLabel]. */
  function featureLabel(p, f) {
    var key = 'prt.' + p.key + '.' + f[0], i = I();
    return (i && i.has && i.has(key)) ? i.ti(key) : f[1];
  }
  /** Keep only the features this catalog knows, in catalog order. */
  function known(pageKey, list) {
    var p = BY_KEY[pageKey];
    if (!p || !Array.isArray(list)) return [];
    return p.features.map(function (f) { return f[0]; }).filter(function (k) { return list.indexOf(k) > -1; });
  }

  window.SoftSchoolPortalCatalog = { PAGES: PAGES, BY_KEY: BY_KEY, pageLabel: pageLabel, featureLabel: featureLabel, known: known };
})();
