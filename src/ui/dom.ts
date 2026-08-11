/**
 * The one element builder the views share.
 *
 * Scenes, explainer pages and the mirror panel all build detached elements the
 * same way — a tag, an optional class, optional text through `textContent` and
 * never `innerHTML`. Three byte-identical copies of this helper had grown across
 * `scene.ts`, `explainer.ts` and `panel.ts`; the convention is the same, so it
 * is stated once.
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

/** The slice of `Storage` the UI persists preferences through; injectable in tests. */
export type PreferenceStorage = Pick<Storage, 'getItem' | 'setItem'>

/** `localStorage` throws in some privacy modes; a preference is not worth a crash. */
export function safeStorage(): PreferenceStorage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}
