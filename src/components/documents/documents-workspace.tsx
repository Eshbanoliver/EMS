"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Upload, Download, Trash2, Eye, FileText } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FilterDropdown, FormModal, EmptyState } from "@/components/shared";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export function DocumentsWorkspace() {
  const [documents, setDocuments] = useState<any[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState("PERSONAL");
  const [description, setDescription] = useState("");
  const [uploading, setUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<any | null>(null);

  const load = useCallback(async () => {
    const qs = categoryFilter !== "ALL" ? `?category=${categoryFilter}` : "";
    const res = await fetch(`/api/documents${qs}`, { cache: "no-store" });
    if (res.ok) setDocuments((await res.json()).documents || []);
  }, [categoryFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error("Please choose a file");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("File exceeds 10 MB limit");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", category);
      fd.append("description", description);
      const res = await fetch("/api/documents", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) toast.error(d.error || "Upload failed");
      else {
        toast.success("Document uploaded to private storage");
        setFile(null);
        setDescription("");
        load();
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Document deleted");
      load();
    } else {
      toast.error("Delete failed");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Documents Management</h1>
        <p className="text-sm text-muted-foreground">
          Private encrypted/access-controlled file storage (PDF, DOC, DOCX, XLS, XLSX, PNG, JPG · max 10 MB)
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upload Document</CardTitle>
          <CardDescription>Files are persisted in private storage and tracked in PostgreSQL</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpload} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
            <div className="space-y-1">
              <Label>Choose File *</Label>
              <Input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="space-y-1">
              <Label>Category</Label>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="PERSONAL">Personal</option>
                <option value="CERTIFICATES">Certificates</option>
                <option value="CONTRACTS">Contracts</option>
                <option value="REPORTS">Reports</option>
                <option value="INVOICE">Invoice</option>
                <option value="RECEIPT">Receipt</option>
                <option value="OTHER">Other</option>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Description</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note..."
              />
            </div>
            <Button type="submit" disabled={uploading}>
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading..." : "Upload File"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <CardTitle>Stored Documents ({documents.length})</CardTitle>
          <FilterDropdown
            value={categoryFilter}
            onChange={setCategoryFilter}
            className="w-44"
            options={[
              { label: "All Categories", value: "ALL" },
              { label: "Personal", value: "PERSONAL" },
              { label: "Certificates", value: "CERTIFICATES" },
              { label: "Contracts", value: "CONTRACTS" },
              { label: "Reports", value: "REPORTS" },
              { label: "Invoices", value: "INVOICE" },
              { label: "Receipts", value: "RECEIPT" },
              { label: "Other", value: "OTHER" },
            ]}
          />
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <EmptyState title="No documents uploaded" description="Upload a document above to store it securely." />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {documents.map((doc) => (
                <div key={doc.id} className="rounded-xl border p-4 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="h-5 w-5 text-primary shrink-0" />
                        <p className="font-medium text-sm truncate" title={doc.originalName}>
                          {doc.originalName}
                        </p>
                      </div>
                      <Badge variant="outline">{doc.category}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {(doc.fileSizeBytes / 1024).toFixed(1)} KB · {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                    {doc.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2">{doc.description}</p>
                    )}
                  </div>
                  <div className="flex gap-2 pt-2 border-t">
                    <Button variant="outline" size="sm" onClick={() => setPreviewDoc(doc)}>
                      <Eye className="h-3.5 w-3.5" /> Preview
                    </Button>
                    <Button variant="outline" size="sm" asChild>
                      <a href={`/api/documents/${doc.id}/download`}>
                        <Download className="h-3.5 w-3.5" /> Download
                      </a>
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(doc.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <FormModal
        open={Boolean(previewDoc)}
        onOpenChange={(o) => !o && setPreviewDoc(null)}
        title={previewDoc?.originalName || "Document Preview"}
      >
        {previewDoc && (
          <div className="space-y-3">
            {previewDoc.mimeType.startsWith("image/") ? (
              <img
                src={`/api/documents/${previewDoc.id}/download?inline=1`}
                alt={previewDoc.originalName}
                className="max-h-[60vh] mx-auto rounded border"
              />
            ) : previewDoc.mimeType === "application/pdf" ? (
              <iframe
                src={`/api/documents/${previewDoc.id}/download?inline=1`}
                className="w-full h-[60vh] rounded border"
                title={previewDoc.originalName}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                Inline preview is available for PDF and image files. Use Download to open this file type.
              </p>
            )}
          </div>
        )}
      </FormModal>
    </div>
  );
}
