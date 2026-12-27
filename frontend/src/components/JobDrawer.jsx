import { useState, useEffect, useCallback } from "react";
import { X, Save, Plus, Search, Phone, Edit2, Trash2, Eye, EyeOff, Clock, Wallet, AlertCircle, ChevronRight, Printer, CheckCircle, QrCode } from "lucide-react";
import client from "../api/client";
import { openPrintable } from "../api/print";
import useBarcodeScanner from "../hooks/useBarcodeScanner";
import QRScannerModal from "./QRScannerModal";

const CONDITION_OPTIONS = [
  "Cracked Back",
  "Cracked Screen",
  "Scratches",
  "Dents",
  "No Power",
  "Boot Loop",
  "Water Damage",
  "Camera Issue",
  "Battery Drain",
  "Touch Not Working",
  "Charging Port Issue",
  "Speaker Issue",
  "Mic Issue",
  "Face ID Issue",
  "Fingerprint Issue",
];

const PAYMENT_MODES = ["Cash", "UPI", "Card"];

export default function JobDrawer({ job, onClose, onSuccess }) {
  const [isEditing, setIsEditing] = useState(!!job);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Form state
  const [form, setForm] = useState({
    customer_name: job?.customer_name || "",
    customer_phone: job?.customer_phone || "",
    device_brand: job?.device_brand || "",
    device_model: job?.device_model || "",
    imei_serial: job?.imei_serial || "",
    lock_code: job?.lock_code || "",
    issue_description: job?.issue_description || "",
    device_condition: Array.isArray(job?.device_condition) ? job.device_condition : [],
    labor_charge: job?.labor_charge?.toString() || "0",
    advance_paid: job?.advance_paid?.toString() || "0",
    payment_mode: job?.payment_mode || "Cash",
    assigned_tech_id: job?.assigned_tech_id?.toString() || "",
  });

  // Parts picker state
  const [searchQuery, setSearchQuery] = useState("");
  const [partsSearchResults, setPartsSearchResults] = useState([]);
  const [jobParts, setJobParts] = useState(job?.job_parts || []);
  const [showLock, setShowLock] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  const handleChange = (field) => (e) => {
    setError("");
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleCheckbox = (condition) => {
    setError("");
    setForm((prev) => {
      const idx = prev.device_condition.indexOf(condition);
      if (idx >= 0) {
        return { ...prev, device_condition: prev.device_condition.filter((c) => c !== condition) };
      }
      return { ...prev, device_condition: [...prev.device_condition, condition] };
    });
  };

  const handleNumberChange = (field) => (e) => {
    setError("");
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const searchParts = async (term = searchQuery) => {
    const q = String(term || "").trim();
    if (!q) {
      setPartsSearchResults([]);
      return;
    }
    try {
      const response = await client.get(`/parts?q=${encodeURIComponent(q)}`);
      setPartsSearchResults(response.data);
    } catch {
      setPartsSearchResults([]);
    }
  };

  const addPartToJob = async (part) => {
    setError("");
    if (!isEditing || !job) return;
    try {
      const res = await client.post(`/jobs/${job.id}/parts`, [
        { part_id: part.id, qty: 1 },
      ]);
      setJobParts(res.data.job_parts || []);
      setPartsSearchResults([]);
      setSearchQuery("");
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to attach part.");
    }
  };

  const attachScannedPart = async (part) => {
    if (!isEditing || !job) {
      setError("Save the job first, then scan parts to attach them.");
      return;
    }
    await addPartToJob(part);
  };

  const handleWedgeScan = useCallback(
    async (code) => {
      if (!isEditing || !job) return;
      setError("");
      try {
        const response = await client.get(
          `/parts/sku/${encodeURIComponent(code)}`
        );
        await addPartToJob(response.data);
      } catch (err) {
        setError(
          err.response?.data?.detail || `No part found for SKU "${code}".`
        );
      }
    },
    [isEditing, job]
  );

  useBarcodeScanner({
    onScan: handleWedgeScan,
    enabled: isEditing && !!job && !scanOpen && !submitting,
  });

  const removePartFromJob = async (jobPartId) => {
    setError("");
    if (!isEditing || !job) return;
    try {
      const res = await client.delete(`/jobs/${job.id}/parts/${jobPartId}`);
      setJobParts(res.data.job_parts || []);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to remove part.");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const payload = {
        customer_name: form.customer_name.trim(),
        customer_phone: form.customer_phone.trim(),
        device_brand: form.device_brand.trim(),
        device_model: form.device_model.trim(),
        imei_serial: form.imei_serial.trim(),
        lock_code: form.lock_code.trim() || undefined,
        issue_description: form.issue_description.trim(),
        device_condition: form.device_condition,
        labor_charge: parseFloat(form.labor_charge) || 0,
        advance_paid: parseFloat(form.advance_paid) || 0,
        payment_mode: form.payment_mode,
        assigned_tech_id: form.assigned_tech_id ? parseInt(form.assigned_tech_id, 10) : undefined,
      };

      if (isEditing && job) {
        await client.put(`/jobs/${job.id}`, payload);
      } else {
        await client.post("/jobs", payload);
      }
      onSuccess();
      onClose();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Failed to save job. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const computePartsTotal = () => {
    // Calculated from attached parts on the job
    return jobParts.reduce(
      (sum, jp) => sum + (Number(jp.unit_sell_price) || 0) * (Number(jp.qty) || 0),
      0
    );
  };

  const computeTotalBill = () => {
    return (parseFloat(form.labor_charge) || 0) + computePartsTotal();
  };

  const computeBalanceDue = () => {
    return computeTotalBill() - (parseFloat(form.advance_paid) || 0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-panel-hover w-full max-w-2xl mx-4 flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-lg font-semibold text-slate-900">
            {isEditing ? "Edit Repair Job" : "New Repair Job"}
          </h2>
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

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Customer & Device Section */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                <Phone className="w-3 h-3" /> Customer & Device
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Customer Name *
                  </label>
                  <input
                    className="input-field"
                    value={form.customer_name}
                    onChange={handleChange("customer_name")}
                    placeholder="e.g. Ramesh Kumar"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Phone *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-3 text-slate-400 text-sm">+91</span>
                    <input
                      className="input-field pl-10"
                      type="tel"
                      maxLength="10"
                      value={form.customer_phone}
                      onChange={handleChange("customer_phone")}
                      placeholder="9876543210"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Brand *
                  </label>
                  <input
                    className="input-field"
                    value={form.device_brand}
                    onChange={handleChange("device_brand")}
                    placeholder="e.g. Apple"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Model *
                  </label>
                  <input
                    className="input-field"
                    value={form.device_model}
                    onChange={handleChange("device_model")}
                    placeholder="e.g. iPhone 13"
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    IMEI / Serial *
                  </label>
                  <input
                    className="input-field"
                    value={form.imei_serial}
                    onChange={handleChange("imei_serial")}
                    placeholder="e.g. 351234567890123"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Lock Code / PIN
                  </label>
                  <div className="relative">
                    <input
                      className="input-field"
                      type={showLock ? "text" : "password"}
                      value={form.lock_code}
                      onChange={handleChange("lock_code")}
                      placeholder="••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLock(!showLock)}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                    >
                      {showLock ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Issue Description *
                  </label>
                  <textarea
                    className="input-field"
                    rows={3}
                    value={form.issue_description}
                    onChange={handleChange("issue_description")}
                    placeholder="Describe the problem…"
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">
                    Device Condition
                  </label>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {CONDITION_OPTIONS.map((cond) => {
                      const selected = form.device_condition.includes(cond);
                      return (
                        <button
                          key={cond}
                          type="button"
                          onClick={() => handleCheckbox(cond)}
                          className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                            selected
                              ? "bg-emerald-100 border-emerald-300 text-emerald-700"
                              : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          {cond}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* Parts Picker Section (only when editing existing job) */}
            {isEditing && job && (
              <div className="space-y-4">
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                  <Wallet className="w-3 h-3" /> Attached Parts
                </h3>
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <input
                      className="input-field flex-1"
                      value={searchQuery}
                      onChange={(e) => {
                        const value = e.target.value;
                        setSearchQuery(value);
                        searchParts(value);
                      }}
                      placeholder="Search parts to attach…"
                    />
                    <button
                      type="button"
                      onClick={() => searchParts(searchQuery)}
                      className="px-3 py-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm"
                      disabled={!searchQuery.trim()}
                      title="Search parts"
                      aria-label="Search parts"
                    >
                      <Search className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setScanOpen(true)}
                      className="px-3 py-2 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-sm font-medium inline-flex items-center gap-1.5"
                      title="Scan a part QR label to attach it"
                    >
                      <QrCode className="w-4 h-4" />
                      Scan
                    </button>
                  </div>
                  {partsSearchResults.length > 0 && (
                    <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg bg-white">
                      {partsSearchResults.map((part) => (
                        <div
                          key={part.id}
                          className="flex items-center justify-between px-3 py-2 border-b border-slate-50/50 last:border-0 cursor-pointer hover:bg-slate-50"
                          onClick={() => addPartToJob(part)}
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {part.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {part.sku} • {part.quality_grade} • {part.bin_location}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="text-xs font-bold text-slate-700">₹{Number(part.sell_price || 0).toFixed(2)}</span>
                            <br />
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded ${
                                part.stock_qty === 0
                                  ? "bg-rose-50 text-rose-600 border border-rose-100"
                                  : part.stock_qty <= part.min_stock
                                    ? "bg-amber-50 text-amber-600 border border-amber-100"
                                    : "bg-emerald-50 text-emerald-600 border border-emerald-100"
                              }`}
                            >
                              {part.stock_qty === 0 ? "Out" : part.stock_qty <= part.min_stock ? "Low" : "OK"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {partsSearchResults.length === 0 && searchQuery.trim() && (
                    <p className="text-xs text-slate-400 italic">No parts found.</p>
                  )}
                </div>
                {jobParts.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {jobParts.map((jp) => (
                      <div
                        key={jp.id}
                        className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                      >
                        <div className="flex-1">
                          <p className="text-sm font-medium text-slate-900">
                            {jp.part_name || "Part"}
                          </p>
                          <p className="text-xs text-slate-500">
                            Qty: {jp.qty} • ₹{Number(jp.unit_sell_price || 0).toFixed(2)} each
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removePartFromJob(jp.id)}
                          className="text-rose-500 hover:text-rose-700"
                          title="Remove part"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Billing Summary Section */}
            <div className="bg-slate-50 rounded-xl p-5 border border-slate-100">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                <Wallet className="w-3 h-3" /> Billing Summary
              </h3>
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Labor Charge (₹)
                    </label>
                    <input
                      className="input-field"
                      type="number"
                      step="0.01"
                      value={form.labor_charge}
                      onChange={handleNumberChange("labor_charge")}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Advance Paid (₹)
                    </label>
                    <input
                      className="input-field"
                      type="number"
                      step="0.01"
                      value={form.advance_paid}
                      onChange={handleNumberChange("advance_paid")}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Payment Mode
                    </label>
                    <select
                      className="select-field"
                      value={form.payment_mode}
                      onChange={handleChange("payment_mode")}
                    >
                      {PAYMENT_MODES.map((mode) => (
                        <option key={mode} value={mode}>
                          {mode}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Assigned Tech ID
                    </label>
                    <input
                      className="input-field"
                      type="number"
                      value={form.assigned_tech_id}
                      onChange={handleChange("assigned_tech_id")}
                      placeholder="e.g. 2"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">
                      Leave blank for unassigned
                    </p>
                  </div>
                </div>
                <div className="border-t border-slate-200 pt-4">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Parts Total:</span>
                    <span className="font-medium text-slate-900">₹{computePartsTotal().toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Labor Charge:</span>
                    <span className="font-medium text-slate-900">₹{(parseFloat(form.labor_charge) || 0).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold mt-2">
                    <span className="text-slate-800">Total Bill:</span>
                    <span className="text-emerald-600">₹{computeTotalBill().toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold">
                    <span className="text-slate-800">Balance Due:</span>
                    <span className={`${
                      computeBalanceDue() > 0 ? "text-rose-600" : "text-emerald-600"
                    }`}>
                      ₹{computeBalanceDue().toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Stock Deduction Status (editing only) */}
            {isEditing && job && (
              <div className="p-4 rounded-lg border flex items-center gap-3">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    job.stock_deducted
                      ? "bg-emerald-100 text-emerald-600"
                      : "bg-amber-100 text-amber-600"
                  }`}
                >
                  {job.stock_deducted ? (
                    <CheckCircle className="w-4 h-4" />
                  ) : (
                    <Clock className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {job.stock_deducted ? "Stock Deducted" : "Pending Deduction"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {job.stock_deducted
                      ? "Parts stock was deducted when moved to Ready/Delivered."
                      : "Stock will be deducted when status moves to Ready or Delivered."}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-8 flex gap-3">
              {isEditing && job && (
                <>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await openPrintable(`/jobs/${job.id}/receipt`, { width: 58 });
                      } catch (err) {
                        setError(err.response?.data?.detail || err.message || "Failed to open receipt.");
                      }
                    }}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium text-sm border border-slate-200"
                    title="Print 58mm receipt"
                  >
                    <Printer className="w-4 h-4" />
                    58mm
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await openPrintable(`/jobs/${job.id}/receipt`, { width: 80 });
                      } catch (err) {
                        setError(err.response?.data?.detail || err.message || "Failed to open receipt.");
                      }
                    }}
                    className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 font-medium text-sm border border-slate-200"
                    title="Print 80mm receipt"
                  >
                    <Printer className="w-4 h-4" />
                    80mm
                  </button>
                </>
              )}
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
                    {isEditing ? "Update Job" : "Create Job"}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      {scanOpen && (
        <QRScannerModal
          open={scanOpen}
          onClose={() => setScanOpen(false)}
          onPartFound={attachScannedPart}
        />
      )}
    </div>
  );
}
