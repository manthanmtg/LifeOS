# Fitness

- **Dashboard** shows weekly activity, recent workouts, and trends in weight and body composition. Use the arrows to browse weeks and select a date to log a workout. Filter weight by the last 30 days, 90 days, year or all readings. The chart and average use the last reading per day.
- **Workout** logs strength sets and reps or activities with time and distance. Search by workout or exercise and repeat a past session to reuse its exercises and sets.
- **Health Tracker** records weigh-ins and body composition analysis (BCA) scans. Add segmental measurements, impedance by frequency, device readings, custom metrics, and a PDF or image of the report. Filter weight history by source to compare entries from the same source. Select two scans to compare their recorded values.
- In **Scan history**, select **View** to inspect a scan. Drag the illustrative body model or use the arrow keys to rotate it. Switch between lean mass and fat mass to see the recorded values for each region. **Download PDF** creates a new report directly in your browser. **Original file** downloads the attachment if one was added.

Fitness shares weight history with the first self profile in Health. Edit readings in the module where they were recorded. A BCA scan contributes its weight automatically.

The CLI supports workouts (`fitness`), weigh-ins (`fitness.weigh-ins`), and scans (`fitness.bca`). Use `lifeos describe fitness.bca create` for the full input schema.
