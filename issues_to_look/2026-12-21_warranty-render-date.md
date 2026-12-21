# Warranty inventory reads the clock during render

`src/modules/warranty/AdminView.tsx` calculates today's date with `new Date()` during render. Consider supplying a stable date through state or another clock abstraction, including a strategy for refreshing it across midnight. The lint-and-purity prompt's no-op rule applies because the targeted module passes lint and has no type or suppression markers, so this run did not change the component.
