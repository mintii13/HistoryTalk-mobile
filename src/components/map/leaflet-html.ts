import { BG, CARD, ORANGE, TEXT } from '@/constants/palette';
import { MAP_BOUNDS, STUDY_NOTE_COLOR } from '@/features/map/types';

// Nền bản đồ giống web (HistoryTalk-FE public/data, dựng bằng scripts/build-basemap*.py; © OpenStreetMap
// contributors, Natural Earth). Nhúng sẵn phần thiết yếu — đất liền Việt Nam, nước láng giềng, Hoàng Sa /
// Trường Sa — để lãnh thổ luôn hiện kể cả khi mạng chậm; tỉnh, sông, núi, đèo và bản chi tiết tải từ web.
const vietnamLand = require('@/assets/data/vietnam-land.json');
const neighbors = require('@/assets/data/neighbors.json');
const archipelagos = require('@/assets/data/archipelagos.json');
/** Thư mục dữ liệu bản đồ của web (Vercel trả `Access-Control-Allow-Origin: *`). */
const DATA_URL = 'https://historytalk.online/data/';

/**
 * Trang Leaflet chạy trong WebView — cùng nền bản đồ với web (LeafletMap.tsx + basemap.ts): đất liền OSM,
 * 34 tỉnh, Hoàng Sa / Trường Sa, sông, núi, đèo, nền "Bản đồ / Địa hình / Vệ tinh"; mọi tên địa danh do
 * app tự vẽ bằng tiếng Việt.
 *
 * RN → trang: `window.HT.<lệnh>(...)` qua injectJavaScript.
 * Trang → RN: postMessage JSON `{ type: 'ready' | 'battle' | 'note' | 'site' | 'mapClick', ... }`.
 */

const LEAFLET_VERSION = '1.9.4';

