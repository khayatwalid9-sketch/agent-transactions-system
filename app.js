// ===================== إصلاح انبثاق القوائم المنسدلة (الإشعارات والبحث) =====================
// كانت هذه العناصر أبناءً لعنصر .header الذي يملك overflow:hidden (لأجل الدائرة المتقطعة الزخرفية)،
// وهذا يتسبب في اقتصاص/إخفاء أي عنصر position:fixed داخله حتى لو كانت إحداثياته صحيحة.
// الحل: نقلها لتصبح أبناءً مباشرين لـ <body> بحيث تفلت تماماً من أي اقتصاص، مع إبقاء نفس الـ id
// ونفس دالة التموضع (positionDropdown) التي تحسب الإحداثيات حسب موقع الجرس/حقل البحث الفعلي.
(function relocateFloatingDropdowns() {
  ['notifDropdown', 'searchDropdown'].forEach(function (id) {
    const el = document.getElementById(id);
    if (el) document.body.appendChild(el);
  });
})();

// ===================== SUPABASE =====================
const SUPABASE_URL = 'https://mojmveoacebjtilsfqhy.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_nuMQUdJVi-UgK4ZExyj-fQ_u2Ai2H4F';
const supabaseClient = window.supabase && SUPABASE_ANON_KEY
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;
let supabaseUser = null;

// ===================== STATE =====================
let state = {
  companies: [], renewals: [], employees: [], tasks: [], taskCompletions: [],
  auditLog: [], notifications: [],
  settings: { alertDays: 30, urgentDays: 7, lastNotifiedDate: null, darkMode: false, autoBackup: true, lastBackupDate: null, monthlyReportShown: null, language: 'ar' },
  users: [], currentUser: null
};
let editingCompanyId = null, editingRenewalId = null, editingEmployeeId = null, editingTaskId = null;
let bannerDismissed = false, taskFileTargetId = null, attachmentIndex = {};
let stagedAttachments = { company: [], companyLogo: null, renewal: [], employee: [] };
let currentUserKey = '';
const MAX_FILE_BYTES = 8 * 1024 * 1024;

// ===================== اللغة (عربي/إنجليزي) — العربية هي اللغة الرئيسية =====================
function dateLocale() { return state.settings.language === 'en' ? 'en-GB' : 'ar-QA'; }
function T(s) { if (state.settings.language !== 'en') return s; return (EN_DICT[s] !== undefined) ? EN_DICT[s] : s; }
const EN_DICT = {
'نظام إدارة معاملات المندوب العام — النسخة الشاملة المحسّنة': 'General Agent Transactions Management System — Full Edition',
'نظام إدارة معاملات المندوب العام': 'General Agent Transactions Management System',
'عاجلة (': 'Urgent (', ' أيام)': ' days)', 'قريبة (': 'Upcoming (', ' يوم)': ' days)',
'تسجيل الدخول': 'Login', 'النظام يدعم حسابات متعددة — كل مستخدم له بياناته المنفصلة': 'The system supports multiple accounts — each user has separate data',
'اسم المستخدم': 'Username', 'مثال: admin': 'e.g. admin', 'كلمة المرور': 'Password', 'دخول': 'Login',
'إنشاء حساب جديد': 'Create new account', 'أو': 'or', 'دخول كضيف': 'Continue as guest',
'بدون مسافات': 'No spaces', 'تأكيد كلمة المرور': 'Confirm password', 'إنشاء الحساب': 'Create account',
'← العودة لتسجيل الدخول': '← Back to login', 'جارٍ تحميل البيانات…': 'Loading data…',
'نظام إدارة معاملات\nالمندوب العام': 'General Agent\nTransactions System', 'م.ع': 'GA',
'📊 لوحة التحكم': '📊 Dashboard', '📁 التجديدات والمعاملات': '📁 Renewals & Transactions',
'🏢 الشركات': '🏢 Companies', '👥 الموظفون': '👥 Employees', '✅ المهام اليومية': '✅ Daily Tasks',
'🔔 التنبيهات ': '🔔 Alerts ', '🔔 التنبيهات': '🔔 Alerts', '📊 التقارير والتصدير': '📊 Reports & Export', '⚙️ الإعدادات': '⚙️ Settings',
'متابعة الشركات، التجديدات، الموظفين، والمهام اليومية': 'Tracking companies, renewals, employees, and daily tasks',
'بحث موحّد… (Ctrl+F)': 'Unified search… (Ctrl+F)', 'تبديل الوضع الليلي': 'Toggle dark mode',
'تسجيل الخروج': 'Log out', 'عرض التنبيهات': 'View alerts', '🔊 تذكير صوتي': '🔊 Sound reminder',
'📊 التقرير الشهري التلقائي': '📊 Automatic Monthly Report', '🖨️ طباعة': '🖨️ Print', 'إغلاق': 'Close',
'شركة مسجّلة': 'Registered companies', 'معاملة متأخرة': 'Overdue transactions',
'مهمة معلّقة اليوم': "Today's pending tasks", 'موظف مسجّل': 'Registered employees',
'لوحة التحكم — Dashboard': 'Dashboard', '📈 توزيع حالة المعاملات': '📈 Transaction Status Breakdown',
'🏢 أعلى الشركات (عدد المعاملات)': '🏢 Top Companies (transaction count)', '💰 إجمالي المصروفات الشهرية': '💰 Total Monthly Expenses',
'⚡ مؤشر أداء المندوب': '⚡ Agent Performance Index', 'معاملة مكتملة هذا الشهر': 'Transactions completed this month',
'سجل التجديدات والمعاملات': 'Renewals & Transactions Log', '📦 المعاملات المؤرشفة': '📦 Archived Transactions',
'+ إضافة معاملة': '+ Add Transaction', 'الشركة': 'Company', 'الموظف المعني (اختياري)': 'Related employee (optional)',
'— لا يوجد —': '— None —', 'نوع المعاملة': 'Transaction Type', '— اختر قالب —': '— Choose a template —',
'➕ إدخال يدوي': '➕ Manual entry', 'تجديد رخصة تجارية': 'Commercial License Renewal', 'تجديد سجل تجاري': 'Commercial Registration Renewal',
'تجديد إقامة موظف': 'Employee Residency Renewal', 'تجديد بطاقة عمل': 'Work Card Renewal',
'تجديد استمارة مركبة': 'Vehicle Registration Renewal', 'تجديد استمارة مركبة (سيارة)': 'Vehicle Registration Renewal (car)',
'تجديد رخصة قيادة': 'Driving License Renewal', 'تجديد تأمين مركبة': 'Vehicle Insurance Renewal',
'تجديد جواز سفر': 'Passport Renewal', 'معاملة بلدية': 'Municipality Transaction', 'معاملة بنكية': 'Bank Transaction',
'أخرى': 'Other', 'وصف / اسم المعاملة': 'Description / Transaction Name', 'مثال: تجديد رخصة فرع الوكرة': 'e.g. Al Wakrah branch license renewal',
'تاريخ الاستحقاق': 'Due Date', 'التكلفة / المصروفات (ريال)': 'Cost / Expenses (QAR)',
'حالة المعاملة': 'Transaction Status', '🆕 جديدة': '🆕 New', '🔄 قيد التنفيذ': '🔄 In Progress',
'⏳ بانتظار المستند': '⏳ Awaiting Document', '✅ مكتملة': '✅ Completed', 'ملاحظات': 'Notes',
'اختياري': 'Optional', 'المرفقات — اسحب الملفات هنا': 'Attachments — drag files here',
'📎 اسحب الملفات هنا أو اضغط لإضافة صور أو ملفات': '📎 Drag files here or click to add images or files',
'حفظ المعاملة': 'Save Transaction', 'إلغاء': 'Cancel', 'كل الشركات': 'All Companies',
'كل الحالات الزمنية': 'All Time Statuses', 'متأخرة': 'Overdue', 'قريبة': 'Upcoming', 'ضمن الوقت': 'On Time',
'كل مراحل المعاملة': 'All Transaction Stages', 'جديدة': 'New', 'قيد التنفيذ': 'In Progress',
'بانتظار المستند': 'Awaiting Document', 'مكتملة': 'Completed', 'بحث بالاسم…': 'Search by name…',
'شركات المجموعة': 'Group Companies', '+ إضافة شركة': '+ Add Company', 'اسم الشركة': 'Company Name',
'مثال: مجموعة الفلاح التجارية': 'e.g. Al-Falah Trading Group', 'رقم السجل التجاري': 'Commercial Registration No.',
'CR Number': 'CR Number', 'العنوان': 'Address', 'عنوان الشركة': 'Company address',
'رابط خرائط Google': 'Google Maps Link', 'لون مميز (HEX)': 'Accent Color (HEX)', 'جهات الاتصال': 'Contacts',
'+ إضافة جهة اتصال': '+ Add Contact', 'شعار الشركة (صورة)': 'Company Logo (image)',
'🖼️ اسحب الشعار هنا أو اضغط لاختيار صورة': '🖼️ Drag the logo here or click to choose an image',
'المرفقات الأخرى': 'Other Attachments', 'حفظ الشركة': 'Save Company',
'الموظفون والإقامات': 'Employees & Residencies', '+ إضافة موظف': '+ Add Employee',
'اسم الموظف': 'Employee Name', 'الاسم الكامل': 'Full name', 'رقم الإقامة / الهوية': 'Residency / ID Number',
'رقم الإقامة': 'Residency number', 'المسمى الوظيفي': 'Job Title', 'مثال: محاسب': 'e.g. Accountant',
'تواريخ الانتهاء المتعددة (إقامة، جواز سفر، رخصة قيادة…)': 'Multiple Expiry Dates (residency, passport, driving license…)',
'+ إضافة تاريخ انتهاء': '+ Add Expiry Date', 'حفظ الموظف': 'Save Employee',
'كل الحالات': 'All Statuses', 'منتهية': 'Expired', 'سارية': 'Valid', 'بحث بالاسم أو الرقم…': 'Search by name or number…',
'المهام اليومية': 'Daily Tasks', 'أضف مهمة جديدة…': 'Add a new task…', '🏢 بدون شركة': '🏢 No Company',
'أولوية عادية': 'Normal Priority', '🔴 عاجلة': '🔴 Urgent', 'موعد الاستحقاق': 'Due Date',
'مرة واحدة': 'Once', '🔄 يومية': '🔄 Daily', '🔄 أسبوعية': '🔄 Weekly', '🔄 شهرية': '🔄 Monthly',
'إضافة': 'Add', 'كل الأولويات': 'All Priorities', '🔴 العاجلة فقط': '🔴 Urgent only',
'كل المهام': 'All Tasks', 'غير منجزة': 'Not done', 'منجزة': 'Done', 'متأخرة عن الاستحقاق': 'Overdue',
'تنبيهات انتهاء الآجال': 'Expiry Alerts', 'تنبيه "قريبة" قبل الاستحقاق بـ': 'Alert "Upcoming" before due by',
'15 يوم': '15 days', '30 يوم': '30 days', '45 يوم': '45 days', '60 يوم': '60 days', '90 يوم': '90 days',
'تنبيه "عاجلة" قبل الاستحقاق بـ': 'Alert "Urgent" before due by', '3 أيام': '3 days', '7 أيام': '7 days',
'10 أيام': '10 days', '14 يوم': '14 days', '🔔 تفعيل تنبيهات المتصفح': '🔔 Enable browser notifications',
'التقارير والتصدير': 'Reports & Export', '📥 تصدير JSON (نسخة احتياطية)': '📥 Export JSON (backup)',
'📊 تصدير Excel (CSV)': '📊 Export Excel (CSV)', '📤 استيراد JSON': '📤 Import JSON',
'📤 استيراد Excel/CSV': '📤 Import Excel/CSV', '🖨️ طباعة تقرير المعاملات القادمة': '🖨️ Print upcoming transactions report',
'📧 نموذج بريد جاهز للإدارة': '📧 Ready-made email to management', 'معاينة تقرير المعاملات والإقامات القادمة': 'Preview of upcoming transactions & residencies report',
'الإعدادات': 'Settings', '👥 إدارة المستخدمين': '👥 User Management', 'اسم المستخدم الجديد': 'New username',
'الصلاحية': 'Role', 'مستخدم عادي': 'Regular User', 'مدير': 'Admin', '+ إضافة مستخدم': '+ Add User',
'📋 سجل التدقيق (آخر 100 فعل)': '📋 Audit Log (last 100 actions)', 'مسح جميع البيانات والبدء من جديد': 'Clear all data and start over',
'تم الحفظ ✓': 'Saved ✓', '⌨️ اختصارات: Ctrl+N معاملة جديدة | Ctrl+S حفظ | Ctrl+F بحث | Ctrl+D لوحة التحكم': '⌨️ Shortcuts: Ctrl+N new transaction | Ctrl+S save | Ctrl+F search | Ctrl+D dashboard',
'إقامة': 'Residency', 'جواز سفر': 'Passport', 'رخصة قيادة': 'Driving License', 'بطاقة عمل': 'Work Card',
'تأمين صحي': 'Health Insurance', 'الدور/المنصب': 'Role/Position', 'الهاتف': 'Phone', 'ملاحظات': 'Notes', 'حذف': 'Delete',
'عاجلة': 'Urgent', 'يوم متبقي': 'day(s) left', 'يوم تأخير': 'day(s) overdue', 'يوم': 'day', 'يوماً': 'days',
'تعديل': 'Edit', '🔄 نسخ كمعاملة جديدة': '🔄 Copy as new transaction', '📅 تقويم': '📅 Calendar',
'📦 أرشفة': '📦 Archive', '↩️ إلغاء الأرشفة': '↩️ Unarchive', 'مؤرشفة': 'Archived',
'لا توجد شركات — أضف شركة أولاً': 'No companies — add a company first', 'غير محدد': 'Not specified',
'لا توجد بيانات': 'No data', 'عن الشهر الماضي 🚀': 'vs last month 🚀', 'عن الشهر الماضي 📉': 'vs last month 📉',
' عن الشهر الماضي 🚀': ' vs last month 🚀', ' عن الشهر الماضي 📉': ' vs last month 📉',
'لا توجد شركات مسجّلة بعد. اضغط "إضافة شركة" للبدء.': 'No companies registered yet. Click "Add Company" to start.',
'لا يوجد موظفون مطابقون.': 'No matching employees.', 'لا توجد معاملات مطابقة.': 'No matching transactions.',
'المعاملات المرتبطة': 'Related transactions', 'رقم الإقامة': 'Residency number', 'المسمى الوظيفي': 'Job title',
'👁️ تفاصيل': '👁️ Details', '📞 جهات الاتصال': '📞 Contacts', '🗺️ الموقع': '🗺️ Location',
'فتح في خرائط Google': 'Open in Google Maps', '📋 ملخص': '📋 Summary', 'المعاملات': 'Transactions',
'إجمالي المصروفات': 'Total expenses', 'الشركة': 'Company', 'السجل التجاري': 'Commercial Registration',
'📄 تقرير الشركة': '📄 Company Report', '📊 تصدير تقرير (PDF/Print)': '📊 Export Report (PDF/Print)',
'الحالة العامة': 'Overall Status', 'واتساب': 'WhatsApp', 'بريد': 'Email', 'أضف تعليق/ملاحظة…': 'Add a comment/note…',
'لا توجد مهام بعد. أضف أول مهمة لهذا اليوم.': 'No tasks yet. Add the first task for today.',
'لا توجد مهام مطابقة لهذا التصفية.': 'No tasks match this filter.',
'اليوم': 'Today', 'غداً': 'Tomorrow', 'إرفاق ملف': 'Attach file', 'حفظ': 'Save',
'📊 إحصائيات الإنجاز الأسبوعية': '📊 Weekly Completion Stats', 'هذا الأسبوع': 'This week',
'سلسلة متتالية': 'Streak', 'معلّقة': 'Pending',
'أحد': 'Sun', 'إثنين': 'Mon', 'ثلاثاء': 'Tue', 'أربعاء': 'Wed', 'خميس': 'Thu', 'جمعة': 'Fri', 'سبت': 'Sat',
'لا توجد تنبيهات حالياً. جميع المعاملات والإقامات ضمن الوقت الآمن ✓': 'No alerts right now. All transactions and residencies are within a safe timeframe ✓',
'الإشعارات': 'Notifications', 'تحديد الكل مقروء': 'Mark all as read', 'لا توجد إشعارات': 'No notifications',
'لا توجد نتائج': 'No results', 'شركة': 'Company', 'معاملة': 'Transaction', 'موظف': 'Employee', 'مهمة': 'Task',
'لا يوجد مستخدمون مسجّلون': 'No registered users', 'لا توجد أفعال مسجّلة بعد': 'No actions logged yet',
'لا توجد معاملات أو إقامات قادمة للعرض': 'No upcoming transactions or residencies to show',
'لا توجد بيانات': 'No data',
'النوع': 'Type', 'العنوان': 'Title', 'التاريخ': 'Date', 'الحالة': 'Status', 'المتبقي': 'Remaining', 'التكلفة': 'Cost',
'الاسم': 'Name', 'تواريخ الانتهاء': 'Expiry dates', 'تقرير المعاملات': 'Transactions Report',
'تقرير المعاملات والإقامات القادمة': 'Upcoming Transactions & Residencies Report',
'تقرير شركة: ': 'Company Report: ', 'تنبيهات المندوب العام': 'Agent Alerts', 'تقرير ': 'Report ',
'✎': '✎', '💾': '💾', '✕': '✕', 'نظام إدارة المعاملات': 'Transactions Management System',
'تنبيه: ': 'Alert: ', 'تفاصيل: ': 'Details: ', 'الشركة: ': 'Company: ', 'التاريخ: ': 'Date: ',
'مصروفات ': 'Expenses ', 'الشهر الماضي: ': 'Last month: ',
'العنوان': 'Address', 'ر.ق': 'QAR', '📋 المعاملات المكتملة': '📋 Completed Transactions',
'🏢 الشركات الجديدة': '🏢 New Companies', '👥 الموظفون الجدد': '👥 New Employees', '💰 إجمالي المصروفات': '💰 Total Expenses',
'خلال': 'in', 'إرفاق ملف': 'Attach file', 'يومية': 'Daily', 'أسبوعية': 'Weekly', 'شهرية': 'Monthly',
'إلغاء': 'Cancel', 'حفظ': 'Save', 'الموظفون': 'Employees', 'مستخدم': 'User',
'تعذر حفظ بيانات المستخدم (قد تكون الذاكرة المحلية ممتلئة أو معطّلة في المتصفح).': 'Could not save user data (local storage may be full or disabled in the browser).',
'الرجاء إدخال اسم المستخدم وكلمة المرور': 'Please enter a username and password',
'اسم المستخدم أو كلمة المرور غير صحيحة': 'Incorrect username or password',
'تسجيل الخروج؟': 'Log out?',
'الرجاء ملء جميع الحقول': 'Please fill in all fields',
'كلمتا المرور غير متطابقتين': 'The passwords do not match',
'اسم المستخدم قصير جداً': 'Username is too short',
'اسم المستخدم موجود مسبقاً': 'Username already exists',
'تم إنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول.': 'Account created successfully! You can now log in.',
'فقط المدير يمكنه إضافة مستخدمين': 'Only an admin can add users',
'الرجاء ملء الحقول': 'Please fill in the fields',
'غير مصرّح': 'Not authorized',
'لا يمكنك حذف حسابك الحالي': "You can't delete your own account",
'حذف المستخدم؟ لن يحذف بياناته المخزّنة.': "Delete user? Their stored data won't be deleted.",
'حجم البيانات اقترب من الحد الأقصى (5 ميجابايت).': 'Data size is approaching the maximum limit (5 MB).',
'تعذر حفظ البيانات.': 'Could not save the data.',
'الملف "': 'The file "', '" أكبر من 8 ميجابايت.': '" is larger than 8 MB.',
'الرجاء إدخال اسم الشركة': "Please enter the company's name",
'هل تريد حذف هذه الشركة؟ سيتم إبقاء المعاملات المرتبطة بها لكنها ستظهر كـ"غير محدد".': 'Delete this company? Related transactions will be kept but shown as "Unspecified".',
'الرجاء اختيار الشركة': 'Please select the company',
'الرجاء إدخال وصف المعاملة': "Please enter the transaction's description",
'الرجاء تحديد تاريخ الاستحقاق': 'Please set the due date',
'هل تريد حذف هذه المعاملة؟': 'Delete this transaction?',
'تم إنشاء المعاملة الجديدة بتاريخ: ': 'New transaction created dated: ',
'الرجاء إدخال اسم الموظف': "Please enter the employee's name",
'الرجاء إضافة تاريخ انتهاء واحد على الأقل': 'Please add at least one expiry date',
'هل تريد حذف هذا الموظف؟': 'Delete this employee?',
'حدث خطأ أثناء إضافة المهمة. حاول مرة أخرى.': 'An error occurred while adding the task. Please try again.',
'نص المهمة لا يمكن أن يكون فارغاً': 'Task text cannot be empty',
'استيراد البيانات سيستبدل البيانات الحالية لهذا المستخدم. هل أنت متأكد؟': "Importing data will replace this user's current data. Are you sure?",
'تم الاستيراد بنجاح!': 'Imported successfully!',
'ملف غير صالح: ': 'Invalid file: ',
'تم استيراد ': 'Imported ', ' شركة بنجاح!': ' compan(y/ies) successfully!',
'لم يتم استيراد أي بيانات جديدة. تأكد من تنسيق الملف (اسم الشركة, السجل التجاري, جهة الاتصال).': 'No new data was imported. Please check the file format (company name, CR number, contact).',
'خطأ في الاستيراد: ': 'Import error: ',
'تعذر تشغيل الصوت في هذا المتصفح.': 'Could not play sound in this browser.',
'هذا المتصفح لا يدعم تنبيهات النظام.': 'This browser does not support system notifications.',
'تعذر تفعيل تنبيهات المتصفح.': 'Could not enable browser notifications.',
'سيتم حذف جميع البيانات (الشركات، المعاملات، الموظفون، المهام، والمرفقات) نهائياً. هل أنت متأكد؟': 'All data (companies, transactions, employees, tasks, and attachments) will be permanently deleted. Are you sure?',
'إضافة شركة': 'Add company', 'تعديل شركة': 'Edit company', 'حذف شركة': 'Delete company',
'إضافة معاملة': 'Add transaction', 'تعديل معاملة': 'Edit transaction', 'حذف معاملة': 'Delete transaction',
'نسخ معاملة': 'Copy transaction', 'أرشفة معاملة': 'Archive transaction', 'إلغاء أرشفة': 'Unarchive',
'إضافة موظف': 'Add employee', 'تعديل موظف': 'Edit employee', 'حذف موظف': 'Delete employee',
'إضافة مهمة': 'Add task', 'حذف مهمة': 'Delete task', 'إضافة مستخدم': 'Add user',
'تصدير JSON': 'Export JSON', 'تصدير CSV': 'Export CSV', 'استيراد JSON': 'Import JSON',
'تم إضافة شركة جديدة: ': 'New company added: ', 'معاملة جديدة: ': 'New transaction: ',
'موظف جديد: ': 'New employee: ', 'تم إنشاء نسخة احتياطية تلقائية أسبوعية': 'A weekly automatic backup was created',
'مستخدم جديد: ': 'New user: ', 'تصدير نسخة احتياطية': 'Export backup', 'استيراد نسخة احتياطية': 'Import backup',
'أيام': 'days',
'تنبيهات المتصفح غير متاحة في هذه البيئة.': 'Browser notifications are not available in this environment.',
'تنبيهات المتصفح مُفعّلة ✓': 'Browser notifications are enabled ✓',
'تم رفض إذن التنبيهات من إعدادات المتصفح.': 'Notification permission was denied in browser settings.',
'تنبيهات المتصفح غير مفعّلة بعد.': 'Browser notifications are not enabled yet.',
' معاملة/إقامة متأخرة، ': ' overdue transaction(s)/residency(ies), ',
' تقترب من الاستحقاق.': ' approaching due date.',
'السلام عليكم،': 'Dear Sir/Madam,',
'التقرير اليومي لمعاملات المندوب العام:': "Daily report of the General Agent's transactions:",
'▪️ معاملات متأخرة (': '▪️ Overdue transactions (',
'▪️ معاملات عاجلة (': '▪️ Urgent transactions (',
'مع التحية،': 'Regards,',
'تقرير المعاملات المتأخرة والعاجلة - ': 'Overdue & Urgent Transactions Report - ',
'تقرير المعاملات والإقامات — ': 'Transactions & Residencies Report — ',
' (نسخ)': ' (copy)', 'تم النسخ من معاملة سابقة بتاريخ ': 'Copied from a previous transaction dated ',
' معاملة/إقامة متأخرة': ' overdue transaction(s)/residency(ies)', ' و ': ' and ',
' تقترب من الاستحقاق خلال ': ' approaching due within ', ' أيام': ' days',
' (مدير)': ' (Admin)', 'تصدير تقرير Excel': 'Export Excel report',
};

