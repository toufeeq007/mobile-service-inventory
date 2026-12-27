import { useState, useEffect, useCallback } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import client from "../api/client";
import useBarcodeScanner from "../hooks/useBarcodeScanner";
import {
  Plus,
  Package,
  Search,
  Filter,
  Edit,
  History,
  Eye,
  Trash2,
  AlertCircle,
  CheckCircle,
  ChevronRight,
  RefreshCw,
  LayoutList,
  Layers,
  QrCode,
} from "lucide-react";
import StockAdjustModal from "../components/StockAdjustModal";
import AddEditPartModal from "../components/AddEditPartModal";
import StockHistoryDrawer from "../components/StockHistoryDrawer";
import TemperedGlassFinder from "../components/TemperedGlassFinder";
import QRScannerModal from "../components/QRScannerModal";

export default function Inventory() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [parts, setParts] = useState([]);
  const [meta, setMeta] = useState({
    total: 0,
    low_stock_count: 0,
    out_of_stock_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openAdjust, setOpenAdjust] = useState(null);
  const [openHistory, setOpenHistory] = useState(null);
  const [openModal, setOpenModal] = useState(false);
  const [editingPart, setEditingPart] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [refreshKey, setRefreshKey] = useState(0);
  const [activeTab, setActiveTab] = useState("parts");
  const [scanOpen, setScanOpen] = useState(false);

  const handleScanFound = useCallback((part) => {
    setActiveTab("parts");
    setOpenAdjust(part);
  }, []);

  const handleWedgeScan = useCallback(async (code) => {
    try {
      const res = await client.get(`/parts/sku/${encodeURIComponent(code)}`);
      setActiveTab("parts");
      setError("");
      setOpenAdjust(res.data);
    } catch (err) {
      setActiveTab("parts");
      setError(
        err.response?.data?.detail || `No part found for SKU "${code}".`
      );
    }
  }, []);

  useBarcodeScanner({
    onScan: handleWedgeScan,
    enabled:
      activeTab === "parts" &&
      !scanOpen &&
      !openModal &&
      openAdjust === null &&
      openHistory === null,
  });

  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);

  useEffect(() => {
    const urlSearch = searchParams.get("search");
    if (urlSearch) {
      setSearchTerm(urlSearch);
    }
  }, []);

  const fetchParts = async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.append("q", searchTerm.trim());
      if (categoryFilter !== "all") params.append("category", categoryFilter);
      if (stockFilter === "low_stock") params.append("low_stock", "true");
      if (stockFilter === "out_of_stock") params.append("out_of_stock", "true");

      const response = await client.get(`/parts?${params.toString()}`);
      setParts(response.data);

      const headers = response.headers;
      setMeta({
        total: parseInt(headers["x-parts-total"] || "0", 10),
        low_stock_count: parseInt(
          headers["x-parts-low-stock-count"] || "0",
          10
        ),
        out_of_stock_count: parseInt(
          headers["x-parts-out-of-stock-count"] || "0",
          10
        ),
      });
    } catch (err) {
      setError("Failed to load inventory. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParts();
  }, [searchTerm, categoryFilter, stockFilter, refreshKey]);

  const handleCreate = () => {
    setEditingPart(null);
    setOpenModal(true);
  };

  const handleEdit = (part) => {
    setEditingPart(part);
    setOpenModal(true);
  };

  const handleAdjust = (part) => {
    setOpenAdjust(part);
  };

  const handleViewHistory = (partId) => {
    setOpenHistory(partId);
  };

  const handleDelete = async (partId) => {
    if (!window.confirm("Delete this part? This cannot be undone.")) return;
    try {
      await client.delete(`/parts/${partId}`);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError("Failed to delete part.");
    }
  };

  const getStockStatus = (qty, minStock) => {
    if (qty === 0) return { label: "Out of Stock", color: "text-rose-600 bg-rose-50 border-rose-100", dot: "bg-rose-500" };
    if (qty <= minStock) return { label: "Low Stock", color: "text-amber-600 bg-amber-50 border-amber-100", dot: "bg-amber-500" };
    return { label: "OK", color: "text-emerald-600 bg-emerald-50 border-emerald-100", dot: "bg-emerald-500" };
  };

  const qualityBadge = (grade) => {
    const styles = {
      "Service Pack": "badge-slate",
      OG: "badge-emerald",
      OLED: "badge-emerald",
      Incell: "badge-amber",
    };
    return styles[grade] || "badge-slate";
  };

  const categories = [
    "Displays",
    "Batteries",
    "Sub-boards",
    "Flex Cables",
    "Accessories",
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory</h1>
          <p className="text-sm text-slate-500">
            Manage spare parts, stock levels, and audit trails.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {activeTab === "parts" && (
            <>
              <button
                type="button"
                onClick={() => setScanOpen(true)}
                className="btn-secondary flex items-center gap-2"
                title="Scan a part QR label with the camera"
              >
                <QrCode className="w-4 h-4" />
                Scan QR
              </button>
              <button
                onClick={fetchParts}
                className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 transition-colors"
                title="Refresh"
                aria-label="Refresh parts"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              {user.role === "admin" && (
                <button
                  onClick={handleCreate}
                  className="btn-primary flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Add Part
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Inventory section tabs */}
      <div className="flex gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab("parts")}
          className={`inline-flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-all ${
            activeTab === "parts"
              ? "border-emerald-600 text-emerald-600 bg-emerald-50"
              : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Package className="w-4 h-4" />
          All Spare Parts
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("glass")}
          className={`inline-flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition-all ${
            activeTab === "glass"
              ? "border-emerald-600 text-emerald-600 bg-emerald-50"
              : "border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50"
          }`}
        >
          <Layers className="w-4 h-4" />
          Tempered Glass Finder
        </button>
      </div>

      {activeTab === "glass" ? (
        <TemperedGlassFinder />
      ) : (
        <>
      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => setStockFilter("all")}
          className="card-panel p-5 cursor-pointer hover:shadow-panel-hover transition-shadow border-l-4 border-emerald-500"
        >
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Parts</p>
              <p className="text-3xl font-bold text-slate-900">{meta.total}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-600">
              <Package className="w-5 h-5" />
            </div>
          </div>
        </div>
        <div
          onClick={() => setStockFilter("low_stock")}
          className="card-panel p-5 cursor-pointer hover:shadow-panel-hover transition-shadow border-l-4 border-amber-500"
        >
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Low Stock Alert</p>
              <p className="text-3xl font-bold text-slate-900">{meta.low_stock_count}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center text-amber-600">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>
        </div>
        <div
          onClick={() => setStockFilter("out_of_stock")}
          className="card-panel p-5 cursor-pointer hover:shadow-panel-hover transition-shadow border-l-4 border-rose-500"
        >
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Out of Stock</p>
              <p className="text-3xl font-bold text-slate-900">{meta.out_of_stock_count}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="p-4 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4" />
          {error}
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => {
            setCategoryFilter("all");
            setStockFilter("all");
          }}
          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            categoryFilter === "all" && stockFilter === "all"
              ? "bg-emerald-600 text-white shadow-sm"
              : "bg-slate-200 text-slate-700 hover:bg-slate-300"
          }`}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => {
              setCategoryFilter(cat);
              setStockFilter("all");
            }}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              categoryFilter === cat
                ? "bg-emerald-100 text-emerald-700"
                : "bg-slate-200 text-slate-700 hover:bg-slate-300"
            }`}
          >
            {cat}
          </button>
        ))}
        <button
          onClick={() => {
            setStockFilter("low_stock");
            setCategoryFilter("all");
          }}
          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            stockFilter === "low_stock"
              ? "bg-amber-100 text-amber-700"
              : "bg-slate-200 text-slate-700 hover:bg-slate-300"
          }`}
        >
          <AlertCircle className="w-3 h-3 mr-1" /> Low Stock
        </button>
        <button
          onClick={() => {
            setStockFilter("out_of_stock");
            setCategoryFilter("all");
          }}
          className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
            stockFilter === "out_of_stock"
              ? "bg-rose-100 text-rose-700"
              : "bg-slate-200 text-slate-700 hover:bg-slate-300"
          }`}
        >
          <AlertCircle className="w-3 h-3 mr-1" /> Out of Stock
        </button>
      </div>

      {/* Table */}
      <div className="card-panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">SKU / Part Name</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Quality</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Bin</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Stock</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider hidden md:table-cell">Cost (₹)</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Sell Price (₹)</th>
                <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mb-2" />
                    <p>Loading inventory…</p>
                  </td>
                </tr>
              ) : parts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    <Package className="w-8 h-8 mx-auto mb-2 opacity-50" />
                    <p>No parts found.</p>
                  </td>
                </tr>
              ) : (
                parts.map((part) => {
                  const status = getStockStatus(part.stock_qty, part.min_stock);
                  return (
                    <tr
                      key={part.id}
                      className="border-b border-slate-100 hover:bg-slate-50 transition-colors group"
                    >
                      <td className="px-4 py-4">
                        <div>
                          <p className="text-sm font-medium text-slate-900">{part.sku}</p>
                          <p className="text-xs text-slate-500 truncate max-w-[200px]">
                            Fits: {part.compatible_models}
                          </p>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`badge ${qualityBadge(part.quality_grade)}`}>
                          {part.quality_grade}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-mono text-sm font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded">
                          {part.bin_location}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${status.color}`}>
                          <span className={`w-2 h-2 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-4 hidden md:table-cell">
                        {user.role === "admin" ? (
                          <span className="text-sm font-medium text-slate-700">₹{part.cost_price != null ? Number(part.cost_price).toFixed(2) : "—"}</span>
                        ) : (
                          <span className="text-xs text-slate-400 italic">restricted</span>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <span className="text-sm font-medium text-slate-700">₹{Number(part.sell_price || 0).toFixed(2)}</span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleViewHistory(part.id)}
                            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
                            title="Stock History"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleAdjust(part)}
                            className="w-8 h-8 rounded-lg bg-emerald-50 hover:bg-emerald-100 flex items-center justify-center text-emerald-600"
                            title="Adjust Stock"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                          {user.role === "admin" && (
                            <>
                              <button
                                onClick={() => handleEdit(part)}
                                className="w-8 h-8 rounded-lg bg-blue-50 hover:bg-blue-100 flex items-center justify-center text-blue-600"
                                title="Edit"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(part.id)}
                                className="w-8 h-8 rounded-lg bg-rose-50 hover:bg-rose-100 flex items-center justify-center text-rose-600"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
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

      {/* Modals */}
      {openModal && (
        <AddEditPartModal
          part={editingPart}
          onClose={() => {
            setOpenModal(false);
            setEditingPart(null);
          }}
          onSuccess={() => {
            setOpenModal(false);
            setEditingPart(null);
            setRefreshKey((k) => k + 1);
          }}
          isAdmin={user.role === "admin"}
        />
      )}

      {openAdjust && (
        <StockAdjustModal
          part={openAdjust}
          onClose={() => setOpenAdjust(null)}
          onSuccess={() => {
            setOpenAdjust(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}

      {openHistory !== null && (
        <StockHistoryDrawer
          partId={openHistory}
          onClose={() => setOpenHistory(null)}
        />
      )}
        </>
      )}

      {scanOpen && (
        <QRScannerModal
          open={scanOpen}
          onClose={() => setScanOpen(false)}
          onPartFound={handleScanFound}
        />
      )}
    </div>
  );
}
