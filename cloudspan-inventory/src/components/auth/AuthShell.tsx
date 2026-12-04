import React from "react";
import { Link } from "react-router-dom";
import { Package, Boxes, ClipboardList, Warehouse } from "lucide-react";
import { ModeToggle } from "@/components/ModeToggle";

interface Props {
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const features = [
  { icon: Boxes, text: "Stock levels, reservations and low-stock alerts" },
  { icon: ClipboardList, text: "Suppliers, purchase orders and goods receiving" },
  { icon: Warehouse, text: "Several warehouses and branches in one place" },
];

/** Shared frame for sign-in, sign-up, password reset, email confirmation and invitations. */
const AuthShell: React.FC<Props> = ({ title, subtitle, children, footer }) => (
  <div className="flex min-h-screen bg-background">
    <div className="auth-panel">
      <Link to="/" className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
          <Package className="h-6 w-6 text-primary-foreground" />
        </div>
        <span className="text-xl font-semibold text-foreground">InventoryOS</span>
      </Link>
      <div className="space-y-6">
        <h1 className="text-5xl font-medium tracking-tight leading-tight text-foreground">
          Your inventory<br /><span className="text-primary">workspace.</span>
        </h1>
        <ul className="space-y-3 text-muted-foreground">
          {features.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-3"><Icon className="h-5 w-5 text-primary" /> {text}</li>
          ))}
        </ul>
      </div>
      <p className="text-sm text-muted-foreground">© {new Date().getFullYear()} InventoryOS</p>
    </div>

    <div className="flex min-w-0 flex-1 items-center justify-center px-4 py-8 sm:p-8">
      <div className="w-full max-w-md rounded-xl border bg-card p-5 sm:p-8 space-y-6 animate-fade-in">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 lg:invisible">
            <Package className="h-6 w-6 text-primary" />
            <span className="font-semibold text-foreground">InventoryOS</span>
          </Link>
          <ModeToggle />
        </div>
        <div className="space-y-1">
          <h2 className="text-2xl font-medium text-foreground">{title}</h2>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {children}
        {footer && <div className="text-center text-sm text-muted-foreground">{footer}</div>}
      </div>
    </div>
  </div>
);

export default AuthShell;
