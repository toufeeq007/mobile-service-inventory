/**
 * useBarcodeScanner
 *
 * A lightweight global keyboard-wedge hook for USB handheld barcode scanners.
 *
 * Most USB barcode scanners emulate a keyboard: they type the scanned code
 * character-by-character and terminate with an Enter key. This hook detects
 * that rapid input pattern and calls `onScan(code)` with the decoded string.
 *
 * It deliberately ignores input while the user is typing inside an <input>,
 * <textarea>, <select>, or contentEditable element so normal form entry is not
 * intercepted.
 *
 * Usage:
 *   const onScan = (code) => { client.get(`/parts/sku/${code}`).then(...) };
 *   useBarcodeScanner({ onScan, enabled: true });
 */

import { useEffect, useRef } from "react";

const TIMER_MS = 100; // max gap between scanner keystrokes

export default function useBarcodeScanner({ onScan, enabled = true }) {
  const onScanRef = useRef(onScan);
  const bufferRef = useRef("");
  const timerRef = useRef(null);

  // Keep the latest callback without re-subscribing on every render.
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    const clearBuffer = () => {
      bufferRef.current = "";
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    if (!enabled) {
      clearBuffer();
      return;
    }

    const handleKeyDown = (event) => {
      // Ignore scanner input while the user is actively typing in a form field.
      const active = document.activeElement;
      const isInputField =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          active.tagName === "SELECT" ||
          active.isContentEditable);
      if (isInputField) {
        clearBuffer();
        return;
      }

      // Let browser/OS shortcuts through untouched.
      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (event.isComposing) {
        return;
      }

      const key = event.key;

      // Enter key = scanner terminator.
      if (key === "Enter") {
        const code = bufferRef.current.trim();
        clearBuffer();
        if (code) {
          if (event.cancelable) event.preventDefault();
          onScanRef.current?.(code);
        }
        return;
      }

      // Backspace: remove last char from buffer.
      if (key === "Backspace") {
        bufferRef.current = bufferRef.current.slice(0, -1);
        return;
      }

      // Only accumulate printable single characters.
      if (key.length === 1) {
        bufferRef.current += key;
      } else {
        return;
      }

      // Reset the inactivity timer on each keystroke.
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      timerRef.current = setTimeout(() => {
        bufferRef.current = "";
        timerRef.current = null;
      }, TIMER_MS);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      clearBuffer();
    };
  }, [enabled]);

  return { buffer: bufferRef.current };
}