const DYNAMIC_CONTAINER_IDS = ['companyGrid','renewalList','employeeGrid','taskList','alertsContent','auditList','userList','notifDropdown','searchDropdown','reportPreviewContent','monthlyModalContent','companyModalContent','statusChartLegend','topCompaniesChart','expensesChart','taskStatsBar','datesContainer','contactsContainer'];
function applyStaticTranslations() {
  const lang = state.settings.language || 'ar';
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  document.body.classList.toggle('lang-en', lang === 'en');
  if (!document.title.__orig) document.title.__orig = true;
  document.title = T('نظام إدارة معاملات المندوب العام — النسخة الشاملة المحسّنة');
  const langBtn = document.getElementById('langToggle');
  if (langBtn) langBtn.textContent = lang === 'en' ? 'AR' : 'EN';
  const langBtnPreLogin = document.getElementById('langTogglePreLogin');
  if (langBtnPreLogin) langBtnPreLogin.textContent = lang === 'en' ? 'AR' : 'EN';
  const dynSelector = DYNAMIC_CONTAINER_IDS.map(id => '#' + id).join(',');
  document.querySelectorAll('button, label, h1, h2, h3, h4, span, div, a, small, option, td, th, p').forEach(el => {
    if (el.children.length > 0) return; // leaf elements only
    if (el.closest(dynSelector)) return; // skip content rendered dynamically (handled by render functions)
    const txt = el.dataset.orig !== undefined ? el.dataset.orig : el.textContent;
    if (!/[\u0600-\u06FF]/.test(txt)) return;
    if (el.dataset.orig === undefined) el.dataset.orig = txt;
    el.textContent = T(el.dataset.orig);
  });
  document.querySelectorAll('[placeholder]').forEach(el => {
    if (el.dataset.origPh === undefined) el.dataset.origPh = el.getAttribute('placeholder');
    el.setAttribute('placeholder', T(el.dataset.origPh));
  });
  document.querySelectorAll('[title]').forEach(el => {
    if (el.dataset.origTitle === undefined) el.dataset.origTitle = el.getAttribute('title');
    el.setAttribute('title', T(el.dataset.origTitle));
  });
  // زر تبويب التنبيهات يحتوي نص + عنصر شارة فرعي، لذا نترجم عقدة النص الأولى فقط
  const alertsBtn = document.querySelector('.tab-btn[data-tab="alerts"]');
  if (alertsBtn && alertsBtn.childNodes[0]) alertsBtn.childNodes[0].textContent = T('🔔 التنبيهات ');
}
const GLOBAL_LANG_KEY = 'agent-lang-pref';
function toggleLanguage() {
  state.settings.language = (state.settings.language === 'en') ? 'ar' : 'en';
  try { localStorage.setItem(GLOBAL_LANG_KEY, state.settings.language); } catch (e) {}
  applyStaticTranslations();
  renderAll();
  saveState();
}
// يبدّل لغة شاشة تسجيل الدخول قبل دخول أي مستخدم، ويحفظ التفضيل ليُستخدم في المرات القادمة
function togglePreLoginLanguage() {
  state.settings.language = (state.settings.language === 'en') ? 'ar' : 'en';
  try { localStorage.setItem(GLOBAL_LANG_KEY, state.settings.language); } catch (e) {}
  applyStaticTranslations();
}
// يطبّق آخر لغة اختارها المستخدم (إن وجدت) على شاشة تسجيل الدخول قبل تسجيل الدخول
(function initPreLoginLanguage() {
  try {
    const saved = localStorage.getItem(GLOBAL_LANG_KEY);
    if (saved === 'en' || saved === 'ar') state.settings.language = saved;
  } catch (e) {}
  applyStaticTranslations();
})();


// ===================== ENCRYPTION =====================
function xorEncrypt(text, key) {
  if (!key) return text;
  let out = '';
  for (let i = 0; i < text.length; i++) {
    out += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return btoa(unescape(encodeURIComponent(out)));
}
function xorDecrypt(b64, key) {
  if (!key) return b64;
  try {
    const text = decodeURIComponent(escape(atob(b64)));
    let out = '';
    for (let i = 0; i < text.length; i++) {
      out += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return out;
  } catch (e) { return b64; }
}

// ===================== AUTH =====================
function getUserStorageKey(username) { return 'agent-state-v3-' + (username || 'guest'); }
function getUsersKey() { return 'agent-users-v3'; }
function loadUsers() { try { const raw = localStorage.getItem(getUsersKey()); if (raw) return JSON.parse(raw); } catch (e) {} return []; }
function saveUsers(users) { try { localStorage.setItem(getUsersKey(), JSON.stringify(users)); } catch (e) { console.error('تعذر حفظ المستخدمين', e); alert(T('تعذر حفظ بيانات المستخدم (قد تكون الذاكرة المحلية ممتلئة أو معطّلة في المتصفح).')); } }
function hashPass(pass) { let h = 0; for (let i = 0; i < pass.length; i++) { h = ((h << 5) - h) + pass.charCodeAt(i); h |= 0; } return 'h' + Math.abs(h).toString(16); }

function showLogin() { document.getElementById('loginForm').style.display = 'block'; document.getElementById('registerForm').style.display = 'none'; }
function showRegister() { document.getElementById('loginForm').style.display = 'none'; document.getElementById('registerForm').style.display = 'block'; }

async function doLogin() {
  const u = document.getElementById('loginUser').value.trim();
  const p = document.getElementById('loginPass').value;
  if (!u || !p) { alert(T('الرجاء إدخال اسم المستخدم وكلمة المرور')); return; }
  if (supabaseClient) {
    if (!u.includes('@')) { alert('أدخل البريد الإلكتروني نفسه الذي سجلت به في Supabase.'); return; }
    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email: u, password: p });
      if (error) {
        const message = error.message.toLowerCase().includes('email not confirmed')
          ? 'أكد بريدك الإلكتروني من الرسالة التي أرسلها Supabase ثم حاول مرة أخرى.'
          : (error.message || T('اسم المستخدم أو كلمة المرور غير صحيحة'));
        alert(message);
        return;
      }
      supabaseUser = data.user;
      const profile = await loadSupabaseProfile(supabaseUser.id);
      await loginUser({ id: supabaseUser.id, username: supabaseUser.email || u, email: supabaseUser.email || u, role: profile?.role || 'user' });
    } catch (error) {
      alert('تعذر الاتصال بـ Supabase. تحقق من اتصال الإنترنت ثم حاول مرة أخرى.');
    }
    return;
  }
  const users = loadUsers();
  const found = users.find(x => x.username === u && x.passwordHash === hashPass(p));
  if (!found) { alert(T('اسم المستخدم أو كلمة المرور غير صحيحة')); return; }
  loginUser(found);
}
function loginAsGuest() { loginUser({ username: 'guest', role: 'user' }); }

