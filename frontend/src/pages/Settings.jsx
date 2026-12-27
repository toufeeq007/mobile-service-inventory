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
  Users,
  KeyRound,
  Trash2,
  ShieldCheck,
  Server,
  FileJson,
  UserPlus,
  X,
} from "lucide-react";

const formatBytes = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
};

const extractError = (err, fallback) => {
  const data = err?.response?.data;
  if (typeof data === "string" && data.trim()) return data;
  const detail = data?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    return detail.map((item) => item.msg || JSON.stringify(item)).join("; ");
  }
  return fallback;
};

const passwordProblem = (password) => {
  if (!password || password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password must include at least one letter and one number.";
  }
  return "";
};

const roleLabel = (role) => (role === "admin" ? "Admin" : "Technician");

export default function Settings() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "admin";

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Change own password
  const [pwForm, setPwForm] = useState({
    current_password: "",
    new_password: "",
    confirm: "",
  });
  const [pwBusy, setPwBusy] = useState(false);

  // Admin: system info, backups, users
  const [systemInfo, setSystemInfo] = useState(null);
  const [loading, setLoading] = useState(isAdmin);
  const [backups, setBackups] = useState([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(isAdmin);
  const [newUser, setNewUser] = useState({
    username: "",
    password: "",
    role: "technician",
  });
  const [creatingUser, setCreatingUser] = useState(false);
  const [roleBusyId, setRoleBusyId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [resetTarget, setResetTarget] = useState(null);
  const [resetForm, setResetForm] = useState({
    new_password: "",
    confirm: "",
  });
  const [resetting, setResetting] = useState(false);

  const showSuccess = (text) => {
    setMessage(text);
    setError("");
  };

  const showError = (err, fallback) => {
    setError(extractError(err, fallback));
    setMessage("");
  };

  const loadBackups = async () => {
    setBackupsLoading(true);
    try {
      const res = await client.get("/admin/backups");
      setBackups(res.data.backups || []);
    } catch (err) {
      showError(err, "Failed to load backups.");
    } finally {
      setBackupsLoading(false);
    }
  };

  const loadUsers = async () => {
    setUsersLoading(true);
    try {
      const res = await client.get("/users");
      setUsers(res.data || []);
    } catch (err) {
      showError(err, "Failed to load team members.");
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    const loadAdminData = async () => {
      try {
        const [infoRes, usersRes] = await Promise.all([
          client.get("/admin/system-info"),
          client.get("/users"),
        ]);
        if (cancelled) return;
        setSystemInfo(infoRes.data);
        setUsers(usersRes.data || []);
        if (infoRes.data.sqlite_backup_available) {
          const backupRes = await client.get("/admin/backups");
          if (!cancelled) setBackups(backupRes.data.backups || []);
        }
      } catch (err) {
        if (!cancelled) showError(err, "Failed to load settings.");
      } finally {
        if (!cancelled) {
          setLoading(false);
          setUsersLoading(false);
          setBackupsLoading(false);
        }
      }
    };
    loadAdminData();
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  // ---------------------------------------------------------------------
  // Own password
  // ---------------------------------------------------------------------
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    if (pwForm.new_password !== pwForm.confirm) {
      showError(null, "New password and confirmation do not match.");
      return;
    }
    const problem = passwordProblem(pwForm.new_password);
    if (problem) {
      showError(null, problem);
      return;
    }
    setPwBusy(true);
    try {
      await client.post("/auth/change-password", {
        current_password: pwForm.current_password,
        new_password: pwForm.new_password,
      });
      setPwForm({ current_password: "", new_password: "", confirm: "" });
      showSuccess("Password changed. Signing you out so you can sign in again...");
      window.setTimeout(() => logout(), 1500);
    } catch (err) {
      showError(err, "Could not change password.");
    } finally {
      setPwBusy(false);
    }
  };

  // ---------------------------------------------------------------------
  // Admin: data export and backups
  // ---------------------------------------------------------------------
  const handleExportData = async () => {
    setExporting(true);
    setError("");
    setMessage("");
    try {
      const res = await client.get("/admin/export", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      const disposition = res.headers["content-disposition"] || "";
      const match = disposition.match(/filename="?([^";]+)"?/i);
      link.href = url;
      link.download = match ? match[1] : "service_centre_export.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      showSuccess("Data export downloaded.");
    } catch (err) {
      showError(err, "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  const handleBackupNow = async () => {
    setBackupBusy(true);
    setError("");
    setMessage("");
    try {
      const res = await client.post("/admin/backup");
      setMessage(`Backup created: ${res.data.backup_file}`);
      await loadBackups();
    } catch (err) {
      showError(err, "Backup failed.");
    } finally {
      setBackupBusy(false);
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
      const url = URL.createObjectURL(res.data);
      const link = document.createElement("a");
      const disposition = res.headers["content-disposition"] || "";
      const match = disposition.match(/filename="?([^";]+)"?/i);
      link.href = url;
      link.download = match ? match[1] : "service_centre_backup.db";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      showSuccess("Latest backup downloaded.");
    } catch (err) {
      showError(err, "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  // ---------------------------------------------------------------------
  // Admin: team management
  // ---------------------------------------------------------------------
  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    const problem = passwordProblem(newUser.password);
    if (problem) {
      showError(null, problem);
      return;
    }
    setCreatingUser(true);
    try {
      const res = await client.post("/users", newUser);
      setNewUser({ username: "", password: "", role: "technician" });
      showSuccess(
        `Team member '${res.data.username}' created as ${roleLabel(res.data.role)}.`
      );
      await loadUsers();
    } catch (err) {
      showError(err, "Could not create team member.");
    } finally {
      setCreatingUser(false);
    }
  };

  const handleRoleChange = async (target, role) => {
    setRoleBusyId(target.id);
    setError("");
    setMessage("");
    try {
      await client.patch(`/users/${target.id}`, { role });
      showSuccess(`'${target.username}' is now ${roleLabel(role)}.`);
      await loadUsers();
    } catch (err) {
      showError(err, "Could not update role.");
    } finally {
      setRoleBusyId(null);
    }
  };

  const handleDeleteUser = async (target) => {
    const confirmed = window.confirm(
      `Delete team member '${target.username}'? This cannot be undone.`
    );
    if (!confirmed) return;
    setDeletingId(target.id);
    setError("");
    setMessage("");
    try {
      await client.delete(`/users/${target.id}`);
      showSuccess(`Team member '${target.username}' deleted.`);
      await loadUsers();
    } catch (err) {
      showError(
        err,
        "Could not delete team member. Users with recorded shop activity must be kept for audit history."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const openResetPassword = (target) => {
    setResetTarget(target);
    setResetForm({ new_password: "", confirm: "" });
    setError("");
    setMessage("");
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError("");
    if (resetForm.new_password !== resetForm.confirm) {
      showError(null, "New password and confirmation do not match.");
      return;
    }
    const problem = passwordProblem(resetForm.new_password);
    if (problem) {
      showError(null, problem);
      return;
    }
    setResetting(true);
    try {
      const res = await client.post(
        `/users/${resetTarget.id}/reset-password`,
        { new_password: resetForm.new_password }
      );
      showSuccess(
        res.data.message || `Password reset for '${resetTarget.username}'.`
      );
      setResetTarget(null);
    } catch (err) {
      showError(err, "Could not reset password.");
    } finally {
      setResetting(false);
    }
  };

  const sqliteBackupsAvailable = Boolean(systemInfo?.sqlite_backup_available);
  const backendLabel =
    systemInfo?.backend === "postgresql" ? "PostgreSQL" : "SQLite";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          Account security, team access, data export and database backups.
        </p>
      </div>

      {message && (
        <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4 shrink-0" />
          {message}
        </div>
      )}
      {error && (
        <div className="p-4 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Change own password */}
      <div className="card-panel p-6">
        <div className="flex items-start gap-3 mb-5">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Change Your Password
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Signed in as{" "}
              <span className="font-medium text-slate-700">
                {user?.username}
              </span>{" "}
              ({roleLabel(user?.role)}). Changing your password signs out all
              existing sessions on every device.
            </p>
          </div>
        </div>
        <form
          onSubmit={handleChangePassword}
          className="grid grid-cols-1 md:grid-cols-3 gap-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Current Password
            </label>
            <input
              type="password"
              autoComplete="current-password"
              className="input-field"
              value={pwForm.current_password}
              onChange={(e) =>
                setPwForm({ ...pwForm, current_password: e.target.value })
              }
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              New Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              className="input-field"
              value={pwForm.new_password}
              onChange={(e) =>
                setPwForm({ ...pwForm, new_password: e.target.value })
              }
              required
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              className="input-field"
              value={pwForm.confirm}
              onChange={(e) =>
                setPwForm({ ...pwForm, confirm: e.target.value })
              }
              required
            />
          </div>
          <div className="md:col-span-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Use at least 8 characters with both letters and numbers. Avoid
              common passwords or your username.
            </p>
            <button
              type="submit"
              disabled={pwBusy}
              className="btn-primary flex items-center gap-2 shrink-0"
            >
              <ShieldCheck className="w-4 h-4" />
              {pwBusy ? "Updating..." : "Update Password"}
            </button>
          </div>
        </form>
      </div>

      {!isAdmin && (
        <div className="card-panel p-4 text-sm text-slate-600 flex items-center gap-2">
          <HardDrive className="w-4 h-4 shrink-0" />
          Team management, data export and backups are available to
          administrators only.
        </div>
      )}

      {isAdmin && loading && (
        <div className="card-panel p-8 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin" /> Loading admin settings...
        </div>
      )}

      {isAdmin && !loading && (
        <>
          {/* System overview */}
          <div className="card-panel p-6">
            <div className="flex items-start gap-3 mb-5">
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  System Information
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Runtime details for this deployment.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  App Version
                </p>
                <p className="text-lg font-semibold text-slate-900 mt-1">
                  v{systemInfo?.version || "-"}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Database
                </p>
                <p className="text-lg font-semibold text-slate-900 mt-1">
                  {backendLabel}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Backup Mode
                </p>
                <p className="text-lg font-semibold text-slate-900 mt-1">
                  {sqliteBackupsAvailable
                    ? "Local SQLite snapshots"
                    : "Provider-managed"}
                </p>
              </div>
            </div>
          </div>

          {/* Data export & backups */}
          <div className="card-panel p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    {sqliteBackupsAvailable
                      ? "Database Backups"
                      : "Data Export & Database Backups"}
                  </h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    {sqliteBackupsAvailable
                      ? "Consistent SQLite snapshots with the newest 30 files kept automatically."
                      : "Download a portable JSON copy of your shop data, or restore from your database provider's backups."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleExportData}
                  disabled={exporting}
                  className="btn-primary flex items-center gap-2"
                >
                  <FileJson className="w-4 h-4" />
                  {exporting ? "Preparing export..." : "Download JSON Export"}
                </button>
                {sqliteBackupsAvailable && (
                  <>
                    <button
                      onClick={handleBackupNow}
                      disabled={backupBusy}
                      className="btn-secondary flex items-center gap-2"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${backupBusy ? "animate-spin" : ""}`}
                      />
                      {backupBusy ? "Backing up..." : "Backup Now"}
                    </button>
                    <button
                      onClick={handleDownloadLatest}
                      disabled={downloading || backups.length === 0}
                      className="btn-secondary flex items-center gap-2 disabled:opacity-50"
                    >
                      <Download className="w-4 h-4" />
                      {downloading ? "Downloading..." : "Download Latest .db"}
                    </button>
                  </>
                )}
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-500">
              The JSON export includes inventory, repair jobs, team accounts
              (without passwords), purchases, RMA records and stock history.
              Password hashes and device unlock codes are excluded so the file
              is safe to archive.
            </p>

            {sqliteBackupsAvailable ? (
              <div className="mt-5">
                {backupsLoading ? (
                  <div className="py-8 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin" /> Loading
                    backups...
                  </div>
                ) : backups.length === 0 ? (
                  <div className="py-8 text-center text-slate-500 text-sm">
                    <Database className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    No backups yet. Click "Backup Now" to create the first one.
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
            ) : (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600 space-y-2">
                <p className="font-medium text-slate-800">
                  This deployment uses {backendLabel}. Backups are managed by
                  your database provider, not as files on the app server.
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>
                    Enable automatic backups / point-in-time recovery in your
                    provider dashboard (for Supabase: Database -&gt; Backups).
                  </li>
                  <li>
                    Use <span className="font-medium">Download JSON Export</span>{" "}
                    for an on-demand, portable copy of shop data.
                  </li>
                  <li>
                    For a full SQL dump, run{" "}
                    <code className="font-mono text-xs bg-white border border-slate-200 rounded px-1 py-0.5">
                      pg_dump "$DATABASE_URL" --format=custom --file=service_centre.dump
                    </code>{" "}
                    from a trusted machine.
                  </li>
                </ul>
              </div>
            )}
          </div>

          {/* Team & access */}
          <div className="card-panel p-6">
            <div className="flex items-start gap-3 mb-5">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Team & Access
                </h2>
                <p className="text-sm text-slate-500 mt-0.5">
                  Add technicians or administrators. Resetting a password signs
                  that person out everywhere.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleCreateUser}
              className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end p-4 rounded-lg bg-slate-50 border border-slate-200 mb-5"
            >
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Username
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. ravi"
                  value={newUser.username}
                  onChange={(e) =>
                    setNewUser({ ...newUser, username: e.target.value })
                  }
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Temporary Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  className="input-field"
                  placeholder="8+ chars, letters & numbers"
                  value={newUser.password}
                  onChange={(e) =>
                    setNewUser({ ...newUser, password: e.target.value })
                  }
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Role
                </label>
                <select
                  className="select-field"
                  value={newUser.role}
                  onChange={(e) =>
                    setNewUser({ ...newUser, role: e.target.value })
                  }
                >
                  <option value="technician">Technician</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creatingUser}
                className="btn-primary w-full flex items-center gap-2"
              >
                <UserPlus className="w-4 h-4" />
                {creatingUser ? "Adding..." : "Add Team Member"}
              </button>
            </form>

            {usersLoading ? (
              <div className="py-6 text-center text-slate-500 text-sm flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" /> Loading team...
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                        User
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">
                        Role
                      </th>
                      <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => {
                      const isSelf = u.username === user?.username;
                      return (
                        <tr
                          key={u.id}
                          className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-slate-800">
                                {u.username}
                              </span>
                              {isSelf && (
                                <span className="badge-emerald">You</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              className="select-field max-w-[150px]"
                              value={u.role}
                              disabled={isSelf || roleBusyId === u.id}
                              onChange={(e) =>
                                handleRoleChange(u, e.target.value)
                              }
                              title={
                                isSelf
                                  ? "You cannot change your own role"
                                  : "Change role"
                              }
                            >
                              <option value="technician">Technician</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openResetPassword(u)}
                                className="btn-secondary !px-3 !py-1.5 text-xs flex items-center gap-1"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                Reset Password
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUser(u)}
                                disabled={isSelf || deletingId === u.id}
                                className="btn-danger !px-3 !py-1.5 text-xs flex items-center gap-1 disabled:opacity-40 disabled:pointer-events-none"
                                title={
                                  isSelf
                                    ? "You cannot delete your own account"
                                    : "Delete team member"
                                }
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                {deletingId === u.id ? "Deleting..." : "Delete"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <p className="mt-3 text-xs text-slate-500">
              The last admin account cannot be demoted or deleted. Team members
              with recorded jobs or stock history cannot be deleted; change
              their role or reset their password instead.
            </p>
          </div>

          {/* SQLite automatic backups info */}
          {sqliteBackupsAvailable && (
            <div className="card-panel p-6">
              <h2 className="text-base font-semibold text-slate-900 mb-3">
                Automatic SQLite Backups
              </h2>
              <ul className="text-sm text-slate-600 space-y-2 list-disc pl-5">
                <li>
                  A backup is created automatically once per day when the app
                  starts, plus when <span className="font-mono text-xs">start_shop.bat</span>{" "}
                  launches on the shop PC.
                </li>
                <li>
                  Backups are stored in{" "}
                  <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                    backend/backups/
                  </span>{" "}
                  and only the newest 30 files are kept.
                </li>
                <li>
                  To restore, stop the server and copy the newest backup over{" "}
                  <span className="font-mono text-xs">backend/data/service_centre.db</span>.
                </li>
              </ul>
            </div>
          )}
        </>
      )}

      {/* Reset password modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md bg-white rounded-xl shadow-xl border border-slate-200 p-6">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Reset Password
                </h3>
                <p className="text-sm text-slate-500 mt-0.5">
                  Set a new password for{" "}
                  <span className="font-medium text-slate-700">
                    {resetTarget.username}
                  </span>
                  . Their existing sessions will be signed out.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="text-slate-400 hover:text-slate-600"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  New Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  className="input-field"
                  value={resetForm.new_password}
                  onChange={(e) =>
                    setResetForm({ ...resetForm, new_password: e.target.value })
                  }
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  className="input-field"
                  value={resetForm.confirm}
                  onChange={(e) =>
                    setResetForm({ ...resetForm, confirm: e.target.value })
                  }
                  required
                />
              </div>
              <p className="text-xs text-slate-500">
                At least 8 characters with both letters and numbers. Share the
                temporary password with the team member and ask them to change
                it from Settings after signing in.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="btn-secondary"
                  disabled={resetting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary flex items-center gap-2"
                  disabled={resetting}
                >
                  <KeyRound className="w-4 h-4" />
                  {resetting ? "Resetting..." : "Reset Password"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
