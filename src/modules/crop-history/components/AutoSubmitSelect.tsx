"use client";

import type { SelectHTMLAttributes } from "react";

/** Submits the enclosing GET form immediately on change while keeping submit buttons functional without JS. */
export function AutoSubmitSelect({
  onChange,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      onChange={(event) => {
        onChange?.(event);
        event.currentTarget.form?.requestSubmit();
      }}
    />
  );
}
