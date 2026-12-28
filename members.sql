-- ==============================================================================
-- members.sql
-- ตารางสมาชิก public.members + RLS + Trigger บันทึกอัตโนมัติจาก auth.users
-- อ้างอิงฟอร์มสมัครสมาชิกจริงจาก register.html
--
-- ชื่อฟิลด์ที่จับคู่กับฟอร์ม:
--   fullname  (register.html) -> options.data.full_name -> public.members.full_name
--   email     (register.html) -> Supabase Auth (auth.users.email)
--   password  (register.html) -> Supabase Auth เท่านั้น (ห้ามเก็บใน members / metadata / log)
--   phone     (register.html) -> options.data.phone     -> public.members.phone
--   birthdate (register.html) -> options.data.birthdate -> public.members.birthdate
--   gender    (register.html) -> options.data.gender    -> public.members.gender
--   hobby     (register.html) -> options.data.hobbies   -> public.members.hobbies (ไม่บังคับ)
--   education (register.html) -> options.data.education -> public.members.education
--
-- วิธีใช้ใน Supabase SQL Editor:
--   ห้ามกด Run ทั้งไฟล์รวดเดียวถ้ายังไม่ตรวจสอบของเดิม
--   ให้คัดลอกไปรันทีละส่วนตามลำดับ:
--     1) ส่วนที่ 1: ตรวจสอบของเดิม (อ่านอย่างเดียว ไม่แก้ข้อมูล)
--     2) ส่วนที่ 2: ติดตั้งใน Transaction (มีตัวหยุดอัตโนมัติถ้าพบของซ้ำ)
--     3) ส่วนที่ 3: ตรวจสอบผลหลังติดตั้ง (อ่านอย่างเดียว)
-- ==============================================================================


-- ==============================================================================
-- ส่วนที่ 1: ตรวจสอบของเดิม (คัดลอกเฉพาะส่วนนี้ไปรันก่อน)
-- หมายเหตุ: หากพบ public.members, private.handle_new_member หรือ Trigger ที่เกี่ยวข้อง
--           กับ members อยู่แล้ว ให้หยุดและตรวจสอบก่อนรันส่วนที่ 2
--           ส่วนนี้ไม่แก้ไข/ไม่ลบ profiles, projects หรือข้อมูลใดๆ
-- ==============================================================================

-- 1A. ตรวจตาราง public.members (และดูสถานะ public.profiles / public.projects ประกอบ)
SELECT
    n.nspname AS schema_name,
    c.relname AS object_name,
    c.relkind AS object_kind,
    c.relrowsecurity AS rls_enabled,
    c.relacl AS acl
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n
    ON n.oid = c.relnamespace
WHERE (n.nspname = 'public' AND c.relname IN ('members', 'profiles', 'projects'))
ORDER BY n.nspname, c.relname;

-- 1B. ตรวจ schema private และฟังก์ชันที่อาจชื่อซ้ำ
SELECT
    n.nspname AS schema_name,
    n.nspacl AS schema_acl
FROM pg_catalog.pg_namespace AS n
WHERE n.nspname = 'private';

SELECT
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_catalog.pg_get_function_identity_arguments(p.oid) AS args,
    p.prosecdef AS is_security_definer,
    p.proconfig AS function_config
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n
    ON n.oid = p.pronamespace
WHERE n.nspname IN ('private', 'public')
  AND p.proname ILIKE '%member%'
ORDER BY n.nspname, p.proname;

-- 1C. ตรวจ Trigger ทั้งหมดบน auth.users (ตรวจว่ามี Trigger ซ้ำหรือยุ่งกับ members หรือไม่)
SELECT
    t.tgname AS trigger_name,
    pn.nspname AS function_schema,
    p.proname AS function_name,
    pg_catalog.pg_get_triggerdef(t.oid) AS trigger_def,
    CASE
        WHEN t.tgname = 'on_auth_user_created_member' THEN true
        WHEN p.proname ILIKE '%member%' THEN true
        WHEN l.lanname IN ('sql', 'plpgsql')
             AND pg_catalog.pg_get_functiondef(p.oid) ILIKE '%members%' THEN true
        ELSE false
    END AS touches_members
FROM pg_catalog.pg_trigger AS t
JOIN pg_catalog.pg_class AS c
    ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace AS cn
    ON cn.oid = c.relnamespace
JOIN pg_catalog.pg_proc AS p
    ON p.oid = t.tgfoid
