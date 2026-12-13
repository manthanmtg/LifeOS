"use client";

import type { SelectHTMLAttributes } from "react";
import { usePathname } from "next/navigation";
import { useSharedNavigation } from "./SharedCropReportShell";

/** Navigates softly inside SharedCropReportShell (showing skeleton state) and submits via GET when standalone or without JS. */
export function AutoSubmitSelect({
  onChange,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  const nav = useSharedNavigation();
  const pathname = usePathname();

  return (
    <select
      {...props}
      onChange={(event) => {
        onChange?.(event);
        const form = event.currentTarget.form;
        if (!form) return;
        if (!nav) {
          form.requestSubmit();
          return;
        }
        const params = new URLSearchParams();
        for (const [key, value] of new FormData(form).entries()) {
          if (typeof value === "string") params.append(key, value);
        }
        const query = params.toString();
        nav.navigate(query ? `${pathname || ""}?${query}` : pathname || "");
      }}
    />
  );
}