const SCRIPT = String.raw`
(function () {
  var post = function (msg) { window.ReactNativeWebView.postMessage(JSON.stringify(msg)); };
  // Màn dọc của điện thoại: vừa khít đất liền Việt Nam thay vì khung ngang của web
  var MAINLAND = L.latLngBounds([8.4, 102.1], [23.4, 109.6]);
  var LABEL_MIN_ZOOM = 6;
  var MAP_MAX_ZOOM = 11;
  var SATELLITE_MAX_ZOOM = 14;
  /** Từ zoom này đường bờ biển bản nhẹ thô thấy rõ: đổi sang bản chi tiết. */
  var DETAIL_MIN_ZOOM = 8;
  /** Từ zoom này dùng file sông chi tiết (có cả sông nhỏ). */
  var RIVER_DETAIL_MIN_ZOOM = 10;
  var bounds = L.latLngBounds(L.latLng(B.south, B.west), L.latLng(B.north, B.east));
  var map = L.map('map', {
    zoomSnap: 0.25, zoomDelta: 0.5,
    minZoom: 5.5, maxZoom: MAP_MAX_ZOOM, maxBounds: bounds, maxBoundsViscosity: 1.0,
    bounceAtZoomLimits: false, zoomControl: false, attributionControl: true, preferCanvas: true,
  });
  map.fitBounds(MAINLAND);
  // Cham ghi chu chua luu nam trong pane rieng khong nhan cham: voi preferCanvas, canvas cua no
  // se o lai markerPane sau khi xoa va nuot cham/nhan vao cac ghim (giong fix tren web).
  var draftPane = map.createPane('draftPane');
  draftPane.style.zIndex = '610';
  draftPane.style.pointerEvents = 'none';
  map.attributionControl.setPrefix('<a href="https://leafletjs.com">Leaflet</a>');

  var esc = function (v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  };
  var root = document.getElementById('map');
  var assign = function (a, b) { return Object.assign({}, a, b); };
  var fetchJson = function (name) {
    return fetch(DATA_URL + name).then(function (r) { if (!r.ok) throw new Error(name); return r.json(); });
  };

  // ── Lớp nền (thứ tự vẽ: đất liền 350 < bóng địa hình 352 < sông 356 < ranh giới tỉnh / đảo 400) ──
  var newPane = function (name, z) { var p = map.createPane(name); p.style.zIndex = z; p.style.pointerEvents = 'none'; return p; };
  newPane('landPane', '350');
  newPane('reliefPane', '352');
  newPane('waterPane', '356');

  var mode = 'map';
  var satellite = function () { return mode === 'satellite'; };
  var base = L.layerGroup().addTo(map);

  var NB_LAND = { color: '#111111', weight: 0.6, opacity: 0.22, fillColor: '#E9E6DE', fillOpacity: 1 };
  var NB_BORDER = { color: '#111111', weight: 0.8, opacity: 0.28, dashArray: '4 4', fill: false };
  var VN_LAND_STYLE = { color: '#B8321F', weight: 3, opacity: 0.95, fillColor: '#F5F2EA', fillOpacity: 1 };
  var VN_DETAIL_STYLE = assign(VN_LAND_STYLE, { weight: 1.75 });
  var PROVINCE_BORDER = { color: '#111111', weight: 0.8, opacity: 0.3, dashArray: '3 3', fill: false };
  var REEF = { color: '#B8321F', weight: 0.8, opacity: 0.55, fillColor: '#F5F2EA', fillOpacity: 0.7 };
  var RIVER_COLOR = '#5F8CA6';

  // Biển vẽ cả trong pane (không chỉ là nền khung): bóng địa hình được nhân (multiply) vào phần bên dưới nó.
  var sea = L.rectangle([[-15, 75], [45, 150]], { pane: 'landPane', interactive: false, stroke: false, fillColor: '#DAD9D3', fillOpacity: 1 }).addTo(base);
  var neighborStyle = function (f) {
    var border = f && f.properties && f.properties.kind === 'border';
    var s = border ? NB_BORDER : NB_LAND;
    if (!satellite()) return s;
    return assign(s, border ? { color: '#FFFFFF', opacity: 0.7 } : { fillOpacity: 0, color: '#FFFFFF', opacity: 0.35 });
  };
  var neighborLayer = L.geoJSON(NEIGHBORS, {
    pane: 'landPane', interactive: false, style: neighborStyle,
    attribution: 'Dữ liệu nền: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, Natural Earth',
  }).addTo(base);
  var vnOverview = L.geoJSON(VN_LAND, { pane: 'landPane', interactive: false, style: VN_LAND_STYLE }).addTo(base);
  var vnDetail = null;
  var vnDetailLoading = false;
  var restyleLand = function () {
    sea.setStyle({ fillOpacity: satellite() ? 0 : 1 });
    neighborLayer.setStyle(neighborStyle);
    vnOverview.setStyle(assign(VN_LAND_STYLE, { fillOpacity: satellite() ? 0 : 1 }));
    if (vnDetail) vnDetail.setStyle(assign(VN_DETAIL_STYLE, { fillOpacity: satellite() ? 0 : 1 }));
  };
  var show = function (layer, on) {
    if (!layer) return;
    if (on && !base.hasLayer(layer)) base.addLayer(layer);
    if (!on && base.hasLayer(layer)) base.removeLayer(layer);
  };
  var syncLand = function () {
    var zoomedIn = map.getZoom() >= DETAIL_MIN_ZOOM;
    if (zoomedIn && !vnDetail && !vnDetailLoading) {
      vnDetailLoading = true;
      fetchJson('vietnam-land-detail.geojson').then(function (data) {
        vnDetail = L.geoJSON(data, { pane: 'landPane', interactive: false, style: VN_DETAIL_STYLE });
        restyleLand();
        syncLand();
      }).catch(function () {}).then(function () { vnDetailLoading = false; });
    }
    var detail = zoomedIn && !!vnDetail;
    show(vnDetail, detail);
    show(vnOverview, !detail);
  };
  map.on('zoomend', syncLand);

  // Hoàng Sa / Trường Sa: hình đảo và rạn san hô (OSM), tên đảo do app đặt.
  var archipelagoStyle = function (f) {
    var s = f && f.properties && f.properties.kind === 'reef' ? REEF : assign(VN_LAND_STYLE, { weight: 1 });
    return satellite() ? assign(s, { fillOpacity: 0 }) : s;
  };
  var archipelagoLayer = L.geoJSON(ARCHIPELAGOS, { interactive: false, style: archipelagoStyle }).addTo(base);

  var HOANG_SA = [['Phú Lâm', [16.834, 112.339]], ['Cây', [16.979, 112.268]], ['Linh Côn', [16.667, 112.733]],
    ['Hoàng Sa', [16.533, 111.608]], ['Quang Ảnh', [16.449, 111.509], true], ['Duy Mộng', [16.464, 111.737]],
    ['Tri Tôn', [15.783, 111.202]]];
  var TRUONG_SA = [['Song Tử Tây', [11.43, 114.333]], ['Thị Tứ', [11.055, 114.284]], ['Loại Ta', [10.683, 114.42]],
    ['Ba Bình', [10.377, 114.365], true], ['Sơn Ca', [10.377, 114.478]], ['Nam Yết', [10.181, 114.361], true],
    ['Sinh Tồn', [9.884, 114.329]], ['Trường Sa Lớn', [8.644, 111.918]], ['An Bang', [7.892, 112.916]]];
  HOANG_SA.concat(TRUONG_SA).forEach(function (island) {
    var left = !!island[2];
    L.circleMarker(island[1], { radius: 4, color: '#111111', weight: 1.4, fillColor: '#B8321F', fillOpacity: 0.92, interactive: false }).addTo(base);
    L.marker(island[1], {
      interactive: false, keyboard: false,
      icon: L.divIcon({
        className: 'island-wrap',
        html: '<div class="island-label' + (left ? ' left' : '') + '">Đảo ' + esc(island[0]) + '</div>',
        iconSize: [130, 18], iconAnchor: left ? [138, 9] : [-8, 9],
      }),
    }).addTo(base);
  });

  // ── Sông (3 tầng), núi, đèo, dãy núi: tên chỉ có mặt khi đúng zoom và gần khung nhìn ──
  var FEATURE_ORDER = [
    { kind: 'relief', tier: 1, minZoom: 8 },
    { kind: 'river', tier: 1, minZoom: 7.5 },
    { kind: 'range', tier: 0, minZoom: 6.75 },
    { kind: 'river', tier: 2, minZoom: 9 },
    { kind: 'relief', tier: 2, minZoom: 10 },
    { kind: 'river', tier: 3, minZoom: 10 },
  ];
  var minZoomOf = function (kind, tier) {
    for (var i = 0; i < FEATURE_ORDER.length; i++) if (FEATURE_ORDER[i].kind === kind && FEATURE_ORDER[i].tier === tier) return FEATURE_ORDER[i].minZoom;
    return 10;
  };
  var SAME_NAME_GAP = 200;
  var overlaps = function (a, b) { return a.left < b.right + 3 && a.right + 3 > b.left && a.top < b.bottom + 2 && a.bottom + 2 > b.top; };
  // Ẩn tên sông / núi đè lên tên tỉnh, tên vùng hay tên đã đặt (và tên lặp lại của cùng 1 sông ở gần nhau).
  var layoutFeatures = function () {
    var zoom = map.getZoom();
    var view = root.getBoundingClientRect();
    var inView = function (r) { return r.right > view.left && r.left < view.right && r.bottom > view.top && r.top < view.bottom; };
    var placed = [];
    var obstacles = zoom >= 7 ? '.province, .island-label, .label' : '.island-label, .label';
    var overviewHidden = root.classList.contains('hide-overview');
    Array.prototype.forEach.call(root.querySelectorAll(obstacles), function (el) {
      if (el.classList.contains('island-label') && zoom < 8) return;
      if (overviewHidden && (el.classList.contains('country') || el.classList.contains('region'))) return;
      var r = el.getBoundingClientRect();
      if (r.width && inView(r)) placed.push(r);
    });
    var byName = {};
    FEATURE_ORDER.forEach(function (o) {
      Array.prototype.forEach.call(root.querySelectorAll('.' + o.kind + '-wrap-' + o.tier), function (wrap) {
        var label = wrap.firstElementChild;
        if (!label || zoom < o.minZoom) return;
        var r = label.getBoundingClientRect();
        if (!inView(r)) return;
        var name = label.textContent || '';
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var repeated = (byName[name] || []).some(function (p) { return Math.hypot(p.left + p.width / 2 - cx, p.top + p.height / 2 - cy) < SAME_NAME_GAP; });
        var hidden = repeated || placed.some(function (p) { return overlaps(r, p); });
        wrap.classList.toggle('collided', hidden);
        if (hidden) return;
        placed.push(r);
        (byName[name] = byName[name] || []).push(r);
      });
    });
  };
  var features = (function () {
    var entries = [];
    var group = L.layerGroup().addTo(base);
    var rotated = function (cls, name, angle) {
      return '<div class="' + cls + '" style="transform:translate(-50%,-50%) rotate(' + Number(angle || 0) + 'deg)">' + esc(name) + '</div>';
    };
    var points = function (data) {
      return (data.features || []).filter(function (f) { return f.geometry && f.geometry.type === 'Point'; })
        .map(function (f) { return { p: f.properties || {}, at: [f.geometry.coordinates[1], f.geometry.coordinates[0]] }; });
    };
    var sync = function () {
      var zoom = map.getZoom();
      var near = map.getBounds().pad(0.3);
      entries.forEach(function (e) {
        var want = zoom >= e.min && zoom < e.max && near.contains(e.at);
        if (want === e.on) return;
        e.on = want;
        if (want) {
          if (!e.marker) e.marker = L.marker(e.at, { interactive: false, keyboard: false, icon: L.divIcon({ className: e.cls, html: e.html, iconSize: [0, 0] }) });
          group.addLayer(e.marker);
        } else if (e.marker) group.removeLayer(e.marker);
      });
      layoutFeatures();
    };
    return {
      addRivers: function (data) {
        points(data).forEach(function (x) {
          if (x.p.kind !== 'label') return;
          var tier = Number(x.p.tier || 3);
          entries.push({ at: x.at, min: minZoomOf('river', tier), max: Infinity, cls: 'feature-wrap river-wrap-' + tier, html: rotated('river-label', x.p.name, x.p.angle), on: false });
        });
      },
      addRelief: function (data) {
        points(data).forEach(function (x) {
          if (x.p.kind === 'range') {
            entries.push({ at: x.at, min: 6.75, max: 10, cls: 'feature-wrap range-wrap-0', html: rotated('range-label', x.p.name, x.p.angle), on: false });
            return;
          }
          var tier = Number(x.p.tier || 2);
          var glyph = x.p.kind === 'pass' ? ')(' : '▲';
          var height = x.p.kind === 'peak' && x.p.ele ? '<span class="relief-ele">' + Number(x.p.ele).toLocaleString('vi-VN') + ' m</span>' : '';
          entries.push({
            at: x.at, min: minZoomOf('relief', tier), max: Infinity, cls: 'feature-wrap relief-wrap-' + tier,
            html: '<div class="relief-label relief-' + esc(x.p.kind) + '"><span class="relief-glyph">' + glyph + '</span><span>' + esc(x.p.name) + height + '</span></div>',
            on: false,
          });
        });
      },
      sync: sync,
    };
  })();
  map.on('moveend', features.sync);

  // Ranh giới 34 tỉnh (từ 1/7/2025) — mờ, để đọc "nay thuộc tỉnh nào"; tên tỉnh hiện từ zoom 7.
  var provinceBorders = null;
  var provinceStyle = function () { return satellite() ? assign(PROVINCE_BORDER, { color: '#FFFFFF', opacity: 0.75 }) : PROVINCE_BORDER; };
  fetchJson('provinces.geojson').then(function (data) {
    provinceBorders = L.geoJSON(data, {
      interactive: false,
      filter: function (f) { return f.properties && f.properties.kind === 'border'; },
      style: provinceStyle(),
    }).addTo(base);
    L.geoJSON(data, {
      filter: function (f) { return f.properties && f.properties.kind === 'label'; },
      pointToLayer: function (f, latlng) {
        return L.marker(latlng, {
          interactive: false, keyboard: false,
          icon: L.divIcon({ className: 'province-wrap', html: '<div class="province">' + esc(f.properties.name) + '</div>', iconSize: [92, 28], iconAnchor: [46, 14] }),
        });
      },
    }).addTo(base);
    features.sync();
  }).catch(function () {});

  var riverWeight = function (tier, zoom) {
    var w = tier === 1 ? 1.5 : tier === 2 ? 1.05 : 0.7;
    return w * (zoom >= 10 ? 1.5 : zoom >= 8 ? 1.2 : 1);
  };
  var riverStyle = function (f) {
    return { color: RIVER_COLOR, weight: riverWeight(Number((f && f.properties && f.properties.tier) || 3), map.getZoom()), opacity: 0.9, lineCap: 'round', lineJoin: 'round' };
  };
  var riverLines = function (data, tiers) {
    return L.geoJSON(data, {
      pane: 'waterPane', interactive: false, style: riverStyle,
      filter: function (f) { return f.properties && f.properties.kind === 'river' && tiers.indexOf(Number(f.properties.tier)) >= 0; },
    });
  };
  var riverMain = null, riverMid = null, riverDetail = null, riverDetailLoading = false;
  var syncRivers = function () {
    var zoom = map.getZoom();
    var wantDetail = zoom >= RIVER_DETAIL_MIN_ZOOM;
    if (wantDetail && !riverDetail && !riverDetailLoading) {
      riverDetailLoading = true;
      fetchJson('rivers-detail.geojson').then(function (data) {
        riverDetail = riverLines(data, [1, 2, 3]);
        features.addRivers(data);
        syncRivers();
        features.sync();
      }).catch(function () {}).then(function () { riverDetailLoading = false; });
    }
    // Ảnh vệ tinh đã cho thấy sông (đúng bề rộng): vẽ đè lên chỉ che bờ sông thật.
    var lines = !satellite();
    var detail = wantDetail && !!riverDetail;
    show(riverDetail, lines && detail);
    show(riverMain, lines && !detail);
    show(riverMid, lines && !detail && zoom >= 8);
    [riverMain, riverMid, riverDetail].forEach(function (l) { if (l && base.hasLayer(l)) l.setStyle(riverStyle); });
  };
  map.on('zoomend', syncRivers);
  fetchJson('rivers.geojson').then(function (data) {
    riverMain = riverLines(data, [1]);
    riverMid = riverLines(data, [2]);
    features.addRivers(data);
    syncRivers();
    features.sync();
  }).catch(function () {});
  fetchJson('relief.geojson').then(function (data) { features.addRelief(data); features.sync(); }).catch(function () {});

  // ── Nhãn quốc gia, vùng, biển ──
  var label = function (pos, text, cls) {
    L.marker(pos, { interactive: false, icon: L.divIcon({ className: 'label-wrap', html: '<div class="label ' + (cls || '') + '">' + text + '</div>', iconSize: [120, 28], iconAnchor: [60, 14] }) }).addTo(base);
  };
  // Trên vùng Tây Bắc rộng — chỗ duy nhất của toàn cảnh mà tên nằm trọn trong biên giới.
  label([22.0, 104.6], 'Việt Nam', 'country');
  label([20.85, 105.95], 'Bắc Bộ', 'region');
  label([16.2, 107.7], 'Trung Bộ', 'region');
  label([10.4, 106.1], 'Nam Bộ', 'region');
  label([17.2, 112.0], 'Hoàng Sa');
  label([11.75, 114.3], 'Trường Sa');
  label([9.82, 103.97], 'Phú Quốc');
  label([8.45, 106.6], 'Côn Đảo');
  label([13.5, 112.1], 'Biển Đông', 'sea');
  label([19.75, 107.95], 'Vịnh Bắc Bộ', 'sea');
  label([10.6, 101.9], 'Vịnh Thái Lan', 'sea');
  label([23.0, 109.6], 'Trung Quốc', 'neighbor');
  label([19.3, 102.6], 'Lào', 'neighbor');
  label([15.7, 101.2], 'Thái Lan', 'neighbor');
  label([12.7, 104.6], 'Campuchia', 'neighbor');

  // Marker to/nhỏ theo zoom; tên tỉnh / đảo hiện khi đủ gần, tên vùng ẩn đi để khỏi đè lên tên tỉnh.
  var onZoom = function () {
    var z = map.getZoom();
    root.style.setProperty('--marker-scale', String(Math.max(0.55, Math.min(1.4, (z - 4) / 5))));
  };
  var syncZoomClasses = function () {
    var z = map.getZoom();
    root.classList.toggle('show-provinces', z >= 7);
    root.classList.toggle('show-islands', z >= 8);
    root.classList.toggle('hide-overview', z >= 7);
  };
  map.on('zoom zoomend', onZoom);
  map.on('zoomend', syncZoomClasses);
  // Tên thuộc về 1 mức zoom: ẩn khi đang zoom / bay, hiện lại khi bản đồ dừng.
  map.on('zoomstart', function () { root.classList.add('zooming'); });
  map.on('zoomend', function () { root.classList.remove('zooming'); });
  onZoom();
  syncZoomClasses();

  // ── Nền "Bản đồ / Địa hình / Vệ tinh" (ảnh Esri không có chữ: mọi tên vẫn do app vẽ) ──
  var ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
  var hillshade = L.tileLayer(ESRI + 'Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}', { pane: 'reliefPane', maxNativeZoom: 13, attribution: 'Địa hình: Esri' });
  var imagery = L.tileLayer(ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 17, keepBuffer: 4, zIndex: 2, attribution: 'Ảnh vệ tinh: Esri, Maxar, Earthstar Geographics' });
  // Cùng ảnh ở mức thô bên dưới: zoom ra nhanh vẫn thấy ảnh khắp khung trong lúc ảnh nét đang tải.
  var imageryBackdrop = L.tileLayer(ESRI + 'World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxNativeZoom: 5, updateWhenZooming: false, zIndex: 1 });
  var MODES = [['map', 'Bản đồ'], ['terrain', 'Địa hình'], ['satellite', 'Vệ tinh']];
  var setMode = function (next) {
    mode = next;
    if (next === 'terrain') hillshade.addTo(map); else hillshade.remove();
    if (next === 'satellite') { imageryBackdrop.addTo(map); imagery.addTo(map); } else { imagery.remove(); imageryBackdrop.remove(); }
    map.setMaxZoom(next === 'satellite' ? SATELLITE_MAX_ZOOM : MAP_MAX_ZOOM);
    MODES.forEach(function (m) { root.classList.toggle('mode-' + m[0], m[0] === next); });
    restyleLand();
    archipelagoLayer.setStyle(archipelagoStyle);
    if (provinceBorders) provinceBorders.setStyle(provinceStyle());
    syncRivers();
    try { localStorage.setItem('ht-basemap', next); } catch (e) {}
  };
  var Switcher = L.Control.extend({
    onAdd: function () {
      var box = L.DomUtil.create('div', 'mode-switch');
      var buttons = MODES.map(function (m) {
        var b = L.DomUtil.create('button', '', box);
        b.type = 'button';
        b.textContent = m[1];
        b.addEventListener('click', function () {
          buttons.forEach(function (x, i) { x.setAttribute('aria-pressed', String(MODES[i][0] === m[0])); });
          setMode(m[0]);
        });
        return b;
      });
      var initial = 'map';
      try { var saved = localStorage.getItem('ht-basemap'); if (saved === 'terrain' || saved === 'satellite') initial = saved; } catch (e) {}
      buttons.forEach(function (x, i) { x.setAttribute('aria-pressed', String(MODES[i][0] === initial)); });
      setTimeout(function () { setMode(initial); }, 0);
      L.DomEvent.disableClickPropagation(box);
      return box;
    },
  });
  new Switcher({ position: 'topleft' }).addTo(map);
  syncLand();

  // ── Lớp dữ liệu ──
  var state = { battles: [], notes: [], selectedBattle: null, selectedNote: null, placing: false };
  var battleMarkers = {};
  var noteMarkers = {};
  var draftLayer = null;

  var battleIcon = function (b, selected) {
    var photo = b.imageUrl
      ? '<img src="' + esc(b.imageUrl) + '" alt="" onerror="this.remove()" />'
      : '';
    // Trận diễn ra ở nhiều nơi: ghim này là nơi số 1, có số nhỏ trên viền ảnh.
    var badge = b.badge ? '<span class="site-badge">' + esc(b.badge) + '</span>' : '';
    return L.divIcon({
      className: 'battle-wrap',
      html: '<div class="battle' + (selected ? ' selected' : '') + '"><div class="photo">' + photo + '<span>⚔</span></div>' + badge +
        '<span class="year">' + esc(b.yearLabel) + '</span><span class="name">' + esc(b.title) + '</span></div>',
      iconSize: [60, 60], iconAnchor: [30, 30],
    });
  };
  var noteIcon = function (selected) {
    return L.divIcon({
      className: 'note-wrap',
      html: '<div class="note' + (selected ? ' selected' : '') + '"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg></div>',
      iconSize: [28, 34], iconAnchor: [14, 34],
    });
  };

  // Tên trận chồng nhau khi zoom xa: giữ tên trận đang chọn, còn lại ai đến trước giữ
  var layoutLabels = function () {
    var zoom = map.getZoom();
    var pins = Array.prototype.slice.call(root.querySelectorAll('.battle'))
      .sort(function (a, b) { return Number(b.classList.contains('selected')) - Number(a.classList.contains('selected')); });
    var placed = [];
    pins.forEach(function (pin) {
      var name = pin.querySelector('.name');
      if (!name) return;
      var selected = pin.classList.contains('selected');
      if (!selected && zoom < LABEL_MIN_ZOOM) { pin.classList.add('label-hidden'); return; }
      pin.classList.remove('label-hidden');
      var r = name.getBoundingClientRect();
      var hit = placed.some(function (p) { return r.left < p.right + 4 && r.right + 4 > p.left && r.top < p.bottom + 2 && r.bottom + 2 > p.top; });
      pin.classList.toggle('label-hidden', hit && !selected);
      if (!hit || selected) placed.push(r);
    });
  };
  var labelTimer;
  var scheduleLabels = function () { clearTimeout(labelTimer); labelTimer = setTimeout(layoutLabels, 280); };
  map.on('zoomend', scheduleLabels);

  var syncBattles = function () {
    var ids = {};
    state.battles.forEach(function (b) {
      ids[b.id] = true;
      var selected = b.id === state.selectedBattle;
      var m = battleMarkers[b.id];
      if (m) { m.setIcon(battleIcon(b, selected)).setLatLng([b.lat, b.lng]); }
      else {
        m = L.marker([b.lat, b.lng], { icon: battleIcon(b, selected), zIndexOffset: 1000, bubblingMouseEvents: false });
        m.on('click', function () { if (!state.placing) post({ type: 'battle', id: b.id }); });
        m.addTo(map);
        battleMarkers[b.id] = m;
      }
      m.setZIndexOffset(selected ? 2000 : 1000);
    });
    Object.keys(battleMarkers).forEach(function (id) {
      if (!ids[id]) { map.removeLayer(battleMarkers[id]); delete battleMarkers[id]; }
    });
    scheduleLabels();
  };
  var syncNotes = function () {
    var ids = {};
    state.notes.forEach(function (n) {
      ids[n.id] = true;
      var selected = n.id === state.selectedNote;
      var m = noteMarkers[n.id];
      if (m) { m.setIcon(noteIcon(selected)).setLatLng([n.lat, n.lng]); }
      else {
        m = L.marker([n.lat, n.lng], { icon: noteIcon(selected), zIndexOffset: 600, bubblingMouseEvents: false });
        m.on('click', function () { if (!state.placing) post({ type: 'note', id: n.id }); });
        m.addTo(map);
        noteMarkers[n.id] = m;
      }
      m.setZIndexOffset(selected ? 1500 : 600);
    });
    Object.keys(noteMarkers).forEach(function (id) {
      if (!ids[id]) { map.removeLayer(noteMarkers[id]); delete noteMarkers[id]; }
    });
  };

  // Nơi thứ 2, 3… của trận đang chọn: vài chấm đánh số kèm tên, vẽ lại mỗi lần đổi.
  var siteLayer = null;
  var setSites = function (list, selectedId) {
    if (siteLayer) { map.removeLayer(siteLayer); siteLayer = null; }
    if (!list || !list.length) return;
    siteLayer = L.layerGroup().addTo(map);
    list.forEach(function (site) {
      var selected = site.id === selectedId;
      var m = L.marker([site.lat, site.lng], {
        zIndexOffset: selected ? 1900 : 900,
        bubblingMouseEvents: false,
        icon: L.divIcon({
          className: 'site-wrap',
          html: '<div class="site' + (selected ? ' selected' : '') + '"><span class="num">' + esc(site.index) + '</span><span class="site-name">' + esc(site.label) + '</span></div>',
          iconSize: [26, 26], iconAnchor: [13, 13],
        }),
      });
      m.on('click', function () { if (!state.placing) post({ type: 'site', id: site.id }); });
      m.addTo(siteLayer);
    });
  };

  var shifted = function (latlng, zoom, cover) {
    if (!cover) return latlng;
    var p = map.project(latlng, zoom).add([0, (map.getSize().y * cover) / 2]);
    return map.unproject(p, zoom);
  };

  map.on('click', function (e) { post({ type: 'mapClick', lat: e.latlng.lat, lng: e.latlng.lng }); });

  window.HT = {
    setBattles: function (list) { state.battles = list; syncBattles(); },
    setNotes: function (list) { state.notes = list; syncNotes(); },
    setSelected: function (battleId, noteId) {
      state.selectedBattle = battleId; state.selectedNote = noteId; syncBattles(); syncNotes();
    },
    setPlacing: function (on) { state.placing = on; root.classList.toggle('placing', on); },
    setSites: function (list, selectedId) { setSites(list, selectedId); },
    setDraft: function (d) {
      if (draftLayer) { map.removeLayer(draftLayer); draftLayer = null; }
      if (!d) return;
      draftLayer = L.layerGroup().addTo(map);
      L.circleMarker([d.lat, d.lng], { radius: 18, color: '#ffffff', weight: 2, fillColor: NOTE, fillOpacity: 0.2, interactive: false, pane: 'draftPane' }).addTo(draftLayer);
      L.circleMarker([d.lat, d.lng], { radius: 8, color: '#ffffff', weight: 3, fillColor: NOTE, fillOpacity: 1, interactive: false, pane: 'draftPane' })
        .bindTooltip('Ghi chú · Chưa lưu', { permanent: true, direction: 'top', offset: [0, -20], opacity: 1 }).addTo(draftLayer);
    },
    // cover = phần chiều cao bản đồ bị bảng thông tin che từ dưới lên (0–1):
    // dời tâm xuống để điểm đến nằm giữa phần bản đồ còn nhìn thấy.
    // Không gọi map.stop() trước: flyTo tự huỷ chuyến bay đang dở, còn stop() làm tròn zoom bằng một
    // hiệu ứng riêng, chọn trận rồi đóng ngay sẽ kẹt bản đồ nửa chừng (giống lỗi đã sửa bên web).
    flyTo: function (lat, lng, zoom, cover) {
      map.flyTo(shifted([lat, lng], zoom, cover), zoom, { duration: 1.0 });
    },
    focusPoint: function (lat, lng, cover) {
      var zoom = Math.max(map.getZoom(), 8);
      map.flyTo(shifted([lat, lng], zoom, cover), zoom, { duration: 0.9 });
    },
    // Trận diễn ra ở nhiều nơi: khung vừa mọi nơi, chừa phần bảng thông tin che phía dưới.
    frame: function (points, cover) {
      if (!points || !points.length) return;
      var below = Math.round(map.getSize().y * (cover || 0));
      map.flyToBounds(points.map(function (p) { return [p.lat, p.lng]; }), {
        paddingTopLeft: [40, 40], paddingBottomRight: [40, below + 40], maxZoom: 9, duration: 1.0,
      });
    },
    resetView: function () { map.flyToBounds(MAINLAND, { duration: 1.0 }); },
    zoomIn: function () { map.zoomIn(); },
    zoomOut: function () { map.zoomOut(); },
  };
  post({ type: 'ready' });
})();
`;

