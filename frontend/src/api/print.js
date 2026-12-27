import client from "./client";

/**
 * Fetch an authenticated printable HTML document and open it in a new tab.
 */
export async function openPrintable(path, params = {}) {
  const res = await client.get(path, { params, responseType: "text" });
  const blob = new Blob([res.data], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) {
    URL.revokeObjectURL(url);
    throw new Error("Popup blocked. Please allow popups to print.");
  }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
