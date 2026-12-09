/* ===================== Company Single-Select Filter ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { icon, escapeHtml } = LR.utils;

  function createCompanySelect(config) {
    const { rootId, items, getProducts, getCompanyById, onChange } = config;

    let selectedId = null;
    let visible = [];
    let activeIndex = -1;
    let isOpen = false;
    let root, control, input, chipsEl, menu, optionsEl, countEl;

    const placeholder = "Search companies (all shown)";

    function getVisible() {
      const query = input.value.trim().toLowerCase();
      return query
        ? items.filter((c) => `${c.name} ${c.id}`.toLowerCase().includes(query))
        : items.slice();
    }

    function renderChips() {
      const company = selectedId ? getCompanyById(selectedId) : null;
      chipsEl.innerHTML = company
        ? `<span class="ms__chip">
             <span class="ms__chip-label">${escapeHtml(company.name)}</span>
             <button type="button" class="ms__chip-remove" aria-label="Show all companies">${icon("close")}</button>
           </span>`
        : "";
      input.placeholder = company ? "" : placeholder;
    }

    function renderOptions() {
      visible = getVisible();
      if (activeIndex >= visible.length) activeIndex = visible.length - 1;
      countEl.textContent = `${visible.length} companies`;

      const products = getProducts();
      optionsEl.innerHTML = visible.length
        ? visible.map((c, index) => {
          const selected = c.id === selectedId;
          const count = products.filter((p) => p.companyId === c.id).length;
          return `<li class="ms__option${selected ? " is-selected" : ""}${index === activeIndex ? " is-active" : ""}"
                        role="option" id="${rootId}-opt-${index}" data-id="${escapeHtml(c.id)}" aria-selected="${selected}">
              <span class="ms__option-icon">${icon("company")}</span>
              <span class="ms__option-main">
                <span class="ms__option-title">${escapeHtml(c.name)}<span class="ms__option-id">#${escapeHtml(c.id)}</span></span>
                <span class="ms__option-stats">
                  <span class="ms__stat">${icon("box")}${count} products</span>
                </span>
              </span>
              <span class="ms__option-check">${icon("check")}</span>
            </li>`;
        }).join("")
        : `<li class="ms__empty">No companies match your search.</li>`;

      if (activeIndex >= 0) {
        input.setAttribute("aria-activedescendant", `${rootId}-opt-${activeIndex}`);
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    }

    function open() {
      if (isOpen) return;
      isOpen = true;
      menu.hidden = false;
      root.classList.add("is-open");
      input.setAttribute("aria-expanded", "true");
      positionMenu();
      window.addEventListener("resize", positionMenu);
      window.addEventListener("scroll", positionMenu, true);
    }

    function positionMenu() {
      if (!isOpen) return;
      const rect = control.getBoundingClientRect();
      const gap = 6;
      const viewportPadding = 8;
      const menuWidth = Math.min(
        Math.max(rect.width, 280),
        Math.max(0, window.innerWidth - viewportPadding * 2)
      );
      const below = window.innerHeight - rect.bottom - gap - 10;
      const above = rect.top - gap - 10;
      const placeAbove = below < 230 && above > below;
      const available = Math.max(150, Math.min(420, placeAbove ? above : below));
      menu.style.position = "fixed";
      menu.style.minWidth = "0";
      menu.style.left = `${Math.max(viewportPadding, Math.min(rect.left, window.innerWidth - menuWidth - viewportPadding))}px`;
      menu.style.right = "auto";
      menu.style.width = `${menuWidth}px`;
      menu.style.top = `${placeAbove ? Math.max(8, rect.top - available - gap) : rect.bottom + gap}px`;
      menu.style.maxHeight = `${available}px`;
      optionsEl.style.maxHeight = `${Math.max(100, available - 52)}px`;
    }

    function close() {
      if (!isOpen) return;
      isOpen = false;
      menu.hidden = true;
      root.classList.remove("is-open");
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
      menu.removeAttribute("style");
      optionsEl.removeAttribute("style");
      input.setAttribute("aria-expanded", "false");
      input.value = "";
      activeIndex = -1;
      renderOptions();
    }

    function setCompany(id) {
      selectedId = id;
      renderChips();
      close();
      renderOptions();
      onChange(selectedId);
    }

    function moveActive(step) {
      if (!visible.length) return;
      activeIndex = activeIndex < 0
        ? (step > 0 ? 0 : visible.length - 1)
        : (activeIndex + step + visible.length) % visible.length;
      renderOptions();
      const activeEl = optionsEl.querySelector(".is-active");
      if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
    }

    function handleKeydown(event) {
      switch (event.key) {
        case "ArrowDown": event.preventDefault(); open(); moveActive(1); break;
        case "ArrowUp": event.preventDefault(); open(); moveActive(-1); break;
        case "Enter":
          if (isOpen && activeIndex >= 0 && visible[activeIndex]) {
            event.preventDefault();
            const id = visible[activeIndex].id;
            setCompany(id === selectedId ? null : id);
          }
          break;
        case "Escape":
        case "Tab": close(); break;
        case "Backspace":
          if (!input.value && selectedId) setCompany(null);
          break;
      }
    }

    function init() {
      root = document.getElementById(rootId);
      if (!root) return;

      root.innerHTML = `
        <label class="ms__label" for="${rootId}-input">${icon("company")}<span>Company Selection</span></label>
        <div class="ms__control">
          <div class="ms__tags">
            <span class="ms__chips"></span>
            <input id="${rootId}-input" class="ms__input" type="text" role="combobox" autocomplete="off"
                   aria-expanded="false" aria-controls="${rootId}-menu" aria-autocomplete="list"
                   placeholder="${placeholder}">
          </div>
          <button type="button" class="ms__toggle" tabindex="-1" aria-label="Show companies list">${icon("chevron")}</button>
        </div>
        <div class="ms__menu" id="${rootId}-menu" hidden>
          <div class="ms__menu-bar">
            <span class="ms__count"></span>
            <span class="ms__actions">
              <button type="button" class="ms__action" data-action="clear">Show all companies</button>
            </span>
          </div>
          <ul class="ms__options" role="listbox" aria-label="Company Selection"></ul>
        </div>`;

      control = root.querySelector(".ms__control");
      input = root.querySelector(".ms__input");
      chipsEl = root.querySelector(".ms__chips");
      menu = root.querySelector(".ms__menu");
      optionsEl = root.querySelector(".ms__options");
      countEl = root.querySelector(".ms__count");

      control.addEventListener("click", (event) => {
        if (event.target.closest(".ms__chip-remove")) {
          setCompany(null);
          input.focus();
          return;
        }
        if (event.target.closest(".ms__toggle") && isOpen) {
          close();
          return;
        }
        open();
        input.focus();
      });

      input.addEventListener("input", () => {
        open();
        activeIndex = 0;
        renderOptions();
      });
      input.addEventListener("keydown", handleKeydown);

      menu.addEventListener("click", (event) => {
        const option = event.target.closest(".ms__option");
        if (option) {
          const id = option.dataset.id;
          setCompany(id === selectedId ? null : id);
          input.focus();
          return;
        }
        if (event.target.closest(".ms__action")) {
          setCompany(null);
          input.focus();
        }
      });

      document.addEventListener("click", (event) => {
        if (!event.composedPath().includes(root)) close();
      });

      renderChips();
      renderOptions();
    }

    return { init, getSelectedId: () => selectedId };
  }

  LR.createCompanySelect = createCompanySelect;
})(window.LogiRoute);
