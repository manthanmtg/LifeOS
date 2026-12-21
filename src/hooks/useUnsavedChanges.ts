"use client";

import { useEffect } from "react";

const leaveEvent = "lifeos:before-navigation";

export function confirmDiscard() {
  return window.confirm(
    "Discard unsaved changes? Choose Cancel to keep editing.",
  );
}

// Client-side transitions (tabs, keyboard navigation) do not fire beforeunload.
export function canNavigate() {
  return window.dispatchEvent(new Event(leaveEvent, { cancelable: true }));
}

// An open dialog and its underlying editor can both have unsaved work.
// Ask once for the same navigation attempt.
const decisions = new WeakMap<Event, boolean>();
function mayDiscard(event: Event) {
  const allowed = decisions.get(event) ?? confirmDiscard();
  decisions.set(event, allowed);
  return allowed;
}

type BrowserNavigation = EventTarget & { currentEntry?: { index: number } };
type NavigationEvent = Event & {
  navigationType: string;
  destination: { sameDocument: boolean; url: string };
};

export function useUnsavedChanges(
  dirty: boolean,
  retainsDraft?: (from: URL, to: URL) => boolean,
) {
  useEffect(() => {
    if (!dirty) return;
    let current = new URL(location.href);
    const navigation = (window as Window & { navigation?: BrowserNavigation })
      .navigation;
    let index = navigation?.currentEntry?.index;
    let approved: string | undefined;
    // Cancel browser Back/Forward before a same-document route is committed.
    const onNavigate = (event: Event) => {
      const { navigationType, destination } = event as NavigationEvent;
      if (
        event.defaultPrevented ||
        navigationType !== "traverse" ||
        !destination.sameDocument ||
        !event.cancelable
      )
        return;
      const from = new URL(location.href);
      const to = new URL(destination.url);
      if (
        to.href === approved ||
        from.href === to.href ||
        retainsDraft?.(from, to) ||
        mayDiscard(event)
      ) {
        approved = to.href;
      } else {
        event.preventDefault();
      }
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    const beforeNavigation = (event: Event) => {
      if (!event.defaultPrevented && !mayDiscard(event)) event.preventDefault();
    };
    const onLink = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (
        !link ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      )
        return;
      const to = new URL(link.href);
      if (
        to.origin !== location.origin ||
        (to.pathname === location.pathname && to.search === location.search)
      )
        return;
      if (!mayDiscard(event)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    // Back/Forward already moved the history cursor. Stop the router from
    // unmounting the form and return to its entry if the user stays.
    const onPop = (event: Event) => {
      if (event.defaultPrevented) return;
      const to = new URL(location.href);
      const nextIndex = navigation?.currentEntry?.index;
      if (
        to.href === approved ||
        to.href === current.href ||
        retainsDraft?.(current, to) ||
        mayDiscard(event)
      ) {
        approved = undefined;
        current = to;
        index = nextIndex;
        return;
      }
      event.preventDefault();
      if (index != null && nextIndex != null && index !== nextIndex) {
        approved = current.href;
        history.go(index - nextIndex);
      } else {
        history.pushState(null, "", current);
      }
    };
    navigation?.addEventListener("navigate", onNavigate);
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener(leaveEvent, beforeNavigation);
    document.addEventListener("click", onLink, true);
    window.addEventListener("lifeos:history-traversal", onPop);
    return () => {
      navigation?.removeEventListener("navigate", onNavigate);
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener(leaveEvent, beforeNavigation);
      document.removeEventListener("click", onLink, true);
      window.removeEventListener("lifeos:history-traversal", onPop);
    };
  }, [dirty, retainsDraft]);
}
