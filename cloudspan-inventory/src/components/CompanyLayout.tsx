import { ModeToggle } from "@/components/ModeToggle";
import type { PropsWithChildren } from "react";
import { Link, NavLink } from "react-router-dom";
import { Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import AIChatWidget from "@/components/AIChatWidget";

export default function CompanyLayout({ children }: PropsWithChildren) {
  return (
    <div className="landing-page min-h-screen bg-background">
      <nav className="sticky top-0 z-50 border-b border-border/50 bg-background/60 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex min-h-16 flex-wrap gap-3 py-3 items-center justify-between px-4 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary shadow-lg shadow-primary/20">
              <Package className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold text-foreground tracking-tight">InventoryOS</span>
          </Link>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            {[["/about", "About"], ["/pricing", "Pricing"], ["/contact", "Contact"]].map(([to, label]) => (
              <NavLink key={to} to={to} className={({ isActive }) =>
                isActive ? "text-sm font-semibold text-primary underline underline-offset-4" : "text-sm text-muted-foreground hover:text-primary"
              }>{label}</NavLink>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <ModeToggle />
            <Link to="/login">
              <Button variant="ghost" size="sm" className="hidden sm:inline-flex">Sign In</Button>
            </Link>
            <Link to="/signup">
              <Button size="sm" className="rounded-full px-5 shadow-lg shadow-primary/20 hover:shadow-primary/40 transition-shadow">
                Get Started
              </Button>
            </Link>
          </div>
        </div>
      </nav>

      {children}
      <footer className="border-t bg-card py-12">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
                <Package className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="font-bold text-foreground">InventoryOS</span>
            </div>
            <div className="flex items-center gap-6 text-sm text-muted-foreground">
              <Link to="/" className="hover:text-foreground transition-colors">Home</Link>
              <Link to="/pricing" className="hover:text-foreground">Pricing</Link>
              <Link to="/about" className="hover:text-foreground transition-colors">About Us</Link>
              <Link to="/contact" className="hover:text-foreground transition-colors">Contact Us</Link>
            </div>
            <div className="text-xs text-muted-foreground">
              © 2026 InventoryOS. All rights reserved.
            </div>
          </div>
        </div>
      </footer>

      <AIChatWidget />
    </div>
  );
}
