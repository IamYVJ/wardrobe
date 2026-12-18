// Installing Wardrobe as an app (PWA).
// Chrome, Edge and Android offer an install prompt we can trigger from a button.
// Safari on iPhone and iPad has no prompt: there it's Share → Add to Home Screen.

let deferred = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());
export const onInstallChange = (fn) => listeners.add(fn);

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();               // show our own button instead of the browser's banner
  deferred = e;
  emit();
});
window.addEventListener('appinstalled', () => { deferred = null; emit(); });

export const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const canPrompt = () => !!deferred;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// What to show: installed | prompt | ios | other
export function installState() {
  if (isInstalled()) return 'installed';
  if (deferred) return 'prompt';
  if (isIOS()) return 'ios';
  return 'other';
}

export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  emit();
  return outcome === 'accepted';
}
