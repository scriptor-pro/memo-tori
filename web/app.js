const MAX_CHARS = 5000;
const PREVIEW_CHARS = 300;
const COUNTER_SHOW_AT = 4001;
const COUNTER_WARN_AT = 4900;
const STATUS_DURATION_MS = 2500;

const formView = document.getElementById("form-view");
const listView = document.getElementById("list-view");
const textarea = document.getElementById("idea");
const counter = document.getElementById("counter");
const statusEl = document.getElementById("status");
const submitBtn = document.getElementById("submit");
const showListBtn = document.getElementById("show-list");
const showFormBtn = document.getElementById("show-form");
const listTitle = document.getElementById("list-title");
const ideasContainer = document.getElementById("ideas");
const emptyState = document.getElementById("empty-state");
const formError = document.getElementById("form-error");

const FALLBACK_TRANSLATIONS = {
  textarea_label: "Your idea",
  textarea_placeholder: "Your idea:",
  counter_format: "{count} / {max}",
  submit_button: "Save",
  show_list_button: "See my ideas",
  shortcut_hint: "Ctrl+Enter to save",
  saved_message: "Idea saved.",
  form_error: "Unable to save this idea.",
  list_title: "My ideas",
  new_idea_button: "New idea",
  empty_state: "No ideas yet.",
  delete_label: "delete",
  delete_confirm: "Delete this idea?",
  html_lang: "en",
};

let translations = {};
let saving = false;
let statusTimer = null;

function t(key) {
  return translations[key] || FALLBACK_TRANSLATIONS[key] || key;
}

function applyTranslations() {
  const htmlRoot = document.getElementById("html-root");
  if (htmlRoot && translations.html_lang) {
    htmlRoot.setAttribute("lang", translations.html_lang);
  }
  if (translations.window_title) {
    document.title = translations.window_title;
  }

  document.querySelectorAll("[data-i18n-text]").forEach((el) => {
    const key = el.getAttribute("data-i18n-text");
    if (translations[key]) {
      el.textContent = translations[key];
    }
  });

  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder");
    if (translations[key]) {
      el.setAttribute("placeholder", translations[key]);
    }
  });

  updateCounter();
}

function canSubmit() {
  const text = textarea.value;
  return !saving && text.trim().length > 0 && text.length <= MAX_CHARS;
}

function updateCounter() {
  const length = textarea.value.length;
  counter.textContent = t("counter_format")
    .replace("{count}", length)
    .replace("{max}", MAX_CHARS);
  counter.classList.toggle("hidden", length < COUNTER_SHOW_AT);
  counter.classList.toggle("near-limit", length >= COUNTER_WARN_AT);
  submitBtn.disabled = !canSubmit();
}

function showStatus(message) {
  clearTimeout(statusTimer);
  statusEl.textContent = message;
  statusTimer = setTimeout(() => {
    statusEl.textContent = "";
  }, STATUS_DURATION_MS);
}

function clearStatus() {
  clearTimeout(statusTimer);
  statusEl.textContent = "";
}

function showForm() {
  listView.classList.add("hidden");
  formView.classList.remove("hidden");
  textarea.focus();
}

async function showList() {
  formView.classList.add("hidden");
  listView.classList.remove("hidden");
  await refreshList();
  listTitle.focus();
}

function truncate(text) {
  if (text.length <= PREVIEW_CHARS) {
    return text;
  }
  // Drop trailing spaces/dots so the ellipsis doesn't read "visible.…".
  return `${text.slice(0, PREVIEW_CHARS).replace(/[\s.]+$/, "")}…`;
}

function focusAfterDelete(index) {
  const boxes = ideasContainer.querySelectorAll("input[type=checkbox]");
  if (boxes.length === 0) {
    showFormBtn.focus();
    return;
  }
  boxes[Math.min(index, boxes.length - 1)].focus();
}

function renderIdeas(ideas) {
  ideasContainer.innerHTML = "";
  emptyState.classList.toggle("hidden", ideas.length > 0);

  ideas.forEach((idea, index) => {
    const item = document.createElement("li");
    item.className = "idea-card";

    const text = document.createElement("p");
    text.id = `idea-${index}`;
    text.textContent = truncate(idea);

    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.setAttribute("aria-describedby", text.id);
    checkbox.addEventListener("change", async () => {
      if (!checkbox.checked) {
        return;
      }
      if (!window.confirm(t("delete_confirm"))) {
        checkbox.checked = false;
        return;
      }
      const result = await window.pywebview.api.delete_idea(index);
      if (result.ok) {
        await refreshList();
        focusAfterDelete(index);
      } else {
        checkbox.checked = false;
      }
    });

    const span = document.createElement("span");
    span.textContent = t("delete_label");

    label.appendChild(checkbox);
    label.appendChild(span);
    item.appendChild(text);
    item.appendChild(label);
    ideasContainer.appendChild(item);
  });
}

async function refreshList() {
  const ideas = await window.pywebview.api.list_ideas();
  renderIdeas(ideas);
}

async function submitIdea() {
  if (!canSubmit()) {
    return;
  }
  formError.textContent = "";
  saving = true;
  submitBtn.disabled = true;
  try {
    const result = await window.pywebview.api.save_idea(textarea.value);
    if (!result.ok) {
      formError.textContent = t("form_error");
      return;
    }
    textarea.value = "";
    showStatus(t("saved_message"));
  } catch (error) {
    console.error("Failed to save idea:", error);
    formError.textContent = t("form_error");
  } finally {
    saving = false;
    updateCounter();
    // Ready for the next idea straight away.
    textarea.focus();
  }
}

textarea.addEventListener("input", () => {
  clearStatus();
  formError.textContent = "";
  updateCounter();
});

textarea.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    submitIdea();
  }
});

submitBtn.addEventListener("click", submitIdea);
showListBtn.addEventListener("click", showList);
showFormBtn.addEventListener("click", showForm);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !listView.classList.contains("hidden")) {
    event.preventDefault();
    showForm();
  }
});

window.addEventListener("pywebviewready", async () => {
  try {
    translations = await window.pywebview.api.get_translations();
  } catch (error) {
    console.error("Failed to load translations:", error);
    translations = { ...FALLBACK_TRANSLATIONS };
  }
  applyTranslations();
  showForm();
});

// Usable before the bridge is ready: focus the field immediately.
textarea.focus();
updateCounter();
