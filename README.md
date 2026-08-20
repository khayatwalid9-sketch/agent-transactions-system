# نظام إدارة معاملات المندوب العام

دليل نشر النظام على GitHub ثم ربطه بقاعدة بيانات سحابية على Supabase.

## الافتراضات المعتمدة (يمكن تغييرها لاحقاً)
- **بيانات مشتركة**: كل المستخدمين المسجَّلين (المدير والموظفون) يشتركون بنفس الشركات والمعاملات والموظفين، بدل بيانات منفصلة لكل مستخدم كما في النسخة المحلية.
- **المرفقات**: ستُخزَّن الصور والمستندات في Supabase Storage بدل base64 داخل قاعدة البيانات.
- **تسجيل الدخول**: سيُستبدل نظام كلمة المرور المحلي بـ Supabase Auth (بريد إلكتروني + كلمة مرور حقيقية، مع تشفير فعلي من طرف Supabase).

---

## الخطوة 1: نشر الكود على GitHub

1. أنشئ حساب GitHub إن لم يكن لديك (github.com).
2. من صفحتك الرئيسية اضغط **New repository**، أعطه اسماً مثل `agent-transactions-system`، واختر **Private** إن كانت البيانات حساسة.
3. على جهازك، داخل مجلد المشروع نفّذ:
   ```bash
   git remote add origin https://github.com/USERNAME/agent-transactions-system.git
   git branch -M main
   git push -u origin main
   ```
4. (اختياري) لعرض الموقع مباشرة كصفحة ويب مجانية: من إعدادات المستودع
   **Settings > Pages** اختر Branch: `main` ثم Save. سيصبح الرابط
   `https://USERNAME.github.io/agent-transactions-system/`.

> ملاحظة: الواجهة static وتتكون من `index.html` و`style.css` و`app.js`، لذلك يمكن نشرها مباشرة على GitHub Pages أو Vercel — لا حاجة إلى خادم Node.js.

---

## الخطوة 2: إنشاء مشروع Supabase

1. سجّل الدخول إلى https://supabase.com وأنشئ **New Project**.
2. بعد الإنشاء، من **Project Settings > API** انسخ:
   - `Project URL`
   - `anon public API key`
3. من **SQL Editor** افتح استعلاماً جديداً، الصق محتوى الملف
   `supabase/schema.sql` الموجود في هذا المستودع، ونفّذه (Run).
4. من **Storage** أنشئ Bucket جديد باسم `attachments` (اختر Private)،
   ثم نفّذ من SQL Editor سطور السياسات الموجودة في نهاية `schema.sql`
   (منزوعة التعليق -- ) الخاصة بـ `storage.objects`.
5. من **Authentication > Providers** تأكد أن Email/Password مفعّل.

---

## الخطوة 3: النشر على Vercel أو GitHub Pages

ارفع الملفات التالية إلى المستودع كما هي:
- `index.html`
- `style.css`
- `app.js`

في Vercel اختر مجلد المشروع كـ **Root Directory**، واترك **Build Command** فارغاً لأن المشروع static، ثم انشره. ويمكن استخدام GitHub Pages بالطريقة الموضحة أعلاه.

> تنبيه: ملف `supabase/schema.sql` يجهز قاعدة البيانات، لكن الواجهة الحالية ما زالت تستخدم التخزين المحلي في المتصفح ولم تُربط بعد بـ Supabase Auth أو جداول Supabase. لا تضع `service_role key` داخل ملفات الواجهة العامة.
