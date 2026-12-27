import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import {
  Wallet,
  AlertCircle,
  Clock,
  RefreshCw,
  TrendingUp,
  List,
  Activity,
  Search,
  ChevronRight,
  Edit2,
  Trash2,
  Calendar,
} from "lucide-react";

export default function Reports() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
  const [daily, setDaily] = useState(null);
  const [deadStock, setDeadStock] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDaily();
    loadDeadStock();
  }, [selectedDate]);

  const loadDaily = async () => {
    try {
      const res = await client.get(`/reports/daily?date=${selectedDate}`);
      setDaily(res.data);
    } catch {
      setDaily(null);
    }
  };

  const loadDeadStock = async () => {
    try {
      const res = await client.get("/reports/dead-stock?days=90");
      setDeadStock(res.data);
    } catch {
      setDeadStock([]);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val) => (Number(val) || 0).toFixed(2);

  const totalProfit = (daily?.jobs || []).reduce(
    (sum, j) => sum + (Number(j.gross_profit) || 0),
    0
  );
  const breakdown = daily?.payment_breakdown || {};
  const modes = Object.entries(breakdown);

  const refreshAll = () => {
    setLoading(true);
    loadDaily();
    loadDeadStock();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Daily Reports</h1>
          <p className="text-sm text-slate-500">
            Cash register summary and profit analysis for any date.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Calendar className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
            <input
              type="date"
              className="input-field pl-9"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </div>
          <button
            onClick={refreshAll}
            className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Collection Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card-panel p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Billed</p>
          <p className="text-2xl font-bold text-slate-900">₹{formatCurrency(daily?.total_billed)}</p>
        </div>
        <div className="card-panel p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Advance Collected</p>
          <p className="text-2xl font-bold text-emerald-600">₹{formatCurrency(daily?.advances_collected)}</p>
        </div>
        <div className="card-panel p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Balance Collected</p>
          <p className="text-2xl font-bold text-slate-700">₹{formatCurrency(daily?.balance_collected)}</p>
        </div>
        <div className="card-panel p-5">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Gross Profit</p>
          <p className="text-2xl font-bold text-emerald-600">₹{totalProfit.toFixed(2)}</p>
        </div>
      </div>

      {/* Payment Breakdown */}
      <div className="card-panel overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Wallet className="w-4 h-4" /> Payment Mode Breakdown
          </h2>
        </div>
        <div className="p-4">
          {modes.length === 0 ? (
            <div className="text-center py-8 text-slate-500">
              <Wallet className="w-6 h-6 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No transactions for this date.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {modes.map(([mode, data]) => (
                <div key={mode} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50">
                  <div>
                    <p className="text-sm font-medium text-slate-900 capitalize">{mode}</p>
                    <p className="text-xs text-slate-500">{data.count} transaction(s)</p>
                  </div>
                  <span className="text-sm font-bold text-slate-900">₹{formatCurrency(data.total)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Completed Jobs Profit Table */}
      <div className="card-panel overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <List className="w-4 h-4" /> Completed Jobs Profit Table
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Job Code</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Device Model</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Total Bill (₹)</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Parts Cost (₹)</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Gross Profit (₹)</th>
              </tr>
            </thead>
            <tbody>
              {(daily?.jobs || []).map((job) => (
                <tr
                  key={job.job_code}
                  className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                >
                  <td className="px-4 py-4">
                    <p className="text-sm font-medium text-slate-900">{job.job_code}</p>
                  </td>
                  <td className="px-4 py-4">
                    <p className="text-sm text-slate-700">{job.device_model}</p>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <span className="text-sm text-slate-700">₹{formatCurrency(job.total_bill)}</span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <span className="text-sm text-slate-500">₹{formatCurrency(job.parts_cost)}</span>
                  </td>
                  <td className="px-4 py-4 text-right">
                    <span className={`text-sm font-bold ${Number(job.gross_profit) >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                      ₹{formatCurrency(job.gross_profit)}
                    </span>
                  </td>
                </tr>
              ))}
              {(daily?.jobs || []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    <List className="w-6 h-6 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No completed jobs for this date.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Dead Stock Table */}
      <div className="card-panel overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" /> 90-Day Dead Stock
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Parts with stock but no JOB_OUT movement in 90 days. Tied-up capital = stock × cost price.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">SKU</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Part Name</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Brand</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-center">Stock</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Cost Price (₹)</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Tied-Up Capital (₹)</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Last JOB_OUT</th>
              </tr>
            </thead>
            <tbody>
              {deadStock.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    <AlertCircle className="w-6 h-6 mx-auto mb-2 opacity-50" />
                    <p className="text-sm">No dead stock found.</p>
                  </td>
                </tr>
              ) : (
                deadStock.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                  >
                    <td className="px-4 py-4">
                      <span className="text-sm font-medium text-slate-900 font-mono">{item.sku}</span>
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm text-slate-700">{item.name}</p>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm text-slate-500">{item.brand}</span>
                    </td>
                    <td className="px-4 py-4 text-center">
                      <span className="text-sm font-bold text-rose-600">{item.stock_qty}</span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span className="text-sm text-slate-700">₹{formatCurrency(item.cost_price)}</span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span className="text-sm font-bold text-slate-900">₹{formatCurrency(item.tied_up_capital)}</span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span className="text-xs text-slate-400">
                        {item.last_job_out ? new Date(item.last_job_out).toLocaleDateString() : "Never"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
