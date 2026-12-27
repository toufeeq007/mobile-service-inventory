import { useState } from "react";
import { X, Clock, Package, User as UserIcon, ArrowRight } from "lucide-react";
import client from "../api/client";

const LOG_TYPE_LABELS = {
  IN: "Stock In",
  JOB_OUT: "Job Out",
  DAMAGED: "Damaged",
  RMA_OUT: "RMA Out",
  RMA_IN: "RMA In",
  ADJUST: "Adjustment",
};

const LOG_TYPE_COLORS = {
  IN: "text-emerald-600 bg-emerald-50",
  JOB_OUT: "text-blue-600 bg-blue-50",
  DAMAGED: "text-rose-600 bg-rose-50",
  RMA_OUT: "text-amber-600 bg-amber-50",
  RMA_IN: "text-amber-600 bg-amber-50",
  ADJUST: "text-indigo-600 bg-indigo-50",
};

export default function StockHistoryDrawer({ partId, onClose }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const response = await client.get(`/parts/${partId}/logs?limit=50`);
        setLogs(response.data);
      } catch (err) {
        setError("Failed to load stock history.");
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, [partId]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="bg-white w-full max-w-2xl h-full flex flex-col shadow-panel-hover" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-lg font-semibold text-slate-900">Stock History</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm">
              {error}
            </div>
          )}
          {loading ? (
            <div className="flex flex-col items-center justify-center h-32 text-slate-500">
              <Clock className="w-6 h-6 animate-spin mb-2" />
              <p>Loading history…</p>
            </div>
          ) : logs.length === 0 ? (
            <div className="text-center py-10 text-slate-500">
              <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p>No stock movements recorded yet.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center gap-4 p-3 rounded-lg border border-slate-200 bg-slate-50/50"
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${LOG_TYPE_COLORS[log.log_type] || "text-slate-600 bg-slate-100"}`}>
                    <Package className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {LOG_TYPE_LABELS[log.log_type] || log.log_type}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {log.note || "No note"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-right">
                    <div className={`font-mono text-sm font-bold ${
                      log.change_qty > 0 ? "text-emerald-600" : "text-rose-600"
                    }`}>
                      {log.change_qty > 0 ? "+" : ""}{log.change_qty}
                    </div>
                    <span className="text-xs text-slate-400">
                      {new Date(log.created_at).toLocaleString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
