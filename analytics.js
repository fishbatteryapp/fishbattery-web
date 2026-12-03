// Cookieless usage statistics (see the privacy policy, "Usage statistics").
//
// Sends a pageview and a few clicks (downloads, upgrade links, outbound links) to the
// Fishbattery API. Nothing is stored in the browser: no cookies, no local storage, no IDs.
// The API counts unique visitors with a hash that changes every day, and keeps only the page
// path, the referring site, UTM tags and coarse device info.
(function () {
  "use strict";

  var config = window.FishbatteryConfig;
  if (!config || !window.JSON) return;
  var host = window.location.hostname;
  // Preview deployments and saved copies would only skew the numbers.
  if (/\.pages\.dev$/i.test(host) || window.location.protocol === "file:") return;

  var endpoint = config.primaryApiBase() + "/v1/analytics/collect";

  function send(name, extra) {
    var payload = { source: "web", name: name, path: window.location.pathname };
    for (var key in extra) {
      if (Object.prototype.hasOwnProperty.call(extra, key)) payload[key] = extra[key];
    }
    var body = JSON.stringify(payload);
    try {
      // text/plain keeps this a "simple" request: no CORS preflight, and it survives navigation.
      if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: "text/plain" }))) return;
    } catch (e) {
      // Fall through to fetch.
    }
    try {
      fetch(endpoint, {
        method: "POST",
        body: body,
        headers: { "Content-Type": "text/plain" },
        keepalive: true,
        credentials: "omit",
        mode: "cors"
      }).catch(function () {});
    } catch (e) {
      // Statistics must never break the page.
    }
  }

  function pageview() {
    var params = new URLSearchParams(window.location.search);
    send("pageview", {
      referrer: document.referrer || "",
      utm_source: params.get("utm_source") || "",
      utm_medium: params.get("utm_medium") || "",
      utm_campaign: params.get("utm_campaign") || ""
    });
  }

  var PLATFORM_BY_EXT = [
    [/\.(exe|msi)$/i, "windows"],
    [/\.dmg$/i, "macos"],
    [/\.(appimage|deb|rpm)$/i, "linux"]
  ];

  function downloadPlatform(url) {
    if (!/\/releases\/download\//.test(url.pathname) && !/\.(exe|msi|dmg|appimage|deb|rpm)$/i.test(url.pathname)) {
      return "";
    }
    for (var i = 0; i < PLATFORM_BY_EXT.length; i += 1) {
      if (PLATFORM_BY_EXT[i][0].test(url.pathname)) return PLATFORM_BY_EXT[i][1];
    }
    return "other";
  }

  function onClick(event) {
    var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    if (!link) return;
    var url;
    try {
      url = new URL(link.getAttribute("href"), window.location.href);
    } catch (e) {
      return;
    }
    var platform = downloadPlatform(url);
    if (platform) {
      send("download_click", { props: { platform: platform } });
    } else if (url.host === window.location.host && /^\/upgrade(\.html)?$/.test(url.pathname)) {
      send("upgrade_click", {});
    } else if (url.host && url.host !== window.location.host && /^https?:$/.test(url.protocol)) {
      send("outbound_click", { props: { target: url.hostname.replace(/^www\./, "") } });
    }
  }

  document.addEventListener("click", onClick, true);
  pageview();
})();
