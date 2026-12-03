// Public profile page renderer.
// Input: the profile id from ?u=... (fetched from the API). Who the player is (name, plan,
// avatar) and their cape come from the API's account data, not from what the launcher published.
// Old ?p=... snapshot links are no longer rendered: anyone could put any name or badge in one.


function getApiBases() {
  return window.FishbatteryConfig.getApiBases();
}

async function requestPublicProfile(shareId) {
  let lastError = new Error("Profile lookup failed");
  for (const base of getApiBases()) {
    try {
      const res = await fetch(`${base}/v1/profile/public/${encodeURIComponent(String(shareId || "").trim())}`);
      if (!res.ok) {
        if (res.status === 404) return null;
        const text = await res.text();
        throw new Error(text || `Profile API ${res.status}`);
      }
      const payload = await res.json();
      localStorage.setItem("fishbattery.apiBaseResolved", base);
      return payload;
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }
  throw lastError;
}

function text(el, value) {
  if (!el) return;
  el.textContent = String(value ?? "");
}

function initialsFor(name) {
  const cleaned = String(name || "").trim();
  if (!cleaned) return "FP";
  return cleaned
    .split(/\s+/)
    .map((part) => part[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatTierLabel(tierRaw) {
  const tier = String(tierRaw || "free").trim().toLowerCase();
  if (tier === "founder") return "Founder";
  if (tier === "premium") return "Premium";
  return "Free";
}

function render() {
  const params = new URLSearchParams(window.location.search);
  const shareId = String(params.get("u") || params.get("id") || "").trim();
  const missing = document.getElementById("profileMissing");
  const root = document.getElementById("profileRoot");

  const renderPayload = (payload, updatedAt) => {
    if (!payload || typeof payload !== "object") {
      if (missing) missing.style.display = "";
      if (root) root.style.display = "none";
      return;
    }
    if (missing) missing.style.display = "none";
    if (root) root.style.display = "grid";

    const name = payload.player?.displayName || "Fishbattery Player";
    const tier = formatTierLabel(payload.player?.tier);
    const sharedAt = Number(updatedAt) || Date.parse(payload.generatedAt || "") || 0;
    const memberSince = Number(payload.player?.memberSince) || 0;
    const meta = [];
    if (sharedAt) meta.push(`Shared ${new Date(sharedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}`);
    if (memberSince) meta.push(`member since ${new Date(memberSince).toLocaleDateString(undefined, { year: "numeric", month: "long" })}`);

    document.title = `${name} - Fishbattery profile`;
    text(document.getElementById("profileName"), name);
    text(document.getElementById("profileMeta"), meta.join(", "));
    text(document.getElementById("profileTierBadge"), tier);

    const capeCard = document.getElementById("profileCapeCard");
    const capeVisualRoot = document.getElementById("profileCapeVisual");
    const cape = payload.cape && typeof payload.cape === "object" ? payload.cape : null;
    if (capeCard && capeVisualRoot) {
      capeVisualRoot.textContent = "";
      if (cape && window.FishbatteryCapes) {
        capeVisualRoot.appendChild(window.FishbatteryCapes.capeVisual(cape));
        text(document.getElementById("profileCapeName"), cape.name || "Fishbattery cape");
        capeCard.hidden = false;
      } else {
        capeCard.hidden = true;
      }
    }

    const avatarUrl = String(payload.player?.avatarUrl || "").trim();
    const avatar = document.getElementById("profileAvatar");
    const avatarFallback = document.getElementById("profileAvatarFallback");
    if (avatar && avatarFallback) {
      if (avatarUrl) {
        avatar.src = avatarUrl;
        avatar.classList.remove("hidden");
        avatarFallback.classList.add("hidden");
      } else {
        avatar.removeAttribute("src");
        avatar.classList.add("hidden");
        avatarFallback.classList.remove("hidden");
        avatarFallback.textContent = initialsFor(name);
      }
    }

    const stats = [
      ["Playtime", payload.totals?.playtime ?? "0m"],
      ["Installed mods", payload.totals?.installedMods ?? 0],
      ["Instances", payload.totals?.instances ?? 0],
      ["Sessions", payload.totals?.sessions ?? 0],
      ["Active preset", payload.activePreset ?? "None"],
      [
        "Hardware",
        `${payload.hardware?.cpuCores ?? "?"} cores / ${payload.hardware?.ram ?? "?"} RAM / GPU ${payload.hardware?.gpu ?? "Detected"}`
      ]
    ];

    const statsRoot = document.getElementById("profileStats");
    if (statsRoot) {
      statsRoot.innerHTML = "";
      for (const [label, value] of stats) {
        const card = document.createElement("article");
        card.className = "profile-stat-card";

        const h = document.createElement("h3");
        h.className = "profile-stat-label";
        h.textContent = String(label);

        const p = document.createElement("p");
        p.className = "profile-stat-value";
        p.textContent = String(value);

        card.append(h, p);
        statsRoot.appendChild(card);
      }
    }

    const bm = payload.benchmark;
    text(
      document.getElementById("profileBenchmark"),
      bm && bm.avgFps != null
        ? `${bm.avgFps} FPS avg` +
            (bm.low1Fps != null ? ` / ${bm.low1Fps} 1% low` : "") +
            (bm.profile ? ` (${bm.profile})` : "") +
            (bm.instanceName ? ` on ${bm.instanceName}` : "")
        : "No benchmark data was shared for this profile."
    );

    const setupsRoot = document.getElementById("profileSetups");
    if (setupsRoot) {
      setupsRoot.innerHTML = "";
      const setups = Array.isArray(payload.setups) ? payload.setups : [];

      if (!setups.length) {
        const empty = document.createElement("p");
        empty.className = "hint";
        empty.textContent = "No setups shared.";
        setupsRoot.appendChild(empty);
      } else {
        for (const setup of setups) {
          const card = document.createElement("article");
          card.className = "profile-setup-card";

          const title = document.createElement("h3");
          title.className = "profile-setup-title";
          title.textContent = `${setup.name || "Instance"} (${setup.version || "unknown"} ${setup.loader || "loader"})`;

          const meta = document.createElement("p");
          meta.className = "profile-setup-meta";
          meta.textContent =
            `${setup.installedMods ?? 0} mods | ${setup.playtime ?? "0m"} | ${setup.preset || "None"}` +
            (setup.benchmarkFps != null ? ` | ${setup.benchmarkFps} FPS` : "");

          card.append(title, meta);
          setupsRoot.appendChild(card);
        }
      }
    }
  };

  if (shareId) {
    requestPublicProfile(shareId)
      .then((response) => {
        renderPayload(response?.payload, response?.updatedAt);
      })
      .catch(() => {
        if (missing) missing.style.display = "";
        if (root) root.style.display = "none";
      });
    return;
  }

  if (missing) missing.style.display = "";
  if (root) root.style.display = "none";
}

render();
