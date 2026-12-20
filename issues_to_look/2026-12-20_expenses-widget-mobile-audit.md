# Expenses widget mobile audit

The mobile view optimizer sampled `src/modules/expenses/Widget.tsx`.
The widget delegates layout to `WidgetCard`, `WidgetStat`, and
`WidgetHighlight`, which apply `min-w-0`, responsive typography,
`break-words` on the hero metric, and line clamping on the highlight row,
with no internal interactive controls, fixed pixel widths, or horizontal
overflow paths visible in the markup.

One minor observation is that the three-part `trendSubtext` string (trend
label, remaining/over-budget amount, and top category) can be truncated by
`WidgetHighlight`'s `line-clamp-2` on narrow screens when all three parts
are present; however, shortening or restructuring that summary copy alters
desktop copy too and should be verified visually with representative data
before changing.
