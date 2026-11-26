const themePreference = matchMedia("(prefers-color-scheme: dark)");
let storedTheme;

try {
  storedTheme = localStorage.getItem("arabizi-theme");
} catch {
  // The system preference still works when storage is unavailable.
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#17131d" : "#faf8f4";
}

applyTheme(storedTheme === "dark" || storedTheme === "light" ? storedTheme : themePreference.matches ? "dark" : "light");
