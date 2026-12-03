import React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Mail, MapPin, Phone, Send } from "lucide-react";
import CompanyLayout from "@/components/CompanyLayout";

const ContactUsPage: React.FC = () => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // In a real app, this would send the message to an API
  };

  return (
    <CompanyLayout>

      {/* Main Content */}
      <main className="py-20 lg:py-28 relative overflow-hidden">
        
        <div className="container mx-auto px-4 lg:px-8 relative">
          <div className="max-w-5xl mx-auto mb-12">
            <h1 className="text-4xl lg:text-6xl font-medium text-foreground tracking-tight">Contact us</h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">
              Have questions about pricing, features, or want to see a demo? Our team is here to help you build the perfect inventory solution.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 max-w-5xl mx-auto items-start">
            
            {/* Contact Form */}
            <div className="bg-card border rounded-xl p-6 sm:p-8">
              <h2 className="text-2xl font-semibold text-foreground mb-6">Send us a message</h2>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">First Name</label>
                    <Input placeholder="John" className="bg-background" required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-foreground">Last Name</label>
                    <Input placeholder="Doe" className="bg-background" required />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Email Address</label>
                  <Input type="email" placeholder="john@example.com" className="bg-background" required />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Subject</label>
                  <Input placeholder="How can we help?" className="bg-background" required />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium text-foreground">Message</label>
                  <Textarea placeholder="Tell us more about your inquiry..." className="min-h-[120px] bg-background" required />
                </div>
                <Button type="submit" className="w-full rounded-xl" size="lg">
                  Send Message <Send className="ml-2 h-4 w-4" />
                </Button>
              </form>
            </div>

            {/* Contact Info */}
            <div className="space-y-8">
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-8">
                <h3 className="text-xl font-semibold text-foreground mb-6">Contact Information</h3>
                <div className="space-y-6">
                  <div className="flex items-start gap-4">
                    <div className="bg-background rounded-full p-3 shadow-sm">
                      <Mail className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-muted-foreground">Email</h4>
                      <p className="text-base text-foreground font-medium mt-1">support@inventoryos.com</p>
                      <p className="text-base text-foreground font-medium">sales@inventoryos.com</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="bg-background rounded-full p-3 shadow-sm">
                      <Phone className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-muted-foreground">Phone</h4>
                      <p className="text-base text-foreground font-medium mt-1">+1 (800) 123-4567</p>
                      <p className="text-sm text-muted-foreground mt-0.5">Mon-Fri, 9am-6pm EST</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-4">
                    <div className="bg-background rounded-full p-3 shadow-sm">
                      <MapPin className="h-6 w-6 text-primary" />
                    </div>
                    <div>
                      <h4 className="text-sm font-medium text-muted-foreground">Office</h4>
                      <p className="text-base text-foreground font-medium mt-1">123 Tech Boulevard, Suite 400</p>
                      <p className="text-base text-foreground font-medium">San Francisco, CA 94105</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
          </div>
        </div>
      </main>

    </CompanyLayout>
  );
};

export default ContactUsPage;
