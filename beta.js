// Join the beta page: point the download button at the newest beta installer on GitHub.
(async () => {
  const RELEASES = "https://github.com/fishbatteryapp/FishbatteryLauncher/releases";
  const download = document.getElementById("betaDownload");
  const notes = document.getElementById("betaNotes");
  const meta = document.getElementById("betaMeta");
  if (!download || !meta) return;

  const formatDate = (value) => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  };

  try {
    const response = await fetch(
      "https://api.github.com/repos/fishbatteryapp/FishbatteryLauncher/releases?per_page=20",
      { headers: { Accept: "application/vnd.github+json" } }
    );
    if (!response.ok) throw new Error(`GitHub API error: ${response.status}`);
    const releases = await response.json();
    // Newest first. Only releases whose Windows installer is already uploaded count, so a beta
    // that is still building doesn't send people to an empty page.
    const pick = (Array.isArray(releases) ? releases : []).find(
      (r) =>
        r &&
        r.prerelease &&
        !r.draft &&
        Array.isArray(r.assets) &&
        r.assets.some((a) => typeof a.name === "string" && a.name.toLowerCase().endsWith(".exe"))
    );
    if (!pick) {
      meta.textContent = "No beta is out right now. Check the GitHub releases page or Discord for the next one.";
      return;
    }
    const exe = pick.assets.find((a) => a.name.toLowerCase().endsWith(".exe"));
    download.href = exe.browser_download_url;
    if (notes && pick.html_url) notes.href = pick.html_url;
    const date = formatDate(pick.published_at || pick.created_at);
    meta.textContent = `${pick.tag_name}${date ? ` · released ${date}` : ""}`;
  } catch {
    download.href = RELEASES;
    meta.textContent = "Couldn't load the newest beta. The button opens the GitHub releases page instead.";
  }
})();
