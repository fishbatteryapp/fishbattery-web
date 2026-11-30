// Site-wide configuration, loaded before every other script.
//
// The Fishbattery API address lives here and nowhere else: to move the site to another API
// host (for example https://api.fishbattery.app), change API_BASE below. That host must list
// this site's origin in the API's CORS_ORIGIN setting.
(function () {
  "use strict";

  var API_BASE = "https://fishbattery-auth-api-production.up.railway.app";
  var LOCAL_API_BASE = "http://localhost:3000";
  var RESOLVED_KEY = "fishbattery.apiBaseResolved";

  var host = window.location.hostname;
  var isLocalDev = host === "localhost" || host === "127.0.0.1";
  // During local development a locally running API is tried as a fallback.
  var apiBases = Object.freeze(isLocalDev ? [API_BASE, LOCAL_API_BASE] : [API_BASE]);

  function readResolved() {
    try {
      return (localStorage.getItem(RESOLVED_KEY) || "").trim();
    } catch (e) {
      return "";
    }
  }

  // API bases to try, the one that last answered first.
  function getApiBases() {
    var resolved = readResolved();
    var out = [];
    if (resolved && apiBases.indexOf(resolved) !== -1) out.push(resolved);
    for (var i = 0; i < apiBases.length; i += 1) {
      if (out.indexOf(apiBases[i]) === -1) out.push(apiBases[i]);
    }
    return out;
  }

  // The base to use when there is no time to fail over (e.g. a logout beacon).
  function primaryApiBase() {
    return getApiBases()[0];
  }

  function rememberApiBase(base) {
    if (apiBases.indexOf(base) === -1) return;
    try {
      localStorage.setItem(RESOLVED_KEY, base);
    } catch (e) {
      // Storage can be unavailable (private mode); failover still works without it.
    }
  }

  window.FishbatteryConfig = Object.freeze({
    apiBase: API_BASE,
    apiBases: apiBases,
    isLocalDev: isLocalDev,
    getApiBases: getApiBases,
    primaryApiBase: primaryApiBase,
    rememberApiBase: rememberApiBase
  });
})();
