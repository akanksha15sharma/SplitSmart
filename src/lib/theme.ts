export function readTheme() {
  try {
    return localStorage.getItem("splitsmart-theme") === "dark";
  } catch {
    return false;
  }
}
export function saveTheme(dark: boolean) {
  try {
    localStorage.setItem("splitsmart-theme", dark ? "dark" : "light");
  } catch {
    /* Theme remains usable when browser storage is disabled. */
  }
}
