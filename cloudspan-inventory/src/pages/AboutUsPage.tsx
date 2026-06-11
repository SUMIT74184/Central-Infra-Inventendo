import React from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Package, ArrowRight, Target, Users, Zap, Globe, Heart } from "lucide-react";
import AIChatWidget from "@/components/AIChatWidget";
import { ModeToggle } from "@/components/ModeToggle";

const AboutUsPage: React.FC = () => {
  return (
    <div className="min-h-screen bg-background">
      {/* Navigation */}
      <nav className="sticky top-0 z-50 border-b border-border/50 bg-background/60 backdrop-blur-xl supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto flex h-16 items-center justify-between px-4 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary shadow-lg shadow-primary/20">
              <Package className="h-5 w-5 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold text-foreground tracking-tight">InventoryOS</span>
          </Link>
          <div className="hidden md:flex items-center gap-8">
            <Link to="/about" className="text-sm font-medium text-foreground transition-colors">About Us</Link>
            <Link to="/contact" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Contact Us</Link>
            <Link to="/#pricing" className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors">Pricing</Link>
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

      {/* Hero Section */}
      <section className="relative overflow-hidden py-24 lg:py-32">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-background to-background" />
        <div className="container mx-auto px-4 lg:px-8 relative">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="text-4xl lg:text-6xl font-bold text-foreground leading-tight tracking-tighter">
              Redefining How Businesses <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-info">Move Forward</span>
            </h1>
            <p className="mt-6 text-xl text-muted-foreground leading-relaxed">
              We built InventoryOS to bridge the gap between complex supply chain demands and elegant, developer-friendly software. Our mission is to make enterprise inventory infrastructure accessible to everyone.
            </p>
          </div>
        </div>
      </section>

      {/* Bento Grid Values */}
      <section className="py-20 lg:py-28 relative">
        <div className="container mx-auto px-4 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl font-bold tracking-tight text-foreground">Our Core Values</h2>
            <p className="mt-4 text-muted-foreground">The principles that guide our product and our people.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto">
            {/* Value 1 */}
            <div className="md:col-span-2 group relative overflow-hidden rounded-3xl border bg-card/50 p-8 hover:bg-card/80 transition-all duration-300">
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <Target className="h-10 w-10 text-primary mb-6" />
              <h3 className="text-2xl font-semibold text-foreground mb-3">Customer First</h3>
              <p className="text-muted-foreground leading-relaxed">
                We believe in solving real problems. Every feature we build, every line of code we write, is dedicated to making our customers' operations smoother, faster, and more reliable.
              </p>
            </div>
            {/* Value 2 */}
            <div className="md:col-span-1 group relative overflow-hidden rounded-3xl border bg-card/50 p-8 hover:bg-card/80 transition-all duration-300">
              <div className="absolute inset-0 bg-gradient-to-br from-info/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <Zap className="h-10 w-10 text-info mb-6" />
              <h3 className="text-2xl font-semibold text-foreground mb-3">Speed</h3>
              <p className="text-muted-foreground leading-relaxed">
                We move fast and build things that are even faster. Performance isn't an afterthought; it's a core feature.
              </p>
            </div>
            {/* Value 3 */}
            <div className="md:col-span-1 group relative overflow-hidden rounded-3xl border bg-card/50 p-8 hover:bg-card/80 transition-all duration-300">
              <div className="absolute inset-0 bg-gradient-to-br from-success/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <Users className="h-10 w-10 text-success mb-6" />
              <h3 className="text-2xl font-semibold text-foreground mb-3">Community</h3>
              <p className="text-muted-foreground leading-relaxed">
                We are building more than a product. We are fostering a community of developers, operators, and creators.
              </p>
            </div>
            {/* Value 4 */}
            <div className="md:col-span-2 group relative overflow-hidden rounded-3xl border bg-card/50 p-8 hover:bg-card/80 transition-all duration-300">
              <div className="absolute inset-0 bg-gradient-to-br from-warning/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
              <Globe className="h-10 w-10 text-warning mb-6" />
              <h3 className="text-2xl font-semibold text-foreground mb-3">Global Scale</h3>
              <p className="text-muted-foreground leading-relaxed">
                From local warehouses to international distribution centers, our architecture is designed to handle global scale with absolute data integrity and low latency.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Team CTA */}
      <section className="py-24 border-t border-border/50 bg-secondary/30">
        <div className="container mx-auto px-4 text-center">
          <Heart className="h-12 w-12 text-destructive mx-auto mb-6 animate-pulse" />
          <h2 className="text-3xl font-bold tracking-tight text-foreground">Join Our Journey</h2>
          <p className="mt-4 text-muted-foreground max-w-xl mx-auto">
            We're always looking for passionate individuals to join our team. Help us shape the future of inventory management.
          </p>
          <div className="mt-8 flex justify-center">
            <Button size="lg" className="rounded-full px-8">View Open Roles <ArrowRight className="ml-2 h-4 w-4" /></Button>
          </div>
        </div>
      </section>

      {/* Footer */}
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
              <Link to="/about" className="text-foreground transition-colors">About Us</Link>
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
};

export default AboutUsPage;
