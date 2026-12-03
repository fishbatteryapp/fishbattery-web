// Cape gallery: lists the public launcher cape catalog (GET /v1/capes/launcher/public).
(function () {
  "use strict";

  var grid = document.getElementById("capeGrid");
  var status = document.getElementById("capeStatus");

  function setStatus(message) {
    if (!status) return;
    status.textContent = message || "";
    status.hidden = !message;
  }

  async function fetchCatalog() {
    var lastError = new Error("Cape catalog unavailable");
    var bases = window.FishbatteryConfig.getApiBases();
    for (var i = 0; i < bases.length; i += 1) {
      try {
        var res = await fetch(bases[i] + "/v1/capes/launcher/public");
        if (!res.ok) throw new Error("Cape catalog " + res.status);
        var data = await res.json();
        window.FishbatteryConfig.rememberApiBase(bases[i]);
        return Array.isArray(data && data.items) ? data.items : [];
      } catch (error) {
        lastError = error;
      }
    }
    throw lastError;
  }

  function card(cape) {
    var tier = window.FishbatteryCapes.tierLabel(cape.tier);
    var article = document.createElement("article");
    article.className = "cape-card";
    article.dataset.tier = tier.toLowerCase();

    var visual = window.FishbatteryCapes.capeVisual(cape);

    var name = document.createElement("h3");
    name.className = "cape-card-name";
    name.textContent = String(cape.name || cape.id || "Cape");

    var badge = document.createElement("span");
    badge.className = "cape-tier cape-tier-" + tier.toLowerCase();
    badge.textContent = tier === "Founder" ? "Premium" : tier;

    article.append(visual, name, badge);
    return article;
  }

  async function render() {
    if (!grid) return;
    setStatus("Loading capes…");
    try {
      var items = await fetchCatalog();
      grid.textContent = "";
      if (!items.length) {
        setStatus("No capes are available right now. Check back soon.");
        return;
      }
      // Free capes first, then Premium, then the earned ones (inviting friends, beta testing);
      // the catalog's own order within each group.
      var order = { free: 0, premium: 1, referral: 2, beta: 3 };
      items
        .map(function (item, index) {
          return { item: item, index: index };
        })
        .sort(function (a, b) {
          var ta = order[String(a.item.tier || "free").toLowerCase()] || 0;
          var tb = order[String(b.item.tier || "free").toLowerCase()] || 0;
          return ta - tb || a.index - b.index;
        })
        .forEach(function (entry) {
          grid.appendChild(card(entry.item));
        });
      var free = items.filter(function (i) {
        return String(i.tier || "free").toLowerCase() === "free";
      }).length;
      var count = document.getElementById("capeCount");
      if (count) {
        count.textContent =
          items.length + (items.length === 1 ? " cape" : " capes") + ", " + free + " free for everyone.";
      }
      setStatus("");
    } catch (error) {
      setStatus("Couldn't load the cape catalog. Please try again in a moment.");
    }
  }

  render();
})();