JOIN pg_catalog.pg_namespace AS pn
    ON pn.oid = p.pronamespace
JOIN pg_catalog.pg_language AS l
    ON l.oid = p.prolang
WHERE cn.nspname = 'auth'
  AND c.relname = 'users'
  AND NOT t.tgisinternal
ORDER BY t.tgname;

-- 1D. ตรวจ Policy เดิมบน public.members (ถ้ามีตารางอยู่แล้ว)
SELECT
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename = 'members'
ORDER BY policyname;


-- ==============================================================================
-- ส่วนที่ 2: ติดตั้งใน Transaction (คัดลอกทั้งบล็อกตั้งแต่ BEGIN; ถึง COMMIT;)
-- หมายเหตุ: หากพบตาราง ฟังก์ชัน หรือ Trigger ที่ทำงานซ้ำ บล็อกตรวจสอบจะหยุดทันที
--           และ PostgreSQL จะยกเลิก Transaction ทั้งหมดโดยไม่แตะต้องข้อมูลเดิม
-- ==============================================================================

BEGIN;

-- ตัวป้องกัน: หยุดทันทีถ้าพบของเดิมหรือ Trigger ที่เกี่ยวข้องกับ members
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_class AS c
        JOIN pg_catalog.pg_namespace AS n
            ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relname = 'members'
    ) THEN
        RAISE EXCEPTION 'STOP: public.members already exists. Inspect Section 1 before making any changes.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_proc AS p
        JOIN pg_catalog.pg_namespace AS n
            ON n.oid = p.pronamespace
        WHERE n.nspname = 'private'
          AND p.proname = 'handle_new_member'
    ) THEN
        RAISE EXCEPTION 'STOP: private.handle_new_member already exists. Inspect Section 1 before making any changes.';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_catalog.pg_trigger AS t
        JOIN pg_catalog.pg_class AS c
            ON c.oid = t.tgrelid
        JOIN pg_catalog.pg_namespace AS cn
            ON cn.oid = c.relnamespace
        JOIN pg_catalog.pg_proc AS p
            ON p.oid = t.tgfoid
        JOIN pg_catalog.pg_language AS l
            ON l.oid = p.prolang
        WHERE cn.nspname = 'auth'
          AND c.relname = 'users'
          AND NOT t.tgisinternal
          AND p.prokind = 'f'
          AND (
              t.tgname = 'on_auth_user_created_member'
              OR p.proname ILIKE '%member%'
              OR (
                  l.lanname IN ('sql', 'plpgsql')
                  AND pg_catalog.pg_get_functiondef(p.oid) ILIKE '%members%'
              )
          )
    ) THEN
        RAISE EXCEPTION 'STOP: Found existing trigger on auth.users related to members. Inspect Section 1 before making any changes.';
    END IF;
END;
$$;

-- สร้าง schema private (ไม่เปิดผ่าน Supabase Data API) ถ้ายังไม่มี
-- และจำกัดสิทธิ์เฉพาะกรณีสร้างใหม่ เพื่อไม่กระทบสิทธิ์ของงานอื่นหากมี schema นี้แล้ว
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_catalog.pg_namespace
        WHERE nspname = 'private'
    ) THEN
        CREATE SCHEMA private;
        REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
    END IF;
END;
$$;

-- สร้างตารางสมาชิก public.members (ไม่มีคอลัมน์ email / password / confirm_password / role)
CREATE TABLE public.members (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    birthdate DATE NOT NULL,
    gender TEXT NOT NULL,
    hobbies TEXT[] NOT NULL DEFAULT '{}'::text[],
    education TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),

    CONSTRAINT members_full_name_check
        CHECK (
            pg_catalog.btrim(full_name) = full_name
            AND pg_catalog.char_length(full_name) BETWEEN 1 AND 150
        ),
    CONSTRAINT members_phone_check
        CHECK (
            pg_catalog.btrim(phone) = phone
            AND pg_catalog.char_length(phone) BETWEEN 9 AND 20
            AND phone ~ '^\+?[0-9][0-9 ()-]+$'
            AND pg_catalog.char_length(pg_catalog.regexp_replace(phone, '[^0-9]', '', 'g')) BETWEEN 9 AND 15
        ),
    CONSTRAINT members_birthdate_check
        CHECK (
            birthdate >= DATE '1900-01-01'
            AND birthdate <= CURRENT_DATE
        ),
    CONSTRAINT members_gender_check
        CHECK (gender IN ('male', 'female', 'other')),
    CONSTRAINT members_hobbies_check
        CHECK (
            array_position(hobbies, NULL) IS NULL
            AND hobbies <@ ARRAY['coding', 'reading', 'music', 'sport']::text[]
            AND pg_catalog.cardinality(hobbies) <= 4
        ),
    CONSTRAINT members_education_check
        CHECK (
            education IN (
                'm3',
                'm6',
                'vocational',
                'high_vocational',
                'bachelor',
                'other'
            )
        )
);

