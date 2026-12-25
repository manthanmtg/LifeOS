# Ideas fuzzy search suggests the wrong status

In `cli/src/lifeos/fuzzy.py`, the phrase `raw ideas` is attached to `lifeos list ideas --filter status exploring`. Selecting that suggestion shows exploring ideas rather than raw ones. Give `raw ideas` its own catalog-backed suggestion with `--filter status raw` and add a focused ranking test.

The autonomous audit held this change because rebuilding and testing the versioned CLI distribution requires Python build and test dependencies; the available Python installation lacks `ensurepip`, `build`, and `pytest`.
