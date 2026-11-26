const $ = selector => document.querySelector(selector);
const input = $("#input");
const output = $("#output");
const search = $("#search");
const filters = $("#filters");
const termsGrid = $("#termsGrid");
const savedFilter = $("#savedFilter");
const loadMore = $("#loadMore");
const themeButton = $("#theme");
const pageSize = 12;
const savedKey = "harf-saved-terms";
const categories = ["الكل", ...new Set(TERMS.map(({ cat }) => cat))];

let activeCategory = "الكل";
let onlySaved = false;
let visibleLimit = pageSize;
let toastTimer;
const savedTerms = readSavedTerms();

function readSavedTerms() {
  try {
    const stored = JSON.parse(localStorage.getItem(savedKey));
    return new Set(Array.isArray(stored) ? stored : []);
  } catch {
    return new Set();
  }
}

function stripArabicMarks(text) {
  return text.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "");
}

function normalizeArabicLetters(text) {
  return stripArabicMarks(text).replace(/[إأٱآ]/g, "ا").replace(/ى/g, "ي");
}

function normalizeSearch(text) {
  return normalizeArabicLetters(text.toLowerCase()).replace(/\s+/g, " ").trim();
}

const searchIndex = TERMS.map((term, index) => ({
  ...term,
  index,
  normalizedArabic: normalizeSearch(term.ar),
  normalizedFranco: normalizeSearch(term.franco),
  searchable: normalizeSearch(`${term.ar} ${term.franco} ${term.cat}`)
}));

const CHAR_MAP = {
  "ء":"2","ا":"a","أ":"2","إ":"2","آ":"aa","ب":"b","ت":"t","ث":"th","ج":"j",
  "ح":"7","خ":"5","د":"d","ذ":"th","ر":"r","ز":"z","س":"s","ش":"sh","ص":"9",
  "ض":"9'","ط":"6","ظ":"6'","ع":"3","غ":"gh","ف":"f","ق":"g","ك":"k","ل":"l",
  "م":"m","ن":"n","ه":"h","ة":"a","و":"w","ؤ":"2","ي":"y","ئ":"2","ى":"a",
  "پ":"p","چ":"ch","گ":"g","ڤ":"v","ـ":""
};

// Match longer phrases before their individual words, using the existing lexicon's order for ties.
const lexPatterns = Object.entries(LEXICON)
  .map(([arabic, franco]) => [normalizeSearch(arabic), franco])
  .sort((a, b) => b[0].length - a[0].length)
  .map(([arabic, franco]) => {
    const escaped = arabic.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return [new RegExp(`(^|[^\\p{L}\\p{N}])(${escaped})(?=$|[^\\p{L}\\p{N}])`, "gu"), franco];
  });

function arabicToArabizi(raw) {
  if (!raw.trim()) return "";

  let text = normalizeArabicLetters(raw);
  for (const [pattern, franco] of lexPatterns) {
    text = text.replace(pattern, (_, before) => before + franco);
  }

  return Array.from(text, char => CHAR_MAP[char] ?? char).join("")
    .split("\n")
    .map(line => line.replace(/[ \t]+/g, " ")
      .replace(/\s+([،,.!?؟:;])/g, "$1")
      .replace(/،/g, ",").replace(/؟/g, "?")
      .trim())
    .join("\n");
}

function updateConverter() {
  output.value = arabicToArabizi(input.value);
  $("#inputCount").textContent = `${Array.from(input.value).length} حرف`;
  $("#outputCount").textContent = `${Array.from(output.value).length} حرف`;
  $("#clearBtn").disabled = !input.value;
  $("#copyOutput").disabled = !output.value.trim();
}

