# EMS Enterprise — Full-Stack Employee Management System (Next.js)

A full-stack rebuild of `enhanced_ems_with_timesheet.html` using **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Prisma ORM**, **PostgreSQL**, **Recharts**, **Zod**, and **private S3-compatible/local object storage**.

## Key Architecture & Features

- **5 Distinct Roles with Server-Side RBAC**:
  - `SUPER_ADMIN` / `ADMIN`: Full HRMS, Employees, Users/Roles, Tasks, Attendance Rules, Payroll Generation, Clients, Orders, Feedback, Work Updates, 12 Reports (CSV/PDF), System Settings.
  - `MANAGER`: Team Staff Attendance, Tasks & Approvals, Work Scheduling (with conflict detection), Performance & Team Reports, Work Updates.
  - `EMPLOYEE`: Check-in/Check-out (`Asia/Kolkata`), Leave Requests, Dual Timesheets (Task Deadline Countdowns + Working-Hours Timesheet), My Tasks, Customer Service, Private Documents, My Profile & Payslips.
  - `TELEMARKETING`: Assigned Leads, 7-Stage Kanban Call Status Board, Call Logger, Follow-up Reminders, Performance Metrics, Support Integration.
  - `CUSTOMER`: Order & Milestone Tracking, Billing/Payments, Support Ticket Threads, Permitted Documents, Profile & Feedback.

## Environment Setup

Copy `.env.example` to `.env` and configure:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ems_db?schema=public"
AUTH_SECRET="your-32-char-minimum-random-secret"
DEFAULT_TIMEZONE="Asia/Kolkata"
STORAGE_PROVIDER="local" # or "s3"
```

For S3-compatible object storage (AWS S3, Cloudflare R2, MinIO):
```env
STORAGE_PROVIDER="s3"
S3_ENDPOINT="https://..."
S3_REGION="us-east-1"
S3_BUCKET="ems-private-docs"
S3_ACCESS_KEY_ID="..."
S3_SECRET_ACCESS_KEY="..."
```

## Database & Development Commands

```bash
npm install
npx prisma generate
npx prisma db push      # or npx prisma migrate dev
npm run db:seed         # seeds roles, departments, rules, and demo accounts
npm run dev
```

## Seeded Local Development Accounts (Password: `Demo@1234`)

- **Admin**: `admin`
- **Manager**: `sarah.manager`
- **Employee**: `john.doe`
- **Telemarketing**: `carlos.tele`
- **Customer**: `customer001`
