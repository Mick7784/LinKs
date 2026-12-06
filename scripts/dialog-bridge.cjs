'use strict';
// Test helper: lets browser tests answer the administration's own dialogs (StudioDialog)
// with the same handler shape they used for native confirm/alert/prompt dialogs.
const INIT = `(() => {
  if (window.__studioDialogBridge) return;
  window.__studioDialogBridge = true;
  const seen = new WeakSet();
  const check = () => {
    for (const dialog of document.querySelectorAll('dialog.studio-dialog[open]')) {
      if (seen.has(dialog)) continue;
      seen.add(dialog);
      const input = dialog.querySelector('[data-studio-dialog-input]');
      const info = { type: dialog.dataset.studioDialog, message: dialog.querySelector('[data-studio-dialog-message]').textContent, defaultValue: input ? input.value : '' };
      window.__studioDialog(info).then(answer => {
        if (answer.accept) {
          if (input && answer.text !== undefined) input.value = answer.text;
          dialog.querySelector('[data-studio-dialog-accept]').click();
        } else (dialog.querySelector('[data-studio-dialog-cancel]') || dialog.querySelector('[data-studio-dialog-accept]')).click();
      });
    }
  };
  new MutationObserver(check).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
})()`;

const bridges = new WeakMap();

function bridgeOf(page) {
  if (bridges.has(page)) return bridges.get(page);
  const handlers = [];
  const bridge = { handlers };
  bridges.set(page, bridge);
  // Setup commands are queued on the page's channel before any later click, so no dialog is missed.
  (async () => {
    await page.exposeFunction('__studioDialog', async info => {
      let answer = { accept: false };
      const dialog = {
        type: () => info.type,
        message: () => info.message,
        defaultValue: () => info.defaultValue,
        page: () => page,
        accept: async text => { answer = { accept: true, text }; },
        dismiss: async () => { answer = { accept: false }; },
      };
      for (const entry of [...handlers]) {
        if (entry.once) handlers.splice(handlers.indexOf(entry), 1);
        await entry.fn(dialog);
      }
      return answer;
    });
    await page.addInitScript(INIT);
    await page.evaluate(INIT).catch(() => {});
  })().catch(() => {});
  return bridge;
}

// Same as page.on('dialog', fn) / page.once('dialog', fn), for native and StudioDialog dialogs.
function onDialog(page, fn) {
  page.on('dialog', fn);
  bridgeOf(page).handlers.push({ fn, once: false });
}
function onceDialog(page, fn) {
  page.once('dialog', fn);
  bridgeOf(page).handlers.push({ fn, once: true });
}

module.exports = { onDialog, onceDialog };
