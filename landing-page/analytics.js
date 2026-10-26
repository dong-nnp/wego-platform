(function () {
  'use strict';
  var config = window.WEGO_ANALYTICS_CONFIG;
  if (
    window.__wegoAnalyticsInitialized ||
    !config ||
    config.disabled === true ||
    !/^G-[A-Z0-9]+$/.test(config.measurementId || '') ||
    location.protocol !== 'https:' ||
    location.hostname !== config.hostname ||
    location.pathname === '/admin' ||
    location.pathname.indexOf('/admin/') === 0 ||
    navigator.doNotTrack === '1' ||
    navigator.globalPrivacyControl === true
  )
    return;
  window.__wegoAnalyticsInitialized = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag =
    window.gtag ||
    function () {
      window.dataLayer.push(arguments);
    };

  // Preserve campaign attribution, omit unrelated query parameters and fragments.
  var page = new URL(location.href);
  var query = new URLSearchParams();
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id'].forEach(
    function (name) {
      var value = page.searchParams.get(name);
      if (value) query.set(name, value.slice(0, 200));
    },
  );
  page.search = query.toString();
  page.hash = '';
  var referrer = '';
  try {
    var ref = new URL(document.referrer);
    ref.search = '';
    ref.hash = '';
    referrer = ref.toString();
  } catch {}

  var script = document.createElement('script');
  script.async = true;
  script.src =
    'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(config.measurementId);
  document.head.appendChild(script);
  window.gtag('js', new Date());
  window.gtag('config', config.measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_location: page.toString(),
    page_referrer: referrer,
  });
  window.gtag('event', 'page_view', {
    send_to: config.measurementId,
    page_location: page.toString(),
    page_referrer: referrer,
    page_title: document.title,
  });

  document.addEventListener('click', function (event) {
    if (event.defaultPrevented || (typeof event.button === 'number' && event.button !== 0)) return;
    var target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    var link = target.closest('a[href]');
    if (!link) return;
    var raw = link.getAttribute('href');
    if (!raw || raw.charAt(0) === '#') return;
    var url;
    try {
      url = new URL(raw, location.href);
    } catch {
      return;
    }
    if (!/^https?:$/.test(url.protocol)) return;
    if (!link.matches('[data-wego-apk], #apkLink') && !/\.apk$/i.test(url.pathname)) return;
    if (
      url.origin === location.origin &&
      url.pathname === location.pathname &&
      url.search === location.search
    )
      return;
    // Counts the click only, not a completed download or a successful installation.
    window.gtag('event', 'apk_download_click', {
      send_to: config.measurementId,
      download_platform: 'android',
      link_domain: url.hostname,
      transport_type: 'beacon',
    });
  });
})();
