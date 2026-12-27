import { useState, useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import {
  Plus,
  Truck,
  AlertCircle,
  RefreshCw,
  Trash2,
  Save,
  X,
  Send,
  PackageCheck,
  RotateCcw,
} from "lucide-react";

const TABS = [
  { key: "purchases", label: "Purchase Entries (Stock-In)", icon: Truck },
  { key: "rma", label: "Defective / RMA Tracker", icon: AlertCircle },
];

const RMA_STATUS_STYLES = {
  pending: "text-amber-700 bg-amber-50 border-amber-200",
  sent: "text-blue-700 bg-blue-50 border-blue-200",
  replaced: "text-emerald-700 bg-emerald-50 border-emerald-200",
  refunded: "text-violet-700 bg-violet-50 border-violet-200",
};

// Forward-only workflow: pending -> sent -> replaced OR refunded.
const RMA_NEXT_STEPS = {
  pending: [{ status: "sent", label: "Mark Sent" }],
  sent: [
    { status: "replaced", label: "Mark Replaced" },
    { status: "refunded", label: "Mark Refunded" },
  ],
  replaced: [],
  refunded: [],
};

export default function Purchases() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState("purchases");
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [rmas, setRmas] = useState([]);
  const [parts, setParts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingRmaId, setUpdatingRmaId] = useState(null);

  const [openNewPurchase, setOpenNewPurchase] = useState(false);
  const [openAddSupplier, setOpenAddSupplier] = useState(false);
  const [openNewRMA, setOpenNewRMA] = useState(false);

  const [newPurchase, setNewPurchase] = useState({
    supplier_id: "",
    invoice_no: "",
    warranty_days: "30",
  });
  const [purchaseParts, setPurchaseParts] = useState([]);
  const [purchaseSearch, setPurchaseSearch] = useState("");
  const [purchasePartsSearchResults, setPurchasePartsSearchResults] = useState([]);

  const [newSupplier, setNewSupplier] = useState({
    name: "",
    phone: "",
    warranty_policy: "",
  });

  const [newRMA, setNewRMA] = useState({
    part_id: "",
    supplier_id: "",
    qty: "1",
    reason: "",
    deduct_from_stock: false,
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const [supRes, purRes, rmaRes, partsRes] = await Promise.all([
        client.get("/purchases/suppliers"),
        client.get("/purchases"),
        client.get("/rma"),
        client.get("/parts"),
      ]);
      setSuppliers(supRes.data);
      setPurchases(purRes.data);
      setRmas(rmaRes.data);
      setParts(partsRes.data);
    } catch {
      setError("Failed to load data.");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val) => (Number(val) || 0).toFixed(2);

  const handleSearchParts = async (query) => {
    if (!query.trim()) {
      setPurchasePartsSearchResults([]);
      return;
    }
    try {
      const res = await client.get(`/parts?q=${encodeURIComponent(query.trim())}`);
      setPurchasePartsSearchResults(res.data);
    } catch {
      setPurchasePartsSearchResults([]);
    }
  };

  const addPurchasePart = (part) => {
    const exists = purchaseParts.find((p) => p.part_id === part.id);
    if (exists) return;
    setPurchaseParts([
      ...purchaseParts,
      {
        part_id: part.id,
        name: part.name,
        sku: part.sku,
        qty: 1,
        unit_cost_price: String(part.cost_price),
      },
    ]);
    setPurchaseSearch("");
    setPurchasePartsSearchResults([]);
  };

  const removePurchasePart = (index) => {
    setPurchaseParts(purchaseParts.filter((_, i) => i !== index));
  };

  const updatePurchasePart = (index, field, value) => {
    const newParts = [...purchaseParts];
    newParts[index][field] = value;
    setPurchaseParts(newParts);
  };

  const savePurchase = async () => {
    setError("");
    if (!newPurchase.supplier_id || purchaseParts.length === 0) {
      setError("Select a supplier and add at least one part.");
      return;
    }
    if (purchaseParts.some((p) => !(parseInt(p.qty, 10) >= 1) || !(parseFloat(p.unit_cost_price) >= 0))) {
      setError("Each item needs a quantity of at least 1 and a valid unit cost.");
      return;
    }
    try {
      await client.post("/purchases", {
        supplier_id: parseInt(newPurchase.supplier_id, 10),
        invoice_no: newPurchase.invoice_no,
        warranty_days: parseInt(newPurchase.warranty_days, 10),
        items: purchaseParts.map((p) => ({
          part_id: p.part_id,
          qty: parseInt(p.qty, 10),
          unit_cost_price: parseFloat(p.unit_cost_price),
        })),
      });
      setOpenNewPurchase(false);
      setNewPurchase({ supplier_id: "", invoice_no: "", warranty_days: "30" });
      setPurchaseParts([]);
      loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to create purchase");
    }
  };

  const saveSupplier = async () => {
    setError("");
    try {
      await client.post("/purchases/suppliers", newSupplier);
      setOpenAddSupplier(false);
      setNewSupplier({ name: "", phone: "", warranty_policy: "" });
      loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to add supplier");
    }
  };

  const saveRMA = async () => {
    setError("");
    const partId = parseInt(newRMA.part_id, 10);
    const supplierId = parseInt(newRMA.supplier_id, 10);
    const qty = parseInt(newRMA.qty, 10);
    if (
      Number.isNaN(partId) ||
      Number.isNaN(supplierId) ||
      Number.isNaN(qty) ||
      qty < 1 ||
      !newRMA.reason.trim()
    ) {
      setError("Select a part and supplier, enter a quantity of at least 1, and give a reason.");
      return;
    }
    try {
      await client.post("/rma", {
        part_id: partId,
        supplier_id: supplierId,
        qty,
        reason: newRMA.reason.trim(),
        deduct_from_stock: newRMA.deduct_from_stock,
      });
      setOpenNewRMA(false);
      setNewRMA({ part_id: "", supplier_id: "", qty: "1", reason: "", deduct_from_stock: false });
      loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to log RMA");
    }
  };

  const updateRmaStatus = async (rma, newStatus) => {
    if (updatingRmaId !== null) return;
    setError("");
    setUpdatingRmaId(rma.id);
    try {
      await client.patch(`/rma/${rma.id}/status`, { status: newStatus });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to update RMA status.");
    } finally {
      setUpdatingRmaId(null);
    }
  };

  const partsTotal = purchaseParts.reduce(
    (sum, p) => sum + (parseFloat(p.unit_cost_price) || 0) * parseInt(p.qty, 10),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Stock-In & RMA</h1>
          <p className="text-sm text-slate-500">
            Manage supplier purchases and defective part returns.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {user.role === "admin" && (
            <button
              onClick={() => {
                setError("");
                setOpenAddSupplier(true);
              }}
              className="btn-secondary flex items-center gap-2"
            >
              <Plus className="w-3 h-3" /> Add Supplier
            </button>
          )}
          {activeTab === "purchases" && user.role === "admin" && (
            <button
              onClick={() => {
                setError("");
                setOpenNewPurchase(true);
              }}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> New Purchase
            </button>
          )}
          {activeTab === "rma" && user.role === "admin" && (
            <button
              onClick={() => {
                setError("");
                setOpenNewRMA(true);
              }}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Log Defective Part
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      <div className="flex gap-1 border-b border-slate-200">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`px-6 py-3 text-sm font-medium border-b-2 transition-all ${
              activeTab === tab.key
                ? "border-emerald-600 text-emerald-600 bg-emerald-50"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50"
            }`}
          >
            <tab.icon className="w-4 h-4 mr-2" />
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "purchases" && (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Invoice</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Supplier</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Date</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Total (₹)</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Warranty</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Items</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      <RefreshCw className="w-5 h-5 animate-spin mb-2" />
                      <p>Loading purchases…</p>
                    </td>
                  </tr>
                ) : purchases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500">
                      <Truck className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p>No purchase invoices yet.</p>
                    </td>
                  </tr>
                ) : (
                  purchases.map((pur) => (
                    <tr
                      key={pur.id}
                      className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 py-4">
                        <p className="text-sm font-medium text-slate-900">{pur.invoice_no}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm text-slate-900">{pur.supplier_name}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm text-slate-500">{new Date(pur.created_at).toLocaleDateString()}</p>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className="text-sm font-medium text-slate-900">₹{formatCurrency(pur.total_amount)}</span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className="text-sm text-slate-500">{pur.warranty_days} days</span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className="text-sm text-slate-500">{pur.items.length}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === "rma" && (
        <div className="card-panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Part</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Supplier</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Qty</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Reason</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase">Status</th>
                  <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Date</th>
                  {user.role === "admin" && (
                    <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={user.role === "admin" ? 7 : 6} className="py-10 text-center text-slate-500">
                      <RefreshCw className="w-5 h-5 animate-spin mb-2" />
                      <p>Loading RMA records…</p>
                    </td>
                  </tr>
                ) : rmas.length === 0 ? (
                  <tr>
                    <td colSpan={user.role === "admin" ? 7 : 6} className="py-10 text-center text-slate-500">
                      <AlertCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                      <p>No RMA records yet.</p>
                    </td>
                  </tr>
                ) : (
                  rmas.map((rma) => (
                    <tr
                      key={rma.id}
                      className="border-b border-slate-100 hover:bg-slate-50 transition-colors"
                    >
                      <td className="px-4 py-4">
                        <p className="text-sm font-medium text-slate-900">{rma.part_name}</p>
                        <p className="text-xs text-slate-500">{rma.part_sku}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm text-slate-700">{rma.supplier_name}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-sm text-slate-900">{rma.qty}</span>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-sm text-slate-600 truncate max-w-[150px]">{rma.reason}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-semibold border ${
                            RMA_STATUS_STYLES[rma.status] ||
                            "text-slate-600 bg-slate-50 border-slate-200"
                          }`}
                        >
                          {rma.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right">
                        <span className="text-sm text-slate-500">{new Date(rma.created_at).toLocaleDateString()}</span>
                      </td>
                      {user.role === "admin" && (
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {(RMA_NEXT_STEPS[rma.status] || []).length === 0 ? (
                              <span className="text-xs text-slate-400 italic">Completed</span>
                            ) : (
                              RMA_NEXT_STEPS[rma.status].map((step) => {
                                const StepIcon =
                                  step.status === "sent"
                                    ? Send
                                    : step.status === "replaced"
                                      ? PackageCheck
                                      : RotateCcw;
                                const stepStyles =
                                  step.status === "sent"
                                    ? "bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200"
                                    : step.status === "replaced"
                                      ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200"
                                      : "bg-violet-50 hover:bg-violet-100 text-violet-700 border-violet-200";
                                const isRowBusy = updatingRmaId === rma.id;
                                return (
                                  <button
                                    key={step.status}
                                    type="button"
                                    disabled={updatingRmaId !== null}
                                    onClick={() => updateRmaStatus(rma, step.status)}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${stepStyles}`}
                                    title={
                                      step.status === "replaced"
                                        ? "Adds the returned quantity back to part stock"
                                        : step.status === "refunded"
                                          ? "Marks the RMA as refunded (no stock added)"
                                          : "Marks the RMA as sent to the supplier"
                                    }
                                  >
                                    {isRowBusy ? (
                                      <RefreshCw className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <StepIcon className="w-3 h-3" />
                                    )}
                                    {step.label}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {openNewPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setOpenNewPurchase(false)}>
          <div className="bg-white rounded-xl shadow-panel-hover w-full max-w-lg mx-4 flex flex-col max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">New Purchase Invoice</h2>
              <button onClick={() => setOpenNewPurchase(false)} className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">
              <form onSubmit={(e) => { e.preventDefault(); savePurchase(); }} className="space-y-5">
                {error && (
                  <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Supplier *</label>
                  <select className="select-field" value={newPurchase.supplier_id} onChange={(e) => setNewPurchase({ ...newPurchase, supplier_id: e.target.value })}>
                    <option value="">Select supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Invoice No.</label>
                    <input className="input-field" value={newPurchase.invoice_no} onChange={(e) => setNewPurchase({ ...newPurchase, invoice_no: e.target.value })} placeholder="INV-2026-001" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Warranty Days</label>
                    <input className="input-field" type="number" value={newPurchase.warranty_days} onChange={(e) => setNewPurchase({ ...newPurchase, warranty_days: e.target.value })} />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2 flex items-center justify-between">
                    Parts
                    <button type="button" onClick={() => { setPurchaseSearch(""); setPurchasePartsSearchResults([]); }} className="text-xs text-emerald-600 hover:text-emerald-700">
                      <Plus className="w-3 h-3 mr-1" /> Add Item
                    </button>
                  </label>
                </div>
                <div className="relative">
                  <input className="input-field" value={purchaseSearch} onChange={(e) => { setPurchaseSearch(e.target.value); handleSearchParts(e.target.value); }} placeholder="Search part SKU or name…" />
                  {purchasePartsSearchResults.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full max-h-52 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-panel-hover">
                      {purchasePartsSearchResults.map((part) => (
                        <div key={part.id} className="flex items-center justify-between px-3 py-2 border-b border-slate-50/50 last:border-0 cursor-pointer hover:bg-slate-50" onClick={() => addPurchasePart(part)}>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">{part.name}</p>
                            <p className="text-xs text-slate-500 truncate">{part.sku} • {part.quality_grade} • {part.bin_location}</p>
                          </div>
                          <div className="text-right pl-2">
                            <span className="text-xs font-bold text-slate-700">₹{formatCurrency(part.cost_price)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg p-3 bg-slate-50">
                  {purchaseParts.length === 0 && (
                    <p className="text-xs text-slate-400 text-center py-3">No items added yet — search above and click a part to add it.</p>
                  )}
                  {purchaseParts.map((item, idx) => (
                    <div key={item.part_id} className="flex gap-3 mb-3 last:mb-0 items-end">
                      <div className="flex-1 min-w-0">
                        <label className="text-xs font-medium text-slate-500 block mb-1">Part</label>
                        <input className="input-field" value={`${item.name} (${item.sku})`} readOnly title={`${item.name} (${item.sku})`} />
                      </div>
                      <div className="w-20">
                        <label className="text-xs font-medium text-slate-500 block mb-1">Qty</label>
                        <input className="input-field" type="number" min="1" value={item.qty} onChange={(e) => updatePurchasePart(idx, "qty", e.target.value)} />
                      </div>
                      <div className="w-28">
                        <label className="text-xs font-medium text-slate-500 block mb-1">Unit Cost (₹)</label>
                        <input className="input-field" type="number" step="0.01" value={item.unit_cost_price} onChange={(e) => updatePurchasePart(idx, "unit_cost_price", e.target.value)} />
                      </div>
                      <button type="button" onClick={() => removePurchasePart(idx)} className="w-9 h-9 shrink-0 rounded-lg bg-rose-50 hover:bg-rose-100 flex items-center justify-center text-rose-600" title="Remove item" aria-label="Remove item">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="border-t border-slate-200 pt-4">
                  <div className="flex justify-between text-sm font-bold">
                    <span>Estimated Total:</span>
                    <span>₹{partsTotal.toFixed(2)}</span>
                  </div>
                </div>
                <div className="mt-6 flex gap-3">
                  <button type="button" onClick={() => setOpenNewPurchase(false)} className="btn-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary flex-1" disabled={!newPurchase.supplier_id || purchaseParts.length === 0}>
                    <Save className="w-4 h-4 mr-2" />
                    Create Purchase
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {openAddSupplier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setOpenAddSupplier(false)}>
          <div className="bg-white rounded-xl shadow-panel-hover w-full max-w-md mx-4 flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Add Supplier</h2>
              <button onClick={() => setOpenAddSupplier(false)} className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <form onSubmit={(e) => { e.preventDefault(); saveSupplier(); }} className="space-y-4">
                {error && (
                  <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Supplier Name *</label>
                  <input className="input-field" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Phone *</label>
                  <input className="input-field" value={newSupplier.phone} onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })} required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Warranty Policy *</label>
                  <input className="input-field" value={newSupplier.warranty_policy} onChange={(e) => setNewSupplier({ ...newSupplier, warranty_policy: e.target.value })} placeholder="e.g. 30 days testing warranty" required />
                </div>
                <div className="mt-6 flex gap-3">
                  <button type="button" onClick={() => setOpenAddSupplier(false)} className="btn-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary flex-1">
                    <Save className="w-4 h-4 mr-2" />
                    Add Supplier
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {openNewRMA && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setOpenNewRMA(false)}>
          <div className="bg-white rounded-xl shadow-panel-hover w-full max-w-md mx-4 flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">Log Defective Part</h2>
              <button onClick={() => setOpenNewRMA(false)} className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
              <form onSubmit={(e) => { e.preventDefault(); saveRMA(); }} className="space-y-4">
                {error && (
                  <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Part *</label>
                  <select className="select-field" value={newRMA.part_id} onChange={(e) => setNewRMA({ ...newRMA, part_id: e.target.value })} required>
                    <option value="">Select part</option>
                    {parts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku}) · stock {p.stock_qty}
                      </option>
                    ))}
                  </select>
                  {parts.length === 0 && (
                    <p className="text-xs text-amber-600 mt-1">No parts in inventory yet. Add a part first.</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Supplier *</label>
                  <select className="select-field" value={newRMA.supplier_id} onChange={(e) => setNewRMA({ ...newRMA, supplier_id: e.target.value })} required>
                    <option value="">Select supplier</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Qty *</label>
                  <input className="input-field" type="number" value={newRMA.qty} onChange={(e) => setNewRMA({ ...newRMA, qty: e.target.value })} required />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Reason *</label>
                  <input className="input-field" value={newRMA.reason} onChange={(e) => setNewRMA({ ...newRMA, reason: e.target.value })} placeholder="e.g. Dead on arrival" required />
                </div>
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={newRMA.deduct_from_stock} onChange={(e) => setNewRMA({ ...newRMA, deduct_from_stock: e.target.checked })} className="w-4 h-4 text-emerald-600 rounded border-slate-300" />
                  <label className="text-sm text-slate-700">Deduct from stock (RMA_OUT)</label>
                </div>
                <div className="mt-6 flex gap-3">
                  <button type="button" onClick={() => setOpenNewRMA(false)} className="btn-secondary flex-1">
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary flex-1">
                    <Save className="w-4 h-4 mr-2" />
                    Log RMA
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
