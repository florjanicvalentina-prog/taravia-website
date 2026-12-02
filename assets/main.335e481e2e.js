/* TARAVIA d.o.o. — site script (shared by every page and language).
   Page-specific texts come from data-* attributes in the HTML, so this file
   never needs to change when the copy changes. */
(function () {
  "use strict";

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* The inline snippet in <head> switches to "no-js" if this file has not run
     within a few seconds, so the page never stays hidden. If we arrive late,
     switch back and show everything at once instead of animating it. */
  var arrivedLate = !root.classList.contains("js");
  root.classList.remove("no-js");
  root.classList.add("js");
  window.TARAVIA_READY = true;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function storage(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, value);
    } catch (e) { /* private mode / blocked storage */ }
    return null;
  }

  /* ---------- Year in footer ---------- */
  $$("[data-year]").forEach(function (el) { el.textContent = new Date().getFullYear(); });

  /* ---------- Header: background on scroll ---------- */
  var header = $(".site-header");
  if (header && !header.classList.contains("is-solid")) {
    var ticking = false;
    var onScroll = function () {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(function () {
        header.classList.toggle("is-scrolled", window.scrollY > 20);
        ticking = false;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ---------- Mobile menu ---------- */
  var burger = $(".burger");
  var menu = $("#links");
  function setMenu(open) {
    if (!burger || !menu) return;
    menu.classList.toggle("is-open", open);
    burger.setAttribute("aria-expanded", open ? "true" : "false");
    doc.body.classList.toggle("nav-open", open);
  }
  if (burger && menu) {
    burger.addEventListener("click", function () { setMenu(!menu.classList.contains("is-open")); });
    doc.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.classList.contains("is-open")) { setMenu(false); burger.focus(); }
    });
    doc.addEventListener("click", function (e) {
      if (menu.classList.contains("is-open") && !menu.contains(e.target) && !burger.contains(e.target)) setMenu(false);
    });
    $$("a", menu).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    window.addEventListener("resize", function () { if (window.innerWidth > 980) setMenu(false); });
  }

  /* ---------- Reveal on scroll ---------- */
  /* Preferred: the GSAP motion layer (motion.js). If it is missing or fails,
     undo anything it started and use the simple CSS reveal below. */
  // Also with "reduce motion": the scroll scenes only move when the visitor scrolls;
  // motion.js then leaves out the decorative effects itself.
  var motion = !arrivedLate && typeof window.TARAVIA_MOTION === "function";
  if (motion) {
    try {
      window.TARAVIA_MOTION({ reduced: reduceMotion });
    } catch (err) {
      motion = false;
      root.classList.remove("gsap");
      if (window.ScrollTrigger) window.ScrollTrigger.getAll().forEach(function (t) { t.kill(); });
      if (window.gsap) {
        window.gsap.globalTimeline.clear();
        window.gsap.set($$(".reveal, .reveal *, .site-header, .marquee__track, .wa-float, .hero__media"), { clearProps: "all" });
      }
    }
  }
  var reveal = $$(".reveal");
  if (motion) {
    /* handled by motion.js */
  } else if ("IntersectionObserver" in window && !reduceMotion && !arrivedLate) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { entry.target.classList.add("is-in"); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12 });
    reveal.forEach(function (el) { io.observe(el); });
  } else {
    reveal.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------- Hero video: load after the page, skip on data-saver / reduced motion ---------- */
  var video = $("video[data-src]");
  if (video) {
    var conn = navigator.connection || {};
    // Plays for everyone, as on the original site; only skipped to save mobile data.
    var skip = conn.saveData || /(^|-)2g$/.test(conn.effectiveType || "");
    if (!skip) {
      var start = function () {
        var phone = video.getAttribute("data-src-phone");
        var mq = video.getAttribute("data-mq");
        video.src = phone && mq && window.matchMedia && window.matchMedia(mq).matches ? phone : video.getAttribute("data-src");
        video.muted = true;
        var p = video.play();
        if (p && p.catch) p.catch(function () { /* autoplay blocked: poster stays */ });
      };
      if (doc.readyState === "complete") start(); else window.addEventListener("load", start);
    }
  }

  /* ---------- Quote form ---------- */
  var form = $("#quoteForm");
  if (form) {
    var status = $("#status", form);
    var button = $("button[type=submit]", form);
    var buttonHtml = button.innerHTML;
    var msg = form.dataset; // data-endpoint, data-lang, data-sending, data-ok, data-err

    var setStatus = function (text, cls) {
      status.textContent = text;
      status.className = "form__status" + (cls ? " " + cls : "");
    };

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (form.botcheck && form.botcheck.checked) return; // honeypot
      if (!form.checkValidity()) {
        form.classList.add("was-validated");
        var firstInvalid = $(":invalid", form);
        if (firstInvalid) firstInvalid.focus();
        form.reportValidity && form.reportValidity();
        return;
      }

      var val = function (id) { return ($("#" + id, form).value || "").trim(); };
      var payload = {
        name: val("name"), phone: val("phone"), email: val("email"),
        service: val("service"), details: val("details"),
        botcheck: "", lang: msg.lang
      };

      button.disabled = true;
      button.textContent = msg.sending;
      form.setAttribute("aria-busy", "true");
      setStatus("", "");

      var controller = window.AbortController ? new AbortController() : null;
      var timer = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;

      fetch(msg.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller ? controller.signal : undefined
      })
        .then(function (r) { return r.json().catch(function () { return { success: false }; }); })
        .then(function (r) {
          if (!r || !r.success) throw new Error("send failed");
          setStatus(msg.ok, "is-ok");
          form.reset();
          form.classList.remove("was-validated");
        })
        .catch(function () { setStatus(msg.err, "is-err"); })
        .then(function () {
          if (timer) clearTimeout(timer);
          button.disabled = false;
          button.innerHTML = buttonHtml;
          form.removeAttribute("aria-busy");
          status.focus && status.focus({ preventScroll: true });
        });
    });
  }

  /* ---------- Cookie notice ---------- */
  var COOKIE_KEY = "taravia_cookie_choice"; // same key as before: visitors are not asked again
  var notice = $("#cookie");
  if (notice && !storage(COOKIE_KEY)) {
    setTimeout(function () {
      notice.hidden = false;
      window.requestAnimationFrame(function () { notice.classList.add("is-visible"); });
    }, 700);
    $$("[data-cookie]", notice).forEach(function (btn) {
      btn.addEventListener("click", function () {
        storage(COOKIE_KEY, btn.getAttribute("data-cookie"));
        notice.classList.remove("is-visible");
        setTimeout(function () { notice.hidden = true; }, 450);
      });
    });
  }
})();
