/** Shared desktop, Big Picture and splash lettering. */
const prefix = "Cart";
const suffix = "Slotter";
export const productName = prefix + suffix;

export function LauncherBrand() {
  return <>
    <img src="/cartslot.svg" className="brand-mark" alt="" draggable={false} />
    <span className="brand-name">{prefix}<span className="brand-accent">{suffix}</span></span>
  </>;
}