async function loginUser(user) {
  state.currentUser = user;
  currentUserKey = getUserStorageKey(user.username);
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  document.getElementById('userNameDisplay').textContent = user.username + (user.role === 'admin' ? T(' (مدير)') : '');
  await loadState();
}
function doLogout() { if (!confirm(T('تسجيل الخروج؟'))) return; location.reload(); }

async function doRegister() {
  const u = document.getElementById('regUser').value.trim();
  const p = document.getElementById('regPass').value;
  const p2 = document.getElementById('regPass2').value;
  if (!u || !p) { alert(T('الرجاء ملء جميع الحقول')); return; }
  if (p !== p2) { alert(T('كلمتا المرور غير متطابقتين')); return; }
  if (u.length < 3) { alert(T('اسم المستخدم قصير جداً')); return; }
  if (supabaseClient) {
    if (!u.includes('@')) { alert('أدخل البريد الإلكتروني المستخدم في Supabase'); return; }
    const { error } = await supabaseClient.auth.signUp({ email: u, password: p });
    if (error) { alert(error.message); return; }
    alert(T('تم إنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول.'));
    showLogin();
    return;
  }
  let users = loadUsers();
  if (users.find(x => x.username === u)) { alert(T('اسم المستخدم موجود مسبقاً')); return; }
  users.push({ id: uid(), username: u, passwordHash: hashPass(p), role: 'user', createdAt: Date.now() });
  saveUsers(users);
  alert(T('تم إنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول.'));
  showLogin();
}

function addUser() {
  if (!state.currentUser || state.currentUser.role !== 'admin') { alert(T('فقط المدير يمكنه إضافة مستخدمين')); return; }
  const u = document.getElementById('newUserName').value.trim();
  const p = document.getElementById('newUserPass').value;
  const r = document.getElementById('newUserRole').value;
  if (!u || !p) { alert(T('الرجاء ملء الحقول')); return; }
  let users = loadUsers();
  if (users.find(x => x.username === u)) { alert(T('اسم المستخدم موجود مسبقاً')); return; }
  users.push({ id: uid(), username: u, passwordHash: hashPass(p), role: r, createdAt: Date.now() });
  saveUsers(users);
  document.getElementById('newUserName').value = ''; document.getElementById('newUserPass').value = '';
  renderUsers();
  logAudit(T('إضافة مستخدم'), 'user', u, T('مستخدم جديد: ') + u + ' (' + r + ')');
  flashSaved();
}
function deleteUser(id) {
  if (!state.currentUser || state.currentUser.role !== 'admin') { alert(T('غير مصرّح')); return; }
  let users = loadUsers();
  const target = users.find(x => x.id === id);
  if (target && target.username === state.currentUser.username) { alert(T('لا يمكنك حذف حسابك الحالي')); return; }
  if (!confirm(T('حذف المستخدم؟ لن يحذف بياناته المخزّنة.'))) return;
  users = users.filter(x => x.id !== id); saveUsers(users); renderUsers();
}
async function loadSupabaseProfile(userId) {
  if (!supabaseClient) return null;
  const { data } = await supabaseClient.from('profiles').select('role, username').eq('id', userId).maybeSingle();
  return data || null;
}
function renderUsers() {
  const list = document.getElementById('userList');
  const users = loadUsers();
  if (users.length === 0) { list.innerHTML = '<div class="empty">' + T('لا يوجد مستخدمون مسجّلون') + '</div>'; return; }
  list.innerHTML = users.map(u => '<div class="user-row"><div><span class="uname">' + escapeHtml(u.username) + '</span><span class="urole">' + T(u.role === 'admin' ? 'مدير' : 'مستخدم') + '</span></div>' + (state.currentUser && state.currentUser.role === 'admin' && u.username !== state.currentUser.username ? '<button class="btn danger small" onclick="deleteUser(\'' + u.id + '\')">' + T('حذف') + '</button>' : '') + '</div>').join('');
}

// ===================== STORAGE =====================
async function loadState() {
  document.getElementById('loadingScreen').style.display = 'flex';
  try {
    let raw = localStorage.getItem(currentUserKey);
    if (supabaseClient && supabaseUser) {
      const { data, error } = await supabaseClient.from('user_state').select('data').eq('user_id', supabaseUser.id).maybeSingle();
      if (!error && data?.data) raw = JSON.stringify(data.data);
    }
    if (raw) {
      const key = state.currentUser ? state.currentUser.passwordHash || '' : '';
      const decrypted = key ? xorDecrypt(raw, key) : raw;
      const parsed = JSON.parse(decrypted);
      state.companies = parsed.companies || [];
      state.renewals = parsed.renewals || [];
      state.employees = parsed.employees || [];
      state.tasks = parsed.tasks || [];
      state.taskCompletions = parsed.taskCompletions || [];
      state.auditLog = parsed.auditLog || [];
      state.notifications = parsed.notifications || [];
      state.settings = Object.assign({ alertDays: 30, urgentDays: 7, lastNotifiedDate: null, darkMode: false, autoBackup: true, lastBackupDate: null, monthlyReportShown: null, language: 'ar' }, parsed.settings || {});
    }
  } catch (e) { console.log('بدء سجل جديد'); }
  try { localStorage.setItem(GLOBAL_LANG_KEY, state.settings.language); } catch (e) {}
  state.companies.forEach(c => { c.attachments = c.attachments || []; c.contacts = c.contacts || []; c.logo = c.logo || null; });
  state.renewals.forEach(r => { r.attachments = r.attachments || []; r.comments = r.comments || []; r.archived = r.archived || false; r.cost = r.cost || 0; r.status = r.status || 'جديدة'; r.employeeId = r.employeeId || ''; });
  state.employees.forEach(e => { e.attachments = e.attachments || []; e.dates = e.dates || [{type:'إقامة',date:e.expiryDate || '',notes:''}]; });
  if (!Array.isArray(state.tasks)) state.tasks = [];
  if (!Array.isArray(state.taskCompletions)) state.taskCompletions = [];
  state.tasks.forEach(t => { t.attachments = t.attachments || []; t.recurrence = t.recurrence || ''; t.nextDate = t.nextDate || ''; t.priority = t.priority || ''; t.dueDate = t.dueDate || ''; t.companyId = t.companyId || ''; });
  if (state.settings.darkMode) document.body.classList.add('dark-mode');
  applyStaticTranslations();
  setTimeout(() => {
    document.getElementById('loadingScreen').style.display = 'none';
    checkRecurringTasks(); // إصلاح: كانت هذه الدالة معرّفة ولا يتم استدعاؤها أبداً، فكانت المهام اليومية/الأسبوعية/الشهرية المكتملة لا تتجدد تلقائياً
    renderAll();
    updateNotifStatus();
    checkAndNotify(false);
    checkMonthlyReport();
    setupAutoBackup();
    setupKeyboardShortcuts();
    // إعادة فحص المهام المتكررة كل دقيقة (لتغطية حالة بقاء الصفحة مفتوحة عبر منتصف الليل)
    setInterval(() => { checkRecurringTasks(); renderTasks(); renderStats(); }, 60000);
  }, 400);
}

async function saveState() {
  try {
    const json = JSON.stringify(state);
    if (json.length > 4.5 * 1024 * 1024) { alert(T('حجم البيانات اقترب من الحد الأقصى (5 ميجابايت).')); }
    const key = state.currentUser ? state.currentUser.passwordHash || '' : '';
    const encrypted = key ? xorEncrypt(json, key) : json;
    localStorage.setItem(currentUserKey, encrypted);
    if (supabaseClient && supabaseUser) {
      const cloudState = JSON.parse(json);
      delete cloudState.currentUser;
      delete cloudState.users;
      const { error } = await supabaseClient.from('user_state').upsert({ user_id: supabaseUser.id, data: cloudState, updated_at: new Date().toISOString() });
      if (error) throw error;
    }
    flashSaved();
  } catch (e) { console.error('تعذر الحفظ', e); alert(T('تعذر حفظ البيانات.')); }
}
function flashSaved() { const bar = document.getElementById('saveBar'); bar.classList.add('show'); setTimeout(() => bar.classList.remove('show'), 1200); }

// ===================== UTILS =====================
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function fmtDate(d) { if (!d) return ''; const dt = new Date(d + 'T00:00:00'); return dt.toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' }); }
function daysUntil(dateStr) { const today = new Date(); today.setHours(0,0,0,0); const target = new Date(dateStr + 'T00:00:00'); return Math.round((target - today) / (1000 * 60 * 60 * 24)); }
function statusOf(dateStr) { const d = daysUntil(dateStr); if (d < 0) return 'overdue'; if (d <= state.settings.urgentDays) return 'urgent'; if (d <= state.settings.alertDays) return 'soon'; return 'ok'; }
function statusLabel(s) { return T(s === 'overdue' ? 'متأخرة' : s === 'urgent' ? 'عاجلة' : s === 'soon' ? 'قريبة' : 'ضمن الوقت'); }
function escapeHtml(str) { const div = document.createElement('div'); div.textContent = str ?? ''; return div.innerHTML; }

// ===================== AUDIT & NOTIFICATIONS =====================
function logAudit(action, entityType, entityId, details) {
  if (!state.currentUser) return;
  state.auditLog.unshift({ id: uid(), user: state.currentUser.username, action, entityType, entityId: entityId || '', details: details || '', timestamp: new Date().toISOString() });
  if (state.auditLog.length > 500) state.auditLog = state.auditLog.slice(0, 500);
}
function addNotification(text, type) {
  state.notifications.unshift({ id: uid(), text, type: type || 'info', date: new Date().toISOString(), read: false });
  if (state.notifications.length > 50) state.notifications = state.notifications.slice(0, 50);
  renderNotifications();
}
function renderNotifications() {
  const dropdown = document.getElementById('notifDropdown');
  const badge = document.getElementById('notifBadge');
  const unread = state.notifications.filter(n => !n.read).length;
  badge.style.display = unread > 0 ? 'flex' : 'none';
  badge.textContent = unread;
  if (state.notifications.length === 0) { dropdown.innerHTML = '<div class="notif-dropdown-header">' + T('الإشعارات') + '</div><div class="notif-item">' + T('لا توجد إشعارات') + '</div>'; return; }
  dropdown.innerHTML = '<div class="notif-dropdown-header"><span>' + T('الإشعارات') + '</span><button class="btn danger small" onclick="markAllNotifRead()">' + T('تحديد الكل مقروء') + '</button></div>' +
    state.notifications.map(n => '<div class="notif-item ' + (n.read ? '' : 'unread') + '" onclick="markNotifRead(\'' + n.id + '\')">' + escapeHtml(n.text) + '<div class="notif-time">' + new Date(n.date).toLocaleString(dateLocale()) + '</div></div>').join('');
}
function positionDropdown(dropdownEl, anchorEl) {
  // نموضع القائمة المنسدلة بـ position:fixed بالاعتماد على الإحداثيات الفعلية للعنصر المرجعي،
  // بدل الاعتماد على position:absolute داخل الهيدر (الذي كان overflow:hidden يُخفي القائمة بسببه)
  const rect = anchorEl.getBoundingClientRect();
  const dropdownWidth = dropdownEl.offsetWidth || 340;
  let left = rect.left;
  if (left + dropdownWidth > window.innerWidth - 10) left = window.innerWidth - dropdownWidth - 10;
  if (left < 10) left = 10;
  dropdownEl.style.top = (rect.bottom + 8) + 'px';
  dropdownEl.style.left = left + 'px';
}
function toggleNotifDropdown() {
  const dropdown = document.getElementById('notifDropdown');
  const willShow = !dropdown.classList.contains('show');
  document.getElementById('searchDropdown').classList.remove('show');
  dropdown.classList.toggle('show', willShow);
  if (willShow) positionDropdown(dropdown, document.getElementById('notifBell'));
}
document.addEventListener('click', (e) => {
  const notifDropdown = document.getElementById('notifDropdown');
  const notifBell = document.getElementById('notifBell');
  if (notifDropdown.classList.contains('show') && !notifDropdown.contains(e.target) && !notifBell.contains(e.target)) {
    notifDropdown.classList.remove('show');
  }
  const searchDropdown = document.getElementById('searchDropdown');
  const searchBox = document.querySelector('.header-search');
  if (searchDropdown.classList.contains('show') && !searchBox.contains(e.target)) {
    searchDropdown.classList.remove('show');
  }
});
window.addEventListener('resize', () => {
  const notifDropdown = document.getElementById('notifDropdown');
  if (notifDropdown.classList.contains('show')) positionDropdown(notifDropdown, document.getElementById('notifBell'));
  const searchDropdown = document.getElementById('searchDropdown');
  if (searchDropdown.classList.contains('show')) positionDropdown(searchDropdown, document.querySelector('.header-search'));
});
function markNotifRead(id) { const n = state.notifications.find(x => x.id === id); if (n) n.read = true; renderNotifications(); saveState(); }
function markAllNotifRead() { state.notifications.forEach(n => n.read = true); renderNotifications(); saveState(); }

function renderAudit() {
  const list = document.getElementById('auditList');
  const items = state.auditLog.slice(0, 100);
  if (items.length === 0) { list.innerHTML = '<div class="empty">' + T('لا توجد أفعال مسجّلة بعد') + '</div>'; return; }
  list.innerHTML = items.map(a => '<div class="audit-item"><div><span class="audit-user">' + escapeHtml(a.user) + '</span> <span class="audit-action">' + escapeHtml(T(a.action)) + '</span>' + (a.details ? '<span style="color:var(--ink-soft)">— ' + escapeHtml(a.details) + '</span>' : '') + '</div><div class="audit-time">' + new Date(a.timestamp).toLocaleString(dateLocale()) + '</div></div>').join('');
}

// ===================== ATTACHMENTS & DRAG DROP =====================
function readFileAsDataURL(file) { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); }); }
function compressImageDataUrl(dataUrl, maxDim, quality) {
  maxDim = maxDim || 1280; quality = quality || 0.72;
  return new Promise((resolve) => { const img = new Image(); img.onload = () => { let w = img.width, h = img.height; if (w > maxDim || h > maxDim) { if (w >= h) { h = Math.round(h * maxDim / w); w = maxDim; } else { w = Math.round(w * maxDim / h); h = maxDim; } } const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, w, h); try { resolve(canvas.toDataURL('image/jpeg', quality)); } catch (e) { resolve(dataUrl); } }; img.onerror = () => resolve(dataUrl); img.src = dataUrl; });
}
async function filesToAttachments(fileList) {
  const files = Array.from(fileList || []); const out = [];
  for (const file of files) {
    if (file.size > MAX_FILE_BYTES) { alert(T('الملف "') + file.name + T('" أكبر من 8 ميجابايت.')); continue; }
    let dataUrl; try { dataUrl = await readFileAsDataURL(file); } catch (e) { continue; }
    const isImage = file.type.startsWith('image/');
    if (isImage) { try { dataUrl = await compressImageDataUrl(dataUrl); } catch (e) { } }
    out.push({ id: uid(), name: file.name, type: isImage ? 'image/jpeg' : (file.type || 'application/octet-stream'), isImage, size: dataUrl.length, data: dataUrl, addedAt: Date.now() });
  }
  return out;
}
function fileIconFor(name) { const ext = (name.split('.').pop() || '').toLowerCase(); if (ext === 'pdf') return '📕'; if (ext === 'doc' || ext === 'docx') return '📘'; if (ext === 'xls' || ext === 'xlsx') return '📗'; return '📄'; }
function registerAttachment(a) { attachmentIndex[a.id] = a; return a; }
function attachChipHtml(a, removable, onRemoveJs) {
  registerAttachment(a);
  const thumb = a.isImage ? '<img class="thumb" src="' + a.data + '" onclick="viewAttachmentById(\'' + a.id + '\')">' : '<div class="fico" onclick="viewAttachmentById(\'' + a.id + '\')">' + fileIconFor(a.name) + '</div>';
  const removeBtn = removable ? '<button class="arem" title="' + T('حذف') + '" onclick="event.stopPropagation();' + onRemoveJs + '">✕</button>' : '';
  return '<div class="attach-chip">' + thumb + '<span class="aname" onclick="viewAttachmentById(\'' + a.id + '\')" title="' + escapeHtml(a.name) + '">' + escapeHtml(a.name) + '</span>' + removeBtn + '</div>';
}
function renderAttachListReadOnly(list) { if (!list || list.length === 0) return ''; return list.map(a => attachChipHtml(a, false, '')).join(''); }
function viewAttachmentById(id) {
  const a = attachmentIndex[id]; if (!a) return;
  if (a.isImage) { document.getElementById('lightboxImg').src = a.data; document.getElementById('lightboxName').textContent = a.name; document.getElementById('lightbox').classList.add('show'); }
  else { const link = document.createElement('a'); link.href = a.data; link.download = a.name; document.body.appendChild(link); link.click(); document.body.removeChild(link); }
}
function closeLightbox() { document.getElementById('lightbox').classList.remove('show'); }
function renderStagedGrid(kind) {
  const map = { company: 'cAttachGrid', companyLogo: 'cLogoGrid', renewal: 'rAttachGrid', employee: 'eAttachGrid' };
  const grid = document.getElementById(map[kind]);
  if (kind === 'companyLogo') { if (grid && stagedAttachments.companyLogo) grid.innerHTML = attachChipHtml(stagedAttachments.companyLogo, true, 'removeStagedLogo()'); else if (grid) grid.innerHTML = ''; return; }
  const list = stagedAttachments[kind];
  if (grid) grid.innerHTML = list.map(a => attachChipHtml(a, true, 'removeStagedAttachment(\'' + kind + '\',\'' + a.id + '\')')).join('');
}
function removeStagedAttachment(kind, attId) { stagedAttachments[kind] = stagedAttachments[kind].filter(a => a.id !== attId); renderStagedGrid(kind); }
function removeStagedLogo() { stagedAttachments.companyLogo = null; renderStagedGrid('companyLogo'); }

