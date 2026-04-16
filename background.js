// background.js

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.set({
    enabled: true,
    pauseOnTabSwitch: true,
    pauseOnMinimize: true,
    mediaTypes: {
      video: true,
      audio: true
    },
    whitelist: []
  });
});

// Handle window focus changes (Minimizing/Switching App)
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  const settings = await chrome.storage.sync.get(['enabled', 'pauseOnMinimize', 'whitelist']);
  if (!settings.enabled || !settings.pauseOnMinimize) return;

  const isLostFocus = windowId === chrome.windows.WINDOW_ID_NONE;

  const tabs = await chrome.tabs.query({ audible: true });
  
  for (const tab of tabs) {
    const url = new URL(tab.url || '');
    const isWhitelisted = settings.whitelist.some(domain => url.hostname.includes(domain));
    
    if (isWhitelisted) continue;

    if (isLostFocus) {
      // Browser minimized or focus lost to another application
      chrome.tabs.sendMessage(tab.id, { action: 'pause', reason: 'window_blur' }).catch(err => {
        console.debug('Tab not ready:', tab.id);
      });
    } else {
      // Check if this tab is the active one in the now-focused window
      const [activeTab] = await chrome.tabs.query({ active: true, windowId: windowId });
      if (activeTab && activeTab.id === tab.id) {
        chrome.tabs.sendMessage(tab.id, { action: 'resume', reason: 'window_focus' }).catch(err => {
          console.debug('Tab not ready:', tab.id);
        });
      }
    }
  }
});

// Tab switching logic
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  const settings = await chrome.storage.sync.get(['enabled', 'pauseOnTabSwitch', 'whitelist']);
  if (!settings.enabled || !settings.pauseOnTabSwitch) return;

  // Pause other tabs
  const tabs = await chrome.tabs.query({ audible: true });
  for (const tab of tabs) {
    if (tab.id === activeInfo.tabId) {
      chrome.tabs.sendMessage(tab.id, { action: 'resume', reason: 'tab_activated' });
    } else {
      const url = new URL(tab.url || '');
      const isWhitelisted = settings.whitelist.some(domain => url.hostname.includes(domain));
      if (!isWhitelisted) {
        chrome.tabs.sendMessage(tab.id, { action: 'pause', reason: 'tab_deactivated' });
      }
    }
  }
});

// Handle 'one audio at a time' globally and suggestions
chrome.runtime.onMessage.addListener(async (message, sender) => {
  if (message.action === 'mediaStartedPlaying') {
    const settings = await chrome.storage.sync.get(['enabled', 'whitelist']);
    if (!settings.enabled) return;

    const currentTab = sender.tab;
    const url = new URL(currentTab.url || '');
    const domain = url.hostname.replace('www.', '');
    const isWhitelisted = settings.whitelist.some(d => domain.includes(d));

    // Pause other tabs
    const tabs = await chrome.tabs.query({ audible: true });
    for (const tab of tabs) {
      if (tab.id !== currentTab.id) {
        const tabUrl = new URL(tab.url || '');
        const tabWhitelisted = settings.whitelist.some(d => tabUrl.hostname.includes(d));
        if (!tabWhitelisted) {
          chrome.tabs.sendMessage(tab.id, { action: 'pause', reason: 'greedy_focus' });
        }
      }
    }

    // Suggest whitelisting if not already whitelisted
    if (!isWhitelisted && domain) {
      suggestWhitelist(domain);
    }
  }
});

// Cache to prevent notification fatigue
const suggestedDomains = new Set();

function suggestWhitelist(domain) {
  if (suggestedDomains.has(domain)) return;
  
  suggestedDomains.add(domain);
  
  chrome.notifications.create(`whitelist-${domain}`, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: 'New Media Detected',
    message: `Would you like to keep ${domain} playing even when minimized?`,
    buttons: [{ title: 'Always Allow (Whitelist)' }, { title: 'No thanks' }],
    priority: 1
  });
}

// Handle notification button clicks
chrome.notifications.onButtonClicked.addListener(async (notificationId, buttonIndex) => {
  if (notificationId.startsWith('whitelist-') && buttonIndex === 0) {
    const domain = notificationId.replace('whitelist-', '');
    const { whitelist } = await chrome.storage.sync.get('whitelist');
    
    if (!whitelist.includes(domain)) {
      const newList = [...whitelist, domain];
      await chrome.storage.sync.set({ whitelist: newList });
      
      // Update the user
      chrome.notifications.create('whitelist-success', {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: 'Site Whitelisted',
        message: `${domain} has been added to your whitelist.`
      });
    }
  }
});
