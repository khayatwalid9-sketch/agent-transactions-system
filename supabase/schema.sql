-- ============================================================
-- نظام إدارة معاملات المندوب العام — مخطط قاعدة بيانات Supabase
-- نموذج بيانات مشتركة: كل المستخدمين المسجّلين يرون نفس الشركات
-- والمعاملات والموظفين (مناسب لفريق عمل واحد / مكتب واحد).
-- شغّل هذا الملف كاملاً من: Supabase Dashboard > SQL Editor > New query
-- ============================================================

create extension if not exists "uuid-ossp";

-- ---------- الشركات ----------
create table if not exists companies (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  cr_number text,
  address text,
  maps_url text,
  color text,
  contacts jsonb default '[]',
  logo_path text,           -- مسار الشعار داخل Supabase Storage
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ---------- الموظفون ----------
create table if not exists employees (
  id uuid primary key default uuid_generate_v4(),
  company_id uuid references companies(id) on delete set null,
  name text not null,
  id_number text,
  job_title text,
  dates jsonb default '[]',   -- تواريخ الانتهاء المتعددة
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ---------- التجديدات والمعاملات ----------
create table if not exists renewals (
  id uuid primary key default uuid_generate_v4(),
  company_id uuid references companies(id) on delete set null,
  employee_id uuid references employees(id) on delete set null,
  type text,
  title text,
  date date,
  cost numeric default 0,
  status text default 'جديدة',
  notes text,
  archived boolean default false,
  comments jsonb default '[]',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ---------- المهام اليومية ----------
create table if not exists tasks (
  id uuid primary key default uuid_generate_v4(),
  company_id uuid references companies(id) on delete set null,
  title text not null,
  priority text,
  due_date date,
  recurrence text,
  next_date date,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists task_completions (
  id uuid primary key default uuid_generate_v4(),
  task_id uuid references tasks(id) on delete cascade,
  completed_date date not null,
  created_at timestamptz default now()
);

-- ---------- المرفقات (بيانات وصفية فقط — الملف نفسه في Storage) ----------
create table if not exists attachments (
  id uuid primary key default uuid_generate_v4(),
  owner_type text not null,          -- 'company' | 'renewal' | 'employee' | 'task'
  owner_id uuid not null,
  file_name text,
  storage_path text not null,        -- المسار داخل bucket "attachments"
  mime_type text,
  size_bytes bigint,
  created_at timestamptz default now()
);

-- ---------- سجل التدقيق ----------
create table if not exists audit_log (
  id uuid primary key default uuid_generate_v4(),
  user_email text,
  action text,
  entity_type text,
  entity_label text,
  detail text,
  created_at timestamptz default now()
);

-- ---------- الإشعارات ----------
create table if not exists notifications (
  id uuid primary key default uuid_generate_v4(),
  message text,
  is_read boolean default false,
  created_at timestamptz default now()
);

-- ---------- إعدادات عامة للنظام (صف واحد مشترك) ----------
create table if not exists app_settings (
  id int primary key default 1,
  alert_days int default 30,
  urgent_days int default 7,
  language text default 'ar',
  dark_mode boolean default false,
  updated_at timestamptz default now(),
  constraint single_row check (id = 1)
);
insert into app_settings (id) values (1) on conflict (id) do nothing;

-- ---------- أدوار المستخدمين (مدير / مستخدم عادي) ----------
-- يعتمد على auth.users المُدارة من Supabase Auth تلقائياً
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  role text default 'user' check (role in ('admin','user')),
  created_at timestamptz default now()
);

-- ---------- حالة النظام لكل مستخدم ----------
-- تحفظ بيانات الواجهة المشتركة بصيغة JSON، مع بقاء الملفات في Storage.
create table if not exists user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz default now()
);

-- ============================================================
-- Row Level Security: أي مستخدم مسجّل دخوله (Authenticated) يمكنه
-- القراءة والكتابة الكاملة — لأن البيانات مشتركة بين كل الفريق.
-- تُمنع الزيارة بدون تسجيل دخول تماماً.
-- ============================================================
alter table companies enable row level security;
alter table employees enable row level security;
alter table renewals enable row level security;
alter table tasks enable row level security;
alter table task_completions enable row level security;
alter table attachments enable row level security;
alter table audit_log enable row level security;
alter table notifications enable row level security;
alter table app_settings enable row level security;
alter table profiles enable row level security;
alter table user_state enable row level security;

do $$
declare t text;
begin
  foreach t in array array['companies','employees','renewals','tasks','task_completions','attachments','audit_log','notifications','app_settings']
  loop
    execute format('create policy "auth_all_%1$s" on %1$s for all using (auth.role() = ''authenticated'') with check (auth.role() = ''authenticated'');', t);
  end loop;
end $$;

create policy "profiles_select_own_or_admin" on profiles for select using (
  auth.uid() = id or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
);
create policy "profiles_update_own" on profiles for update using (auth.uid() = id);
create policy "profiles_insert_self" on profiles for insert with check (auth.uid() = id);
create policy "user_state_own" on user_state for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ============================================================
-- Storage: دلو (bucket) للمرفقات — أنشئه من Storage > New bucket
-- بالاسم "attachments" (خاص/Private)، ثم فعّل السياسات التالية
-- من SQL Editor بعد إنشاء الـ bucket:
-- ============================================================
-- insert into storage.buckets (id, name, public) values ('attachments','attachments', false)
--   on conflict (id) do nothing;
-- create policy "auth_read_attachments" on storage.objects for select
--   using (bucket_id = 'attachments' and auth.role() = 'authenticated');
-- create policy "auth_write_attachments" on storage.objects for insert
--   with check (bucket_id = 'attachments' and auth.role() = 'authenticated');
-- create policy "auth_delete_attachments" on storage.objects for delete
--   using (bucket_id = 'attachments' and auth.role() = 'authenticated');
