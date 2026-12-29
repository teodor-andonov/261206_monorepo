// Adapted from the monorepo shadcn Base UI button with local CSS variants.
import { Button as Primitive } from "@base-ui/react/button";
import { cva } from "class-variance-authority";
const variants = cva("btn", {
  variants: { active: { true: "on", false: "" } },
});
export function Button({
  active = false,
  ...props
}: Primitive.Props & { active?: boolean }) {
  return (
    <Primitive data-slot="button" className={variants({ active })} {...props} />
  );
}
