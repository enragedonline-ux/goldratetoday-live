"use client";

import { useEffect, useRef, useState } from "react";

// Bauval ad units the user supplied for goldratetoday.live (2026-11-17):
//  - Banner: atOptions key 88e6bdd1bc7d0811fca7b3511176f168, 468x60 iframe
//    via https://bauval.org/22/88e6bdd1bc7d0811fca7b3511176f168
//  - Native widget: https://bauval.org/21/ebc48671e17727bc189dbe14dac598f9
//    renders into #container-ebc48671e17727bc189dbe14dac598f9
//  - Popunder: https://bauval.org/14/b6804afc41312a391c5ed90150d91353
//    (global script; opens an extra tab — see POPUNDER note in layout usage)
//
// One BannerAd + one NativeAd per page: SiteChrome renders them for every
// chrome page, and the homepage (which has its own header/main/Footer and
// does not use SiteChrome) renders the same two. Scripts are injected once
// per page load (window flags) so client-side navigation cannot double-load
// them. If a slot stays empty after 6s (blocked / no-fill) it collapses,
// so no blank "Advertisement" gap is left — same fix as the Filmyzilla
// preview page on 2026-11-17.

declare global {
  interface Window {
    atOptions?: Record<string, unknown>;
    __grtBannerLoaded?: boolean;
    __grtBanner300Loaded?: boolean;
    __grtBanner728Loaded?: boolean;
    __grtBanner320Loaded?: boolean;
    __grtBanner160x300Loaded?: boolean;
    __grtBanner160x600Loaded?: boolean;
    __grtNativeLoaded?: boolean;
    __grtPopunderLoaded?: boolean;
    __grtAbsCloudPopunderLoaded?: boolean;
    __grtAraplhnPopunderLoaded?: boolean;
  }
}

function collapseIfEmpty(el: HTMLElement | null) {
  window.setTimeout(() => {
    if (!el) return;
    const creative = el.querySelector("iframe, ins, img, div[id^='container-'] > *");
    if (!creative) el.classList.add("is-empty");
  }, 6000);
}

function injectScript(src: string, attrs: Record<string, string> = {}) {
  const s = document.createElement("script");
  s.src = src;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.body.appendChild(s);
  return s;
}

// Banner scripts share one global atOptions, so two banner units on the
// same page must load strictly one after another — otherwise the second
// unit overwrites atOptions before the first script has read it, and the
// first slot renders the wrong creative (or nothing). Each queued banner
// resolves on load, on error, or after an 8s timeout, so a blocked first
// script never stalls the second one.
let bannerQueue: Promise<void> = Promise.resolve();

function queueBannerAd(slot: HTMLElement | null, key: string, width: number, height: number) {
  bannerQueue = bannerQueue.then(
    () =>
      new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (!done) {
            done = true;
            resolve();
          }
        };
        window.atOptions = { key, format: "iframe", height, width, params: {} };
        const s = document.createElement("script");
        s.src = `https://bauval.org/22/${key}`;
        s.onload = finish;
        s.onerror = finish;
        window.setTimeout(finish, 8000);
        if (slot) slot.appendChild(s);
        else document.body.appendChild(s);
      })
  );
  return bannerQueue;
}

/**
 * Popunders must not load until the visit popup is dismissed — otherwise
 * their document-level click listener catches the popup's Close click and
 * opens a popunder tab instead of the Smartlink (2026-12-03). Runs fn
 * immediately if the popup was already dismissed in this session (flag in
 * sessionStorage), otherwise waits for the "grt-popup-dismissed" event the
 * popup dispatches on close. If sessionStorage is unavailable, loads at
 * once (same fallback as the popup itself).
 */
function whenPopupDismissed(fn: () => void) {
  try {
    if (window.sessionStorage.getItem("grt-popup-dismissed")) {
      fn();
      return;
    }
  } catch {
    fn();
    return;
  }
  window.addEventListener("grt-popup-dismissed", fn, { once: true });
}

/** 468x60 banner, centred, with a small "Advertisement" label. */
export function BannerAd() {
  const slotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    collapseIfEmpty(slot);
    if (window.__grtBannerLoaded) return;
    window.__grtBannerLoaded = true;
    queueBannerAd(slot, "88e6bdd1bc7d0811fca7b3511176f168", 468, 60);
  }, []);

  return (
    <div className="ad-slot ad-banner" ref={slotRef} aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
    </div>
  );
}

/**
 * 300x250 banner (dashboard unit 300x250_1, key
 * 7a519c267ccb8598701f1f30c8f8868c). Rendered just above the native slot so
 * the page carries a second standard-size banner. Loads through the same
 * banner queue as the 468x60, so the shared atOptions can never be
 * overwritten mid-load.
 *
 * NOTE: the Social Bar unit (SocialBar_1) is NOT added separately — its
 * dashboard code is the same /14/ script the popunder already loads on
 * every page, so a second injection would only double-load that script.
 */
export function BannerAd300() {
  const slotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    collapseIfEmpty(slot);
    if (window.__grtBanner300Loaded) return;
    window.__grtBanner300Loaded = true;
    queueBannerAd(slot, "7a519c267ccb8598701f1f30c8f8868c", 300, 250);
  }, []);

  return (
    <div className="ad-slot ad-banner" ref={slotRef} aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
    </div>
  );
}

