import { useState, useEffect, useRef, useCallback } from "react";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import {
  Search,
  Plus,
  Minus,
  Edit,
  X,
  RefreshCw,
  AlertCircle,
  Package,
  Trash2,
  Save,
  Layers,
} from "lucide-react";

// Each model in compatible_models is stored with its full brand name
// (e.g. "Redmi 12 5G"). The backend returns `matched_models` with the exact
// model strings that matched every search token, so the UI highlights only
// those true matches and never guesses with brand aliases.

const parseModels = (raw) =>
  String(raw || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

const matchedModelSet = (box) =>
  new Set(
    (Array.isArray(box?.matched_models) ? box.matched_models : []).map((m) =>
      String(m).toLowerCase()
    )
  );

const getStatus = (box) => {
  if (box.stock_qty <= 0) {
    return {
      label: "OUT OF STOCK",
      badge: "bg-rose-50 text-rose-700 border-rose-200",
      dot: "bg-rose-500",
      border: "border-l-rose-500",
      stockText: "text-rose-600",
    };
  }
  if (box.stock_qty <= box.min_stock) {
    return {
      label: "LOW STOCK",
      badge: "bg-amber-50 text-amber-700 border-amber-200",
      dot: "bg-amber-500",
      border: "border-l-amber-500",
      stockText: "text-amber-600",
    };
  }
  return {
    label: "AVAILABLE",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
    border: "border-l-emerald-500",
    stockText: "text-emerald-600",
  };
};

const formatPrice = (value) => {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? n.toString() : n.toFixed(2);
};

export default function TemperedGlassFinder() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [query, setQuery] = useState("");
  const [boxes, setBoxes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBox, setEditingBox] = useState(null);

  const inputRef = useRef(null);
  const requestSeq = useRef(0);
  const hasLoadedRef = useRef(false);

  const loadBoxes = useCallback(async (searchTerm) => {
    const seq = ++requestSeq.current;
    const silent = hasLoadedRef.current;
    if (silent) {
      setSearching(true);
    } else {
      setLoading(true);
    }
    setError("");
    try {
      const params = {};
      const term = String(searchTerm || "").trim();
      if (term) params.q = term;
      const res = await client.get("/tempered-glass", { params });
      if (seq !== requestSeq.current) return;
      setBoxes(res.data);
      hasLoadedRef.current = true;
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setBoxes([]);
      setError(
        err.response?.data?.detail || "Failed to load tempered glass boxes."
      );
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadBoxes(query);
    }, 150);
    return () => clearTimeout(timer);
  }, [query, loadBoxes]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const adjustStock = async (box, delta) => {
    if (updatingId !== null) return;
    setUpdatingId(box.id);
    setError("");
    try {
      const res = await client.patch(`/tempered-glass/${box.id}/stock`, {
        delta,
      });
      setBoxes((prev) =>
        prev.map((item) =>
          item.id === box.id
            ? { ...res.data, matched_models: item.matched_models || [] }
            : item
        )
      );
    } catch (err) {
      setError(err.response?.data?.detail || "Stock update failed.");
    } finally {
      setUpdatingId(null);
    }
  };

  const openAddModal = () => {
    setEditingBox(null);
    setModalOpen(true);
  };

  const openEditModal = (box) => {
    setEditingBox(box);
    setModalOpen(true);
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingBox(null);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleModalSaved = (savedBox, wasEdit, wasDeleted) => {
    setModalOpen(false);
    setEditingBox(null);
    if (!wasEdit && !wasDeleted) {
      // Newly added box: clear any filter so the user can see it appear.
      if (query) {
        setQuery("");
      } else {
        loadBoxes("");
      }
    } else {
      loadBoxes(query);
    }
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const clearSearch = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  const trimmedQuery = query.trim();
  const availableCount = boxes.filter((b) => b.stock_qty > b.min_stock).length;
  const lowCount = boxes.filter(
    (b) => b.stock_qty > 0 && b.stock_qty <= b.min_stock
  ).length;
  const outCount = boxes.filter((b) => b.stock_qty <= 0).length;

  return (
    <div className="space-y-5">
      {/* Search hero */}
      <div className="card-panel p-5 md:p-6 bg-gradient-to-br from-emerald-50 via-white to-white border-emerald-100">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Tempered Glass Box Finder
            </h2>
            <p className="text-sm text-slate-500">
              Type any phone model — the matching physical box number appears
              instantly.
            </p>
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 pointer-events-none" />
          <input
            ref={inputRef}
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type phone model (e.g. A14, Y21, Redmi 13C, Nothing 3a)..."
            aria-label="Search tempered glass by phone model"
            className="w-full pl-12 pr-24 py-4 text-lg md:text-xl font-medium rounded-xl border-2 border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100 outline-none transition-colors"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {searching && (
              <RefreshCw className="w-5 h-5 text-emerald-600 animate-spin" />
            )}
            {query && (
              <button
                type="button"
                onClick={clearSearch}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500"
                aria-label="Clear search"
                title="Clear search"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {trimmedQuery ? (
              <>
                <span className="font-semibold text-slate-700">
                  {boxes.length}
                </span>{" "}
                matching box{boxes.length === 1 ? "" : "es"} for{" "}
                <span className="font-semibold text-slate-700">
                  “{trimmedQuery}”
                </span>
                {!loading && (
                  <>
                    {" "}
                    · <span className="text-emerald-600 font-semibold">{availableCount} available</span> ·{" "}
                    <span className="text-amber-600 font-semibold">{lowCount} low</span> ·{" "}
                    <span className="text-rose-600 font-semibold">{outCount} out</span>
                  </>
                )}
              </>
            ) : (
              <>
                <span className="font-semibold text-slate-700">
                  {boxes.length}
                </span>{" "}
                boxes in the register
                {!loading && (
                  <>
                    {" "}
                    · <span className="text-emerald-600 font-semibold">{availableCount} available</span> ·{" "}
                    <span className="text-amber-600 font-semibold">{lowCount} low</span> ·{" "}
                    <span className="text-rose-600 font-semibold">{outCount} out</span>
                  </>
                )}
              </>
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadBoxes(query)}
              className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
              title="Refresh"
              aria-label="Refresh boxes"
            >
              <RefreshCw
                className={`w-4 h-4 ${searching ? "animate-spin" : ""}`}
              />
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="btn-primary flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> Add / Edit Box
            </button>
          </div>
        </div>
      </div>

      {/* Global error */}
      {error && (
        <div className="p-4 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="text-rose-500 hover:text-rose-700"
            aria-label="Dismiss error"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Results */}
      {loading ? (
        <div className="card-panel p-10 text-center text-slate-500 flex flex-col items-center gap-2">
          <RefreshCw className="w-6 h-6 animate-spin text-emerald-600" />
          <p className="text-sm">Loading tempered glass boxes…</p>
        </div>
      ) : boxes.length === 0 ? (
        trimmedQuery ? (
          <div className="rounded-xl border-2 border-rose-200 bg-rose-50 p-6 flex items-start gap-3">
            <AlertCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-base font-semibold text-rose-800">
                {`No tempered glass found for '${trimmedQuery}' — check out of stock or add a new box.`}
              </p>
              <p className="text-sm text-rose-600 mt-1">
                Tip: try just the model number (for example “A14” or “Y21”),
                or add this glass as a new box.
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="mt-3 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium"
              >
                <Plus className="w-4 h-4" /> Add / Edit Box
              </button>
            </div>
          </div>
        ) : (
          <div className="card-panel p-10 text-center text-slate-500">
            <Package className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium text-slate-700">
              No tempered glass boxes yet.
            </p>
            <p className="text-sm mt-1">
              Add your first box, or run{" "}
              <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">
                python app/seed_tempered_glass.py
              </span>{" "}
              to load the 21 boxes.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="btn-primary inline-flex items-center gap-2 mt-4"
            >
              <Plus className="w-4 h-4" /> Add / Edit Box
            </button>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {boxes.map((box) => (
            <TemperedGlassCard
              key={box.id}
              box={box}
              updating={updatingId === box.id}
              anyUpdating={updatingId !== null}
              onAdjust={adjustStock}
              onEdit={openEditModal}
            />
          ))}
        </div>
      )}

      {/* Add / Edit modal */}
      {modalOpen && (
        <TemperedGlassModal
          box={editingBox}
          isAdmin={isAdmin}
          onClose={handleModalClose}
          onSaved={handleModalSaved}
        />
      )}
    </div>
  );
}

function TemperedGlassCard({
  box,
  updating,
  anyUpdating,
  onAdjust,
  onEdit,
}) {
  const status = getStatus(box);
  const tags = parseModels(box.compatible_models);
  const matchedKeys = matchedModelSet(box);
  const matched = [];
  const others = [];
  tags.forEach((tag) => {
    if (matchedKeys.has(tag.toLowerCase())) {
      matched.push(tag);
    } else {
      others.push(tag);
    }
  });
  const orderedTags = [...matched, ...others];

  return (
    <div
      className={`card-panel overflow-hidden border-l-4 ${status.border}`}
      data-box-no={box.box_no}
    >
      <div className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="inline-flex items-center rounded-xl bg-slate-900 text-white font-mono font-extrabold tracking-wider text-2xl md:text-3xl leading-none px-4 py-3 shadow-sm"
              title={`Pick physical box ${box.box_no}`}
            >
              BOX {box.box_no}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${status.badge}`}
            >
              <span className={`w-2 h-2 rounded-full ${status.dot}`} />
              {status.label}
            </span>
          </div>
          <div className="text-right">
            <p className="text-2xl font-extrabold text-slate-900">
              ₹{formatPrice(box.sell_price)}
            </p>
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
              Sell Price
            </p>
          </div>
        </div>

        <div className="mt-4">
          <p className="text-base font-bold text-slate-900">{box.brand}</p>
          <p className="text-sm text-slate-600">{box.glass_type}</p>
        </div>

        {/* One-tap stock controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Stock
            </span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => onAdjust(box, -1)}
                disabled={anyUpdating || box.stock_qty <= 0}
                aria-label={`Remove one from box ${box.box_no}`}
                title="Sell / remove 1"
                className="w-10 h-10 rounded-lg bg-white border border-slate-300 hover:border-rose-400 hover:text-rose-600 text-slate-700 flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Minus className="w-5 h-5" />
              </button>
              <span className="min-w-[4.75rem] text-center px-1">
                <span
                  className={`block text-2xl font-extrabold leading-tight ${status.stockText}`}
                >
                  {updating ? "…" : box.stock_qty}
                </span>
                <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  in stock
                </span>
              </span>
              <button
                type="button"
                onClick={() => onAdjust(box, 1)}
                disabled={anyUpdating}
                aria-label={`Add one to box ${box.box_no}`}
                title="Add 1 to stock"
                className="w-10 h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
            <span className="text-xs text-slate-500">
              min {box.min_stock}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onEdit(box)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-sm font-medium transition-colors"
          >
            <Edit className="w-4 h-4" /> Edit Box
          </button>
        </div>

        {/* Compatible models */}
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-1 mb-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Fits {tags.length} phone model{tags.length === 1 ? "" : "s"}
            </p>
            {matched.length > 0 && (
              <p className="text-xs font-semibold text-amber-700">
                {matched.length} match{matched.length === 1 ? "" : "es"} your
                search — highlighted below
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
            {orderedTags.map((tag, index) => {
              const isMatch = matchedKeys.has(tag.toLowerCase());
              return (
                <span
                  key={`${tag}-${index}`}
                  className={`px-2 py-1 rounded-md text-xs border ${
                    isMatch
                      ? "bg-amber-200 border-amber-400 text-amber-950 font-bold ring-2 ring-amber-300 shadow-sm"
                      : "bg-slate-100 border-slate-200 text-slate-600 font-medium"
                  }`}
                >
                  {tag}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function TemperedGlassModal({ box, isAdmin, onClose, onSaved }) {
  const isEdit = !!box;
  const [form, setForm] = useState({
    box_no: box?.box_no || "",
    brand: box?.brand || "",
    glass_type: box?.glass_type || "",
    compatible_models: box?.compatible_models || "",
    stock_qty: box ? String(box.stock_qty) : "0",
    min_stock: box ? String(box.min_stock) : "2",
    sell_price: box ? String(box.sell_price) : "100",
  });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const setField = (field) => (e) => {
    setError("");
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (
      !form.box_no.trim() ||
      !form.brand.trim() ||
      !form.glass_type.trim() ||
      !form.compatible_models.trim()
    ) {
      setError(
        "Box number, brand, glass type and compatible models are required."
      );
      return;
    }

    const stockQty = parseInt(form.stock_qty, 10);
    const minStock = parseInt(form.min_stock, 10);
    const sellPrice = parseFloat(form.sell_price);

    if (
      Number.isNaN(stockQty) ||
      Number.isNaN(minStock) ||
      Number.isNaN(sellPrice) ||
      stockQty < 0 ||
      minStock < 0 ||
      sellPrice < 0
    ) {
      setError(
        "Stock quantity, minimum stock and sell price must be valid non-negative numbers."
      );
      return;
    }

    const payload = {
      box_no: form.box_no.trim(),
      brand: form.brand.trim(),
      glass_type: form.glass_type.trim(),
      compatible_models: form.compatible_models.trim(),
      stock_qty: stockQty,
      min_stock: minStock,
      sell_price: sellPrice,
    };

    setSaving(true);
    try {
      const res = isEdit
        ? await client.put(`/tempered-glass/${box.id}`, payload)
        : await client.post("/tempered-glass", payload);
      onSaved(res.data, isEdit, false);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to save box.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!isEdit) return;
    if (
      !window.confirm(
        `Delete box ${box.box_no}? This cannot be undone.`
      )
    ) {
      return;
    }
    setDeleting(true);
    setError("");
    try {
      await client.delete(`/tempered-glass/${box.id}`);
      onSaved(null, true, true);
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to delete box.");
      setDeleting(false);
    }
  };

  const busy = saving || deleting;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl shadow-panel-hover w-full max-w-2xl max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-lg font-semibold text-slate-900">
            {isEdit ? `Edit Box ${box.box_no}` : "Add / Edit Box"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Box No *
                </label>
                <input
                  autoFocus={!isEdit}
                  className="input-field font-mono font-bold uppercase"
                  value={form.box_no}
                  onChange={setField("box_no")}
                  placeholder="TG-22"
                  maxLength={20}
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Brand *
                </label>
                <input
                  className="input-field"
                  value={form.brand}
                  onChange={setField("brand")}
                  placeholder="e.g. Bali Y+ Pro"
                  maxLength={100}
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Glass Type *
              </label>
              <input
                className="input-field"
                value={form.glass_type}
                onChange={setField("glass_type")}
                placeholder="e.g. OG ESD Anti-Static (Notch)"
                maxLength={150}
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Sell Price (₹) *
                </label>
                <input
                  className="input-field"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.sell_price}
                  onChange={setField("sell_price")}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Stock Qty
                </label>
                <input
                  className="input-field"
                  type="number"
                  min="0"
                  step="1"
                  value={form.stock_qty}
                  onChange={setField("stock_qty")}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Min Stock Alert
                </label>
                <input
                  className="input-field"
                  type="number"
                  min="0"
                  step="1"
                  value={form.min_stock}
                  onChange={setField("min_stock")}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Compatible Phone Models *
              </label>
              <textarea
                className="input-field font-mono text-sm"
                rows={6}
                value={form.compatible_models}
                onChange={setField("compatible_models")}
                placeholder="e.g. Redmi 12 5G, Redmi 13C 4G, Poco M6 Pro 5G"
                required
              />
              <p className="text-xs text-slate-400 mt-1">
                Separate each phone model with a comma and include the brand on
                every model (e.g. “Redmi 12 5G, Redmi Note 12R”). The finder
                highlights the exact model that matched your search.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center gap-3 pt-2">
              {isEdit && isAdmin && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-medium text-sm disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  {deleting ? "Deleting…" : "Delete Box"}
                </button>
              )}
              <div className="flex items-center gap-3 sm:ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-primary flex items-center gap-2"
                >
                  {saving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Saving…
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      {isEdit ? "Save Changes" : "Add Box"}
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
