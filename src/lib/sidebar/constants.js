/**
 * Desktop sidebar constants shared by the inline <head> script (server-rendered string)
 * and the client store. No React imports here: app/layout.js (a Server Component)
 * imports it.
 */

export const SIDEBAR_STORAGE_KEY = 'bbew-admin-sidebar';

/**
 * Runs before first paint, like the theme script: sets data-sidebar="collapsed" on
 * <html> when the user collapsed the sidebar last time, so the page never paints wide
 * and then jumps. CSS does the rest (--sidebar-w and the `rail:` variant in globals.css).
 */
export const sidebarScript = `(function(){try{if(localStorage.getItem(${JSON.stringify(SIDEBAR_STORAGE_KEY)})==="collapsed")document.documentElement.setAttribute("data-sidebar","collapsed")}catch(e){}})()`;
