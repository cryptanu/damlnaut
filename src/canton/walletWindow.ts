// The wallet SDK shows sign-in and approvals in a window named "wallet-popup",
// and opens it only after a few network calls. By then the browser no longer
// links it to the player's click and may block it. So open the window right
// in the click handler; the SDK then finds it by name and reuses it.

const NAME = 'wallet-popup';

// The wallet page learns which site opened it from a message, and waits for
// that message before it shows anything. The SDK only sends it for the first
// ten seconds. A wallet that is still waking loads later than that, so keep
// sending for as long as the window is open. The page ignores repeats.
const walletOrigin = (() => {
  try {
    return new URL(import.meta.env.VITE_DAMLNAUT_WALLET_URL?.trim() ?? '').origin;
  } catch {
    return null;
  }
})();
let announcing: number | undefined;

function announceOpener(win: Window) {
  if (!walletOrigin) return;
  window.clearInterval(announcing);
  announcing = window.setInterval(() => {
    if (win.closed) return window.clearInterval(announcing);
    win.postMessage({ type: 'SPLICE_WALLET_BROADCAST_ORIGIN', origin: window.location.origin }, walletOrigin);
  }, 500);
}

export type WalletWindow = {
  close: () => void;
  /** Reject if the player closes the window and `work` does not finish soon after. */
  guard: <T>(work: Promise<T>, graceMs: number, message: string) => Promise<T>;
};

/** Call synchronously from a click handler. */
export function openWalletWindow(): WalletWindow {
  const win = window.open('', NAME, 'width=420,height=640,screenX=200,screenY=120');
  if (!win) {
    throw new Error('Your browser blocked the wallet window. Allow pop-ups for this site, then try again.');
  }
  try {
    win.document.title = 'Damlnaut wallet';
    win.document.body.innerHTML =
      '<p style="font:16px/1.5 system-ui,sans-serif;color:#16202e;margin:40px 32px">Preparing your transaction…</p>';
  } catch {
    // Already showing the wallet from an earlier step: leave it alone.
  }
  win.focus();
  announceOpener(win);

  return {
    close: () => win.close(),
    guard: (work, graceMs, message) =>
      new Promise((resolve, reject) => {
        let closedAt = 0;
        const timer = window.setInterval(() => {
          if (!win.closed) return;
          closedAt ||= Date.now();
          if (Date.now() - closedAt >= graceMs) {
            window.clearInterval(timer);
            reject(new Error(message));
          }
        }, 300);
        work.then(resolve, reject).finally(() => window.clearInterval(timer));
      }),
  };
}
