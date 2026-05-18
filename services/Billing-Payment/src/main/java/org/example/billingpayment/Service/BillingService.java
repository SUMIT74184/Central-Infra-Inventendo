package org.example.billingpayment.Service;


import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.billingpayment.Dto.OrderDto;
import org.example.billingpayment.Dto.PaymentDto;
import org.example.billingpayment.Dto.StandaloneInvoiceRequest;
import org.example.billingpayment.Model.Invoice;
import org.example.billingpayment.Model.Payment;
import org.example.billingpayment.Repository.InvoiceRepository;
import org.example.billingpayment.Repository.PaymentRepository;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;

/**
 * BillingService: The orchestrator that ties together Invoice and Payment logic.

 * It decides:
 * - Which payment gateway to use (RAZORPAY for INR, STRIPE for others)
 * - When to generate invoices
 * - When to notify other services via Kafka
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class BillingService {

    private final RazorpayPaymentService razorpayPaymentService;
    private final StripePaymentService stripePaymentService;
    private final InvoiceRepository invoiceRepository;
    private final PaymentRepository paymentRepository;
    private final KafkaTemplate<String,String>kafkaTemplate;
    private final OrderClient orderClient;


    private final AtomicLong invoiceCounter = new AtomicLong(1);


    public PaymentDto.PaymentInitiateResponse initiatePayment(
            PaymentDto.InitiatePaymentRequest request, String userId, String tenantId){


        Payment.PaymentGateway gateway = request.getGateway() != null
                ? request.getGateway()
                : inferGateway(request.getCurrency());

        request = PaymentDto.InitiatePaymentRequest.builder()
                .orderId(request.getOrderId())
                .amount(request.getAmount())
                .currency(request.getCurrency())
                .gateway(gateway)
                .description(request.getDescription())
                .build();

        return switch(gateway){
            case  RAZORPAY -> razorpayPaymentService.initiateResponse(request,userId,tenantId);
            case STRIPE -> stripePaymentService.initiateResponse(request,userId,tenantId);
            default -> throw new IllegalArgumentException("Unsupported gateway" + gateway);
        };
    }

    /**
     * After Razorpay verification succeeds → update payment status → evict stale cache
     * → generate invoice → publish Kafka event so Order Service can ship the goods.
     */

    @Transactional
    @CacheEvict(value = "payments", key = "#request.internalPaymentId")
    public PaymentDto.PaymentResponse verifyRazorPayPayment(PaymentDto.RazorpayVerificationRequest request){
        PaymentDto.PaymentResponse paymentResponse = razorpayPaymentService.verifyAndCapturePayment(request);

        if(paymentResponse.getStatus() == Payment.PaymentStatus.SUCCESS){
            generateInvoiceForPayment(paymentResponse);

            //publish to kafka: Order Service listens to "Payment.SUCCESS" to trigger warehouse picking and shipping
            publishPaymentEvent("payment.success",paymentResponse);

        }
        return paymentResponse;

    }

    /**
     * @Cacheable("payments"): Cache payment lookup by ID.

     * Why: Dashboard calls getPaymentById for every row in the payments table.
     * 100 payments on screen = 100 DB calls without cache, 1 DB call with cache
     * (only first load hits DB; subsequent hits served from Redis in <1ms).

     * key="#paymentId": Each payment cached with its own key.
     * Cache entry lives 10 min (set in RedisConfig for "payments" cache).
     */
    @Cacheable(value = "payments",key = "#paymentId")
    public Payment getPaymentById(String paymentId){
    log.debug("Cache miss - loading from payment from DB: {}",paymentId);
    return paymentRepository.findById(paymentId)
            .orElseThrow(()-> new RuntimeException("payment not found " + paymentId));

    }
    /**
     * @Cacheable("tenant-payments"): Cache the full list of payments per tenant.
     *
     * Why: The billing dashboard loads this list on every page open.
     * TTL is short (5 min) because new payments come in frequently.
     * When a new payment is created, @CacheEvict below clears this list.
     */

    public List<Payment> getPaymentsByTenant(String tenantId){
        log.debug("Cache miss - laoding payments for tenant: {}",tenantId);
        return paymentRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }
    /**
     * @Cacheable("invoices"): Cache invoice by ID.
     * Invoices almost never change after creation (only status can change).
     * TTL = 30 min (longest, set in RedisConfig).
     */
    @Cacheable(value = "invoices", key = "#invoiceId")
    public Invoice getInvoiceById(String invoiceId){
        log.debug("Cache miss - loading invoice from DB : {}",invoiceId);
        return invoiceRepository.findById(invoiceId)
                .orElseThrow(()-> new RuntimeException("Invoice not found:" + invoiceId));
    }

    @Cacheable(value = "invoices", key = "'tenant-' + #tenantId")
    public List<Invoice> getInvoicesByTenant(String tenantId){
        return invoiceRepository.findByTenantIdOrderByCreatedAtDesc(tenantId);
    }


    /**
     * Refund: update payment in DB → evict its cache → evict tenant list cache
     * → publish Kafka event so Order Service marks order as refunded.
     *
     * @CacheEvict with multiple caches: Both "payments" (this specific payment)
     * and "tenant-payments" (the list for this tenant) must be cleared
     * because both contain stale data after the status changes to REFUNDED.
     */
    @Transactional
    @CacheEvict(value = {"payments", "tenant-payments"}, allEntries = false, key = "#request.paymentId")
    public PaymentDto.PaymentResponse processRefund(PaymentDto.RefundRequest request){
        Payment payment = paymentRepository.findById(request.getPaymentId())
                    .orElseThrow(()-> new RuntimeException("payment not found: " + request.getPaymentId()));

        PaymentDto.PaymentResponse response = switch (payment.getGateway()){
            case RAZORPAY -> razorpayPaymentService.processRefund(payment.getId(),request.getRefundAmount());
            case STRIPE -> stripePaymentService.processRefund(payment.getId(),request.getRefundAmount());
            default -> throw new IllegalArgumentException("Unknown gateway: " + payment.getGateway());
        };

        invoiceRepository.findByPaymentId(payment.getId())
                .ifPresent(invoice -> {
                    invoice.setStatus(Invoice.InvoiceStatus.CANCELLED);
                    invoiceRepository.save(invoice);
                    evictInvoiceCache(invoice.getId());
                });

        publishPaymentEvent("payment.refunded",response);
        return response;
    }

    @Transactional
    public Invoice generateInvoiceForPayment(PaymentDto.PaymentResponse paymentResponse){
        String year = String.valueOf(LocalDate.now().getYear());
        String invoiceNumber = "INV-" + year + "-" + String.format("%06d",invoiceCounter.getAndIncrement());

        // Fetch order details via Feign Client to get line items and customer info
        OrderDto orderDetails = null;
        try {
            orderDetails = orderClient.getOrderById(Long.valueOf(paymentResponse.getOrderId()), paymentResponse.getTenantId());
        } catch (Exception e) {
            log.error("Failed to fetch order details for orderId {}: {}", paymentResponse.getOrderId(), e.getMessage());
        }

        String customerId = (orderDetails != null && orderDetails.getCustomerId() != null) 
                            ? orderDetails.getCustomerId().toString() 
                            : paymentResponse.getTenantId(); // Fallback to tenantId if not found

        List<Invoice.InvoiceItem> invoiceItems = null;
        if (orderDetails != null && orderDetails.getItems() != null) {
            invoiceItems = orderDetails.getItems().stream().map(item -> 
                new Invoice.InvoiceItem(
                    item.getProductId() != null ? item.getProductId().toString() : "",
                    item.getProductName(),
                    item.getQuantity(),
                    item.getUnitPrice(),
                    item.getTotalPrice()
                )
            ).toList();
        }

        Invoice invoice = Invoice.builder()
                .invoiceNumber(invoiceNumber)
                .orderId(paymentResponse.getOrderId())
                .tenantId(paymentResponse.getTenantId())
                .customerId(customerId)
                .subtotal(paymentResponse.getAmount())
                .taxAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .totalAmount(paymentResponse.getAmount())
                .currency(paymentResponse.getCurrency())
                .status(Invoice.InvoiceStatus.PAID)
                .dueDate(LocalDateTime.now().plusDays(30))
                .paymentId(paymentResponse.getId())
                .items(invoiceItems)
                .build();

        Invoice saved = invoiceRepository.save(invoice);
        log.info("Generated invoice {} for order: {}", saved.getInvoiceNumber(), saved.getOrderId());

        // Notify downstream services about the new invoice
        publishInvoiceEvent("invoice-generated", saved);

        return saved;
    }

    /**
     * Workflow B: Standalone Billing-as-a-Service (BaaS)
     * Generates a custom invoice directly from the provided line items and details,
     * bypassing the OrderSvc and Payment gateway flow entirely.
     */
    @Transactional
    public Invoice generateStandaloneInvoice(StandaloneInvoiceRequest request, String tenantId) {
        String year = String.valueOf(LocalDate.now().getYear());
        String invoiceNumber = "BAAS-" + year + "-" + String.format("%06d", invoiceCounter.getAndIncrement());

        // Map request items to InvoiceItems and calculate total
        BigDecimal subtotal = BigDecimal.ZERO;
        List<Invoice.InvoiceItem> invoiceItems = null;

        if (request.getItems() != null && !request.getItems().isEmpty()) {
            invoiceItems = request.getItems().stream().map(item -> {
                BigDecimal itemTotal = item.getUnitPrice().multiply(BigDecimal.valueOf(item.getQuantity()));
                return new Invoice.InvoiceItem(
                        item.getProductId() != null ? item.getProductId() : "CUSTOM",
                        item.getProductName(),
                        item.getQuantity(),
                        item.getUnitPrice(),
                        itemTotal
                );
            }).toList();

            for (Invoice.InvoiceItem item : invoiceItems) {
                subtotal = subtotal.add(item.getTotalPrice());
            }
        }

        BigDecimal discount = request.getDiscountAmount() != null ? request.getDiscountAmount() : BigDecimal.ZERO;
        BigDecimal taxableAmount = subtotal.subtract(discount);
        
        BigDecimal taxRate = request.getTaxRate() != null ? request.getTaxRate() : BigDecimal.ZERO;
        BigDecimal taxAmount = taxableAmount.multiply(taxRate);
        
        BigDecimal totalAmount = taxableAmount.add(taxAmount);

        Invoice invoice = Invoice.builder()
                .invoiceNumber(invoiceNumber)
                .orderId("STANDALONE") // No internal order ID
                .tenantId(tenantId)
                .customerId(request.getCustomerId())
                .subtotal(subtotal)
                .taxAmount(taxAmount)
                .discountAmount(discount)
                .totalAmount(totalAmount)
                .currency(request.getCurrency())
                .status(Invoice.InvoiceStatus.SENT) // Standalone invoices usually start as SENT or DRAFT
                .dueDate(request.getDueDate() != null ? request.getDueDate() : LocalDateTime.now().plusDays(15))
                .paymentId("PENDING") // Will be updated if/when paid
                .items(invoiceItems)
                .taxName(request.getTaxName())
                .taxRate(request.getTaxRate())
                .logoUrl(request.getLogoUrl())
                .companyName(request.getCompanyName())
                .companyAddress(request.getCompanyAddress())
                .build();

        Invoice saved = invoiceRepository.save(invoice);
        log.info("Generated standalone BaaS invoice {} for tenant: {}", saved.getInvoiceNumber(), tenantId);

        // Notify downstream services (if AlertSvc needs to email it)
        publishInvoiceEvent("invoice-generated", saved);

        return saved;
    }

    public java.util.Map<String, Integer> fetchTenantUsage(String tenantId) {
        java.util.Map<String, Integer> metrics = new java.util.HashMap<>();
        metrics.put("skuCount", 500);
        metrics.put("warehouseUtilization", 5);
        metrics.put("agentInvocations", 1000);
        return metrics;
    }

    @Transactional
    public Invoice generateUsageInvoice(String tenantId) {
        String year = String.valueOf(LocalDate.now().getYear());
        String invoiceNumber = "USAGE-" + year + "-" + String.format("%06d", invoiceCounter.getAndIncrement());

        java.util.Map<String, Integer> metrics = fetchTenantUsage(tenantId);
        
        // Dynamic Pricing Engine
        BigDecimal skuCost = BigDecimal.valueOf(metrics.get("skuCount")).multiply(BigDecimal.valueOf(0.05)); // $0.05 per SKU
        BigDecimal warehouseCost = BigDecimal.valueOf(metrics.get("warehouseUtilization")).multiply(BigDecimal.valueOf(50.0)); // $50 per warehouse
        BigDecimal agentCost = BigDecimal.valueOf(metrics.get("agentInvocations")).multiply(BigDecimal.valueOf(0.01)); // $0.01 per invocation
        
        BigDecimal subtotal = skuCost.add(warehouseCost).add(agentCost);
        BigDecimal taxRate = BigDecimal.valueOf(0.18); // Default 18%
        BigDecimal taxAmount = subtotal.multiply(taxRate);
        BigDecimal totalAmount = subtotal.add(taxAmount);

        List<Invoice.InvoiceItem> invoiceItems = List.of(
                new Invoice.InvoiceItem("SKU_USAGE", "SKU Usage", metrics.get("skuCount"), BigDecimal.valueOf(0.05), skuCost),
                new Invoice.InvoiceItem("WH_USAGE", "Warehouse Usage", metrics.get("warehouseUtilization"), BigDecimal.valueOf(50.0), warehouseCost),
                new Invoice.InvoiceItem("AGENT_USAGE", "Agent Invocations", metrics.get("agentInvocations"), BigDecimal.valueOf(0.01), agentCost)
        );

        Invoice invoice = Invoice.builder()
                .invoiceNumber(invoiceNumber)
                .orderId("USAGE_BILLING")
                .tenantId(tenantId)
                .customerId(tenantId) // Billed to tenant
                .subtotal(subtotal)
                .taxAmount(taxAmount)
                .discountAmount(BigDecimal.ZERO)
                .totalAmount(totalAmount)
                .currency("USD")
                .status(Invoice.InvoiceStatus.SENT)
                .dueDate(LocalDateTime.now().plusDays(15))
                .paymentId("PENDING")
                .items(invoiceItems)
                .taxName("GST")
                .taxRate(taxRate)
                .companyName("InventoryOS Platform")
                .build();

        Invoice saved = invoiceRepository.save(invoice);
        log.info("Generated usage invoice {} for tenant: {}", saved.getInvoiceNumber(), tenantId);

        publishInvoiceEvent("invoice-generated", saved);

        return saved;
    }

    @CacheEvict(value = "invoices", key = "#invoiceId")
    public void evictInvoiceCache(String invoiceId){
        log.debug("Evicting invoice cache for:{}",invoiceId);
    }


    @CacheEvict(value = "tenant-payments",key = "#tenantId")
    public void evictTenantPaymentCache(String tenantId){
        log.debug("Evicting tenant-payments cache for: {}",tenantId);
    }


    private Payment.PaymentGateway inferGateway(String currency){
        return "INR".equalsIgnoreCase(currency) ? Payment.PaymentGateway.RAZORPAY : Payment.PaymentGateway.STRIPE;
    }


    /**
     * Publishes a structured Kafka message for payment events.

     * Key = orderId: ensures all events for the same order go to the SAME Kafka partition.
     * Kafka guarantees ordering WITHIN a partition, so Order Service will always receive
     * payment.initiated before payment.success for the same order. No race conditions.

     * Topics consumed by:
     *   "payment.success"  → Order Service (trigger shipping), Inventory Service (deduct stock)
     *   "payment.failed"   → Order Service (notify customer, release reserved stock)
     *   "payment.refunded" → Order Service (mark as refunded), Notification Service
     */

    private void publishPaymentEvent(String topic, PaymentDto.PaymentResponse payment){
        try{
            String payload = String.format(
                    "{\"eventType\":\"%s\",\"paymentId\":\"%s\",\"orderId\":\"%s\"," +
                            "\"tenantId\":\"%s\",\"status\":\"%s\",\"amount\":%s,\"currency\":\"%s\"}",
                            topic,
                    payment.getId(),
                    payment.getOrderId(),
                    payment.getTenantId(),
                    payment.getStatus(),
                    payment.getAmount(),
                    payment.getCurrency()
            );
            kafkaTemplate.send(topic,payment.getOrderId(),payload);
            log.info("Published {} event for order: {}",topic,payment.getOrderId());

        } catch (Exception e) {
            log.warn("Failed to publish Kafka event to {}:{}",topic,e.getMessage());
        }
    }


    private void publishInvoiceEvent(String topic, Invoice invoice){
        try{
            String pdfUrl = "http://billing-service:8086/api/billing/invoices/" + invoice.getId() + "/download";
            String payload = String.format(
                    "{\"eventType\":\"%s\",\"invoiceId\":\"%s\",\"invoiceNumber\":\"%s\"," +
                            "\"orderId\":\"%s\",\"tenantId\":\"%s\",\"totalAmount\":%s,\"pdfUrl\":\"%s\"}",
                    topic,
                    invoice.getId(),
                    invoice.getInvoiceNumber(),
                    invoice.getOrderId(),
                    invoice.getTenantId(),
                    invoice.getTotalAmount(),
                    pdfUrl
                    );

            kafkaTemplate.send(topic,invoice.getOrderId(),payload);
            log.info("published {} event for invoice: {}",topic,invoice.getInvoiceNumber());

        } catch (Exception e) {
            log.warn("Failed to publish Kafka event to {}:{}",topic,e.getMessage());
        }
    }






}
