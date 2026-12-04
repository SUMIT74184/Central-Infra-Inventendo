import React, { useEffect, useState } from "react";
import { 
  Users, 
  Search, 
  MoreHorizontal, 
  UserPlus, 
  Edit2, 
  Trash2, 
  Loader2, 
  Shield, 
  Check, 
  X,
  Mail,
  UserX,
  UserCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import useAuthStore from "@/stores/authStore";
import InviteUserDialog from "@/components/dialogs/InviteUserDialog";
import PendingInvitations from "@/components/admin/PendingInvitations";

interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
  provider: string | null;
  enabled: boolean;
  accountNonLocked: boolean;
  createdAt: string;
}

const AdminUsersPage: React.FC = () => {
  const { toast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  
  // Forms state
  const [newUserForm, setNewUserForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    role: "STAFF",
    tenantId: "",
  });
  const [editUserForm, setEditUserForm] = useState({
    firstName: "",
    lastName: "",
    role: "STAFF",
    enabled: true,
  });
  
  const [tenants, setTenants] = useState<any[]>([]);
  const accessToken = useAuthStore((s) => s.accessToken) ?? "";

  const orgCode = React.useMemo(() => {
    if (!accessToken) return "";
    try {
      const base64Url = accessToken.split(".")[1];
      const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
      const payload = JSON.parse(window.atob(base64));
      return payload.orgId || "";
    } catch {
      return "";
    }
  }, [accessToken]);

  useEffect(() => {
    if (!orgCode) return;
    apiClient.get(`/api/v1/tenants/org/${orgCode}`)
      .then(res => {
        setTenants(res.data || []);
        if (res.data && res.data.length > 0) {
          setNewUserForm(prev => ({ ...prev, tenantId: res.data[0].tenantCode }));
        }
      })
      .catch(err => console.error("Error loading tenants for users list", err));
  }, [orgCode]);
  
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get("/api/auth/users");
      setUsers(res.data.users || []);
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Error fetching users",
        description: err.response?.data?.message || err.message || "Failed to connect to auth service.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserForm.email || !newUserForm.firstName || !newUserForm.password) {
      toast({
        variant: "destructive",
        title: "Validation Error",
        description: "Name, email and password are required.",
      });
      return;
    }
    
    setIsSubmitting(true);
    try {
      await apiClient.post("/api/auth/users", {
        firstName: newUserForm.firstName,
        lastName: newUserForm.lastName,
        email: newUserForm.email,
        password: newUserForm.password,
        tenantId: newUserForm.tenantId || "placeholder",
        roles: [newUserForm.role],
      });
      
      toast({
        title: "User created",
        description: `Successfully added ${newUserForm.firstName} ${newUserForm.lastName}.`,
      });
      
      setShowAddModal(false);
      setNewUserForm({
        firstName: "",
        lastName: "",
        email: "",
        password: "",
        role: "STAFF",
        tenantId: tenants[0]?.tenantCode || "",
      });
      fetchUsers();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to create user",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    
    setIsSubmitting(true);
    try {
      await apiClient.put(`/api/auth/users/${selectedUser.id}`, {
        firstName: editUserForm.firstName,
        lastName: editUserForm.lastName,
        roles: [editUserForm.role],
        enabled: editUserForm.enabled,
      });
      
      toast({
        title: "User updated",
        description: "Successfully updated user profile.",
      });
      
      setShowEditModal(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to update user",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (user: User) => {
    try {
      await apiClient.put(`/api/auth/users/${user.id}`, {
        firstName: user.firstName,
        lastName: user.lastName,
        roles: user.roles,
        enabled: !user.enabled,
      });
      
      toast({
        title: user.enabled ? "User disabled" : "User enabled",
        description: `Successfully changed status for ${user.firstName} ${user.lastName}.`,
      });
      fetchUsers();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to toggle status",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    }
  };

  const handleDeleteUser = async (id: string) => {
    if (!confirm("Are you sure you want to delete this user? This action cannot be undone.")) return;
    
    try {
      await apiClient.delete(`/api/auth/users/${id}`);
      toast({
        title: "User deleted",
        description: "Successfully removed user from tenant.",
      });
      fetchUsers();
    } catch (err: any) {
      toast({
        variant: "destructive",
        title: "Failed to delete user",
        description: err.response?.data?.message || err.message || "Something went wrong.",
      });
    }
  };

  const openEditModal = (user: User) => {
    setSelectedUser(user);
    setEditUserForm({
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.roles[0] || "STAFF",
      enabled: user.enabled,
    });
    setShowEditModal(true);
  };

  // Filter users based on search
  const filteredUsers = users.filter((u) => {
    const fullName = `${u.firstName} ${u.lastName}`.toLowerCase();
    const email = u.email.toLowerCase();
    const role = (u.roles[0] || "").toLowerCase();
    const query = searchQuery.toLowerCase();
    return fullName.includes(query) || email.includes(query) || role.includes(query);
  });

  const getProviderBadge = (provider: string | null) => {
    if (!provider) return <Badge variant="outline">Email</Badge>;
    if (provider.toUpperCase() === "GOOGLE") return <Badge className="bg-blue-500/10 text-blue-500 border-blue-500/20">Google</Badge>;
    if (provider.toUpperCase() === "FACEBOOK") return <Badge className="bg-indigo-500/10 text-indigo-500 border-indigo-500/20">Facebook</Badge>;
    return <Badge variant="outline">{provider}</Badge>;
  };

  const getRoleBadge = (roles: string[]) => {
    const role = roles[0] || "STAFF";
    if (role === "TENANT_ADMIN" || role === "ROLE_ADMIN") {
      return <Badge className="bg-red-500/10 text-red-500 border-red-500/20 font-semibold">Tenant Admin</Badge>;
    }
    if (role === "MANAGER") {
      return <Badge className="bg-amber-500/10 text-amber-500 border-amber-500/20 font-semibold">Manager</Badge>;
    }
    return <Badge className="bg-slate-500/10 text-slate-500 border-slate-500/20">Staff</Badge>;
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Users className="h-6 w-6" /> User Management
          </h1>
          <p className="text-sm text-muted-foreground">Manage and invite users to your organization</p>
        </div>
        <div className="flex gap-2 self-start sm:self-auto">
          {/* For people without email (e.g. a shared warehouse login), an admin can still set a password directly */}
          <Button variant="outline" onClick={() => setShowAddModal(true)} className="flex items-center gap-1.5">
            Add with password
          </Button>
          <Button onClick={() => setShowInviteModal(true)} className="flex items-center gap-1.5">
            <UserPlus className="h-4 w-4" /> Invite user
          </Button>
        </div>
      </div>

      <PendingInvitations />

      <InviteUserDialog open={showInviteModal} onOpenChange={setShowInviteModal} tenants={tenants} />

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input 
          placeholder="Search by name, email, or role..." 
          className="pl-9 bg-card"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-12 space-y-2">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading users...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="text-center py-12 border rounded-lg bg-card/50">
          <Users className="h-12 w-12 mx-auto text-muted-foreground opacity-50 mb-3" />
          <p className="font-semibold">No users found</p>
          <p className="text-sm text-muted-foreground mt-1">Try modifying your search or add a new user.</p>
        </div>
      ) : (
        <div className="bg-card rounded-lg border shadow-card overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Provider</th>
                <th>Role</th>
                <th>Status</th>
                <th>Created At</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">{`${u.firstName} ${u.lastName}`}</td>
                  <td className="text-muted-foreground">{u.email}</td>
                  <td>{getProviderBadge(u.provider)}</td>
                  <td>{getRoleBadge(u.roles)}</td>
                  <td>
                    <span 
                      className={`status-badge inline-flex items-center gap-1 ${
                        u.enabled 
                          ? "bg-success/10 text-success" 
                          : "bg-destructive/10 text-destructive"
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${u.enabled ? "bg-success" : "bg-destructive"}`} />
                      {u.enabled ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="text-muted-foreground text-sm">
                    {new Date(u.createdAt).toLocaleDateString(undefined, {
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
                      <DropdownMenuContent align="end" className="w-40">
                        <DropdownMenuItem onClick={() => openEditModal(u)} className="flex items-center gap-2 cursor-pointer">
                          <Edit2 className="h-3.5 w-3.5" /> Edit Details
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleToggleStatus(u)} className="flex items-center gap-2 cursor-pointer">
                          {u.enabled ? (
                            <>
                              <UserX className="h-3.5 w-3.5 text-destructive" /> 
                              <span className="text-destructive">Disable User</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5 text-success" /> 
                              <span className="text-success">Enable User</span>
                            </>
                          )}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleDeleteUser(u.id)} className="flex items-center gap-2 text-destructive focus:text-destructive cursor-pointer">
                          <Trash2 className="h-3.5 w-3.5" /> Delete User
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

      {/* Add User Modal */}
      <Dialog open={showAddModal} onOpenChange={setShowAddModal}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add New User</DialogTitle>
            <DialogDescription>
              Create a new user profile for your organization.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateUser} className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="firstName">First Name</Label>
                <Input 
                  id="firstName" 
                  placeholder="John" 
                  value={newUserForm.firstName}
                  onChange={(e) => setNewUserForm({ ...newUserForm, firstName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="lastName">Last Name</Label>
                <Input 
                  id="lastName" 
                  placeholder="Doe" 
                  value={newUserForm.lastName}
                  onChange={(e) => setNewUserForm({ ...newUserForm, lastName: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email Address</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="john.doe@company.com" 
                value={newUserForm.email}
                onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input 
                id="password" 
                type="password" 
                placeholder="At least 8 characters" 
                value={newUserForm.password}
                onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                required
                minLength={8}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="role">Organization Role</Label>
              <select
                id="role"
                value={newUserForm.role}
                onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="STAFF">Staff (Standard Tenant)</option>
                <option value="MANAGER">Manager</option>
                <option value="TENANT_ADMIN">Tenant Admin</option>
              </select>
            </div>
            {tenants.length > 0 && (
              <div className="space-y-2">
                <Label htmlFor="tenantId">Assign to Warehouse/Tenant</Label>
                <select
                  id="tenantId"
                  value={newUserForm.tenantId}
                  onChange={(e) => setNewUserForm({ ...newUserForm, tenantId: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.tenantCode}>
                      {t.tenantName} ({t.tenantCode})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <DialogFooter className="pt-4">
              <Button type="button" variant="outline" onClick={() => setShowAddModal(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Create User
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Modal */}
      <Dialog open={showEditModal} onOpenChange={setShowEditModal}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Edit User Details</DialogTitle>
            <DialogDescription>
              Update user details, role assignment, and account status.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateUser} className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="editFirstName">First Name</Label>
                <Input 
                  id="editFirstName" 
                  placeholder="John" 
                  value={editUserForm.firstName}
                  onChange={(e) => setEditUserForm({ ...editUserForm, firstName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="editLastName">Last Name</Label>
                <Input 
                  id="editLastName" 
                  placeholder="Doe" 
                  value={editUserForm.lastName}
                  onChange={(e) => setEditUserForm({ ...editUserForm, lastName: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="editRole">Organization Role</Label>
              <select
                id="editRole"
                value={editUserForm.role}
                onChange={(e) => setEditUserForm({ ...editUserForm, role: e.target.value })}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="STAFF">Staff (Standard Tenant)</option>
                <option value="MANAGER">Manager</option>
                <option value="TENANT_ADMIN">Tenant Admin</option>
              </select>
            </div>
            
            <div className="flex items-center justify-between p-3 rounded-lg border bg-muted/30">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium">Account Enabled</Label>
                <p className="text-xs text-muted-foreground">Inactive users cannot log in to the application.</p>
              </div>
              <input 
                type="checkbox"
                checked={editUserForm.enabled}
                onChange={(e) => setEditUserForm({ ...editUserForm, enabled: e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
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

export default AdminUsersPage;