function handleDragOver(e) { e.preventDefault(); e.currentTarget.classList.add('dragover'); }
function handleDragLeave(e) { e.currentTarget.classList.remove('dragover'); }
async function handleDrop(e, kind) {
  e.preventDefault(); e.currentTarget.classList.remove('dragover');
  const files = e.dataTransfer.files;
  if (kind === 'companyLogo') {
    const atts = await filesToAttachments(files);
    if (atts.length) { stagedAttachments.companyLogo = atts[0]; renderStagedGrid('companyLogo'); }
  } else {
    const atts = await filesToAttachments(files);
    stagedAttachments[kind].push(...atts); renderStagedGrid(kind);
  }
}

document.getElementById('cFile').addEventListener('change', async (e) => { const newAtts = await filesToAttachments(e.target.files); stagedAttachments.company.push(...newAtts); renderStagedGrid('company'); e.target.value = ''; });
document.getElementById('cLogoFile').addEventListener('change', async (e) => { const atts = await filesToAttachments(e.target.files); if (atts.length) { stagedAttachments.companyLogo = atts[0]; } renderStagedGrid('companyLogo'); e.target.value = ''; });
document.getElementById('rFile').addEventListener('change', async (e) => { const newAtts = await filesToAttachments(e.target.files); stagedAttachments.renewal.push(...newAtts); renderStagedGrid('renewal'); e.target.value = ''; });
document.getElementById('eFile').addEventListener('change', async (e) => { const newAtts = await filesToAttachments(e.target.files); stagedAttachments.employee.push(...newAtts); renderStagedGrid('employee'); e.target.value = ''; });

function triggerTaskFile(id) { taskFileTargetId = id; document.getElementById('taskFileShared').click(); }
document.getElementById('taskFileShared').addEventListener('change', async (e) => {
  if (!taskFileTargetId) { e.target.value = ''; return; }
  const newAtts = await filesToAttachments(e.target.files);
  const t = state.tasks.find(t => t.id === taskFileTargetId);
  if (t && newAtts.length) { t.attachments = t.attachments || []; t.attachments.push(...newAtts); renderAll(); await saveState(); }
  e.target.value = ''; taskFileTargetId = null;
});
async function removeTaskAttachment(taskId, attId) { const t = state.tasks.find(t => t.id === taskId); if (!t) return; t.attachments = (t.attachments || []).filter(a => a.id !== attId); renderAll(); await saveState(); }

// ===================== RENDERING =====================
function renderAll() {
  syncSettingsUI(); renderStats(); renderCompanySelects(); renderCompanies(); renderRenewals(); renderEmployees(); renderTasks(); renderAlertBanner(); renderAlertsPanel(); renderReportPreview(); renderAudit(); renderUsers(); renderDashboard(); renderNotifications();
  document.getElementById('todayBadge').textContent = new Date().toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
function syncSettingsUI() {
  document.getElementById('setAlertDays').value = state.settings.alertDays;
  document.getElementById('setUrgentDays').value = state.settings.urgentDays;
  document.getElementById('lblSoonDays').textContent = state.settings.alertDays;
  document.getElementById('lblUrgentDays').textContent = state.settings.urgentDays;
}

function computeAlertLists() {
  const soonDays = state.settings.alertDays; const urgentDays = state.settings.urgentDays;
  const overdue = [], urgent = [], soon = [];
  state.renewals.filter(r => !r.archived).forEach(r => {
    const d = daysUntil(r.date);
    if (d < 0) overdue.push(r); else if (d <= urgentDays) urgent.push(r); else if (d <= soonDays) soon.push(r);
  });
  state.employees.forEach(e => {
    (e.dates || []).forEach(dt => {
      if (!dt.date) return;
      const d = daysUntil(dt.date);
      const item = { ...e, _isEmp: true, _dateType: dt.type, title: dt.type + ': ' + e.name, type: dt.type, companyId: e.companyId, expiryDate: dt.date };
      if (d < 0) overdue.push(item); else if (d <= urgentDays) urgent.push(item); else if (d <= soonDays) soon.push(item);
    });
  });
  const byDate = (a, b) => new Date(a.date || a.expiryDate) - new Date(b.date || b.expiryDate);
  overdue.sort(byDate); urgent.sort(byDate); soon.sort(byDate);
  return { overdue, urgent, soon };
}

function renderStats() {
  const total = state.companies.length;
  const { overdue, urgent, soon } = computeAlertLists();
  const pendingTasks = state.tasks.filter(t => !t.done).length;
  const empCount = state.employees.length;
  document.getElementById('statTotalSeal').textContent = total; document.getElementById('statTotalNum').textContent = total;
  document.getElementById('statOverdueSeal').textContent = overdue.length; document.getElementById('statOverdueNum').textContent = overdue.length;
  document.getElementById('statUrgentSeal').textContent = urgent.length; document.getElementById('statUrgentNum').textContent = urgent.length;
  document.getElementById('statSoonSeal').textContent = soon.length; document.getElementById('statSoonNum').textContent = soon.length;
  document.getElementById('statTasksSeal').textContent = pendingTasks; document.getElementById('statTasksNum').textContent = pendingTasks;
  document.getElementById('statEmpSeal').textContent = empCount; document.getElementById('statEmpNum').textContent = empCount;
}

function renderCompanySelects() {
  const options = state.companies.map(c => '<option value="' + c.id + '">' + escapeHtml(c.name) + '</option>').join('');
  document.getElementById('rCompany').innerHTML = options || '<option value="">' + T('لا توجد شركات — أضف شركة أولاً') + '</option>';
  document.getElementById('filterCompany').innerHTML = '<option value="">' + T('كل الشركات') + '</option>' + options;
  document.getElementById('eCompany').innerHTML = options || '<option value="">' + T('لا توجد شركات — أضف شركة أولاً') + '</option>';
  document.getElementById('filterEmpCompany').innerHTML = '<option value="">' + T('كل الشركات') + '</option>' + options;
  document.getElementById('taskCompany').innerHTML = '<option value="">' + T('🏢 بدون شركة') + '</option>' + options;
  document.getElementById('filterTaskCompany').innerHTML = '<option value="">' + T('كل الشركات') + '</option>' + options;
  const empOptions = state.employees.map(e => '<option value="' + e.id + '">' + escapeHtml(e.name) + '</option>').join('');
  document.getElementById('rEmployee').innerHTML = '<option value="">' + T('— لا يوجد —') + '</option>' + empOptions;
}
function companyName(id) { const c = state.companies.find(c => c.id === id); return c ? c.name : T('غير محدد'); }
function employeeName(id) { const e = state.employees.find(e => e.id === id); return e ? e.name : ''; }

// ===================== DASHBOARD =====================
function renderDashboard() {
  const counts = { overdue: 0, urgent: 0, soon: 0, ok: 0 };
  state.renewals.filter(r => !r.archived).forEach(r => { counts[statusOf(r.date)]++; });
  const total = counts.overdue + counts.urgent + counts.soon + counts.ok;
  const svg = document.getElementById('statusPieChart');
  const colors = { overdue: '#a23b2e', urgent: '#c1440e', soon: '#a9761f', ok: '#3F6B4F' };
  const labels = { overdue: T('متأخرة'), urgent: T('عاجلة'), soon: T('قريبة'), ok: T('ضمن الوقت') };
  let cx = 100, cy = 100, r = 80, startAngle = 0;
  let svgHtml = '';
  if (total === 0) { svgHtml = '<text x="100" y="105" text-anchor="middle" fill="#888" font-size="14">' + T('لا توجد بيانات') + '</text>'; }
  else {
    Object.entries(counts).forEach(([key, val]) => {
      if (val === 0) return;
      const angle = (val / total) * 2 * Math.PI;
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(startAngle + angle);
      const y2 = cy + r * Math.sin(startAngle + angle);
      const largeArc = angle > Math.PI ? 1 : 0;
      const d = 'M ' + cx + ' ' + cy + ' L ' + x1 + ' ' + y1 + ' A ' + r + ' ' + r + ' 0 ' + largeArc + ' 1 ' + x2 + ' ' + y2 + ' Z';
      svgHtml += '<path d="' + d + '" fill="' + colors[key] + '" stroke="#fff" stroke-width="2" />';
      startAngle += angle;
    });
  }
  svg.innerHTML = svgHtml;
  document.getElementById('statusChartLegend').innerHTML = Object.entries(counts).map(([k,v]) => v > 0 ? '<span><span class="dot" style="background:' + colors[k] + '"></span>' + labels[k] + ' (' + v + ')</span>' : '').join('');

  const companyCounts = {};
  state.renewals.filter(r => !r.archived).forEach(r => { companyCounts[r.companyId] = (companyCounts[r.companyId] || 0) + 1; });
  const sortedCompanies = Object.entries(companyCounts).sort((a,b) => b[1] - a[1]).slice(0, 5);
  let topHtml = '';
  if (sortedCompanies.length === 0) topHtml = '<div class="empty" style="padding:20px;">' + T('لا توجد بيانات') + '</div>';
  else {
    const max = sortedCompanies[0][1];
    topHtml = '<div style="display:flex;flex-direction:column;gap:8px;">' + sortedCompanies.map(([cid, count]) => {
      const pct = (count / max * 100).toFixed(0);
      return '<div style="font-size:12px;"><div style="display:flex;justify-content:space-between;margin-bottom:2px;"><span>' + escapeHtml(companyName(cid)) + '</span><span>' + count + '</span></div><div style="width:100%;height:18px;background:var(--sand-line);border-radius:4px;overflow:hidden;"><div style="width:' + pct + '%;height:100%;background:linear-gradient(90deg,var(--maroon),var(--maroon-soft));border-radius:4px;"></div></div></div>';
    }).join('') + '</div>';
  }
  document.getElementById('topCompaniesChart').innerHTML = topHtml;

  const monthKey = new Date().toISOString().slice(0, 7);
  const monthlyCost = state.renewals.filter(r => r.date && r.date.startsWith(monthKey) && !r.archived).reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0);
  const prevMonth = new Date(); prevMonth.setMonth(prevMonth.getMonth() - 1);
  const prevKey = prevMonth.toISOString().slice(0, 7);
  const prevCost = state.renewals.filter(r => r.date && r.date.startsWith(prevKey) && !r.archived).reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0);
  document.getElementById('expensesChart').innerHTML = '<div style="font-size:28px;font-weight:800;color:var(--maroon);font-family:Cairo,sans-serif;">' + monthlyCost.toLocaleString(dateLocale()) + ' ' + T('ر.ق') + '</div><div style="font-size:13px;color:var(--ink-soft);margin-top:4px;">' + T('مصروفات ') + '' + new Date().toLocaleDateString(dateLocale(),{month:'long',year:'numeric'}) + '</div><div style="font-size:12px;color:var(--ink-soft);margin-top:8px;">' + T('الشهر الماضي: ') + '' + prevCost.toLocaleString(dateLocale()) + ' ' + T('ر.ق') + '</div>';

  const completedThisMonth = state.renewals.filter(r => r.status === 'مكتملة' && r.date && r.date.startsWith(monthKey)).length;
  const completedLastMonth = state.renewals.filter(r => r.status === 'مكتملة' && r.date && r.date.startsWith(prevKey)).length;
  document.getElementById('perfNumber').textContent = completedThisMonth;
  const diff = completedThisMonth - completedLastMonth;
  document.getElementById('perfCompare').textContent = diff >= 0 ? '+' + diff + T(' عن الشهر الماضي 🚀') : diff + T(' عن الشهر الماضي 📉');
  const target = Math.max(completedLastMonth, 1) * 1.2;
  const pct = Math.min((completedThisMonth / target) * 100, 100);
  document.getElementById('perfBar').style.width = pct + '%';
}

// ===================== COMPANIES =====================
function renderCompanies() {
  const grid = document.getElementById('companyGrid');
  if (state.companies.length === 0) { grid.innerHTML = '<div class="empty" style="grid-column:1/-1;">' + T('لا توجد شركات مسجّلة بعد. اضغط "إضافة شركة" للبدء.') + '</div>'; return; }
  grid.innerHTML = state.companies.map(c => {
    const relatedCount = state.renewals.filter(r => r.companyId === c.id && !r.archived).length;
    const empCount = state.employees.filter(e => e.companyId === c.id).length;
    const logoHtml = c.logo ? '<img src="' + c.logo.data + '" class="company-logo">' : '';
    const colorDot = c.color ? '<span class="company-color-dot" style="background:' + c.color + '"></span>' : '';
    return '<div class="company-card" style="border-right-color:' + (c.color || 'var(--gold)') + ';"><div style="display:flex;align-items:center;">' + logoHtml + '<div style="flex:1;"><h3>' + colorDot + escapeHtml(c.name) + '</h3></div></div><div class="row"><span>' + T('السجل التجاري') + '</span><b>' + escapeHtml(c.cr || '—') + '</b></div><div class="row"><span>' + T('جهات الاتصال') + '</span><b>' + (c.contacts || []).length + '</b></div><div class="row"><span>' + T('المعاملات المرتبطة') + '</span><b>' + relatedCount + '</b></div><div class="row"><span>' + T('الموظفون') + '</span><b>' + empCount + '</b></div>' + (c.address ? '<div class="row"><span>' + T('العنوان') + '</span><b>' + escapeHtml(c.address) + '</b></div>' : '') + (c.notes ? '<div class="row" style="display:block;margin-top:6px;color:var(--ink-soft);">' + escapeHtml(c.notes) + '</div>' : '') + (c.attachments && c.attachments.length ? '<div class="card-attachments">' + renderAttachListReadOnly(c.attachments) + '</div>' : '') + '<div class="card-actions"><button class="btn secondary small" onclick="viewCompanyDetail(\'' + c.id + '\')">' + T('👁️ تفاصيل') + '</button><button class="btn secondary small" onclick="editCompany(\'' + c.id + '\')">' + T('تعديل') + '</button><button class="btn danger" onclick="deleteCompany(\'' + c.id + '\')">' + T('حذف') + '</button></div></div>';
  }).join('');
}

