-- Migration 002: Private RBAC Helper Schema & Complete RLS Policies

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- Helper functions in non-exposed private schema (avoiding user_metadata and privilege escalation)
CREATE OR REPLACE FUNCTION private.current_user_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.id
  FROM public."User" u
  WHERE u."authUserId" = (SELECT auth.uid())
    AND u."isActive" = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (SELECT u."roleCode"::text FROM public."User" u WHERE u."authUserId" = (SELECT auth.uid()) AND u."isActive" = true LIMIT 1),
    (SELECT auth.jwt() -> 'app_metadata' ->> 'roleCode')
  );
$$;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(private.current_app_role() IN ('SUPER_ADMIN', 'ADMIN'), false);
$$;

CREATE OR REPLACE FUNCTION private.current_employee_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT e.id
  FROM public."Employee" e
  WHERE e."userId" = private.current_user_id()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.current_client_id()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT c.id
  FROM public."Client" c
  WHERE c."userId" = private.current_user_id()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.is_manager_of(target_emp_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public."Employee" e
    WHERE e.id = target_emp_id
      AND e."reportingManagerId" = private.current_employee_id()
  );
$$;

REVOKE ALL ON FUNCTION private.current_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.current_app_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.current_employee_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.current_client_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION private.is_manager_of(TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION private.current_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_app_role() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_employee_id() TO authenticated;
GRANT EXECUTE ON FUNCTION private.current_client_id() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_manager_of(TEXT) TO authenticated;

-- Revoke anon access on all EMS tables
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;

-- Enable RLS on every public EMS table
ALTER TABLE "public"."Role" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Permission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."RolePermission" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Department" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Employee" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."AttendanceRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Attendance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."LeaveRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Holiday" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Task" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."TaskComment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."TaskAttachment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Timesheet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."TimesheetEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."WorkSchedule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Salary" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Payroll" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Payslip" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Client" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Order" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Payment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Feedback" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Lead" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."CallLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Reminder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."SupportTicket" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."TicketMessage" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Document" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."Notification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."ActivityLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."SystemSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."GoogleSheetsSyncLog" ENABLE ROW LEVEL SECURITY;

-- Role / Permission / Department / Holiday / Rule policies
CREATE POLICY "Authenticated read roles" ON "public"."Role" FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manage roles" ON "public"."Role" FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "Authenticated read permissions" ON "public"."Permission" FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manage permissions" ON "public"."Permission" FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "Authenticated read role_permissions" ON "public"."RolePermission" FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manage role_permissions" ON "public"."RolePermission" FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "Authenticated read departments" ON "public"."Department" FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manage departments" ON "public"."Department" FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "Authenticated read attendance rules" ON "public"."AttendanceRule" FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manage attendance rules" ON "public"."AttendanceRule" FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "Authenticated read holidays" ON "public"."Holiday" FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin manage holidays" ON "public"."Holiday" FOR ALL TO authenticated USING (private.is_admin()) WITH CHECK (private.is_admin());

-- User policies
CREATE POLICY "Users read own or admin" ON "public"."User" FOR SELECT TO authenticated
  USING (private.is_admin() OR "authUserId" = (SELECT auth.uid()));
CREATE POLICY "Admin insert users" ON "public"."User" FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());
CREATE POLICY "Admin update users" ON "public"."User" FOR UPDATE TO authenticated
  USING (private.is_admin()) WITH CHECK (private.is_admin());
CREATE POLICY "Admin delete users" ON "public"."User" FOR DELETE TO authenticated
  USING (private.is_admin());

-- Employee policies (Managers see team, Employees see self, Admins see all)
CREATE POLICY "Employee read scoped" ON "public"."Employee" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR id = private.current_employee_id()
    OR private.is_manager_of(id)
  );
CREATE POLICY "Admin insert employees" ON "public"."Employee" FOR INSERT TO authenticated
  WITH CHECK (private.is_admin());
CREATE POLICY "Admin or self contact update employees" ON "public"."Employee" FOR UPDATE TO authenticated
  USING (private.is_admin() OR id = private.current_employee_id())
  WITH CHECK (private.is_admin() OR id = private.current_employee_id());
CREATE POLICY "Admin delete employees" ON "public"."Employee" FOR DELETE TO authenticated
  USING (private.is_admin());

-- Attendance policies
CREATE POLICY "Attendance select scoped" ON "public"."Attendance" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR "employeeId" = private.current_employee_id()
    OR private.is_manager_of("employeeId")
  );
CREATE POLICY "Attendance insert self or manager or admin" ON "public"."Attendance" FOR INSERT TO authenticated
  WITH CHECK (
    private.is_admin()
    OR "employeeId" = private.current_employee_id()
    OR private.is_manager_of("employeeId")
  );
