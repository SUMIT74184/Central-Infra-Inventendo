package com.example.microservice1.Service;

import com.example.microservice1.Dto.procurement.PurchaseOrderDtos.*;
import com.example.microservice1.Event.EventPublisher;
import com.example.microservice1.Exception.ConflictException;
import com.example.microservice1.Exception.ResourceNotFoundException;
import com.example.microservice1.Repository.InventoryRepository;
import com.example.microservice1.Repository.PurchaseOrderRepository;
import com.example.microservice1.Repository.StockReceiptRepository;
import com.example.microservice1.model.*;
import com.example.microservice1.model.PurchaseOrder.Status;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Purchase orders and goods receiving.
 *
 *   DRAFT ──submit──▶ ORDERED ──receive──▶ PARTIALLY_RECEIVED ──receive──▶ RECEIVED
 *     │                  │                        │
 *     └────cancel────────┴────────cancel──────────┘──▶ CANCELLED (received stock stays)
 *
 * Receiving adds stock in the same transaction as the receipt rows (strongly consistent), then
 * publishes "stock-received" after commit so the movement service records an IN movement.
 */
@Service
@Slf4j
@RequiredArgsConstructor
public class PurchaseOrderService {

    private static final DateTimeFormatter PO_DATE = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final String PO_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final PurchaseOrderRepository purchaseOrderRepository;
    private final StockReceiptRepository stockReceiptRepository;
    private final InventoryRepository inventoryRepository;
    private final SupplierService supplierService;
    private final InventoryService inventoryService;
    private final EventPublisher events;

    // ------------------------------------------------------------------ read

