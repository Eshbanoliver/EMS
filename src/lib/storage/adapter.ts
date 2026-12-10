import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { StorageProvider } from "@prisma/client";

export const DEFAULT_SUPABASE_BUCKET =
  process.env.SUPABASE_STORAGE_BUCKET || "ems-documents";

export const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "png",
  "jpg",
  "jpeg",
]);

export const ALLOWED_UPLOAD_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png",
  "image/jpeg",
]);

export function validateUploadFile(
  fileName: string,
  mimeType: string,
  sizeBytes: number,
  maxSizeMb: number = Number(process.env.MAX_UPLOAD_SIZE_MB || "10")
): { valid: true; ext: string } | { valid: false; error: string } {
  const maxBytes = Math.max(1, maxSizeMb) * 1024 * 1024;
  if (sizeBytes <= 0) {
    return { valid: false, error: "File cannot be empty." };
  }
  if (sizeBytes > maxBytes) {
    return {
      valid: false,
      error: `File size exceeds maximum limit of ${maxSizeMb} MB.`,
    };
  }

  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Unsupported file type ".${ext}". Allowed: PDF, DOC, DOCX, XLS, XLSX, PNG, JPG.`,
    };
  }

  if (mimeType && !ALLOWED_UPLOAD_MIMES.has(mimeType) && mimeType !== "application/octet-stream") {
    return {
      valid: false,
      error: `Unsupported MIME type: ${mimeType}.`,
    };
  }

  return { valid: true, ext };
}

function isSupabaseStorageEnabled(): boolean {
  if (process.env.STORAGE_PROVIDER === "local" || process.env.STORAGE_PROVIDER === "s3") {
    return false;
  }
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
  );
}

function isS3StorageEnabled(): boolean {
  return (
    process.env.STORAGE_PROVIDER === "s3" &&
    Boolean(process.env.S3_BUCKET) &&
    Boolean(process.env.S3_ACCESS_KEY_ID) &&
    Boolean(process.env.S3_SECRET_ACCESS_KEY)
  );
}

function getS3Client(): S3Client {
  return new S3Client({
    region: process.env.S3_REGION || "us-east-1",
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== "false",
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
  });
}

function getLocalBaseDir(): string {
  return path.resolve(
    process.cwd(),
    process.env.PRIVATE_STORAGE_DIR || "./storage/private"
  );
}

function sanitizeKeySegment(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

function sanitizeFolderPath(folder: string): string {
  return folder
    .split("/")
    .map((segment) => sanitizeKeySegment(segment))
    .filter(Boolean)
    .join("/");
}

export async function putPrivateObject(params: {
  folder: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
  bucket?: string;
}): Promise<{
  provider: StorageProvider;
  storageBucket: string;
  storageKey: string;
}> {
  const safeName = sanitizeKeySegment(params.originalName);
  const safeFolder = sanitizeFolderPath(params.folder);
  const uniqueId = crypto.randomUUID();
  const storageKey = `${safeFolder}/${uniqueId}-${safeName}`;
  const bucket = params.bucket || DEFAULT_SUPABASE_BUCKET;

  if (isSupabaseStorageEnabled()) {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage
      .from(bucket)
      .upload(storageKey, params.buffer, {
        contentType: params.mimeType || "application/octet-stream",
        upsert: false,
      });

    if (error) {
      throw new Error(`Supabase Storage upload failed: ${error.message}`);
    }

    return {
      provider: "SUPABASE",
      storageBucket: bucket,
      storageKey,
    };
  }

  if (isS3StorageEnabled()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: storageKey,
        Body: params.buffer,
        ContentType: params.mimeType,
      })
    );
    return {
      provider: "S3",
      storageBucket: process.env.S3_BUCKET!,
      storageKey,
    };
  }

  const baseDir = getLocalBaseDir();
  const fullPath = path.resolve(baseDir, storageKey);
  if (!fullPath.startsWith(baseDir)) {
    throw new Error("Invalid storage path.");
  }
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);
  return { provider: "LOCAL", storageBucket: "local", storageKey };
}

export async function getPrivateObject(
  provider: StorageProvider,
  storageKey: string,
  storageBucket: string = DEFAULT_SUPABASE_BUCKET
): Promise<Buffer> {
  if (provider === "SUPABASE") {
    const supabase = getSupabaseAdminClient();
    const { data, error } = await supabase.storage
      .from(storageBucket || DEFAULT_SUPABASE_BUCKET)
      .download(storageKey);

    if (error || !data) {
      throw new Error(error?.message || "Failed to download file from Supabase Storage");
    }
    return Buffer.from(await data.arrayBuffer());
  }

  if (provider === "S3") {
    const client = getS3Client();
    const res = await client.send(
      new GetObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: storageKey,
      })
    );
    const bytes = await res.Body?.transformToByteArray();
    if (!bytes) throw new Error("Empty S3 object.");
    return Buffer.from(bytes);
  }

  const baseDir = getLocalBaseDir();
  const fullPath = path.resolve(baseDir, storageKey);
  if (!fullPath.startsWith(baseDir)) {
    throw new Error("Invalid storage path.");
  }
  return fs.readFile(fullPath);
}

export async function deletePrivateObject(
  provider: StorageProvider,
  storageKey: string,
  storageBucket: string = DEFAULT_SUPABASE_BUCKET
): Promise<void> {
  if (provider === "SUPABASE") {
    const supabase = getSupabaseAdminClient();
    const { error } = await supabase.storage
      .from(storageBucket || DEFAULT_SUPABASE_BUCKET)
      .remove([storageKey]);
    if (error) {
      console.error("Supabase Storage delete warning:", error.message);
    }
    return;
  }

  if (provider === "S3") {
    const client = getS3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: storageKey,
      })
    );
    return;
  }

  const baseDir = getLocalBaseDir();
  const fullPath = path.resolve(baseDir, storageKey);
  if (!fullPath.startsWith(baseDir)) {
    throw new Error("Invalid storage path.");
  }
  await fs.unlink(fullPath).catch(() => undefined);
}
