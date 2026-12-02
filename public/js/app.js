'use strict';

(function () {
  const body = document.body;

  /* ---------------------------------------------------------------- toasts */
  function dismissToast(toast) {
    if (!toast || toast.dataset.closing === '1') return;
    toast.dataset.closing = '1';
    toast.style.transition = 'opacity .16s ease, transform .16s ease';
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-6px)';
    window.setTimeout(() => toast.remove(), 180);
  }

  function armToast(toast) {
    const timer = window.setTimeout(() => dismissToast(toast), 6500);
    toast.addEventListener('mouseenter', () => window.clearTimeout(timer));
  }

  function showToast(message, type = 'success') {
    const region = document.getElementById('toast-region');
    if (!region) return;
    region.querySelectorAll('.toast').forEach(dismissToast);
    const toast = document.createElement('div');
    toast.className = 'toast toast-' + type;
    toast.setAttribute('data-autodismiss', '');

    const text = document.createElement('span');
    text.className = 'toast-message';
    text.textContent = message;

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('data-dismiss', '');
    close.setAttribute('aria-label', 'Tutup');
    close.textContent = '\u00d7';

    toast.append(text, close);
    region.append(toast);
    armToast(toast);
  }

  document.querySelectorAll('[data-autodismiss]').forEach(armToast);

  document.addEventListener('click', (event) => {
    const closeButton = event.target.closest('[data-dismiss]');
    if (closeButton) dismissToast(closeButton.closest('.toast'));
  });

  /* ---------------------------------------------------------- mobile menu */
  const menuToggle = document.querySelector('[data-sidebar-toggle]');
  const backdrop = document.querySelector('[data-sidebar-backdrop]');

  function setNav(open) {
    body.classList.toggle('nav-open', open);
    if (menuToggle) menuToggle.setAttribute('aria-expanded', String(open));
    if (backdrop) backdrop.hidden = !open;
  }

  if (menuToggle) {
    menuToggle.addEventListener('click', () => setNav(!body.classList.contains('nav-open')));
  }

  if (backdrop) backdrop.addEventListener('click', () => setNav(false));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && body.classList.contains('nav-open')) setNav(false);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 960 && body.classList.contains('nav-open')) setNav(false);
  });

  /* ------------------------------------------------------ auto-submitting */
  document.querySelectorAll('select[data-autosubmit]').forEach((select) => {
    select.addEventListener('change', () => {
      const form = select.form;
      if (!form) return;
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.submit();
    });
  });

  document.querySelectorAll('form[data-autosubmit] select').forEach((select) => {
    select.addEventListener('change', () => {
      const form = select.form;
      if (!form) return;
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.submit();
    });
  });

  /* ------------------------------------------------ transaction toolbar */
  const searchForm = document.getElementById('tx-search-form');
  if (searchForm) {
    const searchInput = searchForm.querySelector('.tx-search-input');
    if (searchInput) {
      searchForm.addEventListener('submit', () => {
        searchInput.value = searchInput.value.trim();
      });
    }
  }

  /* ------------------------------------------------- transaction filters */
  const filterPanel = document.querySelector('[data-filter-panel]');
  const filterOverlay = document.querySelector('[data-filter-overlay]');
  const filterOpeners = document.querySelectorAll('[data-filter-open]');
  const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

  if (filterPanel && filterOverlay) {
    const filterForm = filterPanel.querySelector('form');
    const dateFrom = filterPanel.querySelector('#filter-dari');
    const dateSampai = filterPanel.querySelector('#filter-sampai');
    const presets = filterPanel.querySelectorAll('[data-preset]');
    let lastFocused = null;

    const pad = (value) => String(value).padStart(2, '0');
    const toYmd = (date) => date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
    const today = new Date();

    const computeRange = (preset) => {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      if (preset === 'all') return ['', ''];
      if (preset === 'month') {
        return [toYmd(new Date(start.getFullYear(), start.getMonth(), 1)), toYmd(new Date(start.getFullYear(), start.getMonth() + 1, 0))];
      }
      if (preset === 'year') {
        return [toYmd(new Date(start.getFullYear(), 0, 1)), toYmd(new Date(start.getFullYear(), 11, 31))];
      }
      const from = new Date(start);
      from.setDate(start.getDate() - 29);
      return [toYmd(from), toYmd(start)];
    };

    const detectPreset = () => {
      if (!dateFrom.value && !dateSampai.value) return 'all';
      return ['month', '30d', 'year'].find((preset) => {
        const [from, to] = computeRange(preset);
        return from === dateFrom.value && to === dateSampai.value;
      }) || 'custom';
    };

    const syncPresets = () => {
      const active = detectPreset();
      presets.forEach((button) => {
        const isActive = button.getAttribute('data-preset') === active;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
      });
      dateSampai.min = dateFrom.value || '';
      dateFrom.max = dateSampai.value || '';
    };

    const categorySelect = filterPanel.querySelector('#filter-kategori');
    if (categorySelect) {
      const syncCategoryTone = () => categorySelect.classList.toggle('is-untagged', categorySelect.value === '__untagged__');
      categorySelect.addEventListener('change', syncCategoryTone);
      syncCategoryTone();
    }

    const resetButton = filterPanel.querySelector('[data-filter-reset]');
    if (resetButton) {
      resetButton.addEventListener('click', () => {
        dateFrom.value = '';
        dateSampai.value = '';
        filterPanel.querySelectorAll('input[name="source"]').forEach((radio) => {
          radio.checked = radio.value === '';
        });
        if (categorySelect) categorySelect.value = '';
        filterPanel.querySelectorAll('input[name="nominal_min"], input[name="nominal_max"], input[name="catatan"]').forEach((input) => {
          input.value = '';
        });
        if (categorySelect) categorySelect.classList.remove('is-untagged');
        syncPresets();
        const firstField = filterPanel.querySelector('#filter-dari');
        if (firstField) firstField.focus();
      });
    }

    presets.forEach((button) => {
      button.addEventListener('click', () => {
        const preset = button.getAttribute('data-preset');
        if (preset === 'custom') {
          syncPresets();
          if (dateFrom) dateFrom.focus();
          return;
        }
        const [from, to] = computeRange(preset);
        dateFrom.value = from;
        dateSampai.value = to;
        syncPresets();
      });
    });

    [dateFrom, dateSampai].forEach((input) => input.addEventListener('change', syncPresets));
    syncPresets();

    let appliedState = null;
    let closingTimer = null;

    const readState = () => ({
      dateFrom: dateFrom.value,
      dateSampai: dateSampai.value,
      source: (filterPanel.querySelector('input[name="source"]:checked') || {}).value || '',
      category: categorySelect ? categorySelect.value : '',
      amountMin: (filterPanel.querySelector('#filter-nominal-min') || {}).value || '',
      amountMax: (filterPanel.querySelector('#filter-nominal-max') || {}).value || '',
      notes: (filterPanel.querySelector('#filter-catatan') || {}).value || '',
    });

    const restoreState = (state) => {
      if (!state) return;
      dateFrom.value = state.dateFrom;
      dateSampai.value = state.dateSampai;
      filterPanel.querySelectorAll('input[name="source"]').forEach((radio) => {
        radio.checked = radio.value === state.source;
      });
      if (categorySelect) {
        categorySelect.value = state.category;
        categorySelect.classList.toggle('is-untagged', categorySelect.value === '__untagged__');
      }
      const amountMin = filterPanel.querySelector('#filter-nominal-min');
      const amountMax = filterPanel.querySelector('#filter-nominal-max');
      const notes = filterPanel.querySelector('#filter-catatan');
      if (amountMin) amountMin.value = state.amountMin;
      if (amountMax) amountMax.value = state.amountMax;
      if (notes) notes.value = state.notes;
      syncPresets();
    };

    const openFilters = () => {
      if (!filterPanel.hidden) return;
      window.clearTimeout(closingTimer);
      lastFocused = document.activeElement;
      if (!lastFocused || filterPanel.contains(lastFocused)) lastFocused = filterOpeners[0] || null;
      appliedState = readState();
      filterPanel.hidden = false;
      filterOverlay.hidden = false;
      document.body.classList.add('filter-open');
      filterOpeners.forEach((button) => button.setAttribute('aria-expanded', 'true'));
      void filterPanel.offsetWidth;
      filterPanel.classList.add('is-visible');
      const first = filterPanel.querySelector('[data-filter-close]') || filterPanel.querySelector(focusableSelector);
      if (first) first.focus();
    };

    const closeFilters = (restoreFocus) => {
      if (filterPanel.hidden) return;
      restoreState(appliedState);
      filterPanel.classList.remove('is-visible');
      document.body.classList.remove('filter-open');
      filterOpeners.forEach((button) => button.setAttribute('aria-expanded', 'false'));
      window.clearTimeout(closingTimer);
      closingTimer = window.setTimeout(() => {
        filterPanel.hidden = true;
        filterOverlay.hidden = true;
      }, 180);
      if (restoreFocus) {
        const target = lastFocused && !filterPanel.contains(lastFocused) ? lastFocused : filterOpeners[0];
        if (target && typeof target.focus === 'function') target.focus();
      }
    };

    filterOpeners.forEach((button) => button.addEventListener('click', openFilters));
    filterOverlay.addEventListener('click', () => closeFilters(true));
    document.querySelectorAll('[data-filter-close]').forEach((button) => {
      button.addEventListener('click', () => closeFilters(true));
    });

    document.addEventListener('keydown', (event) => {
      if (filterPanel.hidden) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeFilters(true);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = Array.from(filterPanel.querySelectorAll(focusableSelector)).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    if (filterForm) {
      filterForm.addEventListener('submit', () => {
        filterForm.querySelectorAll('input[type="radio"]:not(:checked)').forEach((radio) => radio.setAttribute('disabled', 'disabled'));
      });
    }
  }

  /* ---------------------------------------------------- inline row edits */
  function syncCategorySelect(select) {
    select.classList.toggle('is-untagged', select.value === '');
  }

  document.querySelectorAll('form[data-inline-save]').forEach((form) => {
    const categorySelect = form.querySelector('select[name="category_id"]');
    const noteInput = form.querySelector('.note-input');
    let savedCategory = categorySelect ? categorySelect.value : '';

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (form.dataset.saving === '1') return;

      const restoreFocus = form.contains(document.activeElement) ? document.activeElement : null;
      const scrollY = window.scrollY;
      const body = new URLSearchParams(new FormData(form));
      const controls = form.querySelectorAll('select, input:not([type="hidden"]), button');

      form.dataset.saving = '1';
      form.setAttribute('aria-busy', 'true');
      controls.forEach((control) => { control.disabled = true; });

      try {
        const response = await fetch(form.action, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body,
        });

        if (response.redirected) {
          throw new Error('Sesi Anda berakhir. Muat ulang halaman lalu coba lagi.');
        }

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
          throw new Error('Perubahan gagal disimpan. Coba lagi.');
        }

        const payload = await response.json();
        if (!response.ok || !payload.ok) {
          throw new Error(payload.message || 'Perubahan gagal disimpan. Coba lagi.');
        }

        if (categorySelect) {
          savedCategory = payload.categoryId === null || payload.categoryId === undefined
            ? ''
            : String(payload.categoryId);
          categorySelect.value = savedCategory;
          syncCategorySelect(categorySelect);
        } else if (noteInput) {
          noteInput.value = payload.notes || '';
          noteInput.defaultValue = payload.notes || '';
        }
        showToast(payload.message);
      } catch (error) {
        if (categorySelect) {
          categorySelect.value = savedCategory;
          syncCategorySelect(categorySelect);
        } else if (noteInput) {
          noteInput.value = noteInput.defaultValue;
        }
        const message = error && error.name === 'TypeError'
          ? 'Tidak dapat menyimpan. Periksa koneksi lalu coba lagi.'
          : (error && error.message ? error.message : 'Perubahan gagal disimpan.');
        showToast(message, 'danger');
      } finally {
        controls.forEach((control) => { control.disabled = false; });
        delete form.dataset.saving;
        form.removeAttribute('aria-busy');
        if (restoreFocus && typeof restoreFocus.focus === 'function') {
          restoreFocus.focus({ preventScroll: true });
        }
        window.scrollTo({ top: scrollY, left: 0, behavior: 'auto' });
      }
    });
  });

  /* ----------------------------------------------------- inline notes save */
  document.querySelectorAll('form[data-note-form]').forEach((form) => {
    const input = form.querySelector('.note-input');
    if (!input) return;

    const saveIfChanged = () => {
      if (input.value === input.defaultValue) return;
      if (typeof form.requestSubmit === 'function') form.requestSubmit();
      else form.submit();
    };

    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      if (input.value === input.defaultValue) input.blur();
      else saveIfChanged();
    });
  });

  /* -------------------------------------------- confirm bulk category -- */
  const bulkForm = document.querySelector('form[data-bulk-category]');
  if (bulkForm) {
    const select = bulkForm.querySelector('select[name="category_id"]');
    bulkForm.addEventListener('submit', (event) => {
      const label = select && select.selectedIndex >= 0
        ? select.options[select.selectedIndex].textContent.trim()
        : '';
      if (!label) {
        event.preventDefault();
        showToast('Pilih kategori terlebih dahulu.', 'danger');
        if (select) select.focus();
        return;
      }
      const rawCount = Number(bulkForm.getAttribute('data-count'));
      const count = Number.isFinite(rawCount) ? rawCount.toLocaleString('id-ID') : '';
      const message = `Terapkan kategori "${label}" ke ${count} transaksi pada filter ini? Kategori sebelumnya akan tertimpa.`;
      if (!window.confirm(message)) event.preventDefault();
    });
  }

  /* ------------------------------------------------- confirm before delete */
  document.querySelectorAll('form[data-confirm]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      const message = form.getAttribute('data-confirm');
      if (message && !window.confirm(message)) event.preventDefault();
    });
  });

  /* ----------------------------------------------- expandable table rows */
  document.querySelectorAll('[data-expand]').forEach((trigger) => {
    trigger.addEventListener('click', () => {
      const target = document.getElementById(trigger.getAttribute('data-expand'));
      if (!target) return;
      const isOpen = trigger.getAttribute('aria-expanded') === 'true';
      trigger.setAttribute('aria-expanded', String(!isOpen));
      target.hidden = isOpen;
    });
  });

  /* ---------------------------------------------------- submit protection */
  document.querySelectorAll('form[data-upload-form], form[data-single-submit]').forEach((form) => {
    form.addEventListener('submit', () => {
      const button = form.querySelector('button[type="submit"]');
      if (!button) return;
      const label = button.querySelector('span');
      button.disabled = true;
      button.classList.add('is-busy');
      if (label) {
        button.dataset.originalLabel = label.textContent;
        label.textContent = 'Memproses…';
      }
    });
  });

  /* ------------------------------------------------------- file dropzone */
  document.querySelectorAll('.dropzone').forEach((zone) => {
    const input = zone.querySelector('[data-file-input]');
    const nameEl = zone.querySelector('[data-file-name]');
    if (!input || !nameEl) return;

    const showName = () => {
      const file = input.files && input.files[0];
      if (file) {
        nameEl.textContent = file.name;
        nameEl.classList.add('has-file');
      } else {
        nameEl.textContent = 'Belum ada file dipilih';
        nameEl.classList.remove('has-file');
      }
    };

    input.addEventListener('change', showName);

    ['dragenter', 'dragover'].forEach((type) => {
      zone.addEventListener(type, (event) => {
        event.preventDefault();
        zone.classList.add('is-dragover');
      });
    });

    ['dragleave', 'drop'].forEach((type) => {
      zone.addEventListener(type, (event) => {
        event.preventDefault();
        zone.classList.remove('is-dragover');
      });
    });

    zone.addEventListener('drop', (event) => {
      if (event.dataTransfer && event.dataTransfer.files.length) {
        input.files = event.dataTransfer.files;
        showName();
      }
    });
  });

  /* -------------------------------------------------- category tree preview */
  const categoryInput = document.querySelector('[data-category-input]');
  const previewBox = document.querySelector('[data-category-preview]');
  const previewTree = document.querySelector('[data-category-preview-tree]');

  if (categoryInput && previewBox && previewTree) {
    const renderPreview = () => {
      const segments = categoryInput.value
        .split('-')
        .map((part) => part.trim())
        .filter(Boolean);

      if (segments.length === 0) {
        previewBox.hidden = true;
        previewTree.replaceChildren();
        return;
      }

      previewTree.replaceChildren(...segments.map((segment, index) => {
        const line = document.createElement('span');
        line.className = 'preview-line';
        line.textContent = (index > 0 ? '— '.repeat(index) : '') + segment;
        return line;
      }));
      previewBox.hidden = false;
    };

    categoryInput.addEventListener('input', renderPreview);
    renderPreview();
  }

  /* -------------------------------------------- category row edit shortcut */
  document.querySelectorAll('[data-open-edit]').forEach((button) => {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const target = document.getElementById(button.getAttribute('data-open-edit'));
      if (!target) return;
      const details = target.closest('details');
      if (details) details.setAttribute('open', '');
      const field = target.querySelector('input[name="name"]');
      if (field) {
        field.focus();
        field.select();
      }
    });
  });

  document.querySelectorAll('[data-stop-toggle]').forEach((container) => {
    container.addEventListener('click', (event) => event.stopPropagation());
  });
})();