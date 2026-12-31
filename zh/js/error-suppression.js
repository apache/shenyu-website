if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    if (
      event.error == null &&
      (event.message === "ResizeObserver loop completed with undelivered notifications." ||
        event.message === "ResizeObserver loop limit exceeded")
    ) {
      // The dev server's error overlay also listens for these browser notifications.
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  });
}
