/** Shared desktop, Big Picture and splash lettering. */
export const productName = "CartSlot";

export function CartSlotBrand() {
  return <>
    <img src="/cartslot.svg" className="brand-mark" alt="" draggable={false} />
    <span className="brand-name">{productName}</span>
  </>;
}
