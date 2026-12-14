(function () {
  var isSubdir =
    window.location.pathname.indexOf('/topup/') !== -1 ||
    window.location.pathname.indexOf('/page/') !== -1;
  var prefix = isSubdir ? '../' : '';

  function getMemoryToken() {
    return window.__lpsToken || '';
  }

  function setMemoryToken(token) {
    window.__lpsToken = token || '';
  }

  function apiFetch(url, options) {
    var opts = options ? Object.assign({}, options) : {};
    var headers = Object.assign({ 'X-Requested-With': 'XMLHttpRequest' }, opts.headers || {});
    var token = getMemoryToken();
    if (token && !headers['Authorization']) {
      headers['Authorization'] = 'Bearer ' + token;
    }
    opts.headers = headers;
    opts.credentials = 'same-origin';
    return fetch(url, opts);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function configureToastr() {
    if (window.toastr && window.toastr.options) {
      window.toastr.options.positionClass = 'toast-top-center';
      window.toastr.options.timeOut = 4000;
    }
  }

  function showToast(type, msg) {
    configureToastr();
    if (window.toastr && typeof window.toastr[type] === 'function') {
      window.toastr[type](msg);
    }
  }

  function showInlineAlert(form, type, msg) {
    if (!form) return;
    var box = form.querySelector('#lps-form-alert');
    if (!box) {
      box = document.createElement('div');
      box.id = 'lps-form-alert';
      box.style.cssText =
        'padding:10px 12px;border-radius:10px;font-size:13px;font-weight:700;margin-bottom:12px;';
      form.insertBefore(box, form.firstChild);
    }
    if (type === 'error') {
      box.style.background = '#FEF2F2';
      box.style.border = '1px solid #FECACA';
      box.style.color = '#DC2626';
    } else {
      box.style.background = '#ECFDF5';
      box.style.border = '1px solid #A7F3D0';
      box.style.color = '#059669';
    }
    box.textContent = msg;
    box.style.display = 'block';
  }

  function copyText(text, btn) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        showToast('success', 'Key কপি হয়েছে!');
        if (btn) {
          var old = btn.innerText;
          btn.innerText = 'COPIED';
          setTimeout(function () {
            btn.innerText = old;
          }, 1500);
        }
      });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast('success', 'Key কপি হয়েছে!');
    }
  }

  window.lpsCopyText = copyText;
  window.lpsApiFetch = apiFetch;

  function ensureModalStyles() {
    if (document.getElementById('lps-modal-style')) return;
    var style = document.createElement('style');
    style.id = 'lps-modal-style';
    style.textContent = [
      '.lps-modal-backdrop{position:fixed;inset:0;background:rgba(15,23,42,0.55);backdrop-filter:blur(4px);z-index:9999999;display:flex;align-items:center;justify-content:center;padding:16px;}',
      '.lps-modal-card{background:#fff;border:1px solid #E2E8F0;border-radius:18px;max-width:460px;width:100%;padding:22px;box-shadow:0 20px 50px rgba(15,23,42,0.22);color:#1E293B;font-family:inherit;}',
      '.lps-key-row{display:flex;align-items:center;justify-content:space-between;gap:8px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px;padding:10px 12px;margin-bottom:8px;}',
      '.lps-key-code{font-family:monospace;font-weight:800;font-size:13px;color:#0F172A;word-break:break-all;-webkit-user-select:text !important;user-select:text !important;}',
      '.lps-copy-btn{background:#10B982;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-size:11px;font-weight:800;cursor:pointer;flex-shrink:0;}',
      '.lps-copy-btn:hover{background:#059669;}',
    ].join('\n');
    document.head.appendChild(style);
  }

  function showGeneratedKeysModal(order, newBalance) {
    ensureModalStyles();
    var existing = document.getElementById('lps-key-modal');
    if (existing) existing.remove();

    var keysHtml = (order.keys || [])
      .map(function (k, idx) {
        return (
          '<div class="lps-key-row">' +
          '<span class="lps-key-code">' + escapeHtml(k) + '</span>' +
          '<button type="button" class="lps-copy-btn" data-key-idx="' + idx + '">COPY</button>' +
          '</div>'
        );
      })
      .join('');

    var expText = order.expiresAt ? new Date(order.expiresAt).toLocaleString() : '';
    var srcLabel = order.keySource === 'stock' ? 'REAL STOCK KEY' : (order.keySource === 'vendor_api' ? 'VENDOR API KEY' : 'DEMO KEY');
    var wrap = document.createElement('div');
    wrap.id = 'lps-key-modal';
    wrap.className = 'lps-modal-backdrop';
    wrap.innerHTML =
      '<div class="lps-modal-card">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">' +
      '<div style="display:flex;align-items:center;gap:10px;">' +
      '<span style="width:36px;height:36px;border-radius:10px;background:#ECFDF5;color:#10B982;display:inline-flex;align-items:center;justify-content:center;font-size:18px;font-weight:900;">✓</span>' +
      '<div><div style="font-weight:800;font-size:16px;color:#0F172A;">Key Generated!</div>' +
      '<div style="font-size:12px;color:#64748B;">Order #' + escapeHtml(order.id) + ' • ' + srcLabel + '</div></div>' +
      '</div>' +
      '<button type="button" id="lps-close-modal" style="background:#F1F5F9;border:none;width:30px;height:30px;border-radius:8px;font-weight:800;cursor:pointer;color:#475569;">✕</button>' +
      '</div>' +
      '<div style="background:#F8FAFC;border:1px solid #E2E8F0;border-radius:12px;padding:10px 12px;margin-bottom:14px;font-size:12px;">' +
      '<div><strong>Product:</strong> ' + escapeHtml(order.productName) + ' (' + escapeHtml(order.variationLabel) + ' × ' + escapeHtml(order.quantity) + ')</div>' +
      '<div><strong>Paid:</strong> ৳' + escapeHtml(order.totalCost) + ' • <strong>Remaining Balance:</strong> ৳' + escapeHtml(newBalance) + '</div>' +
      (expText ? '<div><strong>Valid Until:</strong> ' + escapeHtml(expText) + '</div>' : '') +
      '</div>' +
      '<div style="font-weight:700;font-size:12px;color:#475569;margin-bottom:8px;">আপনার লাইসেন্স Key:</div>' +
      keysHtml +
      '<div style="display:flex;gap:8px;margin-top:14px;">' +
      '<a href="' + prefix + 'account.html" style="flex:1;text-align:center;background:#10B982;color:#fff;font-weight:800;font-size:13px;padding:10px;border-radius:10px;text-decoration:none;">MY ACCOUNT & KEYS</a>' +
      '<button type="button" id="lps-ok-modal" style="background:#E2E8F0;color:#1E293B;font-weight:700;font-size:13px;padding:10px 14px;border-radius:10px;border:none;cursor:pointer;">CLOSE</button>' +
      '</div>' +
      '</div>';

    document.body.appendChild(wrap);
    wrap.querySelectorAll('.lps-copy-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-key-idx') || '0', 10);
        var keyVal = (order.keys || [])[idx] || '';
        if (keyVal) copyText(keyVal, btn);
      });
    });
    document.getElementById('lps-close-modal').onclick = function () {
      wrap.remove();
    };
    document.getElementById('lps-ok-modal').onclick = function () {
      wrap.remove();
    };
  }

  function showInstantPayModal(variationId, quantity, costText) {
    ensureModalStyles();
    var existing = document.getElementById('lps-instant-modal');
    if (existing) existing.remove();

    var wrap = document.createElement('div');
    wrap.id = 'lps-instant-modal';
    wrap.className = 'lps-modal-backdrop';
    wrap.innerHTML =
      '<div class="lps-modal-card">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
      '<div style="font-weight:800;font-size:16px;color:#0F172A;">Instant Pay (৳' + escapeHtml(costText) + ')</div>' +
      '<button type="button" id="lps-ip-close" style="background:#F1F5F9;border:none;width:30px;height:30px;border-radius:8px;font-weight:800;cursor:pointer;color:#475569;">✕</button>' +
      '</div>' +
      '<p style="font-size:12px;color:#475569;margin-bottom:12px;">আপনার ওয়ালেট ব্যালেন্স দিয়ে তাৎক্ষণিক Key পেতে <strong>Wallet Pay</strong> ব্যবহার করুন। অথবা bKash/Nagad পেমেন্ট করে Transaction ID সাবমিট করুন:</p>' +
      '<input id="lps-trx-input" type="text" placeholder="Enter Transaction ID (e.g. TXN123456)" style="width:100%;padding:10px 12px;border:1px solid #CBD5E1;border-radius:10px;font-size:13px;margin-bottom:12px;outline:none;">' +
      '<div style="display:flex;gap:8px;">' +
      '<button type="button" id="lps-ip-submit" style="flex:1;background:#10B982;color:#fff;font-weight:800;font-size:13px;padding:10px;border-radius:10px;border:none;cursor:pointer;">SUBMIT PAYMENT</button>' +
      '<button type="button" id="lps-ip-wallet" style="background:#ECFDF5;color:#059669;border:1px solid #A7F3D0;font-weight:800;font-size:12px;padding:10px;border-radius:10px;cursor:pointer;">USE WALLET</button>' +
      '</div>' +
      '</div>';

    document.body.appendChild(wrap);
    document.getElementById('lps-ip-close').onclick = function () {
      wrap.remove();
    };
    document.getElementById('lps-ip-wallet').onclick = function () {
      wrap.remove();
      var walletEl = document.getElementById('wallet');
      if (walletEl) walletEl.click();
    };
    document.getElementById('lps-ip-submit').onclick = function () {
      var trx = (document.getElementById('lps-trx-input').value || '').trim();
      if (!trx) {
        showToast('error', 'দয়া করে Transaction ID লিখুন!');
        return;
      }
      apiFetch('/api/orders/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variation_id: variationId,
          quantity: quantity,
          payment_method: 'payment_gateway',
          trx_id: trx,
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          if (data.ok) {
            wrap.remove();
            showToast('success', data.message);
          } else {
            showToast('error', data.error || 'অর্ডার ব্যর্থ হয়েছে');
          }
        })
        .catch(function () {
          showToast('error', 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে');
        });
    };
  }

  function updateAllBalanceText(val) {
    var str = String(val);
    ['wallet_balance', 'header_wallet_balance', 'sidebar_wallet_balance', 'acc-balance'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = str;
    });
  }

  function injectHeaderUserUI(user) {
    var navRight = document.querySelector('.header nav .relative.flex.items-center');
    if (!navRight) return;

    var authLinks = navRight.querySelector('.flex.items-center.gap-2');
    if (authLinks) {
      authLinks.innerHTML =
        '<a href="' + prefix + 'account.html" class="balance-pill rounded-full px-3 py-1.5 text-xs font-extrabold no-underline flex items-center gap-1.5" style="text-decoration:none !important;">' +
        '<span style="color:#10B982;">৳</span> <span id="header_wallet_balance">' + escapeHtml(user.balance) + '</span>' +
        '</a>' +
        '<button type="button" class="profile cursor-pointer bg-transparent border-0 p-0" title="' + escapeHtml(user.name) + '">' +
        '<img src="https://ui-avatars.com/api/?name=' + encodeURIComponent(user.name) + '&size=96&background=10B982&color=fff" alt="Profile" class="profile-img-btn">' +
        '</button>';
    }

    if (!document.getElementById('userMenu')) {
      var menu = document.createElement('div');
      menu.id = 'userMenu';
      menu.className = 'hidden fixed inset-0';
      var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
      var installSidebarHtml = isStandalone
        ? ''
        : '<button type="button" id="lpsSidebarInstallBtn" class="sidebar-link" style="width:calc(100% - 30px);cursor:pointer;text-align:left;"><i class="fas fa-download"></i> Install Mobile App</button>';
      menu.innerHTML =
        '<div class="nav-overlay fixed inset-0"></div>' +
        '<div class="profile-sidebar">' +
        '<div class="sidebar-header">' +
        '<img src="https://ui-avatars.com/api/?name=' + encodeURIComponent(user.name) + '&size=128&background=10B982&color=fff" class="rounded-full mx-auto mb-2" style="width:68px;height:68px;border:3px solid #10B982;">' +
        '<div style="font-weight:800;font-size:16px;color:#1E293B;">' + escapeHtml(user.name) + '</div>' +
        '<div style="font-size:12px;color:#64748B;margin-bottom:8px;">' + escapeHtml(user.email) + '</div>' +
        '<div style="display:inline-block;background:#ECFDF5;border:1px solid #A7F3D0;color:#059669;font-weight:800;font-size:13px;padding:5px 14px;border-radius:999px;">Wallet: ৳<span id="sidebar_wallet_balance">' + escapeHtml(user.balance) + '</span></div>' +
        '</div>' +
        '<div class="sidebar-body">' +
        '<a href="' + prefix + 'index.html" class="sidebar-link"><i class="fas fa-home"></i> Home</a>' +
        '<a href="' + prefix + 'account.html" class="sidebar-link"><i class="fas fa-key"></i> My Account & Keys</a>' +
        installSidebarHtml +
        '<a href="https://t.me/LEADER_SHOP_V1" target="_blank" rel="noopener noreferrer" class="sidebar-link"><i class="fab fa-telegram"></i> Telegram Channel</a>' +
        '<a href="https://t.me/mia_shab" target="_blank" rel="noopener noreferrer" class="sidebar-link"><i class="fas fa-headset"></i> Contact Us (@mia_shab)</a>' +
        '</div>' +
        '<div class="sidebar-footer">' +
        '<button type="button" id="lpsLogoutBtn" style="width:100%;background:#EF4444;color:#fff;font-weight:800;font-size:13px;padding:11px;border-radius:12px;border:none;cursor:pointer;">LOGOUT</button>' +
        '</div>' +
        '</div>';
      document.body.appendChild(menu);

      var overlay = menu.querySelector('.nav-overlay');
      overlay.addEventListener('click', function () {
        menu.classList.add('hidden');
        menu.style.display = 'none';
      });
      var sbInstallBtn = document.getElementById('lpsSidebarInstallBtn');
      if (sbInstallBtn) {
        sbInstallBtn.addEventListener('click', function () {
          menu.classList.add('hidden');
          menu.style.display = 'none';
          if (typeof window.lpsTriggerInstall === 'function') window.lpsTriggerInstall();
        });
      }
      document.getElementById('lpsLogoutBtn').addEventListener('click', function () {
        apiFetch('/api/auth/logout', { method: 'POST' }).then(function () {
          setMemoryToken('');
          window.location.href = prefix + 'index.html';
        });
      });
    }

    var profileBtn = navRight.querySelector('.profile');
    if (profileBtn) {
      profileBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var menuEl = document.getElementById('userMenu');
        if (menuEl) {
          menuEl.classList.remove('hidden');
          menuEl.style.display = 'block';
        }
      });
    }
  }

  function wireCheckoutPage(user) {
    var form = document.getElementById('buyNowForm');
    if (!form) return;

    var balSpan = document.querySelector('.cost_alert_bl');
    if (balSpan) {
      balSpan.innerHTML = '৳ <span id="wallet_balance">' + escapeHtml(user.balance) + '</span>';
    }

    var loginLink = form.querySelector('a[href*="login.html"]');
    if (loginLink && loginLink.parentElement) {
      loginLink.parentElement.innerHTML =
        '<button class="gosizi-btn buy_now_btn" id="buy_now" type="submit"> BUY NOW </button>';
    }

    if (user.balance > 0) {
      var walletCard = document.getElementById('wallet');
      if (walletCard) walletCard.click();
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var variationId = (document.getElementById('variation_id') || {}).value || '';
      var quantity = parseInt((document.getElementById('quantity') || {}).value || '1', 10) || 1;
      var paymentMethod = (document.getElementById('payment_method') || {}).value || 'wallet';

      if (!variationId) {
        showToast('warning', 'দয়া করে একটি প্যাকেজ সিলেক্ট করুন!');
        var btn0 = document.getElementById('buy_now');
        if (btn0) btn0.disabled = false;
        return;
      }

      if (paymentMethod === 'payment_gateway') {
        var btn1 = document.getElementById('buy_now');
        if (btn1) btn1.disabled = false;
        var totalCostText = (document.getElementById('total_cost') || {}).textContent || '0';
        showInstantPayModal(variationId, quantity, totalCostText);
        return;
      }

      var buyBtn = document.getElementById('buy_now');
      if (buyBtn) buyBtn.disabled = true;

      apiFetch('/api/orders/buy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variation_id: variationId,
          quantity: quantity,
          payment_method: 'wallet',
        }),
      })
        .then(function (r) {
          return r.json().then(function (d) {
            return { ok: r.ok, data: d };
          });
        })
        .then(function (res) {
          if (buyBtn) buyBtn.disabled = false;
          if (!res.ok || !res.data.ok) {
            showToast('error', res.data.error || 'অর্ডার সম্পন্ন করা যায়নি');
            return;
          }
          var newBal = res.data.newBalance;
          updateAllBalanceText(newBal);
          if (window.lpsFirebase) {
            apiFetch('/api/orders/recent')
              .then(function (r2) { return r2.json(); })
              .then(function (d2) {
                if (d2 && Array.isArray(d2.orders)) {
                  window.lpsFirebase.syncRecentOrders(d2.orders);
                }
              })
              .catch(function () {});
          }

          showToast('success', res.data.message);
          showGeneratedKeysModal(res.data.order, newBal);
        })
        .catch(function () {
          if (buyBtn) buyBtn.disabled = false;
          showToast('error', 'সার্ভারের সাথে সংযোগ সমস্যা হয়েছে');
        });
    });
  }

  function wireAuthForms() {
    var googleLinks = document.querySelectorAll('a[href="#google-auth"]');
    googleLinks.forEach(function (link) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        showToast('info', 'ইমেইল ও পাসওয়ার্ড দিয়ে রেজিস্টার বা লগইন করুন (৳5 বোনাস পেতে)।');
      });
    });

    // Show error query parameter if redirected from native POST
    try {
      var qp = new URLSearchParams(window.location.search);
      var qErr = qp.get('error');
      if (qErr) {
        var anyForm = document.querySelector('form');
        if (anyForm) showInlineAlert(anyForm, 'error', qErr);
        showToast('error', qErr);
      }
    } catch (_e) {}

    // Login Form
    var loginForm = document.querySelector('form[action*="login"]');
    if (loginForm) {
      loginForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var submitBtn = loginForm.querySelector('button[type="submit"]');
        var oldText = submitBtn ? submitBtn.textContent : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Logging in...';
        }
        var email = (loginForm.querySelector('input[name="email"]') || {}).value || '';
        var password = (loginForm.querySelector('input[name="password"]') || {}).value || '';
        apiFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email, password: password }),
        })
          .then(function (r) {
            return r.json().then(function (d) {
              return { ok: r.ok, data: d };
            });
          })
          .then(function (res) {
            if (!res.ok || !res.data.ok) {
              if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = oldText;
              }
              var msg = res.data.error || 'লগইন ব্যর্থ হয়েছে';
              showInlineAlert(loginForm, 'error', msg);
              showToast('error', msg);
              return;
            }
            if (res.data.token) setMemoryToken(res.data.token);
            showInlineAlert(loginForm, 'success', res.data.message);
            showToast('success', res.data.message);
            setTimeout(function () {
              window.location.href = prefix + 'index.html';
            }, 400);
          })
          .catch(function () {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = oldText;
            }
            showInlineAlert(loginForm, 'error', 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে');
            showToast('error', 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে');
          });
      });
    }

    // Register Form
    var regForm = document.querySelector('form[action*="register"]');
    if (regForm) {
      regForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var submitBtn = regForm.querySelector('button[type="submit"]');
        var oldText = submitBtn ? submitBtn.textContent : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Creating Account...';
        }
        var payload = {
          name: (regForm.querySelector('input[name="name"]') || {}).value || '',
          phone: (regForm.querySelector('input[name="phone"]') || {}).value || '',
          email: (regForm.querySelector('input[name="email"]') || {}).value || '',
          password: (regForm.querySelector('input[name="password"]') || {}).value || '',
          password_confirmation:
            (regForm.querySelector('input[name="password_confirmation"]') || {}).value || '',
        };
        apiFetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
          .then(function (r) {
            return r.json().then(function (d) {
              return { ok: r.ok, data: d };
            });
          })
          .then(function (res) {
            if (!res.ok || !res.data.ok) {
              if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = oldText;
              }
              var msg = res.data.error || 'রেজিস্ট্রেশন ব্যর্থ হয়েছে';
              showInlineAlert(regForm, 'error', msg);
              showToast('error', msg);
              return;
            }
            if (res.data.token) setMemoryToken(res.data.token);
            if (window.lpsFirebase && res.data.user) {
              window.lpsFirebase.syncUser(res.data.user);
            }
            showInlineAlert(regForm, 'success', res.data.message);
            showToast('success', res.data.message);
            setTimeout(function () {
              window.location.href = prefix + 'account.html';
            }, 500);
          })
          .catch(function () {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = oldText;
            }
            showInlineAlert(regForm, 'error', 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে');
            showToast('error', 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে');
          });
      });
    }

    // Forgot Password Form
    var forgotForm = document.querySelector('form[action*="forgot-password"]');
    if (forgotForm) {
      forgotForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var email = (forgotForm.querySelector('input[name="email"]') || {}).value || '';
        apiFetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email }),
        })
          .then(function (r) {
            return r.json();
          })
          .then(function (data) {
            if (data.ok) {
              showInlineAlert(forgotForm, 'success', data.message);
              showToast('success', data.message);
            } else {
              showInlineAlert(forgotForm, 'error', data.error || 'ব্যর্থ হয়েছে');
              showToast('error', data.error || 'ব্যর্থ হয়েছে');
            }
          })
          .catch(function () {
            showInlineAlert(forgotForm, 'error', 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে');
          });
      });
    }
  }

  function hydrateRecentOrders() {
    var container = document.getElementById('recent-orders-list');
    if (!container) return;
    apiFetch('/api/orders/recent')
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.orders) || data.orders.length === 0) return;
        container.querySelectorAll('.lps-rt-order').forEach(function (el) {
          el.remove();
        });
        var html = data.orders
          .map(function (o) {
            var initial = (o.userName || 'U').charAt(0).toUpperCase();
            return (
              '<div class="lps-rt-order d-flex align-items-center p-3 mb-2.5 rounded-2xl transition" style="background: #FFFFFF; border: 1px solid #E2E8F0; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.04);">' +
              '<img src="https://ui-avatars.com/api/?name=' + encodeURIComponent(initial) + '&size=96&background=10B982&color=fff" class="rounded-full me-3" style="width: 44px; height: 44px; border: 2px solid #10B982;">' +
              '<div class="flex-grow-1">' +
              '<div class="fw-bold" style="color: #1E293B;">' + escapeHtml(o.userName) + '</div>' +
              '<div class="small" style="color: #64748B;">' + escapeHtml(o.variationLabel) + ' • ' + Number(o.totalCost).toFixed(2) + ' ৳</div>' +
              '</div>' +
              '<span class="badge px-3 py-2 rounded-xl text-xs uppercase font-bold" style="background: #ECFDF5; color: #059669; border: 1px solid #A7F3D0;">completed</span>' +
              '</div>'
            );
          })
          .join('');
        container.insertAdjacentHTML('afterbegin', html);
      })
      .catch(function () {});
  }

  function init() {
    wireAuthForms();
    hydrateRecentOrders();

    apiFetch('/api/auth/me')
      .then(function (r) {
        return r.json();
      })
      .then(function (data) {
        if (data && data.authenticated && data.user) {
          injectHeaderUserUI(data.user);
          wireCheckoutPage(data.user);
          if (window.lpsFirebase && data.user.id) {
            window.lpsFirebase.subscribeUserBalance(data.user.id, updateAllBalanceText);
          }
          if (typeof window.lpsOnAccountData === 'function') {
            window.lpsOnAccountData(data);
          }
        } else {
          if (typeof window.lpsOnAccountGuest === 'function') {
            window.lpsOnAccountGuest();
          }
        }
      })
      .catch(function () {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
