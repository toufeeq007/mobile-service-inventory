/**
 * QRScannerModal
 *
 * Opens the device camera (phone rear camera or shop-PC webcam) and scans the
 * QR code printed on spare-part pouch labels using html5-qrcode.
 *
 * On a successful scan:
 *   1. Calls GET /api/parts/sku/{decodedText} to look up the part.
 *   2. Calls `onPartFound(part)` and closes so the parent can open the stock
 *      adjust modal (Inventory) or attach the part to a repair job (JobDrawer).
 *   3. If the SKU is not found, shows an inline error and keeps scanning.
 *
 * Props:
 *   open        (bool) - Whether the modal is visible
 *   onClose     (func) - Called when the modal should close
 *   onPartFound (func) - Called with the resolved part object
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { X, AlertCircle, RefreshCw, Camera, CameraOff } from "lucide-react";
import client from "../api/client";

const READER_ID = "qr-reader";
const NOT_FOUND_THROTTLE_MS = 2500;

function formatCameraError(err) {
  const name = err?.name || "";
  const raw = err?.message || (err ? String(err) : "");
  const combined = `${name} ${raw}`;

  if (/NotAllowedError|Permission|SecurityError/i.test(combined)) {
    return "Camera permission was denied. Allow camera access for this site in the browser settings, then tap Retry Camera.";
  }
  if (/NotFoundError|DevicesNotFound|no camera|Requested device not found/i.test(combined)) {
    return "No camera was found on this device. Use a USB barcode scanner or adjust stock manually instead.";
  }
  if (/NotReadableError|TrackStartError/i.test(combined)) {
    return "The camera is busy in another app or tab. Close it and tap Retry Camera.";
  }
  if (/TimeoutError|timed out|not answered/i.test(combined)) {
    return "Camera did not start. Check the browser's camera permission prompt (choose Allow) and tap Retry Camera.";
  }
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Camera access requires HTTPS or localhost. On a phone over LAN, use HTTPS or a USB barcode scanner.";
  }
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    return "This browser cannot access the camera here. Use a USB barcode scanner or adjust stock manually.";
  }
  return `Could not start the camera.${raw ? ` ${raw}` : ""}`;
}

export default function QRScannerModal({ open, onClose, onPartFound }) {
  const [status, setStatus] = useState("idle"); // idle | starting | scanning | error
  const [error, setError] = useState("");

  const scannerRef = useRef(null);
  const processingRef = useRef(false);
  const notFoundRef = useRef(null);
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);

  const onPartFoundRef = useRef(onPartFound);
  const onCloseRef = useRef(onClose);
  onPartFoundRef.current = onPartFound;
  onCloseRef.current = onClose;

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (!scanner) return;
    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
    } catch {
      // Camera may already be stopped; ignore.
    }
    try {
      scanner.clear();
    } catch {
      // ignore cleanup failures
    }
  }, []);

  const handleDecoded = useCallback(async (rawText) => {
    if (processingRef.current) return;
    const code = String(rawText || "").trim();
    if (!code) return;

    const now = Date.now();
    if (
      notFoundRef.current &&
      notFoundRef.current.code === code &&
      now - notFoundRef.current.at < NOT_FOUND_THROTTLE_MS
    ) {
      return;
    }

    processingRef.current = true;
    try {
      const response = await client.get(`/parts/sku/${encodeURIComponent(code)}`);
      notFoundRef.current = null;

      // Stop the camera before handing off to the parent.
      const scanner = scannerRef.current;
      scannerRef.current = null;
      runIdRef.current += 1;
      if (scanner) {
        try {
          if (scanner.isScanning) await scanner.stop();
        } catch {
          // ignore
        }
        try {
          scanner.clear();
        } catch {
          // ignore
        }
      }
      if (mountedRef.current) {
        setStatus("idle");
        setError("");
      }
      onPartFoundRef.current?.(response.data);
      onCloseRef.current?.();
    } catch (err) {
      const statusCode = err.response?.status;
      if (statusCode === 404) {
        notFoundRef.current = { code, at: Date.now() };
        if (mountedRef.current) {
          setError(
            `No part found for SKU "${code}". Check the label or add the part first.`
          );
        }
        window.setTimeout(() => {
          if (mountedRef.current) {
            setError((current) =>
              current.includes(`"${code}"`) ? "" : current
            );
          }
        }, 3000);
      } else {
        if (mountedRef.current) {
          setError(
            err.response?.data?.detail ||
              `Lookup failed for SKU "${code}". Please try again.`
          );
        }
      }
    } finally {
      processingRef.current = false;
    }
  }, []);

  const startScanner = useCallback(async () => {
    await stopScanner();
    const runId = ++runIdRef.current;
    processingRef.current = false;

    if (!mountedRef.current) return;
    setError("");
    setStatus("starting");

    // Let React render the reader container before html5-qrcode touches it.
    await new Promise((resolve) => window.setTimeout(resolve, 60));
    if (!mountedRef.current || runId !== runIdRef.current) return;

    const readerEl = document.getElementById(READER_ID);
    if (!readerEl) {
      setStatus("error");
      setError("Scanner view is not available. Please close and reopen the scanner.");
      return;
    }

    const config = {
      fps: 10,
      qrbox: (viewfinderWidth, viewfinderHeight) => {
        const minSide = Math.min(viewfinderWidth, viewfinderHeight);
        const size = Math.max(140, Math.floor(minSide * 0.7));
        return { width: size, height: size };
      },
      aspectRatio: 1,
    };
    const onDecode = (decodedText) => {
      handleDecoded(decodedText);
    };
    const onDecodeError = () => {
      // Ignore per-frame decode misses; camera keeps scanning.
    };

    const attempts = [
      { facingMode: "environment" },
      { facingMode: "user" },
    ];

    let started = false;
    let lastErr = null;

    // If the browser permission prompt is ignored the start() promise can stay
    // pending forever, so each attempt is bounded by a timeout.
    const startWithTimeout = (scanner, constraints) =>
      new Promise((resolve, reject) => {
        let timedOut = false;
        const timer = window.setTimeout(() => {
          timedOut = true;
          const timeoutErr = new Error("Camera permission prompt was not answered in time");
          timeoutErr.name = "TimeoutError";
          reject(timeoutErr);
        }, 12000);

        scanner.start(constraints, config, onDecode, onDecodeError).then(
          () => {
            window.clearTimeout(timer);
            if (timedOut) {
              // The user answered Allow after we gave up; shut the camera down.
              try {
                if (scanner.isScanning) scanner.stop().catch(() => {});
              } catch {
                // ignore
              }
              try {
                scanner.clear();
              } catch {
                // ignore
              }
              return;
            }
            resolve();
          },
          (err) => {
            window.clearTimeout(timer);
            if (!timedOut) reject(err);
          }
        );
      });

    for (const constraints of attempts) {
      if (!mountedRef.current || runId !== runIdRef.current) break;
      const scanner = new Html5Qrcode(READER_ID, false);
      try {
        await startWithTimeout(scanner, constraints);
        if (!mountedRef.current || runId !== runIdRef.current) {
          try {
            if (scanner.isScanning) await scanner.stop();
          } catch {
            // ignore
          }
          try {
            scanner.clear();
          } catch {
            // ignore
          }
          break;
        }
        scannerRef.current = scanner;
        started = true;
        break;
      } catch (err) {
        lastErr = err;
        try {
          if (scanner.isScanning) await scanner.stop();
        } catch {
          // ignore
        }
        try {
          scanner.clear();
        } catch {
          // ignore
        }
        // Do not make the user wait through another timeout for the fallback
        // camera mode when the permission prompt was simply left unanswered.
        if (err?.name === "TimeoutError") break;
        // Brief pause before trying the next camera mode.
        await new Promise((resolve) => window.setTimeout(resolve, 80));
      }
    }

    if (!mountedRef.current || runId !== runIdRef.current) return;

    if (started) {
      setStatus("scanning");
    } else {
      setStatus("error");
      setError(formatCameraError(lastErr));
    }
  }, [handleDecoded, stopScanner]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
      stopScanner();
    };
  }, [stopScanner]);

  useEffect(() => {
    if (open) {
      notFoundRef.current = null;
      processingRef.current = false;
      setError("");
      startScanner();
    } else {
      runIdRef.current += 1;
      processingRef.current = false;
      setError("");
      setStatus("idle");
      stopScanner();
    }
    return () => {
      if (open) {
        runIdRef.current += 1;
        stopScanner();
      }
    };
  }, [open, startScanner, stopScanner]);

  if (!open) return null;

  const busy = status === "starting";
  const showCamera = status === "scanning";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="bg-white rounded-xl shadow-panel-hover w-full max-w-md flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
            <Camera className="w-5 h-5 text-emerald-600" />
            Scan Pouch QR / Barcode
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-md hover:bg-slate-100 flex items-center justify-center text-slate-500"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-sm text-slate-500 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Point the camera at the QR sticker printed on the part pouch. The
              part is found by its SKU.
            </span>
          </p>

          <div className="relative w-full aspect-square max-h-[55vh] bg-slate-900 rounded-xl overflow-hidden border border-slate-800">
            <div
              id={READER_ID}
              className="w-full h-full [&_video]:w-full [&_video]:h-full [&_video]:object-cover"
            />

            {(busy || status === "idle") && (
              <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center gap-2 text-slate-200">
                <RefreshCw className="w-7 h-7 animate-spin text-emerald-400" />
                <p className="text-sm">Starting camera…</p>
              </div>
            )}

            {status === "error" && (
              <div className="absolute inset-0 bg-slate-900 flex flex-col items-center justify-center gap-2 text-slate-300 p-6 text-center">
                <CameraOff className="w-10 h-10 text-slate-500" />
                <p className="text-sm font-medium">Camera not available</p>
              </div>
            )}

            {showCamera && !error && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 py-2 text-center">
                <p className="text-xs text-white/90">
                  Hold the QR sticker steady inside the frame…
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {showCamera && (
            <p className="text-xs text-slate-400 text-center">
              Scanning live. A matching part opens the stock adjust window
              automatically.
            </p>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={startScanner}
              disabled={busy}
              className="flex-1 btn-secondary inline-flex items-center justify-center gap-2"
            >
              <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
              {status === "error" ? "Retry Camera" : "Restart Camera"}
            </button>
            <button type="button" onClick={onClose} className="flex-1 btn-secondary">
              Cancel
            </button>
          </div>

          <p className="text-[11px] text-slate-400 text-center">
            USB barcode scanners work too — just scan while on the Inventory
            page. On phones, camera access requires HTTPS or localhost.
          </p>
        </div>
      </div>
    </div>
  );
}
