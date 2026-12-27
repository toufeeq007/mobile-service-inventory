import { useState } from "react";
import { X, Save, Plus, Package, ChevronRight } from "lucide-react";
import client from "../api/client";

const CATEGORIES = [
  "Displays",
  "Batteries",
  "Sub-boards",
  "Flex Cables",
  "Accessories",
];
const QUALITY_GRADES = ["Service Pack", "OG", "OLED", "Incell"];

export default function AddEditPartModal({ part, onClose, onSuccess, isAdmin }) {
  if (!isAdmin) return null;

  const [isEditing, setIsEditing] = useState(!!part);
  const [form, setForm] = useState({
    sku: part?.sku || "",
    name: part?.name || "",
    category: part?.category || "Displays",
    brand: part?.brand || "",
    compatible_models: part?.compatible_models || "",
    quality_grade: part?.quality_grade || "Service Pack",
    cost_price: part?.cost_price?.toString() || "",
    sell_price: part?.sell_price?.toString() || "",
    stock_qty: part?.stock_qty?.toString() || "0",
    min_stock: part?.min_stock?.toString() || "0",
    bin_location: part?.bin_location || "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (field) => (e) => {
    setError("");
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const payload = {
        sku: form.sku.trim(),
        name: form.name.trim(),
        category: form.category,
        brand: form.brand.trim(),
        compatible_models: form.compatible_models.trim(),
        quality_grade: form.quality_grade,
        cost_price: parseFloat(form.cost_price),
        sell_price: parseFloat(form.sell_price),
        stock_qty: parseInt(form.stock_qty, 10),
        min_stock: parseInt(form.min_stock, 10),
        bin_location: form.bin_location.trim(),
      };

      if (isEditing) {
        await client.put(`/parts/${part.id}`, payload);
      } else {
        await client.post("/parts", payload);
      }
      onSuccess();
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to save part. Please try again."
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
      <div className="bg-white rounded-xl shadow-panel-hover w-full max-w-lg mx-4 flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">
            {isEditing ? "Edit Part" : "Add New Part"}
          </h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  SKU *
                </label>
                <input
                  className="input-field"
                  value={form.sku}
                  onChange={handleChange("sku")}
                  placeholder="e.g. DSP-IP13-001"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Part Name *
                </label>
                <input
                  className="input-field"
                  value={form.name}
                  onChange={handleChange("name")}
                  placeholder="e.g. iPhone 13 Display Assembly"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Category
                </label>
                <select
                  className="select-field"
                  value={form.category}
                  onChange={handleChange("category")}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Brand
                </label>
                <input
                  className="input-field"
                  value={form.brand}
                  onChange={handleChange("brand")}
                  placeholder="e.g. Apple"
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Compatible Models *
                </label>
                <input
                  className="input-field"
                  value={form.compatible_models}
                  onChange={handleChange("compatible_models")}
                  placeholder="e.g. iPhone 13, iPhone 13 mini"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Quality Grade
                </label>
                <select
                  className="select-field"
                  value={form.quality_grade}
                  onChange={handleChange("quality_grade")}
                >
                  {QUALITY_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Bin Location *
                </label>
                <input
                  className="input-field"
                  value={form.bin_location}
                  onChange={handleChange("bin_location")}
                  placeholder="e.g. A-03"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Cost Price (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-3 text-slate-400 text-sm">₹</span>
                  <input
                    className="input-field pl-9"
                    type="number"
                    step="0.01"
                    value={form.cost_price}
                    onChange={handleChange("cost_price")}
                    placeholder="0.00"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Sell Price (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-3 text-slate-400 text-sm">₹</span>
                  <input
                    className="input-field pl-9"
                    type="number"
                    step="0.01"
                    value={form.sell_price}
                    onChange={handleChange("sell_price")}
                    placeholder="0.00"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Opening Stock Qty
                </label>
                <input
                  className="input-field"
                  type="number"
                  value={form.stock_qty}
                  onChange={handleChange("stock_qty")}
                  placeholder="0"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Min Stock Level
                </label>
                <input
                  className="input-field"
                  type="number"
                  value={form.min_stock}
                  onChange={handleChange("min_stock")}
                  placeholder="0"
                />
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-md bg-rose-50 border border-rose-200">
                <AlertCircle className="w-4 h-4 text-rose-600 mt-0.5" />
                <p className="text-sm text-rose-700">{error}</p>
              </div>
            )}

            <div className="mt-8 flex gap-3">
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
                disabled={submitting}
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
                    {isEditing ? "Save Changes" : "Add Part"}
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

function AlertCircle(props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      viewBox="0 0 20 20"
      fill="currentColor"
      {...props}
    >
      <path
        fillRule="evenodd"
        d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
        clipRule="evenodd"
      />
    </svg>
  );
}