function viewCompanyDetail(id) {
  const c = state.companies.find(c => c.id === id); if (!c) return;
  const relatedRenewals = state.renewals.filter(r => r.companyId === id && !r.archived);
  const relatedEmployees = state.employees.filter(e => e.companyId === id);
  const totalCost = relatedRenewals.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0);
  let contactsHtml = '';
  if (c.contacts && c.contacts.length) {
    contactsHtml = '<div class="company-detail-section"><h4>' + T('📞 جهات الاتصال') + '</h4>' + c.contacts.map(ct => '<div class="contact-row"><span><b>' + escapeHtml(ct.name) + '</b> ' + (ct.role ? '(' + escapeHtml(ct.role) + ')' : '') + '</span><span>' + escapeHtml(ct.phone || '') + (ct.email ? ' | ' + escapeHtml(ct.email) : '') + '</span></div>').join('') + '</div>';
  }
  let mapHtml = '';
  if (c.mapLink) { mapHtml = '<div class="company-detail-section"><h4>' + T('🗺️ الموقع') + '</h4><iframe class="map-frame" src="' + c.mapLink.replace('http:', 'https:') + '" allowfullscreen loading="lazy"></iframe></div>'; }
  else if (c.address) { mapHtml = '<div class="company-detail-section"><h4>' + T('🗺️ الموقع') + '</h4><a href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.address) + '" target="_blank" class="btn secondary small">' + T('فتح في خرائط Google') + '</a></div>'; }

  document.getElementById('companyModalContent').innerHTML = '<div class="company-detail-header">' + (c.logo ? '<img src="' + c.logo.data + '" class="company-detail-logo">' : '<div class="company-detail-logo" style="background:var(--sand-deep);display:flex;align-items:center;justify-content:center;font-family:Cairo;font-size:24px;color:var(--maroon);">🏢</div>') + '<div class="company-detail-info"><h2>' + escapeHtml(c.name) + '</h2><div style="font-size:13px;color:var(--ink-soft);">' + escapeHtml(c.cr || '') + '</div></div></div><div class="company-detail-section"><h4>' + T('📋 ملخص') + '</h4><div class="contact-row"><span>' + T('المعاملات') + '</span><b>' + relatedRenewals.length + '</b></div><div class="contact-row"><span>' + T('الموظفون') + '</span><b>' + relatedEmployees.length + '</b></div><div class="contact-row"><span>' + T('إجمالي المصروفات') + '</span><b>' + totalCost.toLocaleString(dateLocale()) + ' ' + T('ر.ق') + '</b></div>' + (c.address ? '<div class="contact-row"><span>' + T('العنوان') + '</span><b>' + escapeHtml(c.address) + '</b></div>' : '') + '</div>' + contactsHtml + mapHtml + '<div class="company-detail-section"><h4>' + T('📄 تقرير الشركة') + '</h4><button class="btn small" onclick="exportCompanyReport(\'' + c.id + '\')">' + T('📊 تصدير تقرير (PDF/Print)') + '</button></div>';
  document.getElementById('companyModal').classList.add('show');
}
function closeCompanyModal() { document.getElementById('companyModal').classList.remove('show'); }

function exportCompanyReport(companyId) {
  const c = state.companies.find(c => c.id === companyId);
  const renewals = state.renewals.filter(r => r.companyId === companyId);
  const employees = state.employees.filter(e => e.companyId === companyId);
  const printWindow = window.open('', '_blank');
  let rows = renewals.map(r => '<tr><td>' + escapeHtml(T(r.type)) + '</td><td>' + escapeHtml(r.title) + '</td><td>' + fmtDate(r.date) + '</td><td>' + escapeHtml(T(r.status)) + '</td><td>' + (r.cost || 0) + '</td></tr>').join('');
  let empRows = employees.map(e => '<tr><td>' + escapeHtml(e.name) + '</td><td>' + escapeHtml(e.jobTitle || '') + '</td><td>' + (e.dates || []).map(d => T(d.type) + ': ' + fmtDate(d.date)).join('<br>') + '</td></tr>').join('');
  const dir = state.settings.language === 'en' ? 'ltr' : 'rtl';
  const html = '<!DOCTYPE html><html dir="' + dir + '"><head><meta charset="UTF-8"><title>' + T('تقرير ') + escapeHtml(c.name) + '</title><style>body{font-family:Arial,sans-serif;padding:20px;} h1{color:#7A1230;} table{width:100%;border-collapse:collapse;margin-bottom:20px;} th{background:#F1EADB;} th,td{border:1px solid #ccc;padding:8px;text-align:' + (dir === 'rtl' ? 'right' : 'left') + ';}</style></head><body><h1>' + T('تقرير شركة: ') + escapeHtml(c.name) + '</h1><h2>' + T('المعاملات') + '</h2><table><thead><tr><th>' + T('النوع') + '</th><th>' + T('العنوان') + '</th><th>' + T('التاريخ') + '</th><th>' + T('الحالة') + '</th><th>' + T('التكلفة') + '</th></tr></thead><tbody>' + rows + '</tbody></table><h2>' + T('الموظفون') + '</h2><table><thead><tr><th>' + T('الاسم') + '</th><th>' + T('المسمى الوظيفي') + '</th><th>' + T('تواريخ الانتهاء') + '</th></tr></thead><tbody>' + empRows + '</tbody></table></body></html>';
  printWindow.document.write(html); printWindow.document.close(); printWindow.focus(); setTimeout(() => printWindow.print(), 500);
}

function addContactField(contact) {
  const container = document.getElementById('contactsContainer');
  const div = document.createElement('div');
  div.className = 'contact-field-row';
  div.innerHTML = '<input type="text" placeholder="' + T('الاسم') + '" class="c-contact-name" value="' + (contact ? escapeHtml(contact.name) : '') + '"><input type="text" placeholder="' + T('الدور/المنصب') + '" class="c-contact-role" value="' + (contact ? escapeHtml(contact.role || '') : '') + '"><input type="text" placeholder="' + T('الهاتف') + '" class="c-contact-phone" value="' + (contact ? escapeHtml(contact.phone || '') : '') + '"><button class="btn danger small" onclick="this.parentElement.remove()">' + T('حذف') + '</button>';
  container.appendChild(div);
}
function getContactsFromForm() {
  const rows = document.querySelectorAll('#contactsContainer .contact-field-row');
  const contacts = [];
  rows.forEach(row => {
    const name = row.querySelector('.c-contact-name').value.trim();
    if (name) contacts.push({ name, role: row.querySelector('.c-contact-role').value.trim(), phone: row.querySelector('.c-contact-phone').value.trim() });
  });
  return contacts;
}

