# Vehicle search follows summary panels on mobile

The populated garage renders expense and reminder panels before vehicle search and cards ([GarageView](../src/modules/vehicle/GarageView.tsx)). On narrow screens these panels may push vehicle lookup below the first screen.

Consider placing search and vehicle cards earlier while keeping overdue and upcoming reminders prominent. Verify with a populated garage at mobile and desktop widths, including multiple reminders and currencies. This was identified by source inspection; the autonomous run could not verify the layout with populated data because local admin credentials were unavailable.
