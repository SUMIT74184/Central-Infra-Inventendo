# Invoice Generation — Design and Implementation Plan

> **Status:** Planned — Design Phase
> **Last Updated:** May 2026

## Overview

The `Billing-Payment` service currently stubs out invoice creation upon successful payment (`BillingService.generateInvoiceForPayment`). However, a complete business invoice generation system requires persisting line items, generating downloadable PDFs, sending emails to customers, and accurately tracking tax and discounts.

---

## 1. Current State & Missing Pieces

### Core Logic Bug (✅ RESOLVED)
In `BillingService.generateInvoiceForPayment`, the `Invoice` entity is now properly built using the builder pattern and successfully saved to the database using `invoiceRepository.save(invoice)`.

### Missing Line Items (✅ RESOLVED)
The invoice generation now fully populates the `InvoiceItem` collection. The system fetches the associated `Order` details via the `OrderClient` Feign client to accurately populate `productId`, `productName`, `quantity`, `unitPrice`, and `totalPrice`.

### PDF Generation (✅ RESOLVED)
PDFs are now dynamically generated using the `openpdf` library via `InvoicePdfGenerator`. Customers and tenants can download branded invoice documents from the `GET /api/v1/invoices/{invoiceId}/download` endpoint.

### Notifications (✅ RESOLVED)
The invoice is now sent to the customer upon generation. `BillingService` publishes an `invoice-generated` Kafka event containing the PDF download link, which is intercepted by `AlertSvc`'s `EmailService` to dispatch an email notification to the customer.

---

## 2. Architecture & Workflows

To support both internal platform requirements and external businesses needing standalone billing, the service supports two distinct workflows:

### Workflow A: Integrated E-Commerce (Order-driven)
Used when a payment goes through the system linked to an existing `Order`.

```mermaid
sequenceDiagram
    participant B as BillingService
    participant O as OrderService
    participant DB as DB (PostgreSQL)
    participant PDF as PDF Generator
    participant Kafka as Kafka Event Bus
    
    B->>B: Payment Success (Stripe/Razorpay)
    B->>O: Feign: Get Order Details
    O-->>B: Order Details & Line Items
    B->>DB: Save Invoice & InvoiceItems
    B->>PDF: Generate Invoice PDF
    B->>Kafka: Publish `invoice-generated`
```

### Workflow B: Standalone Billing-as-a-Service (BaaS)
Used by external businesses/clients who only want to use the invoice generation feature without processing orders or payments through the platform.

```mermaid
sequenceDiagram
    participant API as External Client
    participant B as BillingService
    participant DB as DB (PostgreSQL)
    participant PDF as PDF Generator
    
    API->>B: POST /api/v1/invoices/generate (Line Items + Company Info)
    B->>DB: Save Invoice & InvoiceItems
    B->>PDF: Generate Custom Branded PDF
    PDF-->>B: Return PDF URL
    B-->>API: 201 Created (with PDF URL)
```

### Workflow C: SaaS Platform Usage Billing (Pay-As-You-Go)
Used internally by InventoryOS to bill the **Tenants** for their monthly usage of the platform (e.g., number of active SKUs, warehouse capacity used, automated agent executions).

```mermaid
sequenceDiagram
    participant CRON as Billing Cron
    participant B as BillingService
    participant T as TenantSvc / Metrics
    participant DB as DB (PostgreSQL)
    participant PDF as PDF Generator
    
    CRON->>B: Trigger Monthly Tenant Billing
    B->>T: Fetch Tenant Usage (SKUs, Agents, Storage)
    T-->>B: Usage Metrics (e.g., 500 SKUs, 1M API calls)
    B->>B: Calculate Usage Costs
    B->>DB: Save Tenant Invoice & InvoiceItems
    B->>PDF: Generate Platform Invoice PDF
    B->>Kafka: Publish `tenant-invoice-generated`
```

---

## 3. Implementation Steps

