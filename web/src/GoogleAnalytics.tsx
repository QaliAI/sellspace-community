import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { getSeoRoute } from "./seo";

const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID ?? "";
const consentKey = "sellspace:google-analytics-consent:v1";
const consentEvent = "sellspace:analytics-consent";
const validId = /^G-[A-Z0-9]+$/.test(measurementId);
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
const readConsent = () => {
  if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return "disabled";
  try { return localStorage.getItem(consentKey) ?? "pending"; } catch { return "disabled"; }
};
const subscribe = (notify: () => void) => {
  window.addEventListener("storage", notify);
  window.addEventListener(consentEvent, notify);
  return () => { window.removeEventListener("storage", notify); window.removeEventListener(consentEvent, notify); };
};
const serverConsent = () => "pending";
function safeReferrer() {
  try { const url = new URL(document.referrer); return url.origin + url.pathname; } catch { return ""; }
}
function initialize() {
  const target = window as AnalyticsWindow;
  target.dataLayer ??= [];
  // gtag.js requires the real `arguments` object on dataLayer; a rest-parameter array is ignored.
  // eslint-disable-next-line prefer-rest-params
  target.gtag ??= function (..._args: unknown[]) { target.dataLayer!.push(arguments); };
  (window as unknown as Record<string, unknown>)["ga-disable-" + measurementId] = false;
  if (!document.getElementById("sellspace-ga4")) {
    target.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    target.gtag("set", "send_page_view", false);
    target.gtag("js", new Date());
    target.gtag("config", measurementId, { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, page_location: location.origin + location.pathname, page_referrer: safeReferrer() });
    const script = document.createElement("script");
    script.id = "sellspace-ga4";
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + measurementId;
    document.head.appendChild(script);
  }
}
const subscribePath = (notify: () => void) => {
  window.addEventListener("popstate", notify);
  window.addEventListener("sellspace:pageview", notify);
  return () => { window.removeEventListener("popstate", notify); window.removeEventListener("sellspace:pageview", notify); };
};
const currentPath = () => location.pathname;
const serverPath = () => "/";
export function GoogleAnalytics() {
  const pathname = useSyncExternalStore(subscribePath, currentPath, serverPath);
  const consent = useSyncExternalStore(subscribe, readConsent, serverConsent);
  const [open, setOpen] = useState(false);
  const lastPage = useRef<string | null>(null);
  const publicPage = ["/", "/demo", "/coworking-revenue-leak-audit"].includes(pathname);
  const allowed = validId && publicPage && consent === "granted";
  useEffect(() => {
    if (!allowed) {
      lastPage.current = null;
      (window as unknown as Record<string, unknown>)["ga-disable-" + measurementId] = true;
      return;
    }
    initialize();
    const target = window as AnalyticsWindow;
    const context = { page_location: location.origin + pathname, page_referrer: safeReferrer(), page_title: getSeoRoute(pathname).title };
    if (lastPage.current !== pathname) {
      lastPage.current = pathname;
      target.gtag?.("event", "page_view", context);
      // Opening the audit page is intent, not a successfully submitted lead.
      if (pathname === "/coworking-revenue-leak-audit") target.gtag?.("event", "audit_started", context);
    }
    const onContact = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a[href^="mailto:"]')) target.gtag?.("event", "contact_email_click", context);
    };
    document.addEventListener("click", onContact);
    return () => document.removeEventListener("click", onContact);
  }, [allowed, pathname]);
  if (!validId || !publicPage || consent === "disabled") return null;
  const choose = (value: "granted" | "denied") => {
    try { localStorage.setItem(consentKey, value); } catch { return; }
    window.dispatchEvent(new Event(consentEvent));
    setOpen(false);
  };
  return <aside aria-label="Analytics privacy choices" style={{ position: "fixed", bottom: 12, right: 12, zIndex: 1000, maxWidth: 380, padding: 14, background: "#fff", color: "#17201b", border: "1px solid #a8b5ad", borderRadius: 10 }}>
    {consent === "pending" || open ? <>
      <p>Allow optional Google Analytics cookies to measure visits and interest in a revenue-leak audit? Form entries are not sent to Google.</p>
      <button type="button" onClick={() => choose("denied")}>Essential only</button>{" "}
      <button type="button" onClick={() => choose("granted")}>Allow analytics</button>
    </> : <button type="button" onClick={() => setOpen(true)}>Privacy choices</button>}
  </aside>;
}
