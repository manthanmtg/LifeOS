# Analytics

Explore activity across public pages and the admin workspace. Choose a date range and traffic source, then select a module to narrow the report. On mobile, open **Filters** to change the module or traffic source.

## Read the chart

- Select a summary number to chart daily events, unique sessions, average session duration, or active modules.
- Choose **Split by traffic** with all traffic selected to compare admin, public, and CLI activity.
- Today’s event count is compared with yesterday up to the same local time. Refresh to include newer events.
- Session duration comes from browser page exits recorded under Core. A dash means no duration was available.

## Explore the details

Select a row under **Modules** to filter the report. The ranking stays visible for comparison. **Visits** counts page views and session starts. **Actions** counts interactions, successful admin writes, and CLI calls. Session endings appear only in the total. These controls only change the ranking.

Check the hourly grid for busy periods, then review devices, paths, traffic sources, and recent events. The report uses up to the latest 10,000 events in the selected period.

## CLI usage

Choose **CLI** to see calls, failures, average server latency, and active modules. Switch the ranking between reads and writes. Check **Commands** and **Errors** to identify failing operations. Recent events show the HTTP status and elapsed milliseconds.

Calls from the terminal, TUI, and automation all count when they reach a supported module action. Looking up analytics, signing in, and running local help do not count. CLI tracking starts when this version is deployed.
