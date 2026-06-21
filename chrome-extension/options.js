const defaults = {
  appUrl: "http://localhost:3000",
  apiKey: "",
};

async function load() {
  const syncSettings = await chrome.storage.sync.get({ appUrl: defaults.appUrl });
  const localSettings = await chrome.storage.local.get({ apiKey: defaults.apiKey });
  document.querySelector("#appUrl").value = syncSettings.appUrl;
  document.querySelector("#apiKey").value = localSettings.apiKey;
}

function originPattern(appUrl) {
  try {
    const url = new URL(appUrl);
    return `${url.origin}/*`;
  } catch {
    return null;
  }
}

async function save() {
  const appUrl = document.querySelector("#appUrl").value.trim().replace(/\/$/, "") || defaults.appUrl;
  const apiKey = document.querySelector("#apiKey").value.trim();
  await chrome.storage.sync.set({ appUrl });
  await chrome.storage.local.set({ apiKey });

  const permissionOrigin = originPattern(appUrl);
  if (permissionOrigin) {
    await chrome.permissions.request({ origins: [permissionOrigin] });
  }

  const status = document.querySelector("#status");
  status.textContent = "保存しました。";
  setTimeout(() => {
    status.textContent = "";
  }, 2500);
}

document.querySelector("#save").addEventListener("click", save);
load();
