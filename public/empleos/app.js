(() => {
  const JOBS = Array.isArray(window.JOBS_DATA) ? window.JOBS_DATA : [];
  const JOBS_BY_ID = new Map(JOBS.map((job) => [job.id, job]));
  const DEMO_RAW = window.CANDIDATE_PROFILE || { knownSkills: [], rubric: [] };
  const CVEngine = window.CVEngine;

  const PORTAL_PRIORITY = ["InfoJobs", "Tecnoempleo", "LinkedIn", "Manfred", "Glassdoor", "Indeed"];
  const ALL_PORTALS = [...new Set(JOBS.map((job) => job.portal).filter(Boolean))].sort((a, b) => {
    const ia = PORTAL_PRIORITY.indexOf(a);
    const ib = PORTAL_PRIORITY.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b, "es");
  });

  const STORAGE_KEY = "radar-dev-junior-saved-ids";
  const TRACKER_STORAGE_KEY = "radar-dev-junior-tracker-v1";
  const USER_CV_STORAGE_KEY = "radar-dev-junior-user-cv-v1";
  const VALID_STATUSES = new Set(["pendiente", "inscrito", "entrevista", "descartado"]);
  const STATUS_LABELS = {
    pendiente: "Pendiente",
    inscrito: "Inscrito",
    entrevista: "Entrevista",
    descartado: "Descartado",
  };
  const ROLE_FOCUS_LABELS = {
    fullstack: "Full-Stack / Web",
    frontend: "Front-End",
    backend: "Back-End",
    data: "Datos / Python",
  };
  const supportsNativeSwitch = "switch" in HTMLInputElement.prototype;

  function buildDemoProfile() {
    return {
      isDemo: true,
      label: `${DEMO_RAW.name || "Kilian Sánchez"} · Front-End & Full-Stack + IA`,
      role: DEMO_RAW.role || "Desarrollador Web Front-End (Full-Stack + IA)",
      experienceSummary: DEMO_RAW.experienceSummary || "",
      rubric: DEMO_RAW.rubric || [],
      knownSkills: [...(DEMO_RAW.knownSkills || [])],
      roleFocus: "fullstack",
      experienceBucket: "sin-experiencia",
      englishLevel: "none",
      inGranCanaria: true,
      rawText: "",
    };
  }

  function sanitizeUserCv(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const skills = CVEngine
      ? CVEngine.normalizeSkillsList(Array.isArray(raw.knownSkills) ? raw.knownSkills : [])
      : [];
    const roleFocus = ["fullstack", "frontend", "backend", "data"].includes(raw.roleFocus)
      ? raw.roleFocus
      : "fullstack";
    const experienceBucket = ["sin-experiencia", "1-ano", "2-mas"].includes(raw.experienceBucket)
      ? raw.experienceBucket
      : "sin-experiencia";
    const englishLevel = ["none", "b1", "high"].includes(raw.englishLevel) ? raw.englishLevel : "none";
    const label = typeof raw.label === "string" && raw.label.trim() ? raw.label.trim().slice(0, 48) : "Tu CV local";
    const rawText = typeof raw.rawText === "string" ? raw.rawText.slice(0, 12000) : "";
    return {
      isDemo: false,
      label,
      role: `Perfil analizado en local · ${ROLE_FOCUS_LABELS[roleFocus] || "Web"}`,
      experienceSummary: `CV guardado en tu navegador (${skills.length} tecnologías detectadas). Todos los porcentajes se calculan en local sobre tus skills, enfoque, experiencia e idioma.`,
      rubric: DEMO_RAW.rubric || [],
      knownSkills: skills,
      roleFocus,
      experienceBucket,
      englishLevel,
      inGranCanaria: Boolean(raw.inGranCanaria),
      rawText,
    };
  }

  function loadStoredUserCv() {
    try {
      const raw = localStorage.getItem(USER_CV_STORAGE_KEY);
      if (!raw) return null;
      return sanitizeUserCv(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  function persistUserCv(profile) {
    try {
      if (!profile || profile.isDemo) {
        localStorage.removeItem(USER_CV_STORAGE_KEY);
      } else {
        localStorage.setItem(USER_CV_STORAGE_KEY, JSON.stringify(profile));
      }
    } catch {
      // Ignore storage errors
    }
  }

  let savedUserCv = loadStoredUserCv();
  let activeProfile = savedUserCv || buildDemoProfile();
  let knownSkillsSet = new Set((activeProfile.knownSkills || []).map((s) => s.toLowerCase()));
  let evalCache = new Map();

  function setActiveProfile(profile) {
    activeProfile = profile;
    knownSkillsSet = new Set((activeProfile.knownSkills || []).map((s) => s.toLowerCase()));
    evalCache = new Map();
    hydrateProfileDialog();
    syncCvBannerUi();
  }

  function getJobEval(job) {
    if (evalCache.has(job.id)) return evalCache.get(job.id);
    const result = CVEngine
      ? CVEngine.evaluateJob(job, activeProfile)
      : {
          score: job.matchScore ?? 0,
          tier: job.matchTier || "media",
          strengths: job.matchStrengths || [],
          gaps: job.matchGaps || [],
          guide: { tips: [], pitch: "" },
        };
    evalCache.set(job.id, result);
    return result;
  }

  const state = {
    query: "",
    salaryOnly: false,
    minSalary: 0,
    modality: "all",
    role: "all",
    compatibility: "all",
    experience: "all",
    tracking: "all",
    noHighEnglish: false,
    portals: new Set(ALL_PORTALS),
    selectedStacks: new Set(),
    savedOnly: false,
    sort: "match",
    savedIds: loadSavedIds(),
    tracker: loadTracker(),
    expandedIds: new Set(),
  };

  // DOM references
  const form = document.getElementById("filters-form");
  const searchInput = document.getElementById("search-input");
  const toggleSalaryOnly = document.getElementById("toggle-salary-only");
  const minSalaryRange = document.getElementById("min-salary-range");
  const minSalaryOutput = document.getElementById("min-salary-output");
  const toggleNoEnglish = document.getElementById("toggle-no-english");
  const toggleSavedOnly = document.getElementById("toggle-saved-only");
  const savedCountNum = document.getElementById("saved-count-num");
  const trackedCountNum = document.getElementById("tracked-count-num");
  const btnExportTracker = document.getElementById("btn-export-tracker");
  const btnImportTracker = document.getElementById("btn-import-tracker");
  const importTrackerFile = document.getElementById("import-tracker-file");
  const backupFeedback = document.getElementById("backup-feedback");
  const stackChipsContainer = document.getElementById("stack-chips");
  const btnClearStack = document.getElementById("btn-clear-stack");
  const sortSelect = document.getElementById("sort-select");
  const btnMoreFilters = document.getElementById("btn-more-filters");
  const moreFiltersBadge = document.getElementById("more-filters-badge");
  const moreFiltersDrawer = document.getElementById("more-filters-drawer");
  const portalChecksContainer = document.getElementById("portal-checks");
  const jobsList = document.getElementById("jobs-list");
  const headerSummary = document.getElementById("header-summary");
  const resultsCount = document.getElementById("results-count");
  const activeFiltersBar = document.getElementById("active-filters-bar");
  const btnResetAll = document.getElementById("btn-reset-all");
  const emptyState = document.getElementById("empty-state");
  const emptyTitle = document.getElementById("empty-title");
  const emptyDesc = document.getElementById("empty-desc");
  const btnEmptyIncludeNoSalary = document.getElementById("btn-empty-include-nosalary");
  const btnEmptyReset = document.getElementById("btn-empty-reset");
  const originNotice = document.getElementById("origin-notice");
  const originNoticeText = document.getElementById("origin-notice-text");
  const btnOriginExport = document.getElementById("btn-origin-export");
  const archivedTrackerSection = document.getElementById("archived-tracker-section");
  const archivedTrackerCount = document.getElementById("archived-tracker-count");
  const archivedTrackerList = document.getElementById("archived-tracker-list");

  // CV Banner & Modal references
  const cvBanner = document.getElementById("cv-banner");
  const cvModeBadge = document.getElementById("cv-mode-badge");
  const cvActiveLabel = document.getElementById("cv-active-label");
  const cvBannerSub = document.getElementById("cv-banner-sub");
  const btnOpenCvModal = document.getElementById("btn-open-cv-modal");
  const btnUseDemoCv = document.getElementById("btn-use-demo-cv");
  const btnClearCv = document.getElementById("btn-clear-cv");

  const cvDialog = document.getElementById("cv-dialog");
  const btnCloseCvModal = document.getElementById("btn-close-cv-modal");
  const cvForm = document.getElementById("cv-form");
  const cvDropzone = document.getElementById("cv-dropzone");
  const cvPdfInput = document.getElementById("cv-pdf-input");
  const cvFileReady = document.getElementById("cv-file-ready");
  const cvFileName = document.getElementById("cv-file-name");
  const btnRemoveCvFile = document.getElementById("btn-remove-cv-file");
  const cvParseStatus = document.getElementById("cv-parse-status");
  const cvTextInput = document.getElementById("cv-text-input");
  const cvManualDetails = document.getElementById("cv-manual-details");
  const cvManualSummary = document.getElementById("cv-manual-summary");
  const cvLabelInput = document.getElementById("cv-label-input");
  const cvRoleSelect = document.getElementById("cv-role-select");
  const cvExpSelect = document.getElementById("cv-exp-select");
  const cvEnglishSelect = document.getElementById("cv-english-select");
  const cvGcCheck = document.getElementById("cv-gc-check");
  const cvSkillsInput = document.getElementById("cv-skills-input");
  const cvSkillsPreview = document.getElementById("cv-skills-preview");
  const btnDialogLoadDemo = document.getElementById("btn-dialog-load-demo");
  const btnDialogClearCv = document.getElementById("btn-dialog-clear-cv");
  const btnSaveCv = document.getElementById("btn-save-cv");

  const cvStepForm = document.getElementById("cv-form");
  const cvStepResult = document.getElementById("cv-step-result");
  const btnCloseCvModalResult = document.getElementById("btn-close-cv-modal-result");
  const cvScanTitle = document.getElementById("cv-scan-title");
  const cvScanSubtitle = document.getElementById("cv-scan-subtitle");
  const cvScanBar = document.getElementById("cv-scan-bar");
  const cvScanFill = document.getElementById("cv-scan-fill");
  const cvScanSteps = document.getElementById("cv-scan-steps");
  const cvStep1Detail = document.getElementById("cv-step1-detail");
  const cvStep2Detail = document.getElementById("cv-step2-detail");
  const cvStep3Detail = document.getElementById("cv-step3-detail");
  const cvResultCard = document.getElementById("cv-result-card");
  const cvResultName = document.getElementById("cv-result-name");
  const cvResultCopy = document.getElementById("cv-result-copy");
  const cvResultSkills = document.getElementById("cv-result-skills");
  const cvMetricHigh = document.getElementById("cv-metric-high");
  const cvMetricTop = document.getElementById("cv-metric-top");
  const cvMetricTopSub = document.getElementById("cv-metric-top-sub");
  const cvMetricEs = document.getElementById("cv-metric-es");
  const cvResultUnlock = document.getElementById("cv-result-unlock");
  const btnCvBackEdit = document.getElementById("btn-cv-back-edit");
  const btnCvApplyClose = document.getElementById("btn-cv-apply-close");

  let scanTimers = [];
  let activeScanTl = null;

  // Profile dialog references
  const btnOpenProfile = document.getElementById("btn-open-profile");
  const btnCloseProfile = document.getElementById("btn-close-profile");
  const profileDialog = document.getElementById("profile-dialog");
  const profileDialogRole = document.getElementById("profile-dialog-role");
  const profileDialogExp = document.getElementById("profile-dialog-exp");
  const profileDialogRubric = document.getElementById("profile-dialog-rubric");
  const profileDialogSkills = document.getElementById("profile-dialog-skills");

  const euroFmt = new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });

  const dateFmt = new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  function formatShortDate(iso) {
    const parts = iso.split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
    return dateFmt.format(new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])));
  }

  function loadSavedIds() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed) : new Set();
    } catch {
      return new Set();
    }
  }

  function getLocalTodayIso() {
    const now = new Date();
    const y = String(now.getFullYear());
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function sanitizeSnapshotUrl(rawUrl) {
    if (typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed.slice(0, 500) : "";
  }

  function sanitizeSnapshot(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 140) : "";
    if (!title) return null;
    return {
      title,
      company: typeof raw.company === "string" ? raw.company.trim().slice(0, 100) : "",
      url: sanitizeSnapshotUrl(raw.url),
      portal: typeof raw.portal === "string" ? raw.portal.trim().slice(0, 40) : "",
      salaryText: typeof raw.salaryText === "string" ? raw.salaryText.trim().slice(0, 60) : "",
      location: typeof raw.location === "string" ? raw.location.trim().slice(0, 90) : "",
    };
  }

  function buildJobSnapshot(job) {
    if (!job) return null;
    return sanitizeSnapshot({
      title: job.title,
      company: job.company,
      url: job.url,
      portal: job.portal,
      salaryText: job.hasSalary ? job.salaryText : "",
      location: job.location,
    });
  }

  function sanitizeTrackEntry(raw, fallbackJob = null) {
    if (!raw || typeof raw !== "object") return null;
    const status = VALID_STATUSES.has(raw.status) ? raw.status : "pendiente";
    const appliedDate =
      typeof raw.appliedDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.appliedDate)
        ? raw.appliedDate
        : null;
    const note = typeof raw.note === "string" ? raw.note.slice(0, 200) : "";
    const updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt : null;
    if (status === "pendiente" && !note.trim() && !appliedDate) return null;
    const snapshot = sanitizeSnapshot(raw.snapshot) || (fallbackJob ? buildJobSnapshot(fallbackJob) : null);
    return snapshot ? { status, appliedDate, note, updatedAt, snapshot } : { status, appliedDate, note, updatedAt };
  }

  function loadTracker() {
    try {
      const raw = localStorage.getItem(TRACKER_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      const out = {};
      let needsBackfillPersist = false;
      for (const [id, entry] of Object.entries(parsed)) {
        const clean = sanitizeTrackEntry(entry, JOBS_BY_ID.get(id) || null);
        if (clean) {
          out[id] = clean;
          if (!entry?.snapshot && clean.snapshot) {
            needsBackfillPersist = true;
          }
        }
      }
      if (needsBackfillPersist) {
        try {
          localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(out));
        } catch {
          // Ignore storage errors
        }
      }
      return out;
    } catch {
      return {};
    }
  }

  function persistTracker() {
    try {
      localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(state.tracker));
    } catch {
      // Ignore storage errors
    }
  }

  function getJobTrack(id) {
    return state.tracker[id] || { status: "pendiente", appliedDate: null, note: "", updatedAt: null };
  }

  function formatDaysAgo(iso) {
    if (!iso) return "";
    const [y1, m1, d1] = iso.split("-").map(Number);
    const [y2, m2, d2] = getLocalTodayIso().split("-").map(Number);
    if ([y1, m1, d1, y2, m2, d2].some(Number.isNaN)) return "";
    const diffDays = Math.round(
      (Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000
    );
    if (diffDays <= 0) return "hoy";
    if (diffDays === 1) return "hace 1 día";
    return `hace ${diffDays} días`;
  }

  function getActiveTrackedCount() {
    return Object.values(state.tracker).filter(
      (entry) => entry && (entry.status === "inscrito" || entry.status === "entrevista")
    ).length;
  }

  function persistSavedIds() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...state.savedIds]));
    } catch {
      // Ignore storage errors
    }
  }

  function setupSwitchFallbacks() {
    if (supportsNativeSwitch) return;
    for (const el of [toggleSalaryOnly, toggleNoEnglish, toggleSavedOnly]) {
      if (!el) continue;
      el.classList.add("is-switch-fallback");
      el.setAttribute("role", "switch");
      el.setAttribute("aria-checked", String(el.checked));
    }
  }

  function syncSwitchAria() {
    if (supportsNativeSwitch) return;
    toggleSalaryOnly.setAttribute("aria-checked", String(toggleSalaryOnly.checked));
    if (toggleNoEnglish) toggleNoEnglish.setAttribute("aria-checked", String(toggleNoEnglish.checked));
    toggleSavedOnly.setAttribute("aria-checked", String(toggleSavedOnly.checked));
  }

  function escapeHtml(str) {
    return String(str)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function syncCvBannerUi() {
    if (!cvBanner) return;
    const isCustom = !activeProfile.isDemo;
    cvBanner.classList.toggle("cv-banner--custom", isCustom);
    cvModeBadge.textContent = isCustom ? "TU CV LOCAL" : "PERFIL DEMO";
    if (isCustom) {
      const highCount = JOBS.filter((j) => getJobEval(j).score >= 70).length;
      cvActiveLabel.textContent = `Esta es tu compatibilidad, ${activeProfile.label}`;
      cvBannerSub.innerHTML = `${(activeProfile.knownSkills || []).length} tecnologías detectadas · <strong>${highCount} ofertas con encaje alto</strong> · guardado en <code>localStorage</code>. Haz clic en cualquier % para ver guía y borrador.`;
    } else {
      cvActiveLabel.textContent = activeProfile.label;
      cvBannerSub.innerHTML =
        "Sube tu CV en PDF o pega tu texto para recalcular el encaje real en tu navegador (100 % privado, guardado en <code>localStorage</code>).";
    }
    btnOpenCvModal.textContent = isCustom ? "Editar mi CV" : "Analizar mi CV";
    btnUseDemoCv.hidden = !isCustom;
    btnClearCv.hidden = !savedUserCv;
  }

  function hydrateProfileDialog() {
    profileDialogRole.textContent = activeProfile.role || "";
    profileDialogExp.textContent = activeProfile.experienceSummary || "";

    profileDialogRubric.innerHTML = (activeProfile.rubric || [])
      .map(
        (item) => `
          <li>
            <span>${escapeHtml(item.label)}</span>
            <span class="rubric-weight">${escapeHtml(item.weight)}</span>
          </li>
        `
      )
      .join("");

    profileDialogSkills.innerHTML = (activeProfile.knownSkills || [])
      .map((skill) => `<li>${escapeHtml(skill)}</li>`)
      .join("");
  }

  function buildStackSummary() {
    const counts = new Map();
    for (const job of JOBS) {
      for (const tech of job.stack) {
        counts.set(tech, (counts.get(tech) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      return a[0].localeCompare(b[0], "es");
    });
  }

  let stackExpanded = false;
  const STACK_SUMMARY = buildStackSummary();

  function renderStackFilterButtons() {
    const visibleCount = stackExpanded ? STACK_SUMMARY.length : Math.min(10, STACK_SUMMARY.length);
    const hiddenCount = STACK_SUMMARY.length - visibleCount;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < visibleCount; i += 1) {
      const [tech] = STACK_SUMMARY[i];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stack-chip";
      btn.dataset.stack = tech;
      btn.setAttribute("aria-pressed", String(state.selectedStacks.has(tech)));
      btn.textContent = tech;
      frag.appendChild(btn);
    }

    if (STACK_SUMMARY.length > 10) {
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "stack-chip stack-chip--more";
      toggleBtn.setAttribute("aria-expanded", String(stackExpanded));
      toggleBtn.textContent = stackExpanded ? "Menos" : `+${hiddenCount} más`;
      toggleBtn.addEventListener("click", () => {
        stackExpanded = !stackExpanded;
        renderStackFilterButtons();
      });
      frag.appendChild(toggleBtn);
    }

    stackChipsContainer.replaceChildren(frag);
  }

  function effectiveSalaryMax(job) {
    if (!job.hasSalary) return -1;
    return job.salaryMax ?? job.salaryMin ?? 0;
  }

  function effectiveSalaryMid(job) {
    if (!job.hasSalary) return null;
    if (job.salaryMin != null && job.salaryMax != null) {
      return (job.salaryMin + job.salaryMax) / 2;
    }
    return job.salaryMin ?? job.salaryMax ?? null;
  }

  function getFilteredJobs() {
    const q = state.query.trim().toLowerCase();

    const filtered = JOBS.filter((job) => {
      const ev = getJobEval(job);
      if (state.salaryOnly && !job.hasSalary) return false;
      if (state.minSalary > 0) {
        if (!job.hasSalary || effectiveSalaryMax(job) < state.minSalary) return false;
      }
      if (state.modality !== "all" && job.modality !== state.modality) return false;
      if (state.role !== "all" && job.roleCategory !== state.role) return false;
      if (state.compatibility === "alta" && ev.score < 70) return false;
      if (state.compatibility === "media" && ev.score < 50) return false;
      if (state.experience !== "all" && job.experienceBucket !== state.experience) return false;
      if (state.noHighEnglish && job.englishRequirement === "high") return false;

      const track = getJobTrack(job.id);
      if (state.tracking === "active" && track.status !== "inscrito" && track.status !== "entrevista") {
        return false;
      }
      if (state.tracking === "pending" && track.status !== "pendiente") return false;
      if (state.tracking === "descartado" && track.status !== "descartado") return false;
      if (!state.portals.has(job.portal)) return false;
      if (state.savedOnly && !state.savedIds.has(job.id)) return false;

      if (state.selectedStacks.size > 0) {
        const jobStacksLower = new Set(job.stack.map((s) => s.toLowerCase()));
        let anyMatch = false;
        for (const chosen of state.selectedStacks) {
          if (jobStacksLower.has(chosen.toLowerCase())) {
            anyMatch = true;
            break;
          }
        }
        if (!anyMatch) return false;
      }

      if (q) {
        const haystack = [
          job.title,
          job.company,
          job.location,
          job.roleLabel,
          job.notes,
          job.portal,
          track.note,
          ...ev.strengths,
          ...ev.gaps,
          ...job.stack,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      const scoreA = getJobEval(a).score;
      const scoreB = getJobEval(b).score;

      if (state.sort === "match") {
        if (scoreB !== scoreA) return scoreB - scoreA;
        if (a.hasSalary !== b.hasSalary) return a.hasSalary ? -1 : 1;
        return (effectiveSalaryMid(b) ?? 0) - (effectiveSalaryMid(a) ?? 0);
      }

      if (state.sort === "salary-desc") {
        if (a.hasSalary !== b.hasSalary) return a.hasSalary ? -1 : 1;
        return (effectiveSalaryMid(b) ?? 0) - (effectiveSalaryMid(a) ?? 0);
      }

      if (state.sort === "salary-asc") {
        if (a.hasSalary !== b.hasSalary) return a.hasSalary ? -1 : 1;
        return (effectiveSalaryMid(a) ?? 0) - (effectiveSalaryMid(b) ?? 0);
      }

      if (state.sort === "recent") {
        const byDate = b.publishedDate.localeCompare(a.publishedDate);
        if (byDate !== 0) return byDate;
        return scoreB - scoreA;
      }

      if (a.isFrontendRelated !== b.isFrontendRelated) {
        return a.isFrontendRelated ? -1 : 1;
      }
      if (a.modality !== b.modality) {
        return a.modality === "presencial" ? -1 : 1;
      }
      if (a.roleCategory !== b.roleCategory) {
        const order = { fullstack: 0, backend: 1, data: 2 };
        return (order[a.roleCategory] ?? 9) - (order[b.roleCategory] ?? 9);
      }
      if (a.hasSalary !== b.hasSalary) {
        return a.hasSalary ? -1 : 1;
      }
      return b.publishedDate.localeCompare(a.publishedDate);
    });

    return sorted;
  }

  function updateHeaderSummary(jobs) {
    const withSalary = jobs.filter((j) => j.hasSalary);
    const highMatch = jobs.filter((j) => getJobEval(j).score >= 70).length;
    const mids = withSalary.map(effectiveSalaryMid).filter((v) => v != null);
    const avgPart =
      mids.length > 0
        ? `media ~${euroFmt.format(Math.round(mids.reduce((a, b) => a + b, 0) / mids.length / 500) * 500)}`
        : "sin media salarial";
    const trackedCount = getActiveTrackedCount();
    const trackedPart = trackedCount > 0 ? ` · ${trackedCount} en seguimiento` : "";
    headerSummary.textContent = `${jobs.length} visibles · ${highMatch} encaje alto · ${avgPart}${trackedPart} · 25 dic 2026`;
  }

  function renderRows(jobs) {
    if (jobs.length === 0) {
      jobsList.replaceChildren();
      emptyState.hidden = false;

      if (state.modality === "presencial" && state.salaryOnly && state.minSalary === 0) {
        emptyTitle.textContent = "No hay ofertas en Gran Canaria para estos filtros";
        emptyDesc.textContent =
          "Prueba desactivar «Solo con salario» (BITBOX, 82%) o revisar los portales activos.";
        btnEmptyIncludeNoSalary.hidden = false;
      } else {
        emptyTitle.textContent = "No hay ofertas que coincidan con estos filtros";
        emptyDesc.textContent =
          "Prueba ajustando el salario mínimo, la compatibilidad, el stack o activando ofertas sin salario publicado.";
        btnEmptyIncludeNoSalary.hidden = !state.salaryOnly;
      }
      return;
    }

    emptyState.hidden = true;
    const frag = document.createDocumentFragment();

    jobs.forEach((job, index) => {
      const article = document.createElement("article");
      const track = getJobTrack(job.id);
      const ev = getJobEval(job);
      article.className = track.status !== "pendiente" ? `job-row job-row--${track.status}` : "job-row";
      article.style.setProperty("--stagger", String(Math.min(index, 14)));

      const isSaved = state.savedIds.has(job.id);
      const isExpanded = state.expandedIds.has(job.id);
      const score = ev.score;
      const tier = ev.tier;
      const breakdownId = `breakdown-${job.id}`;

      const modalityText =
        job.modality === "presencial" ? "Presencial · Gran Canaria" : job.location;
      const modalityClass = job.modality === "presencial" ? "row-meta row-meta--grancanaria" : "row-meta";

      const langBadgeHtml =
        job.englishRequirement === "high"
          ? `<span class="row-meta">Pide inglés alto</span>`
          : job.englishRequirement === "b1"
          ? `<span class="row-meta">Inglés B1</span>`
          : `<span class="row-meta row-meta--lang-ok">Sin inglés alto</span>`;

      const stackHtml = job.stack
        .map((tech) => {
          const pressed = state.selectedStacks.has(tech);
          const known = knownSkillsSet.has(tech.toLowerCase());
          const knownClass = known ? " row-stack-btn--known" : "";
          const checkHtml = known ? `<span class="stack-check" aria-hidden="true">✓</span>` : "";
          return `<li><button type="button" class="row-stack-btn${knownClass}" data-stack="${escapeHtml(tech)}" aria-pressed="${pressed}">${checkHtml}<span>${escapeHtml(tech)}</span></button></li>`;
        })
        .join("");

      const salaryHtml = job.hasSalary
        ? `<span class="salary-display"><span class="salary-dot" aria-hidden="true"></span>${escapeHtml(job.salaryText)}</span>`
        : `<span class="salary-display salary-display--none"><span class="salary-dot salary-dot--none" aria-hidden="true"></span>Sin salario publicado</span>`;

      const secondaryLinkHtml = job.secondaryUrl
        ? `<a class="row-secondary-link" href="${escapeHtml(job.secondaryUrl.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(job.secondaryUrl.label)}</a>`
        : "";

      const strengthsHtml = (ev.strengths || [])
        .map((s) => `<li><span class="breakdown-sign breakdown-sign--plus" aria-hidden="true">+</span><span>${escapeHtml(s)}</span></li>`)
        .join("");
      const gapsHtml = (ev.gaps || [])
        .map((g) => `<li><span class="breakdown-sign breakdown-sign--minus" aria-hidden="true">−</span><span>${escapeHtml(g)}</span></li>`)
        .join("");

      const tipsHtml = (ev.guide?.tips || [])
        .map((tip) => `<li>${escapeHtml(tip)}</li>`)
        .join("");
      const pitchText = ev.guide?.pitch || "";

      const statusOptionsHtml = ["pendiente", "inscrito", "entrevista", "descartado"]
        .map(
          (st) =>
            `<option value="${st}"${track.status === st ? " selected" : ""}>${STATUS_LABELS[st]}</option>`
        )
        .join("");

      const showTrackerStrip = track.status !== "pendiente" || track.note.trim() !== "";
      const trackerLabel = STATUS_LABELS[track.status] || "Seguimiento";
      const trackerDatePart = track.appliedDate
        ? ` · ${formatShortDate(track.appliedDate)} (${formatDaysAgo(track.appliedDate)})`
        : "";
      const trackerStripHtml = showTrackerStrip
        ? `
          <div class="tracker-strip">
            <span class="tracker-meta tracker-meta--${track.status}">${escapeHtml(trackerLabel + trackerDatePart)}</span>
            <input
              type="text"
              class="tracker-note-input"
              data-note-id="${escapeHtml(job.id)}"
              value="${escapeHtml(track.note)}"
              maxlength="200"
              placeholder="Añadir nota breve (ej. pedí 30k, entrevista jueves)…"
              aria-label="Nota personal para ${escapeHtml(job.title)}"
            >
          </div>
        `
        : "";

      const expClass = job.experienceBucket === "carta-reyes" ? "row-meta row-meta--reyes" : "row-meta";

      article.innerHTML = `
        <div class="row-main">
          <h3 class="row-heading">
            <a class="row-link" href="${escapeHtml(job.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(job.title)}</a><span class="row-company"> · ${escapeHtml(job.company)}</span><span class="row-arrow" aria-hidden="true">↗</span>
          </h3>

          <p class="row-notes">${escapeHtml(job.notes)}</p>

          <div class="row-meta-wrap">
            <span class="row-meta">${escapeHtml(job.roleLabel)}</span>
            <span class="row-meta" aria-hidden="true">·</span>
            <span class="${modalityClass}">${escapeHtml(modalityText)}</span>
            <span class="row-meta" aria-hidden="true">·</span>
            <span class="${expClass}">${escapeHtml(job.experienceText)}</span>
            <span class="row-meta" aria-hidden="true">·</span>
            <span class="row-meta">${escapeHtml(job.portal)}</span>
            <span class="row-meta" aria-hidden="true">·</span>
            ${langBadgeHtml}
            <ul class="row-stack" aria-label="Tecnologías de ${escapeHtml(job.title)}">
              ${stackHtml}
            </ul>
          </div>
          ${trackerStripHtml}
        </div>

        <div class="row-aside">
          <button
            type="button"
            class="match-trigger"
            data-match-id="${escapeHtml(job.id)}"
            aria-expanded="${isExpanded}"
            aria-controls="${escapeHtml(breakdownId)}"
            aria-label="Ver análisis de compatibilidad y guía: ${score}% para ${escapeHtml(job.title)}"
          >
            <span class="match-bar-track" aria-hidden="true">
              <span class="match-bar-fill match-bar-fill--${tier}" style="width: ${score}%"></span>
            </span>
            <span class="match-pct match-pct--${tier}">${score}%</span>
            <svg aria-hidden="true" class="match-chevron" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="m6 9 6 6 6-6"></path>
            </svg>
          </button>
          ${salaryHtml}
          <div class="row-aside-sub">
            <span class="row-date">${escapeHtml(formatShortDate(job.publishedDate))}</span>
            ${secondaryLinkHtml}
            <select
              class="status-select status-select--${track.status}"
              data-status-id="${escapeHtml(job.id)}"
              aria-label="Estado de candidatura para ${escapeHtml(job.title)}"
            >
              ${statusOptionsHtml}
            </select>
            <button
              type="button"
              class="btn-bookmark"
              data-save-id="${escapeHtml(job.id)}"
              aria-pressed="${isSaved}"
              aria-label="${isSaved ? "Quitar de guardadas" : "Guardar oferta"}: ${escapeHtml(job.title)}"
            >
              <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="${isSaved ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8">
                <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
              </svg>
            </button>
          </div>
        </div>

        <div id="${escapeHtml(breakdownId)}" class="match-breakdown" ${isExpanded ? "" : "hidden"}>
          <div class="breakdown-col">
            <h4>Por qué encaja con tu CV</h4>
            <ul class="breakdown-list">${strengthsHtml}</ul>
          </div>
          <div class="breakdown-col">
            <h4>Qué considerar / brechas</h4>
            <ul class="breakdown-list">${gapsHtml}</ul>
          </div>
          <div class="guide-box">
            <h4>Guía para aplicar + borrador de mensaje</h4>
            <ul class="guide-tips">${tipsHtml}</ul>
            <div class="guide-pitch-wrap">
              <p class="guide-pitch" id="pitch-${escapeHtml(job.id)}">${escapeHtml(pitchText)}</p>
              <button type="button" class="btn-outline btn-xs btn-copy-pitch" data-pitch-id="${escapeHtml(job.id)}">Copiar borrador</button>
            </div>
          </div>
        </div>
      `;

      frag.appendChild(article);
    });

    jobsList.replaceChildren(frag);
  }

  function renderActiveChips() {
    const chips = [];

    if (state.query.trim()) {
      chips.push({
        label: `"${state.query.trim()}"`,
        clear: () => {
          state.query = "";
          searchInput.value = "";
        },
      });
    }
    if (state.salaryOnly) {
      chips.push({
        label: "Solo con salario",
        clear: () => {
          state.salaryOnly = false;
          toggleSalaryOnly.checked = false;
        },
      });
    }
    if (state.minSalary > 0) {
      chips.push({
        label: `Mín. ${euroFmt.format(state.minSalary)}`,
        clear: () => {
          state.minSalary = 0;
          minSalaryRange.value = "0";
        },
      });
    }
    if (state.role !== "all") {
      const roleNames = {
        fullstack: "Frontend / Full-Stack",
        backend: "Backend",
        data: "Datos",
      };
      chips.push({
        label: roleNames[state.role] || state.role,
        clear: () => {
          state.role = "all";
          form.querySelector('input[name="role"][value="all"]').checked = true;
        },
      });
    }
    if (state.modality !== "all") {
      chips.push({
        label: state.modality === "remoto" ? "Solo remoto" : "Presencial Gran Canaria",
        clear: () => {
          state.modality = "all";
          form.querySelector('input[name="modality"][value="all"]').checked = true;
        },
      });
    }
    if (state.compatibility !== "all") {
      chips.push({
        label: state.compatibility === "alta" ? "Compatibilidad ≥ 70%" : "Compatibilidad ≥ 50%",
        clear: () => {
          state.compatibility = "all";
          form.querySelector('input[name="compatibility"][value="all"]').checked = true;
        },
      });
    }
    if (state.experience !== "all") {
      const expLabels = {
        "sin-experiencia": "0–1 año",
        "1-ano": "1–2 años",
        "carta-reyes": "Carta a los Reyes (2–3 años)",
      };
      chips.push({
        label: expLabels[state.experience] || state.experience,
        clear: () => {
          state.experience = "all";
          form.querySelector('input[name="experience"][value="all"]').checked = true;
        },
      });
    }
    if (state.tracking !== "all") {
      const trackingLabels = {
        active: "En seguimiento",
        pending: "Sin aplicar",
        descartado: "Descartadas",
      };
      chips.push({
        label: trackingLabels[state.tracking] || state.tracking,
        clear: () => {
          state.tracking = "all";
          form.querySelector('input[name="tracking"][value="all"]').checked = true;
        },
      });
    }
    if (state.noHighEnglish) {
      chips.push({
        label: "Sin inglés alto",
        clear: () => {
          state.noHighEnglish = false;
          if (toggleNoEnglish) toggleNoEnglish.checked = false;
        },
      });
    }
    if (state.portals.size < ALL_PORTALS.length) {
      chips.push({
        label: `Portal: ${[...state.portals].join(", ") || "Ninguno"}`,
        clear: () => {
          state.portals = new Set(ALL_PORTALS);
          form.querySelectorAll('input[name="portal"]').forEach((cb) => {
            cb.checked = true;
          });
        },
      });
    }
    for (const tech of state.selectedStacks) {
      chips.push({
        label: tech,
        clear: () => state.selectedStacks.delete(tech),
      });
    }
    if (state.savedOnly) {
      chips.push({
        label: "Solo guardadas",
        clear: () => {
          state.savedOnly = false;
          toggleSavedOnly.checked = false;
        },
      });
    }

    btnResetAll.hidden = chips.length === 0;

    if (chips.length === 0) {
      activeFiltersBar.hidden = true;
      activeFiltersBar.replaceChildren();
      return;
    }

    const frag = document.createDocumentFragment();
    for (const chip of chips) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "active-chip";
      btn.innerHTML = `<span>${escapeHtml(chip.label)}</span><span aria-hidden="true">×</span>`;
      btn.setAttribute("aria-label", `Quitar filtro ${chip.label}`);
      btn.addEventListener("click", () => {
        chip.clear();
        render();
      });
      frag.appendChild(btn);
    }

    activeFiltersBar.replaceChildren(frag);
    activeFiltersBar.hidden = false;
  }

  function syncControlsUi() {
    minSalaryOutput.textContent = state.minSalary > 0 ? euroFmt.format(state.minSalary) : "0 €";
    btnClearStack.hidden = state.selectedStacks.size === 0;
    savedCountNum.textContent = String(state.savedIds.size);
    if (trackedCountNum) trackedCountNum.textContent = String(getActiveTrackedCount());

    const pct = (state.minSalary / Number(minSalaryRange.max)) * 100;
    minSalaryRange.style.setProperty("--progress", `${pct}%`);

    stackChipsContainer.querySelectorAll(".stack-chip[data-stack]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(state.selectedStacks.has(btn.dataset.stack)));
    });

    let drawerCount = 0;
    if (state.compatibility !== "all") drawerCount += 1;
    if (state.portals.size < ALL_PORTALS.length) drawerCount += 1;
    if (state.experience !== "all") drawerCount += 1;
    if (state.tracking !== "all") drawerCount += 1;
    if (state.noHighEnglish) drawerCount += 1;
    if (state.savedOnly) drawerCount += 1;
    moreFiltersBadge.textContent = String(drawerCount);
    moreFiltersBadge.hidden = drawerCount === 0;

    syncSwitchAria();
  }

  function resetAllFilters() {
    state.query = "";
    state.salaryOnly = false;
    state.minSalary = 0;
    state.modality = "all";
    state.role = "all";
    state.compatibility = "all";
    state.experience = "all";
    state.tracking = "all";
    state.noHighEnglish = false;
    state.portals = new Set(ALL_PORTALS);
    state.selectedStacks.clear();
    state.savedOnly = false;
    state.sort = "match";

    searchInput.value = "";
    toggleSalaryOnly.checked = false;
    minSalaryRange.value = "0";
    if (toggleNoEnglish) toggleNoEnglish.checked = false;
    toggleSavedOnly.checked = false;
    sortSelect.value = "match";
    form.querySelector('input[name="modality"][value="all"]').checked = true;
    form.querySelector('input[name="role"][value="all"]').checked = true;
    form.querySelector('input[name="compatibility"][value="all"]').checked = true;
    form.querySelector('input[name="experience"][value="all"]').checked = true;
    form.querySelector('input[name="tracking"][value="all"]').checked = true;
    form.querySelectorAll('input[name="portal"]').forEach((cb) => {
      cb.checked = true;
    });

    render();
  }

  function renderArchivedTracked() {
    if (!archivedTrackerSection || !archivedTrackerList) return;
    const archivedEntries = Object.entries(state.tracker).filter(([id]) => !JOBS_BY_ID.has(id));

    if (archivedEntries.length === 0) {
      archivedTrackerSection.hidden = true;
      archivedTrackerList.replaceChildren();
      if (archivedTrackerCount) archivedTrackerCount.textContent = "0";
      return;
    }

    archivedTrackerSection.hidden = false;
    if (archivedTrackerCount) archivedTrackerCount.textContent = String(archivedEntries.length);

    const frag = document.createDocumentFragment();
    for (const [id, entry] of archivedEntries) {
      const snap = entry.snapshot || {};
      const title = snap.title || `Oferta archivada (${id})`;
      const company = snap.company || "";
      const safeUrl = sanitizeSnapshotUrl(snap.url);
      const titleHtml = safeUrl
        ? `<a class="archived-card-title" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>`
        : `<span class="archived-card-title">${escapeHtml(title)}</span>`;

      const metaParts = [];
      if (snap.portal) metaParts.push(snap.portal);
      if (snap.salaryText) metaParts.push(snap.salaryText);
      if (snap.location) metaParts.push(snap.location);
      if (entry.appliedDate) {
        const ago = formatDaysAgo(entry.appliedDate);
        metaParts.push(
          `Seguimiento: ${formatShortDate(entry.appliedDate)}${ago ? ` (${ago})` : ""}`
        );
      }

      const statusOptionsHtml = ["pendiente", "inscrito", "entrevista", "descartado"]
        .map(
          (st) =>
            `<option value="${st}"${entry.status === st ? " selected" : ""}>${STATUS_LABELS[st]}</option>`
        )
        .join("");

      const card = document.createElement("article");
      card.className = "archived-card";
      card.innerHTML = `
        <div class="archived-card-main">
          <div class="archived-card-head">
            ${titleHtml}
            ${company ? `<span class="archived-card-company">· ${escapeHtml(company)}</span>` : ""}
            <span class="archived-badge">Oferta cerrada</span>
          </div>
          ${metaParts.length > 0 ? `<div class="archived-card-meta">${escapeHtml(metaParts.join(" · "))}</div>` : ""}
        </div>
        <div class="archived-card-controls">
          <select
            class="status-select status-select--${entry.status}"
            data-archived-status-id="${escapeHtml(id)}"
            aria-label="Estado de candidatura archivada para ${escapeHtml(title)}"
          >
            ${statusOptionsHtml}
          </select>
          <input
            type="text"
            class="tracker-note-input"
            data-archived-note-id="${escapeHtml(id)}"
            value="${escapeHtml(entry.note || "")}"
            maxlength="200"
            placeholder="Nota personal (contacto, fecha, fase…)"
            aria-label="Nota personal para ${escapeHtml(title)}"
          >
          <button type="button" class="btn-text" data-archived-remove-id="${escapeHtml(id)}">Quitar</button>
        </div>
      `;
      frag.appendChild(card);
    }

    archivedTrackerList.replaceChildren(frag);
  }

  function render() {
    renderStackFilterButtons();
    syncControlsUi();
    const jobs = getFilteredJobs();
    updateHeaderSummary(jobs);
    renderRows(jobs);
    renderActiveChips();
    renderArchivedTracked();

    resultsCount.textContent =
      jobs.length === 1
        ? `1 oferta de ${JOBS.length}`
        : `${jobs.length} ofertas de ${JOBS.length}`;
  }

  // CV Analyzer Modal helpers
  function renderCvSkillsPreview(skills) {
    if (!cvSkillsPreview) return;
    cvSkillsPreview.innerHTML = (skills || [])
      .map((s) => `<li>${escapeHtml(s)}</li>`)
      .join("");
  }

  function setCvStatus(msg, isError = false) {
    if (!cvParseStatus) return;
    cvParseStatus.textContent = msg;
    cvParseStatus.classList.toggle("is-error", isError);
  }

  let pendingCvFile = null;
  let hasNewSource = false;
  let manualTouched = { label: false, role: false, exp: false, english: false, gc: false, skills: false };

  function resetManualTouched() {
    manualTouched = { label: false, role: false, exp: false, english: false, gc: false, skills: false };
  }

  function clearPendingCvFile() {
    pendingCvFile = null;
    if (cvDropzone) cvDropzone.classList.remove("is-loaded");
    if (cvFileName) cvFileName.textContent = "";
    if (cvFileReady) cvFileReady.hidden = true;
  }

  function setManualFieldsFromProfile(profile) {
    cvLabelInput.value = profile.isDemo ? "" : profile.label || "";
    cvRoleSelect.value = profile.roleFocus || "fullstack";
    cvExpSelect.value = profile.experienceBucket || "sin-experiencia";
    cvEnglishSelect.value = profile.englishLevel || "none";
    cvGcCheck.checked = Boolean(profile.inGranCanaria);
    const skills = profile.knownSkills || [];
    cvSkillsInput.value = skills.join(", ");
    renderCvSkillsPreview(skills);
  }

  async function handleCvFile(file) {
    if (!file || !CVEngine) return;
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const isText = file.type.startsWith("text/") || /\.(txt|md)$/i.test(file.name);
    if (!isPdf && !isText) {
      setCvStatus("Formato no compatible. Usa PDF, TXT o MD (o pega el texto abajo).", true);
      return;
    }

    setCvStatus(isPdf ? "Leyendo PDF en local dentro de tu navegador…" : "Leyendo archivo…");
    try {
      const text = isPdf ? await CVEngine.extractTextFromPdf(file) : await file.text();
      pendingCvFile = { fileName: file.name, text: text.slice(0, 12000) };
      hasNewSource = true;
      resetManualTouched();
      cvTextInput.value = "";
      if (cvFileName) cvFileName.textContent = file.name;
      if (cvFileReady) cvFileReady.hidden = false;
      if (cvDropzone) cvDropzone.classList.add("is-loaded");
      if (btnSaveCv) btnSaveCv.textContent = "Analizar mi CV →";
      setCvStatus("Archivo listo en local (sin subir a servidores). Pulsa «Analizar mi CV» para interpretarlo.");
    } catch (err) {
      clearPendingCvFile();
      setCvStatus(err instanceof Error ? err.message : "No se pudo leer el archivo.", true);
    }
  }

  function clearScanTimers() {
    while (scanTimers.length > 0) {
      clearTimeout(scanTimers.pop());
    }
    if (activeScanTl) {
      activeScanTl.kill();
      activeScanTl = null;
    }
  }

  function showCvFormStep() {
    clearScanTimers();
    if (cvStepForm) cvStepForm.hidden = false;
    if (cvStepResult) cvStepResult.hidden = true;
  }

  function setScanProgress(pct, activeStep) {
    if (cvScanBar) cvScanBar.setAttribute("aria-valuenow", String(pct));
    if (cvScanFill) cvScanFill.style.width = `${pct}%`;
    if (!cvScanSteps) return;
    cvScanSteps.querySelectorAll(".cv-scan-step").forEach((li) => {
      const n = Number(li.dataset.scanStep);
      li.classList.toggle("is-done", n < activeStep || pct === 100);
      li.classList.toggle("is-active", n === activeStep && pct < 100);
    });
  }

  function setActiveScanStep(activeStep, pct) {
    if (cvScanBar && typeof pct === "number") {
      cvScanBar.setAttribute("aria-valuenow", String(pct));
    }
    if (!cvScanSteps) return;
    cvScanSteps.querySelectorAll(".cv-scan-step").forEach((li) => {
      const n = Number(li.dataset.scanStep);
      li.classList.toggle("is-done", n < activeStep || pct === 100);
      li.classList.toggle("is-active", n === activeStep && pct < 100);
    });
  }

  function populateDiagnosticCard(profile, summary) {
    if (cvScanTitle) cvScanTitle.textContent = "Diagnóstico completado";
    if (cvScanSubtitle) {
      cvScanSubtitle.textContent = "Compatibilidad recalculada localmente sin enviar tu CV a servidores.";
    }
    if (cvResultName) cvResultName.textContent = summary.displayName;

    const skillsSummary =
      summary.topSkills.length > 0
        ? summary.topSkills.join(", ")
        : "tu perfil base seleccionado";
    if (cvResultCopy) {
      cvResultCopy.textContent = `Veo que tienes experiencia con ${skillsSummary}. Ya he actualizado tu porcentaje de encaje frente a las ${summary.totalJobs} ofertas del radar.`;
    }
    if (cvResultSkills) {
      cvResultSkills.innerHTML = (profile.knownSkills || [])
        .map((s) => `<li>${escapeHtml(s)}</li>`)
        .join("");
    }
    if (cvMetricHigh) cvMetricHigh.textContent = `${summary.highMatchCount} de ${summary.totalJobs}`;
    if (cvMetricTop) cvMetricTop.textContent = summary.topMatch ? `${summary.topMatch.score}%` : "—";
    if (cvMetricTopSub) {
      cvMetricTopSub.textContent = summary.topMatch
        ? `${summary.topMatch.company} · ${summary.topMatch.title}`
        : "";
    }
    if (cvMetricEs) cvMetricEs.textContent = String(summary.noHighEnglishHighCount);

    if (cvResultUnlock) {
      if (summary.unlockSkills.length > 0) {
        const unlocks = summary.unlockSkills
          .map((u) => `${u.skill} (+${u.count} ofertas)`)
          .join(" · ");
        cvResultUnlock.textContent = `Para ampliar aún más tu radar: ${unlocks}.`;
        cvResultUnlock.hidden = false;
      } else {
        cvResultUnlock.hidden = true;
      }
    }

    if (cvResultCard) cvResultCard.hidden = false;
    if (btnCvApplyClose) btnCvApplyClose.disabled = false;
  }

  function startCvDiagnosticSequence(profile) {
    if (!CVEngine || !cvStepResult) {
      cvDialog?.close();
      return;
    }
    clearScanTimers();
    const summary = CVEngine.buildProfileSummary(JOBS, profile);

    if (cvStepForm) cvStepForm.hidden = true;
    cvStepResult.hidden = false;
    if (cvResultCard) cvResultCard.hidden = true;
    if (btnCvApplyClose) btnCvApplyClose.disabled = true;
    if (cvScanTitle) cvScanTitle.textContent = `Analizando el perfil de ${summary.displayName}…`;
    if (cvScanSubtitle) {
      cvScanSubtitle.textContent = "Extrayendo experiencia, stack y compatibilidad con las ofertas.";
    }
    if (cvStep1Detail) cvStep1Detail.textContent = "Leyendo encabezado, enfoque y experiencia…";
    if (cvStep2Detail) cvStep2Detail.textContent = "En cola…";
    if (cvStep3Detail) cvStep3Detail.textContent = "En cola…";
    setScanProgress(15, 1);

    const skillText =
      summary.topSkills.length > 0
        ? `Veo experiencia en ${summary.topSkills.slice(0, 4).join(", ")}${profile.knownSkills.length > 4 ? ` (+${profile.knownSkills.length - 4})` : ""}`
        : `${profile.knownSkills.length} tecnologías seleccionadas`;

    const finish = () => {
      setScanProgress(100, 4);
      if (cvStep1Detail) cvStep1Detail.textContent = `Perfil identificado: ${summary.displayName}`;
      if (cvStep2Detail) cvStep2Detail.textContent = skillText;
      if (cvStep3Detail) {
        cvStep3Detail.textContent = `${summary.highMatchCount} de ${summary.totalJobs} ofertas con encaje alto (≥ 70%)`;
      }
      populateDiagnosticCard(profile, summary);
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }

    const gsap = window.gsap;
    if (gsap && cvScanFill) {
      gsap.set(cvScanFill, { transition: "none", width: "10%" });
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      activeScanTl = tl;

      tl.to(cvScanFill, {
        width: "36%",
        duration: 0.45,
        onStart: () => setActiveScanStep(1, 36),
      })
        .call(() => {
          setActiveScanStep(2, 36);
          if (cvStep1Detail) cvStep1Detail.textContent = `Perfil identificado: ${summary.displayName}`;
          if (cvStep2Detail) cvStep2Detail.textContent = "Buscando coincidencias y tecnologías puente…";
        })
        .to(cvScanFill, {
          width: "74%",
          duration: 0.55,
          onUpdate: () => {
            if (cvScanBar) cvScanBar.setAttribute("aria-valuenow", String(Math.round(tl.progress() * 100)));
          },
        })
        .call(() => {
          setActiveScanStep(3, 74);
          if (cvStep2Detail) cvStep2Detail.textContent = skillText;
          if (cvStep3Detail) {
            cvStep3Detail.textContent = `Evaluando ${summary.totalJobs} ofertas reales del radar…`;
          }
        })
        .to(cvScanFill, {
          width: "100%",
          duration: 0.5,
          ease: "expo.out",
        })
        .call(() => {
          setActiveScanStep(4, 100);
          if (cvStep3Detail) {
            cvStep3Detail.textContent = `${summary.highMatchCount} de ${summary.totalJobs} ofertas con encaje alto (≥ 70%)`;
          }
          populateDiagnosticCard(profile, summary);

          if (cvResultCard) {
            gsap.fromTo(
              cvResultCard,
              { opacity: 0, y: 14 },
              { opacity: 1, y: 0, duration: 0.42, clearProps: "transform,opacity" }
            );
          }

          const skillItems = cvResultSkills ? Array.from(cvResultSkills.children) : [];
          if (skillItems.length > 0) {
            gsap.fromTo(
              skillItems,
              { opacity: 0, y: 8, scale: 0.96 },
              { opacity: 1, y: 0, scale: 1, duration: 0.28, stagger: 0.035, clearProps: "transform,opacity" }
            );
          }

          const metricBoxes = [cvMetricHigh?.parentElement, cvMetricTop?.parentElement, cvMetricEs?.parentElement].filter(Boolean);
          if (metricBoxes.length > 0) {
            gsap.fromTo(
              metricBoxes,
              { opacity: 0, y: 10 },
              { opacity: 1, y: 0, duration: 0.34, stagger: 0.07, clearProps: "transform,opacity" }
            );
          }

          const counterState = { high: 0, top: 0, es: 0 };
          if (cvMetricHigh) {
            gsap.to(counterState, {
              high: summary.highMatchCount,
              duration: 0.55,
              ease: "power2.out",
              onUpdate: () => {
                cvMetricHigh.textContent = `${Math.round(counterState.high)} de ${summary.totalJobs}`;
              },
            });
          }
          if (cvMetricTop && summary.topMatch) {
            gsap.to(counterState, {
              top: summary.topMatch.score,
              duration: 0.65,
              ease: "power2.out",
              onUpdate: () => {
                cvMetricTop.textContent = `${Math.round(counterState.top)}%`;
              },
            });
          }
          if (cvMetricEs) {
            gsap.to(counterState, {
              es: summary.noHighEnglishHighCount,
              duration: 0.55,
              ease: "power2.out",
              onUpdate: () => {
                cvMetricEs.textContent = String(Math.round(counterState.es));
              },
            });
          }
        });
      return;
    }

    scanTimers.push(
      setTimeout(() => {
        setScanProgress(42, 2);
        if (cvStep1Detail) cvStep1Detail.textContent = `Perfil identificado: ${summary.displayName}`;
        if (cvStep2Detail) cvStep2Detail.textContent = "Buscando coincidencias y tecnologías puente…";
      }, 360)
    );

    scanTimers.push(
      setTimeout(() => {
        setScanProgress(78, 3);
        if (cvStep2Detail) cvStep2Detail.textContent = skillText;
        if (cvStep3Detail) {
          cvStep3Detail.textContent = `Evaluando ${summary.totalJobs} ofertas reales del radar…`;
        }
      }, 840)
    );

    scanTimers.push(setTimeout(finish, 1340));
  }

  function openCvDialog() {
    if (!cvDialog || typeof cvDialog.showModal !== "function") return;
    showCvFormStep();
    clearPendingCvFile();
    hasNewSource = false;
    resetManualTouched();
    if (cvManualDetails) cvManualDetails.open = false;
    cvTextInput.value = "";
    setCvStatus("");

    if (savedUserCv) {
      setManualFieldsFromProfile(savedUserCv);
      if (cvManualSummary) {
        cvManualSummary.textContent = `Editar mi perfil guardado (${savedUserCv.label} · ${savedUserCv.knownSkills.length} tecnologías)`;
      }
      if (btnDialogClearCv) btnDialogClearCv.hidden = false;
      if (btnSaveCv) btnSaveCv.textContent = "Analizar / recalcular →";
    } else {
      cvLabelInput.value = "";
      cvRoleSelect.value = "fullstack";
      cvExpSelect.value = "sin-experiencia";
      cvEnglishSelect.value = "none";
      cvGcCheck.checked = false;
      cvSkillsInput.value = "";
      renderCvSkillsPreview([]);
      if (cvManualSummary) cvManualSummary.textContent = "Ajustar datos manualmente (opcional)";
      if (btnDialogClearCv) btnDialogClearCv.hidden = true;
      if (btnSaveCv) btnSaveCv.textContent = "Analizar mi CV →";
    }

    cvDialog.showModal();
  }

  // Events
  searchInput.addEventListener("input", (e) => {
    state.query = e.target.value;
    render();
  });

  toggleSalaryOnly.addEventListener("change", (e) => {
    state.salaryOnly = e.target.checked;
    render();
  });

  toggleNoEnglish?.addEventListener("change", (e) => {
    state.noHighEnglish = e.target.checked;
    render();
  });

  minSalaryRange.addEventListener("input", (e) => {
    state.minSalary = Number(e.target.value);
    render();
  });

  toggleSavedOnly.addEventListener("change", (e) => {
    state.savedOnly = e.target.checked;
    render();
  });

  form.addEventListener("change", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.name === "modality") {
      state.modality = target.value;
      render();
    } else if (target.name === "role") {
      state.role = target.value;
      render();
    } else if (target.name === "compatibility") {
      state.compatibility = target.value;
      render();
    } else if (target.name === "experience") {
      state.experience = target.value;
      render();
    } else if (target.name === "tracking") {
      state.tracking = target.value;
      render();
    } else if (target.name === "portal") {
      if (target.checked) {
        state.portals.add(target.value);
      } else {
        state.portals.delete(target.value);
      }
      render();
    }
  });

  sortSelect.addEventListener("change", (e) => {
    state.sort = e.target.value;
    render();
  });

  btnMoreFilters.addEventListener("click", () => {
    const expanded = btnMoreFilters.getAttribute("aria-expanded") === "true";
    const next = !expanded;
    btnMoreFilters.setAttribute("aria-expanded", String(next));
    moreFiltersDrawer.hidden = !next;
  });

  btnClearStack.addEventListener("click", () => {
    state.selectedStacks.clear();
    render();
  });

  btnResetAll.addEventListener("click", resetAllFilters);
  btnEmptyReset.addEventListener("click", resetAllFilters);

  btnEmptyIncludeNoSalary.addEventListener("click", () => {
    state.salaryOnly = false;
    state.minSalary = 0;
    toggleSalaryOnly.checked = false;
    minSalaryRange.value = "0";
    render();
  });

  // Delegated tracking status & inline note persistence inside job rows
  jobsList.addEventListener("change", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLSelectElement) || !target.dataset.statusId) return;
    const id = target.dataset.statusId;
    const nextStatus = VALID_STATUSES.has(target.value) ? target.value : "pendiente";
    const prev = getJobTrack(id);

    let nextDate = prev.appliedDate;
    if (nextStatus === "inscrito" || nextStatus === "entrevista") {
      if (!nextDate) nextDate = getLocalTodayIso();
    } else if (nextStatus === "pendiente") {
      nextDate = null;
    }

    const clean = sanitizeTrackEntry(
      {
        status: nextStatus,
        appliedDate: nextDate,
        note: prev.note,
        updatedAt: new Date().toISOString(),
        snapshot: prev.snapshot,
      },
      JOBS_BY_ID.get(id) || null
    );
    if (clean) {
      state.tracker[id] = clean;
    } else {
      delete state.tracker[id];
    }
    persistTracker();
    render();
  });

  jobsList.addEventListener("input", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement) || !target.dataset.noteId) return;
    const id = target.dataset.noteId;
    const prev = getJobTrack(id);
    const clean = sanitizeTrackEntry(
      {
        status: prev.status,
        appliedDate: prev.appliedDate,
        note: target.value,
        updatedAt: new Date().toISOString(),
        snapshot: prev.snapshot,
      },
      JOBS_BY_ID.get(id) || null
    );
    if (clean) {
      state.tracker[id] = clean;
    } else {
      delete state.tracker[id];
    }
    persistTracker();
  });

  archivedTrackerList?.addEventListener("change", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLSelectElement) || !target.dataset.archivedStatusId) return;
    const id = target.dataset.archivedStatusId;
    const prev = getJobTrack(id);
    const nextStatus = VALID_STATUSES.has(target.value) ? target.value : "pendiente";

    let nextDate = prev.appliedDate;
    if (nextStatus === "inscrito" || nextStatus === "entrevista") {
      if (!nextDate) nextDate = getLocalTodayIso();
    } else if (nextStatus === "pendiente") {
      nextDate = null;
    }

    const clean = sanitizeTrackEntry(
      {
        status: nextStatus,
        appliedDate: nextDate,
        note: prev.note,
        updatedAt: new Date().toISOString(),
        snapshot: prev.snapshot,
      },
      JOBS_BY_ID.get(id) || null
    );
    if (clean) {
      state.tracker[id] = clean;
    } else {
      delete state.tracker[id];
    }
    persistTracker();
    render();
  });

  archivedTrackerList?.addEventListener("input", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement) || !target.dataset.archivedNoteId) return;
    const id = target.dataset.archivedNoteId;
    const prev = getJobTrack(id);
    const clean = sanitizeTrackEntry(
      {
        status: prev.status,
        appliedDate: prev.appliedDate,
        note: target.value,
        updatedAt: new Date().toISOString(),
        snapshot: prev.snapshot,
      },
      JOBS_BY_ID.get(id) || null
    );
    if (clean) {
      state.tracker[id] = clean;
    } else {
      delete state.tracker[id];
    }
    persistTracker();
  });

  archivedTrackerList?.addEventListener("click", (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    const removeBtn = target.closest("[data-archived-remove-id]");
    if (!(removeBtn instanceof HTMLButtonElement) || !removeBtn.dataset.archivedRemoveId) return;
    delete state.tracker[removeBtn.dataset.archivedRemoveId];
    persistTracker();
    render();
  });

  function exportTrackerBackup() {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      savedIds: [...state.savedIds],
      tracker: state.tracker,
      userCv: savedUserCv,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `radar-seguimiento-${getLocalTodayIso()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    if (backupFeedback) backupFeedback.textContent = "Respaldo exportado.";
  }

  function initOriginNotice() {
    if (!originNotice || !originNoticeText) return;
    const host = window.location.hostname;
    if (host && host !== "idankest.dev" && host !== "www.idankest.dev") {
      originNoticeText.textContent =
        `Tu seguimiento se guarda en local por dominio (${host}). Usa siempre idankest.dev/empleos para mantener un único historial, o exporta tu respaldo JSON para moverlo.`;
      originNotice.hidden = false;
    }
  }

  btnExportTracker?.addEventListener("click", exportTrackerBackup);
  btnOriginExport?.addEventListener("click", exportTrackerBackup);

  btnImportTracker?.addEventListener("click", () => {
    importTrackerFile?.click();
  });

  importTrackerFile?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Formato inválido");
      }
      const nextTracker = {};
      if (parsed.tracker && typeof parsed.tracker === "object" && !Array.isArray(parsed.tracker)) {
        for (const [id, entry] of Object.entries(parsed.tracker)) {
          const clean = sanitizeTrackEntry(entry, JOBS_BY_ID.get(id) || null);
          if (clean) nextTracker[id] = clean;
        }
      }
      state.tracker = nextTracker;
      persistTracker();

      if (Array.isArray(parsed.savedIds)) {
        state.savedIds = new Set(parsed.savedIds.filter((x) => typeof x === "string"));
        persistSavedIds();
      }
      if (parsed.userCv) {
        const cleanCv = sanitizeUserCv(parsed.userCv);
        if (cleanCv) {
          savedUserCv = cleanCv;
          persistUserCv(cleanCv);
          setActiveProfile(cleanCv);
        }
      }
      render();
      if (backupFeedback) {
        const count = Object.keys(nextTracker).length;
        backupFeedback.textContent = `Importadas ${count} candidaturas.`;
      }
    } catch {
      if (backupFeedback) backupFeedback.textContent = "No se pudo leer el archivo JSON.";
    } finally {
      importTrackerFile.value = "";
    }
  });

  // Delegated clicks inside job rows
  jobsList.addEventListener("click", async (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;

    const copyBtn = target.closest(".btn-copy-pitch");
    if (copyBtn instanceof HTMLButtonElement && copyBtn.dataset.pitchId) {
      e.preventDefault();
      const pitchEl = document.getElementById(`pitch-${copyBtn.dataset.pitchId}`);
      const text = pitchEl?.textContent || "";
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        const orig = copyBtn.textContent;
        copyBtn.textContent = "Copiado";
        setTimeout(() => {
          copyBtn.textContent = orig;
        }, 1600);
      } catch {
        copyBtn.textContent = "Selecciona y copia";
      }
      return;
    }

    const matchBtn = target.closest(".match-trigger");
    if (matchBtn instanceof HTMLButtonElement && matchBtn.dataset.matchId) {
      e.preventDefault();
      const id = matchBtn.dataset.matchId;
      const breakdown = document.getElementById(`breakdown-${id}`);
      const isExpanded = state.expandedIds.has(id);
      const next = !isExpanded;
      if (next) {
        state.expandedIds.add(id);
      } else {
        state.expandedIds.delete(id);
      }
      matchBtn.setAttribute("aria-expanded", String(next));
      if (breakdown) breakdown.hidden = !next;
      return;
    }

    const stackBtn = target.closest(".row-stack-btn");
    if (stackBtn instanceof HTMLButtonElement && stackBtn.dataset.stack) {
      e.preventDefault();
      toggleStack(stackBtn.dataset.stack);
      return;
    }

    const saveBtn = target.closest(".btn-bookmark");
    if (saveBtn instanceof HTMLButtonElement && saveBtn.dataset.saveId) {
      e.preventDefault();
      const id = saveBtn.dataset.saveId;
      if (state.savedIds.has(id)) {
        state.savedIds.delete(id);
      } else {
        state.savedIds.add(id);
      }
      persistSavedIds();
      render();
    }
  });

  // CV Analyzer Modal wiring
  btnOpenCvModal?.addEventListener("click", openCvDialog);

  btnUseDemoCv?.addEventListener("click", () => {
    setActiveProfile(buildDemoProfile());
    render();
  });

  btnClearCv?.addEventListener("click", () => {
    savedUserCv = null;
    persistUserCv(null);
    setActiveProfile(buildDemoProfile());
    render();
  });

  if (cvDialog) {
    btnCloseCvModal?.addEventListener("click", () => {
      clearScanTimers();
      cvDialog.close();
    });
    btnCloseCvModalResult?.addEventListener("click", () => {
      clearScanTimers();
      cvDialog.close();
    });
    cvDialog.addEventListener("click", (e) => {
      if (e.target === cvDialog) {
        clearScanTimers();
        cvDialog.close();
      }
    });
    cvDialog.addEventListener("close", clearScanTimers);
  }

  cvPdfInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (file) handleCvFile(file);
    cvPdfInput.value = "";
  });

  if (cvDropzone) {
    cvDropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      cvDropzone.classList.add("is-dragover");
    });
    cvDropzone.addEventListener("dragleave", () => {
      cvDropzone.classList.remove("is-dragover");
    });
    cvDropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      cvDropzone.classList.remove("is-dragover");
      const file = e.dataTransfer?.files?.[0];
      if (file) handleCvFile(file);
    });
  }

  btnRemoveCvFile?.addEventListener("click", () => {
    clearPendingCvFile();
    hasNewSource = Boolean(cvTextInput.value.trim());
    setCvStatus("");
  });

  cvTextInput?.addEventListener("input", () => {
    hasNewSource = Boolean(pendingCvFile) || Boolean(cvTextInput.value.trim());
    if (btnSaveCv) btnSaveCv.textContent = "Analizar mi CV →";
  });

  cvLabelInput?.addEventListener("input", () => {
    manualTouched.label = true;
  });
  cvRoleSelect?.addEventListener("change", () => {
    manualTouched.role = true;
  });
  cvExpSelect?.addEventListener("change", () => {
    manualTouched.exp = true;
  });
  cvEnglishSelect?.addEventListener("change", () => {
    manualTouched.english = true;
  });
  cvGcCheck?.addEventListener("change", () => {
    manualTouched.gc = true;
  });

  cvSkillsInput?.addEventListener("input", () => {
    manualTouched.skills = true;
    if (!CVEngine) return;
    renderCvSkillsPreview(CVEngine.parseSkillsFromString(cvSkillsInput.value));
  });

  btnDialogLoadDemo?.addEventListener("click", () => {
    const demo = buildDemoProfile();
    clearPendingCvFile();
    hasNewSource = false;
    resetManualTouched();
    setManualFieldsFromProfile(demo);
    cvLabelInput.value = demo.label;
    setActiveProfile(demo);
    state.sort = "match";
    sortSelect.value = "match";
    render();
    startCvDiagnosticSequence(demo);
  });

  btnDialogClearCv?.addEventListener("click", () => {
    savedUserCv = null;
    persistUserCv(null);
    setActiveProfile(buildDemoProfile());
    render();
    cvDialog?.close();
  });

  cvForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!CVEngine) return;
    const sourceText = pendingCvFile?.text || cvTextInput.value.trim();
    const pastedSkills = CVEngine.parseSkillsFromString(cvSkillsInput.value);
    let nextProfileData;

    if (hasNewSource && sourceText) {
      const parsed = CVEngine.parseCvText(
        sourceText,
        pendingCvFile ? { fileName: pendingCvFile.fileName } : {}
      );
      nextProfileData = {
        label:
          (manualTouched.label && cvLabelInput.value.trim()) ||
          parsed.label ||
          "Mi CV",
        roleFocus: manualTouched.role ? cvRoleSelect.value : parsed.roleFocus,
        experienceBucket: manualTouched.exp ? cvExpSelect.value : parsed.experienceBucket,
        englishLevel: manualTouched.english ? cvEnglishSelect.value : parsed.englishLevel,
        inGranCanaria: manualTouched.gc ? cvGcCheck.checked : parsed.inGranCanaria,
        knownSkills:
          manualTouched.skills && pastedSkills.length > 0
            ? pastedSkills
            : parsed.knownSkills,
        rawText: sourceText,
      };
      setManualFieldsFromProfile({ ...nextProfileData, isDemo: false });
    } else {
      if (pastedSkills.length === 0 && !sourceText) {
        setCvStatus("Sube tu CV en PDF, pega el texto o añade tus tecnologías en ajuste manual.", true);
        return;
      }
      nextProfileData = {
        label: cvLabelInput.value.trim() || savedUserCv?.label || "Mi CV",
        roleFocus: cvRoleSelect.value,
        experienceBucket: cvExpSelect.value,
        englishLevel: cvEnglishSelect.value,
        inGranCanaria: cvGcCheck.checked,
        knownSkills: pastedSkills,
        rawText: sourceText || savedUserCv?.rawText || "",
      };
    }

    const cleanProfile = sanitizeUserCv(nextProfileData);
    savedUserCv = cleanProfile;
    persistUserCv(cleanProfile);
    setActiveProfile(cleanProfile);
    state.sort = "match";
    sortSelect.value = "match";
    render();
    hasNewSource = false;
    clearPendingCvFile();
    resetManualTouched();
    if (cvManualSummary) {
      cvManualSummary.textContent = `Editar mi perfil guardado (${cleanProfile.label} · ${cleanProfile.knownSkills.length} tecnologías)`;
    }
    if (btnDialogClearCv) btnDialogClearCv.hidden = false;
    startCvDiagnosticSequence(cleanProfile);
  });

  btnCvBackEdit?.addEventListener("click", () => {
    showCvFormStep();
    if (cvManualDetails) cvManualDetails.open = true;
    hasNewSource = false;
    resetManualTouched();
    if (btnSaveCv) btnSaveCv.textContent = "Recalcular compatibilidad →";
  });

  btnCvApplyClose?.addEventListener("click", () => {
    clearScanTimers();
    cvDialog?.close();
    render();
    document.getElementById("ofertas")?.scrollIntoView({ behavior: "smooth", block: "start" });

    if (window.gsap && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const bannerEl = document.getElementById("cv-banner");
      if (bannerEl) {
        window.gsap.fromTo(
          bannerEl,
          { opacity: 0.65, y: 10 },
          { opacity: 1, y: 0, duration: 0.45, ease: "power3.out", clearProps: "transform,opacity" }
        );
      }
      const rows = Array.from(document.querySelectorAll(".job-row")).slice(0, 10);
      if (rows.length > 0) {
        window.gsap.fromTo(
          rows,
          { opacity: 0, y: 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.4,
            stagger: 0.045,
            ease: "power3.out",
            clearProps: "transform,opacity",
          }
        );
      }
    }
  });

  // Profile / Rubric modal wiring
  if (btnOpenProfile && profileDialog && typeof profileDialog.showModal === "function") {
    btnOpenProfile.addEventListener("click", () => profileDialog.showModal());
    btnCloseProfile?.addEventListener("click", () => profileDialog.close());
    profileDialog.addEventListener("click", (e) => {
      if (e.target === profileDialog) profileDialog.close();
    });
  }

  // "/" keyboard shortcut to focus search
  document.addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (profileDialog?.open || cvDialog?.open) return;
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT" || active.isContentEditable)
    ) {
      return;
    }
    e.preventDefault();
    searchInput.focus();
  });

  function toggleStack(tech) {
    if (state.selectedStacks.has(tech)) {
      state.selectedStacks.delete(tech);
    } else {
      state.selectedStacks.add(tech);
    }
    render();
  }

  stackChipsContainer.addEventListener("click", (e) => {
    const btn = e.target.closest(".stack-chip[data-stack]");
    if (!btn) return;
    toggleStack(btn.dataset.stack);
  });

  function renderPortalCheckboxes() {
    if (!portalChecksContainer) return;
    portalChecksContainer.innerHTML = ALL_PORTALS.map(
      (portal) => `
        <label class="check-item">
          <input type="checkbox" name="portal" value="${escapeHtml(portal)}" checked>
          <span>${escapeHtml(portal)}</span>
        </label>
      `
    ).join("");
  }

  renderPortalCheckboxes();
  setupSwitchFallbacks();
  initOriginNotice();
  setActiveProfile(activeProfile);
  render();
})();
