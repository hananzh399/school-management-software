// ═══════════════════════════════════════════════════════════════
//  SoftSchool — default WhatsApp message templates
//  wa-default-templates.js
//
//  Default wording for:
//    1. Absent alert  - single student / siblings
//    2. Fee voucher   - single student / siblings
//    3. Fee reminder  - single student / siblings
//    4. Fee paid      - single student / siblings
//
//  WhatsApp bold is *text*, so every detail that matters (names, class,
//  dates, amounts, school, phone) is wrapped in asterisks.
//
//  An EMPTY box means "use the default", exactly like the existing hint on
//  the page says. This script therefore:
//    - pre-fills any empty template box with the default, and
//    - adds a "Load default templates" button to restore them at any time.
//  Saving still goes through the page's normal waSaveConfig().
//
//  PLACEHOLDERS (the sender in the backend must replace all of these)
//    {guardian}  guardian / father name            e.g. Tariq Mahmood
//    {student}   student name                      e.g. Zainab Tariq
//    {class}     class + section                   e.g. 6-B
//    {date}      today's date                      e.g. November 30, 2026
//    {school}    school name
//    {phone}     school contact phone              (Settings > Contact Phone)
//    {month}     fee month                         e.g. December 2026
//    {tuition}   monthly tuition fee               e.g. 5,500
//    {arrears}   previous unpaid amount            e.g. 1,000
//    {fine}      late fine                         e.g. 200
//    {other}     other charges                     e.g. 300
//    {balance}   total payable (family total for siblings)
//    {duedate}   fee due date                      e.g. December 10, 2026
//    {children}  siblings only - one block per child, built by the backend:
//        absent : "• *Zainab Tariq* (Class *6-B*)"      (one line per child)
//        fees   : "1. *Zainab Tariq* (Class *6-B*)\n"
//                 "Tuition: Rs. 5,500 | Arrears: Rs. 0 | Fine: Rs. 0 | Other: Rs. 300\n"
//                 "Subtotal: *Rs. 5,800*\n"      (blank line between children)
//        reminder: "• *Zainab Tariq* (Class *6-B*): *Rs. 5,800*"  (one line per child who still owes)
//    {paid}      fee paid only: amount received (family total for siblings)
//    {status}    fee paid only: "The fee is fully paid." or "Remaining balance: Rs. 500."
//    {count}     number of children (siblings only)
//    Reminders: {balance} = amount still pending (family total for siblings)
// ═══════════════════════════════════════════════════════════════
(function () {
  'use strict';

  var DEFAULTS = {
    // id of the <textarea> on settings.html  ->  default text
    'wa-absent-tpl': [
      'Assalam-o-Alaikum Mr. *{guardian}*,',
      'This is to inform you that your child, *{student}* (Class *{class}*), has been marked *ABSENT* today, *{date}*.',
      'If this absence is unexpected or you have already submitted a leave application, please let us know at *{phone}*.',
      'Regards,',
      '*{school}*'
    ].join('\n'),

    'wa-absent-fam-tpl': [
      'Assalam-o-Alaikum Mr. *{guardian}*,',
      'This is to inform you that your children listed below have been marked *ABSENT* today, *{date}*:',
      '{children}',
      'If these absences are unexpected or you have already submitted a leave application, please let us know at *{phone}*.',
      'Regards,',
      '*{school}*'
    ].join('\n'),

    'wa-voucher-tpl': [
      'Assalam-o-Alaikum Mr. *{guardian}*,',
      'Please find below the fee details for your child, *{student}* (Class *{class}*), for the month of *{month}*:',
      '',
      '• Monthly / Tuition Fee: *Rs. {tuition}*',
      '• Arrears: *Rs. {arrears}*',
      '• Fine: *Rs. {fine}*',
      '• Other Charges: *Rs. {other}*',
      '',
      '• *Total Payable (Within Due Date): Rs. {balance}*',
      '• *Due Date: {duedate}*',
      'Kindly clear the dues on or before the due date to avoid late payment charges. If already paid, please ignore this message. For queries, contact *{phone}*.',
      'Regards,',
      '*{school}*'
    ].join('\n'),

    'wa-voucher-fam-tpl': [
      'Assalam-o-Alaikum Mr. *{guardian}*,',
      'Please find below the combined fee summary for your children for the month of *{month}*:',
      '{children}',
      '',
      '• *Grand Total Payable: Rs. {balance}*',
      '• *Due Date: {duedate}*',
      'Kindly clear the dues on or before the due date to avoid late payment charges. If already paid, please ignore this message. For queries, contact *{phone}*.',
      'Regards,',
      '*{school}*'
    ].join('\n'),

    'wa-reminder-tpl': [
      'Assalam-o-Alaikum,',
      'Fee reminder from *{school}*: The fee of *{student}* (Class *{class}*) for *{month}* was due on *{duedate}*, and *Rs. {balance}* is still pending.',
      'Please pay at your earliest. If you have already paid, kindly ignore this message. For queries, contact *{phone}*.'
    ].join('\n'),

    'wa-reminder-fam-tpl': [
      'Assalam-o-Alaikum,',
      'Fee reminder from *{school}*: The fee for *{month}* was due on *{duedate}*, and the following balances are still pending:',
      '{children}',
      '*Total Pending Balance: Rs. {balance}*',
      'Please pay at your earliest. If you have already paid, kindly ignore this message. For queries, contact *{phone}*.'
    ].join('\n'),

    'wa-payment-tpl': [
      'Assalam-o-Alaikum Mr. *{guardian}*,',
      'We have received the fee of your child, *{student}* (Class *{class}*), for *{month}*:',
      '',
      '• Amount Received: *Rs. {paid}*',
      '• Payment Date: *{date}*',
      '• {status}',
      '',
      'Thank you for your payment. For queries, contact *{phone}*.',
      'Regards,',
      '*{school}*'
    ].join('\n'),

    'wa-payment-fam-tpl': [
      'Assalam-o-Alaikum Mr. *{guardian}*,',
      'We have received the fee of your *{count}* children for *{month}*:',
      '{children}',
      '',
      '• *Total Received: Rs. {paid}*',
      '• Payment Date: *{date}*',
      '• {status}',
      '',
      'Thank you for your payment. For queries, contact *{phone}*.',
      'Regards,',
      '*{school}*'
    ].join('\n')
  };

  function el(id) { return document.getElementById(id); }

  /** Fill every template box that is still empty. Never touches text the admin wrote. */
  function fillEmpty() {
    Object.keys(DEFAULTS).forEach(function (id) {
      var box = el(id);
      if (box && !box.value.trim() && document.activeElement !== box) {
        box.value = DEFAULTS[id];
      }
    });
  }

  /** Overwrite every box with the defaults (the button). */
  function loadAll() {
    var go = function () {
      Object.keys(DEFAULTS).forEach(function (id) {
        var box = el(id);
        if (box) box.value = DEFAULTS[id];
      });
      // Tell the page's auto-save that the template boxes changed, so they are saved now.
      var first = el(Object.keys(DEFAULTS)[0]);
      if (first) first.dispatchEvent(new Event('change', { bubbles: true }));
      var msg = el('wa-defaults-msg');
      if (msg) {
        msg.textContent = '✓ Default templates loaded and saved.';
        setTimeout(function () { if (msg) msg.textContent = ''; }, 4000);
      }
    };
    if (typeof window.showConfirmDialog === 'function') {
      window.showConfirmDialog(
        'Replace the absent, fee voucher, fee reminder and fee paid messages (single student and siblings) with the default wording?',
        { title: 'Load default templates', confirmLabel: 'Load defaults', danger: false }
      ).then(function (ok) { if (ok) go(); });
    } else if (window.confirm('Replace the absent, fee voucher, fee reminder and fee paid messages with the default wording?')) {
      go();
    }
  }

  // The template boxes are filled by whatsapp-settings.js after the saved
  // config arrives from the server, so retry for a few seconds. Anything the
  // admin has saved is never overwritten (fillEmpty only touches empty boxes).
  var timer = null;
  function startWatching() {
    var tries = 0;
    if (timer) clearInterval(timer);
    timer = setInterval(function () {
      fillEmpty();
      if (++tries >= 60) { clearInterval(timer); timer = null; }   // ~30 s, long enough for the saved config to arrive
    }, 500);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var btn = el('wa-load-defaults-btn');
    if (btn) btn.addEventListener('click', loadAll);

    // Run when the WhatsApp tab is opened (switchTab calls window.waOnOpen).
    var prev = window.waOnOpen;
    window.waOnOpen = function () {
      startWatching();
      if (typeof prev === 'function') return prev.apply(this, arguments);
    };
    startWatching();
  });

  window.WaDefaultTemplates = { defaults: DEFAULTS, fillEmpty: fillEmpty, loadAll: loadAll };
})();
