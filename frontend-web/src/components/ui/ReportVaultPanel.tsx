'use client';

import { useCallback, useEffect, useState } from 'react';
import { ExternalLink, FileLock2, Upload } from 'lucide-react';
import { apiRequest } from '@/lib/api';
import { UserRole } from '@/types/auth';

interface ReportItem {
  reportId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageVisibility: string;
  createdAt: string;
}

interface ReportVaultPanelProps {
  appointmentId: string;
  role: UserRole;
  onClose: () => void;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'];

export default function ReportVaultPanel({
  appointmentId,
  role,
  onClose
}: ReportVaultPanelProps) {
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ data: { items: ReportItem[] } }>(
        `/api/v1/appointments/${appointmentId}/reports`
      );
      setReports(res.data.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load private reports');
    } finally {
      setLoading(false);
    }
  }, [appointmentId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setSuccessMsg(null);

    if (file.size > MAX_BYTES) {
      setError('File exceeds strict 5 MB maximum upload limit.');
      return;
    }
    if (!ALLOWED_MIME.includes(file.type)) {
      setError('Only PDF, JPG, and PNG clinical reports are accepted.');
      return;
    }

    const formData = new FormData();
    formData.append('report', file);

    setUploading(true);
    try {
      await apiRequest(`/api/v1/appointments/${appointmentId}/reports`, {
        method: 'POST',
        body: formData
      });
      setSuccessMsg(`Uploaded "${file.name}" securely to private S3 vault.`);
      await loadReports();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleOpenPresigned = async (reportId: string) => {
    setError(null);
    try {
      const res = await apiRequest<{ data: { downloadUrl: string } }>(
        `/api/v1/appointments/${appointmentId}/reports/${reportId}/download`
      );
      window.open(res.data.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate temporary link');
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-teal-950">
          <FileLock2 className="h-4 w-4 text-teal-700" />
          Private S3 Report Vault — {appointmentId}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-semibold text-teal-800 hover:underline"
        >
          Close Vault
        </button>
      </div>

      {role === 'PATIENT' && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-teal-200 bg-white p-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800">
            <Upload className="h-3.5 w-3.5" />
            {uploading ? 'Encrypting & Uploading...' : 'Upload PDF / JPG / PNG (Max 5 MB)'}
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              disabled={uploading}
              onChange={handleUpload}
              className="hidden"
            />
          </label>
          <span className="text-xs text-slate-500">
            Private bucket only • Accessible exclusively to you &amp; assigned doctor
          </span>
        </div>
      )}

      {error && (
        <div className="mt-2 rounded border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="mt-2 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {successMsg}
        </div>
      )}

      <div className="mt-3 space-y-2">
        {loading ? (
          <p className="text-xs text-slate-600">Loading encrypted reports...</p>
        ) : reports.length === 0 ? (
          <p className="text-xs text-slate-600">No medical reports attached yet.</p>
        ) : (
          reports.map((rep) => (
            <div
              key={rep.reportId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div>
                <div className="font-semibold text-slate-900">{rep.fileName}</div>
                <div className="text-xs text-slate-500">
                  {rep.mimeType} • {(rep.sizeBytes / 1024).toFixed(1)} KB • {rep.storageVisibility}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleOpenPresigned(rep.reportId)}
                className="inline-flex items-center gap-1 rounded border border-teal-700 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50"
              >
                <ExternalLink className="h-3 w-3" /> Open (5m Pre-signed URL)
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