### Phase 1: Fix Core Persistence & Order Integration (✅ COMPLETED)
1. **Fix `BillingService.java`**: Update `generateInvoiceForPayment` to save the built invoice using `invoiceRepository.save(invoice)`. (✅ Done)
2. **Add Feign Client**: Add an `OrderClient` to fetch order details for **Workflow A**. (✅ Done)
3. **Populate Invoice Items**: Map `OrderItem` to `Invoice.InvoiceItem`. (✅ Done)

### Phase 2: Standalone BaaS API (✅ COMPLETED)
1. **Controller Endpoint**: Create `POST /api/v1/invoices/generate`. (✅ Done)
2. **Request Payload**: Accept `StandaloneInvoiceRequest` containing raw line items, customer details, and optional overrides for `companyName`, `companyAddress`, and `taxRate`. (✅ Done)
3. **Service Logic**: Generate the invoice directly from the payload without checking for an associated `Order` or `Payment`. (✅ Done)

### Phase 3: PDF Generation & Download (✅ COMPLETED)
1. **Dependency**: Add a PDF library (e.g., `openpdf` or `itext7-core`). (✅ Done)
2. **PDF Service**: Create `InvoicePdfGenerator.java` to generate branded PDFs. (✅ Done)
3. **Download API**: Create `GET /api/v1/invoices/{invoiceId}/download`. (✅ Done)

### Phase 4: Customer Notification (✅ COMPLETED)
1. **Kafka Event**: Publish an `invoice-generated` event containing the `invoiceId` and `pdfUrl`. (✅ Done)
2. **Notification Service**: Extend `AlertSvc` to dispatch an email with the PDF attached. (✅ Done)

### Phase 5: SaaS Platform Usage Billing (Pay-As-You-Go)
1. **Usage Metrics Gathering**: Implement a scheduled cron job (e.g., end-of-month) to query `TenantSvc` for platform usage metrics (SKU count, warehouse utilization, agent invocations).
2. **Dynamic Pricing Engine**: Apply a tiered pricing model (e.g., $0.05 per SKU over 1,000; $5 per active agent) to compute total charges.
3. **Internal Invoice Generation**: Use the core `BillingService` logic to generate the tenant's monthly subscription invoice and deduct from their payment method on file.

---

## 4. Proposed Database Schema Updates

Add the following fields to `Invoice.java`:

```java
@Column(name = "pdf_url")
private String pdfUrl; // Link or local path to the generated PDF

@Column(name = "tax_rate", precision = 5, scale = 2)
private BigDecimal taxRate; // E.g., 0.18 for 18% GST/VAT

// For Multi-tenant/External usage support
@Column(name = "company_name")
private String companyName;

@Column(name = "company_address")
private String companyAddress;
```

---

## 5. Configuration & Multi-Tenant Support

Since the **Billing-Payment service is designed to be generic and can be used by external applications/websites**, company branding should not be hardcoded to a single entity. The service will support dynamic branding in two ways:

1. **Tenant Configuration Service**: Fetch the `company-name` and `company-address` dynamically from the `TenantMvc` service based on the `tenantId`.
2. **API Payload Overrides**: Allow external websites integrating with the billing service to pass custom branding fields during the `InitiatePaymentRequest`.

```yaml
invoice:
  pdf:
    storage-path: /var/lib/inventoryos/invoices/
    # Fallback default values if tenant/API client doesn't provide them
    default-company-name: "Default Platform Inc."
    default-tax-rate: 0.18
```

---

## Priority & Next Steps

1. **Immediate**: Fix the DB save bug in `BillingService.java` (`new Invoice()` -> `invoiceRepository.save()`).
2. **Short-term**: Implement the `OrderClient` (Feign) to retrieve line items and populate them during invoice generation.
3. **Medium-term**: Add PDF generation logic and the download API endpoint.
4. **Long-term**: Wire up the Kafka event to trigger email notifications to the end customer.
