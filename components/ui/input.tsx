import { Input as InputPrimitive } from "@base-ui/react/input";
import type { ComponentProps } from "react";
import { cn } from "cn";

function Input({
  className,
  type,
  ...props
}: ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(className)}
      {...props}
    />
  );
}

export { Input };
