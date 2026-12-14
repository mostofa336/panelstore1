(function () {
  var deferredPrompt = null;
  var isInstalled = false;
  var isIOS = /iphone|ipad|ipod/i.test(window.navigator.userAgent || '');

  function checkStandalone() {
    return (
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone === true
    );
  }

  isInstalled = checkStandalone();

  // Register Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
    });
  }

  function injectPwaStyles() {
    if (document.getElementById('lps-pwa-styles')) return;
    var style = document.createElement('style');
    style.id = 'lps-pwa-styles';
    style.textContent = [
      'html, body { overscroll-behavior-y: contain; -webkit-tap-highlight-color: transparent; }',
      '.sticky-footer-container { padding-bottom: env(safe-area-inset-bottom, 0px); }',
      '#lps-install-header-btn { display:inline-flex; align-items:center; gap:6px; background:linear-gradient(135deg,#10B982,#059669); color:#fff; border:none; border-radius:9999px; padding:6px 12px; font-size:11px; font-weight:800; cursor:pointer; box-shadow:0 3px 10px rgba(16,185,130,0.28); white-space:nowrap; transition:transform .15s ease, opacity .15s ease; }',
      '#lps-install-header-btn:hover { transform:translateY(-1px); opacity:0.95; }',
      '#lps-install-banner { position:fixed; left:12px; right:12px; bottom:74px; z-index:99980; max-width:460px; margin:0 auto; background:#FFFFFF; border:1px solid #A7F3D0; border-radius:16px; padding:12px 14px; box-shadow:0 12px 30px rgba(15,23,42,0.16); display:none; align-items:center; justify-content:space-between; gap:10px; }',
      '#lps-offline-pill { position:fixed; left:14px; bottom:76px; z-index:99990; display:none; align-items:center; gap:8px; background:#F59E0B; color:#fff; border-radius:9999px; padding:7px 14px; font-size:12px; font-weight:800; box-shadow:0 6px 18px rgba(245,158,11,0.35); }',
      '#lps-pwa-guide-modal { position:fixed; inset:0; z-index:9999999; background:rgba(15,23,42,0.55); backdrop-filter:blur(4px); display:flex; align-items:center; justify-content:center; padding:16px; }',
      '@media (max-width: 420px) { #lps-install-header-btn span.lps-install-label { display:none; } #lps-install-header-btn { padding:6px 9px; } }',
    ].join('\n');
    document.head.appendChild(style);
  }

  function showInstallGuideModal() {
    var existing = document.getElementById('lps-pwa-guide-modal');
    if (existing) existing.remove();

    var isIframe = false;
    try {
      isIframe = window.self !== window.top;
    } catch (_e) {
      isIframe = true;
    }

    var title = isIOS ? 'Install on iPhone / iPad' : 'Install LEADER PANEL App';
    var stepsHtml = isIOS
      ? '1. নিচে বা উপরে Safari-র <strong>Share</strong> বাটনে ট্যাপ করুন।<br>2. স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।<br>3. উপরের ডানদিকে <strong>Add</strong> চাপুন।'
      : '1. ব্রাউজারের ডানদিকের উপরের মেনু (<strong>⋮</strong>) খুলুন।<br>2. <strong>Install app</strong> অথবা <strong>Add to Home screen</strong> অপশনে ক্লিক করুন।<br>3. ইনস্টল কনফার্ম করলে আপনার ফোনের হোম স্ক্রিনে অ্যাপ আইকন চলে আসবে!';

    var openTabBtn = isIframe
      ? '<a href="' + window.location.origin + '/" target="_blank" rel="noopener noreferrer" style="display:block;text-align:center;background:#10B982;color:#fff;font-weight:800;font-size:13px;padding:10px 14px;border-radius:10px;text-decoration:none;margin-bottom:8px;">OPEN IN FULL BROWSER TO INSTALL</a>'
      : '';

    var modal = document.createElement('div');
    modal.id = 'lps-pwa-guide-modal';
    modal.innerHTML =
      '<div style="background:#fff;border:1px solid #E2E8F0;border-radius:18px;max-width:390px;width:100%;padding:20px;box-shadow:0 20px 50px rgba(15,23,42,0.22);color:#1E293B;">' +
      '<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">' +
      '<img src="/icons/pwa-192x192.png" alt="LEADER PANEL" style="width:48px;height:48px;border-radius:12px;border:1px solid #E2E8F0;">' +
      '<div><div style="font-weight:900;font-size:16px;color:#0F172A;">' + title + '</div>' +
      '<div style="font-size:11px;color:#64748B;">LEADER PANEL SHOP Mobile App</div></div>' +
      '</div>' +
      '<p style="font-size:13px;line-height:1.6;color:#334155;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:12px;margin-bottom:14px;">' + stepsHtml + '</p>' +
      openTabBtn +
      '<button type="button" id="lps-pwa-guide-close" style="width:100%;background:#E2E8F0;color:#1E293B;border:none;border-radius:10px;padding:10px;font-weight:800;font-size:13px;cursor:pointer;">CLOSE</button>' +
      '</div>';

    document.body.appendChild(modal);
    document.getElementById('lps-pwa-guide-close').onclick = function () {
      modal.remove();
    };
    modal.addEventListener('click', function (e) {
      if (e.target === modal) modal.remove();
    });
  }

  async function triggerInstall() {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        var choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          isInstalled = true;
          deferredPrompt = null;
          hideInstallUI();
          return;
        }
      } catch (_e) {}
    }
    showInstallGuideModal();
  }

  function hideInstallUI() {
    var btn = document.getElementById('lps-install-header-btn');
    if (btn) btn.style.display = 'none';
    var banner = document.getElementById('lps-install-banner');
    if (banner) banner.style.display = 'none';
  }

  function mountInstallUI() {
    if (isInstalled || checkStandalone()) return;

    var navRight = document.querySelector('.header nav .relative.flex.items-center');
    if (navRight && !document.getElementById('lps-install-header-btn')) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'lps-install-header-btn';
      btn.title = 'Install LEADER PANEL App';
      btn.innerHTML =
        '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>' +
        '<span class="lps-install-label">Install App</span>';
      btn.addEventListener('click', triggerInstall);
      navRight.insertBefore(btn, navRight.firstChild);
    }
  }

  function showInstallBanner() {
    if (isInstalled || checkStandalone()) return;
    try {
      if (window.sessionStorage.getItem('lps_pwa_banner_dismissed') === '1') return;
    } catch (_e) {}

    var banner = document.getElementById('lps-install-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'lps-install-banner';
      banner.innerHTML =
        '<div style="display:flex;align-items:center;gap:10px;min-width:0;">' +
        '<img src="/icons/pwa-192x192.png" alt="App" style="width:40px;height:40px;border-radius:10px;flex-shrink:0;">' +
        '<div style="min-width:0;">' +
        '<div style="font-weight:900;font-size:13px;color:#0F172A;">LEADER PANEL App</div>' +
        '<div style="font-size:11px;color:#64748B;">হোম স্ক্রিনে অ্যাপ হিসেবে ইনস্টল করুন</div>' +
        '</div></div>' +
        '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
        '<button type="button" id="lps-banner-install-btn" style="background:#10B982;color:#fff;border:none;border-radius:10px;padding:7px 12px;font-size:11px;font-weight:800;cursor:pointer;">INSTALL</button>' +
        '<button type="button" id="lps-banner-close-btn" style="background:#F1F5F9;color:#475569;border:none;border-radius:8px;width:28px;height:28px;font-weight:800;cursor:pointer;">✕</button>' +
        '</div>';
      document.body.appendChild(banner);

      document.getElementById('lps-banner-install-btn').addEventListener('click', triggerInstall);
      document.getElementById('lps-banner-close-btn').addEventListener('click', function () {
        banner.style.display = 'none';
        try {
          window.sessionStorage.setItem('lps_pwa_banner_dismissed', '1');
        } catch (_e) {}
      });
    }
    banner.style.display = 'flex';
  }

  function mountOfflineIndicator() {
    var pill = document.getElementById('lps-offline-pill');
    if (!pill) {
      pill = document.createElement('div');
      pill.id = 'lps-offline-pill';
      pill.innerHTML =
        '<span style="width:8px;height:8px;border-radius:50%;background:#fff;display:inline-block;"></span>' +
        '<span>Offline Mode — Cached data</span>';
      document.body.appendChild(pill);
    }

    function syncOnlineState() {
      pill.style.display = navigator.onLine ? 'none' : 'flex';
    }
    syncOnlineState();
    window.addEventListener('online', syncOnlineState);
    window.addEventListener('offline', syncOnlineState);
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredPrompt = e;
    mountInstallUI();
    showInstallBanner();
  });

  window.addEventListener('appinstalled', function () {
    isInstalled = true;
    deferredPrompt = null;
    hideInstallUI();
  });

  window.lpsTriggerInstall = triggerInstall;

  function init() {
    injectPwaStyles();
    mountInstallUI();
    mountOfflineIndicator();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
