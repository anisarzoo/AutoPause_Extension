// content.js - Robust version using global event capturing

let pausedByExtension = new Set();

const getMediaElements = () => {
  return [...document.querySelectorAll('video, audio')];
};

const pauseMedia = async () => {
  try {
    const settings = await chrome.storage.sync.get(['mediaTypes', 'whitelist', 'enabled']);
    if (!settings.enabled) return;
    
    const hostname = window.location.hostname;
    if (settings.whitelist?.some(domain => hostname.includes(domain))) return;

    const elements = getMediaElements();
    elements.forEach(el => {
      const isVideo = el.tagName === 'VIDEO';
      const isAudio = el.tagName === 'AUDIO';
      
      const shouldPause = (isVideo && settings.mediaTypes?.video) || (isAudio && settings.mediaTypes?.audio);
      
      if (shouldPause && !el.paused) {
        el.pause();
        pausedByExtension.add(el);
      }
    });
  } catch (e) {
    // Ignore context invalidation errors
  }
};

const resumeMedia = async () => {
  try {
    const settings = await chrome.storage.sync.get(['enabled']);
    if (!settings.enabled) return;

    const elements = getMediaElements();
    elements.forEach(el => {
      if (pausedByExtension.has(el)) {
        el.play().catch(() => { /* silent fail for auto-play blocks */ });
        pausedByExtension.delete(el);
      }
    });
  } catch (e) {
    // Ignore context invalidation errors
  }
};

// GLOBAL LISTENERS (Capture phase catches elements added later via AJAX)
document.addEventListener('play', (e) => {
  const el = e.target;
  if (el.tagName === 'VIDEO' || el.tagName === 'AUDIO') {
    // Notify background script
    try {
      chrome.runtime.sendMessage({ action: 'mediaStartedPlaying' });
    } catch (err) {}
    
    // Auto-pause if tab is hidden
    if (document.hidden) {
      pauseMedia();
    }
  }
}, true);

// Visibility change handling
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseMedia();
  } else {
    resumeMedia();
  }
});

// Message listener
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'pause') {
    pauseMedia();
  } else if (message.action === 'resume') {
    resumeMedia();
  }
});

// Initial check for already playing media on page load
setTimeout(pauseMedia, 1000);
