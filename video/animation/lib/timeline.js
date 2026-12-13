/* Deterministic scene timeline for the Backed motion scenes.
 * Every animated value is a pure function of t: __seek(t) recomputes all of
 * them from scratch, so seeking in any order gives identical frames.
 * ?d=<seconds> stretches the scene: only holds (gaps with no motion) grow or
 * shrink; moves keep their speed.
 */
(function () {
  'use strict';
  // cubic-bezier(0.22, 0.61, 0.36, 1): a calm ease-out, no overshoot.
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t;
    const sy = (t) => ((ay * t + by) * t + cy) * t;
    const dsx = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      let t = x;
      for (let i = 0; i < 8; i++) {
        const d = sx(t) - x;
        if (Math.abs(d) < 1e-6) break;
        const dd = dsx(t);
        if (Math.abs(dd) < 1e-6) break;
        t -= d / dd;
      }
      t = Math.min(1, Math.max(0, t));
      return sy(t);
    };
  }
  const EASE = {
    out: bezier(0.22, 0.61, 0.36, 1),
    inout: bezier(0.65, 0, 0.35, 1),
    lin: (p) => Math.min(1, Math.max(0, p)),
  };

  const qs = (s) => (typeof s === 'string' ? document.querySelector(s) : s);
  const qsa = (s) => (typeof s === 'string' ? Array.from(document.querySelectorAll(s)) : Array.isArray(s) ? s.flatMap((x) => qsa(x)) : [s]);

  function Scene(opts) {
    const base = opts.duration;
    const tracks = new Map(); // el -> { prop -> [tweens] }
    const customs = [];
    const intervals = [];
    const events = [];

    function to(target, start, dur, props, ease) {
      const els = qsa(target);
      els.forEach((el) => {
        if (!el) throw new Error('missing element ' + target);
        let t = tracks.get(el);
        if (!t) { t = {}; tracks.set(el, t); }
        for (const k of Object.keys(props)) {
          (t[k] = t[k] || []).push({ start, dur, from: props[k][0], to: props[k][1], ease: EASE[ease || 'out'] });
        }
      });
      intervals.push([start, start + dur]);
      return api;
    }
    // stagger helper: same move on several elements, each delayed by `step`
    function stagger(target, start, dur, step, props, ease) {
      qsa(target).forEach((el, i) => to(el, start + i * step, dur, props, ease));
      return api;
    }
    // custom(start, dur, fn(progress)) : fn is called on every seek with an eased progress (0..1)
    function custom(start, dur, fn, ease) {
      customs.push({ start, dur, fn, ease: EASE[ease || 'out'] });
      intervals.push([start, start + dur]);
      return api;
    }
    function event(t, label) { events.push({ t, label }); return api; }

    // ---- time remap (stretch) ----
    function buildMap(d) {
      const iv = intervals.slice().sort((a, b) => a[0] - b[0]);
      const merged = [];
      for (const [a, b] of iv) {
        if (merged.length && a <= merged[merged.length - 1][1] + 1e-6) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
        else merged.push([a, b]);
      }
      // gaps (holds) between moves, excluding the opening gap
      const gaps = [];
      for (let i = 0; i < merged.length; i++) {
        const end = merged[i][1];
        const next = i + 1 < merged.length ? merged[i + 1][0] : base;
        const isTail = i === merged.length - 1;
        if (next - end >= 0.35 || (isTail && next - end > 0.01)) gaps.push([end, next]);
      }
      const extra = d - base;
      let scale = 1;
      const gapNew = gaps.map(([a, b]) => b - a);
      const gapTotal = gapNew.reduce((s, x) => s + x, 0);
      if (extra >= 0) {
        // the closing hold gets double weight so the ending breathes
        // tailOnly: cues are locked to narration, so all extra time goes to the closing hold
        const w = gaps.map(([a, b], i) => (opts.tailOnly ? (i === gaps.length - 1 ? 1 : 0) : (b - a) * (i === gaps.length - 1 ? (opts.tailWeight ?? 2) : 1)));
        const wt = w.reduce((s, x) => s + x, 0) || 1;
        gaps.forEach((g, i) => { gapNew[i] = (g[1] - g[0]) + extra * (w[i] / wt); });
      } else {
        const need = -extra;
        const shrinkable = gapTotal * 0.7; // holds keep at least 30 %
        if (need <= shrinkable) {
          gaps.forEach((g, i) => { gapNew[i] = (g[1] - g[0]) * (1 - need / gapTotal); });
        } else {
          gaps.forEach((g, i) => { gapNew[i] = (g[1] - g[0]) * 0.3; });
          const remain = base - gapTotal * 0.7;
          scale = d / remain;
          console.warn('scene compressed uniformly by', scale.toFixed(3));
        }
      }
      // segments: [stretchedStart, stretchedEnd, baseStart, baseEnd]
      const segs = [];
      let s = 0, b = 0;
      gaps.forEach((g, i) => {
        if (g[0] > b) { const len = (g[0] - b) * scale; segs.push([s, s + len, b, g[0]]); s += len; }
        const len = gapNew[i] * scale; segs.push([s, s + len, g[0], g[1]]); s += len; b = g[1];
      });
      if (b < base) { const len = (base - b) * scale; segs.push([s, s + len, b, base]); s += len; }
      return segs;
    }

    let segs = null, D = base;
    function toBase(t) {
      for (const [s0, s1, b0, b1] of segs) {
        if (t <= s1 + 1e-9) return s1 - s0 < 1e-9 ? b0 : b0 + ((t - s0) * (b1 - b0)) / (s1 - s0);
      }
      return base;
    }
    function toStretched(bt) {
      for (const [s0, s1, b0, b1] of segs) {
        if (bt <= b1 + 1e-9) return b1 - b0 < 1e-9 ? s0 : s0 + ((bt - b0) * (s1 - s0)) / (b1 - b0);
      }
      return D;
    }

    function valueAt(list, t) {
      let v = list[0].from;
      for (const tw of list) {
        if (t < tw.start) break;
        const p = tw.dur <= 0 ? 1 : (t - tw.start) / tw.dur;
        const from = tw.from === null ? v : tw.from; // null = continue from the current value
        v = from + (tw.to - from) * tw.ease(Math.min(1, Math.max(0, p)));
      }
      return v;
    }

    function seekBase(t) {
      for (const [el, props] of tracks) {
        const val = {};
        for (const k of Object.keys(props)) val[k] = valueAt(props[k], t);
        if ('opacity' in val) el.style.opacity = val.opacity.toFixed(4);
        if ('x' in val || 'y' in val || 'scale' in val) {
          el.style.transform = `translate(${(val.x || 0).toFixed(2)}px, ${(val.y || 0).toFixed(2)}px) scale(${('scale' in val ? val.scale : 1).toFixed(4)})`;
        }
        if ('w' in val) el.style.width = val.w.toFixed(3) + '%';
        if ('clipR' in val) el.style.clipPath = `inset(-20px ${val.clipR.toFixed(3)}% -20px -20px)`;
        if ('dash' in val) el.style.strokeDashoffset = val.dash.toFixed(2);
      }
      const sorted = customs.slice().sort((a, b) => a.start - b.start);
      for (const c of sorted) {
        if (t < c.start) continue;
        const p = c.dur <= 0 ? (t >= c.start ? 1 : 0) : (t - c.start) / c.dur;
        c.fn(c.ease(Math.min(1, Math.max(0, p))), t);
      }
    }

    function mount() {
      for (const list of tracks.values()) for (const k of Object.keys(list)) list[k].sort((a, b) => a.start - b.start);
      const q = new URLSearchParams(location.search);
      const d = q.has('d') ? Math.max(0.5, parseFloat(q.get('d'))) : base;
      D = d;
      segs = buildMap(d);
      window.__duration = d;
      window.__baseDuration = base;
      window.__seek = (t) => seekBase(toBase(Math.min(d, Math.max(0, t))));
      window.__events = events.map((e) => ({ t: +toStretched(e.t).toFixed(3), label: e.label }));
      if (q.get('safe') === '1') {
        const o = document.createElement('div');
        o.innerHTML = '<div style="position:absolute;left:0;top:0;width:420px;height:90px;background:rgba(255,0,0,.35)"></div><div style="position:absolute;left:0;bottom:0;width:1920px;height:230px;background:rgba(255,0,0,.35)"></div>';
        o.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:999';
        document.querySelector('.stage').appendChild(o);
      }
      window.__seek(q.has('t') ? parseFloat(q.get('t')) : 0);
      window.__ready = true;
    }

    const api = { to, stagger, custom, event, mount, EASE };
    return api;
  }

  // Text helper: scene defaults, overridden by beats.json `onscreen` injected as window.__onscreen.
  function text(defaults) {
    const o = window.__onscreen || {};
    const out = Object.assign({}, defaults);
    for (const k of Object.keys(o)) if (o[k] !== null && o[k] !== undefined) out[k] = o[k];
    return out;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  window.BK = { Scene, text, esc, qs, qsa, EASE };
})();
