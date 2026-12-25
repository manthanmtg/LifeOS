# Performance sample

Sampled `ImageCropper`, the bill attachment upload route, and `PublicFooter`. The cropper already loads its heavy UI dynamically, the upload uses a single targeted update, and the footer performs only lightweight work. No safe, meaningful isolated performance improvement was identified.
