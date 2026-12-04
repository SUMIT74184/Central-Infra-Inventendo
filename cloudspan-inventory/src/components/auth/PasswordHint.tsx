import React from "react";
import { Check } from "lucide-react";
import { passwordProblems, type AuthOptions } from "@/hooks/useAccount";

/** Shows the installation's password rules, ticking them off as the person types. */
const PasswordHint: React.FC<{ password: string; options?: AuthOptions }> = ({ password, options }) => {
  const min = options?.passwordMinLength ?? 8;
  const rules = [`at least ${min} characters`];
  if (options?.passwordRequireComplexity) rules.push("upper- and lower-case letters", "a number", "a symbol");
  const problems = passwordProblems(password, options);
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {rules.map((rule) => {
        const ok = password.length > 0 && !problems.includes(rule);
        return (
          <li key={rule} className={`flex items-center gap-1 ${ok ? "text-success" : ""}`}>
            <Check className={`h-3 w-3 ${ok ? "" : "opacity-30"}`} /> {rule}
          </li>
        );
      })}
    </ul>
  );
};

export default PasswordHint;