function showToast(message, success = true) {
  const toast = $("#toast");
  toast.querySelector(".icon").toggleAttribute("hidden", !success);
  $("#toastMessage").textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

async function copyText(text) {
  if (!text.trim()) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const previousFocus = document.activeElement;
    const temporary = document.createElement("textarea");
    temporary.value = text;
    temporary.style.cssText = "position:fixed;inset:0 auto auto 0;opacity:0";
    temporary.readOnly = true;
    document.body.append(temporary);
    let copied;
    try {
      temporary.select();
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    } finally {
      temporary.remove();
      previousFocus?.focus({ preventScroll: true });
    }
    if (!copied) {
      showToast("النسخ التلقائي مو متاح بهذا المتصفح.", false);
      return;
    }
  }
  showToast("تم النسخ");
}

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function termCard({ ar, franco, cat, index }) {
  // Cards use the bundled, static dictionary. Search and stored values are never inserted into the markup.
  const article = document.createElement("article");
  article.className = "term";
  article.innerHTML = `
    <button type="button" class="term-copy" data-copy="${index}">
      <strong></strong><small dir="ltr"></small><span class="term-cat"></span>
    </button>
    <button type="button" class="icon-button term-save" data-save="${index}">${icon("bookmark")}</button>`;
  article.querySelector("strong").textContent = ar;
  article.querySelector("small").textContent = franco;
  article.querySelector(".term-cat").textContent = cat;
  article.querySelector(".term-copy").setAttribute("aria-label", `نسخ «${ar}» بالعربيزي: ${franco}`);
  const save = article.querySelector(".term-save");
  save.setAttribute("aria-label", `حفظ «${ar}»`);
  save.setAttribute("aria-pressed", String(savedTerms.has(ar)));
  return article;
}

function renderDictionary({ append = false } = {}) {
  const query = normalizeSearch(search.value);
  const filtered = searchIndex.filter(term =>
    (activeCategory === "الكل" || activeCategory === term.cat) &&
    (!onlySaved || savedTerms.has(term.ar)) &&
    term.searchable.includes(query)
  );
  if (query) {
    const isExact = term => term.normalizedArabic === query || term.normalizedFranco === query;
    filtered.sort((first, second) => Number(isExact(second)) - Number(isExact(first)));
  }

  const previousCount = append ? termsGrid.childElementCount : 0;
  const cards = filtered.slice(previousCount, visibleLimit).map(termCard);
  if (!append) termsGrid.replaceChildren();
  termsGrid.append(...cards);

  $("#visibleCount").textContent = filtered.length
    ? `عرض ${Math.min(visibleLimit, filtered.length)} من ${filtered.length} نتيجة`
    : "0 نتيجة";
  $("#savedCount").textContent = TERMS.filter(term => savedTerms.has(term.ar)).length;
  savedFilter.setAttribute("aria-pressed", String(onlySaved));
  for (const button of filters.children) {
    button.setAttribute("aria-pressed", String(button.textContent === activeCategory));
  }

  const hasResults = filtered.length > 0;
  $("#emptyState").hidden = hasResults;
  loadMore.hidden = filtered.length <= visibleLimit;
  if (!hasResults) {
    const emptySaved = onlySaved && !query && activeCategory === "الكل";
    $("#emptyTitle").textContent = emptySaved ? "محفوظاتك فارغة" : "ما لكينا نتائج";
    $("#emptyDescription").textContent = emptySaved
      ? "اضغط على علامة الحفظ يمّ أي كلمة حتى ترجع إلها هنا."
      : "جرّب كلمة ثانية أو غيّر التصنيف.";
  }

  if (append) cards[0]?.querySelector("button").focus();
}

for (const category of categories) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "filter";
  button.textContent = category;
  button.addEventListener("click", () => {
    activeCategory = category;
    visibleLimit = pageSize;
    renderDictionary();
  });
  filters.append(button);
}

