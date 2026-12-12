// Shared by the server layout (inline <head> script) and the client toggle.
export const THEME_STORAGE_KEY = "theme";

/**
 * Runs while the HTML is parsed, before first paint: applies the saved theme
 * (or the OS theme) to <html data-theme>, so there is no light/dark flash.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}})()`;
