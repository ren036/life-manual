import { useLayoutEffect, useState, type KeyboardEvent } from 'react';

type Field = HTMLInputElement | HTMLTextAreaElement;

function typingFields(root: HTMLElement) {
  return Array.from(root.querySelectorAll<Field>('input, textarea')).filter(
    (field) =>
      (field instanceof HTMLTextAreaElement ||
        ['text', 'password', 'tel', 'url', 'email', 'number'].includes(field.type)) &&
      !field.matches(':disabled, [readonly], [role="combobox"]') &&
      !field.closest('[inert]') &&
      field.getClientRects().length > 0,
  );
}

// Enter accepts an IME candidate or a newline first. Never submit a partially
// completed mobile form as a side effect of advancing to the next field.
export function advanceOnEnter(event: KeyboardEvent<HTMLElement>) {
  const field = event.target;
  if (
    event.defaultPrevented ||
    event.key !== 'Enter' ||
    event.nativeEvent.isComposing ||
    event.nativeEvent.keyCode === 229 ||
    !(field instanceof HTMLInputElement)
  )
    return;
  const fields = typingFields(event.currentTarget);
  const index = fields.indexOf(field);
  if (index < 0) return;
  const next = fields[index + 1];
  if (!next && !event.currentTarget.closest('.editor-sheet')) return;
  event.preventDefault();
  if (next) next.focus({ preventScroll: !!field.closest('.editor-sheet') });
  else field.blur();
}

function viewportSize() {
  const visual = window.visualViewport;
  return {
    height: Math.round(visual?.height ?? window.innerHeight),
    top: Math.round(visual?.offsetTop ?? 0),
  };
}

// The create/unlock screen scrolls with the document rather than inside a drawer.
// Leave enough space below the form for the last field to clear a floating keyboard.
export function keepFormVisible(form: HTMLFormElement | null) {
  const visual = window.visualViewport;
  if (!form || !visual) return;
  let frame = 0;
  function update() {
    if (!form || !visual) return;
    const covered = window.innerHeight - visual.height;
    const keyboard = visual.scale === 1 && covered > 96;
    form.style.marginBottom = keyboard ? covered + 'px' : '';
    const field = document.activeElement;
    if (!keyboard || !(field instanceof HTMLInputElement) || !form.contains(field)) return;
    const fields = typingFields(form);
    const index = fields.indexOf(field);
    if (index < 0) return;
    const top =
      Math.max(
        visual.offsetTop,
        document.querySelector('.app-topbar')?.getBoundingClientRect().bottom ?? 0,
      ) + 12;
    const bottom = visual.offsetTop + visual.height - 14;
    const bounds = field.getBoundingClientRect();
    const start = field.labels?.[0]?.getBoundingClientRect().top ?? bounds.top;
    // Keep the next field or the final action in view when there is room.
    const following = fields[index + 1] ?? form.querySelector('button[type="submit"]');
    const end = following?.getBoundingClientRect().bottom ?? bounds.bottom;
    const target = end - start <= bottom - top ? end : bounds.bottom;
    if (target > bottom) window.scrollBy(0, target - bottom);
    else if (start < top && bounds.bottom - start <= bottom - top) window.scrollBy(0, start - top);
  }
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  };
  form.addEventListener('focusin', schedule);
  visual.addEventListener('resize', schedule);
  return () => {
    cancelAnimationFrame(frame);
    form.removeEventListener('focusin', schedule);
    visual.removeEventListener('resize', schedule);
    form.style.marginBottom = '';
  };
}

export function useEditorKeyboard() {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState(() => ({ ...viewportSize(), keyboard: false }));
  const [navigation, setNavigation] = useState<{ field?: Field; previous?: Field; next?: Field }>(
    {},
  );
  const { field } = navigation;

  useLayoutEffect(() => {
    const scroll = root?.querySelector<HTMLElement>('.editor-sheet__scroll');
    if (!root || !scroll) return;
    const visual = window.visualViewport;
    let baseline = window.innerHeight;
    let width = window.innerWidth;
    let frame = 0;
    const update = () => {
      const { height, top } = viewportSize();
      if (width !== window.innerWidth) {
        width = window.innerWidth;
        baseline = window.innerHeight;
      }
      // Some browsers resize the layout, others only pan/shrink the visual viewport.
      baseline = Math.max(baseline, window.innerHeight);
      const keyboard =
        (visual?.scale ?? 1) === 1 &&
        baseline - height > 96 &&
        (window.innerHeight - height > 96 || root.contains(document.activeElement));
      setViewport((prev) =>
        prev.height === height && prev.top === top && prev.keyboard === keyboard
          ? prev
          : { height, top, keyboard },
      );
    };
    const onFocus = () => {
      const active = document.activeElement;
      const fields = typingFields(scroll);
      const index = fields.findIndex((item) => item === active);
      const current = fields[index];
      setNavigation(
        current ? { field: current, previous: fields[index - 1], next: fields[index + 1] } : {},
      );
      if (current instanceof HTMLInputElement) {
        current.enterKeyHint = current === fields.at(-1) ? 'done' : 'next';
      }
      update();
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    onFocus();
    root.addEventListener('focusin', onFocus);
    root.addEventListener('focusout', schedule);
    window.addEventListener('resize', schedule);
    visual?.addEventListener('resize', schedule);
    visual?.addEventListener('scroll', schedule);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('focusin', onFocus);
      root.removeEventListener('focusout', schedule);
      window.removeEventListener('resize', schedule);
      visual?.removeEventListener('resize', schedule);
      visual?.removeEventListener('scroll', schedule);
    };
  }, [root]);

  useLayoutEffect(() => {
    const scroll = field?.closest<HTMLElement>('.editor-sheet__scroll');
    if (!field || !scroll) return;
    // Only move this sheet's scroll area. Scrolling the document as well would
    // fight Safari's own viewport panning and shift the page behind the sheet.
    const reveal = () => {
      if (document.activeElement !== field) return;
      const bounds = scroll.getBoundingClientRect();
      const rect = field.getBoundingClientRect();
      const label = field.labels?.[0]?.getBoundingClientRect();
      const top = label && rect.bottom - label.top <= bounds.height - 20 ? label.top : rect.top;
      if (rect.bottom > bounds.bottom - 10) scroll.scrollTop += rect.bottom - bounds.bottom + 10;
      else if (top < bounds.top + 10) scroll.scrollTop += top - bounds.top - 10;
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(scroll);
    observer.observe(field);
    reveal();
    return () => observer.disconnect();
  }, [field, viewport]);

  return { setRoot, viewport, ...navigation };
}