CREATE POLICY "Attendance update self or manager or admin" ON "public"."Attendance" FOR UPDATE TO authenticated
  USING (
    private.is_admin()
    OR "employeeId" = private.current_employee_id()
    OR private.is_manager_of("employeeId")
  )
  WITH CHECK (
    private.is_admin()
    OR "employeeId" = private.current_employee_id()
    OR private.is_manager_of("employeeId")
  );
CREATE POLICY "Attendance delete admin" ON "public"."Attendance" FOR DELETE TO authenticated
  USING (private.is_admin());

-- LeaveRequest policies
CREATE POLICY "Leave select scoped" ON "public"."LeaveRequest" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR "employeeId" = private.current_employee_id()
    OR private.is_manager_of("employeeId")
  );
CREATE POLICY "Leave insert self" ON "public"."LeaveRequest" FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() OR "employeeId" = private.current_employee_id());
CREATE POLICY "Leave update manager or admin" ON "public"."LeaveRequest" FOR UPDATE TO authenticated
  USING (private.is_admin() OR private.is_manager_of("employeeId"))
  WITH CHECK (private.is_admin() OR private.is_manager_of("employeeId"));

-- Task, TaskComment, TaskAttachment policies
CREATE POLICY "Task select scoped" ON "public"."Task" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR "assignedToId" = private.current_employee_id()
    OR "assignedById" = private.current_employee_id()
    OR private.is_manager_of("assignedToId")
  );
CREATE POLICY "Task insert manager or admin" ON "public"."Task" FOR INSERT TO authenticated
  WITH CHECK (
    private.is_admin()
    OR (private.current_app_role() = 'MANAGER' AND (private.is_manager_of("assignedToId") OR "assignedToId" = private.current_employee_id()))
  );
CREATE POLICY "Task update scoped" ON "public"."Task" FOR UPDATE TO authenticated
  USING (
    private.is_admin()
    OR "assignedToId" = private.current_employee_id()
    OR "assignedById" = private.current_employee_id()
    OR private.is_manager_of("assignedToId")
  )
  WITH CHECK (
    private.is_admin()
    OR "assignedToId" = private.current_employee_id()
    OR "assignedById" = private.current_employee_id()
    OR private.is_manager_of("assignedToId")
  );
CREATE POLICY "Task delete manager or admin" ON "public"."Task" FOR DELETE TO authenticated
  USING (private.is_admin() OR "assignedById" = private.current_employee_id());

CREATE POLICY "TaskComment scoped" ON "public"."TaskComment" FOR ALL TO authenticated
  USING (
    private.is_admin()
    OR EXISTS (
      SELECT 1 FROM public."Task" t
      WHERE t.id = "taskId"
        AND (t."assignedToId" = private.current_employee_id() OR t."assignedById" = private.current_employee_id() OR private.is_manager_of(t."assignedToId"))
    )
  )
  WITH CHECK ("authorId" = private.current_user_id());

CREATE POLICY "TaskAttachment scoped" ON "public"."TaskAttachment" FOR ALL TO authenticated
  USING (
    private.is_admin()
    OR EXISTS (
      SELECT 1 FROM public."Task" t
      WHERE t.id = "taskId"
        AND (t."assignedToId" = private.current_employee_id() OR t."assignedById" = private.current_employee_id() OR private.is_manager_of(t."assignedToId"))
    )
  )
  WITH CHECK ("uploadedById" = private.current_user_id());

-- Timesheet & TimesheetEntry & WorkSchedule policies
CREATE POLICY "Timesheet select scoped" ON "public"."Timesheet" FOR SELECT TO authenticated
  USING (private.is_admin() OR "employeeId" = private.current_employee_id() OR private.is_manager_of("employeeId"));
CREATE POLICY "Timesheet insert self" ON "public"."Timesheet" FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() OR "employeeId" = private.current_employee_id());
CREATE POLICY "Timesheet update scoped" ON "public"."Timesheet" FOR UPDATE TO authenticated
  USING (private.is_admin() OR "employeeId" = private.current_employee_id() OR private.is_manager_of("employeeId"))
  WITH CHECK (private.is_admin() OR "employeeId" = private.current_employee_id() OR private.is_manager_of("employeeId"));

CREATE POLICY "TimesheetEntry select scoped" ON "public"."TimesheetEntry" FOR SELECT TO authenticated
  USING (private.is_admin() OR "employeeId" = private.current_employee_id() OR private.is_manager_of("employeeId"));
