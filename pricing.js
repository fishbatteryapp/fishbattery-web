(function initPricingPage() {
  // Pricing page: fills in the live Premium prices and plan limits from GET /v1/billing/plans
  // (read from Stripe by the API). The page is complete without it; if the API can't be
  // reached the prices simply say they're shown at checkout.

  const freePriceEl = document.getElementById("freePrice");
  const priceEl = document.getElementById("premiumPrice");
  const periodEl = document.getElementById("premiumPeriod");
  const noteEl = document.getElementById("premiumNote");
  const ctaEl = document.getElementById("premiumCta");
  const toggleButtons = Array.from(document.querySelectorAll(".pricing-toggle [data-period]"));
  if (!priceEl || !periodEl || !noteEl || !ctaEl) return;

  let period = "monthly";
  let prices = null; // { monthly, yearly } from the API, or null

  // Formats an amount people see (e.g. 49, not 4900) in a currency.
  function formatMoney(value, currency) {
    const code = String(currency || "").toUpperCase();
    try {
      const digits = new Intl.NumberFormat(undefined, { style: "currency", currency: code }).resolvedOptions()
        .maximumFractionDigits;
      // Drop ".00" on whole amounts (e.g. "€40" rather than "€40.00").
      const whole = Number.isInteger(value);
      return new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: code,
        minimumFractionDigits: whole ? 0 : digits,
        maximumFractionDigits: digits
      }).format(value);
    } catch {
      return `${value.toFixed(2)} ${code}`;
    }
  }

  // The API sends `value` (what people see); older API versions only sent `amount` in cents.
  function majorUnits(price) {
    const value = Number(price.value);
    return Number.isFinite(value) ? value : Number(price.amount) / 100;
  }

  function periodLabel(price) {
    const count = Number(price.intervalCount || 1);
    const unit = String(price.interval || "");
    if (count === 1) return `/ ${unit}`;
    return `/ ${count} ${unit}s`;
  }

  function render() {
    toggleButtons.forEach((btn) => {
      const active = btn.dataset.period === period;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    ctaEl.href = `./upgrade.html?plan=${period}`;
    ctaEl.textContent = period === "yearly" ? "Get Premium yearly" : "Get Premium monthly";

    if (!prices) {
      priceEl.textContent = "Premium";
      periodEl.textContent = "";
      return;
    }
    const price = prices[period];
    if (freePriceEl) freePriceEl.textContent = formatMoney(0, price.currency);
    priceEl.textContent = formatMoney(majorUnits(price), price.currency);
    periodEl.textContent = periodLabel(price);

    const monthly = prices.monthly;
    const yearly = prices.yearly;
    const comparable =
      monthly.currency === yearly.currency &&
      monthly.interval === "month" && monthly.intervalCount === 1 &&
      yearly.interval === "year" && yearly.intervalCount === 1;
    if (period === "yearly" && comparable) {
      const perMonth = Math.round((majorUnits(yearly) / 12) * 100) / 100;
      const saving = Math.round((1 - yearly.amount / (monthly.amount * 12)) * 100);
      noteEl.textContent =
        `That's ${formatMoney(perMonth, yearly.currency)} a month` +
        (saving > 0 ? `, ${saving}% less than paying monthly.` : ".");
    } else {
      noteEl.textContent = "Cancel any time. Taxes are calculated at checkout.";
    }
  }

  function setField(name, text) {
    document.querySelectorAll(`[data-plan-field="${name}"]`).forEach((el) => {
      el.textContent = text;
    });
  }

  function gb(value) {
    return `${Number.isInteger(value) ? value : Number(value).toFixed(1)} GB`;
  }

  // Keep the feature lists in step with the API's real limits.
  function applyLimits(plans) {
    const free = plans?.free?.cloudWorlds;
    const premium = plans?.premium?.cloudWorlds;
    if (free) {
      const worlds = free.syncedWorlds === 1 ? "1 world" : `${free.syncedWorlds} worlds`;
      setField("free-worlds", `Cloud sync for ${worlds} (up to ${gb(free.totalStorageGb)})`);
      setField("free-world-count", String(free.syncedWorlds));
      setField("free-storage", gb(free.totalStorageGb));
      setField("free-history", free.previousVersions > 0 ? `Last ${free.previousVersions} versions` : "No");
    }
    if (premium) {
      setField("premium-worlds", `Cloud sync for up to ${premium.syncedWorlds} worlds, ${gb(premium.totalStorageGb)} in total`);
      setField("premium-world-count", String(premium.syncedWorlds));
      setField("premium-storage", `${gb(premium.totalStorageGb)} total, ${gb(premium.perWorldStorageGb)} per world`);
      if (premium.previousVersions > 0) {
        setField(
          "premium-versions",
          `The last ${premium.previousVersions} versions of each synced world, so a bad sync can be undone`
        );
        setField("premium-history", `Last ${premium.previousVersions} versions`);
      }
    }
  }

  function isPrice(value) {
    return (
      value &&
      Number.isFinite(Number(value.amount)) &&
      typeof value.currency === "string" &&
      value.currency.length === 3
    );
  }

  async function loadPlans() {
    for (const base of window.FishbatteryConfig.getApiBases()) {
      try {
        const country = window.FishbatteryConfig.visitorCountry();
        const query = country ? `?country=${encodeURIComponent(country)}` : "";
        const res = await fetch(`${base}/v1/billing/plans${query}`);
        if (!res.ok) continue;
        const data = await res.json();
        window.FishbatteryConfig.rememberApiBase(base);
        return data;
      } catch {
        // try the next base
      }
    }
    return null;
  }

  toggleButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      period = btn.dataset.period === "yearly" ? "yearly" : "monthly";
      render();
    });
  });

  render();
  loadPlans().then((data) => {
    if (data?.plans) applyLimits(data.plans);
    const p = data?.plans?.premium?.prices;
    if (p && isPrice(p.monthly) && isPrice(p.yearly)) {
      prices = { monthly: p.monthly, yearly: p.yearly };
    } else {
      // No API (yet) or no live prices: the price is shown by Stripe at checkout.
      noteEl.textContent =
        data?.checkoutAvailable === false && data?.plans
          ? "Premium checkout isn't open yet."
          : "The price is shown at checkout.";
    }
    render();
  });
})();
