import React, { useEffect, useState } from "react";
import { 
  Building2, 
  Search, 
  MoreHorizontal, 
  Plus, 
  Trash2, 
  Edit2, 
  ShieldAlert, 
  Award, 
  Database, 
  HardDrive, 
  Users, 
  Check, 
  X, 
  Ban, 
  Loader2, 
  Sparkles,
  Info
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle 
} from "@/components/ui/dialog";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import apiClient from "@/api/client";

interface Tenant {
  id: number;
  tenantCode: string;
  tenantName: string;
  description: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED" | "PENDING_ACTIVATION";
  subscriptionTier: "BASIC" | "STANDARD" | "PREMIUM" | "ENTERPRISE";
  maxUsers: number;
  maxStorageGb: number;
  apiRateLimit: number;
  isTrial: boolean;
  createdAt: string;
  updatedAt: string;
  subscriptionStartDate: string;
  subscriptionEndDate: string;
  metadata?: string;
}

const AdminTenantsPage: React.FC = () => {
  const { toast } = useToast();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  
  // Forms state
  const [newTenantForm, setNewTenantForm] = useState({
    tenantCode: "",
    tenantName: "",
    description: "",
    contactEmail: "",
    contactPassword: "",
    contactPhone: "",
    address: "",
    subscriptionTier: "BASIC",
    maxUsers: 10,
    maxStorageGb: 100,
    apiRateLimit: 1000,
    isTrial: false,
  });
  
  const [editTenantForm, setEditTenantForm] = useState({
    tenantName: "",
    description: "",
    contactEmail: "",
    contactPhone: "",
    address: "",
    maxUsers: 10,
    maxStorageGb: 100,
    apiRateLimit: 1000,
  });
  
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchTenants = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/api/v1/tenants");
      setTenants(res.data || []);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error fetching tenants",
        description: err.response?.data?.message || err.message || "Failed to load tenants list.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTenants();
  }, []);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenantForm.tenantCode || !newTenantForm.tenantName || !newTenantForm.contactEmail) {
      toast({
        variant: "destructive",
        title: "Validation Error",
        description: "Tenant Code, Name, and Email are required.",
      });
      return;
    }
    
    // Code validation
    const codeRegex = /^[a-z0-9-]+$/;
    if (!codeRegex.test(newTenantForm.tenantCode)) {
      toast({
        variant: "destructive",
        title: "Validation Error",
        description: "Tenant code must contain only lowercase letters, numbers, and hyphens.",
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiClient.post("/api/v1/tenants", {
        tenantCode: newTenantForm.tenantCode,
        tenantName: newTenantForm.tenantName,
        description: newTenantForm.description,
        contactEmail: newTenantForm.contactEmail,
        contactPhone: newTenantForm.contactPhone,
        address: newTenantForm.address,
        subscriptionTier: newTenantForm.subscriptionTier,
        maxUsers: newTenantForm.maxUsers,
        maxStorageGb: newTenantForm.maxStorageGb,
        apiRateLimit: newTenantForm.apiRateLimit,
        isTrial: newTenantForm.isTrial
      });
      const createdTenant = res.data;

      // Automatically register the default user for the new tenant partition if password was provided
      if (newTenantForm.contactPassword) {
        try {
          await apiClient.post("/api/auth/users", {
            firstName: "Tenant",
            lastName: "Admin",
            email: newTenantForm.contactEmail,
            password: newTenantForm.contactPassword,
            tenantId: createdTenant.tenantCode,
            roles: ["STAFF"],
          });
          toast({
            title: "Tenant & User provisioned",
            description: `Successfully registered tenant ${createdTenant.tenantName} and default user account ${newTenantForm.contactEmail}.`,
          });
        } catch (authErr: any) {
          toast({
            variant: "destructive",
            title: "Tenant created, but user registration failed",
            description: authErr.response?.data?.message || authErr.message || "Failed to create default user account.",
          });
        }
      } else {
        toast({
          title: "Tenant created",
          description: `Successfully registered organization: ${newTenantForm.tenantName}.`,
        });
      }
      
      setShowAddModal(false);
      setNewTenantForm({
        tenantCode: "",
        tenantName: "",
        description: "",
        contactEmail: "",
        contactPassword: "",
        contactPhone: "",
        address: "",
        subscriptionTier: "BASIC",
        maxUsers: 10,
        maxStorageGb: 100,
        apiRateLimit: 1000,
        isTrial: false,
      });
      fetchTenants();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to create tenant",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTenant) return;
    
    setIsSubmitting(true);
    try {
      await apiClient.put(`/api/v1/tenants/${selectedTenant.tenantCode}`, editTenantForm);
      toast({
        title: "Tenant updated",
        description: `Successfully saved changes for ${selectedTenant.tenantName}.`,
      });
      setShowEditModal(false);
      setSelectedTenant(null);
      fetchTenants();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to update tenant",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (tenantCode: string, status: string) => {
    try {
      await apiClient.patch(`/api/v1/tenants/${tenantCode}/status`, null, {
        params: { status }
      });
      toast({
        title: "Status updated",
        description: `Tenant status changed to ${status}.`,
      });
      fetchTenants();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to change status",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    }
  };

  const handleUpgradeSubscription = async (tenantCode: string, tier: string) => {
    try {
      await apiClient.patch(`/api/v1/tenants/${tenantCode}/subscription`, null, {
        params: { tier }
      });
      toast({
        title: "Subscription upgraded",
        description: `Subscription tier successfully upgraded to ${tier}.`,
      });
      fetchTenants();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to upgrade subscription",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    }
  };

  const handleDeleteTenant = async (tenantCode: string) => {
    if (!confirm("Are you sure you want to deactivate this tenant? This will set status to INACTIVE.")) return;
    try {
      await apiClient.delete(`/api/v1/tenants/${tenantCode}`);
      toast({
        title: "Tenant deactivated",
        description: "Tenant status successfully set to INACTIVE.",
      });
      fetchTenants();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to deactivate tenant",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    }
  };

  const openEditModal = (tenant: Tenant) => {
    setSelectedTenant(tenant);
    setEditTenantForm({
      tenantName: tenant.tenantName,
      description: tenant.description || "",
      contactEmail: tenant.contactEmail,
      contactPhone: tenant.contactPhone || "",
      address: tenant.address || "",
      maxUsers: tenant.maxUsers,
      maxStorageGb: tenant.maxStorageGb,
      apiRateLimit: tenant.apiRateLimit,
    });
    setShowEditModal(true);
  };

  // Filter tenants based on search query
  const filteredTenants = tenants.filter((t) => {
    const name = t.tenantName.toLowerCase();
    const code = t.tenantCode.toLowerCase();
    const email = t.contactEmail.toLowerCase();
    const query = searchQuery.toLowerCase();
    return name.includes(query) || code.includes(query) || email.includes(query);
  });

  // Calculate statistics
  const totalTenantsCount = tenants.length;
  const activeTenantsCount = tenants.filter((t) => t.status === "ACTIVE").length;
  const totalAllocatedUsers = tenants.reduce((acc, t) => acc + (t.maxUsers || 0), 0);
  const totalAllocatedStorage = tenants.reduce((acc, t) => acc + (t.maxStorageGb || 0), 0);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return <Badge className="bg-success/10 text-success border-success/20">Active</Badge>;
      case "PENDING_ACTIVATION":
        return <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20">Pending</Badge>;
      case "SUSPENDED":
        return <Badge className="bg-destructive/10 text-destructive border-destructive/20">Suspended</Badge>;
      default:
        return <Badge className="bg-slate-500/10 text-slate-500 border-slate-500/20">Inactive</Badge>;
    }
  };

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case "ENTERPRISE":
        return <Badge className="bg-purple-500/10 text-purple-500 border-purple-500/20 font-bold"><Sparkles className="h-3 w-3 mr-1" /> Enterprise</Badge>;
      case "PREMIUM":
        return <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20 font-semibold"><Award className="h-3 w-3 mr-1" /> Premium</Badge>;
      case "STANDARD":
        return <Badge className="bg-teal-500/10 text-teal-500 border-teal-500/20">Standard</Badge>;
      default:
        return <Badge className="bg-slate-500/10 text-slate-500 border-slate-500/20">Basic</Badge>;
    }
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Building2 className="h-6 w-6" /> Tenants Management
          </h1>
          <p className="text-sm text-muted-foreground">{totalTenantsCount} registered tenants in the system</p>
        </div>
        <Button onClick={() => setShowAddModal(true)} className="flex items-center gap-1.5 self-start sm:self-auto">
          <Plus className="h-4 w-4" /> Add Tenant
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-card/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Tenants</CardTitle>
            <Building2 className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalTenantsCount}</div>
            <p className="text-xs text-muted-foreground">{activeTenantsCount} currently active</p>
          </CardContent>
        </Card>
        <Card className="bg-card/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Allocated Staff Seats</CardTitle>
            <Users className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalAllocatedUsers}</div>
            <p className="text-xs text-muted-foreground">Across all organizations</p>
          </CardContent>
        </Card>
        <Card className="bg-card/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Allocated Storage</CardTitle>
            <HardDrive className="h-4 w-4 text-info" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalAllocatedStorage} GB</div>
            <p className="text-xs text-muted-foreground">Total cloud volume limit</p>
          </CardContent>
        </Card>
        <Card className="bg-card/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Gateway Limit</CardTitle>
            <Database className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">API Gateway</div>
            <p className="text-xs text-muted-foreground">Dynamic schema isolation</p>
          </CardContent>
        </Card>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input 
          placeholder="Search by tenant code, name, or email..." 
          className="pl-9 bg-card"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 space-y-2">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading tenants list...</p>
        </div>
      ) : filteredTenants.length === 0 ? (
        <div className="text-center py-12 border rounded-lg bg-card/50">
          <Building2 className="h-12 w-12 mx-auto text-muted-foreground opacity-50 mb-3" />
          <p className="font-semibold">No tenants found</p>
          <p className="text-sm text-muted-foreground mt-1">Try modifying your search or add a new tenant.</p>
        </div>
      ) : (
        <div className="bg-card rounded-lg border shadow-card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Tenant Name</th>
                <th>Plan</th>
                <th>Max Users</th>
                <th>Max Storage</th>
                <th>Status</th>
                <th>Created At</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredTenants.map((t) => (
                <tr key={t.id}>
                  <td className="font-mono text-xs font-semibold">{t.tenantCode}</td>
                  <td className="font-medium">{t.tenantName}</td>
                  <td>{getTierBadge(t.subscriptionTier)}</td>
                  <td>{t.maxUsers} seats</td>
                  <td>{t.maxStorageGb} GB</td>
                  <td>{getStatusBadge(t.status)}</td>
                  <td className="text-muted-foreground text-sm">
                    {new Date(t.createdAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric'
                    })}
                  </td>
                  <td>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        <DropdownMenuItem onClick={() => openEditModal(t)} className="flex items-center gap-2 cursor-pointer">
                          <Edit2 className="h-3.5 w-3.5" /> Edit Details
                        </DropdownMenuItem>
                        
                        {/* Status update options */}
                        {t.status !== "ACTIVE" && (
                          <DropdownMenuItem onClick={() => handleStatusChange(t.tenantCode, "ACTIVE")} className="flex items-center gap-2 cursor-pointer text-success focus:text-success">
                            <Check className="h-3.5 w-3.5" /> Activate Tenant
                          </DropdownMenuItem>
                        )}
                        {t.status !== "SUSPENDED" && (
                          <DropdownMenuItem onClick={() => handleStatusChange(t.tenantCode, "SUSPENDED")} className="flex items-center gap-2 cursor-pointer text-warning focus:text-warning">
                            <Ban className="h-3.5 w-3.5" /> Suspend Tenant
                          </DropdownMenuItem>
                        )}

                        {/* Subscription Tier upgrades */}
                        <DropdownMenuItem onClick={() => handleUpgradeSubscription(t.tenantCode, "STANDARD")} className="flex items-center gap-2 cursor-pointer">
                          <Award className="h-3.5 w-3.5 text-teal-500" /> Tier: Standard
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleUpgradeSubscription(t.tenantCode, "PREMIUM")} className="flex items-center gap-2 cursor-pointer">
                          <Award className="h-3.5 w-3.5 text-blue-500" /> Tier: Premium
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleUpgradeSubscription(t.tenantCode, "ENTERPRISE")} className="flex items-center gap-2 cursor-pointer">
                          <Sparkles className="h-3.5 w-3.5 text-purple-500" /> Tier: Enterprise
                        </DropdownMenuItem>

                        <DropdownMenuItem onClick={() => handleDeleteTenant(t.tenantCode)} className="flex items-center gap-2 text-destructive focus:text-destructive cursor-pointer">
                          <Trash2 className="h-3.5 w-3.5" /> Deactivate Tenant
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Tenant Modal */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Add New Tenant</DialogTitle>
            <DialogDescription>
              Register a new organization on the platform with schema isolation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTenant} className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="tenantCode">Tenant Code (Unique ID)</Label>
                <Input 
                  id="tenantCode" 
                  placeholder="e.g. acme-corp" 
                  value={newTenantForm.tenantCode}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, tenantCode: e.target.value.toLowerCase() })}
                  required
                />
                <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                  <Info className="h-3 w-3" /> Lowercase, numbers, hyphens
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tenantName">Tenant Display Name</Label>
                <Input 
                  id="tenantName" 
                  placeholder="Acme Corporation" 
                  value={newTenantForm.tenantName}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, tenantName: e.target.value })}
                  required
                />
              </div>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="contactEmail">Contact Email</Label>
                <Input 
                  id="contactEmail" 
                  type="email" 
                  placeholder="admin@acme.com" 
                  value={newTenantForm.contactEmail}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, contactEmail: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contactPassword">Allocate Password</Label>
                <Input 
                  id="contactPassword" 
                  type="password" 
                  placeholder="••••••••" 
                  value={newTenantForm.contactPassword}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, contactPassword: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="contactPhone">Contact Phone</Label>
                <Input 
                  id="contactPhone" 
                  placeholder="+1234567890" 
                  value={newTenantForm.contactPhone}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, contactPhone: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="subscriptionTier">Subscription Tier</Label>
                <select
                  id="subscriptionTier"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  value={newTenantForm.subscriptionTier}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, subscriptionTier: e.target.value })}
                >
                  <option value="BASIC">BASIC (Free Tier)</option>
                  <option value="STANDARD">STANDARD</option>
                  <option value="PREMIUM">PREMIUM (Direct Allocation)</option>
                  <option value="ENTERPRISE">ENTERPRISE</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Office Address</Label>
              <Input 
                id="address" 
                placeholder="123 Main St, New York" 
                value={newTenantForm.address}
                onChange={(e) => setNewTenantForm({ ...newTenantForm, address: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Input 
                id="description" 
                placeholder="Enterprise retail logistics team" 
                value={newTenantForm.description}
                onChange={(e) => setNewTenantForm({ ...newTenantForm, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="maxUsers">Max Seats</Label>
                <Input 
                  id="maxUsers" 
                  type="number"
                  value={newTenantForm.maxUsers}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, maxUsers: parseInt(e.target.value) || 1 })}
                  min={1}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="maxStorage">Storage (GB)</Label>
                <Input 
                  id="maxStorage" 
                  type="number"
                  value={newTenantForm.maxStorageGb}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, maxStorageGb: parseInt(e.target.value) || 1 })}
                  min={1}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="apiLimit">API Limit</Label>
                <Input 
                  id="apiLimit" 
                  type="number"
                  value={newTenantForm.apiRateLimit}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, apiRateLimit: parseInt(e.target.value) || 100 })}
                  min={100}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className="space-y-2">
                <Label htmlFor="tier">Subscription Tier</Label>
                <select
                  id="tier"
                  value={newTenantForm.subscriptionTier}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, subscriptionTier: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="BASIC">Basic</option>
                  <option value="STANDARD">Standard</option>
                  <option value="PREMIUM">Premium</option>
                  <option value="ENTERPRISE">Enterprise</option>
                </select>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30 h-10 self-end">
                <Label className="text-sm font-medium cursor-pointer" htmlFor="isTrial">Start as Trial</Label>
                <input 
                  id="isTrial"
                  type="checkbox"
                  checked={newTenantForm.isTrial}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, isTrial: e.target.checked })}
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary cursor-pointer"
                />
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setShowAddModal(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Create Organization
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Tenant Modal */}
      <Dialog open={showEditModal} onOpenChange={setShowEditModal}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Edit Organization Details</DialogTitle>
            <DialogDescription>
              Update organization properties, resource capacity, and metadata.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateTenant} className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="editTenantName">Tenant Display Name</Label>
              <Input 
                id="editTenantName" 
                placeholder="Acme Corporation" 
                value={editTenantForm.tenantName}
                onChange={(e) => setEditTenantForm({ ...editTenantForm, tenantName: e.target.value })}
                required
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="editContactEmail">Contact Email</Label>
                <Input 
                  id="editContactEmail" 
                  type="email" 
                  placeholder="admin@acme.com" 
                  value={editTenantForm.contactEmail}
                  onChange={(e) => setEditTenantForm({ ...editTenantForm, contactEmail: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="editContactPhone">Contact Phone</Label>
                <Input 
                  id="editContactPhone" 
                  placeholder="+1234567890" 
                  value={editTenantForm.contactPhone}
                  onChange={(e) => setEditTenantForm({ ...editTenantForm, contactPhone: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="editAddress">Office Address</Label>
              <Input 
                id="editAddress" 
                placeholder="123 Main St, New York" 
                value={editTenantForm.address}
                onChange={(e) => setEditTenantForm({ ...editTenantForm, address: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="editDescription">Description</Label>
              <Input 
                id="editDescription" 
                placeholder="Retail logistics organization" 
                value={editTenantForm.description}
                onChange={(e) => setEditTenantForm({ ...editTenantForm, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="editMaxUsers">Max Seats</Label>
                <Input 
                  id="editMaxUsers" 
                  type="number"
                  value={editTenantForm.maxUsers}
                  onChange={(e) => setEditTenantForm({ ...editTenantForm, maxUsers: parseInt(e.target.value) || 1 })}
                  min={1}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="editMaxStorage">Storage (GB)</Label>
                <Input 
                  id="editMaxStorage" 
                  type="number"
                  value={editTenantForm.maxStorageGb}
                  onChange={(e) => setEditTenantForm({ ...editTenantForm, maxStorageGb: parseInt(e.target.value) || 1 })}
                  min={1}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs" htmlFor="editApiLimit">API Limit</Label>
                <Input 
                  id="editApiLimit" 
                  type="number"
                  value={editTenantForm.apiRateLimit}
                  onChange={(e) => setEditTenantForm({ ...editTenantForm, apiRateLimit: parseInt(e.target.value) || 100 })}
                  min={100}
                />
              </div>
            </div>

            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setShowEditModal(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminTenantsPage;