/**
 * 728x90 leaderboard (dashboard unit 728x90_1, key
 * 038f14030aaa003587c02d8675a56b9b). Rendered at the very top of the page,
 * above the 468x60. Desktop-only: on screens narrower than 768px it
 * renders nothing and never loads the script, so the 728px creative can
 * never overflow a phone layout.
 */
export function BannerAd728() {
  const slotRef = useRef<HTMLDivElement>(null);
  const [tooNarrow, setTooNarrow] = useState(false);

  useEffect(() => {
    const slot = slotRef.current;
    collapseIfEmpty(slot);
    if (window.innerWidth < 768) {
      setTooNarrow(true);
      return;
    }
    if (window.__grtBanner728Loaded) return;
    window.__grtBanner728Loaded = true;
    queueBannerAd(slot, "038f14030aaa003587c02d8675a56b9b", 728, 90);
  }, []);

  if (tooNarrow) return null;

  return (
    <div className="ad-slot ad-banner" ref={slotRef} aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
    </div>
  );
}

/** 320x50 mobile banner (dashboard unit 320x50_1, key d0d0882b7efa3aac7fbe7c21f1d1d1bf). */
export function BannerAd320() {
  const slotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    collapseIfEmpty(slot);
    if (window.__grtBanner320Loaded) return;
    window.__grtBanner320Loaded = true;
    queueBannerAd(slot, "d0d0882b7efa3aac7fbe7c21f1d1d1bf", 320, 50);
  }, []);

  return (
    <div className="ad-slot ad-banner" ref={slotRef} aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
    </div>
  );
}

/** 160x300 skyscraper (dashboard unit 160x300_1, key fae5ea3b17219dc49787ee640dfa720a). */
export function BannerAd160x300() {
  const slotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    collapseIfEmpty(slot);
    if (window.__grtBanner160x300Loaded) return;
    window.__grtBanner160x300Loaded = true;
    queueBannerAd(slot, "fae5ea3b17219dc49787ee640dfa720a", 160, 300);
  }, []);

  return (
    <div className="ad-slot ad-banner" ref={slotRef} aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
    </div>
  );
}

/** 160x600 skyscraper (dashboard unit 160x600_1, key 9fd8ae3bcfc3010589d707780c93b5df). */
export function BannerAd160x600() {
  const slotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    collapseIfEmpty(slot);
    if (window.__grtBanner160x600Loaded) return;
    window.__grtBanner160x600Loaded = true;
    queueBannerAd(slot, "9fd8ae3bcfc3010589d707780c93b5df", 160, 600);
  }, []);

  return (
    <div className="ad-slot ad-banner" ref={slotRef} aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
    </div>
  );
}

/** Native widget rendered by the /21/ script into its container div. */
export function NativeAd() {
  const slotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    collapseIfEmpty(slot);
    if (window.__grtNativeLoaded) return;
    window.__grtNativeLoaded = true;
    injectScript("https://bauval.org/21/ebc48671e17727bc189dbe14dac598f9", {
      async: "async",
      "data-cfasync": "false",
    });
  }, []);

  return (
    <div className="ad-slot ad-native" ref={slotRef} aria-label="Advertisement">
      <span className="ad-label">Advertisement</span>
      <div id="container-ebc48671e17727bc189dbe14dac598f9"></div>
    </div>
  );
}

/**
 * Popunder (bauval /14/). Renders nothing; loads the global script once.
 * NOTE: this opens an extra tab/window for the visitor — the part the user
 * was warned about on the Filmyzilla page (2026-11-17) as the irritating
 * bit. It is included because the user pasted this exact script for .live
 * on 2026-11-17; removing it is one line in app/layout.tsx.
 */
export function PopunderScript() {
  useEffect(() => {
    if (window.__grtPopunderLoaded) return;
    window.__grtPopunderLoaded = true;
    injectScript("https://bauval.org/14/b6804afc41312a391c5ed90150d91353", {
      "data-cfasync": "false",
    });
  }, []);
  return null;
}

/**
 * Popunder (abscloud.org /1/). Renders nothing; loads the global script
 * once. Added 2026-11-18 at the user's request — same as the bauval
 * popunder above, it opens an extra tab/window for the visitor. Rendered
 * in the root layout (app/layout.tsx) so it loads on every page, including
 * new pages, by default. Removing it is one line in app/layout.tsx.
 */
export function AbsCloudPopunderScript() {
  useEffect(() => {
    if (window.__grtAbsCloudPopunderLoaded) return;
    window.__grtAbsCloudPopunderLoaded = true;
    injectScript("https://abscloud.org/1/a392cde5015f6a2edc12f27398234b84", {
      "data-cfasync": "false",
    });
  }, []);
  return null;
}

/**
 * Popunder (araplhn.org /4/). Renders nothing; loads the global script
 * once. Added 2026-11-18 at the user's request — the user confirmed this
 * is their ad network's link ("add ka link ha"). Same popunder behaviour
 * as the bauval/abscloud ones above: it opens an extra tab/window for the
 * visitor. Rendered in the root layout (app/layout.tsx) so it loads on
 * every page, including new pages, by default. Removing it is one line in
 * app/layout.tsx.
 */
export function AraplhnPopunderScript() {
  useEffect(() => {
    if (window.__grtAraplhnPopunderLoaded) return;
    window.__grtAraplhnPopunderLoaded = true;
    injectScript("https://araplhn.org/4/4a19618a8f1b7630a1a0a9d9d4e635f7", {
      "data-cfasync": "false",
    });
  }, []);
  return null;
}
