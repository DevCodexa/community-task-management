ALTER TYPE public.notification_type_enum ADD VALUE IF NOT EXISTS 'task_assigned';
ALTER TYPE public.notification_type_enum ADD VALUE IF NOT EXISTS 'task_due';
ALTER TYPE public.notification_type_enum ADD VALUE IF NOT EXISTS 'task_overdue';
ALTER TYPE public.notification_type_enum ADD VALUE IF NOT EXISTS 'task_contributor';
ALTER TYPE public.notification_type_enum ADD VALUE IF NOT EXISTS 'area_assigned';
ALTER TYPE public.notification_type_enum ADD VALUE IF NOT EXISTS 'department_assigned';
ALTER TYPE public.notification_type_enum ADD VALUE IF NOT EXISTS 'birthday_upcoming';
