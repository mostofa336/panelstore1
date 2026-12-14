(function () {
  var firebaseConfig = {
    apiKey: "AIzaSyAYOXSeiU41pax0YiiwjQY7RFyeTS8i_qc",
    authDomain: "leader-shop-98cd2.firebaseapp.com",
    databaseURL: "https://leader-shop-98cd2-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "leader-shop-98cd2",
    storageBucket: "leader-shop-98cd2.firebasestorage.app",
    messagingSenderId: "228437461262",
    appId: "1:228437461262:web:fb358a70b03a9051496f5f"
  };

  var rtdb = null;
  var fbAuth = null;

  try {
    if (window.firebase) {
      if (!window.firebase.apps.length) {
        window.firebase.initializeApp(firebaseConfig);
      }
      fbAuth = window.firebase.auth();
      rtdb = window.firebase.database();
      // Try anonymous auth silently if needed for RTDB rules
      if (fbAuth && !fbAuth.currentUser) {
        fbAuth.signInAnonymously().catch(function () {});
      }
    }
  } catch (_e) {}

  function isSafeUrl(url) {
    if (!url) return false;
    var trimmed = String(url).trim();
    if (trimmed.indexOf('uploads/') === 0 || trimmed.indexOf('/uploads/') === 0) return true;
    try {
      var parsed = new URL(trimmed, window.location.origin);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (_e) {
      return false;
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  var carouselTimer = null;
  var activeSlideIndex = 0;

  function renderCarouselSliders(sliders) {
    var section = document.getElementById('hero-carousel-section');
    if (!section || !Array.isArray(sliders)) return;

    var track = section.querySelector('.carousel__track');
    var pagination = section.querySelector('.carousel__pagination');
    if (!track || !pagination) return;

    var validSlides = sliders.filter(function (slide) {
      return slide && isSafeUrl(slide.imageUrl);
    });

    if (validSlides.length === 0) {
      if (carouselTimer) clearInterval(carouselTimer);
      track.innerHTML = '';
      pagination.innerHTML = '';
      section.style.display = 'none';
      return;
    }

    section.style.display = '';
    track.innerHTML = validSlides
      .map(function (slide) {
        var imgSrc = slide.imageUrl;
        var hasLink = slide.linkUrl && isSafeUrl(slide.linkUrl);
        var imgEl = '<img src="' + escapeHtml(imgSrc) + '" alt="' + escapeHtml(slide.title || 'Banner') + '" class="rounded-xl">';
        var inner = hasLink
          ? '<a href="' + escapeHtml(slide.linkUrl) + '" target="_blank" rel="noopener noreferrer">' + imgEl + '</a>'
          : imgEl;
        return '<li class="carousel__slide"><div class="carousel__item">' + inner + '</div></li>';
      })
      .join('');

    pagination.innerHTML = validSlides
      .map(function (_s, idx) {
        return (
          '<li class="carousel__pagination-item">' +
          '<button type="button" class="carousel__pagination-button' +
          (idx === 0 ? ' carousel__pagination-button--active' : '') +
          '" data-slide-index="' + idx + '" aria-label="Navigate to slide ' + (idx + 1) + '"></button>' +
          '</li>'
        );
      })
      .join('');

    var slides = track.querySelectorAll('.carousel__slide');
    var dots = pagination.querySelectorAll('.carousel__pagination-button');
    activeSlideIndex = 0;

    function goTo(index) {
      if (slides.length === 0) return;
      if (index >= slides.length) activeSlideIndex = 0;
      else if (index < 0) activeSlideIndex = slides.length - 1;
      else activeSlideIndex = index;

      track.style.transform = 'translateX(' + -activeSlideIndex * 100 + '%)';
      dots.forEach(function (d, i) {
        if (i === activeSlideIndex) d.classList.add('carousel__pagination-button--active');
        else d.classList.remove('carousel__pagination-button--active');
      });
    }

    var prevBtn = section.querySelector('.carousel__prev');
    var nextBtn = section.querySelector('.carousel__next');
    if (prevBtn) {
      prevBtn.onclick = function () {
        goTo(activeSlideIndex - 1);
        resetTimer();
      };
    }
    if (nextBtn) {
      nextBtn.onclick = function () {
        goTo(activeSlideIndex + 1);
        resetTimer();
      };
    }
    dots.forEach(function (btn, idx) {
      btn.onclick = function () {
        goTo(idx);
        resetTimer();
      };
    });

    function resetTimer() {
      if (carouselTimer) clearInterval(carouselTimer);
      if (slides.length > 1) {
        carouselTimer = setInterval(function () {
          goTo(activeSlideIndex + 1);
        }, 5000);
      }
    }

    goTo(0);
    resetTimer();
  }

  function renderRealtimeRecentOrders(orders) {
    var container = document.getElementById('recent-orders-list');
    if (!container || !Array.isArray(orders) || orders.length === 0) return;

    // Remove previously injected realtime cards before re-rendering
    container.querySelectorAll('.lps-rt-order').forEach(function (el) {
      el.remove();
    });

    var html = orders
      .slice(0, 5)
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
  }

  function startRealtimeListeners() {
    // Load initial sliders from server API
    if (document.getElementById('hero-carousel-section')) {
      fetch('/api/sliders')
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && Array.isArray(d.sliders)) {
            renderCarouselSliders(d.sliders);
          }
        })
        .catch(function () {});
    }

    if (!rtdb) return;

    // Live Firebase RTDB slider updates
    if (document.getElementById('hero-carousel-section')) {
      try {
        rtdb.ref('lps_store/sliders').on(
          'value',
          function (snap) {
            var val = snap.val();
            if (val === null) return;
            var list = Array.isArray(val) ? val.filter(Boolean) : Object.values(val);
            renderCarouselSliders(list);
          },
          function () {}
        );
      } catch (_e) {}
    }

    // Live Firebase RTDB recent orders updates
    if (document.getElementById('recent-orders-list')) {
      try {
        rtdb.ref('lps_store/recentOrders').on(
          'value',
          function (snap) {
            var val = snap.val();
            if (!val) return;
            var list = Array.isArray(val) ? val.filter(Boolean) : Object.values(val);
            if (list.length > 0) {
              renderRealtimeRecentOrders(list);
            }
          },
          function () {}
        );
      } catch (_e) {}
    }
  }

  window.lpsFirebase = {
    config: firebaseConfig,
    isSafeUrl: isSafeUrl,
    getRtdb: function () { return rtdb; },
    syncSliders: function (sliders) {
      if (!rtdb) return Promise.resolve();
      return rtdb.ref('lps_store/sliders').set(sliders).catch(function () {});
    },
    syncRecentOrders: function (orders) {
      if (!rtdb) return Promise.resolve();
      return rtdb.ref('lps_store/recentOrders').set(orders).catch(function () {});
    },
    syncUser: function (user) {
      if (!rtdb || !user || !user.id) return Promise.resolve();
      return rtdb.ref('lps_store/users/' + user.id).set(user).catch(function () {});
    },
    subscribeUserBalance: function (userId, onBalance) {
      if (!rtdb || !userId) return;
      try {
        rtdb.ref('lps_store/users/' + userId + '/balance').on(
          'value',
          function (snap) {
            var val = snap.val();
            if (typeof val === 'number') onBalance(val);
          },
          function () {}
        );
      } catch (_e) {}
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startRealtimeListeners);
  } else {
    startRealtimeListeners();
  }
})();
