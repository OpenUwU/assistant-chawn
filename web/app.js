(() => {
	function readStorage(key) {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	}

	function writeStorage(key, value) {
		try {
			localStorage.setItem(key, value);
		} catch {
		}
	}

	function escapeHtml(value) {
		return String(value)
			.replace(/&/g, "&amp;")
			.replace(/</g, "&lt;")
			.replace(/>/g, "&gt;")
			.replace(/"/g, "&quot;")
			.replace(/'/g, "&#39;");
	}

	const root = document.documentElement;
	const savedTheme = readStorage("chawn_theme");
	const initialTheme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "dark";
	root.setAttribute("data-theme", initialTheme);

	const themeBtn = document.getElementById("theme-toggle");
	if (themeBtn) {
		themeBtn.setAttribute("aria-pressed", String(initialTheme === "light"));
		themeBtn.addEventListener("click", () => {
			const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
			root.setAttribute("data-theme", next);
			themeBtn.setAttribute("aria-pressed", String(next === "light"));
			writeStorage("chawn_theme", next);
		});
	}

	const menuBtn = document.getElementById("mobile-menu-btn");
	const drawer = document.getElementById("mobile-drawer");
	let setDrawerOpen = null;
	if (menuBtn && drawer) {
		setDrawerOpen = (open) => {
			drawer.classList.toggle("open", open);
			menuBtn.setAttribute("aria-expanded", String(open));
			const labelKey = open ? "nav.closeMenu" : "nav.openMenu";
			const label = lookupI18n(currentLang, labelKey);
			if (label) menuBtn.setAttribute("aria-label", label);
		};

		menuBtn.addEventListener("click", () => {
			setDrawerOpen(!drawer.classList.contains("open"));
		});

		drawer.addEventListener("click", (e) => {
			if (e.target.closest("a")) {
				setDrawerOpen(false);
			}
		});

		document.addEventListener("click", (e) => {
			if (
				drawer.classList.contains("open") &&
				!drawer.contains(e.target) &&
				!menuBtn.contains(e.target)
			) {
				setDrawerOpen(false);
			}
		});

		window.addEventListener("resize", () => {
			if (window.innerWidth > 720 && drawer.classList.contains("open")) {
				setDrawerOpen(false);
			}
		});

		document.addEventListener("keydown", (e) => {
			if (e.key === "Escape" && drawer.classList.contains("open")) {
				setDrawerOpen(false);
				menuBtn.focus();
			}
		});
	}

	const SUPPORTED_LANGS = ["en", "es", "fr", "pt", "de", "ja", "hi"];
	const LANG_LABELS = {
		en: "EN",
		es: "ES",
		fr: "FR",
		pt: "PT",
		de: "DE",
		ja: "JA",
		hi: "HI",
	};
	const storedLang = readStorage("chawn_lang");
	let currentLang = SUPPORTED_LANGS.includes(storedLang) ? storedLang : "en";
	const i18nBundle = window.CHAWN_I18N || {};

	function lookupI18n(lang, path) {
		const parts = path.split(".");
		let cur = i18nBundle[lang];
		for (const p of parts) {
			if (!cur || typeof cur !== "object") return null;
			cur = cur[p];
		}
		return typeof cur === "string" ? cur : null;
	}

	const onLangChangeCallbacks = [];

	function formatDynamicCounts(str) {
		if (typeof str !== "string") return str;
		const cmds = Array.isArray(window.CHAWN_COMMANDS) ? window.CHAWN_COMMANDS : [];
		if (cmds.length === 0) return str;
		const catCount = new Set(cmds.map((c) => c.category)).size;
		return str
			.replace(/\{count\}/g, String(cmds.length))
			.replace(/\{cats\}/g, String(catCount));
	}

	function applyGlobalLang(lang) {
		currentLang = lang;
		writeStorage("chawn_lang", lang);
		root.setAttribute("lang", lang);

		document.querySelectorAll("[data-i18n]").forEach((el) => {
			const key = el.getAttribute("data-i18n");
			if (!key) return;
			const val = lookupI18n(lang, key);
			if (val !== null) el.textContent = formatDynamicCounts(val);
		});

		document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
			const key = el.getAttribute("data-i18n-placeholder");
			if (!key) return;
			const val = lookupI18n(lang, key);
			if (val !== null) el.setAttribute("placeholder", formatDynamicCounts(val));
		});

		if (Array.isArray(window.CHAWN_COMMANDS)) {
			const catCounts = new Map();
			for (const c of window.CHAWN_COMMANDS) {
				catCounts.set(c.category, (catCounts.get(c.category) || 0) + 1);
			}
			document.querySelectorAll(".cat-card[href*='cat=']").forEach((card) => {
				const href = card.getAttribute("href") || "";
				const m = /[?&]cat=([^&]+)/.exec(href);
				const countSpan = card.querySelector(".cat-count");
				if (m && countSpan && catCounts.has(m[1])) {
					countSpan.textContent = String(catCounts.get(m[1]));
				}
			});
		}

		const globalLangBtn = document.getElementById("lang-toggle");
		if (globalLangBtn) {
			globalLangBtn.textContent = LANG_LABELS[lang] || "EN";
			const nextLang =
				SUPPORTED_LANGS[
					(SUPPORTED_LANGS.indexOf(lang) + 1) % SUPPORTED_LANGS.length
				];
			globalLangBtn.setAttribute(
				"aria-label",
				`Switch language (${LANG_LABELS[nextLang]})`,
			);
		}

		if (themeBtn) {
			const themeLabel = lookupI18n(lang, "nav.toggleTheme");
			if (themeLabel) themeBtn.setAttribute("aria-label", themeLabel);
		}

		if (menuBtn && drawer) {
			const isOpen = drawer.classList.contains("open");
			const menuLabel = lookupI18n(lang, isOpen ? "nav.closeMenu" : "nav.openMenu");
			if (menuLabel) menuBtn.setAttribute("aria-label", menuLabel);
		}

		onLangChangeCallbacks.forEach((fn) => fn(lang));
	}

	const globalLangBtn = document.getElementById("lang-toggle");
	if (globalLangBtn) {
		globalLangBtn.addEventListener("click", () => {
			const idx = SUPPORTED_LANGS.indexOf(currentLang);
			const next = SUPPORTED_LANGS[(idx + 1) % SUPPORTED_LANGS.length];
			applyGlobalLang(next);
		});
	}

	const cmdListEl = document.getElementById("cmd-list");
	const searchInput = document.getElementById("cmd-search");
	const countEl = document.getElementById("cmd-count");
	const pillsWrap = document.getElementById("filter-pills");

	if (cmdListEl && Array.isArray(window.CHAWN_COMMANDS)) {
		const commands = window.CHAWN_COMMANDS;
		const params = new URLSearchParams(window.location.search);
		const initialCat = params.get("cat") || "all";
		const initialQ = params.get("q") || "";
		const categories = [
			"all",
			...Array.from(new Set(commands.map((c) => c.category))).sort(),
		];
		let activeCat = categories.includes(initialCat) ? initialCat : "all";
		let query = initialQ;
		if (searchInput && initialQ) {
			searchInput.value = initialQ;
		}

		const renderPills = () => {
			if (!pillsWrap) return;
			const cmdI18n = i18nBundle[currentLang]?.commands || {};
			const catLabels = cmdI18n.cats || {};
			if (cmdI18n.filterLabel) {
				pillsWrap.setAttribute("aria-label", cmdI18n.filterLabel);
			}
			pillsWrap.innerHTML = categories
				.map((cat) => {
					const isActive = cat === activeCat;
					const label = escapeHtml(catLabels[cat] || cat);
					const safeCat = escapeHtml(cat);
					return `<button type="button" class="filter-pill${isActive ? " active" : ""}" data-cat="${safeCat}" aria-pressed="${isActive}">${label}</button>`;
				})
				.join("");
		};

		const renderCommands = () => {
			const lang = currentLang;
			const cmdI18n = i18nBundle[lang]?.commands || {};
			const catLabels = cmdI18n.cats || {};
			const copyTitle = escapeHtml(cmdI18n.copyTitle || "Copy command");
			const rawQuery = query.trim();
			const q = rawQuery.toLowerCase();
			const filtered = commands.filter((c) => {
				if (activeCat !== "all" && c.category !== activeCat) return false;
				if (!q) return true;
				const descKey = lang === "en" ? "description" : `${lang}Description`;
				const desc = c[descKey] || c.description || "";
				const catLabel = (catLabels[c.category] || "").toLowerCase();
				return (
					c.fullName.toLowerCase().includes(q) ||
					desc.toLowerCase().includes(q) ||
					c.category.toLowerCase().includes(q) ||
					catLabel.includes(q)
				);
			});

			if (countEl) {
				const tpl = cmdI18n.countText || "{shown} of {total} commands";
				countEl.textContent = tpl
					.replace("{shown}", String(filtered.length))
					.replace("{total}", String(commands.length));
			}

			if (filtered.length === 0) {
				const tpl = cmdI18n.emptyText || 'No commands match "{q}"';
				cmdListEl.innerHTML = `<div class="card"><p>${escapeHtml(tpl).replace("{q}", escapeHtml(rawQuery))}</p></div>`;
				return;
			}

			cmdListEl.innerHTML = filtered
				.map((c) => {
					const descKey = lang === "en" ? "description" : `${lang}Description`;
					const optNameKey = lang === "en" ? "name" : `${lang}Name`;
					const optDescKey = lang === "en" ? "description" : `${lang}Description`;
					const desc = escapeHtml(c[descKey] || c.description || "");
					const fullName = escapeHtml(c.fullName);
					const catLabel = escapeHtml(catLabels[c.category] || c.category);
					const opts = Array.isArray(c.options) ? c.options : [];
					const argsHtml =
						opts.length > 0
							? `<div class="cmd-params">${opts
									.map((o) => {
										const oName = escapeHtml(o[optNameKey] || o.name || "");
										const oDesc = escapeHtml(o[optDescKey] || o.description || "");
										const oType = escapeHtml(o.type || "");
										const label = o.required ? `&lt;${oName}&gt;` : `[${oName}]`;
										return `<div class="cmd-param-row"><span class="cmd-param-pill${o.required ? " required" : ""}" title="${oDesc}">${label}</span><span class="cmd-param-type mono">${oType}</span><span class="cmd-param-desc">${oDesc}</span></div>`;
									})
									.join("")}</div>`
							: "";
					return `<div class="cmd-item"><div class="cmd-item-top"><button type="button" class="cmd-name-btn" data-copy="/${fullName}" title="${copyTitle}" aria-label="${copyTitle}: /${fullName}">/${fullName}</button><span class="cmd-cat-label">${catLabel}</span></div><p class="cmd-desc">${desc}</p>${argsHtml}</div>`;
				})
				.join("");
		};

		if (pillsWrap) {
			pillsWrap.addEventListener("click", (e) => {
				const pill = e.target.closest(".filter-pill");
				if (!pill) return;
				const nextCat = pill.getAttribute("data-cat") || "all";
				if (nextCat === activeCat) return;
				activeCat = nextCat;
				renderPills();
				renderCommands();
			});
		}

		async function copyText(text) {
			if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
				await navigator.clipboard.writeText(text);
				return;
			}
			const ta = document.createElement("textarea");
			ta.value = text;
			ta.setAttribute("readonly", "");
			ta.style.position = "fixed";
			ta.style.opacity = "0";
			document.body.appendChild(ta);
			ta.select();
			const ok = document.execCommand("copy");
			document.body.removeChild(ta);
			if (!ok) throw new Error("Copy failed");
		}

		const copyTimers = new WeakMap();
		cmdListEl.addEventListener("click", async (e) => {
			const btn = e.target.closest(".cmd-name-btn");
			if (!btn) return;
			const text = btn.getAttribute("data-copy");
			if (!text) return;
			try {
				await copyText(text);
				const prevTimer = copyTimers.get(btn);
				if (prevTimer) clearTimeout(prevTimer);
				const cmdI18n = i18nBundle[currentLang]?.commands || {};
				btn.textContent = cmdI18n.copied || "Copied";
				copyTimers.set(
					btn,
					setTimeout(() => {
						btn.textContent = text;
						copyTimers.delete(btn);
					}, 900),
				);
			} catch {
			}
		});

		if (searchInput) {
			searchInput.addEventListener("input", (e) => {
				query = e.target.value || "";
				renderCommands();
			});
		}

		onLangChangeCallbacks.push(() => {
			renderPills();
			renderCommands();
		});
		renderPills();
		renderCommands();
	}

	applyGlobalLang(currentLang);
})();
