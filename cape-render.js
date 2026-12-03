// Draws the front of a Minecraft cape onto a canvas, for the cape gallery and public profiles.
//
// A cape texture is 64x32 (or a multiple of it, for HD capes); the front panel is the 10x16 area
// at (1, 1). Old 22x17 textures use the same layout. The texture is drawn with smoothing off so
// pixels stay sharp. Drawing a cross-origin image is fine here: the canvas is only displayed,
// never read back.
(function () {
  "use strict";

  var FRONT = { x: 1, y: 1, w: 10, h: 16 };

  function unitFor(img) {
    var width = img.naturalWidth || img.width;
    var height = img.naturalHeight || img.height;
    if (!width || !height) return 0;
    // 22x17 legacy textures have a 22-pixel layout; everything else is laid out on 64 columns.
    if (width % 22 === 0 && height % 17 === 0 && width / 22 === height / 17) return width / 22;
    return width / 64;
  }

  function drawFront(canvas, img) {
    var unit = unitFor(img);
    if (!unit) return false;
    var ctx = canvas.getContext("2d");
    if (!ctx) return false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    // Fit the 10:16 panel inside the canvas, centred.
    var scale = Math.min(canvas.width / FRONT.w, canvas.height / FRONT.h);
    var dw = FRONT.w * scale;
    var dh = FRONT.h * scale;
    ctx.drawImage(
      img,
      FRONT.x * unit,
      FRONT.y * unit,
      FRONT.w * unit,
      FRONT.h * unit,
      (canvas.width - dw) / 2,
      (canvas.height - dh) / 2,
      dw,
      dh
    );
    return true;
  }

  function isSafeImageUrl(url) {
    return /^https:\/\//i.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(url);
  }

  // Builds the visual for a cape: its preview image when the catalog has one, otherwise the
  // front panel cut from the texture. Returns an element; it shows a placeholder until loaded
  // and if loading fails.
  function capeVisual(cape, label) {
    var wrap = document.createElement("div");
    wrap.className = "cape-visual";
    var name = String(label || (cape && cape.name) || "Cape");
    var previewUrl = String((cape && cape.previewUrl) || "").trim();
    var textureUrl = String((cape && (cape.textureUrl || cape.downloadUrl)) || "").trim();

    function placeholder() {
      wrap.textContent = "";
      wrap.classList.add("cape-visual-empty");
      wrap.setAttribute("role", "img");
      wrap.setAttribute("aria-label", name + " (preview unavailable)");
    }

    function fromTexture() {
      if (!textureUrl || !isSafeImageUrl(textureUrl)) return placeholder();
      var canvas = document.createElement("canvas");
      canvas.width = 120;
      canvas.height = 192;
      canvas.className = "cape-canvas";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", name);
      var img = new Image();
      img.decoding = "async";
      img.onload = function () {
        if (drawFront(canvas, img)) {
          wrap.textContent = "";
          wrap.appendChild(canvas);
        } else {
          placeholder();
        }
      };
      img.onerror = placeholder;
      img.src = textureUrl;
    }

    if (previewUrl && isSafeImageUrl(previewUrl)) {
      var img = document.createElement("img");
      img.className = "cape-preview-img";
      img.alt = name;
      img.loading = "lazy";
      img.decoding = "async";
      img.onerror = function () {
        img.remove();
        fromTexture();
      };
      img.src = previewUrl;
      wrap.appendChild(img);
    } else {
      fromTexture();
    }
    return wrap;
  }

  function tierLabel(tier) {
    var t = String(tier || "free").toLowerCase();
    if (t === "founder") return "Founder";
    if (t === "premium") return "Premium";
    if (t === "referral") return "Referral";
    if (t === "beta") return "Beta";
    return "Free";
  }

  window.FishbatteryCapes = Object.freeze({
    capeVisual: capeVisual,
    drawFront: drawFront,
    tierLabel: tierLabel
  });
})();
