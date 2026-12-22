# Performance sample

Performance is solid in the sampled wishlist widget, site-icon route, and blog widget: the widgets fetch compact summaries once, and the icon route projects only the icon and uses versioned caching. No clear behavior-preserving optimization emerged; profiling would be needed to identify a worthwhile change.
