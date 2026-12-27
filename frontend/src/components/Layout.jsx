import { useState, useEffect, useRef } from "react";
import { useLocation, useNavigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  Menu,
  X,
  Layout as LayoutIcon,
  Wrench,
  Package,
  PlusCircle,
  BarChart3,
  Settings,
  Search,
  LogOut,
  User,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const navItems = [
  { name: "Dashboard", path: "/dashboard", icon: LayoutIcon },
  { name: "Repair Jobs", path: "/jobs", icon: Wrench },
  { name: "Inventory", path: "/inventory", icon: Package },
  { name: "Stock-In / RMA", path: "/purchases", icon: PlusCircle },
  { name: "Reports", path: "/reports", icon: BarChart3 },
  { name: "Settings", path: "/settings", icon: Settings },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth >= 768);
  const [searchQuery, setSearchQuery] = useState("");
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [canGoBack, setCanGoBack] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      // When resizing from mobile to desktop, show sidebar; from desktop to mobile, hide it
      if (!mobile) setSidebarOpen(true);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const historyRef = useRef([location.pathname]);

  useEffect(() => {
    if (historyRef.current[historyRef.current.length - 1] !== location.pathname) {
      historyRef.current.push(location.pathname);
    }
    setCanGoBack(historyRef.current.length > 1);
  }, [location.pathname]);

  const handleGoBack = () => {
    if (historyRef.current.length > 1) {
      historyRef.current.pop();
      const previous = historyRef.current[historyRef.current.length - 1];
      navigate(previous);
    }
  };

  const handleToggleSidebar = () => {
    setSidebarOpen((prev) => !prev);
  };

  const handleCloseSidebar = () => {
    if (isMobile) setSidebarOpen(false);
  };

  useEffect(() => {
    const handleKeydown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        const input = document.getElementById("global-search");
        if (input) {
          input.focus();
        }
      }
      if (e.key === "Escape") {
        document.getElementById("global-search")?.blur();
        if (isMobile) setSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [isMobile]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/inventory?search=${encodeURIComponent(searchQuery.trim())}`);
      if (isMobile) setSidebarOpen(false);
    }
  };

  return (
    <div className="flex h-screen bg-slate-50">
      <aside
        className={`fixed inset-y-0 left-0 z-40 bg-charcoal-900 border-r border-slate-800 flex flex-col transform transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } w-64 md:relative md:translate-x-0 md:static md:h-auto md:border-r-0`}
      >
        <div className="h-14 flex items-center justify-between px-6">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-emerald-500" />
            <span className="font-bold text-white text-sm tracking-tight">
              Service Centre
            </span>
          </div>
          {isMobile && (
            <button
              onClick={handleCloseSidebar}
              className="w-8 h-8 rounded-md hover:bg-slate-800 flex items-center justify-center"
              aria-label="Close sidebar"
            >
              <X className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>
        <nav className="flex-1 px-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname.startsWith(item.path);
            return (
              <button
                key={item.name}
                onClick={() => {
                  navigate(item.path);
                  if (isMobile) setSidebarOpen(false);
                }}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.name}
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-800">
          <button
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-rose-400 hover:bg-rose-900/20 hover:text-rose-300 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>
      <div className={`flex-1 flex flex-col overflow-hidden relative ${
        isMobile ? (sidebarOpen ? "overflow-hidden" : "") : "pl-64"
      }`}>
        <header className="h-14 border-b border-slate-200 bg-white flex items-center justify-between px-6 shrink-0 z-20">
          <div className="flex items-center gap-3">
            {canGoBack && (
              <button
                onClick={handleGoBack}
                className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                aria-label="Go back"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            {isMobile ? (
              <button
                onClick={handleToggleSidebar}
                className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
            ) : (
              !sidebarOpen && (
                <button
                  onClick={() => setSidebarOpen(true)}
                  className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-200"
                  aria-label="Open sidebar"
                >
                  <Menu className="w-5 h-5" />
                </button>
              )
            )}
            <form onSubmit={handleSearch} className="relative flex-1 max-w-md">
              <div className="relative">
                <Search className="absolute left-3 top-3 w-4 h-4 text-slate-400" />
                <input
                  id="global-search"
                  type="text"
                  className="input-field pl-9 pr-8"
                  placeholder="Search parts, jobs, SKU… (Ctrl+K)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      document.getElementById("global-search")?.focus();
                    }}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </form>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-3 px-3 py-1 bg-slate-100 rounded-full">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-medium text-slate-600">Online</span>
            </div>
            <div className="hidden md:flex items-center gap-2 text-right">
              <p className="text-sm font-semibold text-slate-900">{user?.username}</p>
              <p className="text-xs text-slate-500 capitalize">{user?.role}</p>
            </div>
            <button
              onClick={logout}
              className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 hover:bg-rose-50 hover:text-rose-600"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 md:p-8">{children || <Outlet />}</main>
      </div>
    </div>
  );
}

function ShieldAlert(props) {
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
        d="M10 18a8 8 0 008-8V6a6 6 0 00-7.483-5.858L10 3.263 7.483.142A6 6 0 002 6v4a8 8 0 008 8zM7 10a1 1 0 01.707-.293l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L10 11.414 8.707 12.707a1 1 0 01-1.414 0z"
        clipRule="evenodd"
      />
    </svg>
  );
}
