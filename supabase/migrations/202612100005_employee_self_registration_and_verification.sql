-- Migration: Add PENDING_APPROVAL & REJECTED to EmploymentStatus and emailVerifiedAt to User

ALTER TYPE public."EmploymentStatus" ADD VALUE IF NOT EXISTS 'PENDING_APPROVAL';
ALTER TYPE public."EmploymentStatus" ADD VALUE IF NOT EXISTS 'REJECTED';

ALTER TABLE public."User"
  ADD COLUMN IF NOT EXISTS "emailVerifiedAt" TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS "idx_user_email_verified_at"
  ON public."User" ("emailVerifiedAt");
