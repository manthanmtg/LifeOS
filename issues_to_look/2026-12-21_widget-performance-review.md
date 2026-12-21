# Widget performance review

The Tasks, Warranty, and Compass widgets each fetch a compact summary once on mount and perform only small amounts of rendering work. Performance is solid in these sampled components; no safe, measurable optimization was identified. Revisit if profiling reveals a specific bottleneck.
