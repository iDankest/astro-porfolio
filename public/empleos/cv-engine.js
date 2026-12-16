(() => {
  "use strict";

  const SKILL_DICTIONARY = [
    "React",
    "Next.js",
    "Vue",
    "Nuxt",
    "Angular",
    "Svelte",
    "Astro",
    "TypeScript",
    "JavaScript",
    "HTML",
    "CSS",
    "Tailwind CSS",
    "Sass",
    "Node.js",
    "Express",
    "NestJS",
    "GraphQL",
    "Python",
    "FastAPI",
    "Django",
    "PHP",
    "Symfony",
    "Laravel",
    "Drupal",
    "Java",
    "Spring Boot",
    "C#",
    ".NET",
    "Go",
    "Rust",
    "C++",
    "C",
    "Swift",
    "Kotlin",
    "Elixir",
    "Phoenix",
    "PostgreSQL",
    "MySQL",
    "MongoDB",
    "SQL",
    "Docker",
    "Git",
    "AWS",
    "Azure",
    "GCP",
    "Cloud",
    "IA",
    "API REST",
    "MVC",
    "Jest",
    "Playwright",
    "WordPress",
    "Figma",
    "Web",
    "Linux",
    "COBOL",
    "DB2",
    "CICS",
    "JCL",
    "SAP ABAP",
    "PySpark",
    "SAS",
    "R",
    "Murex",
    "Adobe Campaign",
    "JIRA",
    "CELLS",
    "APX/ASO",
    "Reporting",
    "ADA",
  ];

  // Canonical skill alias patterns (lowercase regex strings or literal checks)
  const SKILL_PATTERNS = [
    ["React", /\breact(?:\.?js)?\b/i],
    ["Next.js", /\bnext(?:\.?js)?\b/i],
    ["Vue", /\bvue(?:\.?js|js|\s*3|\s*2)?\b/i],
    ["Nuxt", /\bnuxt(?:\.?js)?\b/i],
    ["Angular", /\bangular(?:\s*v?\d+)?\b/i],
    ["Svelte", /\bsvelte(?:kit)?\b/i],
    ["Astro", /\bastro\b/i],
    ["TypeScript", /\btypescript\b/i],
    ["JavaScript", /\b(?:javascript|ecmascript|es6)\b/i],
    ["HTML", /\bhtml5?\b/i],
    ["CSS", /\bcss3?\b/i],
    ["Tailwind CSS", /\btailwind(?:\s*css)?\b/i],
    ["Sass", /\bsass|scss\b/i],
    ["Node.js", /\bnode(?:\.?js)?\b/i],
    ["Express", /\bexpress(?:\.?js)?\b/i],
    ["NestJS", /\bnest(?:\.?js|js)\b/i],
    ["GraphQL", /\bgraphql\b/i],
    ["Python", /\bpython\b/i],
    ["FastAPI", /\bfastapi\b/i],
    ["Django", /\bdjango\b/i],
    ["PHP", /\bphp\d?\b/i],
    ["Symfony", /\bsymfony\b/i],
    ["Laravel", /\blaravel\b/i],
    ["Drupal", /\bdrupal\b/i],
    ["Java", /\bjava\b/i],
    ["Spring Boot", /\bspring(?:\s*boot)?\b/i],
    ["C#", /\bc#|c-sharp|csharp\b/i],
    [".NET", /\.net|dotnet\b/i],
    ["Go", /\bgolang\b/i],
    ["Rust", /\brust\b/i],
    ["C++", /\bc\+\+\b/i],
    ["Swift", /\bswift\b/i],
    ["Kotlin", /\bkotlin\b/i],
    ["Elixir", /\belixir\b/i],
    ["Phoenix", /\bphoenix\b/i],
    ["PostgreSQL", /\bpostgre(?:sql|s)?\b/i],
    ["MySQL", /\bmysql\b/i],
    ["MongoDB", /\bmongo(?:db)?\b/i],
    ["SQL", /\bsql\b/i],
    ["Docker", /\bdocker\b/i],
    ["Git", /\bgit|github|gitlab\b/i],
    ["AWS", /\baws|amazon web services\b/i],
    ["Azure", /\bazure\b/i],
    ["GCP", /\bgcp|google cloud\b/i],
    ["Cloud", /\bcloud\b/i],
    ["IA", /\b(?:inteligencia artificial|generative ai|llm|rag|openai|langchain|machine learning|\bia\b)\b/i],
    ["API REST", /\b(?:api\s*rest|restful|rest\s*api|apis)\b/i],
    ["MVC", /\bmvc\b/i],
    ["Jest", /\bjest|vitest\b/i],
    ["Playwright", /\bplaywright|cypress\b/i],
    ["WordPress", /\bwordpress\b/i],
    ["Figma", /\bfigma\b/i],
    ["Web", /\b(?:desarrollo web|daw|aplicaciones web|frontend|front-end|full-?stack)\b/i],
    ["Linux", /\blinux|bash\b/i],
    ["COBOL", /\bcobol\b/i],
    ["PySpark", /\bpyspark|spark\b/i],
    ["JIRA", /\bjira\b/i],
  ];

  // Adjacent skill bridges so a junior doesn't get zeroed out on related stacks
  const SKILL_BRIDGES = {
    Drupal: ["PHP", "Symfony", "WordPress"],
    Angular: ["TypeScript", "React", "Vue"],
    React: ["Next.js", "Vue", "TypeScript", "JavaScript"],
    "Next.js": ["React", "TypeScript", "Vue", "Nuxt"],
    Vue: ["Nuxt", "React", "TypeScript", "JavaScript"],
    Nuxt: ["Vue", "Next.js", "JavaScript"],
    "Spring Boot": ["Java"],
    FastAPI: ["Python"],
    Django: ["Python"],
    Phoenix: ["Elixir"],
    Elixir: ["JavaScript", "Python", "PHP"],
    Symfony: ["PHP", "Laravel"],
    Laravel: ["PHP", "Symfony"],
    PostgreSQL: ["SQL", "MySQL"],
    MySQL: ["SQL", "PostgreSQL"],
    "API REST": ["Node.js", "Express", "FastAPI", "Symfony", "Next.js", "JavaScript"],
    Web: ["HTML", "CSS", "JavaScript", "React", "Vue"],
    Tailwind: ["CSS"],
    "Tailwind CSS": ["CSS"],
    Docker: ["Linux", "Git"],
    "Adobe Campaign": ["JavaScript", "HTML", "SQL"],
    "SAP ABAP": ["SQL", "Java"],
    PySpark: ["Python", "SQL"],
  };

  const KNOWN_SKILL_LOOKUP = new Map(SKILL_DICTIONARY.map((s) => [s.toLowerCase(), s]));

  function normalizeSkillsList(skills) {
    const out = [];
    const seen = new Set();
    for (const raw of skills || []) {
      const trimmed = String(raw || "").trim();
      if (!trimmed) continue;
      const lower = trimmed.toLowerCase();
      let canonical = KNOWN_SKILL_LOOKUP.get(lower);
      if (!canonical) {
        if (lower === "js" || lower === "ecmascript") canonical = "JavaScript";
        else if (lower === "ts") canonical = "TypeScript";
        else if (lower === "tailwind") canonical = "Tailwind CSS";
        else if (lower === "postgres") canonical = "PostgreSQL";
        else if (lower === "node" || lower === "nodejs") canonical = "Node.js";
        else if (lower === "next" || lower === "nextjs") canonical = "Next.js";
        else if (lower === "vuejs" || lower === "vue.js") canonical = "Vue";
        else if (lower === "nuxtjs" || lower === "nuxt.js") canonical = "Nuxt";
        else if (lower === "rest" || lower === "restful" || lower === "apis") canonical = "API REST";
        else canonical = trimmed;
      }
      const key = canonical.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        out.push(canonical);
      }
    }
    return out;
  }

  function parseSkillsFromString(csv) {
    return normalizeSkillsList(String(csv || "").split(/[,;\n|]+/));
  }

  function extractRoleFocus(textLower, skillsLower) {
    const feHits = ["react", "next.js", "vue", "nuxt", "angular", "tailwind css", "html", "css", "figma", "astro"].filter((s) =>
      skillsLower.has(s)
    ).length;
    const beHits = ["node.js", "python", "php", "symfony", "java", "spring boot", "fastapi", "c#", ".net", "go", "sql", "postgresql"].filter((s) =>
      skillsLower.has(s)
    ).length;
    const dataHits = ["pyspark", "sas", "r"].filter((s) => skillsLower.has(s)).length +
      (/\b(data analyst|data science|data engineer|big data|power bi)\b/.test(textLower) ? 2 : 0);

    if (/\b(full[-\s]?stack)\b/.test(textLower) || (feHits >= 2 && beHits >= 2)) return "fullstack";
    if (dataHits >= 2 && feHits === 0) return "data";
    if (feHits >= beHits && feHits > 0) return "frontend";
    if (beHits > feHits) return "backend";
    return "fullstack";
  }

  function inferExperienceBucket(textLower) {
    const yearMatches = [...textLower.matchAll(/(\d+)\s*(?:\+|[-a]\s*\d+)?\s*(?:años|año|years|year)\b/g)];
    let maxYears = 0;
    for (const m of yearMatches) {
      const val = Number(m[1]);
      if (val > 0 && val <= 15 && val > maxYears) maxYears = val;
    }
    if (maxYears >= 2) return "2-mas";
    if (maxYears === 1 || /\b(?:1\s*año|12\s*meses|junior developer|trainee)\b/.test(textLower)) {
      if (/\b(?:6|7|8|9|10|11)\s*meses\b/.test(textLower)) return "sin-experiencia";
      return "1-ano";
    }
    return "sin-experiencia";
  }

  function inferEnglishLevel(textLower) {
    if (/\b(?:ingl[eé]s\s*(?:c1|c2|b2|alto|fluido|nativo|biling[uü]e)|english\s*(?:c1|c2|b2|fluent|native|advanced))\b/.test(textLower)) {
      return "high";
    }
    if (/\b(?:ingl[eé]s\s*(?:b1|medio|t[eé]cnico|intermedio)|english\s*(?:b1|intermediate|technical))\b/.test(textLower)) {
      return "b1";
    }
    return "none";
  }

  function inferDisplayLabel(text, meta) {
    const raw = String(text || "");
    const skipHeadings = /^(?:curr[ií]culum(?:\s+vitae)?|cv|resume|resumen|perfil(?:\s+profesional)?|contacto|sobre\s+m[ií]|about\s+me|experiencia(?:\s+laboral)?|educaci[oó]n|formaci[oó]n|habilidades|tecnolog[ií]as|skills|idiomas|proyectos|disponible(?:\s+para)?)$/i;

    const head = raw.slice(0, 800);
    const nameRoleMatch = head.match(
      /([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,2})\s+(?:Front[- ]?End|Back[- ]?End|Full[- ]?Stack|Desarrollador(?:a)?|Developer|Software|Web\s+Dev|Ingenier[oa]|Engineer|Programador(?:a)?)\b/u
    );
    if (nameRoleMatch && !skipHeadings.test(nameRoleMatch[1].trim())) {
      return nameRoleMatch[1].trim().slice(0, 44);
    }

    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(
        (l) =>
          l.length >= 3 &&
          l.length <= 44 &&
          !skipHeadings.test(l) &&
          !/^(?:[A-ZÁÉÍÓÚÑ]\s+){4,}/.test(l) &&
          !/@|http|tel:|www\.|\d{4,}/.test(l)
      );
    if (lines[0]) return lines[0];

    if (meta && meta.fileName) {
      return meta.fileName
        .replace(/\.(pdf|txt|md)$/i, "")
        .replace(/\b(?:cv|curriculum|vitae|resume)\b/gi, "")
        .replace(/[_-]+/g, " ")
        .trim()
        .slice(0, 42) || "Tu perfil";
    }
    return "Tu perfil";
  }

  function parseCvText(text, meta = {}) {
    const raw = String(text || "");
    const lower = raw.toLowerCase();
    const detected = [];

    for (const [skill, pattern] of SKILL_PATTERNS) {
      if (pattern.test(raw)) detected.push(skill);
    }
    // Strip spaced-out uppercase PDF banners (e.g. "S T A C K") and check explicit standalone C
    const cleanedForC = raw.replace(/\b(?:[A-ZÁÉÍÓÚÑ]\s+){3,}[A-ZÁÉÍÓÚÑ]\b/g, " ");
    if (
      /(?:^|[,;/|(]\s*|\blenguaje\s+|\blanguage\s+)C(?=$|[\s,;/)])/u.test(cleanedForC) &&
      !/\b(?:c\+\+|c#)\b/i.test(raw)
    ) {
      detected.push("C");
    }

    const skills = normalizeSkillsList(detected);
    const skillsLower = new Set(skills.map((s) => s.toLowerCase()));

    return {
      isDemo: false,
      label: inferDisplayLabel(raw, meta),
      knownSkills: skills,
      roleFocus: extractRoleFocus(lower, skillsLower),
      experienceBucket: inferExperienceBucket(lower),
      englishLevel: inferEnglishLevel(lower),
      inGranCanaria: /\b(?:gran canaria|las palmas|canarias|maspalomas|telde|vecindario)\b/.test(lower),
      rawText: raw.slice(0, 12000),
    };
  }

  async function extractTextFromPdf(file) {
    if (!file) throw new Error("No se seleccionó ningún archivo.");
    let pdfjsLib;
    try {
      pdfjsLib = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs");
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
    } catch {
      throw new Error("No se pudo cargar el lector PDF del navegador. Pega el texto de tu CV abajo.");
    }

    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: buffer });
    const pdf = await loadingTask.promise;
    const maxPages = Math.min(pdf.numPages, 10);
    const chunks = [];

    for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const pageText = content.items.map((item) => item.str || "").join(" ");
      if (pageText.trim()) chunks.push(pageText);
    }

    const combined = chunks.join("\n").replace(/[ \t]+/g, " ").trim();
    if (combined.length < 30) {
      throw new Error("El PDF parece escaneado (sin texto seleccionable). Pega el texto de tu CV manualmente.");
    }
    return combined;
  }

  function buildApplicationGuide(job, profile, matched, bridges, missing) {
    const tips = [];
    const roleHint =
      profile.roleFocus === "frontend" || profile.roleFocus === "fullstack"
        ? "desarrollo web Frontend / Full-Stack"
        : profile.roleFocus === "data"
        ? "análisis y pipelines de datos"
        : "desarrollo Backend";

    if (matched.length > 0) {
      tips.push(`Abre tu candidatura destacando proyectos reales con ${matched.slice(0, 3).join(", ")}.`);
    } else if (bridges.length > 0) {
      tips.push(
        `No ocultes que vienes de otro stack: conecta ${bridges[0].via.join("/")} con ${bridges[0].target} mostrando capacidad de adaptación.`
      );
    } else {
      tips.push(`Enfoca tu mensaje en fundamentos de ${roleHint}, Git y resolución rápida de incidencias.`);
    }

    if (job.englishRequirement === "high") {
      if (profile.englishLevel === "high") {
        tips.push("Pide inglés alto: adjunta o menciona experiencia comunicándote en inglés y CV en inglés si lo tienes.");
      } else {
        tips.push("Exige inglés alto/C1 para reuniones: sé honesto con tu nivel y prioriza postulaciones donde el idioma no te frene.");
      }
    } else if (job.englishRequirement === "b1") {
      tips.push("Indica inglés técnico B1/lectura de documentación; priorizan tu base técnica.");
    } else {
      tips.push("No exige inglés avanzado en la oferta: buen entorno para competir 100 % en español.");
    }

    if (job.experienceBucket === "carta-reyes") {
      tips.push("Pide 2–3 años («Carta a los Reyes»): si cubres el stack principal, aplica igualmente defendiendo proyectos reales en producción.");
    } else if (job.hasSalary && job.salaryMin) {
      tips.push(`Si preguntan expectativa salarial, muévete cerca del tramo inicial publicado (${job.salaryText}).`);
    } else if (missing.length > 0 && missing.length <= 2) {
      tips.push(`Antes de la entrevista técnica, repasa conceptos clave de ${missing.join(" y ")}.`);
    } else if (job.modality === "presencial") {
      tips.push("Puesto presencial en Gran Canaria: menciona tu disponibilidad inmediata en la isla.");
    }

    let skillClause = "";
    if (matched.length >= 2) {
      skillClause = `experiencia práctica con ${matched.slice(0, 3).join(", ")}`;
    } else if (matched.length === 1) {
      skillClause = `base práctica en ${matched[0]}`;
    } else if (bridges.length > 0) {
      skillClause = `base en ${bridges[0].via.slice(0, 2).join(" y ")}, directamente transferible a ${bridges[0].target}`;
    } else {
      skillClause = `base sólida en ${roleHint}`;
    }

    const modalityClause =
      job.modality === "presencial"
        ? "con disponibilidad presencial en Gran Canaria"
        : "para trabajar en remoto desde España";

    const pitch = `Hola equipo de ${job.company}, me presento a la vacante de ${job.title}. Aporto ${skillClause} y proyectos reales en producción, ${modalityClause}. Me interesa aportar desde el primer día con código limpio, Git y aprendizaje rápido junto al equipo.`;

    return { tips: tips.slice(0, 3), pitch };
  }

  function evaluateJob(job, profile) {
    const activeSkills = normalizeSkillsList(profile?.knownSkills || []);
    const activeLower = new Set(activeSkills.map((s) => s.toLowerCase()));
    const jobStack = Array.isArray(job.stack) ? job.stack : [];

    const matched = [];
    const bridges = [];
    const missing = [];

    for (const tech of jobStack) {
      const lowerTech = tech.toLowerCase();
      if (activeLower.has(lowerTech)) {
        matched.push(tech);
      } else {
        const candidates = SKILL_BRIDGES[tech] || [];
        const via = candidates.filter((c) => activeLower.has(c.toLowerCase()));
        if (via.length > 0) {
          bridges.push({ target: tech, via });
        } else {
          missing.push(tech);
        }
      }
    }

    const guide = buildApplicationGuide(job, profile || {}, matched, bridges, missing);

    if (profile && profile.isDemo) {
      const score = job.matchScore ?? 0;
      return {
        score,
        tier: job.matchTier || (score >= 70 ? "alta" : score >= 50 ? "media" : "baja"),
        strengths: job.matchStrengths || [],
        gaps: job.matchGaps || [],
        guide,
      };
    }

    // Dynamic visitor CV scoring (0–100 rubric: 45 stack + 20 role + 20 exp + 15 modality/lang)
    const stackTotal = Math.max(jobStack.length, 1);
    const stackRatio = Math.min(1, (matched.length + bridges.length * 0.45) / stackTotal);
    const stackPts = stackRatio * 45;

    let rolePts = 10;
    const focus = profile?.roleFocus || "fullstack";
    if (focus === "fullstack") {
      rolePts = job.roleCategory === "fullstack" ? 20 : job.isFrontendRelated ? 16 : 11;
    } else if (focus === "frontend") {
      rolePts = job.isFrontendRelated ? 20 : job.roleCategory === "backend" ? 8 : 5;
    } else if (focus === "backend") {
      rolePts = job.roleCategory === "backend" ? 20 : job.roleCategory === "fullstack" ? 16 : 11;
    } else {
      rolePts = job.roleCategory === "data" ? 20 : job.roleCategory === "backend" ? 13 : 7;
    }

    let expPts = 16;
    const userExp = profile?.experienceBucket || "sin-experiencia";
    if (job.experienceBucket === "carta-reyes") {
      expPts = userExp === "2-mas" ? 19 : userExp === "1-ano" ? 14 : 10;
    } else if (userExp === "2-mas") {
      expPts = 20;
    } else if (userExp === "1-ano") {
      expPts = job.experienceBucket === "sin-experiencia" ? 20 : 18;
    } else {
      expPts = job.experienceBucket === "sin-experiencia" ? 20 : 13;
    }

    let modLangPts = 13;
    if (job.modality === "presencial") {
      modLangPts = profile?.inGranCanaria ? 15 : 4;
    } else {
      modLangPts = 14;
    }
    if (job.englishRequirement === "high" && profile?.englishLevel !== "high") {
      modLangPts = Math.max(0, modLangPts - 11);
    } else if (job.englishRequirement === "b1" && profile?.englishLevel === "none") {
      modLangPts = Math.max(2, modLangPts - 4);
    }

    const score = Math.max(15, Math.min(96, Math.round(stackPts + rolePts + expPts + modLangPts)));
    const tier = score >= 70 ? "alta" : score >= 50 ? "media" : "baja";

    const strengths = [];
    if (matched.length > 0) {
      strengths.push(`Coincidencia directa en ${matched.join(", ")} (${matched.length}/${stackTotal} del stack)`);
    }
    if (bridges.length > 0) {
      const br = bridges[0];
      strengths.push(`Base transferible: tu perfil en ${br.via.join("/")} facilita adoptar ${br.target}`);
    }
    if (job.modality === "remoto") {
      strengths.push(job.englishRequirement === "none" ? "100 % remoto en España sin exigir inglés" : "Modalidad remota en España");
    } else if (profile?.inGranCanaria) {
      strengths.push("Puesto presencial en Gran Canaria alineado con tu ubicación");
    }
    if (strengths.length === 0) {
      strengths.push("Puesto accesible para perfil junior con aprendizaje en equipo");
    }

    const gaps = [];
    if (missing.length > 0) {
      gaps.push(`Faltan en tu CV: ${missing.join(", ")}`);
    }
    if (job.englishRequirement === "high" && profile?.englishLevel !== "high") {
      gaps.push("Exige nivel alto de inglés (B2/C1) no detectado en tu CV");
    }
    if (job.modality === "presencial" && !profile?.inGranCanaria) {
      gaps.push("Requiere trabajo presencial en Gran Canaria");
    }
    if (!job.hasSalary) {
      gaps.push("No publica banda salarial");
    }
    if (gaps.length === 0) {
      gaps.push("Encaje sólido; personaliza el borrador mencionando tus proyectos clave");
    }

    return { score, tier, strengths, gaps, guide };
  }

  const UNLOCK_EXCLUDE = new Set([
    "COBOL",
    "DB2",
    "CICS",
    "JCL",
    "Murex",
    "SAP ABAP",
    "ADA",
    "CELLS",
    "APX/ASO",
    "Adobe Campaign",
    "Reporting",
  ]);

  function buildProfileSummary(jobs, profile) {
    const list = Array.isArray(jobs) ? jobs : [];
    const activeSkills = normalizeSkillsList(profile?.knownSkills || []);
    const activeLower = new Set(activeSkills.map((s) => s.toLowerCase()));

    let highMatchCount = 0;
    let noHighEnglishHighCount = 0;
    let topMatch = null;
    const missingDemand = new Map();

    for (const job of list) {
      const ev = evaluateJob(job, profile);
      if (ev.score >= 70) {
        highMatchCount += 1;
        if (job.englishRequirement !== "high") noHighEnglishHighCount += 1;
      }
      if (!topMatch || ev.score > topMatch.score) {
        topMatch = {
          id: job.id,
          title: job.title,
          company: job.company,
          score: ev.score,
          portal: job.portal,
        };
      }
      for (const tech of job.stack || []) {
        if (UNLOCK_EXCLUDE.has(tech) || activeLower.has(tech.toLowerCase())) continue;
        missingDemand.set(tech, (missingDemand.get(tech) || 0) + 1);
      }
    }

    const unlockSkills = [...missingDemand.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
      .slice(0, 3)
      .map(([skill, count]) => ({ skill, count }));

    return {
      displayName: profile?.label || "tu perfil",
      totalJobs: list.length,
      highMatchCount,
      noHighEnglishHighCount,
      topMatch,
      topSkills: activeSkills.slice(0, 6),
      unlockSkills,
    };
  }

  window.CVEngine = {
    SKILL_DICTIONARY,
    normalizeSkillsList,
    parseSkillsFromString,
    parseCvText,
    extractTextFromPdf,
    evaluateJob,
    buildProfileSummary,
  };
})();
