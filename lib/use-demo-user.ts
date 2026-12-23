"use client";

import { useMemo, useSyncExternalStore } from "react";
import { accountEvent, accountsKey, getDemoUser, sessionKey } from "./accounts";

function subscribe(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === accountsKey || event.key === sessionKey || event.key === null) callback();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(accountEvent, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(accountEvent, callback);
  };
}

function readStorage(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function useDemoUser() {
  const id = useSyncExternalStore(subscribe, () => readStorage(sessionKey), () => undefined);
  const accounts = useSyncExternalStore(subscribe, () => readStorage(accountsKey), () => null);
  return useMemo(() => id === undefined ? undefined : getDemoUser(accounts, id), [accounts, id]);
}

export function currentDemoUser() {
  return getDemoUser(readStorage(accountsKey), readStorage(sessionKey));
}
