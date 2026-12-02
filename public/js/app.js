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

  document.querySelectorAll('[data-autodismiss]').forEach((toast) => {
    const timer = window.setTimeout(() => dismissToast(toast), 6500);
    toast.addEventListener('mouseenter', () => window.clearTimeout(timer));
  });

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

  /* ---------------------------------------------- transaction table filters */
  const txFilterForm = document.getElementById('tx-filter-form');
  if (txFilterForm) {
    const applyFilters = () => {
      if (typeof txFilterForm.requestSubmit === 'function') txFilterForm.requestSubmit();
      else txFilterForm.submit();
    };

    [document.getElementById('filter-q'), document.getElementById('filter-catatan')].forEach((input) => {
      if (!input) return;
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        applyFilters();
      });
    });

    document.querySelectorAll('[data-filter-auto]').forEach((input) => {
      input.addEventListener('change', applyFilters);
    });
  }

  /* ----------------------------------------------------- inline notes save */
  document.querySelectorAll('form[data-note-form]').forEach((form) => {
    const input = form.querySelector('.note-input');
    if (!input) return;
    let submitted = false;

    const saveIfChanged = () => {
      if (submitted || input.value === input.defaultValue) return;
      submitted = true;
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