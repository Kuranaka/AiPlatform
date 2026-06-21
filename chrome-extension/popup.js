const defaultSettings = {
  appUrl: "http://localhost:3000",
  apiKey: "",
};

function normalizeAppUrl(value) {
  return (value || defaultSettings.appUrl).replace(/\/$/, "");
}

async function settings() {
  const syncSettings = await chrome.storage.sync.get({ appUrl: defaultSettings.appUrl });
  const localSettings = await chrome.storage.local.get({ apiKey: defaultSettings.apiKey });
  return { ...defaultSettings, ...syncSettings, ...localSettings };
}

async function openApp(hash) {
  const current = await settings();
  await chrome.tabs.create({ url: `${normalizeAppUrl(current.appUrl)}/${hash || ""}` });
}

async function currentSelection() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return "";
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => window.getSelection()?.toString().trim() || "",
  });
  return result || "";
}

async function refreshSelection() {
  const selection = await currentSelection();
  document.querySelector("#selection").value = selection;
  await chrome.storage.session.set({ selectedText: selection });
}

async function loadReports() {
  const list = document.querySelector("#reports");
  list.innerHTML = "<li>取得中...</li>";
  const current = await settings();
  if (!current.apiKey) {
    list.innerHTML = "<li>設定画面でAPIキーを登録してください。</li>";
    return;
  }

  try {
    const response = await fetch(`${normalizeAppUrl(current.appUrl)}/api/external/reports?limit=5`, {
      headers: { Authorization: `Bearer ${current.apiKey}` },
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      throw new Error(data.message || `HTTP ${response.status}`);
    }
    list.innerHTML = "";
    for (const report of data.reports || []) {
      const item = document.createElement("li");
      const link = document.createElement("button");
      link.className = "link";
      link.textContent = report.title;
      link.addEventListener("click", () => openApp(report.shareUrl));
      item.append(link);
      list.append(item);
    }
    if (!list.children.length) {
      list.innerHTML = "<li>共有レポートはありません。</li>";
    }
  } catch (error) {
    list.innerHTML = `<li>取得できませんでした: ${error.message}</li>`;
  }
}

document.querySelectorAll("[data-open]").forEach((button) => {
  button.addEventListener("click", () => openApp(button.dataset.open));
});

document.querySelector("#refreshSelection").addEventListener("click", refreshSelection);
document.querySelector("#copySelection").addEventListener("click", async () => {
  const value = document.querySelector("#selection").value;
  if (value) await navigator.clipboard.writeText(value);
});
document.querySelector("#openCreativeReview").addEventListener("click", async () => {
  await refreshSelection();
  await openApp("#creative-reviews");
});
document.querySelector("#loadReports").addEventListener("click", loadReports);
document.querySelector("#openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());

refreshSelection();
