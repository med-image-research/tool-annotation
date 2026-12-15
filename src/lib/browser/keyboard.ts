/** Share shortcut boundaries between the workstation and image viewport. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement &&
      !['checkbox', 'radio'].includes(target.type))
  );
}

export function blocksWorkstationShortcut(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.isComposing || event.keyCode === 229)
    return true;
  if (document.querySelector('dialog:modal')) return true;
  if (
    event.target instanceof Element &&
    event.target.closest('[data-workstation-overlay]')
  )
    return true;
  return isTextEntryTarget(event.target);
}

export function isNativeKeyboardControl(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(
      target.closest(
        'button, a[href], input, textarea, select, [contenteditable]'
      )
    )
  );
}