    @Transactional(readOnly = true)
    public List<PurchaseOrderResponse> list(String tenantId, String status) {
        List<PurchaseOrder> orders = status == null || status.isBlank()
                ? purchaseOrderRepository.findByTenantIdOrderByCreatedAtDesc(tenantId)
                : purchaseOrderRepository.findByTenantIdAndStatusOrderByCreatedAtDesc(tenantId, parseStatus(status));
        return orders.stream().map(PurchaseOrderResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public PurchaseOrderResponse get(Long id, String tenantId) {
        return PurchaseOrderResponse.from(find(id, tenantId));
    }

    @Transactional(readOnly = true)
    public List<StockReceiptResponse> receipts(Long id, String tenantId) {
        find(id, tenantId);
        return stockReceiptRepository.findByTenantIdAndPurchaseOrderIdOrderByReceivedAtDesc(tenantId, id)
                .stream().map(StockReceiptResponse::from).toList();
    }

    // ------------------------------------------------------------------ write

    @Transactional
    public PurchaseOrderResponse create(PurchaseOrderRequest request, String tenantId, String user) {
        Supplier supplier = supplierService.find(request.supplierId(), tenantId);
        if (!Boolean.TRUE.equals(supplier.getActive())) {
            throw new ConflictException("Supplier " + supplier.getName() + " is inactive");
        }
        PurchaseOrder po = new PurchaseOrder();
        po.setTenantId(tenantId);
        po.setPoNumber(nextPoNumber(tenantId));
        po.setSupplier(supplier);
        po.setCreatedBy(user);
        applyHeader(po, request);
        replaceLines(po, request.lines(), tenantId);
        PurchaseOrder saved = purchaseOrderRepository.save(po);
        log.info("Created purchase order {} for tenant {}", saved.getPoNumber(), tenantId);
        return PurchaseOrderResponse.from(saved);
    }

    @Transactional
    public PurchaseOrderResponse update(Long id, PurchaseOrderRequest request, String tenantId) {
        PurchaseOrder po = find(id, tenantId);
        requireStatus(po, Status.DRAFT, "edit");
        if (!po.getSupplier().getId().equals(request.supplierId())) {
            po.setSupplier(supplierService.find(request.supplierId(), tenantId));
        }
        applyHeader(po, request);
        replaceLines(po, request.lines(), tenantId);
        return PurchaseOrderResponse.from(purchaseOrderRepository.save(po));
    }

    /** DRAFT → ORDERED: the order has been sent to the supplier. */
    @Transactional
    public PurchaseOrderResponse submit(Long id, String tenantId) {
        PurchaseOrder po = find(id, tenantId);
        requireStatus(po, Status.DRAFT, "submit");
        po.setStatus(Status.ORDERED);
        po.setOrderedAt(LocalDateTime.now());
        return PurchaseOrderResponse.from(purchaseOrderRepository.save(po));
    }

    /** Cancels what is still outstanding. Stock already received stays in inventory. */
    @Transactional
    public PurchaseOrderResponse cancel(Long id, String tenantId) {
        PurchaseOrder po = find(id, tenantId);
        if (po.getStatus() == Status.RECEIVED || po.getStatus() == Status.CANCELLED) {
            throw new ConflictException("Purchase order " + po.getPoNumber() + " is already " + po.getStatus());
        }
        po.setStatus(Status.CANCELLED);
        return PurchaseOrderResponse.from(purchaseOrderRepository.save(po));
    }

    @Transactional
    public void delete(Long id, String tenantId) {
        PurchaseOrder po = find(id, tenantId);
        requireStatus(po, Status.DRAFT, "delete");
        purchaseOrderRepository.delete(po);
    }

    /**
     * Records goods received against the order and adds them to stock.
     *
     * Rules: the PO must be ORDERED or PARTIALLY_RECEIVED; a line cannot receive more than is
     * outstanding; the same receiptKey is applied once (a repeated submission returns the current PO).
     */
    @Transactional
    public PurchaseOrderResponse receive(Long id, ReceiveRequest request, String tenantId, String user) {
        PurchaseOrder po = purchaseOrderRepository.findForUpdate(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order " + id + " not found"));

        String receiptKey = request.receiptKey() != null && !request.receiptKey().isBlank()
                ? request.receiptKey().trim() : UUID.randomUUID().toString();
        if (stockReceiptRepository.existsByTenantIdAndReceiptKey(tenantId, rowKey(receiptKey, 0))) {
            log.info("Receipt {} for PO {} already applied; returning current state", receiptKey, po.getPoNumber());
            return PurchaseOrderResponse.from(find(id, tenantId));
        }
        if (po.getStatus() != Status.ORDERED && po.getStatus() != Status.PARTIALLY_RECEIVED) {
            throw new ConflictException("Cannot receive against purchase order " + po.getPoNumber()
                    + " in status " + po.getStatus() + (po.getStatus() == Status.DRAFT ? " (submit it first)" : ""));
        }

        Map<Long, PurchaseOrderLine> linesById = po.getLines().stream()
                .collect(Collectors.toMap(PurchaseOrderLine::getId, Function.identity()));

        // Validate the whole receipt before changing anything.
        Map<Long, Integer> requestedPerLine = new HashMap<>();
        for (ReceiveLine r : request.lines()) {
            PurchaseOrderLine line = linesById.get(r.lineId());
            if (line == null) {
                throw new IllegalArgumentException("Line " + r.lineId() + " is not on purchase order " + po.getPoNumber());
            }
            int total = requestedPerLine.merge(r.lineId(), r.quantity(), Integer::sum);
            if (total > line.getQuantityOutstanding()) {
                throw new ConflictException("Cannot receive " + total + " of " + line.getSku() + ": only "
                        + line.getQuantityOutstanding() + " outstanding on " + po.getPoNumber());
            }
            if (r.expiryDate() != null && r.expiryDate().isBefore(LocalDate.now())) {
                log.warn("Receiving already-expired batch {} of {} on {}", r.batchNumber(), line.getSku(), po.getPoNumber());
            }
        }

        LocalDateTime now = LocalDateTime.now();
        List<Map<String, Object>> receivedEvents = new ArrayList<>();
        int index = 0;
        for (ReceiveLine r : request.lines()) {
            PurchaseOrderLine line = linesById.get(r.lineId());
            Inventory stock = inventoryService.receive(line.getSku(), r.quantity(), tenantId);
            line.setQuantityReceived(line.getQuantityReceived() + r.quantity());

            StockReceipt receipt = new StockReceipt();
            receipt.setTenantId(tenantId);
            receipt.setReceiptKey(rowKey(receiptKey, index++));
            receipt.setPurchaseOrderId(po.getId());
            receipt.setPurchaseOrderLineId(line.getId());
            receipt.setSku(line.getSku());
            receipt.setWarehouseId(po.getWarehouseId());
            receipt.setQuantity(r.quantity());
            receipt.setUnitCost(line.getUnitCost());
            receipt.setBatchNumber(blankToNull(r.batchNumber()));
            receipt.setExpiryDate(r.expiryDate());
            receipt.setReceivedBy(user);
            receipt.setReceivedAt(now);
            stockReceiptRepository.save(receipt);

            Map<String, Object> event = new HashMap<>();
            event.put("tenantId", tenantId);
            event.put("receiptKey", receipt.getReceiptKey());
            event.put("poNumber", po.getPoNumber());
            event.put("sku", line.getSku());
            event.put("productId", stock.getId());
            event.put("warehouseId", po.getWarehouseId());
            event.put("quantity", r.quantity());
            event.put("unitCost", line.getUnitCost());
            event.put("batchNumber", receipt.getBatchNumber());
            event.put("expiryDate", r.expiryDate() != null ? r.expiryDate().toString() : null);
            event.put("receivedBy", user);
            receivedEvents.add(event);
        }

        if (po.isFullyReceived()) {
            po.setStatus(Status.RECEIVED);
            po.setReceivedAt(now);
        } else {
            po.setStatus(Status.PARTIALLY_RECEIVED);
        }
        PurchaseOrder saved = purchaseOrderRepository.save(po);
        receivedEvents.forEach(e -> events.publish("stock-received", (String) e.get("sku"), e));
        log.info("Received {} line(s) on {} → {}", request.lines().size(), saved.getPoNumber(), saved.getStatus());
        return PurchaseOrderResponse.from(saved);
    }

    // ------------------------------------------------------------------ batches / expiry

    @Transactional(readOnly = true)
    public List<StockReceiptResponse> batchesForSku(String sku, String tenantId) {
        return stockReceiptRepository.findByTenantIdAndSkuOrderByReceivedAtDesc(tenantId, sku)
                .stream().map(StockReceiptResponse::from).toList();
    }

    /** Received batches whose expiry date is within {@code days} days (already-expired included). */
    @Transactional(readOnly = true)
    public List<StockReceiptResponse> expiring(int days, String tenantId) {
        if (days < 0 || days > 3650) {
            throw new IllegalArgumentException("days must be between 0 and 3650");
        }
        return stockReceiptRepository.findExpiringBefore(tenantId, LocalDate.now().plusDays(days))
                .stream().map(StockReceiptResponse::from).toList();
    }

    // ------------------------------------------------------------------ helpers

    private PurchaseOrder find(Long id, String tenantId) {
        return purchaseOrderRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Purchase order " + id + " not found"));
    }

    private static void requireStatus(PurchaseOrder po, Status expected, String action) {
        if (po.getStatus() != expected) {
            throw new ConflictException("Cannot " + action + " purchase order " + po.getPoNumber()
                    + " in status " + po.getStatus() + " (only " + expected + ")");
        }
    }

    private static void applyHeader(PurchaseOrder po, PurchaseOrderRequest request) {
        po.setWarehouseId(request.warehouseId());
        po.setExpectedDate(request.expectedDate());
        po.setNotes(request.notes());
        if (request.currency() != null) {
            po.setCurrency(request.currency().toUpperCase(Locale.ROOT));
        }
    }

    private void replaceLines(PurchaseOrder po, List<LineRequest> lines, String tenantId) {
        Set<String> skus = new LinkedHashSet<>();
        for (LineRequest l : lines) {
            if (!skus.add(l.sku().trim())) {
                throw new IllegalArgumentException("SKU " + l.sku() + " appears on more than one line");
            }
        }
        Map<String, Inventory> stock = inventoryRepository.findBySkuInAndTenantId(skus, tenantId).stream()
                .collect(Collectors.toMap(Inventory::getSku, Function.identity()));
        List<String> unknown = skus.stream().filter(s -> !stock.containsKey(s)).toList();
        if (!unknown.isEmpty()) {
            throw new IllegalArgumentException("Unknown SKU(s): " + String.join(", ", unknown)
                    + ". Add them to inventory first.");
        }

        po.getLines().clear();
        for (LineRequest l : lines) {
            Inventory item = stock.get(l.sku().trim());
            PurchaseOrderLine line = new PurchaseOrderLine();
            line.setSku(item.getSku());
            line.setProductName(item.getProductName());
            line.setQuantityOrdered(l.quantity());
            line.setQuantityReceived(0);
            line.setUnitCost(l.unitCost() != null ? l.unitCost() : item.getUnitPrice());
            po.addLine(line);
        }
        po.recalculateTotal();
    }

    private String nextPoNumber(String tenantId) {
        String prefix = "PO-" + LocalDate.now().format(PO_DATE) + "-";
        for (int attempt = 0; attempt < 10; attempt++) {
            StringBuilder sb = new StringBuilder(prefix);
            for (int i = 0; i < 5; i++) {
                sb.append(PO_ALPHABET.charAt(RANDOM.nextInt(PO_ALPHABET.length())));
            }
            if (!purchaseOrderRepository.existsByTenantIdAndPoNumber(tenantId, sb.toString())) {
                return sb.toString();
            }
        }
        throw new IllegalStateException("Could not allocate a purchase order number");
    }

    private static Status parseStatus(String status) {
        try {
            return Status.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Unknown purchase order status: " + status);
        }
    }

    private static String rowKey(String receiptKey, int index) {
        return receiptKey + "#" + index;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
