# Schema tightening audit

The sampled content schemas already bound the reviewed text fields and constrain numeric values where appropriate. Adding new limits to existing stored fields without a data audit could reject legacy records. Before tightening any such field, inventory existing values and migrate outliers, then align the form and add boundary tests.
