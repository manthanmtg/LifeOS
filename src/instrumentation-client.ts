// Register before the App Router. On browsers without cancellable history
// traversals a later popstate listener can run after the editor has unmounted.
window.addEventListener(
  "popstate",
  (event) => {
    if (
      !window.dispatchEvent(
        new Event("lifeos:history-traversal", { cancelable: true }),
      )
    ) {
      event.stopImmediatePropagation();
    }
  },
  true,
);
