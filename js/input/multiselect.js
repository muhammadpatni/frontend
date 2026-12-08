/* ===================== Searchable Multi-Select Control ===================== */
window.LogiRoute = window.LogiRoute || {};

(function (LR) {
  const { icon, escapeHtml } = LR.utils;

  function createMultiSelect(config) {
    const {
      rootId, type, label, labelIcon, itemIcon, placeholder, noun, items,
      getTitle, getStats, getSearchText
    } = config;

    const selectedIds = new Set();
    let visible = [];
    let activeIndex = -1;
    let isOpen = false;
    let root, control, input, chipsEl, menu, optionsEl, countEl;

    const byId = (id) => items.find((item) => item.id === id);
    const getSelected = () => items.filter((item) => selectedIds.has(item.id));

    function getVisible() {
      const query = input.value.trim().toLowerCase();
      return query
        ? items.filter((item) => getSearchText(item).toLowerCase().includes(query))
        : items.slice();
    }

    function notify() {
      document.dispatchEvent(new CustomEvent("selection:change", {
        detail: { type, selected: getSelected() }
      }));
    }

    function renderChips() {
      chipsEl.innerHTML = [...selectedIds].map((id) => {
        const item = byId(id);
        if (!item) return "";
        const title = escapeHtml(getTitle(item));
        return `<span class="ms__chip">
          <span class="ms__chip-label">${title}</span>
          <button type="button" class="ms__chip-remove" data-id="${escapeHtml(id)}" aria-label="Remove ${title}">${icon("close")}</button>
        </span>`;
      }).join("");
      input.placeholder = selectedIds.size ? "" : placeholder;
    }

    function renderOptions() {
      visible = getVisible();
      if (activeIndex >= visible.length) activeIndex = visible.length - 1;
      countEl.textContent = `${visible.length} available`;

      optionsEl.innerHTML = visible.length
        ? visible.map((item, index) => {
          const selected = selectedIds.has(item.id);
          const stats = getStats(item)
            .map((stat) => `<span class="ms__stat">${icon(stat.icon)}${escapeHtml(stat.text)}</span>`)
            .join("");
          return `<li class="ms__option${selected ? " is-selected" : ""}${index === activeIndex ? " is-active" : ""}"
                        role="option" id="${rootId}-opt-${index}" data-id="${escapeHtml(item.id)}" aria-selected="${selected}">
              <span class="ms__option-icon">${icon(itemIcon)}</span>
              <span class="ms__option-main">
                <span class="ms__option-title">${escapeHtml(getTitle(item))}<span class="ms__option-id">#${escapeHtml(item.id)}</span></span>
                <span class="ms__option-stats">${stats}</span>
              </span>
              <span class="ms__option-check">${icon("check")}</span>
            </li>`;
        }).join("")
        : `<li class="ms__empty">No ${escapeHtml(noun)} match your search.</li>`;

      if (activeIndex >= 0) {
        input.setAttribute("aria-activedescendant", `${rootId}-opt-${activeIndex}`);
      } else {
        input.removeAttribute("aria-activedescendant");
      }
    }

    function refresh() {
      renderChips();
      renderOptions();
      notify();
    }

    function positionMenu() {
      if (!isOpen) return;
      const rect = control.getBoundingClientRect();
      const gap = 6;
      const below = window.innerHeight - rect.bottom - gap - 10;
      const above = rect.top - gap - 10;
      const placeAbove = below < 230 && above > below;
      const available = Math.max(150, Math.min(420, placeAbove ? above : below));
      menu.style.position = "fixed";
      menu.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - Math.min(rect.width, 360) - 8))}px`;
      menu.style.right = "auto";
      menu.style.width = `${Math.min(rect.width, window.innerWidth - 16)}px`;
      menu.style.top = `${placeAbove ? Math.max(8, rect.top - available - gap) : rect.bottom + gap}px`;
      menu.style.maxHeight = `${available}px`;
      optionsEl.style.maxHeight = `${Math.max(100, available - 52)}px`;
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

    function toggle(id) {
      if (selectedIds.has(id)) selectedIds.delete(id);
      else selectedIds.add(id);
      refresh();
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
            toggle(visible[activeIndex].id);
          }
          break;
        case "Escape":
        case "Tab": close(); break;
        case "Backspace":
          if (!input.value && selectedIds.size) {
            selectedIds.delete([...selectedIds].pop());
            refresh();
          }
          break;
      }
    }

    function init() {
      root = document.getElementById(rootId);
      if (!root) return;

      root.innerHTML = `
        <label class="ms__label" for="${rootId}-input">${icon(labelIcon)}<span>${escapeHtml(label)}</span></label>
        <div class="ms__control">
          <div class="ms__tags">
            <span class="ms__chips"></span>
            <input id="${rootId}-input" class="ms__input" type="text" role="combobox" autocomplete="off"
                   aria-expanded="false" aria-controls="${rootId}-menu" aria-autocomplete="list"
                   placeholder="${escapeHtml(placeholder)}">
          </div>
          <button type="button" class="ms__toggle" tabindex="-1" aria-label="Show ${escapeHtml(noun)} list">${icon("chevron")}</button>
        </div>
        <div class="ms__menu" id="${rootId}-menu" hidden>
          <div class="ms__menu-bar">
            <span class="ms__count"></span>
            <span class="ms__actions">
              <button type="button" class="ms__action" data-action="select-all">Select all shown</button>
              <button type="button" class="ms__action" data-action="clear">Clear all</button>
            </span>
          </div>
          <ul class="ms__options" role="listbox" aria-multiselectable="true" aria-label="${escapeHtml(label)}"></ul>
        </div>`;

      control = root.querySelector(".ms__control");
      input = root.querySelector(".ms__input");
      chipsEl = root.querySelector(".ms__chips");
      menu = root.querySelector(".ms__menu");
      optionsEl = root.querySelector(".ms__options");
      countEl = root.querySelector(".ms__count");

      control.addEventListener("click", (event) => {
        const removeBtn = event.target.closest(".ms__chip-remove");
        if (removeBtn) {
          selectedIds.delete(removeBtn.dataset.id);
          refresh();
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
          toggle(option.dataset.id);
          input.focus();
          return;
        }
        const action = event.target.closest(".ms__action");
        if (!action) return;
        if (action.dataset.action === "select-all") {
          getVisible().forEach((item) => selectedIds.add(item.id));
        } else {
          selectedIds.clear();
        }
        refresh();
        input.focus();
      });

      document.addEventListener("click", (event) => {
        if (!event.composedPath().includes(root)) close();
      });

      renderChips();
      renderOptions();
    }

    return { init, getSelected };
  }

  LR.createMultiSelect = createMultiSelect;
})(window.LogiRoute);