termsGrid.addEventListener("click", event => {
  const copy = event.target.closest("[data-copy]");
  if (copy) {
    copyText(TERMS[Number(copy.dataset.copy)].franco);
    return;
  }
  const save = event.target.closest("[data-save]");
  if (!save) return;

  const { ar } = TERMS[Number(save.dataset.save)];
  const removing = savedTerms.has(ar);
  if (removing) savedTerms.delete(ar);
  else savedTerms.add(ar);

  let persisted = true;
  try {
    localStorage.setItem(savedKey, JSON.stringify([...savedTerms]));
  } catch {
    persisted = false;
  }
  showToast(removing ? "انشالت الكلمة من المحفوظات" : persisted ? "انحفظت الكلمة" : "انحفظت الكلمة لهالجلسة");
  if (onlySaved && removing) {
    const index = [...termsGrid.children].indexOf(save.closest(".term"));
    renderDictionary();
    const next = termsGrid.children[Math.min(index, termsGrid.childElementCount - 1)];
    (next?.querySelector(".term-save") ?? savedFilter).focus();
  } else {
    save.setAttribute("aria-pressed", String(!removing));
    $("#savedCount").textContent = TERMS.filter(term => savedTerms.has(term.ar)).length;
  }
});

search.addEventListener("input", () => {
  visibleLimit = pageSize;
  renderDictionary();
});
savedFilter.addEventListener("click", () => {
  onlySaved = !onlySaved;
  visibleLimit = pageSize;
  renderDictionary();
});
$("#resetFilters").addEventListener("click", () => {
  search.value = "";
  activeCategory = "الكل";
  onlySaved = false;
  visibleLimit = pageSize;
  renderDictionary();
  search.focus();
});
loadMore.addEventListener("click", () => {
  visibleLimit += pageSize;
  renderDictionary({ append: true });
});

for (const { ar, franco } of ACADEMIC) {
  const article = document.createElement("article");
  article.className = "academic-card";
  article.innerHTML = `
    <button type="button" class="term-copy">
      <strong><span></span><svg class="icon academic-copy-icon" aria-hidden="true"><use href="#i-copy"/></svg></strong>
      <small dir="ltr"></small>
    </button>`;
  const button = article.querySelector("button");
  button.querySelector("strong span").textContent = ar;
  button.querySelector("small").textContent = franco;
  button.setAttribute("aria-label", `نسخ «${ar}» بالعربيزي: ${franco}`);
  button.addEventListener("click", () => copyText(franco));
  $("#academicGrid").append(article);
}

input.addEventListener("input", updateConverter);
input.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    copyText(output.value);
  }
});
$("#copyOutput").addEventListener("click", () => copyText(output.value));
$("#pasteBtn").addEventListener("click", async () => {
  input.focus();
  try {
    const text = await navigator.clipboard.readText();
    if (!text) {
      showToast("الحافظة فارغة.", false);
      return;
    }
    input.setRangeText(text, input.selectionStart, input.selectionEnd, "end");
    updateConverter();
  } catch {
    showToast("الصق النص مباشرة داخل خانة الكتابة.", false);
  }
});
$("#clearBtn").addEventListener("click", () => {
  input.value = "";
  updateConverter();
  input.focus();
});
for (const example of document.querySelectorAll(".example")) {
  example.addEventListener("click", () => {
    input.value = example.textContent;
    updateConverter();
    input.focus({ preventScroll: true });
  });
}

function updateThemeButton() {
  themeButton.setAttribute("aria-pressed", String(document.documentElement.dataset.theme === "dark"));
}
themeButton.addEventListener("click", () => {
  storedTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(storedTheme);
  updateThemeButton();
  try {
    localStorage.setItem("arabizi-theme", storedTheme);
  } catch {
    // Manual theme changes still work for the current page.
  }
});
themePreference.addEventListener("change", event => {
  if (storedTheme === "light" || storedTheme === "dark") return;
  applyTheme(event.matches ? "dark" : "light");
  updateThemeButton();
});

function updateNavigation() {
  for (const link of document.querySelectorAll(".nav a")) {
    if (link.hash === location.hash) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", updateNavigation);

updateConverter();
renderDictionary();
updateThemeButton();
updateNavigation();