const companyForm = document.getElementById('companyForm');
document.getElementById('btnShowCompanyForm').addEventListener('click', () => {
  editingCompanyId = null; document.getElementById('cName').value = ''; document.getElementById('cCR').value = ''; document.getElementById('cAddress').value = ''; document.getElementById('cMapLink').value = ''; document.getElementById('cColor').value = '#A87C3F'; document.getElementById('cNotes').value = ''; document.getElementById('contactsContainer').innerHTML = ''; stagedAttachments.company = []; stagedAttachments.companyLogo = null; renderStagedGrid('company'); renderStagedGrid('companyLogo'); companyForm.classList.add('open');
});
document.getElementById('btnCancelCompany').addEventListener('click', () => companyForm.classList.remove('open'));
document.getElementById('btnSaveCompany').addEventListener('click', async () => {
  const name = document.getElementById('cName').value.trim();
  if (!name) { alert(T('الرجاء إدخال اسم الشركة')); return; }
  const data = { name, cr: document.getElementById('cCR').value.trim(), address: document.getElementById('cAddress').value.trim(), mapLink: document.getElementById('cMapLink').value.trim(), color: document.getElementById('cColor').value, notes: document.getElementById('cNotes').value.trim(), attachments: stagedAttachments.company, logo: stagedAttachments.companyLogo, contacts: getContactsFromForm() };
  if (editingCompanyId) { const c = state.companies.find(c => c.id === editingCompanyId); Object.assign(c, data); logAudit(T('تعديل شركة'), 'company', editingCompanyId, name); }
  else { state.companies.push({ id: uid(), ...data }); logAudit(T('إضافة شركة'), 'company', '', name); addNotification(T('تم إضافة شركة جديدة: ') + name, 'success'); }
  stagedAttachments.company = []; stagedAttachments.companyLogo = null; companyForm.classList.remove('open'); renderAll(); await saveState();
});
function editCompany(id) {
  const c = state.companies.find(c => c.id === id); if (!c) return;
  editingCompanyId = id; document.getElementById('cName').value = c.name; document.getElementById('cCR').value = c.cr || ''; document.getElementById('cAddress').value = c.address || ''; document.getElementById('cMapLink').value = c.mapLink || ''; document.getElementById('cColor').value = c.color || '#A87C3F'; document.getElementById('cNotes').value = c.notes || '';
  document.getElementById('contactsContainer').innerHTML = '';
  (c.contacts || []).forEach(ct => addContactField(ct));
  stagedAttachments.company = (c.attachments || []).map(a => ({...a})); stagedAttachments.companyLogo = c.logo ? {...c.logo} : null;
  renderStagedGrid('company'); renderStagedGrid('companyLogo'); companyForm.classList.add('open'); window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function deleteCompany(id) {
  if (!confirm(T('هل تريد حذف هذه الشركة؟ سيتم إبقاء المعاملات المرتبطة بها لكنها ستظهر كـ"غير محدد".'))) return;
  state.companies = state.companies.filter(c => c.id !== id); logAudit(T('حذف شركة'), 'company', id, ''); renderAll(); await saveState();
}

// ===================== RENEWALS =====================
function applyTemplate() {
  const type = document.getElementById('rType').value;
  if (!type || type === 'custom') return;
  const templates = {
    'تجديد رخصة تجارية': { title: 'تجديد رخصة تجارية لـ ', days: 365 },
    'تجديد سجل تجاري': { title: 'تجديد سجل تجاري', days: 365 },
    'تجديد إقامة موظف': { title: 'تجديد إقامة ', days: 365 },
    'تجديد بطاقة عمل': { title: 'تجديد بطاقة عمل', days: 365 },
    'تجديد استمارة مركبة': { title: 'تجديد استمارة مركبة', days: 365 },
    'تجديد رخصة قيادة': { title: 'تجديد رخصة قيادة', days: 365 },
    'تجديد تأمين مركبة': { title: 'تجديد تأمين مركبة', days: 365 },
    'تجديد جواز سفر': { title: 'تجديد جواز سفر', days: 3650 },
    'معاملة بلدية': { title: 'معاملة بلدية', days: 30 },
    'معاملة بنكية': { title: 'معاملة بنكية', days: 30 },
    'أخرى': { title: '', days: 30 }
  };
  const t = templates[type];
  if (t) {
    document.getElementById('rTitle').value = t.title;
    const d = new Date(); d.setDate(d.getDate() + t.days);
    document.getElementById('rDate').value = d.toISOString().slice(0, 10);
  }
}

function renewalItemHtml(r, showComments) {
  const s = statusOf(r.date);
  const d = daysUntil(r.date);
  const dLabel = s === 'overdue' ? Math.abs(d) : d;
  const uLabel = T(s === 'overdue' ? 'يوم تأخير' : 'يوم متبقي');
  const empName = r.employeeId ? employeeName(r.employeeId) : '';
  const statusClass = r.archived ? 'status-archived' : 'status-' + s;
  const costHtml = r.cost ? '<span style="color:var(--gold);font-weight:700;">💰 ' + parseFloat(r.cost).toLocaleString(dateLocale()) + ' ' + T('ر.ق') + '</span>' : '';
  let commentsHtml = '';
  if (showComments && r.comments && r.comments.length) {
    commentsHtml = '<div class="comments-section"><div class="comments-list">' + r.comments.map(c => '<div class="comment-item"><div class="comment-meta">' + escapeHtml(c.user) + ' — ' + new Date(c.date).toLocaleString(dateLocale()) + '</div>' + escapeHtml(c.text) + '</div>').join('') + '</div></div>';
  }
  const commentInputHtml = showComments ? '<div class="comments-section"><div class="comment-input"><input type="text" id="commentInput_' + r.id + '" placeholder="' + T('أضف تعليق/ملاحظة…') + '" onkeydown="if(event.key===\'Enter\') addComment(\'' + r.id + '\')"><button class="btn small" onclick="addComment(\'' + r.id + '\')">' + T('إضافة') + '</button></div></div>' : '';

  return '<div class="renewal-item ' + statusClass + '"><div class="status-seal"><span class="d">' + dLabel + '</span><span class="u">' + uLabel + '</span></div><div class="renewal-body"><div class="title">' + escapeHtml(r.title) + ' ' + (r.archived ? '<span class="pill status-archived">' + T('مؤرشفة') + '</span>' : '') + '</div><div class="meta"><span>🏢 ' + escapeHtml(companyName(r.companyId)) + '</span>' + (empName ? '<span>👤 ' + escapeHtml(empName) + '</span>' : '') + '<span>📁 ' + T(r.type) + '</span><span>📅 ' + fmtDate(r.date) + '</span><span class="pill status-' + s + '">' + statusLabel(s) + '</span><span class="pill" style="background:var(--info-bg);color:var(--info);">' + T(r.status) + '</span>' + costHtml + '</div>' + (r.notes ? '<div class="meta" style="margin-top:4px;">' + escapeHtml(r.notes) + '</div>' : '') + (r.attachments && r.attachments.length ? '<div class="card-attachments">' + renderAttachListReadOnly(r.attachments) + '</div>' : '') + commentsHtml + commentInputHtml + '</div><div class="renewal-actions"><button class="btn secondary small" onclick="editRenewal(\'' + r.id + '\')">' + T('تعديل') + '</button><button class="btn ok small" onclick="autoRenew(\'' + r.id + '\')">' + T('🔄 نسخ كمعاملة جديدة') + '</button><button class="btn info small" onclick="exportICS(\'' + r.id + '\')">' + T('📅 تقويم') + '</button>' + (!r.archived ? '<button class="btn gold small" onclick="archiveRenewal(\'' + r.id + '\')">' + T('📦 أرشفة') + '</button>' : '<button class="btn small" onclick="unarchiveRenewal(\'' + r.id + '\')">' + T('↩️ إلغاء الأرشفة') + '</button>') + '<button class="btn danger" onclick="deleteRenewal(\'' + r.id + '\')">' + T('حذف') + '</button></div></div>';
}

function renderRenewals(archivedOnly) {
  archivedOnly = archivedOnly || false;
  const list = document.getElementById('renewalList');
  const fCompany = document.getElementById('filterCompany').value;
  const fStatus = document.getElementById('filterStatus').value;
  const fRenewalStatus = document.getElementById('filterRenewalStatus').value;
  const fSearch = document.getElementById('filterSearch').value.trim().toLowerCase();
  let items = state.renewals.filter(r => !!r.archived === archivedOnly);
  if (fCompany) items = items.filter(r => r.companyId === fCompany);
  if (fStatus) items = items.filter(r => statusOf(r.date) === fStatus);
  if (fRenewalStatus) items = items.filter(r => r.status === fRenewalStatus);
  if (fSearch) items = items.filter(r => r.title.toLowerCase().includes(fSearch));
  items.sort((a, b) => new Date(a.date) - new Date(b.date));
  if (items.length === 0) { list.innerHTML = '<div class="empty">' + T('لا توجد معاملات مطابقة.') + '</div>'; return; }
  list.innerHTML = items.map(r => renewalItemHtml(r, true)).join('');
}
function showArchivedRenewals() { renderRenewals(true); }

const renewalForm = document.getElementById('renewalForm');
document.getElementById('btnShowRenewalForm').addEventListener('click', () => {
  editingRenewalId = null; document.getElementById('rTitle').value = ''; document.getElementById('rDate').value = ''; document.getElementById('rNotes').value = ''; document.getElementById('rType').value = ''; document.getElementById('rCost').value = ''; document.getElementById('rStatus').value = 'جديدة'; document.getElementById('rEmployee').value = ''; stagedAttachments.renewal = []; renderStagedGrid('renewal'); renewalForm.classList.add('open');
});
document.getElementById('btnCancelRenewal').addEventListener('click', () => renewalForm.classList.remove('open'));
document.getElementById('btnSaveRenewal').addEventListener('click', async () => {
  const companyId = document.getElementById('rCompany').value;
  const title = document.getElementById('rTitle').value.trim();
  const date = document.getElementById('rDate').value;
  if (!companyId) { alert(T('الرجاء اختيار الشركة')); return; }
  if (!title) { alert(T('الرجاء إدخال وصف المعاملة')); return; }
  if (!date) { alert(T('الرجاء تحديد تاريخ الاستحقاق')); return; }
  const data = { companyId, employeeId: document.getElementById('rEmployee').value, type: document.getElementById('rType').value || 'أخرى', title, date, notes: document.getElementById('rNotes').value.trim(), cost: parseFloat(document.getElementById('rCost').value) || 0, status: document.getElementById('rStatus').value, attachments: stagedAttachments.renewal, comments: [] };
  if (editingRenewalId) { const r = state.renewals.find(r => r.id === editingRenewalId); data.comments = r.comments || []; data.archived = r.archived || false; Object.assign(r, data); logAudit(T('تعديل معاملة'), 'renewal', editingRenewalId, title); }
  else { state.renewals.push({ id: uid(), ...data, archived: false }); logAudit(T('إضافة معاملة'), 'renewal', '', title); addNotification(T('معاملة جديدة: ') + title, 'info'); }
  stagedAttachments.renewal = []; renewalForm.classList.remove('open'); renderAll(); await saveState();
});
function editRenewal(id) {
  const r = state.renewals.find(r => r.id === id); if (!r) return;
  editingRenewalId = id; document.getElementById('rCompany').value = r.companyId; document.getElementById('rEmployee').value = r.employeeId || ''; document.getElementById('rType').value = r.type; document.getElementById('rTitle').value = r.title; document.getElementById('rDate').value = r.date; document.getElementById('rNotes').value = r.notes || ''; document.getElementById('rCost').value = r.cost || ''; document.getElementById('rStatus').value = r.status || 'جديدة';
  stagedAttachments.renewal = (r.attachments || []).map(a => ({...a})); renderStagedGrid('renewal'); renewalForm.classList.add('open'); window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function deleteRenewal(id) { if (!confirm(T('هل تريد حذف هذه المعاملة؟'))) return; state.renewals = state.renewals.filter(r => r.id !== id); logAudit('حذف معاملة', 'renewal', id, ''); renderAll(); await saveState(); }
async function autoRenew(id) {
  const r = state.renewals.find(r => r.id === id); if (!r) return;
  const oldDate = new Date(r.date + 'T00:00:00');
  const newDate = new Date(oldDate); newDate.setFullYear(newDate.getFullYear() + 1);
  const newDateStr = newDate.toISOString().slice(0, 10);
  state.renewals.push({ id: uid(), companyId: r.companyId, employeeId: r.employeeId, type: r.type, title: r.title + T(' (نسخ)'), date: newDateStr, notes: (r.notes ? r.notes + '\n' : '') + T('تم النسخ من معاملة سابقة بتاريخ ') + fmtDate(r.date), cost: r.cost || 0, status: 'جديدة', attachments: [], comments: [], archived: false });
  logAudit(T('نسخ معاملة'), 'renewal', id, r.title + ' -> ' + newDateStr);
  renderAll(); await saveState(); alert(T('تم إنشاء المعاملة الجديدة بتاريخ: ') + fmtDate(newDateStr));
}
async function archiveRenewal(id) { const r = state.renewals.find(r => r.id === id); if (r) { r.archived = true; logAudit(T('أرشفة معاملة'), 'renewal', id, r.title); renderAll(); await saveState(); } }
async function unarchiveRenewal(id) { const r = state.renewals.find(r => r.id === id); if (r) { r.archived = false; logAudit(T('إلغاء أرشفة'), 'renewal', id, r.title); renderAll(); await saveState(); } }

function addComment(renewalId) {
  const input = document.getElementById('commentInput_' + renewalId);
  const text = input.value.trim(); if (!text) return;
  const r = state.renewals.find(r => r.id === renewalId);
  if (r) { r.comments = r.comments || []; r.comments.push({ text, date: new Date().toISOString(), user: state.currentUser ? state.currentUser.username : 'مستخدم' }); input.value = ''; renderRenewals(); saveState(); }
}

function exportICS(renewalId) {
  const r = state.renewals.find(r => r.id === renewalId); if (!r) return;
  const dt = new Date(r.date + 'T09:00:00');
  const dtStart = dt.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  dt.setDate(dt.getDate() + 1);
  const dtEnd = dt.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ics = 'BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nSUMMARY:' + r.title + '\nDTSTART:' + dtStart + '\nDTEND:' + dtEnd + '\nDESCRIPTION:' + r.type + ' - ' + companyName(r.companyId) + '\nEND:VEVENT\nEND:VCALENDAR';
  const blob = new Blob([ics], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'event-' + r.id + '.ics'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
}

// ===================== EMPLOYEES =====================
function addDateField(dateObj) {
  const container = document.getElementById('datesContainer');
  const div = document.createElement('div');
  div.className = 'date-field-row';
  div.innerHTML = '<select class="e-date-type"><option value="إقامة">' + T('إقامة') + '</option><option value="جواز سفر">' + T('جواز سفر') + '</option><option value="رخصة قيادة">' + T('رخصة قيادة') + '</option><option value="بطاقة عمل">' + T('بطاقة عمل') + '</option><option value="تأمين صحي">' + T('تأمين صحي') + '</option><option value="أخرى">' + T('أخرى') + '</option></select><input type="date" class="e-date-value" value="' + (dateObj ? dateObj.date : '') + '"><input type="text" class="e-date-notes" placeholder="' + T('ملاحظات') + '" value="' + (dateObj ? escapeHtml(dateObj.notes || '') : '') + '"><button class="btn danger small" onclick="this.parentElement.remove()">' + T('حذف') + '</button>';
  if (dateObj) div.querySelector('.e-date-type').value = dateObj.type;
  container.appendChild(div);
}
function getDatesFromForm() {
  const rows = document.querySelectorAll('#datesContainer .date-field-row');
  const dates = [];
  rows.forEach(row => {
    const type = row.querySelector('.e-date-type').value;
    const date = row.querySelector('.e-date-value').value;
    const notes = row.querySelector('.e-date-notes').value;
    if (date) dates.push({ type, date, notes });
  });
  return dates;
}

function employeeItemHtml(e) {
  const primaryDate = (e.dates || []).find(d => d.type === 'إقامة') || e.dates[0];
  const s = primaryDate && primaryDate.date ? statusOf(primaryDate.date) : 'ok';
  const d = primaryDate && primaryDate.date ? daysUntil(primaryDate.date) : 999;
  const dLabel = s === 'overdue' ? Math.abs(d) : d;
  const uLabel = T(s === 'overdue' ? 'يوم تأخير' : 'يوم متبقي');
  let datesHtml = (e.dates || []).map(dt => '<div class="row"><span>' + T(dt.type) + '</span><b>' + fmtDate(dt.date) + ' ' + (dt.notes ? '(' + escapeHtml(dt.notes) + ')' : '') + '</b></div>').join('');
  return '<div class="employee-card" style="border-right-color: var(--' + (s==='overdue'?'overdue':s==='soon'?'soon':'ok') + ')"><h3>' + escapeHtml(e.name) + '</h3><div class="row"><span>' + T('الشركة') + '</span><b>' + escapeHtml(companyName(e.companyId)) + '</b></div><div class="row"><span>' + T('رقم الإقامة') + '</span><b>' + escapeHtml(e.residency || '—') + '</b></div><div class="row"><span>' + T('المسمى الوظيفي') + '</span><b>' + escapeHtml(e.jobTitle || '—') + '</b></div>' + datesHtml + '<div class="row"><span>' + T('الحالة العامة') + '</span><span class="pill status-' + s + '">' + statusLabel(s) + ' (' + dLabel + ' ' + uLabel + ')</span></div>' + (e.notes ? '<div class="row" style="display:block;margin-top:6px;color:var(--ink-soft);">' + escapeHtml(e.notes) + '</div>' : '') + (e.attachments && e.attachments.length ? '<div class="card-attachments">' + renderAttachListReadOnly(e.attachments) + '</div>' : '') + '<div class="card-actions"><button class="btn secondary small" onclick="editEmployee(\'' + e.id + '\')">' + T('تعديل') + '</button><button class="btn danger" onclick="deleteEmployee(\'' + e.id + '\')">' + T('حذف') + '</button></div></div>';
}
function renderEmployees() {
  const grid = document.getElementById('employeeGrid');
  const fCompany = document.getElementById('filterEmpCompany').value;
  const fStatus = document.getElementById('filterEmpStatus').value;
  const fSearch = document.getElementById('filterEmpSearch').value.trim().toLowerCase();
  let items = [...state.employees];
  if (fCompany) items = items.filter(e => e.companyId === fCompany);
  if (fStatus) {
    items = items.filter(e => {
      const primaryDate = (e.dates || []).find(d => d.type === 'إقامة') || e.dates[0];
      return primaryDate && primaryDate.date ? statusOf(primaryDate.date) === fStatus : false;
    });
  }
  if (fSearch) items = items.filter(e => e.name.toLowerCase().includes(fSearch) || (e.residency || '').includes(fSearch));
  items.sort((a, b) => { const da = (a.dates || []).find(d => d.type === 'إقامة') || a.dates[0]; const db = (b.dates || []).find(d => d.type === 'إقامة') || b.dates[0]; return new Date((da && da.date) || '9999-12-31') - new Date((db && db.date) || '9999-12-31'); });
  if (items.length === 0) { grid.innerHTML = '<div class="empty" style="grid-column:1/-1;">' + T('لا يوجد موظفون مطابقون.') + '</div>'; return; }
  grid.innerHTML = items.map(e => employeeItemHtml(e)).join('');
}

const employeeForm = document.getElementById('employeeForm');
document.getElementById('btnShowEmployeeForm').addEventListener('click', () => {
  editingEmployeeId = null; document.getElementById('eName').value = ''; document.getElementById('eResidency').value = ''; document.getElementById('eJob').value = ''; document.getElementById('eNotes').value = ''; document.getElementById('datesContainer').innerHTML = ''; addDateField(); stagedAttachments.employee = []; renderStagedGrid('employee'); employeeForm.classList.add('open');
});
document.getElementById('btnCancelEmployee').addEventListener('click', () => employeeForm.classList.remove('open'));
document.getElementById('btnSaveEmployee').addEventListener('click', async () => {
  const companyId = document.getElementById('eCompany').value;
  const name = document.getElementById('eName').value.trim();
  const dates = getDatesFromForm();
  if (!companyId) { alert(T('الرجاء اختيار الشركة')); return; }
  if (!name) { alert(T('الرجاء إدخال اسم الموظف')); return; }
  if (dates.length === 0) { alert(T('الرجاء إضافة تاريخ انتهاء واحد على الأقل')); return; }
  const data = { companyId, name, residency: document.getElementById('eResidency').value.trim(), jobTitle: document.getElementById('eJob').value.trim(), dates, notes: document.getElementById('eNotes').value.trim(), attachments: stagedAttachments.employee };
  if (editingEmployeeId) { const e = state.employees.find(e => e.id === editingEmployeeId); Object.assign(e, data); logAudit(T('تعديل موظف'), 'employee', editingEmployeeId, name); }
  else { state.employees.push({ id: uid(), ...data }); logAudit(T('إضافة موظف'), 'employee', '', name); addNotification(T('موظف جديد: ') + name, 'success'); }
  stagedAttachments.employee = []; employeeForm.classList.remove('open'); renderAll(); await saveState();
});
function editEmployee(id) {
  const e = state.employees.find(e => e.id === id); if (!e) return;
  editingEmployeeId = id; document.getElementById('eCompany').value = e.companyId; document.getElementById('eName').value = e.name; document.getElementById('eResidency').value = e.residency || ''; document.getElementById('eJob').value = e.jobTitle || ''; document.getElementById('eNotes').value = e.notes || '';
  document.getElementById('datesContainer').innerHTML = '';
  (e.dates || []).forEach(dt => addDateField(dt));
  stagedAttachments.employee = (e.attachments || []).map(a => ({...a})); renderStagedGrid('employee'); employeeForm.classList.add('open'); window.scrollTo({ top: 0, behavior: 'smooth' });
}
async function deleteEmployee(id) { if (!confirm(T('هل تريد حذف هذا الموظف؟'))) return; state.employees = state.employees.filter(e => e.id !== id); logAudit(T('حذف موظف'), 'employee', id, ''); renderAll(); await saveState(); }

// ===================== TASKS =====================
function renderTaskAttachments(t) {
  if (!t.attachments || t.attachments.length === 0) return '';
  const chips = t.attachments.map(a => attachChipHtml(a, true, 'removeTaskAttachment(\'' + t.id + '\',\'' + a.id + '\')')).join('');
  return '<div class="task-attachments">' + chips + '</div>';
}
function taskDueStatus(dueDate) {
  if (!dueDate) return '';
  const d = daysUntil(dueDate);
  if (d < 0) return 'overdue';
  if (d <= 2) return 'soon';
  return 'ok';
}
function taskDueLabel(dueDate) {
  const d = daysUntil(dueDate);
  if (d < 0) return T('متأخرة') + ' ' + Math.abs(d) + ' ' + T('يوم');
  if (d === 0) return T('اليوم');
  if (d === 1) return T('غداً');
  return T('خلال') + ' ' + d + ' ' + T('يوم');
}
function renderTasks() {
  const list = document.getElementById('taskList');
  if (!Array.isArray(state.tasks)) state.tasks = [];
  const companyFilter = document.getElementById('filterTaskCompany') ? document.getElementById('filterTaskCompany').value : '';
  const priorityFilter = document.getElementById('filterTaskPriority') ? document.getElementById('filterTaskPriority').value : '';
  const statusFilter = document.getElementById('filterTaskStatus') ? document.getElementById('filterTaskStatus').value : '';
  let filtered = state.tasks.filter(t => {
    if (companyFilter && t.companyId !== companyFilter) return false;
    if (priorityFilter && t.priority !== priorityFilter) return false;
    if (statusFilter === 'pending' && t.done) return false;
    if (statusFilter === 'done' && !t.done) return false;
    if (statusFilter === 'overdue' && (t.done || taskDueStatus(t.dueDate) !== 'overdue')) return false;
    return true;
  });
  if (state.tasks.length === 0) { list.innerHTML = '<div class="empty">' + T('لا توجد مهام بعد. أضف أول مهمة لهذا اليوم.') + '</div>'; renderTaskStats(); return; }
  if (filtered.length === 0) { list.innerHTML = '<div class="empty">' + T('لا توجد مهام مطابقة لهذا التصفية.') + '</div>'; renderTaskStats(); return; }
  const sorted = [...filtered].sort((a, b) => {
    if (a.done !== b.done) return a.done - b.done;
    const aOverdue = !a.done && taskDueStatus(a.dueDate) === 'overdue';
    const bOverdue = !b.done && taskDueStatus(b.dueDate) === 'overdue';
    if (aOverdue !== bOverdue) return bOverdue - aOverdue;
    const aUrgent = a.priority === 'urgent';
    const bUrgent = b.priority === 'urgent';
    if (aUrgent !== bUrgent) return bUrgent - aUrgent;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    if (a.dueDate && !b.dueDate) return -1;
    if (!a.dueDate && b.dueDate) return 1;
    return b.createdAt - a.createdAt;
  });
  list.innerHTML = sorted.map(t => {
    const isEditing = editingTaskId === t.id;
    const recurrenceLabel = t.recurrence ? '<span style="color:var(--info);font-size:11px;">[' + T(t.recurrence === 'daily' ? 'يومية' : t.recurrence === 'weekly' ? 'أسبوعية' : 'شهرية') + ']</span>' : '';
    const dueStatus = !t.done ? taskDueStatus(t.dueDate) : '';
    const dueBadge = t.dueDate ? '<span class="task-badge due-' + (dueStatus || 'ok') + '">📅 ' + (t.done ? fmtDate(t.dueDate) : taskDueLabel(t.dueDate)) + '</span>' : '';
    const priorityBadge = t.priority === 'urgent' ? '<span class="task-badge priority">' + T('🔴 عاجلة') + '</span>' : '';
    const companyBadge = t.companyId ? '<span class="task-badge company">🏢 ' + escapeHtml(companyName(t.companyId)) + '</span>' : '';
    const itemClasses = 'task-item ' + (t.done ? 'done' : '') + (t.priority === 'urgent' ? ' priority-urgent' : '') + (dueStatus === 'overdue' ? ' due-overdue' : '');
    return '<div class="' + itemClasses + '"><div class="task-check" onclick="toggleTask(\'' + t.id + '\')">' + (t.done ? '✓' : '') + '</div>' + (isEditing ? '<input type="text" class="task-edit-input" id="taskEditInput" value="' + escapeHtml(t.text) + '">' : '<div class="task-text" ondblclick="startEditTask(\'' + t.id + '\')">' + escapeHtml(t.text) + ' ' + recurrenceLabel + '</div>') + '<div class="task-meta">' + fmtDate(t.createdAtDate) + priorityBadge + companyBadge + dueBadge + '</div><div class="task-actions">' + (isEditing ? '<button class="task-icon-btn" title="' + T('حفظ') + '" onclick="saveTaskEdit(\'' + t.id + '\')">💾</button><button class="task-icon-btn" title="' + T('إلغاء') + '" onclick="cancelTaskEdit()">✕</button>' : '<button class="task-icon-btn" title="' + T('تعديل') + '" onclick="startEditTask(\'' + t.id + '\')">✎</button><button class="task-icon-btn" title="' + T('إرفاق ملف') + '" onclick="triggerTaskFile(\'' + t.id + '\')">📎</button><button class="btn danger" onclick="deleteTask(\'' + t.id + '\')">' + T('حذف') + '</button>') + '</div>' + renderTaskAttachments(t) + '</div>';
  }).join('');
  if (editingTaskId) { const inp = document.getElementById('taskEditInput'); if (inp) { inp.focus(); inp.select(); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveTaskEdit(editingTaskId); if (e.key === 'Escape') cancelTaskEdit(); }); } }
  renderTaskStats();
}

function renderTaskStats() {
  const bar = document.getElementById('taskStatsBar');
  if (!bar) return;
  if (!Array.isArray(state.taskCompletions)) state.taskCompletions = [];
  const days = [];
  const dayNames = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ key, label: T(dayNames[d.getDay()]), isToday: i === 0 });
  }
  const counts = days.map(d => state.taskCompletions.filter(c => c.date === d.key).length);
  const maxCount = Math.max(1, ...counts);
  const weekTotal = counts.reduce((a, b) => a + b, 0);
  // streak: عدد الأيام المتتالية (تنازلياً من اليوم) التي أُنجزت فيها مهمة واحدة على الأقل
  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) { if (counts[i] > 0) streak++; else break; }
  const pendingCount = state.tasks.filter(t => !t.done).length;
  const overdueCount = state.tasks.filter(t => !t.done && taskDueStatus(t.dueDate) === 'overdue').length;
  bar.innerHTML = '<div class="task-stats-head"><div class="tsh-title">' + T('📊 إحصائيات الإنجاز الأسبوعية') + '</div><div class="tsh-nums"><span>' + T('هذا الأسبوع') + ': <b>' + weekTotal + '</b></span><span>' + T('سلسلة متتالية') + ': <b>' + streak + '</b> ' + T('يوم') + '</span><span>' + T('معلّقة') + ': <b>' + pendingCount + '</b></span>' + (overdueCount ? '<span style="color:var(--overdue)">' + T('متأخرة') + ': <b>' + overdueCount + '</b></span>' : '') + '</div></div><div class="task-stats-chart">' + days.map((d, i) => '<div class="tsc-col ' + (d.isToday ? 'is-today' : '') + '"><div class="tsc-count">' + counts[i] + '</div><div class="tsc-bar-wrap"><div class="tsc-bar" style="height:' + Math.max(6, (counts[i] / maxCount) * 100) + '%"></div></div><div class="tsc-label">' + d.label + '</div></div>').join('') + '</div>';
}

