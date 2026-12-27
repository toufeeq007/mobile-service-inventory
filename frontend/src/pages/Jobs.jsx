import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import { openPrintable } from "../api/print";
import JobDrawer from "../components/JobDrawer";
import {
  Wrench,
  Search,
  Plus,
  Layout,
  Kanban,
  Phone,
  Edit2,
  Trash2,
  Send,
  Eye,
  ChevronDown,
  AlertCircle,
  CheckCircle,
  RefreshCw,
  Wallet,
  Clock,
  Battery,
  MessageCircle,
  Printer,
} from "lucide-react";

const STATUS_ORDER = [
  { key: "received", label: "Received", color: "text-blue-600 bg-blue-50 border-blue-100" },
  { key: "diagnosing", label: "Diagnosing", color: "text-cyan-600 bg-cyan-50 border-cyan-100" },
  { key: "waiting_for_part", label: "Waiting for Part", color: "text-rose-600 bg-rose-50 border-rose-100" },
  { key: "ready", label: "Ready for Pickup", color: "text-emerald-600 bg-emerald-50 border-emerald-100" },
  { key: "delivered", label: "Delivered", color: "text-slate-600 bg-slate-50 border-slate-100" },
];

export default function Jobs() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [view, setView] = useState("kanban"); // 'kanban' | 'list'
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [openDrawer, setOpenDrawer] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showDeletedToast, setShowDeletedToast] = useState(false);

  useEffect(() => {
    fetchJobs();
  }, [searchTerm, statusFilter, refreshKey]);

  const fetchJobs = async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.append("q", searchTerm.trim());
      if (statusFilter) params.append("status", statusFilter);

      const response = await client.get(`/jobs?${params.toString()}`);
      setJobs(response.data);
    } catch (err) {
      setError("Failed to load jobs. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => {
    setEditingJob(null);
    setOpenDrawer(true);
  };

  const handleEdit = (job) => {
    setEditingJob(job);
    setOpenDrawer(true);
  };

  const handleDelete = async (jobId) => {
    if (
      !window.confirm(
        "Delete this repair job? All attached parts and records will be removed."
      )
    )
      return;
    try {
      await client.delete(`/jobs/${jobId}`);
      setRefreshKey((k) => k + 1);
      setShowDeletedToast(true);
      setTimeout(() => setShowDeletedToast(false), 3000);
    } catch (err) {
      setError("Failed to delete job.");
    }
  };

  const handleStatusChange = async (jobId, newStatus) => {
    try {
      await client.patch(`/jobs/${jobId}/status`, { status: newStatus });
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to update status.");
    }
  };

  const getStatusConfig = (status) => {
    const found = STATUS_ORDER.find((s) => s.key === status);
    return found || { key: status, label: status, color: "text-slate-600 bg-slate-50 border-slate-100" };
  };

  const formatPhoneForWhatsApp = (phone) => {
    const digits = phone.replace(/\D/g, "");
    return digits.startsWith("91") ? digits : `91${digits}`;
  };

  const whatsappMessage = (job) => {
    const money = (v) => (Number(v) || 0).toFixed(2);
    return `Hi ${job.customer_name}, your ${job.device_model} (Ticket ${job.job_code}) is ready for pickup. Total: ₹${money(job.total_bill)}, Advance: ₹${money(job.advance_paid)}, Balance Due: ₹${money(job.balance_due)}. Thank you!`;
  };

  const openWhatsApp = (job) => {
    const phone = formatPhoneForWhatsApp(job.customer_phone);
    const message = encodeURIComponent(whatsappMessage(job));
    window.open(`https://wa.me/${phone}?text=${message}`, "_blank");
  };

  const canShowWhatsApp = (job) =>
    ["ready", "waiting_for_part", "delivered"].includes(job.status);

  const filteredJobs = jobs.filter((job) => {
    if (statusFilter && job.status !== statusFilter) return false;
    const term = searchTerm.toLowerCase().trim();
    if (!term) return true;
    return (
      job.job_code.toLowerCase().includes(term) ||
      job.customer_name.toLowerCase().includes(term) ||
      job.customer_phone.includes(term) ||
      job.imei_serial.toLowerCase().includes(term) ||
      job.device_model.toLowerCase().includes(term)
    );
  });

  const formatCurrency = (val) =>
    (Number(val) || 0).toFixed(2);

  return (
    <div className="space-y-6">
      {/* Header + Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Repair Jobs</h1>
          <p className="text-sm text-slate-500">
            Track repair tickets from intake to delivery.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 border border-slate-200 rounded-lg overflow-hidden">
            <button
              onClick={() => setView("kanban")}
              className={`px-4 py-1.5 text-sm font-medium transition-colors ${
                view === "kanban"
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Kanban className="w-3 h-3 mr-1" /> Board
            </button>
            <button
              onClick={() => setView("list")}
              className={`px-4 py-1.5 text-sm font-medium transition-colors ${
                view === "list"
                  ? "bg-emerald-600 text-white"
                  : "bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Layout className="w-3 h-3 mr-1" /> List
            </button>
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              className="input-field pl-9"
              placeholder="Search job ID, phone, IMEI, model…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button
            onClick={handleCreate}
            className="btn-primary flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            New Repair Job
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {showDeletedToast && (
        <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm flex items-center gap-2">
          <CheckCircle className="w-4 h-4" />
          Job deleted successfully.
        </div>
      )}

      {/* Kanban View */}
      {view === "kanban" && (
        <div className="flex flex-col gap-4 overflow-x-auto pb-4">
          <div className="flex gap-4 min-w-[calc(100vw-4rem)]">
            {STATUS_ORDER.map((status) => {
              const colJobs = filteredJobs.filter((j) => j.status === status.key);
              return (
                <div
                  key={status.key}
                  className="w-72 flex-shrink-0 flex flex-col"
                >
                  <div className="px-3 py-2.5 rounded-lg font-semibold text-slate-700 flex items-center justify-between border-b border-slate-200 bg-slate-50/50">
                    <span>{status.label}</span>
                    <span className="text-xs font-bold">{colJobs.length}</span>
                  </div>
                  <div className="flex-1 min-h-[400px] bg-white rounded-b-lg border border-slate-200 border-t-0 p-2 overflow-y-auto space-y-2">
                    {colJobs.length === 0 && (
                      <div className="text-center py-8 text-xs text-slate-400">
                        No jobs
                      </div>
                    )}
                    {colJobs.map((job) => (
                      <div
                        key={job.id}
                        className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm cursor-pointer hover:shadow-md transition-shadow group"
                        onClick={() => handleEdit(job)}
                      >
                        <div className="flex justify-between items-start mb-1">
                          <span className="text-xs font-bold text-slate-900">
                            {job.job_code}
                          </span>
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full ${getStatusConfig(job.status).color}`}
                          >
                            {getStatusConfig(job.status).label}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-800 mb-1">
                          {job.device_brand} {job.device_model}
                        </p>
                        <p className="text-xs text-slate-500 mb-2 line-clamp-1">
                          {job.customer_name}
                        </p>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                            {job.bin_location || "–"}
                          </span>
                          <span className="text-xs font-bold text-emerald-600">
                            ₹{formatCurrency(job.balance_due)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-[10px]">
                          {job.job_parts.length > 0 ? (
                            <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded text-xs font-medium">
                              <Wallet className="w-3 h-3" /> {job.job_parts.length} part(s)
                            </span>
                          ) : (
                            <span className="text-slate-400 text-xs">No parts</span>
                          )}
                        </div>
                        <div className="mt-3 pt-2 border-t border-slate-100 flex gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openWhatsApp(job);
                            }}
                            disabled={!canShowWhatsApp(job)}
                            className="flex-1 px-2 py-1 rounded bg-green-50 hover:bg-green-100 text-green-600 text-xs font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                            title={canShowWhatsApp(job) ? "WhatsApp Notify" : "WhatsApp only for Ready/Delivered"}
                          >
                            <MessageCircle className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleEdit(job);
                            }}
                            className="w-8 h-8 rounded bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
                            title="Edit"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                          <button
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                await openPrintable(`/jobs/${job.id}/receipt`, { width: 80 });
                              } catch (err) {
                                setError(err.response?.data?.detail || err.message || "Failed to open receipt.");
                              }
                            }}
                            className="w-8 h-8 rounded bg-indigo-50 hover:bg-indigo-100 flex items-center justify-center text-indigo-600"
                            title="Print Receipt"
                          >
                            <Printer className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(job.id);
                            }}
                            className="w-8 h-8 rounded bg-rose-50 hover:bg-rose-100 flex items-center justify-center text-rose-600"
                            title="Delete"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* List View */}
      {view === "list" && (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Job Code</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Customer</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Device</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">IMEI / Serial</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider hidden md:table-cell">Tech</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Total (₹)</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Balance (₹)</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-500">
                      <RefreshCw className="w-5 h-5 animate-spin mb-2" />
                      <p>Loading jobs…</p>
                    </td>
                  </tr>
                ) : filteredJobs.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-slate-500">
                      <Battery className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p>No jobs found.</p>
                    </td>
                  </tr>
                ) : (
                  filteredJobs.map((job) => {
                    const statusCfg = getStatusConfig(job.status);
                    return (
                      <tr
                        key={job.id}
                        className="border-b border-slate-100 hover:bg-slate-50 transition-colors group"
                      >
                        <td className="px-4 py-4">
                          <p className="text-sm font-medium text-slate-900">{job.job_code}</p>
                        </td>
                        <td className="px-4 py-4">
                          <p className="text-sm font-medium text-slate-900">
                            {job.customer_name}
                          </p>
                          <p className="text-xs text-slate-500">{job.customer_phone}</p>
                        </td>
                        <td className="px-4 py-4">
                          <p className="text-sm font-medium text-slate-900">
                            {job.device_brand} {job.device_model}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          <span className="text-xs text-slate-500 font-mono">
                            {job.imei_serial}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${statusCfg.color}`}
                          >
                            {statusCfg.label}
                          </span>
                        </td>
                        <td className="px-4 py-4 hidden md:table-cell">
                          <span className="text-sm text-slate-600">
                            {job.assigned_tech_username || "—"}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <span className="text-sm font-medium text-slate-700">
                            ₹{formatCurrency(job.total_bill)}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <span className={`text-sm font-bold ${
                            job.balance_due > 0
                              ? "text-rose-600"
                              : "text-emerald-600"
                          }`}>
                            ₹{formatCurrency(job.balance_due)}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canShowWhatsApp(job) && (
                              <button
                                onClick={() => openWhatsApp(job)}
                                className="w-8 h-8 rounded bg-green-50 hover:bg-green-100 flex items-center justify-center text-green-600"
                                title="WhatsApp Notify"
                              >
                                <MessageCircle className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              onClick={() => handleEdit(job)}
                              className="w-8 h-8 rounded bg-blue-50 hover:bg-blue-100 flex items-center justify-center text-blue-600"
                              title="Edit"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleDelete(job.id)}
                              className="w-8 h-8 rounded bg-rose-50 hover:bg-rose-100 flex items-center justify-center text-rose-600"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Job Drawer */}
      {openDrawer && (
        <JobDrawer
          job={editingJob}
          onClose={() => {
            setOpenDrawer(false);
            setEditingJob(null);
            setRefreshKey((k) => k + 1);
          }}
          onSuccess={() => {
            setOpenDrawer(false);
            setEditingJob(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
