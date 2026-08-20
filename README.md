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

إذا كنت قد شغّلت النسخة السابقة من `schema.sql` قبل إضافة الربط السحابي، شغّل هذا الاستعلام مرة واحدة في **SQL Editor**:

```sql
create table if not exists user_state (
   user_id uuid primary key references auth.users(id) on delete cascade,
   data jsonb not null default '{}'::jsonb,
   updated_at timestamptz default now()
);
alter table user_state enable row level security;
create policy "user_state_own" on user_state for all
   using (auth.uid() = user_id)
   with check (auth.uid() = user_id);
```

---

## الخطوة 3: النشر على Vercel أو GitHub Pages

ارفع الملفات التالية إلى المستودع كما هي:
- `index.html`
- `style.css`
- `app.js`

في Vercel اختر مجلد المشروع كـ **Root Directory**، واترك **Build Command** فارغاً لأن المشروع static، ثم انشره. ويمكن استخدام GitHub Pages بالطريقة الموضحة أعلاه.

> تنبيه: الواجهة تستخدم Supabase Auth وحفظ حالة النظام في جدول `user_state`، مع نسخة محلية احتياطية. لا تضع `service_role key` داخل ملفات الواجهة العامة.
