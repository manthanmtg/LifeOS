# Vehicle render-time dates

The vehicle admin view computes today's date during render, and the vehicle editor computes the maximum model year during render. These values can change between renders or differ during hydration. Move the clock values to a stable client-side source and decide how an open view should update across midnight or New Year. This needs a coordinated behavior and hydration decision, so the lint audit left it unchanged.
