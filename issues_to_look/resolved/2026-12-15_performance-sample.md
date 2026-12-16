# Performance sample

The login route and image preview showed no clear, worthwhile isolated performance fix. The expense-space entries route performs several facet queries, but consolidating them requires a broader investigation of query plans and behavior. Performance in the sampled areas is solid enough to leave unchanged without that evidence.