CREATE POLICY "TimesheetEntry write self or admin" ON "public"."TimesheetEntry" FOR ALL TO authenticated
  USING (private.is_admin() OR "employeeId" = private.current_employee_id())
  WITH CHECK (private.is_admin() OR "employeeId" = private.current_employee_id());

CREATE POLICY "WorkSchedule select scoped" ON "public"."WorkSchedule" FOR SELECT TO authenticated
  USING (private.is_admin() OR "employeeId" = private.current_employee_id() OR private.is_manager_of("employeeId"));
CREATE POLICY "WorkSchedule write manager or admin" ON "public"."WorkSchedule" FOR ALL TO authenticated
  USING (private.is_admin() OR private.is_manager_of("employeeId"))
  WITH CHECK (private.is_admin() OR private.is_manager_of("employeeId"));

-- Salary / Payroll / Payslip (Restricted: only Admin or own Payslip)
CREATE POLICY "Salary admin or self" ON "public"."Salary" FOR SELECT TO authenticated
  USING (private.is_admin() OR "employeeId" = private.current_employee_id());
CREATE POLICY "Salary admin manage" ON "public"."Salary" FOR ALL TO authenticated
  USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "Payroll admin only" ON "public"."Payroll" FOR ALL TO authenticated
  USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "Payslip select admin or self" ON "public"."Payslip" FOR SELECT TO authenticated
  USING (private.is_admin() OR "employeeId" = private.current_employee_id());
CREATE POLICY "Payslip admin write" ON "public"."Payslip" FOR ALL TO authenticated
  USING (private.is_admin()) WITH CHECK (private.is_admin());

-- Client / Order / Payment / Feedback policies
CREATE POLICY "Client select scoped" ON "public"."Client" FOR SELECT TO authenticated
  USING (private.is_admin() OR private.current_app_role() = 'MANAGER' OR id = private.current_client_id() OR "assignedEmployeeId" = private.current_employee_id());
CREATE POLICY "Client admin write" ON "public"."Client" FOR INSERT TO authenticated WITH CHECK (private.is_admin());
CREATE POLICY "Client update admin or self" ON "public"."Client" FOR UPDATE TO authenticated
  USING (private.is_admin() OR id = private.current_client_id())
  WITH CHECK (private.is_admin() OR id = private.current_client_id());
CREATE POLICY "Client admin delete" ON "public"."Client" FOR DELETE TO authenticated USING (private.is_admin());

CREATE POLICY "Order select scoped" ON "public"."Order" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR private.current_app_role() = 'MANAGER'
    OR "clientId" = private.current_client_id()
    OR "assignedEmployeeId" = private.current_employee_id()
  );
CREATE POLICY "Order manage admin or manager" ON "public"."Order" FOR ALL TO authenticated
  USING (private.is_admin() OR private.current_app_role() = 'MANAGER')
  WITH CHECK (private.is_admin() OR private.current_app_role() = 'MANAGER');

CREATE POLICY "Payment select scoped" ON "public"."Payment" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR private.current_app_role() = 'MANAGER'
    OR EXISTS (SELECT 1 FROM public."Order" o WHERE o.id = "orderId" AND o."clientId" = private.current_client_id())
  );
CREATE POLICY "Payment insert scoped" ON "public"."Payment" FOR INSERT TO authenticated
  WITH CHECK (
    private.is_admin()
    OR private.current_app_role() = 'MANAGER'
    OR EXISTS (SELECT 1 FROM public."Order" o WHERE o.id = "orderId" AND o."clientId" = private.current_client_id())
  );

CREATE POLICY "Feedback select scoped" ON "public"."Feedback" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR private.current_app_role() IN ('MANAGER', 'TELEMARKETING')
    OR "clientId" = private.current_client_id()
    OR "assignedEmployeeId" = private.current_employee_id()
  );
CREATE POLICY "Feedback insert authenticated" ON "public"."Feedback" FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() OR "clientId" = private.current_client_id() OR "clientId" IS NULL);
CREATE POLICY "Feedback update admin or manager" ON "public"."Feedback" FOR UPDATE TO authenticated
  USING (private.is_admin() OR private.current_app_role() = 'MANAGER')
  WITH CHECK (private.is_admin() OR private.current_app_role() = 'MANAGER');

-- Telemarketing CRM (Lead, CallLog, Reminder)
CREATE POLICY "Lead select scoped" ON "public"."Lead" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR private.current_app_role() = 'MANAGER'
    OR (private.current_app_role() = 'TELEMARKETING' AND ("assignedToId" = private.current_employee_id() OR "assignedToId" IS NULL))
  );
