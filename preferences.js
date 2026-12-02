(() => {
  if (location.pathname !== "/chat" && location.pathname !== "/chat/") return;

  const defaults = {
    enabled: true, videoCards: true, imageTexts: true, previewMedia: true, autoVoiceText: true, decoyChats: true, textStickers: true, previewStickers: true, shortNames: false,
  };
  const storageKey = (name) => "dcw:" + name;
  const keys = Object.keys(defaults).map(storageKey);
  const friendPrefix = "dcw:friendName:";
  const validId = (id) => typeof id === "string" && /^[a-z0-9:_-]{1,100}$/i.test(id);

  function publish(value) {
    const settings = {};
    for (const [name, initial] of Object.entries(defaults)) {
      const stored = value[storageKey(name)];
      settings[name] = typeof stored === "boolean" ? stored : initial;
    }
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
})();
