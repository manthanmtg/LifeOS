# Shopping list fuzzy action suggestions

The fuzzy suggestions for `add-item` and `check-item` show commands without the JSON input and observed list version required by those actions. Users selecting them must discover the missing arguments separately. Consider including actionable placeholders and guidance in fuzzy discovery; changing the Python CLI also requires a coordinated release and rebuilt artifacts, so this was deferred from the small autonomous run.