const CSS = `
html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${BG}; }
body { font-family: Inter, -apple-system, Roboto, "Segoe UI", Arial, sans-serif; -webkit-tap-highlight-color: transparent; }
.leaflet-container { background: #DAD9D3; font-family: Inter, -apple-system, Roboto, "Segoe UI", Arial, sans-serif; }
.leaflet-control-attribution { font-size: 9px; }
.label-wrap, .province-wrap, .battle-wrap, .note-wrap { background: none; border: 0; }
.label { font-family: inherit; color: #111; font-size: 13px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; text-align: center;
  text-shadow: 0 1px 0 rgba(245,242,234,.9), 0 0 6px rgba(245,242,234,.7); }
.label.country { color: #9A2A18; font-size: 20px; letter-spacing: .12em; }
.label.region { color: rgba(17,17,17,.46); font-size: 12px; font-weight: 700; letter-spacing: .12em; }
.label.sea { color: rgba(17,17,17,.5); font-size: 14px; font-weight: 700; letter-spacing: .14em; }
.label.neighbor { color: rgba(17,17,17,.34); font-size: 13px; font-weight: 700; letter-spacing: .22em; }
.province { color: rgba(17,17,17,.72); font-size: 10px; font-weight: 700; line-height: 1.05; max-width: 92px; text-align: center;
  text-shadow: 0 1px 0 rgba(245,242,234,.95), 0 -1px 0 rgba(245,242,234,.72), 1px 0 0 rgba(245,242,234,.72), -1px 0 0 rgba(245,242,234,.72); }
.province-wrap, .island-wrap { opacity: 0; transition: opacity 180ms ease; }
#map.show-provinces .province-wrap, #map.show-islands .island-wrap { opacity: 1; }
.island-wrap, .feature-wrap, .site-wrap { background: none; border: 0; }
.island-label { color: rgba(17,17,17,.7); font-size: 11px; font-weight: 600; white-space: nowrap;
  text-shadow: 0 1px 0 rgba(245,242,234,.9), 0 0 4px rgba(245,242,234,.8); }
.island-label.left { text-align: right; }
.label-wrap:has(.country), .label-wrap:has(.region) { transition: opacity 180ms ease; }
#map.hide-overview .label-wrap:has(.country), #map.hide-overview .label-wrap:has(.region) { opacity: 0; }
/* Sông, núi, đèo, dãy núi (chỉ tên đúng zoom và gần khung nhìn mới có trên bản đồ). */
.river-label { position: absolute; color: #3E6A84; font-size: 10.5px; font-style: italic; font-weight: 600; white-space: nowrap;
  text-shadow: 0 0 3px rgba(245,242,234,.95), 0 0 1px rgba(245,242,234,1); }
.river-wrap-1 .river-label { font-size: 11.5px; letter-spacing: .06em; }
.relief-label { position: absolute; display: flex; align-items: flex-start; gap: 3px; transform: translate(-5px, -7px); color: #6B4A2B;
  font-size: 10px; font-weight: 600; line-height: 1.15; white-space: nowrap; text-shadow: 0 0 3px rgba(245,242,234,.95), 0 0 1px rgba(245,242,234,1); }
.relief-glyph { font-size: 9px; line-height: 14px; }
.relief-pass .relief-glyph { font-weight: 800; letter-spacing: -.12em; }
.relief-ele { display: block; font-size: 9px; font-weight: 500; opacity: .8; }
.range-label { position: absolute; color: rgba(107,74,43,.62); font-size: 11px; font-style: italic; font-weight: 700; letter-spacing: .24em;
  text-transform: uppercase; white-space: nowrap; text-shadow: 0 0 3px rgba(245,242,234,1), 0 0 2px rgba(245,242,234,1); }
#map .collided { opacity: 0 !important; visibility: hidden !important; }
/* Đang zoom / bay: tên của mức zoom cũ không treo lơ lửng trên bản đồ đang di chuyển. */
#map.zooming .province-wrap, #map.zooming .island-wrap, #map.zooming .feature-wrap { opacity: 0 !important; transition: none; }
/* Nút "Bản đồ / Địa hình / Vệ tinh". */
.mode-switch { display: flex; border: 1px solid ${TEXT}; border-radius: 8px; background: ${CARD}; overflow: hidden; box-shadow: 0 1px 4px rgba(17,17,17,.18); }
.mode-switch button { padding: 7px 10px; border: 0; border-left: 1px solid rgba(17,17,17,.15); background: transparent; color: ${TEXT};
  font: 700 12px/1.2 Inter, -apple-system, Roboto, sans-serif; }
.mode-switch button:first-child { border-left: 0; }
.mode-switch button[aria-pressed="true"] { background: ${TEXT}; color: #fff; }
/* Địa hình: bóng đồi núi nhân vào màu giấy (biển giữ màu phẳng). */
.leaflet-relief-pane { mix-blend-mode: multiply; opacity: .55; }
/* Vệ tinh: nền tối khi ảnh đang tải, mọi tên chuyển sang chữ sáng viền tối. */
#map.mode-satellite.leaflet-container { background: #14232C; }
#map.mode-satellite .label, #map.mode-satellite .province, #map.mode-satellite .island-label,
#map.mode-satellite .river-label, #map.mode-satellite .relief-label, #map.mode-satellite .range-label {
  color: #fff; text-shadow: 0 0 3px rgba(0,0,0,.95), 0 1px 2px rgba(0,0,0,.9); }
#map.mode-satellite .label.country { color: #FFD9CF; }
#map.mode-satellite .river-label { color: #CFE8F7; }
#map.mode-satellite .relief-label { color: #F3E3C8; }
.battle { position: relative; width: 60px; height: 60px; transform: scale(var(--marker-scale, .65)); transform-origin: center center; /* = iconAnchor, ghim khong troi khi zoom */ }
.battle .photo { position: relative; width: 60px; height: 60px; box-sizing: border-box; border: 3px solid ${ORANGE}; border-radius: 50%; overflow: hidden;
  background: ${CARD}; display: grid; place-items: center; }
.battle .photo span { color: ${ORANGE}; font-size: 24px; }
.battle .photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.battle.selected .photo { border-color: ${CARD}; outline: 3px solid ${ORANGE}; }
.battle .year { position: absolute; bottom: -7px; left: 50%; transform: translateX(-50%); padding: 1px 7px; border-radius: 2px; background: ${ORANGE};
  color: #fff; font-size: 11px; line-height: 18px; font-weight: 700; letter-spacing: .06em; white-space: nowrap; }
.battle .name { position: absolute; top: 76px; left: 50%; transform: translateX(-50%); max-width: 210px; width: max-content; padding: 5px 9px;
  border: 1px solid ${TEXT}; border-radius: 2px; background: ${CARD}; color: ${TEXT}; font-size: 12px; line-height: 16px; font-weight: 700; text-align: center; }
.battle.selected .name { background: ${TEXT}; border-color: ${TEXT}; color: ${CARD}; }
.battle.label-hidden .name { visibility: hidden; }
.note { position: relative; display: grid; place-items: center; width: 28px; height: 28px; box-sizing: border-box; border: 1.5px solid ${TEXT};
  border-radius: 2px; background: ${STUDY_NOTE_COLOR}; color: #fff; }
.note::after { content: ""; position: absolute; left: 50%; bottom: -7px; width: 1.5px; height: 6px; background: ${TEXT}; transform: translateX(-50%); }
.note.selected { outline: 2px solid ${STUDY_NOTE_COLOR}; outline-offset: 2px; transform: translateY(-2px); }
#map.placing .leaflet-marker-icon { pointer-events: none; }
.site-wrap { background: none; border: 0; overflow: visible; }
.battle .site-badge { position: absolute; top: -4px; right: -4px; display: grid; place-items: center; width: 22px; height: 22px; box-sizing: border-box;
  border: 2px solid #fff; border-radius: 50%; background: ${TEXT}; color: #fff; font-size: 11px; font-weight: 800; line-height: 1; }
.site { display: flex; align-items: center; gap: 6px; width: max-content; transform: scale(max(var(--marker-scale, .8), .9)); transform-origin: 13px 13px; }
.site .num { display: grid; place-items: center; flex-shrink: 0; width: 26px; height: 26px; box-sizing: border-box; border: 2px solid #fff; border-radius: 50%;
  background: ${ORANGE}; color: #fff; font-size: 12px; font-weight: 800; box-shadow: 0 1px 4px rgba(17,17,17,.35); }
.site .site-name { max-width: 170px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 2px 7px; border: 1px solid ${TEXT};
  border-radius: 2px; background: ${CARD}; color: ${TEXT}; font-size: 12px; font-weight: 700; line-height: 16px; }
.site.selected .site-name { background: ${TEXT}; color: ${CARD}; }
.site.selected .num { outline: 3px solid ${ORANGE}; outline-offset: 2px; }
`;

export const LEAFLET_HTML = `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700;800&display=swap" />
<link rel="stylesheet" href="https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.css" />
<style>${CSS}</style>
</head>
<body>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@${LEAFLET_VERSION}/dist/leaflet.js"></script>
<script>
var B = ${JSON.stringify(MAP_BOUNDS)};
var NOTE = ${JSON.stringify(STUDY_NOTE_COLOR)};
var DATA_URL = ${JSON.stringify(DATA_URL)};
var VN_LAND = ${JSON.stringify(vietnamLand)};
var NEIGHBORS = ${JSON.stringify(neighbors)};
var ARCHIPELAGOS = ${JSON.stringify(archipelagos)};
${SCRIPT}
</script>
</body>
</html>`;
