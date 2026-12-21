# Note tag validation and existing data

Note tags reject commas and line feeds but currently accept embedded carriage returns. Tightening the shared note schema could cause existing notes containing such tags to fail validation when edited.

Before rejecting carriage returns, audit stored note tags and plan a migration or compatible normalization for affected records. The autonomous schema audit left validation unchanged because the production data is unknown.