function checkRecurringTasks() {
  if (!Array.isArray(state.tasks)) return false;
  const today = new Date().toISOString().slice(0, 10);
  let changed = false;
  state.tasks.forEach(t => {
    if (t.done && t.recurrence && t.nextDate && t.nextDate <= today) {
      t.done = false; t.createdAtDate = today;
      t.nextDate = computeNextDate(t.recurrence);
      changed = true;
    }
  });
  if (changed) saveState();
  return changed;
}

function computeNextDate(recurrence, from) {
  const d = from ? new Date(from) : new Date();
  if (recurrence === 'daily') d.setDate(d.getDate() + 1);
  else if (recurrence === 'weekly') d.setDate(d.getDate() + 7);
  else if (recurrence === 'monthly') d.setMonth(d.getMonth() + 1);
  else return '';
  return d.toISOString().slice(0, 10);
}
let addTaskInProgress = false; // يمنع الإضافة المزدوجة عند الضغط السريع على الزر أو مفتاح Enter
document.getElementById('btnAddTask').addEventListener('click', addTask);
document.getElementById('taskInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addTask(); } });
async function addTask() {
  if (addTaskInProgress) return;
  try {
    addTaskInProgress = true;
    const input = document.getElementById('taskInput');
    const recurrenceSelect = document.getElementById('taskRecurrence');
    const prioritySelect = document.getElementById('taskPriority');
    const companySelect = document.getElementById('taskCompany');
    const dueDateInput = document.getElementById('taskDueDate');
    if (!input || !recurrenceSelect) return; // حماية إضافية في حال عدم وجود العناصر لأي سبب
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    const recurrence = recurrenceSelect.value;
    const nextDate = recurrence ? computeNextDate(recurrence) : '';
    const priority = prioritySelect ? prioritySelect.value : '';
    const companyId = companySelect ? companySelect.value : '';
    const dueDate = dueDateInput ? dueDateInput.value : '';
    if (!Array.isArray(state.tasks)) state.tasks = [];
    state.tasks.push({ id: uid(), text, done: false, attachments: [], recurrence, nextDate, priority, companyId, dueDate, createdAt: Date.now(), createdAtDate: new Date().toISOString().slice(0, 10) });
    input.value = ''; recurrenceSelect.value = ''; if (prioritySelect) prioritySelect.value = ''; if (companySelect) companySelect.value = ''; if (dueDateInput) dueDateInput.value = '';
    logAudit(T('إضافة مهمة'), 'task', '', text);
    renderAll();
    await saveState();
    input.focus();
  } catch (err) {
    console.error('تعذرت إضافة المهمة', err);
    alert(T('حدث خطأ أثناء إضافة المهمة. حاول مرة أخرى.'));
  } finally {
    addTaskInProgress = false;
  }
}
async function toggleTask(id) {
  const t = state.tasks.find(t => t.id === id);
  if (t) {
    t.done = !t.done;
    const today = new Date().toISOString().slice(0, 10);
    if (t.done) {
      if (!Array.isArray(state.taskCompletions)) state.taskCompletions = [];
      state.taskCompletions.push({ taskId: t.id, date: today, text: t.text });
      if (t.recurrence) t.nextDate = computeNextDate(t.recurrence);
    } else {
      // عند التراجع عن الإنجاز، نحذف آخر سجل إنجاز لنفس المهمة في نفس اليوم فقط، حفاظاً على دقة الإحصائيات
      if (Array.isArray(state.taskCompletions)) {
        const idx = [...state.taskCompletions].reverse().findIndex(c => c.taskId === t.id && c.date === today);
        if (idx !== -1) state.taskCompletions.splice(state.taskCompletions.length - 1 - idx, 1);
      }
    }
  }
  renderAll(); await saveState();
}
function startEditTask(id) { editingTaskId = id; renderTasks(); }
function cancelTaskEdit() { editingTaskId = null; renderTasks(); }
async function saveTaskEdit(id) { const inp = document.getElementById('taskEditInput'); const val = inp ? inp.value.trim() : ''; if (!val) { alert(T('نص المهمة لا يمكن أن يكون فارغاً')); return; } const t = state.tasks.find(t => t.id === id); if (t) t.text = val; editingTaskId = null; logAudit('تعديل مهمة', 'task', id, val); renderAll(); await saveState(); }
async function deleteTask(id) { state.tasks = state.tasks.filter(t => t.id !== id); logAudit(T('حذف مهمة'), 'task', id, ''); renderAll(); await saveState(); }

// ===================== ALERTS =====================
function renderAlertBanner() {
  const { overdue, urgent } = computeAlertLists();
  const banner = document.getElementById('alertBanner');
  const count = overdue.length + urgent.length;
  if (count === 0 || bannerDismissed) { banner.classList.remove('show'); return; }
  let msg = '';
  if (overdue.length) msg += overdue.length + T(' معاملة/إقامة متأخرة');
  if (overdue.length && urgent.length) msg += T(' و ');
  if (urgent.length) msg += urgent.length + T(' تقترب من الاستحقاق خلال ') + state.settings.urgentDays + T(' أيام');
  document.getElementById('alertBannerText').textContent = msg;
  banner.classList.add('show');
}
function dismissAlertBanner() { bannerDismissed = true; document.getElementById('alertBanner').classList.remove('show'); }
function goToAlertsTab() { const btn = document.querySelector('.tab-btn[data-tab="alerts"]'); if (btn) btn.click(); }

function renderAlertsPanel() {
  const { overdue, urgent, soon } = computeAlertLists();
  const content = document.getElementById('alertsContent');
  const group = (title, items) => {
    if (items.length === 0) return '';
    return '<div class="alert-group-title">' + title + ' (' + items.length + ')</div><div class="renewal-list">' + items.map(r => {
      if (r._isEmp) {
        const s = statusOf(r.expiryDate);
        const d = daysUntil(r.expiryDate);
        const dLabel = s === 'overdue' ? Math.abs(d) : d;
        const uLabel = T(s === 'overdue' ? 'يوم تأخير' : 'يوم متبقي');
        return '<div class="renewal-item status-' + s + '"><div class="status-seal"><span class="d">' + dLabel + '</span><span class="u">' + uLabel + '</span></div><div class="renewal-body"><div class="title">' + escapeHtml(r.title) + '</div><div class="meta"><span>🏢 ' + escapeHtml(companyName(r.companyId)) + '</span><span>📁 ' + escapeHtml(T(r.type)) + '</span><span>📅 ' + fmtDate(r.expiryDate || r.date) + '</span><span class="pill status-' + s + '">' + statusLabel(s) + '</span></div></div><div class="renewal-actions"><a class="share-wa" href="https://wa.me/?text=' + encodeURIComponent(T('تنبيه: ') + r.title + ' - ' + companyName(r.companyId) + ' - ' + T('التاريخ: ') + fmtDate(r.expiryDate || r.date)) + '" target="_blank">' + T('واتساب') + '</a><a class="share-email" href="mailto:?subject=' + encodeURIComponent(T('تنبيه: ') + r.title) + '&body=' + encodeURIComponent(T('تفاصيل: ') + r.title + '\n' + T('الشركة: ') + companyName(r.companyId) + '\n' + T('التاريخ: ') + fmtDate(r.expiryDate || r.date)) + '">' + T('بريد') + '</a><button class="share-ics" onclick="exportICSByItem(' + JSON.stringify({title:r.title,date:r.expiryDate||r.date,type:r.type,companyId:r.companyId}).replace(/"/g,'&quot;') + ')">' + T('📅 تقويم') + '</button></div></div>';
      }
      return renewalItemHtml(r, false);
    }).join('') + '</div>';
  };
  const html = group(T('متأخرة'), overdue) + group(T('عاجلة') + ' — ' + T('خلال') + ' ' + state.settings.urgentDays + ' ' + T('أيام'), urgent) + group(T('قريبة') + ' — ' + T('خلال') + ' ' + state.settings.alertDays + ' ' + T('يوماً'), soon);
  content.innerHTML = html || '<div class="empty">' + T('لا توجد تنبيهات حالياً. جميع المعاملات والإقامات ضمن الوقت الآمن ✓') + '</div>';
  const badge = document.getElementById('tabAlertBadge');
  const totalAlerts = overdue.length + urgent.length;
  if (totalAlerts > 0) { badge.style.display = 'inline-block'; badge.textContent = totalAlerts; }
  else { badge.style.display = 'none'; }
}
function exportICSByItem(item) {
  const dt = new Date(item.date + 'T09:00:00');
  const dtStart = dt.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  dt.setDate(dt.getDate() + 1);
  const dtEnd = dt.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ics = 'BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nSUMMARY:' + item.title + '\nDTSTART:' + dtStart + '\nDTEND:' + dtEnd + '\nDESCRIPTION:' + item.type + ' - ' + companyName(item.companyId) + '\nEND:VEVENT\nEND:VCALENDAR';
  const blob = new Blob([ics], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'event.ics'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
}

function updateNotifStatus() {
  const el = document.getElementById('notifStatus');
  if (!('Notification' in window)) { el.textContent = T('تنبيهات المتصفح غير متاحة في هذه البيئة.'); return; }
  if (Notification.permission === 'granted') el.textContent = T('تنبيهات المتصفح مُفعّلة ✓');
  else if (Notification.permission === 'denied') el.textContent = T('تم رفض إذن التنبيهات من إعدادات المتصفح.');
  else el.textContent = T('تنبيهات المتصفح غير مفعّلة بعد.');
}
function checkAndNotify(force) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const { overdue, urgent } = computeAlertLists();
  const items = overdue.length + urgent.length;
  if (items === 0) return;
  const todayKey = new Date().toISOString().slice(0, 10);
  if (!force && state.settings.lastNotifiedDate === todayKey) return;
  try {
    new Notification(T('تنبيهات المندوب العام'), { body: overdue.length + T(' معاملة/إقامة متأخرة، ') + urgent.length + T(' تقترب من الاستحقاق.') });
    state.settings.lastNotifiedDate = todayKey; saveState();
  } catch (e) { }
}

// ===================== REPORTS / EXPORT =====================
function exportJSON() {
  const dataStr = JSON.stringify(state, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'agent-backup-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  logAudit(T('تصدير JSON'), 'system', '', T('تصدير نسخة احتياطية'));
}
function exportExcel() {
  let csv = [T('النوع'), T('العنوان'), T('الشركة'), T('تاريخ الاستحقاق'), T('الحالة'), T('التكلفة'), T('ملاحظات')].join(',') + '\n';
  state.renewals.forEach(r => {
    csv += [T(r.type), r.title, companyName(r.companyId), r.date, statusLabel(statusOf(r.date)), r.cost || 0, (r.notes || '')].map(x => '"' + (x + '').replace(/"/g, '""') + '"').join(',') + '\n';
  });
  state.employees.forEach(e => {
    (e.dates || []).forEach(dt => {
      csv += [T(dt.type), e.name, companyName(e.companyId), dt.date, statusLabel(statusOf(dt.date)), 0, (e.notes || '')].map(x => '"' + (x + '').replace(/"/g, '""') + '"').join(',') + '\n';
    });
  });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'agent-report-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  logAudit(T('تصدير CSV'), 'system', '', T('تصدير تقرير Excel'));
}
function importJSON(evt) {
  const file = evt.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      if (!confirm(T('استيراد البيانات سيستبدل البيانات الحالية لهذا المستخدم. هل أنت متأكد؟'))) return;
      state.companies = imported.companies || []; state.renewals = imported.renewals || []; state.employees = imported.employees || []; state.tasks = imported.tasks || []; state.taskCompletions = imported.taskCompletions || []; state.auditLog = imported.auditLog || []; state.notifications = imported.notifications || [];
      state.settings = Object.assign({ alertDays: 30, urgentDays: 7, lastNotifiedDate: null, darkMode: false, autoBackup: true, lastBackupDate: null, monthlyReportShown: null, language: 'ar' }, imported.settings || {});
      renderAll(); await saveState(); logAudit(T('استيراد JSON'), 'system', '', T('استيراد نسخة احتياطية')); alert(T('تم الاستيراد بنجاح!'));
    } catch (err) { alert(T('ملف غير صالح: ') + err.message); }
    evt.target.value = '';
  };
  reader.readAsText(file);
}

function importCSV(evt) {
  const file = evt.target.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = async (e) => {
    try {
      const text = e.target.result;
      const lines = text.split('\n').filter(l => l.trim());
      let imported = 0;
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',');
        if (cols.length >= 3) {
          const name = cols[0].replace(/"/g, '').trim();
          const cr = cols[1] ? cols[1].replace(/"/g, '').trim() : '';
          const contact = cols[2] ? cols[2].replace(/"/g, '').trim() : '';
          if (name && !state.companies.find(c => c.name === name)) {
            state.companies.push({ id: uid(), name, cr, contact, address: '', mapLink: '', color: '#A87C3F', notes: '', attachments: [], logo: null, contacts: contact ? [{name: contact, role: '', phone: ''}] : [] });
            imported++;
          }
        }
      }
      if (imported > 0) { renderAll(); await saveState(); alert(T('تم استيراد ') + imported + T(' شركة بنجاح!')); }
      else { alert(T('لم يتم استيراد أي بيانات جديدة. تأكد من تنسيق الملف (اسم الشركة, السجل التجاري, جهة الاتصال).')); }
    } catch (err) { alert(T('خطأ في الاستيراد: ') + err.message); }
    evt.target.value = '';
  };
  reader.readAsText(file);
}

function sendReportToManagement() {
  const { overdue, urgent } = computeAlertLists();
  let body = T('السلام عليكم،') + '\n\n' + T('التقرير اليومي لمعاملات المندوب العام:') + '\n\n';
  if (overdue.length) { body += T('▪️ معاملات متأخرة (') + overdue.length + '):\n'; overdue.forEach(r => { body += '- ' + (r._isEmp ? r.title : r.title) + ' (' + companyName(r.companyId) + ') - ' + fmtDate(r.date || r.expiryDate) + '\n'; }); body += '\n'; }
  if (urgent.length) { body += T('▪️ معاملات عاجلة (') + urgent.length + '):\n'; urgent.forEach(r => { body += '- ' + (r._isEmp ? r.title : r.title) + ' (' + companyName(r.companyId) + ') - ' + fmtDate(r.date || r.expiryDate) + '\n'; }); body += '\n'; }
  body += '\n' + T('مع التحية،') + '\n' + T('نظام إدارة المعاملات');
  const subject = T('تقرير المعاملات المتأخرة والعاجلة - ') + new Date().toLocaleDateString(dateLocale());
  window.location.href = 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
}

function renderReportPreview() {
  const container = document.getElementById('reportPreviewContent');
  const { overdue, urgent, soon } = computeAlertLists();
  const all = [...overdue, ...urgent, ...soon].slice(0, 50);
  if (all.length === 0) { container.innerHTML = '<div class="empty">' + T('لا توجد معاملات أو إقامات قادمة للعرض') + '</div>'; return; }
  let html = '<table class="report-table"><thead><tr><th>' + T('النوع') + '</th><th>' + T('العنوان') + '</th><th>' + T('الشركة') + '</th><th>' + T('التاريخ') + '</th><th>' + T('الحالة') + '</th><th>' + T('المتبقي') + '</th></tr></thead><tbody>';
  all.forEach(item => {
    const isEmp = item._isEmp;
    const date = isEmp ? item.expiryDate : item.date;
    const d = daysUntil(date);
    const s = statusOf(date);
    html += '<tr><td>' + escapeHtml(T(isEmp ? item._dateType : item.type)) + '</td><td>' + escapeHtml(isEmp ? item.name : item.title) + '</td><td>' + escapeHtml(companyName(item.companyId)) + '</td><td>' + fmtDate(date) + '</td><td><span class="pill status-' + s + '">' + statusLabel(s) + '</span></td><td>' + (d < 0 ? Math.abs(d) + ' ' + T('يوم تأخير') : d + ' ' + T('يوم')) + '</td></tr>';
  });
  html += '</tbody></table>';
  container.innerHTML = html;
}

function printMonthlyReport() {
  const printWindow = window.open('', '_blank');
  const { overdue, urgent, soon } = computeAlertLists();
  const all = [...overdue, ...urgent, ...soon];
  let rows = '';
  all.forEach(item => {
    const isEmp = item._isEmp;
    const date = isEmp ? item.expiryDate : item.date;
    const d = daysUntil(date);
    const s = statusOf(date);
    rows += '<tr><td style="border:1px solid #ccc;padding:6px;">' + escapeHtml(T(isEmp ? item._dateType : item.type)) + '</td><td style="border:1px solid #ccc;padding:6px;">' + escapeHtml(isEmp ? item.name : item.title) + '</td><td style="border:1px solid #ccc;padding:6px;">' + escapeHtml(companyName(item.companyId)) + '</td><td style="border:1px solid #ccc;padding:6px;">' + fmtDate(date) + '</td><td style="border:1px solid #ccc;padding:6px;">' + statusLabel(s) + '</td><td style="border:1px solid #ccc;padding:6px;">' + (d < 0 ? Math.abs(d) + ' ' + T('يوم تأخير') : d + ' ' + T('يوم')) + '</td></tr>';
  });
  const dir = state.settings.language === 'en' ? 'ltr' : 'rtl';
  const html = '<!DOCTYPE html><html dir="' + dir + '"><head><meta charset="UTF-8"><title>' + T('تقرير المعاملات') + '</title><style>body{font-family:Arial,sans-serif;padding:20px;} h1{color:#7A1230;} table{width:100%;border-collapse:collapse;} th{background:#F1EADB;}</style></head><body><h1>' + T('تقرير المعاملات والإقامات — ') + new Date().toLocaleDateString(dateLocale()) + '</h1><table><thead><tr><th>' + T('النوع') + '</th><th>' + T('العنوان') + '</th><th>' + T('الشركة') + '</th><th>' + T('التاريخ') + '</th><th>' + T('الحالة') + '</th><th>' + T('المتبقي') + '</th></tr></thead><tbody>' + rows + '</tbody></table></body></html>';
  printWindow.document.write(html); printWindow.document.close(); printWindow.focus(); setTimeout(() => printWindow.print(), 500);
}

// ===================== MONTHLY REPORT =====================
function checkMonthlyReport() {
  const today = new Date();
  const monthKey = today.toISOString().slice(0, 7);
  if (state.settings.monthlyReportShown === monthKey) return;
  if (today.getDate() !== 1) return;
  state.settings.monthlyReportShown = monthKey;
  const prevMonth = new Date(); prevMonth.setMonth(prevMonth.getMonth() - 1);
  const prevKey = prevMonth.toISOString().slice(0, 7);
  const completedThisMonth = state.renewals.filter(r => r.status === 'مكتملة' && r.date && r.date.startsWith(prevKey)).length;
  const newCompanies = state.companies.filter(c => c.id && c.id.slice(0, 6) === prevKey.replace('-','').slice(0,6)).length;
  const newEmployees = state.employees.filter(e => e.id && e.id.slice(0, 6) === prevKey.replace('-','').slice(0,6)).length;
  const totalCost = state.renewals.filter(r => r.date && r.date.startsWith(prevKey)).reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0);
  document.getElementById('monthlyModalContent').innerHTML = '<div class="monthly-stat"><span>' + T('📋 المعاملات المكتملة') + '</span><b>' + completedThisMonth + '</b></div><div class="monthly-stat"><span>' + T('🏢 الشركات الجديدة') + '</span><b>' + newCompanies + '</b></div><div class="monthly-stat"><span>' + T('👥 الموظفون الجدد') + '</span><b>' + newEmployees + '</b></div><div class="monthly-stat"><span>' + T('💰 إجمالي المصروفات') + '</span><b>' + totalCost.toLocaleString(dateLocale()) + ' ' + T('ر.ق') + '</b></div>';
  document.getElementById('monthlyModal').classList.add('show');
  saveState();
}
function closeMonthlyModal() { document.getElementById('monthlyModal').classList.remove('show'); }

// ===================== SOUND ALERT =====================
function playAlertSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.connect(gain); gain.connect(ctx.destination);
    osc.type = 'sine'; osc.frequency.setValueAtTime(440, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.1, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.start(); osc.stop(ctx.currentTime + 0.3);
  } catch (e) { alert(T('تعذر تشغيل الصوت في هذا المتصفح.')); }
}

// ===================== DARK MODE =====================
function toggleDarkMode() {
  state.settings.darkMode = !state.settings.darkMode;
  if (state.settings.darkMode) document.body.classList.add('dark-mode');
  else document.body.classList.remove('dark-mode');
  saveState();
}

// ===================== AUTO BACKUP =====================
function setupAutoBackup() {
  if (!state.settings.autoBackup) return;
  const today = new Date().toISOString().slice(0, 10);
  if (state.settings.lastBackupDate === today) return;
  // Weekly backup check
  const last = state.settings.lastBackupDate ? new Date(state.settings.lastBackupDate) : new Date(0);
  const diff = (new Date() - last) / (1000 * 60 * 60 * 24);
  if (diff >= 7) {
    const dataStr = JSON.stringify(state, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'agent-auto-backup-' + today + '.json'; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
    state.settings.lastBackupDate = today; saveState();
    addNotification(T('تم إنشاء نسخة احتياطية تلقائية أسبوعية'), 'info');
  }
}

// ===================== KEYBOARD SHORTCUTS =====================
function setupKeyboardShortcuts() {
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.key === 'n') { e.preventDefault(); document.getElementById('btnShowRenewalForm').click(); }
    if (e.ctrlKey && e.key === 's') { e.preventDefault(); saveState(); flashSaved(); }
    if (e.ctrlKey && e.key === 'f') { e.preventDefault(); document.getElementById('unifiedSearch').focus(); }
    if (e.ctrlKey && e.key === 'd') { e.preventDefault(); document.querySelector('.tab-btn[data-tab="dashboard"]').click(); }
  });
  // Show hint on first load
  const hint = document.getElementById('kbHint');
  hint.classList.add('show');
  setTimeout(() => hint.classList.remove('show'), 5000);
}

// ===================== UNIFIED SEARCH =====================
document.getElementById('unifiedSearch').addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase();
  const dropdown = document.getElementById('searchDropdown');
  const clearBtn = document.getElementById('clearSearchBtn');
  clearBtn.style.display = q ? 'block' : 'none';
  if (!q) { dropdown.classList.remove('show'); return; }
  const results = [];
  state.companies.forEach(c => { if (c.name.toLowerCase().includes(q) || (c.cr || '').includes(q) || (c.contact || '').includes(q)) { results.push({ type: 'شركة', title: c.name, meta: (c.cr || '') + ' | ' + (c.contact || ''), id: c.id, tab: 'companies' }); } });
  state.renewals.forEach(r => { if (r.title.toLowerCase().includes(q) || r.type.toLowerCase().includes(q) || (r.notes || '').toLowerCase().includes(q)) { results.push({ type: 'معاملة', title: r.title, meta: companyName(r.companyId) + ' | ' + fmtDate(r.date), id: r.id, tab: 'renewals' }); } });
  state.employees.forEach(e => { if (e.name.toLowerCase().includes(q) || (e.residency || '').includes(q) || (e.jobTitle || '').toLowerCase().includes(q)) { results.push({ type: 'موظف', title: e.name, meta: companyName(e.companyId) + ' | ' + (e.dates || []).map(d => d.type + ': ' + fmtDate(d.date)).join(', '), id: e.id, tab: 'employees' }); } });
  state.tasks.forEach(t => { if (t.text.toLowerCase().includes(q)) { results.push({ type: 'مهمة', title: t.text, meta: fmtDate(t.createdAtDate) + (t.companyId ? ' | ' + companyName(t.companyId) : '') + (t.priority === 'urgent' ? ' | 🔴 ' + T('عاجلة') : ''), id: t.id, tab: 'tasks' }); } });
  if (results.length === 0) { dropdown.innerHTML = '<div class="search-result-item" style="color:var(--ink-soft)">' + T('لا توجد نتائج') + '</div>'; }
  else { dropdown.innerHTML = results.slice(0, 10).map(r => '<div class="search-result-item" onclick="goToSearchResult(\'' + r.tab + '\',\'' + r.id + '\')"><div class="sr-type">' + T(r.type) + '</div><div class="sr-title">' + escapeHtml(r.title) + '</div><div class="sr-meta">' + escapeHtml(r.meta) + '</div></div>').join(''); }
  dropdown.classList.add('show');
  positionDropdown(dropdown, document.querySelector('.header-search'));
});
function clearUnifiedSearch() { document.getElementById('unifiedSearch').value = ''; document.getElementById('searchDropdown').classList.remove('show'); document.getElementById('clearSearchBtn').style.display = 'none'; }
function goToSearchResult(tab, id) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  const btn = document.querySelector('.tab-btn[data-tab="' + tab + '"]');
  if (btn) btn.classList.add('active');
  document.getElementById('panel-' + tab).classList.add('active');
  clearUnifiedSearch();
  setTimeout(() => { const el = document.querySelector('[onclick*="' + id + '"'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 100);
}

// ===================== TABS =====================
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('panel-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'renewals') renderRenewals();
  });
});

