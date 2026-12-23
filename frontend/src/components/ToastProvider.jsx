import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Info, TriangleAlert, X } from "lucide-react";
import { ToastContext } from "./ToastContext.js";

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timeout = useRef(null);
  const notify = useCallback((message, tone = "info") => {
    window.clearTimeout(timeout.current);
    setToast({ id: Date.now(), message, tone });
    timeout.current = window.setTimeout(() => setToast(null), 3600);
  }, []);
  useEffect(() => () => window.clearTimeout(timeout.current), []);
  const value = useMemo(() => ({ notify }), [notify]);

  const Icon = toast?.tone === "success" ? Check : toast?.tone === "error" ? TriangleAlert : Info;

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-region" aria-live="polite" aria-atomic="true">
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              className={`toast toast-${toast.tone}`}
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              role={toast.tone === "error" ? "alert" : "status"}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{toast.message}</span>
              <button className="icon-button toast-close" onClick={() => setToast(null)} aria-label="Dismiss notification">
                <X size={16} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
