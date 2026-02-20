(() => {
  const SESSION_KEY = "lobsterforge_openrouter_key";
  const SKILL_NAME_PATTERN = /^[a-z]+(?:-[a-z0-9]+)*$/;

  const AI_SYSTEM_PROMPT = `You are an expert OpenClaw skill author. Based on the provided skill metadata and description, generate a complete, production-ready SKILL.md file following the AgentSkills format.

The SKILL.md must include:
- YAML frontmatter with: name, description, metadata (single-line JSON with openclaw requires, primaryEnv, emoji, homepage as applicable)
- Clear markdown instructions for the agent explaining the skill's purpose, available tools, parameters, usage examples, and edge cases
- Follow OpenClaw best practices: minimal permissions, graceful error handling, clear documentation

Output ONLY the raw SKILL.md content, no explanation.`;

  const apiKeyInput = document.getElementById("apiKeyInput");
  const modelSelect = document.getElementById("modelSelect");
  const loadModelsBtn = document.getElementById("loadModelsBtn");
  const modelCatalogStatus = document.getElementById("modelCatalogStatus");
  const saveApiBtn = document.getElementById("saveApiBtn");
  const clearApiBtn = document.getElementById("clearApiBtn");
  const apiStatus = document.getElementById("apiStatus");

  const MODELS_URL = "https://openrouter.ai/api/v1/models";

  const skillForm = document.getElementById("skillForm");
  const skillNameInput = document.getElementById("skillName");
  const skillNameError = document.getElementById("skillNameError");

  const addToolBtn = document.getElementById("addToolBtn");
  const toolsContainer = document.getElementById("toolsContainer");

  const generationStatus = document.getElementById("generationStatus");
  const generateSkillBtn = document.getElementById("generateSkillBtn");
  const generateManifestBtn = document.getElementById("generateManifestBtn");
  const generateIndexBtn = document.getElementById("generateIndexBtn");

  const outputRefs = {
    skill: document.getElementById("skillOutput"),
    manifest: document.getElementById("manifestOutput"),
    index: document.getElementById("indexOutput"),
    readme: document.getElementById("readmeOutput")
  };

  const previewRefs = {
    skill: document.getElementById("skillPreview"),
    manifest: document.getElementById("manifestPreview"),
    index: document.getElementById("indexPreview"),
    readme: document.getElementById("readmePreview")
  };

  const copySkillBtn = document.getElementById("copySkillBtn");
  const downloadSkillBtn = document.getElementById("downloadSkillBtn");
  const downloadZipBtn = document.getElementById("downloadZipBtn");
  const copyChatInstallBtn = document.getElementById("copyChatInstallBtn");
  const copyTerminalInstallBtn = document.getElementById("copyTerminalInstallBtn");

  const installRefs = {
    chatPrompt: document.getElementById("chatInstallPrompt"),
    terminalCmd: document.getElementById("terminalInstallCmd"),
    terminalZipCmd: document.getElementById("terminalZipInstallCmd")
  };

  const uiLockOverlay = document.getElementById("uiLockOverlay");
  const uiLockMessage = document.getElementById("uiLockMessage");
  const overlayProgressFill = document.getElementById("overlayProgressFill");
  const overlayProgressText = document.getElementById("overlayProgressText");
  const mainContainer = document.querySelector("main");
  const siteFooter = document.querySelector(".site-footer");

  const tagState = {
    requiredBinaries: [],
    requiredEnvVars: [],
    requiredConfigPaths: [],
    permissions: []
  };

  let apiKey = "";
  let toolCounter = 0;
  let generationProgress = 0;
  let generationProgressTimer = null;

  init();

  function init() {
    hydrateApiKey();
    loadModelCatalog(false);
    initTagInputs();
    initToolBuilder();
    initOutputPreviewSync();
    initInstallGuide();
    wireEvents();
    updatePreview("skill");
    updatePreview("manifest");
    updatePreview("index");
    updatePreview("readme");
  }

  function wireEvents() {
    apiKeyInput.addEventListener("input", () => {
      const typedKey = apiKeyInput.value.trim();
      setConnectionState(Boolean(typedKey || apiKey));
    });

    saveApiBtn.addEventListener("click", () => {
      apiKey = apiKeyInput.value.trim();
      if (apiKey) {
        sessionStorage.setItem(SESSION_KEY, apiKey);
      } else {
        sessionStorage.removeItem(SESSION_KEY);
      }
      setConnectionState(Boolean(apiKey));
      setStatus(apiKey ? "API key loaded for this session." : "API key cleared.");
    });

    clearApiBtn.addEventListener("click", () => {
      apiKey = "";
      apiKeyInput.value = "";
      sessionStorage.removeItem(SESSION_KEY);
      setConnectionState(false);
      setStatus("API key removed from this session.");
    });

    loadModelsBtn.addEventListener("click", () => {
      loadModelCatalog(true);
    });

    skillNameInput.addEventListener("input", () => {
      validateSkillName();
      updateInstallGuide();
    });

    addToolBtn.addEventListener("click", () => createToolCard());

    generateSkillBtn.addEventListener("click", generateSkillWithAI);
    generateManifestBtn.addEventListener("click", generateManifestOutput);
    generateIndexBtn.addEventListener("click", generateIndexOutput);

    copySkillBtn.addEventListener("click", copySkillToClipboard);
    downloadSkillBtn.addEventListener("click", downloadSkillFile);
    downloadZipBtn.addEventListener("click", downloadZipBundle);
    copyChatInstallBtn.addEventListener("click", copyChatInstallPrompt);
    copyTerminalInstallBtn.addEventListener("click", copyTerminalInstallCommands);

    skillForm.addEventListener("submit", (event) => {
      event.preventDefault();
    });
  }

  function hydrateApiKey() {
    apiKey = sessionStorage.getItem(SESSION_KEY) || "";
    if (apiKey) {
      apiKeyInput.value = apiKey;
    }
    setConnectionState(Boolean(apiKey));
  }

  function setConnectionState(isConnected) {
    apiStatus.textContent = isConnected ? "Connected" : "Not connected";
    apiStatus.classList.toggle("connected", isConnected);
    apiStatus.classList.toggle("disconnected", !isConnected);
  }

  function setStatus(message) {
    generationStatus.textContent = message;
  }

  function setGlobalLock(locked, message) {
    if (!uiLockOverlay) {
      return;
    }

    if (locked) {
      if (message) {
        uiLockMessage.textContent = message;
      }
      if (mainContainer) {
        mainContainer.setAttribute("inert", "");
      }
      if (siteFooter) {
        siteFooter.setAttribute("inert", "");
      }
      if (document.activeElement && typeof document.activeElement.blur === "function") {
        document.activeElement.blur();
      }
      uiLockOverlay.hidden = false;
      uiLockOverlay.classList.add("active");
      document.body.classList.add("is-locked");
      return;
    }

    if (mainContainer) {
      mainContainer.removeAttribute("inert");
    }
    if (siteFooter) {
      siteFooter.removeAttribute("inert");
    }
    uiLockOverlay.classList.remove("active");
    uiLockOverlay.hidden = true;
    document.body.classList.remove("is-locked");
  }

  function startGenerationProgress() {
    stopGenerationProgress();
    setGenerationProgress(3, "Preparing request...");

    generationProgressTimer = window.setInterval(() => {
      if (generationProgress >= 94) {
        return;
      }

      let step = 1;
      if (generationProgress < 24) {
        step = 5;
      } else if (generationProgress < 58) {
        step = 3;
      } else if (generationProgress < 82) {
        step = 2;
      }

      setGenerationProgress(generationProgress + step);
    }, 520);
  }

  function stopGenerationProgress() {
    if (generationProgressTimer) {
      window.clearInterval(generationProgressTimer);
      generationProgressTimer = null;
    }
  }

  function setGenerationProgress(nextProgress, message) {
    generationProgress = Math.max(0, Math.min(100, Math.round(nextProgress)));
    if (overlayProgressFill) {
      overlayProgressFill.style.width = `${generationProgress}%`;
    }
    if (overlayProgressText) {
      overlayProgressText.textContent = `${generationProgress}%`;
    }
    if (message && uiLockMessage) {
      uiLockMessage.textContent = message;
    }
  }

  async function loadModelCatalog(userTriggered) {
    try {
      setModelCatalogLoading(true);
      setModelCatalogStatus("Loading all available models from OpenRouter...");

      const resolvedApiKey = getResolvedApiKey();
      const headers = {};
      if (resolvedApiKey) {
        headers.Authorization = `Bearer ${resolvedApiKey}`;
      }

      const response = await fetch(MODELS_URL, {
        headers
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload?.error?.message || "Model catalog request failed.");
      }

      const allIds = Array.isArray(payload?.data)
        ? payload.data
            .map((model) => model?.id)
            .filter((modelId) => typeof modelId === "string" && modelId.trim())
        : [];

      const uniqueSortedIds = Array.from(new Set(allIds)).sort((a, b) => a.localeCompare(b));
      if (!uniqueSortedIds.length) {
        throw new Error("OpenRouter returned an empty model list.");
      }

      replaceModelOptions(uniqueSortedIds);
      setModelCatalogStatus(`Loaded ${uniqueSortedIds.length} models.`);
      if (userTriggered) {
        setStatus(`Model list refreshed (${uniqueSortedIds.length} models).`);
      }
    } catch (error) {
      setModelCatalogStatus("Could not load full catalog. Using default list.");
      if (userTriggered) {
        setStatus(`Model load failed: ${error.message}`);
      }
    } finally {
      setModelCatalogLoading(false);
    }
  }

  function replaceModelOptions(modelIds) {
    const current = modelSelect.value;
    const fallback = "anthropic/claude-sonnet-4";

    modelSelect.textContent = "";
    modelIds.forEach((modelId) => {
      const option = document.createElement("option");
      option.value = modelId;
      option.textContent = modelId;
      modelSelect.appendChild(option);
    });

    if (current && modelIds.includes(current)) {
      modelSelect.value = current;
      return;
    }

    if (modelIds.includes(fallback)) {
      modelSelect.value = fallback;
      return;
    }

    modelSelect.selectedIndex = 0;
  }

  function setModelCatalogStatus(message) {
    modelCatalogStatus.textContent = message;
  }

  function setModelCatalogLoading(loading) {
    loadModelsBtn.disabled = loading;
    loadModelsBtn.textContent = loading ? "Loading models..." : "Load all available models";
  }

  function validateSkillName() {
    const value = skillNameInput.value.trim();
    if (!value) {
      skillNameInput.setCustomValidity("Skill name is required.");
      skillNameError.textContent = "Skill name is required.";
      return false;
    }

    if (!SKILL_NAME_PATTERN.test(value)) {
      skillNameInput.setCustomValidity("Use lowercase letters, numbers, and hyphens only.");
      skillNameError.textContent = "Use lowercase + hyphens only (no spaces).";
      return false;
    }

    skillNameInput.setCustomValidity("");
    skillNameError.textContent = "";
    return true;
  }

  function initTagInputs() {
    document.querySelectorAll(".tag-input").forEach((container) => {
      const field = container.dataset.field;
      if (!Object.prototype.hasOwnProperty.call(tagState, field)) {
        return;
      }

      const list = document.createElement("div");
      list.className = "tag-list";

      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = container.dataset.placeholder || "Add value";
      input.autocomplete = "off";

      const addButton = document.createElement("button");
      addButton.type = "button";
      addButton.className = "tag-add secondary";
      addButton.textContent = "Add";
      addButton.title = "Add this item to the list.";

      container.append(list, input, addButton);

      const addTag = () => {
        const value = sanitizeTag(input.value);
        if (!value) {
          return;
        }

        if (!tagState[field].includes(value)) {
          tagState[field].push(value);
          renderTagField(field, list);
        }
        input.value = "";
      };

      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === ",") {
          event.preventDefault();
          addTag();
        }
      });

      addButton.addEventListener("click", addTag);

      renderTagField(field, list);
    });
  }

  function renderTagField(field, listEl) {
    listEl.textContent = "";

    tagState[field].forEach((tagValue) => {
      const chip = document.createElement("span");
      chip.className = "tag-chip";
      chip.textContent = tagValue;

      const removeButton = document.createElement("button");
      removeButton.type = "button";
      removeButton.textContent = "×";
      removeButton.setAttribute("aria-label", `Remove ${tagValue}`);
      removeButton.title = `Remove ${tagValue}`;
      removeButton.addEventListener("click", () => {
        tagState[field] = tagState[field].filter((entry) => entry !== tagValue);
        renderTagField(field, listEl);
      });

      chip.appendChild(removeButton);
      listEl.appendChild(chip);
    });
  }

  function sanitizeTag(value) {
    return value.trim().replace(/^,+|,+$/g, "");
  }

  function initToolBuilder() {
    createToolCard();
  }

  function createToolCard(initial = {}) {
    toolCounter += 1;
    const card = document.createElement("article");
    card.className = "tool-card";
    card.dataset.toolId = String(toolCounter);

    card.innerHTML = `
      <div class="tool-card-head">
        <strong>Tool</strong>
        <button type="button" class="ghost remove-tool" title="Delete this tool block.">Remove Tool</button>
      </div>
      <label class="field">
        <span>
          Tool Name
          <span class="tip" title="Short ID for the tool, usually lowercase and underscores.">?</span>
        </span>
        <input class="tool-name" type="text" placeholder="search_docs" value="${escapeHtml(initial.name || "")}" />
      </label>
      <label class="field">
        <span>
          Tool Description
          <span class="tip" title="Explain what this tool does in one sentence.">?</span>
        </span>
        <input class="tool-description" type="text" placeholder="Search external docs by keyword" value="${escapeHtml(initial.description || "")}" />
      </label>
      <div class="tool-param-list"></div>
      <div class="tool-actions">
        <button type="button" class="secondary add-param" title="Add an input parameter for this tool.">+ Add Parameter</button>
      </div>
    `;

    const removeToolBtn = card.querySelector(".remove-tool");
    const addParamBtn = card.querySelector(".add-param");

    removeToolBtn.addEventListener("click", () => {
      const cards = toolsContainer.querySelectorAll(".tool-card");
      if (cards.length <= 1) {
        setStatus("At least one tool card stays available for quick editing.");
        return;
      }
      card.remove();
    });

    addParamBtn.addEventListener("click", () => {
      addToolParamRow(card);
    });

    toolsContainer.appendChild(card);

    if (Array.isArray(initial.parameters) && initial.parameters.length) {
      initial.parameters.forEach((param) => addToolParamRow(card, param));
    } else {
      addToolParamRow(card);
    }
  }

  function addToolParamRow(card, param = {}) {
    const list = card.querySelector(".tool-param-list");
    const row = document.createElement("div");
    row.className = "tool-param-row";

    row.innerHTML = `
      <label class="field">
        <span>
          Param Name
          <span class="tip" title="The key expected in args, for example: query.">?</span>
        </span>
        <input class="param-name" type="text" placeholder="query" value="${escapeHtml(param.name || "")}" />
      </label>
      <label class="field">
        <span>
          Type
          <span class="tip" title="Expected data type for this parameter.">?</span>
        </span>
        <select class="param-type">
          ${buildTypeOptions(param.type || "string")}
        </select>
      </label>
      <label class="field">
        <span>
          Description
          <span class="tip" title="Plain language explanation for users and models.">?</span>
        </span>
        <input class="param-description" type="text" placeholder="Search phrase" value="${escapeHtml(param.description || "")}" />
      </label>
      <button type="button" class="ghost remove-param" title="Remove this parameter row.">Remove</button>
    `;

    row.querySelector(".remove-param").addEventListener("click", () => {
      row.remove();
    });

    list.appendChild(row);
  }

  function buildTypeOptions(selectedType) {
    const types = ["string", "number", "integer", "boolean", "object", "array"];
    return types
      .map((type) => {
        const selected = type === selectedType ? "selected" : "";
        return `<option value="${type}" ${selected}>${type}</option>`;
      })
      .join("");
  }

  function collectFormData() {
    if (!skillForm.reportValidity()) {
      return null;
    }

    if (!validateSkillName()) {
      return null;
    }

    const tools = Array.from(toolsContainer.querySelectorAll(".tool-card"))
      .map((card) => {
        const toolName = card.querySelector(".tool-name").value.trim();
        const toolDescription = card.querySelector(".tool-description").value.trim();

        const parameters = Array.from(card.querySelectorAll(".tool-param-row"))
          .map((row) => {
            const name = row.querySelector(".param-name").value.trim();
            const type = row.querySelector(".param-type").value;
            const description = row.querySelector(".param-description").value.trim();
            if (!name && !description) {
              return null;
            }
            return cleanObject({ name, type, description });
          })
          .filter(Boolean);

        if (!toolName && !toolDescription && !parameters.length) {
          return null;
        }

        return cleanObject({ name: toolName, description: toolDescription, parameters });
      })
      .filter(Boolean);

    const osRestrictions = Array.from(document.getElementById("osRestrictions").selectedOptions).map(
      (option) => option.value
    );

    return cleanObject({
      skillName: skillNameInput.value.trim(),
      description: document.getElementById("description").value.trim(),
      homepage: document.getElementById("homepage").value.trim(),
      emoji: document.getElementById("emoji").value.trim(),
      requiredBinaries: [...tagState.requiredBinaries],
      requiredEnvVars: [...tagState.requiredEnvVars],
      requiredConfigPaths: [...tagState.requiredConfigPaths],
      primaryEnvVar: document.getElementById("primaryEnvVar").value.trim(),
      userInvocable: document.getElementById("userInvocable").checked,
      disableModelInvocation: document.getElementById("disableModelInvocation").checked,
      skillInstructions: document.getElementById("skillInstructions").value.trim(),
      tools,
      permissions: [...tagState.permissions],
      osRestrictions,
      sandboxRecommended: document.getElementById("sandboxRecommended").checked
    });
  }

  async function generateSkillWithAI() {
    const data = collectFormData();
    if (!data) {
      setStatus("Fix validation errors before generating.");
      return;
    }

    const resolvedApiKey = getResolvedApiKey();
    if (!resolvedApiKey) {
      setStatus("Enter an OpenRouter API key first.");
      return;
    }

    let releaseDelayMs = 350;

    try {
      setGlobalLock(true, "Preparing AI request...");
      startGenerationProgress();
      setStatus("Generating SKILL.md with OpenRouter...");
      setGenerationProgress(12, "Building prompt payload...");

      const payload = {
        model: modelSelect.value,
        messages: [
          { role: "system", content: AI_SYSTEM_PROMPT },
          {
            role: "user",
            content: `Skill metadata:\n${JSON.stringify(data, null, 2)}\n\nGenerate the complete SKILL.md now.`
          }
        ],
        temperature: 0.2
      };

      setGenerationProgress(24, "Sending request to OpenRouter...");
      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resolvedApiKey}`,
          "HTTP-Referer": window.location.origin || "https://localhost",
          "X-Title": "LobsterForge"
        },
        body: JSON.stringify(payload)
      });

      setGenerationProgress(78, "Response received. Processing output...");
      const result = await response.json();

      if (!response.ok) {
        const message = result?.error?.message || "OpenRouter request failed.";
        throw new Error(message);
      }

      const rawContent = result?.choices?.[0]?.message?.content;
      const content = normalizeModelContent(rawContent).trim();

      if (!content) {
        throw new Error("The model returned an empty response.");
      }

      setGenerationProgress(90, "Applying generated files...");
      outputRefs.skill.value = content;
      updatePreview("skill");

      // Keep supporting files in sync after AI generation.
      outputRefs.manifest.value = generateManifest(data);
      outputRefs.index.value = generateIndexJs(data);
      outputRefs.readme.value = generateReadme(data);
      updatePreview("manifest");
      updatePreview("index");
      updatePreview("readme");
      updateInstallGuide();

      setGenerationProgress(100, "Generation complete.");
      setStatus("SKILL.md generated successfully.");
    } catch (error) {
      releaseDelayMs = 900;
      setGenerationProgress(Math.max(generationProgress, 10), `Generation failed: ${error.message}`);
      setStatus(`Generation failed: ${error.message}`);
    } finally {
      stopGenerationProgress();
      window.setTimeout(() => {
        setGlobalLock(false);
      }, releaseDelayMs);
    }
  }

  function generateManifestOutput() {
    const data = collectFormData();
    if (!data) {
      setStatus("Fix validation errors before generating manifest.json.");
      return;
    }

    outputRefs.manifest.value = generateManifest(data);
    updatePreview("manifest");
    if (!outputRefs.readme.value.trim()) {
      outputRefs.readme.value = generateReadme(data);
      updatePreview("readme");
    }
    updateInstallGuide();
    setStatus("manifest.json generated.");
  }

  function generateIndexOutput() {
    const data = collectFormData();
    if (!data) {
      setStatus("Fix validation errors before generating index.js.");
      return;
    }

    outputRefs.index.value = generateIndexJs(data);
    updatePreview("index");
    if (!outputRefs.readme.value.trim()) {
      outputRefs.readme.value = generateReadme(data);
      updatePreview("readme");
    }
    updateInstallGuide();
    setStatus("index.js skeleton generated.");
  }

  function initInstallGuide() {
    updateInstallGuide();
  }

  function updateInstallGuide() {
    const skillSlug = sanitizeFolderName(skillNameInput.value || "my-openclaw-skill");
    const skillContent = getOutputOrPlaceholder(
      "skill",
      `# ${skillSlug}\n\nGenerate SKILL.md in Step 3, then this section auto-updates.`
    );
    const manifestContent = getOutputOrPlaceholder(
      "manifest",
      `{\n  "name": "${skillSlug}",\n  "version": "0.1.0",\n  "main": "index.js"\n}`
    );
    const indexContent = getOutputOrPlaceholder(
      "index",
      `"use strict";\n\nmodule.exports = {\n  name: "${skillSlug}",\n  description: "Generated with LobsterForge",\n  tools: []\n};`
    );
    const readmeContent = getOutputOrPlaceholder(
      "readme",
      `# ${toTitleCase(skillSlug.replace(/-/g, " "))}\n\nGenerated with LobsterForge.`
    );

    const chatPrompt = buildChatInstallPrompt(skillSlug, {
      skillContent,
      manifestContent,
      indexContent,
      readmeContent
    });

    const terminalCmd = `SKILL_NAME=\"${skillSlug}\"\nOPENCLAW_SKILLS_DIR=\"${"${OPENCLAW_SKILLS_DIR:-$HOME/.openclaw/skills}"}\"\nmkdir -p \"$OPENCLAW_SKILLS_DIR/$SKILL_NAME\"\ncp SKILL.md manifest.json index.js README.md \"$OPENCLAW_SKILLS_DIR/$SKILL_NAME/\"\necho \"Installed at: $OPENCLAW_SKILLS_DIR/$SKILL_NAME\"\necho \"Restart OpenClaw, then ask it to list installed skills.\"`;

    const terminalZipCmd = `SKILL_NAME=\"${skillSlug}\"\nOPENCLAW_SKILLS_DIR=\"${"${OPENCLAW_SKILLS_DIR:-$HOME/.openclaw/skills}"}\"\nunzip \"${skillSlug}.zip\"\nmkdir -p \"$OPENCLAW_SKILLS_DIR\"\ncp -R \"$SKILL_NAME\" \"$OPENCLAW_SKILLS_DIR/\"\necho \"Installed at: $OPENCLAW_SKILLS_DIR/$SKILL_NAME\"`;

    installRefs.chatPrompt.textContent = chatPrompt;
    installRefs.terminalCmd.textContent = terminalCmd;
    installRefs.terminalZipCmd.textContent = terminalZipCmd;

    if (window.Prism) {
      window.Prism.highlightElement(installRefs.chatPrompt);
      window.Prism.highlightElement(installRefs.terminalCmd);
      window.Prism.highlightElement(installRefs.terminalZipCmd);
    }
  }

  function getOutputOrPlaceholder(kind, placeholder) {
    const value = outputRefs[kind]?.value || "";
    if (!value.trim()) {
      return placeholder.trimEnd();
    }
    return value.trimEnd();
  }

  function buildChatInstallPrompt(skillSlug, files) {
    const fence = "````";
    return [
      "Please install this OpenClaw skill now.",
      "",
      `Target folder: $HOME/.openclaw/skills/${skillSlug}`,
      "Create/update files with the exact content below.",
      "",
      "1) SKILL.md",
      `${fence}markdown`,
      files.skillContent,
      fence,
      "",
      "2) manifest.json",
      `${fence}json`,
      files.manifestContent,
      fence,
      "",
      "3) index.js",
      `${fence}javascript`,
      files.indexContent,
      fence,
      "",
      "4) README.md",
      `${fence}markdown`,
      files.readmeContent,
      fence,
      "",
      "After writing files, confirm the final install path and that the skill is ready."
    ].join("\n");
  }

  function generateManifest(data) {
    const manifest = {
      name: data.skillName || "lobster-skill",
      version: "0.1.0",
      description: data.description || "Generated by LobsterForge",
      main: "index.js",
      metadata: {
        emoji: data.emoji,
        homepage: data.homepage,
        primaryEnv: data.primaryEnvVar,
        openclaw: {
          requires: cleanObject({
            binaries: data.requiredBinaries,
            env: data.requiredEnvVars,
            config: data.requiredConfigPaths
          }),
          permissions: data.permissions,
          os: data.osRestrictions,
          userInvocable: data.userInvocable,
          disableModelInvocation: data.disableModelInvocation,
          sandboxRecommended: data.sandboxRecommended
        }
      },
      tools: data.tools || []
    };

    return `${JSON.stringify(cleanObject(manifest), null, 2)}\n`;
  }

  function generateIndexJs(data) {
    const skillName = data.skillName || "lobster-skill";
    const description = data.description || "Generated skill";

    const toolBlocks = (data.tools || [])
      .map((tool) => {
        const params = (tool.parameters || [])
          .map((param) =>
            JSON.stringify(
              {
                name: param.name,
                type: param.type || "string",
                description: param.description || ""
              },
              null,
              2
            )
          )
          .join(",\n");

        return `  {
    name: ${JSON.stringify(tool.name || "tool_name")},
    description: ${JSON.stringify(tool.description || "Describe this tool")},
    parameters: [
${indentText(params || "", 6)}
    ],
    async run(args, context) {
      // TODO: Implement tool logic.
      // args: validated inputs from the agent.
      // context: runtime hooks provided by OpenClaw.
      return { ok: true, echo: args };
    }
  }`;
      })
      .join(",\n\n");

    const toolsSection = toolBlocks || `  {
    name: "example_tool",
    description: "Starter tool placeholder",
    parameters: [
      {
        "name": "input",
        "type": "string",
        "description": "Main input value"
      }
    ],
    async run(args, context) {
      return { ok: true, echo: args };
    }
  }`;

    return `"use strict";

/**
 * LobsterForge starter generated for ${skillName}.
 */
const tools = [
${toolsSection}
];

module.exports = {
  name: ${JSON.stringify(skillName)},
  description: ${JSON.stringify(description)},
  tools
};
`;
  }

  function generateReadme(data) {
    const skillName = data.skillName || "lobster-skill";
    const prettyName = toTitleCase(skillName.replace(/-/g, " "));

    const binaries = data.requiredBinaries?.length
      ? data.requiredBinaries.map((item) => `- \`${item}\``).join("\n")
      : "- None";

    const envVars = data.requiredEnvVars?.length
      ? data.requiredEnvVars.map((item) => `- \`${item}\``).join("\n")
      : "- None";

    const permissions = data.permissions?.length
      ? data.permissions.map((item) => `- \`${item}\``).join("\n")
      : "- Minimal/default";

    return `# ${prettyName}

${data.description || "Skill generated with LobsterForge."}

## Files
- \`SKILL.md\`: Agent guidance and metadata
- \`manifest.json\`: Skill metadata + runtime requirements
- \`index.js\`: Starter tool implementation skeleton

## Requirements
### Binaries
${binaries}

### Environment variables
${envVars}

## Permissions
${permissions}

## Usage notes
- Keep permissions as small as possible.
- Validate all incoming tool arguments.
- Return clear, actionable errors for edge cases.
`;
  }

  async function copySkillToClipboard() {
    const content = outputRefs.skill.value.trim();
    if (!content) {
      setStatus("No SKILL.md content to copy.");
      return;
    }

    try {
      await navigator.clipboard.writeText(content);
      setStatus("SKILL.md copied to clipboard.");
    } catch (error) {
      setStatus("Clipboard copy failed. Your browser may block clipboard access.");
    }
  }

  async function copyChatInstallPrompt() {
    const content = installRefs.chatPrompt.textContent.trim();
    if (!content) {
      setStatus("No chat prompt available yet.");
      return;
    }

    try {
      await navigator.clipboard.writeText(content);
      setStatus("OpenClaw chat prompt copied.");
    } catch (error) {
      setStatus("Clipboard copy failed. Your browser may block clipboard access.");
    }
  }

  async function copyTerminalInstallCommands() {
    const blockA = installRefs.terminalCmd.textContent.trim();
    const blockB = installRefs.terminalZipCmd.textContent.trim();
    const combined = `${blockA}\n\n# If you exported a ZIP first:\n${blockB}`.trim();

    if (!combined) {
      setStatus("No terminal commands available yet.");
      return;
    }

    try {
      await navigator.clipboard.writeText(combined);
      setStatus("Terminal install commands copied.");
    } catch (error) {
      setStatus("Clipboard copy failed. Your browser may block clipboard access.");
    }
  }

  function downloadSkillFile() {
    const content = outputRefs.skill.value;
    if (!content.trim()) {
      setStatus("No SKILL.md content to download.");
      return;
    }

    downloadTextFile("SKILL.md", content);
    setStatus("SKILL.md downloaded.");
  }

  async function downloadZipBundle() {
    if (typeof JSZip === "undefined") {
      setStatus("JSZip failed to load. Check your internet connection.");
      return;
    }

    const data = collectFormData();
    if (!data) {
      setStatus("Fix validation errors before exporting ZIP.");
      return;
    }

    const folderName = sanitizeFolderName(data.skillName || "lobster-skill");

    const skillContent = outputRefs.skill.value.trim() || "# SKILL.md\n\nAdd generated content here.\n";
    const manifestContent = outputRefs.manifest.value.trim() || generateManifest(data);
    const indexContent = outputRefs.index.value.trim() || generateIndexJs(data);
    const readmeContent = outputRefs.readme.value.trim() || generateReadme(data);

    const zip = new JSZip();
    const skillFolder = zip.folder(folderName);

    skillFolder.file("SKILL.md", skillContent);
    skillFolder.file("manifest.json", manifestContent);
    skillFolder.file("index.js", indexContent);
    skillFolder.file("README.md", readmeContent);

    try {
      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlob(`${folderName}.zip`, blob);
      setStatus("Skill ZIP downloaded.");
    } catch (error) {
      setStatus(`ZIP generation failed: ${error.message}`);
    }
  }

  function initOutputPreviewSync() {
    Object.keys(outputRefs).forEach((key) => {
      outputRefs[key].addEventListener("input", () => {
        updatePreview(key);
        updateInstallGuide();
      });
    });
  }

  function updatePreview(kind) {
    const output = outputRefs[kind];
    const preview = previewRefs[kind];
    preview.textContent = output.value;
    if (window.Prism) {
      window.Prism.highlightElement(preview);
    }
  }

  function getResolvedApiKey() {
    const fromInput = apiKeyInput.value.trim();
    if (fromInput) {
      apiKey = fromInput;
      sessionStorage.setItem(SESSION_KEY, apiKey);
      setConnectionState(true);
      return apiKey;
    }

    const fromMemory = (apiKey || "").trim();
    if (fromMemory) {
      return fromMemory;
    }

    const fromSession = (sessionStorage.getItem(SESSION_KEY) || "").trim();
    if (fromSession) {
      apiKey = fromSession;
      setConnectionState(true);
      return apiKey;
    }

    return "";
  }

  function normalizeModelContent(content) {
    if (typeof content === "string") {
      return content;
    }

    if (Array.isArray(content)) {
      return content
        .map((item) => {
          if (typeof item === "string") {
            return item;
          }
          if (item?.text) {
            return item.text;
          }
          return "";
        })
        .join("\n");
    }

    return "";
  }

  function cleanObject(value) {
    if (Array.isArray(value)) {
      const cleanedArray = value.map(cleanObject).filter((entry) => {
        if (entry === null || entry === undefined) {
          return false;
        }
        if (typeof entry === "string") {
          return entry.trim().length > 0;
        }
        if (Array.isArray(entry)) {
          return entry.length > 0;
        }
        if (typeof entry === "object") {
          return Object.keys(entry).length > 0;
        }
        return true;
      });
      return cleanedArray;
    }

    if (value && typeof value === "object") {
      const result = {};
      Object.keys(value).forEach((key) => {
        const nextValue = cleanObject(value[key]);
        const isEmptyString = typeof nextValue === "string" && !nextValue.trim();
        const isEmptyArray = Array.isArray(nextValue) && nextValue.length === 0;
        const isEmptyObject =
          nextValue && typeof nextValue === "object" && !Array.isArray(nextValue) && !Object.keys(nextValue).length;

        if (nextValue === undefined || nextValue === null || isEmptyString || isEmptyArray || isEmptyObject) {
          return;
        }

        result[key] = nextValue;
      });
      return result;
    }

    return value;
  }

  function downloadTextFile(fileName, content) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    downloadBlob(fileName, blob);
  }

  function downloadBlob(fileName, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function sanitizeFolderName(value) {
    return value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-|-$/g, "") || "lobster-skill";
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  function indentText(text, spaces) {
    if (!text) {
      return "";
    }
    const pad = " ".repeat(spaces);
    return text
      .split("\n")
      .map((line) => `${pad}${line}`)
      .join("\n");
  }

  function toTitleCase(value) {
    return value
      .split(/\s+/)
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ");
  }
})();
