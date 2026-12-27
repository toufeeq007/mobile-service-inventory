import { useState } from "react";
import { Plus, Minus, X, Save, AlertCircle } from "lucide-react";
import client from "../api/client";

const LOG_TYPES = [
  { value: "IN", label: "Stock In", color: "text-emerald-600" },
  { value: "DAMAGED", label: "Damaged", color: "text-rose-600" },
  { value: "ADJUST", label: "Adjustment", color: "text-amber-600" },
];

export default function StockAdjustModal({ part, onClose, onSuccess }) {
  const [changeQty, setChangeQty] = useState("0");
  const [logType, setLogType] = useState("IN");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const numericQty = Number(changeQty);
  const qtyIsValid =
    String(changeQty).trim() !== "" &&
    Number.isInteger(numericQty) &&
    numericQty !== 0;

  const stepQty = (delta) => {
    const base = Number.isFinite(numericQty) ? numericQty : 0;
    setChangeQty(String(base + delta));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!qtyIsValid) {
      setError("Enter a non-zero whole number for the quantity change.");
      return;
    }
    if (!note.trim()) {
      setError("Please enter a note for this stock adjustment.");
      return;
    }
    setSubmitting(true);
    try {
      await client.post(`/parts/${part.id}/adjust`, {
        change_qty: parseInt(changeQty, 10),
        log_type: logType,
        note: note.trim(),
      });
      onSuccess();
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.detail ||
          "Failed to adjust stock. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="bg-white rounded-xl shadow-panel-hover w-full max-w-md mx-4 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">Adjust Stock</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Part</p>
              <p className="text-sm font-medium text-slate-900">{part.name}</p>
              <p className="text-xs text-slate-500">{part.sku}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Current Stock</p>
              <p className="text-xl font-bold text-slate-900">{part.stock_qty}</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Change in Quantity
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => stepQty(-1)}
                  className="w-10 h-10 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="number"
                  className="w-20 text-center border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  value={changeQty}
                  onChange={(e) => setChangeQty(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => stepQty(1)}
                  className="w-10 h-10 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 font-bold"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {String(changeQty).trim().startsWith("-") ? (
                <p className="text-xs text-rose-600 mt-1">Removing stock</p>
              ) : numericQty > 0 ? (
                <p className="text-xs text-emerald-600 mt-1">Adding stock</p>
              ) : null}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Reason
              </label>
              <select
                className="select-field"
                value={logType}
                onChange={(e) => setLogType(e.target.value)}
              >
                {LOG_TYPES.map((lt) => (
                  <option key={lt.value} value={lt.value}>
                    {lt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Note (required)
              </label>
              <textarea
                className="input-field"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Received new batch from supplier"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-md bg-rose-50 border border-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5" />
                <p className="text-sm text-rose-700">{error}</p>
              </div>
            )}

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn-primary flex-1"
                disabled={submitting || !note.trim() || !qtyIsValid}
              >
                {submitting ? (
                  <>
                    <svg className="w-4 h-4 animate-spin mr-2" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Saving…
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    Save Adjustment
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
