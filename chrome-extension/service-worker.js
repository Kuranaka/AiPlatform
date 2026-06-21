chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "openCreativeReview",
    title: "AI Enablement Cloudで広告表現チェック",
    contexts: ["selection"],
  });
  chrome.contextMenus.create({
    id: "openUsageLog",
    title: "AI Enablement Cloudで利用ログを作成",
    contexts: ["page", "selection"],
  });
});

async function appUrl() {
  const settings = await chrome.storage.sync.get({ appUrl: "http://localhost:3000" });
  return settings.appUrl.replace(/\/$/, "");
}

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.selectionText) {
    await chrome.storage.session.set({ selectedText: info.selectionText });
  }
  const base = await appUrl();
  const hash = info.menuItemId === "openCreativeReview" ? "#creative-reviews" : "#logs";
  await chrome.tabs.create({ url: `${base}/${hash}` });
});