-- เปิด RLS
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;

-- ถอนสิทธิ์เดิมทั้งหมดจาก PUBLIC, anon และ authenticated
REVOKE ALL PRIVILEGES ON TABLE public.members FROM PUBLIC, anon, authenticated;

-- อนุญาตให้ authenticated อ่านได้อย่างเดียว (ห้ามเว็บ INSERT / UPDATE / DELETE โดยตรง)
GRANT SELECT ON TABLE public.members TO authenticated;

-- Policy: ให้ผู้ใช้ที่ล็อกอินแล้วอ่านได้เฉพาะแถวของตนเองเท่านั้น
CREATE POLICY members_select_own
    ON public.members
    FOR SELECT
    TO authenticated
    USING ((SELECT auth.uid()) = id);

-- ฟังก์ชัน Trigger ใน schema private (ไม่เปิดผ่าน API)
-- - SECURITY DEFINER + search_path ว่าง
-- - ระบุ schema ของตารางชัดเจน (public.members)
-- - อ่านและตรวจเฉพาะ 6 ฟิลด์ที่เลือกจาก NEW.raw_user_meta_data
-- - ไม่อ่าน/ไม่บันทึก password, email หรือฟิลด์กำหนดสิทธิ์ใดๆ
-- - ข้อความ error ไม่ใส่ค่าจาก metadata เพื่อป้องกันข้อมูลรั่วไหลลง log
CREATE FUNCTION private.handle_new_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_meta JSONB;
    v_full_name TEXT;
    v_phone TEXT;
    v_birthdate_text TEXT;
    v_birthdate DATE;
    v_gender TEXT;
    v_hobbies_json JSONB;
    v_hobbies TEXT[];
    v_education TEXT;