// ===================== FILTERS =====================
['filterCompany', 'filterStatus', 'filterRenewalStatus', 'filterSearch'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => renderRenewals());
  document.getElementById(id).addEventListener('change', () => renderRenewals());
});
['filterEmpCompany', 'filterEmpStatus', 'filterEmpSearch'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderEmployees);
  document.getElementById(id).addEventListener('change', renderEmployees);
});
['filterTaskCompany', 'filterTaskPriority', 'filterTaskStatus'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('change', renderTasks);
});

// ===================== ALERTS SETTINGS =====================
document.getElementById('setAlertDays').addEventListener('change', async (e) => { state.settings.alertDays = parseInt(e.target.value, 10); renderAll(); await saveState(); });
document.getElementById('setUrgentDays').addEventListener('change', async (e) => { state.settings.urgentDays = parseInt(e.target.value, 10); renderAll(); await saveState(); });
document.getElementById('btnEnableNotif').addEventListener('click', async () => {
  if (!('Notification' in window)) { alert(T('هذا المتصفح لا يدعم تنبيهات النظام.')); return; }
  try { const perm = await Notification.requestPermission(); updateNotifStatus(); if (perm === 'granted') checkAndNotify(true); } catch (e) { alert(T('تعذر تفعيل تنبيهات المتصفح.')); }
});

// ===================== RESET =====================
document.getElementById('btnReset').addEventListener('click', async () => {
  if (!confirm(T('سيتم حذف جميع البيانات (الشركات، المعاملات، الموظفون، المهام، والمرفقات) نهائياً. هل أنت متأكد؟'))) return;
  state = { companies: [], renewals: [], employees: [], tasks: [], taskCompletions: [], auditLog: [], notifications: [], settings: { alertDays: 30, urgentDays: 7, lastNotifiedDate: null, darkMode: state.settings.darkMode, autoBackup: true, lastBackupDate: null, monthlyReportShown: null, language: state.settings.language }, users: [], currentUser: state.currentUser };
  bannerDismissed = false; renderAll(); await saveState();
});

// ===================== SERVICE WORKER (OFFLINE) =====================
if ('serviceWorker' in navigator) {
  const swCode = `self.addEventListener('install', e => { self.skipWaiting(); }); self.addEventListener('fetch', e => { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); });`;
  const blob = new Blob([swCode], { type: 'application/javascript' });
  const swUrl = URL.createObjectURL(blob);
  navigator.serviceWorker.register(swUrl).catch(() => {});
}

// ===================== INIT =====================
// No auto-load; wait for login
