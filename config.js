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

  // The visitor's country (ISO code like "DK"), for showing prices in their currency. Taken from
  // the time zone, which follows where the device is, then from the browser language's region.
  // Nothing is sent anywhere but the country code itself.
  var ZONE_COUNTRY = {
    "Europe/Copenhagen": "DK", "Atlantic/Faroe": "FO", "America/Nuuk": "GL", "America/Godthab": "GL",
    "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Helsinki": "FI", "Atlantic/Reykjavik": "IS",
    "Europe/Berlin": "DE", "Europe/Busingen": "DE", "Europe/Vienna": "AT", "Europe/Zurich": "CH",
    "Europe/Vaduz": "LI", "Europe/Paris": "FR", "Europe/Brussels": "BE", "Europe/Amsterdam": "NL",
    "Europe/Luxembourg": "LU", "Europe/Madrid": "ES", "Atlantic/Canary": "ES", "Africa/Ceuta": "ES",
    "Europe/Lisbon": "PT", "Atlantic/Madeira": "PT", "Atlantic/Azores": "PT", "Europe/Rome": "IT",
    "Europe/Malta": "MT", "Europe/Athens": "GR", "Europe/Dublin": "IE", "Europe/London": "GB",
    "Europe/Isle_of_Man": "IM", "Europe/Jersey": "JE", "Europe/Guernsey": "GG", "Europe/Warsaw": "PL",
    "Europe/Prague": "CZ", "Europe/Bratislava": "SK", "Europe/Budapest": "HU", "Europe/Bucharest": "RO",
    "Europe/Sofia": "BG", "Europe/Zagreb": "HR", "Europe/Ljubljana": "SI", "Europe/Belgrade": "RS",
    "Europe/Podgorica": "ME", "Europe/Tallinn": "EE", "Europe/Riga": "LV", "Europe/Vilnius": "LT",
    "Europe/Kyiv": "UA", "Europe/Kiev": "UA", "Europe/Istanbul": "TR", "Europe/Monaco": "MC",
    "Europe/Andorra": "AD", "Europe/San_Marino": "SM", "Europe/Vatican": "VA", "Asia/Nicosia": "CY",
    "Europe/Nicosia": "CY", "Asia/Famagusta": "CY",
    "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US",
    "America/Phoenix": "US", "America/Anchorage": "US", "America/Detroit": "US", "America/Boise": "US",
    "Pacific/Honolulu": "US", "America/Puerto_Rico": "PR", "America/Toronto": "CA", "America/Vancouver": "CA",
    "America/Edmonton": "CA", "America/Winnipeg": "CA", "America/Halifax": "CA", "America/St_Johns": "CA",
    "America/Regina": "CA", "America/Montreal": "CA", "America/Mexico_City": "MX", "America/Tijuana": "MX",
    "America/Monterrey": "MX", "America/Cancun": "MX", "America/Sao_Paulo": "BR", "America/Bahia": "BR",
    "America/Fortaleza": "BR", "America/Recife": "BR", "America/Manaus": "BR", "America/Belem": "BR",
    "America/Buenos_Aires": "AR", "America/Santiago": "CL", "America/Bogota": "CO", "America/Lima": "PE",
    "Pacific/Auckland": "NZ", "Asia/Tokyo": "JP", "Asia/Seoul": "KR", "Asia/Shanghai": "CN",
    "Asia/Hong_Kong": "HK", "Asia/Taipei": "TW", "Asia/Singapore": "SG", "Asia/Kuala_Lumpur": "MY",
    "Asia/Kuching": "MY", "Asia/Bangkok": "TH", "Asia/Jakarta": "ID", "Asia/Makassar": "ID",
    "Asia/Jayapura": "ID", "Asia/Pontianak": "ID", "Asia/Manila": "PH", "Asia/Ho_Chi_Minh": "VN",
    "Asia/Saigon": "VN", "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Jerusalem": "IL",
    "Asia/Tel_Aviv": "IL", "Asia/Dubai": "AE", "Asia/Riyadh": "SA", "Africa/Johannesburg": "ZA"
  };
  var ZONE_PREFIX_COUNTRY = [
    ["America/Indiana/", "US"], ["America/Kentucky/", "US"], ["America/North_Dakota/", "US"],
    ["America/Argentina/", "AR"], ["Australia/", "AU"]
  ];

  function visitorCountry() {
    var zone = "";
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {
      zone = "";
    }
    if (ZONE_COUNTRY[zone]) return ZONE_COUNTRY[zone];
    for (var i = 0; i < ZONE_PREFIX_COUNTRY.length; i += 1) {
      if (zone.indexOf(ZONE_PREFIX_COUNTRY[i][0]) === 0) return ZONE_PREFIX_COUNTRY[i][1];
    }
    var langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    for (var j = 0; j < langs.length; j += 1) {
      var region = String(langs[j] || "").split(/[-_]/)[1] || "";
      if (/^[A-Za-z]{2}$/.test(region)) return region.toUpperCase();
    }
    return "";
  }

  window.FishbatteryConfig = Object.freeze({
    apiBase: API_BASE,
    apiBases: apiBases,
    isLocalDev: isLocalDev,
    getApiBases: getApiBases,
    primaryApiBase: primaryApiBase,
    rememberApiBase: rememberApiBase,
    visitorCountry: visitorCountry
  });
})();
