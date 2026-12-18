/* Lalily Flowers v2.0 - modul inti: perhitungan tagihan, status, verifikasi pembayaran,
   pengurutan pesanan, rekening bank (Firebase), kontak toko dan syarat & ketentuan.
   Dimuat setelah skrip utama index.html dan sebelum initApp(). */
(function () {
  'use strict';
  var W = window;
  W.LF_APP_VERSION = '2.0.1';

  /* ------------------------------------------------------------------ utilitas */
  function $(id) { return document.getElementById(id); }
  function n0(v) { v = Number(v); return Number.isFinite(v) ? v : 0; }
  function esc(v) { return lfEscape(v); }
  function rp(v) { return formatRp(v); }
  function isCancelled(o) { return ['Dibatalkan', 'Batal', 'Cancelled', 'Canceled'].indexOf(o && o.status) > -1; }
  function retDate(o) { return o.returnDeadline || addDaysToIso(o.deadline, 2); }
  function handoverDate(o) { return o.orderType === 'Sewa' ? addDaysToIso(o.deadline, -1) : o.deadline; }
  /* Masukan rupiah: "150.000", "150000", "Rp150.000" -> 150000. Hasil NaN untuk nilai tidak valid/negatif. */
  function parseRupiah(v) {
    if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : NaN;
    var s = String(v == null ? '' : v).trim();
    if (!s) return 0;
    if (/-/.test(s)) return NaN;
    s = s.replace(/^rp\.?\s*/i, '').replace(/\s/g, '');
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d+(,\d{1,2})?$/.test(s)) s = s.replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    return Math.round(Number(s));
  }
  W.lfParseRupiah = parseRupiah;
  function nowIso() { return new Date().toISOString(); }
  /* Tanggal "YYYY-MM-DD" (lokal) dari teks ISO maupun timestamp angka. */
  function isoDay(v) {
    if (v == null || v === '' || v === true) return '';
    if (typeof v === 'number' || /^\d{10,}$/.test(String(v))) { var d = new Date(Number(v)); if (isNaN(d)) return ''; return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
    var s = String(v); if (s.length > 10 && s.indexOf('T') === 10) { var t = new Date(s); if (!isNaN(t)) return isoDay(t.getTime()); }
    return s.slice(0, 10);
  }
  W.lfIsoDay = isoDay;

  /* ------------------------------------------------------- pembayaran & tagihan */
  function lfVerified(o) {
    if (!o) return false;
    var paid = n0(o.paid);
    if (paid <= 0) return false;
    if (o.acceptedAt) return true;
    if (Array.isArray(o.payments) && o.payments.some(function (p) { return p && n0(p.amount) > 0; })) return true;
    /* Data lama: pesanan yang sudah diserahkan/dikembalikan/selesai dianggap pembayarannya sah. */
    return !!(o.handedAt || o.rentalReturned === true || o.status === 'Selesai');
  }
  W.lfVerified = lfVerified;

  function lfMoney(o) {
    var x = o.extra || {};
    var total = Math.max(0, Math.round(n0(o.price)));
    var ship = Math.max(0, Math.round(n0(x.shipping)));
    var disc = Math.max(0, Math.round(n0(x.discount)));
    var late = Math.max(0, Math.round(n0(x.lateFee)));
    var sub = total - ship + disc - late;
    if (sub < 0) { /* data lama tidak konsisten: jangan tampilkan angka negatif */
      late = Math.max(0, late + sub); sub = total - ship + disc - late;
      if (sub < 0) { ship = Math.max(0, ship + sub); sub = total - ship + disc - late; }
      sub = Math.max(0, sub);
    }
    var recorded = Math.max(0, Math.round(n0(o.paid)));
    var verified = lfVerified(o);
    var received = verified ? recorded : 0;
    return {
      subtotal: sub, shipping: ship, discount: disc, lateFee: late, total: total,
      recorded: recorded, verified: verified, received: received,
      pendingDp: verified ? 0 : recorded,
      remaining: Math.max(0, total - received),
      settled: received >= total
    };
  }
  W.lfMoney = lfMoney;

  function lfPayments(o) {
    var m = lfMoney(o);
    if (!m.verified) return [];
    var list = (Array.isArray(o.payments) ? o.payments : []).filter(function (p) { return p && n0(p.amount) > 0; })
      .map(function (p) { return Object.assign({}, p, { amount: Math.round(n0(p.amount)) }); });
    var sum = list.reduce(function (s, p) { return s + p.amount; }, 0);
    if (sum < m.received) {
      list.push({
        id: 'legacy', legacy: true, amount: m.received - sum,
        date: isoDay(o.acceptedAt || o.handedAt || o.rentalReturnedAt || o.createdAt),
        method: lfPayment(o),
        kind: list.length ? 'Pembayaran' : (m.received >= m.total ? 'Pelunasan' : 'DP')
      });
    }
    return list;
  }
  W.lfPayments = lfPayments;

  /* ------------------------------------------------------------------- status */
  function legacyRentalReturned(o) {
    return o.status === 'Selesai' && o.rentalReturned !== true && !o.handedAt && !o.acceptedAt && !Array.isArray(o.payments);
  }
  function lfOrderStatus(o) {
    if (isCancelled(o)) return 'Dibatalkan';
    var m = lfMoney(o), today = todayIso();
    if (o.orderType === 'Sewa') {
      if (o.rentalReturned === true || legacyRentalReturned(o)) return m.settled && m.total > 0 ? 'Selesai' : (m.total === 0 ? 'Selesai' : 'Menunggu Pelunasan');
      if (retDate(o) < today) return 'Terlambat';
      if (o.handedAt) return 'Sedang Disewa';
      if (!m.verified && m.total > 0) return 'Menunggu DP';
      if (o.status === 'Dirangkai' || o.status === 'Dipersiapkan' || getDaysUntil(handoverDate(o)) <= 1) return 'Dipersiapkan';
      return 'Dikonfirmasi';
    }
    if (o.handedAt || o.status === 'Selesai') return m.settled ? 'Selesai' : 'Menunggu Pelunasan';
    if (!m.verified && m.total > 0) return 'Menunggu DP';
    if (o.deadline && o.deadline < today) return 'Terlambat';
    if (o.status === 'Dirangkai' || getDaysUntil(o.deadline) <= 1) return 'Dirangkai';
    return 'Dikonfirmasi';
  }
  W.lfOrderStatus = lfOrderStatus;
  W.lfOrderBucket = function (o) { var st = lfOrderStatus(o); return st === 'Selesai' ? 'history' : st === 'Dibatalkan' ? 'cancelled' : 'active'; };

  function lfActionDate(o) {
    var st = lfOrderStatus(o);
    if (o.orderType === 'Sewa') {
      if (st === 'Menunggu Pelunasan') return isoDay(o.rentalReturnedAt) || retDate(o);
      if (o.handedAt || st === 'Terlambat') return retDate(o);
      return handoverDate(o);
    }
    if (st === 'Menunggu Pelunasan') return isoDay(o.handedAt) || o.deadline;
    return o.deadline;
  }
  W.lfActionDate = lfActionDate;
  function lfPriority(o) {
    var st = lfOrderStatus(o), d = lfActionDate(o) || '9999-12-31', t = todayIso();
    if (st === 'Terlambat') return 0;
    if (d <= t) return 1;
    return 2;
  }
  W.lfSortActive = function (a, b) {
    var pa = lfPriority(a), pb = lfPriority(b);
    if (pa !== pb) return pa - pb;
    var da = lfActionDate(a) || '9999-12-31', db = lfActionDate(b) || '9999-12-31';
    if (da !== db) return da < db ? -1 : 1;
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  };

  /* Pesanan dibatalkan tidak boleh mengunci stok sewa. */
  var skipCancelled = 0, baseGetOrders = W.getOrders;
  W.getOrders = function () {
    var list = baseGetOrders.apply(this, arguments);
    return skipCancelled ? list.filter(function (o) { return !isCancelled(o); }) : list;
  };
  ['getRentedQtyOnRange', 'getActiveRentedDisplayQty', 'getOverlappingRentalInfo', 'getEarliestRentalReturnInfo', 'getTotalStockCapacity', 'renderVisualCalendar', 'lfCalendarList', 'getUpcomingReminders']
    .forEach(function (name) {
      var f = W[name]; if (typeof f !== 'function') return;
      W[name] = function () { skipCancelled++; try { return f.apply(this, arguments); } finally { skipCancelled--; } };
    });

  /* --------------------------------------------------------- daftar pesanan */
  var DELIVERY_LABEL = { 'Ambil di toko': 'Ambil di tempat', 'Antar toko': 'Antar ke Pembeli', 'Kurir': 'Kirim menggunakan Kurir' };
  function dateLabel(v) { if (!v) return '—'; var d = new Date(isoDay(v) + 'T12:00:00'); return isNaN(d) ? esc(v) : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); }
  W.lfDateLabel = dateLabel;

  W.renderOrders = function () {
    var orders = getOrders();
    document.querySelectorAll('.lf-archive-tabs button').forEach(function (b) {
      var key = b.dataset.bucket;
      b.classList.toggle('selected', key === lfBucket);
      b.setAttribute('aria-pressed', String(key === lfBucket));
      b.querySelector('b').textContent = orders.filter(function (o) { return lfOrderBucket(o) === key; }).length;
    });
    lfDashboard(orders);
    var periodOrders = filterOrdersByPeriod(orders, currentPeriod);
    var query = ($('search-order').value || '').toLowerCase().trim();
    var statusFilter = $('status-filter').value;
    var crmMap = buildCustomerStatsMap();
    var filtered = periodOrders.filter(function (o) {
      var hay = [o.customer, o.item, o.category, lfReportCategory(o.category), o.paymentMethod, o.orderType, o.id, o.phone].join(' ').toLowerCase();
      var st = lfOrderStatus(o);
      var matchStatus = statusFilter === 'all' || st === statusFilter;
      return (!query || hay.indexOf(query) !== -1) && matchStatus && lfOrderBucket(o) === lfBucket;
    });
    if (lfBucket === 'active') filtered.sort(lfSortActive);
    else filtered.sort(function (a, b) { return String(lfActionDate(b) || b.deadline || '').localeCompare(String(lfActionDate(a) || a.deadline || '')); });

    var listEl = $('orders-list');
    if (!filtered.length) {
      listEl.innerHTML = '<div class="empty-state">' + (lfBucket === 'active' ? 'Tidak ada pesanan aktif pada filter ini.' : lfBucket === 'history' ? 'Belum ada pesanan selesai pada filter ini.' : 'Tidak ada pesanan dibatalkan pada filter ini.') + '</div>';
      return;
    }
    listEl.innerHTML = filtered.map(function (o) { return orderCard(o, crmMap); }).join('');
  };

  function orderCard(o, crmMap) {
    var m = lfMoney(o), st = lfOrderStatus(o), isSewa = o.orderType === 'Sewa', id = esc(o.id);
    var hpp = n0(o.costFlower) + n0(o.costWrap) + n0(o.costOther);
    var profit = m.total - hpp;
    var progress = m.total > 0 ? Math.min(100, Math.max(0, m.received / m.total * 100)) : 0;
    var badgeClass = st === 'Selesai' ? 'badge-selesai' : st === 'Terlambat' ? 'badge-urgent' : (st === 'Menunggu DP' || st === 'Menunggu Pelunasan') ? 'badge-pending' : st === 'Dibatalkan' ? 'badge-urgent' : 'badge-proses';
    var delivery = DELIVERY_LABEL[(o.extra || {}).delivery] || (o.extra || {}).delivery || '';
    var cust = crmMap[String(o.customer || '').trim().toLowerCase()];
    var vip = cust && cust.count >= 2 ? ' <span class="badge badge-vip">Setia ' + cust.count + 'x</span>' : '';
    var payState = m.verified ? (m.remaining > 0 ? 'DP diterima' : 'Lunas') : (m.recorded > 0 ? 'DP belum diverifikasi' : 'Belum bayar');
    var breakdown = '<div class="lf-pay-break"><span>Subtotal ' + rp(m.subtotal) + '</span>' + (m.shipping ? '<span>Ongkir ' + rp(m.shipping) + '</span>' : '') + (m.discount ? '<span>Diskon −' + rp(m.discount) + '</span>' : '') + (m.lateFee ? '<span>Denda ' + rp(m.lateFee) + '</span>' : '') + '</div>';
    var payHist = lfPayments(o);
    var histHtml = payHist.length ? '<div class="lf-pay-hist"><small>Riwayat pembayaran</small>' + payHist.map(function (p) {
      return '<div><span>' + esc(p.kind || 'Pembayaran') + ' · ' + dateLabel(p.date) + (p.method ? ' · ' + esc(p.method) : '') + '</span><b>' + rp(p.amount) + '</b></div>';
    }).join('') + '</div>' : '';
    var pendingNote = !m.verified && m.recorded > 0 ? '<div class="lf-pay-pending">DP tercatat ' + rp(m.recorded) + ' — menunggu verifikasi admin</div>' : '';

    var actions = '';
    if (st !== 'Dibatalkan') {
      actions += '<button type="button" class="btn-sm pink lf-main-action" onclick="openNota(&#39;' + id + '&#39;)">' + (m.verified ? 'Kirim Nota' : 'Kirim Konfirmasi Pesanan &amp; Pembayaran') + '</button>';
      if (!m.verified) actions += '<button type="button" class="btn-sm green" onclick="lfAccept(&#39;' + id + '&#39;)">Konfirmasi Pembayaran Diterima</button>';
      else if (m.remaining > 0) actions += '<button type="button" class="btn-sm green" onclick="markPaid(&#39;' + id + '&#39;)">Terima Pelunasan</button>';
      if (m.verified && !o.handedAt && o.status !== 'Selesai' && o.rentalReturned !== true) actions += '<button type="button" class="btn-sm" onclick="lfHandover(&#39;' + id + '&#39;)">Konfirmasi Penyerahan</button>';
      if (isSewa && o.handedAt && o.rentalReturned !== true) actions += '<button type="button" class="btn-sm blue" onclick="markRentalReturned(&#39;' + id + '&#39;)">Konfirmasi Pengembalian</button>';
    }
    var menu = '<details class="lf-order-menu"><summary>Opsi pesanan <span>···</span></summary><div>' +
      (st !== 'Dibatalkan' ? '<button type="button" class="btn-sm" onclick="openNota(&#39;' + id + '&#39;,true)">Kirim ulang konfirmasi</button><button type="button" class="btn-sm" onclick="editOrder(&#39;' + id + '&#39;)">Edit pesanan</button>' : '') +
      (st === 'Dibatalkan' ? '<button type="button" class="btn-sm" onclick="lfRestoreOrder(&#39;' + id + '&#39;)">Pulihkan pesanan</button>' : (st !== 'Selesai' ? '<button type="button" class="btn-sm" onclick="lfCancelOrder(&#39;' + id + '&#39;)">Batalkan pesanan</button>' : '')) +
      '<button type="button" class="btn-sm danger" onclick="deleteOrder(&#39;' + id + '&#39;)">Hapus pesanan</button></div></details>';

    var card = '<article class="card lf-order-card">' +
      '<div class="lf-order-head"><div class="lf-order-identity"><div class="lf-order-avatar">' + esc(String(o.customer || '?').trim().slice(0, 1).toUpperCase()) + '</div><div><div class="lf-order-category">' + esc(lfReportCategory(o.category)) + '</div><div class="order-name">' + esc(o.customer) + vip + '</div><small>' + id + '</small></div></div><span class="badge ' + badgeClass + '">' + esc(st) + '</span></div>' +
      '<div class="lf-order-detail"><small>' + (isSewa ? 'Tema warna / detail' : 'Detail pesanan') + '</small><div>' + esc(o.item || '—') + '</div></div>' +
      '<div class="lf-order-dates"><div><small>' + (isSewa ? 'Tanggal acara' : 'Jadwal penyerahan') + '</small><strong>' + dateLabel(o.deadline) + '</strong></div>' +
      (isSewa ? '<div><small>Penyerahan</small><strong>' + dateLabel(handoverDate(o)) + (o.handedAt ? ' ✓' : '') + '</strong></div><div><small>Batas kembali</small><strong>' + dateLabel(retDate(o)) + '</strong></div>' : '') + '</div>' +
      '<div class="lf-order-contact">' + (delivery ? '<span>' + esc(delivery) + '</span>' : '') + (o.phone ? '<span>WA ' + esc(o.phone) + '</span>' : '') + (o.address ? '<span>' + esc(o.address) + '</span>' : '') + '</div>' +
      '<div class="lf-order-payment"><div class="lf-payment-head"><div><small>Total tagihan</small><strong>' + rp(m.total) + '</strong></div><span class="lf-pay-state">' + payState + '</span></div>' + breakdown +
      '<div class="lf-pay-track"><i style="width:' + progress + '%"></i></div><div class="lf-pay-labels"><span>Diterima <b>' + rp(m.received) + '</b></span><span>Sisa <b>' + rp(m.remaining) + '</b></span></div>' + pendingNote + histHtml + '</div>' +
      '<details class="lf-order-more"><summary>Rincian modal &amp; laba</summary><div class="order-finance"><div class="fin-col"><span>Modal (HPP' + (n0((o.extra || {}).courier) ? ', termasuk kurir ' + rp((o.extra || {}).courier) : '') + ')</span><strong>' + rp(hpp) + '</strong></div><div class="fin-col"><span>Estimasi laba</span><strong style="color:' + (profit < 0 ? 'var(--red)' : 'var(--green)') + '">' + rp(profit) + '</strong></div></div></details>' +
      (actions ? '<div class="order-actions">' + actions + '</div>' : '') + menu + '</article>';
    if (lfBucket !== 'active') {
      return '<details class="lf-archive-card"><summary><span><strong>' + esc(o.customer) + '</strong><small>' + esc(lfReportCategory(o.category)) + ' · ' + dateLabel(o.deadline) + '</small></span><span><strong>' + rp(m.total) + '</strong><small>' + esc(st) + ' ▾</small></span></summary>' + card + '</details>';
    }
    return card;
  }

  /* ------------------------------------------------------ batal & pulihkan */
  W.lfCancelOrder = function (id) {
    var a = getOrders(), o = a.find(function (x) { return String(x.id) === String(id); });
    if (!o || isCancelled(o)) return;
    if (!confirm('Batalkan pesanan ' + o.customer + '? Riwayat pembayaran tetap disimpan.')) return;
    var restore = false;
    if (Array.isArray(o.pickedStocks) && o.pickedStocks.length) {
      if (o.orderType !== 'Sewa') restore = confirm('Kembalikan bahan/stok dari pesanan ini ke Stok Barang?\nPilih Batal bila bahan sudah terpakai.');
      else restore = o.stockDeductedOnRent === true && o.rentalReturned !== true;
    }
    if (restore) {
      var stocks = getStocks();
      o.pickedStocks.forEach(function (p) {
        var s = stocks.find(function (x) { return x.id === p.stockId; });
        if (s) { s.qty = n0(s.qty) + n0(p.qty); if (s.qty > n0(s.initialQty)) s.initialQty = s.qty; }
      });
      saveStocks(stocks);
      o.stockDeductedOnRent = false;
      o.stockRestoredOnCancel = true;
    }
    o.statusBeforeCancel = o.status || '';
    o.status = 'Dibatalkan';
    o.cancelledAt = nowIso();
    saveOrdersList(a);
    appendAuditLog('Batalkan Pesanan', o.customer + ' (' + o.id + ') dibatalkan.');
    renderOrders(); if (typeof renderStocks === 'function') renderStocks();
  };
  W.lfRestoreOrder = function (id) {
    var a = getOrders(), o = a.find(function (x) { return String(x.id) === String(id); });
    if (!o || !isCancelled(o)) return;
    if (o.stockRestoredOnCancel && o.orderType !== 'Sewa') {
      alert('Stok bahan pesanan ini sudah dikembalikan saat pembatalan. Edit pesanan untuk memilih ulang stok bila diperlukan.');
      o.pickedStocks = [];
    }
    /* Sewa yang box-nya masih di pelanggan: potong ulang stok yang dikembalikan saat dibatalkan (sekali). */
    if (o.stockRestoredOnCancel && o.orderType === 'Sewa' && o.handedAt && o.rentalReturned !== true && Array.isArray(o.pickedStocks)) {
      var stocks = getStocks();
      o.pickedStocks.forEach(function (p) {
        var s = stocks.find(function (x) { return x.id === p.stockId; });
        if (s) s.qty = Math.max(0, n0(s.qty) - n0(p.qty));
      });
      saveStocks(stocks);
      o.stockDeductedOnRent = true;
    }
    o.status = o.statusBeforeCancel && o.statusBeforeCancel !== 'Dibatalkan' ? o.statusBeforeCancel : 'Antrean';
    delete o.cancelledAt; delete o.statusBeforeCancel; delete o.stockRestoredOnCancel;
    saveOrdersList(a);
    appendAuditLog('Pulihkan Pesanan', o.customer + ' (' + o.id + ') dipulihkan.');
    renderOrders();
  };

  /* ------------------------------------------------------------- penyerahan */
  W.lfHandover = function (id) {
    var a = getOrders(), o = a.find(function (x) { return String(x.id) === String(id); });
    if (!o || o.handedAt || o.rentalReturned === true) return;
    if (!confirm('Konfirmasi pesanan ' + o.customer + ' sudah diserahkan kepada pelanggan?')) return;
    o.handedAt = todayIso();
    if (o.orderType !== 'Sewa') o.status = 'Selesai';
    saveOrdersList(a);
    appendAuditLog('Penyerahan Pesanan', o.customer + ' (' + o.id + ') diserahkan.');
    renderOrders();
  };

  /* ------------------------------------------------- modal verifikasi pembayaran */
  var payModal = null, payOrderId = null;
  function buildPayModal() {
    if (payModal) return payModal;
    payModal = document.createElement('div');
    payModal.className = 'modal-backdrop';
    payModal.id = 'lf-pay-modal';
    payModal.innerHTML = '<div class="modal" role="dialog" aria-labelledby="lf-pay-title">' +
      '<h3 id="lf-pay-title">Konfirmasi Pembayaran</h3><div id="lf-pay-info" class="lf-pay-info"></div>' +
      '<form id="lf-pay-form" novalidate><div class="form-group"><label for="lf-pay-amount">Nominal yang benar-benar diterima (Rp)</label><input id="lf-pay-amount" inputmode="numeric" autocomplete="off" required /></div>' +
      '<div class="grid-2"><div class="form-group"><label for="lf-pay-method">Metode</label><select id="lf-pay-method"><option value="Transfer">Transfer</option><option value="Cash">Cash</option><option value="QRIS">QRIS</option></select></div>' +
      '<div class="form-group"><label for="lf-pay-date">Tanggal diterima</label><input type="date" id="lf-pay-date" required /></div></div>' +
      '<div id="lf-pay-error" class="lf-form-error" role="alert"></div>' +
      '<div class="grid-2"><button type="button" class="btn-sm" id="lf-pay-cancel">Batal</button><button type="submit" class="btn-primary" id="lf-pay-save">Simpan pembayaran</button></div></form></div>';
    document.body.appendChild(payModal);
    payModal.addEventListener('click', function (e) { if (e.target === payModal) closePay(); });
    $('lf-pay-cancel').onclick = closePay;
    $('lf-pay-form').onsubmit = function (e) { e.preventDefault(); savePay(); };
    return payModal;
  }
  function closePay() { if (payModal) payModal.classList.remove('show'); payOrderId = null; }
  function openPay(id, mode) {
    var o = getOrders().find(function (x) { return String(x.id) === String(id); });
    if (!o) return;
    buildPayModal();
    payOrderId = id;
    var m = lfMoney(o);
    $('lf-pay-title').textContent = mode === 'settle' ? 'Terima Pelunasan' : 'Konfirmasi Pembayaran Diterima';
    $('lf-pay-info').innerHTML = '<div><span>' + esc(o.customer) + '</span><b>' + esc(o.id) + '</b></div><div><span>Total tagihan</span><b>' + rp(m.total) + '</b></div>' +
      (m.received ? '<div><span>Sudah diterima</span><b>' + rp(m.received) + '</b></div>' : '') +
      (!m.verified && m.recorded ? '<div><span>DP tercatat (belum diverifikasi)</span><b>' + rp(m.recorded) + '</b></div>' : '') +
      '<div><span>Sisa</span><b>' + rp(m.remaining) + '</b></div>';
    var suggest = mode === 'settle' ? m.remaining : (m.recorded || m.remaining);
    $('lf-pay-amount').value = suggest ? String(suggest) : '';
    var method = lfPayment(o);
    $('lf-pay-method').value = ['Cash', 'Transfer', 'QRIS'].indexOf(method) > -1 ? method : 'Transfer';
    $('lf-pay-date').value = todayIso();
    $('lf-pay-error').textContent = '';
    payModal.dataset.mode = mode || 'verify';
    payModal.classList.add('show');
    setTimeout(function () { try { $('lf-pay-amount').focus(); } catch (e) {} }, 60);
  }
  function savePay() {
    var a = getOrders(), o = a.find(function (x) { return String(x.id) === String(payOrderId); });
    var err = $('lf-pay-error');
    if (!o) { err.textContent = 'Pesanan tidak ditemukan.'; return; }
    var m = lfMoney(o);
    var amt = parseRupiah($('lf-pay-amount').value);
    var date = $('lf-pay-date').value || todayIso();
    var method = $('lf-pay-method').value;
    if (!Number.isFinite(amt) || amt <= 0) { err.textContent = 'Masukkan nominal pembayaran yang valid (angka positif).'; return; }
    if (m.received + amt > m.total) { err.textContent = 'Nominal melebihi sisa tagihan (' + rp(m.remaining) + ').'; return; }
    if (date > todayIso()) { err.textContent = 'Tanggal pembayaran tidak boleh di masa depan.'; return; }
    var history = lfPayments(o);
    var after = m.received + amt;
    var kind = after >= m.total ? (m.received > 0 ? 'Pelunasan' : 'Lunas') : (m.received > 0 ? 'Cicilan' : 'DP');
    history.push({ id: 'PAY-' + Date.now(), amount: amt, method: method, date: date, kind: kind, at: nowIso() });
    o.payments = history.map(function (p) { var c = Object.assign({}, p); delete c.legacy; return c; });
    o.paid = after;
    o.paymentMethod = method;
    if (!o.acceptedAt) o.acceptedAt = nowIso();
    if (o.rentalReturned === true) o.status = lfOrderStatus(o);
    saveOrdersList(a);
    appendAuditLog(kind === 'DP' ? 'Verifikasi DP' : 'Pembayaran Diterima', o.customer + ' (' + o.id + ') ' + kind + ' ' + rp(amt) + ' via ' + method);
    closePay();
    renderOrders();
    try { renderFinance(); } catch (e) {}
  }
  W.lfAccept = function (id) { openPay(id, 'verify'); };
  W.markPaid = function (id) { openPay(id, 'settle'); };

  /* Pengembalian sewa: setelah dikembalikan status dihitung ulang dari data. */
  var baseReturn = W.markRentalReturned;
  W.markRentalReturned = function (id) {
    var before = getOrders().find(function (x) { return String(x.id) === String(id); });
    if (before && !before.handedAt) { alert('Konfirmasi penyerahan box terlebih dahulu sebelum mencatat pengembalian.'); return; }
    return baseReturn.apply(this, arguments);
  };

  /* ------------------------------------------------------ form: item & tagihan */
  if (Array.isArray(W.LF_FIELDS) && !LF_FIELDS.some(function (f) { return f[0] === 'discount'; })) LF_FIELDS.push(['discount', 'Diskon', 'number']);
  var formItems = [];
  W.lfFormItems = function () { return formItems; };

  function readItems() {
    return formItems.map(function (r) {
      return { name: String(r.name || '').trim(), qty: Math.round(n0(r.qty)), price: parseRupiah(r.price) };
    }).filter(function (r) { return r.name || r.price; });
  }
  function itemsTotal(items) { return items.reduce(function (s, r) { return s + (Number.isFinite(r.price) ? r.price : 0) * Math.max(0, r.qty); }, 0); }

  function renderItems() {
    var list = $('lf-items-list'); if (!list) return;
    list.innerHTML = '';
    formItems.forEach(function (r, i) {
      var row = document.createElement('div');
      row.className = 'lf-item-row';
      row.innerHTML = '<input class="lf-item-name" placeholder="Nama item (contoh: Buket Bunga Premium - Pink Rose)" maxlength="120" />' +
        '<input class="lf-item-qty" type="number" min="1" step="1" inputmode="numeric" aria-label="Qty" />' +
        '<input class="lf-item-price" inputmode="numeric" placeholder="Harga satuan" aria-label="Harga satuan" />' +
        '<button type="button" class="btn-sm danger" aria-label="Hapus item">×</button>';
      var inName = row.children[0], inQty = row.children[1], inPrice = row.children[2];
      inName.value = r.name || ''; inQty.value = r.qty || 1; inPrice.value = r.price === '' || r.price == null ? '' : r.price;
      inName.oninput = function () { r.name = inName.value; };
      inQty.oninput = function () { r.qty = inQty.value; syncItems(); };
      inPrice.oninput = function () { r.price = inPrice.value; syncItems(); };
      row.children[3].onclick = function () { formItems.splice(i, 1); renderItems(); syncItems(); };
      list.appendChild(row);
    });
    var price = $('f-price');
    if (price) {
      price.readOnly = formItems.length > 0;
      price.classList.toggle('lf-readonly', formItems.length > 0);
    }
    var hint = $('lf-items-hint');
    if (hint) hint.textContent = formItems.length ? 'Subtotal dihitung otomatis dari item di atas.' : 'Opsional: rinci beberapa item agar tampil per baris di nota.';
  }
  function syncItems() {
    if (formItems.length) {
      var items = readItems();
      $('f-price').value = itemsTotal(items);
      orderManualPriceOverridden = true;
    }
    calcFormHpp();
  }
  W.lfItemAdd = function () {
    if (!formItems.length) {
      var cat = $('f-category').value, det = ($('f-item').value || '').trim();
      var cur = parseRupiah($('f-price').value);
      formItems.push({ name: lfReportCategory(cat) + (det ? ' (' + det + ')' : ''), qty: 1, price: Number.isFinite(cur) ? cur : 0 });
    } else formItems.push({ name: '', qty: 1, price: '' });
    orderManualPriceOverridden = true;
    renderItems(); syncItems();
  };
  W.lfItemsReset = function (list) {
    formItems = (Array.isArray(list) ? list : []).map(function (r) { return { name: r.name, qty: r.qty || 1, price: r.price }; });
    renderItems();
  };

  function lfFormCalc() {
    var errors = [];
    var items = readItems();
    if (formItems.length) {
      items.forEach(function (r, i) {
        if (!r.name) errors.push('Nama item ke-' + (i + 1) + ' belum diisi.');
        if (!(r.qty >= 1)) errors.push('Qty item ke-' + (i + 1) + ' minimal 1.');
        if (!Number.isFinite(r.price)) errors.push('Harga item ke-' + (i + 1) + ' tidak valid.');
      });
    }
    var subtotal = formItems.length ? itemsTotal(items) : parseRupiah($('f-price').value);
    if (!Number.isFinite(subtotal)) { errors.push('Subtotal pesanan harus angka 0 atau lebih.'); subtotal = 0; }
    var pickup = $('lf-delivery').value === 'Ambil di toko';
    var shipEl = $('lf-shipping');
    shipEl.disabled = pickup; shipEl.classList.toggle('lf-readonly', pickup);
    shipEl.placeholder = pickup ? 'Tidak ada ongkir (ambil di tempat)' : '0';
    if (pickup && shipEl.value !== '' && shipEl.value !== '0') { shipEl.dataset.lfPrevShip = shipEl.value; shipEl.value = '0'; }
    else if (!pickup && shipEl.value === '0' && shipEl.dataset.lfPrevShip) { shipEl.value = shipEl.dataset.lfPrevShip; delete shipEl.dataset.lfPrevShip; }
    var shipRaw = parseRupiah(shipEl.value);
    if (!pickup && !Number.isFinite(shipRaw)) errors.push('Ongkir harus angka 0 atau lebih.');
    var shipping = pickup ? 0 : (Number.isFinite(shipRaw) ? shipRaw : 0);
    var discount = parseRupiah(($('lf-discount') || {}).value);
    if (!Number.isFinite(discount)) { errors.push('Diskon harus angka 0 atau lebih.'); discount = 0; }
    var late = Math.max(0, Math.round(n0(($('lf-lateFee') || {}).value)));
    if (discount > subtotal + shipping) errors.push('Diskon tidak boleh melebihi subtotal + ongkir.');
    var total = Math.max(0, subtotal + shipping - discount + late);
    var editId = $('edit-id').value;
    var prev = editId ? getOrders().find(function (x) { return String(x.id) === String(editId); }) : null;
    var prevVerified = prev ? lfVerified(prev) : false;
    var paid;
    if (prevVerified) paid = Math.round(n0(prev.paid));
    else {
      paid = parseRupiah($('f-paid').value);
      if (!Number.isFinite(paid)) { errors.push('DP harus angka 0 atau lebih.'); paid = 0; }
    }
    if (paid > total) errors.push(prevVerified ? 'Total tagihan baru (' + rp(total) + ') lebih kecil dari pembayaran yang sudah diterima (' + rp(paid) + ').' : 'DP tidak boleh melebihi total tagihan.');
    return { items: formItems.length ? items : [], subtotal: subtotal, shipping: shipping, pickup: pickup, discount: discount, lateFee: late, total: total, paid: paid, verified: prevVerified, remaining: Math.max(0, total - paid), errors: errors };
  }
  W.lfFormCalc = lfFormCalc;

  W.lfShowTotal = function () {};
  W.calcFormHpp = function () {
    var c = lfFormCalc();
    var box = $('lf-live-total');
    if (box) {
      box.className = 'lf-live-summary';
      box.innerHTML = '<div><span>Subtotal pesanan</span><b>' + rp(c.subtotal) + '</b></div>' +
        '<div><span>Ongkos kirim' + (c.pickup ? ' (ambil di tempat)' : '') + '</span><b>' + rp(c.shipping) + '</b></div>' +
        (c.discount ? '<div><span>Diskon</span><b>−' + rp(c.discount) + '</b></div>' : '') +
        (c.lateFee ? '<div><span>Denda sewa</span><b>' + rp(c.lateFee) + '</b></div>' : '') +
        '<div class="lf-sum-total"><span>Total tagihan</span><b id="lf-sum-total">' + rp(c.total) + '</b></div>' +
        '<div><span>' + (c.verified ? 'Pembayaran diterima (terverifikasi)' : 'DP tercatat (belum diverifikasi)') + '</span><b>' + rp(c.paid) + '</b></div>' +
        '<div class="lf-sum-remain"><span>Sisa pembayaran</span><b id="lf-sum-remain">' + rp(c.remaining) + '</b></div>' +
        (c.errors.length ? '<div class="lf-form-error">' + c.errors.map(esc).join('<br>') + '</div>' : '');
    }
    var totals = getOrderPickedModalTotals();
    var hpp = totals.totalStockModal + lfEffectiveCost();
    var profit = c.total - hpp;
    var pct = c.total > 0 ? Math.round(profit / c.total * 100) : 0;
    $('prev-hpp').textContent = rp(hpp);
    var pe = $('prev-profit');
    pe.textContent = rp(profit) + ' (' + pct + '%)';
    pe.style.color = profit < 0 ? 'var(--red)' : 'var(--pink-dark)';
  };

  /* Harga otomatis: biaya kurir tidak ikut dimarkup karena ongkir ditagih terpisah. */
  W.applyAutoMarginToOrderPrice = function (forceEnable) {
    if (forceEnable) orderManualPriceOverridden = false;
    if (formItems.length) { calcFormHpp(); return; }
    var totals = getOrderPickedModalTotals();
    var other = n0($('f-cost-other').value) + n0($('lf-nominal').value);
    var hpp = totals.totalStockModal + other;
    var marginPct = n0(getHppSettings().marginPercent);
    $('f-price').value = Math.round(hpp + hpp * (marginPct / 100));
    calcFormHpp();
  };

  var baseApplyPromo = W.applyBoxPromoPackage;
  W.applyBoxPromoPackage = function (promoId) {
    var r = baseApplyPromo.apply(this, arguments);
    if (formItems.length) {
      var pkg = getBoxPromoPackages().find(function (x) { return x.id === promoId; });
      if (pkg) { formItems[0] = { name: 'Sewa Box Hantaran (' + pkg.qty + ' Box)', qty: 1, price: n0(pkg.price) }; renderItems(); syncItems(); }
    }
    return r;
  };

  var baseResetFields = W.resetFormFieldsOnly;
  W.resetFormFieldsOnly = function () {
    var r = baseResetFields.apply(this, arguments);
    formItems = []; renderItems();
    var d = $('lf-discount'); if (d) d.value = 0;
    unlockPaid();
    return r;
  };
  function unlockPaid() {
    var sh = $('lf-shipping'); if (sh) delete sh.dataset.lfPrevShip;
    var p = $('f-paid'); if (!p) return;
    p.readOnly = false; p.classList.remove('lf-readonly');
    var l = $('lf-paid-label'); if (l) l.textContent = 'DP disepakati / tercatat (Rp)';
    var h = $('lf-paid-hint'); if (h) h.textContent = 'Belum dianggap diterima sampai admin menekan "Konfirmasi Pembayaran Diterima".';
  }

  var baseEdit = W.editOrder;
  W.editOrder = function (id) {
    var sh0 = $('lf-shipping'); if (sh0) delete sh0.dataset.lfPrevShip;
    var r = baseEdit.apply(this, arguments);
    var o = getOrders().find(function (x) { return String(x.id) === String(id); });
    if (!o) return r;
    var m = lfMoney(o);
    formItems = Array.isArray(o.lineItems) ? o.lineItems.map(function (x) { return { name: x.name, qty: x.qty, price: x.price }; }) : [];
    renderItems();
    $('f-price').value = formItems.length ? itemsTotal(readItems()) : m.subtotal;
    $('lf-discount').value = m.discount;
    $('lf-shipping').value = m.shipping;
    if (m.verified) {
      var p = $('f-paid'); p.value = m.received; p.readOnly = true; p.classList.add('lf-readonly');
      $('lf-paid-label').textContent = 'Pembayaran diterima (terverifikasi)';
      $('lf-paid-hint').textContent = 'Tambahan pembayaran dicatat lewat tombol "Terima Pelunasan" pada kartu pesanan.';
    } else unlockPaid();
    orderManualPriceOverridden = true;
    lfVisibility();
    calcFormHpp();
    return r;
  };

  W.saveOrder = function (e) {
    e.preventDefault();
    var orders = getOrders();
    var editId = $('edit-id').value;
    var prevOrder = editId ? orders.find(function (x) { return String(x.id) === String(editId); }) : null;
    var totals = getOrderPickedModalTotals();
    var orderTypeVal = $('f-order-type').value || 'Beli';
    var isSewa = orderTypeVal === 'Sewa';
    var deadlineVal = $('f-deadline').value;
    if (!deadlineVal) { alert('Isi tanggal acara / ambil.'); return; }
    var returnDateVal = isSewa ? ($('f-return-date').value || addDaysToIso(deadlineVal, 2)) : '';
    if (isSewa && returnDateVal < deadlineVal) { alert('Tanggal kembali tidak boleh sebelum tanggal acara.'); return; }
    var c = lfFormCalc();
    if (c.errors.length) { alert(c.errors.join('\n')); calcFormHpp(); return; }
    var stocks = getStocks();
    for (var i = 0; i < orderPickedStocks.length; i++) {
      var ps = orderPickedStocks[i];
      var stObj = stocks.find(function (s) { return s.id === ps.stockId; });
      if (!stObj) continue;
      var availMax = getAvailableStockQty(stObj, editId, deadlineVal);
      if (ps.qty > availMax) {
        var conflicts = getOverlappingRentalInfo(stObj.id, deadlineVal, editId);
        alert('Stok "' + stObj.name + '" pada tanggal ' + deadlineVal + ' hanya tersisa ' + availMax + ' ' + stObj.unit + '.' +
          (conflicts.length ? '\nJadwal sewa bentrok: ' + conflicts.map(function (x) { return x.customer + ' (' + x.qty + ' unit, ' + x.startDate + ' s/d ' + x.returnDate + ')'; }).join('; ') : ''));
        return;
      }
    }
    var extra = lfReadExtra();
    extra.shipping = c.shipping; extra.discount = c.discount; extra.subtotal = c.subtotal; extra.lateFee = c.lateFee;
    if (!$('f-payment-method').value) { alert('Pilih Cash, Transfer, atau QRIS.'); return; }
    if (extra.depositReturned > extra.deposit) { alert('Deposit dikembalikan tidak boleh melebihi deposit diterima.'); return; }
    if (n0(extra.courier) < 0 || n0(extra.nominal) < 0 || n0(extra.service) < 0) { alert('Biaya tidak boleh negatif.'); return; }

    var stockChanged = false;
    if (prevOrder && Array.isArray(prevOrder.pickedStocks) && prevOrder.pickedStocks.length) {
      var prevWasSewa = prevOrder.orderType === 'Sewa';
      var shouldRestorePrev = (!prevWasSewa && !prevOrder.stockRestoredOnCancel) || (prevOrder.stockDeductedOnRent === true && prevOrder.rentalReturned !== true);
      if (shouldRestorePrev) {
        prevOrder.pickedStocks.forEach(function (oldItem) {
          var s = stocks.find(function (x) { return x.id === oldItem.stockId; });
          if (s) { s.qty = n0(s.qty) + n0(oldItem.qty); if (s.qty > n0(s.initialQty)) s.initialQty = s.qty; stockChanged = true; }
        });
      }
    }
    if (!isSewa && orderPickedStocks.length) {
      orderPickedStocks.forEach(function (newItem) {
        var s = stocks.find(function (x) { return x.id === newItem.stockId; });
        if (s) { s.qty = Math.max(0, n0(s.qty) - n0(newItem.qty)); stockChanged = true; }
      });
    }
    if (stockChanged) saveStocks(stocks);

    var data = Object.assign({}, prevOrder || {}, {
      extra: extra,
      id: editId || generateUniqueId('LF', orders),
      customer: $('f-customer').value.trim(),
      phone: $('f-phone').value.trim(),
      address: c.pickup ? ($('f-address').value.trim()) : $('f-address').value.trim(),
      category: $('f-category').value || 'Buket Bunga Segar',
      orderType: orderTypeVal,
      paymentMethod: $('f-payment-method').value,
      item: $('f-item').value.trim(),
      note: extra.notes,
      deadline: deadlineVal,
      returnDeadline: returnDateVal,
      handedAt: prevOrder && prevOrder.handedAt || null,
      rentalReturned: prevOrder ? Boolean(prevOrder.rentalReturned) : false,
      stockDeductedOnRent: false,
      costFlower: totals.costFlower,
      costWrap: totals.costWrap,
      costOther: lfEffectiveCost(),
      price: c.total,
      paid: c.paid,
      status: prevOrder ? (prevOrder.status || 'Antrean') : 'Antrean',
      pickedStocks: orderPickedStocks.map(function (x) { return Object.assign({}, x); }),
      createdAt: prevOrder ? (prevOrder.createdAt || todayIso()) : todayIso(),
      updatedAt: nowIso()
    });
    delete data.stockRestoredOnCancel;
    if (c.items.length) data.lineItems = c.items; else delete data.lineItems;
    if (!c.verified) { delete data.acceptedAt; delete data.payments; }
    if (prevOrder && prevOrder.status === 'Selesai' && !prevOrder.handedAt && data.orderType !== 'Sewa') data.status = 'Selesai';

    if (editId) {
      var idx = orders.findIndex(function (x) { return String(x.id) === String(editId); });
      if (idx > -1) orders[idx] = data;
      var pm = prevOrder ? lfMoney(prevOrder) : null;
      appendAuditLog('Edit Pesanan', data.customer + ' (' + data.id + ') - total ' + rp(data.price) + (pm && pm.total !== data.price ? ' (sebelumnya ' + rp(pm.total) + ')' : ''));
    } else {
      orders.unshift(data);
      appendAuditLog('Pesanan Baru (' + data.orderType + ')', data.customer + ' (' + data.id + ') - ' + data.item + ' (' + rp(data.price) + ')');
    }
    saveOrdersList(orders);
    resetForm();
    checkAndTriggerReminders(false);
    switchTab('orders', $('nav-orders'));
  };

  /* Nota teks lama (fallback) memakai perhitungan baru. */
  W.saveNotaChanges = function () {};

  /* ------------------------------------------------------------- keuangan */
  function paymentsByMethod(o) {
    var out = { Cash: 0, Transfer: 0, QRIS: 0, Lainnya: 0 };
    lfPayments(o).forEach(function (p) {
      var k = p.method === 'Cash / Tunai' ? 'Cash' : p.method;
      if (out[k] == null) k = lfPayment(o) === 'Metode lama' ? 'Lainnya' : (out[lfPayment(o)] != null ? lfPayment(o) : 'Lainnya');
      out[k] += p.amount;
    });
    return out;
  }
  W.renderFinance = function () {
    var orders = getOrders().filter(function (o) { return !isCancelled(o); });
    var inPeriod = filterOrdersByPeriod(orders, financePeriod);
    var counted = inPeriod.filter(function (o) {
      if (lfMoney(o).received <= 0) return false;
      if (financePayFilter === 'all') return true;
      return paymentsByMethod(o)[financePayFilter] > 0;
    });
    var omzet = 0, hppSum = 0, unpaid = 0, cash = 0, qris = 0, transfer = 0, legacy = 0, received = 0, shipRev = 0, courier = 0;
    counted.forEach(function (o) {
      var m = lfMoney(o), x = o.extra || {};
      omzet += m.total;
      hppSum += n0(o.costFlower) + n0(o.costWrap) + n0(o.costOther);
      unpaid += m.remaining;
      received += m.received;
      shipRev += m.shipping;
      courier += Math.max(0, n0(x.courier));
      var pm = paymentsByMethod(o);
      cash += pm.Cash; qris += pm.QRIS; transfer += pm.Transfer; legacy += pm.Lainnya;
    });
    var pendingDp = inPeriod.reduce(function (s, o) { return s + lfMoney(o).pendingDp; }, 0);
    var profit = omzet - hppSum, margin = omzet > 0 ? Math.round(profit / omzet * 100) : 0;
    var set = function (id, v) { var el = $(id); if (el) el.textContent = v; };
    set('stat-omzet', rp(omzet)); set('stat-count', counted.length + ' pesanan'); set('stat-profit', rp(profit));
    set('stat-margin', 'Margin ' + margin + '%'); set('stat-hpp', rp(hppSum)); set('stat-unpaid', rp(unpaid));
    set('stat-cash-in', rp(cash)); set('stat-qris-in', rp(qris)); set('stat-transfer-in', rp(transfer)); set('stat-legacy-in', rp(legacy));
    set('lf-paid-total', rp(received)); set('lf-ship-rev', rp(shipRev)); set('lf-ship-cost', rp(courier)); set('lf-ship-net', 'Selisih ongkir ' + rp(shipRev - courier)); set('lf-dp-pending', rp(pendingDp));

    var chartEl = $('finance-trend-chart');
    if (chartEl) {
      var months = [], now = new Date(), mShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      for (var i = 5; i >= 0; i--) { var d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push({ ym: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), label: mShort[d.getMonth()], omzet: 0, profit: 0 }); }
      orders.forEach(function (o) {
        var m = lfMoney(o); if (m.received <= 0) return;
        var mo = months.find(function (x) { return x.ym === String(o.deadline || '').slice(0, 7); });
        if (mo) { mo.omzet += m.total; mo.profit += m.total - (n0(o.costFlower) + n0(o.costWrap) + n0(o.costOther)); }
      });
      var maxVal = Math.max(100000, Math.max.apply(null, months.map(function (x) { return x.omzet; })));
      chartEl.innerHTML = months.map(function (mo) {
        return '<div class="chart-col"><div class="chart-bar-pair"><div class="bar-omzet" style="height:' + Math.max(0, Math.round(mo.omzet / maxVal * 98)) + 'px;" title="Omzet: ' + rp(mo.omzet) + '"></div><div class="bar-profit" style="background:' + (mo.profit < 0 ? '#b42348' : '#43866e') + ';height:' + Math.round(Math.abs(mo.profit) / maxVal * 98) + 'px;" title="Laba: ' + rp(mo.profit) + '"></div></div><div class="chart-lbl">' + mo.label + '</div></div>';
      }).join('');
    }
    var topCatEl = $('finance-top-categories');
    if (topCatEl) {
      var catMap = Object.create(null);
      counted.forEach(function (o) { var k = lfReportCategory(o.category); catMap[k] = (catMap[k] || 0) + lfMoney(o).total; });
      var catArr = Object.keys(catMap).map(function (k) { return { name: k, total: catMap[k] }; }).sort(function (a, b) { return b.total - a.total; });
      topCatEl.innerHTML = catArr.length ? catArr.slice(0, 5).map(function (x) {
        var pct = omzet > 0 ? Math.round(x.total / omzet * 100) : 0;
        return '<div style="margin-bottom:8px;"><div style="display:flex; justify-content:space-between; font-size:12px;"><strong>' + esc(x.name) + '</strong><span>' + rp(x.total) + ' (' + pct + '%)</span></div><div class="prog-track"><div class="prog-fill" style="width:' + pct + '%;"></div></div></div>';
      }).join('') : '<div style="font-size:12px; color:var(--text-muted);">Belum ada data penjualan kategori.</div>';
    }
    var br = $('finance-order-breakdown');
    if (!br) return;
    if (!counted.length) { br.innerHTML = '<div class="empty-state" style="padding:20px;">Belum ada data transaksi pada periode ini.</div>'; return; }
    br.innerHTML = counted.map(function (o) {
      var m = lfMoney(o), hpp = n0(o.costFlower) + n0(o.costWrap) + n0(o.costOther), isSewa = o.orderType === 'Sewa';
      return '<div class="fin-detail-row"><div><strong>' + esc(o.customer) + '</strong> <span class="badge ' + (isSewa ? 'badge-sewa' : 'badge-beli') + '" style="font-size:9.5px;">' + (isSewa ? 'Sewa' : 'Beli') + '</span> <span class="badge badge-pay">' + esc(lfPayment(o)) + '</span><br/><span style="color:var(--text-muted); font-size:11.5px;">' + esc(o.item) + ' (' + esc(o.deadline) + ')</span></div>' +
        '<div style="text-align:right; white-space:nowrap;"><div style="font-size:11.5px; color:var(--text-muted);">Tagihan: ' + rp(m.total) + (m.shipping ? ' (ongkir ' + rp(m.shipping) + ')' : '') + ' | Diterima: ' + rp(m.received) + ' | Modal: ' + rp(hpp) + '</div><strong style="color:var(--green);">Laba: ' + rp(m.total - hpp) + '</strong></div></div>';
    }).join('');
  };

  W.exportCSV = function () {
    var headers = ['ID', 'Jenis', 'Status', 'Pemesan', 'WA', 'Alamat', 'Kategori', 'Detail', 'Acara', 'Kembali', 'Metode_Bayar', 'Subtotal', 'Ongkir', 'Diskon', 'Denda', 'Total_Tagihan', 'Pembayaran_Diterima', 'DP_Belum_Verifikasi', 'Sisa', 'Biaya_Kurir', 'Modal_HPP', 'Laba_Kotor'];
    var rows = getOrders().map(function (o) {
      var m = lfMoney(o), hpp = n0(o.costFlower) + n0(o.costWrap) + n0(o.costOther);
      return [o.id, o.orderType || 'Beli', lfOrderStatus(o), o.customer, o.phone, o.address || '', o.category, o.item, o.deadline, o.returnDeadline || '', lfPayment(o), m.subtotal, m.shipping, m.discount, m.lateFee, m.total, m.received, m.pendingDp, m.remaining, n0((o.extra || {}).courier), hpp, m.total - hpp]
        .map(function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }).join(',');
    });
    downloadBlob([headers.join(',')].concat(rows).join('\n'), 'Laporan_Lalily_Flowers_' + todayIso() + '.csv', 'text/csv;charset=utf-8;');
  };

  /* -------------------------------------------- pengaturan cloud: rekening dll */
  var BANK_PATH = 'lalily/settings/bankAccountsV2/accounts';
  var CONTACT_PATH = 'lalily/settings/storeContact';
  var TERMS_PATH = 'lalily/settings/terms';
  var BANK_CACHE = 'lf_bank_cache_v3', CONTACT_CACHE = 'lf_store_contact_v1', TERMS_LOCAL = 'lf_terms_v1';
  var cloud = { db: null, bankRef: null, contactRef: null, termsRef: null, connRef: null, bankReady: false, bankError: '', connected: false, lastBankSync: 0, busy: false };
  W.lfCloudState = cloud;

  function bankCode(name) {
    var s = String(name || '').toLowerCase().replace(/[^a-z]/g, '');
    if (s === 'bca' || s.indexOf('bankcentralasia') > -1 || s === 'bankbca') return 'bca';
    if (s.indexOf('seabank') > -1) return 'seabank';
    return 'other';
  }
  W.lfBankCode = bankCode;
  function normalizeAccounts(val) {
    var out = {};
    if (!val || typeof val !== 'object') return out;
    Object.keys(val).forEach(function (k) {
      var a = val[k];
      if (!a || typeof a !== 'object' || !a.number) return;
      var id = String(a.id || k).replace(/[.#$\[\]\/]/g, '_');
      var code = a.bankCode || bankCode(a.bank);
      out[id] = {
        id: id, bankCode: code,
        bank: code === 'bca' ? 'BCA' : code === 'seabank' ? 'SeaBank' : String(a.bank || '').trim(),
        number: String(a.number).replace(/[^\d]/g, ''),
        owner: String(a.owner || '').trim(),
        active: a.active !== false, primary: a.primary === true,
        createdAt: a.createdAt || 0, updatedAt: a.updatedAt || 0
      };
    });
    var ids = Object.keys(out);
    var prim = ids.filter(function (i) { return out[i].primary && out[i].active; });
    ids.forEach(function (i) { out[i].primary = prim.length ? i === prim[0] : false; });
    return out;
  }
  function sortedAccounts(map) {
    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      if (a.primary !== b.primary) return a.primary ? -1 : 1;
      if (a.active !== b.active) return a.active ? -1 : 1;
      return (a.createdAt || 0) - (b.createdAt || 0) || String(a.id).localeCompare(String(b.id));
    });
  }
  W.lfBanks = function () { try { return sortedAccounts(normalizeAccounts(JSON.parse(localStorage.getItem(BANK_CACHE) || '{}'))); } catch (e) { return []; } };
  W.lfActiveBanks = function () { return lfBanks().filter(function (a) { return a.active; }); };
  W.lfFormatAccount = function (num) { return String(num || '').replace(/[^\d]/g, '').replace(/(\d{4})(?=\d)/g, '$1 '); };

  W.lfStoreContact = function () { try { var c = JSON.parse(localStorage.getItem(CONTACT_CACHE) || '{}'); return { whatsapp: c.whatsapp || '', instagram: c.instagram || '', location: c.location || '' }; } catch (e) { return { whatsapp: '', instagram: '', location: '' }; } };

  W.lfCloudAttach = function (db) {
    lfCloudDetach();
    cloud.db = db; cloud.bankReady = false; cloud.bankError = '';
    cloud.connRef = db.ref('.info/connected');
    cloud.connRef.on('value', function (s) { cloud.connected = s.val() === true; redrawBankPanel(); });
    cloud.bankRef = db.ref(BANK_PATH);
    cloud.bankRef.on('value', function (snap) {
      var map = normalizeAccounts(snap.val());
      try { localStorage.setItem(BANK_CACHE, JSON.stringify(map)); } catch (e) {}
      cloud.bankReady = true; cloud.bankError = ''; cloud.lastBankSync = Date.now();
      redrawBankPanel();
    }, function (err) {
      cloud.bankReady = false; cloud.bankError = (err && (err.code || err.message)) || 'Akses ditolak';
      redrawBankPanel();
    });
    cloud.contactRef = db.ref(CONTACT_PATH);
    cloud.contactRef.on('value', function (snap) {
      var v = snap.val() || {};
      try { localStorage.setItem(CONTACT_CACHE, JSON.stringify({ whatsapp: v.whatsapp || '', instagram: v.instagram || '', location: v.location || '', updatedAt: v.updatedAt || 0 })); } catch (e) {}
    }, function () {});
    cloud.termsRef = db.ref(TERMS_PATH);
    cloud.termsRef.on('value', function (snap) {
      var v = snap.val();
      if (v && (v.bouquet || v.rental)) { try { localStorage.setItem(TERMS_LOCAL, JSON.stringify({ bouquet: v.bouquet || '', rental: v.rental || '', updatedAt: v.updatedAt || 0 })); } catch (e) {} }
    }, function () {});
  };
  function lfCloudDetach() {
    ['bankRef', 'contactRef', 'termsRef', 'connRef'].forEach(function (k) { try { if (cloud[k]) cloud[k].off(); } catch (e) {} cloud[k] = null; });
    cloud.bankReady = false; cloud.connected = false;
  }
  W.lfCloudDetach = lfCloudDetach;

  function withTimeout(p, ms, msg) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error(msg)); }, ms);
      p.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }
  function cloudGuard(needBanks) {
    if (!fbDb || !cloud.db) return 'Firebase belum terhubung. Periksa koneksi internet lalu muat ulang aplikasi.';
    if (!cloud.connected) return 'Perangkat sedang offline. Perubahan tidak disimpan.';
    if (needBanks && !cloud.bankReady) return cloud.bankError ? 'Data rekening tidak dapat dibaca dari Firebase (' + cloud.bankError + '). Periksa Firebase Security Rules.' : 'Data rekening belum selesai dimuat dari Firebase. Tunggu sebentar lalu coba lagi.';
    return '';
  }
  /* Semua perubahan rekening memakai transaksi Firebase: dibaca dari server, diubah, lalu
     disimpan hanya jika data server belum berubah. Tidak ada salinan lokal yang ditulis ke cloud. */
  function bankMutate(mutator) {
    var g = cloudGuard(true);
    if (g) return Promise.reject(new Error(g));
    var outcome = { error: '' };
    var p = cloud.db.ref(BANK_PATH).transaction(function (current) {
      outcome.error = '';
      var map = normalizeAccounts(current);
      var res = mutator(map, outcome);
      if (res === false) return; /* batal */
      var ids = Object.keys(map);
      if (!ids.some(function (i) { return map[i].primary; })) {
        var first = sortedAccounts(map).find(function (a) { return a.active; });
        if (first) map[first.id].primary = true;
      }
      return ids.length ? map : null;
    }, undefined, false);
    return withTimeout(p, 15000, 'Waktu habis saat menyimpan ke Firebase. Periksa koneksi; perubahan belum dikonfirmasi tersimpan.').then(function (r) {
      if (outcome.error) throw new Error(outcome.error);
      if (!r || !r.committed) throw new Error('Penyimpanan dibatalkan.');
      var map = normalizeAccounts(r.snapshot && r.snapshot.val());
      try { localStorage.setItem(BANK_CACHE, JSON.stringify(map)); } catch (e) {}
      return map;
    });
  }
  W.lfBankMutate = bankMutate;

  W.lfBankUpsert = function (input) {
    var code = bankCode(input.bank);
    var rec = {
      bankCode: code,
      bank: code === 'bca' ? 'BCA' : code === 'seabank' ? 'SeaBank' : String(input.bank || '').trim(),
      number: String(input.number || '').replace(/[\s.-]/g, ''),
      owner: String(input.owner || '').trim()
    };
    if (!rec.bank) return Promise.reject(new Error('Pilih atau isi nama bank.'));
    if (!/^\d{6,20}$/.test(rec.number)) return Promise.reject(new Error('Nomor rekening harus 6–20 digit angka.'));
    if (rec.owner.length < 2) return Promise.reject(new Error('Isi nama pemilik rekening.'));
    var id = input.id || ('acc_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
    return bankMutate(function (map, out) {
      var dup = Object.keys(map).find(function (k) { return k !== id && map[k].bankCode === rec.bankCode && map[k].bank.toLowerCase() === rec.bank.toLowerCase() && map[k].number === rec.number; });
      if (dup) { out.error = 'Rekening ' + rec.bank + ' ' + rec.number + ' sudah terdaftar.'; return false; }
      if (input.id && !map[id]) { out.error = 'Rekening ini sudah dihapus di perangkat lain.'; return false; }
      var prev = map[id];
      map[id] = Object.assign({ id: id, active: true, primary: !Object.keys(map).length, createdAt: Date.now() }, prev || {}, rec, { updatedAt: Date.now() });
    });
  };
  W.lfBankToggle = function (id) {
    return bankMutate(function (map, out) {
      if (!map[id]) { out.error = 'Rekening tidak ditemukan (mungkin dihapus di perangkat lain).'; return false; }
      map[id].active = !map[id].active; map[id].updatedAt = Date.now();
      if (!map[id].active) map[id].primary = false;
    });
  };
  W.lfBankPrimary = function (id) {
    return bankMutate(function (map, out) {
      if (!map[id]) { out.error = 'Rekening tidak ditemukan (mungkin dihapus di perangkat lain).'; return false; }
      if (!map[id].active) { out.error = 'Aktifkan rekening sebelum dijadikan utama.'; return false; }
      Object.keys(map).forEach(function (k) { map[k].primary = k === id; });
      map[id].updatedAt = Date.now();
    });
  };
  W.lfBankDelete = function (id) {
    return bankMutate(function (map, out) {
      if (!map[id]) { out.error = 'Rekening sudah tidak ada.'; return false; }
      delete map[id];
    });
  };

  function redrawBankPanel() {
    var panel = $('lf-bank-panel');
    if (panel && panel.lfDraw && !panel.querySelector('form') && !cloud.busy) panel.lfDraw();
  }

  function bankLogoHtml(code, name) {
    if (code === 'bca') return '<img src="assets/bank-bca.png" alt="BCA" />';
    if (code === 'seabank') return '<img src="assets/bank-seabank.png" alt="SeaBank" />';
    return '<span>' + esc(name) + '</span>';
  }

  function drawBankPanel(panel) {
    panel.innerHTML = '';
    var head = document.createElement('div');
    head.className = 'lf-bank-head';
    var syncText = cloud.bankError ? 'Gagal membaca dari Firebase: ' + esc(cloud.bankError)
      : !cloud.bankReady ? 'Memuat rekening dari Firebase…'
      : (cloud.connected ? 'Tersinkron dengan Firebase' : 'Offline — menampilkan data terakhir, perubahan dinonaktifkan');
    head.innerHTML = '<h3>Rekening bank</h3><p class="lf-sync ' + (cloud.bankError ? 'err' : cloud.bankReady && cloud.connected ? 'ok' : 'wait') + '">' + syncText + '</p>' +
      '<p class="lf-finance-note">Rekening aktif tampil di Konfirmasi Pesanan &amp; Pembayaran. Rekening utama tampil paling atas. Data disimpan di Firebase sehingga sama di semua HP admin.</p>';
    panel.appendChild(head);
    if (cloud.bankError && typeof fbDb !== 'undefined' && fbDb) {
      var retry = document.createElement('button'); retry.type = 'button'; retry.className = 'btn-sm pink'; retry.style.margin = '0 0 10px';
      retry.textContent = 'Coba hubungkan ulang';
      retry.onclick = function () { lfCloudAttach(fbDb); redrawBankPanel(); };
      head.appendChild(retry);
    }
    var list = lfBanks();
    if (!list.length) {
      var empty = document.createElement('div'); empty.className = 'empty-state'; empty.style.padding = '16px';
      empty.textContent = cloud.bankReady ? 'Belum ada rekening. Tambahkan rekening BCA atau SeaBank.' : 'Belum ada data rekening di perangkat ini.';
      panel.appendChild(empty);
    }
    var disabled = !!cloudGuard(true);
    list.forEach(function (a) {
      var row = document.createElement('div');
      row.className = 'lf-bank-row' + (a.active ? '' : ' off');
      row.innerHTML = '<div class="lf-bank-logo">' + bankLogoHtml(a.bankCode, a.bank) + '</div><div class="lf-bank-meta"><strong>' + esc(a.bank) + '</strong><span class="lf-bank-num">' + esc(lfFormatAccount(a.number)) + '</span><small>a.n. ' + esc(a.owner) + '</small><div class="lf-bank-tags">' + (a.primary ? '<em class="pri">Utama</em>' : '') + '<em class="' + (a.active ? 'on' : 'offt') + '">' + (a.active ? 'Aktif' : 'Nonaktif') + '</em></div></div>';
      var acts = document.createElement('div'); acts.className = 'lf-bank-actions';
      function btn(label, fn, cls) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn-sm' + (cls ? ' ' + cls : ''); b.textContent = label; b.disabled = disabled; b.onclick = fn; acts.appendChild(b); }
      btn('Edit', function () { bankForm(panel, a); });
      btn(a.active ? 'Nonaktifkan' : 'Aktifkan', function () { run(panel, lfBankToggle(a.id), a.active ? 'Rekening dinonaktifkan.' : 'Rekening diaktifkan.'); });
      if (a.active && !a.primary) btn('Jadikan utama', function () { run(panel, lfBankPrimary(a.id), 'Rekening utama diperbarui.'); });
      btn('Hapus', function () { if (confirm('Hapus rekening ' + a.bank + ' ' + a.number + '?')) run(panel, lfBankDelete(a.id), 'Rekening dihapus.'); }, 'danger');
      row.appendChild(acts);
      panel.appendChild(row);
    });
    var add = document.createElement('button'); add.type = 'button'; add.className = 'btn-primary'; add.textContent = '+ Tambah rekening'; add.disabled = disabled;
    add.onclick = function () { bankForm(panel, null); };
    panel.appendChild(add);
    var msg = document.createElement('div'); msg.id = 'lf-bank-msg'; msg.className = 'lf-bank-msg'; msg.setAttribute('role', 'status');
    panel.appendChild(msg);
    if (panel.lfFlash) { msg.textContent = panel.lfFlash.text; msg.className = 'lf-bank-msg ' + panel.lfFlash.type; panel.lfFlash = null; }
  }
  function run(panel, promise, okText) {
    cloud.busy = true;
    panel.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    var msg = $('lf-bank-msg'); if (msg) { msg.textContent = 'Menyimpan ke Firebase…'; msg.className = 'lf-bank-msg wait'; }
    return promise.then(function () {
      cloud.busy = false; panel.lfFlash = { text: okText, type: 'ok' }; drawBankPanel(panel); return true;
    }, function (e) {
      cloud.busy = false; panel.lfFlash = { text: 'Gagal: ' + (e && e.message || e), type: 'err' }; drawBankPanel(panel); return false;
    });
  }
  function bankForm(panel, acc) {
    var guard = cloudGuard(true);
    if (guard) { alert(guard); return; }
    panel.querySelectorAll('.lf-bank-form').forEach(function (f) { f.remove(); });
    var form = document.createElement('form');
    form.className = 'lf-bank-form';
    var code = acc ? acc.bankCode : 'bca';
    form.innerHTML = '<h4>' + (acc ? 'Edit rekening' : 'Tambah rekening') + '</h4>' +
      '<label>Bank<select name="bankSel"><option value="bca">BCA</option><option value="seabank">SeaBank</option><option value="other">Bank lain</option></select></label>' +
      '<label class="lf-other-bank">Nama bank<input name="bankOther" maxlength="40" /></label>' +
      '<label>Nomor rekening<input name="number" inputmode="numeric" maxlength="24" required /></label>' +
      '<label>Nama pemilik rekening<input name="owner" maxlength="80" required /></label>' +
      '<div class="lf-form-error" role="alert"></div>' +
      '<div class="grid-2"><button type="button" class="btn-sm" data-act="cancel">Batal</button><button type="submit" class="btn-primary">Simpan rekening</button></div>';
    var sel = form.elements.bankSel, other = form.querySelector('.lf-other-bank');
    sel.value = code;
    form.elements.bankOther.value = acc && code === 'other' ? acc.bank : '';
    form.elements.number.value = acc ? acc.number : '';
    form.elements.owner.value = acc ? acc.owner : '';
    function vis() { other.hidden = sel.value !== 'other'; }
    sel.onchange = vis; vis();
    form.querySelector('[data-act="cancel"]').onclick = function () { form.remove(); drawBankPanel(panel); };
    form.onsubmit = function (e) {
      e.preventDefault();
      var bank = sel.value === 'bca' ? 'BCA' : sel.value === 'seabank' ? 'SeaBank' : form.elements.bankOther.value.trim();
      var errEl = form.querySelector('.lf-form-error');
      var submit = form.querySelector('[type="submit"]');
      submit.disabled = true; submit.textContent = 'Menyimpan…'; errEl.textContent = '';
      cloud.busy = true;
      lfBankUpsert({ id: acc && acc.id, bank: bank, number: form.elements.number.value, owner: form.elements.owner.value }).then(function () {
        cloud.busy = false; form.remove(); panel.lfFlash = { text: 'Rekening tersimpan di Firebase.', type: 'ok' }; drawBankPanel(panel);
      }, function (err) {
        cloud.busy = false; submit.disabled = false; submit.textContent = 'Simpan rekening'; errEl.textContent = err && err.message || String(err);
      });
    };
    panel.appendChild(form);
    form.scrollIntoView({ block: 'nearest' });
  }

  /* ----------------------------------------------------- syarat & ketentuan */
  var DEFAULT_TERMS = {
    bouquet: [
      'Pesanan dijadwalkan setelah DP diterima dan diverifikasi oleh admin.',
      'DP tidak dapat dikembalikan apabila pelanggan membatalkan pesanan.',
      'Apabila toko tidak dapat memenuhi pesanan sesuai kesepakatan, hak pelanggan tetap dipenuhi sesuai ketentuan yang berlaku.',
      'Sisa pembayaran dilunasi sesuai kesepakatan, paling lambat saat pesanan diserahkan.'
    ].join('\n'),
    rental: [
      'Pesanan dijadwalkan setelah DP diterima dan diverifikasi oleh admin.',
      'DP tidak dapat dikembalikan apabila pelanggan membatalkan pesanan.',
      'Apabila toko tidak dapat memenuhi pesanan sesuai kesepakatan, hak pelanggan tetap dipenuhi sesuai ketentuan yang berlaku.',
      'Box hantaran diserahkan H-1 sebelum acara dan wajib dikembalikan paling lambat pada Batas Kembali (H+2 acara).',
      'Keterlambatan, kerusakan, atau kehilangan box dikenakan denda sesuai kesepakatan.'
    ].join('\n')
  };
  function readTerms() { try { return JSON.parse(localStorage.getItem(TERMS_LOCAL) || '{}') || {}; } catch (e) { return {}; } }
  W.lfTerms = function (o) {
    var k = o && o.orderType === 'Sewa' ? 'rental' : 'bouquet';
    var v = readTerms();
    return (v[k] && String(v[k]).trim()) || DEFAULT_TERMS[k];
  };
  W.lfTermsList = function (o) {
    var txt = String(lfTerms(o)).trim();
    var parts = txt.indexOf('\n') > -1 ? txt.split(/\n+/) : txt.replace(/([.!?])\s+(?=[A-Z0-9])/g, '$1\n').split('\n');
    return parts.map(function (s) { return s.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim(); }).filter(Boolean);
  };

  function settingsPage(title) {
    var home = $('lf-account-home'), page = $('lf-account-page');
    home.hidden = true; page.hidden = false;
    page.innerHTML = '<button class="btn-sm" onclick="lfAccountHome()">‹ Pengaturan</button><h2 style="margin:18px 0">' + esc(title) + '</h2>';
    var card = document.createElement('div'); card.className = 'card'; page.appendChild(card);
    return card;
  }
  function cloudSave(path, value, okMsg, errEl, btn) {
    var g = cloudGuard(false);
    if (g) { errEl.textContent = g; errEl.className = 'lf-bank-msg err'; return; }
    btn.disabled = true; errEl.textContent = 'Menyimpan ke Firebase…'; errEl.className = 'lf-bank-msg wait';
    withTimeout(cloud.db.ref(path).set(value), 15000, 'Waktu habis; perubahan belum dikonfirmasi tersimpan.').then(function () {
      btn.disabled = false; errEl.textContent = okMsg; errEl.className = 'lf-bank-msg ok';
    }, function (e) {
      btn.disabled = false; errEl.textContent = 'Gagal menyimpan: ' + (e && (e.code || e.message)); errEl.className = 'lf-bank-msg err';
    });
  }

  var basePage = W.lfAccountPage;
  W.lfAccountPage = function (title, key) {
    if (key === 'terms') {
      var card = settingsPage('Syarat & Ketentuan');
      card.innerHTML = '<p class="lf-finance-note">Satu baris = satu poin bernomor pada Konfirmasi Pesanan &amp; Pembayaran. Disimpan di Firebase agar sama di semua HP.</p>' +
        '<label>Buket bunga &amp; buket uang</label><textarea class="lf-terms-input" id="lf-terms-b"></textarea>' +
        '<label>Sewa Box Hantaran</label><textarea class="lf-terms-input" id="lf-terms-r"></textarea>' +
        '<button class="btn-primary" id="lf-terms-save" type="button">Simpan ketentuan</button><button class="btn-sm" id="lf-terms-default" type="button" style="width:100%;margin-top:8px">Isi dengan ketentuan bawaan</button><div class="lf-bank-msg" id="lf-terms-msg" role="status"></div>';
      $('lf-terms-b').value = lfTermsList({}).join('\n');
      $('lf-terms-r').value = lfTermsList({ orderType: 'Sewa' }).join('\n');
      $('lf-terms-default').onclick = function () { $('lf-terms-b').value = DEFAULT_TERMS.bouquet; $('lf-terms-r').value = DEFAULT_TERMS.rental; };
      $('lf-terms-save').onclick = function () {
        var v = { bouquet: $('lf-terms-b').value.trim(), rental: $('lf-terms-r').value.trim(), updatedAt: Date.now() };
        if (!v.bouquet || !v.rental) { $('lf-terms-msg').textContent = 'Ketentuan tidak boleh kosong.'; $('lf-terms-msg').className = 'lf-bank-msg err'; return; }
        cloudSave(TERMS_PATH, v, 'Ketentuan tersimpan di Firebase.', $('lf-terms-msg'), $('lf-terms-save'));
      };
      return;
    }
    if (key === 'contact') {
      var c2 = settingsPage('Kontak toko');
      var cur = lfStoreContact();
      c2.innerHTML = '<p class="lf-finance-note">Ditampilkan pada footer Nota dan Konfirmasi Pembayaran. Kosongkan bila tidak ingin ditampilkan.</p>' +
        '<div class="form-group"><label>WhatsApp toko</label><input id="lf-c-wa" inputmode="tel" maxlength="20" placeholder="08xxxxxxxxxx" /></div>' +
        '<div class="form-group"><label>Instagram</label><input id="lf-c-ig" maxlength="40" placeholder="@namatoko" /></div>' +
        '<div class="form-group"><label>Lokasi</label><input id="lf-c-loc" maxlength="60" placeholder="Kota, Provinsi" /></div>' +
        '<button class="btn-primary" id="lf-c-save" type="button">Simpan kontak</button><div class="lf-bank-msg" id="lf-c-msg" role="status"></div>';
      $('lf-c-wa').value = cur.whatsapp; $('lf-c-ig').value = cur.instagram; $('lf-c-loc').value = cur.location;
      $('lf-c-save').onclick = function () {
        var wa = $('lf-c-wa').value.trim(), ig = $('lf-c-ig').value.trim(), loc = $('lf-c-loc').value.trim();
        if (wa && !/^\+?[\d\s-]{8,20}$/.test(wa)) { $('lf-c-msg').textContent = 'Nomor WhatsApp tidak valid.'; $('lf-c-msg').className = 'lf-bank-msg err'; return; }
        if (ig && ig[0] !== '@') ig = '@' + ig;
        cloudSave(CONTACT_PATH, { whatsapp: wa, instagram: ig, location: loc, updatedAt: Date.now() }, 'Kontak toko tersimpan di Firebase.', $('lf-c-msg'), $('lf-c-save'));
      };
      return;
    }
    if (key === 'payment') {
      var c3 = settingsPage(title || 'Metode pembayaran');
      var qris = $('qris-photo-input');
      if (qris && qris.closest('.photo-upload-box')) {
        var qwrap = document.createElement('div'); qwrap.className = 'lf-qris-wrap';
        qwrap.innerHTML = '<h3>QRIS toko</h3><p class="lf-finance-note">Gambar QRIS disimpan di perangkat ini.</p>';
        qwrap.appendChild(qris.closest('.photo-upload-box'));
        var qs = document.createElement('button'); qs.type = 'button'; qs.className = 'btn-sm pink'; qs.style.width = '100%'; qs.textContent = 'Simpan QRIS';
        qs.onclick = function () { var cur = getPaymentQrisSettings(); try { localStorage.setItem(PAYMENT_QRIS_KEY, JSON.stringify(cur)); alert('QRIS tersimpan di perangkat ini.'); } catch (e) { alert('Gagal menyimpan QRIS.'); } };
        qwrap.appendChild(qs);
        c3.appendChild(qwrap);
      }
      var panel = document.createElement('section');
      panel.id = 'lf-bank-panel';
      panel.className = 'lf-bank-panel';
      panel.lfDraw = function () { drawBankPanel(panel); };
      c3.appendChild(panel);
      drawBankPanel(panel);
      return;
    }
    return basePage.apply(this, arguments);
  };
  /* Kartu tambahan laporan keuangan: pendapatan ongkir vs biaya kirim aktual, DP belum diverifikasi. */
  (function () {
    var grid = document.querySelector('#finance-sub-report .stats-grid');
    if (!grid || $('lf-ship-rev')) return;
    [['Pendapatan ongkir', 'lf-ship-rev', 'Ditagih ke pelanggan'], ['Biaya kirim aktual', 'lf-ship-cost', 'lf-ship-net'], ['DP belum diverifikasi', 'lf-dp-pending', 'Tidak dihitung sebagai kas']].forEach(function (c) {
      var el = document.createElement('div'); el.className = 'stat-card';
      el.innerHTML = '<div class="stat-label">' + c[0] + '</div><div class="stat-value" id="' + c[1] + '">Rp0</div><div class="stat-sub"' + (c[2] === 'lf-ship-net' ? ' id="lf-ship-net">Selisih ongkir Rp0' : '>' + c[2]) + '</div>';
      grid.appendChild(el);
    });
    var note = document.querySelector('#finance-sub-report .lf-finance-note');
    if (note) note.innerHTML = '<strong>Ringkasan transaksi</strong><br>Periode berdasarkan tanggal acara. Omzet dan kas hanya menghitung pembayaran yang sudah diverifikasi admin. Ongkir yang ditagih termasuk omzet; biaya kurir aktual termasuk modal, sehingga laba tidak menghitung ongkir dua kali. Estimasi laba kotor belum dikurangi pengeluaran operasional.';
  })();

  if (Array.isArray(W.lfAccountItems)) {
    var toko = lfAccountItems[0][1];
    if (!toko.some(function (i) { return i[1] === 'contact'; })) toko.splice(2, 0, ['Kontak toko', 'contact']);
    toko.forEach(function (i) { if (i[1] === 'payment') i[0] = 'Rekening pembayaran'; });
  }
  /* SDK Firebase bisa selesai dimuat sebelum file ini: pasang listener yang terlewat. */
  try { if (typeof fbDb !== 'undefined' && fbDb && fbListenerAttached && !cloud.db) lfCloudAttach(fbDb); } catch (e) { console.warn(e); }
})();
