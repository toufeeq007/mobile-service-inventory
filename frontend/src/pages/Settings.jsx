import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import {
  Database,
  Download,
  RefreshCw,
  CheckCircle,
  AlertCircle,
  HardDrive,
  Clock,
} from "lucide-react";

const formatBytes = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

export default function Settings() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadBackups = async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await client.get("/admin/backups");
      setBackups(res.data.backups || []);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to load backups.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBackups();
  }, []);

  const handleBackupNow = async () => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await client.post("/admin/backup");
      setMessage(`Backup created: ${res.data.backup_file}`);
      await loadBackups();
    } catch (err) {
      setError(err.response?.data?.detail || "Backup failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadLatest = async () => {
    setDownloading(true);
    setError("");
    setMessage("");
    try {
      const res = await client.get("/admin/backups/latest", {
        responseType: "blob",
      });
      const blob = new Blob([res.data], { type: "application/x-sqlite3" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const disposition = res.headers["content-disposition"] || "";
      const match = disposition.match(/filename="?([^";]+)"?/i);
      link.href = url;
      link.download = match ? match[1] : "service_centre_backup.db";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage("Latest backup downloaded.");
    } catch (err) {
      setError(err.response?.data?.detail || "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          Database backups and shop configuration.
        </p>
      </div>

      {message && (
        <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4" />
          {message}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      <div className="card-panel p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Database Backups
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Consistent SQLite snapshots saved to{" "}
                <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                  backend/backups/
                </span>{" "}
                with the last 30 kept automatically.
              </p>
            </div>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleBackupNow}
                disabled={busy}
                className="btn-primary flex items-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
                {busy ? "Backing up…" : "Backup Now"}
              </button>
              <button
                onClick={handleDownloadLatest}
                disabled={downloading || backups.length === 0}
                className="btn-secondary flex items-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {downloading ? "Downloading…" : "Download Latest"}
              </button>
            </div>
          )}
        </div>

        {!isAdmin ? (
          <div className="mt-6 p-4 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-2 text-sm text-slate-600">
            <HardDrive className="w-4 h-4" />
            Only administrators can create or download backups.
          </div>
        ) : (
          <div className="mt-6">
            {loading ? (
              <div className="py-8 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" /> Loading backups…
              </div>
            ) : backups.length === 0 ? (
              <div className="py-8 text-center text-slate-500 text-sm">
                <Database className="w-8 h-8 mx-auto mb-2 opacity-40" />
                No backups yet. Click “Backup Now” to create the first one.
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                        Backup File
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">
                        Size
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">
                        Created
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {backups.map((b) => (
                      <tr
                        key={b.filename}
                        className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                      >
                        <td className="px-4 py-3">
                          <span className="text-sm font-mono text-slate-800">
                            {b.filename}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-sm text-slate-600">
                          {formatBytes(b.size)}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {new Date(b.created_at).toLocaleString()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="card-panel p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-3">
          Automatic Backups
        </h2>
        <ul className="text-sm text-slate-600 space-y-2 list-disc pl-5">
          <li>
            A backup is created automatically when the shop PC starts the app
            for the day (via <span className="font-mono text-xs">start_shop.bat</span>).
          </li>
          <li>
            Windows Task Scheduler can run the nightly backup at 9:00 PM daily
            using <span className="font-mono text-xs">backend/app/utils/backup.py</span>.
          </li>
          <li>
            Only the newest 30 backup files are retained; older ones are pruned
            automatically.
          </li>
        </ul>
      </div>
    </div>
  );
}
