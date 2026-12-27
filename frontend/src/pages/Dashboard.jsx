import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import {
  Wrench,
  Package,
  AlertCircle,
  Clock,
  RefreshCw,
  Wallet,
  TrendingUp,
  List,
  Activity,
  ChevronRight,
  MessageCircle,
  Edit2,
} from "lucide-react";

export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await client.get("/reports/dashboard");
        setData(res.data);
      } catch {
        setData(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <RefreshCw className="w-8 h-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  const formatCurrency = (val) => (Number(val) || 0).toFixed(2);

  const KPIs = [
    {
      label: "Active Jobs",
      value: data.active_jobs_count,
      icon: Wrench,
      color: "text-blue-600 bg-blue-50",
    },
    {
      label: "Today's Revenue",
      value: `₹${formatCurrency(data.today_revenue)}`,
      icon: TrendingUp,
      color: "text-emerald-600 bg-emerald-50",
    },
    {
      label: "Low Stock Alerts",
      value: data.low_stock_count,
      icon: AlertCircle,
      color: data.low_stock_count > 0 ? "text-rose-600 bg-rose-50" : "text-emerald-600 bg-emerald-50",
    },
    {
      label: "Pending RMA",
      value: data.pending_rma_count,
      icon: Clock,
      color: data.pending_rma_count > 0 ? "text-amber-600 bg-amber-50" : "text-emerald-600 bg-emerald-50",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            Live overview of your service centre operations.
          </p>
        </div>
        <button
          onClick={() => window.location.reload()}
          className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {KPIs.map((kpi, idx) => (
          <div
            key={idx}
            className="card-panel p-5 flex items-center gap-4"
          >
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center ${kpi.color}`}
            >
              <kpi.icon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                {kpi.label}
              </p>
              <p className="text-2xl font-bold text-slate-900">{kpi.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Urgent Repair Queue (65% width) */}
        <div className="lg:col-span-7 card-panel overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4" /> Urgent Repair Queue
            </h2>
            <button
              onClick={() => navigate("/jobs")}
              className="text-xs text-emerald-600 hover:text-emerald-700 font-medium"
            >
              View All →
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Job Code</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Customer</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Device</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Balance</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(data.urgent_jobs || []).map((job) => {
                  const statusColors = {
                    received: "text-blue-600 bg-blue-50 border-blue-100",
                    diagnosing: "text-cyan-600 bg-cyan-50 border-cyan-100",
                    waiting_for_part: "text-rose-600 bg-rose-50 border-rose-100",
                    ready: "text-emerald-600 bg-emerald-50 border-emerald-100",
                    delivered: "text-slate-600 bg-slate-50 border-slate-100",
                  };
                  const sc = statusColors[job.status] || statusColors.received;
                  return (
                    <tr
                      key={job.id}
                      className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 py-4">
                        <p className="text-sm font-medium text-slate-900">{job.job_code}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm font-medium text-slate-900">{job.customer_name}</p>
                        <p className="text-xs text-slate-500">{job.customer_phone}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm text-slate-700">{job.device_brand} {job.device_model}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-semibold border ${sc}`}
                        >
                          {job.status.replace(/_/g, " ").toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className={`text-sm font-bold ${
                          job.balance_due > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}>
                          ₹{formatCurrency(job.balance_due)}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <div className="flex items-center gap-1">
                          {["ready", "waiting_for_part", "delivered"].includes(job.status) && (
                            <button
                              className="w-7 h-7 rounded bg-green-50 hover:bg-green-100 flex items-center justify-center text-green-600"
                              title="WhatsApp Notify"
                            >
                              <MessageCircle className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            onClick={() => navigate(`/jobs/${job.id}`)}
                            className="w-7 h-7 rounded bg-blue-50 hover:bg-blue-100 flex items-center justify-center text-blue-600"
                            title="Open Job"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {(data.urgent_jobs || []).length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No urgent jobs.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Low Stock Watchlist (35% width) */}
        <div className="lg:col-span-5 card-panel overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4" /> Low Stock Watchlist
            </h2>
          </div>
          <div className="p-4 space-y-3">
            {(data.low_stock_items || []).map((part) => {
              const isCritical = part.stock_qty === 0;
              return (
                <div
                  key={part.id}
                  className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {part.name}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {part.sku} • {part.bin_location}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`text-xs font-bold ${
                        isCritical
                          ? "text-rose-600"
                          : part.stock_qty <= part.min_stock
                            ? "text-amber-600"
                            : "text-emerald-600"
                      }`}
                    >
                      {part.stock_qty}
                    </span>
                    <br />
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded ${
                        isCritical
                          ? "bg-rose-50 border border-rose-100 text-rose-600"
                          : part.stock_qty <= part.min_stock
                            ? "bg-amber-50 border border-amber-100 text-amber-600"
                            : "bg-emerald-50 border border-emerald-100 text-emerald-600"
                      }`}
                    >
                      {isCritical ? "OUT" : part.stock_qty <= part.min_stock ? "LOW" : "OK"}
                    </span>
                  </div>
                </div>
              );
            })}
            {(data.low_stock_items || []).length === 0 && (
              <div className="text-center py-6 text-slate-500">
                <Package className="w-6 h-6 mx-auto mb-2 opacity-50" />
                <p className="text-sm">All stock levels are healthy.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Stock Activity */}
      <div className="card-panel overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4" /> Recent Stock Activity
          </h2>
          <span className="text-xs text-slate-500">Last 10 entries</span>
        </div>
        <div className="p-4">
          {(data.recent_stock_logs || []).length > 0 ? (
            <div className="space-y-3">
              {(data.recent_stock_logs || []).map((log) => {
                const typeColors = {
                  IN: "text-emerald-600 bg-emerald-50",
                  JOB_OUT: "text-blue-600 bg-blue-50",
                  DAMAGED: "text-rose-600 bg-rose-50",
                  RMA_OUT: "text-amber-600 bg-amber-50",
                  RMA_IN: "text-amber-600 bg-amber-50",
                  ADJUST: "text-indigo-600 bg-indigo-50",
                };
                const tc = typeColors[log.log_type] || "text-slate-600 bg-slate-100";
                return (
                  <div
                    key={log.id}
                    className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center ${tc}`}>
                      <Package className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {log.note || "Stock movement"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(log.created_at).toLocaleString()}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-sm font-bold ${
                        log.change_qty > 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {log.change_qty > 0 ? "+" : ""}{log.change_qty}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-8 text-slate-500">
              <Activity className="w-6 h-6 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No recent stock activity.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
