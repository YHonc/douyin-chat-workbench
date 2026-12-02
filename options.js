const controls = [...document.querySelectorAll("input[type=checkbox]")];
const storageKey = (input) => "dcw:" + input.name;

async function showSavedSettings() {
  const settings = await chrome.storage.local.get(controls.map(storageKey));
  for (const input of controls) {
    const value = settings[storageKey(input)];
    input.checked = typeof value === "boolean" ? value : input.defaultChecked;
    input.disabled = false;
  }
}

for (const input of controls) {
  input.disabled = true;
  input.addEventListener("change", () => {
    void chrome.storage.local.set({ [storageKey(input)]: input.checked });
  });
}

void showSavedSettings();
