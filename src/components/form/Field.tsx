import { cn } from "cn";

/**
 * Form field wrapper for React Hook Form (or plain inputs): label, control, hint, error.
 *
 *   const { register, formState: { errors } } = useForm({ resolver: zodResolver(Schema) });
 *   <Field id="name" label="Scenario name" error={errors.name?.message}>
 *     <Input id="name" {...register("name")} {...fieldAria("name", errors.name?.message, true)} />
 *   </Field>
 */
export function Field({
  id,
  label,
  hint,
  error,
  required = false,
  className,
  children,
}: {
  /** The control's id: wires the label, hint and error. */
  id: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="flex items-center gap-1 text-xs font-medium text-ink">
        {label}
        {required ? <span className="text-steel">(required)</span> : null}
      </label>
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs leading-4 text-steel">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs leading-4 font-medium text-crimson">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** aria attributes for the control inside a <Field>. */
export function fieldAria(id: string, error?: string | null, hasHint = false): { "aria-invalid": boolean; "aria-describedby": string | undefined } {
  return { "aria-invalid": Boolean(error), "aria-describedby": error ? `${id}-error` : hasHint ? `${id}-hint` : undefined };
}
