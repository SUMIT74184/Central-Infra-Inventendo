![alt text](image-1.png)

In a multi-tenant supply chain or inventory management system, mapping an admin to tenants within the same organization requires a robust hierarchical or relational tenancy model.

To make this work seamlessly on a web application without data leaking across organizations, you rely on a combination of a Company Mapping ID (Organization ID) and user role definitions.

Here is exactly how this architectural mapping works:

1. The Database Schema Design
To implement this, your database needs to distinguish between an Organization (Company), a Tenant (e.g., a specific warehouse, branch, or storefront), and a User.

    [ Organization / Company ]  (e.g., Company_ID: 999)
               │
       ┌───────┴───────┐
       ▼               ▼
   [ Tenant A ]    [ Tenant B ]  (e.g., Warehouse 1 & Warehouse 2)
The Table Relationships:
Organizations Table: Holds the top-level corporate details.

org_id (Primary Key)

Tenants Table: Represents specific operational business units (like distinct inventory locations or branches).

tenant_id (Primary Key)

org_id (Foreign Key mapping it back to the parent company)

Users Table: Stores credentials and top-level context.

user_id (Primary Key)

org_id (Foreign Key - ties them permanently to that company)

role (e.g., ROLE_ORG_ADMIN or ROLE_TENANT_USER)

2. How the Admin Interacts with Tenants
Depending on how deeply isolated your multi-tenant architecture is, the admin mapping happens in one of two ways:

Approach A: The Org-Admin Mapping (Dynamic Access)
If the user's role is ROLE_ORG_ADMIN, they are not tied to a single tenant_id. Instead, they are mapped strictly to the org_id.

How it works: When the Admin logs into the web application, the backend looks up their org_id.

The Query: The application fetches all inventory records where the tenant belongs to that organization:

SQL
SELECT * FROM inventory 
WHERE tenant_id IN (SELECT tenant_id FROM tenants WHERE org_id = :admin_org_id);
On the Web UI: The admin sees a dropdown menu at the top of the dashboard allowing them to switch views between "Warehouse A", "Warehouse B", or "All Locations".

Approach B: Explicit Admin-Tenant Mapping (Many-to-Many)
If your organization structure dictates that certain admins only manage specific subsets of tenants (but not all of them), you introduce a join table: admin_tenant_mapping.

Table Fields: user_id | tenant_id | org_id

How it works: This explicit bridge table ensures that even if an admin belongs to the overall company, their web dashboard will strictly load data for the explicit tenant_ids assigned to them in this mapping table.

3. Securing the Flow on the Web Application
To make sure an Admin's requests are valid and safe, the mapping must be handled securely through the session lifecycle:

JWT/Session Payload: When the admin logs in via your OAuth2/Auth service, the generated JWT token should contain custom claims:

JSON
{
  "sub": "admin_user_1",
  "org_id": "ORG_10023",
  "role": "ROLE_ORG_ADMIN"
}
API Gateway / Backend Interceptor: Every time the web app makes an inventory API call, your backend extracts the org_id from the secure token. It never relies on the frontend passing an unverified organization ID parameter in the URL request.

Tenant Context Filter: A backend filter or aspect (AOP) injects the org_id directly into the database query criteria, acting as an automated boundary wall. This ensures that even if someone tries to tamper with a tenant ID on the web UI, the backend will reject it if that tenant does not belong to the admin's verified org_id.