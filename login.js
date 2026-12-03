(function initLoginPage() {
  // Login page controller.
  // Handles:
  // - Login/register mode switching
  // - Password auth (+ optional 2FA challenge flow)
  // - Google OAuth redirect flow
  // - Session restore/redirect if already authenticated

  // Core form/UI references.
  const emailInput = document.getElementById("email");
  const passwordInput = document.getElementById("password");
  const displayNameInput = document.getElementById("displayName");
  const displayNameField = document.getElementById("displayNameField");
  const confirmPasswordInput = document.getElementById("confirmPassword");
  const confirmPasswordField = document.getElementById("confirmPasswordField");
  const twoFactorInput = document.getElementById("twoFactorCode");
  const twoFactorField = document.getElementById("twoFactorField");
  const statusText = document.getElementById("statusText");
  const authHeading = document.getElementById("authHeading");
  const passwordSubtitle = document.getElementById("passwordSubtitle");
  const modeLoginBtn = document.getElementById("modeLogin");
  const modeRegisterBtn = document.getElementById("modeRegister");
  const submitBtn = document.getElementById("submitAuth");
  const googleAuthBtn = document.getElementById("googleAuth");


  // Where to go after signing in. Pages can send people here with ?next=<page> (e.g. the
  // pricing page sends ?next=upgrade.html?plan=yearly). Only a few same-site pages are
  // allowed, so the parameter can't be used to redirect anywhere else. It is kept in
  // sessionStorage so it survives the Google sign-in round trip.
  const NEXT_STORAGE_KEY = "fishbattery.loginNext";
  const ALLOWED_NEXT = /^(?:upgrade\.html(?:\?plan=(?:monthly|yearly))?|account\.html|affiliate\.html)$/;

  function rememberNextFromQuery() {
    const next = String(new URLSearchParams(window.location.search).get("next") || "").trim().replace(/^\.\//, "");
    if (!ALLOWED_NEXT.test(next)) return;
    try {
      sessionStorage.setItem(NEXT_STORAGE_KEY, next);
    } catch {
      // storage unavailable: fall back to the account page
    }
  }

  function postLoginDestination() {
    let next = "";
    try {
      next = String(sessionStorage.getItem(NEXT_STORAGE_KEY) || "");
      sessionStorage.removeItem(NEXT_STORAGE_KEY);
    } catch {
      next = "";
    }
    return ALLOWED_NEXT.test(next) ? `./${next}` : "./account.html";
  }

  rememberNextFromQuery();

  let mode = "login";
  let pendingTwoFactorChallenge = "";
  const GOOGLE_REDIRECT_STORAGE_KEY = "fishbattery.googleRedirectUri";

  // Small status text helper for user feedback.
  function write(value) {
    statusText.textContent = String(value || "");
  }

  // Toggle between login/register UI states.
  function setMode(nextMode) {
    mode = nextMode;
    const register = mode === "register";
    displayNameField.classList.toggle("hidden", !register);
    confirmPasswordField.classList.toggle("hidden", !register);
    twoFactorField.classList.add("hidden");
    pendingTwoFactorChallenge = "";
    if (twoFactorInput) twoFactorInput.value = "";
    modeLoginBtn.classList.toggle("btn-primary", !register);
    modeRegisterBtn.classList.toggle("btn-primary", register);
    modeLoginBtn.classList.toggle("btn", register);
    modeRegisterBtn.classList.toggle("btn", !register);
    submitBtn.textContent = register ? "Create account" : "Sign in";
    authHeading.textContent = register ? "Create account" : "Sign in";
    passwordSubtitle.textContent = register ? "Or create an account yourself" : "Or use a password";
    write(register ? "Create your account to get started." : "Sign in with your account.");
  }

  // Mode switch buttons.
  modeLoginBtn.addEventListener("click", () => setMode("login"));
  modeRegisterBtn.addEventListener("click", () => setMode("register"));

  // Parse both JSON and plain-text error responses from API.
  async function parseResponse(res) {
    const text = await res.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch {
      // plain text response
    }
    if (!res.ok) {
      const err = new Error(typeof data === "string" ? data : JSON.stringify(data, null, 2));
      err.statusCode = Number(res.status || 0);
      throw err;
    }
    return data;
  }

  function isAuthInvalidError(error) {
    const statusCode = Number(error?.statusCode || 0);
    const message = String(error?.message || error || "").toLowerCase();
    return (
      statusCode === 401 ||
      statusCode === 403 ||
      message.includes("unauthorized") ||
      message.includes("forbidden") ||
      message.includes("token expired") ||
      message.includes("invalid token")
    );
  }

  // Order API bases so previously successful one is tried first.
  function getApiBases() {
    return window.FishbatteryConfig.getApiBases();
  }

  // Network request helper with base failover for connectivity issues.
  async function request(path, init) {
    let lastError = new Error("Request failed");
    for (const base of getApiBases()) {
      try {
        const res = await fetch(`${base}${path}`, init);
        const data = await parseResponse(res);
        localStorage.setItem("fishbattery.apiBaseResolved", base);
        return data;
      } catch (error) {
        const msg = String((error && error.message) || error || "").toLowerCase();
        const isNetworkError =
          msg.includes("failed to fetch") ||
          msg.includes("name_not_resolved") ||
          msg.includes("err_connection_refused") ||
          msg.includes("networkerror");
        if (!isNetworkError) throw (error instanceof Error ? error : new Error(String(error)));
        lastError = error instanceof Error ? error : new Error(String(error));
      }
    }
    throw lastError;
  }

  // Clear stored web auth state.
  function clearSession() {
    localStorage.removeItem("fishbattery.token");
    localStorage.removeItem("fishbattery.account");
  }

  function setAuthToken(nextToken) {
    const value = String(nextToken || "").trim();
    if (!value) return;
    localStorage.setItem("fishbattery.token", value);
  }

  // If token exists and is valid, skip login page and move to account settings.
  async function tryRestoreSession() {
    const token = (localStorage.getItem("fishbattery.token") || "").trim();
    if (!token) return;
    try {
      const data = await request("/v1/auth/session", {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });
      if (data?.accessToken) setAuthToken(data.accessToken);
      if (data?.account) localStorage.setItem("fishbattery.account", JSON.stringify(data.account));
      window.location.href = postLoginDestination();
    } catch (error) {
      if (isAuthInvalidError(error)) clearSession();
    }
  }

  function getConfiguredGoogleRedirectOverride() {
    const query = new URLSearchParams(window.location.search);
    const queryOverride = String(query.get("google_redirect_uri") || "").trim();
    if (queryOverride) return queryOverride;
    return String(localStorage.getItem("fishbattery.googleRedirectUriOverride") || "").trim();
  }

  function getCanonicalRedirectUri() {
    const canonicalLink = document.querySelector('link[rel="canonical"]');
    const href = String(canonicalLink?.getAttribute("href") || "").trim();
    return href || "";
  }

  function normalizeRedirectCandidate(value) {
    const candidate = String(value || "").trim();
    if (!candidate) return "";
    try {
      return new URL(candidate, window.location.origin).toString();
    } catch {
      return "";
    }
  }

  // Build a small set of possible redirect URIs so the client can tolerate
  // minor routing differences between local/dev/static hosting setups.
  function googleRedirectUriCandidates() {
    const current = `${window.location.origin}${window.location.pathname}`;
    const canonical = getCanonicalRedirectUri();
    const override = getConfiguredGoogleRedirectOverride();
    const candidates = [];

    function push(value) {
      const normalized = normalizeRedirectCandidate(value);
      if (normalized && !candidates.includes(normalized)) candidates.push(normalized);
    }

    push(override);
    push(current);
    push(canonical);

    if (/\/login(?:\.html)?$/i.test(window.location.pathname)) {
      push(`${window.location.origin}/login.html`);
      push(`${window.location.origin}/login`);
    }

    return candidates;
  }

  function getStoredGoogleRedirectUri() {
    return String(sessionStorage.getItem(GOOGLE_REDIRECT_STORAGE_KEY) || "").trim();
  }

  function setStoredGoogleRedirectUri(value) {
    const normalized = normalizeRedirectCandidate(value);
    if (!normalized) return;
    sessionStorage.setItem(GOOGLE_REDIRECT_STORAGE_KEY, normalized);
  }

  // Start Google OAuth by requesting start params from API and redirecting.
  async function startGoogleAuth() {
    write("Opening Google sign-in...");
    let lastError = null;
    for (const redirectUri of googleRedirectUriCandidates()) {
      try {
        const startData = await request("/v1/auth/google/desktop/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ redirectUri })
        });
        if (!startData?.authUrl) throw new Error("Could not start Google sign-in");
        setStoredGoogleRedirectUri(redirectUri);
        window.location.href = startData.authUrl;
        return;
      } catch (error) {
        lastError = error;
        const message = String(error?.message || error || "").toLowerCase();
        if (!message.includes("redirecturi")) throw error;
      }
    }
    throw (lastError instanceof Error ? lastError : new Error(String(lastError || "Could not start Google sign-in")));
  }

  // Complete OAuth flow when redirected back with code+state in query string.
  async function completeGoogleAuthFromQuery() {
    const query = new URLSearchParams(window.location.search);
    const code = String(query.get("code") || "").trim();
    const state = String(query.get("state") || "").trim();
    const oauthError = String(query.get("error") || "").trim();
    if (oauthError) {
      write("Google sign-in was canceled or failed.");
      query.delete("error");
      query.delete("error_description");
      // Clean URL after handled error.
      window.history.replaceState({}, "", `${window.location.pathname}?${query.toString()}`.replace(/\?$/, ""));
      return;
    }
    if (!code || !state) return;

    write("Finalizing Google sign-in...");
    const redirectUri = getStoredGoogleRedirectUri() || googleRedirectUriCandidates()[0] || `${window.location.origin}${window.location.pathname}`;
    const data = await request("/v1/auth/google/desktop/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state, code, redirectUri })
    });

    query.delete("code");
    query.delete("state");
    query.delete("scope");
    query.delete("authuser");
    query.delete("prompt");
    query.delete("hd");
    sessionStorage.removeItem(GOOGLE_REDIRECT_STORAGE_KEY);
    window.history.replaceState({}, "", `${window.location.pathname}${query.toString() ? `?${query.toString()}` : ""}`);

    // Accounts with 2FA still need their authenticator code after Google sign-in.
    if (data?.requiresTwoFactor && data?.challengeToken) {
      setMode("login");
      pendingTwoFactorChallenge = String(data.challengeToken);
      twoFactorField.classList.remove("hidden");
      submitBtn.textContent = "Verify code";
      write("Enter your 6-digit authenticator code to finish signing in with Google.");
      twoFactorInput?.focus();
      return;
    }

    if (!data?.accessToken) throw new Error("Google sign-in did not return a session token");
    setAuthToken(data.accessToken);
    if (data.account) localStorage.setItem("fishbattery.account", JSON.stringify(data.account));
    window.location.href = postLoginDestination();
  }

  // Map low-level/server errors to clearer user-facing messages.
  function userErrorMessage(error) {
    const message = error instanceof Error ? error.message : String(error);
    const lower = message.toLowerCase();
    if (lower.includes("already in use")) return "That email or username is already in use.";
    if (lower.includes("invalid credentials")) return "Wrong email or password. Please try again.";
    if (lower.includes("invalid authenticator code")) return "Authenticator code is invalid. Try the latest 6-digit code.";
    if (lower.includes("2fa challenge is invalid or expired")) return "Your 2FA challenge expired. Sign in again.";
    if (lower.includes("failed to fetch") || lower.includes("name_not_resolved") || lower.includes("network")) {
      return "Cannot reach the server right now. Please try again in a minute.";
    }
    if (lower.includes("email address is not verified")) {
      return "Your Google account's email isn't verified yet. Verify it with Google, or sign in with your email and password.";
    }
    if (lower.includes("google auth is not configured")) {
      return "Google sign-in is not configured yet.";
    }
    if (lower.includes("redirecturi")) {
      const attempted = getStoredGoogleRedirectUri() || googleRedirectUriCandidates()[0] || `${window.location.origin}${window.location.pathname}`;
      return `Google sign-in is configured, but this page URL is not on the API allowlist yet: ${attempted}`;
    }
    return "Could not complete authentication right now. Please try again.";
  }

  // Primary submit handler for:
  // - register
  // - login
  // - 2FA verification step
  async function submitAuth() {
    try {
      const email = emailInput.value.trim();
      const password = passwordInput.value;
      const displayName = displayNameInput.value.trim();
      const confirmPassword = confirmPasswordInput.value;
      // The 2FA step (after a password or Google sign-in) only needs the code.
      if (!pendingTwoFactorChallenge && (!email || !password)) {
        write("Please enter your email and password.");
        return;
      }
      if (mode === "register") {
        if (!displayName) {
          write("Please choose a unique username.");
          return;
        }
        if (password !== confirmPassword) {
          write("Passwords do not match.");
          return;
        }
      }
      write(mode === "register" ? "Creating your account..." : "Signing you in...");

      let data;
      if (mode === "register") {
        // Registration path.
        data = await request("/v1/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, displayName })
        });
      } else if (pendingTwoFactorChallenge) {
        // 2FA completion path after challenge was issued.
        const code = String(twoFactorInput?.value || "").replace(/\s+/g, "");
        if (!/^\d{6}$/.test(code)) {
          write("Enter a valid 6-digit authenticator code.");
          return;
        }
        data = await request("/v1/auth/login/2fa", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ challengeToken: pendingTwoFactorChallenge, code })
        });
      } else {
        // First-step login (may return requiresTwoFactor).
        data = await request("/v1/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });
        if (data?.requiresTwoFactor && data?.challengeToken) {
          // Switch UI into 2FA mode while preserving challenge token.
          pendingTwoFactorChallenge = String(data.challengeToken);
          twoFactorField.classList.remove("hidden");
          submitBtn.textContent = "Verify code";
          write("Enter your 6-digit authenticator code to finish signing in.");
          twoFactorInput?.focus();
          return;
        }
      }

      if (!data?.accessToken) throw new Error("Missing session token");
      setAuthToken(data.accessToken);
      if (data.account) localStorage.setItem("fishbattery.account", JSON.stringify(data.account));
      write("Success. Redirecting...");
      window.location.href = postLoginDestination();
    } catch (error) {
      write(userErrorMessage(error));
    }
  }

  // Main submit click.
  submitBtn.addEventListener("click", submitAuth);

  // Enter key shortcut for password login.
  passwordInput.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    if (mode !== "login") return;
    event.preventDefault();
    void submitAuth();
  });

  // Enter key shortcut for 2FA code submit.
  twoFactorInput?.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    if (!pendingTwoFactorChallenge) return;
    event.preventDefault();
    void submitAuth();
  });

  // Google auth button.
  googleAuthBtn.addEventListener("click", async () => {
    try {
      await startGoogleAuth();
    } catch (error) {
      write(userErrorMessage(error));
    }
  });

  // Initial bootstrap:
  // 1) Set mode from query (?mode=register)
  // 2) Complete OAuth if redirect params exist
  // 3) Otherwise try session restore
  const query = new URLSearchParams(window.location.search);
  setMode(query.get("mode") === "register" ? "register" : "login");
  completeGoogleAuthFromQuery()
    .catch((error) => write(userErrorMessage(error)))
    .finally(() => {
      tryRestoreSession();
    });
})();