CREATE POLICY "Lead write scoped" ON "public"."Lead" FOR ALL TO authenticated
  USING (
    private.is_admin()
    OR private.current_app_role() = 'MANAGER'
    OR (private.current_app_role() = 'TELEMARKETING' AND "assignedToId" = private.current_employee_id())
  )
  WITH CHECK (
    private.is_admin()
    OR private.current_app_role() = 'MANAGER'
    OR private.current_app_role() = 'TELEMARKETING'
  );

CREATE POLICY "CallLog scoped" ON "public"."CallLog" FOR ALL TO authenticated
  USING (private.is_admin() OR private.current_app_role() = 'MANAGER' OR "callerId" = private.current_employee_id())
  WITH CHECK (private.is_admin() OR "callerId" = private.current_employee_id());

CREATE POLICY "Reminder own user" ON "public"."Reminder" FOR ALL TO authenticated
  USING (private.is_admin() OR "userId" = private.current_user_id())
  WITH CHECK ("userId" = private.current_user_id());

-- SupportTicket & TicketMessage
CREATE POLICY "Ticket select scoped" ON "public"."SupportTicket" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR private.current_app_role() IN ('MANAGER', 'TELEMARKETING')
    OR "createdByUserId" = private.current_user_id()
    OR "assignedToId" = private.current_user_id()
    OR "clientId" = private.current_client_id()
  );
CREATE POLICY "Ticket insert own" ON "public"."SupportTicket" FOR INSERT TO authenticated
  WITH CHECK ("createdByUserId" = private.current_user_id());
CREATE POLICY "Ticket update staff" ON "public"."SupportTicket" FOR UPDATE TO authenticated
  USING (private.is_admin() OR private.current_app_role() IN ('MANAGER', 'TELEMARKETING') OR "assignedToId" = private.current_user_id())
  WITH CHECK (private.is_admin() OR private.current_app_role() IN ('MANAGER', 'TELEMARKETING') OR "assignedToId" = private.current_user_id());

CREATE POLICY "TicketMessage select scoped" ON "public"."TicketMessage" FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public."SupportTicket" t
      WHERE t.id = "ticketId"
        AND (
          private.is_admin()
          OR private.current_app_role() IN ('MANAGER', 'TELEMARKETING')
          OR ((t."createdByUserId" = private.current_user_id() OR t."clientId" = private.current_client_id()) AND "isInternalNote" = false)
          OR t."assignedToId" = private.current_user_id()
        )
    )
  );
CREATE POLICY "TicketMessage insert scoped" ON "public"."TicketMessage" FOR INSERT TO authenticated
  WITH CHECK ("senderId" = private.current_user_id());

-- Document, Notification, ActivityLog, SystemSetting, GoogleSheetsSyncLog
CREATE POLICY "Document select scoped" ON "public"."Document" FOR SELECT TO authenticated
  USING (
    private.is_admin()
    OR "ownerId" = private.current_user_id()
    OR "employeeId" = private.current_employee_id()
    OR "clientId" = private.current_client_id()
  );
CREATE POLICY "Document insert own" ON "public"."Document" FOR INSERT TO authenticated
  WITH CHECK ("ownerId" = private.current_user_id());
CREATE POLICY "Document delete own or admin" ON "public"."Document" FOR DELETE TO authenticated
  USING (private.is_admin() OR "ownerId" = private.current_user_id());

CREATE POLICY "Notification own user" ON "public"."Notification" FOR ALL TO authenticated
  USING (private.is_admin() OR "userId" = private.current_user_id())
  WITH CHECK (private.is_admin() OR "userId" = private.current_user_id());

CREATE POLICY "ActivityLog read admin or manager" ON "public"."ActivityLog" FOR SELECT TO authenticated
  USING (private.is_admin() OR private.current_app_role() = 'MANAGER' OR "userId" = private.current_user_id());
CREATE POLICY "ActivityLog insert authenticated" ON "public"."ActivityLog" FOR INSERT TO authenticated
  WITH CHECK (private.is_admin() OR "userId" = private.current_user_id() OR "userId" IS NULL);

CREATE POLICY "SystemSetting read authenticated" ON "public"."SystemSetting" FOR SELECT TO authenticated USING (true);
CREATE POLICY "SystemSetting admin manage" ON "public"."SystemSetting" FOR ALL TO authenticated
  USING (private.is_admin()) WITH CHECK (private.is_admin());

CREATE POLICY "SyncLog admin and manager read" ON "public"."GoogleSheetsSyncLog" FOR SELECT TO authenticated
  USING (private.is_admin() OR private.current_app_role() = 'MANAGER');
CREATE POLICY "SyncLog admin write" ON "public"."GoogleSheetsSyncLog" FOR ALL TO authenticated
  USING (private.is_admin()) WITH CHECK (private.is_admin());