BEGIN
    v_meta := COALESCE(NEW.raw_user_meta_data, '{}'::jsonb);

    IF pg_catalog.jsonb_typeof(v_meta) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Invalid user metadata format'
            USING ERRCODE = '22023';
    END IF;

    -- full_name (บังคับกรอก)
    IF pg_catalog.jsonb_typeof(v_meta -> 'full_name') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION 'full_name is required and must be a string'
            USING ERRCODE = '22023';
    END IF;
    v_full_name := pg_catalog.btrim(v_meta ->> 'full_name');
    IF pg_catalog.char_length(v_full_name) < 1
       OR pg_catalog.char_length(v_full_name) > 150 THEN
        RAISE EXCEPTION 'full_name must be between 1 and 150 characters'
            USING ERRCODE = '22023';
    END IF;

    -- phone (บังคับกรอก)
    IF pg_catalog.jsonb_typeof(v_meta -> 'phone') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION 'phone is required and must be a string'
            USING ERRCODE = '22023';
    END IF;
    v_phone := pg_catalog.btrim(v_meta ->> 'phone');
    IF pg_catalog.char_length(v_phone) < 9
       OR pg_catalog.char_length(v_phone) > 20
       OR v_phone !~ '^\+?[0-9][0-9 ()-]+$'
       OR pg_catalog.char_length(pg_catalog.regexp_replace(v_phone, '[^0-9]', '', 'g')) NOT BETWEEN 9 AND 15 THEN
        RAISE EXCEPTION 'Invalid phone format'
            USING ERRCODE = '22023';
    END IF;

    -- birthdate (บังคับกรอก รูปแบบ YYYY-MM-DD)
    IF pg_catalog.jsonb_typeof(v_meta -> 'birthdate') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION 'birthdate is required and must be a string'
            USING ERRCODE = '22023';
    END IF;
    v_birthdate_text := pg_catalog.btrim(v_meta ->> 'birthdate');
    IF v_birthdate_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' THEN
        RAISE EXCEPTION 'birthdate must use YYYY-MM-DD format'
            USING ERRCODE = '22007';
    END IF;
    BEGIN
        v_birthdate := v_birthdate_text::date;
    EXCEPTION
        WHEN invalid_datetime_format OR datetime_field_overflow THEN
            RAISE EXCEPTION 'Invalid birthdate value'
                USING ERRCODE = '22007';
    END;
    IF v_birthdate < DATE '1900-01-01' OR v_birthdate > CURRENT_DATE THEN
        RAISE EXCEPTION 'birthdate is out of allowed range'
            USING ERRCODE = '22008';
    END IF;

    -- gender (บังคับกรอก)
    IF pg_catalog.jsonb_typeof(v_meta -> 'gender') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION 'gender is required and must be a string'
            USING ERRCODE = '22023';
    END IF;
    v_gender := v_meta ->> 'gender';
    IF v_gender NOT IN ('male', 'female', 'other') THEN
        RAISE EXCEPTION 'Invalid gender value'
            USING ERRCODE = '22023';
    END IF;

    -- hobbies (ไม่บังคับ: ไม่มีคีย์หรือ null -> array ว่าง, ถ้ามีต้องเป็น array ของค่าที่อนุญาต)
    v_hobbies_json := v_meta -> 'hobbies';
    IF v_hobbies_json IS NULL OR pg_catalog.jsonb_typeof(v_hobbies_json) = 'null' THEN
        v_hobbies := '{}'::text[];
    ELSIF pg_catalog.jsonb_typeof(v_hobbies_json) = 'array' THEN
        IF EXISTS (
            SELECT 1
            FROM pg_catalog.jsonb_array_elements(v_hobbies_json) AS item(val)
            WHERE pg_catalog.jsonb_typeof(item.val) IS DISTINCT FROM 'string'
               OR (item.val #>> '{}') NOT IN ('coding', 'reading', 'music', 'sport')
        ) THEN
            RAISE EXCEPTION 'Invalid hobbies value'
                USING ERRCODE = '22023';
        END IF;

        -- ตัดค่าซ้ำโดยคงลำดับเดิมจากฟอร์ม
        SELECT COALESCE(
            ARRAY(
                SELECT dedup.hobby
                FROM (
                    SELECT
                        item.val #>> '{}' AS hobby,
                        pg_catalog.min(item.ord) AS first_ord
                    FROM pg_catalog.jsonb_array_elements(v_hobbies_json) WITH ORDINALITY AS item(val, ord)
                    GROUP BY item.val #>> '{}'
                ) AS dedup
                ORDER BY dedup.first_ord
            ),
            '{}'::text[]
        )
        INTO v_hobbies;
    ELSE
        RAISE EXCEPTION 'hobbies must be an array'
            USING ERRCODE = '22023';
    END IF;

    -- education (บังคับกรอก)
    IF pg_catalog.jsonb_typeof(v_meta -> 'education') IS DISTINCT FROM 'string' THEN
        RAISE EXCEPTION 'education is required and must be a string'
            USING ERRCODE = '22023';
    END IF;
    v_education := v_meta ->> 'education';
    IF v_education NOT IN ('m3', 'm6', 'vocational', 'high_vocational', 'bachelor', 'other') THEN
        RAISE EXCEPTION 'Invalid education value'
            USING ERRCODE = '22023';
    END IF;

    -- บันทึกแถวสมาชิกใหม่ 1 แถวด้วย NEW.id เท่านั้น
    INSERT INTO public.members (
        id,
        full_name,
        phone,
        birthdate,
        gender,
        hobbies,
        education
    )
    VALUES (
        NEW.id,
        v_full_name,
        v_phone,
        v_birthdate,
        v_gender,
        v_hobbies,
        v_education
    );

    RETURN NEW;
END;
$$;

-- จำกัดสิทธิ์ EXECUTE: ห้าม PUBLIC, anon และ authenticated เรียกฟังก์ชันนี้โดยตรง
REVOKE ALL ON FUNCTION private.handle_new_member() FROM PUBLIC, anon, authenticated;

-- สร้าง Trigger หลัง INSERT บน auth.users
CREATE TRIGGER on_auth_user_created_member
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION private.handle_new_member();

COMMIT;


-- ==============================================================================
-- ส่วนที่ 3: ตรวจสอบผลหลังติดตั้ง (คัดลอกเฉพาะส่วนนี้ไปรันหลังส่วนที่ 2 สำเร็จ)
-- ==============================================================================

-- 3A. ตรวจโครงสร้างคอลัมน์ของ public.members
SELECT
    column_name,
    data_type,
    udt_name,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'members'
ORDER BY ordinal_position;

-- 3B. ตรวจ PRIMARY KEY, FOREIGN KEY และ CHECK constraints
SELECT
    con.conname AS constraint_name,
    con.contype AS constraint_type,
    pg_catalog.pg_get_constraintdef(con.oid) AS definition
FROM pg_catalog.pg_constraint AS con
JOIN pg_catalog.pg_class AS c
    ON c.oid = con.conrelid
JOIN pg_catalog.pg_namespace AS n
    ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'members'
ORDER BY con.contype, con.conname;

-- 3C. ตรวจสถานะ RLS, ACL และสิทธิ์ของ anon / authenticated บน public.members
-- ค่าที่คาดหวัง:
--   rls_enabled = true
--   anon_* = false ทั้งหมด
--   authenticated_select = true และ authenticated_insert/update/delete = false
--   table_acl ไม่มีสิทธิ์ของ PUBLIC (=.../...) หรือ anon
SELECT
    c.relrowsecurity AS rls_enabled,
    c.relacl AS table_acl,
    pg_catalog.has_table_privilege('anon', 'public.members', 'SELECT') AS anon_select,
    pg_catalog.has_table_privilege('anon', 'public.members', 'INSERT') AS anon_insert,
    pg_catalog.has_table_privilege('anon', 'public.members', 'UPDATE') AS anon_update,
    pg_catalog.has_table_privilege('anon', 'public.members', 'DELETE') AS anon_delete,
    pg_catalog.has_table_privilege('authenticated', 'public.members', 'SELECT') AS authenticated_select,
    pg_catalog.has_table_privilege('authenticated', 'public.members', 'INSERT') AS authenticated_insert,
    pg_catalog.has_table_privilege('authenticated', 'public.members', 'UPDATE') AS authenticated_update,
    pg_catalog.has_table_privilege('authenticated', 'public.members', 'DELETE') AS authenticated_delete
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n
    ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'members';

-- 3D. ตรวจ RLS Policy บน public.members
SELECT
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_catalog.pg_policies
WHERE schemaname = 'public'
  AND tablename = 'members'
ORDER BY policyname;

-- 3E. ตรวจฟังก์ชัน private.handle_new_member() และสิทธิ์ EXECUTE
-- ค่าที่คาดหวัง:
--   is_security_definer = true
--   function_config มี search_path=""
--   anon_can_execute = false, authenticated_can_execute = false
--   function_acl ไม่มีสิทธิ์ของ PUBLIC (=X/...) หรือ anon / authenticated
SELECT
    n.nspname AS schema_name,
    p.proname AS function_name,
    p.prosecdef AS is_security_definer,
    p.proconfig AS function_config,
    p.proacl AS function_acl,
    pg_catalog.has_function_privilege('anon', 'private.handle_new_member()', 'EXECUTE') AS anon_can_execute,
    pg_catalog.has_function_privilege('authenticated', 'private.handle_new_member()', 'EXECUTE') AS authenticated_can_execute
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n
    ON n.oid = p.pronamespace
WHERE n.nspname = 'private'
  AND p.proname = 'handle_new_member';

-- 3F. ตรวจ Trigger บน auth.users
SELECT
    t.tgname AS trigger_name,
    t.tgenabled AS enabled_mode,
    pg_catalog.pg_get_triggerdef(t.oid) AS trigger_def
FROM pg_catalog.pg_trigger AS t
JOIN pg_catalog.pg_class AS c
    ON c.oid = t.tgrelid
JOIN pg_catalog.pg_namespace AS cn
    ON cn.oid = c.relnamespace
WHERE cn.nspname = 'auth'
  AND c.relname = 'users'
  AND t.tgname = 'on_auth_user_created_member'
  AND NOT t.tgisinternal;

-- 3G. ตรวจจำนวนแถวเริ่มต้นใน public.members และยืนยันว่า profiles / projects ยังอยู่ครบ
SELECT 'public.members' AS table_name, COUNT(*) AS row_count FROM public.members;

SELECT
    n.nspname AS schema_name,
    c.relname AS table_name,
    c.relrowsecurity AS rls_enabled
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n
    ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('members', 'profiles', 'projects')
ORDER BY c.relname;
