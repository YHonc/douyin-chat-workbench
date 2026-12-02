(() => {
  if (location.pathname !== "/chat" && location.pathname !== "/chat/") return;

  const defaults = {
    enabled: true, videoCards: true, imageTexts: true, previewMedia: true, autoVoiceText: true, decoyChats: true, textStickers: true, previewStickers: true, shortNames: false,
  };
  const storageKey = (name) => "dcw:" + name;
  const keys = Object.keys(defaults).map(storageKey);
  const friendPrefix = "dcw:friendName:";
  const validId = (id) => typeof id === "string" && /^[a-z0-9:_-]{1,100}$/i.test(id);
  const WORKBENCH_TITLE = "聊天工作台";
  const WORKBENCH_ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
    + '<rect width="64" height="64" rx="16" fill="#5B4D96"/>'
    + '<path d="M16 17h32v22H31l-9 8v-8h-6z" fill="#F8F6FF"/>'
    + '<path d="M23 25h18m-18 6h12" stroke="#5B4D96" stroke-width="3" stroke-linecap="round"/>'
    + '</svg>';
  const WORKBENCH_FAVICON = "data:image/svg+xml," + encodeURIComponent(WORKBENCH_ICON);

  let enabledState = true;
  let originalTitle = "";
  let splashRemoved = false;
  let splashTimer = 0;

  function applyTabAppearance(active) {
    if (active) {
      if (document.title && document.title !== WORKBENCH_TITLE) originalTitle = document.title;
      if (document.title !== WORKBENCH_TITLE) document.title = WORKBENCH_TITLE;
      const head = document.head || document.documentElement;
      if (!head) return;
      const icons = head.querySelectorAll("link[rel*='icon']");
      if (icons.length > 0) {
        for (const link of icons) {
          if (link.href !== WORKBENCH_FAVICON) {
            if (!link.dataset.dcwOrigHref && link.getAttribute("href")) {
              link.dataset.dcwOrigHref = link.getAttribute("href");
            }
            link.setAttribute("type", "image/svg+xml");
            link.setAttribute("href", WORKBENCH_FAVICON);
          }
        }
      } else if (!head.querySelector("link[data-dcw-favicon]")) {
        const link = document.createElement("link");
        link.rel = "icon";
        link.type = "image/svg+xml";
        link.dataset.dcwFavicon = "1";
        link.href = WORKBENCH_FAVICON;
        head.append(link);
      }
    } else {
      if (document.title === WORKBENCH_TITLE && originalTitle) document.title = originalTitle;
      const head = document.head || document.documentElement;
      if (!head) return;
      for (const link of head.querySelectorAll("link[data-dcw-favicon]")) link.remove();
      for (const link of head.querySelectorAll("link[data-dcw-orig-href]")) {
        link.setAttribute("href", link.dataset.dcwOrigHref);
        link.removeAttribute("type");
        delete link.dataset.dcwOrigHref;
      }
    }
  }

  function removeBootSplash() {
    if (splashRemoved) return;
    splashRemoved = true;
    if (splashTimer) {
      clearTimeout(splashTimer);
      splashTimer = 0;
    }
    const splash = document.getElementById("dcw-boot-splash");
    if (splash) {
      splash.classList.add("dcw-boot-fade");
      window.setTimeout(() => {
        splash.remove();
        document.documentElement.removeAttribute("data-dcw-booting");
      }, 180);
    } else {
      document.documentElement.removeAttribute("data-dcw-booting");
    }
  }

  function mountBootSplash() {
    document.documentElement.setAttribute("data-dcw-booting", "");
    const attach = () => {
      if (splashRemoved || !enabledState || document.getElementById("dcw-boot-splash")) return;
      const host = document.body || document.documentElement;
      if (!host) return;
      const splash = document.createElement("div");
      splash.id = "dcw-boot-splash";
      splash.setAttribute("aria-label", "聊天工作台加载中");
      splash.innerHTML = '<div class="dcw-boot-box">'
        + '<div class="dcw-boot-logo">' + WORKBENCH_ICON + '</div>'
        + '<div class="dcw-boot-name">' + WORKBENCH_TITLE + '</div>'
        + '<div class="dcw-boot-bar"><span class="dcw-boot-bar-fill"></span></div>'
        + '</div>';
      host.append(splash);
    };
    attach();
    if (!document.body) {
      document.addEventListener("DOMContentLoaded", attach, { once: true });
    }
    splashTimer = window.setTimeout(removeBootSplash, 8000);
  }

  mountBootSplash();
  applyTabAppearance(true);

  const headObserver = new MutationObserver(() => {
    if (enabledState) applyTabAppearance(true);
  });
  headObserver.observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  document.addEventListener("dcw:ready", () => removeBootSplash());

  function publish(value) {
    const settings = {};
    for (const [name, initial] of Object.entries(defaults)) {
      const stored = value[storageKey(name)];
      settings[name] = typeof stored === "boolean" ? stored : initial;
    }
    enabledState = settings.enabled;
    applyTabAppearance(enabledState);
    if (!enabledState) removeBootSplash();
    document.dispatchEvent(new CustomEvent("dcw:preferences", { detail: JSON.stringify(settings) }));
  }

  async function publishSaved() {
    publish(await chrome.storage.local.get(keys));
  }

  async function publishFriendNames() {
    const stored = await chrome.storage.local.get(null);
    const names = Object.entries(stored)
      .filter(([key, name]) => key.startsWith(friendPrefix) && validId(key.slice(friendPrefix.length))
        && typeof name === "string" && name.length <= 40)
      .map(([key, name]) => [key.slice(friendPrefix.length), name]);
    document.dispatchEvent(new CustomEvent("dcw:friend-names", { detail: JSON.stringify(names) }));
  }

  document.addEventListener("dcw:read-preferences", () => {
    void publishSaved();
    void publishFriendNames();
  });
  document.addEventListener("dcw:save-preference", async ({ detail }) => {
    if (typeof detail !== "string" || detail.length > 160) return;
    let change;
    try {
      change = JSON.parse(detail);
    } catch {
      return;
    }
    if (!Object.hasOwn(defaults, change?.name) || typeof change.value !== "boolean") return;
    await chrome.storage.local.set({ [storageKey(change.name)]: change.value });
  });
  document.addEventListener("dcw:save-friend-name", async ({ detail }) => {
    if (typeof detail !== "string" || detail.length > 430) return;
    let change;
    try {
      change = JSON.parse(detail);
    } catch {
      return;
    }
    if (!validId(change?.id) || typeof change.name !== "string" || change.name.length > 40) return;
    const key = friendPrefix + change.id;
    const name = change.name.trim();
    if (name) await chrome.storage.local.set({ [key]: name });
    else await chrome.storage.local.remove(key);
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (keys.some((key) => key in changes)) void publishSaved();
    if (Object.keys(changes).some((key) => key.startsWith(friendPrefix))) void publishFriendNames();
  });

  void publishSaved();
})();
