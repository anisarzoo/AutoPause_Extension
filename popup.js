// popup.js - Minimalist version

document.addEventListener('DOMContentLoaded', async () => {
  const masterSwitch = document.getElementById('master-switch');
  const tabSwitch = document.getElementById('tab-switch');
  const minimizeSwitch = document.getElementById('minimize-switch');
  const videoSwitch = document.getElementById('video-switch');
  const audioSwitch = document.getElementById('audio-switch');
  const sessionContainer = document.getElementById('active-sessions-container');

  // Load current settings
  const settings = await chrome.storage.sync.get([
    'enabled', 
    'pauseOnTabSwitch', 
    'pauseOnMinimize', 
    'mediaTypes', 
    'whitelist'
  ]);

  // Set UI state
  masterSwitch.checked = settings.enabled;
  tabSwitch.checked = settings.pauseOnTabSwitch;
  minimizeSwitch.checked = settings.pauseOnMinimize;
  videoSwitch.checked = settings.mediaTypes.video;
  audioSwitch.checked = settings.mediaTypes.audio;
  
  renderActiveSessions();

  // Event Listeners
  masterSwitch.addEventListener('change', (e) => {
    chrome.storage.sync.set({ enabled: e.target.checked });
  });

  tabSwitch.addEventListener('change', (e) => {
    chrome.storage.sync.set({ pauseOnTabSwitch: e.target.checked });
  });

  minimizeSwitch.addEventListener('change', (e) => {
    chrome.storage.sync.set({ pauseOnMinimize: e.target.checked });
  });

  videoSwitch.addEventListener('change', () => updateMediaSettings());
  audioSwitch.addEventListener('change', () => updateMediaSettings());

  async function updateMediaSettings() {
    const mediaTypes = {
      video: videoSwitch.checked,
      audio: audioSwitch.checked
    };
    await chrome.storage.sync.set({ mediaTypes });
  }

  async function renderActiveSessions() {
    const tabs = await chrome.tabs.query({ audible: true });
    const { whitelist } = await chrome.storage.sync.get('whitelist');
    
    sessionContainer.innerHTML = '';
    
    if (tabs.length === 0) {
      sessionContainer.innerHTML = '<p style="font-size: 11px; color: #71717A; padding: 4px;">No audio sessions</p>';
      return;
    }

    tabs.forEach(tab => {
      const url = new URL(tab.url || '');
      const domain = url.hostname.replace('www.', '');
      const isWhitelisted = whitelist.some(d => domain.includes(d));
      const favicon = tab.favIconUrl || 'icons/icon16.png';
      
      const div = document.createElement('div');
      div.className = 'session-item';
      div.innerHTML = `
        <div class="session-info">
          <img src="${favicon}" class="session-icon" onerror="this.src='icons/icon16.png'">
          <div class="session-name-container">
            <span class="session-name">${domain}</span>
            <span class="session-status">${isWhitelisted ? 'Whitelist Enabled' : 'Auto-Pause Active'}</span>
          </div>
        </div>
        <label class="switch">
          <input type="checkbox" class="session-toggle" data-domain="${domain}" ${isWhitelisted ? '' : 'checked'}>
          <span class="slider"></span>
        </label>
      `;
      sessionContainer.appendChild(div);
    });

    document.querySelectorAll('.session-toggle').forEach(toggle => {
      toggle.addEventListener('change', async (e) => {
        const domain = e.target.getAttribute('data-domain');
        if (e.target.checked) {
          await removeWhitelistItem(domain);
        } else {
          await addWhitelistItem(domain);
        }
      });
    });
  }

  async function addWhitelistItem(item) {
    const { whitelist } = await chrome.storage.sync.get('whitelist');
    if (!whitelist.includes(item)) {
      await chrome.storage.sync.set({ whitelist: [...whitelist, item] });
      renderActiveSessions(); 
    }
  }

  async function removeWhitelistItem(item) {
    const { whitelist } = await chrome.storage.sync.get('whitelist');
    await chrome.storage.sync.set({ whitelist: whitelist.filter(i => i !== item) });
    renderActiveSessions();
  }
});
