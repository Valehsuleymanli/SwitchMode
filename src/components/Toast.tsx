import React from "react";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";
import type { ToastMessage } from "../types";

interface ToastProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  warningsTitle: string;
}

export const Toast: React.FC<ToastProps> = ({
  toasts,
  onDismiss,
  warningsTitle,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const iconMap = {
          success: <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />,
          error: <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />,
          info: <Info className="w-4 h-4 text-sky-500 shrink-0 mt-0.5" />,
        };

        const borderMap = {
          success: "border-emerald-500/30",
          warning: "border-amber-500/40",
          error: "border-red-500/40",
          info: "border-sky-500/30",
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl border ${borderMap[toast.type]} bg-white/95 dark:bg-[#2B2B2B]/95 backdrop-blur-md shadow-fluent-lg p-3.5 text-neutral-900 dark:text-neutral-100 transition-all`}
          >
            <div className="flex items-start gap-2.5">
              {iconMap[toast.type]}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-300 mt-0.5 leading-relaxed">
                    {toast.description}
                  </p>
                )}
                {toast.warnings && toast.warnings.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-neutral-200 dark:border-neutral-700/70">
                    <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 mb-0.5">
                      {warningsTitle}
                    </p>
                    <ul className="space-y-0.5 max-h-24 overflow-y-auto">
                      {toast.warnings.map((w, idx) => (
                        <li
                          key={idx}
                          className="text-[10px] text-neutral-500 dark:text-neutral-400 break-words"
                        >
                          • {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                className="p-0.5 rounded text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};
