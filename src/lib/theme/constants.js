/**
 * Theme constants shared by the inline <head> script (server-rendered string) and the
 * client store. No React imports here: app/layout.js (a Server Component) imports it.
 */

export const THEME_STORAGE_KEY = 'bbew-admin-theme';

/** What the user can choose. 'system' follows prefers-color-scheme. */
export const THEME_PREFERENCES = ['light', 'dark', 'system'];

/**
 * Browser UI colour (<meta name="theme-color">) per resolved theme. Matches --surface (the top bar),
 * the colour of the mobile top bar. Keep in sync with src/app/globals.css.
 */
export const THEME_COLORS = { light: '#ffffff', dark: '#1c1d1b' };

/**
 * Runs synchronously while <head> is parsed, before first paint: reads the saved
 * preference, resolves 'system', and sets data-theme on <html> plus the theme-color
 * meta. Wrapped in try/catch because localStorage can throw (privacy modes).
 * See node_modules/next/dist/docs/app/guides/preventing-flash-before-hydration.md.
 */
export const themeScript = `(function(){try{var p=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(p!=="light"&&p!=="dark")p="system";var t=p==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p;document.documentElement.setAttribute("data-theme",t);var c=${JSON.stringify(THEME_COLORS)},m=document.querySelector('meta[name="theme-color"]');if(!m){m=document.createElement("meta");m.setAttribute("name","theme-color");document.head.appendChild(m)}m.setAttribute("content",c[t])}catch(e){}})()`;
