export type Child = Node | string | number | null | undefined | false | readonly Child[];
type Props = Readonly<Record<string, string | number | boolean | null | undefined | ((event: globalThis.Event) => unknown)>>;

/**
 * The only way in which this app makes elements. Text is always added as text, so an address or
 * saved progress can't become markup. The security policy makes the browser refuse the other ways.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === "function") element.addEventListener(name, value);
    else element.setAttribute(name, value === true ? "" : String(value));
  }
  append(element, children);
  return element;
}
function append(parent: Element, children: readonly Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child as readonly Child[]);
    else parent.append(child instanceof Node ? child : String(child));
  }
}
export const panel = (title: string, ...children: Child[]): HTMLElement => h("section", { class: "panel" }, h("h2", {}, title), children);
export const announce = (text: string): void => { document.getElementById("announce")!.textContent = text; };
