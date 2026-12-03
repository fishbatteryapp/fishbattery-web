// Internal usage stats page: reads GET /v1/analytics/summary with the admin key.
(function () {
  "use strict";

  var KEY_STORAGE = "fishbattery.adminApiKey"; // shared with the admin dashboard
  var $ = function (id) {
    return document.getElementById(id);
  };
  var ui = {
    key: $("statsKey"),
    source: $("statsSource"),
    days: $("statsDays"),
    load: $("statsLoad"),
    notice: $("statsNotice"),
    visitors: $("statsVisitors"),
    views: $("statsViews"),
    viewsLabel: $("statsViewsLabel"),
    events: $("statsEvents"),
    chart: $("statsChart"),
    tooltip: $("statsTooltip"),
    dailyRows: $("statsDailyRows"),
    dailyViewsHead: $("statsDailyViewsHead"),
    lists: $("statsLists")
  };
  var number = new Intl.NumberFormat("en");
  var lastSeries = null;

  var LISTS = {
    web: [
      ["pages", "Top pages"],
      ["referrers", "Referrers"],
      ["utmSources", "Campaigns (utm_source)"],
      ["countries", "Countries"],
      ["devices", "Devices"],
      ["browsers", "Browsers"],
      ["os", "Operating systems"],
      ["events", "Events"]
    ],
    launcher: [
      ["events", "Events"],
      ["appVersions", "Launcher versions"],
      ["os", "Operating systems"],
      ["countries", "Countries"]
    ]
  };

  function plural(count, one, many) {
    return number.format(count) + " " + (count === 1 ? one : many);
  }

  function viewSingular() {
    return ui.viewsLabel.textContent === "Pageviews" ? "pageview" : "launcher open";
  }

  function setNotice(text) {
    ui.notice.textContent = text;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderList(title, rows) {
    var card = el("article", "card stats-list");
    card.appendChild(el("h2", "", title));
    if (!rows || !rows.length) {
      card.appendChild(el("p", "hint", "No data yet."));
      return card;
    }
    var max = rows[0].visitors || 1;
    var table = el("table", "stats-table");
    var head = el("tr");
    ["", "Visitors", "Events"].forEach(function (h) {
      head.appendChild(el("th", "", h));
    });
    table.appendChild(el("thead")).appendChild(head);
    var body = el("tbody");
    rows.forEach(function (row) {
      var tr = el("tr");
      var name = el("td", "stats-key");
      var bar = el("span", "stats-bar");
      bar.style.width = Math.max(2, Math.round((row.visitors / max) * 100)) + "%";
      name.append(bar, el("span", "stats-key-text", String(row.key)));
      tr.append(name, el("td", "stats-num", number.format(row.visitors)), el("td", "stats-num", number.format(row.events)));
      body.appendChild(tr);
    });
    table.appendChild(body);
    card.appendChild(table);
    return card;
  }

  // Fills in missing days so the chart has one bar per day of the range.
  function fullRange(daily, days) {
    var byDay = {};
    daily.forEach(function (d) {
      byDay[d.day] = d;
    });
    var out = [];
    var today = new Date();
    for (var i = days - 1; i >= 0; i -= 1) {
      var date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
      var key = date.toISOString().slice(0, 10);
      out.push(byDay[key] || { day: key, visitors: 0, views: 0, events: 0 });
    }
    return out;
  }

  function renderChart(series) {
    var NS = "http://www.w3.org/2000/svg";
    // Drawn at the container's real width so labels stay readable on phones.
    var width = Math.max(300, Math.round(ui.chart.clientWidth || 720));
    var height = width < 500 ? 200 : 220;
    var pad = { top: 12, right: 8, bottom: 24, left: 40 };
    var plotW = width - pad.left - pad.right;
    var plotH = height - pad.top - pad.bottom;
    var max = Math.max.apply(null, series.map(function (d) { return d.visitors; }).concat([1]));
    // Four gridlines at a 1/2/5 step, so tick labels are whole, distinct numbers.
    var rawStep = max / 4;
    var magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    var tickStep = Math.max(1, [1, 2, 5, 10].map(function (m) { return m * magnitude; }).filter(function (v) { return v >= rawStep; })[0]);
    var niceMax = tickStep * 4;
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.setAttribute("class", "stats-svg");

    function line(x1, y1, x2, y2, cls) {
      var l = document.createElementNS(NS, "line");
      l.setAttribute("x1", x1);
      l.setAttribute("y1", y1);
      l.setAttribute("x2", x2);
      l.setAttribute("y2", y2);
      l.setAttribute("class", cls);
      svg.appendChild(l);
    }
    function text(x, y, value, anchor) {
      var t = document.createElementNS(NS, "text");
      t.setAttribute("x", x);
      t.setAttribute("y", y);
      t.setAttribute("text-anchor", anchor);
      t.setAttribute("class", "stats-axis");
      t.textContent = value;
      svg.appendChild(t);
    }

    for (var g = 0; g <= 4; g += 1) {
      var gy = pad.top + plotH - (plotH * g) / 4;
      line(pad.left, gy, width - pad.right, gy, g === 0 ? "stats-baseline" : "stats-grid");
      text(pad.left - 6, gy + 4, number.format(tickStep * g), "end");
    }

    var step = plotW / series.length;
    var barW = Math.max(1, step - 2); // 2px gap between bars
    series.forEach(function (d, i) {
      var h = (d.visitors / niceMax) * plotH;
      var x = pad.left + i * step + 1;
      if (h > 0) {
        var r = Math.min(4, barW / 2, h);
        var y = pad.top + plotH - h;
        // Rounded top, square base on the baseline.
        var path = document.createElementNS(NS, "path");
        path.setAttribute(
          "d",
          "M" + x + "," + (pad.top + plotH) +
            "V" + (y + r) +
            "Q" + x + "," + y + " " + (x + r) + "," + y +
            "H" + (x + barW - r) +
            "Q" + (x + barW) + "," + y + " " + (x + barW) + "," + (y + r) +
            "V" + (pad.top + plotH) + "Z"
        );
        path.setAttribute("class", "stats-bar-mark");
        svg.appendChild(path);
      }
      // Full-height hit target, wider than the bar.
      var hit = document.createElementNS(NS, "rect");
      hit.setAttribute("x", pad.left + i * step);
      hit.setAttribute("y", pad.top);
      hit.setAttribute("width", step);
      hit.setAttribute("height", plotH);
      hit.setAttribute("class", "stats-hit");
      hit.addEventListener("mouseenter", function () {
        ui.tooltip.hidden = false;
        ui.tooltip.textContent = "";
        ui.tooltip.append(
          el("strong", "", d.day),
          el("span", "", plural(d.visitors, "visitor", "visitors")),
          el("span", "", plural(d.views, viewSingular(), ui.viewsLabel.textContent.toLowerCase()))
        );
        var box = ui.chart.getBoundingClientRect();
        var scale = box.width / width;
        var left = (pad.left + i * step + step / 2) * scale;
        ui.tooltip.style.left = Math.min(Math.max(left, 70), box.width - 70) + "px";
      });
      hit.addEventListener("mouseleave", function () {
        ui.tooltip.hidden = true;
      });
      svg.appendChild(hit);
    });

    var labelEvery = Math.ceil(series.length / (width < 500 ? 4 : 6));
    series.forEach(function (d, i) {
      if (i % labelEvery !== 0 && i !== series.length - 1) return;
      if (i === series.length - 1 && i % labelEvery !== 0 && i % labelEvery < labelEvery / 2) return;
      text(pad.left + i * step + step / 2, height - 6, d.day.slice(5), "middle");
    });

    ui.chart.textContent = "";
    ui.chart.appendChild(svg);
    ui.chart.setAttribute(
      "aria-label",
      "Visitors per day, " + series[0].day + " to " + series[series.length - 1].day + ", peak " + number.format(max)
    );
  }

  function render(data) {
    var launcher = data.source === "launcher";
    var viewsLabel = launcher ? "Launcher opens" : "Pageviews";
    ui.viewsLabel.textContent = viewsLabel;
    ui.dailyViewsHead.textContent = viewsLabel;
    ui.visitors.textContent = number.format(data.totals.visitors || 0);
    ui.views.textContent = number.format(data.totals.views || 0);
    ui.events.textContent = number.format(data.totals.events || 0);

    var series = fullRange(data.daily || [], data.days);
    lastSeries = series;
    renderChart(series);
    ui.dailyRows.textContent = "";
    series
      .slice()
      .reverse()
      .forEach(function (d) {
        var tr = el("tr");
        tr.append(
          el("td", "", d.day),
          el("td", "stats-num", number.format(d.visitors)),
          el("td", "stats-num", number.format(d.views)),
          el("td", "stats-num", number.format(d.events))
        );
        ui.dailyRows.appendChild(tr);
      });

    ui.lists.textContent = "";
    LISTS[data.source].forEach(function (entry) {
      ui.lists.appendChild(renderList(entry[1], data[entry[0]]));
    });
  }

  async function load() {
    var key = String(ui.key.value || "").trim();
    if (!key) {
      setNotice("Enter your admin key to load the numbers.");
      return;
    }
    try {
      localStorage.setItem(KEY_STORAGE, key);
    } catch (e) {
      // Not remembered; still works for this visit.
    }
    setNotice("Loading…");
    var query = "?source=" + encodeURIComponent(ui.source.value) + "&days=" + encodeURIComponent(ui.days.value);
    var bases = window.FishbatteryConfig.getApiBases();
    var lastError = "Couldn't reach the API.";
    for (var i = 0; i < bases.length; i += 1) {
      try {
        var res = await fetch(bases[i] + "/v1/analytics/summary" + query, { headers: { "x-admin-key": key } });
        if (res.status === 401 || res.status === 503) {
          setNotice(res.status === 401 ? "That admin key was rejected." : "The admin key isn't configured on the API.");
          return;
        }
        if (!res.ok) throw new Error("HTTP " + res.status);
        window.FishbatteryConfig.rememberApiBase(bases[i]);
        render(await res.json());
        setNotice("Updated " + new Date().toLocaleTimeString() + ".");
        return;
      } catch (error) {
        lastError = "Couldn't load stats (" + (error && error.message ? error.message : "network error") + ").";
      }
    }
    setNotice(lastError);
  }

  try {
    ui.key.value = localStorage.getItem(KEY_STORAGE) || "";
  } catch (e) {
    // Storage unavailable.
  }
  ui.load.addEventListener("click", load);
  ui.source.addEventListener("change", load);
  ui.days.addEventListener("change", load);
  ui.key.addEventListener("keydown", function (event) {
    if (event.key === "Enter") load();
  });
  var resizeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      if (lastSeries) renderChart(lastSeries);
    }, 150);
  });
  if (ui.key.value) load();
})();
