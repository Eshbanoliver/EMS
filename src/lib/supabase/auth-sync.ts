import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { RoleCode } from "@prisma/client";

export interface SyncAuthUserInput {
  email: string;
  password?: string;
  fullName: string;
  roleCode: RoleCode;
  isActive?: boolean;
  existingAuthUserId?: string | null;
}

/**
 * Ensures an account exists in Supabase Auth with authoritative `app_metadata.roleCode`.
 * Never duplicates an existing Auth user for the same email.
 */
export async function ensureSupabaseAuthUser(
  input: SyncAuthUserInput
): Promise<string> {
  const admin = getSupabaseAdminClient();
  const normalizedEmail = input.email.toLowerCase().trim();

  let targetAuthId = input.existingAuthUserId || null;

  if (!targetAuthId) {
    let page = 1;
    while (!targetAuthId) {
      const { data, error } = await admin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error || !data?.users?.length) break;
      const found = data.users.find(
        (u) => u.email?.toLowerCase() === normalizedEmail
      );
      if (found) {
        targetAuthId = found.id;
        break;
      }
      if (data.users.length < 200) break;
      page += 1;
    }
  }

  const appMetadata = {
    roleCode: input.roleCode,
  };
  const userMetadata = {
    fullName: input.fullName,
  };

  if (targetAuthId) {
    const { error } = await admin.auth.admin.updateUserById(targetAuthId, {
      email: normalizedEmail,
      email_confirm: true,
      app_metadata: appMetadata,
      user_metadata: userMetadata,
      ...(input.password ? { password: input.password } : {}),
      ...(input.isActive === false ? { ban_duration: "876000h" } : { ban_duration: "none" }),
    });
    if (error) {
      throw new Error(`Failed to update Supabase Auth user: ${error.message}`);
    }
    return targetAuthId;
  }

  if (!input.password) {
    throw new Error("Password is required when creating a new Supabase Auth user.");
  }

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: normalizedEmail,
    password: input.password,
    email_confirm: true,
    app_metadata: appMetadata,
    user_metadata: userMetadata,
    ...(input.isActive === false ? { ban_duration: "876000h" } : {}),
  });

  if (createError || !created?.user) {
    throw new Error(
      `Failed to create Supabase Auth user: ${createError?.message || "Unknown error"}`
    );
  }

  return created.user.id;
}

export async function syncSupabaseAuthUserMetadata(input: {
  authUserId: string;
  email?: string;
  password?: string;
  fullName?: string;
  roleCode?: RoleCode;
  isActive?: boolean;
}) {
  const admin = getSupabaseAdminClient();
  const payload: Parameters<typeof admin.auth.admin.updateUserById>[1] = {};

  if (input.email) payload.email = input.email.toLowerCase().trim();
  if (input.password) payload.password = input.password;
  if (input.fullName) payload.user_metadata = { fullName: input.fullName };
  if (input.roleCode) payload.app_metadata = { roleCode: input.roleCode };
  if (typeof input.isActive === "boolean") {
    payload.ban_duration = input.isActive ? "none" : "876000h";
  }

  const { error } = await admin.auth.admin.updateUserById(
    input.authUserId,
    payload
  );
  if (error) {
    throw new Error(`Failed to sync Supabase Auth user: ${error.message}`);
  }
}
