/* Lalily Flowers v2.0 - renderer PNG: Nota Pesanan dan Konfirmasi Pesanan & Pembayaran.
   Semua elemen digambar ulang dengan canvas dari data transaksi; aset dimuat dari paket lokal. */
(function () {
  'use strict';
  var W = window;
  var V = '2.0.1';
  var FONT = '"LF Noto Sans","Noto Sans","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';
  var INK = '#29262c', PINK = '#e0136c', MUTED = '#5e5862', LINE = '#f1dbe5';
  var ASSETS = { logo: 'assets/lalily-logo.png', thanks: 'assets/terima-kasih.png', bca: 'assets/bank-bca.png', seabank: 'assets/bank-seabank.png' };

  /* --------------------------------------------------------------- aset */
  var imgCache = {};
  function loadImage(key) {
    if (imgCache[key]) return imgCache[key];
    var p = new Promise(function (resolve) {
      var im = new Image();
      im.onload = function () {
        var d = im.decode ? im.decode() : Promise.resolve();
        d.catch(function () {}).then(function () { resolve(im.naturalWidth ? im : null); });
      };
      im.onerror = function () { delete imgCache[key]; resolve(null); };
      im.src = ASSETS[key] + '?v=' + V;
    });
    imgCache[key] = p;
    return p;
  }
  var fontPromise = null;
  function loadFonts() {
    if (fontPromise) return fontPromise;
    if (!W.FontFace || !document.fonts) return Promise.resolve(false);
    fontPromise = new FontFace('LF Noto Sans', 'url(assets/fonts/NotoSans-Variable.ttf?v=' + V + ') format("truetype")', { weight: '100 900', style: 'normal' })
      .load().then(function (face) {
        document.fonts.add(face);
        return Promise.all(['400', '500', '600', '700'].map(function (w) { return document.fonts.load(w + ' 24px "LF Noto Sans"'); }));
      }).then(function () { return true; }, function (e) {
        console.warn('Font dokumen gagal dimuat, memakai font sistem.', e);
        fontPromise = null;
        return false;
      });
    return fontPromise;
  }
  function prepare() {
    return Promise.all([loadFonts(), loadImage('logo'), loadImage('thanks'), loadImage('bca'), loadImage('seabank')]).then(function (r) {
      return { fontOk: r[0], logo: r[1], thanks: r[2], bca: r[3], seabank: r[4] };
    });
  }
  W.lfPrepareDocuments = prepare;

  /* -------------------------------------------------------------- ikon 24px */
  var ICONS = {
    user: { p: ['M12 11.6a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4z', 'M3.4 21.8v-.6c0-4.6 3.9-7.6 8.6-7.6s8.6 3 8.6 7.6v.6z'] },
    whatsapp: { p: ['M12 2.6a9.4 9.4 0 0 0-8.1 14.2L2.6 21.4l4.7-1.2A9.4 9.4 0 1 0 12 2.6z', 'M8.7 7.4c.3-.4.8-.4 1 0l.9 1.9c.1.3.1.6-.2.8l-.6.6c.6 1.3 1.6 2.3 2.9 2.9l.6-.6c.2-.3.5-.3.8-.2l1.9.9c.4.2.4.7.1 1-.7.8-1.7 1.2-2.7.9-2.6-.8-4.6-2.8-5.4-5.4-.3-1 .1-2 .7-2.8z'] },
    calendar: { p: ['M4.5 5h15A1.5 1.5 0 0 1 21 6.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-13A1.5 1.5 0 0 1 4.5 5z', 'M3 9.8h18', 'M8 3v4', 'M16 3v4', 'M7 13.5h2', 'M11 13.5h2', 'M15 13.5h2', 'M7 17h2', 'M11 17h2'] },
    event: { p: ['M4.5 5h15A1.5 1.5 0 0 1 21 6.5v13a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 19.5v-13A1.5 1.5 0 0 1 4.5 5z', 'M3 9.8h18', 'M8 3v4', 'M16 3v4', 'M12 18.2l-2.6-2.5a1.6 1.6 0 0 1 2.3-2.3l.3.3.3-.3a1.6 1.6 0 0 1 2.3 2.3z'] },
    truck: { p: ['M2.5 6h11v10.5h-11z', 'M13.5 9.5h4.2l3.3 3.6v3.4h-7.5', 'M6.6 18.3a1.8 1.8 0 1 0 0 .1', 'M17.1 18.3a1.8 1.8 0 1 0 0 .1'] },
    'return': { p: ['M8.5 14.5 3.5 9.5l5-5', 'M3.5 9.5h11a6 6 0 0 1 0 12h-3'] },
    bouquet: { p: ['M5.2 10.2h13.6l-4.4 11.3h-4.8z', 'M5.4 7.3a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0', 'M13.799999999999999 7.3a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0', 'M9.4 5a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0', 'M9.6 15h4.8', 'M12 15l-1.7 2.7', 'M12 15l1.7 2.7'] },
    box: { p: ['M12 2.6 21 7.2v9.6l-9 4.6-9-4.6V7.2z', 'M3 7.2l9 4.6 9-4.6', 'M12 11.8v9.6', 'M7.4 4.9l9 4.6'] },
    gift: { p: ['M3.5 8h17v4h-17z', 'M5 12h14v9H5z', 'M12 8v13', 'M12 8C10.5 5 7 4 7 6.4S10 8 12 8z', 'M12 8c1.5-3 5-4 5-1.6S14 8 12 8z'] },
    note: { p: ['M5 3h14v12.2L13.2 21H5z', 'M13.2 21v-5.8H19', 'M8.4 8h7.2', 'M8.4 11.6h7.2', 'M8.4 15.2h3'] },
    wallet: { p: ['M3 7.6A2.6 2.6 0 0 1 5.6 5H17v3', 'M3 7.6V18a2 2 0 0 0 2 2h15.5V8H5.6A2.6 2.6 0 0 1 3 7.6z', 'M15.6 11.6h5v4.4h-5a2.2 2.2 0 0 1 0-4.4z'] },
    coins: { p: ['M3 6.6C3 5 6 3.8 9.8 3.8s6.8 1.2 6.8 2.8-3 2.8-6.8 2.8S3 8.2 3 6.6z', 'M3 6.6v3.6c0 1.6 3 2.8 6.8 2.8s6.8-1.2 6.8-2.8V6.6', 'M3 10.2v3.6c0 1.6 3 2.8 6.8 2.8', 'M3 13.8v3.6c0 1.6 3 2.8 6.8 2.8', 'M12.4 15c0-1.4 2.2-2.5 4.8-2.5s4.8 1.1 4.8 2.5-2.2 2.5-4.8 2.5-4.8-1.1-4.8-2.5z', 'M12.4 15v3.4c0 1.4 2.2 2.5 4.8 2.5s4.8-1.1 4.8-2.5V15'] },
    instagram: { p: ['M7.2 2.8h9.6a4.4 4.4 0 0 1 4.4 4.4v9.6a4.4 4.4 0 0 1-4.4 4.4H7.2a4.4 4.4 0 0 1-4.4-4.4V7.2a4.4 4.4 0 0 1 4.4-4.4z', 'M12 16.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4z'], f: ['M17.4 7.6a1.1 1.1 0 1 0 0-2.2 1.1 1.1 0 0 0 0 2.2z'] },
    pin: { f: ['M12 22.2s-7.4-6.4-7.4-12.4a7.4 7.4 0 0 1 14.8 0c0 6-7.4 12.4-7.4 12.4zm0-9.6a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z'] },
    pinLine: { p: ['M12 21.6s-6.8-5.9-6.8-11.4a6.8 6.8 0 0 1 13.6 0c0 5.5-6.8 11.4-6.8 11.4z', 'M12 12.6a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'] },
    bag: { p: ['M4.6 8h14.8l-1.1 13H5.7z', 'M8.6 10.5V6.8a3.4 3.4 0 0 1 6.8 0v3.7'] },
    clipboard: { p: ['M6 4.2h12a1 1 0 0 1 1 1V21a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5.2a1 1 0 0 1 1-1z', 'M9 2.6h6v3.4H9z', 'M8.4 10.4h1', 'M11.6 10.4h4', 'M8.4 14h1', 'M11.6 14h4', 'M8.4 17.6h1', 'M11.6 17.6h4'] },
    clipCheck: { p: ['M6 4.2h12a1.2 1.2 0 0 1 1.2 1.2v15.4a1.2 1.2 0 0 1-1.2 1.2H6a1.2 1.2 0 0 1-1.2-1.2V5.4A1.2 1.2 0 0 1 6 4.2z', 'M9 2.4h6v3.6H9z', 'M8.6 13.8l2.4 2.4 4.6-5'] },
    card: { p: ['M3.5 5.5h17a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 17V7a1.5 1.5 0 0 1 1.5-1.5z', 'M2 10h20', 'M5.5 15h4'] },
    phone: { p: ['M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5z', 'M10.6 18.4h2.8'] },
    shield: { p: ['M12 2.6l7.8 3v6c0 5-3.3 8.5-7.8 9.9-4.5-1.4-7.8-4.9-7.8-9.9v-6z', 'M8.6 12.2l2.4 2.4 4.4-4.8'] },
    copy: { p: ['M8.5 8.5h10v12h-10z', 'M5.5 15.5v-12h10'] },
    chevron: { p: ['M9 5l7 7-7 7'] },
    check: { p: ['M5 12.6l4.4 4.4L19 7.4'] }
  };

  /* ---------------------------------------------------------- mesin gambar */
  function Doc(width) { this.w = width; this.ops = []; this.mc = document.createElement('canvas').getContext('2d'); }
  Doc.prototype.font = function (o) { return (o.italic ? 'italic ' : '') + (o.weight || 400) + ' ' + o.size + 'px ' + FONT; };
  Doc.prototype.measure = function (t, o) { this.mc.font = this.font(o); return this.mc.measureText(String(t)).width * (o.sx || 1); };
  Doc.prototype.fitSize = function (t, o, maxW, min) {
    var s = o.size, q = Object.assign({}, o);
    while (s > (min || 10)) { q.size = s; if (this.measure(t, q) <= maxW) break; s -= 0.5; }
    return s;
  };
  Doc.prototype.wrap = function (t, o, maxW, maxLines) {
    var self = this, out = [];
    String(t == null ? '' : t).split(/\n/).forEach(function (para) {
      var line = '';
      para.split(/\s+/).filter(Boolean).forEach(function (word) {
        while (self.measure(word, o) > maxW) {
          var k = 1; while (k < word.length && self.measure(word.slice(0, k + 1), o) <= maxW) k++;
          if (line) { out.push(line); line = ''; }
          out.push(word.slice(0, k)); word = word.slice(k);
        }
        if (line && self.measure(line + ' ' + word, o) > maxW) { out.push(line); line = word; }
        else line = line ? line + ' ' + word : word;
      });
      out.push(line);
    });
    while (out.length > 1 && !out[out.length - 1]) out.pop();
    if (maxLines && out.length > maxLines) {
      out = out.slice(0, maxLines);
      var last = out[maxLines - 1];
      while (last && self.measure(last + '…', o) > maxW) last = last.slice(0, -1);
      out[maxLines - 1] = last.replace(/\s+$/, '') + '…';
    }
    return out.length ? out : [''];
  };
  Doc.prototype.op = function (f) { this.ops.push(f); };
  Doc.prototype.text = function (t, x, y, o) {
    o = Object.assign({ size: 20, color: INK, align: 'left' }, o || {});
    if (o.maxW && this.measure(t, o) > o.maxW) o.size = this.fitSize(t, o, o.maxW, o.minSize);
    var f = this.font(o);
    this.ops.push(function (g) {
      g.font = f; g.fillStyle = o.color; g.textAlign = o.align; g.textBaseline = 'alphabetic';
      if (o.sx && o.sx !== 1) { g.save(); g.translate(x, y); g.scale(o.sx, 1); g.fillText(String(t), 0, 0); g.restore(); }
      else g.fillText(String(t), x, y);
    });
    return o.size;
  };
  Doc.prototype.lines = function (ls, x, y, lh, o) { var self = this; ls.forEach(function (l, i) { self.text(l, x, y + i * lh, o); }); return ls.length * lh; };
  function rr(g, x, y, w, h, r) {
    var a = Array.isArray(r) ? r : [r, r, r, r];
    var m = Math.min(w, h) / 2;
    var tl = Math.min(a[0] || 0, m), tr = Math.min(a[1] || 0, m), br = Math.min(a[2] || 0, m), bl = Math.min(a[3] || 0, m);
    g.beginPath();
    g.moveTo(x + tl, y); g.lineTo(x + w - tr, y); if (tr) g.quadraticCurveTo(x + w, y, x + w, y + tr);
    g.lineTo(x + w, y + h - br); if (br) g.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
    g.lineTo(x + bl, y + h); if (bl) g.quadraticCurveTo(x, y + h, x, y + h - bl);
    g.lineTo(x, y + tl); if (tl) g.quadraticCurveTo(x, y, x + tl, y);
    g.closePath();
  }
  function paint(g, f, x, y, w, h) {
    if (!f || typeof f === 'string') return f;
    var gr = f.dir === 'h' ? g.createLinearGradient(x, y, x + w, y) : f.dir === 'd' ? g.createLinearGradient(x, y, x + w, y + h) : g.createLinearGradient(x, y, x, y + h);
    f.stops.forEach(function (s, i) { gr.addColorStop(s[0] != null && typeof s !== 'string' ? s[0] : i / (f.stops.length - 1), typeof s === 'string' ? s : s[1]); });
    return gr;
  }
  Doc.prototype.rect = function (x, y, w, h, r, fill, stroke, lw, shadow) {
    this.ops.push(function (g) {
      g.save(); rr(g, x, y, w, h, r);
      if (shadow) { g.shadowColor = shadow[0]; g.shadowBlur = shadow[1]; g.shadowOffsetY = shadow[2] || 0; }
      if (fill) { g.fillStyle = paint(g, fill, x, y, w, h); g.fill(); }
      g.shadowColor = 'transparent';
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw || 1.5; g.stroke(); }
      g.restore();
    });
  };
  Doc.prototype.line = function (x1, y1, x2, y2, color, lw) {
    this.ops.push(function (g) { g.save(); g.strokeStyle = color; g.lineWidth = lw || 1.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.restore(); });
  };
  Doc.prototype.icon = function (name, x, y, size, o) {
    var ic = ICONS[name]; if (!ic) return; o = o || {};
    this.ops.push(function (g) {
      g.save(); g.translate(x, y); g.scale(size / 24, size / 24);
      g.lineWidth = o.lw || 1.55; g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = o.color || PINK; g.fillStyle = o.fill || o.color || PINK;
      (ic.p || []).forEach(function (d) { g.stroke(new Path2D(d)); });
      (ic.f || []).forEach(function (d) { g.fill(new Path2D(d), 'evenodd'); });
      g.restore();
    });
  };
  Doc.prototype.image = function (img, x, y, w, h, fit) {
    if (!img) return;
    this.ops.push(function (g) {
      var dw = w, dh = h, dx = x, dy = y;
      if (fit) {
        var r = Math.min(w / img.naturalWidth, h / img.naturalHeight);
        dw = img.naturalWidth * r; dh = img.naturalHeight * r; dx = x + (w - dw) / 2; dy = y + (h - dh) / 2;
      }
      g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(img, dx, dy, dw, dh); g.restore();
    });
  };
  Doc.prototype.render = function (height, canvas) {
    var w = this.w, h = Math.ceil(height);
    var scale = Math.min(2, Math.sqrt(16000000 / (w * h)), 16000 / h);
    var c = canvas || document.createElement('canvas');
    c.width = Math.round(w * scale); c.height = Math.round(h * scale);
    var g = c.getContext('2d');
    g.setTransform(c.width / w, 0, 0, c.height / h, 0, 0);
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    this.ops.forEach(function (f) { f(g); });
    return c;
  };

  /* ---------------------------------------------------------------- ornamen */
  function waveTop(g, w, k) {
    k = k || 1;
    var x0 = w * 0.55;
    g.save();
    var a = g.createLinearGradient(x0, 0, w, 120 * k);
    a.addColorStop(0, 'rgba(253,232,241,0.95)'); a.addColorStop(1, 'rgba(248,196,219,0.95)');
    g.fillStyle = a; g.beginPath(); g.moveTo(x0, 0);
    g.bezierCurveTo(w * 0.68, 30 * k, w * 0.76, 104 * k, w * 0.9, 96 * k); g.bezierCurveTo(w * 0.95, 93 * k, w * 0.98, 84 * k, w, 78 * k);
    g.lineTo(w, 0); g.closePath(); g.fill();
    var b = g.createLinearGradient(w * 0.66, 0, w, 90 * k);
    b.addColorStop(0, 'rgba(246,176,206,0.15)'); b.addColorStop(1, 'rgba(241,140,186,0.75)');
    g.fillStyle = b; g.beginPath(); g.moveTo(w * 0.7, 0);
    g.bezierCurveTo(w * 0.8, 36 * k, w * 0.86, 70 * k, w, 46 * k); g.lineTo(w, 0); g.closePath(); g.fill();
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(w * 0.6, 0); g.bezierCurveTo(w * 0.72, 40 * k, w * 0.8, 94 * k, w, 66 * k); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(w * 0.75, 0); g.bezierCurveTo(w * 0.84, 34 * k, w * 0.9, 48 * k, w, 26 * k); g.stroke();
    g.beginPath(); g.moveTo(w * 0.64, 0); g.bezierCurveTo(w * 0.75, 52 * k, w * 0.86, 104 * k, w, 92 * k); g.stroke();
    g.restore();
  }
  function waveBottom(g, w, top, h) {
    g.save();
    var a = g.createLinearGradient(0, top, 0, top + h);
    a.addColorStop(0, 'rgba(251,214,229,0.75)'); a.addColorStop(1, 'rgba(246,170,204,0.8)');
    g.fillStyle = a; g.beginPath(); g.moveTo(0, top + 4);
    g.bezierCurveTo(w * 0.22, top + 18, w * 0.42, top + 88, w * 0.64, top + 66);
    g.bezierCurveTo(w * 0.8, top + 50, w * 0.9, top + 12, w, top + 8);
    g.lineTo(w, top + h); g.lineTo(0, top + h); g.closePath(); g.fill();
    var b = g.createLinearGradient(0, top + 40, 0, top + h);
    b.addColorStop(0, '#f6b3cf'); b.addColorStop(1, '#ee7dad');
    g.fillStyle = b; g.beginPath(); g.moveTo(0, top + 60);
    g.bezierCurveTo(w * 0.2, top + 44, w * 0.4, top + 112, w * 0.62, top + 96);
    g.bezierCurveTo(w * 0.8, top + 82, w * 0.9, top + 46, w, top + 50);
    g.lineTo(w, top + h); g.lineTo(0, top + h); g.closePath(); g.fill();
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, top + 34); g.bezierCurveTo(w * 0.24, top + 34, w * 0.42, top + 104, w * 0.64, top + 82); g.bezierCurveTo(w * 0.8, top + 66, w * 0.9, top + 30, w, top + 28); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(0, top + 18); g.bezierCurveTo(w * 0.26, top + 22, w * 0.44, top + 94, w * 0.66, top + 72); g.bezierCurveTo(w * 0.82, top + 56, w * 0.92, top + 20, w, top + 16); g.stroke();
    g.restore();
  }

  /* ------------------------------------------------------------------ data */
  function fmt(v) { if (!v) return '—'; var d = new Date((W.lfIsoDay ? lfIsoDay(v) : String(v).slice(0, 10)) + 'T12:00:00'); return isNaN(d) ? String(v) : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function rp(v) { return formatRp(v); }
  function deliveryInfo(o) {
    var x = o.extra || {}, d = x.delivery || (o.address ? 'Kurir' : 'Ambil di toko');
    var delivered = d !== 'Ambil di toko';
    var label = d === 'Antar toko' ? 'Diantar oleh toko' : d === 'Kurir' ? 'Dikirim via kurir' : 'Ambil di tempat';
    return { delivered: delivered, label: label, address: delivered ? String(o.address || '').trim() : '' };
  }
  function itemIcon(o, name) {
    var s = (String(name) + ' ' + (o.category || '')).toLowerCase();
    if (/box|hantaran|seserahan|kotak/.test(s)) return 'box';
    if (/bunga|buket|bouquet|flower|papan|rose|lily|uang/.test(s)) return 'bouquet';
    return 'gift';
  }
  function splitName(name) {
    var m = String(name || '').match(/^(.*?)\s*\((.+)\)\s*$/);
    return m ? { name: m[1], sub: '(' + m[2] + ')' } : { name: String(name || 'Item'), sub: '' };
  }
  function orderItems(o, m) {
    if (Array.isArray(o.lineItems) && o.lineItems.length) {
      return o.lineItems.map(function (r) {
        var q = Math.max(1, Math.round(Number(r.qty) || 1)), p = Math.max(0, Math.round(Number(r.price) || 0)), s = splitName(r.name);
        return { name: s.name, sub: s.sub, qty: q, unit: '', price: p, total: q * p, icon: itemIcon(o, r.name) };
      });
    }
    var cat = lfReportCategory(o.category);
    if (o.orderType === 'Sewa') {
      var boxes = (o.pickedStocks || []).reduce(function (s, p) { return s + (Number(p.qty) || 0); }, 0);
      var theme = String(o.item || '').trim();
      if (/^(paket\s+)?promo\b/i.test(theme) || /^seserahan\s*\(\d+\s*box\)$/i.test(theme)) theme = '';
      theme = theme.replace(/^tema\s*[:\-]?\s*/i, '');
      var sub = [boxes ? '(' + boxes + ' Box)' : '', theme ? 'Tema: ' + theme : ''].filter(Boolean).join(' · ');
      return [{ name: cat, sub: sub, qty: 1, price: m.subtotal, total: m.subtotal, icon: 'box', boxes: boxes }];
    }
    return [{ name: cat, sub: o.item ? '(' + String(o.item).trim() + ')' : '', qty: 1, price: m.subtotal, total: m.subtotal, icon: itemIcon(o, cat) }];
  }
  function lastMethod(o) {
    var p = lfPayments(o); var m = p.length ? p[p.length - 1].method : lfPayment(o);
    return m === 'Metode lama' || !m ? 'Tidak tercatat' : m === 'Cash / Tunai' ? 'Cash' : m;
  }
  function formatPhone(v) {
    var d = String(v || '').replace(/[^\d+]/g, '');
    if (!d) return '';
    if (d.indexOf('+62') === 0) d = '0' + d.slice(3); else if (d.indexOf('62') === 0 && d.length > 10) d = '0' + d.slice(2);
    return d.replace(/^(\d{4})(\d{4})(\d{1,5})$/, '$1 $2 $3');
  }
  function storeName() { return (getDesignSettings().headerTitle || 'Lalily Flowers').trim() || 'Lalily Flowers'; }

  function footerContacts(d, w, top, h, white) {
    var c = lfStoreContact(), items = [];
    if (c.instagram) items.push(['instagram', c.instagram, false]);
    if (c.whatsapp) items.push(['whatsapp', formatPhone(c.whatsapp), false]);
    if (c.location) items.push(['pin', c.location, true]);
    var base = top + h - 40;
    if (!items.length) { d.text('Where Flowers Meet Happiness', w / 2, base, { size: 24, italic: true, color: '#ffffff', align: 'center' }); return; }
    var size = 26, iconS = 40, gap = 14, sep = 46;
    var widths = items.map(function (it) { return iconS + gap + d.measure(it[1], { size: size }); });
    var total = widths.reduce(function (s, x) { return s + x; }, 0) + sep * 2 * (items.length - 1);
    if (total > w - 60) { var k = (w - 60) / total; size = Math.max(16, size * k); iconS *= k; sep *= k; widths = items.map(function (it) { return iconS + gap + d.measure(it[1], { size: size }); }); total = widths.reduce(function (s, x) { return s + x; }, 0) + sep * 2 * (items.length - 1); }
    var x = (w - total) / 2;
    items.forEach(function (it, i) {
      if (it[2]) d.icon(it[0], x, base - iconS * 0.78, iconS, { fill: '#ffffff', color: '#ffffff' });
      else d.icon(it[0], x, base - iconS * 0.78, iconS, { color: '#ffffff', lw: 1.9 });
      d.text(it[1], x + iconS + gap, base, { size: size, color: '#ffffff' });
      x += widths[i];
      if (i < items.length - 1) { d.line(x + sep, base - 34, x + sep, base + 10, 'rgba(255,255,255,0.85)', 2); x += sep * 2; }
    });
  }

  /* ------------------------------------------------------- NOTA PESANAN */
  function drawNota(o, A) {
    var Wd = 1086, d = new Doc(Wd), m = lfMoney(o), rental = o.orderType === 'Sewa', del = deliveryInfo(o);
    d.op(function (g) { waveTop(g, Wd, 1.05); });
    if (A.logo) d.image(A.logo, 100, 36, 435, 212, true);
    else d.text(storeName(), 300, 170, { size: 60, italic: true, color: PINK, align: 'center', maxW: 420 });
    d.line(62, 268, 106, 268, PINK, 2); d.line(480, 268, 524, 268, PINK, 2);
    d.text('Where Flowers Meet Happiness', 293, 276, { size: 23, italic: true, color: INK, align: 'center', maxW: 356 });
    d.rect(545, 92, 2.4, 178, 0, '#e3457f');
    var tsize = d.fitSize('NOTA PESANAN', { size: 64, weight: 500 }, 436, 40);
    d.text('NOTA PESANAN', 582, 172, { size: tsize, weight: 500, color: INK });
    d.rect(582, 192, 446, 55, 27.5, '#fcdce8');
    d.text('No. Pesanan: ' + o.id, 805, 229, { size: 26, color: INK, align: 'center', maxW: 404, minSize: 16 });
    d.line(62, 311, 1030, 311, '#ece3e8', 1.4);

    /* identitas pelanggan */
    d.icon('user', 57, 345, 48, { lw: 1.45 });
    d.text('Kepada Yth.', 136, 364, { size: 23 });
    var nameO = { size: 33, weight: 700 };
    var names = d.wrap(o.customer || '—', nameO, 392, 4);
    if (names.length > 1) { nameO = { size: 29, weight: 700 }; names = d.wrap(o.customer || '—', nameO, 392, 4); }
    if (names.length > 2) { nameO = { size: 26, weight: 700 }; names = d.wrap(o.customer || '—', nameO, 392, 4); }
    d.lines(names, 136, 405, nameO.size + 6, Object.assign({ color: INK }, nameO));
    var py = 405 + (names.length - 1) * (nameO.size + 6) + 47;
    d.icon('whatsapp', 56, py - 34, 46, { lw: 1.45 });
    d.text(formatPhone(o.phone) || '—', 136, py, { size: 29, maxW: 392 });
    var dy = py + 44;
    var delText = del.label + (del.address ? ': ' + del.address : '');
    var dls = d.wrap(delText, { size: 21 }, 390, 8);
    d.icon('pinLine', 60, dy - 26, 38, { lw: 1.5 });
    d.lines(dls, 136, dy, 28, { size: 21, color: MUTED });
    var leftBottom = dy + (dls.length - 1) * 28 + 12;

    var dates = [['calendar', 'Tanggal Pesan', fmt(o.createdAt)], ['event', 'Tanggal Acara', fmt(o.deadline)]];
    if (rental) {
      dates.push(['truck', del.delivered ? 'Tanggal Antar' : 'Tanggal Ambil', fmt(addDaysToIso(o.deadline, -1))]);
      dates.push(['return', 'Batas Kembali', fmt(o.returnDeadline || addDaysToIso(o.deadline, 2))]);
    } else dates.push(['truck', del.delivered ? 'Tanggal Antar' : 'Tanggal Ambil', fmt(o.deadline)]);
    dates.forEach(function (r, i) {
      var by = 364 + i * 43;
      d.icon(r[0], 605, by - 31, 40, { lw: 1.5 });
      d.text(r[1], 676, by, { size: 25 });
      d.text(':', 868, by, { size: 25 });
      d.text(r[2], 884, by, { size: 25, maxW: 172, minSize: 18 });
    });
    var rightBottom = 364 + (dates.length - 1) * 43 + 14;
    var blockBottom = Math.max(leftBottom, rightBottom, 462);
    d.rect(547, 343, 2.4, blockBottom - 343, 0, '#e3457f');

    /* tabel item */
    var items = orderItems(o, m);
    var ty = blockBottom + 46, cols = [30, 113, 543, 648, 853, 1058], hh = 63;
    var rows = items.map(function (it) {
      var nl = d.wrap(it.name, { size: 25, weight: 700 }, 310, 4);
      var sl = it.sub ? d.wrap(it.sub, { size: 24 }, 310, 3) : [];
      var bh = nl.length * 31 + sl.length * 30;
      return { it: it, nl: nl, sl: sl, bh: bh, h: Math.max(83, bh + 24) };
    });
    var tableH = hh + rows.reduce(function (s, r) { return s + r.h; }, 0);
    d.rect(30, ty, 1028, tableH, 18, '#ffffff', null, 0, ['rgba(214,70,130,0.08)', 14, 3]);
    d.rect(30, ty, 1028, hh, [18, 18, 0, 0], { dir: 'v', stops: ['#fbd0e2', '#fde6ef'] });
    ['No', 'Item Pesanan', 'Qty', 'Harga', 'Subtotal'].forEach(function (h, i) {
      d.text(h, (cols[i] + cols[i + 1]) / 2, ty + 41, { size: 26, weight: 700, align: 'center' });
    });
    var ry = ty + hh;
    rows.forEach(function (r, i) {
      if (i) d.line(30, ry, 1058, ry, LINE, 1.4);
      var mid = ry + r.h / 2, top = ry + (r.h - r.bh) / 2;
      d.text(String(i + 1), 71.5, mid + 9, { size: 25, align: 'center' });
      d.icon(r.it.icon, 139, mid - 26, 52, { lw: 1.4 });
      d.lines(r.nl, 220, top + 24, 31, { size: 25, weight: 700 });
      d.lines(r.sl, 220, top + 24 + r.nl.length * 31, 30, { size: 24, color: MUTED });
      d.text(String(r.it.qty), 595.5, mid + 9, { size: 25, align: 'center' });
      d.text(rp(r.it.price), 834, mid + 9, { size: 25, align: 'right', maxW: 180 });
      d.text(rp(r.it.total), 1040, mid + 9, { size: 25, align: 'right', maxW: 180 });
      ry += r.h;
    });
    for (var ci = 1; ci < 5; ci++) d.line(cols[ci], ty, cols[ci], ty + tableH, LINE, 1.4);
    d.rect(30, ty, 1028, tableH, 18, null, '#f2cadb', 1.5);

    /* catatan & ringkasan */
    var sy = ty + tableH + 38;
    var srows = [];
    var detail = m.shipping || m.discount || m.lateFee;
    if (detail) {
      srows.push(['Subtotal Pesanan', rp(m.subtotal), 0]);
      if (m.shipping) srows.push(['Ongkos Kirim', rp(m.shipping), 0]);
      if (m.discount) srows.push(['Diskon', '-' + rp(m.discount), 0]);
      if (m.lateFee) srows.push(['Denda Sewa', rp(m.lateFee), 0]);
      srows.push(['Total Tagihan', rp(m.total), 1]);
    } else srows.push(['Total Pesanan', rp(m.total), 1]);
    var pays = lfPayments(o);
    if (pays.length > 3) pays = [{ kind: 'Pembayaran Diterima', amount: m.received }];
    pays.forEach(function (p) { srows.push([(p.kind || 'Pembayaran') + (p.date ? ' (' + fmt(p.date) + ')' : ''), '-' + rp(p.amount), 0]); });
    if (!pays.length) srows.push(['Pembayaran Diterima', rp(0), 0]);
    var rowH = 52, barH = 66, sumH = srows.length * rowH + 6 + barH;
    var note = String((o.extra || {}).notes || o.note || '').trim() || 'Tidak ada catatan.';
    var nls = d.wrap(note, { size: 23 }, 352, 14);
    var notesH = 87 + (nls.length - 1) * 30 + 44;
    var H = Math.max(sumH, notesH, 176);
    d.rect(30, sy, 481, H, 18, { dir: 'd', stops: ['#fff7fa', '#fcebf2'] }, '#f6d2e1', 1.5);
    d.icon('note', 58, sy + 19, 46, { lw: 1.5 });
    d.text('Catatan Pesanan', 130, sy + 45, { size: 27, weight: 700, color: PINK });
    d.lines(nls, 130, sy + 88, 30, { size: 23 });
    d.rect(538, sy, 520, H, 18, '#ffffff', '#f2d1df', 1.5, ['rgba(214,70,130,0.07)', 12, 3]);
    srows.forEach(function (r, i) {
      var by = sy + i * rowH + 35;
      d.text(r[0], 562, by, { size: 25, maxW: 300 });
      d.text(r[1], 1034, by, { size: r[2] ? 28 : 26, weight: r[2] ? 700 : 400, align: 'right', maxW: 190 });
      d.line(538, sy + (i + 1) * rowH, 1058, sy + (i + 1) * rowH, '#f1e3e9', 1.3);
    });
    var bary = sy + H - barH;
    d.rect(538, bary, 520, barH, [0, 0, 18, 18], { dir: 'h', stops: ['#e2156c', '#cd1d63'] });
    d.text('Sisa Pembayaran', 562, bary + 44, { size: 30, weight: 700, color: '#ffffff', maxW: 250 });
    d.text(rp(m.remaining), 1036, bary + 46, { size: 37, weight: 700, color: '#ffffff', align: 'right', maxW: 230 });

    /* status & metode */
    var s2 = sy + H + 36;
    d.rect(30, s2, 1028, 124, 18, { dir: 'd', stops: ['#fff6f9', '#fdedf3'] }, '#f5d4e2', 1.5);
    d.icon('wallet', 70, s2 + 31, 60, { lw: 1.45 });
    d.text('Status Pembayaran', 160, s2 + 42, { size: 26, weight: 700, color: PINK });
    var st = m.settled && m.total > 0 ? 'Lunas' : m.received > 0 ? 'DP Dibayar' : 'Belum Dibayar';
    var ok = m.received > 0;
    var pw = d.measure(st, { size: 26, weight: 700 }) + (ok ? 92 : 56);
    d.rect(160, s2 + 54, pw, 52, 26, ok ? '#dcf1d3' : '#fde3ea');
    if (ok) d.icon('check', 184, s2 + 67, 27, { color: '#1d2a1d', lw: 2.8 });
    d.text(st, ok ? 222 : 160 + pw / 2, s2 + 90, { size: 26, weight: 700, color: ok ? '#1d1d1d' : '#a3123f', align: ok ? 'left' : 'center' });
    d.rect(537, s2 + 24, 2, 76, 0, '#eab5cb');
    d.icon('coins', 592, s2 + 30, 62, { lw: 1.4 });
    d.text('Metode Pembayaran', 684, s2 + 42, { size: 26, weight: 700, color: PINK });
    d.text(lastMethod(o), 684, s2 + 92, { size: 31, maxW: 350 });

    /* terima kasih */
    var ky = s2 + 124 + 34;
    var tw = 356, th = A.thanks ? tw * A.thanks.naturalHeight / A.thanks.naturalWidth : 82;
    if (A.thanks) d.image(A.thanks, (Wd - tw) / 2, ky, tw, th);
    else d.text('Terima Kasih', Wd / 2, ky + 62, { size: 60, italic: true, color: PINK, align: 'center' });
    d.line(200, ky + th * 0.5, 326, ky + th * 0.5, PINK, 2);
    d.line(762, ky + th * 0.5, 888, ky + th * 0.5, PINK, 2);
    var tl = ky + th + 38;
    d.text('Telah mempercayakan momen spesial Anda kepada ' + storeName() + '.', Wd / 2, tl, { size: 25, align: 'center', maxW: 980 });
    var ft = tl + 22, fh = 170;
    d.ops.splice(1, 0, function (g) { waveBottom(g, Wd, ft, fh); });
    footerContacts(d, Wd, ft, fh);
    return { doc: d, height: ft + fh };
  }

  /* ------------------------------------- KONFIRMASI PESANAN & PEMBAYARAN
     Koordinat mengikuti desain referensi 1199 × 1312 px. Bila isi sama banyaknya dengan contoh,
     tinggi gambar = 1312; isi tambahan (ongkir, alamat panjang, item/rekening lebih banyak)
     hanya menambah tinggi pada bagian yang bersangkutan. */
  var CF = { L: { x: 23, w: 605 }, R: { x: 653, w: 522 }, bar: 48, barGap: 12 };
  /* ukuran huruf hasil ukur referensi: tinggi huruf kapital sama, sx = lebar relatif (huruf contoh sedikit ramping) */
  var CT = { body: { size: 20, sx: 0.95 }, title: { size: 25, weight: 700, sx: 0.93, color: '#ffffff' } };
  function cs(base, extra) { return Object.assign({}, base, extra || {}); }
  function panel(d, x, y, w, h, title, icon) {
    d.rect(x, y, w, h, 18, { dir: 'v', stops: ['#ffffff', '#fffafc'] }, '#f5d5e2', 1.4, ['rgba(214,70,130,0.07)', 14, 3]);
    d.rect(x, y + CF.barGap, w, CF.bar, 14, { dir: 'h', stops: ['#c2386f', '#d0558b'] });
    d.icon(icon, x + 30, y + CF.barGap + 6, 37, { color: '#ffffff', lw: 1.75 });
    d.text(title, x + 90, y + CF.barGap + 34, cs(CT.title, { maxW: w - 108 }));
  }

  function drawConfirm(o, A) {
    var Wd = 1199, d = new Doc(Wd), m = lfMoney(o), rental = o.orderType === 'Sewa', del = deliveryInfo(o);
    var L = CF.L, R = CF.R;
    d.op(function (g) { waveTop(g, Wd, 0.95); });

    /* ---- kepala */
    if (A.logo) d.image(A.logo, 104, 20, 340, 168, true);
    else d.text(storeName(), 274, 120, { size: 50, italic: true, color: PINK, align: 'center', maxW: 320 });
    d.text('Where Flowers Meet Happiness', 264, 197, { size: 20.5, italic: true, align: 'center', sx: 0.95, maxW: 290 });
    d.rect(465, 50, 2.4, 136, 0, '#e3457f');
    d.icon('clipCheck', 497, 62, 68, { lw: 1.65 });
    var t1 = d.fitSize('Konfirmasi Pesanan', { size: 41, weight: 700, sx: 0.96 }, 520, 28);
    d.text('Konfirmasi Pesanan', 594, 92, { size: t1, weight: 700, sx: 0.96 });
    d.text('& Pembayaran', 594, 135, { size: t1, weight: 700, sx: 0.96 });
    d.rect(502, 157, 623, 41, 20.5, '#fcdde9');
    d.text('Silakan baca Syarat & Ketentuan sebelum melakukan pembayaran.', 815, 185, { size: 19.5, sx: 0.96, align: 'center', maxW: 595 });

    /* ---- Detail Pesanan: baris inti seperti contoh */
    var top = 225;
    var details = [['Nama Pemesan', o.customer || '—'], ['No. WhatsApp', formatPhone(o.phone) || '—'], ['Tanggal Acara', fmt(o.deadline)]];
    if (rental) details.push(['Batas Kembali', fmt(o.returnDeadline || addDaysToIso(o.deadline, 2))]);
    details.push(del.delivered ? ['Alamat Antar', del.address || del.label] : ['Pengambilan', 'Ambil di toko']);
    var DT = CT.body, DP_ = 29.5, VX = 267, VW = 345;
    var dls = details.map(function (r) { return d.wrap(r[1], DT, VW, 4); });

    var items = orderItems(o, m);
    var cols = [34, 87, 340, 397, 514, 623];
    var NM = { size: 17.5, weight: 700, sx: 0.86 }, SB = { size: 17, sx: 0.95, color: MUTED }, PR = { size: 18, sx: 0.96 };
    var trows = items.map(function (it) {
      var nl = d.wrap(it.name, NM, 176, 4), sl = it.sub ? d.wrap(it.sub, SB, 176, 3) : [];
      var bh = nl.length * 21 + sl.length * 21;
      return { it: it, nl: nl, sl: sl, bh: bh, h: Math.max(53, bh + 12) };
    });
    var tableH = 39 + trows.reduce(function (s, r) { return s + r.h; }, 0);

    /* ringkasan: Total Pesanan + DP seperti contoh; ongkir/diskon/denda hanya bila ada */
    var extraCost = m.shipping || m.discount || m.lateFee;
    var sr = [];
    if (extraCost) {
      sr.push(['Subtotal Pesanan', rp(m.subtotal), 0]);
      if (m.shipping) sr.push(['Ongkos Kirim', rp(m.shipping), 0]);
      if (m.discount) sr.push(['Diskon', '-' + rp(m.discount), 0]);
      if (m.lateFee) sr.push(['Denda Sewa', rp(m.lateFee), 0]);
    }
    sr.push([extraCost ? 'Total Tagihan' : 'Total Pesanan', rp(m.total), 1]);
    var paidLabel, paidVal = 0;
    if (m.verified && m.received > 0) { paidLabel = m.received >= m.total ? 'Pembayaran Diterima' : 'Uang Muka (DP) – Diterima'; paidVal = m.received; }
    else if (m.recorded > 0) { paidLabel = 'Uang Muka (DP)'; paidVal = m.recorded; }
    if (paidLabel) sr.push([paidLabel, rp(paidVal), 0]);
    var settled = m.total > 0 && m.received >= m.total;
    var sisa = Math.max(0, m.total - paidVal);
    var sumH = sr.length * 38 + 4 + 46 + 6;

    var detH = 0; dls.forEach(function (ls) { detH += DP_ + (ls.length - 1) * 25; });
    var leftH = (CF.barGap + CF.bar) + 28 + detH - DP_ + 22.5 + tableH + 13 + sumH + 7;

    var terms = lfTermsList(o);
    var TX = R.x + 73, TW = 1162 - TX, TT = { size: 20, sx: 0.98 }, TLH = 23.5;
    var tls = terms.map(function (t) { return d.wrap(t, TT, TW, 6); });
    var tNat = tls.map(function (ls) { return ls.length * TLH + 16; });
    var rightH = (CF.barGap + CF.bar) + 7 + tNat.reduce(function (s, h) { return s + h; }, 0) + 16;
    var h1 = Math.max(leftH, rightH, 497);
    panel(d, L.x, top, L.w, h1, 'Detail Pesanan', 'bag');
    panel(d, R.x, top, R.w, h1, 'Syarat & Ketentuan', 'clipboard');

    var y = top + CF.barGap + CF.bar + 28;
    details.forEach(function (r, i) {
      d.text(r[0], 57, y, cs(DT, { maxW: 180 }));
      d.text(':', 243, y, DT);
      d.lines(dls[i], VX, y, 25, DT);
      var ly = y + 8 + (dls[i].length - 1) * 25;
      d.line(42, ly, 612, ly, '#efe1e8', 1.2);
      y = ly - 8 + DP_;
    });
    var ty = y - DP_ + 22.5;
    d.rect(34, ty, 589, tableH, 12, '#ffffff', '#f2cfdd', 1.3);
    d.rect(34, ty, 589, 39, [12, 12, 0, 0], { dir: 'v', stops: ['#f9d0e1', '#fce4ee'] });
    ['No', 'Item Pesanan', 'Qty', 'Harga', 'Subtotal'].forEach(function (h, i) { d.text(h, (cols[i] + cols[i + 1]) / 2, ty + 26, { size: 19.5, weight: 700, sx: 0.86, align: 'center' }); });
    var ry = ty + 39;
    trows.forEach(function (r, i) {
      if (i) d.line(34, ry, 623, ry, LINE, 1.2);
      var mid = ry + r.h / 2, tp = ry + (r.h - r.bh) / 2;
      d.text(String(i + 1), 61, mid + 7, { size: 19.5, sx: 0.96, align: 'center' });
      d.icon(r.it.icon, 101, mid - 19, 36, { lw: 1.5 });
      d.lines(r.nl, 158, tp + 16, 21, NM);
      d.lines(r.sl, 158, tp + 16 + r.nl.length * 21, 21, SB);
      d.text(String(r.it.qty), 368.5, mid + 7, cs(PR, { align: 'center' }));
      d.text(rp(r.it.price), 499, mid + 7, cs(PR, { align: 'right', maxW: 100 }));
      d.text(rp(r.it.total), 612, mid + 7, cs(PR, { align: 'right', maxW: 94, minSize: 15 }));
      ry += r.h;
    });
    for (var ci = 1; ci < 5; ci++) d.line(cols[ci], ty, cols[ci], ty + tableH, LINE, 1.2);

    var sy = ty + tableH + 13;
    d.rect(34, sy, 590, sumH, 14, '#ffffff', '#f2cfdd', 1.3);
    sr.forEach(function (r, i) {
      var by = sy + i * 38 + 25;
      d.text(r[0], 57, by, cs(DT, { maxW: 380 }));
      d.text(r[1], 606, by, { size: 21.5, weight: r[2] ? 700 : 400, sx: r[2] ? 1 : 0.96, align: 'right', maxW: 190 });
      if (i < sr.length - 1) d.line(34, sy + (i + 1) * 38, 624, sy + (i + 1) * 38, '#f1e3e9', 1.2);
    });
    var bt = sy + sr.length * 38 + 4;
    d.rect(36, bt, 586, 46, 12, { dir: 'h', stops: ['#d63a7b', '#e0639b'] });
    d.text(settled ? 'Lunas' : 'Sisa Pelunasan', 57, bt + 30, { size: 26.5, weight: 700, sx: 0.93, color: '#ffffff' });
    d.text(rp(sisa), 605, bt + 31, { size: 28.5, weight: 700, color: '#ffffff', align: 'right', maxW: 260 });

    /* syarat: dibagi rata sepanjang panel seperti contoh */
    var tTop = top + CF.barGap + CF.bar + 7, avail = top + h1 - 16 - tTop;
    var natSum = tNat.reduce(function (s, h) { return s + h; }, 0);
    var extra = tls.length ? Math.min(24, Math.max(0, (avail - natSum) / tls.length)) : 0;
    var tyy = tTop;
    tls.forEach(function (ls, i) {
      var bh = tNat[i] + extra, cy = tyy + bh / 2;
      d.rect(R.x + 20, cy - 17.5, 35, 35, 17.5, { dir: 'v', stops: ['#e0518a', '#cc2f6c'] });
      d.text(String(i + 1), R.x + 37.5, cy + 7, { size: 20, weight: 700, color: '#ffffff', align: 'center' });
      d.lines(ls, TX, cy - (ls.length - 1) * TLH / 2 + 7, TLH, TT);
      if (i < tls.length - 1) d.line(TX, tyy + bh, 1158, tyy + bh, '#efe0e7', 1.2);
      tyy += bh;
    });

    /* ---- Informasi Pembayaran & Langkah Pembayaran */
    var accounts = lfActiveBanks();
    var steps = ['Transfer sesuai nominal DP atau pelunasan.', 'Simpan bukti transfer (screenshot / foto struk).', 'Kirim bukti transfer ke WhatsApp toko.', 'Kami akan mengonfirmasi pembayaran dan mengirimkan nota resmi.'];
    var SX = R.x + 82, SW = 1168 - SX, ST = { size: 20.5, sx: 0.94 };
    var sls = steps.map(function (t) { return d.wrap(t, ST, SW, 3); });
    /* pemenggalan baris persis seperti contoh (teks tetap) */
    if (d.measure('Kami akan mengonfirmasi pembayaran', ST) <= SW) sls[3] = ['Kami akan mengonfirmasi pembayaran', 'dan mengirimkan nota resmi.'];
    var OW = { size: 20, sx: 0.96 };
    var accOwner = accounts.map(function (a) { return d.wrap('a.n. ' + a.owner, OW, 290, 2); });
    var accH = accOwner.map(function (ls) { return 103 + (ls.length - 1) * 24; });
    var payH = (CF.barGap + CF.bar) + 55 + (accounts.length ? accH.reduce(function (s, h) { return s + h; }, 0) + (accounts.length - 1) * 48 : 96) + 17;
    var sNat = sls.map(function (ls) { return 58 + (ls.length - 1) * 26; });
    var stepH = (CF.barGap + CF.bar) + 13 + sNat.reduce(function (s, h) { return s + h; }, 0) + 18;
    var y2 = top + h1 + 20, h2 = Math.max(payH, stepH, 386);
    panel(d, L.x, y2, L.w, h2, 'Informasi Pembayaran', 'card');
    panel(d, R.x, y2, R.w, h2, 'Langkah Pembayaran', 'phone');
    d.text('Silakan lakukan pembayaran ke rekening berikut:', 330.5, y2 + 92, { size: 20.5, align: 'center', maxW: 560 });
    var ay = y2 + 115;
    if (!accounts.length) {
      d.rect(44, ay, 566, 84, 16, '#fff4f8', '#f3d3e1', 1.3);
      d.lines(d.wrap('Rekening pembayaran belum diatur. Silakan hubungi admin toko untuk informasi pembayaran.', { size: 20 }, 520, 3), 64, ay + 35, 26, { size: 20, color: MUTED });
    }
    accounts.forEach(function (a, i) {
      var hh = accH[i];
      d.rect(44, ay, 566, hh, 16, { dir: 'd', stops: ['#fff6f9', '#fcebf2'] }, '#f3d3e1', 1.3, ['rgba(214,70,130,0.06)', 10, 2]);
      d.rect(52, ay + 8, 168, hh - 16, 12, '#ffffff', '#f6e3eb', 1);
      var logo = a.bankCode === 'bca' ? A.bca : a.bankCode === 'seabank' ? A.seabank : null;
      if (logo) d.image(logo, 66, ay + 22, 140, hh - 44, true);
      else d.text(a.bank, 136, ay + hh / 2 + 9, { size: 24, weight: 700, color: INK, align: 'center', maxW: 150 });
      d.text(a.bank, 248, ay + 28, { size: 22, weight: 700, maxW: 280 });
      d.text(lfFormatAccount(a.number), 248, ay + 63, { size: 31.5, weight: 700, sx: 1.02, maxW: 288, minSize: 18 });
      d.lines(accOwner[i], 248, ay + 87, 24, OW);
      d.rect(546, ay + hh / 2 - 23.5, 50, 47, 11, { dir: 'v', stops: ['#e56b9e', '#d4417f'] });
      d.icon('copy', 557, ay + hh / 2 - 13, 28, { color: '#ffffff', lw: 1.8 });
      ay += hh;
      if (i < accounts.length - 1) {
        d.line(82, ay + 24, 285, ay + 24, '#c9406f', 1.2); d.line(376, ay + 24, 575, ay + 24, '#c9406f', 1.2);
        d.rect(293, ay + 10, 75, 28, 14, '#fbd9e6');
        d.text('atau', 330.5, ay + 31, { size: 20, align: 'center' });
        ay += 48;
      }
    });
    var sy2 = y2 + CF.barGap + CF.bar + 13, sExtra = 0;
    var circles = [];
    sls.forEach(function (ls, i) {
      var bh = sNat[i] + sExtra, cy = sy2 + bh / 2;
      circles.push(cy);
      d.lines(ls, SX, cy - (ls.length - 1) * 13 + 7, 26, ST);
      if (i < sls.length - 1) d.line(SX, sy2 + bh, 1160, sy2 + bh, '#efe0e7', 1.2);
      sy2 += bh;
    });
    if (circles.length > 1) d.line(R.x + 40, circles[0], R.x + 40, circles[circles.length - 1], '#f4c0d5', 2);
    circles.forEach(function (cy, i) {
      d.rect(R.x + 21, cy - 19, 38, 38, 19, { dir: 'v', stops: ['#fbd6e5', '#f5bfd6'] }, '#ffffff', 2.4, ['rgba(214,70,130,0.22)', 6, 1]);
      d.text(String(i + 1), R.x + 40, cy + 7, { size: 20, weight: 700, color: PINK, align: 'center' });
    });

    /* ---- persetujuan & tombol WhatsApp */
    var y3 = y2 + h2 + 23;
    d.rect(26, y3, 596, 95, 18, { dir: 'd', stops: ['#fff3f7', '#fce6ef'] }, '#f5d3e1', 1.3);
    d.icon('shield', 47, y3 + 22, 50, { lw: 1.6 });
    var AG = { size: 20, sx: 0.96 };
    var agl = ['Dengan melakukan pembayaran, Anda dianggap telah', 'membaca, memahami, dan menyetujui seluruh', 'Syarat & Ketentuan di atas.'];
    agl.forEach(function (l, i) { d.text(l, 113, y3 + 30 + i * 25, cs(AG, { maxW: 498 })); });
    var c = lfStoreContact();
    d.rect(653, y3 - 2, 520, 98, 49, { dir: 'h', stops: ['#cd3876', '#d9588f'] }, null, 0, ['rgba(200,50,110,0.25)', 14, 4]);
    d.icon('whatsapp', 686, y3 + 15, 64, { color: '#ffffff', lw: 1.7 });
    if (c.whatsapp) {
      d.text('Kirim Bukti Transfer ke WhatsApp', 766, y3 + 34, { size: 22.5, sx: 0.96, color: '#ffffff', maxW: 345 });
      d.text(formatPhone(c.whatsapp), 766, y3 + 73, { size: 33.5, weight: 700, sx: 1.02, color: '#ffffff', maxW: 345 });
    } else {
      d.text('Kirim Bukti Transfer ke', 765, y3 + 36, { size: 24, color: '#ffffff', maxW: 350 });
      d.text('WhatsApp Admin Toko', 765, y3 + 72, { size: 30, weight: 700, color: '#ffffff', maxW: 350 });
    }
    d.icon('chevron', 1124, y3 + 33, 30, { color: '#ffffff', lw: 2.4 });

    /* ---- gelombang bawah (tinggi 1312 bila isi setara contoh) */
    var ft = y3 + 104, fh = 56;
    var footerOps = function (g) {
      g.save();
      var gr = g.createLinearGradient(0, ft, 0, ft + fh);
      gr.addColorStop(0, 'rgba(252,222,234,0.85)'); gr.addColorStop(1, 'rgba(246,176,206,0.9)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, ft + 22); g.bezierCurveTo(Wd * 0.3, ft - 4, Wd * 0.62, ft + 30, Wd, ft + 2); g.lineTo(Wd, ft + fh); g.lineTo(0, ft + fh); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, ft + 32); g.bezierCurveTo(Wd * 0.3, ft + 6, Wd * 0.62, ft + 40, Wd, ft + 14); g.stroke();
      g.restore();
    };
    d.ops.splice(1, 0, footerOps);
    var info = [c.instagram, c.location].filter(Boolean).join('   •   ');
    if (info) d.text(info, Wd / 2, ft + fh - 12, { size: 17, weight: 600, color: '#9a2a5e', align: 'center', maxW: 1100 });
    return { doc: d, height: ft + fh };
  }

  /* ----------------------------------------------------------- API publik */
  function renderDocument(o, kind, canvas) {
    return prepare().then(function (A) {
      var r = (kind === 'confirm' || kind === 'confirmation') ? drawConfirm(o, A) : drawNota(o, A);
      var c = r.doc.render(r.height, canvas);
      return new Promise(function (resolve, reject) {
        c.toBlob(function (b) { b ? resolve({ canvas: c, blob: b, assets: A, height: r.height }) : reject(new Error('PNG gagal dibuat')); }, 'image/png');
      });
    });
  }
  W.lfRenderDocument = renderDocument;

  var docState = { file: null, url: null, run: 0, order: null, kind: null };
  function $(id) { return document.getElementById(id); }
  W.openNota = function (id, forceConfirmation) {
    var o = getOrders().find(function (x) { return String(x.id) === String(id); });
    if (!o) return;
    var run = ++docState.run;
    activeNotaOrderId = id;
    var kind = forceConfirmation === true || !lfVerified(o) ? 'confirm' : 'nota';
    docState.order = o; docState.kind = kind; docState.file = null;
    var modal = $('nota-modal'), img = $('lf-doc-img'), status = $('lf-doc-status');
    $('lf-doc-title').textContent = kind === 'confirm' ? 'Konfirmasi Pesanan & Pembayaran' : 'Nota Pesanan';
    $('lf-doc-sub').textContent = o.customer + ' · ' + o.id;
    ['lf-doc-share', 'lf-doc-save'].forEach(function (b) { $(b).disabled = true; });
    status.hidden = false; status.className = 'lf-doc-status'; status.textContent = 'Menyiapkan gambar…';
    img.hidden = true;
    if (docState.url) { URL.revokeObjectURL(docState.url); docState.url = null; }
    modal.classList.add('show');
    var mm = modal.querySelector('.modal'); if (mm) mm.scrollTop = 0;
    renderDocument(o, kind, $('lf-invoice')).then(function (r) {
      if (run !== docState.run) return;
      var name = (kind === 'confirm' ? 'Konfirmasi-' : 'Nota-') + id + '.png';
      docState.file = new File([r.blob], name, { type: 'image/png' });
      docState.url = URL.createObjectURL(r.blob);
      img.onload = function () { if (run !== docState.run) return; img.hidden = false; status.hidden = true; ['lf-doc-share', 'lf-doc-save'].forEach(function (b) { $(b).disabled = false; }); };
      img.src = docState.url;
      if (!r.assets.fontOk) { status.hidden = false; status.className = 'lf-doc-status warn'; status.textContent = 'Font dokumen belum termuat (offline?), gambar memakai font sistem.'; }
    }).catch(function (e) {
      if (run !== docState.run) return;
      status.className = 'lf-doc-status err'; status.textContent = 'Gagal membuat gambar: ' + (e && e.message || e);
    });
  };
  W.lfShareInvoice = function () {
    var f = docState.file; if (!f) return;
    var done = function () {};
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      navigator.share({ files: [f], title: f.name }).then(done, function (e) { if (e && e.name !== 'AbortError') lfSaveInvoice(); });
      return;
    }
    lfSaveInvoice();
    alert('Perangkat ini belum mendukung berbagi file langsung. PNG sudah diunduh, lampirkan di WhatsApp.');
  };
  W.lfSaveInvoice = function () {
    var f = docState.file; if (!f) return;
    var a = document.createElement('a');
    a.href = docState.url || URL.createObjectURL(f); a.download = f.name; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  };
  W.lfOpenCustomerChat = function () {
    var o = docState.order; if (!o) return;
    var m = lfMoney(o);
    var phone = String(o.phone || '').replace(/\D/g, '');
    if (phone.indexOf('0') === 0) phone = '62' + phone.slice(1);
    var msg = docState.kind === 'confirm'
      ? 'Halo Kak ' + o.customer + ', berikut konfirmasi pesanan ' + o.id + ' di ' + storeName() + '. Total tagihan ' + rp(m.total) + '. Detail rekening dan ketentuan ada pada gambar yang kami kirim.'
      : 'Halo Kak ' + o.customer + ', berikut nota pesanan ' + o.id + ' dari ' + storeName() + '. Total ' + rp(m.total) + ', diterima ' + rp(m.received) + ', sisa ' + rp(m.remaining) + '. Terima kasih.';
    window.open('https://wa.me/' + (phone || '') + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  };
  var baseClose = W.closeNotaModal;
  W.closeNotaModal = function () { docState.run++; return baseClose.apply(this, arguments); };
})();
