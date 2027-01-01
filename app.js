(() => {
  const LERP_FACTOR = 0.06;
  const PRELOAD_CONCURRENCY = 12;

  const siteHeader = document.querySelector(".site-header");
  const menuToggle = document.getElementById("menu-toggle");
  const mobileDrawer = document.getElementById("mobile-drawer");
  const preloader = document.getElementById("preloader");
  const preloaderFill = document.getElementById("preloader-fill");
  const preloaderPercent = document.getElementById("preloader-percent");
  const progressBar = document.getElementById("progress-bar");
  const chapterIndicator = document.getElementById("chapter-indicator");
  const metaSep = document.getElementById("meta-sep");
  const frameIndicator = document.getElementById("frame-indicator");
  const replayBtn = document.getElementById("replay-btn");
  const stageElements = Array.from(document.querySelectorAll(".scroll-stage"));
  const infoSections = Array.from(document.querySelectorAll(".info-section"));

  let lastHeaderChapter = "";
  let lastHeaderFrame = "";
  let lastProgressStr = "";

  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxClose = document.getElementById("lightbox-close");
  const copyAddressBtn = document.getElementById("copy-address-btn");

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let viewportWidth = window.innerWidth;
  let viewportHeight = window.innerHeight;
  let totalFrames = 0;
  let loadedCount = 0;

  if (stageElements.length > 0) {
    document.body.classList.add("is-loading");
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function frameUrl(dir, index) {
    const padded = String(index + 1).padStart(3, "0");
    return `${dir}/ezgif-frame-${padded}.jpg`;
  }

  function createStage(sectionEl) {
    const sources = JSON.parse(sectionEl.dataset.sources);
    const canvas = sectionEl.querySelector(".stage-canvas");
    const ctx = canvas.getContext("2d", { alpha: false });
    const beats = Array.from(sectionEl.querySelectorAll(".beat")).map((el) => ({
      el,
      start: parseFloat(el.dataset.start),
      end: parseFloat(el.dataset.end),
    }));

    const frameEntries = [];
    for (const src of sources) {
      for (let i = 0; i < src.count; i += 1) {
        frameEntries.push({
          url: frameUrl(src.dir, i),
          label: src.label,
        });
      }
    }

    const count = frameEntries.length;
    totalFrames += count;

    return {
      sectionEl,
      canvas,
      ctx,
      beats,
      frameEntries,
      count,
      images: new Array(count),
      currentFrame: 0,
      lastDrawnIndex: -1,
    };
  }

  const stages = stageElements.map(createStage);

  function resizeAllStages() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewportWidth = window.innerWidth;
    viewportHeight = window.innerHeight;

    for (const stage of stages) {
      stage.canvas.width = Math.round(viewportWidth * dpr);
      stage.canvas.height = Math.round(viewportHeight * dpr);
      stage.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stage.ctx.imageSmoothingEnabled = true;
      stage.ctx.imageSmoothingQuality = "high";
      stage.lastDrawnIndex = -1;
      drawStageFrame(stage, Math.round(stage.currentFrame));
    }
  }

  function drawStageFrame(stage, index) {
    const safeIndex = clamp(index, 0, stage.count - 1);
    const img = stage.images[safeIndex];
    if (!img || !img.complete || img.naturalWidth === 0) return;
    if (safeIndex === stage.lastDrawnIndex) return;

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const viewRatio = viewportWidth / viewportHeight;

    let drawWidth;
    let drawHeight;
    let offsetX;
    let offsetY;

    if (viewRatio < 1) {
      // Portrait phones/tablets: ambient blurred cover backdrop + crisp 16:9 centered frame (no black bars)
      const bgHeight = viewportHeight;
      const bgWidth = viewportHeight * imgRatio;
      const bgX = (viewportWidth - bgWidth) * 0.5;
      stage.ctx.save();
      stage.ctx.filter = "blur(24px) brightness(0.42)";
      stage.ctx.drawImage(img, bgX, 0, bgWidth, bgHeight);
      stage.ctx.restore();

      drawWidth = viewportWidth;
      drawHeight = viewportWidth / imgRatio;
      offsetX = 0;
      offsetY = (viewportHeight - drawHeight) * 0.44;
    } else if (viewRatio > imgRatio) {
      // Wide desktops & laptops: full-bleed 16:9 cover
      drawWidth = viewportWidth;
      drawHeight = viewportWidth / imgRatio;
      offsetX = 0;
      offsetY = (viewportHeight - drawHeight) * 0.5;
    } else {
      // Taller laptops & landscape tablets: cover fit
      drawHeight = viewportHeight;
      drawWidth = viewportHeight * imgRatio;
      offsetX = (viewportWidth - drawWidth) * 0.5;
      offsetY = 0;
    }

    stage.ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
    stage.lastDrawnIndex = safeIndex;
  }

  function getStageProgress(stage) {
    const rect = stage.sectionEl.getBoundingClientRect();
    const scrollable = stage.sectionEl.offsetHeight - viewportHeight;
    if (scrollable <= 0) return 0;
    return clamp(-rect.top / scrollable, 0, 1);
  }

  function updateStageBeats(stage, progress) {
    for (const beat of stage.beats) {
      const active = progress >= beat.start && progress <= beat.end;
      beat.el.classList.toggle("is-active", active);
    }
  }

  function findActiveStage() {
    const midY = viewportHeight * 0.5;
    for (const stage of stages) {
      const rect = stage.sectionEl.getBoundingClientRect();
      if (rect.top <= midY && rect.bottom >= midY) {
        return stage;
      }
    }
    return null;
  }

  function findActiveInfoSection() {
    const midY = viewportHeight * 0.4;
    for (const sec of infoSections) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= midY && rect.bottom >= midY) {
        return sec;
      }
    }
    return infoSections[infoSections.length - 1] || null;
  }

  function updateHeader() {
    if (siteHeader) {
      siteHeader.classList.toggle("is-scrolled", window.scrollY > 36);
    }

    const totalScrollable = document.documentElement.scrollHeight - viewportHeight;
    const globalProgress = totalScrollable > 0 ? clamp(window.scrollY / totalScrollable, 0, 1) : 0;
    const progressStr = globalProgress.toFixed(4);
    if (progressBar && progressStr !== lastProgressStr) {
      progressBar.style.transform = `scaleX(${progressStr})`;
      lastProgressStr = progressStr;
    }

    const activeStage = findActiveStage();
    if (activeStage) {
      const idx = clamp(Math.round(activeStage.currentFrame), 0, activeStage.count - 1);
      const nextChapter = activeStage.frameEntries[idx].label;
      const nextFrame = `${String(idx + 1).padStart(3, "0")} / ${activeStage.count}`;

      if (nextChapter !== lastHeaderChapter) {
        chapterIndicator.textContent = nextChapter;
        lastHeaderChapter = nextChapter;
      }
      if (nextFrame !== lastHeaderFrame) {
        frameIndicator.textContent = nextFrame;
        lastHeaderFrame = nextFrame;
      }
      metaSep.classList.remove("is-hidden-inline");
      frameIndicator.classList.remove("is-hidden-inline");
      return;
    }

    const activeSection = findActiveInfoSection();
    if (activeSection) {
      const nextChapter = activeSection.dataset.sectionLabel || "Grover Clinic";
      if (nextChapter !== lastHeaderChapter) {
        chapterIndicator.textContent = nextChapter;
        lastHeaderChapter = nextChapter;
      }
      metaSep.classList.add("is-hidden-inline");
      frameIndicator.classList.add("is-hidden-inline");
    }
  }

  function tick() {
    for (const stage of stages) {
      const rawProgress = getStageProgress(stage);
      const targetFrame = rawProgress * (stage.count - 1);

      if (prefersReducedMotion) {
        stage.currentFrame = targetFrame;
      } else {
        const delta = targetFrame - stage.currentFrame;
        stage.currentFrame =
          Math.abs(delta) < 0.01 ? targetFrame : stage.currentFrame + delta * LERP_FACTOR;
      }

      const smoothedProgress = stage.currentFrame / (stage.count - 1);
      drawStageFrame(stage, Math.round(stage.currentFrame));
      updateStageBeats(stage, smoothedProgress);
    }

    updateHeader();
    requestAnimationFrame(tick);
  }

  function loadFrame(stage, index) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.src = stage.frameEntries[index].url;

      const finish = () => {
        stage.images[index] = img;
        loadedCount += 1;
        const pct = Math.round((loadedCount / totalFrames) * 100);
        preloaderFill.style.width = `${pct}%`;
        preloaderPercent.textContent = `${pct}%`;

        if (index === 0) {
          drawStageFrame(stage, 0);
        }
        resolve();
      };

      img.onload = finish;
      img.onerror = finish;
    });
  }

  function revealExperience() {
    document.body.classList.remove("is-loading");
    if (preloader) preloader.classList.add("is-hidden");
  }

  async function preloadAllStages() {
    // Load first frame of every stage immediately
    await Promise.all(stages.map((stage) => loadFrame(stage, 0)));

    // Reveal as soon as initial 36 frames are buffered or after 2.5s max
    const INITIAL_BUFFER = Math.min(36, totalFrames);
    const safetyTimer = setTimeout(revealExperience, 2500);

    const queue = [];
    for (const stage of stages) {
      for (let i = 1; i < stage.count; i += 1) {
        queue.push({ stage, index: i });
      }
    }

    let cursor = 0;
    let revealed = false;
    async function worker() {
      while (cursor < queue.length) {
        const task = queue[cursor++];
        await loadFrame(task.stage, task.index);
        if (!revealed && loadedCount >= INITIAL_BUFFER) {
          revealed = true;
          clearTimeout(safetyTimer);
          revealExperience();
        }
      }
    }

    const workers = Array.from({ length: PRELOAD_CONCURRENCY }, () => worker());
    await Promise.all(workers);

    clearTimeout(safetyTimer);
    revealExperience();
  }

  function openLightbox(src, alt, caption) {
    lightboxImg.src = src;
    lightboxImg.alt = alt;
    lightboxCaption.textContent = caption;
    lightbox.classList.add("is-open");
    lightbox.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    lightbox.classList.remove("is-open");
    lightbox.setAttribute("aria-hidden", "true");
  }

  document.querySelectorAll(".gallery-item").forEach((item) => {
    const trigger = () => {
      const img = item.querySelector("img");
      openLightbox(img.src, img.alt, item.dataset.caption || img.alt);
    };
    item.addEventListener("click", trigger);
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        trigger();
      }
    });
  });

  if (menuToggle && mobileDrawer) {
    const setDrawer = (open) => {
      mobileDrawer.classList.toggle("is-open", open);
      mobileDrawer.setAttribute("aria-hidden", String(!open));
      menuToggle.setAttribute("aria-expanded", String(open));
    };
    menuToggle.addEventListener("click", () => {
      setDrawer(!mobileDrawer.classList.contains("is-open"));
    });
    mobileDrawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setDrawer(false));
    });
    document.addEventListener("click", (event) => {
      if (
        mobileDrawer.classList.contains("is-open") &&
        !mobileDrawer.contains(event.target) &&
        !menuToggle.contains(event.target)
      ) {
        setDrawer(false);
      }
    });
  }

  if (lightboxClose && lightbox) {
    lightboxClose.addEventListener("click", closeLightbox);
    lightbox.addEventListener("click", (event) => {
      if (event.target === lightbox) closeLightbox();
    });
  }
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (lightbox && lightbox.classList.contains("is-open")) closeLightbox();
      if (mobileDrawer && mobileDrawer.classList.contains("is-open")) {
        mobileDrawer.classList.remove("is-open");
        mobileDrawer.setAttribute("aria-hidden", "true");
        if (menuToggle) menuToggle.setAttribute("aria-expanded", "false");
      }
    }
  });

  if (copyAddressBtn) {
    copyAddressBtn.addEventListener("click", async () => {
      const text = copyAddressBtn.dataset.copy;
      try {
        await navigator.clipboard.writeText(text);
        const original = copyAddressBtn.textContent;
        copyAddressBtn.textContent = "Copied!";
        setTimeout(() => {
          copyAddressBtn.textContent = original;
        }, 1800);
      } catch {
        // Clipboard permission unavailable
      }
    });
  }

  if (replayBtn) {
    replayBtn.addEventListener("click", (event) => {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
  }

  // WhatsApp Direct Chat & Chatbot widgets
  const waToggle = document.getElementById("wa-toggle");
  const waPanel = document.getElementById("wa-panel");
  const waClose = document.getElementById("wa-close");
  const waMessages = document.getElementById("wa-messages");
  const waForm = document.getElementById("wa-form");
  const waName = document.getElementById("wa-name");
  const waPhone = document.getElementById("wa-phone");
  const waText = document.getElementById("wa-text");

  const chatbotToggle = document.getElementById("chatbot-toggle");
  const chatbotPanel = document.getElementById("chatbot-panel");
  const chatbotClose = document.getElementById("chatbot-close");
  const chatbotMessages = document.getElementById("chatbot-messages");
  const chatbotForm = document.getElementById("chatbot-form");
  const chatbotInput = document.getElementById("chatbot-input");

  const botReplies = {
    address:
      "Grover Clinic is at Shop No. 1, Shubham Residency, Mandla - Jabalpur Rd, Tilhari, MP 482021 (next to Datt Township, opposite Omkar Interiors · Plus Code: 4X7F+RV).",
    phone: "You can call or WhatsApp Dr. Aanchal Grover’s clinic at 091712 51532.",
    treatments:
      "Patients highlight accurate diagnosis, gentle tooth & wisdom tooth extractions, and a clean, calm environment with attentive staff.",
    reviews:
      "Grover Clinic holds a 4.4★ rating across 22 Google reviews, praised for unhurried consultations and caring staff.",
  };

  function appendChatMessage(container, text, sender) {
    const div = document.createElement("div");
    div.className = `chat-msg chat-msg--${sender}`;
    div.textContent = text;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
  }

  function replyToQuery(raw) {
    const q = raw.toLowerCase();
    if (q.includes("address") || q.includes("where") || q.includes("location") || q.includes("map")) {
      return botReplies.address;
    }
    if (q.includes("phone") || q.includes("call") || q.includes("number") || q.includes("whatsapp") || q.includes("book") || q.includes("appointment")) {
      return botReplies.phone;
    }
    if (q.includes("treat") || q.includes("extract") || q.includes("wisdom") || q.includes("service") || q.includes("pain")) {
      return botReplies.treatments;
    }
    if (q.includes("time") || q.includes("timing") || q.includes("open") || q.includes("hour")) {
      return "Grover Clinic is open Monday to Saturday, 10:00 AM – 8:00 PM (Tilhari, Jabalpur).";
    }
    if (q.includes("review") || q.includes("rating") || q.includes("star")) {
      return botReplies.reviews;
    }
    return "For appointments or directions, call 091712 51532, tap the WhatsApp icon, or visit us at Shubham Residency, Tilhari, Jabalpur.";
  }

  function setPanelOpen(panel, toggle, open) {
    panel.classList.toggle("is-open", open);
    panel.setAttribute("aria-hidden", String(!open));
    toggle.setAttribute("aria-expanded", String(open));
  }

  function setChatOpen(open) {
    if (open && waPanel) setPanelOpen(waPanel, waToggle, false);
    setPanelOpen(chatbotPanel, chatbotToggle, open);
    if (open) chatbotInput.focus();
  }

  function setWaOpen(open) {
    if (open && chatbotPanel) setPanelOpen(chatbotPanel, chatbotToggle, false);
    setPanelOpen(waPanel, waToggle, open);
    if (open) waPhone.focus();
  }

  if (waToggle && waPanel) {
    waToggle.addEventListener("click", () => {
      setWaOpen(!waPanel.classList.contains("is-open"));
    });
    waClose.addEventListener("click", () => setWaOpen(false));

    document.querySelectorAll(".wa-quick").forEach((chip) => {
      chip.addEventListener("click", () => {
        waText.value = chip.dataset.msg || chip.textContent;
        waText.focus();
      });
    });

    waForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const senderPhone = waPhone.value.trim();
      const senderName = waName.value.trim();
      const msg = waText.value.trim();
      if (!senderPhone || !msg) return;

      const who = senderName ? `${senderName} (Phone: ${senderPhone})` : `Phone: ${senderPhone}`;
      const fullMessage = `Hello Dr. Aanchal Grover, message from ${who}: ${msg}`;

      appendChatMessage(waMessages, `${who} — ${msg}`, "user");
      appendChatMessage(waMessages, "Opening WhatsApp to send directly to Dr. Aanchal Grover...", "bot");

      const waUrl = `https://wa.me/919171251532?text=${encodeURIComponent(fullMessage)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      waText.value = "";
    });
  }

  if (chatbotToggle && chatbotPanel) {
    chatbotToggle.addEventListener("click", () => {
      setChatOpen(!chatbotPanel.classList.contains("is-open"));
    });
    chatbotClose.addEventListener("click", () => setChatOpen(false));

    document.querySelectorAll(".quick-chip:not(.wa-quick)").forEach((chip) => {
      chip.addEventListener("click", () => {
        const key = chip.dataset.q;
        appendChatMessage(chatbotMessages, chip.textContent, "user");
        appendChatMessage(chatbotMessages, botReplies[key] || replyToQuery(key), "bot");
      });
    });

    chatbotForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = chatbotInput.value.trim();
      if (!text) return;
      appendChatMessage(chatbotMessages, text, "user");
      chatbotInput.value = "";
      appendChatMessage(chatbotMessages, replyToQuery(text), "bot");
    });
  }

  // Book an Appointment -> Time-Slot Pills, Confirmation Card & WhatsApp Direct
  const appointmentForm = document.getElementById("appointment-form");
  const apptDate = document.getElementById("appt-date");
  const apptTimeInput = document.getElementById("appt-time");
  const apptStatus = document.getElementById("appt-status");
  const apptConfirm = document.getElementById("appt-confirm");
  const apptConfirmText = document.getElementById("appt-confirm-text");
  const apptPrintBtn = document.getElementById("appt-print-btn");

  if (apptDate) {
    apptDate.min = new Date().toISOString().split("T")[0];
  }

  document.querySelectorAll(".slot-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".slot-pill").forEach((p) => p.classList.remove("is-selected"));
      pill.classList.add("is-selected");
      if (apptTimeInput) apptTimeInput.value = pill.dataset.slot || pill.textContent;
    });
  });

  if (appointmentForm) {
    appointmentForm.addEventListener("submit", (event) => {
      event.preventDefault();
      if (apptTimeInput && !apptTimeInput.value) {
        if (apptStatus) apptStatus.textContent = "Please select a preferred time slot.";
        return;
      }
      if (!appointmentForm.reportValidity()) return;

      const name = document.getElementById("appt-name").value.trim();
      const phone = document.getElementById("appt-phone").value.trim();
      const email = document.getElementById("appt-email").value.trim();
      const age = document.getElementById("appt-age").value.trim();
      const service = document.getElementById("appt-service").value;
      const date = document.getElementById("appt-date").value;
      const time = apptTimeInput.value;
      const notes = document.getElementById("appt-notes").value.trim();
      const refId = `GC-${Math.floor(1000 + Math.random() * 9000)}`;

      const summary = [
        `*New Appointment Request (${refId}) — Grover Clinic*`,
        `Name: ${name}`,
        `Phone: ${phone}`,
        `Email: ${email}`,
        `Age: ${age}`,
        `Service: ${service}`,
        `Preferred Date: ${date}`,
        `Preferred Time: ${time}`,
        `Symptoms / Notes: ${notes}`,
      ].join("\n");

      const waUrl = `https://wa.me/919171251532?text=${encodeURIComponent(summary)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
      if (apptStatus) {
        apptStatus.textContent = "Opening WhatsApp with your appointment details...";
      }
      if (apptConfirm && apptConfirmText) {
        apptConfirmText.textContent = `Ref ${refId} · ${name} (${phone}) — ${service} on ${date} at ${time}.`;
        apptConfirm.hidden = false;
      }
    });
  }

  if (apptPrintBtn) {
    apptPrintBtn.addEventListener("click", () => window.print());
  }

  // Live IST Clinic Open/Closed Status Pill
  const statusPill = document.getElementById("clinic-status-pill");
  const statusText = document.getElementById("clinic-status-text");
  let clinicIsOpen = true;
  if (statusPill && statusText) {
    const nowUtc = new Date();
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const ist = new Date(nowUtc.getTime() + istOffsetMs);
    const day = ist.getUTCDay(); // 0 = Sun
    const hour = ist.getUTCHours() + ist.getUTCMinutes() / 60;
    clinicIsOpen = day >= 1 && day <= 6 && hour >= 10 && hour < 20;
    statusPill.classList.toggle("is-closed", !clinicIsOpen);
    statusText.textContent = clinicIsOpen ? "Open Now · Till 8 PM" : "Closed · Opens 10 AM";
  }

  // Light / Dark Theme Toggle (Default: Light)
  const themeToggle = document.getElementById("theme-toggle");
  const savedTheme = localStorage.getItem("gc-theme");
  const initialTheme = savedTheme === "dark" ? "dark" : "light";
  if (initialTheme === "light") {
    document.documentElement.setAttribute("data-theme", "light");
    if (themeToggle) themeToggle.textContent = "Dark";
  } else {
    document.documentElement.removeAttribute("data-theme");
    if (themeToggle) themeToggle.textContent = "Light";
  }
  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const isLight = document.documentElement.getAttribute("data-theme") === "light";
      if (isLight) {
        document.documentElement.removeAttribute("data-theme");
        localStorage.setItem("gc-theme", "dark");
        themeToggle.textContent = "Light";
      } else {
        document.documentElement.setAttribute("data-theme", "light");
        localStorage.setItem("gc-theme", "light");
        themeToggle.textContent = "Dark";
      }
    });
  }

  // Mobile Bottom Bar Triggers
  const mobileWaBtn = document.getElementById("mobile-wa-btn");
  const mobileChatBtn = document.getElementById("mobile-chat-btn");
  if (mobileWaBtn) mobileWaBtn.addEventListener("click", () => setWaOpen(true));
  if (mobileChatBtn) mobileChatBtn.addEventListener("click", () => setChatOpen(true));

  // Downloadable Post-Op Care Guides
  const postOpGuides = {
    extraction: [
      "GROVER CLINIC — WISDOM TOOTH & EXTRACTION AFTERCARE",
      "Dr. Aanchal Grover | 091712 51532 | Tilhari, Jabalpur",
      "",
      "1. Bite gently on the gauze pad for 30–45 minutes after the procedure.",
      "2. Avoid spitting, rinsing vigorously, or using a straw for the first 24 hours.",
      "3. Eat soft, cool foods (curd, dal, khichdi, smoothies) on day 1.",
      "4. Apply an ice pack on the cheek (15 mins on / 15 mins off) to minimize swelling.",
      "5. Take prescribed medications on time. Call 091712 51532 if bleeding persists.",
    ].join("\n"),
    rct: [
      "GROVER CLINIC — ROOT CANAL AFTERCARE",
      "Dr. Aanchal Grover | 091712 51532 | Tilhari, Jabalpur",
      "",
      "1. Wait until numbness wears off completely before eating.",
      "2. Avoid chewing hard or sticky foods on the treated tooth until the crown is placed.",
      "3. Mild tenderness for 1–2 days is normal; take prescribed pain relief if needed.",
      "4. Brush and floss gently around the temporary filling.",
    ].join("\n"),
    scaling: [
      "GROVER CLINIC — SCALING & CLEANING AFTERCARE",
      "Dr. Aanchal Grover | 091712 51532 | Tilhari, Jabalpur",
      "",
      "1. Mild sensitivity to cold water for 24–48 hours is normal.",
      "2. Avoid staining foods/drinks (tea, coffee, turmeric, tobacco) for 24 hours.",
      "3. Rinse gently with warm salt water if gums feel slightly tender.",
      "4. Brush twice daily with a soft-bristled toothbrush.",
    ].join("\n"),
  };

  document.querySelectorAll(".postop-download").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.guide;
      const content = postOpGuides[key];
      if (!content) return;
      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `grover-clinic-${key}-care.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      trackEvent("postop_download", key);
    });
  });

  // Lightweight Privacy-Friendly Conversion Analytics
  function trackEvent(eventName, detail = "") {
    try {
      const logs = JSON.parse(localStorage.getItem("gc-analytics") || "[]");
      logs.push({ event: eventName, detail, ts: new Date().toISOString() });
      if (logs.length > 100) logs.shift();
      localStorage.setItem("gc-analytics", JSON.stringify(logs));
    } catch {
      // Ignore storage quota errors
    }
  }
  window.groverAnalytics = {
    getEvents: () => JSON.parse(localStorage.getItem("gc-analytics") || "[]"),
  };
  document.querySelectorAll('a[href^="tel:"]').forEach((el) => {
    el.addEventListener("click", () => trackEvent("call_click"));
  });
  document.querySelectorAll('a[href*="google.com/maps"]').forEach((el) => {
    el.addEventListener("click", () => trackEvent("maps_click"));
  });

  // PWA Service Worker Registration
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }

  // Searchable, Categorized FAQ Accordion (single open item at a time)
  const faqItems = Array.from(document.querySelectorAll("#faq-accordion .faq-item"));
  const faqSearch = document.getElementById("faq-search");
  const faqCats = Array.from(document.querySelectorAll(".faq-cat"));
  const faqEmpty = document.getElementById("faq-empty");
  let activeFaqCat = "all";

  function setFaqOpen(targetItem, open) {
    const trigger = targetItem.querySelector(".faq-trigger");
    const icon = targetItem.querySelector(".faq-icon");
    targetItem.classList.toggle("is-open", open);
    if (trigger) trigger.setAttribute("aria-expanded", String(open));
    if (icon) icon.textContent = open ? "−" : "+";
  }

  faqItems.forEach((item) => {
    const trigger = item.querySelector(".faq-trigger");
    if (!trigger) return;
    trigger.addEventListener("click", () => {
      const willOpen = !item.classList.contains("is-open");
      faqItems.forEach((other) => setFaqOpen(other, false));
      setFaqOpen(item, willOpen);
    });
  });

  function filterFaqs() {
    const query = (faqSearch ? faqSearch.value : "").trim().toLowerCase();
    let visibleCount = 0;

    faqItems.forEach((item) => {
      const cat = item.dataset.cat || "";
      const text = item.textContent.toLowerCase();
      const catMatch = activeFaqCat === "all" || cat === activeFaqCat;
      const queryMatch = !query || text.includes(query);
      const show = catMatch && queryMatch;
      item.classList.toggle("is-filtered-out", !show);
      if (show) visibleCount += 1;
      else setFaqOpen(item, false);
    });

    if (faqEmpty) faqEmpty.hidden = visibleCount > 0;
  }

  if (faqSearch) {
    faqSearch.addEventListener("input", filterFaqs);
  }

  faqCats.forEach((btn) => {
    btn.addEventListener("click", () => {
      faqCats.forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      activeFaqCat = btn.dataset.cat || "all";
      filterFaqs();
    });
  });

  // Scroll Chapter Quick-Jump Dots & Auto-Tour
  const chapterDotsWrap = document.getElementById("chapter-dots");
  const chapterDots = Array.from(document.querySelectorAll(".chapter-dot"));
  const autoTourBtn = document.getElementById("autotour-btn");
  let autoTourActive = false;
  let autoTourRaf = null;

  function updateStageControls() {
    const activeStage = findActiveStage();
    const visible = Boolean(activeStage);
    if (chapterDotsWrap) chapterDotsWrap.classList.toggle("is-visible", visible);
    if (autoTourBtn) autoTourBtn.classList.toggle("is-visible", visible);

    if (activeStage && chapterDots.length > 0) {
      const p = activeStage.currentFrame / Math.max(1, activeStage.count - 1);
      const activeIdx = p < 0.25 ? 0 : p < 0.5 ? 1 : p < 0.75 ? 2 : 3;
      chapterDots.forEach((dot, i) => dot.classList.toggle("is-active", i === activeIdx));
    }
  }

  chapterDots.forEach((dot) => {
    dot.addEventListener("click", () => {
      const targetId = dot.dataset.target;
      const ratio = parseFloat(dot.dataset.ratio || "0");
      const sec = document.getElementById(targetId);
      if (!sec) return;
      const top = sec.offsetTop + Math.max(0, sec.offsetHeight - window.innerHeight) * ratio;
      window.scrollTo({ top, behavior: prefersReducedMotion ? "auto" : "smooth" });
    });
  });

  function stopAutoTour() {
    autoTourActive = false;
    if (autoTourRaf) cancelAnimationFrame(autoTourRaf);
    if (autoTourBtn) autoTourBtn.textContent = "▶ Auto Tour";
  }

  let autoTourY = 0;

  function stepAutoTour() {
    if (!autoTourActive) return;
    const tour = document.getElementById("stage-tour");
    const maxTourY = tour ? tour.offsetTop + tour.offsetHeight - window.innerHeight : 0;
    if (autoTourY >= maxTourY) {
      stopAutoTour();
      return;
    }
    autoTourY += 1.2;
    window.scrollTo(0, autoTourY);
    autoTourRaf = requestAnimationFrame(stepAutoTour);
  }

  if (autoTourBtn) {
    autoTourBtn.addEventListener("click", () => {
      if (autoTourActive) {
        stopAutoTour();
      } else {
        autoTourY = window.scrollY;
        autoTourActive = true;
        autoTourBtn.textContent = "❚❚ Pause Tour";
        autoTourRaf = requestAnimationFrame(stepAutoTour);
      }
    });
    window.addEventListener("wheel", stopAutoTour, { passive: true });
    window.addEventListener("touchstart", stopAutoTour, { passive: true });
  }

  if (stages.length > 0) {
    window.addEventListener("scroll", updateStageControls, { passive: true });
    updateStageControls();
  }

  // Scroll Reveal Observer
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && revealEls.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-revealed"));
  }

  // Before / After Comparison Slider
  const compareRange = document.getElementById("compare-range");
  const compareBefore = document.getElementById("compare-before");
  const compareDivider = document.getElementById("compare-divider");
  if (compareRange && compareBefore && compareDivider) {
    compareRange.addEventListener("input", () => {
      const val = `${compareRange.value}%`;
      compareBefore.style.clipPath = `inset(0 ${100 - Number(compareRange.value)}% 0 0)`;
      compareDivider.style.left = val;
    });
  }

  // Review Tag Filter
  document.querySelectorAll(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("is-active"));
      pill.classList.add("is-active");
      const tag = pill.dataset.filter;
      document.querySelectorAll(".review-card").forEach((card) => {
        const tags = card.dataset.tags || "";
        const show = tag === "all" || tags.includes(tag);
        card.classList.toggle("is-filtered-out", !show);
      });
    });
  });

  // Symptom-to-Care Selector
  const careData = {
    toothache: {
      title: "Toothache or Swelling",
      desc: "Prompt diagnostic checkup to pinpoint decay, infection, or cracked enamel—followed by gentle pain relief and restorative care.",
      service: "Root Canal & Restoration",
    },
    wisdom: {
      title: "Wisdom Tooth Pain",
      desc: "Quick, accurate wisdom tooth evaluation and gentle extraction in a calm clinical suite with clear aftercare guidance.",
      service: "Tooth / Wisdom Tooth Extraction",
    },
    sensitivity: {
      title: "Sensitivity & Bleeding Gums",
      desc: "Gentle scaling, polishing, and enamel-protecting care to restore gum health and reduce hot/cold sensitivity.",
      service: "Scaling, Polishing & Cleaning",
    },
    checkup: {
      title: "Routine Checkup & Cleaning",
      desc: "Unhurried preventive consultation with Dr. Aanchal Grover to keep your smile healthy year-round.",
      service: "Consultation & Checkup",
    },
  };
  const careTitle = document.getElementById("care-title");
  const careDesc = document.getElementById("care-desc");
  const careBookBtn = document.getElementById("care-book-btn");
  const apptServiceSelect = document.getElementById("appt-service");

  document.querySelectorAll(".care-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".care-tab").forEach((t) => t.classList.remove("is-active"));
      tab.classList.add("is-active");
      const item = careData[tab.dataset.care];
      if (!item) return;
      if (careTitle) careTitle.textContent = item.title;
      if (careDesc) careDesc.textContent = item.desc;
      if (careBookBtn) careBookBtn.dataset.service = item.service;
    });
  });

  if (careBookBtn && apptServiceSelect) {
    careBookBtn.addEventListener("click", () => {
      const targetService = careBookBtn.dataset.service;
      if (targetService) apptServiceSelect.value = targetService;
    });
  }

  if (stages.length > 0) {
    window.addEventListener("resize", resizeAllStages, { passive: true });
    resizeAllStages();
    preloadAllStages();
    requestAnimationFrame(tick);
  } else {
    if (preloader) preloader.classList.add("is-hidden");
    window.addEventListener("scroll", updateHeader, { passive: true });
    updateHeader();
  }
})();
