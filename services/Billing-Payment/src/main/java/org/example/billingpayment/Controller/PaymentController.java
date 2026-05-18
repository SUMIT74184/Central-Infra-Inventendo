package org.example.billingpayment.Controller;


import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.billingpayment.Dto.PaymentDto;
import org.example.billingpayment.Model.Invoice;
import org.example.billingpayment.Model.Payment;
import org.example.billingpayment.Service.BillingService;
import org.example.billingpayment.Service.StripePaymentService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.example.billingpayment.Service.InvoicePdfGenerator;

import java.util.List;


/**
 * PaymentController: REST API for all payment operations.

 * URL Structure:
 * /api/billing/payments/** → Payment operations
 * /api/billing/invoices/** → Invoice operations
 * /api/billing/webhooks/** → Webhook receivers from Stripe/Razorpay

 * Webhook endpoints MUST be public (no auth) because Stripe/Razorpay call them directly.
 * But they are secured by signature verification in the service layer.
 */

@RestController
@RequestMapping("/api/billing")
@Slf4j
@RequiredArgsConstructor
public class PaymentController {

    private final BillingService billingService;
    private final StripePaymentService stripePaymentService;
    private final InvoicePdfGenerator invoicePdfGenerator;

    @PostMapping("/payments/initiate")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<PaymentDto.PaymentInitiateResponse> initiatePayment(
            @Valid @RequestBody PaymentDto.InitiatePaymentRequest request,
            @RequestHeader(value = "X-User-Id",defaultValue = "unknown") String userId,
            @RequestHeader(value = "X-Tenant-Id",defaultValue = "unknown") String tenantId

    ){
        log.info("Payment initiation for order: {} by user: {}",request.getOrderId(),userId);
        PaymentDto.PaymentInitiateResponse response = billingService.initiatePayment(request,userId,tenantId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);

    }
    /**
     * POST /api/billing/webhooks/stripe
     * Stripe calls this endpoint directly when payment status changes.

     * permitAll in SecurityConfig is needed for this endpoint.
     * The Stripe-Signature header is verified inside stripePaymentService.handleWebhook()

     * @RequestBody String payload: We need the RAW string, not a parsed object,
     * because Stripe's signature verification requires the exact raw bytes.
     */


    @PostMapping("/webhooks/stripe")
    public ResponseEntity<String> stripeWebhook(
            @RequestBody String payload,
            @RequestHeader("Stripe-Signature") String stripeSignature
    ){
        log.info("Stripe webhook received");
        stripePaymentService.handleWebhook(payload, stripeSignature);
        return ResponseEntity.ok("webhook processed");
    }


    @PostMapping("/payments/refund")
    @PreAuthorize("hasAnyRole('TENANT_ADMIN', 'MANAGER')")
    public ResponseEntity<PaymentDto.PaymentResponse>refundPayment(
            @Valid PaymentDto.RefundRequest request
    ){
        log.info("Refund request for payment: {}",request.getPaymentId());
        PaymentDto.PaymentResponse response = billingService.processRefund(request);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/payments")
    @PreAuthorize("hasAnyRole('TENANT_ADMIN', 'MANAGER')")
    public ResponseEntity<List<Payment>> getPayments(
            @RequestHeader(value = "X-Tenant-Id") String tenantId
    ){
        return ResponseEntity.ok(billingService.getPaymentsByTenant(tenantId));
    }

    @GetMapping("/invoices")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<Invoice>> getInvoices(
           @RequestHeader(value = "X-Tenant-Id") String tenantId

    ){
        return ResponseEntity.ok(billingService.getInvoicesByTenant(tenantId));
    }

    /**
     * POST /api/billing/invoices/generate
     * Workflow B: Standalone Billing-as-a-Service
     * External clients can use this endpoint to generate custom invoices directly.
     */
    @PostMapping("/invoices/generate")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Invoice> generateStandaloneInvoice(
            @Valid @RequestBody org.example.billingpayment.Dto.StandaloneInvoiceRequest request,
            @RequestHeader(value = "X-Tenant-Id") String tenantId
    ) {
        log.info("Generating standalone invoice for customer: {} on behalf of tenant: {}", request.getCustomerId(), tenantId);
        Invoice response = billingService.generateStandaloneInvoice(request, tenantId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * POST /api/billing/invoices/usage
     * Workflow C: SaaS Platform Usage Billing
     * Generates a tenant's monthly subscription invoice based on usage metrics.
     */
    @PostMapping("/invoices/usage")
    @PreAuthorize("hasAnyRole('TENANT_ADMIN', 'MANAGER')")
    public ResponseEntity<Invoice> generateUsageInvoice(
            @RequestHeader(value = "X-Tenant-Id") String tenantId
    ) {
        log.info("Generating usage invoice for tenant: {}", tenantId);
        Invoice response = billingService.generateUsageInvoice(tenantId);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    /**
     * GET /api/billing/invoices/{invoiceId}/download
     * Generates and returns a PDF version of the specified invoice.
     */
    @GetMapping("/invoices/{invoiceId}/download")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<byte[]> downloadInvoicePdf(
            @PathVariable("invoiceId") String invoiceId,
            @RequestHeader(value = "X-Tenant-Id") String tenantId
    ) {
        try {
            Invoice invoice = billingService.getInvoiceById(invoiceId);
            
            // Security check: Make sure the tenant requesting it owns the invoice
            if (!invoice.getTenantId().equals(tenantId)) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN).build();
            }

            byte[] pdfBytes = invoicePdfGenerator.generatePdf(invoice);

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_PDF);
            headers.setContentDispositionFormData("attachment", invoice.getInvoiceNumber() + ".pdf");
            headers.setCacheControl("must-revalidate, post-check=0, pre-check=0");

            return new ResponseEntity<>(pdfBytes, headers, HttpStatus.OK);

        } catch (Exception e) {
            log.error("Failed to generate PDF for invoice {}: {}", invoiceId, e.getMessage());
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }




}
