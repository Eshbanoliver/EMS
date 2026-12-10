import { promises as fs } from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";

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

function useS3Storage(): boolean {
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

export async function putPrivateObject(params: {
  folder: string;
  originalName: string;
  mimeType: string;
  buffer: Buffer;
}): Promise<{ provider: "LOCAL" | "S3"; storageKey: string }> {
  const safeName = sanitizeKeySegment(params.originalName);
  const uniqueId = crypto.randomUUID();
  const storageKey = `${sanitizeKeySegment(params.folder)}/${uniqueId}-${safeName}`;

  if (useS3Storage()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.S3_BUCKET!,
        Key: storageKey,
        Body: params.buffer,
        ContentType: params.mimeType,
      })
    );
    return { provider: "S3", storageKey };
  }

  const baseDir = getLocalBaseDir();
  const fullPath = path.resolve(baseDir, storageKey);
  if (!fullPath.startsWith(baseDir)) {
    throw new Error("Invalid storage path.");
  }
  await fs.mkdir(path.dirname(fullPath), { recursive: true });
  await fs.writeFile(fullPath, params.buffer);
  return { provider: "LOCAL", storageKey };
}

export async function getPrivateObject(
  provider: "LOCAL" | "S3",
  storageKey: string
): Promise<Buffer> {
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
  provider: "LOCAL" | "S3",
  storageKey: string
): Promise<void> {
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
